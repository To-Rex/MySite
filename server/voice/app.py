"""The voice of the portrait at /men: hears a question in Uzbek, thinks of a short answer and says it as it thinks. See README.md."""
import base64, ctypes, json, os, re, threading, time
from collections import defaultdict, deque
from contextlib import asynccontextmanager, closing
from pathlib import Path

import anthropic
import numpy as np
from gapiring import Gapiring
from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, StreamingResponse
from starlette.routing import Route

HERE = Path(__file__).parent
ORIGINS = os.environ.get("ORIGINS", "https://torexdev.uz").split(",")
MODEL = os.environ.get("MODEL", "claude-opus-5-6")
A_DAY = int(os.environ.get("ANSWERS_A_DAY", "300"))  # for everybody together: what a day can cost at most
AN_HOUR = int(os.environ.get("ANSWERS_AN_HOUR", "40"))  # for one address
AT_ONCE = 3  # voices speaking at the same time: each takes a thread of a machine other sites live on
HEARD_AT = 16_000  # samples a second that are listened to; what is said has 24 000
LONGEST = 20 * HEARD_AT  # samples in one question
TURNS, LETTERS = 8, 600  # what is remembered of a conversation, which the page sends along each time: nothing is kept here

SAYS = {
    "hello": "Assalomu alaykum! Men Dilshodjonning sun'iy intellektdagi nusxasiman. Bemalol gapiravering, eshitaman.",
    "enough": "Bugun juda ko'p gaplashdim, biroz dam olay. Ertaga yana gaplashamiz!",
    "lost": "Kechirasiz, fikrim bo'linib qoldi. Yana bir marta ayta olasizmi?",
    "mute": "Sizni eshitdim, lekin hali javob berishni o'rganmadim. Tez orada gaplashamiz!",
}
PERSONA = (HERE / "persona.txt").read_text().replace("{facts}", (HERE / "facts.txt").read_text())
# Names the ears would otherwise write down as the nearest Uzbek word.
NAMES = "To-Rex, Dilshodjon Haydarov, Flutter, Dart, Python, FastAPI, PostgreSQL, React, TypeScript, Rust, GitHub, Telegram, Instagram, MX Agent, MX Nasiya, XMS Hotel"

# tinyasr writes the alphabet that is to come; everything after it, the present one.
ALPHABET = str.maketrans({"ş": "sh", "ç": "ch", "ğ": "g'", "ŏ": "o'", "ō": "o'", "õ": "o'", "ö": "o'", "Ş": "Sh", "Ç": "Ch", "Ğ": "G'", "Ŏ": "O'", "Ō": "O'", "Õ": "O'", "Ö": "O'"})


class Ears:
    """tinyasr, by its own C interface (include/tinyasr.h)."""

    def __init__(self, folder: Path):
        lib = self.lib = ctypes.CDLL(str(folder / "libtinyasr.so"))
        obj, text, size = ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t
        for name, gives, takes in (
            ("load_file", obj, [text, text, text, size]), ("set_threads", None, [obj, ctypes.c_uint32]),
            ("file_new", obj, [obj, text, ctypes.c_uint32, text, size]), ("file_set_context", None, [obj, text, text, text, ctypes.c_float]),
            ("file_push", None, [obj, obj, size]), ("file_finish", None, [obj]), ("file_next", text, [obj]), ("file_free", None, [obj]),
        ):  # fmt: skip
            call = getattr(lib, f"tinyasr_{name}")
            call.restype, call.argtypes = gives, takes
        self.why = ctypes.create_string_buffer(512)
        self.models = lib.tinyasr_load_file(str(folder / "uz.tzf").encode(), str(folder / "silero_vad.onnx").encode(), self.why, 512)
        if not self.models:
            raise RuntimeError(self.why.value.decode())
        lib.tinyasr_set_threads(self.models, 1)

    def hear(self, sound: np.ndarray) -> str:
        """The words in it; none if there is no speech."""
        lib, why = self.lib, ctypes.create_string_buffer(512)
        file = lib.tinyasr_file_new(self.models, b"uz-Latn", 0, why, 512)
        if not file:
            raise RuntimeError(why.value.decode())
        try:
            sound = np.ascontiguousarray(sound, np.float32)
            lib.tinyasr_file_set_context(file, NAMES.encode(), None, None, 0.0)
            lib.tinyasr_file_push(file, sound.ctypes.data, len(sound))
            lib.tinyasr_file_finish(file)
            said = ""
            while piece := lib.tinyasr_file_next(file):
                for word in json.loads(piece):
                    said += word["text"] if word.get("join") else " " + word["text"]
            return " ".join(said.translate(ALPHABET).split())
        finally:
            lib.tinyasr_file_free(file)


class Allowance:
    """How many answers may still be given: to one address in an hour, to everybody in a day. In memory only: addresses are not written down."""

    def __init__(self, an_hour: int, a_day: int, clock=time.time):
        self.an_hour, self.a_day, self.clock = an_hour, a_day, clock
        self.given: dict[str, deque] = defaultdict(deque)
        self.day, self.today, self.lock = 0, 0, threading.Lock()

    def take(self, who: str) -> bool:
        with self.lock:
            now = self.clock()
            if now // 86400 != self.day:
                self.day, self.today = now // 86400, 0
                self.given.clear()
            mine = self.given[who]
            while mine and mine[0] < now - 3600:
                mine.popleft()
            if self.today >= self.a_day or len(mine) >= self.an_hour:
                return False
            self.today += 1
            mine.append(now)
            return True


END = re.compile(r"(?<=[^\W\d][.!?…])[\"»”)]*\s+|\n+")
SHORT = 22  # letters. Of a text that short the voice makes too much: it says it twice, or babbles on. A longer one it always says as it is.


def sentences(texts):
    """Whole sentences out of a text that is still being written, so that the first is said while the next is thought of."""
    rest = said = ""
    for text in texts:
        *whole, rest = END.split(rest + text)
        for sentence in map(plain, whole):
            said = f"{said} {sentence}".strip()
            # A short one is said together with what comes after it.
            if len(said) >= SHORT:
                yield said
                said = ""
    if last := f"{said} {plain(rest)}".strip():
        yield last


def plain(text: str) -> str:
    """Nothing a voice cannot say."""
    return " ".join(re.sub(r"[*_#`<>\[\]|~]", " ", text).split())


def remembered(past) -> list[dict]:
    """What was said before, as the page tells it: only as much as it is meant to be, and starting with the visitor."""
    turns = []
    for turn in (past if isinstance(past, list) else [])[-TURNS:]:
        if isinstance(turn, dict) and turn.get("who") in ("user", "assistant") and isinstance(turn.get("text"), str) and turn["text"].strip():
            turns.append({"role": turn["who"], "content": turn["text"][:LETTERS]})
    while turns and turns[0]["role"] != "user":
        turns.pop(0)
    return turns


def thinks(turns: list[dict]):
    """The answer, as it is written."""
    # Haiku has no model to fall back on.
    safe = {} if "haiku" in MODEL else {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
    with mind.beta.messages.stream(
        model=MODEL, max_tokens=2000, output_config={"effort": "low"}, messages=turns,
        system=[{"type": "text", "text": PERSONA, "cache_control": {"type": "ephemeral"}}], **safe,
    ) as stream:  # fmt: skip
        yield from stream.text_stream
        if stream.get_final_message().stop_reason == "refusal":
            yield " Bu haqda gaplasha olmayman."


ears = tts = None
mind = anthropic.Anthropic(timeout=20.0, max_retries=1) if os.environ.get("ANTHROPIC_API_KEY") else None
allowance = Allowance(AN_HOUR, A_DAY)
throat = threading.BoundedSemaphore(AT_ONCE)
known: dict[str, list[bytes]] = {}


def line(**what) -> bytes:
    return json.dumps(what, ensure_ascii=False).encode() + b"\n"


def spoken(text: str, voice, seed=0):
    """The sound of it, and None in place of the rest if there is more than it can take to say."""
    left = 24_000 * (len(text) / 12 + 1)
    with closing(voice.stream(text, voice="m1", role="assistant", manner="warm", seed=seed)) as sound:
        for chunk in sound:
            left -= len(chunk)
            if left < 0:
                yield None
                return
            yield chunk


def voiced(text: str, voice=None):
    """A sentence, and then its sound a quarter of a second at a time: 24 kHz, 16 bits."""
    voice = voice or tts
    yield line(say=text)
    sound = spoken(text, voice)
    if len(text) < SHORT:
        # Listened to before it is let out: the next throw of the dice is mostly a better one.
        for seed in range(5):
            sound = list(spoken(text, voice, seed))
            if sound[-1] is not None:
                break
    for chunk in sound:
        if chunk is not None:
            yield line(pcm=base64.b64encode((np.clip(chunk, -1, 1) * 32767).astype("<i2").tobytes()).decode())


def by_heart(what: str, voice=None) -> list[bytes]:
    """The few things it always says the same way are made once."""
    if what not in known:
        known[what] = [part for sentence in sentences([SAYS[what]]) for part in voiced(sentence, voice)]
    return known[what]


def answer(sound: np.ndarray | None, past: list[dict], who: str):
    if sound is None:
        yield from by_heart("hello")
    else:
        heard = ears.hear(sound)
        yield line(heard=heard)
        if not heard:
            pass
        elif not mind:
            yield from by_heart("mute")
        elif not allowance.take(who):
            yield from by_heart("enough")
        else:
            try:
                with closing(thinks([*past, {"role": "user", "content": heard[:LETTERS]}])) as thought:
                    for sentence in sentences(thought):
                        yield from voiced(sentence)
            except anthropic.APIError as error:  # what the visitor said is not in it, and is not to be
                print("no answer:", type(error).__name__, getattr(error, "status_code", ""), flush=True)
                yield from by_heart("lost")
    yield line(end=True)


async def talk(request: Request):
    if request.headers.get("origin") not in ORIGINS:
        return JSONResponse({"error": "origin"}, 403)
    body = b""
    async for part in request.stream():
        body += part
        if len(body) > LONGEST * 2 * 4 / 3 + TURNS * LETTERS * 12 + 1000:
            return JSONResponse({"error": "long"}, 413)
    try:
        asked = json.loads(body)
        sound = None
        if not asked.get("hello"):
            sound = np.frombuffer(base64.b64decode(asked["pcm"], validate=True), "<i2")[:LONGEST].astype(np.float32) / 32768
        past = remembered(asked.get("past"))
    except (ValueError, KeyError, TypeError, AttributeError):
        return JSONResponse({"error": "form"}, 400)
    if tts is None:
        return JSONResponse({"error": "waking"}, 503)
    if not await run_in_threadpool(throat.acquire, timeout=4):
        return JSONResponse({"error": "busy"}, 503)
    # The proxy in front writes this itself; whatever a visitor put there is before the last comma.
    who = request.headers.get("x-forwarded-for", request.client.host).split(",")[-1].strip()
    return Spoken(answer(sound, past, who))


class Spoken(StreamingResponse):
    """Stops thinking and speaking as soon as nobody listens: the page hangs up when it is talked over."""

    def __init__(self, parts):
        super().__init__(parts, media_type="application/x-ndjson", headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})
        self.parts = parts

    async def __call__(self, scope, receive, send):
        try:
            await super().__call__(scope, receive, send)
        finally:
            await run_in_threadpool(self.hush)

    def hush(self):
        try:
            for _ in range(100):  # a sentence may still be in its throat, on another thread
                try:
                    self.parts.close()
                    break
                except ValueError:
                    time.sleep(0.05)
        finally:
            throat.release()


async def health(_: Request):
    return JSONResponse({"ready": tts is not None, "thinks": mind is not None}, 200 if tts else 503)


def wake():
    global ears, tts
    ears = Ears(HERE / "ears")
    # One thread: on this machine a second makes it no faster, and a third makes it slower than speech.
    voice = Gapiring(path=os.environ.get("VOICE", "/voice"), threads=1)
    for what in SAYS:
        by_heart(what, voice)
    tts = voice


@asynccontextmanager
async def life(_: Starlette):
    # The site asks /health meanwhile, and is told to wait.
    threading.Thread(target=wake, daemon=True).start()
    yield


app = Starlette(
    lifespan=life,
    routes=[Route("/talk", talk, methods=["POST"]), Route("/health", health)],
    middleware=[Middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["POST"], allow_headers=["content-type"], max_age=86400)],
)

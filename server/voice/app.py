"""The voice of the portrait at /men: hears a question in Uzbek, thinks of a short answer and says it as it thinks. And its look, as its owner keeps it for everybody. See README.md."""
import asyncio, base64, ctypes, gzip, hashlib, hmac, io, json, os, re, shutil, threading, time, urllib.request
from collections import Counter
from contextlib import asynccontextmanager, closing
from pathlib import Path
from urllib.parse import unquote

import numpy as np
import openai
from gapiring import Gapiring
from PIL import Image
from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import FileResponse, JSONResponse, Response, StreamingResponse
from starlette.routing import Route

HERE = Path(__file__).parent
ORIGINS = os.environ.get("ORIGINS", "https://torexdev.uz").split(",")
MODEL = os.environ.get("MODEL", "deepseek-ai/deepseek-v4.1-flash-1214")
AN_HOUR = int(os.environ.get("ANSWERS_AN_HOUR", "600"))  # for one address, which can be a whole mobile network: more than people ask, less than a program
AT_ONCE = 3  # voices speaking at the same time: each takes a thread of a machine other sites live on
HEARD_AT = 16_000  # samples a second that are listened to; what is said has 24 000
LONGEST = 20 * HEARD_AT  # samples in one question
TURNS, LETTERS = 8, 600  # what is remembered of a conversation, which the page sends along each time: nothing is kept here
LOOKS = Path(os.environ.get("LOOKS", "/looks"))  # a volume: the look outlives the container
PASSWORD = os.environ.get("LOOK_PASSWORD", "")
LEAST = 8  # letters in a password: with a shorter one nothing is kept
TRIES = 10  # wrong passwords an hour, for one address
LARGEST = 16_000_000  # bytes of a look that is sent: two pictures without loss, and the hair
PICTURES = {"wide.webp": (2160, 1200), "tall.webp": (1088, 1292)}  # as `STILLS` in src/components/three/MenScene.tsx has them
KEPT = 5  # looks: a page that was opened before the last one still asks for its own

SAYS = {
    "hello": "Assalomu alaykum! Men Dilshodjonning sun'iy intellektdagi nusxasiman. Bemalol gapiravering, eshitaman.",
    "enough": "Juda ko'p gaplashdik, biroz dam olay. Keyinroq yana gaplashamiz!",
    "lost": "Kechirasiz, fikrim bo'linib qoldi. Yana bir marta ayta olasizmi?",
    "mute": "Sizni eshitdim, lekin hali javob berishni o'rganmadim. Tez orada gaplashamiz!",
}
PERSONA = (HERE / "persona.txt").read_text().replace("{facts}", (HERE / "facts.txt").read_text())
# Names the ears would otherwise write down as the nearest Uzbek word.
NAMES = "To-Rex, Dilshodjon Haydarov, Mansurjon, Mashrabxon, Murodjon, Farhodjon, Sardor, Aidan, Rayxona, Asel, Irodabonu, Flutter, Dart, Python, FastAPI, PostgreSQL, React, TypeScript, Rust, GitHub, Telegram, Instagram, MX Agent, MX Nasiya, XMS Hotel"

# Qo'qon, bir joy: ob-havo hech qanday shaxsiy ma'lumotsiz olinadi va yarim soat xotirada turadi.
WEATHER_URL = "https://api.open-meteo.com/v1/forecast?latitude=40.5286&longitude=70.9425&current=temperature_2m,weather_code&timezone=Asia%2FTashkent"
WEATHER = {
    0: "ochiq", 1: "asosan ochiq", 2: "qisman bulutli", 3: "bulutli", 45: "tuman", 48: "muzlagan tuman",
    51: "mayda yomg'ir", 53: "mayda yomg'ir", 55: "mayda yomg'ir", 61: "yomg'ir", 63: "yomg'ir", 65: "kuchli yomg'ir",
    71: "qor", 73: "qor", 75: "kuchli qor", 80: "yomg'ir", 81: "yomg'ir", 82: "kuchli yomg'ir", 95: "momaqaldiroq", 96: "momaqaldiroq", 99: "momaqaldiroq",
}  # fmt: skip
weather_seen = {"at": 0.0, "text": ""}
weather_lock = threading.Lock()


def weather_now() -> str:
    """Hozirgi ob-havo, yarim soatda bir yangilanadi; olinmasa bo'sh."""
    now = time.time()
    with weather_lock:
        if now - weather_seen["at"] < 1800:
            return weather_seen["text"]
    try:
        with urllib.request.urlopen(WEATHER_URL, timeout=2) as response:
            current = json.load(response)["current"]
        kind = WEATHER.get(int(current["weather_code"]), "ob-havo")
        text = f"{round(current['temperature_2m'])} daraja, {kind}"
    except Exception:
        text = ""
    with weather_lock:
        weather_seen.update(at=now, text=text)
    return text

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
    """How many answers one address may have in an hour. In memory only: addresses are not written down."""

    def __init__(self, an_hour: int, clock=time.time):
        self.an_hour, self.clock = an_hour, clock
        self.given, self.hour, self.lock = Counter(), 0, threading.Lock()

    def take(self, who: str) -> bool:
        with self.lock:
            if (hour := self.clock() // 3600) != self.hour:
                self.hour = hour
                self.given.clear()
            self.given[who] += 1
            return self.given[who] <= self.an_hour

    def back(self, who: str):
        with self.lock:
            self.given[who] -= 1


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
    now = f"Today is {time.strftime('%d %B %Y')}."
    if sky := weather_now():
        now += f" Hozir Qo'qonda ob-havo: {sky}."
    # Somebody is waiting to hear it: no reasoning first.
    with mind.chat.completions.create(
        model=MODEL, max_completion_tokens=500, reasoning_effort="none", temperature=0.6, stream=True,
        messages=[{"role": "system", "content": f"{PERSONA}\n{now}"}, *turns],
    ) as stream:  # fmt: skip
        for part in stream:
            if part.choices:  # the last one only counts tokens
                yield part.choices[0].delta.content or ""


ears = tts = None
KEY = os.environ.get("DEPLOY_API_KEY")
mind = openai.OpenAI(base_url="https://api-cdn.deploy.com/api/v1", api_key=KEY, timeout=20.0, max_retries=1) if KEY else None
allowance = Allowance(AN_HOUR)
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
            except openai.APIError as error:  # what the visitor said is not in it, and is not to be
                print("no answer:", type(error).__name__, getattr(error, "status_code", ""), flush=True)
                yield from by_heart("lost")
    yield line(end=True)


def address(request: Request) -> str:
    # The proxy in front writes this itself; whatever a visitor put there is before the last comma.
    return request.headers.get("x-forwarded-for", request.client.host).split(",")[-1].strip()


async def body_of(request: Request, most: float) -> bytes | None:
    body = bytearray()
    async for part in request.stream():
        body += part
        if len(body) > most:
            return None
    return bytes(body)


async def talk(request: Request):
    if request.headers.get("origin") not in ORIGINS:
        return JSONResponse({"error": "origin"}, 403)
    body = await body_of(request, LONGEST * 2 * 4 / 3 + TURNS * LETTERS * 12 + 1000)
    if body is None:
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
    return Spoken(answer(sound, past, address(request)))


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


guesses = Allowance(TRIES)


def packed(sent) -> dict[str, bytes]:
    """The files of a look out of what the page has sent, or an error for what is none: its pictures are made anew here, for not every browser can write them small."""
    look = sent["look"]
    if not isinstance(look, dict) or "version" in look or len(json.dumps(look)) > 4000:
        raise ValueError("look")
    files = {}
    if hair := base64.b64decode(sent.get("hair") or "", validate=True):
        files["hair"] = gzip.compress(hair, 9, mtime=0)
    for name, size in PICTURES.items():
        with Image.open(io.BytesIO(base64.b64decode(sent[name], validate=True)), formats=["PNG"]) as picture:
            if picture.size != size:
                raise ValueError("size")
            picture.convert("RGBA").save(out := io.BytesIO(), "WEBP", quality=80, method=6)
        files[name] = out.getvalue()
    files["look.json"] = json.dumps({**look, "hair": bool(hair)}).encode()
    return files


def keep(files: dict[str, bytes]) -> str:
    """Has them be the look from now on, all of them at once. Under a name of their own, so that they can be kept by whoever has fetched them."""
    version = hashlib.sha256(b"".join(files[name] for name in sorted(files))).hexdigest()[:12]
    new = LOOKS / f"{version}.new"
    shutil.rmtree(new, ignore_errors=True)
    new.mkdir(parents=True)
    for name, file in files.items():
        (new / name).write_bytes(file)
    shutil.rmtree(LOOKS / version, ignore_errors=True)
    new.rename(LOOKS / version)
    now = LOOKS / "now.json.new"
    now.write_text(json.dumps({**json.loads(files["look.json"]), "version": version}))
    now.replace(LOOKS / "now.json")
    for old in sorted((it for it in LOOKS.iterdir() if it.is_dir()), key=lambda it: it.stat().st_mtime)[:-KEPT]:
        shutil.rmtree(old, ignore_errors=True)
    return version


async def look(request: Request):
    if request.method != "POST":
        now = LOOKS / "now.json"
        return FileResponse(now, headers={"Cache-Control": "no-store"}) if now.is_file() else Response(status_code=204)
    if request.headers.get("origin") not in ORIGINS:
        return JSONResponse({"error": "origin"}, 403)
    if len(PASSWORD) < LEAST:
        return JSONResponse({"error": "off"}, 501)
    who = address(request)
    # Counted before it is looked at, or a thousand at a time would all be.
    if not guesses.take(who):
        return JSONResponse({"error": "late"}, 429)
    if not hmac.compare_digest(unquote(request.headers.get("x-password", "")).encode(), PASSWORD.encode()):
        await asyncio.sleep(1)
        return JSONResponse({"error": "password"}, 403)
    guesses.back(who)
    body = await body_of(request, LARGEST)
    if body is None:
        return JSONResponse({"error": "long"}, 413)
    # The page asks whether that is the password first, and only then takes the pictures.
    if not body:
        return Response(status_code=204)
    try:
        files = await run_in_threadpool(lambda: packed(json.loads(body)))
    except (ValueError, KeyError, TypeError, OSError, Image.DecompressionBombError):
        return JSONResponse({"error": "form"}, 400)
    return JSONResponse({"version": await run_in_threadpool(keep, files)})


async def look_file(request: Request):
    version, name = request.path_params["version"], request.path_params["name"]
    file = LOOKS / version / name
    if not re.fullmatch("[0-9a-f]{12}", version) or name not in ("hair", *PICTURES) or not file.is_file():
        return Response(status_code=404)
    kind = "application/gzip" if name == "hair" else "image/webp"
    return FileResponse(file, media_type=kind, headers={"Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"})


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
    routes=[Route("/talk", talk, methods=["POST"]), Route("/look", look, methods=["GET", "POST"]), Route("/look/{version}/{name}", look_file), Route("/health", health)],
    middleware=[Middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["POST"], allow_headers=["content-type", "x-password"], max_age=86400)],
)

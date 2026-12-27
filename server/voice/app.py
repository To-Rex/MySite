"""The voice of the portrait at /men: hears a question in Uzbek, thinks of a short answer and says it as it thinks. And its look, as its owner keeps it for everybody. See README.md."""
import asyncio, base64, ctypes, gzip, hashlib, hmac, io, json, os, random, re, shutil, threading, time, urllib.request, zlib
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager, closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote, unquote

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
LONGEST = 47 * HEARD_AT  # samples in one turn: a little more than the page takes (src/lib/listening.ts)
TURNS, LETTERS = 120, 1200  # what is remembered of a conversation, an hour of it, which the page sends along each time: nothing is kept here
LOOKS = Path(os.environ.get("LOOKS", "/looks"))  # a volume: the look outlives the container
PASSWORD = os.environ.get("LOOK_PASSWORD", "")
LEAST = 8  # letters in a password: with a shorter one nothing is kept
TRIES = 10  # wrong passwords an hour, for one address
LARGEST = 16_000_000  # bytes of a look that is sent: two pictures without loss, and the hair
PICTURES = {"wide.webp": (2160, 1200), "tall.webp": (1088, 1292)}  # as `STILLS` in src/components/three/MenScene.tsx has them
KEPT = 5  # looks: a page that was opened before the last one still asks for its own

SAYS = {
    "hello": (
        "Assalomu alaykum! Men Dilshodjonman. Bemalol gapiravering, eshitaman.",
        "Assalomu alaykum, xush kelibsiz! Dilshodjonman. Qani, nimadan boshlaymiz?",
        "Salom-salom! Men Dilshodjonman, suhbatga tayyorman. Gapni sizdan eshitaylik.",
        "Assalomu alaykum! Yaxshi keldingiz, o'zim ham zerikib o'tirgandim. Dilshodjonman, eshitaman sizni.",
    ),
    # When there is nobody to think of something that fits.
    "again": (
        "Ha, keldingizmi! Qani, nima deyotgandik?",
        "Voy, qaytib keldingizmi! Xo'sh, davom etamizmi?",
        "O'zim ham kutib o'tirgandim. Gapiravering, eshitaman.",
    ),
    "enough": ("Juda ko'p gaplashdik, biroz dam olay. Keyinroq yana gaplashamiz!",),
    "lost": ("Kechirasiz, fikrim bo'linib qoldi. Yana bir marta ayta olasizmi?", "Voy, gapning uchini yo'qotib qo'ydim. Bir qaytaring-chi, iltimos."),
    "mute": ("Sizni eshitdim, lekin hali javob berishni o'rganmadim. Tez orada gaplashamiz!",),
}
# What stands for the visitor's words when there are none.
WORDLESS = {"silent": "…", "again": "Mana, qaytib keldim."}
# Nobody is in the same mood all day: how it feels, for this many turns of a conversation.
TEMPERS = (
    "in high spirits: you joke at every turn",
    "calm, and a little philosophical",
    "mischievous: you tease, and catch at words",
    "tired and dry: short sentences, dark humour",
    "irritable: the smallest thing sets you off, one wrong word is enough, and soon after you laugh about it yourself",
    "fired up: whatever you talk about carries you away",
)
LASTS = 10
# What it can do with arms and legs, as `ACTS` in src/lib/acts.ts has it, and which of it is a dance and to what.
DANCES = {"lazgi": "lazgi", "polka": "polka", "modern": "a modern dance"}
ACTS = (*DANCES, "turn", "sit", "stand", "tea", "heart", "wave", "thumb", "clap", "forehead", "shrug", "watch", "stretch")
# They want to see it dance, by one of these; and it does, even if it only talks of it.
DANCE = re.compile(
    r"\b(?:o'?ynab|(?:raqs|o'yin)(?:ga)?\s+tushib|raqs\s+qilib)\s+(?:ber|ko'rsat)(?:a\s+ol\w*|a?(?:san|siz)\w*|may\w*|ing\w*|gin|chi|\s?a?qol\w*|sang\w*)?(?!\w)"
    r"|\bo'yna(?:ng|gin|chi|\s?qol\w*)?(?:lar|chi)?(?!\w)|\b(?:raqs|o'yin)(?:ga)?\s+(?:tush|qil)(?:ing|gin|chi|\s?a?qol\w*)*(?!\w)", re.I
)  # fmt: skip
NAMED = {"lazgi": re.compile(r"lazgi|xorazm", re.I), "polka": re.compile(r"polka|andijon", re.I), "modern": re.compile(r"zamonaviy|modern|disko|hip|rep\b|breyk", re.I)}
# How somebody can be met who comes back after a while.
WELCOMES = (
    "be glad of them",
    "tease them for having run away",
    "tell them what has come to your mind meanwhile about what you talked of last",
    "ask how the thing stands that they told you of",
    "play the offended one, for fun",
    "begin in the middle, as if they had only been to the next room",
)
# Which of the two words for "you" they use, by the endings that only one of them has.
THOU = re.compile(r"\b(?:sen(?:i|ing|ga|da|dan|chi|mi)?|(?!hasan)\w{2,}(?:yap|a|i|m[ai])san(?:mi)?|\w{2,}ding(?:mi|ku|chi)?|\w{2,}(?<!n)ing(?:ni|ga|da|dan)|brat\w*|jigar\w*|oshna\w*)\b", re.I)
YOU = re.compile(r"\b(?:siz(?:ni|ning|ga|da|dan|chi|mi)?|\w{2,}(?:siz|ngiz)(?:mi|ku|chi|lar)?)\b", re.I)
PERSONA = (HERE / "persona.txt").read_text().replace("{facts}", (HERE / "facts.txt").read_text())
# Names the ears would otherwise write down as the nearest Uzbek word.
NAMES = "To-Rex, Dilshodjon Haydarov, Mansurjon, Mashrabxon, Murodjon, Farhodjon, Sardor, Aidan, Rayxon, Rayxona, Asel, Iroda, Irodabonu, Flutter, Dart, Python, FastAPI, PostgreSQL, React, TypeScript, Rust, GitHub, Telegram, Instagram, MX Agent, MX Nasiya, XMS Hotel"

# What it can look up while it talks. None of them asks for a key, and none is told anything but what is looked for.
WEATHER = {
    0: "ochiq", 1: "asosan ochiq", 2: "qisman bulutli", 3: "bulutli", 45: "tuman", 48: "muzlagan tuman",
    51: "mayda yomg'ir", 53: "mayda yomg'ir", 55: "mayda yomg'ir", 61: "yomg'ir", 63: "yomg'ir", 65: "kuchli yomg'ir",
    71: "qor", 73: "qor", 75: "kuchli qor", 80: "yomg'ir", 81: "yomg'ir", 82: "kuchli yomg'ir", 95: "momaqaldiroq", 96: "momaqaldiroq", 99: "momaqaldiroq",
}  # fmt: skip
SEARCHES = (  # shortcut: without a key they allow one address so many searches an hour, get a free key (https://docs.keenable.ai) when visitors hear too often that nothing was found
    ("https://api.keenable.ai/v1/search/public", {"max_results": 5, "snippet_max_length": 700}, {"X-Keenable-Title": "voice-assistant"}),
    ("https://api.tavily.com/search", {"max_results": 5}, {"X-Tavily-Access-Mode": "keyless"}),
)
TOOLS = [
    {"type": "function", "function": {"name": name, "description": does, "parameters": {"type": "object", "properties": {what: {"type": "string", "description": how}}, "required": [what]}}}
    for name, does, what, how in (
        ("search", "What the web says now: news, prices, exchange rates, sport, events, people, places, facts to be checked.", "query",
         "A sentence that says what is looked for, in Uzbek for what is of Uzbekistan and otherwise in English, with the year or date if it matters. Nothing personal the visitor has told you."),
        ("weather", "The weather of a place now and in the next days.", "place", "The town, by its English name."),
    )
]  # fmt: skip
ASKS = {"search": "query", "weather": "place"}
WAIT = ("Bir soniya, internetdan qarab ko'ray.", "Shoshmang, hozir aniqlab beraman.", "Qani, bir ko'raylik-chi, nima yozishibdi.", "Bir daqiqa, buni tekshirib olay.")
TASHKENT = timezone(timedelta(hours=5))
DAYS = ("dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba", "yakshanba")
hands = ThreadPoolExecutor(8)
skies: dict[str, tuple[float, str]] = {}


def fetched(url: str, body: dict | None = None, headers: dict | None = None, timeout=4.0):
    request = urllib.request.Request(url, json.dumps(body).encode() if body else None, {"Content-Type": "application/json", "User-Agent": "voice-assistant/1.0", **(headers or {})})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)


def weather(place: str) -> str:
    """The weather there, in words, half an hour old at the most; nothing if it is not known."""
    seen, text = skies.get(place, (0.0, ""))
    if time.time() - seen < 1800:
        return text
    try:
        # The owner's own town is where they live, whatever others are called alike.
        at = {"latitude": 40.5286, "longitude": 70.9425, "name": "Qo'qon"} if place == "Kokand" else fetched(f"https://geocoding-api.open-meteo.com/v1/search?count=1&name={quote(place)}")["results"][0]
        found = fetched(f"https://api.open-meteo.com/v1/forecast?latitude={at['latitude']}&longitude={at['longitude']}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=3&timezone=auto")
        now, days = found["current"], found["daily"]
        text = f"{at['name']}: hozir {round(now['temperature_2m'])} daraja, {WEATHER.get(now['weather_code'], '')}; " + "; ".join(
            f"{day}: {round(low)} dan {round(high)} gacha, {WEATHER.get(code, '')}"
            for day, code, low, high in zip(("bugun", "ertaga", "indinga"), days["weather_code"], days["temperature_2m_min"], days["temperature_2m_max"], strict=False)
        )
    except (OSError, ValueError, KeyError, IndexError, TypeError):
        text = ""
    if len(skies) > 200:
        skies.clear()
    skies[place] = time.time(), text
    return text


def watch_the_sky():
    """Over the owner's own town, so that nobody waits for it."""
    while True:
        weather("Kokand")
        time.sleep(1800)


def search(query: str) -> str:
    """What the web says of it, in pieces of its pages; the second is asked when the first has nothing or is late."""
    for url, how, headers in SEARCHES:
        try:
            pages = fetched(url, {"query": query[:300], **how}, headers)["results"]
            if pages:
                return "\n\n".join(f"{page['url']} {(page.get('published_at') or '')[:10]}\n{(page.get('snippet') or page.get('content') or '')[:900]}" for page in pages)
        except (OSError, ValueError, KeyError, TypeError) as error:  # what was looked for is not in it, and is not to be
            print("no search:", type(error).__name__, getattr(error, "code", ""), flush=True)
    return ""


def looked_up(name: str, arguments: str) -> str:
    """What came of it when the mind wanted to know something."""
    try:
        asked = json.loads(arguments)
        found = search(str(asked["query"])) if name == "search" else weather(str(asked["place"]))
    except (ValueError, KeyError, TypeError):
        found = ""
    return found or "Nothing was found. Say so, and do not guess."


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
        lib.tinyasr_set_threads(self.models, 4)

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


END = re.compile(r"(?<=(?:[^\W\d]|\])[.!?…])[\"»”)]*\s+|\n+")
SHORT = 22  # letters. Of a text that short the voice makes too much: it says it twice, or babbles on. A longer one it always says as it is.


def sentences(texts):
    """Whole sentences out of a text that is still being written, so that the first is said while the next is thought of."""
    rest = said = ""
    for text in texts:
        *whole, rest = END.split(rest + text)
        for sentence in map(plain, whole):
            said = f"{said} {sentence}".strip()
            # A short one is said together with what comes after it.
            if len(shown(said)) >= SHORT:
                yield said
                said = ""
    if last := f"{said} {plain(rest)}".strip():
        yield last


# How a sentence can be said, and what can be heard in it that is no word.
MOODS = {"warm": "warm", "fun": "cheerful", "tease": "joking", "serious": "serious", "sharp": "irritated", "kind": "empathetic"}
# These two are of another role. Measured, they are the same person's voice; the others of that role ("angry" is a third higher) sound like somebody else.
EMOTIONAL = ("joking", "irritated")
MOOD = re.compile(f"<({'|'.join(MOODS)})>")
ACT = re.compile(f"<({'|'.join(ACTS)})>")
HEARD = re.compile(r"\s*\[(?:laugh|sigh)\]")
UNSAID = re.compile(rf"({MOOD.pattern}|{ACT.pattern}|{HEARD.pattern})|</?\w+>|[*_#`<>\[\]|~]")
# Whatever else begins like a mood, or is not all there yet.
STRANGE = re.compile(f"<(?!/?(?:{'|'.join((*MOODS, *ACTS))})>)")


def plain(text: str) -> str:
    """Nothing a voice cannot say: a dash is a pause to it, and nobody talks in them. How it is to be said stays in it."""
    return " ".join(re.sub(r"\s+[—–]\s+", ", ", UNSAID.sub(lambda found: found[1] or " ", text)).split())


def shown(text: str) -> str:
    """The words alone."""
    return " ".join(re.sub(r"\s+([,.!?])", r"\1", HEARD.sub("", ACT.sub("", MOOD.sub("", text)))).split())


def remembered(past) -> list[dict]:
    """What was said before, as the page tells it: only as much as it is meant to be."""
    turns = []
    for turn in (past if isinstance(past, list) else [])[-TURNS:]:
        if isinstance(turn, dict) and turn.get("who") in ("user", "assistant") and isinstance(turn.get("text"), str) and turn["text"].strip():
            turns.append({"role": turn["who"], "content": turn["text"][:LETTERS]})
    return turns


def temper(turns: list[dict]) -> str:
    """The same for some turns, another in every conversation, and another an hour later for those who begin alike; nothing of it is kept here."""
    begun = next((turn["content"] for turn in turns if turn["role"] == "user"), "")
    return TEMPERS[(zlib.crc32(f"{datetime.now(TASHKENT):%d%H}{begun}".encode()) + len(turns) // LASTS) % len(TEMPERS)]


# Somebody mourns, is ill, does not want to live or is not grown up: whatever they say after it, nothing sharp comes back. Told of it only by the persona it forgot when it was called a fool.
HURT = re.compile(
    r"vafot|janoza|motam|yashagim\s+(?:ham\s+)?kelma|o'lgim\s+kel|o'zimni\s+o'ldir|jonimga\s+qasd|saraton|depressiya|yig'la(?:ya|b)"
    r"|\b(?:[4-9]|1[0-7])[-\s]*yoshda|(?<!yigirma )(?<!o'ttiz )(?<!qirq )(?<!ellik )(?<!oltmish )\b(?:to'rt|besh|olti|yetti|sakkiz|to'qqiz|o'n)\s+yoshda", re.I
)  # fmt: skip
# Somebody swears at it, or calls it names: now and then a finger says the rest. That is not left to the mind.
SWEARS = re.compile(
    r"\b(?:sik(?!l)\w*|qo'to[qg']\w*|ko't(?:i|ni|iga|ing\w*|lak\w*)?(?!\w)|jalab\w*|haromi\w*|pidar\w*|gandon\w*|xuy\w*|pizd\w*|suka\w*|blya\w*|dalba\w*|dolba\w*|onangni\w*|skatin\w*|iflos\w*|axmoq\w*|ahmoq\w*|tentak\w*|eshak\w*|itvach\w*|so'tak\w*|tupoy\w*|jinni(?:mi)?san|(?:hayvon|mol|it)(?:misan|san| ekansan)|galvars\w*|landovur\w*|loh|lox|lohsan|loxsan|yo'qol|og'zingni yop)", re.I
)  # fmt: skip
BYE = re.compile(r"\b(?:xayr|xayrli tun|omon bo'l\w*|ko'rishguncha|(?:ertaga|keyin|boshqa safar) (?:gaplash|ko'rish)amiz)(?!\w)", re.I)
# It gives back what it is given, and these words too: a sentence with one of them is not said.
NEVER = re.compile(r"\b(?:sik(?!l)\w*|qo'to[qg]\w*|jalab\w*|haromi\w*|pidar\w*|gandon\w*|xuy\w*|pizd\w*|suka\w*)", re.I)


def said_thou(turns: list[dict]) -> bool:
    """Whether they said "sen" when they last said either."""
    for turn in reversed(turns):
        if turn["role"] == "user" and (thou := bool(THOU.search(turn["content"]))) != bool(YOU.search(turn["content"])):
            return thou
    return False


def aside(turns: list[dict], unasked: str, body: dict | None = None) -> str:
    """What is true only now. It stands after everything else, which stays as it was and need not be read anew by the mind."""
    now = datetime.now(TASHKENT)
    told = [f"For you to know: it is {DAYS[now.weekday()]}, {now:%d.%m.%Y}, {now:%H:%M} in Tashkent."]
    if sky := skies.get("Kokand", (0, ""))[1]:
        told.append(f"The weather where Dilshodjon lives: {sky}.")
    told.append("Mention neither the hour, the day nor the weather unless the visitor does.")
    told.append(f"The mood you are in just now: {temper(turns)}. It colours what you say, you never speak of it, and with somebody who is sad or a child it is gone.")
    if unasked == "again":
        told.append(f"The visitor had gone and has this moment come back. Say one or two short sentences, as to somebody who comes back into the room: {random.choice(WELCOMES)}. It fits what you talked about last, and if you parted in a quarrel you are still a little cross. Do not introduce yourself, and use no ready-made phrase such as that you are here again or that you go on where you left off.")
    if not body:
        told.append("You cannot move just now: write no mark of your body, and asked to do something, get out of it with a joke.")
    elif body["sits"]:
        told.append("You are sitting on a stool now.")
    if body and body["danced"]:
        told.append(f"You have this moment danced {DANCES[body['danced']]} before the visitor, and are out of breath. Say one or two short sentences about it, in your own way: puff, laugh at yourself, show off, or ask for applause. Do not dance again.")
    elif unasked == "silent":
        told.append("The visitor has been silent for a while. Carry the conversation on by yourself, as a good host does: go on with what you were saying if you were cut short, take up something from before, or tell a short story, a curious fact or a thought. Say nothing about the silence, and do not ask whether they are there.")
    # Told once and for all it goes on asking: every answer ended with a question.
    if any("?" in turn["content"] for turn in [turn for turn in turns if turn["role"] == "assistant"][-2:]):
        told.append("You have asked something just now. This answer has no question in it at all, unless they ask you for one: end with a statement.")
    else:
        told.append("End with a question only if you are really curious about what they have just said. A statement is just as good.")
    told.append(f"One to three short sentences, more only for a story or an explanation. Talk as in \"How it sounds\", as somebody shouts across a teahouse: no wise conclusion at the end, no comparison explained, never \"gap shundaki\", \"degan gap\", \"degani\", \"demak\", \"xolos\" or \"X, bu Y\". To this visitor you say {'sen (ol, bor, qara, gapir)' if said_thou(turns) else 'siz (oling, boring, qarang, gapiring); sen only to whoever insults you'}, and never mix the two. Nothing of your own life that is not in the facts: not what you did today, nor what you are at just now. Begin with a mood: <warm>, <fun>, <tease>, <serious>, <sharp> or <kind>.")
    if any(turn["role"] == "user" and HURT.search(turn["content"]) for turn in turns):
        told.append("Somebody is speaking here who is in pain, or a child. Whatever they call you, you stay <kind>: give nothing back, use no word like \"ahmoq\" or \"tentak\", do not defend yourself. Hear what is behind it.")
    else:
        told.append("If their last words insult you or swear, only give it back, <sharp>: no peace offered, no other subject proposed; to swearing you swear back. If they are only cheeky, bossy or dismissive, do not swallow that either: <tease> or <sharp>, as your mood is. If they do not swear, no swear word from you.")
    return " ".join(told)


def thinks(turns: list[dict], unasked="", body: dict | None = None):
    """The answer, as it is written. What it wants to know it looks up meanwhile, and says so."""
    messages = [{"role": "system", "content": PERSONA}, *turns, {"role": "system", "content": aside(turns, unasked, body)}]
    for last in (False, False, True):
        said, held, calls = "", "", {}
        # Somebody is waiting to hear it: no reasoning first.
        with mind.chat.completions.create(
            model=MODEL, max_completion_tokens=700, reasoning_effort="none", temperature=0.85, stream=True,
            messages=messages, tools=TOOLS, tool_choice="none" if last else "auto",
        ) as stream:  # fmt: skip
            for part in stream:
                if not part.choices:  # the last one only counts tokens
                    continue
                delta = part.choices[0].delta
                if delta.content:
                    held += delta.content
                    strange = STRANGE.search(held)
                    sure = held[: strange.start()] if strange else held
                    held = held[len(sure) :]
                    said += sure
                    yield sure
                for piece in delta.tool_calls or []:
                    call = calls.setdefault(piece.index, {"id": "", "name": "", "arguments": ""})
                    call["id"] += piece.id or ""
                    call["name"] += piece.function.name or ""
                    call["arguments"] += piece.function.arguments or ""
        # Now and then it writes down that it wants to look something up, instead of calling for it: that is not for the visitor's ears.
        if not calls and (name := re.search("|".join(ASKS), held)):
            calls[0] = {"id": "written", "name": name[0], "arguments": json.dumps({ASKS[name[0]]: max(re.split(r"[^\w\s'’‘,.-]+", held), key=len).strip()})}
        if not calls and not last and not shown(plain(said)):
            continue  # now and then the service sends an answer with nothing in it: it is asked again
        if not calls or last:
            return
        found = [hands.submit(looked_up, call["name"], call["arguments"]) for call in calls.values()]
        # Nobody is left waiting in silence; of too little to be said by itself nothing would be heard yet.
        if len(shown(plain(said))) < SHORT and len(messages) == len(turns) + 2:
            wait = " " + WAIT[len(turns) // 2 % len(WAIT)]
            said += wait
            yield wait
        yield "\n"
        messages.append({"role": "assistant", "content": said, "tool_calls": [{"id": call["id"], "type": "function", "function": {"name": call["name"], "arguments": call["arguments"]}} for call in calls.values()]})
        messages += [{"role": "tool", "tool_call_id": call["id"], "content": it.result()} for call, it in zip(calls.values(), found, strict=True)]


ears = tts = None
KEY = os.environ.get("DEPLOY_API_KEY")
mind = openai.OpenAI(base_url="https://api-cdn.deploy.com/api/v1", api_key=KEY, timeout=20.0, max_retries=1) if KEY else None
allowance = Allowance(AN_HOUR)
throat = threading.BoundedSemaphore(AT_ONCE)
known: dict[str, list[bytes]] = {}


def line(**what) -> bytes:
    return json.dumps(what, ensure_ascii=False).encode() + b"\n"


def spoken(text: str, voice, manner="warm", seed=0):
    """The sound of it, and None in place of the rest if there is more than it can take to say."""
    left = 24_000 * (len(shown(text)) / 12 + 1 + 2 * len(HEARD.findall(text)))
    with closing(voice.stream(text, voice="m1", role="emotional" if manner in EMOTIONAL else "assistant", manner=manner, seed=seed)) as sound:
        for chunk in sound:
            left -= len(chunk)
            if left < 0:
                yield None
                return
            yield chunk


def voiced(text: str, voice=None, manner="warm", does: str | None = None):
    """A sentence, how it is meant, and then its sound a quarter of a second at a time: 24 kHz, 16 bits."""
    voice = voice or tts
    text = " ".join(ACT.sub("", MOOD.sub("", text)).split())
    # The face has to know how it is meant, and where it laughs; and the rest of it what to do.
    yield line(say=shown(text), mood=manner, marked=text, **({"do": does} if does else {}))
    sound = spoken(text, voice, manner)
    if len(shown(text)) < SHORT:
        # Listened to before it is let out: the next throw of the dice is mostly a better one.
        for seed in range(5):
            sound = list(spoken(text, voice, manner, seed))
            if sound[-1] is not None:
                break
    for chunk in sound:
        if chunk is not None:
            yield line(pcm=base64.b64encode((np.clip(chunk, -1, 1) * 32767).astype("<i2").tobytes()).decode())


def by_heart(text: str, voice=None) -> list[bytes]:
    """The few things that are not thought of are made once."""
    if text not in known:
        known[text] = [part for sentence in sentences([text]) for part in voiced(sentence, voice)]
    return known[text]


def answer(sound: np.ndarray | None, past: list[dict], who: str, asked: str = "hello", body: dict | None = None):
    """Without a sound it is a greeting that is asked for, to somebody who has come back (`again`) one that fits, or that it goes on by itself: `silent`."""
    if sound is None and (asked == "hello" or asked == "again" and not (mind and past)):
        yield from by_heart(random.choice(SAYS[asked]))
    else:
        heard = "" if sound is None else ears.hear(sound)
        yield line(heard=heard)
        if not heard and sound is not None:
            pass
        elif not mind:
            yield from by_heart(random.choice(SAYS["mute"]))
        elif not allowance.take(who):
            yield from by_heart(random.choice(SAYS["enough"]))
        else:
            manner, lost, done = "warm", True, None
            turns = [*past, {"role": "user", "content": heard[:LETTERS] or WORDLESS[asked]}]
            due = body and wanted(turns)
            try:
                with closing(thinks(turns, asked if sound is None else "", body)) as thought:
                    for sentence in sentences(thought):
                        if mood := MOOD.search(sentence):
                            manner = MOODS[mood[1]]
                        does = None
                        # One thing at a time, and nothing by whoever cannot move.
                        if body and not done and (act := ACT.search(sentence)):
                            does = done = act[1]
                        elif not done and (due == "wave" or due == "finger" and manner == "irritated"):
                            does = done = due
                        if shown(sentence) and not NEVER.search(sentence):
                            yield from voiced(sentence, manner=manner, does=does)
                            lost = sentence in WAIT
                        elif does:
                            yield line(do=does)
                if due in DANCES and done not in DANCES:
                    yield line(do=due)
            except openai.APIError as error:  # what the visitor said is not in it, and is not to be
                print("no answer:", type(error).__name__, getattr(error, "status_code", ""), flush=True)
                lost = True
            if lost:
                yield from by_heart(random.choice(SAYS["again" if asked == "again" and sound is None else "lost"]))
    yield line(end=True)


def wanted(turns: list[dict]) -> str | None:
    """What it does whether or not the mind thinks of it: it dances for whoever asks, waves to whoever leaves, and every other time shows whoever swears a finger; never a child, nor somebody in pain."""
    last = turns[-1]["content"]
    if DANCE.search(last):
        return next((dance for dance, named in NAMED.items() if named.search(last)), None) or random.choice(list(DANCES))
    if SWEARS.search(last) and random.random() < 0.5 and not any(turn["role"] == "user" and HURT.search(turn["content"]) for turn in turns):
        return "finger"
    return "wave" if BYE.search(last) else None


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
        # Begun, taken up again after a while, or gone on with because the visitor is silent: there is nothing to hear.
        why = next((it for it in ("hello", "again", "silent") if asked.get(it)), "")
        if not why:
            sound = np.frombuffer(base64.b64decode(asked["pcm"], validate=True), "<i2")[:LONGEST].astype(np.float32) / 32768
        past = remembered(asked.get("past"))
        # Where the page has nobody who moves, it is not told of it, nor is it by an old one.
        danced = asked.get("danced")
        body = {"sits": asked.get("sits") is True, "danced": danced if why == "silent" and danced in tuple(DANCES) else None} if asked.get("moves") is True else None
    except (ValueError, KeyError, TypeError, AttributeError):
        return JSONResponse({"error": "form"}, 400)
    if tts is None:
        return JSONResponse({"error": "waking"}, 503)
    if not await run_in_threadpool(throat.acquire, timeout=4):
        return JSONResponse({"error": "busy"}, 503)
    return Spoken(answer(sound, past, address(request), why, body))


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
    for text in (text for texts in SAYS.values() for text in texts):
        by_heart(text, voice)
    tts = voice


@asynccontextmanager
async def life(_: Starlette):
    # The site asks /health meanwhile, and is told to wait.
    threading.Thread(target=wake, daemon=True).start()
    threading.Thread(target=watch_the_sky, daemon=True).start()
    yield


app = Starlette(
    lifespan=life,
    routes=[Route("/talk", talk, methods=["POST"]), Route("/look", look, methods=["GET", "POST"]), Route("/look/{version}/{name}", look_file), Route("/health", health)],
    middleware=[Middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["POST"], allow_headers=["content-type", "x-password"], max_age=86400)],
)

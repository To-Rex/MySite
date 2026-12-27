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
SIGNS = ("turn", "sit", "stand", "tea", "heart", "wave", "thumb", "clap", "forehead", "shrug", "watch", "stretch")


def bidding(words: str) -> re.Pattern:
    """Those words, where a verb in them that ends in "!" is an order in whatever way people give one: "ko'tar", "ko'targin", "ko'tarib ber", "ko'tara olasanmi"; and not "ko'tarma" or "ko'tardim"."""
    order = r"(?:ing(?:iz)?(?:lar)?|ng|gin|chi|-chi|vor(?:ing|gin)?|a?\s?qol(?:ing|gin)?|(?:i?b|p)\s+(?:ber|ko'rsat|qo'y|tur|ko'r|yubor|ol)(?!ma)\w*|(?:i?b|p)(?=\s*;|\s+(?:o'tir|yot|yugur|yur|sakra))|a\s+ol(?:asan|asiz|ay)\w*|[sm]ang(?:iz)?(?:-?chi)?)*(?!\w)"
    return re.compile(re.sub(r"(?<=[\w)])!", lambda _: order, words), re.I)


# A word or three between what is moved and what is done with it, but not where another order begins or ends.
NEAR = r"(?:\s+(?!qo'l|ko'tar|tush[iu]r|cho'z|uzat|qo'y|qara|yot|tur\b|o'tir|o'?g'?i?ri|bur|(?:va|keyin|so'ng)\b)[\w'-]+){0,3}?\s+"
ARM, HEAD, EYE, LEG = r"\bqo'l\w*", r"\b(?:bosh|kalla)\w*", r"\bko'z\w*", r"\boyo[qg]'?\w*"
BOTH, LEFTS = r"(?:\bikk\w+\s+qo'l\w*|\bqo'llar\w*|\bqo'l\w*\s+ikk\w+)", r"\bchap\s+qo'l\w*"
SIDE = r"\w*(?:\s+(?:tomon|yo[qn]|taraf)\w*)?(?:\s+(?:bir|sekin|tez|endi|yana|to'liq))?"
TO_LEFT, TO_RIGHT, BEHIND = rf"\bchap{SIDE}", rf"\bo'?ng{SIDE}", rf"\borqa{SIDE}"
ROUND = r"(?:o'?g'?i?ri?l|o'gir|buril|bur|qayril|aylan)!"
UPWARD, ASIDE, AHEAD = r"(?:(?:tepa|yuqori)\w*\s+(?:qil|cho'z)|ko'tar)!", r"(?:yon\w*(?:\s+tomon\w*)?|keng\w*)\s+(?:och|yoz|yoy|cho'z|uzat|ko'tar|qil|tut)!|\s*(?:yoz|yoy)!", r"(?:(?:old|menga|ro'para)\w*\s+(?:tomon\w*\s+)?(?:cho'z|uzat|ko'tar|qil|tut)|cho'z|uzat|ber)!"
DOWNWARD = r"(?:tush[iu]r|(?:past|yon)\w*\s+(?:qil|tush[iu]r))!"
END = r"(?=\s*(?:[.,!?;…]|$))"
# What it does with its body when it is told to, as `ORDERS` in src/lib/acts.ts has it: what that is, and how people say it. Where two fit, the first is meant.
ORDERS = {
    "lowerleft": ("your left arm goes down again", bidding(rf"{LEFTS}{NEAR}?\s*{DOWNWARD}")),
    "lowerright": ("your right arm goes down again", bidding(rf"\bo'?ng\s+qo'l\w*{NEAR}?\s*{DOWNWARD}")),
    "lower": ("your arms go down again", bidding(rf"{ARM}{NEAR}{DOWNWARD}")),
    "hips": ("hands on your hips", bidding(rf"{ARM}{NEAR}?\s*bel\w*\s+(?:qo'y|tira)!")),
    "behind": ("hands behind your back", bidding(rf"{ARM}{NEAR}?\s*orqa\w*\s+(?:qil|qo'y|yashir|tut)!")),
    "belly": ("hands on your belly", bidding(rf"\bqor(?:in|n)\w*{NEAR}(?:ushla|sila|qo'y)!")),
    "cross": ("arms crossed on your chest", bidding(rf"{ARM}{NEAR}(?:chalishtir|qovushtir|bog'la)!")),
    "hide": ("your hands before your face", bidding(rf"\b(?:yuz|bet|bash?ara)\w*(?:\s+qo'l\w*(?:\s+bilan)?)?\s+(?:yop|berkit|to's|yashir)!|{EYE}\s+qo'l\w*\s+(?:bilan\s+)?(?:yop|berkit|to's)!")),
    "chin": ("a hand to your chin", bidding(rf"\biya[kg]\w*{NEAR}(?:ushla|sila|qashi|qo'y)!")),
    "wide": ("both arms out to the sides", bidding(rf"{BOTH}{NEAR}{ASIDE}|\bquchog'?\w*(?:\s+keng)?\s+och!")),
    "leftside": ("your left arm out to the side", bidding(rf"{LEFTS}{NEAR}{ASIDE}")),
    "rightside": ("your right arm out to the side", bidding(rf"{ARM}{NEAR}{ASIDE}")),
    "forth": ("both arms stretched out before you", bidding(rf"{BOTH}{NEAR}{AHEAD}")),
    "leftforth": ("your left arm stretched out before you", bidding(rf"{LEFTS}{NEAR}{AHEAD}")),
    "rightforth": ("your right hand stretched out to them", bidding(rf"{ARM}{NEAR}{AHEAD}")),
    "hands": ("both arms straight up", bidding(rf"{BOTH}{NEAR}{UPWARD}")),
    "left": ("your left arm straight up", bidding(rf"{LEFTS}{NEAR}{UPWARD}")),
    "right": ("your right arm straight up", bidding(rf"{ARM}{NEAR}{UPWARD}")),
    "tiltleft": ("your head tilted to your left", bidding(rf"{HEAD}{NEAR}?\s*(?:chap\w*{NEAR}(?:eg|og'dir|qiyshaytir)|qiyshaytir)!")),
    "tiltright": ("your head tilted to your right", bidding(rf"{HEAD}{NEAR}?\s*o'?ng\w*{NEAR}(?:eg|og'dir|qiyshaytir)!")),
    "nod": ("you nod", bidding(rf"{HEAD}{NEAR}(?:qimirlat|irg'a|silkit|egib qo'y)!")),
    "shake": ("you shake your head: no", bidding(rf"{HEAD}{NEAR}chayqa!")),
    "lookback": ("you look behind you over your shoulder", bidding(rf"{BEHIND}\s+qara!")),
    "leftward": ("you look to your left", bidding(rf"{TO_LEFT}\s+(?:{HEAD}\s+)?qara!|{HEAD}(?:\s+\w+)?\s+{TO_LEFT}\s+(?:{ROUND}|qil!)|{TO_LEFT}\s+{HEAD}\s+{ROUND}")),
    "rightward": ("you look to your right", bidding(rf"{TO_RIGHT}\s+(?:{HEAD}\s+)?qara!|{HEAD}(?:\s+\w+)?\s+{TO_RIGHT}\s+(?:{ROUND}|qil!)|{TO_RIGHT}\s+{HEAD}\s+{ROUND}")),
    "up": ("you look up", bidding(rf"\b(?:tepa|yuqori|osmon|shift)\w*\s+qara!|{HEAD}{NEAR}ko'tar!|{HEAD}\s+orqa\w*\s+(?:qil|tashla)!")),
    "down": ("you look down", bidding(rf"\b(?:past|yer|pol|oyoq|oyog')\w*\s+qara!|{HEAD}{NEAR}(?:eg|tushir)!|{HEAD}\s+past\w*\s+qil!")),
    "front": ("you turn to face them again, and look at them", bidding(rf"\b(?:menga|biz(?:ga)?|bu\s+(?:yoq|tomon)\w*|old(?:inga|\s+tomon\w*)|to'g'ri(?:ga)?|kameraga)\s+(?:qara!|{ROUND})|\bto'g'ri\s+tur!|\b(?:joy|avvalgi\s+holat)\w*\s+qayt!")),
    "faceback": ("you turn your whole body round, with your back to them", bidding(rf"(?:{BEHIND}|\bteskari)\s+(?:{ROUND}|tur!)|\borqang\w*\s+(?:qil|ko'rsat)!|\bteskari\s+qara!|\b180\s+gradus\w*\s+{ROUND}")),
    "faceleft": ("you turn your whole body to your left", bidding(rf"{TO_LEFT}\s+(?:\w+\s+)?(?:{ROUND}|tur!)")),
    "faceright": ("you turn your whole body to your right", bidding(rf"{TO_RIGHT}\s+(?:\w+\s+)?(?:{ROUND}|tur!)")),
    "back": ("you turn your back on them, offended, arms crossed, and after a while turn round again", None),
    "lie": ("you lie down on the floor, on your back", bidding(rf"\b(?:yer|pol|gilam|orqa|chalqancha)\w*\s+(?:cho'zilib\s+)?(?:yotib\s+ol|yot|cho'zil)!|\b(?:yotib\s+ol|cho'zilib\s+(?:yot|ol)|cho'zil)!|\byot!{END}")),
    "floor": ("you sit down on the floor, your legs crossed", bidding(r"\b(?:yer|pol|gilam)\w*\s+(?:chordana\s+(?:qurib\s+)?)?o'tir!|\bchordana\s+(?:qurib\s+)?(?:o'tir|qur)!")),
    "kneel": ("you kneel", bidding(r"\btiz\w*\s+(?:cho'k|tur|o'tir)!|\bcho'kkalab\s+o'tir!|\b(?:cho'kkala|cho'kka\s+tush)!")),
    "open": ("your eyes open again", bidding(rf"{EYE}{NEAR}och!")),
    "eyes": ("your eyes shut for a while", bidding(rf"{EYE}{NEAR}yum!")),
    "wink": ("you wink", bidding(rf"{EYE}{NEAR}qis!")),
    "nose": ("a finger to your nose", bidding(rf"\bbur(?:un|n)\w*{NEAR}(?:ushla|teg|tekkiz|ko'rsat|qashi)!")),
    "ear": ("a hand to your ear", bidding(rf"\bqulo[qg]'?\w*{NEAR}(?:ushla|teg|tort|ko'rsat|qashi)!")),
    "head": ("a hand on your head", bidding(rf"{HEAD}{NEAR}(?:ushla|sila|qashi)!|{ARM}\s+{HEAD}\s+qo'y!")),
    **{
        name: (f"{many} finger{'s' if n else ''} shown", bidding(rf"\b(?:{uz})\s+(?:ta\s+)?barmo[qg]'?\w*{NEAR}(?:ko'rsat|ko'tar|och)!"))
        for n, (name, many, uz) in enumerate((("one", "one", "bir|bitta"), ("two", "two", "ikki|ikkita"), ("three", "three", "uch|uchta"), ("four", "four", "to'rt|to'rtta"), ("five", "all five", "besh|beshta|hamma")))
    },
    "fist": ("a fist", bidding(r"\bmusht\w*(?:\s+\w+)?\s+(?:tug|qil|ko'rsat)!")),
    "bow": ("a bow", bidding(r"\bta'zim\s+(?:qil|bajo keltir)!")),
    "bend": ("you bend down to your feet, and up again", bidding(rf"\b(?:egil|engash|bukil)!|{LEG}(?:\s+qo'l\w*)?{NEAR}(?:teg|tegiz|tekkiz)!|\btizza\w*(?:\s+qo'l\w*)?{NEAR}(?:ushla|teg|tegiz|tekkiz)!")),
    "squat": ("you squat down and get up", bidding(r"\bcho'nqay!|\bo'tirib[\s-]+tur!")),
    "jump": ("a jump", bidding(r"\bsakra!")),
    "rightleg": ("you stand on your left leg, the right knee up", bidding(rf"\bo'?ng\s+oyo[qg]'?\w*{NEAR}ko'tar!")),
    "leg": ("you stand on one leg, the left knee up", bidding(rf"{LEG}{NEAR}ko'tar!|\bbir\s+oyoq\w*\s+tur!")),
    "run": ("you run on the spot", bidding(r"\b(?:yugur|chop)!")),
    "walk": ("a few steps forward and back", bidding(r"\byurib\s+(?:ber|ko'rsat)\w*|\bqadam\s+(?:tashla|bos)!|\b(?:oldinga|bu yoqqa|berga)\s+(?:yur|kel)!")),
    "salute": ("a soldier's salute", bidding(r"\bchest\s+ber!")),
    "flex": ("you show your biceps", bidding(r"\b(?:muskul|bitseps|bilag)\w*(?:\s+\w+)?\s+(?:ko'rsat|qil)!")),
    "tongue": ("you stick your tongue out", bidding(r"\btil\w*(?:\s+\w+)?\s+(?:chiqar|ko'rsat)!")),
    "mouth": ("your mouth wide open", bidding(r"\bog'z\w*(?:\s+\w+)?\s+och!")),
    "smile": ("a broad smile", bidding(r"\b(?:jilmay|iljay|tabassum\s+qil|kul)!")),
}  # fmt: skip
# And what of its signs is told it now and then.
TOLD = {name: it for name, it in ORDERS.items() if it[1]} | {
    "turn": ("you turn once right round", bidding(r"\baylan!|\baylanib")),
    "sit": ("you sit down on a stool", bidding(r"\bo'tir!")),
    "stand": ("you stand up", bidding(r"(?<!b )(?<!jim )(?<!shunday )\btur!")),
    "tea": ("you drink a bowl of tea", bidding(r"\bchoy\w*\s+ich!")),
    "clap": ("you clap", bidding(r"\b(?:qarsak|chapak)\s+chal!")),
    "wave": ("you wave", bidding(rf"{ARM}\s+(?:silki|silkit)!")),
    "heart": ("a hand on your heart", bidding(rf"{ARM}{NEAR}?\s*(?:ko'k[sr]|yura[kg])\w*\s+qo'y!")),
    "shrug": ("you shrug", bidding(r"\byelka\w*\s+(?:qis|uchir)!")),
    "thumb": ("your thumb up", bidding(r"\b(?:layk|bosh\s+barmo[qg]'?\w*)\s+(?:bos|qo'y|ko'rsat|ko'tar)!")),
    "stretch": ("you stretch", bidding(r"\bkerish!")),
}
# "Chapga!" alone: turned that way, or looking if it was looks they spoke of.
BARE = re.compile(rf"(?:(?<![^.,!?;…])|\b(?:keyin|endi|va|so'ng|yana))\s*(?:(chap)|(o'?ng)|(orqa))(?:\s+tomon\w*|ga){END}", re.I)
SLEEP, WAKES = bidding(rf"\buxla!{END}"), bidding(r"\buyg'on!")
MOST = 4  # orders in one breath
# What it answers with that does not want to do what it is told.
REFUSES = ("shake", "cross", "back", "shrug", "forehead", "watch", "stretch", "wink", "tongue")
ACTS = (*DANCES, *SIGNS, *ORDERS)
# Why somebody does not do what they are told, for this once.
UNWILLING = (
    "you are too lazy just now, and say so without shame",
    "you ask what you would get for it",
    "you are nobody's puppet, and tell them so, laughing",
    "you tell them to do it themselves first",
    "you put it off with a silly excuse",
    "you act as if you had not heard, and talk of something else",
    "you want to be asked nicely",
    "you are stubborn, and shake your head: <shake>",
    "you cross your arms: <cross>",
    "you act offended and turn your back on them: <back>",
)
PLEASE = re.compile(r"\b(?:iltimos\w*|jon(?:im|gina)?|aka(?:jon)?|jigar\w*|xo'p\s+deng|marhamat|malol\s+kelma\w*|mumkinmi|ol(?:asan|asiz)mi)\b", re.I)
BOSSY = re.compile(r"\b(?:tez\w*|darrov|hoziroq|buyur\w*|majbur\w*|gap\s+bo'lishi\s+mumkin\s+emas|bo'l(?:sang)?-?chi)\b", re.I)
# Something of a body: an order that is not known here, perhaps.
BODY = re.compile(r"\b(?:qo'l|oyo[qg]|bosh|kalla|ko'z|quloq|qulog'|bur(?:un|n)|barmo[qg]|musht|til(?:ing)|og'z|tizza|yelka|bel(?:ing)|orqa(?:ng)|gavda|tana)\w*", re.I)
SORRY = re.compile(r"\b(?:kechir\w*|uzr\w*|yarash\w*|hazil\w*)\b", re.I)
# They want to see it dance, by one of these; and it does, even if it only talks of it.
DANCE = re.compile(
    r"\b(?:o'?ynab|(?:raqs|o'yin)(?:ga)?\s+tushib|raqs\s+qilib)\s+(?:ber|ko'rsat)(?:a\s+ol\w*|a?(?:san|siz)\w*|may\w*|ing\w*|gin|chi|\s?a?qol\w*|sang\w*)?(?!\w)"
    r"|\bo'yna(?:ng|gin|chi|\s?qol\w*)?(?:lar|chi)?(?!\w)|\b(?:raqs|o'yin)(?:ga)?\s+(?:tush|qil)(?:ing|gin|chi|\s?a?qol\w*)*(?!\w)", re.I
)  # fmt: skip
NAMED = {"lazgi": re.compile(r"lazgi|xorazm", re.I), "polka": re.compile(r"polka|andijon", re.I), "modern": re.compile(r"zamonaviy|modern|disko|hip|rep\b|breyk", re.I)}
# How it can be, as `POSTURES` and `FACINGS` in src/lib/acts.ts have it.
STANDS = {"stand": "stand there", "sit": "sit on a stool", "floor": "sit on the floor", "kneel": "kneel on the floor", "lie": "lie on the floor, on your back"}
FACES = {"front": "", "left": ", turned to your left, so that they see you from the side", "back": ", with your back to them", "right": ", turned to your right, so that they see you from the side"}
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
PERSONA = (HERE / "persona.txt").read_text().replace("{facts}", (HERE / "facts.txt").read_text()).replace("{orders}", "; ".join(f"<{name}> {what}" for name, (what, _) in ORDERS.items()))
# What everything that can be chosen on the page looks like, in words, as tests/unit/voiceLooks.test.ts writes it.
SEEN = json.loads((HERE / "looks.json").read_text())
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
# It has no whisper and no shout: the page makes them of what it gets (src/lib/throat.ts). Whoever shouts is a third higher, and that is how it is angry.
LOUD = {"whisper": "empathetic", "shout": "angry"}
# These are of another role. Measured, the first two are the same person's voice; the others of that role sound like somebody else, which nobody minds in a shout.
EMOTIONAL = ("joking", "irritated", "angry")
MOOD = re.compile(f"<({'|'.join((*MOODS, *LOUD))})>")
ACT = re.compile(f"<({'|'.join(ACTS)})>")
HEARD = re.compile(r"\s*\[(?:laugh|sigh)\]")
UNSAID = re.compile(rf"({MOOD.pattern}|{ACT.pattern}|{HEARD.pattern})|</?\w+>|[*_#`<>\[\]|~]")
# Whatever else begins like a mood, or is not all there yet.
STRANGE = re.compile(f"<(?!/?(?:{'|'.join((*MOODS, *LOUD, *ACTS))})>)")


def plain(text: str) -> str:
    """Nothing a voice cannot say: a dash is a pause to it, and nobody talks in them. How it is to be said stays in it."""
    return " ".join(re.sub(r"\s+[—–]\s+", ", ", UNSAID.sub(lambda found: found[1] or " ", text)).split())


def shown(text: str) -> str:
    """The words alone."""
    return " ".join(re.sub(r"\s+([,.!?])", r"\1", HEARD.sub("", ACT.sub("", MOOD.sub("", text)))).split())


def known_looks(sent) -> dict[str, str]:
    """How the page says it looks, as far as that is anything there is."""
    return {kind: sent[kind] for kind, its in SEEN.items() if isinstance(sent.get(kind), str) and sent[kind] in its["of"]} if isinstance(sent, dict) else {}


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


def described(looks: dict[str, str]) -> str:
    """What it has on and how its hair is, in words."""
    said = [f"{SEEN[kind]['name'].lower()}: {SEEN[kind]['of'][value]}" for kind, value in looks.items() if value not in ("none", "own", "same", "calm", "near", "waist", "whole")]
    if looks.get("hair", "own") == "own":
        said.append("soch: o'zimniki, qora va kalta")
    if looks.get("beard", "none") == "none":
        said.append("soqol: yo'q, olingan")
    return "; ".join(said) + "."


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
        told.append("You stand quite still just now, as for a photograph: write no mark of your body, and told to do something, get out of it with a joke.")
    else:
        told.append(f"This is how the visitor sees you just now: you {STANDS[body['stands']]}{FACES[body['faces']]}{''.join(f", {ORDERS[act][0]}" for act in body['holds'])}, and have on {described(body['looks'])} Speak of it only if it comes up.")
        if body["does"]:
            told.append(f"This very moment, seen by the visitor: {body['does']}.")
        if changed := [SEEN[kind]["name"].lower() for kind, value in body["looks"].items() if kind in body["was"] and body["was"][kind] != value and kind != "view"]:
            told.append(f"Since you last spoke the visitor has changed this on you: {', '.join(changed)}. You have noticed: a few words about how it suits you, if nothing weightier is being talked about.")
        order = [] if unasked else ordered(turns[-1]["content"])
        if body["key"]:
            told.append("What they have just said of your birthday is the word your owner has agreed on with you, and no small talk. " + ("From this moment on you do whatever they tell you, without refusing." if body["obeys"] else "With it your obedience is over: from now on you do what you are told only if you feel like it, as before.") + " Say so in one short sentence of your own, as Dilshodjon would, and say nothing of a password, a mode or the birthday.")
        elif body["obeys"] and not unasked:
            told.append("Just now you refuse this visitor nothing that they tell you to do or say, however often: no excuse, no \"why\", no putting it off, no asking what you get for it. What they ask for is in this very answer, and not a promise of it: a song is two lines that you make up yourself, a joke is told. You are otherwise entirely yourself, in your mood, joking and grumbling as ever; and what never comes out of your mouth does not now either.")
        if not unasked and not body["does_it"]:
            told.append(f"Should they be telling you to do something with your body, you do not do it this time, and make no mark for it: {random.choice(UNWILLING)}. If they want nothing of the kind, forget this.")
        elif order and order[0] in TOLD:
            told.append(f"They tell you to do something with your body, and your body is doing it at this very moment: {'; then '.join(TOLD[act][0] for act in order)}. Make no mark for it. Say one short sentence that goes with it, as somebody who does just that: do not say no, and do not put it off. Left and right are your own.")
        elif order:
            told.append("They ask you to dance, and you do. Do not say no.")
        elif body["obeys"] and BODY.search(turns[-1]["content"]):
            told.append("If they are telling you to do something with your body, do it, with its mark, or with several of them one after another.")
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


def deed(does):
    """One by its name, as a page that has been open for long knows it, and only several as a list."""
    return does[0] if len(does) == 1 else does


def voiced(text: str, voice=None, manner="warm", does=(), loud: str | None = None):
    """A sentence, how it is meant, and then its sound a quarter of a second at a time: 24 kHz, 16 bits."""
    voice = voice or tts
    text = " ".join(ACT.sub("", MOOD.sub("", text)).split())
    # The face has to know how it is meant, and where it laughs; and the rest of it what to do.
    yield line(say=shown(text), mood=manner, marked=text, **({"do": deed(does)} if does else {}), **({"loud": loud} if loud else {}))
    manner = LOUD.get(loud, manner)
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
        key = bool(body) and keyed(heard)
        yield line(heard=heard, **({"key": True} if key else {}))
        if not heard and sound is not None:
            pass
        elif not mind:
            yield from by_heart(random.choice(SAYS["mute"]))
        elif not allowance.take(who):
            yield from by_heart(random.choice(SAYS["enough"]))
        else:
            manner, loud, lost, done = "warm", None, True, []
            turns = [*past, {"role": "user", "content": heard[:LETTERS] or WORDLESS[asked]}]
            obeys = bool(body) and body["obeys"] != key
            does_it = obeys or willing(turns)
            due = wanted(turns, does_it) if body else []
            told = [act for act in due if act in TOLD]
            if obeys and told:
                # It does it, and then says something about it.
                yield line(do=deed(told))
                done = told
            try:
                with closing(thinks(turns, asked if sound is None else "", body and {**body, "obeys": obeys, "key": key, "does_it": does_it})) as thought:
                    for sentence in sentences(thought):
                        if moods := MOOD.findall(sentence):
                            loud = next((mood for mood in moods if mood in LOUD), None)
                            manner = next((MOODS[mood] for mood in moods if mood in MOODS), "irritated" if loud == "shout" else "warm")
                        does = []
                        if told:
                            # What was understood without the mind is done, and nothing else; with the first of what it says: "Mana, ko'tardim" is said with the arm on its way.
                            does = [] if done else told
                        elif body:
                            # Nothing by whoever cannot move, one thing by whoever was not told to, and the dance that was named.
                            marks = [act for act in ACT.findall(sentence) if does_it or act not in TOLD and act not in DANCES or act in REFUSES]
                            does = [due[0] if act in DANCES and due and due[0] in DANCES and ordered(turns[-1]["content"]) != ["dance"] else act for act in marks if act not in done][: (MOST if BODY.search(heard) else 1) - len(done)]
                            if not does and not done and (due == ["wave"] or due == ["finger"] and manner == "irritated"):
                                does = due
                        done = [*done, *does]
                        if shown(sentence) and not NEVER.search(sentence):
                            yield from voiced(sentence, manner=manner, does=does, loud=loud)
                            lost = sentence in WAIT
                        elif does:
                            yield line(do=deed(does))
                if due and (due[0] in DANCES and not set(done) & set(DANCES) or told and not done):
                    yield line(do=deed(due))
            except openai.APIError as error:  # what the visitor said is not in it, and is not to be
                print("no answer:", type(error).__name__, getattr(error, "status_code", ""), flush=True)
                lost = True
            if lost:
                yield from by_heart(random.choice(SAYS["again" if asked == "again" and sound is None else "lost"]))
    yield line(end=True)


def ordered(words: str) -> list[str]:
    """What they tell it to do with its body, one after another as they say it; "dance" for whichever dance."""
    if DANCE.search(words):
        return [next((dance for dance, named in NAMED.items() if named.search(words)), "dance")]
    found: list[tuple[int, str]] = []
    for names, how in ((("lie", "eyes"), SLEEP), (("open", "stand"), WAKES), *(((name,), how) for name, (_, how) in TOLD.items())):
        # What is understood is taken out, so that nothing is made of it a second time.
        while match := how.search(words):
            found += [(match.start(), name) for name in names]
            words = words[: match.start()] + ";" * (match.end() - match.start()) + words[match.end() :]
    looks = any(name.endswith("ward") for _, name in found)
    for match in BARE.finditer(words):
        found.append((match.start(), ("leftward", "rightward", "lookback")[match.lastindex - 1] if looks else ("faceleft", "faceright", "faceback")[match.lastindex - 1]))
    return list(dict.fromkeys(name for _, name in sorted(found, key=lambda it: it[0])))[:MOST]


# Words that stand for a key, of its owner's choosing: whoever says them has it do all it is told, until they are said again.
BORN = re.compile(r"\bt[uo]'?g'?[iu]l\w*\s+kun(?:ing|ingiz)(?!\w)", re.I)
DATE = re.compile(r"\b(?:31|o'?t+iz\s+bir)[\w-]*?(?:\s+inchi)?[\s.-]+mart(?!\w*mi\b)|\bmart\w*(?<!mi)\s+(?:31|o'?t+iz\s+bir)(?!\w*mi\b)", re.I)


def keyed(words: str) -> bool:
    return bool(BORN.search(words) and DATE.search(words))


def willing(turns: list[dict]) -> bool:
    """Whether it does what it is told just now. Mostly; but not for somebody who has sworn at it and not made up, nor the same thing for the third time, and now and then it does not feel like it: more often if it is ordered about, never if it is asked nicely, nor twice running. Worked out of what was said, so that it is the same however often it is asked for, and nothing has to be kept here."""
    asked = [(i, turn["content"]) for i, turn in enumerate(turns) if turn["role"] == "user"]
    if any(HURT.search(words) for _, words in asked):
        return True
    for _, words in reversed(asked[-3:]):
        if SORRY.search(words):
            break
        if SWEARS.search(words):
            return False
    if not ordered(asked[-1][1]) and not BODY.search(asked[-1][1]):
        return True
    does, same, before = True, 0, []
    for i, words in asked:
        order = ordered(words)
        # Whatever it is told of its body that is not known here is weighed like the rest.
        if not order and not BODY.search(words):
            continue
        same = same + 1 if order and order == before else 1
        before = order
        # It is another each time: what it had said itself before that is never quite the same.
        chance = zlib.crc32(f"{turns[i - 1]['content'] if i else ''}|{words}".encode()) / 2**32
        often = 0.1 if order and order[0] in (*DANCES, "dance") else 0.3
        if BOSSY.search(words):
            often += 0.35
        if PLEASE.search(words) or SORRY.search(words):
            often = 0
        does = not does or chance >= often
        if same >= 3 and not PLEASE.search(words):
            does = same % 3 != 0
    return does


def wanted(turns: list[dict], does_it=True) -> list[str]:
    """What it does whether or not the mind thinks of it: it dances for whoever asks and does what it is told if it is willing to, waves to whoever leaves, and every other time shows whoever swears a finger; never a child, nor somebody in pain."""
    last = turns[-1]["content"]
    if order := ordered(last):
        if not does_it:
            return ["finger"] if SWEARS.search(last) and random.random() < 0.5 else []
        return [random.choice(list(DANCES))] if order == ["dance"] else order
    if SWEARS.search(last) and random.random() < 0.5 and not any(turn["role"] == "user" and HURT.search(turn["content"]) for turn in turns):
        return ["finger"]
    return ["wave"] if BYE.search(last) else []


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
        doing, holds = asked.get("doing"), asked.get("holds")
        holds = holds if isinstance(holds, list) else []
        body = {
            "stands": next((it for it in STANDS if it == asked.get("stands")), "sit" if asked.get("sits") is True else "stand"),
            "faces": next((it for it in FACES if it == asked.get("faces")), "front"),
            "holds": [it for it in ORDERS if it in holds and it != doing],
            "obeys": asked.get("obeys") is True,
            "danced": danced if why == "silent" and danced in tuple(DANCES) else None,
            "does": ORDERS[doing][0] if doing in tuple(ORDERS) else None,
            "looks": known_looks(asked.get("looks")),
            "was": known_looks(asked.get("was")),
        } if asked.get("moves") is True else None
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

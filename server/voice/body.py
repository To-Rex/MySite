"""The body of the portrait at /men, as whoever speaks for it knows it: what it is told to do, by side and by limb, how it is when it has done that, and all of that in words. What each order does is the page's own account of it (body.json, written by tests/unit/voiceBody.test.ts). See README.md."""
import json, re
from dataclasses import dataclass, replace
from pathlib import Path

BODY = json.loads((Path(__file__).parent / "body.json").read_text())
DOES: dict[str, dict] = BODY["acts"]
SIDES = ("left", "right")
STILL = {"stands": "stand", "faces": "front", "holds": {}}

# What each order is, in words: `ORDERS` in src/lib/acts.ts has them all.
ONE = {"nose": "nose", "mouth": "mouth", "chin": "chin", "forehead": "forehead", "crown": "head", "nape": "nape", "throat": "neck", "chest": "chest", "belly": "belly", "back": "lower back"}
TWO = ("eye", "ear", "cheek", "shoulder", "hip", "knee", "foot")
SHOWN = {"one": "showing one finger", "two": "showing two fingers", "three": "showing three fingers", "four": "showing four fingers", "five": "open, all five fingers spread", "fist": "shut into a fist", "thumbup": "with its thumb up", "pointing": "pointing at them"}
PLACES = ONE | {f"{side}{it}": f"{side} {it}" for side in SIDES for it in TWO}
ORDERS = {
    "right": "your right arm straight up", "left": "your left arm straight up", "hands": "both arms straight up",
    "rightside": "your right arm out to the side", "leftside": "your left arm out to the side", "wide": "both arms out to the sides",
    "rightforth": "your right hand stretched out to them", "leftforth": "your left hand stretched out to them", "forth": "both arms stretched out before you",
    "lower": "your arms go down again", "lowerright": "your right arm goes down again", "lowerleft": "your left arm goes down again",
    "hips": "hands on your hips", "behind": "hands behind your back", "cross": "arms crossed on your chest", "hide": "both hands before your face",
    "salute": "a soldier's salute", "flex": "you show your biceps", "waveleft": "you wave with your left hand",
    **{f"{hand}hand_{it}": f"your {hand} hand {'over' if 'eye' in it else 'on'} your {name}" for hand in SIDES for it, name in PLACES.items()},
    **{f"{hand}hand_{it}": f"your {hand} hand {how}" for hand in SIDES for it, how in SHOWN.items()},
    "nod": "you nod", "shake": "you shake your head: no", "roll": "you roll your head round",
    "up": "your head up, looking up", "down": "your head down, looking down", "leftward": "your head turned to your left", "rightward": "your head turned to your right", "lookback": "you look behind you over your shoulder",
    "tiltleft": "your head tilted to your left shoulder", "tiltright": "your head tilted to your right shoulder", "straight": "your head and body straight again",
    "gazeup": "your eyes turned up, the head still", "gazedown": "your eyes turned down, the head still", "gazeleft": "your eyes turned to your left, the head still", "gazeright": "your eyes turned to your right, the head still",
    "eyes": "both your eyes shut", "shutleft": "your left eye shut", "shutright": "your right eye shut", "open": "both your eyes open", "openleft": "your left eye open", "openright": "your right eye open",
    "wink": "you wink with your left eye", "winkright": "you wink with your right eye",
    "tongue": "your tongue out", "mouth": "your mouth wide open", "smile": "a broad smile", "laugh": "you laugh", "teeth": "your teeth bared", "calm": "your face at rest again",
    "brows": "both eyebrows raised", "browleft": "your left eyebrow raised", "browright": "your right eyebrow raised", "frown": "your brows knitted, a scowl", "stare": "your eyes wide open, a stare",
    "faceleft": "you turn your whole body to your left", "faceright": "you turn your whole body to your right", "faceback": "you turn your whole body round, with your back to them", "front": "you turn to face them and look at them",
    "back": "you turn your back on them, offended, arms crossed, and after a while turn round again",
    "lie": "you lie down on the floor, on your back", "floor": "you sit down on the floor, your legs crossed", "kneel": "you kneel", "bow": "a bow", "bend": "you bend down to your feet, and up again", "squat": "you squat down and get up",
    "jump": "a jump", "walk": "a few steps forward and back", "run": "you run on the spot",
    "leg": "you stand on your right leg, the left knee up", "rightleg": "you stand on your left leg, the right knee up", "kickleft": "your left leg stretched out forward", "kickright": "your right leg stretched out forward",
    "asideleft": "your left leg out to the side", "asideright": "your right leg out to the side", "legbackleft": "your left leg stretched out behind you", "legbackright": "your right leg stretched out behind you",
    "tiptoe": "you stand on tiptoe", "astride": "your feet wide apart", "legdown": "both feet on the floor again",
    "stepleft": "a step to your left", "stepright": "a step to your right", "stepforth": "a step towards them", "stepback": "a step back",
    "leanleft": "your body leant to your left", "leanright": "your body leant to your right", "leanback": "your body leant back", "leanforth": "your body leant forward",
    "shoulders": "your shoulders up to your ears", "breathe": "a deep breath", "freeze": "you stand like a statue", "tremble": "you tremble all over", "rest": "you stand as at first, everything let go", "pause": "a moment later",
}  # fmt: skip
# What the page also has buttons for.
SIGNS = {"turn": "you turn once right round", "sit": "you sit down on a stool", "stand": "you stand up", "tea": "you drink a bowl of tea", "heart": "a hand on your heart", "wave": "you wave", "thumb": "your thumb up", "clap": "you clap", "forehead": "you slap your forehead", "shrug": "you shrug", "watch": "you look at your watch", "stretch": "you stretch"}
MEANS = ORDERS | SIGNS
MOST = 6  # orders in one breath

# What people say of it. The ears drop many an apostrophe: they are dropped from all of it, and o' and o are one letter here.
PARTS = {
    "thumb": r"boshbarmo[qg]\w*", "index": r"korsatkichbarmo[qg]\w*", "rude": r"ortabarmo[qg]\w*", "finger": r"barmo[qg]\w*",
    "fist": r"musht\w*", "hand": r"qol(?:(?:lar)?(?:ing|im|i|ni|ga|da|dan)\w*|lar)?|kaft\w*|panja\w*",
    "eye": r"koz(?!oyn|gu)\w*|qovo[qg]\w*|kipri[kg]\w*", "ear": r"qulo[qg]\w*", "nose": r"bur(?:un|n)\w*", "tongue": r"til(?:ing\w*|im\w*|ni|i)?", "teeth": r"tish(?!la)\w*",
    "mouth": r"og(?:iz|z)\w*|lab(?:lar|ing|i|ni|ga)\w*|moylov\w*", "chin": r"iya[kg]\w*|dahan\w*|soqol\w*", "cheek": r"yono[qg]\w*|lunj\w*", "face": r"(?:yuz|bet)(?:ing|im|lar|i|ni)\w*|bash?ara\w*|chehra\w*",
    "forehead": r"pesh[oa]na\w*|manglay\w*|chakka\w*", "brow": r"qosh(?:ing|lar|im)\w*", "crown": r"soch\w*", "head": r"bosh(?!qa|la|at|ash)\w*|kalla\w*", "nape": r"ensa\w*|gardan\w*", "throat": r"boy(?:in|n)\w*|tomo[qg]\w*|hiqildo[qg]\w*",
    "chest": r"kokra[kg]\w*|koks\w*|yura[kg]\w*", "belly": r"qor(?:in|n)\w*|oshqozon\w*", "hip": r"bel(?:ing|im|i|ni|ga)?\w*|biqin\w*|yonbosh(?!la)\w*", "knee": r"tizza\w*|tiz(?:ing|im)\w*", "heel": r"tovon\w*", "foot": r"oyo[qg]\w*|boldir\w*",
    "shoulder": r"yelka\w*|kift\w*", "body": r"gavda\w*|tana(?:ng\w*|ni|m\w*)?|qomat\w*|badan\w*", "elbow": r"tirsa[kg]\w*|bila[kg]\w*",
}  # fmt: skip
PART = re.compile("|".join(f"(?P<{name}>{how})" for name, how in PARTS.items()))
TO = {
    "up": r"tepa(?:ga|roqqa|roq)?|yuqori\w*|balan[dt]\w*|osmon\w*|shift\w*|havo\w*", "down": r"past\w*|yer(?:ga)?|pol(?:ga)?", "forth": r"old(?:in)?(?:g?ga|roqqa)\w*|olding\w*|old|ropara\w*",
    "back": r"orqa(?:ng|ngiz)?(?:g?a|roqqa|roq)?|teskari\w*", "aside": r"yon(?:boshi?|i)?(?:lar)?(?:ing|ingiz|i)?(?:g?ga)?|yon|keng\w*", "me": r"menga|bizga|kamera\w*|togri(?:ga|dan)?|ozimga|berga",
}  # fmt: skip
DIRECTION = re.compile("|".join(f"(?P<{name}>{how})" for name, how in TO.items()))
SIDE = re.compile(r"(?:(?P<left>cha[pb]|shap)|(?P<right>ong|on))(?P<how>\w*)")
TOWARDS = re.compile(r"(?:roq)?(?:ga|qa|ka|qqa)")
ITS = re.compile(r"(?:ing(?:iz)?|i|ingdagi|dagi|isi)?ni(?:ki)?(?:ni)?|i|isi|dagisi(?:ni)?")
BOTH = re.compile(r"ikk(?:ala|ita|i|ov|alov)(?P<its>(?:ing(?:iz)?|si|i)?(?:ni)?)")
OTHER = re.compile(r"(?:ikkinchi|boshqa|narigi|nargi|unisi|qolgan)(?P<its>\w*)")
COUNT = {"one": r"bir|bitta|1", "two": r"ikki|ikkita|2", "three": r"uch|uchta|3", "four": r"tort|tortta|4|4ta", "five": r"besh|beshta|5|hamma|barcha"}
ASKS = re.compile(r"(?:nega|nima\w*|qachon\w*|qanday\w*|qanaqa\w*|qays[iy]\w*|kim\w*|necha\w*|qancha\w*|qayer\w*|qani?qa\w*|nechta\w*)")
ASKING = re.compile(rf"(?<!\w){ASKS.pattern}(?!\w)|\w(?:mi|midi|misan|misiz)(?!\w)")
FILLS = re.compile(
    r"endi|keyin|avval\w*|oldin|birinchi|song|va|bir(?:oz)?|birgina|yana|ham|hamda|iltimos\w*|qani|mayli|xop|boldi|bopti|hozir\w*|sekin\w*|tez\w*|darrov|darhol|a?ka(?:jon)?|jigar\w*|brat\w*|uka\w*|dilshod\w*|sen\w*|siz\w*|oz(?:ing(?:ning|iz)?|i)|osha|shu|anavi|haligi|ana|mana|u|uni|shuni|buni|yaxshi\w*|qattiq\w*|mahkam\w*|toliq\w*|marta|marotaba|bolaqol\w*"
    r"|bilan|esa|de(?:yapman|dim|yman)|ey?|hey|yoq|ha|xosh|faqat|ta|tomon\w*|taraf\w*|jon\w*|marhamat|chiroyli\w*|ozgina|picha|men(?:i|ing)?|-?chi|navbatma|navbat|birga|baravar\w*|bora?|qadam\w*|joyi\w*|nisbatan|qaraganda|mendan|hamma\w*"
)
# How an order ends: "ko'tar", "ko'targin", "ko'tarib ber", "ko'tara olasanmi", "ko'tarmaysanmi"; and not "ko'tarma", "ko'tardim" or "ko'tarib turibsan".
BIDS = r"(?:ing(?:iz)?(?:lar)?|ng(?:iz|lar)?|gin|qin|\s?-?\s?chi|vor(?:ing|gin)?|a?\s?qol(?:ing|gin)?|(?:i?b|p)\s+(?:ber|korsat|qoy|tur|kor|yubor|ol|tashla)|[ay]\s+ol(?:a(?:san|siz)|ay)(?:mi)?|[ay](?:san|siz)(?:mi)?|may(?:san|siz)mi|[sm]ang(?:iz)?|yapsanmi)*(?!\w)"
VERBS = {
    "lower": r"tush[iu]r|qoyib\s+yubor|qoyvor|boshat|yig(?:ishtir)?|ol", "raise": r"kotar|tikla", "open": r"och|yoz|yoy|ker", "shut": r"yum|yop|berkit|tos|yashir",
    "wink": r"qis", "show": r"korsat|chiqar", "touch": r"ushla|teg(?:iz)?|tekkiz|tekiz|sila|qashi?la|qashi|tort|tut|bos|tira|ishqala|ur|taqa|artib",
    "put": r"qoy", "reach": r"choz|uzat|ber|tashla", "bur": r"bur|ogir|aylantir", "turn": r"ogir[iu]l|ogril|buril|qayril|aylan", "look": r"qara(?:t)?|boq|tikil", "tilt": r"eg(?:il)?|engash|bukil?|ogdir|qiyshay(?:tir)?",
    "do": r"qil", "wag": r"qimirlat|silkit|silki|irga|chayqa|liqillat|likillat|qoq|uchir|oynat", "clench": r"tug|qis", "cross": r"chalishtir|qovushtir|bogla", "step": r"qadam\s+(?:tashla|bos|qoy)|yur|kel|suril|siljit?|chekin|tisaril|ot",
    "stand": r"tur", "sit": r"otir", "swap": r"almashtir|(?:teskari|aks)i?si\w*\s+qil",
}  # fmt: skip
VERB = re.compile(rf"(?<!\w)(?:{'|'.join(f'(?P<{name}>{how})' for name, how in VERBS.items())})(?:{BIDS}|(?P<soft>(?:i?b|p)(?!\w)))(?!\s+de(?:sam|sa|gan|yish|ydi|b\s+ayt)\w*)")


def bids(words: str) -> re.Pattern:
    """Those words, where a verb in them that ends in "!" is an order in whatever way people give one."""
    return re.compile(rf"(?<!\w)(?:{re.sub(r'(?<=[\w)])!', lambda _: BIDS, words)})")


END = r"(?=\s*(?:[.,!?;…]|$))"
# What is said as a whole, whatever is in it; where two fit, the first is meant.
SAID: tuple[tuple[tuple[str, ...], re.Pattern], ...] = tuple((acts.split(), bids(how)) for acts, how in (
    # So people talk, and mean nothing of a body.
    ("", r"(?:bosh|kalla|miya)\w*\s+(?:ishlat|qotir)\w*|til\w*\s+(?:tiy|tishla)\w*|yura[kg]\w*\s+bos!|ogz\w*\s+qarab\s+gapir\w*|koz\w*\s+ishon\w*|qol\w*\s+(?:sogli[kq]\w*|kela?\w*)"),
    ("lie eyes", rf"uxla!{END}"), ("open stand", r"uygon!"), ("freeze", r"(?:qotib\s+(?:tur|qol)|haykal\w*\s+(?:bolib\s+)?tur)!|qot!|qimirlama\w*|qimir\s+etma\w*"),
    ("rest", r"(?:avvalgi|oldingi|boshlangich|odatdagi|normal|dastlabki)\s+(?:holat|joy|poza)\w*\s+(?:qayt|kel|tur)!|(?:tinch|oddiy|erkin|bemalol)\s+tur!|hamma\w*(?:\s+(?:joy|yer|narsa)\w*)?\s+(?:qoyvor|qoyib\s+yubor|boshat)!|boshash!"),
    ("front", r"togri\s+tur!|joy\w*\s+qayt!"), ("shake", r"yoq\s+deb\s+(?:bosh|kalla)\w*\s+(?:qimirlat|chayqa|silkit)!|(?:bosh|kalla)\w*(?:\s+(?:bir|sekin))?\s+chayqa!"), ("roll", r"(?:bosh|kalla)\w*(?:\s+(?:bir|sekin))?\s+aylantir!"),
    ("smile", r"(?:jilmay|iljay|tabassum\s+qil)!"), ("laugh", r"(?:qah-?\s?qah\s+(?:ot|ur)|xoxola|kul)!"), ("teeth", r"(?:irjay|irshay)!"),
    ("frown", r"qovo[qg]\w*\s+(?:sol|uy)!|(?:qosh\w*\s+)?chimir!|xomray!|jahl\w*\s+chiqsin"), ("stare", r"koz\w*\s+(?:katta|kattaroq|baqraytirib)\s+och!|(?:ola|baqray)!|hayron\s+(?:bol|qol)!|tikil(?:ib)?\s+qara!"),
    ("calm", r"yuz\w*\s+(?:odatdagi\w*|oddiy|jiddiy|normal)\s+(?:qil|tut)!|jiddiy\s+(?:bol|tur)!|til\w*\s+(?:ich\w*\s+)?(?:ol|tort|yig|kirit|yashir)!"),
    ("bow", r"tazim\s+(?:qil|bajo\s+keltir)!"), ("squat", r"chonqay!|otirib[\s-]+tur!"), ("jump", r"(?:ikk\w+\s+oyo[qg]\w*\s+kotar|sakra)!"), ("run", r"(?:yugur|chop)!"), ("walk", r"yurib\s+(?:ber|korsat)!"),
    ("lie", rf"(?:yer|pol|gilam|orqa|chalqancha)\w*\s+(?:chozilib\s+)?(?:yotib\s+ol|yot|chozil)!|(?:yotib\s+ol|chozilib\s+(?:yot|ol)|chozil)!|(?:yonboshlab\s+)?yot!{END}|yot(?=ib\s+\w)"),
    ("floor", r"(?:yer|pol|gilam)\w*\s+(?:chordana\s+(?:qurib\s+)?)?otir!|chordana\s+(?:qurib\s+)?(?:otir|qur)!"), ("kneel", r"tiz\w*\s+(?:chok|tur|otir)!|chokkalab\s+otir!|chokka(?:la|\s+tush)!"),
    ("salute", r"chest\s+ber!"), ("clap", r"(?:qarsak|chapak)\s+(?:chal|ur)!"), ("tea", r"choy\w*\s+ich!"), ("watch", r"soat\w*\s+qara!"), ("stretch", r"kerish!"), ("breathe", r"(?:chuqur\s+)?nafas\s+ol!"), ("tremble", r"(?:qaltira|titra|dirilla)!"),
    ("flex", r"(?:muskul|bitseps|bila[kg])\w*(?:\s+\w+)?\s+(?:korsat|qil|shishir)!|tirsa[kg]\w*(?:dan)?\s+buk!"), ("wide", r"quchogi?\w*(?:\s+keng)?\s+och!"), ("hands", r"taslim\s+bol!"), ("forehead", r"pesh[oa]na\w*(?:\s+(?:bir|qol\w*(?:\s+bilan)?))?\s+ur!"),
    ("thumb", r"layk\s+(?:bos|qoy|korsat|qil)!"), ("tiptoe", r"(?:oyo[qg]\w*\s+(?:uch|barmo[qg])\w*|tovon\w*)\s+(?:(?:tik\s+)?tur|kotaril|kotar)!"), ("rightleg", r"cha[pb]\s+oyo[qg]\w*da\s+tur!"), ("leg", r"(?:bir|bitta|ong)\s+oyo[qg]\w*da\s+tur!"),
    ("stand", r"(?:orning\w*|joying\w*|oyoqqa|tik)\s+tur!"), ("bend", r"(?:egil|engash|bukil)!(?=\s*(?:[.,!?;…]|$|va\b))(?<!ga egil)(?<!ga engash)(?<!ga bukil)"),
))  # fmt: skip


@dataclass(frozen=True)
class Told:
    """One thing it is told, as far as it was said: what is done, with which hand, to what of it, and which way. Sides are "left", "right", "both", "one" and "other" of them, and "", where none was named."""
    verb: str = ""
    hand: str | None = None
    what: str | None = None
    side: str = ""
    to: tuple[str, ...] = ()
    count: str | None = None
    only: bool = False
    own: bool = False  # said of its own body, in so many words
    with_eyes: bool = False
    with_hand: bool = False
    place: str = ""  # "boshing orqasi": what is behind that
    strange: tuple[str, ...] = ()
    acts: tuple[str, ...] = ()  # what came of it


def plainly(words: str) -> str:
    words = re.sub(r"\bo['ʻʼ’‘`]l(?=\b|ing\b|gin\b|sang)", "die", words.lower())
    # Four, three and five fingers, and neither "tort" nor "uch".
    words = re.sub(r"\bto['ʻʼ’‘`]?rt(?=ta\b|\s+(?:ta\s+)?barmo)", "4", words)
    words = re.sub(r"['ʻʼ’‘`]", "", words)
    return re.sub(r"\b(bosh|korsatkich|orta)\s+(?=barmo[qg])", r"\1", words)


def meant(words: list[str], verb: str) -> Told | None:
    """What a clause says besides its verb; None if it is a question, or not of its body but of theirs."""
    told, side, count, bare = Told(verb), "", None, ""
    to, strange = [], []
    for i, word in enumerate(words):
        after = words[i + 1] if i + 1 < len(words) else ""
        if ASKS.fullmatch(word):
            return None
        if (found := SIDE.fullmatch(word)) and (found["how"] in ("", "dagi") or TOWARDS.fullmatch(found["how"]) or ITS.fullmatch(found["how"])) and (word != "on" or PART.fullmatch(after)):
            which = "left" if found["left"] else "right"
            if TOWARDS.fullmatch(found["how"]) or re.fullmatch(r"(?:tomon|taraf|yon|yoq|yoqqa)(?!\w*dagi)\w*", after) and not re.fullmatch(r"yono[qg]\w*", after):
                to.append(which)
            elif found["how"] and found["how"] != "dagi":
                bare = which
            else:
                side = which
        elif (found := BOTH.fullmatch(word)) and not (word in ("ikki", "ikkita") and re.fullmatch(r"barmo[qg]\w*|ta", after)):
            side, bare = ("", "both") if found["its"] else ("both", bare)
        elif found := OTHER.fullmatch(word):
            side, bare = ("", "other") if re.search(r"(?:si|i|ni|sini|ini)$", found["its"]) and not PART.fullmatch(after) else ("other", bare)
        elif re.fullmatch(r"bir|bitta", word) and (one := PART.fullmatch(after)) and one.lastgroup in ("eye", "ear", "brow"):
            side = "one"
        elif re.fullmatch(r"bittasi(?:ni)?", word):
            bare = "one"
        elif (number := next((name for name, how in COUNT.items() if re.fullmatch(how, word)), None)) and re.fullmatch(r"ta|\w*barmo[qg]\w*", after):
            count = number
        elif number and re.fullmatch(r"\w+ta", word):
            # "Endi chap qo'lingda beshta": fingers, if it was fingers before.
            told = replace(told, count=number)
        elif (found := PART.fullmatch(word)) and not (found.lastgroup in ("hip", "back") and word.startswith("belgi")):
            part = found.lastgroup
            # Somebody else's: hold my hand, look into my eyes.
            if re.search(r"(?:im|m)(?:ni|ga|da|dan|ning|iz\w*)?$", word) and not re.search(r"ing|burun|qorin|boyin", word):
                if part in ("eye", "face"):
                    to.append("me")
                    continue
                return replace(told, verb="reach", hand="right", to=("forth",)) if part == "hand" and verb == "touch" else None
            many = "lar" in word
            told = replace(told, own=told.own or bool(re.search(r"ng", word)))
            if part == "eye" and after == "bilan" or part == "eye" and verb == "look" and word.endswith("ni"):
                told = replace(told, with_eyes=True)
            elif part == "hand" and told.hand and side and verb in ("put", "touch"):
                told = replace(told, what="hand")
            elif part in ("hand", "finger", "index") and (told.what or verb not in ("raise", "show", "open", "clench") or part == "hand"):
                told = replace(told, hand=side or told.hand or ("both" if many and part == "hand" else ""), count=count or told.count, with_hand=after == "bilan")
                if part != "hand" and told.what is None and verb not in ("touch", "reach"):
                    told = replace(told, what=part)
            elif part in ("finger", "index", "thumb", "rude", "fist"):
                told = replace(told, what=part, hand=side or told.hand or ("both" if many and part == "fist" else ""), count=count or told.count)
            elif part == "shoulder" and told.what == "head":
                # "Boshingni o'ng yelkangga qo'y".
                told = replace(told, verb="tilt" if verb == "put" else verb)
                to.append(side or "right")
            elif told.what and told.what not in ("finger", "index"):
                # Two at a time, neither of them a hand: that is not done.
                strange.append(word)
            else:
                told = replace(told, what=part, side=side or ("both" if many and part in TWO + ("brow",) else ""), hand="" if told.what else told.hand)
            side, count = "", None
        elif re.fullmatch(r"orqa(?:ng|ngiz)?ni", word) or word in ("orqang", "orqangiz") and after == "bilan":
            told = replace(told, what="back", own=True)
        elif re.fullmatch(r"orqasi\w*", word) and told.what:
            told = replace(told, place="back")
        elif re.fullmatch(r"tepasi\w*|ust\w*", word) and told.what:
            pass
        elif word in ("bu", "shu") and re.fullmatch(r"(?:yoq|tomon|yer|taraf)\w*", after):
            to.append("me")
        elif re.fullmatch(r"(?:yoq|yer|tomon|taraf)\w*", word) and to:
            pass
        elif word in ("menga", "mendan") and after in ("nisbatan", "qaraganda"):
            pass
        elif found := DIRECTION.fullmatch(word):
            to.append(found.lastgroup)
        elif word == "faqat":
            told = replace(told, only=True)
        elif re.fullmatch(r"\d+|gradus\w*", word):
            to.append({"180": "back", "360": "round"}.get(word, "")) if word.isdigit() else None
        elif not FILLS.fullmatch(word) and not PART.fullmatch(word):
            strange.append(word)
    if bare or side:
        # "Endi chapini": of what was spoken of last.
        told = replace(told, side=bare or side) if told.what or told.hand is None else replace(told, hand=told.hand or bare or side)
    if any(re.fullmatch(r"(?:tomon|taraf|yon)im\w*|nisbatan|qaraganda", word) for word in words):
        # On their side of it: left is right.
        turn = lambda side: opposite(side) if side in SIDES else side
        told, to = replace(told, side=turn(told.side), hand=turn(told.hand)), [turn(way) for way in to]
    return replace(told, to=tuple(dict.fromkeys(way for way in to if way)), strange=tuple(strange))


def goes_on(told: Told, last: Told) -> Told:
    """What was left out is as it was in what they said last: "endi chapini ham", "keyin och", "endi yonga"."""
    if told.count and last.count and told.what is None:
        told = replace(told, what=last.what, hand=told.hand if told.hand is not None else last.hand)
    if told.what is None and told.hand is None and told.side and told.verb in ("lower", "raise") and last.hand is not None:
        # "Ikkalasini ham tushir", said of hands wherever they are: an ear goes neither up nor down.
        return replace(told, hand=opposite(last.hand) if told.side == "other" else told.side)
    if told.what is None and told.hand is None:
        side = told.side
        told = replace(told, hand=last.hand, what=last.what, side=last.side, count=told.count or last.count)
        if side:
            side = opposite(which(last)) if side == "other" else side
            told = replace(told, hand=None if last.hand is None else opposite(last.hand) if last.what in TWO and last.hand == last.side else last.hand, side=side) if last.what in (*TWO, "brow") else replace(told, hand=side)
            if last.what in TWO and last.hand == last.side and last.hand:
                told = replace(told, hand=side)
    elif told.what is None and last.what and not told.verb and last.what not in ("finger", "fist", "thumb", "index") and (last.hand is not None or told.with_hand):
        # "Endi chap qo'ling bilan": to the same place.
        told = replace(told, what=last.what, side=last.side)
    elif told.what and told.hand is None and not told.verb and last.verb in ("touch", "put") and last.with_hand:
        # "Endi og'zingni": with the same hand.
        told = replace(told, hand=last.hand, with_hand=True)
    if not told.verb:
        told = replace(told, verb=last.verb, to=told.to or last.to, with_eyes=told.with_eyes or last.with_eyes, own=True)
    return told


def which(told: Told) -> str:
    return told.side if told.what in (*TWO, "brow") else told.hand or told.side


def opposite(side: str | None) -> str:
    return {"left": "right", "right": "left"}.get(side or "", "left")


def mirrored(act: str) -> str:
    """The same with the other side."""
    odd = {"leg": "rightleg", "wink": "winkright", "wave": "waveleft"}
    other = (odd | {b: a for a, b in odd.items()}).get(act) or re.sub("left|right", lambda side: opposite(side[0]), act)
    return other if other in DOES else act


def by_side(side: str, left: str, right: str, both: str | None = None, none: str | None = None) -> list[str]:
    return [left] if side == "left" else [right] if side == "right" else [both] if side == "both" and both else [left, right] if side == "both" else [none or right]


def put(told: Told, how: dict) -> list[str] | None:
    """A hand is put to something."""
    hand, side = told.hand, told.side
    what = {"head": "crown", "face": "cheek", "teeth": "mouth", "tongue": "mouth", "brow": "forehead", "heel": "foot"}.get(told.what, told.what)
    if told.place:
        what = {"crown": "nape", "throat": "nape", "hip": "back"}.get(what, what)
    if what in ONE:
        if hand is None:
            # With the hand that has nothing to do.
            hand = "left" if "right" in how["holds"] and "left" not in how["holds"] else "right"
        if hand == "both":
            return [f"{it}hand_{what}" for it in SIDES] if what in ("crown", "nape", "belly") else ["hide"] if what == "forehead" else None
        return [f"{hand or 'right'}hand_{what}"]
    if what not in TWO:
        return None
    if what == "hip" and not side and hand in (None, "", "both"):
        return ["hips"]
    if hand == "both" or side == "both" or hand is None and not side and what in ("knee", "foot"):
        if hand in SIDES:
            return None
        pairs = [(it, opposite(it) if what == "shoulder" else it) for it in SIDES]
    else:
        # To its own side, but nobody takes a shoulder by the hand that hangs from it.
        near = opposite if what == "shoulder" else (lambda it: it)
        hand = hand or (near(side) if side else "right")
        pairs = [(hand, side or near(hand))]
    if what == "knee" and how["stands"] in ("sit", "floor", "kneel") and all(a == b for a, b in pairs):
        return ["lower"] if len(pairs) == 2 else [f"lower{pairs[0][0]}"]
    return [f"{a}hand_{b}{what}" for a, b in pairs]


def lids(side: str, shut: bool) -> list[str]:
    return by_side(side, "shutleft", "shutright", "eyes", "eyes") if shut else by_side(side, "openleft", "openright", "open", "open")


def arms(told: Told, usual: str) -> list[str] | None:
    """An arm goes some way: up, aside, before or behind it."""
    hand = told.hand or next((way for way in told.to if way in SIDES), "") if told.hand in ("", None) else told.hand
    way = next((way for way in told.to if way in ("aside", "forth", "back", "up", "down", "me")), "aside" if set(told.to) & set(SIDES) else usual)
    if way == "up":
        return by_side(hand, "left", "right", "hands")
    if way == "aside":
        return by_side(hand, "leftside", "rightside", "wide", "wide" if usual == "aside" and told.verb == "open" else None)
    if way == "down":
        return by_side(hand, "lowerleft", "lowerright", "lower", "lower")
    return ["behind"] if way == "back" else by_side(hand, "leftforth", "rightforth", "forth")


def shapes(told: Told, shape: str) -> list[str]:
    return by_side(told.hand or "", f"lefthand_{shape}", f"righthand_{shape}")


def turned(to: tuple[str, ...], **ways: str) -> list[str] | None:
    return next(([ways[way]] for way in to if way in ways), None)


def done(told: Told, how: dict) -> list[str] | None:
    """What it does then; nothing, if there is nothing to do; and None if that is not understood."""
    verb, what, to, hand = told.verb, told.what, told.to, told.hand
    holds = how["holds"]
    if what in ("rude", "elbow") or any(word.endswith("ni") and len(word) > 4 for word in told.strange):
        return None
    if what == "thumb" and verb in ("raise", "show", "do", "touch", "reach", "open"):
        return ["thumb"] if told.hand != "left" else ["lefthand_thumbup"]
    if what == "body":
        what = None
    if verb == "put":
        if hand is not None and what is None and not to:
            return None if told.strange else by_side(hand, "lowerleft", "lowerright", "lower", "lower")
        verb, told = "touch", replace(told, verb="touch")
    if verb == "swap":
        ours = {"hand": ("left", "right", "leftgrip", "rightgrip"), "foot": ("feet",), "eye": ("leftlid", "rightlid"), None: BODY["parts"]}.get(what or ("hand" if hand is not None else None), ())
        now = list(dict.fromkeys(act for part, act in holds.items() if part in ours and mirrored(act) != act))
        lets = {"left": "lowerleft", "right": "lowerright", "leftgrip": "lowerleft", "rightgrip": "lowerright", "leftlid": "openleft", "rightlid": "openright"}
        return list(dict.fromkeys(lets[part] for part, act in holds.items() if act in now and part in lets)) + [mirrored(act) for act in now] or None
    if verb == "lower" and what == "tongue":
        return ["calm"]
    if hand is None and what is None and verb in ("raise", "lower", "open", "shut", "wink", "touch", "wag", "clench", "show", "cross"):
        # Nothing was named, now or before: whatever is up comes down.
        return ["legdown"] if verb == "lower" and "feet" in holds and not told.strange else ["lower"] if verb == "lower" and set(holds) & set(ARMS) and not told.strange else None
    if verb == "clench" or what == "fist" and verb in ("do", "show", "raise", "touch", "reach"):
        return shapes(told, "fist") if hand is not None else ["teeth"] if what == "teeth" else None
    if verb == "raise" or verb in ("do", "bur") and to == ("up",):
        if what == "foot" or what == "knee":
            way = turned(to, forth="kick", aside="aside", back="legback", left="aside", right="aside")
            return ["jump"] if told.side == "both" else by_side(told.side, "leg", "rightleg", none="leg") if not way or what == "knee" else by_side(told.side, way[0] + "left", way[0] + "right")
        if what in ("finger", "index"):
            return shapes(told, told.count or "one")
        if what == "brow":
            return by_side(told.side, "browleft", "browright", "brows", "brows")
        if hand is not None:
            return arms(told, "aside" if what == "shoulder" else "up")
        return {"head": ["up"], "chin": ["up"], "nose": ["up"], "face": ["up"], "shoulder": ["shoulders"], "heel": ["tiptoe"], None: ["stand"]}.get(what)
    if verb == "lower" or verb in ("do", "touch") and to == ("down",):
        if hand is not None:
            return by_side(hand, "lowerleft", "lowerright", "lower", "lower")
        return {"foot": ["legdown"], "knee": ["legdown"], "heel": ["legdown"], "head": ["down"], "chin": ["down"], "brow": ["calm"], "shoulder": ["straight"]}.get(what)
    if verb == "open":
        if what in ("finger", "index", "fist"):
            return shapes(told, told.count or "five")
        if hand is not None and what is None:
            return None if told.with_hand else arms(told, "aside") if to or hand == "both" else shapes(told, "five")
        return {"eye": lids(told.side, False), "mouth": ["mouth"], "foot": ["astride"], "face": ["lower"] if "hide" in holds.values() else []}.get(what)
    if verb == "shut" and what != "ear" and what != "nose" and what is not None or verb == "shut" and what is None:
        if what == "eye":
            return lids(told.side, True) if hand is None else put(told, how) if hand in SIDES or told.side in SIDES else ["hide"]
        if what == "mouth":
            return put(told, how) if hand is not None else ["calm"] if holds.get("face") in ("mouth", "tongue", "teeth") else []
        return ["hide"] if what in ("face", "head") else ["legdown"] if what in ("foot", "knee") else ["behind"] if hand is not None and to else shapes(told, "fist") if hand is not None else None
    if verb == "wink":
        return {"eye": by_side(told.side, "wink", "winkright", "eyes", "wink"), "shoulder": ["shrug"], "teeth": ["teeth"]}.get(what, shapes(told, "fist") if hand is not None else None)
    if verb == "show" and what in ("tongue", "teeth", "back", "finger", "index", "face", "foot"):
        if what in ("finger", "index"):
            return shapes(told, told.count or "one")
        return {"tongue": ["tongue"], "teeth": ["teeth"], "back": ["faceback"], "face": [*(["lower"] if "hide" in holds.values() else []), "front"], "foot": by_side(told.side, "kickleft", "kickright")}[what]
    if verb == "show" and hand is not None and what is None:
        return shapes(told, "five")
    if verb == "cross":
        return None if hand is None else ["behind"] if "back" in to else ["cross"]
    if verb == "wag":
        if what in ("finger", "index") or what is None:
            return by_side(hand or "", "waveleft", "wave", "wave")
        return {"head": ["nod"], "shoulder": ["shrug"], "brow": ["brows"]}.get(what)
    if verb == "look" or verb in ("bur", "do", "reach") and what in ("eye", "head", "face", "chin") and to:
        if told.with_eyes or what == "eye" and verb != "look":
            return turned(to, up="gazeup", down="gazedown", left="gazeleft", right="gazeright", me="straight")
        if what in ("hand", "foot", "knee", "belly") or hand is not None:
            return ["down"]
        if what == "shoulder":
            return ["lookback"]
        # "Teskari qara" is said to all of it.
        return turned(to, left="leftward", right="rightward", up="up", down="down", back="lookback", me="front", forth="front")
    if verb == "tilt":
        if what in ("head", "chin"):
            return turned(to, left="tiltleft", right="tiltright", back="up") or ["down"]
        if what in ("knee", "foot"):
            return by_side(told.side, "leg", "rightleg", none="leg")
        return None if what or hand is not None else turned(to, left="leanleft", right="leanright", back="leanback", forth="leanforth", me="leanforth", aside="leanleft", down="bend") or ["bend"]
    if verb in ("turn", "bur"):
        if what == "head":
            return turned(to, left="leftward", right="rightward", back="lookback", up="up", down="down", me="front", forth="front")
        if what == "back":
            return ["faceback"]
        if what or hand is not None:
            return None
        return turned(to, round="turn", left="faceleft", right="faceright", back="faceback", me="front", forth="front") or (["turn"] if verb == "turn" and not told.strange else None)
    if verb == "step":
        return None if what or hand is not None else turned(to, left="stepleft", right="stepright", back="stepback", forth="stepforth", me="stepforth")
    if verb in ("reach", "do", "touch", "show") and what is None and hand is not None and (to or verb == "reach"):
        return arms(told, "forth")
    if verb in ("reach", "do", "touch") and what == "foot" and (to or verb == "reach"):
        way = turned(to, forth="kick", aside="aside", back="legback", left="aside", right="aside")
        return ["astride"] if way == ["aside"] and told.side == "both" else None if told.side == "both" else by_side(told.side, *(f"{way[0] if way else 'kick'}{it}" for it in SIDES))
    if verb == "reach" and what == "tongue":
        return ["tongue"]
    if verb in ("touch", "show", "shut") and what:
        return put(told, how)
    if verb == "sit":
        return None if what or told.strange else ["sit"]
    if verb == "stand":
        # "Jim tur", "kutib tur": that is said of something else.
        return None if what or hand is not None or told.strange else turned(to, left="faceleft", right="faceright", back="faceback", me="front", up="stand") or ["stand"]
    return None


ARMS = ("left", "right", "leftgrip", "rightgrip")
UNDONE = {"leftlid": "openleft", "rightlid": "openright", "left": "lowerleft", "right": "lowerright", "leftgrip": "lowerleft", "rightgrip": "lowerright"}
OTHER_ONE = {a: b for one in ("lid", "", "grip") for a, b in ((f"left{one}", f"right{one}"), (f"right{one}", f"left{one}"))}
# What only a body does, and nothing that it knows by a name: the mind may know what comes near it.
ANTICS = bids(r"(?:emakla|dumala|yiqil|sudral|suz|uch|hakkala|(?:karate|boks|mashq|otjimaniya|shpagat|salto|dombaloq)\w*(?:\s+\w+)?\s+(?:qil|korsat|osh))!|\w+(?:ga|ka|qa|day|dek)\s+(?:oxshab|taqlid\s+qilib)\s+\w+(?:\s+\w+)?")
# Whoever is told the last word of these is not told to do anything.
FINITE = re.compile(r"\w*(?:di|dim|ding|ngiz|dik|gan\w*|kan|yap\w*|man|san|siz|adi|ydi|mi|ku|emas\w*|bor\w*|yoq\w*|ekan\w*|edi\w*|di\w?|dir|ma|mas\w*)")


def read(words: str, how: dict, last: Told | None = None) -> tuple[list[str], Told | None, bool]:
    """What they tell it to do with its body, one after another as they say it; what they said last of it; and whether there is more in it than was understood."""
    text, found, puzzled = plainly(words), [], False
    for acts, idiom in SAID:
        # What is understood is taken out, so that nothing is made of it a second time.
        while match := idiom.search(text):
            found.append((match.start(), list(acts)))
            text = text[: match.start()] + ";" * (match.end() - match.start()) + text[match.end() :]
    verbs = [match for match in VERB.finditer(text)]
    wrong = bool(re.search(r"\b(?:yoq|emas|adash\w*|notogri)\b", text))
    begun, clauses = 0, []
    for i, match in enumerate(verbs):
        rest = text[match.end() :]
        if match["soft"] is not None:
            # "Ko'zingni yumib, qo'lingni ko'tar": an order only if one comes after it.
            stop = re.search(r"[.!?…]", rest)
            until = match.end() + (stop.start() if stop else len(rest))
            if not any(other["soft"] is None and other.start() < until for other in verbs[i + 1 :]) and not any(match.end() <= at < until for at, _ in found):
                continue
        clauses.append((begun, match.start(), match.lastgroup if match.lastgroup != "soft" else next(name for name in VERBS if match[name] is not None), match))
        begun = match.end()
    clauses.append((begun, len(text), "", None))
    heard = last  # in this breath
    for start, end, verb, match in clauses:
        pieces, at = [], start
        for piece in re.finditer(r"[.,!?;…]+|\b(?:va|hamda|keyin|song)\b|$", text[start:end]):
            pieces.append((at, text[at : start + piece.start()]))
            at = start + piece.end()
        for n, (at, piece) in enumerate(pieces):
            said = [re.sub(r"-(?:chi|ku|da|a|ya)$", "", word) for word in re.findall(r"[\w-]+", piece)]
            its = verb if n == len(pieces) - 1 else ""
            if not said and not its or "emas" in said:
                continue
            if not its and re.search(r"\w(?:mi|midi)$", " ".join(word for word in said if word not in ("shu", "hozir"))):
                # "Qo'ling burningdami?" asks how it is.
                continue
            told = meant(said, its)
            if told is None:
                continue
            pointed = told.what or told.hand is not None or told.side or told.to or told.count and last and last.count
            if not its and verb and pointed and not told.strange and "ham" not in said and not re.search(r"[.!?…]", text[at + len(piece) : end]) and (told.what or told.hand is not None or told.to or last is heard):
                # "Boshingni chapga, keyin o'ngga bur": the verb is still to come.
                told = meant(said, its := verb) or told
            if not its:
                # Without a verb it is an order only if it goes on with one, or is all there is.
                again = bool(re.search(r"\b(?:yana|qaytar|takror)\w*", piece)) and all(FILLS.fullmatch(word) for word in said)
                if again and not pointed and last and last.acts:
                    found.append((at, list(last.acts)))
                    continue
                if told.strange or not pointed or not pointed and len(said) > 4:
                    # "Qo'lingni ko'tarma" to somebody who has it up is an order too.
                    ends = re.sub(r"-(?:ku|da|a|ya|chi)$", "", said[-1])
                    puzzled |= told.own and bool(re.search(r"ng(?:iz)?(?:lar)?(?:ni|ga|dan)\b|\bbilan\b", piece)) and (bool(how["holds"] and re.search(r"ma(?:ng|gin)?$", ends)) or not FINITE.fullmatch(ends))
                    continue
                if told.to and not told.what and told.hand is None and not told.side and (last is None or last.verb not in ("look", "turn", "bur", "tilt", "step", "reach", "raise", "do")):
                    told = replace(told, verb="turn", own=True)
                    if not re.fullmatch(r"\W*(?:(?:endi|yana|keyin|bir)\s+)?(?:cha[pb]|o?ng|orqa)\w*(?:\s+tomon\w*)?\W*", piece):
                        continue
                elif last is None or not last.verb:
                    puzzled |= told.own or bool(told.side)
                    continue
                else:
                    told = replace(goes_on(told, last), only=told.only or wrong)
            elif told.what is None and told.hand is None and not told.strange and last and last.verb and (its in ("raise", "lower", "open", "shut", "wink", "touch", "put", "wag", "show", "clench") and (not told.to or its == "raise") or told.side or its in ("bur", "tilt") and told.to and last.what == "head" and last is not heard):
                told = goes_on(told, last)
            if "one" in (told.side, told.hand):
                shut = "rightlid" in how["holds"]
                one = "right" if told.what != "eye" or shut == (told.verb == "open" or told.only or wrong) or not how["holds"].keys() & {"leftlid", "rightlid"} else "left"
                told = replace(told, side=one if told.side == "one" else told.side, hand="right" if told.hand == "one" else told.hand)
            if "other" in (told.side, told.hand):
                held = next((side for side in SIDES if (side in how["holds"] or f"{side}grip" in how["holds"])), None) if told.hand == "other" else next((side for side in SIDES if f"{side}lid" in how["holds"]), None)
                turn = opposite(which(last) if last and which(last) in SIDES else held or "right")
                told = replace(told, side=turn if told.side == "other" else told.side, hand=turn if told.hand == "other" else told.hand)
            acts = done(told, how)
            if acts is None:
                puzzled |= told.own or bool(told.side and told.side != "both") or its in ("wag", "tilt", "cross") and not any(word.endswith("ni") for word in told.strange)
                continue
            if told.only or wrong and told.own:
                acts = [UNDONE[OTHER_ONE[part]] for act in acts for part in DOES[act].get("keeps", ()) if part in OTHER_ONE and OTHER_ONE[part] in how["holds"] and not any(OTHER_ONE[part] in DOES[it].get("keeps", ()) for it in acts)] + acts
            if told.verb == "swap" and last and last.verb != "swap":
                # What was spoken of is still spoken of, on the other side.
                told = replace(last, side=opposite(last.side) if last.side in SIDES else last.side, hand=opposite(last.hand) if last.hand in SIDES else last.hand)
            last = replace(told, acts=tuple(acts))
            later = re.search(r"\b(?:keyin|song)\b[^\w]*$|^\W*(?:undan\s+)?(?:keyin|song)\b", text[max(0, at - 12) : at] or "") if found else None
            found.append((at, [*(["pause"] if later else []), *acts]))
            how = after(how, acts)
    if found and (last is None or not last.acts):
        last = Told(acts=tuple(max(found, key=lambda it: it[0])[1]))
    puzzled |= not found and bool(ANTICS.search(text)) and not ASKING.search(text)
    acts = [act for _, them in sorted(found, key=lambda it: it[0]) for act in them]
    acts = [act for i, act in enumerate(acts) if act not in acts[:i] or act == "pause"][:MOST]
    return acts[1:] if acts[:1] == ["pause"] else acts, last, puzzled


def after(how: dict, acts) -> dict:
    """How it is when it has done that: what src/components/three/menActs.ts makes of it."""
    stands, faces, holds = how["stands"], how["faces"], dict(how["holds"])

    def lets(*parts):
        for part in parts:
            holds.pop(part, None)

    def goes(to):
        nonlocal stands
        stands = to
        lets(*DOES["open" if to == "stand" else "legdown"]["frees"])

    for act in acts:
        does = DOES[act]
        if act in BODY["stands"]:
            if act not in ("stand", "sit"):
                faces = "front"
            goes(act)
            continue
        if "turns" in does or act == "front":
            lets("head")
            now = BODY["faces"].index(faces)
            by = 2 - (now if now % 2 else 0) if act == "faceback" else does.get("turns", -now)
            faces = BODY["faces"][(now + by) % 4]
            if faces != "front" and stands not in ("stand", "sit"):
                goes("stand")
            continue
        if does.get("stands") and stands != "stand":
            goes("stand")
        if act in ("lazgi", "polka", "modern"):
            faces = "front"
            lets(*BODY["parts"])
        if act == "rest":
            faces = "front"
            goes("stand")
        lets(*does.get("frees", ()))
        for part in does.get("keeps", ()):
            for one in (part, part.removesuffix("grip")):
                if (was := holds.get(one)) and was != act and DOES[was].get("whole"):
                    lets(*DOES[was]["keeps"])
        holds |= dict.fromkeys(does.get("keeps", ()), act)
    return {**how, "stands": stands, "faces": faces, "holds": holds}


def state_of(sent: dict) -> dict:
    """How the page says it is, as far as that can be."""
    holds = sent.get("holds")
    # A page that has been open for long sends a list.
    pairs = holds.items() if isinstance(holds, dict) else [(part, act) for act in holds if act in tuple(DOES) for part in DOES[act].get("keeps", ())] if isinstance(holds, list) else ()
    return {
        "stands": next((it for it in BODY["stands"] if it == sent.get("stands")), "sit" if sent.get("sits") is True else "stand"),
        "faces": next((it for it in BODY["faces"] if it == sent.get("faces")), "front"),
        "holds": {part: act for part, act in pairs if part in BODY["parts"] and isinstance(act, str) and part in DOES.get(act, {}).get("keeps", ())},
    }


STANDS = {"stand": "on your feet", "sit": "sitting on a stool", "floor": "sitting on the floor", "kneel": "kneeling on the floor", "lie": "lying on the floor, on your back"}
FACES = {"front": "facing them", "left": "turned to your left, so that they see you from the side", "back": "with your back to them", "right": "turned to your right, so that they see you from the side"}
HANGS = {"stand": "hanging down", "lie": "lying beside you"}
ARM = {
    **dict.fromkeys(("left", "right", "hands"), "straight up"), **dict.fromkeys(("leftside", "rightside", "wide"), "stretched out to its side"), **dict.fromkeys(("leftforth", "rightforth", "forth"), "stretched out before you"),
    "hips": "its hand on your hip", "behind": "behind your back", "cross": "crossed with the other on your chest", "hide": "its hand before your face",
}  # fmt: skip


def limbs(how: dict) -> dict[str, str]:
    """How each limb is, in words."""
    holds = how["holds"]

    def arm(side):
        act, grip = holds.get(side), holds.get(f"{side}grip")
        where = HANGS.get(how["stands"], "resting on your knee") if not act and not grip else ARM.get(act) if act in ARM else ORDERS[act].replace(f"your {side} hand", "its hand") if act else "held up before your shoulder"
        return f"{where}{f', its hand {SHOWN[grip.split("_")[1]]}' if grip and grip.split('_')[1] in SHOWN else ''}"

    return {
        "you are": f"{STANDS[how['stands']]}, {FACES[how['faces']]}",
        **{f"{side} eye": "shut" if f"{side}lid" in holds else "open" for side in SIDES},
        "head": ORDERS[holds["head"]].removeprefix("your head ") if "head" in holds else "straight",
        "gaze": ORDERS[holds["gaze"]].removeprefix("your eyes ") if "gaze" in holds else "goes with the head",
        "face": {"tongue": "tongue out", "mouth": "mouth wide open"}.get(holds.get("face"), ORDERS.get(holds.get("face"), "mouth shut, at rest")),
        "eyebrows": ORDERS.get(holds.get("brows"), "at rest"),
        **{f"{side} arm": arm(side) for side in SIDES},
        **({"body": ORDERS[holds["waist"]].removeprefix("your body ") if "waist" in holds else "upright", "legs": ORDERS.get(holds.get("feet"), "both feet on the floor")} if how["stands"] == "stand" else {}),
    }


def told_of(how: dict) -> str:
    """All of its body in words, limb by limb: whoever knows only what is out of the ordinary makes up the rest."""
    return "; ".join(f"{part}: {it}" for part, it in limbs(how).items())


def pairs(how: dict, acts) -> str:
    """How both eyes, or both arms, are after that: told of the one, it was wrong about the other."""
    touched = {part for act in acts for part in (*DOES[act].get("keeps", ()), *DOES[act].get("frees", ()))} if all(act in DOES for act in acts) else set()
    kinds = [kind for kind, marks in (("eye", {"leftlid", "rightlid"}), ("arm", {*ARMS})) if touched & marks]
    return "; ".join(f"{side} {kind}: {limbs(how)[f'{side} {kind}']}" for kind in kinds for side in SIDES)


HANDS = f"""{{left|right}}hand_{{{'|'.join(PLACES)}}} that hand put there; {{left|right}}hand_{{{'|'.join(SHOWN)}}} that hand so, {'; '.join(f'{name}: {how}' for name, how in SHOWN.items())}"""


def named(marked=False) -> str:
    """All it can be told, by name: the hands' many in one line."""
    return "; ".join([*(f"<{name}> {how}" if marked else f"{name}: {how}" for name, how in ORDERS.items() if "hand_" not in name), f"<...> with these names too: {HANDS}" if marked else HANDS])

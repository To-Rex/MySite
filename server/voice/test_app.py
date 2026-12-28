"""python -m unittest test_app: run while the image is made, with the real ears and voice in it; elsewhere without them."""
import base64, gzip, io, json, tempfile, time, unittest
from pathlib import Path
from unittest.mock import patch

import httpx2
import numpy as np
import openai
from PIL import Image
from starlette.testclient import TestClient

import app
import body as limbs
import speech

SITE = {"origin": app.ORIGINS[0]}
STANDING = {**limbs.STILL, "danced": None, "does": None, "looks": {}, "was": {}, "obeys": False, "key": False, "does_it": True, "order": [], "cannot": False, "near": False, "already": False}
QUESTION = {"pcm": base64.b64encode(np.zeros(1600, "<i2").tobytes()).decode(), "past": []}


class Voice:
    said = []

    def stream(self, text, manner=None, **_):
        self.said.append((manner, text))
        yield np.full(4, 0.5, np.float32)
        yield np.full(4, 2.0, np.float32)


class Hears:
    heard = "Salom, ishlaring qalay?"

    def hear(self, sound):
        return self.heard


class Conversation(unittest.TestCase):
    def setUp(self):
        app.tts, app.ears, app.mind = Voice(), Hears(), object()
        app.allowance = app.Allowance(2)
        app.known.clear()
        for name in ("thinks", "made_out"):
            self.addCleanup(setattr, app, name, getattr(app, name))
        app.made_out = lambda turns, how: None
        app.thinks = lambda turns, unasked, body: (part for part in ["Yax", "shi. Siz", "da-chi? ", "Menda esa hammasi joyida. 3.5 yil"])
        self.site = TestClient(app.app)  # not entered: its models are not woken

    def ask(self, body=QUESTION, headers=SITE):
        got = self.site.post("/talk", json=body, headers=headers)
        return got, [json.loads(part) for part in got.text.splitlines()] if got.status_code == 200 else None

    def said(self, body=QUESTION):
        return [part["say"] for part in self.ask(body)[1] if "say" in part]

    def test_hears_and_says_sentence_by_sentence(self):
        parts = self.ask()[1]
        self.assertEqual(parts[0], {"heard": Hears.heard})
        self.assertEqual([part["say"] for part in parts if "say" in part], ["Yaxshi. Sizda-chi? Menda esa hammasi joyida.", "3.5 yil"])
        self.assertEqual(np.frombuffer(base64.b64decode(parts[3]["pcm"]), "<i2").tolist(), [32767] * 4)
        self.assertEqual(parts[-1], {"end": True})

    def test_greets_without_thinking_or_counting(self):
        for _ in range(5):
            self.assertIn("Dilshodjonman", " ".join(self.said({"hello": True, "past": []})))
        greetings = {" ".join(self.said({"hello": True, "past": []})) for _ in range(60)}
        self.assertEqual(len(greetings), len(app.SAYS["hello"]))

    def test_takes_up_a_conversation_with_what_fits_it(self):
        thought, back = [], {"again": True, "past": [{"who": "user", "text": "Salom"}]}
        app.thinks = lambda turns, unasked, body: thought.append(unasked) or (part for part in ["<tease> Qani, arazlab ketgan odam qaytdimi?"])
        self.assertEqual(self.said(back), ["Qani, arazlab ketgan odam qaytdimi?"])
        self.assertEqual(thought, ["again"])
        # Without anybody to think of something, or without anything to take up, one of a few.
        app.thinks = lambda *_: (part for part in ["<warm> "])
        self.assertIn(" ".join(self.said(back)), app.SAYS["again"])
        self.assertIn(" ".join(self.said({"again": True, "past": []})), app.SAYS["again"])
        app.mind = None
        self.assertIn(" ".join(self.said(back)), app.SAYS["again"])

    def test_goes_on_by_itself_when_nobody_speaks(self):
        thought = []
        app.thinks = lambda turns, unasked, body: thought.append((turns, unasked)) or (part for part in ["Bir narsa esimga tushdi, aytib beraymi."])
        parts = self.ask({"silent": True, "past": [{"who": "assistant", "text": "Salom!"}]})[1]
        self.assertEqual(parts[0], {"heard": ""})
        self.assertEqual(parts[1]["say"], "Bir narsa esimga tushdi, aytib beraymi.")
        self.assertEqual(thought, [([{"role": "assistant", "content": "Salom!"}, {"role": "user", "content": "…"}], "silent")])

    def test_says_each_sentence_in_its_mood(self):
        app.thinks = lambda turns, unasked, body: (part for part in ["<ser", "ious> Bu jiddiy gap, hazil emas. Shuni ", "ham unutmang, iltimos. <fun> Voy, qoyil-e [lau", "gh]! Endi mening navbatim keldi. </fun> <b>"])
        app.tts.said.clear()
        parts = [part for part in self.ask()[1] if "say" in part]
        self.assertEqual([part["say"] for part in parts], ["Bu jiddiy gap, hazil emas.", "Shuni ham unutmang, iltimos.", "Voy, qoyil-e! Endi mening navbatim keldi."])
        # For the face that goes with it.
        self.assertEqual([part["mood"] for part in parts], ["serious", "serious", "cheerful"])
        self.assertEqual(parts[2]["marked"], "Voy, qoyil-e [laugh]! Endi mening navbatim keldi.")
        self.assertEqual(app.tts.said[:3], [("serious", "Bu jiddiy gap, hazil emas."), ("serious", "Shuni ham unutmang, iltimos."), ("cheerful", "Voy, qoyil-e [laugh]! Endi mening navbatim keldi.")])

    def test_is_cross_in_its_own_voice(self):
        roles = []
        app.tts.stream = lambda text, role=None, manner=None, **_: roles.append((role, manner)) or (part for part in [np.zeros(4, np.float32)])
        app.thinks = lambda turns, unasked, body: (part for part in ["<sharp> Nima deding, qani qaytar-chi? <tease> Eshitmay qolibman, uzr so'rayman. <warm> Mayli, gapingda davom et, eshitaman."])
        self.assertEqual([part["mood"] for part in self.ask()[1] if "say" in part], ["irritated", "joking", "warm"])
        self.assertEqual(roles, [("emotional", "irritated"), ("emotional", "joking"), ("assistant", "warm")])

    def test_has_words_it_never_says(self):
        app.thinks = lambda turns, unasked, body: (part for part in ["<sharp> Haromi deb kimni aytyapsan, eshak? Og'zingni yuvib, keyin kel. Sikl tugadi, jalabxona emas bu yer."])
        self.assertEqual(self.said(), ["Og'zingni yuvib, keyin kel."])

    def does(self, thought, heard="Salom, ishlaring qalay?", past=(), **body):
        app.allowance = app.Allowance(1000)
        app.thinks = lambda turns, unasked, body: (part for part in thought)
        with patch.object(Hears, "heard", heard):
            parts = self.ask({**QUESTION, "moves": True, "past": list(past), **body})[1]
        return [(part.get("say"), part["do"]) for part in parts if "do" in part], " ".join(part["say"] for part in parts if "say" in part)

    def test_does_what_it_writes_that_it_does(self):
        self.assertEqual(self.does(["<warm> Rahmat, oyoqda qolgandim o'zi. <s", "it> Endi gapiravering, eshitaman sizni."]), ([("Endi gapiravering, eshitaman sizni.", "sit")], "Rahmat, oyoqda qolgandim o'zi. Endi gapiravering, eshitaman sizni."))
        self.assertEqual(self.does(["<fun> Mayli, bir aylanay, lekin kulmaysiz! <polka>"], "Bir o'ynab bering"), ([(None, "polka")], "Mayli, bir aylanay, lekin kulmaysiz!"))
        self.assertEqual(self.does(["<fun> Zo'r-ku, qoyil qoldirdingiz <thumb>! Yana <clap> bir marta ayting-chi, eshitay."])[0], [("Zo'r-ku, qoyil qoldirdingiz ! Yana bir marta ayting-chi, eshitay.".replace(" !", "!"), "thumb")])
        # Where there is nobody who moves, nothing is written of it, and an old page is told nothing.
        self.assertEqual(self.does(["<fun> Mayli, bir aylanay, lekin kulmaysiz! <lazgi>"], "O'ynab ber", moves=False), ([], "Mayli, bir aylanay, lekin kulmaysiz!"))

    @patch.object(app, "willing", lambda _: True)
    def test_dances_for_whoever_asks(self):
        for words, dance in {"Lazgi o'ynab ber": "lazgi", "Andijonchasiga bir o'ynang": "polka", "Raqsga tush, zamonaviyidan": "modern"}.items():
            self.assertEqual(self.does(["<tease> Belim og'riydi, bugun hech iloji yo'q."], words)[0], [(None, dance)])
        for words in ("O'ynab ber", "bir oynab berchi", "o'ynab ko'rsating", "raqsga tushib bera olasanmi", "o'ynab bermaysizmi", "Raqs tushing", "o'yna"):
            self.assertIn(self.does(["Belim og'riydi, bugun hech iloji yo'q."], words)[0], [[(None, dance)] for dance in app.DANCES])
        for words in ("Futbol o'ynaysanmi?", "Bolalar ko'chada o'ynab yuribdi", "Kecha to'yda raqsga tushdim", "O'ynab berma, kerak emas", "Oynang tozami?", "Raqsga tushishni yaxshi ko'raman"):
            self.assertEqual(self.does(["Belim og'riydi, bugun hech iloji yo'q."], words)[0], [])

    def test_waves_to_whoever_leaves(self):
        for words in ("Xayr", "Bo'ldi, xayr, ertaga gaplashamiz", "Omon bo'ling aka", "Keyin gaplashamiz"):
            self.assertEqual([act for _, act in self.does(["<warm> Xo'p, boring, tinch yoting, yana keling."], words)[0]], ["wave"], words)
        for words in ("Xayrli kech", "Nima haqida gaplashamiz?", "Xayriya qilasanmi", "Rahmat, sog' bo'ling"):
            self.assertEqual(self.does(["<warm> Xo'p, boring, tinch yoting, yana keling."], words)[0], [], words)

    def test_tells_swearing_from_animals(self):
        for word in ["Itvachcha", "Sen jinnimisan", "Mol ekansan", "Eshaksan"]:
            self.assertTrue(app.SWEARS.search(word), word)
        for word in ["Itim bor", "Hayvonot bog'i", "Mol go'shti", "Bu it sanab bo'lmaydi"]:
            self.assertFalse(app.SWEARS.search(word), word)

    def test_shows_a_finger_only_to_whoever_swears_and_not_every_time(self):
        cross = ["<sharp> Og'zingga qarab gapir, galvars! Kallangga urib qo'yganmi?"]
        swears = [self.does(cross, "Sen dalbayobsan, yo'qol")[0] for _ in range(60)]
        self.assertTrue(10 < sum(map(bool, swears)) < 50)
        self.assertEqual({act for did in swears for _, act in did}, {"finger"})
        for words, thought, past in (
            ("Gaping zo'r, og'ayni", cross, ()),
            ("Ko'tarib yubor kayfiyatni", cross, ()),
            ("Sen ahmoqsan", ["<kind> Yuragingiz siqilyapti shekilli, tushunaman."], ()),
            ("Sen ahmoqsan", cross, [{"who": "user", "text": "Kecha otam vafot etdi"}]),
            ("Sen ahmoqsan, men to'qqiz yoshdaman", cross, ()),
        ):  # fmt: skip
            self.assertEqual([self.does(thought, words, past)[0] for _ in range(20)], [[]] * 20)

    def test_is_out_of_breath_when_it_has_danced(self):
        turns, still = [{"role": "user", "content": "…"}], STANDING
        self.assertIn("out of breath", app.aside(turns, "silent", {**still, "danced": "lazgi"}))
        self.assertNotIn("been silent", app.aside(turns, "silent", {**still, "danced": "lazgi"}))
        self.assertIn("been silent", app.aside(turns, "silent", still))
        self.assertIn("on a stool", app.aside(turns, "", {**still, "stands": "sit"}))
        self.assertIn("quite still", app.aside(turns, ""))
        app.allowance = app.Allowance(10)
        for told, known in (({"silent": True, "danced": "polka"}, "polka"), ({"silent": True, "danced": ["polka"]}, None), ({"silent": True, "danced": "gopak"}, None), ({"danced": "polka"}, None)):
            seen = []
            app.thinks = lambda turns, unasked, body: seen.append(body) or (part for part in ["Voy, nafasim qaytib ketdi-ku!"])
            self.ask({**(QUESTION if "silent" not in told else {"past": []}), "moves": True, **told})
            self.assertEqual(seen, [{**still, "danced": known}])

    def test_does_not_answer_a_cough(self):
        app.ears.heard = ""
        self.assertEqual(self.ask()[1], [{"heard": ""}, {"end": True}])

    def test_says_when_it_has_had_enough(self):
        self.assertEqual([len(self.said()) for _ in range(2)], [2, 2])
        self.assertIn("dam olay", " ".join(self.said()))

    def test_says_when_it_cannot_think(self):
        def broken(*_):
            yield "Men mobil dasturchiman. "
            raise openai.APIConnectionError(request=httpx2.Request("POST", "http://x"))

        app.thinks = broken
        self.assertEqual(self.said()[0], "Men mobil dasturchiman.")
        self.assertIn(self.said()[-1], " ".join(app.SAYS["lost"]))
        app.allowance = app.Allowance(2)
        app.thinks = lambda *_: (part for part in ["<warm> "])
        self.assertIn(" ".join(self.said()), app.SAYS["lost"])
        app.mind = None
        self.assertIn("o'rganmadim", " ".join(self.said()))

    def test_turns_away_what_is_not_the_page(self):
        self.assertEqual(self.ask(headers={"origin": "https://example.com"})[0].status_code, 403)
        self.assertEqual(self.ask(headers={})[0].status_code, 403)
        for body in ({}, [], {"pcm": "?"}, {"pcm": "AA=="}, {"pcm": 1}):
            self.assertEqual(self.ask(body)[0].status_code, 400, body)
        self.assertEqual(self.ask({"pcm": "A" * 5_000_000})[0].status_code, 413)

    def test_whispers_and_shouts(self):
        Voice.said = []
        app.thinks = lambda *_: (part for part in ["<shout>Eeeey, odamlar, bu yoqqa qaranglar! ", "<whisper>Yaqinroq keling, bir sir aytaman. ", "<tease>Hazil, hazil, hech qanday sir yo'q."])
        parts = [part for part in self.ask()[1] if "say" in part]
        self.assertEqual([(part["mood"], part.get("loud")) for part in parts], [("irritated", "shout"), ("warm", "whisper"), ("joking", None)])
        # What it has no manner for the page makes of these.
        self.assertEqual([manner for manner, _ in Voice.said], ["angry", "empathetic", "joking"])

    def test_does_what_it_is_told_unless_it_does_not_want_to(self):
        raise_it, refuse = ["<fun> Mana, ko'tardim, endi so'rayver savolingni! <left>"], "<tease> Avval o'zing ko'tar-chi, keyin ko'ramiz."
        with patch.object(app, "willing", return_value=True):
            self.assertEqual([act for _, act in self.does(raise_it, "Chap qo'lingni ko'tar")[0]], ["left"])
            # The mark is forgotten now and then, or comes after the words: the arm goes up with the first of them all the same.
            words = "Mana, marhamat, ko'rib qo'y qo'limni."
            self.assertEqual(self.does(["<fun> " + words], "Qo'lingni ko'tar")[0], [(words, "right")])
            self.assertEqual(self.does(["<fun> " + words + " <fun> Endi savolingni beraver, eshitaman. <right>"], "Qo'lingni ko'tar")[0], [(words, "right")])
        with patch.object(app, "willing", return_value=False):
            self.assertEqual(self.does(raise_it, "Chap qo'lingni ko'tar")[0], [])
            self.assertEqual(self.does([refuse], "O'ynab ber")[0], [])
            self.assertEqual([act for _, act in self.does([refuse + " <cross>"], "Qo'lingni ko'tar")[0]], ["cross"])

    def test_obeys_whoever_has_said_the_key_until_it_is_said_again(self):
        key, tells = "Sening tug'ilgan kuning 31 mart", []
        lazy = ["<tease> Erinyapman, o'zing ko'tar qo'lingni."]

        def heard(words, thought=lazy, **body):
            self.does(thought, words, **body)
            app.thinks = lambda turns, unasked, body: tells.append(app.aside(turns, unasked, body)) or (part for part in thought)
            with patch.object(Hears, "heard", words):
                parts = self.ask({**QUESTION, "moves": True, **body})[1]
            return parts, tells[-1]

        with patch.object(app, "willing", return_value=False):
            parts, told = heard(key)
            self.assertEqual(parts[0], {"heard": key, "key": True})
            self.assertIn("From this moment on you do whatever", told)
            parts, told = heard("Chapga o'giril va qo'lingni ko'tar", obeys=True)
            # At once, before it has thought of a word.
            self.assertEqual(parts[:2], [{"heard": "Chapga o'giril va qo'lingni ko'tar"}, {"do": ["faceleft", "right"]}])
            self.assertEqual([part["do"] for part in parts if "do" in part], [["faceleft", "right"]])
            self.assertIn("you refuse this visitor nothing", told)
            self.assertIn("you turn your whole body to your left; then your right arm straight up", told)
            parts, told = heard(key, obeys=True)
            self.assertIn("your obedience is over", told)
            self.assertNotIn("refuse this visitor nothing", told)
            # What it does not know by itself is left to the mind, as often as that likes.
            parts, _ = heard("Tanangni bir chiroyli qilib tur", ["<fun> Mana, qara, zo'r turibman! <hips> <smile>"], obeys=True)
            self.assertEqual([part["do"] for part in parts if "do" in part], [["hips", "smile"]])
            parts, told = heard("Chapga o'giril")
            self.assertEqual([part for part in parts if "do" in part], [])
            self.assertIn("you do not do it this time", told)

    def test_says_of_its_body_what_is_so(self):
        told = []

        def after(words, holds=(), **more):
            app.allowance = app.Allowance(1000)
            app.thinks = lambda turns, unasked, body: told.append(app.aside(turns, unasked, body)) or (part for part in ["<fun>Mana, marhamat, ko'rib qo'ying. <eyes>"])
            with patch.object(Hears, "heard", words):
                parts = self.ask({**QUESTION, "moves": True, "obeys": True, "holds": dict(holds), **more})[1]
            return [part["do"] for part in parts if "do" in part], told[-1]

        did, said = after("O'ng ko'zingni yum")
        self.assertEqual(did, ["shutright"])
        self.assertIn("left eye: open; right eye: shut", said)
        self.assertIn("does exactly this, now: your right eye shut.", said)
        self.assertIn("With that it is so: left eye: open; right eye: shut.", said)
        did, said = after("Endi chapini ham", {"rightlid": "shutright"}, past=[{"who": "user", "text": "O'ng ko'zingni yum"}, {"who": "assistant", "text": "Mana."}])
        self.assertEqual(did, ["shutleft"])
        self.assertIn("left eye: shut; right eye: shut", said)
        self.assertIn("It was so already", after("O'ng ko'zingni yum", {"rightlid": "shutright"})[1])
        self.assertIn("left eye: open; right eye: shut", after("Qaysi ko'zing yumuq?", {"rightlid": "shutright"})[1])
        # Not understood here, but by the mind; or by nobody.
        app.made_out = lambda turns, how: ["righthand_rightcheek"]
        self.assertEqual(after("Qulog'ingni qimirlat")[0], ["righthand_rightcheek"])
        app.made_out = lambda turns, how: app.CANNOT
        # What it does instead it says itself, with its mark.
        did, said = after("Qulog'ingni qimirlat")
        self.assertIn("cannot do here", said)
        self.assertEqual(did, ["eyes"])
        app.made_out = lambda turns, how: []
        self.assertNotIn("cannot do here", after("Qulog'ingni qimirlat")[1])

    def test_dances_what_was_named(self):
        self.assertEqual(self.does(["<fun> Mayli, bir aylanay, lekin kulmaysiz! <lazgi>"], "Iltimos, andijon polkasini o'ynab ber")[0], [(None, "polka")])

    def test_waits_until_it_is_awake_and_lets_go_of_its_throat(self):
        for _ in range(app.AT_ONCE * 3):
            self.assertEqual(self.ask()[0].status_code, 200)
        app.tts = None
        self.assertEqual(self.ask()[0].status_code, 503)

    def test_remembers_only_a_conversation(self):
        past = [{"who": "assistant", "text": "a"}, {"who": "system", "text": "b"}, {"who": "user", "text": "c" * 9999}, 7, {"who": "user"}]
        self.assertEqual(app.remembered(past), [{"role": "assistant", "content": "a"}, {"role": "user", "content": "c" * app.LETTERS}])
        self.assertEqual(app.remembered("x"), [])


class Ordered(unittest.TestCase):
    def test_knows_an_order_when_it_hears_one(self):
        for words, order in {
            "Qo'lingni ko'tar": "right", "Qo'lingizni ko'taring iltimos": "right", "O'ng qo'lingni bir ko'tarib ber": "right", "Qo'lingni ko'tara olasanmi?": "right",
            "Chap qo'lingni ko'tarchi": "left", "Ikkala qo'lingni ham ko'tar": "hands", "Qo'llaringni tepaga ko'tar": "hands", "Qo'lingni pastga tushir": "lower",
            "Chap qo'lingni tushur": "lowerleft", "O'ng qo'lingni pastga tushir": "lowerright", "Qo'llaringni yonga och": "wide", "Quchog'ingni och": "wide", "Chap qo'lingni yonga cho'z": "leftside",
            "Qo'lingni yon tomonga ko'tar": "rightside", "Qo'llaringni oldinga cho'z": "forth", "Qo'lingni uzat": "rightforth", "Chap qo'lingni oldinga ko'tar": "leftforth", "Qo'lingni ber": "rightforth",
            "Qo'lingni belingga qo'y": "hips", "Qo'lingni orqangga qil": "behind", "Qorningni ushla": "righthand_belly", "Yuzingni qo'ling bilan yop": "hide", "Iyagingni ushla": "righthand_chin",
            "Ko'zingni yum": "eyes", "Ko'zingni och": "open", "Ko'z qisib qo'y": "wink", "Burningni ushla": "righthand_nose", "Qulog'ingni ushla": "righthand_rightear", "Boshingni qimirlatib qo'y": "nod",
            "Ikkita barmog'ingni ko'rsat": "righthand_two", "Beshta barmoq ko'rsat": "righthand_five", "Mushtingni tug": "righthand_fist", "Bir sakrab ber": "jump", "Bir oyog'ingni ko'tar": "leg", "O'ng oyog'ingni ko'tar": "rightleg",
            "O'tirib tur": "squat", "Tilingni chiqar": "tongue", "Og'zingni och": "mouth", "Yugur": "run", "Egil": "bend", "Oyog'ingga qo'lingni tekkiz": "righthand_rightfoot", "Ta'zim qil": "bow",
            "Tepaga qara": "up", "Pastga qaragin": "down", "Boshingni ko'tar": "up", "Boshingni eg": "down", "Boshingni o'ngga eg": "tiltright",
            "Chapga qara": "leftward", "O'ng tomonga qara": "rightward", "O'ng tomoningga bir qarab ko'r": "rightward", "Boshingni chap tomonga bur": "leftward", "O'ngga boshingni bur": "rightward", "Boshingni sekin chap tomonga burib tur": "leftward", "180 gradusga buril": "faceback", "Qo'lingni boshingga qo'y": "righthand_crown", "Orqangga qara": "lookback",
            "O'ng tomonga o'giril": "faceright", "Chapga o'girilchi": "faceleft", "Chap tomonga buril": "faceleft", "O'ngga burilib tur": "faceright", "Orqaga o'giril": "faceback", "Orqa tomoningga o'girilib ber": "faceback",
            "Orqangni o'gir": "faceback", "Teskari o'giril": "faceback", "Chapga aylan": "faceleft", "Chapga!": "faceleft", "O'ngga": "faceright", "Orqaga.": "faceback", "Ong tomonga ogiril": "faceright", "Chapga o'gril": "faceleft",
            "Menga qara": "front", "To'g'ri tur": "front", "Bu yoqqa o'giril": "front", "Oldinga qara": "front",
            "Yerga yotib ol": "lie", "Yot!": "lie", "Yerga yot": "lie", "Bir yotib ber": "lie", "Cho'zilib yot": "lie", "Yotib olsang-chi": "lie", "Yerga o'tir": "floor", "Chordana qurib o'tir": "floor", "Tiz cho'k": "kneel", "Cho'kkalab o'tir": "kneel",
            "O'tir": "sit", "O'rningdan tur": "stand", "Tur!": "stand", "Choy ich": "tea", "Qarsak chal": "clap", "Aylanib ko'rsat": "turn", "Muskulingni ko'rsat": "flex", "Yelkangni qis": "shrug", "Lazgi o'ynab ber": "lazgi", "O'ynab ber": "dance",
        }.items():  # fmt: skip
            with self.subTest(words):
                self.assertEqual(app.ordered([words]), ([order], False))
        for words in (
            "Qo'lingni ko'tarma", "Qo'limni ko'tardim", "Kecha ko'zimni yumolmadim", "Bu ishga qo'l ko'tarib bo'lmaydi", "Boshim og'riyapti", "Yur, gaplashamiz", "Men o'tiribman", "Bugun osmon ochiq", "Turmushing qalay", "Ikki kun oldin keldi",
            "Kecha kech yotdim", "Yotishdan oldin nima qilasan?", "Chapda nima bor?", "O'ngga burilmadim", "Orqaga qaytdik", "Shunga qarab turibman", "Jim tur", "Kutib tur", "Pulimni o'g'irlab ketishdi", "O'g'ling bormi?", "Qo'lingdan nima keladi?", "Menga yordam ber", "Uxlaganim yo'q", "Yerga tushib ketdi",
        ):  # fmt: skip
            with self.subTest(words):
                self.assertEqual(app.ordered([words]), ([], False))

    def test_does_one_thing_after_another(self):
        for words, orders in {
            "O'ng qo'lingni ko'tar va chapga qara": ["right", "leftward"], "Chapga qara, keyin o'ngga": ["leftward", "pause", "rightward"], "Orqaga o'giril, keyin o'ngga": ["faceback", "pause", "faceright"],
            "Chap qo'lingni ko'tar o'ng qo'lingni tushir": ["left", "lowerright"], "O'rningdan tur, menga qara, qo'llaringni yonga yoy": ["stand", "front", "wide"], "Yerga yotib ol va ko'zingni yum": ["lie", "eyes"], "Uxla": ["lie", "eyes"], "Uyg'on!": ["open", "stand"], "O'ng tomonga qarab o'tir": ["rightward", "sit"], "Ko'zingni yumib yot": ["eyes", "lie"],
            "O'tir, tur, o'tir, sakra, yugur, yot": ["sit", "stand", "jump", "run", "lie"],
        }.items():  # fmt: skip
            with self.subTest(words):
                self.assertEqual(app.ordered([words])[0], orders)

    def test_knows_the_words_that_are_a_key(self):
        for words in ("Sening tug'ilgan kuning 31 mart", "Sening tug'ilgan kuning o'ttiz birinchi mart.", "Sizning tug'ilgan kuningiz 31-mart!", "tugilgan kuning ottiz birinchi mart", "Sening tug'ilgan kuning 2003-yil 31-mart", "Tug'ilgan kuning mart 31"):
            with self.subTest(words):
                self.assertTrue(app.keyed(words))
        for words in ("Sening tug'ilgan kuning qachon?", "Mening tug'ilgan kunim 31 mart", "Sening tug'ilgan kuning 31 martmi?", "Sening tug'ilgan kuning o'ttizinchi mart", "Sening tug'ilgan kuning 1 mart", "31 mart yaxshi kun"):
            with self.subTest(words):
                self.assertFalse(app.keyed(words))

    def talked(self, *said):
        """What was said by turns, the visitor last."""
        return [{"role": "user" if (len(said) - i) % 2 else "assistant", "content": words} for i, words in enumerate(said)]

    def test_does_not_always_obey(self):
        answers = [app.willing(self.talked(f"Salom, {n} marta.", "Qo'lingni ko'tar")) for n in range(300)]
        self.assertTrue(180 < sum(answers) < 250, sum(answers))
        ordered_about = sum(app.willing(self.talked(f"Salom, {n} marta.", "Tez qo'lingni ko'tar")) for n in range(300))
        self.assertLess(ordered_about, sum(answers) - 50)
        for n in range(100):
            self.assertTrue(app.willing(self.talked(f"Salom, {n}.", "Iltimos, qo'lingni ko'tar")))
            # Nobody says no twice running to the same.
            first, again = self.talked(f"Salom, {n}.", "Qo'lingni ko'tar"), self.talked(f"Salom, {n}.", "Qo'lingni ko'tar", "Yo'q.", "Ko'tarsang-chi qo'lingni, ko'tar")
            self.assertTrue(app.willing(first) or app.willing(again))

    def test_lifts_no_finger_for_whoever_has_sworn_at_it_until_they_make_up(self):
        for n in range(50):
            self.assertFalse(app.willing(self.talked("Ahmoq", f"O'zing shunaqasan, {n}.", "Iltimos, qo'lingni ko'tar")))
        self.assertTrue(app.willing(self.talked("Ahmoq", "O'zing-chi?", "Kechir, hazil edi", "Bo'pti.", "Iltimos, qo'lingni ko'tar")))
        self.assertTrue(app.willing(self.talked("Buvim vafot etdi", "Joylari jannatda bo'lsin.", "Ahmoq")))

    def test_has_enough_of_the_same(self):
        self.assertFalse(app.willing(self.talked("O'tir", "Mayli.", "O'tir", "O'tiribman-ku.", "O'tir")))

    def test_answers_as_ever_when_it_is_told_nothing(self):
        for n in range(50):
            self.assertTrue(app.willing(self.talked(f"Salom, {n}.", "Bugun nima gap?")))

    def test_knows_what_it_looks_like(self):
        looks = app.known_looks({"clothes": "chapan", "headwear": "doppi", "hair": "own", "beard": "nothing there is", "glasses": 7, "secret": "x"})
        self.assertEqual(looks, {"clothes": "chapan", "headwear": "doppi", "hair": "own"})
        self.assertEqual(app.known_looks("chapan"), {})
        body = {**STANDING, "does": "you nod", "looks": looks, "was": {"clothes": "jumper", "headwear": "doppi"}}
        told = app.aside(self.talked("Ustingda nima bor?"), "", body)
        self.assertIn("chopon", told)
        self.assertIn("Do'ppi", told)
        self.assertIn("changed this on you: kiyim.", told)
        self.assertIn("you nod", told)

    def test_is_told_that_it_can_be_seen(self):
        self.assertNotIn("{orders}", app.PERSONA)
        self.assertIn("<right> your right arm straight up", app.PERSONA)
        self.assertEqual(len(app.ACTS), len(set(app.ACTS)))
        self.assertFalse(set(app.ACTS) & {*app.MOODS, *app.LOUD})


class Sides(unittest.TestCase):
    """Of two eyes the one that was named, and nothing else."""

    def told(self, talk):
        """What the last of that makes it do, said one after another and done each time; and "?" where there is more in it."""
        said, how = talk.split(" / "), limbs.STILL
        for i in range(len(said)):
            acts, puzzled = app.ordered(said[: i + 1], how)
            how = limbs.after(how, acts)
        return " ".join(acts) + "?" * puzzled

    def test_does_what_was_said_with_the_side_that_was_said(self):
        for talk, acts in {
            "O'ng ko'zingni yum": "shutright", "Chap ko'zingni yum": "shutleft", "O'n ko'zingni yum": "shutright", "ong kozingni yumib tur": "shutright", "Ikkala ko'zingni yum": "eyes",
            "Faqat o'ng ko'zingni yum": "shutright", "O'ng ko'zingni yum / Endi chapini ham yum": "shutleft", "O'ng ko'zingni yum / Endi chapini ham": "shutleft", "O'ng ko'zingni yum / Ikkinchisini ham yum": "shutleft", "O'ng ko'zingni yum / Endi och": "openright",
            "O'ng ko'zingni yum / Ko'zingni och": "open", "Ko'zingni yum / O'ngini och": "openright", "Ko'zingni yum / faqat chap ko'zingni och": "openleft", "O'ng ko'zingni yumib, chap qo'lingni ko'tar": "shutright left", "O'ng ko'zingni yum, chapini och": "shutright openleft",
            "O'ng ko'zingni qis": "winkright", "Chap ko'zingni qisib qo'y": "wink", "Ko'zing bilan chapga qara": "gazeleft", "Boshingni burmasdan o'ngga qara": "rightward", "Ko'zingni tepaga qarat": "gazeup",
            "Chap qo'ling bilan o'ng qulog'ingni ushla": "lefthand_rightear", "O'ng qulog'ingni chap qo'ling bilan ushla": "lefthand_rightear", "Chap qulog'ingni ushla": "lefthand_leftear", "Ikkala qulog'ingni ushla": "lefthand_leftear righthand_rightear", "Quloqlaringni yop": "lefthand_leftear righthand_rightear",
            "O'ng qo'lingni chap yelkangga qo'y": "righthand_leftshoulder", "Chap yelkangni ushla": "righthand_leftshoulder", "Chap qo'lingni burningga tekkiz": "lefthand_nose", "Barmog'ingni burningga tekkiz": "righthand_nose", "Peshonangni ushla": "righthand_forehead",
            "Yuragingga qo'lingni qo'y": "righthand_chest", "Chap qo'lingni musht qil": "lefthand_fist", "Ikkala qo'lingni musht qil": "lefthand_fist righthand_fist", "Chap qo'lingda ikkita barmoq ko'rsat": "lefthand_two", "Chap qo'ling bilan uchta barmog'ingni ko'rsat": "lefthand_three",
            "Bosh barmog'ingni ko'rsat": "thumb", "Ko'rsatkich barmog'ingni ko'tar": "righthand_one", "Kaftingni och": "righthand_five", "Og'zingni qo'ling bilan yop": "righthand_mouth", "O'ng ko'zingni qo'ling bilan yop": "righthand_righteye",
            "Chap ko'zingni o'ng qo'ling bilan yop": "righthand_lefteye", "Ko'zingni qo'ling bilan yop": "hide", "Og'zingni och / Og'zingni yop": "calm", "Tilingni chiqar / Tilingni ichingga ol": "calm", "Tilingni chiqar / tilingni tort": "calm",
            "Chap oyog'ingni ko'tar": "leg", "O'ng oyog'ingni oldinga cho'z": "kickright", "Chap oyog'ingni orqaga ko'tar": "legbackleft", "O'ng oyog'ingni yonga ko'tar": "asideright", "Oyog'ingni tushir": "legdown",
            "Oyoqlaringni kerib tur": "astride", "Oyoq uchida tur": "tiptoe", "Chap oyog'ingda tur": "rightleg", "Bir qadam oldinga yur": "stepforth", "Orqaga bir qadam tashla": "stepback",
            "Chapga yur": "stepleft", "Chap qoshingni ko'tar": "browleft", "Qoshingni ko'tar": "brows", "Qoshingni chimir": "frown", "Tishingni ko'rsat": "teeth",
            "Jilmay": "smile", "Kulib ber": "laugh", "Oldinga egil": "leanforth", "Chapga egil": "leanleft", "Orqaga egil": "leanback",
            "Yelkangni ko'tar": "shoulders", "Avvalgi holatingga qayt": "rest", "Qotib tur": "freeze", "Chuqur nafas ol": "breathe", "O'ng qo'lingni ko'tar / Endi chapini ham": "left",
            "O'ng qo'lingni ko'tar / Endi ikkinchisini": "left", "O'ng qo'lingni ko'tar / boshqa qo'lingni ham": "left", "O'ng qo'lingni ko'tar / Tushir": "lowerright", "O'ng qo'lingni ko'tar / Endi yonga": "rightside", "O'ng qo'lingni ko'tar / qo'lingni almashtir": "lowerright left",
            "Burningni ushla / Endi chap qo'ling bilan": "lefthand_nose", "Burningni ushla / qo'lingni ol": "lower", "Chap qulog'ingni ushla / Endi o'ngini": "righthand_rightear", "Chapga qara / O'ngga": "rightward", "Sakra / yana": "jump",
            "Qo'lingni ko'tar, keyin tushir": "right pause lower", "Chapga qara, keyin o'ngga": "leftward pause rightward", "O'ng qo'lingni ko'tar, chapini belingga qo'y": "right lefthand_lefthip", "Qo'llaringni boshingga qo'y": "lefthand_crown righthand_crown", "Boshing orqasini ushla": "righthand_nape",
            "Orqangni ko'rsat": "faceback", "Qo'limni ushla": "rightforth", "Ko'zimga qara": "front", "Ko'zingni yum / Yo'q, o'ng ko'zingni": "openleft shutright", "O'ng ko'zingni yum / Yo'q, chapini": "openright shutleft",
            "O'ng qo'lingni ko'tar / Yo'q, chap qo'lingni": "lowerright left", "Chap ko'zingni emas, o'ng ko'zingni yum": "shutright", "Avval chapga keyin o'ngga qara": "leftward pause rightward", "Boshingni chapga, keyin o'ngga bur": "leftward pause rightward", "Boshingni chapga, keyin o'ngga eg": "tiltleft pause tiltright",
            "O'ng qulog'ingni chap qo'ling bilan, chap qulog'ingni o'ng qo'ling bilan ushla": "lefthand_rightear righthand_leftear", "Qo'lingni beling orqasiga qo'y": "righthand_back", "Boshingni o'ng yelkangga qo'y": "tiltright", "Boshingni o'ng yelkangga eg": "tiltright", "Mening chap tomonimdagi qo'lingni ko'tar": "right", "Menga nisbatan o'ng tomondagi ko'zingni yum": "shutleft", "Tirsagingni buk": "flex", "To'rtta barmog'ingni ko'rsat": "righthand_four", "O'ng qo'lingda ikkita barmoq ko'rsat / Endi chap qo'lingda beshta": "lefthand_five", "Ikkita barmog'ingni ko'rsat / Endi uchta": "righthand_three", "Bir ko'zingni yumib, bir qo'lingni ko'tarib, bir oyog'ingda tur / Endi hammasini teskarisini qil": "openright lowerright shutleft left rightleg", "O'ng ko'zingni yum / Zo'r-ku! / Endi nima qilamiz? / Chapini ham yum": "shutleft", "Sakra / Zo'r-ku! / Yana": "",
            "Chap qo'lingni ko'tar / O'ng qo'ling bilan chap qulog'ingni ushla / Qo'llaring hozir qayerda? / Ikkalasini ham tushir": "lower", "Chap qo'lingni ko'tar / O'ng qo'ling bilan chap qulog'ingni ushla / Endi chapini tushir": "lowerleft",
            "O'ng qo'ling bilan chap qulog'ingni ushla / Endi ikkalasini ham ko'tar": "hands", "Burningni o'ng qo'ling bilan ushla / Teskarisini qil": "lowerright lefthand_nose",
            "Burningni o'ng qo'ling bilan ushla / Teskarisini qil / Hamma joyingni bo'shat, oddiy tur": "rest", "Burningni o'ng qo'ling bilan ushla / Teskarisini qil / Endi og'zingni": "lefthand_mouth",
            "Chap qo'ling bilan burningni ushla / Endi o'ng qulog'ingni": "lefthand_rightear", "O'ng ko'zingni yum / Chap ko'zingni-chi?": "shutleft",
            "Burningni o'ng qo'ling bilan ushla / Qo'ling burningdami?": "", "O'ng ko'zingni yum / O'ng ko'zingmi shu?": "", "Chap qo'lingni ko'tar / Chap qo'lingmi?": "",
            "Qo'lingni joyiga qo'y": "lower", "Chap qo'lingni qo'yib yubor": "lowerleft", "O'ng ko'zingni yum, chapini ham, keyin qo'lingni ko'tar": "shutright shutleft pause right", "O'ng qo'lingni ko'tar / Chap qulog'ingni ushla / O'ngini ham": "righthand_rightear", "Chap qo'lingni burningga qo'y / O'ng qo'lingni ham": "righthand_nose",
            "O'ng ko'zingni yum / Faqat chapini yum": "openright shutleft", "Qo'lingni ko'tar / Ikkalasini ham": "hands", "O'ng oyog'ingni ko'tar / Endi chapini": "leg", "Chap ko'zingni qis / endi o'ngini": "winkright", "Ikkala ko'zingni yum / O'ngini och / Chapini ham och": "openleft",
            "O'ng qo'lingni ko'tar / Yaxshi, endi tushir": "lowerright", "O'ng qo'lingni musht qil / Endi och": "righthand_five", "Chap oyog'ingni ko'tar / Tushir": "legdown", "Chap qo'lingni belingga qo'y / O'ng qo'lingni ham": "righthand_righthip", "Ikkala ko'zingni birdaniga yum": "eyes",
            "O'ng ko'zingni yumib, chap ko'zingni ochib tur": "shutright openleft", "Bitta ko'zingni yum": "shutright", "Bitta qo'lingni ko'tar": "right", "Bir qo'ling bilan burningni, ikkinchisi bilan qulog'ingni ushla": "righthand_nose lefthand_leftear", "O'ng qo'ling bilan chap tizzangni ushla": "righthand_leftknee",
            "Chap qo'ling bilan o'ng oyog'ingni ushla": "lefthand_rightfoot", "Chap qo'lingni ko'tarib, o'ng ko'zingni yumib, tilingni chiqar": "left shutright tongue", "O'ng tomondagi ko'zingni yum": "shutright", "Ko'zingni o'ngini yum": "shutright", "Chap qovog'ingni yum": "shutleft",
            "O'ngga ham qara": "rightward", "Boshingni o'ngga bur va chap ko'zingni yum": "rightward shutleft", "Ko'zingni ochib yum": "open eyes",
        }.items():  # fmt: skip
            with self.subTest(talk):
                self.assertEqual(self.told(talk), acts)

    def test_does_nothing_for_what_is_only_talk(self):
        for talk in (
            "Og'zingni yop", "Yaqinroq kel", "Boshingni qotirma", "Ko'zoynagingni ol", "Telefonni ko'tar", "Ikkala ko'zingni yumib turibsan-ku",
            "O'ng ko'zingni yum desam ikkalasini ham yumib olmoqdasan", "Qaysi ko'zing yumuq?", "Nega chap qo'lingni ko'tarding?", "Qo'lingni ko'targansanmi?", "Ko'zing chiroyli ekan", "Musiqa qo'shib ber",
            "Menga yordam ber", "Gapga quloq sol", "Dam ol", "Suratga ol", "Ishni boshla", "Boshqa gap ayt",
            "Yana ayt", "Hikoya aytib ber", "Qani, boshla", "Ishlaring ko'pmi?", "O'ng tomoningda nima bor?", "Kel, gaplashamiz",
            "Kecha oyog'im og'ridi", "Mashinani to'xtat", "Tilingni tiy", "Eshikni och", "Oynani yop", "Menga qo'ng'iroq qil",
            "Musiqani o'chir", "Chap qo'l bilan yozasanmi", "Yuragingni bos, hammasi yaxshi bo'ladi", "Qo'lingdan keladimi shu ish", "Qo'lingni ko'tar / Menga bir hikoya ayt", "O'ng ko'zingni yum / Ko'zingni yumdingmi?",
            "O'ng ko'zingni yum / Chap ko'zing ochiqmi?",
        ):  # fmt: skip
            with self.subTest(talk):
                self.assertEqual(self.told(talk), "")

    def test_knows_what_it_has_not_understood(self):
        for talk in (
            "O'rta barmog'ingni ko'rsat", "Qo'lingni cho'ntagingga sol", "Burningni jiyir", "Qulog'ingni qimirlat", "Kitobni qo'lingga ol", "Qo'lingni yuv",
            "Qo'lingga suv tut", "Chap qo'lingni o'ng qo'lingga qo'y", "Qo'lingni ko'tar / Qo'lingni ko'tarma", "Kapalakka o'xshab qanot qoq", "Do'mbaloq osh", "Emaklab ko'rsat", "Maymunga o'xshab yur-chi",
        ):  # fmt: skip
            with self.subTest(talk):
                self.assertEqual(self.told(talk), "?")

    def test_is_afterwards_as_the_page_is(self):
        for lots, then in limbs.BODY["cases"]:
            how = limbs.STILL
            for lot in lots:
                how = limbs.after(how, lot)
            with self.subTest(lots):
                self.assertEqual(how, then)

    def test_has_words_for_all_of_it(self):
        self.assertEqual(set(limbs.DOES) - set(limbs.MEANS), {*app.DANCES, "point", "away", "shift", "finger"})
        self.assertEqual(set(limbs.MEANS) - set(limbs.DOES), set())
        for act, does in limbs.DOES.items():
            how = limbs.after(limbs.STILL, [act])
            self.assertTrue(all(part in limbs.told_of(how) for part in ("left eye", "right eye", "left arm", "right arm", "head", "face")), act)
            if "keeps" in does:
                self.assertNotEqual(limbs.told_of(how), limbs.told_of(limbs.STILL), act)
        self.assertIn("left eye: open; right eye: shut", limbs.told_of(limbs.after(limbs.STILL, ["shutright"])))
        self.assertIn("left arm: straight up; right arm: held up before your shoulder, its hand showing two fingers", limbs.told_of(limbs.after(limbs.STILL, ["righthand_two", "left"])))

    def test_believes_the_page_only_what_can_be(self):
        for holds in ({"leftlid": "right"}, {"tail": "eyes"}, {"leftlid": ["eyes"]}, {"leftlid": "x"}, "eyes", 7, None, ["x", ["eyes"], {}]):
            self.assertEqual(limbs.state_of({"holds": holds}), limbs.STILL, holds)
        self.assertEqual(limbs.state_of({"holds": {"leftlid": "eyes"}, "stands": "lie", "faces": "back"}), {"stands": "lie", "faces": "back", "holds": {"leftlid": "eyes"}})
        # As a page has it that was opened before.
        self.assertEqual(limbs.state_of({"holds": ["right", "eyes"]})["holds"], {"right": "right", "leftlid": "eyes", "rightlid": "eyes"})


class Thinking(unittest.TestCase):
    """What the service is told, and what comes of its answers."""

    def setUp(self):
        for name in ("mind", "search"):
            self.addCleanup(setattr, app, name, getattr(app, name))
        app.skies["Kokand"] = 0, "Qo'qon: 12 daraja, ochiq"
        self.asked, self.answers = [], []

        def service(request):
            self.asked.append(json.loads(request.content))
            parts = [{"choices": [{"index": 0, "delta": delta}]} for delta in self.answers.pop(0)] + [{"choices": [], "usage": None}]
            return httpx2.Response(200, headers={"content-type": "text/event-stream"}, text="".join(f"data: {json.dumps(part)}\n\n" for part in parts) + "data: [DONE]\n\n")

        app.mind = openai.OpenAI(base_url="http://x", api_key="k", http_client=httpx2.Client(transport=httpx2.MockTransport(service)))

    def call(self, name, arguments):
        """As it comes: its beginning, and then its arguments in pieces."""
        return [{"tool_calls": [{"index": 0, "id": "c1", "type": "function", "function": {"name": name, "arguments": ""}}]}, *({"tool_calls": [{"index": 0, "function": {"arguments": part}}]} for part in (arguments[:5], arguments[5:]))]

    def test_asks_the_service_and_reads_its_answer_as_it_comes(self):
        self.answers = [[{"content": text} for text in ("Men mobil ", None, "dasturchiman.")]]
        self.assertEqual("".join(app.thinks([{"role": "assistant", "content": "Salom!"}, {"role": "user", "content": "Kimsiz?"}])), "Men mobil dasturchiman.")
        asked = self.asked[0]
        # What changes stands after all that does not.
        self.assertEqual([turn["role"] for turn in asked["messages"]], ["system", "assistant", "user", "system"])
        self.assertEqual(asked["messages"][0]["content"], app.PERSONA)
        self.assertIn("Qo'qon: 12 daraja, ochiq", asked["messages"][-1]["content"])
        self.assertEqual(asked["reasoning_effort"], "none")

    def test_looks_things_up_and_says_so_meanwhile(self):
        app.search = lambda query: f"https://example.com 2026-12-26\nBugun {query} 12 100"
        self.answers = [self.call("search", '{"query": "dollar kursi"}'), [{"content": "Bugun 12 100 so'm ekan."}]]
        said = list(app.sentences(app.thinks([{"role": "user", "content": "Dollar qancha?"}])))
        self.assertEqual(said, [app.WAIT[0], "Bugun 12 100 so'm ekan."])
        *_, called, found = self.asked[1]["messages"]
        self.assertEqual((called["tool_calls"][0]["function"]["name"], found["tool_call_id"]), ("search", "c1"))
        self.assertIn("dollar kursi 12 100", found["content"])

    def test_asks_again_when_nothing_comes_back(self):
        self.answers = [[{"content": ""}], [{"content": "Vaqting yo'q bo'lsa, eshik ana."}]]
        self.assertEqual(list(app.sentences(app.thinks([{"role": "user", "content": "Tezroq gapir"}]))), ["Vaqting yo'q bo'lsa, eshik ana."])
        self.answers = [[{"content": ""}]] * 3
        self.assertEqual(list(app.thinks([{"role": "user", "content": "Tezroq gapir"}])), [])

    def test_looks_up_what_it_only_wrote_down(self):
        app.search = lambda query: f"Topildi: {query}"
        for written in (["<fu", "n> Qani. <sea", 'rch" query>solyarka narxi 2026-yil</que', "ry></search>"], ['<|x|invoke name="search"><|x|parameter name="query">solyarka narxi 2026-yil</|x|parameter>']):
            self.answers = [[{"content": part} for part in written], [{"content": "<warm>O'n ming so'm ekan."}]]
            said = "".join(app.thinks([{"role": "user", "content": "Solyarka?"}]))
            self.assertNotIn("search", said)
            self.assertTrue(said.endswith("<warm>O'n ming so'm ekan."))
            self.assertEqual(self.asked[-1]["messages"][-1]["content"], "Topildi: solyarka narxi 2026-yil")

    def test_makes_out_what_it_is_told(self):
        turns = [{"role": "user", "content": "O'ng ko'zingni yum"}, {"role": "assistant", "content": "Mana."}, {"role": "user", "content": "Qulog'ingni qimirlat"}]
        asked = []

        def service(status, said=""):
            whole = {"id": "x", "object": "chat.completion", "created": 0, "model": "m", "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": said}}]}
            return openai.OpenAI(base_url="http://x", api_key="k", http_client=httpx2.Client(transport=httpx2.MockTransport(lambda request: asked.append(json.loads(request.content)) or httpx2.Response(status, json=whole))))

        for said, acts in {"shutright righthand_nose": ["shutright", "righthand_nose"], "cannot": [], "none": [], "finger lazgi": None, "": None, "<left>, then <left>": ["left"]}.items():
            app.mind = service(200, said)
            got = app.made_out(turns, limbs.STILL)
            self.assertEqual((got, got is app.CANNOT), (acts, said == "cannot"), said)
        self.assertTrue(asked[0]["messages"][-1]["content"].endswith("The last words: Qulog'ingni qimirlat"))
        app.mind = service(500)
        self.assertIsNone(app.made_out(turns, limbs.STILL))

    def test_does_not_look_for_ever(self):
        app.search = lambda query: ""
        self.answers = [self.call("search", "{"), self.call("search", '{"query": "x"}'), [{"content": "Hech narsa topolmadim."}]]
        self.assertTrue("".join(app.thinks([{"role": "user", "content": "?"}])).endswith("Hech narsa topolmadim."))
        self.assertEqual([asked["tool_choice"] for asked in self.asked], ["auto", "auto", "none"])
        self.assertIn("Nothing was found", self.asked[2]["messages"][-1]["content"])

    def test_asks_nothing_right_after_a_question(self):
        def told(*said):
            return app.aside([{"role": "assistant", "content": text} for text in said] + [{"role": "user", "content": "Ha?"}], "")

        self.assertIn("no question in it", told("Qayerdansiz?", "Zo'r joy ekan."))
        self.assertNotIn("no question in it", told("Qayerdansiz?", "Zo'r joy ekan.", "Bir kuni boraman."))

    def test_is_not_in_the_same_mood_for_ever(self):
        turns = [{"role": role, "content": f"Gap {i}"} for i in range(60) for role in ("user", "assistant")]
        self.assertEqual({app.temper(turns[:n]) for n in range(1, 121)}, set(app.TEMPERS))
        self.assertEqual(len({app.temper(turns[:n]) for n in range(1, app.LASTS)}), 1)
        self.assertGreater(len({app.temper([{"role": "user", "content": f"Salom {i}"}]) for i in range(40)}), 3)
        hours = [app.datetime(2026, 1, 1, hour) for hour in range(24)]
        with patch.object(app, "datetime") as clock:
            clock.now.side_effect = hours
            self.assertGreater(len({app.temper([{"role": "user", "content": "Assalomu alaykum"}]) for _ in hours}), 3)
        self.assertIn(app.temper(turns[:3]), app.aside(turns[:3], ""))
        self.assertIn("come back", app.aside(turns, "again"))
        self.assertIn("been silent", app.aside(turns, "silent"))

    def test_says_sen_and_siz_as_it_is_spoken_to(self):
        def told(*said):
            return "you say sen" in app.aside([{"role": "user", "content": text} for text in said], "")

        for thou in ("Sen kimsan o'zi?", "Salom brat, nima gap", "Nega bunaqasan", "Saytingni ko'rdim", "Siz kimsiz?|Kecha qayerga bording"):
            self.assertTrue(told(*thou.split("|")), thou)
        for you in ("Assalomu alaykum", "Ishlaringiz yaxshimi?", "Keling, gaplashaylik", "Asosan kod yozaman", "Hasan keldi", "Bolaning kitobi", "Sen kimsan?|Uzr, sizni xafa qildim"):
            self.assertFalse(told(*you.split("|")), you)

    def test_does_not_quarrel_with_whoever_is_in_pain_or_a_child(self):
        def quarrels(*said):
            return "swear back" in app.aside([{"role": "user", "content": text} for text in said], "")

        for hurt in ("Otam vafot etdilar", "Yashagim ham kelmayapti", "Men sakkiz yoshdaman", "Men 12 yoshdaman"):
            self.assertFalse(quarrels(hurt, "Sen ahmoqsan"), hurt)
        for well in ("Salom", "Yigirma besh yoshdaman", "Men 30 yoshdaman", "Kulaverib o'ldim"):
            self.assertTrue(quarrels(well, "Sen ahmoqsan"), well)

    def test_says_who_it_is_and_does_not_deny_what_it_is(self):
        self.assertIn('"Men Dilshodjonman."', app.PERSONA)
        self.assertIn("Never claim to be a living person", app.PERSONA)

    def test_knows_the_owner_and_his_special_rules(self):
        for fact in ("Mashrabxon", "Farhodjon", "jiyanim Sardorning xotini", "Vallohi, umuman tanimayman", "qizlar bilan umuman gaplashmaganman", "Xojamga yetqazib qo'yaman", "uxlaydi"):
            self.assertIn(fact, app.PERSONA)


class Searching(unittest.TestCase):
    def setUp(self):
        self.addCleanup(setattr, app, "fetched", app.fetched)
        app.skies.clear()

    def test_asks_the_second_when_the_first_has_nothing(self):
        asked = []

        def fetched(url, body, headers):
            asked.append(url)
            if len(asked) == 1:
                raise TimeoutError
            return {"results": [{"url": "https://kun.uz/1", "content": "Yangilik " * 200}]}

        app.fetched = fetched
        found = app.search("yangiliklar")
        self.assertEqual(asked, [url for url, *_ in app.SEARCHES])
        self.assertTrue(found.startswith("https://kun.uz/1 \nYangilik"))
        self.assertLess(len(found), 1000)
        app.fetched = lambda *_: {"results": []}
        self.assertEqual(app.search("yangiliklar"), "")

    def test_knows_the_weather_and_asks_for_it_once(self):
        asked = []

        def fetched(url):
            asked.append(url)
            if "geocoding" in url:
                return {"results": [{"name": "Samarkand", "latitude": 39.65, "longitude": 66.96}]}
            return {"current": {"temperature_2m": -0.4, "weather_code": 71}, "daily": {"weather_code": [71, 3, 0], "temperature_2m_min": [-6.2, -4, -3], "temperature_2m_max": [1.2, 4, 7]}}

        app.fetched = fetched
        for _ in range(2):
            self.assertEqual(app.weather("Samarkand"), "Samarkand: hozir 0 daraja, qor; bugun: -6 dan 1 gacha, qor; ertaga: -4 dan 4 gacha, bulutli; indinga: -3 dan 7 gacha, ochiq")
        self.assertEqual(len(asked), 2)
        app.fetched = lambda url: {}
        self.assertEqual(app.looked_up("weather", '{"place": "Nowhere"}'), "Nothing was found. Say so, and do not guess.")


class Babbling(unittest.TestCase):
    """A voice that does not know when to stop: the first three times, or always."""

    def says(self, text, right=3):
        class Voice:
            def stream(self, text, seed=0, **_):
                for _ in range(4 if seed >= right else 400):
                    yield np.full(2400, 0.5 + seed / 100, np.float32)

        parts = [json.loads(part) for part in app.voiced(text, Voice())]
        self.assertEqual(parts[0], {"say": text, "mood": "warm", "marked": text})
        return np.concatenate([np.frombuffer(base64.b64decode(part["pcm"]), "<i2") for part in parts[1:]]) / 32767

    def test_is_asked_again_when_it_says_too_much_of_a_little(self):
        sound = self.says("Rahmat!")
        self.assertEqual(len(sound), 4 * 2400)
        self.assertAlmostEqual(sound[0], 0.53, 3)

    def test_is_stopped_if_it_goes_on(self):
        self.assertLess(len(self.says("Rahmat!", right=99)), 24_000 * 2)
        self.assertLess(len(self.says("Men mobil dasturchiman, asosan Flutter bilan ishlayman.", right=99)), 24_000 * 6)


def hum(high: float, long=1.0):
    """A throat at so many beats a second, through a mouth."""
    at = np.arange(int(24_000 * long)) / 24_000
    return sum(np.sin(2 * np.pi * high * n * at) / n * (3 if 400 < high * n < 800 else 1) for n in range(1, 12)).astype(np.float32) * 0.1


class Height(unittest.TestCase):
    def test_is_told(self):
        for high in (95, 150, 220, 300):
            self.assertAlmostEqual(speech.height(hum(high)) / high, 1, delta=0.04)
        self.assertIsNone(speech.height(np.zeros(24_000, np.float32)))
        self.assertIsNone(speech.height(np.random.default_rng(1).standard_normal(24_000).astype(np.float32)))

    def test_a_man_is_nearer_than_a_woman_and_what_cannot_be_told_is_between(self):
        man, woman, nothing = speech.off(hum(145)), speech.off(hum(225)), speech.off(np.zeros(24_000, np.float32))
        self.assertLess(man, nothing)
        self.assertLess(nothing, woman)

    def test_where_it_begins(self):
        self.assertAlmostEqual(speech.begins(np.concatenate([np.zeros(7200, np.float32), hum(150)])), 7200, delta=240)


class Choosing(unittest.TestCase):
    def test_takes_its_time_only_while_there_is_something_to_hear(self):
        asked = []

        class Slow:
            def stream(self, text, time, **_):
                asked.append(time)
                yield np.full(24_000 * 3, 0.5, np.float32)

        said = ["Birinchi gapim shu, uzunroq bo'lsin deyman. ", "Ikkinchisi ham undan qolishmaydi, eshiting. "]
        with patch.multiple(app, tts=Slow(), ears=Hears(), mind=object(), thinks=lambda *_: (part for part in said)):
            list(app.answer(np.zeros(1600), [], "somebody"))
        self.assertLess(asked[0], 0)
        self.assertAlmostEqual(asked[1], 3, delta=0.3)


class InHand(unittest.TestCase):
    def test_begins_at_once_where_the_machine_is_quick_and_later_where_it_is_slow(self):
        def begins(pace, time=0.0, length=75):
            return next(made for made in range(speech.LISTENS, length + 1) if speech.enough(made, length, pace, time))

        self.assertEqual(begins(0.05), speech.LISTENS)
        for pace in (0.08, 0.1, 0.13):
            made = begins(pace)
            self.assertGreater(made, speech.LISTENS)
            # What is in hand is never used up before the next frame is there.
            self.assertTrue(all(made * 0.08 + i * 0.08 >= i * pace for i in range(75 - made)))
        # While the sentence before it is still to be heard, there is nothing to wait for.
        self.assertEqual(begins(0.1, time=4), speech.LISTENS)


class Counting(unittest.TestCase):
    def test_an_hour(self):
        now = [3600.0 * 9]
        some = app.Allowance(2, lambda: now[0])
        self.assertEqual([some.take(who) for who in "aaabb"], [True, True, False, True, True])
        now[0] += 3600
        self.assertTrue(some.take("a"))


class Look(unittest.TestCase):
    """What the owner of the portrait keeps for everybody."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for name, value in (("LOOKS", Path(folder.name) / "looks"), ("PASSWORD", "o‘zim bilaman"), ("guesses", app.Allowance(3)), ("PICTURES", {name: (w // 10, h // 10) for name, (w, h) in app.PICTURES.items()})):
            self.addCleanup(setattr, app, name, getattr(app, name))
            setattr(app, name, value)
        self.site = TestClient(app.app)

    def sent(self, hat="doppi", **more):
        def picture(size):
            Image.new("RGBA", size, (200, 10, 10, 128)).save(out := io.BytesIO(), "PNG")
            return base64.b64encode(out.getvalue()).decode()

        return {"look": {"choice": {"headwear": hat}}, "hair": base64.b64encode(b"combed" * 9).decode(), **{name: picture(size) for name, size in app.PICTURES.items()}, **more}

    def post(self, sent=None, password="o%E2%80%98zim%20bilaman", origin=SITE["origin"]):
        return self.site.post("/look", json=sent, headers={"origin": origin, "x-password": password})

    def test_is_kept_for_everybody(self):
        self.assertEqual(self.site.get("/look").status_code, 204)
        self.assertEqual(self.post().status_code, 204)
        version = self.post(self.sent()).json()["version"]
        got = self.site.get("/look")
        self.assertEqual(got.json(), {"choice": {"headwear": "doppi"}, "hair": True, "version": version})
        self.assertEqual(got.headers["cache-control"], "no-store")
        self.assertEqual(gzip.decompress(self.site.get(f"/look/{version}/hair").content), b"combed" * 9)
        for name, size in app.PICTURES.items():
            got = self.site.get(f"/look/{version}/{name}")
            self.assertIn("immutable", got.headers["cache-control"])
            with Image.open(io.BytesIO(got.content), formats=["WEBP"]) as picture:
                self.assertEqual((picture.size, picture.mode), (size, "RGBA"))

    def test_keeps_the_last_few(self):
        versions = [self.post(self.sent(hat, hair=None)).json()["version"] for hat in "abcdefga"]
        self.assertEqual(versions[0], versions[-1])
        now = self.site.get("/look").json()
        self.assertEqual((now["version"], now["hair"]), (versions[0], False))
        self.assertEqual(self.site.get(f"/look/{versions[0]}/hair").status_code, 404)
        self.assertEqual([self.site.get(f"/look/{version}/wide.webp").status_code for version in versions[1:]], [404, 404, 200, 200, 200, 200, 200])
        self.assertEqual(len(list(app.LOOKS.iterdir())), app.KEPT + 1)

    def test_is_nobody_elses_to_change(self):
        app.asyncio, was = type("", (), {"sleep": staticmethod(lambda _: was.sleep(0))}), app.asyncio
        self.addCleanup(setattr, app, "asyncio", was)
        self.assertEqual(self.post(self.sent(), origin="https://example.com").status_code, 403)
        # Those that are right are not counted.
        self.assertEqual([self.post(password=password).status_code for password in ("", "?", "o%E2%80%98zim%20bilaman", "%FF", "o%E2%80%98zim%20bilaman")], [403, 403, 204, 403, 429])
        app.guesses, app.PASSWORD = app.Allowance(3), "1234567"
        self.assertEqual(self.post(password="1234567").status_code, 501)
        self.assertEqual(self.site.get("/look").status_code, 204)

    def test_is_a_look_and_nothing_else(self):
        wrong = [[], {"look": {}}, self.sent(look=[]), self.sent(look={"a": "b" * 5000}), self.sent(look={"version": "../x"}), self.sent(hair="?"), {**self.sent(), "wide.webp": self.sent()["tall.webp"]}, {**self.sent(), "wide.webp": "AAAA"}]
        self.assertEqual([self.post(sent).status_code for sent in wrong], [400] * len(wrong))
        self.assertEqual(self.site.get("/look").status_code, 204)
        version = self.post(self.sent()).json()["version"]
        for path in (f"{version}/look.json", f"{version}/now.json", "..%2F/now.json", "%2e%2e/now.json", f"{version}/..%2Fnow.json", "000000000000/hair"):
            self.assertEqual(self.site.get(f"/look/{path}").status_code, 404, path)


@unittest.skipUnless(Path("/voice").exists(), "the models are only in the image")
class Real(unittest.TestCase):
    def test_understands_what_it_says_itself(self):
        app.wake()
        start = time.monotonic()
        sound = np.concatenate(list(app.tts.stream("Assalomu alaykum! Mening ismim Dilshodjon, men o'zim mobil dasturchiman.")))
        spoken = time.monotonic()
        at = np.arange(0, len(sound), 24_000 / app.HEARD_AT)
        heard = app.ears.hear(np.interp(at, np.arange(len(sound)), sound))
        print(f"heard: {heard}\n{len(sound) / 24_000:.1f} s of sound, spoken in {spoken - start:.1f} s and heard in {time.monotonic() - spoken:.1f} s")
        for word in ("dilshodjon", "o'zim", "dasturchi"):
            self.assertIn(word, heard.lower())
        self.assertEqual(app.ears.hear(np.zeros(16_000)), "")
        for role, manner in (("assistant", "warm"), ("emotional", "irritated"), ("emotional", "angry")):
            self.assertLess(speech.height(np.concatenate(list(app.tts.stream("Ey, Toshkentda boradigan joy ko'p-ku!", role, manner)))), 190, manner)


if __name__ == "__main__":
    unittest.main()

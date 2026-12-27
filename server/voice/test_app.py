"""python -m unittest test_app: run while the image is made, with the real ears and voice in it; elsewhere without them."""
import base64, gzip, io, json, tempfile, time, unittest
from pathlib import Path

import httpx2
import numpy as np
import openai
from PIL import Image
from starlette.testclient import TestClient

import app

SITE = {"origin": app.ORIGINS[0]}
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
        self.addCleanup(setattr, app, "thinks", app.thinks)
        app.thinks = lambda turns, silent: (part for part in ["Yax", "shi. Siz", "da-chi? ", "Menda esa hammasi joyida. 3.5 yil"])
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
            self.assertIn("sun'iy intellekt", " ".join(self.said({"hello": True, "past": []})))
            self.assertIn("davom", " ".join(self.said({"again": True, "past": [{"who": "user", "text": "Salom"}]})))

    def test_goes_on_by_itself_when_nobody_speaks(self):
        thought = []
        app.thinks = lambda turns, silent: thought.append((turns, silent)) or (part for part in ["Bir narsa esimga tushdi, aytib beraymi."])
        parts = self.ask({"silent": True, "past": [{"who": "assistant", "text": "Salom!"}]})[1]
        self.assertEqual(parts[0], {"heard": ""})
        self.assertEqual(parts[1]["say"], "Bir narsa esimga tushdi, aytib beraymi.")
        self.assertEqual(thought, [([{"role": "assistant", "content": "Salom!"}, {"role": "user", "content": "…"}], True)])

    def test_says_each_sentence_in_its_mood(self):
        app.thinks = lambda turns, silent: (part for part in ["<ser", "ious> Bu jiddiy gap, hazil emas. Shuni ", "ham unutmang, iltimos. <fun> Voy, qoyil-e [lau", "gh]! Endi mening navbatim keldi. </fun> <b>"])
        app.tts.said.clear()
        parts = [part for part in self.ask()[1] if "say" in part]
        self.assertEqual([part["say"] for part in parts], ["Bu jiddiy gap, hazil emas.", "Shuni ham unutmang, iltimos.", "Voy, qoyil-e! Endi mening navbatim keldi."])
        # For the face that goes with it.
        self.assertEqual([part["mood"] for part in parts], ["serious", "serious", "cheerful"])
        self.assertEqual(parts[2]["marked"], "Voy, qoyil-e [laugh]! Endi mening navbatim keldi.")
        self.assertEqual(app.tts.said[:3], [("serious", "Bu jiddiy gap, hazil emas."), ("serious", "Shuni ham unutmang, iltimos."), ("cheerful", "Voy, qoyil-e [laugh]! Endi mening navbatim keldi.")])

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
        self.assertIn("Kechirasiz", " ".join(self.said()))
        app.allowance = app.Allowance(2)
        app.thinks = lambda *_: (part for part in ["<warm> "])
        self.assertIn("Kechirasiz", " ".join(self.said()))
        app.mind = None
        self.assertIn("o'rganmadim", " ".join(self.said()))

    def test_turns_away_what_is_not_the_page(self):
        self.assertEqual(self.ask(headers={"origin": "https://example.com"})[0].status_code, 403)
        self.assertEqual(self.ask(headers={})[0].status_code, 403)
        for body in ({}, [], {"pcm": "?"}, {"pcm": "AA=="}, {"pcm": 1}):
            self.assertEqual(self.ask(body)[0].status_code, 400, body)
        self.assertEqual(self.ask({"pcm": "A" * 5_000_000})[0].status_code, 413)

    def test_waits_until_it_is_awake_and_lets_go_of_its_throat(self):
        for _ in range(app.AT_ONCE * 3):
            self.assertEqual(self.ask()[0].status_code, 200)
        app.tts = None
        self.assertEqual(self.ask()[0].status_code, 503)

    def test_remembers_only_a_conversation(self):
        past = [{"who": "assistant", "text": "a"}, {"who": "system", "text": "b"}, {"who": "user", "text": "c" * 9999}, 7, {"who": "user"}]
        self.assertEqual(app.remembered(past), [{"role": "assistant", "content": "a"}, {"role": "user", "content": "c" * app.LETTERS}])
        self.assertEqual(app.remembered("x"), [])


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

    def test_looks_up_what_it_only_wrote_down(self):
        app.search = lambda query: f"Topildi: {query}"
        for written in (["<fu", "n> Qani. <sea", 'rch" query>solyarka narxi 2026-yil</que', "ry></search>"], ['<|x|invoke name="search"><|x|parameter name="query">solyarka narxi 2026-yil</|x|parameter>']):
            self.answers = [[{"content": part} for part in written], [{"content": "<warm>O'n ming so'm ekan."}]]
            said = "".join(app.thinks([{"role": "user", "content": "Solyarka?"}]))
            self.assertNotIn("search", said)
            self.assertTrue(said.endswith("<warm>O'n ming so'm ekan."))
            self.assertEqual(self.asked[-1]["messages"][-1]["content"], "Topildi: solyarka narxi 2026-yil")

    def test_does_not_look_for_ever(self):
        app.search = lambda query: ""
        self.answers = [self.call("search", "{"), self.call("search", '{"query": "x"}'), [{"content": "Hech narsa topolmadim."}]]
        self.assertTrue("".join(app.thinks([{"role": "user", "content": "?"}])).endswith("Hech narsa topolmadim."))
        self.assertEqual([asked["tool_choice"] for asked in self.asked], ["auto", "auto", "none"])
        self.assertIn("Nothing was found", self.asked[2]["messages"][-1]["content"])

    def test_asks_nothing_right_after_a_question(self):
        def told(*said):
            return app.aside([{"role": "assistant", "content": text} for text in said] + [{"role": "user", "content": "Ha?"}], False)

        self.assertIn("no question in it", told("Qayerdansiz?", "Zo'r joy ekan."))
        self.assertNotIn("no question in it", told("Qayerdansiz?", "Zo'r joy ekan.", "Bir kuni boraman."))

    def test_knows_the_owner_and_his_special_rules(self):
        for fact in ("Mashrabxon", "Farhodjon", "jiyani Sardorning xotini", "Vallohi, umuman tanimayman", "qizlar bilan umuman gaplashmaganman", "Xojamga yetqazib qo'yaman", "uxlaydi"):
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
        sound = np.concatenate(list(app.tts.stream("Assalomu alaykum! Mening ismim Dilshodjon, men o'zim mobil dasturchiman.", voice="m1")))
        spoken = time.monotonic()
        at = np.arange(0, len(sound), 24_000 / app.HEARD_AT)
        heard = app.ears.hear(np.interp(at, np.arange(len(sound)), sound))
        print(f"heard: {heard}\n{len(sound) / 24_000:.1f} s of sound, spoken in {spoken - start:.1f} s and heard in {time.monotonic() - spoken:.1f} s")
        for word in ("dilshodjon", "o'zim", "dasturchi"):
            self.assertIn(word, heard.lower())
        self.assertEqual(app.ears.hear(np.zeros(16_000)), "")


if __name__ == "__main__":
    unittest.main()

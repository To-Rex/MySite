"""python -m unittest test_app: run while the image is made, with the real ears and voice in it; elsewhere without them."""
import base64, json, time, unittest
from pathlib import Path

import httpx2
import numpy as np
import openai
from starlette.testclient import TestClient

import app

SITE = {"origin": app.ORIGINS[0]}
QUESTION = {"pcm": base64.b64encode(np.zeros(1600, "<i2").tobytes()).decode(), "past": []}


class Voice:
    def stream(self, text, **_):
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
        app.thinks = lambda turns: (part for part in ["Yax", "shi. Siz", "da-chi? ", "Menda esa hammasi joyida. 3.5 yil"])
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
            self.assertIn("sun'iy intellekt", " ".join(self.said({"hello": True})))

    def test_does_not_answer_a_cough(self):
        app.ears.heard = ""
        self.assertEqual(self.ask()[1], [{"heard": ""}, {"end": True}])

    def test_says_when_it_has_had_enough(self):
        self.assertEqual([len(self.said()) for _ in range(2)], [2, 2])
        self.assertIn("dam olay", " ".join(self.said()))

    def test_says_when_it_cannot_think(self):
        def broken(_):
            yield "Men mobil dasturchiman. "
            raise openai.APIConnectionError(request=httpx2.Request("POST", "http://x"))

        app.thinks = broken
        self.assertEqual(self.said()[0], "Men mobil dasturchiman.")
        self.assertIn("Kechirasiz", " ".join(self.said()))
        app.mind = None
        self.assertIn("o'rganmadim", " ".join(self.said()))

    def test_turns_away_what_is_not_the_page(self):
        self.assertEqual(self.ask(headers={"origin": "https://example.com"})[0].status_code, 403)
        self.assertEqual(self.ask(headers={})[0].status_code, 403)
        for body in ({}, [], {"pcm": "?"}, {"pcm": "AA=="}, {"pcm": 1}):
            self.assertEqual(self.ask(body)[0].status_code, 400, body)
        self.assertEqual(self.ask({"pcm": "A" * 3_000_000})[0].status_code, 413)

    def test_waits_until_it_is_awake_and_lets_go_of_its_throat(self):
        for _ in range(app.AT_ONCE * 3):
            self.assertEqual(self.ask()[0].status_code, 200)
        app.tts = None
        self.assertEqual(self.ask()[0].status_code, 503)

    def test_remembers_only_a_conversation(self):
        past = [{"who": "assistant", "text": "a"}, {"who": "system", "text": "b"}, {"who": "user", "text": "c" * 9999}, 7, {"who": "user"}]
        self.assertEqual(app.remembered(past), [{"role": "user", "content": "c" * app.LETTERS}])
        self.assertEqual(app.remembered("x"), [])


class Thinking(unittest.TestCase):
    def test_asks_the_service_and_reads_its_answer_as_it_comes(self):
        asked = []

        def service(request):
            asked.append(json.loads(request.content))
            parts = [{"choices": [{"index": 0, "delta": {"content": text}}]} for text in ("Men mobil ", None, "dasturchiman.")] + [{"choices": [], "usage": None}]
            return httpx2.Response(200, headers={"content-type": "text/event-stream"}, text="".join(f"data: {json.dumps(part)}\n\n" for part in parts) + "data: [DONE]\n\n")

        was, app.mind = app.mind, openai.OpenAI(base_url="http://x", api_key="k", http_client=httpx2.Client(transport=httpx2.MockTransport(service)))
        self.addCleanup(setattr, app, "mind", was)
        self.assertEqual("".join(app.thinks([{"role": "user", "content": "Kimsiz?"}])), "Men mobil dasturchiman.")
        self.assertEqual([turn["role"] for turn in asked[0]["messages"]], ["system", "user"])
        self.assertEqual(asked[0]["reasoning_effort"], "none")


class Babbling(unittest.TestCase):
    """A voice that does not know when to stop: the first three times, or always."""

    def says(self, text, right=3):
        class Voice:
            def stream(self, text, seed=0, **_):
                for _ in range(4 if seed >= right else 400):
                    yield np.full(2400, 0.5 + seed / 100, np.float32)

        parts = [json.loads(part) for part in app.voiced(text, Voice())]
        self.assertEqual(parts[0], {"say": text})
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

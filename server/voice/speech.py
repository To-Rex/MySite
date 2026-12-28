"""
One person's voice in everything that is said. The model throws dice for each sentence, and with some throws the same man
speaks as high as a woman: said six times over, one sentence came out anywhere from 150 to 220 Hz. So whatever he says he
goes on from something that he has said already, as he should sound (`BEFORE`, `before.npy`); and he begins each sentence
several times at once, of which the one that is most like him is gone on with (README.md).

`python speech.py widen` has the graphs take several lines at once, while the image is made. `python speech.py` says anew
what is gone on from: for another voice, or this one trained anew.
"""
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from math import log2
from pathlib import Path
from time import monotonic

import numpy as np
from gapiring import Gapiring
from gapiring.engine import split_text, tags_for

RATE = 24_000
FRAME = 1920  # samples that are thought of at once
VOICE = "m1"
HEIGHT = 150  # Hz: how high this voice is when it is itself. Another voice has another, and is to be measured (`height`)
BEFORE = "Xullas, gap bunday, hozir aytaman."  # shorter, it is not enough to know him by; longer, it is read for longer before each sentence
TAKES = 3  # ways to begin a sentence. At once they take less than twice the time of one, for what is slow is to read the model out of memory
AT_ONCE = 2  # and so many when it is waited for
LISTENS = 6  # frames that it is listened to for at least: meanwhile nothing is heard, and then there is so much in hand
READING, FRAME_TAKES = 14, 1.8  # so many times as long as a frame in one way (`pace`) it takes at the most to read a sentence, and to go on by a frame in all the ways there are
AT_A_TIME = 3  # frames that are made into sound together. The decoder looks no further back than some, and buzzes if it is given a whole sentence
COSTS = {1: 1, 2: 1.35, 3: 1.5}  # what a frame takes in so many ways at once
LENGTH = 3.2  # frames that a piece of a word is long, or a little less
PATIENCE = 2.0  # seconds that he may begin later for it, so as not to falter
KEPT = Path(__file__).with_name("before.npy")
BREATH = FRAME  # samples of silence that are left before a sentence


def height(sound: np.ndarray) -> float | None:
    """How high a voice is, in Hz: the middle of all its moments, or nothing where there is too little of it."""
    x = sound[: len(sound) // 3 * 3].reshape(-1, 3).mean(1)  # 8000 a second are enough
    if len(x) < 400:
        return None
    parts = np.lib.stride_tricks.sliding_window_view(x, 400)[::80]
    parts = parts - parts.mean(1, keepdims=True)
    loud = np.sqrt((parts**2).mean(1))
    parts = parts[loud > 0.2 * np.quantile(loud, 0.95) + 1e-4]
    alike = np.fft.irfft(np.abs(np.fft.rfft(parts, 1024)) ** 2)[:, :116]
    alike = alike / (alike[:, :1] + 1e-9) * 400 / (400 - np.arange(116))
    found = []
    for a in alike:
        best = a[20:115].max()
        if best > 0.6:  # else it is an s, or a breath
            # The first that is nearly as good: twice as long a wave is as much like itself.
            found.append(8000 / next(k for k in range(20, 115) if a[k] == best or a[k] >= 0.88 * best and a[k] >= max(a[k - 1], a[k + 1])))
    return float(np.median(found)) if len(found) >= 8 else None


def enough(made: int, length: float, pace: float, time=0.0) -> bool:
    """
    Whether what there is lasts until the rest is made too, of a sentence `length` frames long, if a frame takes `pace` seconds.
    The machine is a share of a bigger one, and now and then for minutes half as fast as it was.
    """
    frame = FRAME / RATE
    return max(time, 0) + made * frame >= (length - made) * (1.1 * pace - frame) + 0.3


def off(sound: np.ndarray) -> float:
    """How far that is from the voice as it is, in octaves; what cannot be told is neither good nor bad."""
    high = height(sound)
    return abs(log2(high / HEIGHT)) if high else 0.35


def begins(sound: np.ndarray) -> int:
    """The sample from which it is more than a breath."""
    loud = np.sqrt((sound[: len(sound) // 240 * 240].reshape(-1, 240) ** 2).mean(1))
    return int(np.argmax(loud > 0.08 * loud.max())) * 240


def after(text: str) -> int:
    """Frames that are still made once it is said."""
    return (3 if len(text.split()) <= 4 else 1) + 2


class Speech:
    def __init__(self, path: str, new=False):
        self.tts = Gapiring(path=path, threads=1)._tts
        self.pace = 0.05  # seconds that a frame takes, of late
        self.before = np.zeros((0, self.tts.ldim), np.float32) if new else np.load(KEPT)

    def stream(self, text: str, role: str = "assistant", manner: str = "warm", seed: int = 0, time=0.0, longest: float = np.inf):
        """
        The sound of a text as it is made. `time` is how many seconds there are until it has to be heard: with some to
        spare it is chosen better, and with no end to them all of it is listened to first. More than `longest` samples are babble.
        """
        for i, piece in enumerate(split_text(self.tts.prepared(text))):
            if i:
                yield np.zeros(RATE // 4, np.float32)
            begun = False
            for take in self.line(piece, role, manner, seed, time, longest):
                ready = [*take.ready()]
                if ready and not begun:
                    # He need not breathe in for a third of a second while somebody waits for him.
                    begun, sound = True, np.concatenate(ready)
                    ready = [sound[max(0, begins(sound) - BREATH) :]]
                yield from ready

    def line(self, text: str, role: str, manner: str, seed=0, time=np.inf, longest: float = np.inf):
        """The way that is gone on with, each time there may be more of it."""
        tts, meta = self.tts, self.tts.meta
        begun = monotonic()
        ids = tts.tokens(f"{BEFORE} {text}" if len(self.before) else text, tags_for(role, manner), prepared=True)
        written = tts.text_cond.run(None, {"token_ids": np.array([ids], np.int64)})[0]
        # What was said before it, after a sign that there it begins; from the last frame the next is made.
        said = np.concatenate([np.full((1, tts.ldim), np.nan, np.float32), self.before])[None]
        _, _, state = tts._main(said[:, :-1], written, tts.voice_state(VOICE))
        # With time to spare there are more ways, listened to for longer; but never up to the last moment, for the machine stumbles.
        spare = time / self.pace > 1.5 * (READING + 2 * LISTENS * FRAME_TAKES)
        listens = np.inf if time == np.inf else 2 * LISTENS if spare else LISTENS
        takes = [Take(tts, seed * TAKES + i) for i in range(TAKES if listens == 2 * LISTENS else AT_ONCE)]
        state = [np.repeat(s, len(takes), 0) if s.ndim > 1 else s for s in state]
        last = np.repeat(said[:, -1:], len(takes), 0)
        pieces = len(tts.tokens(text, "", prepared=True))
        most = int((pieces / meta["tokens_per_second_estimate"] + meta["gen_seconds_padding"]) * meta["frame_rate"])
        chosen, sent = 0.0, False

        def best(mouth) -> int:
            for take in takes:
                take.speak(mouth)
            return min(range(len(takes)), key=lambda i: (len(takes[i].said) * FRAME > longest, off(takes[i].heard())))

        # What is thought of is made into sound beside it, and neither waits for the other.
        with ThreadPoolExecutor(1) as mouth:
            for step in range(min(most, int(min(longest, 1e9) / FRAME) + 2)):
                now = monotonic()
                feed = {"sequence": last, "text_embeddings": np.zeros((len(takes), 0, tts.dim), np.float32)}
                means, ends, *state = tts.main.run(None, feed | {m["input_name"]: s for m, s in zip(meta["flow_lm_state_manifest"], state)})
                for take, end in zip(takes, ends[:, 0]):
                    if end > meta["eos_threshold"] and take.end is None and step >= meta["min_frames_before_eos"]:
                        take.end = step + after(text)
                if all(take.end is not None and step >= take.end for take in takes):
                    break
                dice = np.stack([take.dice.standard_normal(tts.ldim) for take in takes]).astype(np.float32) * meta["temperature"] ** 0.5
                nought = np.zeros((len(takes), 1), np.float32)
                last = (dice + tts.flow.run(None, {"c": means, "s": nought, "t": nought + 1, "x": dice})[0])[:, None]
                for take, frame in zip(takes, last):
                    if take.end is None or step < take.end:
                        take.add(frame, mouth)
                self.pace += ((monotonic() - now) / COSTS[len(takes)] - self.pace) / 5
                if not chosen and step + 1 >= listens:
                    chosen, i = monotonic(), best(mouth)
                    state = [s[i : i + 1] if s.ndim > 1 else s for s in state]
                    last, takes = last[i : i + 1], [takes[i]]
                now = monotonic()
                if sent := sent or chosen and (now - chosen > PATIENCE or enough(step + 1, pieces * LENGTH, self.pace, time - (now - begun))):
                    yield takes[0]
            if not chosen:
                takes = [takes[best(mouth)]]
            takes[0].speak(mouth)
        yield takes[0]

    def say_before(self):
        """Says what everything goes on from, until it is as he should sound."""
        tries = [take for seed in range(8) for take in self.line(BEFORE, "assistant", "serious", seed)]
        take = min(tries, key=lambda take: off(take.heard()))
        self.before = np.concatenate(take.said)[: 1 - after(BEFORE)]
        # And the breath he takes after it, or he would take it before everything he says.
        *_, next_ = self.line("Mana, eshiting, boshladik.", "assistant", "serious")
        breath = max(0, round(begins(next_.heard()) / FRAME) - 1)
        self.before = np.concatenate([self.before, *next_.said[:breath]])
        np.save(KEPT, self.before)
        print(f"{height(take.heard()):.0f} Hz, {len(self.before)} frames, {breath} of them a breath")


class Take:
    """One of the ways a sentence is said."""

    def __init__(self, tts, seed: int):
        self.tts, self.dice, self.end = tts, np.random.default_rng(seed), None
        self.frames, self.said, self.sound = [], [], []
        self.state = tts._init(tts.meta["mimi_state_manifest"])

    def add(self, frame, mouth):
        self.said.append(frame)
        self.frames.append(frame)
        if len(self.frames) == AT_A_TIME:
            self.speak(mouth)

    def speak(self, mouth):
        """Has what there is of it made into sound."""
        if self.frames:
            self.sound.append(mouth.submit(self.made, np.stack(self.frames, 1), not self.sound))
            self.frames = []

    def made(self, frames, first):
        sound, *self.state = self.tts.dec.run(None, {"latent": frames} | {m["input_name"]: s for m, s in zip(self.tts.meta["mimi_state_manifest"], self.state)})
        sound = sound.reshape(-1)
        if first:
            fade = self.tts.meta["fade_in_samples"]
            sound[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
        return sound

    def heard(self) -> np.ndarray:
        return np.concatenate([part.result() for part in self.sound])

    def ready(self):
        while self.sound and self.sound[0].done():
            yield self.sound.pop(0).result()


def widened(folder: Path):
    """The graphs were written down for one line at a time, but only there: what they reckon does not mind several."""
    import onnx

    for name in ("flow_lm_main_int8", "flow_lm_flow_int8"):
        model = onnx.load(folder / f"{name}.onnx")
        for value in (*model.graph.input, *model.graph.output):
            dims = value.type.tensor_type.shape.dim
            if len(dims) > 1:  # the others count
                dims[0].dim_param = "takes"
        del model.graph.value_info[:]
        onnx.save(model, folder / f"{name}.onnx")


if __name__ == "__main__":
    at = os.environ.get("VOICE", "/voice")
    if "widen" in sys.argv:
        widened(Path(at) / "large")
    else:
        Speech(at, new=True).say_before()

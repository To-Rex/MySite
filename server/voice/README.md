# The voice of /men

What the portrait at `/men` hears, thinks and says when a visitor talks to it. The page (`src/lib/voice.ts`) listens
for the end of a sentence itself; what was said comes here, and the answer goes back as it is made:

```
POST /talk   {"pcm": base64 of 16-bit 16 kHz mono, "past": [{"who": "user" | "assistant", "text": …}]}   or {"hello": true}
  → one JSON a line: {"heard": …}  {"say": …} {"pcm": base64 of 16-bit 24 kHz} {"pcm": …} … {"say": …} …  {"end": true}
GET /health  {"ready": …, "thinks": …}: 503 until the models are loaded
```

| Step | With | Licence |
| --- | --- | --- |
| Speech to text, Uzbek | [tinyasr](https://github.com/dkaraush/tinyasr), built here as a library and called through its C interface | GPL-3.0-or-later |
| The answer | Claude (`MODEL`), told who it is by `persona.txt` and what it knows by `facts.txt` | a paid service |
| Text to speech, Uzbek, voice `m1` | [Gapiring](https://gapi.uz), an adaptation of [Kyutai Pocket TTS](https://huggingface.co/kyutai/pocket-tts) | code MIT, voice CC BY 4.0 |

This folder is therefore under the GPL-3.0-or-later as well. It is a program of its own: nothing in it is part of the site.

- **It knows what the site says and no more.** `facts.txt` is written from the site's own texts by
  `tests/unit/voiceFacts.test.ts`, which fails when they part: `npx vitest run voiceFacts -u`.
- **It says that it is a machine**, in its greeting and whenever it is asked.
- **Nothing is kept.** The sound is dropped once it is words, the conversation is sent along by the page each time,
  addresses are only counted in memory, and the log has neither.
  The words do go to the service that thinks of the answer, and the page says so. How long they are kept there is up
  to it: thirty days with the model below.
- **It cannot be talked into a bill.** Only the pages in `ORIGINS` are answered, `ANSWERS_AN_HOUR` to one address and
  `ANSWERS_A_DAY` to everybody; after that, and when the key is missing or the service fails, it says so in words
  that were made beforehand and cost nothing. A page of another site cannot pass for this one, but a program can:
  the daily number is what holds.
- **It does not babble.** Of a text under some twenty letters the voice makes too much: "Assalomu alaykum!" by itself came out three times
  over. Short sentences are said together with the next one, a short one that is alone is made again until it is as long as it should be
  (`voiced`), and `persona.txt` asks for no answers of one word.

## Settings

| Variable | |
| --- | --- |
| `ANTHROPIC_API_KEY` | secret; without it the portrait greets, hears, and says that it cannot answer yet |
| `MODEL` | `claude-opus-5-6` |
| `ORIGINS` | `https://torexdev.uz`; several with commas |
| `ANSWERS_A_DAY`, `ANSWERS_AN_HOUR` | `300`, `40` |

## Running it

`docker build -t voice . && docker run -p 8080:8080 -e ORIGINS=http://localhost:5173 voice`. While the image is made
`test_app.py` runs in it with the real models: it says a sentence, and has to understand itself. Without them:
`pip install -r requirements.txt && python -m unittest test_app`. It wants 2 GB of memory, and a processor
thread for each of the three visitors it can answer at the same time.

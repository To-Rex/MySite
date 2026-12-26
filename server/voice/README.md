# The voice of /men

What the portrait at `/men` hears, thinks and says when a visitor talks to it. The page (`src/lib/voice.ts`) listens
for the end of a sentence itself; what was said comes here, and the answer goes back as it is made:

```
POST /talk   {"pcm": base64 of 16-bit 16 kHz mono, "past": [{"who": "user" | "assistant", "text": …}]}   or {"hello": true}
  → one JSON a line: {"heard": …}  {"say": …} {"pcm": base64 of 16-bit 24 kHz} {"pcm": …} … {"say": …} …  {"end": true}
GET /health  {"ready": …, "thinks": …}: 503 until the models are loaded
```

And it keeps the look that the portrait's owner has given it (`src/lib/look.ts`), which `netlify/edge-functions/men.ts` has the page open with:

```
GET  /look                    what is kept, as the page sent it, with its "version"; 204 when nothing is
GET  /look/<version>/<name>   hair, wide.webp or tall.webp: they never change
POST /look   x-password: …    nothing: whether that is the password. Or {"look": …, "hair": base64, "wide.webp": base64 of a PNG, "tall.webp": …}
```

| Step | With | Licence |
| --- | --- | --- |
| Speech to text, Uzbek | [tinyasr](https://github.com/dkaraush/tinyasr), built here as a library and called through its C interface | GPL-3.0-or-later |
| The answer | DeepSeek V4.1 Flash (`MODEL`) at [deploy.com](https://docs.deploy.com), told who it is by `persona.txt` and what it knows by `facts.txt` | a paid service |
| Text to speech, Uzbek, voice `m1` | [Gapiring](https://gapi.uz), an adaptation of [Kyutai Pocket TTS](https://huggingface.co/kyutai/pocket-tts) | code MIT, voice CC BY 4.0 |

This folder is therefore under the GPL-3.0-or-later as well. It is a program of its own: nothing in it is part of the site.

- **It knows what the site says and what its owner has told it privately.** `facts.txt` is written from the site's own
  texts by `tests/unit/voiceFacts.test.ts`, which fails when they part: `npx vitest run voiceFacts -u`. `persona.txt`
  holds the private details, the manner of speaking and the special replies its owner gave for it.
- **It can talk on any subject**, like a person in a real conversation, not a quiz: it reacts, gives its own view, asks
  back, and follows the earlier turns. For a weather question the server asks Open-Meteo for Qo'qon's current weather
  (no key, one fixed place, cached in memory for half an hour, nothing of the visitor is sent) and puts it in the prompt;
  if that fails it says it cannot see the live weather.
- **It says that it is a machine**, in its greeting and whenever it is asked.
- **Nothing is kept.** The sound is dropped once it is words, the conversation is sent along by the page each time,
  addresses are only counted in memory, and the log has neither.
  The words do go to the service that thinks of the answer, in the United States, and the page says that they go to
  one. How long they are kept there is set in the account with it.
- **There is no limit to a day**, as its owner wants it. Only the pages in `ORIGINS` are answered, and one address
  `ANSWERS_AN_HOUR` times, which people do not reach and a program does; after that, and when the key is missing or the
  service fails, it says so in words that were made beforehand and cost nothing. What a program with many addresses can
  spend is held only by the balance at the service: keep it small, and do not let it fill itself up.
- **It does not babble.** Of a text under some twenty letters the voice makes too much: "Assalomu alaykum!" by itself came out three times
  over. Short sentences are said together with the next one, a short one that is alone is made again until it is as long as it should be
  (`voiced`), and `persona.txt` asks for no answers of one word.
- **The look is its owner's.** Without `LOOK_PASSWORD`, or with one under eight letters, nothing can be kept. Ten wrong ones an hour are
  heard from one address, and none after those. A look is taken whole or not at all, its pictures are made anew here, and the last five are there still, for pages that are open.

## Settings

| Variable | |
| --- | --- |
| `DEPLOY_API_KEY` | secret; without it the portrait greets, hears, and says that it cannot answer yet |
| `MODEL` | `deepseek-ai/deepseek-v4.1-flash-1214` |
| `ORIGINS` | `https://torexdev.uz`; several with commas |
| `ANSWERS_AN_HOUR` | `600` |
| `LOOK_PASSWORD` | secret, eight letters or more; without it no look can be kept |
| `LOOKS` | `/looks`: a volume belongs there, or the look is gone with the container |

## Running it

`docker build -t voice . && docker run -p 8080:8080 -e ORIGINS=http://localhost:5173 voice`. While the image is made
`test_app.py` runs in it with the real models: it says a sentence, and has to understand itself. Without them:
`pip install -r requirements.txt && python -m unittest test_app`. It wants 2 GB of memory, and a processor
thread for each of the three visitors it can answer at the same time.

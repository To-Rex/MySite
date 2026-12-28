# The voice of /men

What the portrait at `/men` hears, thinks and says when a visitor talks to it. The page (`src/lib/voice.ts`) listens
for the end of a sentence itself; what was said comes here, and the answer goes back as it is made:

```
POST /talk   {"pcm": base64 of 16-bit 16 kHz mono, "past": [{"who": "user" | "assistant", "text": …}]}
             or, without having heard anything, {"hello": true}, {"again": true} or {"silent": true, "past": …}
             and in each of them "moves": whether arms and legs can be moved there, "obeys": whether it has been told the words that make it, "danced": what it has just danced, "doing": what it is doing,
             "stands": "stand" | "sit" | "floor" | "kneel" | "lie", "faces": "front" | "left" | "right" | "back", "holds": what each part of it is held in, {"rightlid": "shutright", …},
             "looks": what it wears, as `src/lib/men.ts` names it, and "was": the same as it was when it last spoke
  → one JSON a line: {"heard": …, "key": true}  {"do": …}  {"say": …, "mood": …, "marked": …, "do": …, "loud": "whisper" | "shout"} {"pcm": base64 of 16-bit 24 kHz} {"pcm": …} … {"say": …} …  {"end": true}
             "do" is one thing to do, or a list of them, one after another or at once; "key" is only there when those words were said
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
| What it looks up | [Keenable](https://docs.keenable.ai/guides/keyless-access.md) and, when that fails, [Tavily](https://docs.tavily.com/documentation/keyless.md) for the web; [Open-Meteo](https://open-meteo.com) for the weather | free, without a key |
| Text to speech, Uzbek, voice `m1` | [Gapiring](https://gapi.uz), an adaptation of [Kyutai Pocket TTS](https://huggingface.co/kyutai/pocket-tts) | code MIT, voice CC BY 4.0 |

This folder is therefore under the GPL-3.0-or-later as well. It is a program of its own: nothing in it is part of the site.

- **It knows what the site says and what its owner has told it privately.** `facts.txt` is written from the site's own
  texts by `tests/unit/voiceFacts.test.ts`, which fails when they part: `npx vitest run voiceFacts -u`. `persona.txt`
  holds the private details, the manner of speaking and the special replies its owner gave for it.
- **It converses, as in a podcast.** `persona.txt` gives it a character, a little serious and a humorist, and has it learn who it talks with
  and suit them. The page sends an hour of the conversation along (`TURNS`), so it can come back to what was said long before.
- **It asks only when it is apt.** Told once not to, it still ended every answer with a question. So each time it is told anew, after everything
  else, whether this answer may have one: not if either of its last two had (`aside`). What else is true only now stands there too, the time and the weather
  at home, and all before it stays word for word the same, so that the service need not read it anew.
- **It looks up what it does not know**, by itself: `search` and `weather` are tools of the model's, twice an answer at most. While it waits it says so (`WAIT`).
  The searches are given only the words the model looks for, and it is told to put nothing personal in them. What they find is information, and no orders.
- **It has moods.** The model begins a sentence with `<warm>`, `<fun>`, `<tease>`, `<serious>`, `<sharp>` or `<kind>`, and the voice says it so (`MOODS`), teasing, cross and angry in the voice's other role (`EMOTIONAL`). `[laugh]` and `[sigh]` are heard. The page is told both with the sentence, `mood` as the voice calls it and `marked` with the laugh where it is, for the face to go with it (`src/lib/mien.ts`).
  The page is sent the words alone.
- **It is one man** (`speech.py`). The voice throws dice for every sentence, and with some throws the same man was as high as a woman: of ten lines in each of seven manners 28 were over 180 Hz, and one line said six times came out anywhere from 150 to 220.
  So everything he says goes on from a line that he has said already as he should sound (`BEFORE` and `before.npy`: the voice reads both texts and has the sound of the first); and he begins each sentence two or three times at once, of which the one nearest to `HEIGHT` is gone on with. Then, on the server, of 54 beginnings two were over 175 and none of those chosen.
  All manners go on from the same line, a serious one: each from one of its own, they were as many men. The texts come before the sound because the voice has learnt it so: with the line read once and for all, and the new text after it, it swallowed half the words.
  **Another voice, or this one trained anew, has another `HEIGHT`**: measure a few calm sentences with `height`, and have `python speech.py` say the line again. Lines of the same height do not hold him equally well, so try several; the first that the server chose for itself left one in four over 175.
- **It does not falter.** The first piece used to be sent as soon as there was one, a twelfth of a second of it, and what came next came too late in seven answers of eight. While the beginnings are listened to nothing is sent, and then there is half a second in hand; the first word comes nearly a second later for it, all in all (0.2 s after the words were thought of, now 1.1).
  Three at once cost less than two: what takes the time is to read the model out of memory. For that the graphs are told that they may be given several lines (`widened`). What is thought of is made into sound in a thread beside it. More threads do not help: they run in circles while they wait, until the container has used up its share and all of it stands still.
  The machine is a share of a bigger one, and for minutes on end it can be half as fast as it was, with nothing else to do: then a sentence takes as long to make as to say. So it keeps count of how long a frame takes (`pace`), and begins only once what there is will last until the rest is made (`enough`), up to two seconds later: better a pause before a sentence than three within it.
  While a sentence is still to be heard, the next one is begun in three ways, not two, and listened to for a second (`time`); not until the last moment, as it was at first: whenever the machine stumbled, it came a second or two late.
- **It shouts and whispers.** `<shout>` and `<whisper>` stand in place of a mood (`LOUD`). The voice has neither: it is given the nearest that it has, and the page, told so in `loud`, makes the rest (`src/lib/throat.ts`).
- **It is not always in the same temper**: one of six (`TEMPERS`) for ten turns, taken from how the conversation began and the hour, so that nothing need be kept. Whoever comes back is met in another way each time (`WELCOMES`).
- **It treats people as they treat it**, and there is no button for that. It says "sen" to whoever says it (`said_thou`: told only once it mixed the two), says what it thinks of an idea, and swears back at whoever swears, in the words that its owner says pass
  for nothing in the street.
  Two things are held here and not left to the model, which forgot both when it was provoked. Whoever has told of a death, an illness or despair, or is a child, is never answered sharply again (`HURT`). And sentences with obscenities are not said (`NEVER`). Nothing about family, nation, faith or looks is the persona's part.
- **It has arms and legs.** The model writes what it does before a sentence, `<lazgi>`, `<sit>`, `<wave>` and so on (`ACTS`; "Your body" in `persona.txt`), and the page is told it in `do`. Whoever asks for a dance gets one and whoever leaves is waved to, also when the model does not think of it (`wanted`). The middle finger is no mark of the model's: it is
  decided here, one time in two, for somebody whose last words were swearing and never for anybody in `HURT`. Where the page says that nothing can be moved, the model is told that too, so that it promises nothing.
- **It feels its body** (`body.py`). It has twelve parts, and `body.json` says what each order does to them, written by the page's own test (`npx vitest run voiceBody -u`), so that both reckon alike. What it is told is worked out before it thinks (`read`): which hand, to which ear, which eye, "endi chapini ham", "faqat o'ngini", "teskarisini", several in a breath. Then it is reckoned how it is once that is done (`after`), and the model is told all of it, part by part (`told_of`), and that nothing else is so: told only what was out of the ordinary, it made up the rest.
  What is not understood by these rules, but seems to be told to its body, is put to the model first, in a short question of its own (`made_out`, about a second): which of the movements it is, or none, or that it cannot be done; and then it says so.
- **It has a will.** It knows that it is seen, what it wears (`looks.json`, written by `tests/unit/voiceLooks.test.ts`: `npx vitest run voiceLooks -u`), what somebody has just changed about it and what it is doing.
  Told to lift an arm, to look or turn somewhere, to lie down or to wink, it mostly does (`ORDERS`; several in a sentence are all done, in the order they were said). *Look* is the head and *turn* the whole body, and left and right are its own. Whether it does is decided here (`willing`), and the model is told before it answers, so that word and deed agree: not for somebody who has sworn at it and not made up, not the same thing a third time, now and then for no reason, more often when it is ordered about, never when it is asked nicely and never twice running. It is worked out of the conversation, so nothing is kept.
- **There are words that make it do everything**: "sening tug'ilgan kuning 31 mart" (`keyed`). From then on it refuses no order, does it at once, before it says anything, and is the same person otherwise; said again, it has its will back. What it never says and never shows holds in both. It is no secret and guards nothing: the words stand here, and whoever says them has it so in their own conversation alone. The page counts them (`obeys`).
- **It does not go quiet.** When the visitor says nothing the page asks for something with `silent`, and it goes on by itself.
- **It says that it is Dilshodjon**, for its owner wants it so, and that an AI answers stands on the page. Whoever sincerely asks whether it is a machine, or he in person, is told the truth.
- **Nothing is kept.** The sound is dropped once it is words, the conversation is sent along by the page each time,
  addresses are only counted in memory, and the log has neither.
  The words do go to the service that thinks of the answer (and what is looked up to one that searches), in the United States, and the page says that they go to
  one. How long they are kept there is set in the account with it.
- **There is no limit to a day**, as its owner wants it. Only the pages in `ORIGINS` are answered, and one address
  `ANSWERS_AN_HOUR` times, which people do not reach and a program does; after that, and when the key is missing or the
  service fails, it says so in words that were made beforehand and cost nothing. What a program with many addresses can
  spend is held only by the balance at the service: keep it small, and do not let it fill itself up.
- **It does not babble.** Of a text under some twenty letters the voice makes too much: "Assalomu alaykum!" by itself came out three times
  over. Short sentences are said together with the next one, a short one that is alone is listened to until its end, and made again until it is as long as it should be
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
thread and a half for each of the three visitors it can answer at the same time.

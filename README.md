# Dilshodjon Haydarov — Personal Digital Brand

> **Men g‘oyalarni haqiqiy mahsulotlarga aylantiraman.**
> Developer · Creator · Builder

A premium, immersive personal brand website for **Dilshodjon Haydarov** ([@To-Rex](https://github.com/To-Rex)) built with React + Vite + TypeScript, React Three Fiber and Motion.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | React 19 + Vite 7 + TypeScript (strict) |
| Styling | Tailwind CSS 4 (design tokens in `src/styles/globals.css`) |
| 3D | three.js + @react-three/fiber + @react-three/drei (lazy-loaded) |
| Animation | motion (Motion One / Framer Motion successor) |
| Smooth scroll | lenis |
| Fonts | Manrope Variable + JetBrains Mono Variable (self-hosted) |

## Commands

```bash
npm install       # install dependencies (`npm ci` for a lockfile-exact install)
npm run dev       # dev server
npm run build     # typecheck + production build (dist/)
npm run preview   # serve the production build
npm run lint      # eslint
npm run typecheck # tsc only

npm test          # unit tests — reads the source, takes a few seconds
npm run test:dist # tests on the build output — run `npm run build` first
npm run test:e2e  # browser tests against dist/, on a desktop and a phone
npm run shots     # a screenshot of every section into test-results/shots/
npm run stills    # takes the pictures the long walk and /men show until they are ready (after a build)
npm run verify    # everything above, in order — the same thing CI runs
```

Node 22 (`.nvmrc`), which is also what Netlify and CI build with. See [Testing](#testing).

## Architecture

```
src/
  app/            App shell (providers, section order), intro context
  config/         site identity (site.ts), section ids/nav (sections.ts)
  content/        language-neutral data: projects, technologies, socials, "now" areas
  i18n/           types (Dictionary contract), 4 locale files, provider, context
  theme/          dark/light ThemeProvider (View Transitions circular reveal)
  components/
    ui/           Button, SplitText, Reveal, Magnetic, TiltCard, Marquee, icons…
    layout/       Navigation, MobileMenu, Footer, LanguageSwitcher, ThemeToggle,
                  ReadingTrail (the prints along the top), ScrollSky (the time of day)
    three/        HeroScene, UniverseScene, ThemedEnvironment (all lazy)
                  universeFlight.ts — the camera's flight through the universe (three-free)
                  EvolutionScene.tsx + evo*.ts — the long walk: its script, land, air, grass,
                  figures, rig, cast, cave, city, stairs and lens
                  Companion.tsx — gate for the scroll companion (three-free)
                  CompanionTurtle.tsx — the turtle that follows the reader
                  creatureRig.ts / creatureFittings.tsx — shared skeleton, eyes, teeth
                  skinMaterial.tsx — procedural reptile hide + baked AO
                  sdf.ts / creatures.ts — procedural creature meshing (three-free)
                  creatures.worker.ts — runs that meshing off the main thread (a few at once: useCreature.ts)
    cursor/       custom cursor (desktop only)
    loader/       cinematic preloader
    seo/          localized meta / OG / hreflang / JSON-LD
  features/
    github/       live GitHub data (API + hook + contribution graph, which draws in as a wave)
  sections/       Hero, Evolution (the gate of the long walk), About, Philosophy, TechUniverse, Building,
                  Projects, GithubActivity, Presence, Contact
  hooks/, lib/    shared utilities (media queries, device tier, pointer store, scroll curves…)
```

### Languages (oz default · uz · en · de · ru)

Every UI string lives in `src/i18n/locales/*.ts` and must satisfy the `Dictionary` type — adding a key without translating it in the four written files (`uz`, `en`, `de`, `ru`) is a **compile error**. A choice made on the switcher persists in `localStorage` (`dh.lang.choice`); a language the page merely resolved — from `?lang=`, the browser or the default — is not stored, so a changed default reaches everyone who never chose. Any language can be forced with `?lang=oz|uz|en|de|ru`.

`oz`, the default, is Uzbek in the new 28-letter Latin alphabet (A B D E F G Ğ H I J K L M N O Ö P Q R S Ş Ç T U V X Y Z), shown as **ÖZ** in the switcher; `uz` is the 1995 alphabet, kept for readers who prefer it, and a browser that asks for Uzbek in any script gets `oz`. It is not written by hand: `src/i18n/newLatin.ts` respells `uz` letter for letter — Oʻ→Ö, Gʻ→Ğ, Sh→Ş, Ch→Ç, and nothing else changes — so editing `uz.ts` updates both. Two things to know when writing Uzbek copy:

- A foreign word that must keep its own spelling (a product name, an English term used as-is) goes in `LOANWORDS` in `newLatin.ts`; language names are already exempt. `tests/unit/new-latin.test.ts` fails on any `sh`, `ch`, `oʻ` or `gʻ` left in `oz`, which is how an unlisted loanword shows up.
- Intl has no data for the new alphabet. `oz` uses the tag `uz-Latn-UZ-x-yangi`, which Intl formats as `uz-Latn-UZ` ("kecha", "oʻtgan oy"), and `respell()` fixes that output wherever it is shown: `formatRelative`, `formatCompact`, the contribution graph. A new `Intl` call that shows text needs the same wrapper.

Search engines know Uzbek Latin as one language, so there is one `uz-Latn` hreflang and sitemap entry, pointing at the default (`?lang=oz`); `uz` has none of its own, and both share the `og:locale` `uz_UZ`. The static head in `index.html` is written in `oz`.

**A change of language is shown letter by letter.** The state changes at once — the dictionary, `<html lang>`, the stored choice, the head — and then every string on screen turns into its translation over the next second: a front runs through each from its first letter to its last, top of the screen first; a letter the front has reached is some other letter of the language it is landing in for a moment, lit in the accent, and then it is the new one. Between the two Uzbek alphabets nothing is in the air: the text holds still and only the four spellings that differ turn over as the front passes, each in one go — "sh" is "ş", never "şh". What makes that work, and what to know before touching it:

- **React is not asked, and cannot tell.** By the time `letterMorph.ts` runs, React has put the new text in the page. In a layout effect — after the commit, before the paint — the old text is written back into the same text nodes, walked to the new text, and the last write is exactly what React wrote. React never reads the page back. If it writes to a node again first, with something newer, the next step finds a value it did not put there and lets go of that node; the same check is why a node is never given back after it was let go of. `tests/e2e/language.spec.ts` compares the page after a change, word for word, with a fresh visit in that language.
- **Only text nodes that survive the change can be walked**, so a list whose rows are keyed by their own words is replaced, not rewritten, and just appears. Key translated rows by position (`About`, `Philosophy` and the GitHub stats are).
- **A heading is told what to say instead.** `SplitText` sets every word in an element of its own, so a heading and its translation are different elements and each step between them a different number again: there is no text node to write into. It is a *writer* (`useWriter.ts`): once React has written the new text, and before the paint, it looks at how that lies, goes back to showing the old, and is then handed each step by the same clock as everything else and renders it at once (`flushSync`, so the lit letters can be found in what React has just written). Its words and letters are keyed by position, not by what they say — a word is the one in its place, so nothing is made again and nothing rises out of its mask a second time; what a translation adds to a heading already risen is simply there. `aria-label` is the new text from the first moment. A heading still under its masks, or under the menu, is not walked anywhere: it is given its text.
- **A heading is walked word against word** (`planMorphByWord`), where plain text is walked letter against letter. Each word turns into the word in its place and the space between two words stays a space, because a letter that reached across one would be two words fused into one too long for its line. The words a translation has more of come at the end, when the front gets there. The words it has fewer of do not wait: they go as the words before them grow, a letter for a letter, so the text is never longer than it was. (Two texts that share fewer than two words — "Technology universe", "Technologie-Universum" — are walked the plain way: a space turning into a letter is exactly that change.) And the letters in the air are, where the text has any, about as wide as the ones landing.
- **Its lines are not left to break themselves on the way.** The letters passing through are of every width; left to fall, a line a hair under full broke and mended from one frame to the next, and everything below the heading went up and down with it — three times in a second, in the first cut. So while a heading changes it does not wrap at all (`white-space: nowrap`) and is told where its lines break. Both layouts are known — the new one was on the page for a moment, unpainted — and each break is moved once, as the front passes (`linesOnTheWay`): a word drops to a line of its own when the front reaches it and comes up to the line before it once it has landed; a break that goes is paired with the nearest that comes and the two happen together, so the number of lines only moves towards what it will be. That rule knows nothing of widths, so each step is measured once it is on the page and mended before it is painted: a word that was going to drop anyway is hurried off a line that has outgrown its place, and a word that came up to a line with no room for it yet is held back until its two lines have landed — the one case in which a heading takes a line more on the way than it had or will have, and it is only taken where the words would otherwise run a word's width past their place (in a narrow window, the contact heading on its way to Russian). What is left elsewhere is a line standing a few letters past its place for a few frames, where the alternative was the whole page below it moving twice. The first and last steps lie exactly as the text does by itself, so nothing jumps when the heading is taken hold of or let go.
- **The two strings are aligned by the base of each letter** (`morph.ts`): "ş" and "s" are one letter changing its marks, which is what pairs "sh → ş" as s → ş with h going, and not s → ?, h → ş. Two strings within six edits for every ten letters are aligned that way — the Uzbek alphabets always are, a digraph costs one edit for two letters — and anything further apart (a sentence and its translation) is replaced position by position, holding whatever is the same at either end or in the same place. A letter that goes and a letter that comes are timed to the same instant, so a string only ever gets longer or only ever shorter: it does not breathe.
- **Half-changed text is not for reading.** Nothing inside an `aria-live` region, a status, `.sr-only`, a form control, or anything `inert` (the page under an open menu) is ever walked — it is simply replaced — and the body is `aria-busy` while anything is. Opt anything else out with `data-no-morph`; the marquee is, because each width it passed through would be measured as a new row.
- **It is capped.** Text on screen and a third of a screen either side, at most 220 nodes and 12,000 letters, rewritten at most thirty times a second. Everything else is replaced at once. On the build that ships, the click that changes the language takes about 4 ms longer than it did, and the frames after it stay at 60 a second (four times throttled: about 30 ms longer, same frames).
- **The lit letters are a CSS highlight** — ranges over the text, no elements added — and its rule is added by `letterMorph.ts` at run time, not written in the stylesheet: the CSS optimiser does not know `::highlight()` and warns, and the build has to stay free of warnings. A browser without highlights still gets the change, unlit.
- **One transition, never two.** The page used to dim to a third over a change of language. It still does where it cannot do this (no `matchMedia`), but never together with it. With reduced motion there is neither: the dim was cut to nothing by the global reduced-motion rule and showed as a flash, so the text is simply the new text. `<html data-lang-morph>` is set for as long as a change is on its way.

### Themes

Dark is primary; light is a dedicated warm-white theme (not an inversion). All colors are CSS custom properties in `globals.css`. Selection persists (`dh.theme`), respects `prefers-color-scheme` on first visit, and can be forced with `?theme=dark|light` (useful for OG screenshots). The 3D scenes re-light per theme.

### Adding a real project

1. `src/content/projects.ts` — fill `technologies`, `status`, `year`, `links.github/demo`, and optionally `media.image`.
2. `src/i18n/locales/*.ts` → `projects.items[<id>]` — add `tagline`/`description` in `uz`, `en`, `de` and `ru` (`oz` follows `uz`).
   Empty descriptions render an honest "details coming soon" note — nothing is invented.
3. New project id? Add it to `ProjectId` in `src/i18n/types.ts` — the compiler then walks you through every file that needs copy.
4. A description goes into all the written languages or none. The compiler cannot see an empty
   string, so `npm test` does: a project described in English and still "coming soon" in
   Uzbek fails it.

### The hero creatures

The tyrannosaur ("To-Rex") and the turtles (from the GitHub avatar) are generated
in code — there are no model files to download or license.

**Shape.** Anatomy is authored in `creatures.ts` as ellipsoid masses plus tapering
tubes, and shapes flagged `negative` are carved back out (eye sockets, nostrils,
the mouth line, the seam around the shell). Those are *not* meshed as separate
shells, which would leave visible intersection creases; they are blended into one
signed distance field and `sdf.ts` extracts a single continuous surface from it
(surface nets). Vertex normals come from the field gradient, so shading is smooth
everywhere, and ambient occlusion is baked per vertex from the same field — that
is what makes a carved socket read as a recessed eye.

**Motion.** Each creature is skinned to a small procedurally built skeleton, which
lets the body deform without the surface tearing. Still one draw call per creature.

The tyrannosaur walks. A stride clock drives everything at once so the parts stay
in step: hips swing and knees fold half a cycle apart, ankles keep the sole level
then push off, the body rises twice per stride and rolls toward the carrying leg,
the tail counter-swings against the hips, and the head nods on the same beat. The
gait eases in over the first ~1.6 s so the creature does not snap into mid-stride
the moment its geometry arrives from the worker.

Layered on top: a travelling tail wave, a breathing ribcage, a slow horizon scan
and small-arm twitches, all on unrelated periods so nothing visibly loops. Every
5.5 s one *accent* fires — a longer head turn or a heavier tail swish. Those
alternate rather than being chosen at random: pure noise happened to leave head
turns unused for the first half-minute, which a visitor would simply never see.
Noise still picks direction, strength, and the occasional slot where both fire.

Bones sit unrotated in bind pose, so their local axes are the creature's: for a
downward-pointing leg bone, +Z swings it forward and −Z folds the knee back the
way a digitigrade leg actually folds. Worth remembering before editing `poseLeg`.

**Eyes and teeth.** Neither can be part of the SDF: sockets and the gape are
carved *after* the union, so anything sitting in them gets carved away too. Both
are separate meshes portalled onto the head bone, which makes them track every
head turn for free — eyeballs as small glossy spheres, teeth as a single
instanced cone. Their positions ride along in the creature payload, already
normalised, so the anatomy and the fittings can never drift apart.

**Surface.** `skinMaterial.tsx` adds reptile hide on top of MeshPhysicalMaterial:
a procedural Worley scale/wrinkle height map, triplanar-sampled in bind space so
the pattern stays glued to the body while it animates, plus surface-gradient
(Mikkelsen) bump mapping — which needs neither UVs nor tangents, and the mesh has
neither.

Colour comes from two absolute hides per species — a dark dorsal and a pale
ventral, blended by height so the animals are countershaded the way real ones
are. They are absolute colours rather than a tint multiplied onto one base
colour: a multiplier can only ever darken, so the first version came out with a
belly *darker* than the back, which is backwards. Values are lifted in the dark
theme, since a genuinely dark olive vanishes against a near-black page, and the
turtle is pushed greener with a paler plastron so the two species do not read as
the same animal at two sizes.

On top of that: low-frequency blotching so the hide is never one flat colour, and
a `plateMix` that chooses between the texture's fine scale channel and its coarse
plate channel — which is how one texture serves both tyrannosaur hide and a
turtle's shell scutes.

Four things here are easy to get wrong, and each cost a debugging round:

- **Bump magnitude is not intuitive.** The height map spans 0..1 across a few
  pixels, so its screen-space gradient is enormous; useful values are ~0.03, not
  ~0.5. At 0.15 the hide already turns into a harsh crust that breaks up every
  highlight and flattens the form.
- **The bump is off on `low`-tier devices — including headless browsers.**
  Headless Chrome reports `pointer: coarse` and four cores, so `useDeviceTier`
  classifies it as low and passes `bump = 0`. Screenshot tests therefore show a
  surface no real desktop visitor sees. `npm run shots` (`tests/e2e/shots.spec.ts`)
  shims `matchMedia` and `hardwareConcurrency` to make the test browser
  representative; without that shim, tuning the bump from screenshots is meaningless.
- **Texture frequency must be set from on-screen size.** Aim for scales around
  6–10 px. Finer than that and the bump derivative aliases into noise.
- **`DataTexture` defaults to `NearestFilter` on _both_ filters.** Setting only
  `minFilter` leaves the pattern rendering as hard texel blocks.
- **Generation cost lands on the main thread.** A sin-based hash with tuple
  returns made the skin texture take ~2 s and visibly stalled the intro; an
  allocation-free integer hash brought it under 100 ms.

Field `spacing` and blend radius are likewise coupled: a blend much smaller than
the spacing cannot be resolved and joints look like hard creases again, while a
blend near the size of a real feature (a flipper, a toe) dissolves that feature.
Keep anatomy comfortably thicker than the blend.

Meshing itself costs several hundred milliseconds, so it runs in
`creatures.worker.ts`. `sdf.ts` and `creatures.ts` are deliberately three.js-free
so that worker stays ~11 kB instead of bundling a second copy of three; the main
thread only turns the returned typed arrays into a `BufferGeometry`. Results are
cached per (creature, quality tier) and shared by every instance, and the hero
simply renders nothing until its geometry arrives.

**And kept between visits.** The same kind at the same detail meshes to the same
bytes every time, so the worker keeps what it makes in IndexedDB
(`meshCache.ts`) and the next visit reads it back instead of meshing it again:
the same mesh to the last bit, in tens of milliseconds instead of up to two
seconds of a core each (more on a phone). The version is the hash in the worker's own
file name, which covers everything it is built from: a change to any of the
meshing is a new name, and what the old one kept is cleared out the first time
the new one keeps anything. The dev server's worker has no hash and keeps
nothing. None of it can stop a mesh being made — no database, a refusal, a full
disk, or a database that has not answered within 1.5 s all read as nothing kept,
and the worker meshes as before. `meshCache.ts` is worker-side, so it stays as
free of packages as the rest of the worker.

### The scroll companion

Past the hero, one turtle follows the reader down the page. It cannot live in
the hero scene — that canvas scrolls away with its section — so it gets its own
fixed, pointer-transparent canvas. Leaving the hero fades the layer back out
rather than unmounting it: tearing a WebGL context down and rebuilding it on
every scroll reversal costs far more than one idle canvas.

It reuses the hero's cached geometry and rigs its own skeleton, so it adds no
meshing work. That is why `DETAIL_BY_TIER` lives in `creatureRig.ts` and is
shared: geometry is cached per (creature, detail), and asking for a different
detail would quietly mesh the same animal twice.

Three things here are load-bearing:

- **`Companion.tsx` must stay free of three.js imports.** It decides only
  *whether* the companion exists; the turtle is a `lazy()` chunk behind it.
  Importing `CompanionTurtle` straight from the app shell took the entry bundle
  from 136 kB to 372 kB, because a static import of the 3D module pulls the whole
  renderer in with it.
- **Scroll is read from `window.scrollY` inside the frame loop**, not through a
  motion value. The first version fed `useScroll`/`useVelocity` into the damping
  chain, and on the first frames those produced a NaN. A single NaN reaching a
  rotation invalidates the object's matrix and three then draws *nothing* — no
  warning, no error, while the object still reports `visible: true` and a sane
  position. Every value that feeds a transform now goes through a `finite()`
  guard; keep it that way.
- **Where it swims is a legibility decision.** On a wide screen it rides the
  right margin — the column is capped at 84rem, so the turtle is over empty page
  and only clips the ends of lines. A phone has no margin to hide in, so it drops
  into the bottom corner instead. Its size is a fraction of the *smaller* of
  viewport width and height rather than a fixed world scale, otherwise the same
  turtle is a thumbnail on an ultrawide monitor and covers half a phone screen.

**Staying in frame.** The lane is not a position, it is a distance in from a
limit recomputed every frame, so the body can never be half off the edge. The
limit comes from the geometry's bounding *sphere* — `centre.length() + radius`,
which bounds the body at any orientation, mid-somersault included — divided by
half the viewport, and it shrinks again by the perspective factor whenever a
stunt pushes the turtle toward the camera, since that magnifies both the body and
its distance from the centre. Screen positions and lane targets are both clamped
to it. The first version placed the turtle at a fixed fraction of the viewport
and hung a third of its body off the right edge on a narrow window.

**Stunts.** The turtle answers what the reader just did, in its own axes — the
head sits at +X and the flippers at ±Z, so X rolls it along its length, Z
somersaults it nose over tail and Y pirouettes it flat:

| Trigger | Stunt |
| --- | --- |
| Hurrying down the page | a full barrel roll, alternating with a dart at the camera |
| A really hard flick of the wheel | a corkscrew: two rolls and a dive at the camera |
| Hurrying back up | a full somersault |
| Settling into a steady scroll | a swoop: a long dive and climb back through |
| Crossing into a new quarter of the page | a flat pirouette, or a banked figure of eight |
| Reaching the bottom of the page | a tumble — roll and somersault at once, once per visit |
| Nobody has scrolled for 7 s | turns to the reader and waves a flipper |
| Nobody has scrolled for 15 s | comes up to the glass and cocks its head at them |

Two rules keep this from becoming noise. A crossing is *remembered* rather than
acted on at once: a hurried scroll crosses a quarter too, and the damped speed
needs a moment before it can say which this is, so the pirouette waits half a
second and any stunt that fires meanwhile consumes it. And the greeting keeps a
long cooldown of its own, separate from the 2.5 s between scroll stunts — sharing
one cooldown meant a wave could leave a real scroll unanswered for thirteen
seconds. If the reader moves while it is waving, the run is rewound so it lands
on its own ramp-down within 0.3 s instead of the pose snapping away; that rewind
must happen *once* per run, since re-cutting an already-cut run every frame
leaves it stuck just short of finished, holding a tenth of the pose.

Velocities divide by the true frame time while the damping uses a capped one.
They looked interchangeable and are not: a capped clock makes a damped signal lag
in proportion to how slow the device is, so on a 15 fps phone the turtle noticed
a hurried scroll only after the reader had stopped.

**Being there before it is wanted.** Building the canvas, baking its cubemap,
rigging the mesh and compiling the skin shader all have to happen before anything
can be drawn, and the first version started all of it at the line where the
turtle was supposed to fade in. So it arrived late — and a reader who flicks the
wheel hard crosses the wake line and the show line inside one frame, which is the
slowest possible moment to begin. The chunk is now fetched a second after load
and the canvas built a second after that, parked with `frameloop="never"` until
it is wanted; crossing the line then costs a frameloop flip and the opacity
transition. Measured in a software renderer, with nobody having scrolled at all:
canvas at 4 s, turtle rigged at 7 s.

**And the reason it sometimes never arrived at all.** The meshing worker's
`onerror` marked it dead without settling the requests it was already carrying.
Those promises never resolved, so whatever was waiting on that geometry — most
visibly the companion, which asks for its turtle last — simply never appeared,
with nothing in the console to explain it. A worker that dies now hands its queue
back to the main thread, and every request carries a four-second patience for the
other failure mode: a reply that never comes — counted from when a worker starts
on it, not from when it was asked for, since a mesh that is only waiting its
turn is not stuck. There are two or three workers (half the cores, `poolSize`;
one where WebGL is drawn by the CPU, where the cores are what draws the page) and
one queue, in order of how soon each mesh is wanted (`PRIORITY`): the hero's
own creatures, then the start of the long walk, then the rest of it, and last
the extinction cinematic's warm-up.

Its cubemap is baked at 64px against the hero's 128–256: baking one is a visible
main-thread stall, and at this size it feeds reflections a few pixels wide. Night
lighting is also brighter than the hero's, because a small creature over a
near-black page reads as a silhouette under the hero's key light.

`prefers-reduced-motion` removes it entirely — a creature that chases the reader
is exactly the motion that preference asks us to drop.

### The hero's easter egg

Double-click the name and it is handed to the tyrannosaur. Twenty seconds later
the page is exactly as it was:

| Act | What happens |
| --- | --- |
| `summon` | The letters fall and one of six animals condenses where the words were |
| `stalk` | It sees what is behind it; the tyrannosaur turns onto it and drops its head |
| `chase` | It bolts, jinking and bounding; the tyrannosaur runs it down, and the stage shakes under the strides |
| `catch` | The lunge, the snap, and a shake with the animal in its jaws |
| `swallow` | A head-toss, and a lump travelling down the throat |
| `turn` | It turns right around and presents its back to the room |
| `drop` | It squats, hips down and tail lifted clear, and what comes out lands |
| `leave` | It turns back to its usual heading and walks off the stage |
| `grow` | A tree rises out of what it left |
| `ripen` | One fruit swells and colours |
| `fall` | The fruit drops |
| `crack` | It splits, and the name comes out of it |
| `return` | The tyrannosaur walks back to exactly where it started |

The animals are the snake, elephant, gopher, crab, swift and camel behind the
languages in this stack, and never the same one twice in a row.
`prefers-reduced-motion` disables the whole thing, and so does a browser without
WebGL.

**The animals** are authored in `mascots.ts` with the same primitives as the
brand creatures, and deliberately at the same *raw* scale — roughly four units
nose to tail. Field spacing and fillet radius in `creatures.ts` are absolute
numbers, so an animal drawn at half that size gets half the detail budget: legs
and beaks thinner than the blend radius dissolve into the body. Every radius in
that file stays above ~0.1 for the same reason. Nothing is meshed until an animal
is actually summoned, so six extra creatures cost a normal visit nothing.

**The two halves of the episode live in different files** — the tyrannosaur is
animated in `HeroScene`, the hunt is staged in `Spectacle` — and they talk
through `stage.ts` as *numbers*, not poses: how much to crouch, run, lunge,
thrash and swallow, and where to walk. The idle animation stays the single owner
of the skeleton, which is what lets a hunt blend in and out of a walk cycle
instead of fighting it for the same bones. The lump travelling down the throat is
the breathing ribcage's trick again — a narrow bulge scaling each neck bone in
turn, its centre sliding from jaw to chest.

**The stride is counted, not derived from the clock.** A hunt shortens it and
lengthens the reach, and `t / STRIDE` with a changing `STRIDE` jumps the legs
mid-step. The lunge is a step *forward*, so it follows the creature's current
heading rather than +x — it turns right around to chase, and +x is behind it then.

**Standing the animal exactly where the words were** means crossing from DOM to
3D: the headline's `getBoundingClientRect` becomes normalised device coordinates
against the canvas, is unprojected, and is pushed along that ray until it crosses
the plane the arrangement sits on. Everything downstream is anchored to that
point, so the tree grows and the fruit splits where the name belongs.

**The letters reuse the reveal they already have.** `SplitText` runs backwards to
drop them, then forwards — slower, and with a longer stagger — to grow them out
of the split fruit, so the easter egg adds no second text animation to keep in
sync with the first.

**The drop is its own act, after the turn is finished.** The first cut let the
creature start walking away while the dropping was still being placed, so the one
thing on stage nobody could see was the thing the rest of the episode grows out
of. Now it completes its turn, stands still with its back quarter to the room,
squats — hips down, tail lifted clear, with the tremble of an animal straining —
and only then does anything come out. Lifting the tail is the *negative*
direction: bones sit unrotated in bind pose, so a tail joint's local +x still
points forward, and rotating it about +z drives the tip down.

One rule when editing the script: place things on a flag, not inside a slice of
an act. The dropping was first positioned during the opening 6% of its act, a
window 84 ms wide — missed outright on a device drawing 3 fps, and it then fell
from the origin, which is the middle of the tyrannosaur. The tree grew out of its
back.

### Cameos

Every so often on the way down the page, something crosses it. Three of them,
taken in turn so the same thing never happens twice running:

| Cameo | What crosses |
| --- | --- |
| `chase` | A tyrannosaur running one of the six animals down, and not stopping for it |
| `sky` | Three pterosaurs crossing above the reading, gliding and flapping |
| `flock` | Three turtles gliding past in formation, low |

They ride the companion's canvas — the only one that exists the whole way down —
with at least sixteen seconds between them.

The pterosaur is authored in `mascots.ts` alongside the language mascots but
deliberately left out of `MASCOT_KINDS`: the easter egg picks from that list, and
a Jurassic flyer has nothing to do with the stack. It is mostly wing, so
normalisation makes the *wingspan* its unit rather than its length. Its wingbeat
lags the hand a sixth of a beat behind the arm — the whole difference between a
wing and a pair of scissors — and it crosses banked over, because a wing seen
edge-on is a line.

They fire on the reader passing a third of the page — or simply covering a lot
of ground since the last one, because on a short page two thirds can sit inside
one flick of the wheel and the cameos go quiet. Either way it is distance, not a
timer, so a cameo always arrives as part of getting somewhere and never while
someone sits still reading one paragraph. The director also keeps a watchdog on
whatever is on stage: a cameo is supposed to clear itself at the end of its run,
and without a backstop one that cannot — waiting on a mesh, or parked off-screen
mid-crossing — silently ends every cameo for the rest of the visit. Nothing is meshed until one is due, and the chase
reuses the tyrannosaur the hero has already built: geometry is cached per
(creature, detail) and shared between every instance, so a cameo costs two more
skinned meshes for four seconds rather than two more meshing runs. The chase is
skipped on `low`-tier devices, which get the turtles and nothing heavier.

`poseLeg`, `animateDinoRun` and `animateMascot` live in `creatureRig.ts` because
three separate places now drive the same skeletons — the hero, the easter egg and
the cameos. The hero's tyrannosaur keeps its own much richer idle; the cameo
animator is deliberately compact, because the creature is on screen for three
seconds and the only thing that has to read is *running*.

### Scroll

Five things on the page answer the scroll. Each one is tied to the scroll
*position*, never to a timer, so scrolling back runs it backwards and a reader
who stops stops it.

| What the reader sees | Where | What drives it |
| --- | --- | --- |
| A theropod's trackway along the top edge: one print for every stretch read, the newest fresh in the accent, the older ones drying out | `ReadingTrail.tsx` | one passive listener, which writes only when a print lands or lifts — a few dozen times down the whole page |
| The time of day behind the page: morning under the hero, a clear sky through the middle, an evening over the work, night and stars behind the contact — with a sun that comes up as the page is first moved, crosses the top of the screen and goes down into the dusk, and a young moon that is up by the time the stars are | `ScrollSky.tsx` | Web Animations on the document's `ScrollTimeline`, on the compositor; one listener where the browser has none |
| The marquee runs faster the faster the page goes, turns round when the reader scrolls back up, leans into its speed and all but stops under the pointer | `Marquee.tsx` | its own frame loop on `window.scrollY`, asleep while off screen |
| The projects as a row the page slides sideways: the section pins for exactly as long as the row needs, each card swings round to face the reader in the middle, its cover lagging and its numeral running ahead | `ProjectGallery.tsx` | the page scroll sets the row's `scrollLeft`; each card's motion is a CSS view timeline |
| A flight through the technology universe: in from far out while the technologies gather into their sphere, the composed shot while the stage is wholly on screen, then in over the cloud as it leaves | `universeFlight.ts`, `UniverseScene.tsx` | the canvas's own place on the page, read in its frame loop |

Every curve is a pure function — `src/lib/scroll.ts` and `universeFlight.ts`,
neither of which imports React or three.js — and `tests/unit/scroll.test.ts`
holds them to what they promise: prints only ever land in order and the last
lands at the bottom, the sky never goes dark in the middle of the page, a low
sun always has a glow under it and is never up with the moon, body copy keeps
its contrast over every part of either, the marquee turns round and comes back to its drift, the gallery's page-to-row
mapping is its own inverse, and the camera never flies into a node.
`tests/e2e/scroll.spec.ts` drives the real page, on a desktop and on a phone.

What is load-bearing:

- **The projects row is a real horizontal scroller, kept in step both ways.**
  The obvious build — a strip moved with a transform inside a pinned box — has
  no way to show a card that receives focus: a browser brings a focused element
  into view by scrolling its containers, and a transform is not a scroll. Tab
  walked into cards that stayed off screen, and so did the test suite's
  `scrollIntoViewIfNeeded`. Now the page scroll writes `scrollLeft`, and a
  `scrollLeft` this code did not write — a swipe, a trackpad, focus — moves the
  page to the matching place. Mostly-sideways trackpad gestures are left to the
  row with `data-lenis-prevent-horizontal`; Lenis already ignores purely
  sideways ones.
- **The cover and the numeral take the card's timeline by name.** An anonymous
  `view()` belongs to the nearest scroll container, and the cover's clipping
  box is one — `overflow: hidden` still scrolls, to a script — so they timed
  themselves against a box that never moves and drifted off on the overflow
  their own transforms created. The card declares `view-timeline:
  --gallery-card inline` and both follow that.
- **The last card travels to the middle.** The row's end padding is half the
  screen less half a card, so the last one gets its turn facing the reader like
  every other, and the count reaches it. Before, it stopped at the right edge,
  half turned away, with the counter one short.
- **The sky is only ever faded and slid.** Four soft layers, each with one
  opacity-and-translate animation, which the browser runs off the main thread.
  Animating their colours instead would repaint four full-screen gradients on
  every scroll frame. The keyframes and the fallback are built from the same
  table (`SKY`), so the two paths cannot disagree.
- **The sun and the moon are two more of those animations, not a second
  mechanism.** A stop can carry a sideways drift and a size as well, so a path
  across the screen is just a curve with more stops: `SUN` and `MOON` are arcs
  (`rise`, `set`, where along the horizon, how high), sampled into thirty-odd
  stops, and the sun's two colours — red on the horizon, pale overhead — are two
  discs cross-faded the same way. The arc climbs at a walk and then runs along
  the top of the screen for most of the day, because that is the one band of a
  page nobody is reading; the moon goes up the right-hand edge into the top
  right corner, which is the only place the footer leaves empty on a phone and
  on a desktop alike.
- **They sit behind the text, so their brightness is a contrast budget.** In
  the dark theme a disc bright enough to look like the sun would wash out
  whatever paragraph was over it, so it is a dim disc with a brighter rim and a
  glow, and the moon is a thin lit edge on a disc of earthshine. In the light
  theme the sun's face is lighter than the page, which costs dark text nothing.
  `tests/unit/scroll.test.ts` reads the tokens out of `globals.css`, paints each
  part of each disc over the strongest light of the sky that can be under it,
  and requires 7 : 1 for headings and 4.5 : 1 for body copy. The faint labels
  (`--fg-3`) are the price: they start near 4 : 1 and 3 : 1 and can drop to a
  little over 2 : 1 for as long as one is directly over the disc. The moon's lit
  edge is the one bright thing in the sky; it is a few pixels wide.
- **The sky is timed by section, not by how far down the page a section is.**
  `SKY`, `SUN` and `MOON` sit together in `lib/scroll.ts` and are all in one
  unit, the time of day from 0 to 1, tuned against each other: the sun is low
  only while a glow is under it and high for the whole of the clear sky; the
  moon is not drawn before the stars. `HOURS` then says what time it is where:
  the about section arrives at 0.057, the projects at 0.539 and let go at
  0.775, and so on. `measureDay` turns that into a clock for the page as it is
  laid out now, and `curveKeyframes` puts a keyframe at every hour, so the
  browser still runs the whole sky itself. The first version read the page
  straight through, top to bottom, and the same section sat at a different
  hour on a phone than on a desktop — the GitHub section starts 76 % of the
  way down one and 81 % down the other — so on one of them the setting sun
  hung over the numbers for as long as anyone read them. Now the sun goes
  down while the projects row is still pinned, behind its cards, on both.
- **The clock is measured again whenever the page changes shape.** Sections
  load late, the GitHub section grows when it answers, a phone is turned.
  `animateThroughDay` watches the body's size and the window's, and re-ties the
  curves only if an hour has actually moved. A section that is not on the page
  is skipped; a new one between two hours takes its share of the time between
  them, so a long scene after the hero is a long morning and nothing in the
  table needs retuning. Two hours with the same time hold the sky still across
  the stretch between them.
- **The universe holds still while it can be pointed at.** The flight leaves
  the shot the section was composed around exactly as it was for the middle
  fifth of the stage's passage, which is when the whole stage is on screen.
  `FlightRig` places the camera and is mounted ahead of the constellation, so
  its frame reads the canvas's rect before anything else that frame has written
  to the DOM. A canvas back from being parked takes up the new shot at once
  instead of sweeping across from where it was left. Labels fade in flight: far
  out they would crowd a cloud the size of a coin, and close in they would swell
  across the lens.
- **Reduced motion.** The projects are the plain grid, the marquee is a still
  row, the sky changes its light but does not drift, the sun and the moon come
  and go where they would hang highest instead of travelling, and nothing
  twinkles. The trail stays — it is a progress indicator — but lands without its little
  press.

What it costs, scrolling the whole page at 1,400 px/s in headless Chrome on an
M2: 60 fps in every section at DPR 1 and 2, and on a phone-sized viewport at
DPR 3; with the CPU throttled four times on that phone, 56–60 fps.

**The GitHub section is the one thing here that is tied to being seen, not to
the scroll position** — it has to be: its data is not there until the reader
is nearly at it. The first time each number is on screen it counts to its
value (`CountUp.tsx`), and the first time the graph is, it draws in as a wave
from the oldest week to the newest with a patch of light running ahead of the
front (`ContributionGraph.tsx`); the language bars and their shares do the
same. Both run once and are not replayed by scrolling away and back.

- **The numbers are GitHub's and only their arrival is animated.** `countAt`
  (`lib/count.ts`) only ever moves towards the value, in whole numbers, never
  passes it and ends on exactly it; `formatCompact` writes every frame, so a
  count through a thousand turns into "1.2K" the way the final figure is
  written. The year the account was made is counted *back to* from this year —
  a year is not an amount, and 0 → 2021 would say nothing. While there is no
  number there is still a skeleton, never a zero.
- **A screen reader is told the answer, not the count.** Each number is in the
  page twice: the value, visually hidden, from the moment it exists; and the
  figure on its way there, `aria-hidden`. The same goes for anything that reads
  the document rather than watches it.
- **How long a count takes goes by the size of the number, not the number**
  (`countDuration`): seven is there in under a second and three hundred and
  sixty-five takes about a second and a half, so the row lands left to right
  instead of all at once, and nothing sits on its second-to-last value — which
  is what a floored count does, because the last step of an ease-out is the
  slowest.
- **The wave is one delay per cell and nothing per frame.** `waveDelay` gives
  each cell its turn — a little after the one to its left and the one above it,
  so the front leans — and the crossing takes 900 ms whether there are 53 weeks
  on a desktop or 26 on a phone. Cells animate transform and opacity only; the
  light is one element slid across once. The graph used to fade its columns in
  with a 14 ms stagger and no shape to it.
- **Reduced motion:** every number stands at its value from the first frame,
  the graph is simply there, and the bars are full.

### The long walk

Straight after the hero the page stops, and for about fifteen screens of scrolling
it is one pinned 3D scene: people getting up from a fire and leaving a cave, a
hunt, the land settled while three days go by — thatch, then a town of
one-storey houses, then cranes — a city putting itself up, and in it a block
with a lamp over its door. The walk goes in at that door, climbs the stair to the
third floor, and through the door of a flat to somebody at a screen. The camera
goes in through that screen, and what scrolls up next is the page.

`sections/Evolution.tsx` is the gate (three-free: it decides whether the scene
exists, holds the tall element and writes the captions), `lib/evolution.ts` the
part of it the rest of the page reads, `EvolutionScene.tsx` the canvas, and
everything else is a family of `evo*` files under `components/three/`.

| Era | From | What happens |
| --- | --- | --- |
| `fire` | 0 | Embers at the back of a cave; the fire catches; three of the four people round it get up and go |
| `hunt` | 0.2 | Out of the mouth into the sunrise; a herd at the water; stalking up close through the grass, one spear, the herd gone and a run after it |
| `field` | 0.47 | The camera climbs; three days and nights go by; thatch and ploughed strips, then a town of one-storey houses where the thatch was, then the city's frames and cranes beyond it |
| `city` | 0.645 | Down into the finished street; across a square, a white mosque and the television tower against the sunset; lamps and windows come on |
| `now` | 0.89 | Over the road on the crossing, in at a street door, up the stair a step at a time, through the door of a flat on the third floor, over a shoulder, into the monitor |

**The whole walk is a function of one number** (`evoScript.ts`): how far the page
has been scrolled through it. Where the camera is and what lens it has, where
the sun and the moon are, what the light is like, what exists, where every
hunter and every mammoth stands — all of it, with no clock, so it runs forwards,
backwards or not at all exactly as the reader's hand does, and a test can ask
for frame 0.413 without having played the frames before it. Tracks between keys
are monotone cubics rather than Catmull-Rom: a Catmull-Rom spline swings past
its keys, which for a camera a metre and a half off the ground means dipping
into it and for the sun means setting twice. The sun rises straight out of the
mouth of the cave and sets ahead of the walk behind the city, which a real sun
cannot do in one day; its circle is swung round while it is going round three
times, where nobody can see it done. It is swung once before that, too, and in
plain sight: on the steppe it climbs away to one side of the way the hunt goes.
A sun dead ahead of the camera leaves everything the camera is following a
black shape, and the hunt is the one place the people and the animals are
looked at closely — through a long lens, from a few metres behind the hunters,
with the herd filling the frame beyond them.

**Steps are the one thing that is not.** Where a figure is, is a function of the
scroll; its stride is counted forward from how far it has moved since the last
frame, at no more than the pace a body keeps (`evoCast.ts`). Flick the wheel and
a hunter covers thirty metres in a breath — at a run, not with its legs a blur.
Stop, and everyone on the page settles into standing, breathing and looking
about, where a clip scrubbed to that frame would have left them frozen in
mid-stride. The city does not wait for the scroll at all: traffic and the
people on the pavement keep their own time.

**The people and the mammoths** (`evoFigures.ts`) are sculpted the way the
creatures are — masses and tubes in one signed distance field, meshed in the
worker — with differences that are the reason they have a file of their own.
They are authored in metres, and the payload says how tall they came out. They
are more than one material: every shape belongs to one of eight regions (skin,
the scalp under hair, pelt, leather, two cloths, horn, the sole of a shoe) and
each vertex is given its share of each from which region's shapes it lies
nearest, so one seamless mesh is coloured by weights, with a few painted marks
on top — blood near the surface of a cheek, the shade round an eye, a brow, a
lip. And they are skinned by *reach*: every bone has a girth and a side, and a
vertex goes to the bone whose surface it is nearest on its own side of the
body. Distance to the axis alone gives the ribs to the upper arm, which hangs
closer to them than the spine does.

What makes them look like people and animals rather than like clay is four
things that are not in the field at all:

- **A coat** (`evoCoat.ts`, `makeCoatMaterial`). A sculpt has no hair, only a
  smooth mass the shape of a head of it. So fur and hair are grown on the
  finished mesh, in the worker: a few thousand narrow strips, each rooted at a
  point on the surface, lying the way the hair is combed there, as long as the
  hair is there, and carrying the bone weights of the skin under its root. They
  are drawn as instances of one strip with the figure's own skeleton; the
  vertex shader turns each downward under its own weight after the skin has
  been posed (so it is the posed animal's coat that hangs), lays it on the
  surface where that curves away under it, and throws it about with the
  wearer's stride; the fragment shader cuts it into strands. A mammoth is
  eleven thousand of them and is mostly coat: the mesh underneath is the animal
  shorn. Someone from the cave has seven thousand — hair, a beard, and the fur
  of a tunic and boots.
- **A face and hands fine enough to have features.** `meshSdf` has an `exact`
  mode for these figures: every vertex is moved onto the field's own surface
  and given the field's own gradient there (surface nets alone rounds off
  anything a cell or two across), the grid is sampled only near the surface to
  pay for it, and `refine` halves the triangles where it is asked to — a face
  is meshed four times as finely as a thigh, and its eyes, nose and mouth eight. A shape can also be given a
  fillet of its own (`blend`): the centimetre and a half that joins a thigh to
  a hip is the end of a nostril.
- **Eyes.** A ball behind each pair of lids, 1.24 cm in radius, as in life. It was 1.5 once, with
the lids pulled on to it, which looked right from the front and nowhere else: one outer corner stood 8 mm
too far forward, and there was no room at the inner ones for what is there. `tools/portrait/lids.py` has the lids, their
folds and all four corners as deep as the photographs from the sides show them, and the two photographs
in profile, which it does not look at, agree. A ball does not reach the corners, in life either: `corners` in
`menFigure.ts` fills them, with the little pink mound and the fold by the nose and a wet lining by the temple, and goes over
into the white where the ball comes out of it. The iris is drawn, not
photographed: in the photographs it is full of reflections. The view is bent at
the dome over it, so it stays behind the surface when the camera goes round.

**Hair.** 21 000 measured hairs and up to three more beside each, every one a ribbon that faces
the camera. None is drawn thinner than a pixel can show, or it breaks into dots; a hair that is
thinner is fainter instead, by as much. That is what makes it, the brows and the lashes soft: as solid ribbons
they were wire, and a head of them was black. They are laid over each other unsorted, which does not show, for they are one
colour. The black is measured too: hair in the photographs is a dark grey-brown with a grey shine. Their shine is Kajiya and Kay's.
Where they start is read off the photographs; which way they go is from the
whorl outward and down.

**Light.** The key lamp is wide, so it is four lamps with a quarter of the light
each (two on a middling device, one on a weak one), and its shade has a soft
edge. The one behind has a shadow too, or it shines through the head on to the side of the
nose. Nothing in the room moves but the camera, so the shadows are drawn once,
the hair's too, and kept: asked for once the figure is in the scene and no sooner, because a
frame drawn without it uses the asking up, and then there are none. A lamp goes round with the camera and comes up as it
leaves the front, so that the side is lit when it is the side that is looked at.
Where there is no graphics card at all and the processor draws, it does so with half the
pixels each way, a third of the hair and no shadows.

**Only the camera moves.** The face has one expression, the one in the
photographs, and stays so: it is a likeness, and does not say or do anything the
person did not. The camera sways until somebody takes hold of it; from then on,
and with reduced motion, a frame is drawn only when something has changed.

### Canvases and the pointer

Every full-bleed canvas here — the companion's, the valley's — sits in a layer
with `pointer-events: none`, and that is not enough. R3F's `<Canvas>` sets
`pointer-events: auto` on its own wrapper (it is where its event system
listens), which overrides the inherited `none`, so the layer let clicks through
and the canvas inside it did not. The companion's layer is `fixed inset-0` and
is prebuilt a couple of seconds after load, which meant that from then on a
real double-click on the headline landed on a transparent turtle canvas and the
easter egg never opened — while the automated check, which dispatches the event
straight at the element and skips hit-testing, went on passing. Both canvases
now carry `style={{ pointerEvents: 'none' }}` of their own. The universe's
canvas must not: its meshes take `onClick`. Nor must `/men`'s, which is turned
by hand.

### Parked canvases and the clock

Every 3D scene here stops rendering once it scrolls off screen — that is what
`frameloop="never"` does, and it is most of why three canvases cost so little.
The catch is that R3F treats `state.clock` as its own scratch space while that
prop is in play:

- flipping it resets `elapsedTime` to zero — on the way out **and** on the way back;
- a frame that slips through while parked sets `elapsedTime` to the raw
  `requestAnimationFrame` timestamp, which is in *milliseconds*, so a number that
  should read ~40 arrives as ~40000.

So nothing under `three/` may pose anything from `state.clock`. Each scene counts
its own time forward instead, in clamped steps, and parking it then pauses that
time rather than rewinding it.

Left alone this is not subtle. The hero's turntable drift is a target that grows
with time, so a millisecond timestamp sent it thousands of radians out and the
reset yanked it back: returning to the top of the page spun the tyrannosaur
through a dozen turns in about a second — measured at 12.87 turns of travel, with
one frame of 21 radians, against 0.08 turns and 0.067 rad after the fix. The
turtles snapped around their orbits at the same moment, the tech sphere's wire
cage jumped to a fresh angle, and the companion's stunt deadlines — all absolute
times — were stranded in the future, so it quietly stopped doing anything at all.

The cap on each step is 0.25 s, and that looseness is deliberate: it only has to
reject the nonsense above. Clamping to a frame budget like 1/30 looks tidier and
runs the whole hero at a third speed on a device drawing 9 fps.

### Overlays and the keyboard

The project dialog and the phone menu are the two things that cover the page,
and both used to be modal in name only: `aria-modal` on the element, and a Tab
key that walked straight out of it into a page that was scroll-locked and half
hidden. `useFocusTrap` holds them now, in two layers, because each covers what
the other cannot:

- **Everything outside is made `inert`.** That is what actually contains
  things — a screen reader's cursor, a click, find-in-page and Tab all stop
  seeing the page — and a key handler alone never achieves it. The hook walks
  down from `<body>`, leaves the overlay's ancestors alone and switches off
  their siblings, so the overlay does not have to be portalled out of the tree.
- **Tab wraps** from the last control to the first. Inert alone lets focus walk
  out into the browser's toolbar, which is how a native modal behaves and not
  what anyone expects of a dialog.

Three details are deliberate:

- The trap takes *several* roots. The phone menu's close button lives in the
  header above it, so the header and the menu stay live together and the loop
  runs through both. For the same reason the menu is no longer `aria-modal`:
  that attribute would tell a screen reader the header is out of reach.
- The project dialog's backdrop is a sibling of the panel, so the root is the
  whole overlay — an inert backdrop would stop taking the click that closes it.
  It is out of the tab order and hidden from assistive technology: a page-sized
  second "close" as the first stop in a dialog is noise for both.
- A trap with nothing mounted does nothing. "Everything outside" an overlay
  that is not there is the whole page, and a hook that can switch the site off
  by accident is worse than no hook.

The menu also closes itself when the window widens past `lg`. It is
`display: none` from there up, and its state used to stay behind: nothing on
screen, the page still scroll-locked — and, once the trap existed, inert.

### Responsive

The layout is fluid rather than stepped: the gutter, the section rhythm and the
display type are all `clamp()`ed, the container is capped at 84rem, and the
hero is `100svh` so a phone's toolbar coming and going does not move it. What
the audit — ten viewports from 360×780 to 2560×1440, each scrolled end to end
and measured for horizontal overflow, boxes crossing the edge, text wider than
its box and targets too small for a thumb — turned up, and what changed:

- The footer's language switcher, in its expanded form, is about 355px wide,
  and the third of a seven-twelfths block never is: because the container is
  capped, even at 1920 it stood out of its column into the gutter, and at 1280
  it stood out of the viewport by 103px. Preferences are now a row under the
  two link columns rather than a third column. The same switcher is 354px wide
  and a 360px phone has 320 to give it, so below the `xs` breakpoint its
  buttons tighten (`max-xs:px-2.5`, 13px type) to 308, and it may wrap as a
  last resort — the only place it does is a 320px screen.
- Targets a thumb can hit. The labels in the universe were 29px tall and the
  technology chips 34; both stay as drawn on a mouse and grow only under a
  coarse pointer (`@media (pointer: coarse)` in CSS, `pointer-coarse:` in
  Tailwind), so the design is unchanged where a cursor is doing the pointing.
- A phone on its side is wide and a few hundred pixels tall, and a headline
  sized from the width alone filled the screen with two words. A `short`
  variant (`landscape` and `max-height: 540px`) sizes the hero from the height
  there and tightens its padding; nothing else sees it.
- The gutter is never narrower than the safe area, so nothing sits under a
  notch in landscape, and the mobile menu pads for the home indicator.
- The hero's canvas used to start 14% in from the left on wide screens, to
  keep the sculpture off the headline. The composition was right; the edge was
  not: anything that orbited out to the left — the turtles, every few seconds —
  vanished at an invisible line a seventh of the way across the page. The
  canvas is now full-bleed and the arrangement itself moves right by the same
  seven percent in world units, so it sits exactly where it did and the orbits
  run to the real edge. The easter egg was unaffected either way: it places the
  animal from the canvas's own bounding rect, not the viewport's.

### Performance

- The entire three.js stack loads lazily; the initial JS payload is React + Motion + app code only (~140 kB, 42 kB gzipped).
- Scenes render only while on screen (`frameloop="never"` off-screen), DPR adapts via `PerformanceMonitor`, and a device-tier estimate (`useDeviceTier`) scales geometry/particles; WebGL-less browsers get a designed 2D fallback.
- Safari names no graphics card ("Apple GPU", whatever it is) and gives no memory, so every iPhone used to come out on the lowest tier: no grass, half a coat on a mammoth, no relief on the tyrannosaur's skin, and all of it drawn at a third of the screen's resolution. Apple's own graphics are told apart by ASTC, which they decode and the Intel and AMD cards of older Macs do not (`appleGraphics`). An iPhone or iPad on iOS 17 or later — an A12 or newer — gets the middle tier (`tierFor`), and the walk draws it at up to 1.5× (`walkDpr`), still giving resolution up by itself if its frames are slow; one too old for iOS 17 keeps the lowest. A Mac with Apple's graphics gets in Safari what it gets in Chrome.
- Looping CSS animations rest while their part of the page is more than a screen away (`useRestingAnimations`, `[data-asleep]`): they go on from where they stopped as it comes back within a screen, before it is seen. The hero's scroll hint is a CSS animation, not a motion one the main thread writes out every frame. With the long walk on screen the main thread's frame went from 2.9 ms to 2.3 (style 0.37 → 0.12, layerize 0.32 → 0) on an M2.
- `prefers-reduced-motion` disables the preloader, parallax, marquees, sparkles and custom cursor, turns the projects row back into a grid, stops the sky from drifting and its sun and moon from travelling, shows the GitHub numbers and graph already arrived, and changes language at once instead of letter by letter.

## Testing

There were no tests, and the two bugs that reached production in that time have
something in common: neither was visible in the source. The stylesheet said
`backdrop-filter` and the minifier shipped only the prefixed copy, which Chrome
and Firefox ignore; a rule was pasted into the middle of another and half its
declarations were dropped without an error. So the suite is in three layers,
split by *what has to exist* for a check to be possible.

| Layer | Command | Reads | Guards |
| --- | --- | --- | --- |
| Unit | `npm test` | the source | content and links, translations and every line of them turning into every other language letter by letter — and word against word, as a heading does, with the lines it is given on the way — the mesher and every creature, the SEO head, the focus trap, the scroll curves and the universe's flight, the counts and the graph's wave, the long walk's script, land, figures and gaits, the architecture rules |
| Build | `npm run test:dist` | `dist/` | the CSP and its hashes, what loads up front and how big it is, what the minifier did to the CSS |
| Browser | `npm run test:e2e` | `dist/` in Chrome | the page under the production CSP, languages and themes, a change of language shown letter by letter and ending as the page a visit in that language gets, a heading walked there in the words it rose in with its lines moving one way only, the dialog and the menu from the keyboard, the trail, the sky with its sun and moon, the projects row and the marquee as the page scrolls, the GitHub numbers counting to their values and the graph drawing in, the 404 page behind a real 404, the valley's sound (the full showing only where there is a GPU: on CI's software renderer it is over before the test can act) |

**The architecture rules are tests.** `tests/unit/architecture.test.ts` follows
static imports from `main.tsx` and `not-found.tsx` and fails if three.js is reachable without
crossing a dynamic `import()`; does the same for the worker; parses every scene
for a read of `state.clock`; checks each `<Canvas>` for the pointer-events it
needs; and scans the stylesheets for a hand-written prefix or a declaration
stranded inside an `@media`. Every one of those is a rule this README already
states in prose, and every one was learned from a failure that produced no
error — which is exactly the kind a person stops re-checking.

**Every creature is meshed and measured.** No NaN, a watertight surface that
faces outward, one body rather than a body and loose parts, weights that sum to
one, a skeleton that is a single tree, eyes hung on a bone that exists. The
first run found something: the tyrannosaur's nostrils are carved *inside* the
snout. The cut is smaller than the sampling grid and never breaks the surface,
so it comes out as two sealed bubbles in the head rather than two dents on it.
Invisible, and left alone — moving a carve is a change to how the animal looks,
not a fix — but it is why the "one body" test allows a few stray triangles.

**The long walk is walked.** `tests/unit/evolution.test.ts` takes the camera the
whole way in two thousand steps and holds it above the ground and free of
jumps, watches the sun up and down and counts the three nights, follows every
hunter to the water without a step back, checks the land is level where the
walk needs it to be, and — with a skeleton and no renderer — puts every foot of
every gait where the gait says it is, to within a few centimetres. The figures
are held to what they are meant to be as well as to being meshes: a mammoth
whose leg is all but straight when it bears weight, two tusks that mirror each
other and taper to nothing, an eye each side of every head, a coat whose every
lock is rooted on the surface, combed across the way it is wide, weighted to
bones that exist, and shuffled so that half of it is all of it thinned out.
`sdf.test.ts` checks the exact mesher against a sphere, where the answer is
known: every vertex on it to half a thousandth of its radius, no crack where
the triangles are halved, and the grid mesher left bit for bit as it was.

**The browser tests meet the real policy.** `tests/e2e/serve.mjs` serves
`dist/` with the headers from `dist/_headers`; `vite preview` would serve the
same files with no Content-Security-Policy at all, and a policy that blocks the
theme script, the worker or a font does so silently and in production only.
GitHub is mocked at the network layer — the requests still leave the page, so
`connect-src` still has to allow them — which keeps the suite off the
sixty-an-hour limit.

**What is over in a second is watched a frame at a time.** A number counting
to its value and a string turning into its translation both take about a
second, and what has to be checked is what they showed on the way. Watched in
real time that depends on how many frames the machine drew: a laptop draws
sixty, and the CI runner, drawing the page's 3D in software, draws two or
three — the count goes 0, 38, 42, and a test that wanted to see it climb fails
with nothing wrong. Both of the first versions of those tests passed here and
failed there. So they stop the page's clock (`tests/e2e/time.ts`, on
Playwright's `page.clock`) and deal the frames out by hand; every run then sees
the same frames at any speed, and the assertions can be exact — the Uzbek word
is seen in precisely three states, the year lands a year at a time. The one
thing the page's clock does not own is the browser telling the page that
something has scrolled into view, so the count's test deals frames until that
has happened and only then starts counting them. They also run with WebGL
taken away: a frame dealt out is a frame every canvas draws, in software that
is most of a second each, and the first version to deal two hundred of them
took the suite past CI's fifteen minutes. Nothing they watch is 3D, and the
page without WebGL is one the site really serves.

Locally the browser tests drive the Chrome that is already installed, so there
is nothing to download; CI installs Playwright's Chromium. `PW_CHANNEL=chromium`
forces the bundled one.

**`npm run shots` is not a test.** It writes a screenshot of every section, the
long walk in each of its eras, the dialog and the menu — dark and light, desktop and phone — into
`test-results/shots/`, with the device-tier shim described under *The hero
creatures*. It is how a visual change gets looked at before it is called done.

`.github/workflows/ci.yml` runs `npm run verify` step by step on every push and
pull request. It does not gate the Netlify deploy, which builds on its own; to
make it, change the build command in `netlify.toml` to
`npm test && npm run build && npm run test:dist` — the two layers that need no
browser, about five seconds.

One dependency note: `overrides` in `package.json` pins `minimatch` under
`@typescript-eslint/typescript-estree` to a patched release that typescript-eslint
has not moved to yet. When `npm ls minimatch` shows 11.0.1 or later without it,
delete the override.

## Deployment

- Set `VITE_SITE_URL` (see `.env.example`) to the production origin for canonical/OG/hreflang tags.
- The site's own address is resolved once, at build time, by `scripts/site-url.mjs`:
  `VITE_SITE_URL`, else Netlify's `URL`, else `DEPLOY_PRIME_URL`, else
  `https://torexdev.uz`. Vite bakes it into `site.url` through `define` (canonical
  and `og:url`), and `scripts/generate-seo.mjs` rewrites `dist/robots.txt` and
  `dist/sitemap.xml` to match. `public/robots.txt` and `public/sitemap.xml` hold
  the production domain as their template, so a local build is correct as-is.
- That means a deploy advertises the address it is actually served from. Netlify
  sets `URL` to the custom domain once one is attached and to the `.netlify.app`
  address until then, so nothing has to be edited when DNS finally lands — but
  note the domain must exist in the registry first: a site can deploy perfectly
  and still be unreachable, which looks identical to a broken build.
- Static output — any static host works (`dist/`).
- `public/google65ed419aea3368d9.html` is the Google Search Console ownership
  proof for `torexdev.uz`. Vite copies everything in `public/` to the root of
  `dist/`, so it is served at `/google65ed419aea3368d9.html`, which is where
  Google looks. It must keep its exact name and content; `tests/dist` checks
  both. Deleting it unverifies the property.

### Link previews

A link to the site pasted into Telegram used to come out as a bare title: the
Open Graph tags were written by `<Seo>` after React mounted, and the crawlers
that build link previews — Telegram, Instagram, LinkedIn, and most search
engines other than Google — never run JavaScript. A tag that only exists after
hydration does not exist for them.

So `index.html` now carries the whole head for the default language, written
out by hand: canonical and hreflang links, Open Graph and Twitter tags, and the
Person and WebSite structured data. Three things keep that from becoming a
second copy to maintain:

- **The address is filled in at build time.** The tags use `%VITE_SITE_URL%`,
  which Vite replaces from the same `define` that feeds `site.ts` — so a deploy
  preview's `og:image` points at the deploy it is on, like everything else.
- **`<Seo>` adopts the static tags** rather than adding a second set. Each of
  its helpers updates a tag in place if one is there, so switching language
  rewrites the head instead of growing it.
- **A test holds the two to each other.** `tests/unit/seo.test.tsx` loads the
  built head, mounts `<Seo>` in Uzbek and requires the result to be *equal* —
  not to contain the same tags, to be the same head. Add a tag to one side and
  not the other and it fails.

The structured data is two inline `<script type="application/ld+json">` blocks,
and they are deliberately not in the CSP: a data block is never executed, so
`script-src` is never consulted for it, and `scripts/generate-headers.mjs` only
hashes the scripts a browser would run. The browser tests confirm it — the page
loads under the generated policy without a violation.

### Netlify

`netlify.toml` holds the build config; response headers are generated into `dist/_headers`
by `scripts/generate-headers.mjs` on every build (part of `npm run build`).

That file ships a strict Content-Security-Policy. `script-src` deliberately omits
`'unsafe-inline'` and instead pins the SHA-256 of the inline pre-paint theme script,
which is recomputed from the built HTML each time — so it can never go stale.

**"Powered by Netlify" badge.** Netlify enables this badge by default on Free-plan
projects created on or after 19 August 2026, injecting it from their edge servers.
Turn it off permanently in the dashboard: **Project configuration → General →
Powered by Netlify badge → off** (takes effect on the next request, no redeploy).
As a second layer, the CSP above also stops the injected inline script from running —
[documented behaviour](https://docs.netlify.com/manage/projects/powered-by-netlify-badge/),
not a workaround.

If you ever need to relax the policy, edit the directive list in
`scripts/generate-headers.mjs`; new third-party origins must be added to
`connect-src` / `img-src` explicitly.

## Content honesty

Per the brand brief: no invented achievements, stats, or clients. Missing data renders as clean placeholders driven by the data model, ready to be filled with real information.

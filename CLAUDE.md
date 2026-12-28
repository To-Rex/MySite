# TorexSite

Personal brand site of Dilshodjon Haydarov (To-Rex), live at https://torexdev.uz on Netlify (repo `To-Rex/MySite`).
React 19 · Vite 7 · TypeScript strict · Tailwind 4 · three.js / R3F / drei · motion · lenis.
Everything 3D is procedural, and so is all the sound, with a few exceptions: the long walk's cars are CC BY models
other people made, or are made here from CC0 and CC BY photographs (`tools/car-models/photo/`). Both are prepared to
one contract into `public/models/cars/` and credited in `src/content/carModels.ts` (README → The long walk → The traffic); and the portrait at `/men` is made
from photographs of its subject (`tools/portrait/`, `src/assets/men/`), in clothes made from CC0 and CC BY models (`tools/portrait/wear/`) and with arms from a CC0 sculpt (`tools/portrait/arms/`), credited in `public/men-licence.txt`. Its dances are CC BY recordings of motion, and two of them go to CC BY recordings of music (`tools/portrait/dance/`, `src/assets/men/dance/`). It talks,
in a CC BY voice that a server of its own makes (`server/voice/`, credited in the same file). **Those photographs are private: never commit them,
nor send them anywhere.** The only other pictures are of the walk and the portrait themselves, shown
until their scenes are ready (`src/assets/walk/`, `src/assets/men/still-*`) and on `/men`'s buttons (`src/assets/men/choice/`), all remade with `npm run stills`. There are no other model, texture or audio files, and `tests/unit/architecture.test.ts` counts the audio.

## Commands

```bash
npm run dev        # dev server
npm run typecheck  # tsc -b --noEmit (app, tool configs and tests)
npm run lint       # eslint
npm test           # unit tests, ~4 s — source only
npm run build      # tsc + vite build + dist/_headers (CSP) + robots/sitemap rewrite
npm run test:dist  # tests on dist/ — needs the build
npm run test:e2e   # Playwright against dist/ with production headers, desktop + phone (~1 min)
npm run shots      # screenshots of every section into test-results/shots/ (not a test)
npm run stills     # retakes the walk's and /men's stand-in pictures, and those on /men's buttons, from dist/ (`-- walk`, `men` or `choices` for one); after their look changes
npm run verify     # all of the above in order; what CI runs
```

A change is done when `npm run verify` passes **and the build output has no warnings**. For a
small change, `typecheck && lint && test` is the fast loop; run the rest before calling it done.
After a visual change, run `npm run shots` and look at the pictures — it shims the device tier,
so they show what a desktop visitor sees (rule 11).

Tests live in `tests/unit`, `tests/dist`, `tests/e2e`. The load-bearing rules below are enforced
by `tests/unit/architecture.test.ts`; if one fails, fix the code, not the test. README → Testing.

## Find things without reading everything

- `graphify-out/GRAPH_REPORT.md` is the module map. For structure questions use the graph before
  opening files: `graphify query "<question>"`, `graphify explain "<symbol>"`,
  `graphify affected "<symbol>"`. Each costs ~1.5k tokens.
- After changing code run `graphify update .` (local AST, no LLM, a few seconds). The folder is
  gitignored; if it is missing the same command rebuilds it.
- `README.md` is 700 lines of design rationale for the 3D work. Do not read it whole. Read the
  section for what you are about to touch:

| Touching | README section |
| --- | --- |
| `creatures.ts`, `sdf.ts`, `skinMaterial.tsx`, `creatureRig.ts`, `HeroScene.tsx`, `meshCache.ts` | The hero creatures |
| `Companion.tsx`, `CompanionTurtle.tsx`, `useCreature.ts` | The scroll companion |
| `Spectacle.tsx`, `stage.ts`, `mascots.ts`, `lib/spectacle.ts` | The hero's easter egg |
| `Cameo.tsx`, `useCameoDirector.ts` | Cameos |
| `ReadingTrail.tsx`, `ScrollSky.tsx`, `Marquee.tsx`, `ProjectGallery.tsx`, `lib/scroll.ts`, `universeFlight.ts` | Scroll |
| `Evolution.tsx`, `EvolutionScene.tsx`, `evo*.ts`, `leanShadow.ts`, `lib/evolution.ts`, `carModels.ts`, `public/models/` | The long walk (cars: The traffic) |
| `Valley.tsx`, `ValleyScene.tsx`, `valley*.ts(x)`, `lib/valley.ts`, `glowPass.ts` | The extinction cinematic (The cast, The crater, The fire, The meadow, The ranges, What it costs, Quality, Sound) |
| `404.html`, `NotFound*.tsx`, `notFound*.ts`, `lib/notFound.ts` | The 404 page |
| `src/features/sound/*` | The 404 page → Sound · The extinction cinematic → Sound |
| `men.html`, `Men*.tsx`, `three/men*.ts`, `lib/men.ts`, `lib/menFiles.ts`, `src/assets/men/`, `tools/portrait/` | The /men page |
| `MenTalk.tsx`, `lib/voice.ts`, `lib/lips.ts`, `lib/mien.ts`, `lib/throat.ts`, `lib/listening.ts`, `lib/microphone.ts`, `tools/lips/`, `server/voice/` (its sound: `speech.py`) | The /men page (Talking) · `server/voice/README.md` |
| any `<Canvas>` | Canvases and the pointer · Parked canvases and the clock |
| layout, breakpoints | Responsive |
| `useRestingAnimations.ts`, `useDeviceTier.ts`, looping CSS animations | Performance |
| `MenMoves.tsx`, `lib/acts.ts`, `three/men{Acts,Dances,Hands,Legs,Orders,Poses,Posture,Props,Reach,Room,Stance}.ts`, `sound/{today,drummer}.ts`, `tools/portrait/dance/` | The /men page (Moving) |
| `MenSave.tsx`, `lib/look.ts`, `netlify/edge-functions/men.ts`, `/look` in `server/voice/` | The /men page (As it is kept) |
| `scripts/`, `netlify.toml`, `site.ts` | Deployment |
| `index.html` head, `Seo.tsx` | Deployment → Link previews |
| `src/i18n/*`, `newLatin.ts`, locale files | Languages |
| `ProjectDialog.tsx`, `MobileMenu.tsx`, `useFocusTrap.ts` | Overlays and the keyboard |
| `tests/`, CI | Testing |

## Layout

```
src/app          shell, provider order, section order (NotFoundApp is the shell of 404.html, MenApp of men.html)
src/config       site identity (site.ts), section ids / nav
src/content      language-neutral data: projects, technologies, socials
src/i18n         Dictionary type; oz (default, derived from uz by newLatin.ts) / uz / en / de / ru
src/sections     one file per page section
src/components   ui, layout, cursor, loader, seo, three (all 3D)
src/lib          module stores (pointer, spectacle, valley), helpers
netlify          the edge function that has /men open with the look its owner keeps
server/voice     what /men hears, thinks and says, and the look its owner keeps: Python, GPL, deployed by itself; `facts.txt`, `looks.json` and `body.json` are snapshots of the uz texts and of what each act does (`npx vitest run voiceFacts voiceLooks voiceBody -u`)
scripts          post-build: CSP headers, robots/sitemap, site URL resolution
```

## Rules that are load-bearing

Each of these was a debugging round the first time. The README section explains why.

1. **Gates stay three-free.** `Companion.tsx`, `Valley.tsx`, `Evolution.tsx`, `src/lib/*`, the sections and the
   app shell must not import `three` or `@react-three/*` at runtime (`import type` is fine).
   3D enters only through `lazy()` / dynamic `import()`. One static import moved the entry
   bundle from 136 kB to 372 kB.
2. **`sdf.ts`, `creatures.ts`, `mascots.ts`, `evoFigures.ts`, `evoCoat.ts`, `meshCache.ts` stay three-free** so the
   meshing worker does not bundle a second copy of three; and `menBarber.ts`, `menHair.ts`, `menBeard.ts`, `menComb.ts`, `menMath.ts` for the worker that does `/men`'s hair.
3. **Never pose from `state.clock`.** Canvases are parked with `frameloop="never"` and R3F
   resets or corrupts that clock. Accumulate clamped frame deltas (cap 0.25 s). The valley
   timeline is the one deliberate exception: it runs on a wall clock.
4. **Guard every value that feeds a transform with `finite()`.** One NaN makes three draw
   nothing, silently.
5. **Full-bleed canvases need `style={{ pointerEvents: 'none' }}` on the `<Canvas>` itself**;
   the wrapper's class is not enough. The universe canvas is the exception, its meshes take clicks, and so is `/men`'s, which is turned by hand.
6. **Creature geometry is cached per (kind, detail) and shared.** Take detail from
   `DETAIL_BY_TIER` in `creatureRig.ts`, and never dispose that geometry.
7. **Every UI string goes in the four written locale files** (`uz`, `en`, `de`, `ru`). The
   `Dictionary` type makes a missing key a compile error; keep it that way. `oz` (Uzbek in the
   new Latin alphabet) is derived from `uz` by `src/i18n/newLatin.ts`: never edit it by hand, and
   put a foreign word that must keep its spelling in `LOANWORDS` there.
8. **Content honesty.** No invented achievements, stats, clients or project details. Missing
   data stays empty and the UI shows its placeholder.
9. **CSS: write `backdrop-filter` unprefixed only.** Lightning CSS adds `-webkit-` itself, and a
   hand-written prefixed copy after it makes it drop the unprefixed one, which is the only one
   Chrome and Firefox read.
10. **New remote origins must be added to the CSP** in `scripts/generate-headers.mjs`
    (`connect-src` / `img-src`), or they are blocked in production only.
11. **Headless browsers are classified `low` tier** (coarse pointer, four cores), so bump mapping
    and shadows are off in them. Shim `matchMedia` and `hardwareConcurrency` before judging 3D
    visuals from a screenshot — `npm run shots` already does.
12. **`index.html`'s head and `<Seo>` must say the same thing.** Crawlers read only the static
    one. Change a tag in either and change the other; `tests/unit/seo.test.tsx` requires them equal.
13. **Anything that covers the page uses `useFocusTrap`**, with every element that must stay
    usable passed as a root. Never `inert` by hand.
14. **`404.html` and `men.html` are Vite entries of their own, not routes.** Their inline pre-paint script must stay
    byte-identical to `index.html`'s: one header, one hash, and `tests/unit/seo.test.tsx` requires
    it. Everything in them is asked for by absolute path, because the 404 page is served at any depth.
    Nothing may link to `/men`, and it stays out of the sitemap: it is reached by typing the address.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

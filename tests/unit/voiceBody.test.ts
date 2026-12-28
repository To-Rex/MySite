import * as THREE from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { bodyOf, createActs } from '@/components/three/menActs'
import { ACTS, FACINGS, PARTS, POSTURES, doingNow, onAsked, type Act } from '@/lib/acts'

/** One lot of orders after another, and how the person of /men is when it has done them. */
const LOTS: readonly (readonly (readonly Act[])[])[] = [
  [['shutright']],
  [['eyes'], ['openright']],
  [['shutright'], ['shutleft'], ['openleft']],
  [['eyes'], ['shutright'], ['open']],
  [['righthand_rightear', 'lefthand_leftear']],
  [['righthand_nose'], ['left']],
  [['right'], ['righthand_fist'], ['lowerright']],
  [['righthand_nose'], ['righthand_two']],
  [['righthand_fist'], ['right'], ['righthand_leftear'], ['right']],
  [['hide'], ['righthand_fist']],
  [['hands'], ['righthand_nose'], ['lower']],
  [['cross'], ['left']],
  [['wide'], ['leftward', 'shutleft', 'tongue', 'leg'], ['calm', 'legdown']],
  [['gazeleft', 'rightward', 'browleft'], ['straight']],
  [['lie', 'eyes'], ['sit']],
  [['lie', 'shutleft'], ['jump']],
  [['kneel', 'righthand_chin'], ['faceleft']],
  [['faceleft'], ['faceback'], ['faceback'], ['faceright'], ['faceback']],
  [['faceright', 'up'], ['front']],
  [['sit', 'righthand_leftknee']],
  [['faceleft', 'sit', 'hands', 'shutright'], ['rest']],
  [['kickleft'], ['righthand_rightfoot', 'lefthand_leftfoot'], ['astride']],
  [['leanleft', 'tiltright'], ['leanright', 'stepleft'], ['floor']],
]

afterEach(() => {
  onAsked(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/**
 * What the voice of /men knows of its body (server/voice/body.py): which part of it each order takes, and what comes of
 * some of them, done here by the page itself. Written with `npx vitest run voiceBody -u`.
 */
it('has told the voice what each order does to its body', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('removeEventListener', () => {})
  const cases = LOTS.map((lots) => {
    const acts = createActs(new THREE.Scene(), new THREE.Group())
    onAsked((next) => acts.ask(next))
    for (const lot of lots) {
      acts.ask(lot)
      // Until it is at nothing any more, and before it lets go by itself.
      for (let t = 0; t < 8 && (t < 0.5 || doingNow().act); t += 1 / 30) acts.live(1 / 30)
    }
    const { stands, faces, holds } = doingNow()
    onAsked(null)
    return [lots, { stands, faces, holds }]
  })
  const acts = Object.fromEntries(ACTS.map((act) => [act, bodyOf(act)]))
  const lines = (all: object) => Object.entries(all).map(([name, it]) => ` ${JSON.stringify(name)}: ${JSON.stringify(it)}`).join(',\n')
  const text = `{\n"parts": ${JSON.stringify(PARTS)},\n"stands": ${JSON.stringify(POSTURES)},\n"faces": ${JSON.stringify(FACINGS)},\n"acts": {\n${lines(acts)}\n},\n"cases": [\n${cases.map((one) => ` ${JSON.stringify(one)}`).join(',\n')}\n]\n}\n`
  expect(JSON.parse(text).acts.shutright).toEqual({ keeps: ['rightlid'] })
  await expect(text).toMatchFileSnapshot('../../server/voice/body.json')
})

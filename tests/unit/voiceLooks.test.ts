import { expect, it } from 'vitest'
import { uz } from '@/i18n/locales/uz'
import { CHOICES, type Choosable, type MenChoice } from '@/lib/men'

/** What each of the clothes is, as somebody would say it who has it on: from the pictures of it, until it is dyed. */
const WEARS: Record<MenChoice['clothes'], string> = {
  jumper: "yoqasi baland qora sviter, to'q rangli jinsi, qora tufli",
  tshirt: "oq futbolka, ko'k jinsi, ko'k krossovka",
  polo: "to'q ko'k polo, qora shim, qora tufli",
  shirt: "ko'k ko'ylak, kulrang jinsi, jigarrang tufli",
  stripe: "to'q qizil yo'l-yo'l ko'ylak, ko'k jinsi, qora tufli",
  hoodie: "kulrang xudi, to'q rangli jinsi, ko'k krossovka",
  rib: "qizil sviter, kulrang jinsi, jigarrang tufli",
  cable: "to'q qizil o'rama sviter, qora shim, qora tufli",
  jacket: "to'q yashil kurtka, ichidan yo'l-yo'l ko'ylak, ko'k jinsi",
  puffer: "ko'k puxovik, to'q rangli jinsi, ko'k krossovka",
  coat: "tuya junidek sariq uzun palto, ichidan qizil sviter, qora shim",
  suit: "to'q kulrang kostyum-shim, oq ko'ylak, galstuk",
  double: "ikki bortli ko'k yo'l-yo'l kostyum, oq ko'ylak, qizil galstuk",
  dinner: 'qora smoking, oq ko\'ylak, kapalak galstuk',
  chapan: "yashil-qizil yo'l-yo'l chopon, belida qizil belbog', ichidan oq ko'ylak, oyog'ida qora etik",
  sport: "to'q kulrang sport kiyimi, krossovka",
  overalls: "havorang kombinezon, ichidan oq futbolka, ko'k krossovka",
  coverall: "to'q ko'k ish kombinezoni, qora botinka",
}

/**
 * What the portrait of /men knows of how it is seen just now (server/voice): the page sends only which button was
 * pressed, and the words for that are here. Written with `npx vitest run voiceLooks -u`.
 */
it('has told the voice what everything that can be chosen looks like', async () => {
  const plain = (text: string) => text.replace(/\u00AD/g, '').replace(/[‘’]/g, "'")
  const kinds = (Object.keys(CHOICES) as Choosable[]).map((kind) => {
    const { name, of } = uz.men.choose[kind] as { name: string; of: Record<string, string> }
    return [kind, { name: plain(name), of: kind === 'clothes' ? WEARS : Object.fromEntries(Object.entries(of).map(([it, says]) => [it, plain(says)])) }]
  })
  await expect(`${JSON.stringify(Object.fromEntries(kinds), null, 1)}\n`).toMatchFileSnapshot('../../server/voice/looks.json')
})

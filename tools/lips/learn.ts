/**
 * Learns how the voice of server/voice makes each sound, for src/lib/lips.ts, from sentences that it has said:
 *   node tools/lips/learn.ts <corpus.json> <corpus.pcm>
 * The first is [{ text, at, count }], where in the second (16 bits, 24 kHz) each is, in samples. Nobody marks which
 * sound is where: the sentences are first cut into equal parts, and then, over and over, laid along what was learnt.
 */
import { readFileSync } from 'node:fs'
import { Hearing, Lips, SOUNDS, WIDTH, soundsOf, type Ear, type Sound } from '../../src/lib/lips.ts'

const [table, sound] = process.argv.slice(2) as [string, string]
const file = readFileSync(sound)
const all = new Int16Array(file.buffer, file.byteOffset, file.length / 2)
const said = (JSON.parse(readFileSync(table, 'utf8')) as { text: string; at: number; count: number }[]).map(({ text, at, count }) => ({ text, pcm: Float32Array.from(all.subarray(at, at + count), (v) => v / 32768) }))

function learn(paths: { path: Sound[]; rows: Float32Array[] }[]): Ear {
  const seen = Object.fromEntries(SOUNDS.map((name) => [name, { rows: [] as Float32Array[], runs: 0 }])) as Record<Sound, { rows: Float32Array[]; runs: number }>
  for (const { path, rows } of paths) {
    path.forEach((name, t) => {
      seen[name].rows.push(rows[t]!)
      if (path[t - 1] !== name) seen[name].runs++
    })
  }
  return Object.fromEntries(
    SOUNDS.map((name) => {
      const { rows, runs } = seen[name]
      const is = Array.from({ length: WIDTH }, (_, i) => rows.reduce((sum, row) => sum + row[i]!, 0) / rows.length)
      const give = is.map((mean, i) => Math.max(2.5, Math.sqrt(rows.reduce((sum, row) => sum + (row[i]! - mean) ** 2, 0) / rows.length)))
      return [name, { is: is.map((v) => +v.toFixed(1)), give: give.map((v) => +v.toFixed(1)), long: +(rows.length / runs).toFixed(1) }]
    }),
  ) as Ear
}

let ear = learn(
  said.map(({ text, pcm }) => {
    const rows = new Hearing().hear(pcm)
    const sounds = soundsOf(text).filter(({ may }) => !may)
    // The quiet at both ends is the rest there.
    const loud = rows.map((row) => row[0]! > -38)
    const [from, to] = [loud.indexOf(true), loud.lastIndexOf(true) + 1]
    // A laugh is as long as a word or two.
    const parts = sounds.slice(1, -1).flatMap(({ sound }) => Array<Sound>(sound === 'laugh' ? 12 : 1).fill(sound))
    const path = rows.map((_, t): Sound => (t < from || t >= to ? 'rest' : parts[Math.floor(((t - from) / (to - from)) * parts.length)]!))
    return { path, rows }
  }),
)
for (let round = 0; round < 25; round++) {
  const next = learn(
    said.map(({ text, pcm }) => {
      const lips = new Lips(text, ear)
      lips.push(pcm, true)
      return lips
    }),
  )
  const same = JSON.stringify(next) === JSON.stringify(ear)
  ear = next
  if (same) break
}
for (const name of SOUNDS) console.log(`  ${name}: { is: [${ear[name].is.join(', ')}], give: [${ear[name].give.join(', ')}], long: ${ear[name].long} },`)

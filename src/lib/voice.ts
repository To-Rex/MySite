import { useSyncExternalStore } from 'react'
import { site } from '@/config/site'
import { askFor, doingNow, isAct, isDance, onDoing, type Act, type Dance } from '@/lib/acts'
import { Lips, RATE, type Feeling, type Mouth } from '@/lib/lips'
import { Listening } from '@/lib/listening'
import { menChoice, type MenChoice } from '@/lib/men'
import { LOUDNESS, throatOf, type Loud, type Throat } from '@/lib/throat'
import micUrl from '@/lib/microphone?worker&url'

/**
 * Talking with the portrait at `/men` (README → The /men page → Talking): one press begins it, and from then on it is
 * listened to until the next. What was said goes to the server in `server/voice` when the visitor falls silent, and the
 * answer is played as it comes; whoever speaks into it has the word at once. Free of three.js: the page has the
 * button, and the scene asks `saidNow` what the face does.
 */

export type VoiceState = 'off' | 'calling' | 'listening' | 'thinking' | 'speaking'
/** Why it did not come to a conversation, or no longer is one. */
export type Trouble = 'denied' | 'deaf' | 'away' | 'busy' | 'long'
export interface Talk {
  state: VoiceState
  trouble: Trouble | null
  /** What was made out of the visitor's last words, and what is being said to them. */
  heard: string
  said: string
}

const NOTHING: Talk = { state: 'off', trouble: null, heard: '', said: '' }
let talk = NOTHING
const listeners = new Set<() => void>()
function tell(change: Partial<Talk>) {
  talk = { ...talk, ...change }
  listeners.forEach((listener) => listener())
}
export const voiceNow = () => talk
export function onVoice(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useVoice = () => useSyncExternalStore(onVoice, voiceNow)

/** Nobody has said a word for so long, in ms: they have gone, and a microphone is not left open for nobody. */
const GONE = 120_000
/** After so long a silence, in ms, the portrait goes on by itself: a first time, and once more before it waits. */
const SILENCE = [15_000, 30_000]
/** What the server is told of the conversation so far: an hour of it. */
const TURNS = 120

/** `key` is on what the visitor said to have it obey, or to have it be as before: the server knows the words. */
type Turn = { who: 'user' | 'assistant'; text: string; key?: true }
/** How it is said, as the voice calls it. */
export type Mood = 'warm' | 'cheerful' | 'joking' | 'serious' | 'irritated' | 'empathetic'
/** `marked` is what is said with [laugh] and [sigh] where they are, `loud` whether it is whispered or shouted, and `do` what is done with it. */
type Line = { heard?: string; key?: boolean; say?: string; mood?: Mood; marked?: string; loud?: string; do?: string | string[]; pcm?: string; end?: true }
/** A sentence, and where on the clock each piece of its sound is. */
interface Sentence {
  text: string
  mood: Mood
  loud: Loud | null
  does: Act[]
  lips: Lips
  throat: Throat | null
  pieces: { at: number; from: number; long: number }[]
  told: boolean
}

/** The longest its first word is kept back for the face to say it with, in ms after the button was pressed. */
const FACELESS = 8000

let now: Conversation | null = null
/** Gets the face ready to talk, where there is one that moves. */
let ready: (() => Promise<unknown>) | null = null
export const readyToTalk = (get: typeof ready) => {
  ready = get
}
/** What was said until now, for as long as the page is open: whoever ends it and begins again goes on with it. */
let before: Turn[] = []

class Conversation {
  private context = new AudioContext({ latencyHint: 'interactive' })
  private out = this.context.createGain()
  private stream: MediaStream | null = null
  private listening = new Listening(this.context.sampleRate)
  private asked: AbortController | null = null
  /** What the server was asked last, for as long as nothing has been answered: whoever speaks on was not done. */
  private pending: { sound: Float32Array; past: Turn[] } | null = null
  private past = before
  /** How often it has gone on by itself since the visitor last said something, and whether it was cut short by what is heard now. */
  private alone = 0
  private cut = false
  private sentences: Sentence[] = []
  private playing = new Set<AudioBufferSourceNode>()
  private next = 0
  /** How much is kept in hand, in seconds: twice as much each time it was not enough. */
  private hand = 0.18
  /** The last samples that were played, for the next piece to go on from. */
  private tail: [number, number, number] = [0, 0, 0]
  private spoke = performance.now()
  private timer = 0
  private lock: WakeLockSentinel | null = null
  private over = false
  /** What it is dancing, and what it will when it has said what it has to. */
  private dances: Dance | null = null
  private then: Dance | null = null
  /** How it looked when it was last spoken to: whoever has their hat taken off notices. */
  private looked: MenChoice = menChoice()
  private deaf = onDoing(() => this.danced())

  async begin() {
    // On an iPhone, sound that is played while a microphone is open is as quiet as a call otherwise.
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'play-and-record'
    this.out.connect(this.context.destination)
    const resumed = this.context.resume()
    const face = ready && Promise.race([ready().catch(() => {}), new Promise((done) => setTimeout(done, FACELESS))])
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
    } catch (error) {
      return this.end((error as Error).name === 'NotAllowedError' ? 'denied' : 'deaf')
    }
    if (this.over) return this.hush()
    try {
      await Promise.all([resumed, this.context.audioWorklet.addModule(micUrl), face])
    } catch {
      return this.end('deaf')
    }
    if (this.over) return this.hush()
    const microphone = new AudioWorkletNode(this.context, 'microphone', { numberOfInputs: 1, numberOfOutputs: 0 })
    microphone.port.onmessage = ({ data }: MessageEvent<Float32Array>) => this.hear(data)
    this.context.createMediaStreamSource(this.stream).connect(microphone)
    // Unplugged, or taken back in the browser's own bar.
    for (const track of this.stream.getTracks()) track.onended = () => this.end('deaf')
    this.lock = await navigator.wakeLock?.request('screen').catch(() => null)
    if (this.over) return this.hush()
    this.timer = window.setInterval(() => this.tick(), 100)
    document.addEventListener('visibilitychange', this.left)
    void this.ask(this.past.length ? 'again' : 'hello')
  }

  /** How far the sound is that is heard now, on the clock it is played by. */
  private heardAt = () => this.context.currentTime - (this.context.outputLatency || this.context.baseLatency || 0)

  private find(at: number) {
    for (const sentence of this.sentences) {
      const piece = sentence.pieces.find((piece) => at >= piece.at && at < piece.at + piece.long)
      if (piece) return { sentence, seconds: piece.from + at - piece.at }
    }
    return null
  }

  said(): Said | null {
    // Lips are ahead of the sound they make.
    const found = this.find(this.heardAt() + 0.03)
    if (!found) return null
    const { sentence, seconds } = found
    return { mouth: sentence.lips.at(seconds), loud: sentence.lips.loudness(seconds), ...sentence.lips.feeling(seconds), text: sentence.text, mood: sentence.mood, voice: sentence.loud, does: sentence.does.length > 0, asks: sentence.text.includes('?') }
  }

  hears = () => this.listening.speaking

  private hear(sound: Float32Array) {
    // Nobody is understood over a drum.
    if (this.over || this.dances) return
    // Of what is heard now, and not of what is on its way to the loudspeaker: a wireless one is a third of a second behind, and it took its own voice for the visitor's.
    const found = this.find(this.heardAt())
    const event = this.listening.hear(sound, found ? found.sentence.lips.loudness(found.seconds) * (found.sentence.loud ? LOUDNESS[found.sentence.loud] : 1) : 0)
    if (!event) return
    this.spoke = performance.now()
    if (event === 'begun') {
      this.cut = talk.state === 'speaking'
      if (this.pending) {
        this.listening.giveBack(this.pending.sound)
        this.past = this.pending.past
      }
      this.quieten()
      tell({ state: 'listening' })
    } else void this.ask(this.listening.take())
  }

  /** A dance has begun, whoever asked for it, or is over: then it has something to say about it, out of breath. */
  private danced() {
    const { act } = doingNow()
    const [was, dances] = [this.dances, isDance(act) ? act : null]
    if (was === dances || this.over) return
    this.dances = dances
    if (dances) {
      this.quieten()
      this.listening = new Listening(this.context.sampleRate)
      tell({ state: 'listening', said: '' })
    } else if (was) {
      this.alone = 0
      void this.ask('silent', was)
    }
  }

  /** Stops what is said and asked. */
  private quieten() {
    this.asked?.abort()
    this.asked = this.pending = this.then = null
    const { currentTime } = this.context
    this.out.gain.setTargetAtTime(0, currentTime, 0.02)
    const [out, playing] = [this.out, this.playing]
    setTimeout(() => {
      playing.forEach((source) => source.stop())
      out.disconnect()
    }, 150)
    this.out = this.context.createGain()
    this.out.connect(this.context.destination)
    this.playing = new Set()
    this.sentences = []
    this.next = 0
  }

  /** Asks for the answer to what was said, or for what is said without having heard anything: a greeting, or whatever comes to its mind. */
  private async ask(what: Float32Array<ArrayBuffer> | 'hello' | 'again' | 'silent', danced?: Dance) {
    this.asked?.abort()
    const asked = (this.asked = new AbortController())
    const { past } = this
    const sound = typeof what === 'string' ? null : what
    this.pending = sound && { sound, past }
    if (sound) tell({ state: 'thinking' })
    try {
      const { able: moves, act: doing, stands, faces, holds } = doingNow()
      // Said once it obeys, said again it does as it likes.
      const obeys = past.filter(({ key }) => key).length % 2 === 1
      const body = JSON.stringify({ ...(typeof what === 'string' ? { [what]: true } : { pcm: await packed(what, this.context.sampleRate) }), past: past.slice(-TURNS).map(({ who, text }) => ({ who, text })), obeys, moves, doing, stands, faces, holds, danced, looks: menChoice(), was: this.looked })
      this.looked = menChoice()
      const post = () => fetch(`${site.voice}/talk`, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: asked.signal })
      // That a connection has gone stale, or the network has changed, shows when it is used: the second try gets a new one.
      const response = await post().catch(post)
      if (!response.ok || !response.body) return this.end(response.status === 503 ? 'busy' : 'away')
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let rest = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (asked.signal.aborted) return
        if (done) break
        const lines = (rest + value).split('\n')
        rest = lines.pop()!
        for (const line of lines) this.take(JSON.parse(line) as Line)
      }
      this.finish()
      if (this.asked === asked) this.asked = null
      // It was a cough, or a door, that it stopped for.
      if (sound && this.past === past && this.cut) this.goOn()
    } catch {
      // Hung up on, or cut off. What has come of an answer is still said; without one there is nothing to go on with.
      if (!asked.signal.aborted && !this.sentences.length) this.end('away')
    }
  }

  private goOn() {
    this.cut = false
    if (this.alone++ < SILENCE.length) void this.ask('silent')
  }

  /** Of the last sentence there is all there will be. */
  private finish() {
    const last = this.sentences.at(-1)
    if (!last) return
    last.lips.push(new Float32Array(), true)
    if (last.throat) this.sounds(last, last.throat.push(new Float32Array(), true))
    last.throat = null
  }

  private take({ heard, key, say, mood = 'warm', marked, loud, do: does, pcm }: Line) {
    if (heard) {
      this.alone = 0
      this.past = [...this.past, { who: 'user', text: heard, ...(key && { key }) }]
      tell({ heard, said: '' })
    }
    const all = [does ?? []].flat().filter(isAct)
    const acts = all.filter((act) => !isDance(act))
    this.then = all.find(isDance) ?? this.then
    if (say) {
      this.finish()
      const how = loud === 'whisper' || loud === 'shout' ? loud : null
      this.sentences.push({ text: say, mood, loud: how, does: acts, lips: new Lips(marked ?? say), throat: how && throatOf(how), pieces: [], told: false })
    } else if (acts.length) {
      // Written after the last word: it goes with that.
      const last = this.sentences.at(-1)
      if (last && !last.told) last.does.push(...acts)
      else askFor(...acts)
    }
    if (pcm) this.play(pcm)
  }

  private play(pcm: string) {
    const bytes = Uint8Array.from(atob(pcm), (c) => c.charCodeAt(0))
    const sound = Float32Array.from(new Int16Array(bytes.buffer), (v) => v / 32768)
    const sentence = this.sentences.at(-1)
    if (!sentence || !sound.length) return
    sentence.lips.push(sound)
    this.sounds(sentence, sentence.throat ? sentence.throat.push(sound) : sound)
  }

  private sounds(sentence: Sentence, sound: Float32Array) {
    if (!sound.length) return
    // The browser would draw each piece out by itself, and it would click where they meet.
    const { sampleRate, currentTime } = this.context
    const { samples, tail } = drawnOut(sound, this.tail, RATE / sampleRate)
    this.tail = tail
    const buffer = this.context.createBuffer(1, samples.length, sampleRate)
    buffer.copyToChannel(samples, 0)
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.connect(this.out)
    // A little in hand, so that one piece that is late is not heard.
    if (this.next < currentTime + 0.02) {
      if (sentence.pieces.length) this.hand = Math.min(1.5, this.hand * 2)
      this.next = Math.ceil((currentTime + this.hand) * sampleRate) / sampleRate
    }
    source.start(this.next)
    const last = sentence.pieces.at(-1)
    sentence.pieces.push({ at: this.next, from: last ? last.from + last.long : 0, long: buffer.duration })
    this.next += buffer.duration
    this.playing.add(source)
    source.onended = () => void this.playing.delete(source)
  }

  /** What has happened since: a sentence that is heard now was said. */
  private tick() {
    const at = this.heardAt()
    for (const sentence of this.sentences) {
      if (sentence.told || !sentence.pieces.length || sentence.pieces[0]!.at > at) continue
      sentence.told = true
      this.pending = null
      const last = this.past.at(-1)
      this.past = last?.who === 'assistant' ? [...this.past.slice(0, -1), { who: 'assistant', text: `${last.text} ${sentence.text}` }] : [...this.past, { who: 'assistant', text: sentence.text }]
      tell({ state: 'speaking', said: sentence.text })
      if (sentence.does.length) askFor(...sentence.does)
    }
    const speaks = this.asked || this.next > at
    // Nobody dances and talks.
    if (this.then && !speaks) {
      askFor(this.then)
      this.then = null
    }
    const busy = speaks || this.listening.speaking || this.dances
    if (busy) this.spoke = performance.now()
    else if (talk.state !== 'listening') {
      this.pending = null
      this.sentences = []
      tell({ state: 'listening' })
    }
    const silence = performance.now() - this.spoke
    if (silence > GONE) this.end('long')
    else if (silence > (SILENCE[this.alone] ?? Infinity)) this.goOn()
  }

  /** Nobody is listened to by a page they do not see. */
  private left = () => {
    if (document.hidden) this.end(null)
  }

  /** Lets go of everything the browser lent. */
  private hush() {
    this.deaf()
    document.removeEventListener('visibilitychange', this.left)
    this.asked?.abort()
    clearInterval(this.timer)
    this.stream?.getTracks().forEach((track) => track.stop())
    void this.lock?.release().catch(() => {})
    if (this.context.state !== 'closed') void this.context.close()
  }

  end(trouble: Trouble | null) {
    if (this.over) return
    this.over = true
    before = this.past
    this.hush()
    if (now === this) now = null
    tell({ ...NOTHING, trouble })
  }
}

/** What was said, as the server listens to it: 16 000 samples a second of 16 bits, in letters. */
async function packed(sound: Float32Array<ArrayBuffer>, rate: number) {
  const offline = new OfflineAudioContext(1, Math.ceil((sound.length / rate) * 16_000), 16_000)
  const buffer = offline.createBuffer(1, sound.length, rate)
  buffer.copyToChannel(sound, 0)
  const source = offline.createBufferSource()
  source.buffer = buffer
  source.connect(offline.destination)
  source.start()
  const samples = (await offline.startRendering()).getChannelData(0)
  const bytes = new Uint8Array(Int16Array.from(samples, (x) => Math.max(-1, Math.min(1, x)) * 32767).buffer)
  let letters = ''
  for (let i = 0; i < bytes.length; i += 32_768) letters += String.fromCharCode(...bytes.subarray(i, i + 32_768))
  return btoa(letters)
}

/** The same sound with as many samples as the loudspeaker takes, each on a curve through the four about it: `step` is how far apart they are, and `tail` the three before. */
export function drawnOut(sound: Float32Array, tail: [number, number, number], step: number): { samples: Float32Array<ArrayBuffer>; tail: [number, number, number] } {
  const all = [...tail, ...sound]
  const samples = new Float32Array(Math.round(sound.length / step))
  for (let i = 0; i < samples.length; i++) {
    const at = i * step
    const k = Math.min(sound.length - 1, Math.floor(at))
    const f = at - k
    const [a, b, c, d] = [all[k]!, all[k + 1]!, all[k + 2]!, all[k + 3]!]
    samples[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
  }
  return { samples, tail: all.slice(-3) as [number, number, number] }
}

/** Whether there is anything here to talk with: a page that is not safe has no microphone. */
export const canTalk = () => (navigator.mediaDevices as MediaDevices | undefined) !== undefined && 'AudioWorkletNode' in window

export function startTalk() {
  if (now) return
  if (isDance(doingNow().act)) askFor()
  tell({ ...NOTHING, state: 'calling' })
  now = new Conversation()
  void now.begin()
}

export const stopTalk = () => now?.end(null)

/** What is said at this instant: what the mouth does for it, how loud it is, and how it is meant. */
export interface Said extends Feeling {
  mouth: Mouth
  loud: number
  text: string
  mood: Mood
  /** Whether it is whispered or shouted. */
  voice: Loud | null
  /** Whether something is done with it already. */
  does: boolean
  asks: boolean
}
export const saidNow = () => now?.said() ?? null
/** Whether the visitor is speaking. */
export const hearsNow = () => now?.hears() ?? false

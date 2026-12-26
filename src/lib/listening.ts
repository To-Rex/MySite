/**
 * Tells when a visitor begins to speak and when they are done, by how loud it is: nobody presses anything for it
 * (README → The /men page → Talking). Free of the page, so that a test can speak to it. Whether what was heard are
 * words at all is for the server to say, which has a better ear.
 */

/** In seconds. A sound shorter than `SHORTEST` is a click or a cough; `PAUSE` is a breath: whoever only took one goes on, and is asked after again (`giveBack`). */
const SHORTEST = 0.14
const PAUSE = 0.6
/** What is kept from before a voice was made out, for the first sound of a word is often a quiet one. */
const BEFORE = 0.35
export const LONGEST = 45
/** Over the portrait's own voice, what is left of it in the microphone is not the visitor's: it takes more, and longer. */
const OVER = 0.25

/** What is quieter than that is not heard over the room. */
const OWN = 0.003
/** For so long of its first words nobody can break in. */
const LEARNS = 1.2

const level = (sound: Float32Array) => Math.sqrt(sound.reduce((sum, x) => sum + x * x, 0) / sound.length)

export class Listening {
  /** How loud it was of late: at its quietest that is the room, for nobody speaks so long without a breath. */
  private late: number[] = []
  /** How loud the portrait was just now: a room gives it back for a while. */
  private own = 0
  /** How much of what the portrait says comes back into the microphone, at the most. */
  private echo = 0
  /** How long the portrait has spoken. */
  private said = 0
  private kept: Float32Array[] = []
  /** Whether the visitor is speaking now. */
  speaking = false
  private voiced = 0
  private silent = 0
  private length = 0
  private rate: number

  constructor(rate: number) {
    this.rate = rate
  }

  /**
   * The next moment of sound, and how loud the portrait was meanwhile. Says that somebody has begun to speak, or that
   * they are done, and then `take` has it.
   */
  hear(sound: Float32Array, says = 0): 'begun' | 'done' | null {
    const seconds = sound.length / this.rate
    const own = (this.own = Math.max(says, this.own * Math.exp(-seconds / 0.12)))
    const over = own > OWN
    const loud = level(sound)
    this.kept.push(sound)
    this.length += seconds
    if (over) {
      // Learnt at once from its first words, or those would be taken for the visitor's. From then on slowly: it is the visitor who is suddenly loud.
      if (!this.speaking && says > 0.03) {
        const back = loud / own
        const soon = (this.said += seconds) < LEARNS
        this.echo += (back - this.echo) * (back > this.echo ? (soon ? 0.5 : 0.015) : 0.006)
      }
    } else {
      this.late.push(loud)
      if (this.late.length * seconds > 3) this.late.shift()
    }
    const needed = Math.max(0.009, Math.min(...this.late, 0.05) * 3.2) * (this.speaking ? 0.6 : 1) + (over ? this.echo * own * 2.2 : 0)
    if (loud > needed) {
      this.voiced += seconds
      this.silent = 0
    } else {
      this.silent += seconds
      // A voice is not there all the time, not even within a word.
      if (!this.speaking) this.voiced = Math.max(0, this.voiced - seconds * 0.6)
    }
    if (!this.speaking) {
      const wait = over ? OVER : SHORTEST
      if (this.voiced >= wait) {
        this.speaking = true
        return 'begun'
      }
      while (this.kept.length > 1 && this.length - this.kept[0]!.length / this.rate > BEFORE + wait) this.length -= this.kept.shift()!.length / this.rate
      return null
    }
    if (this.silent < PAUSE && this.length < LONGEST) return null
    this.speaking = false
    this.voiced = this.silent = 0
    return 'done'
  }

  /** What was said, and forgets it. */
  take(): Float32Array<ArrayBuffer> {
    const all = new Float32Array(this.kept.reduce((sum, { length }) => sum + length, 0))
    let at = 0
    for (const piece of this.kept) {
      all.set(piece, at)
      at += piece.length
    }
    this.kept = []
    this.length = 0
    return all
  }

  /** What was taken was not all of it: whoever spoke goes on. */
  giveBack(sound: Float32Array) {
    const room = Math.max(0, Math.floor((LONGEST - 2 - this.length) * this.rate))
    const last = sound.subarray(Math.max(0, sound.length - room))
    this.kept.unshift(last)
    this.length += last.length / this.rate
  }
}

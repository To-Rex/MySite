import { groomBeard, type Beard, type Bearded } from './menBeard'
import { Comb, FEEL } from './menComb'
import { facing, groom, lit, locked, overlaid, shade, type Cut, type Head, type Styled } from './menHair'
import { Round, Shoulders, type Covered } from './menMath'

/** The head as it is in the file, in centimetres: its skin, and the hair as it was measured. */
export interface Skin {
  rest: Float32Array
  index: Uint16Array
  own: Float32Array
}

/**
 * Whoever does the hair of `/men`, and the beard: everything about them that is
 * arithmetic. That is a few tenths of a second for a head of long hair, so he
 * works in a worker (menGroom.worker.ts), and the person he does it to goes on
 * breathing. Free of three.js for that.
 */
export class Barber {
  private head: Head

  constructor({ rest, index, own }: Skin) {
    const roots = own.filter((_, i) => i % 9 < 3)
    const skull = new Round(rest, roots)
    this.head = { rest, index, own, skull, normals: facing(rest, index), grown: shade(own, rest, skull), shoulders: null }
  }

  /** What he sees first: how far out the skull is each way, and how far the hair in the photographs covers the skin. */
  looks = () => ({ far: this.head.skull.far.slice(), over: overlaid(this.head.grown, this.head.rest, this.head.index) })

  /** Lays a cloth about the shoulders: what is worn there, for long hair to lie on. */
  cover = (cloth: Float32Array) => {
    this.head.shoulders = new Shoulders(cloth)
    this.head.body = null
  }

  /** Cut that way; and if it is given what hands had done to hair of that cut (`Comb.kept`), combed as they left it. */
  hair = (name: Cut, share: number, kept?: Uint8Array | null): Styled => {
    const styled = groom(name, this.head, share)
    const { at, knots } = styled.groom
    if (!kept || name === 'bald') return styled
    const comb = new Comb({ at, knots }, locked(name, at, knots), FEEL[name], this.head.skull, this.head.shoulders)
    if (!comb.again(kept)) return styled
    // To where it falls, at once: `at` is what is seen of it.
    comb.settle(9, () => {}, Infinity)
    // The portrait's own is as dark wherever a hand has put it: it lies close to the head.
    return { ...styled, groom: { ...styled.groom, ...this.lit(at, knots), from: comb.combed } }
  }

  /** For a hand in the hair: which lock each strand is in. */
  locks = (at: Float32Array, knots: number, name: Cut): Int32Array => locked(name, at, knots)

  /** How hidden each point of it is, now that a hand has been there. */
  lit = (at: Float32Array<ArrayBuffer>, knots: number) => (this.head.lit?.much.length === at.length / 3 / knots ? lit(at, knots, this.head.lit, this.head) : null)

  beard = (name: Beard, share: number, masked: Covered | null, hair: Cut): Bearded => groomBeard(name, this.head, share, masked, hair)
}

/** What he can be asked for, and what he is given for it. */
export type Trade = Pick<Barber, 'looks' | 'cover' | 'hair' | 'locks' | 'lit' | 'beard'>
export type Asked = { id: number } & ({ skin: Skin } | { [K in keyof Trade]: { call: K; given: Parameters<Trade[K]> } }[keyof Trade])
export type Answered = { id: number; made?: unknown; error?: string }

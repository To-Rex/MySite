import * as THREE from 'three'
import { CLOTHS, menChoice, onMenChoice, setMenWaiting, type MenChoice } from '@/lib/men'
import { gpuClass } from '@/hooks/useDeviceTier'
import { menWearFile } from '@/lib/menFiles'
import { cloth, type Stuff } from './menCloth'
import { COLLAR, CUFF, DYED, directions, padded, paint, skinMaterial, unpack, wool, type Figure, type Tables } from './menFigure'
import type { Vec } from './menMath'
import { armOf, slopeOf } from './menArms'
import { bareArms } from './menHands'
import { alive, armShade } from './menMove'

/**
 * What the person of `/men` has on, from the collar to the shoes, with what an
 * open collar shows; and the arms, which are the same under all of it. Each
 * outfit is a file of its own, asked for when it is wanted, and cut and hung by
 * `tools/portrait/wear/`; so are the arms, by `tools/portrait/arms/`.
 */

interface Piece extends Stuff {
  name: 'cloth' | 'wool' | 'skin'
  map?: string
  normal?: string
}

type Table = `${number}${'Position' | 'Normal' | 'Uv' | 'Open' | 'Arm' | 'Away' | 'Index'}`

export interface WearFile extends Tables<Table> {
  low: Vec
  span: number
  parts: Piece[]
  /** Where its sleeves end (`CUFF` in menFigure.ts). The arms have none. */
  cuff?: Vec
}

/** The two that stand close round the neck. */
const COLLARED: readonly MenChoice['clothes'][] = ['jumper', 'suit']

/** Open so far that a chain is worn under them, on the skin. */
const OPEN: readonly MenChoice['clothes'][] = ['shirt', 'stripe', 'polo', 'jacket']
/** Under these goes a scarf, and over all else. */
const TUCKED: readonly MenChoice['clothes'][] = ['coat', 'hoodie']
/** What of an outfit such a scarf, or a chain, is worn under. With a tie a chain would not be seen there at all. */
const OUTER: Partial<Record<MenChoice['clothes'], Stuff['weave'][]>> = {
  dinner: ['wool', 'satin'],
  coat: ['felt'],
  chapan: ['bekasab', 'velvet'],
  hoodie: ['fleece'],
}

/** What hangs over both legs at once. */
const SKIRTS: Partial<Record<string, Stuff['weave'][]>> = { coat: ['felt'], chapan: ['bekasab', 'velvet'] }

/** The floor is where the soles are: some are thicker than others. And whether anybody stands on it: until the first outfit is there, there is a bust. */
export const GROUND = { y: -162.1, stands: false }

/** No hair reaches lower. */
const CHEST = -46

/** What is at the shoulders and the chest, for other things to lie on: in centimetres, three numbers to a place. */
export interface Neck {
  /** All that is worn there. */
  cloth: Float32Array
  /** What of it a scarf is wound on. */
  scarf: Float32Array
  /** What a chain lies on; and if that is the skin in an open collar. */
  chain: Float32Array
  open: boolean
}

interface Wear {
  name: MenChoice['clothes']
  root: THREE.Group
  collared: boolean
  floor: number
  cuff: Vec
  neck: Neck
  dispose: () => void
}

const { hypot, max } = Math
const gap = (a: Vec, b: Vec) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export function neckOf(name: MenChoice['clothes'], file: WearFile): Neck {
  const [all, inner, bare] = [[], [], []] as [number[], number[], number[]]
  file.parts.forEach((piece, i) => {
    const places = file.part(`${i}Position`)
    const index = file.part(`${i}Index`)
    const lists = piece.name === 'skin' ? [bare] : OUTER[name]?.includes(piece.weave) ? [all] : [all, inner]
    const at = (k: number) => file.low.map((low, c) => low + (places[k * 3 + c]! / 65535) * file.span) as Vec
    const add = (place: Vec) => lists.forEach((list) => list.push(...place))
    const chest = ((CHEST - file.low[1]) / file.span) * 65535
    const high = (k: number) => places[k * 3 + 1]! > chest
    for (let k = 0; k < places.length / 3; k++) if (high(k)) add(at(k))
    // Where its corners are far apart, there is cloth between them too.
    for (let k = 0; k < index.length; k += 3) {
      if (!high(index[k]!)) continue
      const [a, b, c] = [at(index[k]!), at(index[k + 1]!), at(index[k + 2]!)]
      if (max(gap(a, b), gap(b, c), gap(c, a)) > 1.2) add([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3])
    }
  })
  const [cloth, inside, open] = [Float32Array.from(all), Float32Array.from(inner), OPEN.includes(name)]
  return { cloth, scarf: TUCKED.includes(name) ? inside : cloth, chain: open ? Float32Array.from(bare) : name === 'hoodie' ? cloth : inside, open }
}

/** Sleeves that end above this leave the elbow bare, and the arms are seen from the first look on. */
const SHORT = -55
/** So far the arms go on inside a sleeve: the rest of them is not drawn, and could come through it. A long one may have a slit at the wrist to look into; a tight one is narrower than the arm, which came out of it in patches of skin. */
const INSIDE = { short: 2.5, long: 9, tight: 2 }
/** Cut to thinner arms than these. */
const TIGHT: readonly MenChoice['clothes'][] = ['double', 'dinner']

/** What a file is of, as it is drawn. */
async function createPieces(name: string, anisotropy: number, small: boolean) {
  const file = await unpack<WearFile>(menWearFile(`${name}.bin.gz`))
  const pictures: THREE.Texture[] = []
  const picture = async (of: string, colour: boolean) => {
    const texture = await paint(menWearFile(of), small ? 1024 : undefined)
    if (!colour) texture.colorSpace = THREE.NoColorSpace
    texture.anisotropy = Math.min(8, anisotropy)
    pictures.push(texture)
    return texture
  }
  const root = new THREE.Group()
  await Promise.all(
    file.parts.map(async (piece, i) => {
      const [map, normalMap] = await Promise.all([piece.map || piece.name === 'skin' ? picture(piece.map ?? 'skin.webp', true) : null, piece.normal ? picture(piece.normal, false) : null])
      const arms = piece.name === 'skin' && !!piece.normal
      const material = piece.name === 'wool' ? alive(wool(piece.cm ?? 100, false), 'wool', false, true) : piece.name === 'skin' ? alive(skinMaterial(map!, arms ? 'arms' : 'neck', normalMap), arms ? 'arms' : 'neck', false, true) : alive(cloth(piece, map, normalMap), 'cloth', false, true)
      const long = SKIRTS[name]
      if (long) material.userData.move = { skirt: { value: long.includes(piece.weave) ? 1 : -1 } }
      const geometry = new THREE.BufferGeometry()
      const places = file.part(`${i}Position`)
      const index = file.part(`${i}Index`)
      geometry.setAttribute('position', new THREE.BufferAttribute(padded(places, 3), 4, true))
      geometry.setAttribute('normal', new THREE.BufferAttribute(directions(file.part(`${i}Normal`)), 4, true))
      geometry.setAttribute('uv', new THREE.BufferAttribute(file.part(`${i}Uv`), 2, true))
      const open = file.part(`${i}Open`)
      const every = piece.name === 'wool' || arms ? 2 : 1
      geometry.setAttribute('open', new THREE.BufferAttribute(open, every, true))
      geometry.setIndex(new THREE.BufferAttribute(index, 1))
      const arm = file.part(`${i}Arm`)
      geometry.setAttribute('arm', new THREE.BufferAttribute(armOf(open, every, file.part(`${i}Away`), arm), 2, true))
      geometry.setAttribute('slope', new THREE.BufferAttribute(slopeOf(places, index, arm, file.span), 3))
      const mesh = new THREE.Mesh(geometry, material)
      mesh.customDepthMaterial = armShade(material.userData.move as object | undefined)
      // A raised hand is not where its corners are, nor is a foot. But where the processor draws no foot moves (`posed` in
      // MenScene.tsx), and trousers that nobody sees held it up for a second and more.
      mesh.frustumCulled = gpuClass() === 'software' && !arm.some(Boolean)
      mesh.scale.setScalar(file.span)
      mesh.position.set(...file.low)
      mesh.castShadow = true
      mesh.receiveShadow = true
      root.add(mesh)
    }),
  )
  return {
    file,
    root,
    dispose: () => {
      for (const texture of pictures) {
        ;(texture.image as ImageBitmap).close()
        texture.dispose()
      }
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        ;(object.geometry as THREE.BufferGeometry).dispose()
        ;(object.material as THREE.Material).dispose()
        object.customDepthMaterial?.dispose()
      })
    },
  }
}

async function createWear(name: MenChoice['clothes'], anisotropy: number, small: boolean): Promise<Wear> {
  const { file, root, dispose } = await createPieces(name, anisotropy, small)
  return { name, root, collared: COLLARED.includes(name), floor: file.low[1], cuff: file.cuff!, neck: neckOf(name, file), dispose }
}

interface Arms {
  root: THREE.Group
  /** Has them seen from the fingertips to a little way inside sleeves that end there. */
  under: (sleeves: Pick<Wear, 'name' | 'cuff'>) => void
  dispose: () => void
}

async function createArms(anisotropy: number, small: boolean): Promise<Arms> {
  const { file, root, dispose } = await createPieces('arms', anisotropy, small)
  const [places, all] = [file.part('0Position'), file.part('0Index').slice()]
  const { geometry } = root.children[0] as THREE.Mesh
  bareArms({ root, geometry, low: file.low, span: file.span })
  const at = (k: number, c: number) => file.low[c]! + (places[k * 3 + c]! / 65535) * file.span
  return {
    root,
    under: ({ name, cuff }) => {
      CUFF.cuff.value.set(...cuff)
      const high = (k: number) => at(k, 1) - cuff[0] - cuff[1] * Math.abs(at(k, 0)) - cuff[2] * at(k, 2)
      const inside = INSIDE[cuff[0] > SHORT ? 'short' : TIGHT.includes(name) ? 'tight' : 'long']
      const seen: number[] = []
      for (let k = 0; k < all.length; k += 3) {
        const [a, b, c] = [all[k]!, all[k + 1]!, all[k + 2]!]
        if (Math.min(high(a), high(b), high(c)) < inside) seen.push(a, b, c)
      }
      geometry.index!.array.set(seen)
      geometry.index!.needsUpdate = true
      geometry.setDrawRange(0, seen.length)
    },
    dispose: () => {
      bareArms(null)
      dispose()
    },
  }
}

interface Room {
  anisotropy: number
  small: boolean
  compile: (root: THREE.Object3D, gone: () => boolean) => Promise<void>
  cover: (neck: Neck) => void
}

/** Has the figure wear what is chosen, now and whenever that changes. Returns how to stop. */
export function keepDressed(figure: Figure, { anisotropy, small, compile, cover }: Room, changed: () => void): () => void {
  let gone = false
  let on: Wear | null = null
  let wanted: MenChoice['clothes'] | null = null
  let worn: MenChoice['clothes'] | null = null
  let last = 0
  /** The arms, sent for once there is something to show them with, and kept: they are the same under everything. */
  let arms: Arms | null = null
  let coming: Promise<void> | null = null
  const sleeved = () => {
    if (!arms || !on) return
    arms.under(on)
    figure.root.add(arms.root)
  }
  const reach = () => {
    if (coming) return coming
    setMenWaiting('arms', true)
    coming = createArms(anisotropy, small)
      .then(async (made) => {
        await compile(made.root, () => gone)
        if (gone) return made.dispose()
        arms = made
        sleeved()
        changed()
      })
      .catch((error: unknown) => {
        // As with an outfit: tried again with whatever is chosen next.
        console.warn(error)
        coming = null
      })
      .finally(() => !gone && setMenWaiting('arms', false))
    return coming
  }
  const colour = () => {
    const { cloth: of } = menChoice()
    DYED.dyed.value = of === 'own' ? 0 : 1
    if (of !== 'own') DYED.dye.value.set(CLOTHS[of])
  }
  const dress = async () => {
    const name = menChoice().clothes
    // What is on keeps its colour until something else is.
    if (name === worn) colour()
    if (name === wanted) return
    wanted = name
    setMenWaiting('clothes', true)
    // By their number and not their name: the same can be asked for again while its first try fails.
    const mine = ++last
    const late = () => gone || last !== mine
    try {
      const next = await createWear(name, anisotropy, small)
      const limbs = reach()
      if (!late()) await compile(next.root, late)
      // In long sleeves only the hands are missing, and nobody has to wait for those.
      if (next.cuff[0] > SHORT) await limbs
      if (late()) return next.dispose()
      if (next.cuff[0] > SHORT && !arms) {
        next.dispose()
        throw new Error('no arms for short sleeves')
      }
      figure.bust.visible = false
      if (on) figure.root.remove(on.root)
      on?.dispose()
      on = next
      worn = name
      colour()
      figure.root.add(next.root)
      sleeved()
      COLLAR.collar.value = next.collared ? 1 : 0
      GROUND.y = next.floor
      GROUND.stands = true
      cover(next.neck)
      changed()
    } catch (error) {
      // What was worn before is still on, and this is tried again with whatever is chosen next.
      console.warn(error)
      if (!late()) wanted = null
    }
    if (!late()) setMenWaiting('clothes', false)
  }
  void dress()
  const stop = onMenChoice(() => void dress())
  return () => {
    gone = true
    GROUND.stands = false
    stop()
    setMenWaiting('clothes', false)
    setMenWaiting('arms', false)
    on?.dispose()
    arms?.dispose()
  }
}

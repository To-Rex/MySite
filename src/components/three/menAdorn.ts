import * as THREE from 'three'
import { keptLook } from '@/lib/look'
import { DYES, FALLS, chooseMen, menBase, menChoice, menSettled, menWaits, onMenChoice, setMenWaiting, toneOf, type MenChoice } from '@/lib/men'
import { CROPPED, FORWARD, TONE, VISITOR, type Figure } from './menFigure'
import { Follower } from './menFollow'
import type { Styled, Tie } from './menHair'
import { COVERS } from './menMath'
import { alive } from './menMove'
import { places } from './menShape'
import type { Off } from './menLoose'
import type { Neck } from './menWear'
import { BEARD_DYE, HAIR_DYE, HAT, HATTED, type Dye, type Strands } from './menStrands'

/**
 * What changes about the head of `/men`: how the hair is cut, and what is on
 * it. None of it is a file. It is worked out from the head itself the moment it
 * is asked for, so that it fits, and costs nobody anything who does not ask.
 */

/** What makes the things that are put on: sent for when the person is there, for nobody comes in a hat. */
const WARDROBE = { hats: () => import('./menHats'), glasses: () => import('./menGlasses'), masks: () => import('./menMask'), extras: () => import('./menExtras') }

/** The same for whoever does come in one: sent for before there is a head to put it on. */
export function sendAhead({ headwear, glasses, mask, extra }: MenChoice) {
  for (const [what, value] of [['hats', headwear], ['glasses', glasses], ['masks', mask], ['extras', extra]] as const) if (value !== 'none') void WARDROBE[what]().catch(() => {})
}

const PLACES = ['extra', 'hair', 'beard', 'headwear', 'glasses', 'mask'] as const
type Place = (typeof PLACES)[number]

const ON_LIP = new Set<MenChoice['beard']>(['chevron', 'pencil', 'handlebar', 'walrus'])
/** What each mask covers that is over the mouth, for whatever grows there to lie flat under it. */
const OVER: Partial<Record<MenChoice['mask'], keyof typeof COVERS>> = { medical: 'pleated', white: 'pleated', black: 'pleated', ffp2: 'folded', adras: 'sewn', respirator: 'rubber', plague: 'hide' }

const drop = (object: THREE.Object3D) =>
  object.traverse((it) => {
    if (!(it instanceof THREE.Mesh)) return
    ;(it.geometry as THREE.BufferGeometry).dispose()
    const material = it.material as THREE.Material
    for (const picture of Object.values(material)) if (picture instanceof THREE.Texture && picture.image instanceof HTMLCanvasElement) picture.dispose()
    material.dispose()
    it.customDepthMaterial?.dispose()
    // Hair on it has tables of its own.
    ;(it.userData.strands as Strands | undefined)?.dispose()
  })

/** What holds a tail or a bun together. */
function ring({ at, way, radius }: Tie): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.24, 10, 36).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(FORWARD, new THREE.Vector3(...way).normalize())).translate(...at), alive(new THREE.MeshStandardMaterial({ color: '#131316', roughness: 0.8 }), 'tie'))
  mesh.castShadow = true
  mesh.name = 'tie'
  return mesh
}

/** No brows are dyed these. */
const MADE_UP = new Set<MenChoice['dye']>(['own', 'red', 'pink', 'violet', 'blue', 'green'])

/** How far each corner of the skin is under a brow, 0 to 255. */
function underBrows({ file, rest, tufts }: Figure): Uint8Array {
  const { points } = tufts.brows
  const hairs = Array.from({ length: points.length / 3 }, (_, i) => file.low.map((low, c) => low + (points[i * 3 + c]! / 65535) * file.span) as [number, number, number])
  const skin = rest()
  return new Uint8Array(skin.length / 3).map((_, i) => {
    const [x, y, z] = [skin[i * 3]!, skin[i * 3 + 1]!, skin[i * 3 + 2]!]
    if (z < 3 || y < 3 || y > 9) return 0
    const off = hairs.reduce((least, at) => Math.min(least, (at[0] - x) ** 2 + (at[1] - y) ** 2 + (at[2] - z) ** 2), 1)
    return 255 * (1 - THREE.MathUtils.smoothstep(Math.sqrt(off), 0.12, 0.6))
  })
}

/** Skin and hair have the colour that was chosen at once: they are numbers on the card, and nothing is made anew for them. */
function colour({ tufts }: Figure) {
  const { tone, dye, tint } = menChoice()
  TONE.tone.value.set(...toneOf(tone))
  // Brows are of the hair's kind, but browner, and never light: whose hair is white has them grey.
  const hue = new THREE.Color(DYES[dye].dot)
  const much = bright(hue)
  hue.multiplyScalar(1 / much).lerp(BROWN, 0.5).multiplyScalar(MADE_UP.has(dye) ? 0 : Math.min(0.06, much / 2))
  TONE.browed.value.setRGB(Math.max(0, hue.r - BROW.r), Math.max(0, hue.g - BROW.g), Math.max(0, hue.b - BROW.b))
  ;(tufts.brows.mesh.material as THREE.ShaderMaterial).uniforms.color!.value.copy(TONE.browed.value).multiplyScalar(0.4).add(LASH)
  // Under black hair the skin is grey where it is shorn, and dark; and has something of any other colour.
  const light = dyed(HAIR_DYE, dye)
  TONE.stubble.value.copy(light).multiplyScalar(1.5).add(SHORN)
  TONE.thicket.value.copy(light).multiplyScalar(0.6).add(SHADOW)
  const beard = dyed(BEARD_DYE, tint === 'same' ? dye : tint)
  // Of itself a beard is a little redder than the hair is.
  if (tint === 'same') BEARD_DYE.color.value.multiply(RUDDY)
  TONE.bearded.value.copy(beard).multiplyScalar(1.5).add(SHORN)
}
/** Returns what is seen of it from so far that no hair is told from the next. */
function dyed(it: Dye, as: keyof typeof DYES): THREE.Color {
  const { color, glint, white = 0 } = DYES[as]
  // Said as they are seen, in light that is many times as strong on hair as on skin.
  it.color.value.set(color).multiplyScalar(as === 'own' ? 1 : 0.42)
  it.glint.value.set(glint).multiplyScalar(0.3)
  it.white.value = white
  return it.color.value.clone().lerp(new THREE.Color(0.075, 0.074, 0.073), white)
}
const RUDDY = new THREE.Color(1.18, 1.04, 1)
const bright = ({ r, g, b }: THREE.Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const BROWN = new THREE.Color(1.53, 0.89, 0.52)
/** The brows as they are, on the skin and as hairs over it. */
const BROW = new THREE.Color(0.03, 0.026, 0.024)
const LASH = new THREE.Color('#17110e')
const SHORN = new THREE.Color(0.037, 0.037, 0.039)
const SHADOW = new THREE.Color(0.0075, 0.0065, 0.006)

/** Something that is put on, what else that means, and how that is undone when it comes off. */
export interface Worn {
  object: THREE.Object3D
  on?: () => (() => void) | void
  /** How far up from the middle of the head it is seen to go, or down: centimetres. */
  up?: number
  down?: number
}

/** How far up and down there is something to see on the head: in a window with no room to spare the camera stands accordingly (`framesFor` in MenScene.tsx). */
export const ROOM = { up: 15.6, down: 11 }
/** For what goes so far, so much room. In steps, or the picture would move at every other haircut: a head, a hat, and a high one; a chin, a beard, and a long one. */
const STEPS = {
  up: [[16.1, ROOM.up], [19.9, 19.6], [Infinity, 24]],
  down: [[12.7, ROOM.down], [17.2, 15.5], [Infinity, 23]],
} as const

/** The highest and the lowest of so many points, as they are seen from where the visitor stands: but for one in a thousand, for nobody steps back for a stray hair. */
function seen(at: Float32Array): { up: number; down: number } {
  // One point in thirteen: no strand has a number of points that goes into it, so the tips are among them.
  const y = new Float32Array(Math.ceil(at.length / 39)).map((_, i) => {
    const [high, z] = [at[i * 39 + 1]! - VISITOR.y, at[i * 39 + 2]!]
    // In a tall window one stands farther off, and sees what is up behind the head the higher.
    return VISITOR.y + high * (high > 0 && z < 1 ? 1 : (VISITOR.z - 1) / (VISITOR.z - z))
  }).sort()
  const stray = Math.floor(y.length / 1000)
  return { up: Math.max(0, y[y.length - 1 - stray] ?? 0), down: Math.max(0, -(y[stray] ?? 0)) }
}

/** Something that was put on, and as what. */
export interface Taken {
  as: string
  it: Worn
}

export interface Adorned {
  /** Other clothes. */
  cover: (neck: Neck) => void
  /** The hair there is now, and how it is cut. */
  hair: () => { strands: Strands; cut: MenChoice['hair'] }
  /** What is on the head, off it into somebody's hand (menTouch.ts), on to it again, and done away with. */
  worn: (place: Off) => Taken | null
  release: (place: Off) => Taken | null
  adopt: (place: Off, taken: Taken) => void
  drop: (taken: Taken) => void
  /** Whom to ask whether what is chosen is still lying about somewhere. */
  lying: (ask: (place: Off, as: string) => Taken | null) => void
  /** Makes room in the picture for what is on now. */
  settle: () => void
  stop: () => void
}

const LOOSE = new Set<string>(['headwear', 'glasses', 'mask'] satisfies Off[])
/** Off the head it no longer goes with it: each has a number for that of its own, on the card. */
function apart(object: THREE.Object3D): THREE.Object3D {
  const worn = (object.userData.worn = { value: 1 })
  object.traverse((it) => {
    if (!(it instanceof THREE.Mesh)) return
    if (it.material instanceof THREE.ShaderMaterial) it.material.uniforms.worn = worn
    else (it.material as THREE.Material).userData.move = { worn }
  })
  return object
}

/** Has the head be as it is chosen, now and whenever that changes. */
export function keepAdorned(figure: Figure, compile: (root: THREE.Object3D, gone: () => boolean) => Promise<void>, changed: () => void): Adorned {
  const { hair: hairs, root } = figure
  const { barber, share } = hairs
  let gone = false
  /** What is on the shoulders, and how many times that has changed. */
  let neck: Neck = { cloth: new Float32Array(), scarf: new Float32Array(), chain: new Float32Array(), open: false }
  let clothes = 0
  /** What of that the hair has been told of. */
  let covered = '0'
  const is: Record<Place, string> = { extra: 'none', hair: `${hairs.first?.cut ?? 'own'} 0`, beard: 'none', headwear: 'none', glasses: 'none', mask: 'none' }
  const worn: Partial<Record<Place, Worn & { off?: (() => void) | void }>> = { hair: { object: hairs.now.mesh, off: () => hairs.now.dispose() } }
  let lies: Parameters<Adorned['lying']>[0] = () => null
  /** Which corners of the skin are how dark for the hair on them. */
  const shaded = (row: number, much: Uint8Array | null) => {
    const grown = figure.head.geometry.attributes.grown as THREE.BufferAttribute
    for (let i = 0; i < grown.count; i++) grown.array[i * 4 + row] = much?.[i] ?? 0
    grown.needsUpdate = true
  }

  const cut = (styled: Styled, locks: Strands): Worn => {
    if (styled.tie) locks.mesh.add(ring(styled.tie))
    const on = () => {
      hairs.now = locks
      CROPPED.cropped.value = styled.shade
      HAT.tied.value = styled.tie ? 1 : 0
      shaded(1, styled.scalp)
      return () => locks.dispose()
    }
    // Whoever combs it does not move the camera, so neither does hair that comes combed.
    return { object: locks.mesh, on, ...seen(styled.groom.from?.cut ?? styled.groom.at) }
  }
  if (hairs.first) {
    const it = cut(hairs.first.styled, hairs.now)
    worn.hair = { ...it, off: it.on?.() }
  }

  const make: Record<Place, (choice: MenChoice) => Promise<Worn | null>> = {
    extra: async ({ extra }) => (extra === 'none' ? null : { object: (await WARDROBE.extras()).extra(extra, figure.rest(), neck) }),
    hair: async ({ hair }) => {
      const styled = await barber.hair(hair, share, hair === menBase().hair ? await keptLook()?.hair : null)
      return cut(styled, hairs.grow(styled))
    },
    beard: async ({ hair, beard, mask }) => {
      const over = OVER[mask]
      if (beard === 'none' || (over && ON_LIP.has(beard))) return null
      const grown = await barber.beard(beard, share ** 0.3, over ? COVERS[over] : null, hair)
      const follower = new Follower(figure.rest(), grown.on, grown.groom.at, grown.groom.knots)
      const strands = hairs.grow(grown, BEARD_DYE, follower.carry)
      // Under the hair, which can hang over it.
      strands.mesh.renderOrder = 1.4
      const follow = () => {
        follower.follow(figure.surfaces()[0]!)
        strands.carried()
      }
      const on = () => {
        follow()
        shaded(2, grown.scalp)
        const stop = figure.onStir(follow)
        return () => {
          stop()
          shaded(2, null)
          strands.dispose()
        }
      }
      return { object: strands.mesh, on, ...seen(grown.groom.at) }
    },
    headwear: async ({ headwear }) => {
      if (headwear === 'none') return null
      const { hat } = await WARDROBE.hats()
      const { root: object, edge, band = 1e3, across } = hat(headwear, figure.skull(), hairs)
      // Over its edge, which is level across and goes up or down towards the front, the hair lies flat.
      const crown = (object.userData.crown = across ? new THREE.Vector4(0, 0, 1, edge(0)) : new THREE.Vector4(0, 1, edge(0) - edge(1), edge(0)))
      const on = () => {
        HAT.crown.value.copy(crown)
        HAT.band.value = band
        HATTED.is = true
        return () => void (HATTED.is = false)
      }
      const at: number[] = []
      places(object, ({ x, y, z }) => at.push(x, y, z))
      return { object, on, up: seen(Float32Array.from(at)).up }
    },
    glasses: async ({ glasses }) => (glasses === 'none' ? null : { object: (await WARDROBE.glasses()).glasses(glasses) }),
    mask: async ({ mask }) => {
      if (mask === 'none') return null
      const { mask: masked } = await WARDROBE.masks()
      const { root: object, follow } = masked(mask, { rest: figure.rest, surfaces: () => figure.surfaces(), index: figure.file.part('headIndex'), under: () => (worn.beard && !is.beard.startsWith('stubble') ? 0.28 : 0) })
      const on = () => {
        follow()
        return figure.onStir(follow)
      }
      return { object, on }
    },
  }

  const put = (place: Place, as: string, it: Worn | null) => {
    const was = worn[place]
    if (was) {
      root.remove(was.object)
      was.off?.()
      drop(was.object)
    }
    worn[place] = it ? { ...it, off: it.on?.() } : undefined
    if (it) root.add(it.object)
    is[place] = as
  }
  const settle = () => {
    // Hair is pressed flat under a hat, and what it is tied with is not.
    const tie = hairs.now.mesh.getObjectByName('tie')
    if (tie) tie.visible = !worn.headwear || HAT.band.value < 99
    for (const way of ['up', 'down'] as const) {
      const far = Math.max(...Object.values(worn).map((it) => it?.[way] ?? 0))
      ROOM[way] = STEPS[way].find(([most]) => far <= most)![1]
    }
    changed()
  }
  /** The hair in the photographs is black, and seen on the skin: not under any other, whatever is chosen but not on yet. */
  const bare = () => void (CROPPED.bared.value = is.hair.startsWith('own ') && menChoice().dye === 'own' ? 0 : 1)

  let browed = false
  const dress = async () => {
    if (!browed && !MADE_UP.has(menChoice().dye)) {
      browed = true
      shaded(3, underBrows(figure))
    }
    colour(figure)
    bare()
    changed()
    const choice = menChoice()
    const { hair, beard, headwear, glasses: specs, mask, extra } = choice
    // Long hair falls over what is thick round the neck.
    const thick = extra === 'scarf' || extra === 'necked'
    const under = `${clothes}${thick ? extra : ''}`
    const wanted: Record<Place, string> = {
      extra: extra === 'none' || extra === 'buds' ? extra : `${extra} ${clothes}`,
      hair: `${hair} ${FALLS.has(hair) ? under : 0}`,
      beard: beard === 'none' ? 'none' : `${beard} ${OVER[mask] ?? ''} ${hair} ${FALLS.has(beard) ? under : 0}`,
      headwear,
      glasses: specs,
      mask,
    }
    // What lies on the clothes is not cut before the first of them are there, or it would be cut twice.
    const early = !clothes && menWaits('clothes')
    const due = PLACES.filter((place) => wanted[place] !== is[place] && !(early && FALLS.has(choice[place as 'hair' | 'beard'])))
    const lay = (round?: THREE.Object3D) => {
      if (covered === under) return
      covered = under
      const at: number[] = []
      if (round && thick) places(round, ({ x, y, z }) => at.push(x, y, z))
      const all = new Float32Array(neck.cloth.length + at.length)
      all.set(neck.cloth)
      all.set(at, neck.cloth.length)
      void barber.cover(all)
    }
    if (!due.length) return lay(worn.extra?.object)
    setMenWaiting('head', true)
    // The button is seen to be pressed first: what follows is work.
    await new Promise((soon) => requestAnimationFrame(() => setTimeout(soon)))
    if (gone) return
    const one = async (place: Place) => {
      const found = LOOSE.has(place) ? lies(place as Off, wanted[place])?.it : null
      try {
        const it = found ?? (await make[place](choice))
        if (it && !found && LOOSE.has(place)) apart(it.object)
        return [place, it] as const
      } catch (error) {
        // What does not come keeps nothing else waiting: it is off again, and can be asked for again.
        console.warn(error)
        const [now, before] = [menChoice()[place], is[place].split(' ')[0]]
        if (!gone && (LOOSE.has(place) || place === 'extra') && now === choice[place]) chooseMen({ [place]: before === now ? 'none' : before })
        return null
      }
    }
    // What is at the neck is there first, for the hair to lie on.
    const first = due.includes('extra') ? await one('extra') : null
    lay(first ? first[1]?.object : worn.extra?.object)
    const next = [first, ...(await Promise.all(due.filter((place) => place !== 'extra').map(one)))].filter((one) => one !== null)
    const all = new THREE.Group()
    // What was lying about is in the room, and stays there.
    for (const [, it] of next) if (it && it.object.parent !== root) all.add(it.object)
    if (!gone) await compile(all, () => gone)
    if (gone) return drop(all)
    for (const [place, it] of next) put(place, wanted[place], it)
    // A mask lies on the beard there is now.
    if (due.includes('beard')) figure.stirred()
    bare()
    settle()
  }
  // One thing after another, however fast the buttons are pressed: what was passed over meanwhile is never made.
  let [busy, again] = [false, false]
  const go = async () => {
    again = true
    if (busy) return
    busy = true
    while (again && !gone) {
      again = false
      await dress().catch((error: unknown) => console.warn(error))
    }
    busy = false
    setMenWaiting('head', false)
  }
  // If that fails, it is asked for again with the first of them.
  void go().then(() => Object.values(WARDROBE).forEach((send) => void send().catch(() => {})))
  // Nor does it wait for clothes that do not come.
  if (menWaits('clothes')) void menSettled('head').then(() => (gone ? undefined : go()))
  const stop = onMenChoice(() => void go())
  return {
    cover: (now) => {
      neck = now
      clothes++
      void go()
    },
    hair: () => ({ strands: hairs.now, cut: is.hair.split(' ')[0] as MenChoice['hair'] }),
    worn: (place) => {
      const it = worn[place]
      return it ? { as: is[place], it } : null
    },
    release: (place) => {
      const it = worn[place]
      if (!it) return null
      it.off?.()
      worn[place] = undefined
      const as = is[place]
      is[place] = 'none'
      return { as, it: { ...it } }
    },
    adopt: (place, { as, it }) => {
      put(place, as, it)
      settle()
    },
    drop: ({ it }) => drop(it.object),
    lying: (ask) => void (lies = ask),
    settle,
    stop: () => {
      gone = true
      stop()
      setMenWaiting('head', false)
      for (const it of Object.values(worn)) {
        it?.off?.()
        if (it) drop(it.object)
      }
    },
  }
}

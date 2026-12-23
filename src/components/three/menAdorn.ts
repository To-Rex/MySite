import * as THREE from 'three'
import { menChoice, onMenChoice } from '@/lib/men'
import { CROPPED, type Figure } from './menFigure'
import { glasses } from './menGlasses'
import { cut, pressed, raised, shade, type Cut } from './menHair'
import { hat } from './menHats'
import { Mask } from './menMask'
import { Skull } from './menShape'

/**
 * What changes about the head of `/men`: how the hair is cut, and what is on
 * it. None of it is a file. It is worked out from the head itself the moment it
 * is asked for, so that it fits, and costs nobody anything who does not ask.
 */

const PLACES = ['hair', 'headwear', 'glasses', 'mask'] as const
/** What the scalp looks like under each cut (`CROPPED`). */
const SCALP: Record<Cut, number> = { own: 0, buzz: 1, side: 2, quiff: 2, curly: 2, long: 2 }
type Place = (typeof PLACES)[number]

const drop = (object: THREE.Object3D) =>
  object.traverse((it) => {
    if (!(it instanceof THREE.Mesh)) return
    ;(it.geometry as THREE.BufferGeometry).dispose()
    const material = it.material as THREE.Material & { map?: THREE.Texture | null; bumpMap?: THREE.Texture | null }
    material.map?.dispose()
    material.bumpMap?.dispose()
    material.dispose()
    it.customDepthMaterial?.dispose()
  })

/** Has the head be as it is chosen, now and whenever that changes. Returns how to stop. */
export function keepAdorned(figure: Figure, compile: (root: THREE.Object3D, gone: () => boolean) => Promise<void>, changed: () => void): () => void {
  let gone = false
  let turn = 0
  let skull: Skull | null = null
  const { low, span } = figure.file
  const on = Object.fromEntries(PLACES.map((place) => [place, { as: place === 'hair' ? 'own none' : 'none', object: null }])) as unknown as Record<Place, { as: string; object: THREE.Object3D | null }>
  let stopMask: (() => void) | null = null

  const dress = async () => {
    const mine = ++turn
    const { hair, headwear, glasses: specs, mask } = menChoice()
    const wanted: Record<Place, string> = { hair: `${hair} ${headwear}`, headwear, glasses: specs, mask }
    if (PLACES.every((place) => wanted[place] === on[place].as)) return
    // The button is seen to be pressed first: what follows is work.
    await new Promise((soon) => requestAnimationFrame(() => setTimeout(soon)))
    if (gone || turn !== mine) return
    const due = PLACES.filter((place) => wanted[place] !== on[place].as)
    if (!skull) {
      skull = new Skull(figure.file)
      const grown = figure.head.geometry.attributes.grown as THREE.BufferAttribute
      ;(grown.array as Uint8Array).set(shade(figure.hair.points, figure.rest(), low, span, skull))
      grown.needsUpdate = true
    }
    const crown = headwear === 'none' ? null : hat(headwear, skull)
    let cloth: Mask | null = null
    const make = (place: Place): THREE.Object3D | null => {
      if (place === 'headwear') return crown?.root ?? null
      if (place === 'glasses') return specs === 'none' ? null : glasses(specs)
      if (place === 'mask') {
        if (mask === 'none') return null
        cloth = new Mask(mask, figure.rest(), figure.surfaces())
        return cloth.root
      }
      if (hair === 'own' && !crown) return null
      const [rows, from] = hair === 'own' ? [figure.hair.points, low] : [cut(hair, figure.hair.points, low, span, skull!), raised(low)]
      return figure.hair.grow(crown ? pressed(rows, from, span, skull!, crown.edge) : rows, from, hair !== 'own')
    }
    const next = due.map((place) => [place, make(place)] as const)
    const all = new THREE.Group()
    for (const [, object] of next) if (object) all.add(object)
    const late = () => gone || turn !== mine
    await compile(all, late)
    if (late()) return drop(all)
    for (const [place, object] of next) {
      const was = on[place].object
      if (was) {
        figure.root.remove(was)
        drop(was)
      }
      if (object) figure.root.add(object)
      on[place] = { as: wanted[place], object }
      if (place === 'hair') {
        figure.hair.mesh.visible = !object
        CROPPED.cropped.value = SCALP[hair]
      }
      if (place === 'mask') {
        stopMask?.()
        const it = cloth as Mask | null
        stopMask = it && figure.onStir(() => it.follow(figure.surfaces()))
        it?.follow(figure.surfaces())
      }
    }
    changed()
  }
  const go = () => void dress().catch((error: unknown) => console.warn(error))
  go()
  const stop = onMenChoice(go)
  return () => {
    gone = true
    stop()
    stopMask?.()
    for (const { object } of Object.values(on)) if (object) drop(object)
  }
}

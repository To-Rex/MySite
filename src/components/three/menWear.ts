import * as THREE from 'three'
import { menChoice, onMenChoice, setMenWaiting, type MenChoice } from '@/lib/men'
import { menWearFile } from '@/lib/menFiles'
import { COLLAR, SHADED, directions, padded, paint, skinMaterial, unpack, wool, type Figure, type Tables, type Vec } from './menFigure'
import { alive } from './menMove'

/**
 * What the person of `/men` has on, from the collar to the shoes, with the
 * hands and what an open collar shows. Each outfit is a file of its own, asked
 * for when it is wanted, and cut and hung by `tools/portrait/wear/`.
 */

interface Piece {
  name: 'cloth' | 'wool' | 'skin'
  color?: string
  rough?: number
  cm?: number
  map?: string
  normal?: string
}

type Table = `${number}${'Position' | 'Normal' | 'Uv' | 'Open' | 'Index'}`

export interface WearFile extends Tables<Table> {
  low: Vec
  span: number
  parts: Piece[]
}

/** The two that stand close round the neck. */
const COLLARED: readonly MenChoice['clothes'][] = ['jumper', 'suit']

/** The floor is where the soles are: some are thicker than others. */
export const GROUND = { y: -162.1 }

interface Wear {
  root: THREE.Group
  collared: boolean
  floor: number
  dispose: () => void
}

function cloth(piece: Piece, map: THREE.Texture, normalMap: THREE.Texture | null): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ map, normalMap, color: piece.color ?? '#ffffff', roughness: piece.rough ?? 0.85, side: THREE.DoubleSide, specularIntensity: 0.5, envMapIntensity: 0.75 })
  // The pictures are read from the top (`paint`), so that what is up in this one is down.
  material.normalScale.set(1, -1)
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float open;\nvarying float vOpen;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpen = open;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOpen;').replace('#include <aomap_fragment>', SHADED('vOpen'))
  }
  return material
}

async function createWear(name: MenChoice['clothes'], anisotropy: number, small: boolean): Promise<Wear> {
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
      const [map, normalMap] = await Promise.all([piece.name === 'wool' ? null : picture(piece.map ?? 'skin.webp', true), piece.normal ? picture(piece.normal, false) : null])
      const material = !map ? alive(wool(piece.cm ?? 100, false), 'wool') : piece.name === 'skin' ? alive(skinMaterial(map, false), 'hands') : alive(cloth(piece, map, normalMap), 'cloth')
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(padded(file.part(`${i}Position`), 3), 4, true))
      geometry.setAttribute('normal', new THREE.BufferAttribute(directions(file.part(`${i}Normal`)), 4, true))
      geometry.setAttribute('uv', new THREE.BufferAttribute(file.part(`${i}Uv`), 2, true))
      const open = file.part(`${i}Open`)
      geometry.setAttribute('open', new THREE.BufferAttribute(open, piece.name === 'wool' ? 2 : 1, true))
      geometry.setIndex(new THREE.BufferAttribute(file.part(`${i}Index`), 1))
      const mesh = new THREE.Mesh(geometry, material)
      mesh.scale.setScalar(file.span)
      mesh.position.set(...file.low)
      mesh.castShadow = true
      mesh.receiveShadow = true
      root.add(mesh)
    }),
  )
  return {
    root,
    collared: COLLARED.includes(name),
    floor: file.low[1],
    dispose: () => {
      for (const texture of pictures) {
        ;(texture.image as ImageBitmap).close()
        texture.dispose()
      }
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        ;(object.geometry as THREE.BufferGeometry).dispose()
        ;(object.material as THREE.Material).dispose()
      })
    },
  }
}

interface Room {
  anisotropy: number
  small: boolean
  compile: (root: THREE.Object3D, gone: () => boolean) => Promise<void>
}

/** Has the figure wear what is chosen, now and whenever that changes. Returns how to stop. */
export function keepDressed(figure: Figure, { anisotropy, small, compile }: Room, changed: () => void): () => void {
  let gone = false
  let on: Wear | null = null
  let wanted: MenChoice['clothes'] | null = null
  const dress = async () => {
    const name = menChoice().clothes
    if (name === wanted) return
    wanted = name
    setMenWaiting(true)
    const late = () => gone || wanted !== name
    try {
      const next = await createWear(name, anisotropy, small)
      if (!late()) await compile(next.root, late)
      if (late()) return next.dispose()
      figure.bust.visible = false
      if (on) figure.root.remove(on.root)
      on?.dispose()
      on = next
      figure.root.add(next.root)
      COLLAR.collar.value = next.collared ? 1 : 0
      GROUND.y = next.floor
      changed()
    } catch (error) {
      // What was worn before is still on, and the button can be pressed again.
      console.warn(error)
      if (wanted === name) wanted = null
    }
    if (!late() || wanted === null) setMenWaiting(false)
  }
  void dress()
  const stop = onMenChoice(() => void dress())
  return () => {
    gone = true
    stop()
    setMenWaiting(false)
    on?.dispose()
  }
}

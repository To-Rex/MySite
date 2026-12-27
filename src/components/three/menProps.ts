import * as THREE from 'three'
import type { Limb } from './menArms'
import { GROUND } from './menWear'

/** What the person of `/men` needs for what it does: a stool to sit on, and a bowl of tea. */

function turnedWood(rows: readonly (readonly [number, number])[], around: number) {
  return new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), around)
}

/** Four turned legs, a round seat and a cushion. */
function stool(): THREE.Group {
  const made = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: '#6b4529', roughness: 0.62 })
  const felt = new THREE.MeshStandardMaterial({ color: '#7d2230', roughness: 0.95 })
  const put = (geometry: THREE.BufferGeometry, material: THREE.Material, place?: (mesh: THREE.Mesh) => void) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    place?.(mesh)
    made.add(mesh)
  }
  put(turnedWood([[0, 38], [17.2, 38], [17.8, 38.6], [17.8, 40.2], [17, 41], [0, 41]], 40), wood)
  put(turnedWood([[0, 41], [15.8, 41], [16.9, 42.2], [16.7, 43.6], [15, 44.6], [8, 45], [0, 45.1]], 40), felt)
  const leg = turnedWood([[1.2, 0], [1.5, 3], [1.9, 9], [1.4, 11], [2.1, 13], [2.1, 25], [1.4, 27], [2, 30], [2.2, 39]], 14)
  const rung = new THREE.CylinderGeometry(0.75, 0.75, 21, 10)
  for (let i = 0; i < 4; i++) {
    const turn = Math.PI / 4 + (i * Math.PI) / 2
    put(leg, wood, (mesh) => {
      mesh.position.set(14.4 * Math.sin(turn), 0, 14.4 * Math.cos(turn))
      mesh.rotation.set(-0.075 * Math.cos(turn), 0, 0.075 * Math.sin(turn))
    })
    put(rung, wood, (mesh) => {
      const side = (i * Math.PI) / 2
      mesh.position.set(10.4 * Math.sin(side), 17 + 3 * (i % 2), 10.4 * Math.cos(side))
      mesh.rotation.set(0, side, Math.PI / 2)
    })
  }
  return made
}

/** White, blue outside, with the cotton flower that every bowl in an Uzbek house has. */
function bowl(): THREE.Group {
  const made = new THREE.Group()
  const paper = Object.assign(document.createElement('canvas'), { width: 512, height: 128 })
  const ink = paper.getContext('2d')!
  ink.fillStyle = '#f4f1ea'
  ink.fillRect(0, 0, 512, 128)
  ink.fillStyle = '#123a86'
  ink.fillRect(0, 22, 512, 92)
  for (let i = 0; i < 4; i++) {
    const x = 64 + i * 128
    ink.fillStyle = '#f7f5f0'
    for (let k = 0; k < 5; k++) {
      const turn = (k / 5) * Math.PI * 2 - Math.PI / 2
      ink.beginPath()
      ink.ellipse(x + 17 * Math.cos(turn), 68 + 17 * Math.sin(turn), 15, 11, turn, 0, Math.PI * 2)
      ink.fill()
    }
    ink.fillStyle = '#d9a441'
    ink.beginPath()
    ink.arc(x, 68, 5, 0, Math.PI * 2)
    ink.fill()
    ink.strokeStyle = '#d9a441'
    ink.lineWidth = 2.5
    ink.strokeRect(x - 52, 28, 104, 80)
  }
  const map = new THREE.CanvasTexture(paper)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const outside = turnedWood([[2.3, 0], [2.4, 0.7], [3.4, 1.5], [4.5, 2.9], [5.1, 4.4], [5.35, 5.6]], 44)
  const inside = turnedWood([[5.35, 5.6], [5.2, 5.65], [4.95, 4.4], [4.3, 3], [3.2, 1.8], [0, 1.4]], 44)
  const tea = new THREE.CircleGeometry(4.75, 36).rotateX(-Math.PI / 2).translate(0, 3.9, 0)
  const glaze = { roughness: 0.18, metalness: 0 }
  for (const [geometry, material] of [
    [outside, new THREE.MeshStandardMaterial({ map, ...glaze })],
    [inside, new THREE.MeshStandardMaterial({ color: '#f4f1ea', ...glaze, side: THREE.DoubleSide })],
    [tea, new THREE.MeshStandardMaterial({ color: '#6d5410', roughness: 0.06 })],
  ] as const) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = geometry !== tea
    made.add(mesh)
  }
  return made
}

interface Needs {
  /** Where the stool is, while somebody wants it. */
  stool: { x: number; z: number; yaw: number } | null
  tea: boolean
  /** What the right arm does, told as the left one has it. */
  limb: Limb | null
}

export function createProps(scene: THREE.Scene, figure: THREE.Object3D) {
  /** Each is made when it is first needed, and comes and goes in a moment. */
  const ones: { much: number; made: THREE.Group | null; make: () => THREE.Group; under: THREE.Object3D }[] = [
    { much: 0, made: null, make: stool, under: scene },
    { much: 0, made: null, make: bowl, under: figure },
  ]
  const free = (it: THREE.Group) =>
    it.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return
      ;(part.geometry as THREE.BufferGeometry).dispose()
      const material = part.material as THREE.MeshStandardMaterial
      material.map?.dispose()
      material.dispose()
    })
  const [way, back] = [new THREE.Vector3(), new THREE.Vector3()]
  return {
    live: (dt: number, { stool: at, tea, limb }: Needs) => {
      ones.forEach((one, i) => {
        const wanted = i ? tea && (limb?.much ?? 0) > 0.4 : at !== null
        one.much = THREE.MathUtils.clamp(one.much + (wanted ? dt * 5 : -dt * (i ? 5 : 1.6)), 0, 1)
        if (!one.much) return void (one.made && one.under.remove(one.made))
        const made = (one.made ??= one.make())
        if (!made.parent) one.under.add(made)
        const size = THREE.MathUtils.smoothstep(one.much, 0, 1)
        made.scale.setScalar(Math.max(0.001, size))
        if (!i) {
          made.position.setY(GROUND.y)
          if (at) {
            made.position.set(at.x, GROUND.y, at.z)
            made.rotation.y = at.yaw
          }
        } else if (limb) {
          // In the hollow of the right hand, and upright until it is at the mouth.
          way.copy(limb.way).normalize()
          back.copy(limb.back).normalize()
          const drinks = THREE.MathUtils.smoothstep(limb.at.y, -20, -14.5)
          made.position.copy(limb.at).addScaledVector(way, 10.5).addScaledVector(back, -5.6)
          made.position.y -= 3
          made.position.x *= -1
          made.rotation.set(-0.55 * drinks, 0, 0)
        }
      })
    },
    stop: () =>
      ones.forEach(({ made, under }) => {
        if (!made) return
        under.remove(made)
        free(made)
      }),
  }
}

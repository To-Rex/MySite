import * as THREE from 'three'
import { SHADED } from './menLight'
import { alive } from './menMove'

/** What the hats of `/men` are made with: cloth that has a picture of its own, and the needle that draws it. */

export interface Hat {
  root: THREE.Object3D
  /** How high its edge is at each depth: no hair grows over that. */
  edge: (z: number) => number
  /** Of a band, which has hair over it too: how broad it is; and whether it goes from ear to ear, with its edge so far forward and not so high. */
  band?: number
  across?: boolean
}

export const TURN = Math.PI * 2

/** Cloth of a hat, with a picture of its own or one colour, and what is raised on it. */
export function felt(o: { color?: string; map?: THREE.Texture; bump: THREE.Texture; deep: number; rough?: number; gold?: boolean; look?: THREE.MeshPhysicalMaterialParameters }): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ color: o.color ?? '#ffffff', map: o.map ?? null, bumpMap: o.bump, bumpScale: o.deep, roughness: o.rough ?? 0.9, side: THREE.DoubleSide, specularIntensity: 0.4, envMapIntensity: 0.7, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color('#5a6070'), ...o.look })
  material.onBeforeCompile = (shader) => {
    // What is seen of its inside lies in the dark of it.
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `float open = faceDirection > 0.0 ? 1.0 : 0.16;\n${SHADED('open')}`)
    // What stands out of the cloth is thread with gold wound about it.
    if (o.gold) shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = smoothstep(0.58, 0.8, texture2D(bumpMap, vBumpMapUv).g);\nroughnessFactor = mix(roughnessFactor, 0.36, metalnessFactor);')
  }
  return alive(material, o.gold ? 'gold' : 'hat')
}

export function made(...parts: [THREE.BufferGeometry, THREE.Material][]): THREE.Group {
  const root = new THREE.Group()
  for (const [geometry, material] of parts) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  return root
}

export const line = (pen: CanvasRenderingContext2D, x: number, y: number, toX: number, toY: number) => {
  pen.moveTo(x, y)
  pen.lineTo(toX, toY)
}

/** A weave so fine that it is only seen from near. */
export function weave(pen: CanvasRenderingContext2D, width: number, height: number, step: number) {
  pen.fillStyle = '#808080'
  pen.fillRect(0, 0, width, height)
  pen.lineWidth = step * 0.45
  pen.strokeStyle = '#8d8d8d'
  pen.beginPath()
  for (let x = -height; x < width; x += step) line(pen, x, height, x + height, 0)
  pen.stroke()
}

/** Rows of stitches: short strokes along a line. */
export function stitches(pen: CanvasRenderingContext2D, line: [number, number][], length: number, width: number, color: string) {
  pen.strokeStyle = color
  pen.lineWidth = width
  pen.lineCap = 'round'
  pen.setLineDash([length, length * 0.75])
  pen.beginPath()
  line.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)))
  pen.stroke()
  pen.setLineDash([])
}

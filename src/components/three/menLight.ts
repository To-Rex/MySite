import * as THREE from 'three'

/** Where the lamps of `/men` stand: for the scene that has them, and for hair, whose shader is its own and has to be told. */

export const KEY = new THREE.Vector3(22, 22, 52)
export const FILL = new THREE.Vector3(-40, 6, 30)
export const RIM = new THREE.Vector3(-22, 26, -40)

const UP = new THREE.Vector3(0, 1, 0)
/** The key lamp, carried round the head with whoever looks: seen from the side, the side is lit. */
export const carried = (azimuth: number, into: THREE.Vector3): THREE.Vector3 => into.copy(KEY).applyAxisAngle(UP, azimuth)

export const lamps = () => ({ key: { value: KEY.clone().normalize() }, fill: { value: FILL.clone().normalize() }, rim: { value: RIM.clone().normalize() } })

/** What light reaches a place that sees only so much of the room. */
export const SHADED = (open: string) => /* glsl */ `
  reflectedLight.indirectDiffuse *= ${open};
  reflectedLight.indirectSpecular *= ${open} * ${open};
  reflectedLight.directDiffuse *= 0.45 + 0.55 * smoothstep(0.0, 0.45, ${open});
  reflectedLight.directSpecular *= smoothstep(0.05, 0.5, ${open});`

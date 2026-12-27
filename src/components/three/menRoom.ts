import * as THREE from 'three'

/**
 * The person of `/men` walks, turns and dances, and is not moved for it: hair,
 * hats and shadows are all reckoned from a chest that stays where it is. So it
 * is the room that goes the other way, just before a picture is taken: the
 * camera, the lamps, the floor and what lies on it. That looks the same.
 */

/** Where the chest is in the room. */
export const STAND = { matrix: new THREE.Matrix4(), still: true }

const BACK = new THREE.Matrix4()

/** Has a scene do it. All that goes with the person is under `figure`. */
export function roomed(scene: THREE.Scene, figure: THREE.Object3D): () => void {
  let moved = false
  scene.onBeforeRender = (_gl, _scene, camera) => {
    if (STAND.still && !moved) return
    moved = !STAND.still
    BACK.copy(STAND.matrix).invert()
    const back = (it: THREE.Object3D) => void it.matrixWorld.premultiply(BACK)
    back(camera)
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    for (const child of scene.children) {
      if (child !== figure) child.traverse(back)
      if (!(child instanceof THREE.DirectionalLight)) continue
      child.target.updateMatrixWorld()
      back(child.target)
    }
    figure.traverse((it) => {
      // Off the head it is the room's, in a hand or on the floor (menLoose.ts).
      if ((it.userData.worn as { value: number } | undefined)?.value === 0) it.traverse(back)
    })
    scene.environmentRotation.setFromRotationMatrix(BACK)
  }
  return () => void (scene.onBeforeRender = () => {})
}

/** A place in the room as the person has it. */
export const asSeen = (place: THREE.Vector3) => (STAND.still ? place : place.applyMatrix4(BACK.copy(STAND.matrix).invert()))

/** Where a camera is for the person, once the room has been moved for this picture. */
export const eyeOf = (camera: THREE.Camera, into: THREE.Vector3) => into.setFromMatrixPosition(camera.matrixWorld)

import * as THREE from 'three'

/**
 * What moves all of the person of `/men` at once: the head turning on the neck
 * and the chest filling. Skin, hair, eyes, teeth and clothes each have a shader
 * of their own, and all of them ask here where a place at rest is now. The
 * shadows do not ask: they are looked up where the place was at rest, so that
 * they turn with the head and need not be drawn again for it.
 */

export const MOVE = {
  /** How the head stands, about the top of the neck. */
  nod: { value: new THREE.Matrix4() },
  /** From breathed out, 0, to breathed in, 1. */
  breath: { value: 0 },
}

export const MOVE_GLSL = /* glsl */ `
  uniform mat4 nod;
  uniform float breath;
  // How much a place goes with the head: all of the face, none of the shoulders, and of the neck more the higher.
  float ofHead(vec3 p) { return smoothstep(-13.0, -3.5, p.y + p.z * 0.45); }
  vec3 moved(vec3 p) {
    vec3 q = mix(p, (nod * vec4(p, 1.0)).xyz, ofHead(p));
    float chest = smoothstep(-10.0, -20.0, p.y) * smoothstep(-62.0, -36.0, p.y);
    q.y += breath * (0.1 * smoothstep(-62.0, -36.0, p.y) + 0.22 * chest);
    q.z += breath * 0.3 * chest * smoothstep(-2.0, 6.0, p.z);
    return q;
  }
  vec3 turned(vec3 n, vec3 p) { return normalize(mix(n, mat3(nod) * n, ofHead(p))); }
`

/**
 * Has a material's shader ask. `flesh` is for what also changes its shape:
 * `shift` is how far a corner has gone, in centimetres, and how much more open
 * to the light it lies there; `tilt` is how its normal has turned.
 */
export function alive<M extends THREE.Material>(material: M, name: string, flesh = false): M {
  const own = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, gl) => {
    own(shader, gl)
    Object.assign(shader.uniforms, MOVE)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MOVE_GLSL}\n${flesh ? 'attribute vec4 shift;\nattribute vec3 tilt;' : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${flesh ? 'objectNormal += tilt;' : ''}`)
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
        transformedNormal = (viewMatrix * vec4(turned(inverseTransformDirection(transformedNormal, viewMatrix), (modelMatrix * vec4(position, 1.0)).xyz), 0.0)).xyz;`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${flesh ? 'transformed += shift.xyz / length(modelMatrix[0].xyz);' : ''}`)
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = viewMatrix * vec4(moved((modelMatrix * vec4(transformed, 1.0)).xyz), 1.0);
        gl_Position = projectionMatrix * mvPosition;`,
      )
  }
  // Three tells programs apart by the text of the function above, which is one for all of them.
  material.customProgramCacheKey = () => `men ${name}`
  return material
}

/** The shadow of what changes its shape. */
export function fleshShade(): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 shift;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += shift.xyz / length(modelMatrix[0].xyz);')
  }
  return material
}

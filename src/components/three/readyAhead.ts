import { BackSide, DoubleSide, FrontSide, WebGLRenderTarget, type Material, type Mesh, type MeshStandardMaterial, type Object3D, type WebGLProgram, type WebGLRenderer } from 'three'

/**
 * Getting the graphics card ready for something it has never drawn, without
 * the page waiting for it.
 *
 * `compileAsync` sees to the half of it three knows about: the programs are
 * compiled on other threads, and nothing is asked of them until they are. Two
 * things are left that stop the page all the same, and on a first visit, with
 * nothing in the driver's cache, they stopped it for seconds at a time:
 *
 * — Whatever a shadow is drawn with is not in the scene, so it is not
 *   compiled with it, but by the first frame that draws the shadow, there and
 *   then (`shadowsToo`).
 * — The first time a program is drawn with, three asks it for its uniforms,
 *   and the answer waits for everything the card was handed before — which by
 *   then is the first draw of another new program, the slowest thing there is.
 *   So each is asked while the card has nothing to do (`primed`), and nothing
 *   is drawn ahead until the last such draw is over (`caughtUp`).
 */

/** Resolves once the card has done all it has been asked to so far. Nobody waits for it: it is looked in on. */
export function caughtUp(gl: WebGLRenderer): Promise<void> {
  const context = gl.getContext() as WebGL2RenderingContext
  const fence = context.fenceSync?.(context.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) return Promise.resolve()
  context.flush()
  return new Promise((resolve) => {
    const look = (): void => {
      if (!context.isContextLost() && context.getSyncParameter(fence, context.SYNC_STATUS) !== context.SIGNALED) {
        setTimeout(look, 12)
        return
      }
      context.deleteSync(fence)
      resolve()
    }
    setTimeout(look, 4)
  })
}

const asked = new WeakSet<WebGLProgram>()
const rest = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Resolves once every program three has made by now can be drawn with, having
 * had three read the uniforms of each: a few milliseconds at a time, with the
 * card idle. Even asking whether a program is compiled yet waits for whatever
 * the card was handed before, so that too is asked only once it has caught up.
 */
export async function primed(gl: WebGLRenderer, gone: () => boolean): Promise<void> {
  await caughtUp(gl)
  let since = performance.now()
  for (;;) {
    const program = gl.info.programs?.find((made) => !asked.has(made)) as (WebGLProgram & { isReady(): boolean }) | undefined
    if (!program || gone() || gl.getContext().isContextLost()) return
    const ready = program.isReady()
    if (ready) {
      asked.add(program)
      program.getUniforms()
    }
    if (ready && performance.now() - since < 6) continue
    await rest(ready ? 0 : 10)
    since = performance.now()
  }
}

/** The side of a thing its shadow is drawn from, as three has it. */
const CAST_FROM = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide } as const

/**
 * Runs `compile` with everything under `object` that has a material of its own
 * to cast a shadow with, now or by day, wearing that material, set up as three
 * sets it up to draw the shadow: once for the sun's, once for a lamp's. Into a
 * frame and not the screen, as a shadow is: a program is made for what it is
 * drawn into.
 */
export function shadowsToo(gl: WebGLRenderer, object: Object3D, compile: () => void): void {
  const before = gl.getRenderTarget()
  const frame = new WebGLRenderTarget(1, 1)
  gl.setRenderTarget(frame)
  for (const kind of ['customDepthMaterial', 'customDistanceMaterial'] as const) {
    const worn: [Mesh, Material | Material[]][] = []
    object.traverse((thing) => {
      const mesh = thing as Mesh
      const shadow = mesh[kind]
      if (!mesh.isMesh || !shadow || Array.isArray(mesh.material)) return
      const { material } = mesh
      // (As WebGLShadowMap.getDepthMaterial does: what a program is made for.)
      const { map = null, alphaMap = null } = material as MeshStandardMaterial
      Object.assign(shadow, { map, alphaMap })
      shadow.side = material.shadowSide ?? CAST_FROM[material.side]
      shadow.alphaTest = material.alphaToCoverage ? 0.5 : material.alphaTest
      worn.push([mesh, material])
      mesh.material = shadow
    })
    if (worn.length > 0) compile()
    for (const [mesh, material] of worn) {
      // The first time it draws with a material three looks for its program
      // again, under the number of lights lit by then, and makes another if
      // there are more or fewer. A shadow has no use for them: this is the one.
      const shadow = mesh.material as Material
      ;(gl.properties.get(shadow) as { __version?: number }).__version = shadow.version
      mesh.material = material
    }
  }
  gl.setRenderTarget(before)
  frame.dispose()
}

import { BackSide, BoxGeometry, Group, Mesh, MeshDepthMaterial, MeshDistanceMaterial, MeshStandardMaterial, type WebGLRenderer } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { ownShadow } from '@/components/three/evoAir'
import { primed, shadowsToo } from '@/components/three/readyAhead'

/** As much of a renderer as is asked anything here. */
function fakeGl(programs: object[] = []) {
  const known = new Map<object, { __version?: number }>()
  const gl = {
    info: { programs },
    getContext: () => ({ isContextLost: () => false }),
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    properties: {
      get: (thing: object) => {
        if (!known.has(thing)) known.set(thing, {})
        return known.get(thing)!
      },
    },
  }
  return gl as typeof gl & WebGLRenderer
}

describe('shadowsToo', () => {
  it('builds what each thing casts its shadow with, and leaves everything as it was', () => {
    const material = new MeshStandardMaterial({ alphaToCoverage: true })
    const caster = new Mesh(new BoxGeometry(), material)
    const plain = new Mesh(new BoxGeometry(), material)
    ownShadow(caster)
    const object = new Group().add(caster, plain)
    const gl = fakeGl()
    const worn: unknown[] = []
    shadowsToo(gl, object, () => {
      expect(plain.material).toBe(material)
      worn.push(caster.material)
    })
    expect(worn[0]).toBeInstanceOf(MeshDepthMaterial)
    expect(worn[1]).toBeInstanceOf(MeshDistanceMaterial)
    expect(worn).toHaveLength(2)
    expect(caster.material).toBe(material)
    const depth = caster.customDepthMaterial!
    // What three sets on it before it draws with it: anything else is another program.
    expect(depth.side).toBe(BackSide)
    expect(depth.alphaTest).toBe(0.5)
    expect((gl.properties.get(depth) as { __version?: number }).__version).toBe(depth.version)
    expect(gl.setRenderTarget).toHaveBeenLastCalledWith(null)
  })
})

describe('primed', () => {
  const program = (readyAfter: number) => {
    let asked = 0
    return { isReady: vi.fn(() => asked++ >= readyAfter), getUniforms: vi.fn() }
  }

  it('waits for each program to be compiled, and asks each for its uniforms once', async () => {
    const programs = [program(0), program(2)]
    const gl = fakeGl(programs)
    await primed(gl, () => false)
    await primed(gl, () => false)
    for (const one of programs) expect(one.getUniforms).toHaveBeenCalledTimes(1)
  })

  it('stops when whoever asked has gone', async () => {
    const never = program(Infinity)
    let gone = false
    setTimeout(() => (gone = true), 30)
    await primed(fakeGl([never]), () => gone)
    expect(never.getUniforms).not.toHaveBeenCalled()
  })
})

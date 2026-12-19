import { CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, PointLight, SRGBColorSpace } from 'three'
import type { CreatureDetail } from './creatures'
import type { Air, Arrivals } from './evoAir'
import { Figure } from './evoCast'
import { ROOM, SCREEN, SEAT, WHEN } from './evoHome'
import { hash2 } from './evoLand'
import { applyPose, createPose, deskPose } from './evoRig'
import { LAPTOP, PENDANT } from './evoStairs'
import type { Beat, Part } from './evoWalk'

/**
 * Who the walk ends with: somebody at a desk on the third floor, typing, and
 * what is on their screens.
 *
 * The room round them — the stairs up to it, its walls and all that stands in
 * it — is `evoStairs.ts`'s. The camera comes in through the door, round behind
 * the chair and over a shoulder, and ends inside the monitor, which is the
 * colour of the page, because the page is what is on it.
 */

/** Lines of something being written: not text, the look of text. */
function drawEditor(canvas: HTMLCanvasElement, paper: string, ink: string, accent: string): void {
  const g = canvas.getContext('2d')
  if (!g) return
  const { width: w, height: h } = canvas
  g.fillStyle = paper
  g.fillRect(0, 0, w, h)
  const dim = (alpha: number) => {
    g.globalAlpha = alpha
    g.fillStyle = ink
  }
  // A strip of files down the left, tabs along the top.
  dim(0.05)
  g.fillRect(0, 0, w * 0.17, h)
  g.fillRect(0, 0, w, h * 0.055)
  for (let i = 0; i < 13; i++) {
    dim(i === 4 ? 0.5 : 0.2)
    g.fillRect(w * 0.025 + (i % 3 === 0 ? 0 : w * 0.015), h * (0.1 + i * 0.045), w * (0.05 + hash2(i, 3) * 0.07), h * 0.012)
  }
  const palette = [ink, accent, '#7fa7c9', '#9bbf8a', ink, '#c98f7f']
  let indent = 0
  for (let row = 0; row < 26; row++) {
    const y = h * (0.1 + row * 0.033)
    if (hash2(row, 7) < 0.14) continue
    indent = Math.max(0, Math.min(4, indent + (hash2(row, 11) < 0.3 ? 1 : hash2(row, 13) < 0.3 ? -1 : 0)))
    let x = w * (0.2 + indent * 0.022)
    const words = 2 + Math.floor(hash2(row, 17) * 5)
    for (let k = 0; k < words; k++) {
      const len = w * (0.02 + hash2(row * 9 + k, 19) * 0.085)
      g.globalAlpha = 0.34 + hash2(row * 9 + k, 23) * 0.4
      g.fillStyle = palette[Math.floor(hash2(row * 9 + k, 29) * palette.length)] ?? ink
      g.fillRect(x, y, len, h * 0.013)
      x += len + w * 0.012
      if (x > w * 0.82) break
    }
  }
  g.globalAlpha = 1
}

export function createStudio(air: Air & Arrivals, detail: CreatureDetail, bump: number, coat: number): Part & { setPaper(paper: string, ink: string, accent: string): void } {
  const root = new Group()
  const disposers: (() => void)[] = []
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    disposers.push(() => thing.dispose())
    return thing
  }

  // ---- what is on the screens ------------------------------------------------
  /** A page of it, on a screen this big; everything on the desk faces away from the street. */
  const screen = (width: number, height: number, wide: number, high: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = wide
    canvas.height = high
    const page = keep(new CanvasTexture(canvas))
    page.colorSpace = SRGBColorSpace
    const mesh = new Mesh(keep(new PlaneGeometry(width, height)), keep(new MeshBasicMaterial({ map: page, toneMapped: false })))
    return { canvas, page, mesh }
  }
  const monitor = screen(SCREEN.width, SCREEN.height, 1024, 600)
  monitor.mesh.position.set(SCREEN.x, SCREEN.y, SCREEN.z)
  monitor.mesh.rotation.y = Math.PI
  // The laptop's leans back, so it is hung on something that has been turned round.
  const laptop = screen(LAPTOP.width - 0.03, LAPTOP.height - 0.03, 512, 340)
  const lid = new Group()
  lid.position.set(LAPTOP.x, LAPTOP.y, LAPTOP.z)
  lid.rotation.y = Math.PI
  laptop.mesh.rotation.x = -LAPTOP.lean
  laptop.mesh.position.set(0, (LAPTOP.height / 2) * Math.cos(LAPTOP.lean), -(LAPTOP.height / 2) * Math.sin(LAPTOP.lean) + 0.004)
  lid.add(laptop.mesh)
  root.add(monitor.mesh, lid)

  // ---- light: for whoever is sitting there; the room works out its own --------
  const lamp = keep(new PointLight(PENDANT.color, PENDANT.power, PENDANT.reach, PENDANT.decay))
  lamp.position.set(PENDANT.x, PENDANT.y, PENDANT.z)
  // The screen's own light, on the face in front of it.
  const glow = keep(new PointLight('#bcd0ff', 1.6, 3.2, 1.8))
  glow.position.set(SCREEN.x + 0.25, SCREEN.y, SCREEN.z - 0.4)
  root.add(lamp, glow)

  // ---- whoever it is -------------------------------------------------------
  const person = new Figure('modern', air, { detail, look: 'modern', bump, shadows: false, coat })
  root.add(person.group)
  disposers.push(() => person.dispose())
  const pose = createPose()

  return {
    object: root,
    // The one at the desk is the end of the walk.
    ready: (p) => p < 0.86 || person.ready,
    setPaper(sheet, ink, accent) {
      for (const { canvas, page } of [monitor, laptop]) {
        drawEditor(canvas, sheet, ink, accent)
        page.needsUpdate = true
      }
      // A pale page lights the face more than a dark one does.
      glow.color.set(sheet).lerp(new Color('#bcd0ff'), 0.6)
    },
    update(beat: Beat) {
      // Nobody sees into it before the door is opened.
      const seen = beat.p > WHEN.landing - 0.004
      root.visible = seen
      if (!seen) return
      person.group.visible = person.ready
      if (person.byName && person.frame) {
        person.uniforms.uLight.value.setRGB(0, 0, 0)
        // Facing the desk, which is to say the street.
        person.place(SEAT.x, SEAT.z + 0.02, Math.PI / 2, ROOM.floor)
        applyPose(person.byName, deskPose(pose, beat.t), person.frame)
        person.seen(beat.camera.position.distanceTo(person.group.position))
      }
    },
    dispose() {
      for (const dispose of disposers) dispose()
    },
  }
}

import { CONCRETE, FLOOD, RED, STEEL, SURFACE, glsl, type Mass, type Profile } from './evoMass'
import { TV_TOWER } from './evoStreet'

/**
 * The television tower: 375 metres, a trunk of open steelwork held a quarter
 * of the way up by three leaning legs, two groups of round decks, and a mast
 * in red and white.
 *
 * It is only ever seen from six hundred metres off, where a metre is three
 * pixels. The steelwork is not modelled bar by bar, then, but worked out in
 * the fragment shader (`TOWER_GLSL`): the posts, hoops and crossed braces of
 * the near side, through the gaps the lift shaft, and past that the braces of
 * the far side with the sky behind them — each where the line of sight really
 * meets it, so the two sides slide over one another as one walks by.
 */

/** The ground the tower stands on: the level skirt of the ranges, below the plain. */
const TOWER_FOOT = -6
/** The stretches of the trunk that are open steelwork: from what height to what height. */
export const TRUSSES = [
  [TOWER_FOOT, 91.4],
  [119, 207.6],
  [228.6, 290],
] as const
/** Its outline from the ground to the tip, as built: radius and height in metres, for a tower of 375. */
export const TOWER_PROFILE: Profile = [
  [9.5, TOWER_FOOT],
  [8.4, 30],
  [7.6, 60],
  [7.0, 91.4],
  // The lower decks: a ribbed funnel, three glazed floors each leaning out over the one below, a roof.
  [7.5, 91.4],
  [7.5, 92.6],
  [11.4, 97],
  [12.7, 97],
  [12.7, 97.7],
  [11.7, 97.7],
  [12.4, 101.3],
  [13.1, 101.3],
  [13.1, 102],
  [12.1, 102],
  [12.8, 105.6],
  [13.5, 105.6],
  [13.5, 106.3],
  [12.4, 106.3],
  [12.9, 109.5],
  [13.6, 109.5],
  [13.6, 110.3],
  [9.2, 111.2],
  [9.2, 114.8],
  [10, 114.8],
  [10, 115.4],
  [6.6, 117.4],
  [6.6, 119],
  [5.9, 160],
  [5.2, 207.6],
  // The upper ones: three open platforms round a drum, for the transmitters.
  [5.6, 207.6],
  [5.6, 208.6],
  [8, 211],
  [8, 211.7],
  [5.9, 211.7],
  [5.9, 214.6],
  [7.8, 214.6],
  [7.8, 215.3],
  [5.7, 215.3],
  [5.7, 218.2],
  [7.4, 218.2],
  [7.4, 218.9],
  [5.3, 218.9],
  [5.3, 221.6],
  [6.1, 221.6],
  [6.1, 222.2],
  [3.2, 226.6],
  [2.8, 228.6],
  [2.4, 290],
  [2.9, 290],
  [2.9, 290.8],
  [1.5, 291.4],
  [1.3, 340],
  [1.7, 340],
  [1.7, 340.7],
  [0.8, 341.4],
  [0.5, 372],
  [0, 375],
]
/** Where its red lights are: how far out from the axis, and how high. */
const TOWER_LIGHTS: Profile = [
  [13.4, 111.6],
  [8, 212.6],
  [3, 292],
  [1.8, 342],
  [0, 376],
]
/** The railings round its decks: how far out, and the height they stand at. */
const RAILS: Profile = [
  [13.4, 110.3],
  [9.8, 115.4],
  [7.9, 211.7],
  [7.7, 215.3],
  [7.3, 218.9],
]

/** A ball, as a profile. */
export const ball = (r: number): Profile => [-1, -0.6, 0, 0.6, 1].map((s) => [Math.sqrt(Math.max(0, 1 - s * s)) * r, s * r + r] as const)

export function tower(m: Mass): void {
  const { x, z, height } = TV_TOWER
  m.rising(TOWER_FOOT, height + 3 - TOWER_FOOT, 0.42, 0.5, FLOOD.tower)
  const round = (a: number, r: number) => [x + Math.cos(a) * r, z + Math.sin(a) * r] as const
  // The three legs, leaning in to hold the trunk a quarter of the way up, each on its block of concrete.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5
    const [fx, fz] = round(a, 43.5)
    const [tx, tz] = round(a, 6.6)
    m.tube(fx, TOWER_FOOT, fz, tx, 92, tz, 3.5, 2.2, 12, STEEL, 0.15, SURFACE.leg)
    m.lathe(fx, fz, TOWER_FOOT, [[6, 0], [5.4, 3.4], [0, 3.6]], 10, SURFACE.stone, CONCRETE, { crisp: true, extra: 0.05 })
  }
  m.lathe(x, z, 0, TOWER_PROFILE, 28, SURFACE.shaft, STEEL, { crisp: true })
  // 'extra' 1 is a railing: posts and two rails, and the rest of it air.
  for (const [r, y] of RAILS) m.lathe(x, z, 0, [[r, y], [r, y + 1.5]], 28, SURFACE.shaft, STEEL, { crisp: true, extra: 1 })

  // What it is for: dishes on the roof of the lower decks, panels up the four sides of the mast, rods above them.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2
    const [ax, az] = round(a, 9.1)
    const [bx, bz] = round(a, 10.9)
    const [cx, cz] = round(a, 11)
    const y = 112.6 + (i % 3) * 0.5
    m.tube(ax, y, az, bx, y + 0.2, bz, 0.35, i % 2 ? 1.5 : 1.1, 10, STEEL, 0.3)
    m.tube(bx, y + 0.2, bz, cx, y + 0.22, cz, i % 2 ? 1.5 : 1.1, 0.02, 10, STEEL, 0.3)
  }
  for (let level = 0; level < 9; level++) {
    const y = 232 + level * 6.3
    const r = 2.75 - level * 0.04
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      m.box(x + dx * r, z + dz * r, dx ? 0.5 : 1.7, dz ? 0.5 : 1.7, y, y + 4.2, SURFACE.stone, STEEL, STEEL, SURFACE.stone, 0.3)
    }
  }
  for (let level = 0; level < 7; level++) {
    const y = 296 + level * 6.2
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + level * 0.4
      const [bx, bz] = round(a, 3.1)
      m.tube(x, y, z, bx, y, bz, 0.16, 0.16, 5, STEEL, 0.3)
      m.tube(bx, y - 1.1, bz, bx, y + 1.1, bz, 0.2, 0.2, 5, STEEL, 0.3)
    }
  }

  // Red lights, for whatever flies: a ring of three at each change of width and one on the tip.
  TOWER_LIGHTS.forEach(([out, y], n) => {
    const count = out > 0 ? 3 : 1
    for (let i = 0; i < count; i++) {
      const [lx, lz] = round((i / count) * Math.PI * 2 + n, out)
      m.lathe(lx, lz, y - 1, ball(1), 6, SURFACE.beacon, RED, { extra: n * 1.7 })
    }
  })
}

const open = TRUSSES.map(([from, to]) => `(y > ${from.toFixed(1)} && y < ${to.toFixed(1)})`).join(' || ')

/** The trunk, the decks, the mast and the legs. Needs the square's palette and `WARM`, `COOL` before it. */
export const TOWER_GLSL = /* glsl */ `
  const vec2 TOWER_AXIS = vec2(${TV_TOWER.x.toFixed(1)}, ${TV_TOWER.z.toFixed(1)});
  const vec3 MAST_RED = ${glsl(RED)};

  // How much of a pixel 'px' metres across a bar covers: 'd' from its middle, half as wide as 'w'.
  float evoBar(float d, float w, float px) {
    return clamp((w - abs(d)) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / px + 0.15);
  }

  // The steelwork of one side of the trunk, unrolled: posts, hoops, and a pair of braces crossed in every bay.
  float evoTruss(float turn, float y, float r, float tall, float posts, float px) {
    vec2 bay = vec2(6.2831853 * r / posts, tall);
    vec2 q = vec2(turn * posts, y / tall);
    vec2 c = (fract(q) - 0.5) * bay;
    float slim = r * 0.032;
    float bars = evoBar(bay.x * 0.5 - abs(c.x), slim * 1.35, px);
    bars = max(bars, evoBar(bay.y * 0.5 - abs(c.y), slim * 1.1, px));
    float lean = bay.x * bay.y / length(bay);
    float a = abs(c.x / bay.x - c.y / bay.y) * lean;
    float b = abs(c.x / bay.x + c.y / bay.y) * lean;
    return max(bars, max(evoBar(a, slim * 0.8, px), evoBar(b, slim * 0.8, px)));
  }

  void evoShaft(vec2 uv, float rail, vec3 view, inout vec3 n, inout vec3 albedo, inout float gloss, inout vec3 emit, inout float occ, inout float alpha) {
    float y = uv.y;
    float px = max(fwidth(y), 0.02);
    vec3 paint = STEEL;
    if (y > 228.6) paint = mod(floor((y - 228.6) / 14.7), 2.0) < 0.5 ? MAST_RED : WHITE;
    if (rail > 0.5) {
      float up = fract((y - ${RAILS[0]![1].toFixed(1)}) * 2.0);
      alpha = 0.34 + 0.3 * step(0.7, up);
      return;
    }
    if (${open}) {
      vec2 c = vEvoWorld.xz - TOWER_AXIS;
      float r = length(c);
      float level = max(length(view.xz), 1e-3);
      vec2 dir = view.xz / level;
      float b = dot(c, dir);
      // The same line of sight where it leaves the trunk again.
      float through = max(-2.0 * b, 0.0);
      vec2 past = c + dir * through;
      bool mast = y > 228.0;
      float posts = mast ? 8.0 : 12.0;
      float tall = mast ? 2.1 : 5.6;
      float near = evoTruss(atan(c.y, c.x) / 6.2831853, y, r, tall, posts, px);
      float yFar = y + view.y / level * through;
      float far = evoTruss(atan(past.y, past.x) / 6.2831853, yFar, r, tall, posts, px);
      // Up the middle of it the lifts, in their own shaft.
      float bore = r * (mast ? 0.3 : 0.46);
      float miss = sqrt(max(r * r - b * b, 0.0));
      float core = clamp((bore - miss) / px + 0.5, 0.0, 1.0);
      float reach = -b - sqrt(max(bore * bore - miss * miss, 0.0));
      vec2 side = normalize(c + dir * reach);
      float yCore = y + view.y / level * reach;
      vec3 shaft = STEEL * 0.62 * (0.84 + 0.16 * step(0.14, fract(yCore / 4.0)));
      // Nearest first: what each layer leaves uncovered, the next one shows in.
      float w1 = near;
      float w2 = (1.0 - near) * core;
      float w3 = (1.0 - near) * (1.0 - core) * far;
      alpha = w1 + w2 + w3;
      float all = max(alpha, 1e-3);
      albedo = (paint * w1 + shaft * w2 + paint * 0.55 * w3) / all;
      n = normalize(n * w1 + vec3(side.x, 0.0, side.y) * w2 - vec3(past.x / r, 0.0, past.y / r) * w3 + vec3(0.0, 1e-3, 0.0));
      occ = (w1 + 0.62 * w2 + 0.7 * w3) / all;
      gloss = 0.3 * w1 / all;
      // After dark the shaft is lit from inside the steelwork, and the steelwork is drawn against it.
      if (!mast) emit += COOL * vec3(0.5, 0.78, 1.0) * uLamps * (0.5 * w2 * (0.65 + 0.35 * step(0.14, fract(yCore / 4.0))) + 0.16 * w3 + 0.05 * w1) / all;
      return;
    }
    float ribs = uv.x * 56.0;
    float fine = smoothstep(0.3, 1.0, fwidth(ribs));
    albedo = paint * (0.92 + 0.08 * step(0.1, fract(y / 9.0)));
    gloss = 0.3;
    if (y > 92.6 && y < 97.0) {
      // The funnel under the lower decks, ribbed, and in the shade of them.
      albedo *= 0.72 + 0.3 * mix(step(0.28, fract(ribs)), 0.72, fine);
      occ = mix(0.85, 0.5, (y - 92.6) / 4.4);
    }
    bool lower = y > 97.7 && y < 109.5;
    bool upper = y > 211.7 && y < 221.6;
    if (lower) {
      float floorAt = y < 101.3 ? 97.7 : y < 105.6 ? 102.0 : 106.3;
      float v = (y - floorAt) / 3.5;
      float frame = mix(step(0.1, fract(ribs)), 0.9, fine);
      float pane = step(0.1, v) * frame;
      float lit = 0.45 + 0.55 * evoHash(vec2(floor(ribs * 0.5), floorAt));
      albedo = mix(STEEL, GLASS, pane);
      gloss = mix(0.3, 0.95, pane);
      occ = mix(1.0, 0.45, smoothstep(0.5, 1.0, v));
      emit += WARM * pane * uLamps * 1.7 * lit * (0.5 + 0.8 * v);
    } else if (upper) {
      // Round the drum of the upper ones, the transmitters' cabinets.
      float part = evoHash(vec2(floor(uv.x * 28.0), floor(y / 3.5)));
      albedo = mix(STEEL, vec3(0.16, 0.17, 0.19), step(0.45, part)) * 0.8;
      occ = 0.6;
      emit += WARM * step(0.8, part) * uLamps * 1.1;
    } else if (y > 90.0 && y < 120.0 || y > 206.0 && y < 224.0) {
      // The edges of the decks carry a line of light.
      emit += vec3(0.45, 0.75, 1.0) * uLamps * 0.85 * step(abs(n.y), 0.5);
    }
  }

  // A leg: a steel tube in welded lengths, a stiffening ring at every joint, braced along its sides.
  void evoLeg(vec2 uv, vec2 dim, inout vec3 albedo, inout float occ) {
    float px = max(fwidth(uv.y), 0.02);
    float bars = evoTruss(uv.x, uv.y, dim.x * 0.85, 7.4, 6.0, px);
    albedo = mix(STEEL * 0.5, STEEL, bars);
    occ = mix(0.62, 1.0, bars);
  }
`

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  SRGBColorSpace,
  ShaderMaterial,
  Vector3,
} from 'three'
import { AIR_PARS, EVO_NOISE, type Air } from './evoAir'
import { CASE, FLOOD, GOLD, GRANITE, MARBLE, Mass, POLE, STEEL, SURFACE, TURQUOISE, glsl, lin } from './evoMass'
import { MOSQUE_GLSL, mosque } from './evoMosque'
import { CITY_LIGHT_GLSL, FLAG, FOUNTAIN, HOTEL, LAMP_GAP, ROAD, STREET_GLSL, STREET_Z, crossingHeld } from './evoStreet'
import { SUN_SHADOW_GLSL, createSunShadow } from './evoSunShadow'
import { TOWER_GLSL, ball, tower } from './evoTower'
import type { Beat, Part } from './evoWalk'

/**
 * What makes the street at the end of the walk a street in Tashkent.
 *
 * The blocks either side of it could be in a good many cities. These could
 * not: the television tower on its three legs, a white mosque with a
 * turquoise dome at the back of a square, the flag, a fountain, and the name
 * on the roof of the hotel. It is a Tashkent put together out of its
 * landmarks, not a map of it — they do not stand this close to one another.
 *
 * Everything that stands still is one mesh and one program. Each surface
 * carries what kind of thing it is and where on itself a point lies, in
 * metres, and the fragment shader draws marble, tilework, lattices and lit
 * windows from that — the same way `evoCity.ts` draws a block of flats from a
 * box. Nothing here takes one of three's lights: the sun, the sky, the
 * street's lamps and the floodlights are all worked out in the shader, so
 * there is one program however the walk is lit and nothing to rehearse.
 */
function fountain(m: Mass): void {
  const { x, z, r } = FOUNTAIN
  m.rising(0, 2, 0.82, 0.14, FLOOD.street)
  // The rim of the basin, and inside it a bowl on a stem that the jets fall into.
  m.lathe(x, z, 0, [[r + 0.6, 0], [r + 0.6, 0.42], [r + 0.42, 0.56], [r + 0.06, 0.56], [r, 0.44], [r, 0.1]], 48, SURFACE.stone, MARBLE, { crisp: true, extra: 0.4 })
  m.lathe(x, z, 0, [[1.0, 0.1], [0.7, 0.7], [0.55, 1.1], [1.9, 1.52], [2.2, 1.74], [2.04, 1.74], [1.9, 1.6]], 32, SURFACE.stone, MARBLE, { crisp: true, extra: 0.4 })
}

function flagpole(m: Mass): void {
  m.rising(0, FLAG.pole + 1, 0.8, 0.18, FLOOD.street)
  m.lathe(FLAG.x, FLAG.z, 0, [[0.95, 0], [0.95, 0.5], [0.62, 0.5], [0.62, 0.9], [0.2, 0.9], [0.17, 1.2], [0.1, FLAG.pole]], 12, SURFACE.stone, POLE, { crisp: true, extra: 0.6 })
  m.lathe(FLAG.x, FLAG.z, FLAG.pole - 0.04, ball(0.24), 10, SURFACE.stone, GOLD, { extra: 0.9 })
}

/** The lamp posts the crossing's lights hang on: the one on the far kerb before the square, the one on the near kerb past it. */
export const SIGNAL_POSTS = {
  far: { x: Math.floor(390 / LAMP_GAP) * LAMP_GAP, z: STREET_Z - ROAD - 0.5 },
  near: { x: Math.floor(390 / LAMP_GAP) * LAMP_GAP + LAMP_GAP / 2, z: STREET_Z + ROAD + 0.5 },
} as const

function signals(m: Mass): void {
  m.rising(0, 4.2, 0.86, 0.1, FLOOD.street)
  const head = (cx: number, cz: number, y0: number, wide: number, high: number, facing: 'east' | 'west' | 'south', extra: number): void => {
    const x0 = cx - wide / 2
    const x1 = cx + wide / 2
    const z0 = cz - wide / 2
    const z1 = cz + wide / 2
    const y1 = y0 + high
    const kindOf = (side: string) => (side === facing ? SURFACE.signal : SURFACE.stone)
    m.wall(x0, z1, x1, z1, y0, y1, kindOf('south'), CASE, extra)
    m.wall(x1, z1, x1, z0, y0, y1, kindOf('east'), CASE, extra)
    m.wall(x1, z0, x0, z0, y0, y1, SURFACE.stone, CASE, extra)
    m.wall(x0, z0, x0, z1, y0, y1, kindOf('west'), CASE, extra)
    m.slab(x0, z0, x1, z1, y1, CASE)
  }
  const { far, near } = SIGNAL_POSTS
  // For the traffic coming each way, three lamps; for whoever is waiting to cross, two.
  head(far.x, far.z + 0.34, 3.1, 0.34, 0.96, 'east', 0)
  head(near.x, near.z - 0.34, 3.1, 0.34, 0.96, 'west', 0)
  head(far.x + 0.34, far.z, 2.3, 0.3, 0.62, 'south', 1)
}

/** Everything of the square and the skyline that stands still, as one pile. */
export function buildTashkent(): Mass {
  const m = new Mass()
  tower(m)
  mosque(m)
  fountain(m)
  flagpole(m)
  signals(m)
  return m
}

// ----------------------------------------------------------------- shaders

/** The street's light and the sky's, for a surface that takes none of three's: the landmarks, and the way into the last building. */
export const LIGHT_PARS = /* glsl */ `
  uniform vec3 uLight;
  uniform vec3 uLightDir;
  uniform vec3 uAmbient;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform float uLamps;
  uniform float uTime;
  ${EVO_NOISE}
  ${STREET_GLSL}
  ${CITY_LIGHT_GLSL}

  // How much of the light that falls on these comes back, set by eye against
  // the ground they stand on and the blocks they stand among.
  const float DAY = 0.52;

  vec3 evoSkyAt(vec3 dir) {
    return mix(uHorizon, uZenith, clamp(dir.y * 1.4 + 0.15, 0.0, 1.0));
  }

  // The sun or the moon and the sky on a surface, and what a polished one shows of both.
  vec3 evoDaylight(vec3 albedo, vec3 n, vec3 view, float gloss, float occ) {
    float sunward = max(dot(n, uLightDir), 0.0);
    vec3 sky = uAmbient * (0.4 + 0.6 * (0.5 + 0.5 * n.y)) * occ;
    vec3 lit = albedo * DAY * (sky + uLight * sunward);
    vec3 halfway = normalize(uLightDir - view);
    lit += uLight * pow(max(dot(n, halfway), 0.0), mix(18.0, 260.0, gloss)) * gloss * 0.4 * step(0.001, sunward);
    float fresnel = pow(1.0 - max(dot(-view, n), 0.0), 4.0);
    lit += evoSkyAt(reflect(view, n)) * fresnel * gloss * 0.4 * occ;
    return lit;
  }
`

const MASS_VERT = /* glsl */ `
  attribute vec4 aSurface;
  attribute vec3 aDim;
  attribute vec3 aTint;
  attribute vec4 aGrow;
  uniform float uCity;
  varying vec3 vEvoWorld;
  varying vec3 vNormal;
  varying vec4 vSurface;
  varying vec3 vDim;
  varying vec3 vTint;
  varying float vRise;
  void main() {
    // Up out of the ground on its own beat, top first, as the blocks' roofs
    // come: lifted whole and not stretched, or a dome on its way up is a dish.
    float rise = smoothstep(aGrow.z, aGrow.z + aGrow.w, uCity);
    vec3 at = position;
    at.y -= (1.0 - rise) * aGrow.y;
    vRise = at.y - aGrow.x;
    vEvoWorld = at;
    vNormal = normal;
    vSurface = aSurface;
    vDim = aDim;
    vTint = aTint;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`

/** The same rise for the sun's shadow map, so a dome on its way up casts the shadow of where it is. */
const MASS_DEPTH_VERT = /* glsl */ `
  attribute vec4 aGrow;
  uniform float uCity;
  void main() {
    float rise = smoothstep(aGrow.z, aGrow.z + aGrow.w, uCity);
    vec3 at = position;
    at.y -= (1.0 - rise) * aGrow.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`

const MASS_FRAG = /* glsl */ `
  #define EVO_FRAGMENT
  uniform float uHeld;
  varying vec3 vNormal;
  varying vec4 vSurface;
  varying vec3 vDim;
  varying vec3 vTint;
  varying float vRise;
  ${LIGHT_PARS}
  ${SUN_SHADOW_GLSL}

  // The part of what 'evoDaylight' gives that is the sun's, to take back where it is in shadow.
  vec3 evoSunPart(vec3 albedo, vec3 n, vec3 view, float gloss) {
    float sunward = max(dot(n, uLightDir), 0.0);
    vec3 halfway = normalize(uLightDir - view);
    return albedo * DAY * uLight * sunward + uLight * pow(max(dot(n, halfway), 0.0), mix(18.0, 260.0, gloss)) * gloss * 0.4 * step(0.001, sunward);
  }

  const vec3 MARBLE = ${glsl(MARBLE)};
  const vec3 GRANITE = ${glsl(GRANITE)};
  const vec3 WHITE = ${glsl(lin(0.94, 0.93, 0.89))};
  const vec3 TURQ = ${glsl(TURQUOISE)};
  const vec3 TURQ_DEEP = ${glsl(lin(0.05, 0.47, 0.55))};
  const vec3 TURQ_PALE = ${glsl(lin(0.2, 0.74, 0.76))};
  const vec3 COBALT = ${glsl(lin(0.08, 0.2, 0.55))};
  const vec3 OCHRE = ${glsl(lin(0.85, 0.66, 0.24))};
  const vec3 GLASS = ${glsl(lin(0.08, 0.11, 0.16))};
  const vec3 WALNUT = ${glsl(lin(0.3, 0.17, 0.09))};
  const vec3 STEEL = ${glsl(STEEL)};
  const vec3 WARM = vec3(1.0, 0.72, 0.38);
  const vec3 COOL = vec3(0.8, 0.92, 1.0);

  ${MOSQUE_GLSL}
  ${TOWER_GLSL}

  // A lamp head at the crossing: three lamps for the traffic, two for whoever is on foot.
  void evoSignal(vec2 uv, vec2 dim, float walk, inout vec3 albedo, inout float gloss, inout vec3 emit) {
    albedo = vec3(0.012);
    gloss = 0.3;
    float count = walk > 0.5 ? 2.0 : 3.0;
    float cell = dim.y / count;
    float i = floor(uv.y / cell);
    vec2 c = vec2(uv.x - dim.x * 0.5, uv.y - (i + 0.5) * cell);
    float disc = 1.0 - smoothstep(0.34, 0.42, length(c) / cell);
    vec3 red = vec3(1.0, 0.07, 0.04);
    vec3 amber = vec3(1.0, 0.55, 0.05);
    vec3 green = vec3(0.08, 1.0, 0.35);
    float stop = smoothstep(0.5, 0.6, uHeld);
    float warn = smoothstep(0.06, 0.12, uHeld) * (1.0 - stop);
    float cross = smoothstep(0.7, 0.78, uHeld);
    vec3 lamp;
    float on;
    if (walk > 0.5) {
      lamp = i > 0.5 ? red : green;
      on = i > 0.5 ? 1.0 - cross : cross;
    } else {
      lamp = i > 1.5 ? red : i > 0.5 ? amber : green;
      on = i > 1.5 ? stop : i > 0.5 ? warn : (1.0 - stop) * (1.0 - warn);
    }
    albedo = mix(albedo, lamp * 0.04, disc);
    emit += lamp * disc * on * 3.4;
  }

  void main() {
    // Whatever of it has not come up yet is under the ground.
    if (vRise < -2.2) discard;
    float kind = vSurface.x;
    vec2 uv = vSurface.yz;
    vec3 n = normalize(vNormal);
    vec3 view = normalize(vEvoWorld - cameraPosition);
    vec3 albedo = vTint;
    float gloss = vSurface.w;
    vec3 emit = vec3(0.0);
    float occ = 1.0;
    float alpha = 1.0;
    if (kind < 0.5) {
      albedo *= 0.93 + 0.12 * evoNoise(vEvoWorld.xz * 1.7 + vEvoWorld.y * 2.3);
      if (n.y > 0.9 && vDim.z > 0.5 && vDim.z < 1.5) {
        // Paved in big squares of stone.
        vec2 flag = fract(vEvoWorld.xz / 1.2);
        float px = fwidth(vEvoWorld.x) + fwidth(vEvoWorld.z);
        albedo *= 1.0 - 0.3 * (1.0 - smoothstep(0.008, 0.02 + px, min(min(flag.x, 1.0 - flag.x), min(flag.y, 1.0 - flag.y)))) * (1.0 - smoothstep(0.1, 0.5, px));
      }
    } else if (kind < 1.5) {
      albedo = evoMarble(uv, fwidth(uv.x) + fwidth(uv.y), gloss);
    } else if (kind < 2.5) {
      float px = fwidth(uv.x) + fwidth(uv.y);
      albedo = abs(vSurface.w - 1.0) < 0.01 ? evoScroll(uv / vDim.y, px / vDim.y) : evoTiles(uv / 0.4, px / 0.4);
      gloss = 0.65;
    } else if (kind < 3.5) {
      evoDome(uv, vDim.xy, albedo, gloss);
    } else if (kind < 4.5) {
      evoSpandrel(uv, vDim.xy, vSurface.w, albedo, gloss);
    } else if (kind < 5.5) {
      evoMinaret(uv, vSurface.w, albedo, gloss, occ, alpha);
    } else if (kind < 6.5) {
      evoShaft(uv, vSurface.w, view, n, albedo, gloss, emit, occ, alpha);
    } else if (kind < 7.5) {
      // A red light that comes and goes, and is never quite out.
      albedo = vec3(0.02);
      gloss = 0.0;
      emit += vTint * (0.25 + 0.75 * (0.5 + 0.5 * sin(uTime * 2.2 + vSurface.w))) * (0.3 + 0.7 * uLamps) * 9.0;
    } else if (kind < 8.5) {
      evoSignal(uv, vDim.xy, vSurface.w, albedo, gloss, emit);
    } else if (kind < 9.5) {
      evoWindow(uv, vDim.xy, vSurface.w, view, n, albedo, gloss, emit, occ);
    } else if (kind < 10.5) {
      evoDoor(uv, vDim.xy, vSurface.w, albedo, gloss, emit, occ);
    } else if (kind < 11.5) {
      evoVault(uv, vDim.xy, vSurface.w, n, albedo, gloss, occ);
    } else if (kind < 12.5) {
      evoColumn(uv, vDim.xy, vSurface.w, albedo, gloss, occ);
    } else if (kind < 13.5) {
      evoCornice(uv, vDim.xy, vSurface.w, albedo, gloss, occ);
    } else if (kind < 14.5) {
      // The side of an opening: darker the further in, unless there is a lamp in there.
      float inward = clamp(uv.y / max(vDim.y, 0.01), 0.0, 1.0);
      albedo = MARBLE * 0.95;
      gloss = 0.2;
      occ = mix(mix(0.92, 0.5, inward), 0.9, vSurface.w);
      emit += WARM * albedo * vSurface.w * uLamps * 1.1;
    } else {
      evoLeg(uv, vDim.xy, albedo, occ);
      gloss = 0.3;
    }
    if (alpha < 0.03) discard;

    vec3 lit = evoDaylight(albedo, n, view, gloss, occ);
    // The minarets on the hall, the portal on the dome, and all of it on the square.
    if (uSunShadowInfo.x > 0.5 && uSunDir.y > 0.0 && dot(n, uLightDir) > 0.0) lit -= evoSunPart(albedo, n, view, gloss) * (1.0 - evoSunSeen(vEvoWorld, n));
    if (uLamps > 0.001) {
      vec3 night;
      float up = max(vEvoWorld.y, 0.0);
      if (vDim.z < 0.5) {
        night = (evoStreetLight(vEvoWorld, n, 0.2) + evoLanternLight(vEvoWorld, n, 0.2)) * 0.42;
      } else if (vDim.z < 1.5) {
        // Projectors on the ground, and what comes back off the paving and the walls from all of them.
        night = evoProjectors(vEvoWorld, n, kind) + vec3(1.0, 0.88, 0.72) * 0.16;
        // The room behind the portal has lamps of its own, and they are the first thing lit.
        night += evoIwanLight(vEvoWorld, n);
      } else {
        night = vec3(0.74, 0.86, 1.0) * (0.06 + 0.5 * exp(-up / 110.0));
      }
      lit += albedo * night * uLamps * occ;
    }
    lit += emit;
    // Openwork covers as much of a pixel as it covers; the samples of the frame do the rest.
    gl_FragColor = vec4(evoAir(lit), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const FLAG_HEIGHT = FLAG.length / 2
/** How many flat pieces the curtain of water round the fountain's bowl is made of. */
const CURTAIN = 28

const FLAG_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uCity;
  varying vec3 vEvoWorld;
  varying vec3 vNormal;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    float s = uv.x;
    // Run up the pole once the pole is there.
    float hoisted = smoothstep(0.93, 1.0, uCity);
    vec3 at = position;
    at.y -= (1.0 - hoisted) * ${(FLAG.pole - FLAG_HEIGHT - 1.4).toFixed(2)};
    // Waves that run out from the hoist and grow as they go.
    float a = s * 7.6 - uTime * 4.4 + uv.y * 1.3;
    float b = s * 13.0 - uTime * 7.3 + uv.y * 2.9 + 1.7;
    float wave = sin(a) * 0.5 + sin(b) * 0.22;
    float slope = cos(a) * 3.8 + cos(b) * 2.86;
    float reach = 0.42 * pow(s, 0.8);
    at.z += wave * reach;
    at.y -= s * s * 0.45 + wave * 0.07 * s;
    at.x -= s * s * 0.3;
    vNormal = normalize(vec3(-(slope * reach + wave * 0.34 * pow(max(s, 0.02), -0.2)) / ${FLAG.length.toFixed(2)}, 0.0, 1.0));
    vEvoWorld = at;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`

/**
 * The flag of Uzbekistan, to its own measure: blue, white and green in equal
 * bands with a red line between each, and in the blue by the hoist a crescent
 * and twelve stars in rows of three, four and five, lined up at their fly end.
 */
const FLAG_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec2 vUv;
  ${LIGHT_PARS}

  // A five-pointed star, negative inside.
  float evoStar5(vec2 p, float r) {
    const vec2 k1 = vec2(0.809016994375, -0.587785252292);
    const vec2 k2 = vec2(-0.809016994375, -0.587785252292);
    p.x = abs(p.x);
    p -= 2.0 * max(dot(k1, p), 0.0) * k1;
    p -= 2.0 * max(dot(k2, p), 0.0) * k2;
    p.x = abs(p.x);
    p.y -= r;
    vec2 ba = 0.382 * vec2(0.587785252292, 0.809016994375) - vec2(0.0, 1.0);
    float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
    return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
  }

  void main() {
    // In the flag's own units: 250 high and 500 long, from the top of the hoist.
    vec2 p = vec2(vUv.x * 500.0, (1.0 - vUv.y) * 250.0);
    float px = fwidth(p.x) + fwidth(p.y);
    vec3 blue = ${glsl(lin(0, 0.6, 0.71))};
    vec3 white = ${glsl(lin(0.97, 0.97, 0.97))};
    vec3 green = ${glsl(lin(0.118, 0.71, 0.227))};
    vec3 red = ${glsl(lin(0.808, 0.067, 0.149))};
    vec3 c = p.y < 80.0 ? blue : p.y < 85.0 ? red : p.y < 165.0 ? white : p.y < 170.0 ? red : green;
    if (p.y < 80.0) {
      float moon = max(length(p - vec2(70.0, 40.0)) - 30.0, 25.0 - length(p - vec2(79.0, 40.0)));
      float mark = moon;
      for (int row = 0; row < 3; row++) {
        for (int col = 0; col < 5; col++) {
          if (col < 2 - row) continue;
          vec2 q = p - vec2(114.0 + float(col) * 24.0, 16.0 + float(row) * 24.0);
          mark = min(mark, evoStar5(vec2(q.x, -q.y), 6.0));
        }
      }
      c = mix(c, white, 1.0 - smoothstep(-px * 0.5, px * 0.5, mark));
    }
    vec3 n = normalize(vNormal);
    vec3 view = normalize(vEvoWorld - cameraPosition);
    if (dot(n, view) > 0.0) n = -n;
    // Cloth: the light comes through it as well as off it.
    float through = max(dot(-n, uLightDir), 0.0) * 0.55;
    vec3 sky = uAmbient * (0.55 + 0.25 * n.y);
    vec3 lit = c * DAY * (sky + uLight * (max(dot(n, uLightDir), 0.0) + through));
    // And after dark a lamp at the foot of the pole is turned up at it.
    lit += c * vec3(1.0, 0.95, 0.86) * uLamps * (0.5 + 0.3 * abs(n.z));
    gl_FragColor = vec4(evoAir(lit), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const WATER_VERT = /* glsl */ `
  varying vec3 vEvoWorld;
  void main() {
    vEvoWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vEvoWorld, 1.0);
  }
`

const WATER_FRAG = /* glsl */ `
  uniform float uFlow;
  ${LIGHT_PARS}
  void main() {
    if (uFlow < 0.02) discard;
    vec3 at = vEvoWorld;
    vec2 c = at.xz - vec2(${FOUNTAIN.x.toFixed(1)}, ${FOUNTAIN.z.toFixed(1)});
    float r = length(c);
    // Rings going out from where the jets come down, and the wind's own chop.
    vec2 g = vec2(evoNoise(at.xz * 3.1 + vec2(uTime * 0.7, 0.0)), evoNoise(at.xz * 3.1 + vec2(7.3, uTime * 0.6))) - 0.5;
    g = g * 0.5 + (c / max(r, 0.01)) * sin(r * 9.0 - uTime * 5.0) * 0.13;
    vec3 n = normalize(vec3(g.x, 1.0, g.y));
    vec3 view = normalize(at - cameraPosition);
    float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(-view, n), 0.0), 5.0);
    // The basin is tiled, and that is the colour of the water in it.
    vec3 deep = ${glsl(lin(0.08, 0.42, 0.46))} * DAY * (uAmbient + uLight * max(uLightDir.y, 0.0));
    vec3 lit = mix(deep, evoSkyAt(reflect(view, n)), fresnel);
    lit += uLight * pow(max(dot(n, normalize(uLightDir - view)), 0.0), 320.0) * 1.6;
    // Lit from under after dark, brightest round each jet.
    float ring = exp(-pow((r - 4.5) / 0.8, 2.0)) + exp(-r * r / 3.0);
    lit += ${glsl(lin(0.3, 0.86, 0.92))} * uLamps * (0.16 + 0.6 * ring) * (0.85 + 0.6 * g.x);
    gl_FragColor = vec4(evoAir(lit), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const JET_VERT = /* glsl */ `
  attribute vec4 aJet;
  uniform float uFlow;
  varying vec3 vEvoWorld;
  varying vec4 vJet;
  void main() {
    vJet = aJet;
    vec3 at = position;
    // Turned on from nothing: the arcs grow from their nozzles.
    at.y = 0.5 + (at.y - 0.5) * uFlow;
    vEvoWorld = at;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`

const JET_FRAG = /* glsl */ `
  uniform float uFlow;
  varying vec4 vJet;
  ${LIGHT_PARS}
  void main() {
    float along = vJet.x;
    // Held to the strip: at the edge of one seen edge-on it is run on far past it, and water of no known colour comes out.
    float across = clamp(vJet.y, -1.0, 1.0);
    float which = vJet.z;
    float body = 1.0 - across * across;
    float alpha;
    if (vJet.w < 0.5) {
      // An arc: a solid thread where it leaves the nozzle, broken into drops by the time it lands.
      float thread = 0.45 + 0.55 * evoNoise(vec2(across * 2.0 + which * 3.1, along * 9.0 - uTime * 3.4));
      float drops = step(0.42, evoNoise(vec2(across * 5.0 + which, along * 34.0 - uTime * 7.0)));
      alpha = body * thread * mix(1.0, drops, smoothstep(0.45, 1.0, along)) * smoothstep(0.0, 0.05, along);
    } else if (vJet.w < 1.5) {
      // The plume in the middle: thick at the foot, torn at the top.
      float torn = evoNoise(vec2(across * 1.6 + which * 5.0, along * 5.0 - uTime * 2.6));
      alpha = body * body * (0.28 + 0.5 * torn) * (1.0 - smoothstep(0.5, 1.0, along));
    } else {
      // What runs over the rim of the bowl: threads of it, with air between.
      float thread = evoNoise(vec2((which * ${CURTAIN}.0 + across * 0.5) * 7.0, along * 2.5 - uTime * 3.5));
      alpha = 0.04 + 0.5 * thread * thread * thread;
    }
    alpha *= uFlow;
    if (alpha < 0.01) discard;
    vec3 view = normalize(vEvoWorld - cameraPosition);
    // Water in the air is white, and whiter looked at towards the light.
    float towards = pow(max(dot(view, uLightDir), 0.0), 4.0);
    vec3 lit = vec3(0.9) * DAY * (uAmbient * 1.25 + uLight * (0.45 + 1.4 * towards));
    float high = clamp((vEvoWorld.y - 0.5) / 5.0, 0.0, 1.0);
    lit += ${glsl(lin(0.62, 0.92, 1.0))} * uLamps * (0.5 - 0.26 * high);
    gl_FragColor = vec4(evoAir(lit), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const SIGN_VERT = /* glsl */ `
  varying vec3 vEvoWorld;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vEvoWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vEvoWorld, 1.0);
  }
`

const SIGN_FRAG = /* glsl */ `
  uniform sampler2D uWord;
  uniform vec3 uFacing;
  varying vec2 vUv;
  ${LIGHT_PARS}
  void main() {
    float ink = texture2D(uWord, vUv).a;
    if (ink < 0.04) discard;
    // Letters that are white by day and lit from inside by night.
    vec3 lit = vec3(0.86) * DAY * (uAmbient + uLight * max(dot(uFacing, uLightDir), 0.0));
    lit += vec3(0.5, 0.8, 1.0) * uLamps * 2.6;
    gl_FragColor = vec4(evoAir(lit), ink);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// -------------------------------------------------------------------- parts

/** The name on the hotel's roof. */
export const HOTEL_NAME = 'OʻZBEKISTON'
/**
 * Where it stands: along the top of the hotel's end wall, the one the walk
 * comes towards. A name set along the street would be read by nobody walking
 * down it, and one set back from the edge of a roof sixty metres up is hidden
 * by that edge from anyone on the ground.
 */
export const SIGN = (() => {
  const third = HOTEL.length / 3
  // The wing at that end, as `towers()` lays it: turned in by the hotel's bend.
  const cx = HOTEL.x - third * Math.cos(HOTEL.bend * 0.5)
  const cz = HOTEL.z + third * Math.sin(HOTEL.bend) * 0.5
  const half = (third + 0.8) / 2
  return {
    x: cx - Math.cos(HOTEL.bend) * (half + 0.15),
    z: cz + Math.sin(HOTEL.bend) * (half + 0.15),
    width: HOTEL.depth - 1.4,
    height: 2.3,
    turn: -(Math.PI / 2 - HOTEL.bend),
  }
})()

function drawName(canvas: HTMLCanvasElement): void {
  canvas.width = 1024
  canvas.height = Math.round((1024 * SIGN.height) / SIGN.width)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  let size = 112
  do {
    ctx.font = `800 ${size}px Manrope, "Manrope Variable", system-ui, sans-serif`
    size -= 2
  } while (size > 40 && ctx.measureText(HOTEL_NAME).width > canvas.width - 40)
  ctx.fillText(HOTEL_NAME, canvas.width / 2, canvas.height / 2 + 4)
}

/** The fountain's water in the air: arcs from the rim to the bowl, a plume out of the bowl, and what runs over its edge. */
function jets(): BufferGeometry {
  const position: number[] = []
  const jet: number[] = []
  const index: number[] = []
  const { x, z } = FOUNTAIN
  const put = (px: number, py: number, pz: number, along: number, across: number, which: number, kind: number): number => {
    position.push(px, py, pz)
    jet.push(along, across, which, kind)
    return position.length / 3 - 1
  }
  const strip = (count: number, at: (s: number, side: number) => readonly [number, number, number], which: number, kind: number): void => {
    let before = -1
    for (let i = 0; i <= count; i++) {
      const s = i / count
      const a = at(s, -1)
      const b = at(s, 1)
      const left = put(a[0], a[1], a[2], s, -1, which, kind)
      put(b[0], b[1], b[2], s, 1, which, kind)
      if (before >= 0) index.push(before, before + 1, left + 1, before, left + 1, left)
      before = left
    }
  }
  // The arcs: from nozzles inside the rim, up and over into the bowl.
  const arcs = 14
  for (let j = 0; j < arcs; j++) {
    const a = (j / arcs) * Math.PI * 2
    const c = Math.cos(a)
    const s0 = Math.sin(a)
    const path = (s: number): readonly [number, number] => [4.5 - 2.6 * s, 0.5 + 1.2 * s + 9.6 * s * (1 - s)]
    // Two ribbons to each, at right angles, so that it has some width from any side.
    strip(12, (s, side) => {
      const [r, y] = path(s)
      const w = 0.07 + 0.06 * s
      return [x + c * r - s0 * side * w, y, z + s0 * r + c * side * w]
    }, j, 0)
    strip(12, (s, side) => {
      const [r, y] = path(s)
      const [r2, y2] = path(Math.min(1, s + 0.02))
      const [r1, y1] = path(Math.max(0, s - 0.02))
      const length = Math.hypot(r2 - r1, y2 - y1) || 1
      const w = (0.07 + 0.06 * s) * side
      const nr = (-(y2 - y1) / length) * w
      const ny = ((r2 - r1) / length) * w
      return [x + c * (r + nr), y + ny, z + s0 * (r + nr)]
    }, j + 0.5, 0)
  }
  // The plume: three sheets through the axis.
  for (let j = 0; j < 3; j++) {
    const a = (j / 3) * Math.PI
    strip(8, (s, side) => {
      const w = (0.1 + 0.34 * s * s) * side
      return [x + Math.cos(a) * w, 1.7 + s * 3.9, z + Math.sin(a) * w]
    }, j, 1)
  }
  // And the curtain off the bowl's rim, all the way round.
  const round = CURTAIN
  for (let j = 0; j < round; j++) {
    const at = (k: number): readonly [number, number] => {
      const a = (k / round) * Math.PI * 2
      return [x + Math.cos(a) * 2.22, z + Math.sin(a) * 2.22]
    }
    const [ax, az] = at(j)
    const [bx, bz] = at(j + 1)
    strip(1, (s, side) => (side < 0 ? [ax, 1.74 - s * 1.3, az] : [bx, 1.74 - s * 1.3, bz]), j / round, 2)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('aJet', new BufferAttribute(new Float32Array(jet), 4))
  geometry.setIndex(new BufferAttribute(new Uint16Array(index), 1))
  geometry.computeBoundingSphere()
  return geometry
}

const finite = (value: number, fallback = 0): number => (Number.isFinite(value) ? value : fallback)

export function createTashkent(air: Air): Part {
  const root = new Group()
  const disposers: (() => void)[] = []
  const shared = {
    uCity: { value: 0 },
    uLamps: { value: 0 },
    uTime: { value: 0 },
    uLight: { value: new Color() },
    uLightDir: { value: new Vector3(0, 1, 0) },
    uAmbient: { value: new Color() },
    uHaze: air.uHaze,
    uGlow: air.uGlow,
    uSunDir: air.uSunDir,
    uAir: air.uAir,
    uZenith: air.uZenith,
    uHorizon: air.uHorizon,
  }
  const held = { value: 0 }
  const flow = { value: 0 }
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    disposers.push(() => thing.dispose())
    return thing
  }
  const add = (mesh: Mesh): Mesh => {
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.updateMatrix()
    root.add(mesh)
    return mesh
  }

  // ---- what stands still ---------------------------------------------------
  // Taking the sun's shadow and casting one: the minarets' and the mosque's across the square.
  const sunShadow = createSunShadow()
  const massMaterial = keep(new ShaderMaterial({ uniforms: { ...shared, ...sunShadow.uniforms, uHeld: held }, vertexShader: MASS_VERT, fragmentShader: `${AIR_PARS}\n${MASS_FRAG}`, alphaToCoverage: true }))
  const masses = add(new Mesh(keep(buildTashkent().geometry()), massMaterial))
  masses.castShadow = true
  // Into the map only while the sun is up: by night what lights the square is its lanterns and floodlights.
  masses.onBeforeRender = () => {
    masses.castShadow = shared.uSunDir.value.y > 0
  }
  masses.customDepthMaterial = keep(new ShaderMaterial({ uniforms: { uCity: shared.uCity }, vertexShader: MASS_DEPTH_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }))
  sunShadow.bind(masses)
  disposers.push(() => sunShadow.dispose())

  // ---- the flag ------------------------------------------------------------
  const cloth = keep(new PlaneGeometry(FLAG.length, FLAG_HEIGHT, 36, 10))
  cloth.translate(FLAG.x + 0.12 + FLAG.length / 2, FLAG.pole - 0.5 - FLAG_HEIGHT / 2, FLAG.z)
  const flag = add(new Mesh(cloth, keep(new ShaderMaterial({ uniforms: shared, vertexShader: FLAG_VERT, fragmentShader: `${AIR_PARS}\n${FLAG_FRAG}`, side: DoubleSide }))))

  // ---- the fountain's water ------------------------------------------------
  const waterMaterial = keep(new ShaderMaterial({ uniforms: { ...shared, uFlow: flow }, vertexShader: WATER_VERT, fragmentShader: `${AIR_PARS}\n${WATER_FRAG}` }))
  const basin = keep(new CircleGeometry(FOUNTAIN.r, 48))
  basin.rotateX(-Math.PI / 2)
  basin.translate(FOUNTAIN.x, 0.36, FOUNTAIN.z)
  const bowl = keep(new CircleGeometry(2.05, 32))
  bowl.rotateX(-Math.PI / 2)
  bowl.translate(FOUNTAIN.x, 1.68, FOUNTAIN.z)
  const water = [add(new Mesh(basin, waterMaterial)), add(new Mesh(bowl, waterMaterial))]
  const spray = add(
    new Mesh(
      keep(jets()),
      keep(new ShaderMaterial({ uniforms: { ...shared, uFlow: flow }, vertexShader: JET_VERT, fragmentShader: `${AIR_PARS}\n${JET_FRAG}`, side: DoubleSide, transparent: true, depthWrite: false })),
    ),
  )
  spray.renderOrder = 2

  // ---- the name on the hotel -----------------------------------------------
  const canvas = document.createElement('canvas')
  drawName(canvas)
  const word = keep(new CanvasTexture(canvas))
  word.colorSpace = SRGBColorSpace
  word.generateMipmaps = false
  word.minFilter = LinearFilter
  word.magFilter = LinearFilter
  const board = keep(new PlaneGeometry(SIGN.width, SIGN.height))
  board.rotateY(SIGN.turn)
  board.translate(SIGN.x, HOTEL.height + 0.5 + SIGN.height / 2, SIGN.z)
  const facing = new Vector3(Math.sin(SIGN.turn), 0, Math.cos(SIGN.turn))
  const name = add(
    new Mesh(
      board,
      keep(new ShaderMaterial({ uniforms: { ...shared, uWord: { value: word }, uFacing: { value: facing } }, vertexShader: SIGN_VERT, fragmentShader: `${AIR_PARS}\n${SIGN_FRAG}`, alphaToCoverage: true })),
    ),
  )

  const toLight = new Vector3()

  function update(beat: Beat): void {
    const city = finite(beat.stage.city)
    const seen = city > 0.4
    root.visible = seen
    if (!seen) return
    shared.uCity.value = city
    shared.uLamps.value = finite(beat.lamps)
    shared.uTime.value = finite(beat.t)
    shared.uLight.value.copy(beat.light)
    shared.uAmbient.value.copy(beat.ambient)
    // Lit by whichever of the two is up, as the rest of the walk is.
    const { sky } = beat
    const bySun = sky.elevation > -3
    toLight.set(finite(bySun ? sky.sx : sky.mx), Math.max(finite(bySun ? sky.sy : sky.my), 0.06), finite(bySun ? sky.sz : sky.mz))
    if (toLight.lengthSq() > 1e-8) shared.uLightDir.value.copy(toLight.normalize())
    held.value = crossingHeld(beat.p)
    // The water is turned on last of all, when the square is finished.
    flow.value = Math.min(1, Math.max(0, (city - 0.955) / 0.045))
    const wet = flow.value > 0
    for (const mesh of water) mesh.visible = wet
    spray.visible = wet
    flag.visible = city > 0.9
    name.visible = city > 0.8
  }

  return {
    object: root,
    update,
    dispose: () => {
      for (const dispose of disposers) dispose()
    },
  }
}

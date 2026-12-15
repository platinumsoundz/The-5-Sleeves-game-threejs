import * as THREE from 'three';
import {
  ATLAS_SETTLEMENTS, ATLAS_TOWERS, atlasToDiorama,
  dioramaCampCentre, dioramaDungeonChamber, dioramaDungeonEntrance,
  dioramaHallOrigin, dioramaSpokeAxes, dioramaTowerChamberOrigin,
  type DioramaSpoke,
} from './atlasMirror';

/**
 * Terrain heightfield + water/lava surfaces for the story world.
 *
 * This improves the incumbent worldBuilder terrain rather than
 * replacing it: `baseHeightAt` is the exact previous groundHeightAt
 * formula (flat basin r<=62, rolling hills beyond), and
 * `terrainHeightAt` subtracts two smooth basin depressions — a lake
 * basin and a lava caldera — well outside the flat centre, so roads,
 * plaza and centre placements are untouched while the terrain mesh,
 * placement code and controller all read the same height function
 * (worldBuilder.groundHeightAt delegates here).
 *
 * Blueprint A note: the playable story world is a scaled diorama
 * (420 units) of the locked disc (r4600, settlements r2300 on
 * bearings Wind 0 / Water 72 / Earth 144 / Fire 216 / Dark 288,
 * towers r3700 — see atlasMirror.ts). The lake sits toward the Water
 * bearing and the caldera toward the Fire bearing; neither moves any
 * locked anchor. Dark is a region/identity, not a domain, and gets
 * no elemental surface; Cipher is a holographic presence, never a
 * domain/selectable/enemy, and appears nowhere here.
 *
 * Host wiring: worldBuilder adds the surface meshes to the story
 * group and exposes `terrainSurfaceAt` + `updateTerrain` on
 * WorldHandles; the engine animates the materials from its ambient
 * loop. Applying slow/damage to the player is deliberately NOT wired
 * into the controller yet (balance decision, Ashley + Valerie gate
 * for merge/publish) — `terrainSurfaceAt` returns the exact data the
 * host needs when that is approved.
 */

export type TerrainSurfaceKind = 'land' | 'water' | 'lava';

export interface TerrainBody {
  id: string;
  kind: Exclude<TerrainSurfaceKind, 'land'>;
  label: string;
  /** Diorama-space centre; bearingDeg is the Blueprint A sector it dresses. */
  x: number;
  z: number;
  radius: number;
  bearingDeg: number;
  domain: 'water' | 'fire';
  basinDepth: number;
  /** World Y of the water/lava surface. */
  surfaceY: number;
  slowFactor: number;
  damagePerSecond: number;
}

export interface TerrainSurfaceSample {
  kind: TerrainSurfaceKind;
  bodyId: string | null;
  groundY: number;
  surfaceY: number | null;
  /** surfaceY - groundY inside a body, else 0. */
  depth: number;
  slowFactor: number;
  damagePerSecond: number;
  /** True when water is deep enough to swim rather than wade. */
  swimmable: boolean;
}

const BASINS = [
  { id: 'tide-lake', kind: 'water' as const, label: 'Tide Lake', x: 92, z: -64, radius: 27, bearingDeg: 72, domain: 'water' as const, basinDepth: 3.4, fill: 2.1, slowFactor: 0.55, damagePerSecond: 0 },
  { id: 'ember-caldera', kind: 'lava' as const, label: 'Ember Caldera', x: -94, z: 58, radius: 25, bearingDeg: 216, domain: 'fire' as const, basinDepth: 3.0, fill: 1.2, slowFactor: 0.7, damagePerSecond: 12 },
];

/** The incumbent height formula, verbatim (flat centre, hills beyond). */
export function baseHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  if (dist <= 62) return 0;
  const blend = THREE.MathUtils.smoothstep(dist, 62, 110);
  const hills =
    Math.sin(x * 0.065) * Math.cos(z * 0.065) * 4.2 +
    Math.sin(x * 0.032 + 1.2) * 2.4 +
    Math.cos(z * 0.04) * 2.1;
  return Math.max(0, (hills + 1.8) * blend);
}

function basinDepressionAt(x: number, z: number): number {
  let depression = 0;
  for (const basin of BASINS) {
    const d = Math.hypot(x - basin.x, z - basin.z) / basin.radius;
    if (d < 1.6) depression += basin.basinDepth * Math.exp(-d * d * 1.8);
  }
  return depression;
}


// --- Deterministic value noise (fBm + domain warp + ridged) ----------
// Mirrors 3d/src/terrain.js at diorama scale: hashed-lattice value
// noise, fBm octaves, domain warping so relief meanders instead of
// reading as sine ripples, ridged crests on high ground, and a
// moisture field for biome colour/scatter. Pure + analytic: mesh,
// placement and controller all read terrainHeightAt, never the mesh.
const latticeHash = (ix: number, iz: number, seed: number): number => {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295; // >>> : >> biases noise low
};
function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = latticeHash(ix, iz, seed), b = latticeHash(ix + 1, iz, seed);
  const c = latticeHash(ix, iz + 1, seed), d = latticeHash(ix + 1, iz + 1, seed);
  return (a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz) * 2 - 1;
}
function fbm(x: number, z: number, seed: number, octaves = 4): number {
  let sum = 0, amp = 0.5, norm = 0, fx = x, fz = z;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(fx, fz, seed + i * 101);
    norm += amp; amp *= 0.5; fx *= 2.03; fz *= 2.03;
  }
  return sum / norm;
}
function ridgedFbm(x: number, z: number, seed: number): number {
  let sum = 0, amp = 0.5, norm = 0, fx = x, fz = z;
  for (let i = 0; i < 3; i++) {
    const n = 1 - Math.abs(valueNoise(fx, fz, seed + i * 57));
    sum += amp * n * n; norm += amp; amp *= 0.5; fx *= 2.11; fz *= 2.11;
  }
  return sum / norm;
}
export interface TerrainDetail { detail: number; ridge: number; moisture: number }
/** Warped-fBm detail + ridge + moisture at a diorama point (pure). */
export function terrainDetailAt(x: number, z: number): TerrainDetail {
  const warpX = fbm(x / 55 + 5.2, z / 55 + 1.3, 71, 3) * 15;
  const warpZ = fbm(x / 55 + 8.3, z / 55 + 2.8, 97, 3) * 15;
  return {
    detail: fbm((x + warpX) / 42, (z + warpZ) / 42, 13, 4),
    ridge: ridgedFbm((x + warpX * 0.6) / 34, (z + warpZ * 0.6) / 34, 41),
    moisture: THREE.MathUtils.clamp(
      0.5 + 1.35 * fbm((x - warpZ) / 62, (z + warpX) / 62, 211, 3), 0, 1),
  };
}
export const moistureAt = (x: number, z: number): number =>
  terrainDetailAt(x, z).moisture;

/** Ungraded height: incumbent hills + warped detail, minus basins. */
function rawHeightAt(x: number, z: number): number {
  const base = baseHeightAt(x, z);
  // Detail fades in with the hills beyond the flat centre (same
  // 62..110 blend), so plaza/roads/pads keep their incumbent heights
  // at anchors; ridged crests only where hills already rose.
  const dist = Math.hypot(x, z);
  let detail = 0;
  if (dist > 62) {
    const td = terrainDetailAt(x, z);
    const mountain = THREE.MathUtils.smoothstep(base, 2.2, 6.5);
    detail = (td.detail * 0.85 + (td.ridge - 0.45) * 1.5 * mountain)
      * THREE.MathUtils.smoothstep(dist, 62, 110);
  }
  return base + detail - basinDepressionAt(x, z);
}

const SPOKES: readonly DioramaSpoke[] = ['wind', 'water', 'earth', 'fire', 'dark'];

interface GradePad {
  x: number;
  z: number;
  /** Fully flat inside this radius, blending out to `outer`. */
  inner: number;
  outer: number;
  height: number;
}

/**
 * Flat building pads under every dressed anchor (settlements,
 * towers, halls, tower chambers, dungeon chambers/mouths, camps).
 * Without them a settlement plaza, dungeon floor or camp disc sits
 * on a hillside: one edge buried, the opposite edge floating, and
 * buildings at different heights around the same ring. Pad heights
 * are the ungraded height at each anchor, so grading levels the
 * ground around the anchor without moving the anchor itself.
 */
const GRADE_PADS: readonly GradePad[] = (() => {
  const pads: GradePad[] = [];
  const add = (at: { x: number; z: number }, inner: number, outer: number) => {
    pads.push({ x: at.x, z: at.z, inner, outer, height: rawHeightAt(at.x, at.z) });
  };
  for (const settlement of ATLAS_SETTLEMENTS) {
    if (!settlement.isCentre) add(atlasToDiorama(settlement.position), 15, 28);
  }
  for (const tower of ATLAS_TOWERS) add(atlasToDiorama(tower.position), 9, 18);
  for (const spoke of SPOKES) {
    add(dioramaHallOrigin(spoke), 8.5, 16);
    add(dioramaTowerChamberOrigin(spoke), 8, 15);
    add(dioramaDungeonChamber(spoke), 10.5, 19);
    add(dioramaDungeonEntrance(spoke), 6.5, 14);
    add(dioramaCampCentre(spoke), 9.5, 18);
  }
  return pads;
})();

const smooth01 = (value: number): number => {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Heightfield height: hills/basins, graded so the five spoke roads
 * run level across their width (no cross-slope tipping the ribbon
 * or the player sideways) and every dressed anchor sits on a flat
 * pad. The flat centre (r<=62 gameplay sector) is untouched: road
 * grading fades in beyond r58 and the nearest pad blend starts
 * outside the plaza. Mesh, placement and controller all read this
 * one function, so what is drawn is what is walked on.
 */
export function terrainHeightAt(x: number, z: number): number {
  let height = rawHeightAt(x, z);
  const radius = Math.hypot(x, z);
  if (radius <= 46) return height;
  // Basins win over grading: the Fire dungeon pad must not fill
  // the Ember Caldera it sits beside. Faded, not a hard cutoff,
  // so the guard itself does not carve a cliff ring.
  let gradeScale = 1;
  for (const basin of BASINS) {
    const basinDist = Math.hypot(x - basin.x, z - basin.z);
    gradeScale = Math.min(gradeScale, smooth01((basinDist - 9) / 11));
  }
  if (gradeScale <= 0) return height;

  // Road corridors: blend toward the centreline height at the same
  // distance along the spoke, killing cross-slope across the road.
  if (radius > 58 && radius < 156) {
    const fadeIn = smooth01((radius - 58) / 12);
    for (const spoke of SPOKES) {
      const { along, across } = dioramaSpokeAxes(spoke);
      const alongDist = x * along.x + z * along.z;
      if (alongDist < 56 || alongDist > 152) continue;
      const acrossDist = Math.abs(x * across.x + z * across.z);
      if (acrossDist > 10) continue;
      const weight = (1 - smooth01((acrossDist - 2.4) / 7.6)) * fadeIn * gradeScale;
      if (weight <= 0) continue;
      const centreline = rawHeightAt(along.x * alongDist, along.z * alongDist);
      height += (centreline - height) * weight;
    }
  }

  // Anchor pads win over road grading (settlements sit on the
  // road). Pads blend as a sharpened weighted average: picking
  // only the strongest pad would jump discontinuously where two
  // pads overlap (tower terrace vs its chamber), while a plain
  // average would tilt each pad's flat centre toward its neighbour.
  let weightSum = 0;
  let heightSum = 0;
  let maxWeight = 0;
  for (const pad of GRADE_PADS) {
    const dist = Math.hypot(x - pad.x, z - pad.z);
    if (dist >= pad.outer) continue;
    const weight = 1 - smooth01((dist - pad.inner) / (pad.outer - pad.inner));
    if (weight <= 0) continue;
    const sharpened = weight * weight * weight * weight;
    weightSum += sharpened;
    heightSum += sharpened * pad.height;
    maxWeight = Math.max(maxWeight, weight);
  }
  if (weightSum > 0) {
    const padHeight = heightSum / weightSum;
    height += (padHeight - height) * maxWeight * gradeScale;
  }
  return height;
}

export const TERRAIN_BODIES: readonly TerrainBody[] = Object.freeze(
  BASINS.map((basin) => Object.freeze({
    id: basin.id,
    kind: basin.kind,
    label: basin.label,
    x: basin.x,
    z: basin.z,
    radius: basin.radius,
    bearingDeg: basin.bearingDeg,
    domain: basin.domain,
    basinDepth: basin.basinDepth,
    surfaceY: terrainHeightAt(basin.x, basin.z) + basin.fill,
    slowFactor: basin.slowFactor,
    damagePerSecond: basin.damagePerSecond,
  })),
);

export function terrainBodyAt(x: number, z: number): TerrainBody | null {
  for (const body of TERRAIN_BODIES) {
    if (Math.hypot(x - body.x, z - body.z) <= body.radius) return body;
  }
  return null;
}

/** Collision/effect data at a point — the host's single query. */
export function terrainSurfaceAt(x: number, z: number): TerrainSurfaceSample {
  const groundY = terrainHeightAt(x, z);
  const body = terrainBodyAt(x, z);
  if (!body || groundY >= body.surfaceY) {
    return { kind: 'land', bodyId: body?.id ?? null, groundY, surfaceY: body?.surfaceY ?? null, depth: 0, slowFactor: 1, damagePerSecond: 0, swimmable: false };
  }
  const depth = body.surfaceY - groundY;
  return {
    kind: body.kind,
    bodyId: body.id,
    groundY,
    surfaceY: body.surfaceY,
    depth,
    slowFactor: body.slowFactor,
    damagePerSecond: body.damagePerSecond,
    swimmable: body.kind === 'water' && depth > 1.4,
  };
}

/**
 * Floor Y a character should rest at: swim surface in deep water,
 * lava surface (crust) in the caldera, terrain height elsewhere.
 * The controller can adopt this when hazard effects are approved;
 * today it is exported data/logic only.
 */
export function resolveTerrainFloorY(x: number, z: number): number {
  const sample = terrainSurfaceAt(x, z);
  if (sample.kind === 'water' && sample.swimmable && sample.surfaceY !== null) return sample.surfaceY - 0.9;
  if (sample.kind === 'lava' && sample.surfaceY !== null) return sample.surfaceY;
  return sample.groundY;
}

export interface Heightfield {
  size: number;
  segments: number;
  heights: Float32Array;
}

/** Baked heightfield grid (collision data independent of the mesh). */
export function buildHeightfield(size = 420, segments = 210): Heightfield {
  const heights = new Float32Array((segments + 1) * (segments + 1));
  for (let iz = 0; iz <= segments; iz++) {
    for (let ix = 0; ix <= segments; ix++) {
      const x = -size / 2 + (ix / segments) * size;
      const z = -size / 2 + (iz / segments) * size;
      heights[iz * (segments + 1) + ix] = terrainHeightAt(x, z);
    }
  }
  return { size, segments, heights };
}

/** Bilinear sample of a baked heightfield; clamps at the edges. */
export function sampleHeightfield(field: Heightfield, x: number, z: number): number {
  const { size, segments, heights } = field;
  const gx = THREE.MathUtils.clamp(((x + size / 2) / size) * segments, 0, segments - 0.001);
  const gz = THREE.MathUtils.clamp(((z + size / 2) / size) * segments, 0, segments - 0.001);
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const at = (cx: number, cz: number) => heights[cz * (segments + 1) + cx];
  const top = at(ix, iz) * (1 - fx) + at(ix + 1, iz) * fx;
  const bottom = at(ix, iz + 1) * (1 - fx) + at(ix + 1, iz + 1) * fx;
  return top * (1 - fz) + bottom * fz;
}


// --- Vertex colour: biome ecotone + slope/height/shore blending ------
// Tint multipliers over the ground texture (not absolute colours):
// sector tints meet in a gradient across boundaries and the centre
// hub, moisture deepens/dries the biome, steep = rock, high = snow,
// water banks get a sand + wet band, lava banks scorch, and road
// verges wear to trodden dirt. Every blend is a smoothstep ecotone,
// never a hard threshold. Mirrors 3d terrainVertexColor.
type Rgb = [number, number, number];
const SECTOR_TINTS: Record<string, Rgb> = {
  centre: [1.02, 1.0, 0.92], wind: [0.92, 1.06, 0.9],
  water: [0.85, 1.0, 1.06], earth: [1.06, 0.98, 0.85],
  fire: [1.06, 0.85, 0.74], dark: [0.8, 0.82, 1.06],
};
const blendRgb = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = THREE.MathUtils.clamp(t, 0, 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k];
};
export function terrainVertexColorAt(
  x: number, z: number, y?: number, gradeHint?: number,
): Rgb {
  const r = Math.hypot(x, z);
  const bearing = ((Math.atan2(x, -z) * 180 / Math.PI) + 360) % 360;
  const sectorFloat = ((bearing + 36) % 360) / 72;
  const sector = Math.floor(sectorFloat);
  const spokes = ['wind', 'water', 'earth', 'fire', 'dark'];
  const here = spokes[sector];
  const frac = sectorFloat - sector;
  const boundaryDist = Math.min(frac, 1 - frac) * 72;
  let color: Rgb = [...SECTOR_TINTS[here]] as Rgb;
  if (boundaryDist < 12) {
    const neighbour = spokes[(frac < 0.5 ? sector + 4 : sector + 1) % 5];
    color = blendRgb(SECTOR_TINTS[neighbour], color,
      smooth01(0.5 + boundaryDist / 24));
  }
  if (r < 42) {
    color = blendRgb(SECTOR_TINTS.centre, color, smooth01((r - 20) / 22));
  }
  const height = Number.isFinite(y) ? (y as number) : terrainHeightAt(x, z);
  const regionBias = { wind: 0.04, water: 0.22, earth: -0.02,
    fire: -0.26, dark: 0.14 }[here] ?? 0;
  const moisture = THREE.MathUtils.clamp(moistureAt(x, z) + regionBias, 0, 1);
  color = blendRgb(color, [0.78, 1.1, 0.78], smooth01((moisture - 0.55) / 0.45) * 0.45);
  color = blendRgb(color, [1.12, 1.0, 0.76], smooth01((0.45 - moisture) / 0.45) * 0.4);
  // Shoreline sand + wet band (water) / scorched crust (lava).
  for (const body of TERRAIN_BODIES) {
    const bank = Math.hypot(x - body.x, z - body.z) - body.radius;
    if (body.kind === 'water' && bank < 11) {
      color = blendRgb(color, [1.16, 1.06, 0.8],
        (1 - smooth01((bank - 1) / 9)) * 0.5);
      color = blendRgb(color, [0.52, 0.54, 0.5],
        (1 - smooth01((bank + 1) / 6)) * 0.55);
    }
    if (body.kind === 'lava' && bank < 12) {
      color = blendRgb(color, [0.42, 0.34, 0.32],
        (1 - smooth01((bank - 0.5) / 10)) * 0.65);
      color = blendRgb(color, [1.1, 0.55, 0.35],
        (1 - smooth01((bank + 0.5) / 4)) * 0.45);
    }
  }
  // Path edge wear along the five spoke roads.
  if (r > 14 && r < 152) {
    let across = Infinity;
    for (const spoke of SPOKES) {
      const axes = dioramaSpokeAxes(spoke);
      const alongDist = x * axes.along.x + z * axes.along.z;
      if (alongDist < 10 || alongDist > 150) continue;
      across = Math.min(across, Math.abs(x * axes.across.x + z * axes.across.z));
    }
    if (across > 1.4 && across < 9) {
      color = blendRgb(color, [1.06, 0.95, 0.8],
        (1 - smooth01((across - 1.7) / 7)) * 0.5);
    }
  }
  const grade = Number.isFinite(gradeHint) ? (gradeHint as number)
    : Math.hypot(
      terrainHeightAt(x + 1.5, z) - terrainHeightAt(x - 1.5, z),
      terrainHeightAt(x, z + 1.5) - terrainHeightAt(x, z - 1.5)) / 3;
  const rock = smooth01((grade - 0.28) / 0.85);
  color = blendRgb(color, [0.7, 0.68, 0.66], rock * 0.7);
  const cap = smooth01((height - 6.5) / 4.5) * (1 - rock * 0.45);
  if (cap > 0) {
    color = blendRgb(color,
      here === 'fire' ? [0.95, 0.88, 0.8] : here === 'dark'
        ? [0.95, 0.92, 1.15] : [1.28, 1.3, 1.32], cap * 0.85);
  }
  return color;
}

// --- Materials (Unity palette: deep blue/purple, cyan glow, gold) ---

export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(0x14507a) },
      uShallow: { value: new THREE.Color(0x2e9fd8) },
      uFoam: { value: new THREE.Color(0xbfe8ff) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uFoam;
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        float ripple = sin(vWorld.x * 1.7 + uTime * 1.6) * sin(vWorld.z * 1.9 - uTime * 1.3);
        float sparkle = smoothstep(0.82, 1.0, sin(vWorld.x * 6.0 + uTime * 2.2) * sin(vWorld.z * 5.4 - uTime * 1.8));
        float edge = smoothstep(0.5, 0.46, length(vUv - 0.5));
        vec3 col = mix(uDeep, uShallow, 0.45 + ripple * 0.25);
        col = mix(col, uFoam, sparkle * 0.55);
        gl_FragColor = vec4(col, 0.82 * edge);
      }`,
  });
}

export function createLavaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCrust: { value: new THREE.Color(0x2b1712) },
      uMelt: { value: new THREE.Color(0xff7a2e) },
      uHot: { value: new THREE.Color(0xffd23d) },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uCrust;
      uniform vec3 uMelt;
      uniform vec3 uHot;
      varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 cell = floor(vWorld.xz * 1.4);
        float crust = hash(cell);
        float flow = sin(vWorld.x * 0.8 + uTime * 0.7) * sin(vWorld.z * 0.9 - uTime * 0.55);
        float melt = smoothstep(0.25, 0.85, flow * 0.5 + 0.5 - crust * 0.45);
        vec3 col = mix(uCrust, uMelt, melt);
        col = mix(col, uHot, smoothstep(0.78, 1.0, melt) * (0.7 + 0.3 * sin(uTime * 2.4)));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export interface TerrainSurfacesHandle {
  group: THREE.Group;
  bodies: readonly TerrainBody[];
  update: (elapsed: number, reducedMotion?: boolean) => void;
}

/** Water + lava surface discs with rims, ready to add to the story group. */
export function buildTerrainSurfaces(): TerrainSurfacesHandle {
  const group = new THREE.Group();
  group.name = 'terrain-water-lava';
  const materials: THREE.ShaderMaterial[] = [];
  for (const body of TERRAIN_BODIES) {
    const material = body.kind === 'water' ? createWaterMaterial() : createLavaMaterial();
    materials.push(material);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(body.radius, 48), material);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(body.x, body.surfaceY, body.z);
    disc.name = body.id;
    disc.receiveShadow = body.kind === 'lava';
    group.add(disc);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(body.radius, 0.55, 8, 64),
      new THREE.MeshStandardMaterial({
        color: body.kind === 'water' ? 0x8a7a5c : 0x3a201c,
        roughness: 0.95,
        emissive: body.kind === 'lava' ? 0x8e2f12 : 0x000000,
        emissiveIntensity: body.kind === 'lava' ? 0.55 : 0,
      }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(body.x, body.surfaceY - 0.15, body.z);
    rim.name = `${body.id}-rim`;
    group.add(rim);
    // Shoreline foam + wet band straddling the waterline (scorched
    // crust + ember seam for lava), matching the vertex-colour bands.
    const wet = new THREE.Mesh(
      new THREE.RingGeometry(body.radius * 1.02, body.radius * 1.16, 56),
      new THREE.MeshStandardMaterial({
        color: body.kind === 'water' ? 0x5e5644 : 0x33231f,
        roughness: 1, transparent: true, opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    wet.rotation.x = -Math.PI / 2;
    wet.position.set(body.x, body.surfaceY + 0.03, body.z);
    wet.name = `${body.id}-wet-band`;
    group.add(wet);
    const foam = new THREE.Mesh(
      new THREE.RingGeometry(body.radius * 0.94, body.radius * 1.03, 56),
      new THREE.MeshStandardMaterial({
        color: body.kind === 'water' ? 0xe8f6ff : 0xff8a3d,
        emissive: body.kind === 'water' ? 0x9fd8e8 : 0xcc4400,
        emissiveIntensity: body.kind === 'water' ? 0.35 : 0.9,
        roughness: 0.7, transparent: true, opacity: 0.55,
        side: THREE.DoubleSide,
      }),
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(body.x, body.surfaceY + 0.06, body.z);
    foam.name = `${body.id}-${body.kind === 'water' ? 'shore-foam' : 'ember-seam'}`;
    group.add(foam);
  }
  return {
    group,
    bodies: TERRAIN_BODIES,
    update: (elapsed: number, reducedMotion = false) => {
      // Reduced motion freezes the water/lava shader clock steady.
      if (reducedMotion) return;
      for (const material of materials) material.uniforms.uTime.value = elapsed;
    },
  };
}

/** Structural self-check; empty list means the terrain table holds. */
export function validateTerrainWaterLava(): string[] {
  const problems: string[] = [];
  if (TERRAIN_BODIES.length !== 2) problems.push('exactly one water body and one lava body');
  for (const body of TERRAIN_BODIES) {
    if (Math.hypot(body.x, body.z) - body.radius <= 62) {
      problems.push(`${body.id}: basin must stay outside the flat centre r62`);
    }
    const centre = terrainSurfaceAt(body.x, body.z);
    if (centre.kind !== body.kind) problems.push(`${body.id}: centre must sample as ${body.kind}`);
    if (body.kind === 'water' && body.damagePerSecond !== 0) problems.push('water must never damage');
    if (body.kind === 'lava' && body.damagePerSecond <= 0) problems.push('lava must carry hazard data');
  }
  if (terrainHeightAt(0, 0) !== 0) problems.push('centre height must stay 0');
  // Grading: settlement pads flat, road corridors free of cross-slope.
  for (const settlement of ATLAS_SETTLEMENTS) {
    if (settlement.isCentre) continue;
    const centre = atlasToDiorama(settlement.position);
    const centreHeight = terrainHeightAt(centre.x, centre.z);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const edge = terrainHeightAt(
        centre.x + Math.cos(angle) * 13, centre.z + Math.sin(angle) * 13,
      );
      if (Math.abs(edge - centreHeight) > 0.05) {
        problems.push(`${settlement.id}: settlement pad must be flat to r13`);
        break;
      }
    }
  }
  for (const spoke of SPOKES) {
    const { along, across } = dioramaSpokeAxes(spoke);
    for (const alongDist of [66, 90, 110, 135]) {
      const left = terrainHeightAt(
        along.x * alongDist + across.x * 1.7, along.z * alongDist + across.z * 1.7,
      );
      const right = terrainHeightAt(
        along.x * alongDist - across.x * 1.7, along.z * alongDist - across.z * 1.7,
      );
      if (Math.abs(left - right) > 0.08) {
        problems.push(`road-${spoke}: cross-slope at r${alongDist} must be graded out`);
      }
    }
  }
  if (terrainSurfaceAt(0, 14).kind !== 'land') problems.push('plaza must stay land');
  return problems;
}

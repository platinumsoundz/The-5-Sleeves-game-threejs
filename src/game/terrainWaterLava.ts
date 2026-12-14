import * as THREE from 'three';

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

/** Heightfield height: incumbent hills minus lake/caldera basins. */
export function terrainHeightAt(x: number, z: number): number {
  return baseHeightAt(x, z) - basinDepressionAt(x, z);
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
export function buildHeightfield(size = 420, segments = 112): Heightfield {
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
  update: (elapsed: number) => void;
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
  }
  return {
    group,
    bodies: TERRAIN_BODIES,
    update: (elapsed: number) => {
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
  if (terrainSurfaceAt(0, 14).kind !== 'land') problems.push('plaza must stay land');
  return problems;
}

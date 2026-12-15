#!/usr/bin/env node
// Static/runtime checks for terrain water/lava + interiors.
// Bundles the two modules with esbuild (already a Vite dependency)
// and asserts the pure data/logic + builders in Node. No browser,
// no WebGL context: materials/meshes are constructed, not rendered.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = `
export * from './src/game/terrainWaterLava.ts';
export * from './src/game/interiors.ts';
`;
const dir = mkdtempSync(join(tmpdir(), 'sleeves-terrain-'));
writeFileSync(join(dir, 'entry.ts'), entry.replaceAll('./src/', `${process.cwd()}/src/`));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const mod = await import(pathToFileURL(outfile).href);

let passed = 0;
const check = (cond, msg) => {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  passed++;
  console.log(`ok ${passed} - ${msg}`);
};

check(mod.validateTerrainWaterLava().length === 0, 'terrain self-check clean');
check(mod.validateInteriors().length === 0, 'interiors self-check clean');
check(mod.terrainHeightAt(0, 0) === 0 && mod.terrainHeightAt(30, 14) === 0, 'flat centre unchanged');
check(mod.baseHeightAt(120, -80) === mod.baseHeightAt(120, -80), 'base hills deterministic');

const [lake, caldera] = mod.TERRAIN_BODIES;
check(lake.kind === 'water' && lake.bearingDeg === 72 && lake.domain === 'water', 'lake dresses Water bearing 72');
check(caldera.kind === 'lava' && caldera.bearingDeg === 216 && caldera.domain === 'fire', 'caldera dresses Fire bearing 216');
const lakeSample = mod.terrainSurfaceAt(lake.x, lake.z);
check(lakeSample.kind === 'water' && lakeSample.depth > 1.4 && lakeSample.swimmable, 'lake centre is swimmable water');
check(lakeSample.damagePerSecond === 0 && lakeSample.slowFactor < 1, 'water slows, never damages');
const lavaSample = mod.terrainSurfaceAt(caldera.x, caldera.z);
check(lavaSample.kind === 'lava' && lavaSample.damagePerSecond > 0, 'caldera centre carries lava hazard data');
check(mod.terrainSurfaceAt(0, 14).kind === 'land', 'plaza stays land');
check(Math.abs(mod.resolveTerrainFloorY(lake.x, lake.z) - (lake.surfaceY - 0.9)) < 1e-9, 'swim floor resolves to surface');
check(mod.resolveTerrainFloorY(caldera.x, caldera.z) === caldera.surfaceY, 'lava floor resolves to crust surface');

const field = mod.buildHeightfield(420, 112);
check(field.heights.length === 113 * 113, 'heightfield grid baked 113x113');
check(Math.abs(mod.sampleHeightfield(field, lake.x, lake.z) - mod.terrainHeightAt(lake.x, lake.z)) < 0.6, 'heightfield sample tracks analytic height');

const surfaces = mod.buildTerrainSurfaces();
check(surfaces.group.children.length === 8, 'water/lava discs + rims + wet bands + foam/ember rings built');
const surfaceNames = surfaces.group.children.map((m) => m.name);
check(surfaceNames.some((n) => n.endsWith('-shore-foam'))
  && surfaceNames.some((n) => n.endsWith('-wet-band'))
  && surfaceNames.some((n) => n.endsWith('-ember-seam')),
  'shore foam, wet band and ember seam present');
surfaces.update(1.25);
check(true, 'surface material time update runs');
const frozenAt = surfaces.group.children[0].material.uniforms.uTime.value;
surfaces.update(9.5, true);
check(surfaces.group.children[0].material.uniforms.uTime.value === frozenAt,
  'reduced motion freezes water/lava shader clock');

// Warped fBm + ridged detail + moisture (mirrors 3d terrain.js).
check(JSON.stringify(mod.terrainDetailAt(40, -70))
  === JSON.stringify(mod.terrainDetailAt(40, -70)), 'terrain detail deterministic');
let wet = 0, samples = 0;
for (let x = -140; x <= 140; x += 10) {
  for (let z = -140; z <= 140; z += 10) {
    if (Math.hypot(x, z) > 146) continue;
    const d = mod.terrainDetailAt(x, z);
    if (!(d.detail >= -1 && d.detail <= 1 && d.ridge >= 0 && d.ridge <= 1
      && d.moisture >= 0 && d.moisture <= 1)) throw new Error('detail out of range');
    if (d.moisture > 0.52) wet++;
    samples++;
  }
}
check(wet / samples > 0.25 && wet / samples < 0.75,
  `moisture is a real biome axis (wet frac ${(wet / samples).toFixed(2)})`);
check(mod.terrainHeightAt(0, 0) === 0, 'detail keeps flat centre at 0');

// Vertex colour ecotone: steep != flat, high != low, shore != inland,
// road verge != wilds; all channels finite tints.
const flatCol = mod.terrainVertexColorAt(50, -50, 1, 0);
check(flatCol.every(Number.isFinite), 'vertex colour finite');
check(JSON.stringify(flatCol) !== JSON.stringify(mod.terrainVertexColorAt(50, -50, 1, 1.6)),
  'steep ground colours as rock');
check(JSON.stringify(flatCol) !== JSON.stringify(mod.terrainVertexColorAt(50, -50, 12, 0)),
  'high ground colours as snow cap');
check(JSON.stringify(mod.terrainVertexColorAt(lake.x + lake.radius + 2, lake.z, 1, 0))
  !== JSON.stringify(mod.terrainVertexColorAt(lake.x + lake.radius + 30, lake.z, 1, 0)),
  'shoreline wet/sand band colours differ from inland');
check(JSON.stringify(mod.terrainVertexColorAt(2.4, -90, 1, 0))
  !== JSON.stringify(mod.terrainVertexColorAt(24, -90, 1, 0)),
  'road verge wear colours differ from wilds');

const interiors = mod.buildInteriors(mod.terrainHeightAt);
check(interiors.length === 12, 'dojo + lodge + 5 halls + 5 tower chambers built');
for (const interior of interiors) {
  check(interior.layout.affiliation === 'dark' || interior.layout.affiliation === 'centre' ? interior.layout.domain === null : interior.layout.domain === interior.layout.affiliation, `${interior.layout.id} domain canon`);
  check(interior.colliders.length >= 8, `${interior.layout.id} colliders merged (${interior.colliders.length})`);
  check(interior.group.children.length >= 15, `${interior.layout.id} dressed meshes (${interior.group.children.length})`);
  // Doorway alignment in room-local space: spawn sits on the
  // doorway axis inside, exit beyond it on the same axis (rooms
  // rotate to face their settlement/tower, so world x alone lies).
  const rot = interior.layout.rotationY ?? 0;
  const toLocal = (pt) => {
    const dx = pt.x - interior.layout.origin.x;
    const dz = pt.z - interior.layout.origin.z;
    return { x: dx * Math.cos(rot) - dz * Math.sin(rot), z: dx * Math.sin(rot) + dz * Math.cos(rot) };
  };
  const spawnLocal = toLocal(interior.spawn);
  const exitLocal = toLocal(interior.exit);
  check(Math.abs(spawnLocal.x) < 1.2 && spawnLocal.z > 0 && exitLocal.z > spawnLocal.z,
    `${interior.layout.id} spawn aligns with doorway`);
}
console.log(`\n${passed}/${passed} terrain-interiors checks passed`);

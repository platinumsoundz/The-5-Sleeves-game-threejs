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
check(surfaces.group.children.length === 4, 'water/lava discs + rims built');
surfaces.update(1.25);
check(true, 'surface material time update runs');

const interiors = mod.buildInteriors(mod.terrainHeightAt);
check(interiors.length === 2, 'dojo + lodge built');
for (const interior of interiors) {
  check(interior.layout.domain === null, `${interior.layout.id} claims no domain`);
  check(interior.colliders.length >= 8, `${interior.layout.id} colliders merged (${interior.colliders.length})`);
  check(interior.group.children.length >= 15, `${interior.layout.id} dressed meshes (${interior.group.children.length})`);
  check(Math.abs(interior.spawn.x - interior.layout.origin.x) < 1.2, `${interior.layout.id} spawn aligns with doorway`);
}
console.log(`\n${passed}/${passed} terrain-interiors checks passed`);

#!/usr/bin/env node
// Forge-workbench checks: the proximity prompt/[E] front end
// (forgeWorkbench.ts) over the existing crafting recipes. The
// workbench reports which CRAFT_RECIPES carried materials can make
// and points at the shop/workbench [B] to choose; it grants and
// consumes nothing, never auto-crafts, and only fires inside the
// forge near the bench (never through a wall).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-forge-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/forgeWorkbench.ts';`,
  `export * from '${root}/src/game/hearthCooking.ts';`,
  `export * from '${root}/src/game/crafting.ts';`,
  `export * from '${root}/src/game/terrainWaterLava.ts';`,
  '',
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => {
  if (!c) throw new Error(`FAIL: ${msg}`);
  console.log(`ok ${++n} - ${msg}`);
};

const world = m.buildBlueprintWorld({ groundHeightAt: m.terrainHeightAt });
const forge = world.enterableBuildings.find((b) => b.placementId === 'wind-forge-2');
const inn = world.enterableBuildings.find((b) => b.placementId === 'wind-inn-7');
check(!!forge && forge.kind === 'forge' && !!inn && inn.kind === 'inn',
  'Wind Forge + Wind Inn built');
const station = forge.workbenchStation;
check(station.grants === false && station.promptWired === true
  && station.reuses === 'crafting.CRAFT_RECIPES'
  && forge.cookingStation === null && inn.workbenchStation === null,
  'workbench grants nothing, reuses CRAFT_RECIPES; stations kind-exclusive');

// Proximity: inside near the bench only.
check(m.usableWorkbenchStation(world.enterableBuildings,
  forge.interiorSpawn.x, forge.interiorSpawn.z) === forge,
  'interior spawn is within workbench prompt range');
check(m.usableWorkbenchStation(world.enterableBuildings,
  station.position.x, station.position.z) === forge,
  'at the bench the station is usable');
check(m.usableWorkbenchStation(world.enterableBuildings,
  forge.entry.x, forge.entry.z) === null,
  'outside the door: no workbench prompt');
const behindWall = {
  x: forge.centre.x - Math.sin(forge.rotationY) * 3.2,
  z: forge.centre.z - Math.cos(forge.rotationY) * 3.2,
};
check(m.usableWorkbenchStation(world.enterableBuildings,
  behindWall.x, behindWall.z) === null,
  'behind the back wall: no prompt through the wall');
check(m.usableCookingStation(world.enterableBuildings,
  forge.interiorSpawn.x, forge.interiorSpawn.z) === null,
  'no hearth prompt inside the forge');
check(m.usableWorkbenchStation(world.enterableBuildings,
  inn.interiorSpawn.x, inn.interiorSpawn.z) === null,
  'no workbench prompt inside an inn');

// View/use: ready recipes single-sourced from canCraft; nothing changes.
const empty = m.emptyMaterials();
const emptyView = m.workbenchView(forge, empty);
check(emptyView.readyRecipeIds.length === 0 && emptyView.grants === false
  && /no recipe ready/.test(emptyView.label) && /\[B\]/.test(emptyView.label),
  'empty materials: guidance label, grants false');
const emptyResult = m.useWorkbench(forge, empty);
check(emptyResult.ok === false && emptyResult.reason === 'missing-materials'
  && emptyResult.grants === false && /closest is/.test(emptyResult.message),
  'empty materials: closest-recipe guidance, nothing granted');
check(JSON.stringify(empty) === JSON.stringify(m.emptyMaterials()),
  'useWorkbench does not mutate materials (empty)');

const stocked = { salvage: 2, fibre: 3, 'cell-scrap': 2, herb: 2 };
const expectedReady = m.CRAFT_RECIPES
  .filter((r) => m.canCraft(stocked, r)).map((r) => r.id);
const view = m.workbenchView(forge, stocked);
check(JSON.stringify(view.readyRecipeIds) === JSON.stringify(expectedReady)
  && view.readyRecipeIds.length >= 3,
  `ready recipes match canCraft (${view.readyRecipeIds.join(', ')})`);
check(/recipe\(s\) ready/.test(view.label) && /\[B\]/.test(view.label),
  'ready label names count and points at shop/workbench [B]');
const before = { ...stocked };
const result = m.useWorkbench(forge, stocked);
check(result.ok === false && result.reason === 'choose-in-shop'
  && result.grants === false
  && JSON.stringify(result.readyRecipeIds) === JSON.stringify(expectedReady),
  'use reports ready recipes for [B] choice, grants nothing');
check(JSON.stringify(stocked) === JSON.stringify(before),
  'useWorkbench consumes nothing (no auto-craft)');

// Engine wiring (source-level, like the hearth checks).
const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(engine.includes('usableWorkbenchStation(')
  && engine.includes('useWorkbench(forgeBuilding, this.stats.materials)'),
  'engine interact wires the workbench prompt');
check(engine.includes("type: 'workbench'")
  && engine.includes('workbenchView(forgeBuilding, this.stats.materials)'),
  'engine nearby prompt wires the workbench label');
check(engine.includes('isInsideEnterableBuilding(b, pos.x, pos.z)'),
  'engine counts indoors in an enterable building as disaster shelter');
// Water Forge: same station/prompt, distinct id, no cross-talk.
const waterForge = world.enterableBuildings
  .find((b) => b.placementId === 'water-forge-2');
check(!!waterForge && waterForge.id === 'water-forge'
  && waterForge.region === 'water' && waterForge.domain === 'water'
  && waterForge.workbenchStation.id === 'water-forge-workbench'
  && waterForge.workbenchStation.grants === false
  && waterForge.workbenchStation.reuses === 'crafting.CRAFT_RECIPES',
  'Water Forge workbench built, grant-free, reuses CRAFT_RECIPES');
check(m.usableWorkbenchStation(world.enterableBuildings,
  waterForge.interiorSpawn.x, waterForge.interiorSpawn.z) === waterForge
  && m.usableWorkbenchStation(world.enterableBuildings,
    waterForge.entry.x, waterForge.entry.z) === null,
  'water forge prompt fires inside only, resolves to the Water Forge');
check(m.useWorkbench(waterForge, stocked).grants === false
  && /Water Settlement Forge/.test(m.useWorkbench(waterForge, stocked).message),
  'water forge use guides to [B], grants nothing');

const types = readFileSync(join(root, 'src/types/game.ts'), 'utf8');
check(types.includes("'workbench'"), 'NearbyPrompt type includes workbench');

console.log(`\n${n}/${n} forge-workbench checks passed`);

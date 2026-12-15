#!/usr/bin/env node
// Checks for the Blueprint A world scene: roads/settlements/towers,
// region dressing (all 5), environment, dungeons (loot/enemies/
// puzzles), enemy camps, safe zones and NPC shops. Bundles modules
// with esbuild and builds the scene in Node (no WebGL, sprite loader
// omitted so billboards use fallback markers).
import { build } from 'esbuild';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = `
export * from './src/game/blueprintWorld.ts';
export * from './src/game/regionDressing.ts';
export * from './src/game/interiors.ts';
export * from './src/game/terrainWaterLava.ts';
export * from './src/game/atlasMirror.ts';
`;
const dir = mkdtempSync(join(tmpdir(), 'sleeves-blueprint-'));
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

check(mod.validateRegionDressing().ok, 'region dressing all 5 spokes valid');
check(mod.REGION_DRESSING_TOTALS.regions === 5, '5 dressed regions');
check(mod.REGION_DRESSING_TOTALS.placements === 60, '60 dressing placements');
check(mod.REGION_DRESSING_TOTALS.enemyMarkers === 15, '15 enemy markers');
check(mod.REGION_DRESSING_TOTALS.questPreviews === 15, '15 quest previews');
check(mod.validateInteriors().length === 0, 'interiors self-check clean (12 rooms)');
check(mod.INTERIOR_LAYOUTS.length === 12, 'dojo + lodge + 5 halls + 5 tower chambers');

const world = mod.buildBlueprintWorld({ groundHeightAt: mod.terrainHeightAt });
const problems = mod.validateBlueprintWorld(world);
check(problems.length === 0, `blueprint world valid${problems.length ? `: ${problems.join('; ')}` : ''}`);
check(world.settlements.length === 5 && world.towers.length === 5, '5 settlements + 5 towers dressed');
check(world.roads.length === 5 && world.roads.every((r) => r.waypoints.length >= 28), '5 spoke roads centre->rim');
check(world.dungeons.length === 5 && world.dungeons.every((d) => d.enterable), '5 enterable dungeons');
check(world.dungeons.every((d) => d.loot.length === 2 && d.guardians.length === 3), 'dungeon loot + guardians');
check(world.camps.length === 5 && world.camps.every((c) => c.guards.length === 3), '5 enemy camps with guards');
check(world.safeZones.length === 6, '6 friendly safe zones (centre + settlements)');
check(world.shops.length === 5 && world.shops.every((s) => s.stockItemIds.length >= 3), '5 NPC shops stocked');
check(world.counts.sharedPlacementsBuilt === 105, '105 shared placements built');
check(world.counts.dressingPlacementsBuilt === 60, '60 dressing placements built in scene');
check(world.counts.forestTrees >= 150, `forest belts planted (${world.counts.forestTrees} trees)`);
check(world.counts.environmentFeatures >= 29, `environment features (${world.counts.environmentFeatures})`);
check(world.colliders.length >= 150, `world colliders merged (${world.colliders.length})`);
check(world.group.children.length >= 900, `scene meshes built (${world.group.children.length})`);

const names = new Set();
world.group.traverse((obj) => { if (obj.name) names.add(obj.name); });
for (const needed of [
  'ocean', 'disc-rim', 'settlement-ring', 'tower-ring',
  'road-wind', 'road-dark', 'tower-wind', 'tower-dark-crystal',
  'settlement-wind-plaza', 'safe-zone-ring-dark', 'safe-zone-ring-centre',
  'dungeon-earth-mouth-dark', 'dungeon-fire-puzzle'.replace('-puzzle', '-switch-a'),
  'camp-water-tent-0', 'shopkeeper-fire', 'forest-canopies',
]) {
  check(names.has(needed), `scene contains ${needed}`);
}
for (const feature of ['wind-windmill', 'water-lake', 'water-river', 'water-waterfall',
  'earth-mountain', 'earth-cave', 'fire-volcano', 'fire-lava-pool', 'dark-ruins', 'dark-cipher-obelisk']) {
  check([...names].some((n) => n.startsWith(feature)), `environment feature ${feature}`);
}

// Puzzle logic: solve, wrong-press reset, forged switch ignored.
const dungeon = world.dungeons[0];
let state = mod.createPuzzleState(dungeon.puzzle);
for (const id of dungeon.puzzle.solution) state = mod.pressPuzzleSwitch(dungeon.puzzle, state, id);
check(state.solved, 'puzzle solves in banner order');
const wrong = mod.pressPuzzleSwitch(dungeon.puzzle, mod.createPuzzleState(dungeon.puzzle), dungeon.puzzle.solution[2]);
check(!wrong.solved && wrong.attempts === 1, 'wrong press resets + counts attempt');
const forged = mod.pressPuzzleSwitch(dungeon.puzzle, mod.createPuzzleState(dungeon.puzzle), 'forged');
check(forged.pressed.length === 0 && forged.attempts === 0, 'forged switch ignored');

// Safe zones / camps / regions queries.
check(mod.safeZoneAt(0, 0)?.id === 'safe-training-yard', 'centre is a safe zone');
check(world.safeZoneAt(world.settlements[4].centre.x, world.settlements[4].centre.z)?.affiliation === 'dark',
  'Dark settlement safe zone, domain-free');
check(world.campAt(world.camps[0].centre.x, world.camps[0].centre.z)?.id === 'camp-wind', 'campAt resolves');
check(world.regionAt(100, -20) === 'water', 'regionAt water sector');
check(world.regionAt(-100, -20) === 'dark', 'regionAt dark sector');

// Canon held.
check(world.dungeons.find((d) => d.region === 'dark').domain === null, 'Dark dungeon domain null');
check(world.shops.find((s) => s.region === 'dark').domain === null, 'Dark shop domain null');
check(![...names].some((n) => n.includes('cipher-domain')), 'no cipher domain scenery');

// Sprite files referenced by shops/dressing exist on disk.
for (const shop of world.shops) {
  check(existsSync(join(process.cwd(), 'public', shop.keeperSpriteUri)), `keeper sprite ${shop.keeperSpriteUri}`);
}
world.update(2.5);
check(true, 'ambient update runs (crystals, blades, shaders)');
// Poisson detail scatter: spacing, kinds, canon, instanced chunks.
const scatter = mod.buildDetailScatterPlan(mod.terrainHeightAt, world.colliders);
check(scatter.length === world.counts.detailScatter && scatter.length >= 250,
  `detail scatter planned + built (${scatter.length} pieces)`);
const scatterKinds = new Set(scatter.map((d) => d.kind));
for (const kind of ['grass-tuft', 'flower', 'pebble', 'reed', 'ember', 'mist-mote']) {
  check(scatterKinds.has(kind), `detail kind ${kind} present`);
}
check(scatter.every((d) => d.kind !== 'ember' || d.region === 'fire'),
  'embers only in Fire');
check(scatter.every((d) => d.kind !== 'mist-mote'
  || (d.region === 'dark' && d.domain === null)),
  'mist motes only in Dark, domain null');
check(scatter.every((d) => Math.hypot(d.x, d.z) < 150), 'detail scatter on disc');
{
  const cell = mod.DETAIL_MIN_SPACING;
  const hash = new Map();
  let spacingOk = true;
  for (const piece of scatter) {
    const cx = Math.floor(piece.x / cell), cz = Math.floor(piece.z / cell);
    for (let i = -1; i <= 1 && spacingOk; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const q of hash.get(`${cx + i},${cz + j}`) ?? []) {
          if (Math.hypot(piece.x - q.x, piece.z - q.z) < cell - 0.001) spacingOk = false;
        }
      }
    }
    const k = `${cx},${cz}`;
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k).push(piece);
  }
  check(spacingOk, `poisson spacing >= ${cell} between detail pieces`);
}
const scatterMeshes = [];
world.group.traverse((obj) => {
  if (obj.name?.startsWith('detail-scatter-')) scatterMeshes.push(obj);
});
check(scatterMeshes.length >= 6 && scatterMeshes.length <= 60,
  `detail scatter instanced in ${scatterMeshes.length} chunk meshes`);
check(scatterMeshes.reduce((n, m) => n + m.count, 0) === scatter.length,
  'instanced chunk counts sum to scatter plan');
// Building enterability audit + the one in-place enterable building.
check(mod.BUILDING_ENTERABILITY_AUDIT.settlementBuildings === 50
  && mod.BUILDING_ENTERABILITY_AUDIT.enterableInPlace === 6
  && mod.BUILDING_ENTERABILITY_AUDIT.solidSceneryBuildings === 44
  && mod.BUILDING_ENTERABILITY_AUDIT.towerShaftsSolid === 5
  && mod.BUILDING_ENTERABILITY_AUDIT.annexInteriors === 12,
  'audit: 6/50 buildings enterable in place, 44 solid, 5 solid tower shafts, 12 annex rooms');
check(world.enterableBuildings.length === 6, 'exactly six enterable buildings built');
check(mod.ENTERABLE_BUILDING_PLACEMENT_IDS.join()
  === 'wind-inn-7,water-inn-7,earth-inn-7,fire-inn-7,dark-inn-7,wind-forge-2',
  'enterable placements are the five Inns incl. Dark region + Wind Forge');
const inn = world.enterableBuildings.find((b) => b.placementId === 'wind-inn-7');
check(inn.placementId === 'wind-inn-7' && inn.kind === 'inn' && inn.region === 'wind'
  && inn.domain === 'wind' && inn.enterable === true, 'Wind Inn is the enterable building');
check(inn.footprint.width === 4.2 && inn.footprint.depth === 3.8
  && inn.footprint.wallHeight === 3.6, 'inn keeps the shared inn footprint/scale');
check(inn.door.width >= 0.84 + 0.4 && inn.door.height >= 2.0,
  `doorway ${inn.door.width}x${inn.door.height}m clears the 0.42-radius player`);
check(mod.enterableBuildingPathClear(world.colliders, inn),
  'swept entry -> interior path is collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...inn, entry: inn.interiorSpawn, interiorSpawn: inn.exit }),
  'swept interior -> exit path is collider-free (no trigger needed)');
const innLocal = (lx, lz) => ({
  x: inn.centre.x + lx * Math.cos(inn.rotationY) + lz * Math.sin(inn.rotationY),
  z: inn.centre.z - lx * Math.sin(inn.rotationY) + lz * Math.cos(inn.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'hearth'], [1.18, 0.85, 'bed']]) {
  const probe = innLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z, inn.centre.y + 0.05, 0),
    `inn ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, inn.interiorSpawn.x, inn.interiorSpawn.z,
  inn.centre.y + 0.05), 'inn interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, inn.entry.x, inn.entry.z,
  inn.centre.y + 0.05), 'inn entry point clear at player radius');
for (const needed of ['wind-inn-7', 'wind-inn-7-wall-back', 'wind-inn-7-door-lintel',
  'wind-inn-7-door-open', 'wind-inn-7-threshold', 'wind-inn-7-ceiling',
  'wind-inn-7-hearth', 'wind-inn-7-hearth-fire', 'wind-inn-7-table',
  'wind-inn-7-bed', 'wind-inn-7-shelf', 'wind-inn-7-lamp', 'wind-inn-7-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(inn.furnitureIds.length === 6
  && inn.furnitureIds.every((id) => names.has(id)), 'inn furniture rows all built');
check(inn.cookingStation.id === 'wind-inn-hearth'
  && inn.cookingStation.reuses === 'fieldTools.cookFish'
  && inn.cookingStation.grants === false
  && inn.cookingStation.promptWired === true
  && inn.cookingStation.interactRadius > 0,
  'hearth reuses existing cooking, grants nothing, prompt wired');
// Second enterable building: Water Inn, same shell/pattern.
const waterInn = world.enterableBuildings.find((b) => b.placementId === 'water-inn-7');
check(!!waterInn && waterInn.id === 'water-inn' && waterInn.kind === 'inn'
  && waterInn.region === 'water' && waterInn.domain === 'water'
  && waterInn.enterable === true, 'Water Inn is the second enterable building');
check(waterInn.footprint.width === 4.2 && waterInn.footprint.depth === 3.8
  && waterInn.footprint.wallHeight === 3.6
  && waterInn.door.width >= 0.84 + 0.4 && waterInn.door.height >= 2.0,
  'water inn keeps the shared inn footprint + doorway clearance');
check(mod.enterableBuildingPathClear(world.colliders, waterInn),
  'water inn swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...waterInn, entry: waterInn.interiorSpawn, interiorSpawn: waterInn.exit }),
  'water inn swept interior -> exit path collider-free');
const waterLocal = (lx, lz) => ({
  x: waterInn.centre.x + lx * Math.cos(waterInn.rotationY) + lz * Math.sin(waterInn.rotationY),
  z: waterInn.centre.z - lx * Math.sin(waterInn.rotationY) + lz * Math.cos(waterInn.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'hearth'], [1.18, 0.85, 'bed']]) {
  const probe = waterLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z, waterInn.centre.y + 0.05, 0),
    `water inn ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, waterInn.interiorSpawn.x,
  waterInn.interiorSpawn.z, waterInn.centre.y + 0.05),
  'water inn interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, waterInn.entry.x, waterInn.entry.z,
  waterInn.centre.y + 0.05), 'water inn entry point clear at player radius');
for (const needed of ['water-inn-7', 'water-inn-7-wall-back', 'water-inn-7-door-lintel',
  'water-inn-7-door-open', 'water-inn-7-threshold', 'water-inn-7-ceiling',
  'water-inn-7-hearth', 'water-inn-7-hearth-fire', 'water-inn-7-table',
  'water-inn-7-bed', 'water-inn-7-shelf', 'water-inn-7-lamp', 'water-inn-7-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(waterInn.furnitureIds.length === 6
  && waterInn.furnitureIds.every((id) => names.has(id)),
  'water inn furniture rows all built');
check(waterInn.cookingStation.id === 'water-inn-hearth'
  && waterInn.cookingStation.reuses === 'fieldTools.cookFish'
  && waterInn.cookingStation.grants === false
  && waterInn.cookingStation.promptWired === true,
  'water inn hearth reuses cooking, grants nothing, prompt wired');

// Third enterable building: Earth Inn, same shell/pattern.
const earthInn = world.enterableBuildings.find((b) => b.placementId === 'earth-inn-7');
check(!!earthInn && earthInn.id === 'earth-inn' && earthInn.kind === 'inn'
  && earthInn.region === 'earth' && earthInn.domain === 'earth'
  && earthInn.enterable === true, 'Earth Inn is the third enterable building');
check(earthInn.footprint.width === 4.2 && earthInn.footprint.depth === 3.8
  && earthInn.footprint.wallHeight === 3.6
  && earthInn.door.width >= 0.84 + 0.4 && earthInn.door.height >= 2.0,
  'earth inn keeps the shared inn footprint + doorway clearance');
check(mod.enterableBuildingPathClear(world.colliders, earthInn),
  'earth inn swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...earthInn, entry: earthInn.interiorSpawn, interiorSpawn: earthInn.exit }),
  'earth inn swept interior -> exit path collider-free');
const earthLocal = (lx, lz) => ({
  x: earthInn.centre.x + lx * Math.cos(earthInn.rotationY) + lz * Math.sin(earthInn.rotationY),
  z: earthInn.centre.z - lx * Math.sin(earthInn.rotationY) + lz * Math.cos(earthInn.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'hearth'], [1.18, 0.85, 'bed']]) {
  const probe = earthLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z, earthInn.centre.y + 0.05, 0),
    `earth inn ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, earthInn.interiorSpawn.x,
  earthInn.interiorSpawn.z, earthInn.centre.y + 0.05),
  'earth inn interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, earthInn.entry.x, earthInn.entry.z,
  earthInn.centre.y + 0.05), 'earth inn entry point clear at player radius');
for (const needed of ['earth-inn-7', 'earth-inn-7-wall-back', 'earth-inn-7-door-lintel',
  'earth-inn-7-door-open', 'earth-inn-7-threshold', 'earth-inn-7-ceiling',
  'earth-inn-7-hearth', 'earth-inn-7-hearth-fire', 'earth-inn-7-table',
  'earth-inn-7-bed', 'earth-inn-7-shelf', 'earth-inn-7-lamp', 'earth-inn-7-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(earthInn.furnitureIds.length === 6
  && earthInn.furnitureIds.every((id) => names.has(id)),
  'earth inn furniture rows all built');
check(earthInn.cookingStation.id === 'earth-inn-hearth'
  && earthInn.cookingStation.reuses === 'fieldTools.cookFish'
  && earthInn.cookingStation.grants === false
  && earthInn.cookingStation.promptWired === true,
  'earth inn hearth reuses cooking, grants nothing, prompt wired');

// Fourth enterable building: Fire Inn, same shell/pattern.
const fireInn = world.enterableBuildings.find((b) => b.placementId === 'fire-inn-7');
check(!!fireInn && fireInn.id === 'fire-inn' && fireInn.kind === 'inn'
  && fireInn.region === 'fire' && fireInn.domain === 'fire'
  && fireInn.enterable === true, 'Fire Inn is the fourth enterable building');
check(fireInn.footprint.width === 4.2 && fireInn.footprint.depth === 3.8
  && fireInn.footprint.wallHeight === 3.6
  && fireInn.door.width >= 0.84 + 0.4 && fireInn.door.height >= 2.0,
  'fire inn keeps the shared inn footprint + doorway clearance');
check(mod.enterableBuildingPathClear(world.colliders, fireInn),
  'fire inn swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...fireInn, entry: fireInn.interiorSpawn, interiorSpawn: fireInn.exit }),
  'fire inn swept interior -> exit path collider-free');
const fireLocal = (lx, lz) => ({
  x: fireInn.centre.x + lx * Math.cos(fireInn.rotationY) + lz * Math.sin(fireInn.rotationY),
  z: fireInn.centre.z - lx * Math.sin(fireInn.rotationY) + lz * Math.cos(fireInn.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'hearth'], [1.18, 0.85, 'bed']]) {
  const probe = fireLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z, fireInn.centre.y + 0.05, 0),
    `fire inn ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, fireInn.interiorSpawn.x,
  fireInn.interiorSpawn.z, fireInn.centre.y + 0.05),
  'fire inn interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, fireInn.entry.x, fireInn.entry.z,
  fireInn.centre.y + 0.05), 'fire inn entry point clear at player radius');
for (const needed of ['fire-inn-7', 'fire-inn-7-wall-back', 'fire-inn-7-door-lintel',
  'fire-inn-7-door-open', 'fire-inn-7-threshold', 'fire-inn-7-ceiling',
  'fire-inn-7-hearth', 'fire-inn-7-hearth-fire', 'fire-inn-7-table',
  'fire-inn-7-bed', 'fire-inn-7-shelf', 'fire-inn-7-lamp', 'fire-inn-7-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(fireInn.furnitureIds.length === 6
  && fireInn.furnitureIds.every((id) => names.has(id)),
  'fire inn furniture rows all built');
check(fireInn.cookingStation.id === 'fire-inn-hearth'
  && fireInn.cookingStation.reuses === 'fieldTools.cookFish'
  && fireInn.cookingStation.grants === false
  && fireInn.cookingStation.promptWired === true,
  'fire inn hearth reuses cooking, grants nothing, prompt wired');

// Fifth enterable building: Dark-region Inn, same shell/pattern.
// Canon: Dark is a Darkness-spirit region, never a domain.
const darkInn = world.enterableBuildings.find((b) => b.placementId === 'dark-inn-7');
check(!!darkInn && darkInn.id === 'dark-inn' && darkInn.kind === 'inn'
  && darkInn.region === 'dark' && darkInn.domain === null
  && darkInn.enterable === true
  && /not a domain/.test(darkInn.label),
  'Dark Inn is the fifth enterable building, domain null (region, not domain)');
check(darkInn.footprint.width === 4.2 && darkInn.footprint.depth === 3.8
  && darkInn.footprint.wallHeight === 3.6
  && darkInn.door.width >= 0.84 + 0.4 && darkInn.door.height >= 2.0,
  'dark inn keeps the shared inn footprint + doorway clearance');
check(mod.enterableBuildingPathClear(world.colliders, darkInn),
  'dark inn swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...darkInn, entry: darkInn.interiorSpawn, interiorSpawn: darkInn.exit }),
  'dark inn swept interior -> exit path collider-free');
const darkLocal = (lx, lz) => ({
  x: darkInn.centre.x + lx * Math.cos(darkInn.rotationY) + lz * Math.sin(darkInn.rotationY),
  z: darkInn.centre.z - lx * Math.sin(darkInn.rotationY) + lz * Math.cos(darkInn.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'hearth'], [1.18, 0.85, 'bed']]) {
  const probe = darkLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z, darkInn.centre.y + 0.05, 0),
    `dark inn ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, darkInn.interiorSpawn.x,
  darkInn.interiorSpawn.z, darkInn.centre.y + 0.05),
  'dark inn interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, darkInn.entry.x, darkInn.entry.z,
  darkInn.centre.y + 0.05), 'dark inn entry point clear at player radius');
for (const needed of ['dark-inn-7', 'dark-inn-7-wall-back', 'dark-inn-7-door-lintel',
  'dark-inn-7-door-open', 'dark-inn-7-threshold', 'dark-inn-7-ceiling',
  'dark-inn-7-hearth', 'dark-inn-7-hearth-fire', 'dark-inn-7-table',
  'dark-inn-7-bed', 'dark-inn-7-shelf', 'dark-inn-7-lamp', 'dark-inn-7-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(darkInn.furnitureIds.length === 6
  && darkInn.furnitureIds.every((id) => names.has(id)),
  'dark inn furniture rows all built');
check(darkInn.cookingStation.id === 'dark-inn-hearth'
  && darkInn.cookingStation.reuses === 'fieldTools.cookFish'
  && darkInn.cookingStation.grants === false
  && darkInn.cookingStation.promptWired === true,
  'dark inn hearth reuses cooking, grants nothing, prompt wired');
// Sixth enterable building: Wind Forge workshop, same shell pattern
// at forge scale (2.9m walls), workbench fronts existing crafting.
const forge = world.enterableBuildings.find((b) => b.placementId === 'wind-forge-2');
check(!!forge && forge.id === 'wind-forge' && forge.kind === 'forge'
  && forge.region === 'wind' && forge.domain === 'wind'
  && forge.enterable === true, 'Wind Forge is the sixth enterable building');
check(forge.footprint.width === 4.2 && forge.footprint.depth === 3.8
  && forge.footprint.wallHeight === 2.9
  && forge.door.width >= 0.84 + 0.4 && forge.door.height >= 2.0,
  'forge keeps the shared forge footprint/scale, doorway clears player');
check(mod.enterableBuildingPathClear(world.colliders, forge),
  'forge swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...forge, entry: forge.interiorSpawn, interiorSpawn: forge.exit }),
  'forge swept interior -> exit path collider-free');
const forgeLocal = (lx, lz) => ({
  x: forge.centre.x + lx * Math.cos(forge.rotationY) + lz * Math.sin(forge.rotationY),
  z: forge.centre.z - lx * Math.sin(forge.rotationY) + lz * Math.cos(forge.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'anvil'], [1.08, -0.55, 'workbench']]) {
  const probe = forgeLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z, forge.centre.y + 0.05, 0),
    `forge ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, forge.interiorSpawn.x,
  forge.interiorSpawn.z, forge.centre.y + 0.05),
  'forge interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, forge.entry.x, forge.entry.z,
  forge.centre.y + 0.05), 'forge entry point clear at player radius');
for (const needed of ['wind-forge-2', 'wind-forge-2-wall-back', 'wind-forge-2-door-lintel',
  'wind-forge-2-door-open', 'wind-forge-2-threshold', 'wind-forge-2-ceiling',
  'wind-forge-2-anvil', 'wind-forge-2-forge-coals', 'wind-forge-2-workbench',
  'wind-forge-2-quench', 'wind-forge-2-tool-rack', 'wind-forge-2-lamp',
  'wind-forge-2-rug', 'wind-forge-2-chimney']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(forge.furnitureIds.length === 6
  && forge.furnitureIds.every((id) => names.has(id)),
  'forge furniture rows all built');
check(forge.cookingStation === null
  && forge.workbenchStation.id === 'wind-forge-workbench'
  && forge.workbenchStation.reuses === 'crafting.CRAFT_RECIPES'
  && forge.workbenchStation.grants === false
  && forge.workbenchStation.promptWired === true,
  'forge workbench reuses existing crafting, grants nothing, prompt wired');
check(world.enterableBuildings.filter((b) => b.kind === 'inn')
  .every((b) => b.workbenchStation === null && b.cookingStation !== null),
  'inns keep hearth only, no workbench station');
// Shelter + map: inside settlement safe zones, inn markers present.
const fireZone = world.safeZoneAt(fireInn.centre.x, fireInn.centre.z);
check(!!fireZone && fireZone.affiliation === 'fire',
  'fire inn sits inside the Fire settlement safe zone (shelter)');
const darkZone = world.safeZoneAt(darkInn.centre.x, darkInn.centre.z);
check(!!darkZone && darkZone.affiliation === 'dark' && darkZone.domain === null,
  'dark inn sits inside the Dark settlement safe zone (shelter), domain null');
const innMarkers = mod.blueprintWorldMarkers(world, { kinds: ['inn'] });
check(innMarkers.length === 5
  && innMarkers.some((m) => m.id === 'fire-inn' && m.domain === 'fire'
    && m.glyph === mod.BLUEPRINT_MARKER_LEGEND.inn.glyph)
  && innMarkers.some((m) => m.id === 'dark-inn' && m.region === 'dark'
    && m.domain === null
    && m.glyph === mod.BLUEPRINT_MARKER_LEGEND.inn.glyph),
  'map markers include all 5 enterable inns incl. Dark (domain null)');
const forgeZone = world.safeZoneAt(forge.centre.x, forge.centre.z);
check(!!forgeZone && forgeZone.affiliation === 'wind',
  'forge sits inside the Wind settlement safe zone (shelter)');
const forgeMarkers = mod.blueprintWorldMarkers(world, { kinds: ['forge'] });
check(forgeMarkers.length === 1 && forgeMarkers[0].id === 'wind-forge'
  && forgeMarkers[0].domain === 'wind'
  && forgeMarkers[0].glyph === mod.BLUEPRINT_MARKER_LEGEND.forge.glyph,
  'map marker for the enterable Wind Forge');
check(mod.blueprintWorldMarkers(world).length === 37,
  '37 map markers total (incl. 5 inns + Wind Forge)');
check(!names.has('wind-inn-7-door') && !names.has('water-inn-7-door')
  && !names.has('earth-inn-7-door') && !names.has('fire-inn-7-door')
  && !names.has('dark-inn-7-door') && !names.has('wind-forge-2-door')
  && names.has('wind-shop-1-door')
  && names.has('water-forge-2-door')
  && names.has('dark-shop-1-door')
  && names.has('dark-lodge-5-door'),
  'enterable buildings: painted doors replaced; other buildings keep solid doors');

world.update(2.5, { player: { x: 0, z: 0 }, reducedMotion: true });
check(true, 'reduced-motion update with detail glow runs');

console.log(`\n${passed}/${passed} blueprint-world checks passed`);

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
  && mod.BUILDING_ENTERABILITY_AUDIT.enterableInPlace === 50
  && mod.BUILDING_ENTERABILITY_AUDIT.solidSceneryBuildings === 0
  && mod.BUILDING_ENTERABILITY_AUDIT.towerShaftsSolid === 0
  && mod.BUILDING_ENTERABILITY_AUDIT.towerGroundFloorsEnterable === 5
  && mod.BUILDING_ENTERABILITY_AUDIT.towerUpperFloorsEnterable === 15
  && mod.BUILDING_ENTERABILITY_AUDIT.towerCrownHatchesSealed === 5
  && mod.BUILDING_ENTERABILITY_AUDIT.annexInteriors === 12,
  'audit: 50/50 buildings enterable in place, 0 solid, 5 tower ground floors + 15 landings enterable, crown hatches sealed, 12 annex rooms');
check(world.enterableBuildings.length === 50, 'exactly fifty enterable buildings built');
check(mod.ENTERABLE_BUILDING_PLACEMENT_IDS.join()
  === 'wind-inn-7,water-inn-7,earth-inn-7,fire-inn-7,dark-inn-7,wind-forge-2,wind-infirmary-3,wind-archive-4,wind-lodge-5,wind-atelier-6,wind-stable-8,wind-house-9,wind-house-0,wind-shop-1,water-forge-2,water-infirmary-3,water-archive-4,water-lodge-5,water-atelier-6,water-stable-8,water-house-9,water-house-0,water-shop-1,earth-forge-2,earth-infirmary-3,earth-archive-4,earth-lodge-5,earth-atelier-6,earth-stable-8,earth-house-9,earth-house-0,earth-shop-1,fire-forge-2,fire-infirmary-3,fire-archive-4,fire-lodge-5,fire-atelier-6,fire-stable-8,fire-house-9,fire-house-0,fire-shop-1,dark-forge-2,dark-infirmary-3,dark-archive-4,dark-lodge-5,dark-atelier-6,dark-stable-8,dark-house-9,dark-house-0,dark-shop-1',
  'enterable placements are all 50 buildings: five complete rings incl. Fire + Dark region');
{
  const earthRing = world.enterableBuildings.filter((b) => b.region === 'earth');
  check(earthRing.length === 10
    && earthRing.every((b) => b.domain === 'earth' && b.enterable === true
      && b.furnitureIds.length >= 5
      && mod.enterableBuildingPathClear(world.colliders, b)),
    'Earth ring: all 10 enterable in place, furnished, swept paths clear');
  const stations = earthRing.flatMap((b) => [b.cookingStation, b.workbenchStation,
    b.treatmentStation, b.readingStation, b.noticeStation, b.fittingStation,
    b.mountStation, b.householdStation, b.counterStation].filter(Boolean));
  check(stations.length === 10
    && stations.every((st) => st.grants === false && st.promptWired === true),
    'Earth ring: exactly one grant-free prompt-wired station per building');
  for (const [region, domain] of [['fire', 'fire'], ['dark', null]]) {
    const ring = world.enterableBuildings.filter((b) => b.region === region);
    check(ring.length === 10
      && ring.every((b) => b.domain === domain && b.enterable === true
        && b.furnitureIds.length >= 5
        && mod.enterableBuildingPathClear(world.colliders, b)
        && world.safeZoneAt(b.centre.x, b.centre.z)?.affiliation === region),
      `${region} ring: all 10 enterable in place, furnished, swept paths clear, safe-zone shelter, domain ${domain}`);
    const ringStations = ring.flatMap((b) => [b.cookingStation, b.workbenchStation,
      b.treatmentStation, b.readingStation, b.noticeStation, b.fittingStation,
      b.mountStation, b.householdStation, b.counterStation].filter(Boolean));
    check(ringStations.length === 10
      && ringStations.every((st) => st.grants === false && st.promptWired === true)
      && new Set(ring.map((b) => b.id)).size === 10
      && new Set(ringStations.map((st) => st.id)).size === 10,
      `${region} ring: exactly one grant-free prompt-wired station per building, ids unique`);
  }
  check(world.enterableBuildings.filter((b) => b.region === 'dark')
    .every((b) => b.label.includes('Darkness-spirit region')),
    'Dark ring labels spell out Darkness-spirit region, never a domain');
  check(new Set(world.enterableBuildings.map((b) => b.id)).size === 50,
    'all 50 enterable building ids unique');
  // Tower ground floors + upper landings: enterable staging and
  // spiral ascent, grant-free, crown hatch sealed.
  check(world.towers.length === 5 && world.towers.every((t) =>
    t.groundFloor.enterable === true && t.groundFloor.upperShaftSealed === false
    && t.groundFloor.furnitureIds.length >= 5
    && t.groundFloor.stagingStation.grants === false
    && t.groundFloor.stagingStation.promptWired === true
    && t.upperFloors.length === 3
    && t.upperFloors.every((f) => f.enterable === true
      && f.furnitureIds.length >= 5 && f.station.grants === false)
    && t.ascent.treadCount === 42 && t.ascent.crownHatchSealed === true
    && t.ascent.crystalAccess === false
    && (t.region === 'dark' ? t.domain === null : t.domain === t.region)),
    'all 5 towers: staging + 3 landings enterable, grant-free, crown hatch sealed, Dark domain null');
}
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
  .every((b) => b.workbenchStation === null && b.treatmentStation === null
    && b.readingStation === null && b.cookingStation !== null),
  'inns keep hearth only, no workbench/treatment/reading station');
// Seventh enterable building: Wind Infirmary treatment room, same
// shell pattern at infirmary scale (2.9m walls), station fronts the
// existing carried-treatment consumables (no free heal).
const infirmary = world.enterableBuildings.find((b) => b.placementId === 'wind-infirmary-3');
check(!!infirmary && infirmary.id === 'wind-infirmary' && infirmary.kind === 'infirmary'
  && infirmary.region === 'wind' && infirmary.domain === 'wind'
  && infirmary.enterable === true, 'Wind Infirmary is the seventh enterable building');
check(infirmary.footprint.width === 4.2 && infirmary.footprint.depth === 3.8
  && infirmary.footprint.wallHeight === 2.9
  && infirmary.door.width === 1.6 && infirmary.door.height >= 2.0,
  'infirmary keeps shared footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, infirmary),
  'infirmary swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...infirmary, entry: infirmary.interiorSpawn, interiorSpawn: infirmary.exit }),
  'infirmary swept interior -> exit path collider-free');
const infirmaryLocal = (lx, lz) => ({
  x: infirmary.centre.x + lx * Math.cos(infirmary.rotationY)
    + lz * Math.sin(infirmary.rotationY),
  z: infirmary.centre.z - lx * Math.sin(infirmary.rotationY)
    + lz * Math.cos(infirmary.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'treatment bed'],
  [1.08, -0.55, 'medicine cabinet']]) {
  const probe = infirmaryLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    infirmary.centre.y + 0.05, 0), `infirmary ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, infirmary.interiorSpawn.x,
  infirmary.interiorSpawn.z, infirmary.centre.y + 0.05),
  'infirmary interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, infirmary.entry.x,
  infirmary.entry.z, infirmary.centre.y + 0.05),
  'infirmary entry point clear at player radius');
for (const needed of ['wind-infirmary-3', 'wind-infirmary-3-wall-back',
  'wind-infirmary-3-door-lintel', 'wind-infirmary-3-door-open',
  'wind-infirmary-3-threshold', 'wind-infirmary-3-ceiling',
  'wind-infirmary-3-treatment-bed', 'wind-infirmary-3-medicine-cabinet',
  'wind-infirmary-3-cot', 'wind-infirmary-3-supply-shelf',
  'wind-infirmary-3-lamp', 'wind-infirmary-3-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(infirmary.furnitureIds.length === 6
  && infirmary.furnitureIds.every((id) => names.has(id)),
  'infirmary furniture rows all built');
check(infirmary.cookingStation === null && infirmary.workbenchStation === null
  && infirmary.treatmentStation.id === 'wind-infirmary-treatment'
  && infirmary.treatmentStation.reuses === 'engine.useConsumable'
  && infirmary.treatmentStation.grants === false
  && infirmary.treatmentStation.promptWired === true,
  'infirmary treatment reuses existing consumables, grants nothing, prompt wired');
// Eighth enterable building: Wind Archive reading room, same shell
// pattern at archive scale (3.6m walls), desk fronts existing Codex.
const archive = world.enterableBuildings.find((b) => b.placementId === 'wind-archive-4');
check(!!archive && archive.id === 'wind-archive' && archive.kind === 'archive'
  && archive.region === 'wind' && archive.domain === 'wind'
  && archive.enterable === true, 'Wind Archive is the eighth enterable building');
check(archive.footprint.width === 4.2 && archive.footprint.depth === 3.8
  && archive.footprint.wallHeight === 3.6
  && archive.door.width === 1.6 && archive.door.height >= 2.0,
  'archive keeps shared footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, archive),
  'archive swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...archive, entry: archive.interiorSpawn, interiorSpawn: archive.exit }),
  'archive swept interior -> exit path collider-free');
const archiveLocal = (lx, lz) => ({
  x: archive.centre.x + lx * Math.cos(archive.rotationY)
    + lz * Math.sin(archive.rotationY),
  z: archive.centre.z - lx * Math.sin(archive.rotationY)
    + lz * Math.cos(archive.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'reading desk'],
  [1.08, -0.55, 'bookshelf']]) {
  const probe = archiveLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    archive.centre.y + 0.05, 0), `archive ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, archive.interiorSpawn.x,
  archive.interiorSpawn.z, archive.centre.y + 0.05),
  'archive interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, archive.entry.x,
  archive.entry.z, archive.centre.y + 0.05),
  'archive entry point clear at player radius');
for (const needed of ['wind-archive-4', 'wind-archive-4-wall-back',
  'wind-archive-4-door-lintel', 'wind-archive-4-door-open',
  'wind-archive-4-threshold', 'wind-archive-4-ceiling',
  'wind-archive-4-reading-desk', 'wind-archive-4-bookshelf',
  'wind-archive-4-scroll-rack', 'wind-archive-4-archive-shelf',
  'wind-archive-4-lamp', 'wind-archive-4-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(archive.furnitureIds.length === 6
  && archive.furnitureIds.every((id) => names.has(id)),
  'archive furniture rows all built');
check(archive.cookingStation === null && archive.workbenchStation === null
  && archive.treatmentStation === null && archive.noticeStation === null
  && archive.fittingStation === null
  && archive.readingStation.id === 'wind-archive-reading-desk'
  && archive.readingStation.reuses === 'presentation.CODEX'
  && archive.readingStation.grants === false
  && archive.readingStation.promptWired === true,
  'archive desk reuses existing Codex, grants nothing, prompt wired');

// Ninth enterable building: Wind Guild Lodge hall, same shell
// pattern at lodge scale (2.9m walls), notice board fronts the
// existing bundled developer notices.
const lodge = world.enterableBuildings.find((b) => b.placementId === 'wind-lodge-5');
check(!!lodge && lodge.id === 'wind-lodge' && lodge.kind === 'lodge'
  && lodge.region === 'wind' && lodge.domain === 'wind'
  && lodge.enterable === true, 'Wind Guild Lodge is the ninth enterable building');
check(lodge.footprint.width === 4.2 && lodge.footprint.depth === 3.8
  && lodge.footprint.wallHeight === 2.9
  && lodge.door.width === 1.4 && lodge.door.height >= 2.0,
  'lodge keeps shared footprint/scale; axis-aligned 1.4m doorway clears');
check(mod.enterableBuildingPathClear(world.colliders, lodge),
  'lodge swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...lodge, entry: lodge.interiorSpawn, interiorSpawn: lodge.exit }),
  'lodge swept interior -> exit path collider-free');
const lodgeLocal = (lx, lz) => ({
  x: lodge.centre.x + lx * Math.cos(lodge.rotationY)
    + lz * Math.sin(lodge.rotationY),
  z: lodge.centre.z - lx * Math.sin(lodge.rotationY)
    + lz * Math.cos(lodge.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'notice board'],
  [1.08, -0.55, 'long table']]) {
  const probe = lodgeLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    lodge.centre.y + 0.05, 0), `lodge ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, lodge.interiorSpawn.x,
  lodge.interiorSpawn.z, lodge.centre.y + 0.05),
  'lodge interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, lodge.entry.x,
  lodge.entry.z, lodge.centre.y + 0.05),
  'lodge entry point clear at player radius');
for (const needed of ['wind-lodge-5', 'wind-lodge-5-wall-back',
  'wind-lodge-5-door-lintel', 'wind-lodge-5-door-open',
  'wind-lodge-5-threshold', 'wind-lodge-5-ceiling',
  'wind-lodge-5-notice-board', 'wind-lodge-5-long-table',
  'wind-lodge-5-bench-row', 'wind-lodge-5-trophy-shelf',
  'wind-lodge-5-lamp', 'wind-lodge-5-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(lodge.furnitureIds.length === 6
  && lodge.furnitureIds.every((id) => names.has(id)),
  'lodge furniture rows all built');
check(lodge.cookingStation === null && lodge.workbenchStation === null
  && lodge.treatmentStation === null && lodge.readingStation === null
  && lodge.fittingStation === null
  && lodge.noticeStation.id === 'wind-lodge-notice-board'
  && lodge.noticeStation.reuses === 'socialDaily.DEVELOPER_NOTICES'
  && lodge.noticeStation.grants === false
  && lodge.noticeStation.promptWired === true,
  'lodge board reuses bundled notices, grants nothing, prompt wired');
// Tenth enterable building: Wind Sleeve Atelier fitting room, same
// shell pattern at atelier scale (2.9m walls), fitting stand fronts
// the existing armour/accessories summary.
const atelier = world.enterableBuildings.find((b) => b.placementId === 'wind-atelier-6');
check(!!atelier && atelier.id === 'wind-atelier' && atelier.kind === 'atelier'
  && atelier.region === 'wind' && atelier.domain === 'wind'
  && atelier.enterable === true, 'Wind Sleeve Atelier is the tenth enterable building');
check(atelier.footprint.width === 4.2 && atelier.footprint.depth === 3.8
  && atelier.footprint.wallHeight === 2.9
  && atelier.door.width === 1.6 && atelier.door.height >= 2.0,
  'atelier keeps shared footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, atelier),
  'atelier swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...atelier, entry: atelier.interiorSpawn, interiorSpawn: atelier.exit }),
  'atelier swept interior -> exit path collider-free');
const atelierLocal = (lx, lz) => ({
  x: atelier.centre.x + lx * Math.cos(atelier.rotationY)
    + lz * Math.sin(atelier.rotationY),
  z: atelier.centre.z - lx * Math.sin(atelier.rotationY)
    + lz * Math.cos(atelier.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'fitting stand'],
  [1.08, -0.55, 'armour rack']]) {
  const probe = atelierLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    atelier.centre.y + 0.05, 0), `atelier ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, atelier.interiorSpawn.x,
  atelier.interiorSpawn.z, atelier.centre.y + 0.05),
  'atelier interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, atelier.entry.x,
  atelier.entry.z, atelier.centre.y + 0.05),
  'atelier entry point clear at player radius');
for (const needed of ['wind-atelier-6', 'wind-atelier-6-wall-back',
  'wind-atelier-6-door-lintel', 'wind-atelier-6-door-open',
  'wind-atelier-6-threshold', 'wind-atelier-6-ceiling',
  'wind-atelier-6-fitting-stand', 'wind-atelier-6-armour-rack',
  'wind-atelier-6-cloth-rack', 'wind-atelier-6-dye-shelf',
  'wind-atelier-6-lamp', 'wind-atelier-6-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(atelier.furnitureIds.length === 6
  && atelier.furnitureIds.every((id) => names.has(id)),
  'atelier furniture rows all built');
check(atelier.cookingStation === null && atelier.workbenchStation === null
  && atelier.treatmentStation === null && atelier.readingStation === null
  && atelier.noticeStation === null
  && atelier.fittingStation.id === 'wind-atelier-fitting-stand'
  && atelier.fittingStation.reuses === 'armourAccessories.armourSummary'
  && atelier.fittingStation.grants === false
  && atelier.fittingStation.promptWired === true,
  'atelier stand reuses armour summary, grants nothing, prompt wired');

// Eleventh enterable building: Wind Stable, same shell pattern at
// stable scale (wider 5.2m footprint, 2.9m walls), tack rack fronts
// the existing mounts system.
const stable = world.enterableBuildings.find((b) => b.placementId === 'wind-stable-8');
check(!!stable && stable.id === 'wind-stable' && stable.kind === 'stable'
  && stable.region === 'wind' && stable.domain === 'wind'
  && stable.enterable === true, 'Wind Stable is the eleventh enterable building');
check(stable.footprint.width === 5.2 && stable.footprint.depth === 3.8
  && stable.footprint.wallHeight === 2.9
  && stable.door.width === 1.6 && stable.door.height >= 2.0,
  'stable keeps shared wider footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, stable),
  'stable swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...stable, entry: stable.interiorSpawn, interiorSpawn: stable.exit }),
  'stable swept interior -> exit path collider-free');
const stableLocal = (lx, lz) => ({
  x: stable.centre.x + lx * Math.cos(stable.rotationY)
    + lz * Math.sin(stable.rotationY),
  z: stable.centre.z - lx * Math.sin(stable.rotationY)
    + lz * Math.cos(stable.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-2.45, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'tack rack'],
  [1.08, -0.55, 'stall divider']]) {
  const probe = stableLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    stable.centre.y + 0.05, 0), `stable ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, stable.interiorSpawn.x,
  stable.interiorSpawn.z, stable.centre.y + 0.05),
  'stable interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, stable.entry.x,
  stable.entry.z, stable.centre.y + 0.05),
  'stable entry point clear at player radius');
for (const needed of ['wind-stable-8', 'wind-stable-8-wall-back',
  'wind-stable-8-door-lintel', 'wind-stable-8-door-open',
  'wind-stable-8-threshold', 'wind-stable-8-ceiling',
  'wind-stable-8-tack-rack', 'wind-stable-8-stall-divider',
  'wind-stable-8-hay-bale', 'wind-stable-8-feed-shelf',
  'wind-stable-8-lamp', 'wind-stable-8-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(stable.furnitureIds.length === 6
  && stable.furnitureIds.every((id) => names.has(id)),
  'stable furniture rows all built');
check(stable.cookingStation === null && stable.workbenchStation === null
  && stable.treatmentStation === null && stable.readingStation === null
  && stable.noticeStation === null && stable.fittingStation === null
  && stable.householdStation === null && stable.counterStation === null
  && stable.mountStation.id === 'wind-stable-tack-rack'
  && stable.mountStation.reuses === 'mounts.MOUNTS'
  && stable.mountStation.grants === false
  && stable.mountStation.promptWired === true,
  'stable tack rack reuses mounts catalogue, grants nothing, prompt wired');
// Twelfth enterable building: Wind House, same shell pattern at
// house scale (2.9m walls), household ledger fronts the existing
// home-base/base-building state.
const house = world.enterableBuildings.find((b) => b.placementId === 'wind-house-9');
check(!!house && house.id === 'wind-house' && house.kind === 'house'
  && house.region === 'wind' && house.domain === 'wind'
  && house.enterable === true, 'Wind House is the twelfth enterable building');
check(house.footprint.width === 4.2 && house.footprint.depth === 3.8
  && house.footprint.wallHeight === 2.9
  && house.door.width === 1.6 && house.door.height >= 2.0,
  'house keeps shared footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, house),
  'house swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...house, entry: house.interiorSpawn, interiorSpawn: house.exit }),
  'house swept interior -> exit path collider-free');
const houseLocal = (lx, lz) => ({
  x: house.centre.x + lx * Math.cos(house.rotationY)
    + lz * Math.sin(house.rotationY),
  z: house.centre.z - lx * Math.sin(house.rotationY)
    + lz * Math.cos(house.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'household ledger'],
  [1.08, -0.55, 'dining table']]) {
  const probe = houseLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    house.centre.y + 0.05, 0), `house ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, house.interiorSpawn.x,
  house.interiorSpawn.z, house.centre.y + 0.05),
  'house interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, house.entry.x,
  house.entry.z, house.centre.y + 0.05),
  'house entry point clear at player radius');
for (const needed of ['wind-house-9', 'wind-house-9-wall-back',
  'wind-house-9-door-lintel', 'wind-house-9-door-open',
  'wind-house-9-threshold', 'wind-house-9-ceiling',
  'wind-house-9-household-ledger', 'wind-house-9-dining-table',
  'wind-house-9-bed', 'wind-house-9-pantry-shelf',
  'wind-house-9-lamp', 'wind-house-9-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(house.furnitureIds.length === 6
  && house.furnitureIds.every((id) => names.has(id)),
  'house furniture rows all built');
check(house.cookingStation === null && house.workbenchStation === null
  && house.treatmentStation === null && house.readingStation === null
  && house.noticeStation === null && house.fittingStation === null
  && house.mountStation === null && house.counterStation === null
  && house.householdStation.id === 'wind-house-household-ledger'
  && house.householdStation.reuses
    === 'homeBase.sanitizeHomeBase+baseBuilding.baseSummary'
  && house.householdStation.grants === false
  && house.householdStation.promptWired === true,
  'house ledger reuses home-base state, grants nothing, prompt wired');

// Thirteenth enterable building: second Wind House (wind-house-0),
// same shell/ledger pattern; distinct id/label/station from the
// first Wind House so markers and prompt targets never collide.
const house0 = world.enterableBuildings.find((b) => b.placementId === 'wind-house-0');
check(!!house0 && house0.id === 'wind-house-0' && house0.kind === 'house'
  && house0.region === 'wind' && house0.domain === 'wind'
  && house0.enterable === true
  && house0.id !== house.id && house0.label !== house.label,
  'second Wind House is the thirteenth enterable building, distinct from the first');
check(house0.footprint.width === 4.2 && house0.footprint.depth === 3.8
  && house0.footprint.wallHeight === 2.9
  && house0.door.width === 1.6 && house0.door.height >= 2.0,
  'second house keeps shared footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, house0),
  'second house swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...house0, entry: house0.interiorSpawn, interiorSpawn: house0.exit }),
  'second house swept interior -> exit path collider-free');
const house0Local = (lx, lz) => ({
  x: house0.centre.x + lx * Math.cos(house0.rotationY)
    + lz * Math.sin(house0.rotationY),
  z: house0.centre.z - lx * Math.sin(house0.rotationY)
    + lz * Math.cos(house0.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'household ledger'],
  [1.08, -0.55, 'dining table']]) {
  const probe = house0Local(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    house0.centre.y + 0.05, 0), `second house ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, house0.interiorSpawn.x,
  house0.interiorSpawn.z, house0.centre.y + 0.05),
  'second house interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, house0.entry.x,
  house0.entry.z, house0.centre.y + 0.05),
  'second house entry point clear at player radius');
for (const needed of ['wind-house-0', 'wind-house-0-wall-back',
  'wind-house-0-door-lintel', 'wind-house-0-door-open',
  'wind-house-0-threshold', 'wind-house-0-ceiling',
  'wind-house-0-household-ledger', 'wind-house-0-dining-table',
  'wind-house-0-bed', 'wind-house-0-pantry-shelf',
  'wind-house-0-lamp', 'wind-house-0-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(house0.furnitureIds.length === 6
  && house0.furnitureIds.every((id) => names.has(id)),
  'second house furniture rows all built');
check(house0.cookingStation === null && house0.workbenchStation === null
  && house0.treatmentStation === null && house0.readingStation === null
  && house0.noticeStation === null && house0.fittingStation === null
  && house0.mountStation === null && house0.counterStation === null
  && house0.householdStation.id === 'wind-house-0-household-ledger'
  && house0.householdStation.id !== house.householdStation.id
  && house0.householdStation.reuses
    === 'homeBase.sanitizeHomeBase+baseBuilding.baseSummary'
  && house0.householdStation.grants === false
  && house0.householdStation.promptWired === true,
  'second house ledger reuses home-base state, grants nothing, prompt wired');
// Fourteenth enterable building: Wind Shop (wind-shop-1), completing
// the Wind ring; counter fronts the existing canon catalogue.
const shop = world.enterableBuildings.find((b) => b.placementId === 'wind-shop-1');
check(!!shop && shop.id === 'wind-shop' && shop.kind === 'shop'
  && shop.region === 'wind' && shop.domain === 'wind'
  && shop.enterable === true, 'Wind Shop is the fourteenth enterable building');
check(shop.footprint.width === 4.2 && shop.footprint.depth === 3.8
  && shop.footprint.wallHeight === 2.9
  && shop.door.width === 1.6 && shop.door.height >= 2.0,
  'shop keeps shared footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, shop),
  'shop swept entry -> interior path collider-free at player radius (past keeper stall)');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...shop, entry: shop.interiorSpawn, interiorSpawn: shop.exit }),
  'shop swept interior -> exit path collider-free');
const shopLocal = (lx, lz) => ({
  x: shop.centre.x + lx * Math.cos(shop.rotationY)
    + lz * Math.sin(shop.rotationY),
  z: shop.centre.z - lx * Math.sin(shop.rotationY)
    + lz * Math.cos(shop.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'counter'],
  [1.08, -0.55, 'goods shelf']]) {
  const probe = shopLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    shop.centre.y + 0.05, 0), `shop ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, shop.interiorSpawn.x,
  shop.interiorSpawn.z, shop.centre.y + 0.05),
  'shop interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, shop.entry.x,
  shop.entry.z, shop.centre.y + 0.05),
  'shop entry point clear at player radius (keeper/stall clear of doorway)');
for (const needed of ['wind-shop-1', 'wind-shop-1-wall-back',
  'wind-shop-1-door-lintel', 'wind-shop-1-door-open',
  'wind-shop-1-threshold', 'wind-shop-1-ceiling',
  'wind-shop-1-counter', 'wind-shop-1-goods-shelf',
  'wind-shop-1-crate-stack', 'wind-shop-1-stock-shelf',
  'wind-shop-1-lamp', 'wind-shop-1-rug', 'wind-shop-1-awning',
  'shopkeeper-wind', 'shop-wind-stall']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(shop.furnitureIds.length === 6
  && shop.furnitureIds.every((id) => names.has(id)),
  'shop furniture rows all built');
check(shop.cookingStation === null && shop.workbenchStation === null
  && shop.treatmentStation === null && shop.readingStation === null
  && shop.noticeStation === null && shop.fittingStation === null
  && shop.mountStation === null && shop.householdStation === null
  && shop.counterStation.id === 'wind-shop-counter'
  && shop.counterStation.reuses === 'canon.SHOP_ITEMS'
  && shop.counterStation.grants === false
  && shop.counterStation.promptWired === true,
  'shop counter reuses canon catalogue, grants nothing, prompt wired');
check(world.shops.find((row) => row.id === 'shop-wind')?.purchasesWired === true,
  'keeper stall purchases wired via liveStations');
// Fifteenth + sixteenth enterable buildings: Water Forge and Water
// Infirmary, starting the Water ring in the same order as Wind —
// same shells/furniture/stations, grant-free, no new NPC/currency.
const waterForge = world.enterableBuildings.find((b) => b.placementId === 'water-forge-2');
check(!!waterForge && waterForge.id === 'water-forge' && waterForge.kind === 'forge'
  && waterForge.region === 'water' && waterForge.domain === 'water'
  && waterForge.enterable === true, 'Water Forge is the fifteenth enterable building');
check(waterForge.footprint.width === 4.2 && waterForge.footprint.depth === 3.8
  && waterForge.footprint.wallHeight === 2.9
  && waterForge.door.width >= 0.84 + 0.4 && waterForge.door.height >= 2.0,
  'water forge keeps the shared forge footprint/scale, doorway clears player');
check(mod.enterableBuildingPathClear(world.colliders, waterForge),
  'water forge swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...waterForge, entry: waterForge.interiorSpawn, interiorSpawn: waterForge.exit }),
  'water forge swept interior -> exit path collider-free');
const waterForgeLocal = (lx, lz) => ({
  x: waterForge.centre.x + lx * Math.cos(waterForge.rotationY)
    + lz * Math.sin(waterForge.rotationY),
  z: waterForge.centre.z - lx * Math.sin(waterForge.rotationY)
    + lz * Math.cos(waterForge.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'anvil'], [1.08, -0.55, 'workbench']]) {
  const probe = waterForgeLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    waterForge.centre.y + 0.05, 0), `water forge ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, waterForge.interiorSpawn.x,
  waterForge.interiorSpawn.z, waterForge.centre.y + 0.05),
  'water forge interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, waterForge.entry.x,
  waterForge.entry.z, waterForge.centre.y + 0.05),
  'water forge entry point clear at player radius');
for (const needed of ['water-forge-2', 'water-forge-2-wall-back',
  'water-forge-2-door-lintel', 'water-forge-2-door-open',
  'water-forge-2-threshold', 'water-forge-2-ceiling',
  'water-forge-2-anvil', 'water-forge-2-forge-coals',
  'water-forge-2-workbench', 'water-forge-2-quench',
  'water-forge-2-tool-rack', 'water-forge-2-lamp',
  'water-forge-2-rug', 'water-forge-2-chimney']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(waterForge.furnitureIds.length === 6
  && waterForge.furnitureIds.every((id) => names.has(id)),
  'water forge furniture rows all built');
check(waterForge.cookingStation === null
  && waterForge.workbenchStation.id === 'water-forge-workbench'
  && waterForge.workbenchStation.reuses === 'crafting.CRAFT_RECIPES'
  && waterForge.workbenchStation.grants === false
  && waterForge.workbenchStation.promptWired === true,
  'water forge workbench reuses existing crafting, grants nothing, prompt wired');
const waterInfirmary = world.enterableBuildings
  .find((b) => b.placementId === 'water-infirmary-3');
check(!!waterInfirmary && waterInfirmary.id === 'water-infirmary'
  && waterInfirmary.kind === 'infirmary'
  && waterInfirmary.region === 'water' && waterInfirmary.domain === 'water'
  && waterInfirmary.enterable === true,
  'Water Infirmary is the sixteenth enterable building');
check(waterInfirmary.footprint.width === 4.2
  && waterInfirmary.footprint.depth === 3.8
  && waterInfirmary.footprint.wallHeight === 2.9
  && waterInfirmary.door.width === 1.6 && waterInfirmary.door.height >= 2.0,
  'water infirmary keeps shared footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, waterInfirmary),
  'water infirmary swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...waterInfirmary, entry: waterInfirmary.interiorSpawn,
    interiorSpawn: waterInfirmary.exit }),
  'water infirmary swept interior -> exit path collider-free');
const waterInfirmaryLocal = (lx, lz) => ({
  x: waterInfirmary.centre.x + lx * Math.cos(waterInfirmary.rotationY)
    + lz * Math.sin(waterInfirmary.rotationY),
  z: waterInfirmary.centre.z - lx * Math.sin(waterInfirmary.rotationY)
    + lz * Math.cos(waterInfirmary.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'treatment bed'],
  [1.08, -0.55, 'medicine cabinet']]) {
  const probe = waterInfirmaryLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    waterInfirmary.centre.y + 0.05, 0),
    `water infirmary ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, waterInfirmary.interiorSpawn.x,
  waterInfirmary.interiorSpawn.z, waterInfirmary.centre.y + 0.05),
  'water infirmary interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, waterInfirmary.entry.x,
  waterInfirmary.entry.z, waterInfirmary.centre.y + 0.05),
  'water infirmary entry point clear at player radius');
for (const needed of ['water-infirmary-3', 'water-infirmary-3-wall-back',
  'water-infirmary-3-door-lintel', 'water-infirmary-3-door-open',
  'water-infirmary-3-threshold', 'water-infirmary-3-ceiling',
  'water-infirmary-3-treatment-bed', 'water-infirmary-3-medicine-cabinet',
  'water-infirmary-3-cot', 'water-infirmary-3-supply-shelf',
  'water-infirmary-3-lamp', 'water-infirmary-3-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(waterInfirmary.furnitureIds.length === 6
  && waterInfirmary.furnitureIds.every((id) => names.has(id)),
  'water infirmary furniture rows all built');
check(waterInfirmary.cookingStation === null
  && waterInfirmary.workbenchStation === null
  && waterInfirmary.treatmentStation.id === 'water-infirmary-treatment'
  && waterInfirmary.treatmentStation.reuses === 'engine.useConsumable'
  && waterInfirmary.treatmentStation.grants === false
  && waterInfirmary.treatmentStation.promptWired === true,
  'water infirmary treatment reuses existing consumables, grants nothing, prompt wired');
// Seventeenth + eighteenth enterable buildings: Water Archive and
// Water Guild Lodge, continuing the Water ring in the same order as
// Wind — same shells/furniture/stations, grant-free, no new
// NPC/currency.
const waterArchive = world.enterableBuildings
  .find((b) => b.placementId === 'water-archive-4');
check(!!waterArchive && waterArchive.id === 'water-archive'
  && waterArchive.kind === 'archive'
  && waterArchive.region === 'water' && waterArchive.domain === 'water'
  && waterArchive.enterable === true,
  'Water Archive is the seventeenth enterable building');
check(waterArchive.footprint.width === 4.2
  && waterArchive.footprint.depth === 3.8
  && waterArchive.footprint.wallHeight === 3.6
  && waterArchive.door.width === 1.6 && waterArchive.door.height >= 2.0,
  'water archive keeps shared footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, waterArchive),
  'water archive swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...waterArchive, entry: waterArchive.interiorSpawn,
    interiorSpawn: waterArchive.exit }),
  'water archive swept interior -> exit path collider-free');
const waterArchiveLocal = (lx, lz) => ({
  x: waterArchive.centre.x + lx * Math.cos(waterArchive.rotationY)
    + lz * Math.sin(waterArchive.rotationY),
  z: waterArchive.centre.z - lx * Math.sin(waterArchive.rotationY)
    + lz * Math.cos(waterArchive.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'reading desk'],
  [1.08, -0.55, 'bookshelf']]) {
  const probe = waterArchiveLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    waterArchive.centre.y + 0.05, 0),
    `water archive ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, waterArchive.interiorSpawn.x,
  waterArchive.interiorSpawn.z, waterArchive.centre.y + 0.05),
  'water archive interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, waterArchive.entry.x,
  waterArchive.entry.z, waterArchive.centre.y + 0.05),
  'water archive entry point clear at player radius');
for (const needed of ['water-archive-4', 'water-archive-4-wall-back',
  'water-archive-4-door-lintel', 'water-archive-4-door-open',
  'water-archive-4-threshold', 'water-archive-4-ceiling',
  'water-archive-4-reading-desk', 'water-archive-4-bookshelf',
  'water-archive-4-scroll-rack', 'water-archive-4-archive-shelf',
  'water-archive-4-lamp', 'water-archive-4-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(waterArchive.furnitureIds.length === 6
  && waterArchive.furnitureIds.every((id) => names.has(id)),
  'water archive furniture rows all built');
check(waterArchive.cookingStation === null
  && waterArchive.workbenchStation === null
  && waterArchive.treatmentStation === null
  && waterArchive.noticeStation === null
  && waterArchive.readingStation.id === 'water-archive-reading-desk'
  && waterArchive.readingStation.reuses === 'presentation.CODEX'
  && waterArchive.readingStation.grants === false
  && waterArchive.readingStation.promptWired === true,
  'water archive desk reuses existing Codex, grants nothing, prompt wired');
const waterLodge = world.enterableBuildings
  .find((b) => b.placementId === 'water-lodge-5');
check(!!waterLodge && waterLodge.id === 'water-lodge'
  && waterLodge.kind === 'lodge'
  && waterLodge.region === 'water' && waterLodge.domain === 'water'
  && waterLodge.enterable === true,
  'Water Guild Lodge is the eighteenth enterable building');
check(waterLodge.footprint.width === 4.2
  && waterLodge.footprint.depth === 3.8
  && waterLodge.footprint.wallHeight === 2.9
  && waterLodge.door.width >= 0.84 + 0.4 && waterLodge.door.height >= 2.0,
  'water lodge keeps the shared lodge footprint/scale, doorway clears player');
check(mod.enterableBuildingPathClear(world.colliders, waterLodge),
  'water lodge swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...waterLodge, entry: waterLodge.interiorSpawn,
    interiorSpawn: waterLodge.exit }),
  'water lodge swept interior -> exit path collider-free');
const waterLodgeLocal = (lx, lz) => ({
  x: waterLodge.centre.x + lx * Math.cos(waterLodge.rotationY)
    + lz * Math.sin(waterLodge.rotationY),
  z: waterLodge.centre.z - lx * Math.sin(waterLodge.rotationY)
    + lz * Math.cos(waterLodge.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'notice board'],
  [1.08, -0.55, 'long table']]) {
  const probe = waterLodgeLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    waterLodge.centre.y + 0.05, 0),
    `water lodge ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, waterLodge.interiorSpawn.x,
  waterLodge.interiorSpawn.z, waterLodge.centre.y + 0.05),
  'water lodge interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, waterLodge.entry.x,
  waterLodge.entry.z, waterLodge.centre.y + 0.05),
  'water lodge entry point clear at player radius');
for (const needed of ['water-lodge-5', 'water-lodge-5-wall-back',
  'water-lodge-5-door-lintel', 'water-lodge-5-door-open',
  'water-lodge-5-threshold', 'water-lodge-5-ceiling',
  'water-lodge-5-notice-board', 'water-lodge-5-long-table',
  'water-lodge-5-bench-row', 'water-lodge-5-trophy-shelf',
  'water-lodge-5-lamp', 'water-lodge-5-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(waterLodge.furnitureIds.length === 6
  && waterLodge.furnitureIds.every((id) => names.has(id)),
  'water lodge furniture rows all built');
check(waterLodge.cookingStation === null
  && waterLodge.workbenchStation === null
  && waterLodge.treatmentStation === null
  && waterLodge.readingStation === null
  && waterLodge.noticeStation.id === 'water-lodge-notice-board'
  && waterLodge.noticeStation.reuses === 'socialDaily.DEVELOPER_NOTICES'
  && waterLodge.noticeStation.grants === false
  && waterLodge.noticeStation.promptWired === true,
  'water lodge board reuses bundled notices, grants nothing, prompt wired');

// Nineteenth + twentieth enterable buildings: Water Sleeve Atelier
// and Water Stable (water-stable-8; -7 is the Water Inn), continuing
// the Water ring in the same order as Wind — same shells/furniture/
// stations, grant-free, no new NPC/currency.
const waterAtelier = world.enterableBuildings
  .find((b) => b.placementId === 'water-atelier-6');
check(!!waterAtelier && waterAtelier.id === 'water-atelier'
  && waterAtelier.kind === 'atelier'
  && waterAtelier.region === 'water' && waterAtelier.domain === 'water'
  && waterAtelier.enterable === true,
  'Water Sleeve Atelier is the nineteenth enterable building');
check(waterAtelier.footprint.width === 4.2
  && waterAtelier.footprint.depth === 3.8
  && waterAtelier.footprint.wallHeight === 2.9
  && waterAtelier.door.width === 1.6 && waterAtelier.door.height >= 2.0,
  'water atelier keeps shared footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, waterAtelier),
  'water atelier swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...waterAtelier, entry: waterAtelier.interiorSpawn,
    interiorSpawn: waterAtelier.exit }),
  'water atelier swept interior -> exit path collider-free');
const waterAtelierLocal = (lx, lz) => ({
  x: waterAtelier.centre.x + lx * Math.cos(waterAtelier.rotationY)
    + lz * Math.sin(waterAtelier.rotationY),
  z: waterAtelier.centre.z - lx * Math.sin(waterAtelier.rotationY)
    + lz * Math.cos(waterAtelier.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-1.95, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'fitting stand'],
  [1.08, -0.55, 'armour rack']]) {
  const probe = waterAtelierLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    waterAtelier.centre.y + 0.05, 0),
    `water atelier ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, waterAtelier.interiorSpawn.x,
  waterAtelier.interiorSpawn.z, waterAtelier.centre.y + 0.05),
  'water atelier interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, waterAtelier.entry.x,
  waterAtelier.entry.z, waterAtelier.centre.y + 0.05),
  'water atelier entry point clear at player radius');
for (const needed of ['water-atelier-6', 'water-atelier-6-wall-back',
  'water-atelier-6-door-lintel', 'water-atelier-6-door-open',
  'water-atelier-6-threshold', 'water-atelier-6-ceiling',
  'water-atelier-6-fitting-stand', 'water-atelier-6-armour-rack',
  'water-atelier-6-cloth-rack', 'water-atelier-6-dye-shelf',
  'water-atelier-6-lamp', 'water-atelier-6-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(waterAtelier.furnitureIds.length === 6
  && waterAtelier.furnitureIds.every((id) => names.has(id)),
  'water atelier furniture rows all built');
check(waterAtelier.cookingStation === null
  && waterAtelier.workbenchStation === null
  && waterAtelier.treatmentStation === null
  && waterAtelier.readingStation === null
  && waterAtelier.noticeStation === null
  && waterAtelier.mountStation === null
  && waterAtelier.fittingStation.id === 'water-atelier-fitting-stand'
  && waterAtelier.fittingStation.reuses === 'armourAccessories.armourSummary'
  && waterAtelier.fittingStation.grants === false
  && waterAtelier.fittingStation.promptWired === true,
  'water atelier stand reuses armour summary, grants nothing, prompt wired');
const waterStable = world.enterableBuildings
  .find((b) => b.placementId === 'water-stable-8');
check(!!waterStable && waterStable.id === 'water-stable'
  && waterStable.kind === 'stable'
  && waterStable.region === 'water' && waterStable.domain === 'water'
  && waterStable.enterable === true,
  'Water Stable is the twentieth enterable building');
check(waterStable.footprint.width === 5.2
  && waterStable.footprint.depth === 3.8
  && waterStable.footprint.wallHeight === 2.9
  && waterStable.door.width === 1.6 && waterStable.door.height >= 2.0,
  'water stable keeps shared wider footprint/scale; 1.6m double doorway clears diagonal AABB colliders');
check(mod.enterableBuildingPathClear(world.colliders, waterStable),
  'water stable swept entry -> interior path collider-free at player radius');
check(mod.enterableBuildingPathClear(world.colliders,
  { ...waterStable, entry: waterStable.interiorSpawn,
    interiorSpawn: waterStable.exit }),
  'water stable swept interior -> exit path collider-free');
const waterStableLocal = (lx, lz) => ({
  x: waterStable.centre.x + lx * Math.cos(waterStable.rotationY)
    + lz * Math.sin(waterStable.rotationY),
  z: waterStable.centre.z - lx * Math.sin(waterStable.rotationY)
    + lz * Math.cos(waterStable.rotationY),
});
for (const [lx, lz, label] of [[1.4, 1.75, 'front wall'], [-2.45, 0, 'side wall'],
  [0, -1.75, 'back wall'], [-1.15, -1.28, 'tack rack'],
  [1.08, -0.55, 'stall divider']]) {
  const probe = waterStableLocal(lx, lz);
  check(mod.colliderBlocksPoint(world.colliders, probe.x, probe.z,
    waterStable.centre.y + 0.05, 0),
    `water stable ${label} collider blocks`);
}
check(!mod.colliderBlocksPoint(world.colliders, waterStable.interiorSpawn.x,
  waterStable.interiorSpawn.z, waterStable.centre.y + 0.05),
  'water stable interior spawn clear at player radius');
check(!mod.colliderBlocksPoint(world.colliders, waterStable.entry.x,
  waterStable.entry.z, waterStable.centre.y + 0.05),
  'water stable entry point clear at player radius');
for (const needed of ['water-stable-8', 'water-stable-8-wall-back',
  'water-stable-8-door-lintel', 'water-stable-8-door-open',
  'water-stable-8-threshold', 'water-stable-8-ceiling',
  'water-stable-8-tack-rack', 'water-stable-8-stall-divider',
  'water-stable-8-hay-bale', 'water-stable-8-feed-shelf',
  'water-stable-8-lamp', 'water-stable-8-rug']) {
  check(names.has(needed), `scene contains ${needed}`);
}
check(waterStable.furnitureIds.length === 6
  && waterStable.furnitureIds.every((id) => names.has(id)),
  'water stable furniture rows all built');
check(waterStable.cookingStation === null
  && waterStable.workbenchStation === null
  && waterStable.treatmentStation === null
  && waterStable.readingStation === null
  && waterStable.noticeStation === null
  && waterStable.fittingStation === null
  && waterStable.householdStation === null
  && waterStable.counterStation === null
  && waterStable.mountStation.id === 'water-stable-tack-rack'
  && waterStable.mountStation.reuses === 'mounts.MOUNTS'
  && waterStable.mountStation.grants === false
  && waterStable.mountStation.promptWired === true,
  'water stable tack rack reuses mounts catalogue, grants nothing, prompt wired');
// Shelter + map: inside settlement safe zones, inn markers present.
const fireZone = world.safeZoneAt(fireInn.centre.x, fireInn.centre.z);
check(!!fireZone && fireZone.affiliation === 'fire',
  'fire inn sits inside the Fire settlement safe zone (shelter)');
const darkZone = world.safeZoneAt(darkInn.centre.x, darkInn.centre.z);
check(!!darkZone && darkZone.affiliation === 'dark' && darkZone.domain === null,
  'dark inn sits inside the Dark settlement safe zone (shelter), domain null');
check(world.safeZoneAt(waterForge.centre.x, waterForge.centre.z)?.affiliation === 'water'
  && world.safeZoneAt(waterInfirmary.centre.x, waterInfirmary.centre.z)?.affiliation === 'water'
  && world.safeZoneAt(waterArchive.centre.x, waterArchive.centre.z)?.affiliation === 'water'
  && world.safeZoneAt(waterLodge.centre.x, waterLodge.centre.z)?.affiliation === 'water'
  && world.safeZoneAt(waterAtelier.centre.x, waterAtelier.centre.z)?.affiliation === 'water'
  && world.safeZoneAt(waterStable.centre.x, waterStable.centre.z)?.affiliation === 'water',
  'water forge + infirmary + archive + lodge + atelier + stable sit inside the Water settlement safe zone (shelter)');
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
check(forgeMarkers.length === 5
  && forgeMarkers.some((m) => m.id === 'wind-forge' && m.domain === 'wind')
  && forgeMarkers.some((m) => m.id === 'water-forge' && m.domain === 'water')
  && forgeMarkers.some((m) => m.id === 'earth-forge' && m.domain === 'earth')
  && forgeMarkers.every((m) => m.glyph === mod.BLUEPRINT_MARKER_LEGEND.forge.glyph),
  'map markers for the enterable all five Forges');
const infirmaryZone = world.safeZoneAt(infirmary.centre.x, infirmary.centre.z);
check(!!infirmaryZone && infirmaryZone.affiliation === 'wind',
  'infirmary sits inside the Wind settlement safe zone (shelter)');
const infirmaryMarkers = mod.blueprintWorldMarkers(world, { kinds: ['infirmary'] });
check(infirmaryMarkers.length === 5
  && infirmaryMarkers.some((m) => m.id === 'wind-infirmary' && m.domain === 'wind')
  && infirmaryMarkers.some((m) => m.id === 'water-infirmary' && m.domain === 'water')
  && infirmaryMarkers.some((m) => m.id === 'earth-infirmary' && m.domain === 'earth')
  && infirmaryMarkers.every((m) => m.glyph === mod.BLUEPRINT_MARKER_LEGEND.infirmary.glyph),
  'map markers for the enterable Infirmaries in all five rings');
const archiveZone = world.safeZoneAt(archive.centre.x, archive.centre.z);
check(!!archiveZone && archiveZone.affiliation === 'wind',
  'archive sits inside the Wind settlement safe zone (shelter)');
const archiveMarkers = mod.blueprintWorldMarkers(world, { kinds: ['archive'] });
check(archiveMarkers.length === 5
  && archiveMarkers.some((m) => m.id === 'wind-archive' && m.domain === 'wind')
  && archiveMarkers.some((m) => m.id === 'water-archive' && m.domain === 'water')
  && archiveMarkers.some((m) => m.id === 'earth-archive' && m.domain === 'earth')
  && archiveMarkers.every((m) => m.glyph === mod.BLUEPRINT_MARKER_LEGEND.archive.glyph),
  'map markers for the enterable all five Archives');
const lodgeZone = world.safeZoneAt(lodge.centre.x, lodge.centre.z);
check(!!lodgeZone && lodgeZone.affiliation === 'wind',
  'lodge sits inside the Wind settlement safe zone (shelter)');
const lodgeMarkers = mod.blueprintWorldMarkers(world, { kinds: ['lodge'] });
check(lodgeMarkers.length === 5
  && lodgeMarkers.some((m) => m.id === 'wind-lodge' && m.domain === 'wind')
  && lodgeMarkers.some((m) => m.id === 'water-lodge' && m.domain === 'water')
  && lodgeMarkers.some((m) => m.id === 'earth-lodge' && m.domain === 'earth')
  && lodgeMarkers.every((m) => m.glyph === mod.BLUEPRINT_MARKER_LEGEND.lodge.glyph),
  'map markers for the enterable Guild Lodges in all five rings');
const atelierZone = world.safeZoneAt(atelier.centre.x, atelier.centre.z);
check(!!atelierZone && atelierZone.affiliation === 'wind',
  'atelier sits inside the Wind settlement safe zone (shelter)');
const atelierMarkers = mod.blueprintWorldMarkers(world, { kinds: ['atelier'] });
check(atelierMarkers.length === 5
  && atelierMarkers.some((m) => m.id === 'wind-atelier' && m.domain === 'wind')
  && atelierMarkers.some((m) => m.id === 'water-atelier' && m.domain === 'water')
  && atelierMarkers.some((m) => m.id === 'earth-atelier' && m.domain === 'earth')
  && atelierMarkers.every((m) => m.glyph === mod.BLUEPRINT_MARKER_LEGEND.atelier.glyph),
  'map markers for the enterable Sleeve Ateliers in all five rings');
const stableZone = world.safeZoneAt(stable.centre.x, stable.centre.z);
check(!!stableZone && stableZone.affiliation === 'wind',
  'stable sits inside the Wind settlement safe zone (shelter)');
const stableMarkers = mod.blueprintWorldMarkers(world, { kinds: ['stable'] });
check(stableMarkers.length === 5
  && stableMarkers.some((m) => m.id === 'wind-stable' && m.domain === 'wind')
  && stableMarkers.some((m) => m.id === 'water-stable' && m.domain === 'water')
  && stableMarkers.some((m) => m.id === 'earth-stable' && m.domain === 'earth')
  && stableMarkers.every((m) => m.glyph === mod.BLUEPRINT_MARKER_LEGEND.stable.glyph),
  'map markers for the enterable all five Stables');
const houseZone = world.safeZoneAt(house.centre.x, house.centre.z);
check(!!houseZone && houseZone.affiliation === 'wind',
  'house sits inside the Wind settlement safe zone (shelter)');
const houseMarkers = mod.blueprintWorldMarkers(world, { kinds: ['house'] });
check(houseMarkers.length === 10
  && houseMarkers.some((m) => m.id === 'wind-house' && m.domain === 'wind')
  && houseMarkers.some((m) => m.id === 'wind-house-0' && m.domain === 'wind')
  && houseMarkers.some((m) => m.id === 'water-house' && m.domain === 'water')
  && houseMarkers.some((m) => m.id === 'water-house-0' && m.domain === 'water')
  && houseMarkers.some((m) => m.id === 'earth-house' && m.domain === 'earth')
  && houseMarkers.some((m) => m.id === 'earth-house-0' && m.domain === 'earth')
  && new Set(houseMarkers.map((m) => m.id)).size === 10
  && houseMarkers.every((m) => m.glyph === mod.BLUEPRINT_MARKER_LEGEND.house.glyph),
  'map markers for both enterable Houses in all five rings, distinct ids');
const shopZone = world.safeZoneAt(shop.centre.x, shop.centre.z);
check(!!shopZone && shopZone.affiliation === 'wind',
  'shop sits inside the Wind settlement safe zone (shelter)');
const shopMarkers = mod.blueprintWorldMarkers(world, { kinds: ['shop'] });
check(shopMarkers.length === 10
  && shopMarkers.some((m) => m.id === 'water-shop' && m.domain === 'water')
  && shopMarkers.some((m) => m.id === 'wind-shop' && m.domain === 'wind'
    && m.label === shop.label)
  && shopMarkers.some((m) => m.id === 'earth-shop' && m.domain === 'earth')
  && shopMarkers.some((m) => m.id === 'shop-wind')
  && shopMarkers.every((m) => m.glyph === mod.BLUEPRINT_MARKER_LEGEND.shop.glyph),
  'map markers: 5 keeper stalls + enterable Shop buildings in all five rings');
check(mod.blueprintWorldMarkers(world).length === 81,
  '81 map markers total (incl. all 50 enterable buildings, five complete rings)');
check(mod.blueprintWorldMarkers(world).filter((m) => m.region === 'dark')
  .every((m) => m.domain === null),
  'every Dark-region marker carries domain null');
check(!names.has('wind-inn-7-door') && !names.has('water-inn-7-door')
  && !names.has('earth-inn-7-door') && !names.has('fire-inn-7-door')
  && !names.has('dark-inn-7-door') && !names.has('wind-forge-2-door')
  && !names.has('wind-infirmary-3-door') && !names.has('wind-archive-4-door')
  && !names.has('wind-lodge-5-door') && !names.has('wind-atelier-6-door')
  && !names.has('wind-stable-8-door') && !names.has('wind-house-9-door')
  && !names.has('wind-house-0-door') && !names.has('wind-shop-1-door')
  && !names.has('water-forge-2-door') && !names.has('water-infirmary-3-door')
  && !names.has('water-archive-4-door') && !names.has('water-lodge-5-door')
  && !names.has('water-atelier-6-door') && !names.has('water-stable-8-door')
  && !names.has('water-shop-1-door') && !names.has('water-house-0-door')
  && !names.has('water-house-9-door')
  && !names.has('earth-forge-2-door') && !names.has('earth-house-9-door')
  && !names.has('earth-shop-1-door')
  && !names.has('dark-shop-1-door') && !names.has('dark-lodge-5-door')
  && !names.has('fire-house-9-door') && !names.has('fire-forge-2-door')
  && !names.has('dark-forge-2-door')
  && ![...names].some((n) => /^(wind|water|earth|fire|dark)-.*-\d-door$/.test(n))
  && ![...names].some((n) => /^tower-(wind|water|earth|fire|dark)-door$/.test(n))
  && names.has('tower-fire-door-lintel') && names.has('tower-dark-ground-floor')
  && names.has('tower-dark-staging-plinth'),
  'all 50 buildings + 5 tower ground floors: painted doors replaced by real doorways, none remain');

world.update(2.5, { player: { x: 0, z: 0 }, reducedMotion: true });
check(true, 'reduced-motion update with detail glow runs');

console.log(`\n${passed}/${passed} blueprint-world checks passed`);

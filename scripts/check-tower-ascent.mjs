#!/usr/bin/env node
// Tower upper-interior checks: hollow shaft, central spiral stair
// (42 treads) past 3 furnished landings per tower, sealed crown
// hatch, grant-free height-gated stations, canon held (Dark domain
// null, Rebind stabilises never fixes, no Cipher/crystal access).
// The real ThirdPersonPlayerController is driven up and down every
// tower's stair against the real colliders — test-checked, not
// playtested.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-tower-ascent-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/terrainWaterLava.ts';`,
  `export * from '${root}/src/game/controller.ts';`,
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
const problems = m.validateBlueprintWorld(world);
check(problems.length === 0,
  `blueprint world valid with tower ascent${problems.length ? `: ${problems.join('; ')}` : ''}`);
check(m.TOWER_ASCENT.upperFloors === 3
  && m.TOWER_ASCENT.treadCount === 42
  && m.TOWER_ASCENT.rise <= 0.45
  && m.TOWER_ASCENT.crownHatchSealed === true
  && m.TOWER_ASCENT.crystalAccess === false,
  'ascent design: 3 landings, 42 walkable-rise treads, hatch sealed');
check(m.BUILDING_ENTERABILITY_AUDIT.towerUpperFloorsEnterable === 15
  && m.BUILDING_ENTERABILITY_AUDIT.towerCrownHatchesSealed === 5
  && m.BUILDING_ENTERABILITY_AUDIT.towerGroundFloorsEnterable === 5,
  'audit: 5 ground floors + 15 landings enterable, 5 hatches sealed');

const names = new Set();
let instanced = 0;
let interiorShadowCasters = 0;
world.group.traverse((obj) => {
  if (obj.name) names.add(obj.name);
  if (obj.isInstancedMesh && obj.name?.startsWith('tower-')) instanced++;
  if (obj.castShadow && /landing|stair-treads|stair-core|crown-hatch/.test(obj.name ?? '')) {
    interiorShadowCasters++;
  }
});
for (const spoke of m.SPOKE_ORDER) {
  for (const part of ['stair-treads', 'stair-edge', 'landing-floors',
    'stair-core', 'crown-hatch-sealed']) {
    check(names.has(`tower-${spoke}-${part}`), `scene contains tower-${spoke}-${part}`);
  }
}
check(instanced >= 20,
  `tower treads/floors/walls instanced (${instanced} instanced meshes, not ~900 meshes)`);
check(interiorShadowCasters === 0,
  'interior tower parts cast no shadow (perf bound)');

for (const tower of world.towers) {
  check(tower.groundFloor.upperShaftSealed === false
    && tower.upperFloors.length === 3
    && tower.ascent.crownHatchSealed === true
    && tower.ascent.crystalAccess === false,
    `${tower.atlasId}: ascent open, crown hatch sealed, no crystal access`);
  check(tower.upperFloors.every((f) => f.enterable === true
    && f.furnitureIds.length >= 5
    && f.station.grants === false && f.station.promptWired === true),
  `${tower.atlasId}: 3 furnished landings, grant-free stations`);
  check(tower.upperFloors.map((f) => f.floorTop).join() === '3.6,6.9,10.2',
    `${tower.atlasId}: landing floors at 3.6/6.9/10.2`);
  if (tower.region === 'dark') {
    check(tower.domain === null
      && tower.upperFloors.every((f) => f.label.includes('Darkness-spirit region')),
    'dark tower: domain null, landings labelled Darkness-spirit region');
  }
  // Station height gating + canon copy.
  for (const floor of tower.upperFloors) {
    const at = { x: floor.station.position.x, y: floor.spawn.y, z: floor.station.position.z };
    check(m.usableTowerStation(world.towers, at)?.station.id === floor.station.id,
      `${floor.id}: station usable on its floor`);
    check(m.usableTowerStation(world.towers,
      { ...at, y: at.y + m.TOWER_ASCENT.floorHeight })?.station.id !== floor.station.id,
    `${floor.id}: station silent one floor up`);
    check(m.usableTowerStation(world.towers,
      { ...at, y: at.y - m.TOWER_ASCENT.floorHeight })?.station.id !== floor.station.id,
    `${floor.id}: station silent one floor down`);
    const label = m.towerStationPromptLabel(tower, floor.level);
    check(label.startsWith('[E] ') && label.includes('grants nothing'),
      `${floor.id}: universal prompt label (Tap/glyph via HUD)`);
  }
  const crownMsg = m.towerStationMessage(tower, 3);
  check(crownMsg.includes('sealed') && crownMsg.includes('nothing is granted'),
    `${tower.atlasId}: crown message honest about sealed hatch`);
  check(m.towerStationMessage(tower, 1).includes('stabilises')
    && m.towerStationMessage(tower, 1).includes('does not fix'),
  `${tower.atlasId}: Rebind stabilises, never fixes`);
  check(!/cipher/i.test(crownMsg + m.towerStationMessage(tower, 0)),
    `${tower.atlasId}: no Cipher access claimed in tower`);
}

// Drive the real controller: ground -> spiral -> crown landing,
// step off at each landing, then descend back to the staging room.
function steer(c, targets, label) {
  for (const target of targets) {
    let frames = 0;
    while (Math.hypot(c.position.x - target.x, c.position.z - target.z) > 0.3) {
      if (++frames > 300) {
        throw new Error(`FAIL: ${label} stuck at `
          + `(${c.position.x.toFixed(1)},${c.position.y.toFixed(2)},${c.position.z.toFixed(1)}) `
          + `heading to (${target.x.toFixed(1)},${target.z.toFixed(1)})`);
      }
      const dx = target.x - c.position.x;
      const dz = target.z - c.position.z;
      c.cameraYaw = Math.atan2(-dx, -dz);
      c.yaw = Math.atan2(dx, dz);
      c.update(1 / 60,
        { moveX: 0, moveZ: 1, jumpPressed: false, sprint: false },
        m.terrainHeightAt, world.colliders, 142);
    }
  }
}
for (const tower of world.towers) {
  const doorDir = {
    x: tower.groundFloor.doorPosition.x - tower.centre.x,
    z: tower.groundFloor.doorPosition.z - tower.centre.z,
  };
  const doorLen = Math.hypot(doorDir.x, doorDir.z);
  doorDir.x /= doorLen; doorDir.z /= doorLen;
  const tangent = { x: doorDir.z, z: -doorDir.x };
  const polar = (angle, radius) => ({
    x: tower.centre.x + doorDir.x * Math.cos(angle) * radius
      + tangent.x * Math.sin(angle) * radius,
    z: tower.centre.z + doorDir.z * Math.cos(angle) * radius
      + tangent.z * Math.sin(angle) * radius,
  });
  const treads = tower.ascent.treadWaypoints;
  // Ascent with a step-off onto each landing, then back to the stair.
  const c = new m.ThirdPersonPlayerController();
  const spawn = tower.groundFloor.interiorSpawn;
  c.reset(spawn.x, tower.centre.y, spawn.z, 0);
  steer(c, [polar(0.6, 1.35)], `${tower.atlasId} stair approach`);
  const landingTread = [13, 27, 41];
  for (let level = 0; level < 3; level++) {
    const from = level === 0 ? 0 : landingTread[level - 1] + 1;
    steer(c, treads.slice(from, landingTread[level] + 1),
      `${tower.atlasId} ascent to landing ${level + 1}`);
    const floor = tower.upperFloors[level];
    steer(c, [polar(1.122, 1.95), floor.spawn], `${tower.atlasId} step onto landing ${level + 1}`);
    check(Math.abs(c.position.y - floor.spawn.y) < 0.12,
      `${floor.id}: controller stands on landing `
      + `(y=${c.position.y.toFixed(2)} vs floor ${floor.spawn.y.toFixed(2)})`);
    if (level < 2) {
      steer(c, [polar(1.122, 1.95), treads[landingTread[level] + 1]],
        `${tower.atlasId} rejoin stair above landing ${level + 1}`);
    }
  }
  check(c.position.y > tower.centre.y + 10,
    `${tower.atlasId}: crown landing reached by walking (no jump/climb/glide)`);
  // Descent back down the same stair to the staging room.
  steer(c, [polar(1.122, 1.95), treads[41]], `${tower.atlasId} descent rejoin`);
  steer(c, [...treads].reverse(), `${tower.atlasId} descent`);
  steer(c, [polar(0.6, 1.35), spawn], `${tower.atlasId} descent exit`);
  check(Math.abs(c.position.y - tower.centre.y) < 0.35,
    `${tower.atlasId}: descended to staging room (y=${c.position.y.toFixed(2)})`);
}

// Engine + HUD wiring (prompt type, glyph rendering path, shelter).
const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
for (const needle of ['usableTowerStation(', 'towerStationPromptLabel(',
  'towerStationMessage(', "'tower-landing'", 'TOWER_ASCENT.roofTop']) {
  check(engine.includes(needle), `engine wires ${needle}`);
}
check(!engine.includes('upper shaft is sealed'),
  'engine no longer claims a sealed upper shaft');
const types = readFileSync(join(root, 'src/types/game.ts'), 'utf8');
check(types.includes("'tower-landing'"), 'NearbyPrompt has tower-landing type');

console.log(`\n${n}/${n} tower-ascent checks passed`);

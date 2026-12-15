#!/usr/bin/env node
// Tower-shaft camera checks: deterministic camera sims across all 5
// towers (ascent + descent with the real controller, plus a yaw /
// pitch / distance sweep at every tread and landing). Asserts the
// resolved camera never sits inside a collider, the head→camera
// segment never enters one (head-inside boxes exempt, same rule as
// collideCamera), distance is capped in the shaft, damping cannot
// carry the camera through a wall, segment tests stay bounded, and
// universal prompts ([E] -> Tap/glyph) are unchanged. Canon held:
// Dark domain null, crown hatch sealed, no Cipher/credits claims.
// Test-checked, not playtested — see docs/TOWER-CAMERA-PLAYTEST.md.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-tower-camera-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/terrainWaterLava.ts';`,
  `export * from '${root}/src/game/controller.ts';`,
  `export * from '${root}/src/game/combatDepth.ts';`,
  `export * from '${root}/src/game/towerCamera.ts';`,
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
check(world.towers.length === 5, 'five towers built');
check(m.SHAFT_CAMERA.margin > 0.1,
  'shaft margin exceeds camera near plane (0.1)');
check(m.SHAFT_CAMERA.maxDist < 3.8,
  'shaft distance cap keeps camera inside the shaft radius');

const insideBox = (p, b) => p.x > b.minX && p.x < b.maxX
  && p.y > b.minY && p.y < b.maxY && p.z > b.minZ && p.z < b.maxZ;
// Camera faults: inside a collider, or segment head→camera entering
// one. Boxes containing the head are exempt (lintel/slab above stair).
function cameraFaults(head, cam, colliders) {
  let faults = 0;
  for (const b of colliders) {
    if (insideBox(head, b)) continue;
    if (insideBox(cam, b)) { faults++; continue; }
    const t = m.segmentBoxEntryT(head, cam, b);
    if (t !== null && t < 1) faults++;
  }
  return faults;
}
const desiredFor = (p, yaw, pitch, dist) => ({
  x: p.x + Math.sin(yaw) * Math.cos(pitch) * dist,
  y: p.y + 1.6 + Math.sin(pitch) * dist,
  z: p.z + Math.cos(yaw) * Math.cos(pitch) * dist,
});

// --- Sweep: every tread + landing spawn + staging spawn, all towers.
let sweepTotal = 0;
let sweepFaults = 0;
let baselineFaults = 0;
let maxSegmentTests = 0;
let maxExamined = 0;
let adjusted = 0;
let clearSum = 0;
for (const tower of world.towers) {
  const local = m.shaftColliders(world.colliders, tower);
  check(local.length > 50 && local.length < world.colliders.length / 3,
    `${tower.atlasId}: tower-local colliders ${local.length} of ${world.colliders.length} world (perf bound)`);
  check(m.towerShaftAt(world.towers, tower.centre)?.atlasId === tower.atlasId,
    `${tower.atlasId}: shaft detection at tower centre`);
  check(m.towerShaftAt(world.towers,
    { x: tower.centre.x + 30, y: tower.centre.y, z: tower.centre.z }) === null,
  `${tower.atlasId}: open world 30m away is not a shaft`);
  const points = [
    tower.groundFloor.interiorSpawn,
    ...tower.ascent.treadWaypoints,
    ...tower.upperFloors.map((f) => f.spawn),
    // Landing outer edge (wall right behind the player): worst case
    // for the old minDistance floor.
    ...tower.upperFloors.map((f) => ({
      x: tower.centre.x + (f.spawn.x - tower.centre.x) * 1.3,
      y: f.spawn.y,
      z: tower.centre.z + (f.spawn.z - tower.centre.z) * 1.3,
    })),
  ];
  for (const p of points) {
    const head = { x: p.x, y: p.y + 1.32, z: p.z };
    for (const dist of [3.5, 6.2, 11]) {
      for (const pitch of [-0.25, 0, 0.35, 1.05]) {
        for (let k = 0; k < 16; k++) {
          const yaw = (k / 16) * Math.PI * 2;
          const desired = desiredFor(p, yaw, pitch, dist);
          const res = m.resolveShaftCamera(head, desired, local);
          sweepTotal++;
          sweepFaults += cameraFaults(head, res.position, local) > 0 ? 1 : 0;
          const base = m.collideCamera(head, desired, world.colliders);
          baselineFaults += cameraFaults(head, base, local) > 0 ? 1 : 0;
          maxSegmentTests = Math.max(maxSegmentTests, res.segmentTests);
          maxExamined = Math.max(maxExamined, res.examined);
          if (res.adjusted) adjusted++;
          clearSum += res.clearDistance;
          const d = Math.hypot(res.position.x - head.x,
            res.position.y - head.y, res.position.z - head.z);
          if (d > m.SHAFT_CAMERA.maxDist + 1e-6) {
            throw new Error(`FAIL: shaft camera beyond cap (${d})`);
          }
        }
      }
    }
    // Top-down 2.5D desired pose inside the shaft.
    const head2 = { x: p.x, y: p.y + 1.0, z: p.z };
    const topDesired = { x: p.x, y: p.y + 13.5, z: p.z + 11.5 };
    const top = m.resolveShaftCamera(head2, topDesired, local);
    sweepTotal++;
    sweepFaults += cameraFaults(head2, top.position, local) > 0 ? 1 : 0;
  }
}
check(sweepFaults === 0,
  `sweep: 0/${sweepTotal} shaft camera poses inside/entering a collider`);
check(baselineFaults > sweepTotal / 20,
  `baseline collideCamera faults ${baselineFaults}/${sweepTotal} (the bug being mitigated)`);
check(maxSegmentTests <= 1200,
  `perf: worst-case segment tests per resolve ${maxSegmentTests} (bound 1200)`);
check(adjusted > 0 && adjusted < sweepTotal,
  `pull-in/swing engaged in ${adjusted}/${sweepTotal} poses, not always`);
console.log(`note - mean clear distance ${(clearSum / sweepTotal).toFixed(2)}m, `
  + `max examined ${maxExamined}`);

// Determinism + degenerate inputs.
{
  const tower = world.towers[0];
  const local = m.shaftColliders(world.colliders, tower);
  const p = tower.ascent.treadWaypoints[20];
  const head = { x: p.x, y: p.y + 1.32, z: p.z };
  const desired = desiredFor(p, 1.1, 0.2, 6.2);
  const a = m.resolveShaftCamera(head, desired, local);
  const b = m.resolveShaftCamera(head, desired, local);
  check(JSON.stringify(a) === JSON.stringify(b),
    'resolver is deterministic (same pose, same result)');
  const same = m.resolveShaftCamera(head, head, local);
  check(same.position.x === head.x && same.clearDistance === 0,
    'degenerate desired==head returns head, no NaN');
  const pullOnly = m.resolveShaftCamera(head, desired, local,
    { pullInOnly: true });
  const dirDot = (pullOnly.position.x - head.x) * (desired.x - head.x)
    + (pullOnly.position.z - head.z) * (desired.z - head.z);
  check(dirDot > 0 && pullOnly.clearDistance <= a.clearDistance + 1e-9,
    'pullInOnly never swings/lengthens (damped re-resolve stays smooth)');
  const open = m.resolveShaftCamera(
    { x: 0, y: 2, z: 0 }, { x: 0, y: 3, z: 6 }, []);
  check(Math.abs(open.clearDistance - m.SHAFT_CAMERA.maxDist) < 1e-9,
    'no colliders: camera reaches the shaft cap, no pull-in');
}

// --- Ascent/descent sim: real controller up and down every tower,
// camera following with engine-style damping + shaft re-resolve.
function steer(c, targets, label, onFrame) {
  for (const target of targets) {
    let frames = 0;
    while (Math.hypot(c.position.x - target.x, c.position.z - target.z) > 0.3) {
      if (++frames > 300) throw new Error(`FAIL: ${label} stuck`);
      const dx = target.x - c.position.x;
      const dz = target.z - c.position.z;
      c.cameraYaw = Math.atan2(-dx, -dz);
      c.yaw = Math.atan2(dx, dz);
      c.update(1 / 60,
        { moveX: 0, moveZ: 1, jumpPressed: false, sprint: false },
        m.terrainHeightAt, world.colliders, 142);
      onFrame(c);
    }
  }
}
const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
for (const tower of world.towers) {
  const local = m.shaftColliders(world.colliders, tower);
  const doorDir = {
    x: tower.groundFloor.doorPosition.x - tower.centre.x,
    z: tower.groundFloor.doorPosition.z - tower.centre.z,
  };
  const len = Math.hypot(doorDir.x, doorDir.z);
  doorDir.x /= len; doorDir.z /= len;
  const tangent = { x: doorDir.z, z: -doorDir.x };
  const polar = (angle, radius) => ({
    x: tower.centre.x + doorDir.x * Math.cos(angle) * radius
      + tangent.x * Math.sin(angle) * radius,
    z: tower.centre.z + doorDir.z * Math.cos(angle) * radius
      + tangent.z * Math.sin(angle) * radius,
  });
  let frames = 0;
  let faults = 0;
  let dampedFaults = 0;
  const cam = { ...tower.groundFloor.interiorSpawn, y: tower.centre.y + 2 };
  const onFrame = (c) => {
    frames++;
    // Player orbits the stair; camera yaw trails movement like a
    // player holding a fixed orbit angle on touch/controller.
    const yaw = c.cameraYaw + Math.PI;
    const head = { x: c.position.x, y: c.position.y + 1.32, z: c.position.z };
    const desired = desiredFor(c.position, yaw, 0.18, 6.2);
    const safe = m.resolveShaftCamera(head, desired, local).position;
    cam.x = damp(cam.x, safe.x, 12, 1 / 60);
    cam.y = damp(cam.y, safe.y, 12, 1 / 60);
    cam.z = damp(cam.z, safe.z, 12, 1 / 60);
    if (cameraFaults(head, cam, local) > 0) dampedFaults++;
    // Engine re-resolves the damped pose: corner-cutting is undone.
    const fixed = m.resolveShaftCamera(head, cam, local,
      { pullInOnly: true }).position;
    cam.x = fixed.x; cam.y = fixed.y; cam.z = fixed.z;
    if (cameraFaults(head, cam, local) > 0) faults++;
  };
  const c = new m.ThirdPersonPlayerController();
  const spawn = tower.groundFloor.interiorSpawn;
  c.reset(spawn.x, tower.centre.y, spawn.z, 0);
  const treads = tower.ascent.treadWaypoints;
  steer(c, [polar(0.6, 1.35)], `${tower.atlasId} approach`, onFrame);
  steer(c, treads, `${tower.atlasId} ascent`, onFrame);
  steer(c, [polar(1.122, 1.95), tower.upperFloors[2].spawn],
    `${tower.atlasId} crown landing`, onFrame);
  check(c.position.y > tower.centre.y + 10,
    `${tower.atlasId}: ascent sim reached crown landing`);
  steer(c, [polar(1.122, 1.95), treads[41]], `${tower.atlasId} rejoin`, onFrame);
  steer(c, [...treads].reverse(), `${tower.atlasId} descent`, onFrame);
  steer(c, [polar(0.6, 1.35), spawn], `${tower.atlasId} exit`, onFrame);
  check(Math.abs(c.position.y - tower.centre.y) < 0.35,
    `${tower.atlasId}: descent sim back in staging room`);
  check(faults === 0,
    `${tower.atlasId}: 0 camera faults over ${frames} ascent/descent frames `
    + `(damping alone would fault ${dampedFaults} frames)`);
  // Prompts + canon unchanged by camera work.
  for (let level = 0; level <= 3; level++) {
    const label = m.towerStationPromptLabel(tower, level);
    if (!label.startsWith('[E] ')) {
      throw new Error(`FAIL: ${tower.atlasId} level ${level} prompt lost [E]`);
    }
  }
  check(true, `${tower.atlasId}: universal [E] prompts preserved (Tap/glyph via HUD)`);
  if (tower.region === 'dark') {
    check(tower.domain === null,
      'dark tower: domain null (Darkness-spirit region, never a domain)');
  }
  check(tower.ascent.crownHatchSealed === true
    && tower.ascent.crystalAccess === false,
  `${tower.atlasId}: crown hatch still sealed, no crystal/Cipher access`);
}

// Engine wiring (shaft resolver + damped re-resolve + cached locals).
const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
for (const needle of ['resolveShaftCamera(', 'towerShaftAt(',
  'shaftColliders(', 'collideCamera(']) {
  check(engine.includes(needle), `engine wires ${needle}`);
}
const playtest = readFileSync(
  join(root, 'docs/TOWER-CAMERA-PLAYTEST.md'), 'utf8');
check(playtest.includes('not playtested') && playtest.includes('controller')
  && playtest.includes('phone'),
'playtest checklist doc present and honest (not playtested)');

console.log(`\n${n}/${n} tower-camera checks passed`);

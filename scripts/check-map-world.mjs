#!/usr/bin/env node
// Checks for the map/world refinement: shared map projection,
// terrain grading (pads + road corridors), settlement layout,
// road/doorway/gate passability via controller simulation, and
// scene sharing (materials/geometries/shadow casters). Bundles
// modules with esbuild and runs in Node (no WebGL).
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = `
export * from './src/game/blueprintWorld.ts';
export * from './src/game/terrainWaterLava.ts';
export * from './src/game/atlasMirror.ts';
export * from './src/game/mapProjection.ts';
export * from './src/game/controller.ts';
export * from './src/game/interiors.ts';
export * from './src/game/sharedWorldDesign.ts';
`;
const dir = mkdtempSync(join(tmpdir(), 'sleeves-mapworld-'));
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
const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;

// --- Map projection: one convention everywhere ---
check(near(mod.headingDegFromYaw(Math.PI), 0), 'yaw PI faces north (0deg on map)');
check(near(mod.headingDegFromYaw(Math.PI / 2), 90), 'yaw PI/2 faces east (90deg)');
check(near(Math.abs(mod.headingDegFromYaw(0)), 180), 'yaw 0 faces south (180deg)');
const centre = mod.tacticalPercent(0, 0);
check(near(centre.xPercent, 50) && near(centre.yPercent, 50), 'tactical centre is map centre');
const east10 = mod.tacticalPercent(10, 0);
const south10 = mod.tacticalPercent(0, 10);
check(near(east10.xPercent - 50, south10.yPercent - 50), 'tactical x/z share one scale (square bounds)');
check(!mod.tacticalPercent(0, -75).offMap, 'Wind settlement (r75) is on the tactical map');
check(mod.tacticalPercent(0, -121).offMap, 'tower ring is off the tactical map (disc atlas territory)');
// Player standing at a settlement sits on that settlement's disc marker.
for (const settlement of mod.ATLAS_SETTLEMENTS.filter((s) => !s.isCentre)) {
  const diorama = mod.atlasToDiorama(settlement.position);
  const player = mod.dioramaDiscPercent(diorama.x, diorama.z);
  const marker = mod.atlasPointPercent(settlement.position);
  check(
    near(player.xPercent, marker.xPercent, 0.6) && near(player.yPercent, marker.yPercent, 0.6),
    `disc player dot matches ${settlement.id} marker`,
  );
}
const radarFar = mod.radarOffset(100, 0, 56, 66);
check(radarFar.clamped && radarFar.x > 56 && near(radarFar.y, 56), 'radar clamps far points to the rim, direction true');
const radarNear = mod.radarOffset(0, -33, 56, 66);
check(!radarNear.clamped && near(radarNear.y, 28), 'radar north point plots up at half range');

// --- Terrain grading ---
check(mod.terrainHeightAt(0, 14) === 0 && mod.terrainHeightAt(30, 14) === 0, 'flat centre untouched by grading');
check(mod.validateTerrainWaterLava().length === 0, 'terrain self-check clean (pads + road cross-slope)');
const field = mod.buildHeightfield(420, 210);
let maxMeshDiff = 0;
for (let x = -85; x <= 85; x += 1.7) {
  for (let z = -85; z <= 85; z += 1.7) {
    if (Math.hypot(x, z) > 85) continue;
    maxMeshDiff = Math.max(
      maxMeshDiff,
      Math.abs(mod.terrainHeightAt(x, z) - mod.sampleHeightfield(field, x, z)),
    );
  }
}
check(maxMeshDiff < 0.2, `terrain mesh tracks walked height in reachable disc (${maxMeshDiff.toFixed(3)})`);

// --- Blueprint scene layout ---
const world = mod.buildBlueprintWorld({ groundHeightAt: mod.terrainHeightAt });
check(mod.validateBlueprintWorld(world).length === 0, 'blueprint world valid');
const byName = new Map();
world.group.traverse((obj) => { if (obj.name) byName.set(obj.name, obj); });

// Buildings: spaced, clear of the road, doors toward the plaza.
const buildingIds = mod.WORLD_PLACEMENTS
  .filter((p) => p.region !== 'centre' && mod.catalogueById(p.item)?.category === 'building')
  .map((p) => p.id);
check(buildingIds.length === 50, '50 settlement buildings placed');
let minSpacing = Infinity;
const buildingPos = buildingIds.map((id) => byName.get(id).position);
for (let i = 0; i < buildingPos.length; i++) {
  for (let j = i + 1; j < buildingPos.length; j++) {
    minSpacing = Math.min(
      minSpacing,
      Math.hypot(buildingPos[i].x - buildingPos[j].x, buildingPos[i].z - buildingPos[j].z),
    );
  }
}
check(minSpacing > 6, `buildings no longer overlap (min spacing ${minSpacing.toFixed(1)})`);
for (const spoke of mod.SPOKE_ORDER) {
  const rad = (mod.dioramaBearingOf(spoke) * Math.PI) / 180;
  const across = { x: Math.cos(rad), z: Math.sin(rad) };
  for (const id of buildingIds.filter((b) => b.startsWith(`${spoke}-`))) {
    const pos = byName.get(id).position;
    const perp = Math.abs(pos.x * across.x + pos.z * across.z);
    check(perp > 3.4, `${id} clear of the ${spoke} road (perp ${perp.toFixed(1)})`);
  }
}

// Roads: centreline blocked only by the fountain and tower shaft.
for (const road of world.roads) {
  const blockers = [];
  for (const wp of road.waypoints) {
    const r = Math.hypot(wp.x, wp.z);
    if (r > 110 || (r > 71 && r < 79)) continue; // tower / fountain destinations
    const gy = mod.terrainHeightAt(wp.x, wp.z);
    for (const c of world.colliders) {
      if (
        wp.x > c.minX - 0.42 && wp.x < c.maxX + 0.42 &&
        wp.z > c.minZ - 0.42 && wp.z < c.maxZ + 0.42 &&
        c.maxY > gy + 0.45 && c.minY < gy + 1.6
      ) blockers.push([wp.x.toFixed(0), wp.z.toFixed(0)]);
    }
  }
  check(blockers.length === 0, `${road.region} road centreline clear (${blockers.length} blockers)`);
}

// Waystone mesh and collider at the same spot.
const waystone = byName.get('waystone-wind-38');
check(
  world.colliders.some((c) =>
    waystone.position.x > c.minX && waystone.position.x < c.maxX &&
    waystone.position.z > c.minZ && waystone.position.z < c.maxZ),
  'waystone collider aligns with its mesh',
);

// Scene sharing: materials/geometries/casters stay bounded.
let meshes = 0;
let casters = 0;
const geos = new Set();
const mats = new Set();
world.group.traverse((obj) => {
  if (obj.isMesh) {
    meshes++;
    geos.add(obj.geometry);
    mats.add(obj.material);
    if (obj.castShadow) casters++;
  }
});
check(mats.size < 250, `shared materials (${mats.size} for ${meshes} meshes)`);
check(geos.size < 1000, `shared geometries (${geos.size} for ${meshes} meshes)`);
check(casters < 520, `shadow casters bounded (${casters})`);
check(world.colliders.every((c) => c.minX < c.maxX && c.minY < c.maxY && c.minZ < c.maxZ),
  'no inverted colliders');

// --- Controller simulation helpers ---
function walk(controller, dirX, dirZ, steps, ground, colliders, worldRadius = 200) {
  const len = Math.hypot(dirX, dirZ) || 1;
  const dx = dirX / len;
  const dz = dirZ / len;
  controller.cameraYaw = Math.atan2(-dx, -dz);
  controller.yaw = Math.atan2(dx, dz);
  for (let i = 0; i < steps; i++) {
    controller.update(
      1 / 60,
      { moveX: 0, moveZ: 1, jumpPressed: false, sprint: false },
      ground, colliders, worldRadius,
    );
  }
}
const flatGround = () => 0;
const walkSteps = (dist) => Math.ceil((dist / 5.5) * 60) + 8;

// Dash cannot tunnel through a thin interior wall.
{
  const c = new mod.ThirdPersonPlayerController();
  c.reset(0, 0, 3, Math.PI);
  const wall = [{ minX: -3, maxX: 3, minY: 0, maxY: 4, minZ: -0.2, maxZ: 0.2 }];
  c.triggerDash(0, -1, 20, 0.5);
  for (let i = 0; i < 30; i++) {
    c.update(1 / 20, { moveX: 0, moveZ: 0, jumpPressed: false, sprint: false }, flatGround, wall, 200);
  }
  check(c.position.z > 0.2, `dash stops at thin wall (z=${c.position.z.toFixed(2)})`);
}
// Step-up onto a low deck without jumping/vaulting.
{
  const c = new mod.ThirdPersonPlayerController();
  c.reset(0, 0, 4, Math.PI);
  const deck = [{ minX: -2, maxX: 2, minY: 0, maxY: 0.3, minZ: -3, maxZ: 0, climbable: false }];
  walk(c, 0, -1, 55, flatGround, deck);
  check(c.position.z < -0.5 && c.position.z > -3 && near(c.position.y, 0.3, 0.05),
    `steps up onto deck (z=${c.position.z.toFixed(1)}, y=${c.position.y.toFixed(2)})`);
}
// Non-climbable scenery blocks without gluing the player up it.
{
  const c = new mod.ThirdPersonPlayerController();
  c.reset(0, 0, 6, Math.PI);
  const peak = [{ minX: -4, maxX: 4, minY: 0, maxY: 14, minZ: -4, maxZ: 4, climbable: false }];
  walk(c, 0, -1, 120, flatGround, peak);
  check(c.position.z > 4 && !c.isClimbing && c.position.y < 0.5,
    `mountain core blocks, no climb (z=${c.position.z.toFixed(1)})`);
}
// Downhill walking stays grounded.
{
  const c = new mod.ThirdPersonPlayerController();
  const slope = (x, z) => -z * 0.18;
  c.reset(0, slope(0, 0), 0, 0);
  let airborne = 0;
  const dx = 0;
  const dz = 1;
  c.cameraYaw = Math.atan2(-dx, -dz);
  c.yaw = Math.atan2(dx, dz);
  for (let i = 0; i < 180; i++) {
    c.update(1 / 60, { moveX: 0, moveZ: 1, jumpPressed: false, sprint: false }, slope, [], 200);
    if (!c.isGrounded) airborne++;
  }
  check(airborne === 0 && c.position.z > 10, `downhill stays grounded (${airborne} airborne frames)`);
}

// Hall doorway: walk exit -> spawn through the doorway gap.
const interiors = mod.buildInteriors(mod.terrainHeightAt);
for (const interior of interiors.filter((i) => i.layout.id.endsWith('-hall'))) {
  const c = new mod.ThirdPersonPlayerController();
  c.reset(interior.exit.x, interior.exit.y, interior.exit.z, 0);
  walk(
    c,
    interior.spawn.x - interior.exit.x,
    interior.spawn.z - interior.exit.z,
    walkSteps(Math.hypot(interior.spawn.x - interior.exit.x, interior.spawn.z - interior.exit.z)),
    mod.terrainHeightAt, interior.colliders,
  );
  const dist = Math.hypot(c.position.x - interior.spawn.x, c.position.z - interior.spawn.z);
  check(dist < 1.6, `${interior.layout.id} doorway walkable (ends ${dist.toFixed(1)} from spawn)`);
}

// Dungeon doorway: walk exit -> chamber centre.
for (const dungeon of world.dungeons) {
  const c = new mod.ThirdPersonPlayerController();
  c.reset(dungeon.exit.x, mod.terrainHeightAt(dungeon.exit.x, dungeon.exit.z), dungeon.exit.z, 0);
  walk(
    c,
    dungeon.chamberCentre.x - dungeon.exit.x,
    dungeon.chamberCentre.z - dungeon.exit.z,
    walkSteps(Math.hypot(dungeon.chamberCentre.x - dungeon.exit.x, dungeon.chamberCentre.z - dungeon.exit.z)),
    mod.terrainHeightAt, world.colliders,
  );
  const dist = Math.hypot(
    c.position.x - dungeon.chamberCentre.x, c.position.z - dungeon.chamberCentre.z,
  );
  check(dist < 3.5, `${dungeon.id} enterable (ends ${dist.toFixed(1)} from chamber centre)`);
}

// Camp gate: palisade ring blocks, gate gap lets the player in.
for (const camp of world.camps) {
  const gateAngle = Math.PI * 0.75;
  const start = {
    x: camp.centre.x + Math.cos(gateAngle) * 13,
    z: camp.centre.z + Math.sin(gateAngle) * 13,
  };
  const c = new mod.ThirdPersonPlayerController();
  c.reset(start.x, mod.terrainHeightAt(start.x, start.z), start.z, 0);
  walk(c, camp.centre.x - start.x, camp.centre.z - start.z, walkSteps(13), mod.terrainHeightAt, world.colliders);
  const dist = Math.hypot(c.position.x - camp.centre.x, c.position.z - camp.centre.z);
  check(dist < 3.5, `${camp.id} gate gap walkable (ends ${dist.toFixed(1)} from centre)`);
}

// Settlement road walk: centre-side approach through the gate to the plaza.
for (const spoke of mod.SPOKE_ORDER) {
  const start = mod.dioramaPolar(mod.dioramaBearingOf(spoke), 56);
  const target = mod.dioramaPolar(mod.dioramaBearingOf(spoke), 71);
  const c = new mod.ThirdPersonPlayerController();
  c.reset(start.x, mod.terrainHeightAt(start.x, start.z), start.z, 0);
  walk(c, target.x - start.x, target.z - start.z, walkSteps(15), mod.terrainHeightAt, world.colliders, 82);
  const reached = Math.hypot(c.position.x, c.position.z);
  check(reached > 68, `${spoke} road walk reaches plaza edge (r=${reached.toFixed(1)})`);
}

console.log(`\n${passed}/${passed} map-world checks passed`);

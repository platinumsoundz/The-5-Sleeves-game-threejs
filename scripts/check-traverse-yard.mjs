#!/usr/bin/env node
// Traverse Yard checks: procedural settlement density/perches/routines,
// BMX + pelican sport traversal (non-canon gate), voxel blueprint build.
// All three slices are original code; see docs/TRAVERSE-YARD.md.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-traverse-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${process.cwd()}/src/game/settlementDensity.ts';`,
  `export * from '${process.cwd()}/src/game/bmxPelicanSport.ts';`,
  `export * from '${process.cwd()}/src/game/voxelYard.ts';`,
  `export * from '${process.cwd()}/src/game/traverseYardShell.ts';`,
  `export * from '${process.cwd()}/src/game/minigames.ts';`,
  `export * from '${process.cwd()}/src/game/achievementsTracker.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

// --- Settlement density / perches / routines --------------------------------
for (const tier of ['low', 'medium', 'high']) {
  const s = m.generateSettlement(5, tier);
  const again = m.generateSettlement(5, tier);
  check(JSON.stringify(s) === JSON.stringify(again), `${tier}: same seed rebuilds identical settlement`);
  check(s.buildings.length >= m.DENSITY_BUILDINGS[tier] - 4, `${tier}: density target nearly met (${s.buildings.length})`);
  check(s.buildings.every((b) => Math.hypot(b.x, b.z) >= m.PLAZA_RADIUS + 2
    && Math.abs(b.x) <= m.SETTLEMENT_BOUNDS && Math.abs(b.z) <= m.SETTLEMENT_BOUNDS),
  `${tier}: plaza clear, buildings in bounds`);
  let overlap = false;
  for (let i = 0; i < s.buildings.length; i += 1) {
    for (let j = i + 1; j < s.buildings.length; j += 1) {
      const a = s.buildings[i]; const b = s.buildings[j];
      if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2) overlap = true;
    }
  }
  check(!overlap, `${tier}: no overlapping buildings`);
  check(s.perches.length > s.buildings.length && s.perches.some((p) => p.kind === 'pole')
    && s.perches.some((p) => p.kind === 'roof'), `${tier}: roof + pole perches derived`);
  check(s.residents.length >= 4 && s.residents.every((r) => r.routine.length >= 7),
    `${tier}: residents with full-day routines (${s.residents.length})`);
}
const settlement = m.generateSettlement(5, 'medium');
check(JSON.stringify(m.generateSettlement(6, 'medium').buildings)
  !== JSON.stringify(settlement.buildings), 'different seed, different layout');
const resident = settlement.residents[0];
const night = m.residentPoseAt(resident, 2);
const midday = m.residentPoseAt(resident, 13);
check(night.activity === 'rest' && midday.activity === 'market',
  'routine: asleep at night, at market midday');
let sawTravel = false;
for (let h = 0; h < 24; h += 0.05) if (m.residentPoseAt(resident, h).travelling) sawTravel = true;
check(sawTravel, 'routine: resident walks between stops');
check(m.birdPhaseAt(3) === 'roosting' && m.birdPhaseAt(6.5) === 'dawn-flight'
  && m.birdPhaseAt(12) === 'foraging' && m.birdPhaseAt(19) === 'perched',
'bird phases follow the day');
const assignments = m.assignPerches(18, settlement.perches, 5);
const perPerch = {};
for (const a of assignments) perPerch[a.perchId] = (perPerch[a.perchId] ?? 0) + 1;
check(assignments.length === 18 && Object.entries(perPerch).every(([id, count]) =>
  count <= settlement.perches.find((p) => p.id === id).capacity),
'18 birds assigned within perch capacities');
check(m.settlementSummary(settlement).perchCapacity >= 18, 'perch capacity covers the flock');

// --- BMX + pelican sport gate and movement ----------------------------------
check(m.SPORT_YARD.canon === false && m.SPORT_YARD.rewards === 'display-only',
  'sport yard is non-canon, display-only');
check(m.evaluateSportEntry({ mode: 'minigames' }).allowed, 'sport yard opens from minigames');
check(!m.evaluateSportEntry({ mode: 'story' }).allowed, 'bike blocked from story mode');
check(!m.evaluateSportEntry({ mode: 'minigames', ranked: true }).allowed, 'bike blocked ranked');
check(!m.evaluateSportEntry({ mode: 'minigames', pvp: true }).allowed, 'bike blocked PvP');
check(!m.evaluateSportEntry({ mode: 'minigames', storyCritical: true }).allowed,
  'bike blocked story-critical');

let bike = m.createBikeState();
for (let i = 0; i < 240; i += 1) bike = m.stepBike(bike, { pedal: 1, steer: 0, hop: false, trick: false }, 1 / 60);
check(bike.speed > 8 && bike.speed <= m.BIKE_MAX_SPEED, `pedalling reaches speed (${bike.speed.toFixed(1)} m/s)`);
check(bike.ringsCleared >= 1, 'riding north clears ring 1 in order');
const steered = m.stepBike({ ...bike, ringsCleared: 0 }, { pedal: 0, steer: 1, hop: false, trick: false }, 1 / 60);
check(steered.yaw !== bike.yaw, 'steering turns at speed');
let hop = m.stepBike(m.createBikeState(), { pedal: 0, steer: 0, hop: true, trick: false }, 1 / 60);
check(hop.airborne && hop.y >= 0, 'bunny hop leaves the ground');
for (let i = 0; i < 40; i += 1) hop = m.stepBike(hop, { pedal: 0, steer: 0, hop: false, trick: true }, 1 / 60);
for (let i = 0; i < 120 && hop.airborne; i += 1) hop = m.stepBike(hop, { pedal: 0, steer: 0, hop: false, trick: false }, 1 / 60);
check(!hop.airborne && hop.y === 0, 'hop lands cleanly');
// Ramp launch needs speed.
const slowOnRamp = m.stepBike(
  { ...m.createBikeState(), x: m.SPORT_RAMPS[0].x, z: m.SPORT_RAMPS[0].z, speed: 2 },
  { pedal: 0, steer: 0, hop: false, trick: false }, 1 / 60);
const fastOnRamp = m.stepBike(
  { ...m.createBikeState(), x: m.SPORT_RAMPS[0].x, z: m.SPORT_RAMPS[0].z, speed: 11 },
  { pedal: 0, steer: 0, hop: false, trick: false }, 1 / 60);
check(!slowOnRamp.airborne && fastOnRamp.airborne, 'ramps launch only a fast rider');
// Fence clamp.
const fenced = m.stepBike(
  { ...m.createBikeState(), x: 33.9, z: 0, yaw: Math.PI / 2, speed: 13 },
  { pedal: 1, steer: 0, hop: false, trick: false }, 0.05);
check(Math.hypot(fenced.x, fenced.z) <= m.SPORT_BOUNDS + 0.001, 'yard fence clamps position');
// Full course: teleport-step through rings in order finishes with time bonus.
let course = m.createBikeState();
for (const ring of m.SPORT_RINGS) {
  course = m.stepBike({ ...course, x: ring.x, z: ring.z, y: ring.y - 1, speed: 0 },
    { pedal: 0, steer: 0, hop: false, trick: false }, 1 / 60);
}
check(course.finished && course.ringsCleared === m.SPORT_RINGS.length
  && course.score > m.SPORT_RINGS.length * 100 && course.score <= m.SPORT_MAX_SCORE,
`course finishes in order, score capped (${course.score})`);
// Out-of-order ring earns nothing.
const skipped = m.stepBike(
  { ...m.createBikeState(), x: m.SPORT_RINGS[3].x, z: m.SPORT_RINGS[3].z, speed: 0 },
  { pedal: 0, steer: 0, hop: false, trick: false }, 1 / 60);
check(skipped.ringsCleared === 0 && skipped.score === 0, 'skipping to ring 4 earns nothing');

// Pelican: scouts next ring, perches when rider stops, answers call.
const perches = settlement.perches.filter((p) => p.kind === 'pole');
let pelican = m.createPelicanState();
const riding = { ...m.createBikeState(), speed: 8 };
for (let i = 0; i < 600; i += 1) pelican = m.stepPelican(pelican, riding, perches, 1 / 60, false, i / 60);
check(pelican.mode === 'scout'
  && Math.hypot(pelican.x - m.SPORT_RINGS[0].x, pelican.z - m.SPORT_RINGS[0].z) < 7,
'pelican scouts (circles) the next ring');
let perched = pelican;
const stopped = { ...m.createBikeState(), speed: 0 };
for (let i = 0; i < 900; i += 1) perched = m.stepPelican(perched, stopped, perches, 1 / 60, false, i / 60);
check(perched.mode === 'perched' && perched.stamina > pelican.stamina,
  'pelican perches and recovers stamina when rider stops');
let called = perched;
for (let i = 0; i < 300; i += 1) called = m.stepPelican(called, riding, perches, 1 / 60, true, i / 60);
check(called.mode === 'called' && Math.hypot(called.x - riding.x, called.z - riding.z) < 4,
  'pelican answers a call');

// --- Voxel yard ---------------------------------------------------------------
let grid = m.emptyVoxelGrid();
check(!m.placeVoxel(grid, 3, 2, 3, 'basalt').ok, 'floating block refused (needs support)');
grid = m.placeVoxel(grid, 3, 0, 3, 'basalt').grid;
grid = m.placeVoxel(grid, 3, 1, 3, 'basalt').grid;
check(m.placeVoxel(grid, 4, 1, 3, 'timber').ok, 'side-neighbour support allows arches');
check(!m.placeVoxel(grid, 3, 0, 3, 'timber').ok, 'occupied cell refused');
check(!m.placeVoxel(grid, -1, 0, 0, 'timber').ok && !m.placeVoxel(grid, 0, 0, 0, 'nope').ok,
  'out-of-bounds / unknown material refused');
check(m.removeVoxel(grid, 3, 1, 3).ok && !m.removeVoxel(grid, 0, 0, 0).ok, 'remove works, empty refused');
// Stock cap.
let stocked = m.emptyVoxelGrid();
const glass = m.VOXEL_MATERIALS.find((x) => x.id === 'sleeve-glass');
for (let i = 0; i < glass.stock; i += 1) {
  stocked = m.placeVoxel(stocked, i % m.VOXEL_W, 0, Math.floor(i / m.VOXEL_W), 'sleeve-glass').grid;
}
check(!m.placeVoxel(stocked, 0, 1, 0, 'sleeve-glass').ok, 'material stock cap enforced');
// Blueprints score perfectly when built exactly, extras cost points.
for (const bp of m.VOXEL_BLUEPRINTS) {
  const target = m.blueprintGrid(bp);
  const score = m.scoreVoxelBuild(target, bp);
  check(score.complete && score.score === 1000 && score.matched === score.targetCells,
    `${bp.id}: exact build scores 1000 and completes`);
  const empty = m.scoreVoxelBuild(m.emptyVoxelGrid(), bp);
  check(!empty.complete && empty.score === 0 && empty.missing === empty.targetCells,
    `${bp.id}: empty build scores 0`);
}
const arch = m.VOXEL_BLUEPRINTS[0];
const withExtra = m.placeVoxel(m.blueprintGrid(arch), 0, 0, 0, 'basalt').grid;
const extraScore = m.scoreVoxelBuild(withExtra, arch);
check(extraScore.complete && extraScore.extra === 1 && extraScore.score === 985,
  'extra block still completes but costs 15 pts');
// Session undo + forged-safe serialisation.
let session = m.createVoxelSession('plaza-arch');
session = m.applyVoxelEdit(session, m.placeVoxel(session.grid, 2, 0, 4, 'basalt'));
session = m.applyVoxelEdit(session, m.placeVoxel(session.grid, 2, 1, 4, 'basalt'));
check(session.edits === 2, 'session records edits');
session = m.undoVoxelEdit(session);
check(session.grid[m.voxelIndex(2, 1, 4)] === null && session.grid[m.voxelIndex(2, 0, 4)] === 'basalt',
  'undo removes last edit only');
const roundTrip = m.deserializeVoxelGrid(m.serializeVoxelGrid(session.grid));
check(JSON.stringify(roundTrip) === JSON.stringify(session.grid), 'serialise round-trips');
check(m.deserializeVoxelGrid('9999').every((c) => c === null), 'forged short save sanitises empty');
const forgedFull = m.deserializeVoxelGrid('4'.repeat(m.VOXEL_W * m.VOXEL_D * m.VOXEL_H));
check(m.countMaterial(forgedFull, 'sleeve-glass') === glass.stock,
  'forged full save clamped to material stock');

// --- Wiring pins ---------------------------------------------------------------
const hub = readFileSync('src/components/MinigamesHub.tsx', 'utf8');
const yard = readFileSync('src/components/TraverseYard.tsx', 'utf8');
const app = readFileSync('src/App.tsx', 'utf8');
check(hub.includes("setPhase('traverse')") && hub.includes('<TraverseYard'),
  'Minigames hub launches Traverse Yard');
check(app.includes('onReturnToGuild={returnToGuild}'), 'App passes Guild return path into hub');
check(yard.includes('reportGuildScreenState') && yard.includes('Return to Guild'),
  'yard reports Guild screen state and offers return');
check(yard.includes('getGamepads') && yard.includes('onPointerDown') && yard.includes('keydown'),
  'yard wires controller + touch + keyboard');
check(!/sparrow-sim|pelican-cross|blockyard/i.test(
  readFileSync('src/game/settlementDensity.ts', 'utf8')
  + readFileSync('src/game/bmxPelicanSport.ts', 'utf8')
  + yard),
'no copied project names in slice code (notices/docs carry the licence note)');


// --- Universal tailoring -----------------------------------------------------
check(m.TRAVERSE_YARD_SHELL.entryPoints.includes('studioz-startup')
  && m.TRAVERSE_YARD_SHELL.entryPoints.includes('logo1-preview-30s')
  && m.TRAVERSE_YARD_SHELL.entryPoints.includes('pause')
  && m.TRAVERSE_YARD_SHELL.entryPoints.includes('quick-settings')
  && m.TRAVERSE_YARD_SHELL.entryPoints.includes('hud'),
'shell descriptor covers startup/preview/title/main/pause/QS/settings/HUD');
check(JSON.stringify(m.TRAVERSE_YARD_SHELL.domains) === JSON.stringify(['wind','water','earth','fire'])
  && /Kael/.test(m.TRAVERSE_YARD_SHELL.canonNote) && /Ajaye/.test(m.TRAVERSE_YARD_SHELL.canonNote),
'canon: four domains only, Dark=Kael Cipher=Ajaye');
check(m.TRAVERSE_YARD_SHELL.music.title === 'Sakura Haze'
  && m.TRAVERSE_YARD_SHELL.music.guildHostWins === true,
'menu BGM Sakura Haze, Guild host wins (never Darkness Awaits)');
const prof = m.traverseProfile({ heroName: 'Ajaye', attunement: 'cipher',
  slots: { slots: [{ slot: 1, name: 'A', element: 'dark', connected: true },
    { slot: 2, name: 'Bee', element: 'fire', source: 'phone', connected: true },
    { slot: 3, name: 'Cee', element: 'earth', source: 'gamepad', connected: true },
    { slot: 4, name: 'Dee', element: 'wind', source: 'phone', connected: true }],
    splitscreen: true, layout: 'auto', gamepadOwner: 'guild' } });
check(prof.attunement === 'water' && prof.activePlayers.length === 4 && prof.splitscreen
  && prof.activePlayers.every((p) => ['wind','water','earth','fire'].includes(p.element)),
'profile sanitises Cipher/Dark, P1-P4 active, splitscreen on');
let best = m.sanitizeMinigamesBest({ attunement: 'dark', traverseBmxBest: 999999999,
  traverseSlices: ['bmx', 'cipher', 'bmx'] });
check(best.attunement === 'water' && best.traverseSlices.join() === 'bmx',
'shared save sanitises forged traverse fields');
best = m.recordTraverseResult(best, { slice: 'voxel', score: 900, completed: true });
best = m.recordTraverseResult(best, { slice: 'settlement', score: 10, completed: true });
check(best.traverseVoxelBest === 900 && best.traverseSlices.length === 3
  && /Traverse Yard 3\/3/.test(m.minigamesSummary(best)),
'traverse results bank into shared minigames save + summary');
const tracker = m.createAchievementTracker(null);
check(tracker.record('traverse-yard', { slice: 'bmx' }).some((u) => u.id === 'traverse-first'),
'achievement emitter: first slice unlocks');
tracker.record('traverse-yard-complete', { slice: 'bmx' });
tracker.record('traverse-yard-complete', { slice: 'voxel' });
const all = tracker.record('traverse-yard-complete', { slice: 'settlement' });
check(all.some((u) => u.id === 'traverse-all'), 'achievement emitter: all three slices unlock');
const title = readFileSync('src/components/TitleScreen.tsx', 'utf8');
const main = readFileSync('src/components/MainMenu.tsx', 'utf8');
const pause = readFileSync('src/components/PauseMenu.tsx', 'utf8');
const panel = readFileSync('src/components/PresentationPanel.tsx', 'utf8');
check(title.includes('onOpenTraverse') && main.includes('onOpenTraverse')
  && pause.includes('onOpenTraverse') && panel.includes('onOpenTraverse'),
'title/main/pause/QS-settings all reach Traverse Yard');
check(yard.includes('sleeves:traverse-pause') && yard.includes('Quick Settings')
  && yard.includes('Exit to Title') && yard.includes('Return to Guild'),
'pause/QS/title/Guild inside the yard');
check(yard.includes('extraWalkers') && yard.includes('guestInputRef')
  && yard.includes('splitGeometry') && app.includes('guestInputRef.current[slot]'),
'P2-P4 Guild phone/pad consumption + splitscreen viewports');
check(yard.includes('setBgmCue') && yard.includes('playLevelUp')
  && yard.includes('recordPortedEvent') && yard.includes('TRAVERSE_YARD_SHELL.art.logo'),
'BGM/SFX, achievement emitter and Logo 1 art wired in yard');

// --- Visual audit fix pins ---------------------------------------------------
check(yard.includes('createAjayeRig') && yard.includes('animateCharacterRig')
  && yard.includes('POPULATION_ROSTER') && yard.includes('populationAppearance'),
'rigs from createAjayeRig + populationAppearance tokens (no capsule people)');
check(!yard.includes('personMesh') && yard.includes('pending-abstract-hood')
  && yard.includes('plain-left-forearm'),
'pending guests abstract, residents plain forearm (no Sleeve)');
check(/BLUE on the LEFT FOREARM ONLY/.test(yard) && yard.includes("createAjayeRig('water'"),
'canon: Ajaye blue Sleeve, left forearm only');
for (const pin of ['kit-door', 'kit-window', 'kit-awning', 'kit-gable-roof', 'kit-gable-end', 'kit-sign', 'kit-shutter']) {
  check(yard.includes(pin), `building kit: ${pin}`);
}
for (const pin of ['street-lamp', 'street-bench', 'street-tree', 'street-planter', 'street-well', 'lane-edge-stone']) {
  check(yard.includes(pin), `street prop: ${pin}`);
}
check(yard.includes('shadowMap.enabled = true') && yard.includes('castShadow = true')
  && yard.includes('contact-shadow') && yard.includes('applyHour')
  && yard.includes('windowMats') && yard.includes('lampMats'),
'real + contact shadows, hour-lit windows/lamps');
for (const pin of ['socket-grip-left', 'socket-grip-right', 'socket-saddle', 'socket-pedal-left', 'socket-pedal-right', 'bmx-crank', 'ajaye-bmx-rider-rig']) {
  check(yard.includes(pin), `BMX rider socket: ${pin}`);
}

console.log(`\nAll ${n} traverse-yard checks passed.`);

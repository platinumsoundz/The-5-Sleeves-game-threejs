#!/usr/bin/env node
// Handover systems checks: navigation/travel/Sleeve/dev/media/transitions/host.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-handover-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/handoverSystems.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;

check(m.CANON.domains.length === 4 && !m.CANON.domains.includes('dark') && m.CANON.darkIsDomain === false, '4 domains, Dark not domain');
check(m.CANON.ajayeSleeveSide === 'left' && m.CANON.cipherAfterFirstTower, 'Ajaye LEFT Sleeve, Cipher after first tower');
check(!m.cipherAvailable(false) && m.cipherAvailable(true), 'cipherAvailable gate');
check(m.WAYPOINTS.length === 17, '17 waypoints');
const wind = m.waypointById('tower-wind'); check(wind.position.x === 0 && wind.position.z === -3700, 'Wind tower (0,-3700)');
check(m.waypointById('settlement-water').position.x === 2188, 'Water settlement local locked integer coords');
const towers = m.WAYPOINTS.filter((w) => w.kind === 'tower');
let min = Infinity; for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++)
  min = Math.min(min, Math.hypot(towers[i].position.x - towers[j].position.x, towers[i].position.z - towers[j].position.z));
check(near(min, 4349.6, 2), `nearest towers ~4349.6 (${min.toFixed(1)})`);
for (const v of [m.discView({ x: 0, y: 0, width: 400, height: 400 }),
  m.regionView({ x: 0, y: 0, width: 400, height: 300 }, 'water'),
  m.playerView({ x: 0, y: 0, width: 200, height: 200 }, { x: 100, z: -200 }, { rotateWithPlayer: true, playerBearingDeg: 72 })]) {
  const back = m.mapToWorld(v, m.worldToMap(v, { x: 1234, z: -2345 }));
  check(near(back.x, 1234, 0.001) && near(back.z, -2345, 0.001), `${v.kind} view round-trip`);
}
check(m.guidanceTo({ x: 0, z: 0 }, wind.position).cardinal === 'N', 'guidance north = -z');
check(m.edgeIndicator(m.playerView({ x: 0, y: 0, width: 200, height: 200 }, { x: 0, z: 0 }), wind.position).y < 20, 'edge indicator clamps north');
const nav = m.createNavigation({ isDiscovered: ['training-yard'], isStabilised: ['tower-wind'] });
check(nav.listWaypoints().find((w) => w.id === 'tower-wind').marker === 'stabilised', 'stabilised marker (Rebind stabilises)');
check(nav.listWaypoints().find((w) => w.id === 'settlement-fire').marker === 'undiscovered', 'undiscovered marker');
nav.setCustomWaypointFromMap(m.discView({ x: 0, y: 0, width: 400, height: 400 }), { x: 9999, y: 200 });
check(Math.hypot(nav.waypoint().position.x, nav.waypoint().position.z) <= 4600.01, 'custom waypoint rim-clamped');
check(near(m.sprintCycleAverageSpeed(), 10.96, 0.05) && near(m.sprintCycleAverageSpeed(true), 12.61, 0.05), 'sprint cycle averages');
check(m.travelTimes(3700).walkSec > 500 && near(m.fuelForDistance('car', 3700), 44.4), 'travel times/fuel centre->tower');
let st = { stamina: 100, exhausted: false, regenDelayLeft: 0 };
for (let i = 0; i < 25; i++) st = m.tickStamina(st, 1, 'sprint');
check(st.stamina === 0 && st.exhausted, 'stamina exhausts after 25s sprint');
const hostState = { firstTowerStabilised: false, discoveredIds: ['settlement-wind'], stabilisedTowerIds: [], originWaypointId: 'training-yard', cash: 999 };
check(!m.evaluateFastTravel({ destinationId: 'settlement-wind', requestId: 'r1' }, hostState).ok, 'no fast travel before first tower');
check(m.evaluateFastTravel({ destinationId: 'settlement-wind', requestId: 'r1', x: 0 }, { ...hostState, firstTowerStabilised: true }).reason.includes('tampered'), 'client coords rejected');
check(!m.evaluateFastTravel({ destinationId: 'tower-water', requestId: 'r1' }, { ...hostState, firstTowerStabilised: true }).ok, 'tower needs stabilised');
const okFt = m.evaluateFastTravel({ destinationId: 'settlement-wind', requestId: 'r1' }, { ...hostState, firstTowerStabilised: true });
check(okFt.ok && okFt.cost === 70 && okFt.traversable === false, `eligible decision-only, cost £70 (${okFt.cost})`);
check(!m.sleeveApps(false).some((a) => a.id === 'developer') && m.sleeveApps(true).some((a) => a.id === 'developer'), 'Developer app hidden unless gated');
check(m.SLEEVE_SCREEN.aspect === '16:10' && m.SLEEVE_SCREEN.phone === false, 'tablet 16:10 not phone');
check(!m.resolveDeveloper({}) && m.resolveDeveloper({ role: 'owner' }) && !m.resolveDeveloper({ role: 'player' }), 'resolveDeveloper host-only');
let t = 1000; const dev = m.createDevTools({ developer: true, host: {}, now: () => t });
check(dev.run('cash-1k').message === 'Confirm?', 'dev grant confirm arm');
t += 400; check(dev.run('cash-1k').message.includes('Not wired'), 'dev unwired honest');
let intent = null; const dev2 = m.createDevTools({ developer: true, sendDevCommand: (i) => { intent = i; }, now: () => t += 400 });
check(dev2.run('heal').ok && intent.id === 'heal', 'dev intent routed to server, no local effect');
check(m.MEDIA_CATALOGUE.some((e) => e.title === 'Sakura Haze' && m.resolveMediaUri(e, 'radio')), 'hash-pinned radio resolves');
const kungfu = m.MEDIA_CATALOGUE.find((e) => e.title === 'KungFu');
check(kungfu.runtimeEligible === true && kungfu.uri === 'audio/kungfu.mp3'
  && kungfu.sha256 === '6634d45c914aa1066799f1a5f374d8ec1dcdf25cfb9959f8ec357435774bc0d9' && kungfu.fallbackTrack === 'arena'
  && m.resolveMediaUri(kungfu, 'radio') === 'audio/kungfu.mp3'
  && m.mediaBlockReason(kungfu, 'radio') === null,
  'KungFu catalogue entry real, hash-pinned, radio-resolvable (synth fallbackTrack arena)');
check(m.mediaBlockReason({ ...kungfu, conceptOnly: true, runtimeEligible: true, uri: 'x.mp3', sha256: 'a'.repeat(64) }, 'transition').includes('concept'), 'concept blocked from transition');
check(m.transitionPlan('menu->story').durationMs === 700 && m.transitionPlan('menu->story', true).blurPx === 0, 'transition presets + reduced motion');
check(m.routeForModeChange('menu', 'story') === 'menu->story' && m.routeForModeChange('menu', 'menu') === null, 'route mapping');
const local = m.createHandoverHost();
check(local.developer === false && !local.requestFastTravel({ destinationId: 'settlement-wind', requestId: 'x' }).ok, 'local host inert by default');
const handover = m.MEDIA_CATALOGUE.filter((e) => e.id.startsWith('HANDOVER-'));
check(handover.length === 17 && handover.every((e) => e.runtimeEligible && /^[a-f0-9]{64}$/.test(e.sha256) && e.uri), '17 handover media slots eligible + hash-pinned');
check(!handover.some((e) => e.uri.includes('blueprint-topdown-concept') || e.uri.includes('title-screen-static')), 'empty handover files not wired');
const navWhole = handover.find((e) => e.title === 'map.blueprint-a-whole');
check(navWhole && !navWhole.conceptOnly && m.resolveMediaUri(navWhole, 'screen') === 'assets/maps/blueprint-a-navigation-whole.png', 'exact nav map resolves for map screen');
const darkNav = handover.find((e) => e.title === 'map.blueprint-a-dark');
check(!!darkNav && !darkNav.conceptOnly, 'Dark nav map present (region, not domain)');
const regionArt = handover.find((e) => e.title === 'background.loading-region-dark');
check(regionArt.conceptOnly && !!m.resolveMediaUri(regionArt, 'loading') && !m.resolveMediaUri(regionArt, 'screen') && !m.resolveMediaUri(regionArt, 'title'), 'AI region art loading/concept only, never nav/title');
const itemsSheet = handover.find((e) => e.title === 'concept.items-icons-sheet');
check(itemsSheet.conceptOnly && !!m.resolveMediaUri(itemsSheet, 'gallery'), 'items sheet concept/gallery only');
const titleArt = handover.find((e) => e.title === 'background.title-menu-handover');
check(!!m.resolveMediaUri(titleArt, 'title'), 'handover title-menu background resolves (Unity fallback in component)');
console.log(`\n${n}/${n} handover checks passed`);

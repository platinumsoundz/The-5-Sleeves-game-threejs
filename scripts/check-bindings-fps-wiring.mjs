#!/usr/bin/env node
// Bindings/FPS/devcodes/scan/clan wiring checks (2026-12-15): the ported
// modules are consumed end-to-end — rebind translation, engine FPS pacing
// inputs, dev-code exactly-once + cheat latch, scan gating, clan view —
// plus source assertions that hosts actually call them (no label-only UI).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-wiring2-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/bindings.ts';`,
  `export * from '${root}/src/game/fpsSettings.ts';`,
  `export * from '${root}/src/game/devcodes.ts';`,
  `export * from '${root}/src/game/scanReadout.ts';`,
  `export * from '${root}/src/game/clanSocial.ts';`,
  `export * from '${root}/src/game/ranksCheats.ts';`,
  `export * from '${root}/src/game/presentation.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// --- Translation layer -------------------------------------------------------
const d = m.defaultBindings();
check(m.translateKeyboardCode(d, 'KeyJ') === 'KeyJ'
  && m.translateKeyboardCode(d, 'KeyE') === 'KeyE'
  && m.translateKeyboardCode(d, 'ArrowUp') === 'KeyW',
  'defaults translate to canonical codes (secondary arrow -> W)');
check(m.translateKeyboardCode(d, 'Digit1') === 'Digit1'
  && m.translateKeyboardCode(d, 'KeyB') === 'KeyB',
  'non-rebindable keys pass through (domains, shop)');
const remapped = m.rebind(d, 'keyboard', 'attack', 'KeyU');
check(m.translateKeyboardCode(remapped, 'KeyU') === 'KeyJ',
  'rebound attack key translates to canonical melee code');
check(m.translateKeyboardCode(remapped, 'KeyJ') === null,
  'old attack key is really off after rebind');
const swapped = m.rebind(d, 'keyboard', 'attack', 'KeyE');
check(m.translateKeyboardCode(swapped, 'KeyE') === 'KeyJ'
  && m.translateKeyboardCode(swapped, 'KeyJ') === 'KeyE',
  'swapped attack/interact translate both ways');
check(m.translateGamepadButton(d, 2) === 2 && m.translateGamepadButton(d, 5) === 5,
  'gamepad defaults + non-canonical RB blaster pass through');
const padRemap = m.rebind(d, 'gamepad', 'attack', 7);
check(m.translateGamepadButton(padRemap, 7) === 2
  && m.translateGamepadButton(padRemap, 2) === null,
  'gamepad attack rebind translates; old button off');
const healBound = m.rebind(d, 'gamepad', 'heal', 5);
check(m.translateGamepadButton(healBound, 5) === null
  && m.gamepadActionForButton(healBound, 5) === 'heal',
  'player-bound heal has no canonical button (poller emits it directly)');

// --- FPS pacing inputs the engine consumes -----------------------------------
check(m.shouldRenderFrame(30, 1000, 1020) === false
  && m.shouldRenderFrame(30, 1000, 1034) === true,
  '30 cap paces frames at ~33ms');
check(m.shouldRenderFrame(120, 1000, 1007) === false
  && m.shouldRenderFrame('unlimited', 1000, 1001) === true,
  '120 cap paces; unlimited always renders');
const counter = m.createFpsCounter();
let fps = 0;
for (let t = 0; t <= 1000; t += 16.7) fps = counter.sample(t);
check(fps >= 55 && fps <= 65, `measured counter reads ~60 at 60Hz input (${fps})`);
check(m.effectivePixelRatio({ quality: 'performance', renderScale: 0.5 }, 3, 390, 844, 0.65) >= 0.5,
  'effective pixel ratio respects the 0.5 legibility floor');
const auto = m.autoDetectFpsSettings({ mobile: true, touch: true, hardwareConcurrency: 8, deviceMemory: 8 });
check(auto.fpsCap === 60 && auto.renderScale <= 1, 'handheld auto-detect caps at stable 60');
check(m.autoDetectFpsSettings({ softwareGl: true }).fpsCap === 30,
  'software GL auto-detects 30 FPS performance');

// --- Dev codes ----------------------------------------------------------------
const first = m.redeemDevCode(m.emptyDevCodeState(), ' dev-cash-1000 ', 1000);
check(first.ok && first.effect.cash === 1000 && first.effect.paidBalance === false
  && first.effect.convertsCredits === false && first.effect.canon === false,
  'dev cash redeems as in-game scrap only, never paid balance, not canon');
const again = m.redeemDevCode(first.state, 'DEV-CASH-1000', 2000);
check(!again.ok && again.outcome === 'already-redeemed' && again.effect === null,
  'dev code redeems exactly once');
check(first.cheatAssisted && first.achievementsPaused && first.leaderboardsPaused,
  'redemption latches cheat-assisted');
check(m.redeemDevCode(first.state, 'NOPE', 3000).outcome === 'unknown-code',
  'unknown code grants nothing and is audited');
const session = m.createCheatSession({ mode: 'free-roam' });
session.markCheatAssisted();
check(session.cheatAssisted && session.achievementsPaused && session.leaderboardsPaused,
  'cheat session latch pauses achievements/leaderboards');

// --- Scan gating ---------------------------------------------------------------
const enemy = {
  id: 'raider-1', name: 'Raider', level: 3,
  state: { hp: 40, maxHp: 80, isDown: false }, ai: { alert: 'spotted' },
  position: { x: 3, z: 4 },
};
const locked = m.evaluateScan(enemy, { playerPosition: { x: 0, z: 0 } });
check(!locked.ok && locked.reason === 'ajaye-grant-required',
  'scan locked without Ajaye grant (no player Cipher bond)');
const scan = m.evaluateScan(enemy, {
  scannerGrant: { kind: 'ajaye-scanner-grant', grantedBy: 'ajaye', grantedToId: 'ajaye', storyBeat: 'first-tower', at: 0, cipherBond: false }, holderId: 'ajaye', playerPosition: { x: 0, z: 0 }, nowMs: 10000,
});
check(scan.ok && scan.readout.distanceMetres === 5 && scan.readout.revealsIntent === false
  && scan.readout.grants === false, 'scan readout: tactical only, grants nothing');
const cooling = m.evaluateScan(enemy, {
  scannerGrant: { kind: 'ajaye-scanner-grant', grantedBy: 'ajaye', grantedToId: 'ajaye', storyBeat: 'first-tower', at: 0, cipherBond: false }, holderId: 'ajaye', playerPosition: { x: 0, z: 0 },
  nowMs: 11000, scanState: scan.state,
});
check(!cooling.ok && cooling.reason === 'cooldown', 'scan cooldown enforced from persisted state');
const far = m.evaluateScan(enemy, {
  scannerGrant: { kind: 'ajaye-scanner-grant', grantedBy: 'ajaye', grantedToId: 'ajaye', storyBeat: 'first-tower', at: 0, cipherBond: false }, holderId: 'ajaye', playerPosition: { x: 100, z: 0 }, nowMs: 99999,
});
check(!far.ok && far.reason === 'out-of-range', 'scan range enforced (30m)');

// --- Clan view ------------------------------------------------------------------
const clan = m.clanSocialView(null, { achievements: [], questsCompleted: [] });
check(clan.shell === true && clan.online === false && clan.displayOnly === true
  && clan.guild === null, 'clan view is an honest offline shell, nobody shown online');

// --- Host wiring (source) ---------------------------------------------------------
const engine = src('src/game/FiveSleevesEngine.ts');
check(engine.includes('shouldRenderFrame(this.fpsSettings.fpsCap'),
  'engine loop paces rendering by the FPS cap');
check(engine.includes('effectivePixelRatio(this.fpsSettings')
  && engine.includes('frameGovernor.sample(frameMs'),
  'engine applies quality/render-scale/governor pixel ratio');
check(engine.includes('fpsCounter.sample(nowMs)') && engine.includes('FPS ·'),
  'engine renders the measured FPS counter overlay');
check(engine.includes('translateKeyboardCode(this.bindings, e.code)'),
  'engine keyboard input honours rebinds');
check(engine.includes('scanNearestEnemy()') && engine.includes('evaluateScan('),
  'engine scan judges nearest enemy through scanReadout');
check(engine.includes('applyDevCodeEffect(') && engine.includes('devGrantedItems'),
  'engine routes dev grants into checkpoint stats');
const poller = src('src/game/inputManager.ts');
check(poller.includes('translateGamepadButton(this.bindings, i)')
  && poller.includes("storyActions.push(action)"),
  'gamepad poller translates rebinds and emits bound heal/mount/fish/weapon');
const app = src('src/App.tsx');
check(app.includes('engine.setFpsSettings({') && app.includes('setFpsSettings({'),
  'App pushes FPS settings into the engine on init and change');
check(app.includes('translateKeyboardCode(bindingsRef.current, e.code)'),
  'App menu/map/mount keys honour rebinds');
check(app.includes('handleRedeemDevCode') && app.includes('markCheatAssisted()')
  && app.includes('handleScanNearest'),
  'App routes dev-code redemption (latched) and scan');
const panel = src('src/components/PresentationPanel.tsx');
check(panel.includes('BindingsSection') && panel.includes('Press a key')
  && panel.includes('promptForAction(bindings, action, family)'),
  'settings rebind UI captures keys/buttons with glyph+name+label prompts');
check(panel.includes('Auto-detect FPS') && panel.includes('autoDetectFpsSettings(collectDeviceSpecHints())'),
  'settings auto-detect applies device FPS settings');
const field = src('src/components/FieldSystemsPanel.tsx');
check(field.includes('clanSocialView(loadGuildSocial()')
  && field.includes('Scan nearest hostile')
  && field.includes('Redeem code')
  && field.includes('STORY_CHARACTER_PROFILES'),
  'Field Systems clan/scan/dev/cast tab wired to real stores');
check(!engine.includes('NOT YET WIRED') && !src('src/game/bindings.ts').includes('NOT YET WIRED'),
  'no stale NOT-YET-WIRED markers in bindings/engine path');

// --- FPS consumption hardening (2026-12-15 slice E) -------------------------
check(Math.abs(m.governorTargetMs(30) - 1000 / 30) < 0.01
  && Math.abs(m.governorTargetMs(120) - 1000 / 120) < 0.01
  && Math.abs(m.governorTargetMs('unlimited') - 1000 / 60) < 0.01,
  'governor target follows the cap (30 not slow, 120 sustained, unlimited stable 60)');
const stats = m.createFrameStats(240);
for (let i = 0; i < 100; i += 1) stats.sample(16.7);
stats.sample(100); // one hitch in the window
const snap = stats.stats;
check(snap.samples === 101 && snap.avgMs > 16.7 && snap.avgMs < 18
  && snap.worstMs === 100 && snap.onePercentLowFps <= 20,
  `measured frame stats: avg/p95/worst/1% low (${snap.avgMs}/${snap.p95Ms}/${snap.worstMs}/${snap.onePercentLowFps})`);
stats.sample(9999); stats.sample(NaN); stats.sample(-5);
check(stats.stats.samples === 101, 'frame stats ignore pauses/corrupt intervals');
stats.reset();
check(stats.stats.samples === 0 && stats.stats.avgMs === 0, 'frame stats reset cleanly');
// First-run settings: unchosen FPS fields auto-detect, saved fields win.
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const firstRun = m.loadSettings();
const detected = m.autoDetectFpsSettings(m.collectDeviceSpecHints());
check(firstRun.fpsCap === detected.fpsCap
  && firstRun.renderScale === detected.renderScale
  && firstRun.quality === detected.quality,
  'first-run loadSettings auto-detects cap/quality/render scale for this device');
// Legacy presentation key (migrates into the unified store on load).
globalThis.localStorage = {
  getItem: (k) => (k === 'sleeves-threejs.presentation.v1'
    ? JSON.stringify({ fpsCap: 30, quality: 'sharp', renderScale: 0.7, locale: 'en' })
    : null),
  setItem: () => {},
  removeItem: () => {},
};
const saved = m.loadSettings();
check(saved.fpsCap === 30 && saved.quality === 'sharp' && saved.renderScale === 0.7,
  'saved FPS choices are never overridden by auto-detect');
globalThis.localStorage = {
  getItem: (k) => (k === 'sleeves-threejs.presentation.v1'
    ? JSON.stringify({ quality: 'sharp', locale: 'en' })
    : null),
  setItem: () => {},
  removeItem: () => {},
};
const migrated = m.loadSettings();
check(migrated.quality === 'sharp' && migrated.fpsCap === detected.fpsCap,
  'pre-FPS save keeps saved quality, auto-detects only the missing cap');
delete globalThis.localStorage;
check(engine.includes('governorTargetMs(this.fpsSettings.fpsCap)')
  && engine.includes('this.governorCap !== this.fpsSettings.fpsCap')
  && engine.includes('this.rebuildGovernor();'),
  'engine governor is built for the actual cap from construction (no 60-target judging 30-cap frames)');
check(!engine.includes('nextFrameDelayMs')
  && engine.includes('requestAnimationFrame(tick);\n        return;'),
  'cap pacing skips vsync-aligned rAF ticks, never mid-refresh setTimeout renders');
check(engine.includes('this.frameStats.sample(frameMs)')
  && engine.includes('p95 ${stats.p95Ms}ms')
  && engine.includes('frameStats: this.frameStats.stats'),
  'engine measures frame stats into overlay + fpsSnapshot');
check(engine.includes('this.atmosphereQuality = this.fpsSettings.quality'),
  'quality preset also drives atmosphere/weather quality, not just pixel ratio');
check(engine.includes('this.fpsSettings.renderScale !== prev.renderScale')
  && engine.includes('if (capChanged) {'),
  'unchanged FPS fields are free on unrelated settings changes (no buffer realloc/counter reset)');

console.log(`\n${n}/${n} bindings-fps-wiring checks passed`);

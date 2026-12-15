#!/usr/bin/env node
// Exit-guard checks (local, not playtested): confirm only where unsaved
// live match/run progress is at risk, per-action arming, save-first on
// proceed, and the pause / Quick Settings / App wiring actually uses it.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-exit-guard-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${root}/src/game/exitGuard.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// --- Risk decision: confirm only unsaved risk -------------------------------
check(m.unsavedExitRisk({ mode: 'story' }) === false, 'story exit saves first, no confirm');
check(m.unsavedExitRisk({ mode: 'menu' }) === false, 'menu/title exit, no confirm');
check(m.unsavedExitRisk({ mode: 'customizer' }) === false, 'customizer exit, no confirm');
check(m.unsavedExitRisk({ mode: 'fighting', matchLive: true }) === true, 'live fighting match confirms');
check(m.unsavedExitRisk({ mode: 'fighting', matchLive: false }) === false, 'finished match (winner banked) does not confirm');
check(m.unsavedExitRisk({ mode: 'arena' }) === true, 'arena mode confirms');
check(m.unsavedExitRisk({ mode: 'boss-rush' }) === true, 'boss-rush mode confirms');
check(m.unsavedExitRisk({ mode: 'raid' }) === true, 'raid mode confirms');
check(m.unsavedExitRisk({ mode: 'fighting', bossRunActive: true }) === true, 'unbanked boss run inside fighting confirms');
check(m.unsavedExitRisk({ mode: 'fighting', arenaRunActive: true }) === true, 'unbanked arena run confirms');
check(m.unsavedExitRisk({ mode: 'fighting', raidRunActive: true }) === true, 'unbanked raid run confirms');
check(m.unsavedExitRisk({ mode: 'story', bossRunActive: false, raidRunActive: false }) === false, 'banked runs do not confirm');

// --- Per-action two-tap step --------------------------------------------------
for (const action of m.EXIT_ACTIONS) {
  const first = m.exitConfirmStep({ armedAction: null, action, atRisk: true });
  check(first.proceed === false && first.confirmRequired && first.armedAction === action,
    `${action}: first tap at risk arms, does not proceed`);
  const second = m.exitConfirmStep({ armedAction: action, action, atRisk: true });
  check(second.proceed && second.saveFirst && second.armedAction === null,
    `${action}: second tap proceeds, save-first`);
  const safe = m.exitConfirmStep({ armedAction: null, action, atRisk: false });
  check(safe.proceed && safe.saveFirst && !safe.confirmRequired,
    `${action}: no risk is one tap, save-first`);
}
const cross = m.exitConfirmStep({ armedAction: 'exit-game', action: 'return-guild', atRisk: true });
check(cross.proceed === false && cross.armedAction === 'return-guild',
  'arming Exit Game never lets Return to Guild slip through');
const unknown = m.exitConfirmStep({ armedAction: null, action: 'delete-save', atRisk: false });
check(unknown.proceed === false && unknown.saveFirst === false, 'unknown exit action never proceeds');

// --- Wiring guards -------------------------------------------------------------
const app = src('src/App.tsx');
check(app.includes('unsavedExitRisk({') && app.includes('arenaRunActive') && app.includes('bossRunActive') && app.includes('raidRunActive'),
  'App computes run-aware exitAtRisk');
check((app.match(/exitAtRisk=\{exitAtRisk\}/g) ?? []).length === 2,
  'App passes exitAtRisk to both PauseMenu and Quick Settings panel');
check(app.includes('saveBeforeExit();') && app.includes('requestGuildExit()'),
  'App still saves before title/menu/Guild exits');
const pause = src('src/components/PauseMenu.tsx');
check(pause.includes("setConfirmQuit('guild')") && pause.includes('atRisk ?'),
  'pause Return to Guild + Exit to Menu/Title confirm only at risk');
const panel = src('src/components/PresentationPanel.tsx');
check(panel.includes("guardedExit('return-guild'") && panel.includes("guardedExit('exit-game'"),
  'Quick Settings Exit Game + Return to Guild are guarded');
check(panel.includes('exitConfirmStep({ armedAction: armedExit'),
  'Quick Settings uses the per-action exitConfirmStep');
check(panel.includes("if (tab !== 'settings') setArmedExit(null)"),
  'leaving the settings tab disarms a pending exit confirm');

console.log(`\nexit-guard: ${n}/${n} checks passed`);

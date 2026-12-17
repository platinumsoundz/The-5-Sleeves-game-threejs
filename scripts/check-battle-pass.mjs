#!/usr/bin/env node
// Season Pass (battlePass.ts) checks: display-only claim chain —
// derived points, live-season/earned/already-claimed guards, preview
// track never claimable, cross-tab merge (a stale copy can never
// overwrite another tab's claim), storage-failure honesty wiring.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-battle-pass-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/battlePass.ts';`,
  `export * as seasonal from '${root}/src/game/seasonal.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// Live Stone Festival window (21 Dec) and a preview window (16 Dec).
const live = m.seasonal.seasonalWindow(new Date('2026-12-22T12:00:00Z'));
const preview = m.seasonal.seasonalWindow(new Date('2026-12-16T12:00:00Z'));
check(live.active && live.instance === 'stone-festival:2026', 'live window is Stone Festival 2026');
check(!preview.active, 'pre-festival window is preview only');

// Records worth >= 45 points (tier-2): 8 ladder rungs = 80.
const records = { ...m.EMPTY_BATTLE_PASS_RECORDS, arenaHighestCleared: 8 };
check(m.battlePassProgress(records).points === 80, 'points derived from records, never stored');

const empty = m.sanitizeBattlePass(null);
const first = m.claimBattlePassTier(empty, live, records, 'tier-1');
check(first.claimed && first.state.claimedBySeason['stone-festival:2026'].join() === 'tier-1',
  'earned free tier claims in a live season');
check(!m.claimBattlePassTier(first.state, live, records, 'tier-1').claimed,
  'second claim of the same tier refused');
check(m.claimBattlePassTier(empty, preview, records, 'tier-1').reason === 'season-not-live',
  'preview season cannot claim');
check(m.claimBattlePassTier(empty, live, m.EMPTY_BATTLE_PASS_RECORDS, 'tier-1').reason === 'not-earned',
  'unearned tier refused');
check(m.claimBattlePassTier(empty, live, records, 'preview-tier-1').reason === 'unknown-tier',
  'preview track has no claim path');
check(m.claimBattlePassTier(empty, live, records, 'dark-tier').reason === 'unknown-tier',
  'no Dark/Cipher tier exists to claim');

// Cross-tab merge: tab A claimed tier-1, stale tab B claims tier-2 from
// its empty copy; merging before B's claim keeps both plaques.
const tabB = m.claimBattlePassTier(
  m.mergeBattlePassStates(empty, first.state), live, records, 'tier-2');
check(tabB.claimed
  && tabB.state.claimedBySeason['stone-festival:2026'].join() === 'tier-1,tier-2',
  'merge keeps another tab\u2019s claim when this tab claims');
const merged = m.mergeBattlePassStates(first.state, tabB.state);
check(m.totalBattlePassClaims(merged) === 2, 'union merge is idempotent, no duplicates');
const forged = m.mergeBattlePassStates(merged, {
  claimedBySeason: { 'stone-festival:2026': ['preview-tier-1', 'tier-10', 'tier-10'] },
});
check(forged.claimedBySeason['stone-festival:2026'].join() === 'tier-1,tier-2,tier-10',
  'merge still sanitises preview/duplicate ids out');
check(m.effectiveClaimedTierIds(forged, live, records).join() === 'tier-1,tier-2',
  'forged unearned tier never displays as claimed');

// Storage round-trip + failure honesty at the pure layer.
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
check(m.saveBattlePass(tabB.state, storage) === true
  && m.totalBattlePassClaims(m.loadBattlePass(storage)) === 2,
  'claim record persists and reloads');
const broken = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
check(m.saveBattlePass(tabB.state, broken) === false,
  'storage failure reports false instead of pretending');

// Wiring: App merges the stored slot and surfaces session-only claims;
// the panel says so instead of a plain "claimed".
const app = src('src/App.tsx');
check(app.includes('mergeBattlePassStates(battlePass, loadBattlePass())'),
  'App claim/export paths merge the stored slot first');
check(app.includes("'claimed-session-only'") && app.includes('may not persist'),
  'App reports storage-unavailable claims honestly');
const panel = src('src/components/BattlePass.tsx');
check(panel.includes('claimed-session-only') && panel.includes('may not persist on this device'),
  'panel notice distinguishes session-only claims');
check(panel.includes('role="tablist"') && panel.includes('useFocusTrap'),
  'panel keeps tab keyboard nav + focus trap (touch/mouse/keys)');
check(src('public/sw.js').includes("const VERSION = 'v26'"), 'service worker cache bumped to v15 (unlock-banking commit)');

console.log(`battle-pass: ${n} checks passed`);

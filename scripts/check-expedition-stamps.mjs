#!/usr/bin/env node
// Expedition Stamp Card checks: shared eleven-stamp card with the 3D
// game's expedition-stamps.js, visit judging, forged-safe store.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-expedition-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/expeditionStamps.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

check(m.EXPEDITION_STAMP_COUNT === 11 && m.EXPEDITION_MAX_POINTS === 1300,
  'eleven stamps, 1300 max points');
const domains = [...new Set(m.EXPEDITION_STAMPS.map(s => s.domain).filter(Boolean))].sort();
check(JSON.stringify(domains) === JSON.stringify(['earth', 'fire', 'water', 'wind']),
  'four domains only; Dark is a region');
check(m.expeditionStamp('dark-tower').domain === null
  && m.expeditionStamp('cipher') === null, 'Dark domain null, Cipher no stamp');
const windTower = m.expeditionStamp('wind-tower');
check(windTower.x === 0 && windTower.z === -3700 && windTower.ringRadius === 3700,
  'locked Blueprint A tower coordinates');

// Cross-pollination pins: identical to the 3D game's featured stamps,
// asserted in 3d/test/expedition-stamps.test.js.
check(m.expeditionFeaturedStamp('2026-12-14').id === 'dark-settlement',
  'featured stamp 2026-12-14 matches the 3D game');
check(m.expeditionFeaturedStamp('2026-12-15').id === 'earth-settlement',
  'featured stamp 2026-12-15 matches the 3D game');
check(m.expeditionFeaturedStamp('14-12-2026') === null
  && m.expeditionFeaturedStamp('2026-13-01') === null, 'invalid dates rejected');

check(m.evaluateExpeditionVisit({ stampId: 'wind-tower', x: 0, z: -3700 }).points === 150,
  'visit at the tower stamps');
check(m.evaluateExpeditionVisit({ stampId: 'centre', x: 120, z: 0 }).distance === 120,
  'stamp range boundary inclusive');
check(m.evaluateExpeditionVisit({ stampId: 'centre', x: 121, z: 0 }) === null,
  'outside stamp range rejected');
check(m.evaluateExpeditionVisit({ stampId: 'wind-tower', x: 0, z: -2300 }) === null,
  'settlement position does not stamp its tower');
check(m.evaluateExpeditionVisit({ stampId: 'centre', x: NaN, z: 0 }) === null
  && m.evaluateExpeditionVisit(null) === null, 'implausible visits rejected');

const settlements = ['centre', 'wind-settlement', 'water-settlement',
  'earth-settlement', 'fire-settlement', 'dark-settlement'];
const ring = m.expeditionTier(settlements);
check(ring.label === 'RING WALKER' && ring.points === 550 && ring.percent === 55,
  'settlements tier matches the 3D game');
check(m.expeditionTier(m.EXPEDITION_STAMPS.map(s => s.id)).label === 'FULL CIRCUIT',
  'full card tier');
check(m.expeditionTier(['centre', 'centre', 'cipher']).count === 1,
  'unknown/duplicate ids never inflate the card');

const next = m.nearestUnstampedStamp({ x: 0, z: 0 }, ['centre']);
check(next.stampId === 'wind-settlement' && next.distance === 2300
  && next.bearingDeg === 0 && next.compass === 'N', 'nearest unstamped guidance');
check(m.nearestUnstampedStamp({ x: 0, z: 0 }, m.EXPEDITION_STAMPS.map(s => s.id)) === null,
  'full card has no next stamp');

let state = m.normalizeExpeditionState(null);
const first = m.recordExpeditionVisit(state, { stampId: 'centre', x: 10, z: -5 });
check(first.result.newStamp === true
  && first.result.notice.id === 'expedition-first-stamp', 'first stamp notice');
state = first.state;
const revisit = m.recordExpeditionVisit(state, { stampId: 'centre', x: 0, z: 0 });
check(revisit.result.newStamp === false && revisit.result.visits === 2
  && revisit.result.notice === null, 'revisit counts without re-stamping');
state = revisit.state;
check(m.recordExpeditionVisit(state, { stampId: 'fire-tower', x: 0, z: 0 }) === null,
  'forged visit records nothing');
let last = null;
for (const stamp of m.EXPEDITION_STAMPS) {
  if (stamp.id === 'centre') continue;
  const recorded = m.recordExpeditionVisit(state,
    { stampId: stamp.id, x: stamp.x, z: stamp.z });
  state = recorded.state; last = recorded.result;
}
check(last.complete === true && last.points === 1300
  && last.notice.id === 'expedition-full-circuit', 'full circuit notice');
const status = m.expeditionStatus(state);
check(status.count === 11 && status.totalVisits === 12
  && status.lastStampId === 'dark-tower', 'status totals');

const forged = m.normalizeExpeditionState({
  visits: { centre: 3, cipher: 99, 'wind-tower': -2, 'fire-tower': 1e9 },
  points: 99999, label: 'FULL CIRCUIT', lastStampId: 'cipher',
});
check(JSON.stringify(forged) === JSON.stringify(
  { visits: { centre: 3, 'fire-tower': 999 }, lastStampId: null }),
  'forged store normalises');
check(m.expeditionStatus(forged).points === 200, 'points re-derived, never stored');

const store = new Map();
const storage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
};
m.saveExpeditionStamps(storage, forged);
check(store.has(m.EXPEDITION_KEY)
  && JSON.stringify(m.expeditionStampedIds(m.loadExpeditionStamps(storage)))
    === JSON.stringify(['centre', 'fire-tower']), 'store round-trip');
store.set(m.EXPEDITION_KEY, '{not json');
check(m.expeditionStatus(m.loadExpeditionStamps(storage)).count === 0,
  'corrupt store loads empty');
check(m.expeditionStatus(m.loadExpeditionStamps(null)).count === 0,
  'missing storage loads empty');


// UI wiring: the stamp card panel exists, is display-only (never records
// visits or saves), and the Minigames hub renders it.
import { readFileSync } from 'node:fs';
const card = readFileSync('src/components/ExpeditionStampCard.tsx', 'utf8');
check(card.includes('expeditionStatus') && card.includes('EXPEDITION_STAMPS')
  && card.includes('role="progressbar"'), 'stamp card panel renders status + progress');
check(!card.includes('recordExpeditionVisit(') && !card.includes('saveExpeditionStamps('),
  'stamp card panel is display-only (host records visits)');
check(!card.includes("'cipher'") && !card.includes('cipher-'),
  'no Cipher stamp/domain in panel');
const hub = readFileSync('src/components/MinigamesHub.tsx', 'utf8');
check(hub.includes("from './ExpeditionStampCard'") && hub.includes('<ExpeditionStampCard />'),
  'minigames hub renders the stamp card');

console.log(`\n${n} checks passed`);

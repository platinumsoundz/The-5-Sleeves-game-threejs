#!/usr/bin/env node
// Spoke Relief Caravans checks: identical schedule/positions/scoring
// to the 3D game (pinned in 3d/test/spoke-caravans.test.js).
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-caravans-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/spokeCaravans.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
check(JSON.stringify(m.caravanSchedule(7).map((r) => [r.spoke, r.departureHour, r.crates])) ===
  JSON.stringify([['wind',8,8],['water',8,8],['earth',12,10],['fire',12,8],['dark',8,8]]),
  'day 7 schedule matches the 3D game exactly');
check(JSON.stringify(m.CARAVAN_ROUTES.map((r) => r.domain)) === JSON.stringify(['wind','water','earth','fire',null]),
  'four domains; Dark route domain null');
check(m.caravanRoute('cipher') === null && !JSON.stringify(m.CARAVAN_ROUTES).toLowerCase().includes('cipher'), 'no Cipher route');
const mid = m.caravanAt(7, 'water', 12);
check(mid.state === 'en-route' && mid.progress === 0.8 && mid.position.x === 1750 && mid.position.z === -569, 'road position pinned');
check(m.caravanAt(7, 'water', 12, { water: 3 }).state === 'held', 'hazard severity 3 holds at Centre');
check(m.caravanSchedule(7, { wind: 2 })[0].status === 'escort-welcome', 'severity 2 welcomes escort');
const ok = m.evaluateCaravanAid({ dayIndex: 7, spoke: 'wind', cratesDelivered: 8, cratesIntact: 8, minutesLate: 0 });
check(ok.score === 400 && ok.grade === 'A' && /display only/.test(ok.reward), 'aid scoring + display-only title');
check(m.evaluateCaravanAid({ dayIndex: 7, spoke: 'wind', cratesDelivered: 9, cratesIntact: 9, minutesLate: 0 }) === null, 'over-claim rejected');
check(m.evaluateCaravanAid({ dayIndex: 7, spoke: 'wind', cratesDelivered: 8, cratesIntact: 8, minutesLate: 0, score: 600 }) === null, 'forged score rejected');
const payload = { dayIndex: 7, spoke: 'dark', cratesDelivered: 8, cratesIntact: 6, minutesLate: 30 };
const first = m.recordCaravanAid(null, payload);
check(first.result.score === 325 && first.state.deliveries === 1, 'ledger records delivery');
check(m.recordCaravanAid(first.state, payload) === null, 'same spoke/day repeat rejected');
check(m.normalizeCaravanLedger({ bestBySpoke: { cipher: 600, wind: 9999 } }).bestScore === 0, 'corrupt ledger sanitised');
console.log(`spoke-caravans: ${n}/${n} checks passed`);

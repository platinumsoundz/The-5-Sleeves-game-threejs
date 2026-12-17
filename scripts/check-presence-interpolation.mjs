#!/usr/bin/env node
// Slice G: presence interpolation / delta / interest-cell checks.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-presence-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${process.cwd()}/src/game/presenceInterpolation.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true,
  platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`);
  console.log(`ok ${++n} - ${msg}`); };
const buf = new m.PresenceBuffer(4);
check(buf.sample(0) === null, 'empty buffer samples null');
check(buf.push({ at: 1000, x: 0, y: 0, z: 0, heading: 0 }), 'first snapshot accepted');
check(!buf.push({ at: 1000, x: 9, y: 0, z: 0, heading: 0 }), 'duplicate timestamp rejected');
check(!buf.push({ at: 900, x: 9, y: 0, z: 0, heading: 0 }), 'out-of-order rejected');
check(!buf.push({ at: 1100, x: NaN, y: 0, z: 0, heading: 0 }), 'NaN rejected');
check(!buf.push({ at: 1100, x: 99999, y: 0, z: 0, heading: 0 }), 'out-of-world rejected');
buf.push({ at: 1100, x: 10, y: 2, z: -4, heading: Math.PI - 0.1 });
buf.push({ at: 1200, x: 20, y: 2, z: -8, heading: -Math.PI + 0.1 });
const mid = buf.sample(1150, 0);
check(mid.x === 15 && mid.z === -6, 'interpolates between snapshots');
check(Math.abs(Math.abs(mid.heading) - Math.PI) < 0.01,
  'heading takes shortest arc across +/-pi');
const delayed = buf.sample(1250, 100);
check(delayed.x === 15, 'render delay samples in the past');
const extra = buf.sample(100000, 0, 150);
check(extra.at === 1350 && extra.x <= 35, 'extrapolation is capped, peer freezes');
for (let i = 0; i < 10; i++) buf.push({ at: 1300 + i * 100, x: i, y: 0, z: 0, heading: 0 });
check(buf.size === 4, 'buffer stays bounded');
const a = { at: 1, x: 0, y: 0, z: 0, heading: 0 };
check(m.presenceDelta(a, { ...a, at: 2 }) === null, 'unchanged presence sends no delta');
const d = m.presenceDelta(a, { at: 2, x: 5, y: 0, z: 0, heading: 0 });
check(d.x === 5 && !('y' in d) && !('z' in d), 'delta carries only changed fields');
check(m.applyPresenceDelta(a, d).x === 5, 'delta applies onto previous snapshot');
check(m.presenceDelta(null, a).x === 0, 'first snapshot is a full delta');
const cells = m.interestCells(0, 0, 128, 1);
check(cells.length === 9 && cells.includes('0,0') && cells.includes('-1,1'),
  'interest cells are the bounded 3x3 neighbourhood');
check(m.interestCells(0, 0, 128, 99).length === 49, 'interest radius is capped');
check(m.interestCells(NaN, 0).length === 0, 'invalid position has no interest cells');
check(m.sameInterestCell(1, 1, 100, 100) && !m.sameInterestCell(1, 1, 500, 1),
  'same-cell test works');
console.log(`presence-interpolation: ${n}/${n} checks passed`);

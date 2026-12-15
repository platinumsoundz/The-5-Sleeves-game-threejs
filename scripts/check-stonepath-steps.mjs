#!/usr/bin/env node
// Basalt Breaker Trials checks: shared seeded path with the 3D game's
// Stonepath Steps, crack judging, forged-safe evaluation and store.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-stonepath-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/stonepathSteps.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

// Cross-pollination pin: identical to the 3D game's stonepathPlan(42),
// asserted in 3d/test/stonepath-steps.test.js.
check(JSON.stringify(m.stonepathPlan(42)) === JSON.stringify(
  [1, 2, 3, 1, 2, 1, 2, 3, 0, 3, 0, 1],
), 'seed 42 path matches the 3D game exactly');
for (const seed of [0, 1, 0xffffffff]) {
  const plan = m.stonepathPlan(seed);
  let ok = plan.length === 12;
  for (let i = 0; i < plan.length; i++) {
    ok = ok && plan[i] >= 0 && plan[i] < 4 && (i === 0 || plan[i] !== plan[i - 1]);
  }
  check(ok, `seed ${seed}: twelve steps, no repeat in a row`);
}
check(m.stonepathPlan(-1) === null && m.stonepathPlan(2.5) === null, 'invalid seeds rejected');
check(m.stonepathGrade(850).grade === 'S' && m.stonepathGrade(700).grade === 'A'
  && m.stonepathGrade(500).grade === 'B' && m.stonepathGrade(0).grade === 'C', 'grade bands');

const session = m.createStonepathSession(42);
const plan42 = m.stonepathPlan(42);
check(JSON.stringify(session.previewSteps()) === JSON.stringify([...plan42.slice(0, 3)]),
  'first crossing previews three stones');
check(session.step((plan42[0] + 1) % 4).hit === false && session.stepIndex === 0,
  'crack retries the same step');
check(session.step(9) === null, 'off-path stone rejected');
let crossings = 0;
for (const stone of plan42) { if (session.step(stone).crossingComplete) crossings += 1; }
check(session.complete && session.score === 875 && crossings === 3,
  `session completes at 875 (${session.score})`);
check(m.evaluateStonepathSession(session.payload()).score === 875, 'payload re-evaluates');
check(m.evaluateStonepathSession({ seed: 7, presses: [...m.stonepathPlan(7)] }).score === 900,
  'flawless session 900');
check(m.evaluateStonepathSession({ seed: 7, presses: [...m.stonepathPlan(7)], score: 1 }) === null,
  'forged score rejected');
check(m.evaluateStonepathSession({ seed: 7, presses: m.stonepathPlan(7).slice(0, 11) }) === null,
  'unfinished path rejected');
check(m.evaluateStonepathSession({ seed: 7, presses: [...m.stonepathPlan(7), 0] }) === null,
  'padding after completion rejected');

const empty = m.normalizeStonepathState(null);
const recorded = m.recordStonepathSession(empty, { seed: 3, presses: [...m.stonepathPlan(3)] });
check(recorded.result.personalBest && recorded.state.bestScore === 900
  && recorded.state.flawlessSessions === 1, 'first session records best');
check(m.recordStonepathSession(empty, { seed: 3, presses: [1] }) === null, 'forged record rejected');
check(m.normalizeStonepathState({ sessions: 0, bestScore: 900 }).bestScore === null,
  'no sessions, no best');
const capped = m.normalizeStonepathState({
  sessions: 1, bestScore: 99999, flawlessSessions: 99,
  lastSession: { score: 99999, cracks: 99, label: 'HACKED' },
});
check(capped.bestScore === 900 && capped.flawlessSessions === 1
  && capped.lastSession.label === 'STONEPATH KEEPER', 'caps + re-derived label');
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
m.saveStonepath(storage, recorded.state);
check(store.has(m.STONEPATH_KEY) && m.loadStonepath(storage).bestScore === 900,
  'shared-key storage round-trip');
check(m.loadStonepath({ getItem: () => '{oops' }).sessions === 0, 'corrupt store safe');
console.log(`\n${n}/${n} stonepath steps checks passed`);

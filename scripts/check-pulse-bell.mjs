#!/usr/bin/env node
// Pylon Pulse Rhythm checks: shared seeded plan with the 3D game's
// Ember Bell, judging windows, forged-safe evaluation and store.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-pulse-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/pulseBell.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

// Cross-pollination pin: identical to the 3D game's pulsePlan(42),
// asserted in 3d/test/pulse-bell.test.js.
check(JSON.stringify(m.pulsePlan(42)) === JSON.stringify(
  [1051, 2144, 3269, 4193, 5261, 6501, 7787, 8826],
), 'seed 42 plan matches the 3D game exactly');
for (const seed of [0, 1, 0xffffffff]) {
  const plan = m.pulsePlan(seed);
  let prev = 0; let ok = plan.length === 8;
  for (const at of plan) {
    ok = ok && at - prev >= m.PULSE_MIN_INTERVAL_MS && at - prev <= m.PULSE_MAX_INTERVAL_MS;
    prev = at;
  }
  check(ok, `seed ${seed}: eight readable intervals`);
}
check(m.pulsePlan(-1) === null && m.pulsePlan(2.5) === null, 'invalid seeds rejected');
check(m.judgePulse(0).tier === 'perfect' && m.judgePulse(-60).points === 100, 'perfect window');
check(m.judgePulse(61).tier === 'good' && m.judgePulse(-140).points === 70, 'good window');
check(m.judgePulse(260).tier === 'ok' && m.judgePulse(261).tier === 'miss', 'ok/miss boundary');
check(m.pulseGrade(720).grade === 'S' && m.pulseGrade(560).grade === 'A'
  && m.pulseGrade(380).grade === 'B' && m.pulseGrade(0).grade === 'C', 'grade bands');

const session = m.createPulseSession(42);
const plan42 = m.pulsePlan(42);
check(session.strike(plan42[0] + 30).tier === 'perfect', 'first strike perfect');
check(session.strike(plan42[0] + 100) === null, 'too-fast strike rejected');
for (let i = 1; i < 8; i++) session.strike(plan42[i] - 100);
check(session.complete && session.score === 590, `session completes at 590 (${session.score})`);
check(m.evaluatePulseSession(session.payload()).score === 590, 'payload re-evaluates');
check(m.evaluatePulseSession({ seed: 7, strikeTimesMs: [...m.pulsePlan(7)] }).score === 800,
  'perfect session 800');
check(m.evaluatePulseSession({ seed: 7, strikeTimesMs: [...m.pulsePlan(7)], score: 1 }) === null,
  'forged score rejected');
check(m.evaluatePulseSession({ seed: 7, strikeTimesMs: m.pulsePlan(7).slice(0, 7) }) === null,
  'short payload rejected');
check(m.evaluatePulseSession({ seed: 7, strikeTimesMs: [...m.pulsePlan(7)].reverse() }) === null,
  'non-increasing rejected');
const bunched = m.pulsePlan(7).map((at, i) => (i === 1 ? m.pulsePlan(7)[0] + 100 : at));
check(m.evaluatePulseSession({ seed: 7, strikeTimesMs: bunched }) === null, 'impossibly fast rejected');

const empty = m.normalizePulseBellState(null);
const recorded = m.recordPulseSession(empty, { seed: 3, strikeTimesMs: [...m.pulsePlan(3)] });
check(recorded.result.personalBest && recorded.state.bestScore === 800, 'first session records best');
check(m.recordPulseSession(empty, { seed: 3, strikeTimesMs: [1] }) === null, 'forged record rejected');
check(m.normalizePulseBellState({ sessions: 0, bestScore: 800 }).bestScore === null,
  'no sessions, no best');
const capped = m.normalizePulseBellState({
  sessions: 1, bestScore: 99999, bestPerfects: 99, totalPerfects: 99,
  lastSession: { score: 99999, perfects: 99, label: 'HACKED' },
});
check(capped.bestScore === 800 && capped.bestPerfects === 8
  && capped.lastSession.label === 'BELL KEEPER', 'caps + re-derived label');
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
m.savePulseBell(storage, recorded.state);
check(store.has(m.PULSE_BELL_KEY) && m.loadPulseBell(storage).bestScore === 800,
  'shared-key storage round-trip');
check(m.loadPulseBell({ getItem: () => '{oops' }).sessions === 0, 'corrupt store safe');
console.log(`\n${n}/${n} pulse bell checks passed`);

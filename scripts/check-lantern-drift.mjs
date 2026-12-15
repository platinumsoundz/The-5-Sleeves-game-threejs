#!/usr/bin/env node
// Lantern Drift Pairs checks: shared seeded deck with the 3D game,
// scoring, forged-safe evaluation and record store.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-lantern-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/lanternDrift.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

// Cross-pollination pin: identical to the 3D game's lanternDeck(42),
// asserted in 3d/test/lantern-drift.test.js.
check(JSON.stringify(m.lanternDeck(42)) === JSON.stringify([
  'stone-lantern', 'ember-lantern', 'bloom-lantern', 'gale-lantern',
  'tide-lantern', 'tide-lantern', 'mist-lantern', 'ember-lantern',
  'stone-lantern', 'gale-lantern', 'bloom-lantern', 'mist-lantern',
]), 'seed 42 deck matches the 3D game exactly');
for (const seed of [0, 1, 0xffffffff]) {
  const deck = m.lanternDeck(seed);
  check(deck.length === 12 && m.LANTERN_PAIRS.every((p) => deck.filter((id) => id === p.id).length === 2),
    `seed ${seed}: six pairs twice each`);
}
check(m.lanternDeck(-1) === null && m.lanternDeck(1.5) === null, 'invalid seeds rejected');
const catalogue = JSON.stringify(m.LANTERN_PAIRS).toLowerCase();
check(!catalogue.includes('cipher') && !catalogue.includes('dark'), 'no Cipher/Dark lantern');
check(m.lanternScore(6, 0) === 600 && m.lanternScore(6, 4) === 540 && m.lanternScore(0, 99) === 0,
  'scoring: 100/match, -15/mismatch, floor 0');
check(m.lanternGrade(540).grade === 'S' && m.lanternGrade(450).grade === 'A'
  && m.lanternGrade(330).grade === 'B' && m.lanternGrade(0).grade === 'C', 'grade bands');

const perfectFlips = (seed) => {
  const byPair = new Map();
  m.lanternDeck(seed).forEach((id, i) => {
    if (!byPair.has(id)) byPair.set(id, []);
    byPair.get(id).push(i);
  });
  return [...byPair.values()].flat();
};
const session = m.createLanternSession(42);
const deck42 = m.lanternDeck(42);
check(session.flip(0).state === 'first' && session.flip(0) === null, 'first flip; same card rejected');
check(session.flip(1).state === 'mismatch' && session.mismatches === 1, 'mismatch counts');
check(session.snapshot().cards[0].state === 'face-up', 'mismatch stays visible until next flip');
check(session.snapshot().cards[2].pairId === null, 'face-down cards hide their pair');
for (const i of perfectFlips(42)) session.flip(i);
check(session.complete && session.score === 585, `board completes at 585 (${session.score})`);
check(m.evaluateLanternSession(session.payload()).score === 585, 'payload re-evaluates');
check(m.evaluateLanternSession({ seed: 7, flips: perfectFlips(7) }).score === 600, 'perfect board 600');
check(m.evaluateLanternSession({ seed: 7, flips: perfectFlips(7), score: 1 }) === null, 'forged score rejected');
check(m.evaluateLanternSession({ seed: 7, flips: perfectFlips(7).slice(0, 10) }) === null, 'unfinished rejected');
check(m.evaluateLanternSession({ seed: 7, flips: [...perfectFlips(7), 0, 1] }) === null, 'padding rejected');
check(m.evaluateLanternSession({ seed: 7, flips: [0, 0, ...perfectFlips(7).slice(2)] }) === null, 'same-card rejected');
check(deck42.length === 12, 'deck sanity');

const empty = m.normalizeLanternDriftState(null);
const recorded = m.recordLanternSession(empty, { seed: 3, flips: perfectFlips(3) });
check(recorded.result.personalBest && recorded.state.bestScore === 600, 'first board records best');
check(m.recordLanternSession(empty, { seed: 3, flips: [0, 1] }) === null, 'forged record rejected');
const forged = m.normalizeLanternDriftState({ sessions: 0, bestScore: 600, fewestMismatches: 0 });
check(forged.bestScore === null, 'no sessions, no best');
const capped = m.normalizeLanternDriftState({
  sessions: 2, bestScore: 99999, fewestMismatches: -5,
  lastSession: { score: 99999, mismatches: 0, label: 'HACKED' },
});
check(capped.bestScore === 600 && capped.lastSession.label === 'LANTERN KEEPER', 'caps + re-derived label');
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
m.saveLanternDrift(storage, recorded.state);
check(store.has(m.LANTERN_DRIFT_KEY) && m.loadLanternDrift(storage).bestScore === 600,
  'shared-key storage round-trip');
check(m.loadLanternDrift({ getItem: () => '{oops' }).sessions === 0, 'corrupt store safe');
console.log(`\n${n}/${n} lantern drift checks passed`);

#!/usr/bin/env node
// Course Trials checks: shared seeded courses/hands with the 3D game,
// scoring, forged-safe evaluation and record store.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-trials-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/courseTrials.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

// Cross-pollination pins: identical to the 3D game, asserted in
// 3d/test/course-trials.test.js.
check(JSON.stringify(m.parkourCourse(42).map((row) => row.obstacleId)) === JSON.stringify([
  'awning-gap', 'chimney-hop', 'awning-gap', 'long-wall', 'high-ledge',
  'scaffold-climb', 'chimney-hop', 'scaffold-climb', 'chimney-hop', 'long-wall',
]), 'seed 42 parkour course matches the 3D game exactly');
const deal42 = m.cardsDeal(42, false);
check(JSON.stringify(deal42.playerHand.map((c) => c.id))
    === JSON.stringify(['water-3', 'wind-1', 'wind-6', 'water-2', 'fire-7'])
  && JSON.stringify(deal42.houseHand.map((c) => c.id))
    === JSON.stringify(['water-4', 'earth-7', 'fire-1', 'earth-6', 'water-1']),
  'seed 42 card deal matches the 3D game exactly');
check(JSON.stringify(Array.from({ length: 8 }, (_, i) => m.stackPlan(42, i).center))
  === JSON.stringify([0.6742, 0.3881, 0.2951, 0.2038, 0.7291, 0.695, 0.4989, 0.2172]),
  'seed 42 stack targets match the 3D game exactly');

// Canon: Blueprint A rings, Dark a region (not a domain/suit/trump),
// Cipher only after the first tower.
check(m.TRIAL_DISC_DIAMETER === 9200 && m.TRIAL_SETTLEMENT_RING_RADIUS === 2300
  && m.TRIAL_TOWER_RING_RADIUS === 3700, 'Blueprint A geometry held');
const dark = m.TRIAL_REGIONS.find((row) => row.id === 'dark');
check(dark.domain === null && dark.isDomain === false
  && !m.TRIAL_REGIONS.some((row) => row.id === 'cipher'), 'Dark is a region, Cipher is not a place/domain');
check(JSON.stringify([...m.CARD_TRUMPS]) === JSON.stringify(['wind', 'water', 'earth', 'fire', null]),
  'trump rotates the four domains, fifth trick Dark region with no trump');
check(!deal42.playerHand.some((c) => c.cipher), 'no Cipher Echo before the first tower');
check(m.cardsDeal(42, true).playerHand.some((c) => c.id === m.CIPHER_ECHO_ID),
  'Cipher Echo dealt only after the first tower');
check(m.evaluateCardsSession({
  seed: 42, firstTowerLinked: false,
  plays: [m.CIPHER_ECHO_ID, 'water-3', 'wind-6', 'water-2', 'fire-7'],
}) === null, 'claiming Cipher Echo without the flag records nothing');

// Parkour flow scoring.
const idealFor = (id) => m.PARKOUR_OBSTACLES.find((row) => row.id === id).ideal;
const parkour = m.createParkourSession(42);
while (!parkour.complete) parkour.choose(idealFor(parkour.current().obstacleId));
check(parkour.score === m.PARKOUR_MAX_SCORE
  && m.evaluateParkourSession(parkour.payload()).score === m.PARKOUR_MAX_SCORE,
  'perfect parkour run scores the max and re-evaluates');
check(m.evaluateParkourSession({ ...parkour.payload(), score: 9999 }) === null, 'forged parkour score rejected');

// Obby: exactly one true platform, readable from the clues.
let unique = true;
for (let seed = 0; seed < 500 && unique; seed++) {
  for (const stage of m.obbyCourse(seed)) {
    const excluded = stage.clues[0].match(/not (\w+)/)[1];
    const parity = stage.clues[1].includes('even') ? 0 : 1;
    if (stage.platforms.filter((p) => p.material !== excluded && p.runes % 2 === parity).length !== 1) unique = false;
  }
}
check(unique, '500 seeds: every obby stage has exactly one true platform');
const safeIndex = (stage) => {
  const excluded = stage.clues[0].match(/not (\w+)/)[1];
  const parity = stage.clues[1].includes('even') ? 0 : 1;
  return stage.platforms.findIndex((p) => p.material !== excluded && p.runes % 2 === parity);
};
const obby = m.createObbySession(42);
while (!obby.complete) obby.choose(safeIndex(obby.current()));
check(obby.score === 600 && m.evaluateObbySession(obby.payload()).cleared === m.OBBY_STAGES,
  'clean obby run clears all stages at 600');
check(m.evaluateObbySession({ seed: 42, choices: [0] }) === null, 'unfinished obby rejected');

// Cards trick rules.
const card = (suit, rank) => ({ id: `${suit}-${rank}`, suit, suitLabel: suit, rank, glyph: '', cipher: false });
check(m.judgeSigilTrick(card('water', 4), card('water', 6), 'wind').won === true, 'follow suit higher wins');
check(m.judgeSigilTrick(card('water', 4), card('fire', 7), 'wind').won === false, 'off-suit non-trump never wins');
check(m.judgeSigilTrick(card('fire', 7), card('earth', 7), null).won === false, 'Dark-region trick has no trump');
const cards = m.createCardsSession(42);
while (!cards.complete) cards.play(cards.hand()[0].id);
check(m.evaluateCardsSession(cards.payload()).score === cards.score, 'card session re-evaluates');

// Stack timing validation.
const stack = m.createStackSession(42);
while (!stack.complete) stack.drop(stack.plan().center, 900);
check(stack.score === m.STACK_MAX_SCORE
  && m.evaluateStackSession(stack.payload()).hearts === m.STACK_BLOCKS,
  'perfect stack scores the max');
check(m.createStackSession(42).drop(0.5, 10) === null, 'drop too soon to read the gauge rejected');

// Forged-safe store.
const forged = m.normalizeCourseTrialsState({
  parkour: { sessions: 0, bestScore: 99999, lastScore: 99999 },
  obby: { sessions: 2, bestScore: 99999, lastScore: -5 },
});
check(forged.parkour.bestScore === null && forged.obby.bestScore === 600
  && forged.obby.lastScore === null, 'hand-edited store invents no record');
const recorded = m.recordCourseTrial(m.normalizeCourseTrialsState(null), 'parkour', parkour.payload());
check(recorded.result.personalBest === true && recorded.state.parkour.sessions === 1
  && recorded.state.parkour.bestScore === m.PARKOUR_MAX_SCORE, 'record banks a recomputed session');
check(m.recordCourseTrial(recorded.state, 'parkour', { seed: 42, choices: ['vault'] }) === null,
  'forged payload records nothing');

console.log(`\nAll ${n} course-trials checks passed.`);

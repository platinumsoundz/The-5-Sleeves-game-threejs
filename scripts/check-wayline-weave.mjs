#!/usr/bin/env node
// Wayline Weave checks: shared seeded board with the 3D game,
// scoring, forged-safe evaluation and record store.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-wayline-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/waylineWeave.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

// Cross-pollination pin: identical to the 3D game's waylineBoard(42),
// asserted in 3d/test/wayline-weave.test.js.
const board42 = m.waylineBoard(42);
check(JSON.stringify(board42.waymarks) === JSON.stringify([1, 12, 13])
  && JSON.stringify(board42.blockers) === JSON.stringify([5, 14, 17, 19])
  && board42.optimalSteps === 11, 'seed 42 board matches the 3D game exactly');
let solvable = true;
for (let seed = 0; seed < 500; seed++) {
  const board = m.waylineBoard(seed);
  if (board.waymarks.length !== 3 || board.blockers.length !== 4
    || board.optimalSteps < 9 || board.optimalSteps > m.WAYLINE_ROUTE_BUDGET) solvable = false;
}
check(solvable, '500 seeds: 3 waymarks, 4 seams, detour within budget');
check(m.waylineBoard(-1) === null && m.waylineBoard(1.5) === null, 'invalid seeds rejected');
check(m.waylineScore(11, 11) === 600 && m.waylineScore(15, 11) === 500
  && m.waylineScore(40, 9) === 50, 'scoring: -25/extra step, floor 50');
check(m.waylineGrade(575).grade === 'S' && m.waylineGrade(475).grade === 'A'
  && m.waylineGrade(325).grade === 'B' && m.waylineGrade(50).grade === 'C', 'grade bands');

// Shortest true route, recomputed independently of the module.
const optimalMoves = (seed) => {
  const board = m.waylineBoard(seed);
  const neighbours = (i) => {
    const col = i % 5; const row = Math.floor(i / 5); const out = [];
    if (col > 0) out.push(i - 1);
    if (col < 4) out.push(i + 1);
    if (row > 0) out.push(i - 5);
    if (row < 3) out.push(i + 5);
    return out;
  };
  const prev = new Map([[board.start * 8, null]]);
  let frontier = [{ cell: board.start, mask: 0 }];
  while (frontier.length) {
    const next = [];
    for (const state of frontier) {
      if (state.cell === board.gate && state.mask === 7) {
        const moves = [];
        let key = state.cell * 8 + state.mask;
        while (prev.get(key) !== null) { moves.unshift(Math.floor(key / 8)); key = prev.get(key); }
        return moves;
      }
      for (const near of neighbours(state.cell)) {
        if (board.blockers.includes(near)) continue;
        const mask = state.mask
          | (board.waymarks.includes(near) ? 1 << board.waymarks.indexOf(near) : 0);
        const key = near * 8 + mask;
        if (prev.has(key)) continue;
        prev.set(key, state.cell * 8 + state.mask);
        next.push({ cell: near, mask });
      }
    }
    frontier = next;
  }
  return null;
};

const session = m.createWaylineSession(42);
check(session.move(4) === null && session.move(14) === null, 'teleport and ash seam rejected');
check(session.snapshot().cells[16].reachable === true
  && session.snapshot().cells[14].kind === 'seam', 'snapshot marks reachable stones and seams');
for (const move of optimalMoves(42)) session.move(move);
check(session.complete && session.steps === 11 && session.score === 600,
  `optimal weave completes at 600 (${session.score})`);
check(m.evaluateWaylineSession(session.payload()).score === 600, 'payload re-evaluates');
const early = m.createWaylineSession(42);
for (const move of [16, 11, 6, 1, 2, 3, 4]) early.move(move);
check(early.complete === false && early.payload() === null, 'gate before waymarks does not finish');
const moves7 = optimalMoves(7);
check(m.evaluateWaylineSession({ seed: 7, moves: moves7 }).score === 600, 'perfect weave 600');
check(m.evaluateWaylineSession({ seed: 7, moves: moves7, score: 1 }) === null, 'forged score rejected');
check(m.evaluateWaylineSession({ seed: 7, moves: moves7.slice(0, -1) }) === null, 'unfinished rejected');
check(m.evaluateWaylineSession({ seed: 7, moves: [...moves7, 3] }) === null, 'padding rejected');
check(m.evaluateWaylineSession({ seed: 7, moves: [4, ...moves7.slice(1)] }) === null, 'teleport rejected');

const empty = m.normalizeWaylineWeaveState(null);
const recorded = m.recordWaylineSession(empty, { seed: 3, moves: optimalMoves(3) });
check(recorded.result.personalBest && recorded.state.bestScore === 600, 'first weave records best');
check(m.recordWaylineSession(empty, { seed: 3, moves: [16] }) === null, 'forged record rejected');
const forged = m.normalizeWaylineWeaveState({ sessions: 0, bestScore: 600, fewestSteps: 9 });
check(forged.bestScore === null, 'no sessions, no best');
const capped = m.normalizeWaylineWeaveState({
  sessions: 2, bestScore: 99999, fewestSteps: 1,
  lastSession: { score: 99999, steps: 1, optimalSteps: 1, label: 'HACKED' },
});
check(capped.bestScore === 600 && capped.fewestSteps === null
  && capped.lastSession.label === 'WAYLINE KEEPER', 'caps + re-derived label');
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
m.saveWaylineWeave(storage, recorded.state);
check(store.has(m.WAYLINE_WEAVE_KEY) && m.loadWaylineWeave(storage).bestScore === 600,
  'shared-key storage round-trip');
check(m.loadWaylineWeave({ getItem: () => '{oops' }).sessions === 0, 'corrupt store safe');
console.log(`\n${n}/${n} wayline weave checks passed`);

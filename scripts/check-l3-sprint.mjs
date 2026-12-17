#!/usr/bin/env node
// L3 sprint (platinum 2026-12-17): click left stick toggles sprint,
// stopping clears it, hold L3 / LT / Shift paths unchanged.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-l3-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/inputManager.ts';\n`
  + `export * from '${root}/src/game/bindings.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
check(m.nextSprintLatch(false, true, true) === true, 'L3 click while moving latches sprint on');
check(m.nextSprintLatch(true, false, true) === true, 'latch holds without holding L3');
check(m.nextSprintLatch(true, true, true) === false, 'second L3 click toggles sprint off');
check(m.nextSprintLatch(true, false, false) === false, 'stopping clears the latch');
check(m.DEFAULT_GAMEPAD.sprint.includes(10), 'default gamepad sprint binding is L3 (button 10)');
const src = readFileSync(join(root, 'src/game/inputManager.ts'), 'utf8');
check(/sprintLatched/.test(src) && /buttonDown\(gp, 6/.test(src), 'poller wires latch + LT hold');
const cards = readFileSync(join(root, 'src/game/onboardingCards.ts'), 'utf8');
check(/click it \(L3\) to toggle sprint/.test(cards), 'onboarding teaches L3 toggle sprint');
console.log(`L3 sprint: ${n}/${n} PASS`);

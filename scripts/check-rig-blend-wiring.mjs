// Rig animation blend wiring checks (round 26 slice B): the blend helper
// from graphicsReferencePatterns.ts is consumed by animateCharacterRig, so
// local player / NPC / fighter state transitions crossfade instead of
// snapping. Headless THREE only; test-checked, not playtested.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
let n = 0;
const check = (ok, label) => {
  n += 1;
  if (!ok) { console.error(`FAIL ${label}`); process.exit(1); }
  console.log(`ok ${label}`);
};

// Source wiring: a module with no caller is unwired.
const builder = read('src/game/characterBuilder.ts');
check(builder.includes("from './graphicsReferencePatterns'"), 'characterBuilder imports blend helper');
check(builder.includes('advanceInto') && builder.includes('locomotionWeightsInto'),
  'animate path consumes allocation-free blend API');
check(read('src/game/FiveSleevesEngine.ts').includes('reducedMotion: this.atmosphereReducedMotion'),
  'engine passes reduced-motion into player rig blend');

const dir = mkdtempSync(join(tmpdir(), 'sleeves-rig-blend-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/characterBuilder.ts';\n`
  + `export * as gfx from '${root}/src/game/graphicsReferencePatterns.ts';\n`
  + `export * as THREE from '${root}/node_modules/three/build/three.module.js';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true,
  platform: 'node', format: 'esm', outfile, logLevel: 'silent',
  absWorkingDir: root });
const m = await import(pathToFileURL(outfile).href);

const base = {
  speed: 0, isGrounded: true, isWallRunning: false, wallSide: 0,
  attackTimer: 0, castTimer: 0, isBlocking: false, hitFlashTimer: 0, elapsed: 0,
};
const run = (rig, anim, frames, dt = 1 / 60) => {
  for (let i = 0; i < frames; i += 1) {
    m.animateCharacterRig(rig, { ...anim, elapsed: anim.elapsed + i * dt }, dt);
  }
};
const sum = (w) => Object.values(w).reduce((a, b) => a + b, 0);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// State derivation priority.
const locoIdle = m.gfx.locomotionWeights(0);
check(m.deriveRigBlendState({ ...base, hitFlashTimer: 0.1, attackTimer: 0.2 }, locoIdle) === 'hurt',
  'hurt outranks attack');
check(m.deriveRigBlendState({ ...base, attackTimer: 0.2, castTimer: 0.2 }, locoIdle) === 'attack',
  'attack outranks cast');
check(m.deriveRigBlendState({ ...base, isBlocking: true, isSliding: true }, locoIdle) === 'block',
  'block outranks slide');
check(m.deriveRigBlendState({ ...base, isVaulting: true }, locoIdle) === 'slide',
  'vault rides slide fade');
check(m.deriveRigBlendState({ ...base, isGrounded: false }, locoIdle) === 'glide',
  'airborne rides glide fade');
check(m.deriveRigBlendState(base, m.gfx.locomotionWeights(8)) === 'run', 'fast speed derives run');
check(m.deriveRigBlendState(base, m.gfx.locomotionWeights(3)) === 'walk', 'mid speed derives walk');

// Allocation-free API identity.
const out = m.gfx.createBlendWeights();
check(m.gfx.locomotionWeightsInto(3, out) === out, 'locomotionWeightsInto writes in place');
const blend = m.gfx.createAnimationBlend('idle');
blend.request('run', 0.2);
check(blend.advanceInto(0.05, out) === out && near(sum(out), 1), 'advanceInto writes in place, sums to 1');
// Per-frame re-request must not restart the fade.
const before = out.run;
blend.request('run', 0.2);
blend.advanceInto(0.05, out);
check(out.run > before, 're-requesting active state does not restart fade');
// Stride-frequency blend point: no walk/run pop at the old 6.2 threshold.
const at52 = m.gfx.locomotionWeights(5.2);
check(at52.walk > 0.2 && at52.run > 0.2, 'walk/run weights split mid-band (no 6.2 threshold pop)');

// Procedural rig: idle -> attack crossfades instead of snapping.
const rig = m.createAjayeRig('wind');
run(rig, base, 60);
check(m.rigBlendSnapshot(rig).active === 'idle', 'settled rig is idle');
run(rig, { ...base, attackTimer: 0.3, comboStep: 1, comboStyle: 'unarmed' }, 1);
const midArm = rig.leftArm.rotation.x;
check(midArm < -0.05 && midArm > -1.6, `attack pose crossfades (arm ${midArm.toFixed(3)}, target -1.68)`);
check(m.rigBlendSnapshot(rig).active === 'attack', 'active state is attack');
check(near(sum(m.rigBlendSnapshot(rig).weights), 1), 'rig weights sum to 1 mid-fade');
run(rig, { ...base, attackTimer: 0.3, comboStep: 1, comboStyle: 'unarmed' }, 30);
check(near(rig.leftArm.rotation.x, -1.68, 0.01), 'attack pose lands after bounded fade');

// Locomotion: idle -> run fades in, weights track speed.
const rig2 = m.createAjayeRig('water');
run(rig2, base, 30);
run(rig2, { ...base, speed: 8 }, 2);
const snap2 = m.rigBlendSnapshot(rig2);
check(snap2.active === 'run' && snap2.weights.run > 0 && snap2.weights.run < 1,
  'run fades in over bounded time');
run(rig2, { ...base, speed: 8 }, 60);
check(m.rigBlendSnapshot(rig2).weights.run === 1, 'run weight reaches 1');
check(Number.isFinite(rig2.leftLeg.rotation.x), 'run pose finite');

// Hurt interrupt cannot be cancelled by locomotion mid-fade.
const rig3 = m.createAjayeRig('earth');
run(rig3, base, 30);
run(rig3, { ...base, hitFlashTimer: 0.1 }, 1);
run(rig3, { ...base, speed: 3 }, 1);
check(m.rigBlendSnapshot(rig3).active === 'hurt', 'hurt interrupt holds against walk request');
run(rig3, { ...base, speed: 3 }, 30);
check(m.rigBlendSnapshot(rig3).active === 'walk', 'walk resumes after hurt fade');

// Reduced motion: near-instant fade.
const rig4 = m.createAjayeRig('fire');
run(rig4, base, 30);
run(rig4, { ...base, attackTimer: 0.3, reducedMotion: true }, 1);
check(m.rigBlendSnapshot(rig4).weights.attack > 0.25, 'reduced-motion fade is faster');

// Model (non-procedural) rig branch also blends.
const rig5 = m.createAjayeRig('wind');
rig5.isProcedural = false;
run(rig5, base, 30);
run(rig5, { ...base, isBlocking: true }, 1);
check(rig5.bodyGroup.rotation.y < 0 && rig5.bodyGroup.rotation.y > -0.36,
  'model rig block pose crossfades');
run(rig5, { ...base, isBlocking: true }, 60);
check(near(rig5.bodyGroup.rotation.y, -0.36, 0.02), 'model rig block pose lands');

// Safe fallbacks: missing/partial rig, NaN dt/speed never crash or poison.
m.animateCharacterRig(null, base, 1 / 60);
m.animateCharacterRig({}, base, 1 / 60);
const partial = { bodyGroup: new m.THREE.Group(), isProcedural: true, hitMaterials: [] };
m.animateCharacterRig(partial, base, 1 / 60);
check(partial.leftArm instanceof m.THREE.Group, 'partial rig gets inert limb stand-ins');
const rig6 = m.createAjayeRig('wind');
m.animateCharacterRig(rig6, { ...base, speed: Number.NaN }, Number.NaN);
check(Number.isFinite(rig6.bodyGroup.rotation.x) && Number.isFinite(rig6.leftArm.rotation.x),
  'NaN speed/dt keep pose finite');

console.log(`\n${n} rig-blend-wiring checks passed`);

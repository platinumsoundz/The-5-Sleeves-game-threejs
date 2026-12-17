// Shared realistic animation guard: every movement/combat state must
// exist, be posed in the animator, and be reachable from the rich
// input both games feed it (no dead states like the old hit/cast/
// dodge, no dropped crouch/climb/glide/ride fields).
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.error('FAIL', m); } };
const ts = readFileSync('src/game/realisticCharacters.ts', 'utf8');

const STATES = ['idle','walk','run','sprint','crouch','crouchWalk','jump','fall',
  'land','climb','ledge','glide','slide','vault','wallrun','swim','ride','sit',
  'dodge','attack','kick','throw','cast','aim','block','hit','emote'];
for (const st of STATES) {
  ok(ts.includes(`'${st}'`), `state ${st} declared`);
  ok(new RegExp(`state === '${st}'|state !== '${st}'|'${st}':`).test(ts)
    || (st === 'idle' && ts.includes('idle: breathing')),
    `state ${st} posed/blended`);
}
// Resolver reads every rich input field (nothing silently dropped).
for (const field of ['sprinting','crouching','climbing','ledgeHanging','gliding',
  'sliding','vaulting','wallRunning','wallSide','swimming','mounted','seated',
  'dashing','aiming','attackAnim','castAnim','blockActive','hitAnim','emoteAnim',
  'verticalSpeed','comboStep','fightMove','reducedMotion']) {
  ok(ts.includes(`input.${field}`) || ts.includes(`o.${field}`),
    `input field ${field} consumed`);
}
ok(ts.includes('resolveRealisticAnimState'), 'shared resolver present');
ok(ts.includes('REALISTIC_ANIM_STATES'), 'state list exported');
ok(ts.includes('landTime'), 'landing absorb on grounded transition');
ok(ts.includes('BLEND_RATES'), 'per-state blend rates (fluid, no snaps)');
ok(ts.includes('slerp'), 'pose-target slerp blending');
ok(ts.includes('lowerarm_l'), 'left forearm Sleeve documented');
console.log(`check-realistic-animation: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);

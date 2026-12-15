#!/usr/bin/env node
// Combat-depth checks (2026-12-15): castable Sleeve signatures, enemy
// telegraph/stagger/defence/enrage/slow/burn, camera collision — pure
// rules exercised headlessly plus source assertions that engine/AI/HUD
// actually consume them (no label-only wiring).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-combat-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/combatDepth.ts';`,
  `export { DOMAINS, DOMAIN_LIST } from '${root}/src/game/canon.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const approx = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const src = (p) => readFileSync(join(root, p), 'utf8');

// --- Signatures: four domains, canon names, distinct mechanics -------------
check(m.SIGNATURE_DOMAINS.join(',') === 'wind,water,earth,fire',
  'exactly four signature domains (Wind/Water/Earth/Fire)');
check(m.signatureFor('wind').name === 'Gale Push'
  && m.signatureFor('water').name === 'Tide Snare'
  && m.signatureFor('earth').name === 'Bulwark'
  && m.signatureFor('fire').name === 'Ember Lance',
  'signature names Gale Push / Tide Snare / Bulwark / Ember Lance');
check(m.signatureFor('cipher') === null && m.signatureFor('dark') === null
  && m.signatureFor('') === null && m.signatureFor(null) === null
  && m.signatureFor(undefined) === null && m.signatureFor(42) === null,
  'Cipher/Dark/garbage have no castable signature (fail-closed)');
for (const d of m.SIGNATURE_DOMAINS) {
  const sig = m.signatureFor(d);
  check(m.DOMAINS[d].abilityName === sig.name,
    `canon abilityName matches signature (${d}: ${sig.name})`);
  check(sig.energyCost > 0 && sig.staminaCost > 0 && sig.cooldownSec > 0
    && sig.glyph && sig.shortLabel && sig.blurb,
    `${sig.name} costs energy+stamina, has cooldown, glyph+label+blurb`);
}
check(m.DOMAIN_LIST.length === 4 && !m.DOMAIN_LIST.some((d) => d.id === 'cipher'),
  'selectable domains stay four; Cipher never selectable');
const gale = m.signatureFor('wind'); const snare = m.signatureFor('water');
const bulwark = m.signatureFor('earth'); const lance = m.signatureFor('fire');
check(gale.knockback >= 3 && gale.stagger > lance.stagger && !gale.piercing,
  'Gale Push: big knockback, heavy stagger, single target');
check(snare.slow.factor <= 0.3 && snare.slow.durationSec >= 2,
  'Tide Snare: near-stop slow for 2s+');
check(bulwark.projectileSpeed === 0 && bulwark.radius > 3 && bulwark.shield > 0
  && bulwark.stagger === Math.max(gale.stagger, snare.stagger, bulwark.stagger, lance.stagger),
  'Bulwark: instant area, guard shield, heaviest stagger');
check(lance.piercing && lance.burn.durationSec >= 3 && lance.damageMult > 1.4
  && lance.projectileSpeed > gale.projectileSpeed,
  'Ember Lance: piercing, burning, hardest/fastest hit');
check(new Set([gale, snare, bulwark, lance].map((s) => s.cooldownSec)).size === 4,
  'each signature has its own cooldown (no shared generic cast)');

// --- Cast gating: both pools, cooldown, no-signature -----------------------
const full = { energy: 100, stamina: 100, cooldownLeft: 0 };
check(m.canCastSignature('wind', full).ok, 'cast ready with full pools');
check(m.canCastSignature('cipher', full).reason === 'no-signature',
  'Cipher cast refused even with full pools');
check(m.canCastSignature('fire', { ...full, energy: lance.energyCost - 1 }).reason === 'energy',
  'insufficient Sleeve energy refuses the cast');
check(m.canCastSignature('fire', { ...full, stamina: lance.staminaCost - 1 }).reason === 'stamina',
  'exhausted host refuses the cast (energy never rests the host)');
check(m.canCastSignature('earth', { ...full, cooldownLeft: 0.5 }).reason === 'cooldown',
  'cooldown refuses the cast');
check(m.canCastSignature('earth', {
  energy: bulwark.energyCost, stamina: bulwark.staminaCost, cooldownLeft: 0,
}).ok, 'exact-cost pools cast successfully');

// --- Telegraph: wind-up, strike timing, refusal states ---------------------
{
  const st = m.createEnemyCombat(false);
  check(m.beginTelegraph(st, 'melee') === true && st.phase === 'telegraph',
    'melee telegraph begins');
  check(m.beginTelegraph(st, 'melee') === false, 'no double wind-up');
  check(m.telegraphProgress(st) === 0, 'progress starts at 0');
  let tick = m.tickEnemyCombat(st, st.telegraphTotal / 2);
  check(tick.strike === null && approx(m.telegraphProgress(st), 0.5, 1e-6),
    'half wind-up: no strike yet, progress 0.5');
  tick = m.tickEnemyCombat(st, st.telegraphTotal);
  check(tick.strike === 'melee' && st.phase === 'idle',
    'wind-up completes into a melee strike, back to idle');
}
{
  const boss = m.createEnemyCombat(true);
  const normal = m.createEnemyCombat(false);
  m.beginTelegraph(boss, 'ranged', { isBoss: true });
  m.beginTelegraph(normal, 'ranged');
  check(boss.telegraphTotal > normal.telegraphTotal,
    'boss telegraphs are longer (fairer to read)');
  const enraged = m.createEnemyCombat(false);
  m.beginTelegraph(enraged, 'melee', { enraged: true });
  check(enraged.telegraphTotal < m.COMBAT_TUNING.telegraphMeleeSec,
    'enraged telegraphs are faster');
  check(m.isEnraged(30, 100) && !m.isEnraged(31, 100) && !m.isEnraged(0, 100),
    'enrage at <=30% HP, never when dead');
}

// --- Stagger: meter, interrupt, vulnerability, decay, no stun-lock ---------
{
  const st = m.createEnemyCombat(false);
  check(m.applyStagger(st, gale.stagger, false) === 'none' && st.phase === 'idle',
    'one Gale Push rattles but does not break a fresh guard');
  m.beginTelegraph(st, 'melee');
  check(m.applyStagger(st, bulwark.stagger, false) === 'interrupted'
    && st.phase === 'staggered' && st.telegraphKind === null,
    'guard-break interrupts the telegraph into stagger');
  check(m.damageTakenMult(st) === 1.5, 'staggered enemies take +50% damage');
  check(m.applyStagger(st, 999, false) === 'none' && st.staggeredLeft > 0,
    'stagger does not re-trigger or extend (no stun-lock)');
  check(m.beginTelegraph(st, 'melee') === false, 'staggered enemies cannot wind up');
  const tick = m.tickEnemyCombat(st, 10);
  check(tick.recovered && st.phase === 'idle' && st.stagger === 0,
    'stagger recovers to idle with a clean meter');
}
{
  const st = m.createEnemyCombat(false);
  m.beginTelegraph(st, 'melee');
  check(m.damageTakenMult(st) === 0.75, 'braced mid-telegraph takes -25% damage');
  const idle = m.createEnemyCombat(false);
  check(m.damageTakenMult(idle) === 1, 'idle enemies take full damage');
  m.applyStagger(idle, 30, false);
  m.tickEnemyCombat(idle, 2);
  check(approx(idle.stagger, 30 - m.COMBAT_TUNING.staggerDecayPerSec * 2),
    'stagger meter decays when not being hit');
  const boss = m.createEnemyCombat(true);
  check(boss.staggerMax > idle.staggerMax
    && m.applyStagger(boss, m.COMBAT_TUNING.parryStagger, true) !== 'none',
    'bosses need more stagger, but a parry always breaks the guard');
  check(m.COMBAT_TUNING.meleeFinisherStagger > m.COMBAT_TUNING.meleeStagger,
    'melee finisher feeds stagger more than a jab');
}

// --- Slow / burn / speed ----------------------------------------------------
{
  const st = m.createEnemyCombat(false);
  m.applySlow(st, snare.slow.factor, snare.slow.durationSec);
  check(m.enemySpeedMult(st, false) === snare.slow.factor, 'snared enemy crawls');
  m.applySlow(st, 0.8, 5);
  check(m.enemySpeedMult(st, false) === snare.slow.factor,
    'weaker slow refresh never speeds the enemy back up');
  m.tickEnemyCombat(st, 5.1); // refresh extended duration to 5s
  check(m.enemySpeedMult(st, false) === 1, 'slow expires cleanly');
  check(m.enemySpeedMult(st, true) === m.COMBAT_TUNING.enrageSpeedMult,
    'enraged enemy moves faster');
  m.beginTelegraph(st, 'melee');
  check(m.enemySpeedMult(st, true) === 0, 'telegraphing enemy plants its feet');
}
{
  const st = m.createEnemyCombat(false);
  m.applyBurn(st, 10, 3);
  let total = 0;
  for (let i = 0; i < 30; i += 1) total += m.tickEnemyCombat(st, 0.1).burnDamage;
  check(total === 30, `burn pays exact total over duration (got ${total})`);
  check(m.tickEnemyCombat(st, 1).burnDamage === 0 && st.burnLeft === 0,
    'burn ends after its duration');
  const st2 = m.createEnemyCombat(false);
  m.applyBurn(st2, 7, 1);
  let total2 = 0;
  for (let i = 0; i < 60; i += 1) total2 += m.tickEnemyCombat(st2, 1 / 60).burnDamage;
  check(total2 === 7, 'fractional burn ticks carry without rounding loss');
}

// --- Camera collision -------------------------------------------------------
const wall = { minX: 4, maxX: 5, minY: 0, maxY: 4, minZ: -5, maxZ: 5 };
{
  const head = { x: 0, y: 1.5, z: 0 };
  const clear = m.collideCamera(head, { x: -6, y: 3, z: 0 }, [wall]);
  check(clear.x === -6 && clear.y === 3, 'clear camera path is untouched');
  const blocked = m.collideCamera(head, { x: 8, y: 1.5, z: 0 }, [wall]);
  check(blocked.x < 4 && blocked.x > 3,
    `camera pulls in before the wall face (x=${blocked.x.toFixed(2)})`);
  check(approx(4 - blocked.x, 0.35, 1e-6), 'camera keeps its clearance margin');
  const inside = m.collideCamera({ x: 4.5, y: 1.5, z: 0 }, { x: 10, y: 2, z: 0 }, [wall]);
  check(inside.x === 10, 'head inside a box ignores it (doorways never pin the camera)');
  const tight = m.collideCamera(head, { x: 8, y: 1.5, z: 0 },
    [{ minX: 0.4, maxX: 3, minY: 0, maxY: 4, minZ: -5, maxZ: 5 }]);
  check(approx(Math.hypot(tight.x - head.x, tight.y - head.y, tight.z - head.z), 0.9, 1e-6),
    'camera never pulls closer than minDistance to the head');
  const roof = { minX: -6, maxX: 6, minY: 3.2, maxY: 3.6, minZ: -6, maxZ: 6 };
  const topDown = m.collideCamera({ x: 0, y: 1, z: 0 }, { x: 0, y: 14.5, z: 11.5 },
    [roof], { margin: 0.4, minDistance: 2.2 });
  check(topDown.y < 3.2, '2.5D camera pulls under a roof instead of clipping it');
  check(m.segmentBoxEntryT(head, { x: 8, y: 1.5, z: 0 }, wall) === 0.5,
    'segment/AABB entry fraction is exact');
  check(m.segmentBoxEntryT(head, { x: -8, y: 1.5, z: 0 }, wall) === null,
    'segment away from the box misses');
  check(m.collideCamera(head, { x: 8, y: 1.5, z: 0 }, []).x === 8,
    'no colliders, no pull-in');
}

// --- Wiring: engine / AI / HUD actually consume the rules -------------------
const engine = src('src/game/FiveSleevesEngine.ts');
const ai = src('src/game/aiHandler.ts');
const world = src('src/game/worldBuilder.ts');
const hud = src('src/components/StoryHUD.tsx');
const touch = src('src/components/TouchControls.tsx');
const app = src('src/App.tsx');
check(engine.includes('canCastSignature(this.stats.activeDomain'),
  'engine cast is gated by canCastSignature');
check(engine.includes('applySignatureHit') && engine.includes('signature: sig')
  && engine.includes('hitEnemyIds'),
  'engine fires signature projectiles with piercing bookkeeping');
check(engine.includes('armourGuardShield = Math.max(this.armourGuardShield, sig.shield)'),
  'Bulwark shield lands in the real guard-shield pool');
check(engine.includes('damageTakenMult(enemy.combat)')
  && engine.includes('applyStagger(enemy.combat, opts.stagger'),
  'engine damage applies defence multiplier and stagger');
check(engine.includes('COMBAT_TUNING.parryStagger'),
  'parry breaks the attacker guard in the engine');
check(engine.includes('collideCamera(') && engine.includes('this.world.colliders'),
  'engine camera collides against world colliders');
check(engine.includes('onEnemyTelegraph') && engine.includes('! STRIKE')
  && engine.includes('onEnemyBurn'),
  'engine shows telegraph labels and pays burn through damageEnemy');
check(ai.includes('beginTelegraph(enemy.combat') && ai.includes('tickEnemyCombat(enemy.combat')
  && ai.includes('enemySpeedMult(enemy.combat'),
  'AI winds up, strikes on completion, honours slow/stagger feet');
check(!ai.includes('ctx.onPlayerDamage(enemy.attackPower, enemy.isBoss);\n        }'),
  'AI no longer deals instant untelegraphed melee damage');
check(world.includes('createEnemyCombat(ec.isBoss)') && world.includes('telegraphRing'),
  'enemies spawn with combat state and a telegraph ring');
check(hud.includes('activeDomain.abilityName') && hud.includes('stats.signatureCooldown')
  && hud.includes('min-h-11'),
  'HUD cast button names the signature, shows cooldown, 44px target');
check(touch.includes('signatureLabel') && app.includes('signatureFor(stats.activeDomain)'),
  'touch cast button carries the active signature label');
check(engine.includes('this.stats.signatureCooldown = this.castCooldown'),
  'signature cooldown mirrors into HUD stats every frame');

console.log(`\ncombat-depth: ${n}/${n} checks passed`);

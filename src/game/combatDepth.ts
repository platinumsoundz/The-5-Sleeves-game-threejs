/**
 * Combat depth (2026-12-15 fine-tuning): castable Sleeve signatures,
 * enemy telegraph / stagger / defence / enrage, and camera collision.
 *
 * Pure logic only — no THREE, no DOM — so check-combat-depth.mjs can
 * exercise every rule headlessly. The engine (FiveSleevesEngine) and the
 * world AI (aiHandler) consume this; neither re-implements the numbers.
 *
 * Canon: exactly four castable domains (Wind/Water/Earth/Fire). Cipher is
 * a distinct ally, never a cast domain; Dark is a region/identity, never
 * a domain. `signatureFor` returns null for both, fail-closed. Power has
 * cost: every signature spends finite Sleeve energy AND host stamina
 * (the engine charges both; a spirit cooperates, it is never a button).
 */

// ---------------------------------------------------------------- signatures

export type SleeveDomainId = 'wind' | 'water' | 'earth' | 'fire';

export interface SleeveSignature {
  id: 'gale-push' | 'tide-snare' | 'bulwark' | 'ember-lance';
  domain: SleeveDomainId;
  /** Player-facing name; also DOMAINS[domain].abilityName in canon.ts. */
  name: string;
  /** Short HUD/touch label (glyph + label rule: never icon-only). */
  shortLabel: string;
  glyph: string;
  blurb: string;
  energyCost: number;
  staminaCost: number;
  cooldownSec: number;
  /** Damage as a multiple of the pre-signature cast base. */
  damageMult: number;
  /** Stagger-meter points dealt on hit (see stagger rules below). */
  stagger: number;
  /** Projectile speed m/s; 0 = instant area effect around the host. */
  projectileSpeed: number;
  projectileLifeSec: number;
  /** Area radius for the instant signature (Bulwark); 0 otherwise. */
  radius: number;
  /** Knockback metres applied away from the host on hit. */
  knockback: number;
  /** Slow applied on hit (Tide Snare); null otherwise. */
  slow: { factor: number; durationSec: number } | null;
  /** Guard shield granted to the host on cast (Bulwark); 0 otherwise. */
  shield: number;
  /** Burn damage-over-time on hit (Ember Lance); null otherwise. */
  burn: { dpsMult: number; durationSec: number } | null;
  /** Projectile passes through enemies, hitting each at most once. */
  piercing: boolean;
}

export const SLEEVE_SIGNATURES: Readonly<Record<SleeveDomainId, SleeveSignature>> =
  Object.freeze({
    wind: Object.freeze({
      id: 'gale-push', domain: 'wind', name: 'Gale Push', shortLabel: 'Gale',
      glyph: '≋', blurb: 'A shoving gale arc that knocks threats back and rattles their guard.',
      energyCost: 14, staminaCost: 6, cooldownSec: 0.7, damageMult: 0.9,
      stagger: 34, projectileSpeed: 26, projectileLifeSec: 1.1, radius: 0,
      knockback: 3.2, slow: null, shield: 0, burn: null, piercing: false,
    }),
    water: Object.freeze({
      id: 'tide-snare', domain: 'water', name: 'Tide Snare', shortLabel: 'Snare',
      glyph: '≈', blurb: 'A binding tide that drags a threat to a near-stop.',
      energyCost: 16, staminaCost: 6, cooldownSec: 1.1, damageMult: 0.85,
      stagger: 22, projectileSpeed: 19, projectileLifeSec: 1.5, radius: 0,
      knockback: 0.6, slow: { factor: 0.25, durationSec: 2.2 }, shield: 0,
      burn: null, piercing: false,
    }),
    earth: Object.freeze({
      id: 'bulwark', domain: 'earth', name: 'Bulwark', shortLabel: 'Bulwark',
      glyph: '⬢', blurb: 'A basalt shockwave around you that breaks guards and raises a shield.',
      energyCost: 20, staminaCost: 10, cooldownSec: 2.4, damageMult: 1.1,
      stagger: 48, projectileSpeed: 0, projectileLifeSec: 0, radius: 3.9,
      knockback: 1.6, slow: null, shield: 18, burn: null, piercing: false,
    }),
    fire: Object.freeze({
      id: 'ember-lance', domain: 'fire', name: 'Ember Lance', shortLabel: 'Lance',
      glyph: '♨', blurb: 'A piercing thermal lance that leaves embers burning.',
      energyCost: 22, staminaCost: 8, cooldownSec: 1.4, damageMult: 1.5,
      stagger: 18, projectileSpeed: 34, projectileLifeSec: 1.3, radius: 0,
      knockback: 0.4, slow: null, shield: 0,
      burn: { dpsMult: 0.35, durationSec: 3 }, piercing: true,
    }),
  });

export const SIGNATURE_DOMAINS: readonly SleeveDomainId[] = Object.freeze(
  ['wind', 'water', 'earth', 'fire'],
);

/** Fail-closed: Cipher/Dark/anything else has no castable signature. */
export function signatureFor(domain: unknown): SleeveSignature | null {
  return typeof domain === 'string'
    && (SIGNATURE_DOMAINS as readonly string[]).includes(domain)
    ? SLEEVE_SIGNATURES[domain as SleeveDomainId]
    : null;
}

export interface SignatureCastCheck {
  ok: boolean;
  reason: 'ready' | 'no-signature' | 'cooldown' | 'energy' | 'stamina';
  signature: SleeveSignature | null;
}

/** Both pools must cover the cast: Sleeve energy never rests the host. */
export function canCastSignature(
  domain: unknown,
  pools: { energy: number; stamina: number; cooldownLeft: number },
): SignatureCastCheck {
  const signature = signatureFor(domain);
  if (!signature) return { ok: false, reason: 'no-signature', signature: null };
  if (pools.cooldownLeft > 0) return { ok: false, reason: 'cooldown', signature };
  if (pools.energy < signature.energyCost) return { ok: false, reason: 'energy', signature };
  if (pools.stamina < signature.staminaCost) return { ok: false, reason: 'stamina', signature };
  return { ok: true, reason: 'ready', signature };
}

// ------------------------------------------------------- enemy combat state

export type EnemyPhase = 'idle' | 'telegraph' | 'staggered';
export type TelegraphKind = 'melee' | 'ranged';

export interface EnemyCombatState {
  phase: EnemyPhase;
  telegraphKind: TelegraphKind | null;
  telegraphLeft: number;
  telegraphTotal: number;
  /** Accumulated stagger points; breaks at staggerMax. */
  stagger: number;
  staggerMax: number;
  staggeredLeft: number;
  slowLeft: number;
  slowFactor: number;
  burnLeft: number;
  burnDps: number;
  /** Fractional burn damage carried between ticks (no rounding loss). */
  burnCarry: number;
}

export const COMBAT_TUNING = Object.freeze({
  staggerMaxNormal: 70,
  staggerMaxBoss: 150,
  staggeredSecNormal: 2.2,
  staggeredSecBoss: 1.6,
  /** Meter drains this fast when not being hit (not while staggered). */
  staggerDecayPerSec: 6,
  telegraphMeleeSec: 0.55,
  telegraphRangedSec: 0.65,
  telegraphBossMult: 1.25,
  /** Enrage below this HP ratio: faster telegraphs/cooldowns, quicker feet. */
  enrageHpRatio: 0.3,
  enrageTelegraphMult: 0.72,
  enrageCooldownMult: 0.8,
  enrageSpeedMult: 1.12,
  /** Defence: braced while telegraphing, exposed while staggered. */
  telegraphDamageTakenMult: 0.75,
  staggeredDamageTakenMult: 1.5,
  /** Melee combo hits feed the meter too (per hit, finisher more). */
  meleeStagger: 12,
  meleeFinisherStagger: 22,
  /** A parry fills the meter outright — the guard-break reward. */
  parryStagger: 999,
});

export function createEnemyCombat(isBoss: boolean): EnemyCombatState {
  return {
    phase: 'idle', telegraphKind: null, telegraphLeft: 0, telegraphTotal: 0,
    stagger: 0,
    staggerMax: isBoss ? COMBAT_TUNING.staggerMaxBoss : COMBAT_TUNING.staggerMaxNormal,
    staggeredLeft: 0, slowLeft: 0, slowFactor: 1,
    burnLeft: 0, burnDps: 0, burnCarry: 0,
  };
}

export const isEnraged = (hp: number, maxHp: number): boolean =>
  maxHp > 0 && hp > 0 && hp / maxHp <= COMBAT_TUNING.enrageHpRatio;

/**
 * Begin a telegraphed attack. Refused while staggered or already winding
 * up — attacks are never instant any more; the player always sees the
 * wind-up (shape + "!" + label, not colour alone) and can guard, parry,
 * dodge, or break the guard with stagger.
 */
export function beginTelegraph(
  state: EnemyCombatState,
  kind: TelegraphKind,
  opts: { isBoss?: boolean; enraged?: boolean } = {},
): boolean {
  if (state.phase !== 'idle') return false;
  let total = kind === 'melee'
    ? COMBAT_TUNING.telegraphMeleeSec : COMBAT_TUNING.telegraphRangedSec;
  if (opts.isBoss) total *= COMBAT_TUNING.telegraphBossMult;
  if (opts.enraged) total *= COMBAT_TUNING.enrageTelegraphMult;
  state.phase = 'telegraph';
  state.telegraphKind = kind;
  state.telegraphTotal = total;
  state.telegraphLeft = total;
  return true;
}

/** 0 at wind-up start → 1 at the strike; for ring/scale presentation. */
export function telegraphProgress(state: EnemyCombatState): number {
  if (state.phase !== 'telegraph' || state.telegraphTotal <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - state.telegraphLeft / state.telegraphTotal));
}

export type StaggerResult = 'none' | 'staggered' | 'interrupted';

/**
 * Feed the stagger meter. Breaking it cancels any telegraph (guard-break)
 * and opens the staggered vulnerability window. Already-staggered enemies
 * do not re-trigger or extend — the window is earned, not stun-locked.
 */
export function applyStagger(
  state: EnemyCombatState,
  amount: number,
  isBoss: boolean,
): StaggerResult {
  if (state.phase === 'staggered' || !(amount > 0)) return 'none';
  state.stagger += amount;
  if (state.stagger < state.staggerMax) return 'none';
  const interrupted = state.phase === 'telegraph';
  state.phase = 'staggered';
  state.telegraphKind = null;
  state.telegraphLeft = 0;
  state.telegraphTotal = 0;
  state.stagger = 0;
  state.staggeredLeft = isBoss
    ? COMBAT_TUNING.staggeredSecBoss : COMBAT_TUNING.staggeredSecNormal;
  return interrupted ? 'interrupted' : 'staggered';
}

/** Defence multiplier for damage landing right now. */
export function damageTakenMult(state: EnemyCombatState): number {
  if (state.phase === 'staggered') return COMBAT_TUNING.staggeredDamageTakenMult;
  if (state.phase === 'telegraph') return COMBAT_TUNING.telegraphDamageTakenMult;
  return 1;
}

export function applySlow(
  state: EnemyCombatState,
  factor: number,
  durationSec: number,
): void {
  // Strongest slow wins; a weaker refresh never speeds the enemy back up.
  if (state.slowLeft <= 0 || factor <= state.slowFactor) {
    state.slowFactor = Math.min(1, Math.max(0.05, factor));
  }
  state.slowLeft = Math.max(state.slowLeft, durationSec);
}

export function applyBurn(
  state: EnemyCombatState,
  dps: number,
  durationSec: number,
): void {
  state.burnDps = Math.max(state.burnDps, Math.max(0, dps));
  state.burnLeft = Math.max(state.burnLeft, durationSec);
}

/** Movement multiplier from slow + enrage (staggered/telegraph plant feet). */
export function enemySpeedMult(state: EnemyCombatState, enraged: boolean): number {
  if (state.phase !== 'idle') return 0;
  const slow = state.slowLeft > 0 ? state.slowFactor : 1;
  return slow * (enraged ? COMBAT_TUNING.enrageSpeedMult : 1);
}

export interface EnemyCombatTick {
  /** A telegraph completed this tick: strike now (kind preserved). */
  strike: TelegraphKind | null;
  /** Staggered window ended this tick. */
  recovered: boolean;
  /** Whole burn damage to apply this tick (fraction carried). */
  burnDamage: number;
}

/**
 * Advance timers. Burn damage is reported, not applied — the engine owns
 * HP, loot and XP, so a burn kill pays out exactly like any other kill.
 */
export function tickEnemyCombat(state: EnemyCombatState, dt: number): EnemyCombatTick {
  const out: EnemyCombatTick = { strike: null, recovered: false, burnDamage: 0 };
  if (!(dt > 0)) return out;
  if (state.slowLeft > 0) {
    state.slowLeft -= dt;
    if (state.slowLeft <= 0) { state.slowLeft = 0; state.slowFactor = 1; }
  }
  if (state.burnLeft > 0 && state.burnDps > 0) {
    const burning = Math.min(dt, state.burnLeft);
    state.burnCarry += state.burnDps * burning;
    out.burnDamage = Math.floor(state.burnCarry);
    state.burnCarry -= out.burnDamage;
    state.burnLeft -= dt;
    if (state.burnLeft <= 0) {
      // Flush the fractional remainder (rounded) so float tick sizes
      // never shave the final point of burn damage.
      out.burnDamage += Math.round(state.burnCarry);
      state.burnLeft = 0; state.burnDps = 0; state.burnCarry = 0;
    }
  }
  if (state.phase === 'telegraph') {
    state.telegraphLeft -= dt;
    if (state.telegraphLeft <= 0) {
      out.strike = state.telegraphKind;
      state.phase = 'idle';
      state.telegraphKind = null;
      state.telegraphLeft = 0;
      state.telegraphTotal = 0;
    }
  } else if (state.phase === 'staggered') {
    state.staggeredLeft -= dt;
    if (state.staggeredLeft <= 0) {
      state.staggeredLeft = 0;
      state.phase = 'idle';
      out.recovered = true;
    }
  } else if (state.stagger > 0) {
    state.stagger = Math.max(0, state.stagger - COMBAT_TUNING.staggerDecayPerSec * dt);
  }
  return out;
}

// ------------------------------------------------------------ camera collision

export interface CameraBox {
  minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number;
}
export interface Vec3Like { x: number; y: number; z: number }

/**
 * Segment vs AABB (slab method). Returns the entry fraction t in [0,1]
 * along from→to, or null when the segment misses. A `from` already inside
 * the box returns 0 — the camera must pull all the way in rather than
 * stay embedded in a wall.
 */
export function segmentBoxEntryT(from: Vec3Like, to: Vec3Like, box: CameraBox): number | null {
  let tMin = 0;
  let tMax = 1;
  const axes = [
    [from.x, to.x - from.x, box.minX, box.maxX],
    [from.y, to.y - from.y, box.minY, box.maxY],
    [from.z, to.z - from.z, box.minZ, box.maxZ],
  ] as const;
  for (const [origin, delta, lo, hi] of axes) {
    if (Math.abs(delta) < 1e-9) {
      if (origin < lo || origin > hi) return null;
      continue;
    }
    let t1 = (lo - origin) / delta;
    let t2 = (hi - origin) / delta;
    if (t1 > t2) { const swap = t1; t1 = t2; t2 = swap; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }
  return tMin;
}

/**
 * Pull the desired camera position toward the head target so the segment
 * head→camera never crosses a solid collider (interior walls, buildings).
 * Keeps `margin` metres of clearance before the hit face and never pulls
 * closer than `minDistance` to the head, so the view degrades to a tight
 * over-shoulder instead of entering the character. Boxes the head itself
 * is inside (doorway lintels, low furniture the player stands on) are
 * ignored — otherwise entering a building would pin the camera forever.
 */
export function collideCamera(
  head: Vec3Like,
  desired: Vec3Like,
  colliders: readonly CameraBox[],
  opts: { margin?: number; minDistance?: number } = {},
): Vec3Like {
  const margin = opts.margin ?? 0.35;
  const minDistance = opts.minDistance ?? 0.9;
  const dx = desired.x - head.x;
  const dy = desired.y - head.y;
  const dz = desired.z - head.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-6) return { ...desired };
  let bestT = 1;
  for (const box of colliders) {
    // Cheap reject: box centre far beyond the segment's reach.
    const cx = (box.minX + box.maxX) / 2 - head.x;
    const cy = (box.minY + box.maxY) / 2 - head.y;
    const cz = (box.minZ + box.maxZ) / 2 - head.z;
    const reach = dist + Math.hypot(box.maxX - box.minX, box.maxY - box.minY, box.maxZ - box.minZ) / 2;
    if (cx * cx + cy * cy + cz * cz > reach * reach) continue;
    const headInside = head.x > box.minX && head.x < box.maxX
      && head.y > box.minY && head.y < box.maxY
      && head.z > box.minZ && head.z < box.maxZ;
    if (headInside) continue;
    const t = segmentBoxEntryT(head, desired, box);
    if (t !== null && t < bestT) bestT = t;
  }
  if (bestT >= 1) return { ...desired };
  const allowed = Math.max(minDistance, bestT * dist - margin);
  const t = Math.min(1, allowed / dist);
  return { x: head.x + dx * t, y: head.y + dy * t, z: head.z + dz * t };
}

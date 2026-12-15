// Armour world hooks: the exploration/on-block enchantment effects that
// previously only surfaced in armourSnapshot() — lantern lightRadius,
// quiet-soles noiseReduction and parry-spring parryWindow. Pure helpers so
// the engine wiring is checkable without a scene (scripts/check-armour-world.mjs).
// Canon: these are field kit, not Sleeve power. No domain is granted, Dark
// stays a Darkness-spirit identity, Cipher is never involved, and every
// active effect still pays its finite energy/stamina cost in the engine.

export interface ArmourAbilityLike {
  effect: string;
  magnitude: number;
}

const finite = (value: unknown): number =>
  (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** Sum one effect across worn abilities, clamped to a sane ceiling. */
export function armourEffectTotal(
  abilities: readonly ArmourAbilityLike[] | null | undefined,
  effect: string,
  cap: number,
): number {
  let total = 0;
  for (const ability of abilities ?? []) {
    if (ability?.effect === effect) total += Math.max(0, finite(ability.magnitude));
  }
  return Math.min(Math.max(0, cap), total);
}

/** Base parry window (seconds after guard starts) before enchantments. */
export const BASE_PARRY_WINDOW_SECONDS = 0.18;
export const MAX_PARRY_WINDOW_SECONDS = 0.45;

/** Total parry window: base + worn parryWindow magnitudes, capped. */
export function parryWindowSeconds(
  abilities: readonly ArmourAbilityLike[] | null | undefined,
): number {
  return Math.min(
    MAX_PARRY_WINDOW_SECONDS,
    BASE_PARRY_WINDOW_SECONDS + armourEffectTotal(abilities, 'parryWindow', 0.3),
  );
}

/**
 * A blow landing within the parry window after guard starts is parried
 * (no damage); later blows are ordinary blocks. Guard held long before
 * the blow is not a parry — timing is the skill being rewarded.
 */
export function isParryTiming(
  guardHeldSeconds: number,
  abilities: readonly ArmourAbilityLike[] | null | undefined,
): boolean {
  if (!Number.isFinite(guardHeldSeconds)) return false;
  return guardHeldSeconds >= 0
    && guardHeldSeconds <= parryWindowSeconds(abilities);
}

/**
 * Quiet soles: scent-masked footwear lowers the scent strength enemies
 * read (survival.ts scentDetection), so creatures notice you later.
 * Reduction is fractional and capped — scent is never erased entirely.
 */
export const MAX_NOISE_REDUCTION = 0.8;
export function scentStrengthAfterNoise(
  strength: number,
  abilities: readonly ArmourAbilityLike[] | null | undefined,
): number {
  const reduction = Math.min(
    MAX_NOISE_REDUCTION,
    armourEffectTotal(abilities, 'noiseReduction', MAX_NOISE_REDUCTION),
  );
  return Math.max(0, finite(strength)) * (1 - reduction);
}

/**
 * Lantern glow: worn lightRadius becomes a warm point light around the
 * player. Distance is the enchantment radius plus a small base working
 * light; intensity scales gently and is capped for perf/readability.
 */
export function lanternLight(
  abilities: readonly ArmourAbilityLike[] | null | undefined,
): { radiusMetres: number; distance: number; intensity: number; lit: boolean } {
  const radiusMetres = armourEffectTotal(abilities, 'lightRadius', 12);
  if (radiusMetres <= 0) {
    return { radiusMetres: 0, distance: 0, intensity: 0, lit: false };
  }
  return {
    radiusMetres,
    distance: 4 + radiusMetres * 2,
    intensity: Math.min(14, 3 + radiusMetres * 1.4),
    lit: true,
  };
}

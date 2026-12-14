// Player-facing difficulty — pure model, no Three/React imports.
//
// Difficulty scales story enemies (HP / attack / speed / aggro / attack
// cadence), the fighting CPU's reaction time, and how much help party
// companions give. It deliberately does NOT scale XP, Shards, materials or
// any other payout: rewards are identical on every difficulty, so the
// difficulty badge/title is display-only and can never map to credits or a
// paid balance. Prestige (NG+) scaling stacks multiplicatively on top —
// see FiveSleevesEngine.applyEnemyScaling, which always recomputes from
// each enemy's base stats so re-applying is idempotent.
//
// Canon: difficulty is a settings axis only. It adds no domain — the four
// selectable Sleeve domains stay Wind/Water/Earth/Fire (canon.DOMAIN_LIST),
// Cipher stays a distinct ally, and Dark stays a Darkness-spirit identity.

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'sleevebound';

export interface DifficultyProfile {
  id: DifficultyId;
  label: string;
  blurb: string;
  /** Story-enemy multipliers (1 = the base game). */
  enemyHpMult: number;
  enemyAttackMult: number;
  enemySpeedMult: number;
  enemyAggroMult: number;
  /** Enemy attack-cooldown multiplier: >1 = enemies attack less often. */
  enemyCooldownMult: number;
  /** Fighting CPU: decision-interval multiplier (<1 = reacts faster). */
  cpuDecisionMult: number;
  /** Fighting CPU: added to the existing stage/ladder aggro bonus. */
  cpuAggroBonus: number;
  /** Party companions: bolt damage multiplier (they stay relevant on Hard+). */
  companionDamageMult: number;
  /** Party companions: fire-cooldown multiplier (<1 = fires more often). */
  companionFireCooldownMult: number;
  /** Party companions: catch-up speed multiplier when trailing Ajaye. */
  companionCatchUpMult: number;
  /** Medic support patch: HP restored per patch and seconds between patches. */
  supportHeal: number;
  supportCooldownSeconds: number;
  /** Display-only badge text. Grants nothing. */
  badge: string;
}

export const DEFAULT_DIFFICULTY: DifficultyId = 'normal';

export const DIFFICULTIES: DifficultyProfile[] = [
  {
    id: 'easy',
    label: 'Easy',
    blurb: 'Gentler sector: weaker, slower hostiles and a party that patches you up often.',
    enemyHpMult: 0.75,
    enemyAttackMult: 0.65,
    enemySpeedMult: 0.92,
    enemyAggroMult: 0.85,
    enemyCooldownMult: 1.25,
    cpuDecisionMult: 1.35,
    cpuAggroBonus: -0.06,
    companionDamageMult: 1.1,
    companionFireCooldownMult: 0.85,
    companionCatchUpMult: 1.15,
    supportHeal: 12,
    supportCooldownSeconds: 5,
    badge: 'Easy — display only, rewards unchanged',
  },
  {
    id: 'normal',
    label: 'Normal',
    blurb: 'The sector as designed. The default for new and migrated saves.',
    enemyHpMult: 1,
    enemyAttackMult: 1,
    enemySpeedMult: 1,
    enemyAggroMult: 1,
    enemyCooldownMult: 1,
    cpuDecisionMult: 1,
    cpuAggroBonus: 0,
    companionDamageMult: 1,
    companionFireCooldownMult: 1,
    companionCatchUpMult: 1,
    supportHeal: 8,
    supportCooldownSeconds: 6,
    badge: 'Normal — display only, rewards unchanged',
  },
  {
    id: 'hard',
    label: 'Hard',
    blurb: 'Tougher, faster, more alert hostiles. Your party fights harder to keep up.',
    enemyHpMult: 1.35,
    enemyAttackMult: 1.3,
    enemySpeedMult: 1.07,
    enemyAggroMult: 1.15,
    enemyCooldownMult: 0.85,
    cpuDecisionMult: 0.82,
    cpuAggroBonus: 0.05,
    companionDamageMult: 1.1,
    companionFireCooldownMult: 0.95,
    companionCatchUpMult: 1.08,
    supportHeal: 7,
    supportCooldownSeconds: 7,
    badge: 'Hard — display only, rewards unchanged',
  },
  {
    id: 'sleevebound',
    label: 'Sleevebound',
    blurb: 'The tower at its worst: relentless hostiles, scarce patching. For veterans.',
    enemyHpMult: 1.7,
    enemyAttackMult: 1.6,
    enemySpeedMult: 1.14,
    enemyAggroMult: 1.3,
    enemyCooldownMult: 0.72,
    cpuDecisionMult: 0.68,
    cpuAggroBonus: 0.09,
    companionDamageMult: 1.2,
    companionFireCooldownMult: 0.9,
    companionCatchUpMult: 1.16,
    supportHeal: 6,
    supportCooldownSeconds: 8,
    badge: 'Sleevebound — display only, rewards unchanged',
  },
];

const BY_ID = new Map(DIFFICULTIES.map((d) => [d.id, d]));

export function isDifficultyId(v: unknown): v is DifficultyId {
  return typeof v === 'string' && BY_ID.has(v as DifficultyId);
}

/**
 * Migration-safe read: a missing field (pre-difficulty saves/settings),
 * an unknown string, or any corrupt value all land on Normal — never a
 * crash, never a silently harder game.
 */
export function sanitizeDifficulty(v: unknown): DifficultyId {
  return isDifficultyId(v) ? v : DEFAULT_DIFFICULTY;
}

export function difficultyProfile(v: unknown): DifficultyProfile {
  return BY_ID.get(sanitizeDifficulty(v)) ?? DIFFICULTIES[1];
}

/** One-line, player-facing summary of what a difficulty actually changes. */
export function difficultyEffectsLine(v: unknown): string {
  const d = difficultyProfile(v);
  const pct = (m: number) => `${m >= 1 ? '+' : ''}${Math.round((m - 1) * 100)}%`;
  if (d.id === 'normal') {
    return 'Enemy HP, attack, speed and alertness at base values; medic patches +8 HP every 6s. XP and Shards are the same on every difficulty.';
  }
  return `Enemy HP ${pct(d.enemyHpMult)}, attack ${pct(d.enemyAttackMult)}, speed ${pct(d.enemySpeedMult)}, alertness ${pct(d.enemyAggroMult)}; `
    + `medic patches +${d.supportHeal} HP every ${d.supportCooldownSeconds}s. XP and Shards are the same on every difficulty.`;
}

export interface ScalableEnemyStats {
  maxHp: number;
  attackPower: number;
  speed: number;
}

/**
 * Apply difficulty on top of already prestige-scaled stats. Callers must
 * pass stats derived from the enemy's BASE values (prestige scaling does
 * this), so switching difficulty back and forth never compounds.
 */
export function applyDifficultyToEnemyStats(
  stats: ScalableEnemyStats,
  difficulty: unknown,
): ScalableEnemyStats {
  const d = difficultyProfile(difficulty);
  const safe = (v: number, fallback: number) =>
    (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback);
  return {
    maxHp: Math.max(1, Math.round(safe(stats.maxHp, 60) * d.enemyHpMult)),
    attackPower: Math.max(1, Math.round(safe(stats.attackPower, 8) * d.enemyAttackMult)),
    speed: Math.round(safe(stats.speed, 2.8) * d.enemySpeedMult * 100) / 100,
  };
}

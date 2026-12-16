// Endgame Raid / World Boss: one multi-phase boss encounter per raid,
// chained phase-to-phase on a single run clock (the Boss Rush shape), with
// per-phase modifiers reused from the Arena Ladder rungs.
//
// Scaling: phase base modifiers (arenaLadder.ts) × player difficulty
// (difficulty.ts: enemy HP / attack) × chosen NG+ tier, clamped to the
// fighting engine's caps and reported honestly when a cap bites. Raid
// uses damped difficulty-HP / NG+ factors (see raidPhaseModifiers): the
// full story multipliers (prestige HP ×4.50 at NG+10) would flatten every
// endgame phase against the fighting HP cap and erase the differences. The NG+ tier a raid may use is capped at the
// tier the player has actually earned; selecting one never changes the
// prestige record itself. Difficulty also drives the fighting CPU and
// party help inside the engine, exactly as elsewhere.
//
// Party commands are real raid tactics (see raidPartyEffect): Attack is a
// party bolt volley, Support a medic patch, Hold a guard window, and so
// on, on one shared tactical cooldown. The engine applies them; this
// module only computes the numbers from the existing party/difficulty
// profiles.
//
// Rewards are display-only: display points, display titles and ranks are a
// record on this device. They grant nothing, buy nothing, are not scaled
// by difficulty/NG+ (matching difficulty.ts), and never map to credits or
// any paid balance.
//
// Canon guard: the four elemental domains are Wind, Water, Earth and Fire.
// Phase attunements cycle only those four. Cipher appears solely as a
// sparring-hologram phase opponent; she is not a domain and is never
// selectable as one (DOMAIN_LIST in canon.ts holds only the four domains,
// and raidFighterConfig isolates legacy 'cipher' sleeve values to Wind).
import type { CharacterConfig, ElementDomain, FightingStageId } from '../types/game';
import { ARENA_RUNGS } from './arenaLadder';
import { bossRushFighterConfig, formatRunTime, type BossRushRank } from './bossRush';
import { difficultyProfile, isDifficultyId, type DifficultyId } from './difficulty';
import { companionBoltDamage, type PartyCommand } from './party';
import { clampPrestigeTier } from './prestige';

export { formatRunTime };
export type RaidRank = BossRushRank;

/** The only selectable Sleeve domains, in canon order. Cipher is not one. */
export const RAID_DOMAINS: readonly ElementDomain[] = ['wind', 'water', 'earth', 'fire'];

export interface RaidPhase {
  /** 1-based phase number within the raid. */
  phase: number;
  id: string;
  title: string;
  /** Phase shell: an existing fighter (Cipher only as a hologram). */
  opponentId: string;
  stageId: FightingStageId;
  /** Domain attunement for this phase (one of the four canon domains). */
  attunement: ElementDomain;
  /** Arena rung whose modifiers this phase reuses. */
  rung: number;
  modifierLabel: string;
  /** Display-only points for clearing this phase. */
  displayPoints: number;
}

export interface RaidDef {
  id: string;
  /** 1-based raid number; raids unlock in order. */
  raid: number;
  title: string;
  subtitle: string;
  description: string;
  recommended: string;
  phases: RaidPhase[];
  /** Display-only title for a full clear. Grants nothing. */
  rewardTitle: string;
  /** Clear-time rank thresholds in ms (S / A / B; slower clears rank C). */
  rankThresholdsMs: { S: number; A: number; B: number };
}

interface PhaseSeed {
  title: string;
  rung: number;
  attunement: ElementDomain;
}

function buildPhases(raidId: string, seeds: PhaseSeed[]): RaidPhase[] {
  return seeds.map((seed, i) => {
    const rung = ARENA_RUNGS[seed.rung - 1];
    return {
      phase: i + 1,
      id: `${raidId}-phase-${i + 1}`,
      title: seed.title,
      opponentId: rung.opponentId,
      stageId: rung.stageId,
      attunement: seed.attunement,
      rung: rung.rung,
      modifierLabel: rung.modifierLabel,
      displayPoints: rung.basePoints,
    };
  });
}

export const RAIDS: RaidDef[] = [
  {
    id: 'warden-unbound',
    raid: 1,
    title: 'Tower Warden Unbound',
    subtitle: 'World Boss • Tower 01',
    description:
      'The Corrupted Tower Warden breaks its housing and fights through three shells. '
      + 'Bring your party: their orders are real tactics here, on one shared cooldown.',
    recommended: 'Recommended after Book One / Arena rung 5. Open to everyone — endgame tuning, no hard gate.',
    phases: buildPhases('warden-unbound', [
      { title: 'Phase I — Dojo Shell', rung: 5, attunement: 'wind' },
      { title: 'Phase II — Cipher Hologram Intercept', rung: 4, attunement: 'water' },
      { title: 'Phase III — Sleevebound Core', rung: 8, attunement: 'earth' },
    ]),
    rewardTitle: 'Warden Unbound — Raid Clear',
    rankThresholdsMs: { S: 5 * 60_000, A: 7 * 60_000, B: 10 * 60_000 },
  },
  {
    id: 'cipher-prime-protocol',
    raid: 2,
    title: 'Cipher Prime Protocol',
    subtitle: 'World Boss • Rebind Rooftop',
    description:
      'Cipher runs a full-strength sparring protocol against you — hologram phases only; '
      + 'Cipher is Ajaye’s bonded ally, never a domain. Clear Raid I to unlock.',
    recommended: 'Recommended after a Raid I clear. Hologram phases hit harder and think faster.',
    phases: buildPhases('cipher-prime-protocol', [
      { title: 'Phase I — Sparring Hologram', rung: 4, attunement: 'water' },
      { title: 'Phase II — Prime Hologram', rung: 7, attunement: 'fire' },
      { title: 'Phase III — Sleevebound Core', rung: 8, attunement: 'wind' },
    ]),
    rewardTitle: 'Prime Protocol — Raid Clear',
    rankThresholdsMs: { S: 5 * 60_000, A: 7 * 60_000, B: 10 * 60_000 },
  },
  {
    id: 'sleevebound-world-boss',
    raid: 3,
    title: 'Sleevebound World Boss',
    subtitle: 'World Boss • Tower Spire',
    description:
      'Every heavy shell at once: Warden frame, Prime hologram, Sleevebound core. '
      + 'The endgame examination. Clear Raid II to unlock.',
    recommended: 'Recommended for Sleevebound difficulty / NG+ veterans. Party tactics are not optional.',
    phases: buildPhases('sleevebound-world-boss', [
      { title: 'Phase I — Warden Frame', rung: 6, attunement: 'earth' },
      { title: 'Phase II — Prime Hologram', rung: 7, attunement: 'fire' },
      { title: 'Phase III — Sleevebound Core', rung: 8, attunement: 'wind' },
    ]),
    rewardTitle: 'Sleevebound World Boss — Raid Clear',
    rankThresholdsMs: { S: 6 * 60_000, A: 8 * 60_000, B: 11 * 60_000 },
  },
];

export function raidById(id: unknown): RaidDef | null {
  return RAIDS.find((r) => r.id === id) ?? null;
}

/** Replay/ghost stage index: raid and phase packed so ghosts never cross raids. */
export function raidStageIndex(raid: RaidDef, phase: number): number {
  return raid.raid * 10 + Math.min(9, Math.max(1, Math.floor(phase) || 1));
}

// --- Scaling ---

/** Fighting-engine caps (FiveSleevesEngine.startFightMatch clamps to these). */
export const RAID_HP_MULTIPLIER_CAP = 2.5;
export const RAID_DAMAGE_MULTIPLIER_CAP = 2;
export const RAID_AGGRO_CAP = 0.2;
/** Start-energy bonus when the fighter's domain matches the phase attunement. */
export const RAID_ATTUNEMENT_ENERGY_BONUS = 15;

export interface RaidPhaseModifiers {
  p2HpMultiplier: number;
  p2DamageMultiplier: number;
  aiAggroBonus: number;
  timerSeconds: number;
  p1StartEnergy: number;
  /** Uncapped HP multiplier, so the lobby can say when the cap bites. */
  rawHpMultiplier: number;
  hpCapped: boolean;
  attunementMatched: boolean;
  /** Player-facing one-line summary of the effective scaling. */
  label: string;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Effective modifiers for one phase. `ngTier` is clamped to the tier the
 * player has earned (`earnedNgTier`) as well as the prestige cap, so a
 * forged selection can never scale past what was unlocked.
 */
export function raidPhaseModifiers(
  raid: RaidDef,
  phase: RaidPhase,
  difficulty: unknown,
  ngTier: unknown,
  earnedNgTier: unknown,
  playerDomain: unknown,
): RaidPhaseModifiers {
  const rung = ARENA_RUNGS[phase.rung - 1];
  const profile = difficultyProfile(difficulty);
  const tier = Math.min(clampPrestigeTier(ngTier), clampPrestigeTier(earnedNgTier));
  // Damped factors: difficulty HP at half strength, NG+ at +10% HP /
  // +7% attack per tier (prestige.ts story values are far larger).
  const difficultyHpFactor = 1 + (profile.enemyHpMult - 1) * 0.5;
  const ngHpFactor = 1 + 0.1 * tier;
  const ngAttackFactor = 1 + 0.07 * tier;
  const raidBase = 1 + (raid.raid - 1) * 0.1;
  const rawHpMultiplier = round2(
    rung.p2HpMultiplier * difficultyHpFactor * ngHpFactor * raidBase,
  );
  const p2HpMultiplier = Math.min(RAID_HP_MULTIPLIER_CAP, rawHpMultiplier);
  const rawDamageMultiplier = round2(profile.enemyAttackMult * ngAttackFactor);
  const p2DamageMultiplier = round2(Math.min(
    RAID_DAMAGE_MULTIPLIER_CAP,
    Math.max(0.5, rawDamageMultiplier),
  ));
  const aiAggroBonus = round2(Math.min(
    RAID_AGGRO_CAP,
    rung.aiAggroBonus + Math.min(0.06, tier * 0.01),
  ));
  const attunementMatched = playerDomain === phase.attunement;
  const p1StartEnergy = Math.min(
    100,
    rung.p1StartEnergy + (attunementMatched ? RAID_ATTUNEMENT_ENERGY_BONUS : 0),
  );
  const hpCapped = rawHpMultiplier > RAID_HP_MULTIPLIER_CAP;
  const damageCapped = rawDamageMultiplier > RAID_DAMAGE_MULTIPLIER_CAP;
  const label = `Boss HP ×${p2HpMultiplier.toFixed(2)}${hpCapped ? ` (capped; raw ×${rawHpMultiplier.toFixed(2)})` : ''}`
    + ` · boss damage ×${p2DamageMultiplier.toFixed(2)}${damageCapped ? ` (capped; raw ×${rawDamageMultiplier.toFixed(2)})` : ''} · ${rung.timerSeconds}s rounds`
    + ` · ${profile.label}${tier > 0 ? ` · NG+${tier}` : ''}`
    + (attunementMatched ? ` · attunement matched (+${RAID_ATTUNEMENT_ENERGY_BONUS} start energy)` : '');
  return {
    p2HpMultiplier,
    p2DamageMultiplier,
    aiAggroBonus,
    timerSeconds: rung.timerSeconds,
    p1StartEnergy,
    rawHpMultiplier,
    hpCapped,
    attunementMatched,
    label,
  };
}

// --- Party tactics ---

export interface RaidPartyEffect {
  command: PartyCommand;
  kind: 'damage' | 'heal' | 'guard' | 'energy' | 'heal-energy' | 'none';
  /** Damage / HP healed / energy granted, per kind (guard: seconds). */
  amount: number;
  /** Energy granted alongside a heal (heal-energy only). */
  energyAmount: number;
  /** Shared tactical cooldown after any non-Free order, seconds. */
  cooldownSeconds: number;
  label: string;
}

/**
 * What one party order does in a raid, from the existing companion profiles:
 * Attack sums the party's difficulty-scaled bolt damage at raid weight,
 * Support is the medic patch, Hold is a guard window that halves incoming
 * boss damage, Follow/Regroup restore Sleeve energy (Regroup also patches
 * half), Free is a pure stance order with no cooldown. Unknown/empty party
 * still yields a small baseline so orders never silently do nothing.
 */
export function raidPartyEffect(
  command: PartyCommand,
  partyRoles: readonly string[],
  difficulty: unknown,
): RaidPartyEffect {
  const profile = difficultyProfile(difficulty);
  const cooldownSeconds = profile.supportCooldownSeconds + 6;
  const roles = partyRoles.length ? partyRoles : ['scout', 'medic', 'sentry'];
  switch (command) {
    case 'attack': {
      const volley = roles.reduce((sum, role) => sum + companionBoltDamage(role, profile.id), 0);
      const amount = Math.min(22, Math.max(4, Math.round(volley * 0.35)));
      return { command, kind: 'damage', amount, energyAmount: 0, cooldownSeconds, label: `Party volley — ${amount} damage to the boss` };
    }
    case 'support':
      return { command, kind: 'heal', amount: profile.supportHeal, energyAmount: 10, cooldownSeconds, label: `Medic patch — +${profile.supportHeal} HP, +10 energy` };
    case 'hold':
      return { command, kind: 'guard', amount: 6, energyAmount: 0, cooldownSeconds, label: 'Hold the line — incoming boss damage halved for 6s' };
    case 'follow':
      return { command, kind: 'energy', amount: 14, energyAmount: 14, cooldownSeconds, label: 'Formation cover — +14 Sleeve energy' };
    case 'regroup': {
      const amount = Math.ceil(profile.supportHeal / 2);
      return { command, kind: 'heal-energy', amount, energyAmount: 8, cooldownSeconds, label: `Regroup — +${amount} HP, +8 energy` };
    }
    case 'free':
    default:
      return { command: 'free', kind: 'none', amount: 0, energyAmount: 0, cooldownSeconds: 0, label: 'Free — party resumes normal duties (no tactical cooldown)' };
  }
}

// --- Records (personal bests) ---

export interface RaidBest {
  attempts: number;
  clears: number;
  /** Most phases cleared in one attempt, 0..phases. */
  bestPhasesCleared: number;
  /** Fastest full-clear time in ms; null until the first clear. */
  bestTimeMs: number | null;
  bestRank: RaidRank | null;
  /** Hardest difficulty cleared on, if any. */
  highestDifficultyCleared: DifficultyId | null;
  /** Highest NG+ tier cleared on (0 = base game). */
  highestNgTierCleared: number;
}

export interface RaidRecords {
  scope: 'local-device';
  raids: Record<string, RaidBest>;
}

export const EMPTY_RAID_BEST: RaidBest = {
  attempts: 0, clears: 0, bestPhasesCleared: 0, bestTimeMs: null,
  bestRank: null, highestDifficultyCleared: null, highestNgTierCleared: 0,
};

export const EMPTY_RAID_RECORDS: RaidRecords = { scope: 'local-device', raids: {} };

export const RAID_KEY = 'sleeves-threejs.raid.v1';

const RANKS: readonly RaidRank[] = ['S', 'A', 'B', 'C', 'D', 'E', 'F'];
const DIFFICULTY_ORDER: readonly DifficultyId[] = ['easy', 'normal', 'hard', 'sleevebound'];
const MAX_RUN_MS = 4 * 60 * 60_000;

function clampInt(v: unknown, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

export function sanitizeRaidBest(raw: unknown, raid: RaidDef): RaidBest {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<RaidBest>;
  const clears = clampInt(r.clears, 0, 100000);
  const attempts = Math.max(clears, clampInt(r.attempts, 0, 100000));
  const bestTimeRaw = Number(r.bestTimeMs);
  return {
    attempts,
    clears,
    bestPhasesCleared: clears > 0
      ? raid.phases.length
      : clampInt(r.bestPhasesCleared, 0, raid.phases.length),
    bestTimeMs: clears > 0 && Number.isFinite(bestTimeRaw) && bestTimeRaw >= 1000
      ? Math.min(MAX_RUN_MS, Math.floor(bestTimeRaw))
      : null,
    bestRank: attempts > 0 && RANKS.includes(r.bestRank as RaidRank)
      ? (r.bestRank as RaidRank)
      : null,
    highestDifficultyCleared: clears > 0 && isDifficultyId(r.highestDifficultyCleared)
      ? r.highestDifficultyCleared
      : null,
    highestNgTierCleared: clears > 0 ? clampPrestigeTier(r.highestNgTierCleared) : 0,
  };
}

/** Allowlist sanitiser: unknown raid ids and corrupt values never survive. */
export function sanitizeRaidRecords(raw: unknown): RaidRecords {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<RaidRecords>;
  const source = (r.raids && typeof r.raids === 'object' ? r.raids : {}) as Record<string, unknown>;
  const raids: Record<string, RaidBest> = {};
  for (const raid of RAIDS) {
    if (source[raid.id] !== undefined) raids[raid.id] = sanitizeRaidBest(source[raid.id], raid);
  }
  return { scope: 'local-device', raids };
}

/** Minimal shape check for the save-bundle slot (deep sanitising on load). */
export function isRaidSave(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && typeof (value as { raids?: unknown }).raids === 'object'
    && (value as { raids?: unknown }).raids !== null
    && !Array.isArray((value as { raids?: unknown }).raids);
}

export interface RaidRecordsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadRaidRecords(storage: Pick<Storage, 'getItem'> = localStorage): RaidRecords {
  try { return sanitizeRaidRecords(JSON.parse(storage.getItem(RAID_KEY) ?? 'null')); }
  catch { return sanitizeRaidRecords(null); }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveRaidRecords(s: RaidRecords, storage: RaidRecordsStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizeRaidRecords(s));
    storage.setItem(RAID_KEY, text);
    return storage.getItem(RAID_KEY) === text;
  } catch { return false; }
}

export function raidRecordsStatesEqual(a: RaidRecords, b: RaidRecords): boolean {
  return JSON.stringify(sanitizeRaidRecords(a)) === JSON.stringify(sanitizeRaidRecords(b));
}

export type RaidRecordsCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One change as a transaction: a stale tab refuses and hands back the
 *  stored slot instead of erasing another tab's progress; a failed or
 *  silent write hands back `base`, so nothing is announced as banked
 *  when a reload would lose it. Host adopts `state` in every outcome
 *  (and may replay its one real event onto a stale slot once). */
export function commitRaidRecordsChange({ base, next, storage }: {
  base: RaidRecords;
  next: RaidRecords;
  storage?: RaidRecordsStorage;
}): { status: RaidRecordsCommitStatus; state: RaidRecords } {
  const stored = loadRaidRecords(storage);
  if (!raidRecordsStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveRaidRecords(next, storage)) {
    return { status: 'write-failed', state: sanitizeRaidRecords(base) };
  }
  return { status: 'saved', state: sanitizeRaidRecords(next) };
}


export function resetRaidRecords(): RaidRecords {
  return { scope: 'local-device', raids: {} };
}

export function raidBest(records: RaidRecords, raid: RaidDef): RaidBest {
  return sanitizeRaidRecords(records).raids[raid.id] ?? { ...EMPTY_RAID_BEST };
}

/** Raids unlock in order: raid N needs a clear of raid N-1. Raid I is open. */
export function raidUnlocked(records: RaidRecords, raid: RaidDef): boolean {
  if (raid.raid <= 1) return true;
  const prev = RAIDS[raid.raid - 2];
  return raidBest(records, prev).clears > 0;
}

export function totalRaidClears(records: RaidRecords): number {
  return RAIDS.reduce((sum, raid) => sum + raidBest(records, raid).clears, 0);
}

/** Rank for one finished attempt; partial attempts can never outrank a clear. */
export function raidRank(raid: RaidDef, phasesCleared: number, elapsedMs: number): RaidRank {
  const cleared = clampInt(phasesCleared, 0, raid.phases.length);
  if (cleared >= raid.phases.length) {
    if (elapsedMs <= raid.rankThresholdsMs.S) return 'S';
    if (elapsedMs <= raid.rankThresholdsMs.A) return 'A';
    if (elapsedMs <= raid.rankThresholdsMs.B) return 'B';
    return 'C';
  }
  if (cleared >= raid.phases.length - 1) return 'D';
  if (cleared >= 1) return 'E';
  return 'F';
}

/** Display-only points: cleared phases + clear time bonus. Never scaled. */
export function raidDisplayPoints(raid: RaidDef, phasesCleared: number, elapsedMs: number): number {
  const cleared = clampInt(phasesCleared, 0, raid.phases.length);
  const phasePoints = raid.phases.slice(0, cleared).reduce((sum, p) => sum + p.displayPoints, 0);
  if (cleared < raid.phases.length) return phasePoints;
  const minutesUnderPar = Math.max(0, Math.floor(raid.rankThresholdsMs.B / 60_000) - Math.floor(elapsedMs / 60_000));
  return phasePoints + minutesUnderPar * 25;
}

export interface RaidRunOutcome {
  raidId: string;
  phasesCleared: number;
  elapsedMs: number;
  difficulty: DifficultyId;
  ngTier: number;
}

export interface RaidRunResult {
  records: RaidRecords;
  raid: RaidDef;
  phasesCleared: number;
  totalPhases: number;
  elapsedMs: number;
  completed: boolean;
  rank: RaidRank;
  displayPoints: number;
  /** Display-only title on a clear; null on a wipe. */
  rewardTitle: string | null;
  difficulty: DifficultyId;
  ngTier: number;
  isNewBestTime: boolean;
  isNewBestProgress: boolean;
  isNewBestRank: boolean;
  /** Next raid newly unlocked by this clear, if any. */
  unlockedRaid: RaidDef | null;
}

/**
 * Bank one finished attempt. Pure: returns the next records, never mutates
 * input. Unknown or still-locked raids are refused (records returned
 * sanitised, attempt uncounted) so a forged result cannot skip the order.
 * Abandoned attempts are never passed here and so never counted.
 */
export function recordRaidRun(prev: RaidRecords, outcome: RaidRunOutcome): RaidRunResult | null {
  const raid = raidById(outcome.raidId);
  if (!raid) return null;
  const records = sanitizeRaidRecords(prev);
  if (!raidUnlocked(records, raid)) return null;
  const before = raidBest(records, raid);
  const phasesCleared = clampInt(outcome.phasesCleared, 0, raid.phases.length);
  const elapsedMs = clampInt(outcome.elapsedMs, 0, MAX_RUN_MS);
  const difficulty = isDifficultyId(outcome.difficulty) ? outcome.difficulty : 'normal';
  const ngTier = clampPrestigeTier(outcome.ngTier);
  const completed = phasesCleared >= raid.phases.length;
  const rank = raidRank(raid, phasesCleared, elapsedMs);
  const isNewBestTime = completed && (before.bestTimeMs === null || elapsedMs < before.bestTimeMs);
  const nextRank = !before.bestRank || RANKS.indexOf(rank) < RANKS.indexOf(before.bestRank)
    ? rank
    : before.bestRank;
  const harderClear = completed && (
    !before.highestDifficultyCleared
    || DIFFICULTY_ORDER.indexOf(difficulty) > DIFFICULTY_ORDER.indexOf(before.highestDifficultyCleared)
  );
  const next: RaidBest = {
    attempts: before.attempts + 1,
    clears: before.clears + (completed ? 1 : 0),
    bestPhasesCleared: Math.max(before.bestPhasesCleared, phasesCleared),
    bestTimeMs: isNewBestTime ? elapsedMs : before.bestTimeMs,
    bestRank: nextRank,
    highestDifficultyCleared: harderClear ? difficulty : before.highestDifficultyCleared,
    highestNgTierCleared: completed
      ? Math.max(before.highestNgTierCleared, ngTier)
      : before.highestNgTierCleared,
  };
  const nextRecords: RaidRecords = {
    scope: 'local-device',
    raids: { ...records.raids, [raid.id]: next },
  };
  const nextRaid = RAIDS[raid.raid] ?? null;
  return {
    records: nextRecords,
    raid,
    phasesCleared,
    totalPhases: raid.phases.length,
    elapsedMs,
    completed,
    rank,
    displayPoints: raidDisplayPoints(raid, phasesCleared, elapsedMs),
    rewardTitle: completed ? raid.rewardTitle : null,
    difficulty,
    ngTier,
    isNewBestTime,
    isNewBestProgress: phasesCleared > before.bestPhasesCleared,
    isNewBestRank: nextRank !== before.bestRank,
    unlockedRaid: completed && before.clears === 0 ? nextRaid : null,
  };
}

/**
 * Canon isolation, shared with Boss Rush: a legacy 'cipher' sleeve enters
 * attuned to Wind; the saved character itself is left untouched.
 */
export function raidFighterConfig(config: CharacterConfig): CharacterConfig {
  return bossRushFighterConfig(config);
}

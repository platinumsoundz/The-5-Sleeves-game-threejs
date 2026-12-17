// New Game+ / Prestige: replay Book One against harder story enemies.
//
// What carries into NG+: the player's build (level, skills, modules,
// weapons, upgrades — kept by the engine), their custom-character cosmetics
// (the saved character is never wiped; a snapshot is recorded here), every
// achievement earned so far (snapshotted here because achievements are
// otherwise derived from story stats that NG+ resets), and personal bests
// (kept in their own slot, merged here so they can never regress).
// What resets: story chapter progress only — pylons, Warden, tower,
// position and the quest counters.
//
// Rewards are display-only titles on this device. They grant nothing, buy
// nothing, and never map to credits or any paid balance. Enemy XP/Shard
// payouts are deliberately NOT scaled up: prestige is harder, not richer.
//
// Save safety: prestige lives in its own slot and is also mirrored as an
// optional `prestigeTier` field on the story save. Old story saves without
// that field load as tier 0 (or the prestige slot's tier, if one exists);
// corrupt values in either place are clamped/ignored, never fatal. Loading
// takes the higher of the two tiers so a crash between the two writes can
// never lose a prestige.
import type { CharacterConfig, ElementDomain, PlayerStats } from '../types/game';
import { ACHIEVEMENTS } from './presentation';
import { EMPTY_BESTS, sanitizeBests, type PersonalBests } from './style-bests-photo';
import { loadStorySave } from './unifiedStore';

export const PRESTIGE_KEY = 'sleeves-threejs.prestige.v1';
/** Legacy story-save key; the save now lives in the unified store
 *  (unifiedStore.ts sections.save) and migrates from this key once. */
export const STORY_SAVE_STORAGE_KEY = 'five_sleeves_story_save_v2';
export const MAX_PRESTIGE_TIER = 10;

/** Selectable Sleeve domains. Cipher is a distinct ally, not a domain. */
const SELECTABLE_DOMAINS: readonly ElementDomain[] = ['wind', 'water', 'earth', 'fire'];

export interface PrestigeCosmetics {
  characterName: string;
  bodyModel: string;
  hairModel: string;
  weaponModel: string;
  outfitColor: string;
  skinTone: string;
  sleeveDomain: ElementDomain;
}

export interface PrestigeState {
  scope: 'local-device';
  version: 1;
  /** Current NG+ tier, 0 (first run) .. MAX_PRESTIGE_TIER. */
  tier: number;
  /** Highest tier ever reached on this device. */
  highestTier: number;
  /** How many times the player has prestiged. */
  prestiges: number;
  /** Achievement ids carried across NG+ resets. */
  carriedAchievementIds: string[];
  /** Cosmetics snapshot from the most recent prestige, if any. */
  carriedCosmetics: PrestigeCosmetics | null;
  /** Personal-bests snapshot, merged (max) at every prestige. */
  bestsSnapshot: PersonalBests;
  lastPrestigedAt: string | null;
}

export const EMPTY_PRESTIGE: PrestigeState = {
  scope: 'local-device',
  version: 1,
  tier: 0,
  highestTier: 0,
  prestiges: 0,
  carriedAchievementIds: [],
  carriedCosmetics: null,
  bestsSnapshot: { ...EMPTY_BESTS },
  lastPrestigedAt: null,
};

export interface PrestigeReward {
  tier: number;
  /** Display-only title shown in the menu/panel. Grants nothing. */
  title: string;
  blurb: string;
}

export const PRESTIGE_REWARDS: PrestigeReward[] = [
  { tier: 1, title: 'Rebind Walker', blurb: 'Walked Book One a second time, against a harder sector.' },
  { tier: 2, title: 'Ashlands Veteran', blurb: 'The ash remembers your footsteps now.' },
  { tier: 3, title: 'Circuit Adept', blurb: 'Three turns around the tower circuit.' },
  { tier: 4, title: 'Four-Domain Keeper', blurb: 'Wind, Water, Earth and Fire, aligned again and again.' },
  { tier: 5, title: 'Warden\'s Regret', blurb: 'The Tower Warden has started checking over its shoulder.' },
  { tier: 6, title: 'Harmonic Anchor', blurb: 'Holding the sector together, repeatedly, by hand.' },
  { tier: 7, title: 'Cipher\'s Witness', blurb: 'Cipher has watched every loop. She approves of the persistence.' },
  { tier: 8, title: 'Towerbound', blurb: 'Bound to Tower 01 by choice, not by collapse.' },
  { tier: 9, title: 'Sleevebound Eternal', blurb: 'One loop from the end of the ladder.' },
  { tier: 10, title: 'Rebind Legend', blurb: 'The sector tells stories about you now. Display-only, forever.' },
];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function clampPrestigeTier(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(MAX_PRESTIGE_TIER, Math.max(0, Math.floor(n)));
}

const KNOWN_ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map((a) => a.id));

export function sanitizeAchievementIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const id of raw) {
    if (typeof id === 'string' && KNOWN_ACHIEVEMENT_IDS.has(id) && !out.includes(id)) {
      out.push(id);
    }
  }
  return out.slice(0, ACHIEVEMENTS.length);
}

/** Union of carried + currently-derived achievement ids (known ids only). */
export function mergeAchievementIds(carried: readonly string[], derived: readonly string[]): string[] {
  return sanitizeAchievementIds([...carried, ...derived]);
}

function cleanString(v: unknown, max = 120): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function sanitizeCosmetics(raw: unknown): PrestigeCosmetics | null {
  if (!isRecord(raw)) return null;
  const characterName = cleanString(raw.characterName, 60);
  const bodyModel = cleanString(raw.bodyModel);
  if (!characterName || !bodyModel) return null;
  const outfitColor = cleanString(raw.outfitColor, 7);
  const skinTone = cleanString(raw.skinTone, 7);
  return {
    characterName,
    bodyModel,
    hairModel: cleanString(raw.hairModel) || 'none',
    weaponModel: cleanString(raw.weaponModel) || 'none',
    outfitColor: HEX_COLOR.test(outfitColor) ? outfitColor : '#27272a',
    skinTone: HEX_COLOR.test(skinTone) ? skinTone : '#8d5524',
    // Legacy 'cipher' sleeve values are never carried as a domain; the
    // saved character itself is left untouched, only this snapshot and
    // the NG+ deployment attune to Wind.
    sleeveDomain: SELECTABLE_DOMAINS.includes(raw.sleeveDomain as ElementDomain)
      ? (raw.sleeveDomain as ElementDomain)
      : 'wind',
  };
}

export function cosmeticsFromConfig(config: CharacterConfig): PrestigeCosmetics {
  return sanitizeCosmetics({
    characterName: config.name,
    bodyModel: config.bodyModel,
    hairModel: config.hairModel,
    weaponModel: config.weaponModel,
    outfitColor: config.outfitColor,
    skinTone: config.skinTone,
    sleeveDomain: config.sleeveDomain,
  }) ?? {
    characterName: 'Ajaye',
    bodyModel: 'procedural-ajaye',
    hairModel: 'procedural-curls',
    weaponModel: 'none',
    outfitColor: '#27272a',
    skinTone: '#8d5524',
    sleeveDomain: 'wind',
  };
}

/** Field-wise max of two bests records; neither input is mutated. */
export function mergeBests(a: PersonalBests, b: PersonalBests): PersonalBests {
  const left = sanitizeBests(a);
  const right = sanitizeBests(b);
  return sanitizeBests({
    scope: 'local-device',
    bestCombo: Math.max(left.bestCombo, right.bestCombo),
    bestStyleScore: Math.max(left.bestStyleScore, right.bestStyleScore),
    bestStyleRank: null, // recomputed by sanitizeBests from the score
    highestLevel: Math.max(left.highestLevel, right.highestLevel),
    mostDefeated: Math.max(left.mostDefeated, right.mostDefeated),
    longestWallRun: Math.max(left.longestWallRun, right.longestWallRun),
    arenaWins: Math.max(left.arenaWins, right.arenaWins),
  });
}

export function sanitizePrestige(raw: unknown): PrestigeState {
  const r = isRecord(raw) ? raw : {};
  const tier = clampPrestigeTier(r.tier);
  const highestTier = Math.max(tier, clampPrestigeTier(r.highestTier));
  const prestigesRaw = Number(r.prestiges);
  const lastRaw = cleanString(r.lastPrestigedAt, 40);
  return {
    scope: 'local-device',
    version: 1,
    tier,
    highestTier,
    prestiges: Math.max(
      highestTier,
      Number.isFinite(prestigesRaw) ? Math.min(100000, Math.max(0, Math.floor(prestigesRaw))) : 0,
    ),
    carriedAchievementIds: sanitizeAchievementIds(r.carriedAchievementIds),
    carriedCosmetics: sanitizeCosmetics(r.carriedCosmetics),
    bestsSnapshot: sanitizeBests(r.bestsSnapshot),
    lastPrestigedAt: lastRaw && !Number.isNaN(Date.parse(lastRaw)) ? lastRaw : null,
  };
}

/**
 * Migration rule for the tier itself: the higher of the prestige slot and
 * the story save's optional prestigeTier. Missing/corrupt in either place
 * counts as 0, so pre-prestige saves load unchanged.
 */
export function migratePrestigeTier(rawStorySave: unknown, rawPrestige: unknown): number {
  const storyTier = isRecord(rawStorySave) ? clampPrestigeTier(rawStorySave.prestigeTier) : 0;
  const slotTier = isRecord(rawPrestige) ? clampPrestigeTier(rawPrestige.tier) : 0;
  return Math.max(storyTier, slotTier);
}

export interface PrestigeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?: (key: string) => void;
}

function readJson(storage: PrestigeStorage, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null; // corrupt slot: treated as absent, never fatal
  }
}

export function loadPrestige(storage: PrestigeStorage = localStorage): PrestigeState {
  const rawPrestige = readJson(storage, PRESTIGE_KEY);
  const state = sanitizePrestige(rawPrestige);
  const tier = migratePrestigeTier(loadStorySave(storage), rawPrestige);
  if (tier === state.tier) return state;
  return {
    ...state,
    tier,
    highestTier: Math.max(state.highestTier, tier),
    prestiges: Math.max(state.prestiges, tier),
  };
}

/** Returns false when storage is unavailable (quota/private mode)
 *  or the write does not read back — silent no-op never looks saved. */
export function savePrestige(state: PrestigeState, storage: PrestigeStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizePrestige(state));
    storage.setItem(PRESTIGE_KEY, text);
    return storage.getItem(PRESTIGE_KEY) === text;
  } catch {
    return false;
  }
}

export function prestigeStatesEqual(a: PrestigeState, b: PrestigeState): boolean {
  return JSON.stringify(sanitizePrestige(a)) === JSON.stringify(sanitizePrestige(b));
}

/**
 * Union/max merge of two prestige records: tier, highest tier and
 * prestige count keep the maximum, carried achievements union,
 * bests snapshot field-max merges, cosmetics/last-prestiged follow
 * the higher tier (later timestamp on a tie). A stale tab banking
 * a prestige can never regress another tab's tier or carried set.
 */
export function mergePrestigeStates(a: PrestigeState, b: PrestigeState): PrestigeState {
  const left = sanitizePrestige(a);
  const right = sanitizePrestige(b);
  const winner = right.tier > left.tier
    || (right.tier === left.tier
      && (right.lastPrestigedAt ?? '') > (left.lastPrestigedAt ?? ''))
    ? right : left;
  return sanitizePrestige({
    scope: 'local-device',
    version: 1,
    tier: Math.max(left.tier, right.tier),
    highestTier: Math.max(left.highestTier, right.highestTier),
    prestiges: Math.max(left.prestiges, right.prestiges),
    carriedAchievementIds: mergeAchievementIds(
      left.carriedAchievementIds, right.carriedAchievementIds),
    carriedCosmetics: winner.carriedCosmetics
      ?? (winner === left ? right.carriedCosmetics : left.carriedCosmetics),
    bestsSnapshot: mergeBests(left.bestsSnapshot, right.bestsSnapshot),
    lastPrestigedAt: winner.lastPrestigedAt
      ?? (winner === left ? right.lastPrestigedAt : left.lastPrestigedAt),
  });
}

export type PrestigeCommitStatus = 'saved' | 'write-failed';

/** One prestige banking as a transaction: stale base union-merges
 *  with the stored slot; failed write hands back the merged state
 *  for the session and reports write-failed (tier still mirrors in
 *  the story checkpoint, as the host already notes). */
export function commitPrestigeChange({ base, next, storage = localStorage }: {
  base: PrestigeState;
  next: PrestigeState;
  storage?: PrestigeStorage;
}): { status: PrestigeCommitStatus; state: PrestigeState } {
  const stored = loadPrestige(storage);
  const final = prestigeStatesEqual(stored, base)
    ? sanitizePrestige(next)
    : mergePrestigeStates(stored, next);
  return savePrestige(final, storage)
    ? { status: 'saved', state: final }
    : { status: 'write-failed', state: final };
}

export interface PrestigeScaling {
  tier: number;
  hpMultiplier: number;
  attackMultiplier: number;
  speedMultiplier: number;
  label: string;
}

/** Harder story enemies per tier. Tier 0 is exactly the base game. */
export function prestigeScaling(rawTier: unknown): PrestigeScaling {
  const tier = clampPrestigeTier(rawTier);
  const hpMultiplier = Math.round((1 + 0.35 * tier) * 100) / 100;
  const attackMultiplier = Math.round((1 + 0.22 * tier) * 100) / 100;
  const speedMultiplier = Math.min(1.4, Math.round((1 + 0.04 * tier) * 100) / 100);
  return {
    tier,
    hpMultiplier,
    attackMultiplier,
    speedMultiplier,
    label: tier === 0
      ? 'Standard sector — no prestige scaling.'
      : `NG+${tier}: enemy HP ×${hpMultiplier.toFixed(2)}, attack ×${attackMultiplier.toFixed(2)}, speed ×${speedMultiplier.toFixed(2)}.`,
  };
}

export interface EnemyBaseStats {
  maxHp: number;
  attackPower: number;
  speed: number;
}

/**
 * Scale one enemy from its BASE stats (never from already-scaled values,
 * so re-applying a tier is idempotent). Corrupt base values fall back to
 * small positive defaults instead of producing NaN enemies.
 */
export function scaleEnemyStats(base: EnemyBaseStats, rawTier: unknown): EnemyBaseStats {
  const scaling = prestigeScaling(rawTier);
  const safe = (v: number, fallback: number) =>
    (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback);
  return {
    maxHp: Math.max(1, Math.round(safe(base.maxHp, 60) * scaling.hpMultiplier)),
    attackPower: Math.max(1, Math.round(safe(base.attackPower, 8) * scaling.attackMultiplier)),
    speed: Math.round(safe(base.speed, 2.8) * scaling.speedMultiplier * 100) / 100,
  };
}

export interface PrestigeEligibility {
  eligible: boolean;
  /** Human-readable unmet requirements, empty when eligible. */
  missing: string[];
}

/**
 * NG+ unlocks once Book One is finished: Warden defeated AND Tower 01
 * stabilised. At the tier cap there is nowhere further to prestige.
 */
export function prestigeEligibility(
  stats: Pick<PlayerStats, 'bossDefeated' | 'towerStabilized'>,
  rawTier: unknown,
): PrestigeEligibility {
  const missing: string[] = [];
  if (!stats.bossDefeated) missing.push('Defeat the Corrupted Tower Warden');
  if (!stats.towerStabilized) missing.push('Stabilise Rebind Tower 01');
  if (clampPrestigeTier(rawTier) >= MAX_PRESTIGE_TIER) {
    missing.push(`Already at the maximum prestige tier (NG+${MAX_PRESTIGE_TIER})`);
  }
  return { eligible: missing.length === 0, missing };
}

export function earnedPrestigeRewards(highestTier: unknown): PrestigeReward[] {
  const highest = clampPrestigeTier(highestTier);
  return PRESTIGE_REWARDS.filter((r) => r.tier <= highest);
}

export function nextPrestigeReward(rawTier: unknown): PrestigeReward | null {
  const tier = clampPrestigeTier(rawTier);
  return PRESTIGE_REWARDS.find((r) => r.tier === tier + 1) ?? null;
}

export function prestigeTitle(rawTier: unknown): string {
  const tier = clampPrestigeTier(rawTier);
  if (tier === 0) return 'Book One';
  return PRESTIGE_REWARDS[tier - 1].title;
}

export function prestigeSummary(state: PrestigeState): string {
  const s = sanitizePrestige(state);
  if (s.tier === 0) return 'Finish Book One to unlock New Game+.';
  return `NG+${s.tier} • ${prestigeTitle(s.tier)} • ${prestigeScaling(s.tier).label.split(': ')[1] ?? ''}`.trim();
}

export interface PrestigeCarryInput {
  /** Achievement ids unlocked right now (unioned with previously carried). */
  achievementIds: readonly string[];
  /** Current custom character; its cosmetics are snapshotted/carried. */
  cosmetics: CharacterConfig | null;
  /** Current personal bests; merged so the snapshot never regresses. */
  bests: PersonalBests;
  now?: Date;
}

/**
 * Bank one prestige. Pure: returns the next state, never mutates input.
 * At the tier cap the state is returned sanitised and unchanged, so a
 * forged/duplicate call can never push past MAX_PRESTIGE_TIER.
 */
export function recordPrestige(prev: PrestigeState, input: PrestigeCarryInput): PrestigeState {
  const s = sanitizePrestige(prev);
  if (s.tier >= MAX_PRESTIGE_TIER) return s;
  const tier = s.tier + 1;
  return {
    scope: 'local-device',
    version: 1,
    tier,
    highestTier: Math.max(s.highestTier, tier),
    prestiges: s.prestiges + 1,
    carriedAchievementIds: mergeAchievementIds(s.carriedAchievementIds, input.achievementIds),
    carriedCosmetics: input.cosmetics ? cosmeticsFromConfig(input.cosmetics) : s.carriedCosmetics,
    bestsSnapshot: mergeBests(s.bestsSnapshot, input.bests),
    lastPrestigedAt: (input.now ?? new Date()).toISOString(),
  };
}

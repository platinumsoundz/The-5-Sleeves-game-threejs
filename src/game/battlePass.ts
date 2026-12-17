// Battle pass / season pass — DISPLAY-ONLY preview shell.
//
// The pass is tied to the existing seasonal festival calendar
// (seasonal.ts): the current festival when one is running, otherwise the
// next one as a preview. Tier progress is derived from records the game
// already keeps — achievements, Arena Ladder, Boss Rush, New Game+
// prestige, seasonal badges, daily-login claims and the live festival's
// objectives — never from a stored points balance, so there is no
// currency to spend, top up or forge into value.
//
// There is exactly one claimable track and it is free. A second
// "preview track" is shown locked for display only: it has no claim
// path, no price, no purchase and no checkout, and its tier ids are
// rejected by the sanitiser, so a hand-edited or imported slot can
// never mark a preview reward claimed. Claiming a free tier only
// records a display plaque for that season instance on this device; it
// grants no gameplay stats, no coins/credits, no XP and no unlock —
// the referenced cosmetic/title still unlocks and equips through the
// Wardrobe by its own milestone (see wardrobe.ts).
//
// Canon guards: seasons are the four domain festivals only (Wind,
// Water, Earth, Fire). Cipher is a distinct ally, never a domain and
// never a pass reward identity; "Dark" appears only inside an existing
// cosmetic's Darkness-spirit identity copy (Dark reserved for Kael only), never as a
// fifth domain or power source. Ajaye's canon look is untouched.
import { ACHIEVEMENTS } from './presentation';
import { SEASONAL_EVENTS, type SeasonalWindow } from './seasonal';
import {
  cosmeticById, sanitizeMilestones,
  type CosmeticDef, type WardrobeMilestones,
} from './wardrobe';

export const BATTLE_PASS_KEY = 'sleeves-threejs.battle-pass.v1';

/** One free-track tier. `cosmeticId` references an existing wardrobe
 *  cosmetic/title id — the pass displays it, it does not grant it. */
export interface BattlePassTier {
  id: string;
  tier: number;
  /** Derived season points needed to reach this tier. */
  pointsRequired: number;
  cosmeticId: string;
  plaque: string;
}

export const BATTLE_PASS_TIERS: BattlePassTier[] = [
  { id: 'tier-1', tier: 1, pointsRequired: 20, cosmeticId: 'outfit-gale', plaque: 'First Circuit Plaque' },
  { id: 'tier-2', tier: 2, pointsRequired: 45, cosmeticId: 'palette-four-domains', plaque: 'Four Domains Plaque' },
  { id: 'tier-3', tier: 3, pointsRequired: 75, cosmeticId: 'aura-circuit', plaque: 'Circuit Ring Plaque' },
  { id: 'tier-4', tier: 4, pointsRequired: 110, cosmeticId: 'banner-gale', plaque: 'Gale Banner Plaque' },
  { id: 'tier-5', tier: 5, pointsRequired: 150, cosmeticId: 'title-warden', plaque: 'Warden Down Plaque' },
  { id: 'tier-6', tier: 6, pointsRequired: 195, cosmeticId: 'palette-ember', plaque: 'Ember Festival Plaque' },
  { id: 'tier-7', tier: 7, pointsRequired: 245, cosmeticId: 'aura-tide', plaque: 'Tide Lanterns Plaque' },
  { id: 'tier-8', tier: 8, pointsRequired: 300, cosmeticId: 'banner-stone', plaque: 'Stone Festival Plaque' },
  { id: 'tier-9', tier: 9, pointsRequired: 360, cosmeticId: 'outfit-warden-shadow', plaque: 'Shadow Weave Plaque' },
  { id: 'tier-10', tier: 10, pointsRequired: 400, cosmeticId: 'title-champion', plaque: 'Sleevebound Champion Plaque' },
];

/**
 * Locked preview track: display only. These ids deliberately do not
 * exist in BATTLE_PASS_TIERS, so sanitize/claim can never accept them.
 * There is no way to buy, unlock or claim this track in this build.
 */
export const BATTLE_PASS_PREVIEW_TIERS: BattlePassTier[] = [
  { id: 'preview-tier-1', tier: 1, pointsRequired: 20, cosmeticId: 'outfit-circuit', plaque: 'Preview Plaque I' },
  { id: 'preview-tier-3', tier: 3, pointsRequired: 75, cosmeticId: 'aura-golden-mist', plaque: 'Preview Plaque III' },
  { id: 'preview-tier-5', tier: 5, pointsRequired: 150, cosmeticId: 'palette-prestige', plaque: 'Preview Plaque V' },
  { id: 'preview-tier-8', tier: 8, pointsRequired: 300, cosmeticId: 'banner-circuit-adept', plaque: 'Preview Plaque VIII' },
  { id: 'preview-tier-10', tier: 10, pointsRequired: 400, cosmeticId: 'title-rush-champion', plaque: 'Preview Plaque X' },
];

const FREE_TIER_IDS = new Set(BATTLE_PASS_TIERS.map((t) => t.id));
const TIER_ORDER = new Map(BATTLE_PASS_TIERS.map((t, i) => [t.id, i]));

/** Records snapshot the derivation reads: the shared wardrobe milestones
 *  plus daily-login claims and live festival objective progress. */
export interface BattlePassRecords extends WardrobeMilestones {
  dailyTotalClaims: number;
  /** Completed objectives in the live festival (0 when none is running). */
  seasonalObjectivesComplete: number;
  seasonalObjectivesTotal: number;
}

export const EMPTY_BATTLE_PASS_RECORDS: BattlePassRecords = {
  achievementIds: [],
  arenaHighestCleared: 0,
  bossRushBestBossesCleared: 0,
  bossRushClears: 0,
  prestigeHighestTier: 0,
  seasonalBadges: [],
  dailyTotalClaims: 0,
  seasonalObjectivesComplete: 0,
  seasonalObjectivesTotal: 0,
};

function clampCount(v: unknown, max: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.floor(n)) : 0;
}

/** Missing/corrupt/forged record values count as "not earned yet" and
 *  every source is capped, so no single record can max the pass. */
export function sanitizeBattlePassRecords(
  raw: Partial<BattlePassRecords> | null | undefined,
): BattlePassRecords {
  const r = raw ?? EMPTY_BATTLE_PASS_RECORDS;
  const milestones = sanitizeMilestones(r);
  const objectivesTotal = clampCount(r.seasonalObjectivesTotal, 3);
  return {
    ...milestones,
    dailyTotalClaims: clampCount(r.dailyTotalClaims, 36500),
    seasonalObjectivesTotal: objectivesTotal,
    seasonalObjectivesComplete: Math.min(
      objectivesTotal,
      clampCount(r.seasonalObjectivesComplete, 3),
    ),
  };
}

export interface BattlePassBreakdownLine {
  id: string;
  label: string;
  detail: string;
  points: number;
  maxPoints: number;
}

export interface BattlePassProgress {
  points: number;
  maxPoints: number;
  breakdown: BattlePassBreakdownLine[];
  /** Highest free tier the derived points reach (0 = none yet). */
  currentTier: number;
  /** Next tier to reach, or null at the top. */
  nextTier: BattlePassTier | null;
  pointsToNextTier: number;
}

/**
 * Season points are a pure derivation, never stored or spendable.
 * Caps: achievements 100, Arena 80, Boss Rush 60, prestige 45,
 * seasonal badges 80, daily claims 30, live festival objectives 45.
 */
export function battlePassProgress(
  rawRecords: Partial<BattlePassRecords> | null | undefined,
): BattlePassProgress {
  const r = sanitizeBattlePassRecords(rawRecords);
  const breakdown: BattlePassBreakdownLine[] = [
    {
      id: 'achievements', label: 'Achievements',
      detail: `${r.achievementIds.length}/${ACHIEVEMENTS.length} unlocked × 10`,
      points: Math.min(100, r.achievementIds.length * 10), maxPoints: 100,
    },
    {
      id: 'arena', label: 'Arena Ladder',
      detail: `${r.arenaHighestCleared}/8 rungs cleared × 10`,
      points: Math.min(80, r.arenaHighestCleared * 10), maxPoints: 80,
    },
    {
      id: 'boss-rush', label: 'Boss Rush',
      detail: `best ${r.bossRushBestBossesCleared}/8 bosses × 5, ${r.bossRushClears} clear${r.bossRushClears === 1 ? '' : 's'} × 10 (capped)`,
      points: Math.min(40, r.bossRushBestBossesCleared * 5)
        + Math.min(20, r.bossRushClears * 10),
      maxPoints: 60,
    },
    {
      id: 'prestige', label: 'New Game+ prestige',
      detail: `highest tier NG+${r.prestigeHighestTier} × 15 (capped at NG+3)`,
      points: Math.min(45, r.prestigeHighestTier * 15), maxPoints: 45,
    },
    {
      id: 'seasonal-badges', label: 'Seasonal festival badges',
      detail: `${r.seasonalBadges.length}/${SEASONAL_EVENTS.length} badges × 20`,
      points: Math.min(80, r.seasonalBadges.length * 20), maxPoints: 80,
    },
    {
      id: 'daily', label: 'Daily login plaques',
      detail: `${r.dailyTotalClaims} claim${r.dailyTotalClaims === 1 ? '' : 's'} × 1 (capped at 30)`,
      points: Math.min(30, r.dailyTotalClaims), maxPoints: 30,
    },
    {
      id: 'festival-objectives', label: 'Live festival objectives',
      detail: r.seasonalObjectivesTotal > 0
        ? `${r.seasonalObjectivesComplete}/${r.seasonalObjectivesTotal} complete × 15`
        : 'no festival running',
      points: Math.min(45, r.seasonalObjectivesComplete * 15), maxPoints: 45,
    },
  ];
  const points = breakdown.reduce((sum, line) => sum + line.points, 0);
  const maxPoints = breakdown.reduce((sum, line) => sum + line.maxPoints, 0);
  const reached = BATTLE_PASS_TIERS.filter((t) => points >= t.pointsRequired);
  const currentTier = reached.length ? reached[reached.length - 1].tier : 0;
  const nextTier = BATTLE_PASS_TIERS.find((t) => points < t.pointsRequired) ?? null;
  return {
    points,
    maxPoints,
    breakdown,
    currentTier,
    nextTier,
    pointsToNextTier: nextTier ? nextTier.pointsRequired - points : 0,
  };
}

// --- Persisted claim state -------------------------------------------------
// Only claim plaques persist, keyed by season instance (e.g.
// "stone-festival:2026"), so a new festival starts with a fresh claim
// record while derived progress carries from the underlying records.

export interface BattlePassState {
  scope: 'local-device';
  version: 1;
  claimedBySeason: Record<string, string[]>;
}

export const EMPTY_BATTLE_PASS: BattlePassState = {
  scope: 'local-device',
  version: 1,
  claimedBySeason: {},
};

const SEASON_INSTANCE_PATTERN = /^([a-z-]+):(\d{4})$/;
const MAX_SEASONS_KEPT = 16;

export function isSeasonInstance(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = SEASON_INSTANCE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[2]);
  return year >= 2020 && year <= 2100
    && SEASONAL_EVENTS.some((e) => e.id === match[1]);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Forgery-safe sanitising: unknown seasons, unknown/preview tier ids,
 * duplicates and oversized maps are dropped; surviving claims are
 * still only *effective* when the derived progress reaches the tier
 * in a live season (see effectiveClaimedTierIds).
 */
export function sanitizeBattlePass(raw: unknown): BattlePassState {
  const r = isRecord(raw) ? raw : {};
  const claimedBySeason: Record<string, string[]> = {};
  if (isRecord(r.claimedBySeason)) {
    const seasons = Object.keys(r.claimedBySeason)
      .filter(isSeasonInstance)
      .sort()
      .slice(-MAX_SEASONS_KEPT);
    for (const season of seasons) {
      const rawIds = (r.claimedBySeason as Record<string, unknown>)[season];
      if (!Array.isArray(rawIds)) continue;
      const ids = [...new Set(rawIds.filter(
        (id): id is string => typeof id === 'string' && FREE_TIER_IDS.has(id),
      ))].sort((a, b) => (TIER_ORDER.get(a) ?? 0) - (TIER_ORDER.get(b) ?? 0));
      if (ids.length) claimedBySeason[season] = ids;
    }
  }
  return { scope: 'local-device', version: 1, claimedBySeason };
}

/** Shape check for the save-bundle allowlist; deep sanitising happens
 *  here on read-back. Old bundles omit this slot and still import. */
export function isBattlePassSave(value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.claimedBySeason)) return false;
  return Object.values(value.claimedBySeason).every(
    (ids) => Array.isArray(ids) && ids.length <= BATTLE_PASS_TIERS.length * 2
      && ids.every((id) => typeof id === 'string'),
  );
}

export interface BattlePassStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Migration-safe load: a missing/corrupt/pre-pass slot is an empty
 *  claim record, never an error. */
export function loadBattlePass(storage: BattlePassStorage = localStorage): BattlePassState {
  try {
    const raw = storage.getItem(BATTLE_PASS_KEY);
    return sanitizeBattlePass(raw === null ? null : JSON.parse(raw));
  } catch {
    return sanitizeBattlePass(null);
  }
}

/** Returns false when storage is unavailable (quota/private mode)
 *  or the write does not read back — silent no-op never looks saved. */
export function saveBattlePass(
  state: BattlePassState,
  storage: BattlePassStorage = localStorage,
): boolean {
  try {
    const text = JSON.stringify(sanitizeBattlePass(state));
    storage.setItem(BATTLE_PASS_KEY, text);
    return storage.getItem(BATTLE_PASS_KEY) === text;
  } catch {
    return false;
  }
}

export function battlePassStatesEqual(a: BattlePassState, b: BattlePassState): boolean {
  return JSON.stringify(sanitizeBattlePass(a)) === JSON.stringify(sanitizeBattlePass(b));
}

export type BattlePassCommitStatus = 'saved' | 'write-failed';

/**
 * One claim change as a transaction. Claims are monotonic plaques,
 * so if another tab claimed since `base`, union-merge with the
 * stored slot and bank both instead of refusing or erasing. A
 * failed write hands back the merged state for the session (the
 * next commit re-merges and retries) with status write-failed, so
 * a claim is never announced as persisted when it was not.
 */
export function commitBattlePassChange({ base, next, storage = localStorage }: {
  base: BattlePassState;
  next: BattlePassState;
  storage?: BattlePassStorage;
}): { status: BattlePassCommitStatus; state: BattlePassState } {
  const stored = loadBattlePass(storage);
  const final = battlePassStatesEqual(stored, base)
    ? sanitizeBattlePass(next)
    : mergeBattlePassStates(stored, next);
  return saveBattlePass(final, storage)
    ? { status: 'saved', state: final }
    : { status: 'write-failed', state: final };
}

/**
 * Union of two claim records (sanitised): a claim recorded in another
 * tab/window — or held only in this session because storage failed —
 * is never overwritten by a stale in-memory copy claiming a different
 * tier. Claims are display plaques, so union is always safe; forged
 * ids still drop in the sanitiser and unearned tiers still do not
 * display as claimed (effectiveClaimedTierIds).
 */
export function mergeBattlePassStates(
  a: BattlePassState,
  b: BattlePassState,
): BattlePassState {
  const left = sanitizeBattlePass(a).claimedBySeason;
  const right = sanitizeBattlePass(b).claimedBySeason;
  const claimedBySeason: Record<string, string[]> = {};
  for (const season of new Set([...Object.keys(left), ...Object.keys(right)])) {
    claimedBySeason[season] = [...(left[season] ?? []), ...(right[season] ?? [])];
  }
  return sanitizeBattlePass({ claimedBySeason });
}

export function totalBattlePassClaims(state: BattlePassState): number {
  return Object.values(sanitizeBattlePass(state).claimedBySeason)
    .reduce((sum, ids) => sum + ids.length, 0);
}

/**
 * Claims that actually count for this season window: stored ids for
 * this instance, intersected with tiers the derived progress reaches,
 * and only while the festival is live. A forged/imported claim for an
 * unearned tier, a future season or the preview track never displays
 * as claimed.
 */
export function effectiveClaimedTierIds(
  state: BattlePassState,
  win: SeasonalWindow,
  records: Partial<BattlePassRecords> | null | undefined,
): string[] {
  if (!win.active || !isSeasonInstance(win.instance)) return [];
  const { points } = battlePassProgress(records);
  const stored = sanitizeBattlePass(state).claimedBySeason[win.instance] ?? [];
  return stored.filter((id) => {
    const tier = BATTLE_PASS_TIERS.find((t) => t.id === id);
    return tier !== undefined && points >= tier.pointsRequired;
  });
}

export type BattlePassTierStatus =
  | 'claimed'
  | 'claimable'
  /** Points reach the tier but the festival has not started yet. */
  | 'earned-preview'
  | 'locked';

export interface BattlePassTierView {
  tier: BattlePassTier;
  cosmetic: CosmeticDef | null;
  status: BattlePassTierStatus;
}

export function battlePassTierViews(
  state: BattlePassState,
  win: SeasonalWindow,
  records: Partial<BattlePassRecords> | null | undefined,
): BattlePassTierView[] {
  const { points } = battlePassProgress(records);
  const claimed = new Set(effectiveClaimedTierIds(state, win, records));
  return BATTLE_PASS_TIERS.map((tier) => {
    const reached = points >= tier.pointsRequired;
    const status: BattlePassTierStatus = claimed.has(tier.id)
      ? 'claimed'
      : reached && win.active
        ? 'claimable'
        : reached
          ? 'earned-preview'
          : 'locked';
    return { tier, cosmetic: cosmeticById(tier.cosmeticId), status };
  });
}

export type BattlePassClaimResult =
  | { claimed: true; state: BattlePassState; tier: BattlePassTier }
  | {
    claimed: false;
    state: BattlePassState;
    reason: 'unknown-tier' | 'season-not-live' | 'not-earned' | 'already-claimed';
  };

/**
 * Claim one free tier's display plaque. Pure; refused (state returned
 * sanitised and unchanged) for preview/unknown ids, before the
 * festival starts, below the points threshold, or twice.
 */
export function claimBattlePassTier(
  state: BattlePassState,
  win: SeasonalWindow,
  records: Partial<BattlePassRecords> | null | undefined,
  tierId: string,
): BattlePassClaimResult {
  const clean = sanitizeBattlePass(state);
  const tier = BATTLE_PASS_TIERS.find((t) => t.id === tierId);
  if (!tier) return { claimed: false, state: clean, reason: 'unknown-tier' };
  if (!win.active || !isSeasonInstance(win.instance)) {
    return { claimed: false, state: clean, reason: 'season-not-live' };
  }
  if (battlePassProgress(records).points < tier.pointsRequired) {
    return { claimed: false, state: clean, reason: 'not-earned' };
  }
  const existing = clean.claimedBySeason[win.instance] ?? [];
  if (existing.includes(tier.id)) {
    return { claimed: false, state: clean, reason: 'already-claimed' };
  }
  return {
    claimed: true,
    tier,
    state: sanitizeBattlePass({
      ...clean,
      claimedBySeason: {
        ...clean.claimedBySeason,
        [win.instance]: [...existing, tier.id],
      },
    }),
  };
}

/** Claim every currently claimable free tier at once. Pure. */
export function claimAllBattlePassTiers(
  state: BattlePassState,
  win: SeasonalWindow,
  records: Partial<BattlePassRecords> | null | undefined,
): { state: BattlePassState; claimedCount: number } {
  let next = sanitizeBattlePass(state);
  let claimedCount = 0;
  for (const view of battlePassTierViews(next, win, records)) {
    if (view.status !== 'claimable') continue;
    const result = claimBattlePassTier(next, win, records, view.tier.id);
    if (result.claimed) {
      next = result.state;
      claimedCount += 1;
    }
  }
  return { state: next, claimedCount };
}

export function battlePassSummary(
  state: BattlePassState,
  win: SeasonalWindow,
  records: Partial<BattlePassRecords> | null | undefined,
): string {
  const progress = battlePassProgress(records);
  const claimed = effectiveClaimedTierIds(state, win, records).length;
  const seasonLabel = win.active ? win.event.title : `${win.event.title} preview`;
  return `${seasonLabel} • Tier ${progress.currentTier}/${BATTLE_PASS_TIERS.length}`
    + ` • ${progress.points} pts${claimed ? ` • ${claimed} claimed` : ''}`;
}

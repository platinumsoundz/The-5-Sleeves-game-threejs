// Daily login streak + display-only rewards.
//
// UTC calendar days, one claim per day, stored on this device only.
// Claiming records the streak and shows a reward plaque — it grants no
// coins, items, XP, stats, unlocks or account/server credit of any kind.
// The slot travels in save export/import (see saveTransfer.ts); bundles
// exported before this slot existed simply omit it and still import.

export const DAILY_LOGIN_STORAGE_KEY = 'sleeves-threejs.daily-login.v1';

export interface DailyLoginReward {
  /** Position in the repeating 7-day cycle, 1..7. */
  cycleDay: number;
  id: string;
  name: string;
  /** Display-only plaque text; never a payout. */
  label: string;
  glyph: string;
}

// Canon-safe plaques: the four elemental domains only. Cipher appears as
// the ally she is — never as a domain, and nothing here is selectable.
export const DAILY_LOGIN_REWARDS: DailyLoginReward[] = [
  { cycleDay: 1, id: 'dawn-circuit', name: 'Dawn Circuit', label: 'Day 1 plaque · display only', glyph: '◐' },
  { cycleDay: 2, id: 'gale-thread', name: 'Gale Thread', label: 'Wind plaque · display only', glyph: '≋' },
  { cycleDay: 3, id: 'tide-mark', name: 'Tide Mark', label: 'Water plaque · display only', glyph: '≈' },
  { cycleDay: 4, id: 'basalt-seal', name: 'Basalt Seal', label: 'Earth plaque · display only', glyph: '⬢' },
  { cycleDay: 5, id: 'ember-sigil', name: 'Ember Sigil', label: 'Fire plaque · display only', glyph: '✦' },
  { cycleDay: 6, id: 'golden-mist', name: 'Golden Mist', label: 'Unity mist plaque · display only', glyph: '☁' },
  { cycleDay: 7, id: 'sleevebound-week', name: 'Sleevebound Week', label: 'Seven-day plaque · display only', glyph: '♛' },
];

export interface DailyLoginState {
  version: 1;
  /** UTC date key (YYYY-MM-DD) of the most recent claim, or null. */
  lastClaimUtcDate: string | null;
  /** Consecutive UTC days claimed, ending on lastClaimUtcDate. */
  streak: number;
  longestStreak: number;
  totalClaims: number;
}

export const EMPTY_DAILY_LOGIN: DailyLoginState = {
  version: 1,
  lastClaimUtcDate: null,
  streak: 0,
  longestStreak: 0,
  totalClaims: 0,
};

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_STREAK = 3650;

export function utcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Strict YYYY-MM-DD check that also rejects impossible dates (2026-02-31). */
export function isUtcDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && utcDateKey(parsed) === value;
}

export function addUtcDays(dateKey: string, days: number): string {
  const parsed = new Date(`${dateKey}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return utcDateKey(parsed);
}

function clampCount(value: unknown, max: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.floor(n)) : 0;
}

export function sanitizeDailyLogin(raw: unknown): DailyLoginState {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Partial<DailyLoginState>;
  const lastClaimUtcDate = isUtcDateKey(r.lastClaimUtcDate) ? r.lastClaimUtcDate : null;
  // A streak without a claim date (or vice versa) is corrupt: reset the
  // streak rather than letting a tampered/imported slot claim forever.
  const streak = lastClaimUtcDate ? clampCount(r.streak, MAX_STREAK) : 0;
  const totalClaims = clampCount(r.totalClaims, MAX_STREAK * 10);
  return {
    version: 1,
    lastClaimUtcDate: streak > 0 ? lastClaimUtcDate : null,
    streak,
    longestStreak: Math.max(streak, clampCount(r.longestStreak, MAX_STREAK)),
    totalClaims: Math.max(totalClaims, streak),
  };
}

/** Shape check for the save-bundle allowlist; deep sanitising happens here. */
export function isDailyLoginSave(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const r = value as Partial<DailyLoginState>;
  return (r.lastClaimUtcDate === null || isUtcDateKey(r.lastClaimUtcDate))
    && typeof r.streak === 'number' && Number.isFinite(r.streak) && r.streak >= 0
    && typeof r.totalClaims === 'number' && Number.isFinite(r.totalClaims) && r.totalClaims >= 0;
}

export interface DailyLoginStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadDailyLogin(storage: Pick<Storage, 'getItem'> = localStorage): DailyLoginState {
  try {
    return sanitizeDailyLogin(JSON.parse(storage.getItem(DAILY_LOGIN_STORAGE_KEY) ?? 'null'));
  } catch {
    return { ...EMPTY_DAILY_LOGIN };
  }
}

export function saveDailyLogin(
  state: DailyLoginState,
  storage: DailyLoginStorage = localStorage,
): boolean {
  try {
    const text = JSON.stringify(sanitizeDailyLogin(state));
    storage.setItem(DAILY_LOGIN_STORAGE_KEY, text);
    return storage.getItem(DAILY_LOGIN_STORAGE_KEY) === text;
  } catch {
    return false; // quota/private mode/silent write: streak does not persist
  }
}

export function dailyLoginStatesEqual(a: DailyLoginState, b: DailyLoginState): boolean {
  return JSON.stringify(sanitizeDailyLogin(a)) === JSON.stringify(sanitizeDailyLogin(b));
}

export type DailyLoginCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One change as a transaction: a stale tab refuses and hands back the
 *  stored slot instead of erasing another tab's progress; a failed or
 *  silent write hands back `base`, so nothing is announced as banked
 *  when a reload would lose it. Host adopts `state` in every outcome
 *  (and may replay its one real event onto a stale slot once). */
export function commitDailyLoginChange({ base, next, storage }: {
  base: DailyLoginState;
  next: DailyLoginState;
  storage?: DailyLoginStorage;
}): { status: DailyLoginCommitStatus; state: DailyLoginState } {
  const stored = loadDailyLogin(storage);
  if (!dailyLoginStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveDailyLogin(next, storage)) {
    return { status: 'write-failed', state: sanitizeDailyLogin(base) };
  }
  return { status: 'saved', state: sanitizeDailyLogin(next) };
}


export function rewardForStreak(streak: number): DailyLoginReward {
  const day = ((Math.max(1, Math.floor(streak)) - 1) % DAILY_LOGIN_REWARDS.length) + 1;
  return DAILY_LOGIN_REWARDS[day - 1];
}

export interface DailyLoginStatus {
  todayUtcDate: string;
  claimedToday: boolean;
  canClaim: boolean;
  /** Stored claim date is in the future (clock moved back): locked, so a
   *  rolled-back clock can never farm extra claims. */
  futureClaim: boolean;
  /** Streak still alive (claimed today or yesterday), else 0. */
  activeStreak: number;
  /** Streak the next claim would reach; equals streak when claimed today. */
  nextStreak: number;
  /** Reward shown for today: today's plaque if claimed, else the next one. */
  reward: DailyLoginReward;
  /** UTC date the next claim opens, when today is already claimed. */
  nextClaimUtcDate: string | null;
}

export function dailyLoginStatus(state: DailyLoginState, now: Date = new Date()): DailyLoginStatus {
  const clean = sanitizeDailyLogin(state);
  const today = utcDateKey(now);
  const last = clean.lastClaimUtcDate;
  const claimedToday = last === today;
  const futureClaim = last !== null && last > today;
  const continuing = last !== null && addUtcDays(last, 1) === today;
  const canClaim = !claimedToday && !futureClaim;
  const activeStreak = claimedToday || continuing ? clean.streak : 0;
  const nextStreak = claimedToday || futureClaim
    ? clean.streak
    : continuing
      ? clean.streak + 1
      : 1;
  return {
    todayUtcDate: today,
    claimedToday,
    canClaim,
    futureClaim,
    activeStreak,
    nextStreak,
    reward: rewardForStreak(Math.max(1, nextStreak)),
    nextClaimUtcDate: claimedToday && last ? addUtcDays(last, 1) : futureClaim ? last : null,
  };
}

export type DailyLoginClaimResult =
  | { claimed: true; state: DailyLoginState; reward: DailyLoginReward; status: DailyLoginStatus }
  | { claimed: false; reason: 'already-claimed' | 'future-claim'; state: DailyLoginState; reward: null; status: DailyLoginStatus };

/** Claim today's plaque exactly once. Pure: caller persists the state. */
export function claimDailyLogin(state: DailyLoginState, now: Date = new Date()): DailyLoginClaimResult {
  const clean = sanitizeDailyLogin(state);
  const status = dailyLoginStatus(clean, now);
  if (!status.canClaim) {
    return {
      claimed: false,
      reason: status.futureClaim ? 'future-claim' : 'already-claimed',
      state: clean,
      reward: null,
      status,
    };
  }
  const next: DailyLoginState = {
    version: 1,
    lastClaimUtcDate: status.todayUtcDate,
    streak: status.nextStreak,
    longestStreak: Math.max(clean.longestStreak, status.nextStreak),
    totalClaims: clean.totalClaims + 1,
  };
  return {
    claimed: true,
    state: next,
    reward: rewardForStreak(next.streak),
    status: dailyLoginStatus(next, now),
  };
}

export type DailyRewardTileState = 'claimed' | 'available' | 'upcoming';

export interface DailyRewardTile {
  reward: DailyLoginReward;
  state: DailyRewardTileState;
}

/** The 7-tile cycle view: where today sits in the current reward cycle. */
export function dailyRewardTiles(state: DailyLoginState, now: Date = new Date()): DailyRewardTile[] {
  const status = dailyLoginStatus(state, now);
  const position = status.reward.cycleDay;
  return DAILY_LOGIN_REWARDS.map((reward) => {
    let tileState: DailyRewardTileState = 'upcoming';
    if (status.claimedToday || status.futureClaim) {
      tileState = reward.cycleDay <= position ? 'claimed' : 'upcoming';
    } else if (reward.cycleDay < position) {
      tileState = 'claimed';
    } else if (reward.cycleDay === position) {
      tileState = 'available';
    }
    return { reward, state: tileState };
  });
}

export function dailyLoginSummary(state: DailyLoginState, now: Date = new Date()): string {
  const status = dailyLoginStatus(state, now);
  if (status.claimedToday) {
    return `Daily plaque claimed · ${status.activeStreak}-day streak (UTC).`;
  }
  if (status.futureClaim) return 'Daily plaque locked until the stored UTC claim date.';
  return status.activeStreak > 0
    ? `Daily plaque ready · claim to reach a ${status.nextStreak}-day streak (UTC).`
    : 'Daily plaque ready · start a UTC streak.';
}

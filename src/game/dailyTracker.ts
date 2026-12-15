// Seeded daily challenge tracker + photo-prompt link, ported from
// the 3D game's daily-photo.js and reconciled with what this game
// already has, so nothing is tracked or rewarded twice:
//
//  * DailyLogin (dailyLogin.ts) owns the login streak and the
//    seven-day display plaque. This module stores no login state
//    and grants no login reward; its view reads DailyLogin status
//    and its claim helper delegates to claimDailyLogin exactly once.
//  * socialDaily (socialDaily.ts) owns the three seeded daily
//    quests, their progress and their claim plaques. This module
//    only lists today's social quest ids for display; it never
//    re-tracks their progress or re-pays their plaques.
//  * presentation.dailyChallenge was a hash-pick with no tracker.
//    This is the tracked successor: one featured challenge per UTC
//    day, seeded identically for every player (donor FNV-1a), fed
//    only by events the game already emits. The host should show
//    this view instead of the old hash-pick so there is one daily.
//  * The photo prompt is the existing photoPrompt() from
//    style-bests-photo.ts, so the daily panel and photo mode always
//    agree; marking it done is a display tick, never a reward.
//
// Completion grants a display-only title: no credits (scrap or
// paid), XP, items, power or save/progression writes, and credits
// never convert. Canon: copy keeps "stabilises, not fix"; Cipher is
// a holographic ally, never a domain, and no scanner/bond challenge
// exists because the game emits no such event.
import {
  addUtcDays, claimDailyLogin, dailyLoginStatus, isUtcDateKey, utcDateKey,
  type DailyLoginClaimResult, type DailyLoginState, type DailyLoginStatus,
} from './dailyLogin';
import { dailyQuestsFor } from './socialDaily';
import { photoPrompt } from './style-bests-photo';

export const DAILY_TRACKER_KEY = 'sleeves-threejs.daily-tracker.v1';

export type DailyChallengeKind = 'count' | 'unique' | 'max' | 'once';

export interface DailyChallenge {
  id: string;
  title: string;
  desc: string;
  glyph: string;
  /** Event vocabulary the host feeds (shared with socialDaily where it exists). */
  event: string;
  kind: DailyChallengeKind;
  target: number;
  /** Payload field for unique ids / max values. */
  field?: string;
  accept?: (payload: Record<string, unknown>) => boolean;
  /** Display-only completion title; never a payout. */
  rewardTitle: string;
  displayOnly: true;
  convertsCredits: false;
}

// Donor catalogue (daily-photo.js DAILY_CHALLENGES), with event names
// aligned to this game's vocabulary where one already exists
// (place-visited, sensei-spar-win). parry / companion-revived /
// world-cache-opened have no feed yet: those days simply stay at
// zero until the host emits the event — nothing is faked.
const DAILY_CHALLENGE_ROWS: Omit<DailyChallenge, 'displayOnly' | 'convertsCredits'>[] = [
  {
    id: 'hold-the-road', title: 'Hold the Road', desc: 'Down 5 raiders today.',
    glyph: '✦', event: 'enemy-down', kind: 'count', target: 5,
    rewardTitle: 'Road Held (display only)',
    accept: (payload) => payload?.trial !== true,
  },
  {
    id: 'thread-of-the-day', title: 'Thread of the Day', desc: 'Complete a quest today.',
    glyph: '❖', event: 'quest-complete', kind: 'unique', target: 1,
    rewardTitle: 'Thread Held (display only)',
  },
  {
    id: 'cartographer', title: 'Cartographer', desc: 'Document 2 landmarks today.',
    glyph: '✧', event: 'place-visited', kind: 'unique', target: 2,
    rewardTitle: 'Cartographer (display only)',
  },
  {
    id: 'cache-runner', title: 'Cache Runner', desc: 'Open 2 field caches today.',
    glyph: '✧', event: 'world-cache-opened', kind: 'unique', target: 2,
    rewardTitle: 'Cache Runner (display only)',
  },
  {
    id: 'last-moment', title: 'The Last Moment', desc: 'Land a perfect parry today.',
    glyph: '◈', event: 'parry', kind: 'once', target: 1,
    rewardTitle: 'Last Moment (display only)',
    accept: (payload) => payload?.by !== 'enemy' && payload?.grade === 'perfect',
  },
  {
    id: 'held-together', title: 'Held Together', desc: 'Revive a downed companion today.',
    glyph: '♥', event: 'companion-revived', kind: 'once', target: 1,
    rewardTitle: 'Held Together (display only)',
    accept: (payload) => payload?.trial !== true,
  },
  {
    id: 'five-channels', title: 'Five Channels',
    desc: 'Activate all five tower channels. The link stabilises — it does not fix.',
    glyph: '♜', event: 'tower-channel', kind: 'max', field: 'activated', target: 5,
    rewardTitle: 'Five Channels (display only)',
  },
  {
    id: 'sensei-nods', title: 'Sensei Nods',
    desc: 'Win a spar against Sensei today (first to 3, nonlethal).',
    glyph: '◈', event: 'sensei-spar-win', kind: 'once', target: 1,
    rewardTitle: 'Sensei Nods (display only)',
    accept: (payload) => payload?.winner === undefined || payload?.winner === 'player',
  },
];

export const DAILY_CHALLENGES: readonly DailyChallenge[] = Object.freeze(
  DAILY_CHALLENGE_ROWS.map((row) => Object.freeze({
    ...row, displayOnly: true as const, convertsCredits: false as const,
  })),
);

export const DAILY_TRACKER_EVENTS: readonly string[] = Object.freeze(
  [...new Set(DAILY_CHALLENGES.map((row) => row.event))],
);

/** Same FNV-1a seed as the donor dailySeed, so the pick matches 3D. */
export function dailySeed(key: string): number {
  let hash = 0x811c9dc5;
  for (const ch of String(key || '')) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

export interface DailyPick {
  dateKey: string;
  seed: number;
  challenge: DailyChallenge;
  /** Existing photo-mode prompt for the day (style-bests-photo.ts). */
  photoPrompt: string;
}

/** Deterministic daily pick from a Date, timestamp or YYYY-MM-DD key. */
export function dailyFor(input: Date | number | string = new Date()): DailyPick | null {
  const key = typeof input === 'string'
    ? (isUtcDateKey(input) ? input : null)
    : (() => {
      const d = input instanceof Date ? input : new Date(input);
      return Number.isNaN(d.getTime()) ? null : utcDateKey(d);
    })();
  if (!key) return null;
  const seed = dailySeed(key);
  return Object.freeze({
    dateKey: key,
    seed,
    challenge: DAILY_CHALLENGES[seed % DAILY_CHALLENGES.length],
    // UTC noon so photoPrompt()'s ISO slice is this key in any zone.
    photoPrompt: photoPrompt(new Date(`${key}T12:00:00Z`)),
  });
}

// ---- Tracker state ---------------------------------------------------

export interface DailyTrackerState {
  version: 1;
  /** UTC day the progress below belongs to. */
  dateKey: string | null;
  progress: number;
  /** Distinct payload ids for unique-kind challenges. */
  seen: string[];
  completedAt: number | null;
  /** Challenge-completion streak (NOT the DailyLogin streak). */
  streak: number;
  bestStreak: number;
  lastCompletedDateKey: string | null;
  totalCompleted: number;
  /** UTC day the photo prompt was ticked done, display only. */
  photoDoneDateKey: string | null;
  totalPhotoPrompts: number;
}

export function emptyDailyTrackerState(todayKey: string | null = null): DailyTrackerState {
  return {
    version: 1,
    dateKey: todayKey,
    progress: 0,
    seen: [],
    completedAt: null,
    streak: 0,
    bestStreak: 0,
    lastCompletedDateKey: null,
    totalCompleted: 0,
    photoDoneDateKey: null,
    totalPhotoPrompts: 0,
  };
}

function cleanCount(value: unknown, cap = 36500): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(cap, Math.floor(n)) : 0;
}

/**
 * Corrupt/foreign state normalises safely; a stale day resets
 * progress but keeps streak/total history. Completion is always
 * re-derived from progress vs target, so a hand-edit cannot fake a
 * completion for today. A future-dated save is kept as-is (the day
 * never rolls backwards), matching DailyLogin's clock rule.
 */
export function sanitizeDailyTrackerState(
  raw: unknown,
  todayKey: string = utcDateKey(),
): DailyTrackerState {
  const state = emptyDailyTrackerState(isUtcDateKey(todayKey) ? todayKey : null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  const input = raw as Record<string, unknown>;
  state.streak = cleanCount(input.streak);
  state.bestStreak = Math.max(state.streak, cleanCount(input.bestStreak));
  state.totalCompleted = cleanCount(input.totalCompleted);
  state.totalPhotoPrompts = cleanCount(input.totalPhotoPrompts);
  if (isUtcDateKey(input.lastCompletedDateKey)) {
    state.lastCompletedDateKey = input.lastCompletedDateKey;
  }
  if (isUtcDateKey(input.photoDoneDateKey)) {
    state.photoDoneDateKey = input.photoDoneDateKey;
  }
  if (!state.lastCompletedDateKey) state.streak = 0;
  // Keep the stored day if it is today or in the future; roll a past
  // day forward to today with fresh progress.
  const storedKey = isUtcDateKey(input.dateKey) ? input.dateKey : null;
  if (storedKey && state.dateKey && storedKey > state.dateKey) {
    state.dateKey = storedKey;
  }
  if (storedKey && storedKey === state.dateKey) {
    state.progress = cleanCount(input.progress, 100000);
    if (Array.isArray(input.seen)) {
      state.seen = [...new Set(
        input.seen.filter((id): id is string => typeof id === 'string' && id.length > 0),
      )].slice(0, 500);
      const daily = dailyFor(state.dateKey);
      if (daily?.challenge.kind === 'unique') state.progress = state.seen.length;
    }
    if (typeof input.completedAt === 'number' && Number.isFinite(input.completedAt)
      && input.completedAt > 0) {
      state.completedAt = Math.floor(input.completedAt);
    }
  }
  return state;
}

export function dailyTrackerCompleted(state: DailyTrackerState): boolean {
  const daily = state.dateKey ? dailyFor(state.dateKey) : null;
  return !!daily && state.progress >= daily.challenge.target;
}

export interface DailyRecordResult {
  state: DailyTrackerState;
  dateKey: string | null;
  challenge: DailyChallenge | null;
  progress: number;
  target: number;
  completed: boolean;
  newlyCompleted: boolean;
  streak: number;
  /** Display-only title on completion; never a payout. */
  rewardTitle: string | null;
  grants: false;
}

/**
 * Feed one existing game event. Pure: returns the next state.
 * nowMs drives UTC day rollover — an event after midnight starts
 * the new day's challenge instead of crediting yesterday's, and a
 * wound-back clock never rolls the save backwards. Count events
 * accept payload.amount (the delta socialDaily already receives).
 */
export function recordDailyEvent(
  state: unknown,
  event: string,
  payload: Record<string, unknown> = {},
  nowMs: number = Date.now(),
): DailyRecordResult {
  const nowKey = Number.isFinite(nowMs) ? utcDateKey(new Date(nowMs)) : utcDateKey();
  let clean = sanitizeDailyTrackerState(state, nowKey);
  const daily = clean.dateKey ? dailyFor(clean.dateKey) : null;
  const row = daily?.challenge ?? null;
  const before = dailyTrackerCompleted(clean);
  // Clock behind the stored day: record nothing for a past day.
  const clockBehind = !!clean.dateKey && nowKey < clean.dateKey;

  if (!clockBehind && row && event === row.event
    && (!row.accept || row.accept(payload ?? {}))) {
    if (row.kind === 'unique') {
      const id = payload?.[row.field ?? 'id'];
      if (typeof id === 'string' && id && !clean.seen.includes(id)) {
        clean = {
          ...clean,
          seen: [...clean.seen, id].slice(0, 500),
        };
        clean.progress = clean.seen.length;
      }
    } else if (row.kind === 'max') {
      const value = Number(payload?.[row.field ?? 'activated']);
      if (Number.isFinite(value)) {
        clean = { ...clean, progress: Math.max(clean.progress, Math.floor(value)) };
      }
    } else {
      const amount = row.kind === 'count'
        ? Math.max(1, Math.min(1000, cleanCount(payload?.amount) || 1))
        : 1;
      clean = { ...clean, progress: clean.progress + amount };
    }
  }

  const completed = dailyTrackerCompleted(clean);
  const newlyCompleted = completed && !before
    && clean.lastCompletedDateKey !== clean.dateKey;
  if (newlyCompleted && clean.dateKey) {
    const streak = clean.lastCompletedDateKey === addUtcDays(clean.dateKey, -1)
      ? clean.streak + 1 : 1;
    clean = {
      ...clean,
      completedAt: Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now(),
      streak,
      bestStreak: Math.max(clean.bestStreak, streak),
      lastCompletedDateKey: clean.dateKey,
      totalCompleted: clean.totalCompleted + 1,
    };
  }
  return {
    state: clean,
    dateKey: clean.dateKey,
    challenge: row,
    progress: Math.min(clean.progress, row?.target ?? 0),
    target: row?.target ?? 0,
    completed,
    newlyCompleted,
    streak: clean.streak,
    rewardTitle: completed && row ? row.rewardTitle : null,
    grants: false,
  };
}

/** Tick today's photo prompt done. Display only; once per UTC day. */
export function markDailyPhotoDone(
  state: unknown,
  nowMs: number = Date.now(),
): { state: DailyTrackerState; newlyDone: boolean; photoPrompt: string | null } {
  const nowKey = Number.isFinite(nowMs) ? utcDateKey(new Date(nowMs)) : utcDateKey();
  const clean = sanitizeDailyTrackerState(state, nowKey);
  const daily = clean.dateKey ? dailyFor(clean.dateKey) : null;
  if (!clean.dateKey || nowKey < clean.dateKey
    || clean.photoDoneDateKey === clean.dateKey) {
    return { state: clean, newlyDone: false, photoPrompt: daily?.photoPrompt ?? null };
  }
  return {
    state: {
      ...clean,
      photoDoneDateKey: clean.dateKey,
      totalPhotoPrompts: clean.totalPhotoPrompts + 1,
    },
    newlyDone: true,
    photoPrompt: daily?.photoPrompt ?? null,
  };
}

// ---- Reconciled view -------------------------------------------------

export interface DailyTrackerView {
  dateKey: string | null;
  challenge: DailyChallenge | null;
  progress: number;
  target: number;
  completed: boolean;
  /** Challenge streak; the login streak below is DailyLogin's. */
  streak: number;
  bestStreak: number;
  totalCompleted: number;
  rewardTitle: string | null;
  photoPrompt: string | null;
  photoDoneToday: boolean;
  totalPhotoPrompts: number;
  /** DailyLogin status, read-only here; claiming delegates below. */
  login: DailyLoginStatus | null;
  /** Today's socialDaily quest ids; progress/claims stay there. */
  socialQuestIds: string[];
  note: string;
  grants: false;
  displayOnly: true;
}

export function dailyTrackerView(
  state: unknown,
  options: { nowMs?: number; loginState?: DailyLoginState } = {},
): DailyTrackerView {
  const nowMs = options.nowMs ?? Date.now();
  const nowKey = Number.isFinite(nowMs) ? utcDateKey(new Date(nowMs)) : utcDateKey();
  const clean = sanitizeDailyTrackerState(state, nowKey);
  const daily = clean.dateKey ? dailyFor(clean.dateKey) : null;
  const completed = dailyTrackerCompleted(clean);
  return {
    dateKey: clean.dateKey,
    challenge: daily?.challenge ?? null,
    progress: Math.min(clean.progress, daily?.challenge.target ?? 0),
    target: daily?.challenge.target ?? 0,
    completed,
    streak: clean.streak,
    bestStreak: clean.bestStreak,
    totalCompleted: clean.totalCompleted,
    rewardTitle: completed && daily ? daily.challenge.rewardTitle : null,
    photoPrompt: daily?.photoPrompt ?? null,
    photoDoneToday: !!clean.dateKey && clean.photoDoneDateKey === clean.dateKey,
    totalPhotoPrompts: clean.totalPhotoPrompts,
    login: options.loginState
      ? dailyLoginStatus(options.loginState, new Date(nowMs))
      : null,
    socialQuestIds: clean.dateKey
      ? dailyQuestsFor(clean.dateKey).map((quest) => quest.id)
      : [],
    note: 'One featured challenge a day (UTC), display-only title. '
      + 'Login plaques belong to the daily-login track and daily-quest '
      + 'plaques to the social daily board — nothing is paid twice, '
      + 'and credits never convert.',
    grants: false,
    displayOnly: true,
  };
}

/**
 * Claim today's login plaque through DailyLogin — the single owner
 * of that reward. The tracker state is untouched, so calling this
 * can never mint a second login reward; a repeat claim the same UTC
 * day returns DailyLogin's already-claimed result.
 */
export function claimDailyLoginViaTracker(
  loginState: DailyLoginState,
  nowMs: number = Date.now(),
): DailyLoginClaimResult {
  return claimDailyLogin(loginState, new Date(nowMs));
}

// ---- Persistence -----------------------------------------------------

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function resolveStorage(
  storage: StorageLike | null | undefined,
): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadDailyTrackerState(
  storage?: StorageLike | null,
  todayKey: string = utcDateKey(),
): DailyTrackerState {
  try {
    const store = resolveStorage(storage);
    return sanitizeDailyTrackerState(
      JSON.parse(store?.getItem(DAILY_TRACKER_KEY) ?? 'null'),
      todayKey,
    );
  } catch {
    return emptyDailyTrackerState(todayKey);
  }
}

export function saveDailyTrackerState(
  state: DailyTrackerState,
  storage?: StorageLike | null,
): boolean {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    store.setItem(
      DAILY_TRACKER_KEY,
      JSON.stringify(sanitizeDailyTrackerState(state, state.dateKey ?? utcDateKey())),
    );
    return true;
  } catch {
    return false; // quota/private mode: progress simply does not persist
  }
}

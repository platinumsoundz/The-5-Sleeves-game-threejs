// Seasonal event / limited-time mode: four domain festivals on a fixed UTC
// calendar (same window for every player, no server). Objectives are
// measured from real PlayerStats against a baseline captured when the
// player first sees the active window, so pre-event progress never counts.
// Completion earns a local cosmetic badge/title only — no currency, no
// paid entry/skip, nothing sent anywhere. Canon: four domains only
// (Cipher/Dark are not domains), Rebind stabilises — it does not fix.
import type { PlayerStats } from '../types/game';

export type SeasonDomain = 'wind' | 'water' | 'earth' | 'fire';

export interface SeasonalObjective {
  id: string;
  label: string;
  target: number;
  /** Current absolute counter value from real stats. */
  value: (s: PlayerStats) => number;
}

export interface SeasonalEvent {
  id: string;
  domain: SeasonDomain;
  glyph: string;
  title: string;
  kicker: string;
  detail: string;
  badge: string;
  /** UTC month/day window, inclusive start, exclusive end. May wrap year. */
  start: [number, number];
  end: [number, number];
  objectives: SeasonalObjective[];
}

const defeated = (s: PlayerStats) => Math.max(0, Math.floor(s.defeatedCount) || 0);
const wall = (s: PlayerStats) => Math.max(0, Math.floor(s.wallRunDistance) || 0);
const pylons = (s: PlayerStats) => Math.min(4, new Set(s.pylonsActivated).size);
const level = (s: PlayerStats) => Math.max(1, Math.floor(s.level) || 1);

export const SEASONAL_EVENTS: SeasonalEvent[] = [
  {
    id: 'gale-festival', domain: 'wind', glyph: '≋', title: 'Gale Festival',
    kicker: 'Seasonal event · Wind', badge: 'Gale Runner',
    detail: 'The settlement flies circuit kites for the spring winds. Run the high routes while the gusts hold — the tower stabilises, it is not fixed.',
    start: [3, 20], end: [4, 10],
    objectives: [
      { id: 'wall-300', label: 'Wall-run 300m', target: 300, value: wall },
      { id: 'defeat-15', label: 'Defeat 15 hostiles', target: 15, value: defeated },
      { id: 'pylon-1', label: 'Align 1 more pylon', target: 1, value: pylons },
    ],
  },
  {
    id: 'tide-festival', domain: 'water', glyph: '≈', title: 'Tide Festival',
    kicker: 'Seasonal event · Water', badge: 'Tide Keeper',
    detail: 'Hydro-basin lanterns mark the summer tide line. Patrol the wet routes and keep the basin clear.',
    start: [6, 21], end: [7, 12],
    objectives: [
      { id: 'defeat-20', label: 'Defeat 20 hostiles', target: 20, value: defeated },
      { id: 'wall-200', label: 'Wall-run 200m', target: 200, value: wall },
      { id: 'level-1', label: 'Gain 1 level', target: 1, value: level },
    ],
  },
  {
    id: 'ember-festival', domain: 'fire', glyph: '✦', title: 'Ember Festival',
    kicker: 'Seasonal event · Fire', badge: 'Ember Warden',
    detail: 'Autumn braziers line the corridor. Hold the settlement approaches while the embers are lit.',
    start: [9, 22], end: [10, 13],
    objectives: [
      { id: 'defeat-25', label: 'Defeat 25 hostiles', target: 25, value: defeated },
      { id: 'pylon-1', label: 'Align 1 more pylon', target: 1, value: pylons },
      { id: 'wall-150', label: 'Wall-run 150m', target: 150, value: wall },
    ],
  },
  {
    id: 'stone-festival', domain: 'earth', glyph: '◆', title: 'Stone Festival',
    kicker: 'Seasonal event · Earth', badge: 'Stone Holder',
    detail: 'Winter stone-lanterns ring the settlement. Stand the long watch — Rebind holds, it does not fix.',
    start: [12, 21], end: [1, 11],
    objectives: [
      { id: 'defeat-15', label: 'Defeat 15 hostiles', target: 15, value: defeated },
      { id: 'level-1', label: 'Gain 1 level', target: 1, value: level },
      { id: 'wall-200', label: 'Wall-run 200m', target: 200, value: wall },
    ],
  },
];

const DAY = 86_400_000;
const utc = (y: number, [m, d]: [number, number]) => Date.UTC(y, m - 1, d);

export interface SeasonalWindow {
  event: SeasonalEvent;
  /** Instance key, e.g. stone-festival:2026 (year the window started). */
  instance: string;
  startsAt: number;
  endsAt: number;
  active: boolean;
  /** Whole days until start (upcoming) or until end (active), min 0. */
  daysLeft: number;
}

/** Active window if any, else the next upcoming window. Pure, UTC. */
export function seasonalWindow(now = new Date()): SeasonalWindow {
  const t = now.getTime();
  const year = now.getUTCFullYear();
  const windows: SeasonalWindow[] = [];
  for (const y of [year - 1, year, year + 1]) {
    for (const event of SEASONAL_EVENTS) {
      const startsAt = utc(y, event.start);
      let endsAt = utc(y, event.end);
      if (endsAt <= startsAt) endsAt = utc(y + 1, event.end); // wraps year
      windows.push({
        event, instance: `${event.id}:${y}`, startsAt, endsAt,
        active: t >= startsAt && t < endsAt,
        daysLeft: Math.max(0, Math.ceil(((t >= startsAt && t < endsAt) ? endsAt - t : startsAt - t) / DAY)),
      });
    }
  }
  return windows.find((w) => w.active)
    ?? windows.filter((w) => w.startsAt > t).sort((a, b) => a.startsAt - b.startsAt)[0];
}

export interface SeasonalState {
  instance: string;
  baseline: Record<string, number>;
  claimed: boolean;
  badges: string[];
}

const KEY = 'five-sleeves.seasonal.v1';
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

export function sanitizeSeasonal(raw: unknown): SeasonalState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const baseline: Record<string, number> = {};
  if (r.baseline && typeof r.baseline === 'object') {
    for (const [k, v] of Object.entries(r.baseline as Record<string, unknown>).slice(0, 12)) {
      if (/^[a-z0-9-]{1,40}$/.test(k)) baseline[k] = num(v);
    }
  }
  const badges = Array.isArray(r.badges)
    ? [...new Set(r.badges.filter((b): b is string => typeof b === 'string' && SEASONAL_EVENTS.some((e) => e.badge === b)))].slice(0, 4)
    : [];
  return {
    instance: typeof r.instance === 'string' && /^[a-z-]+:\d{4}$/.test(r.instance) ? r.instance : '',
    baseline,
    claimed: r.claimed === true,
    badges,
  };
}

export interface SeasonalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadSeasonal(storage: Pick<Storage, 'getItem'> = localStorage): SeasonalState {
  try { return sanitizeSeasonal(JSON.parse(storage.getItem(KEY) ?? 'null')); }
  catch { return sanitizeSeasonal(null); }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveSeasonal(s: SeasonalState, storage: SeasonalStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizeSeasonal(s));
    storage.setItem(KEY, text);
    return storage.getItem(KEY) === text;
  } catch { return false; }
}

export function seasonalStatesEqual(a: SeasonalState, b: SeasonalState): boolean {
  return JSON.stringify(sanitizeSeasonal(a)) === JSON.stringify(sanitizeSeasonal(b));
}

export type SeasonalCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One change as a transaction: a stale tab refuses and hands back the
 *  stored slot instead of erasing another tab's progress; a failed or
 *  silent write hands back `base`, so nothing is announced as banked
 *  when a reload would lose it. Host adopts `state` in every outcome
 *  (and may replay its one real event onto a stale slot once). */
export function commitSeasonalChange({ base, next, storage }: {
  base: SeasonalState;
  next: SeasonalState;
  storage?: SeasonalStorage;
}): { status: SeasonalCommitStatus; state: SeasonalState } {
  const stored = loadSeasonal(storage);
  if (!seasonalStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveSeasonal(next, storage)) {
    return { status: 'write-failed', state: sanitizeSeasonal(base) };
  }
  return { status: 'saved', state: sanitizeSeasonal(next) };
}


/** Ensure baseline belongs to this window; a new window re-baselines. */
export function ensureBaseline(state: SeasonalState, win: SeasonalWindow, stats: PlayerStats): SeasonalState {
  if (!win.active || state.instance === win.instance) return state;
  const baseline: Record<string, number> = {};
  for (const o of win.event.objectives) baseline[o.id] = o.value(stats);
  return { ...state, instance: win.instance, baseline, claimed: false };
}

export interface ObjectiveProgress { id: string; label: string; done: number; target: number; complete: boolean }

export function seasonalProgress(win: SeasonalWindow, state: SeasonalState, stats: PlayerStats): ObjectiveProgress[] {
  return win.event.objectives.map((o) => {
    const base = state.instance === win.instance ? num(state.baseline[o.id]) : o.value(stats);
    const done = Math.max(0, Math.min(o.target, o.value(stats) - base));
    return { id: o.id, label: o.label, done, target: o.target, complete: done >= o.target };
  });
}

export const seasonalComplete = (p: ObjectiveProgress[]) => p.length > 0 && p.every((o) => o.complete);

/** Claim the cosmetic badge once, only in-window and complete. Pure. */
export function claimSeasonal(state: SeasonalState, win: SeasonalWindow, stats: PlayerStats): SeasonalState {
  if (!win.active || state.claimed || state.instance !== win.instance) return state;
  if (!seasonalComplete(seasonalProgress(win, state, stats))) return state;
  return { ...state, claimed: true, badges: [...new Set([...state.badges, win.event.badge])] };
}

export function seasonalDateLabel(win: SeasonalWindow): string {
  const fmt = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${fmt(win.startsAt)} – ${fmt(win.endsAt - DAY)} UTC`;
}

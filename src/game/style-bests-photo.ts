// Style ranks, personal bests (this device only — no fake global board) and
// photo-mode state. Display-only: grants nothing, sends nothing. The PNG
// share-card capture itself lives in shareCard.ts and only ever runs on an
// explicit player tap (download, or their own OS share sheet).
import type { FightingState, PlayerStats } from '../types/game';

export interface StyleRank { letter: 'D' | 'C' | 'B' | 'A' | 'S'; label: string; score: number; nextAt: number | null; progress: number }

const RANKS = [
  { letter: 'D', label: 'Dull', at: 0 },
  { letter: 'C', label: 'Clean', at: 40 },
  { letter: 'B', label: 'Bold', at: 90 },
  { letter: 'A', label: 'Arcane', at: 160 },
  { letter: 'S', label: 'Sleevebound', at: 260 },
] as const;

/** Score from real combo hits; variety bonus when the active domain changes mid-chain is handled by caller passing bonus. */
export function styleScore(comboHits: number, bonus = 0): number {
  const hits = Math.max(0, Math.floor(Number(comboHits) || 0));
  return hits * 18 + Math.max(0, Math.floor(bonus));
}

export function styleRank(score: number): StyleRank | null {
  const s = Math.max(0, Math.floor(Number(score) || 0));
  if (s <= 0) return null;
  let idx = 0;
  RANKS.forEach((r, i) => { if (s >= r.at) idx = i; });
  const cur = RANKS[idx];
  const next = RANKS[idx + 1] ?? null;
  return {
    letter: cur.letter, label: cur.label, score: s,
    nextAt: next ? next.at : null,
    progress: next ? Math.min(1, (s - cur.at) / (next.at - cur.at)) : 1,
  };
}

export interface PersonalBests {
  scope: 'local-device';
  bestCombo: number;
  bestStyleScore: number;
  bestStyleRank: string | null;
  highestLevel: number;
  mostDefeated: number;
  longestWallRun: number;
  arenaWins: number;
}

export const EMPTY_BESTS: PersonalBests = {
  scope: 'local-device', bestCombo: 0, bestStyleScore: 0, bestStyleRank: null,
  highestLevel: 0, mostDefeated: 0, longestWallRun: 0, arenaWins: 0,
};

const BESTS_KEY = 'sleeves-threejs.bests.v1';

function nonNeg(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function sanitizeBests(raw: unknown): PersonalBests {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PersonalBests>;
  const bestStyleScore = nonNeg(r.bestStyleScore);
  return {
    scope: 'local-device',
    bestCombo: nonNeg(r.bestCombo),
    bestStyleScore,
    bestStyleRank: styleRank(bestStyleScore)?.letter ?? null,
    highestLevel: nonNeg(r.highestLevel),
    mostDefeated: nonNeg(r.mostDefeated),
    longestWallRun: nonNeg(r.longestWallRun),
    arenaWins: nonNeg(r.arenaWins),
  };
}

export interface BestsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadBests(storage: Pick<Storage, 'getItem'> = localStorage): PersonalBests {
  try { return sanitizeBests(JSON.parse(storage.getItem(BESTS_KEY) ?? 'null')); }
  catch { return sanitizeBests(null); }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveBests(s: PersonalBests, storage: BestsStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizeBests(s));
    storage.setItem(BESTS_KEY, text);
    return storage.getItem(BESTS_KEY) === text;
  } catch { return false; }
}

export function bestsStatesEqual(a: PersonalBests, b: PersonalBests): boolean {
  return JSON.stringify(sanitizeBests(a)) === JSON.stringify(sanitizeBests(b));
}

export type BestsCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One change as a transaction: a stale tab refuses and hands back the
 *  stored slot instead of erasing another tab's progress; a failed or
 *  silent write hands back `base`, so nothing is announced as banked
 *  when a reload would lose it. Host adopts `state` in every outcome
 *  (and may replay its one real event onto a stale slot once). */
export function commitBestsChange({ base, next, storage }: {
  base: PersonalBests;
  next: PersonalBests;
  storage?: BestsStorage;
}): { status: BestsCommitStatus; state: PersonalBests } {
  const stored = loadBests(storage);
  if (!bestsStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveBests(next, storage)) {
    return { status: 'write-failed', state: sanitizeBests(base) };
  }
  return { status: 'saved', state: sanitizeBests(next) };
}


/** Fold current real state into bests; returns same reference if nothing improved. */
export function updateBests(b: PersonalBests, stats: PlayerStats, fight: FightingState): PersonalBests {
  const score = styleScore(fight.p1Combo);
  const next: PersonalBests = {
    ...b,
    bestCombo: Math.max(b.bestCombo, nonNeg(fight.p1Combo)),
    bestStyleScore: Math.max(b.bestStyleScore, score),
    highestLevel: Math.max(b.highestLevel, nonNeg(stats.level)),
    mostDefeated: Math.max(b.mostDefeated, nonNeg(stats.defeatedCount)),
    longestWallRun: Math.max(b.longestWallRun, Math.floor(stats.wallRunDistance || 0)),
    arenaWins: Math.max(b.arenaWins, nonNeg(fight.p1Wins)),
  };
  next.bestStyleRank = styleRank(next.bestStyleScore)?.letter ?? null;
  const changed = (Object.keys(next) as (keyof PersonalBests)[]).some((k) => next[k] !== b[k]);
  return changed ? next : b;
}

// --- Photo mode: frame/filter/caption state for the share card. ---
export type PhotoFrame = 'circuit' | 'letterbox' | 'none';
export type PhotoFilter = 'none' | 'golden-mist' | 'cyan-circuit' | 'mono';

export interface PhotoState { open: boolean; grid: boolean; frame: PhotoFrame; filter: PhotoFilter; hideUi: boolean; caption: string }

export const DEFAULT_PHOTO: PhotoState = { open: false, grid: true, frame: 'circuit', filter: 'none', hideUi: true, caption: '' };

export const PHOTO_FILTER_CSS: Record<PhotoFilter, string> = {
  none: 'none',
  'golden-mist': 'sepia(.35) saturate(1.2) brightness(1.05)',
  'cyan-circuit': 'hue-rotate(15deg) saturate(1.35) contrast(1.08)',
  mono: 'grayscale(1) contrast(1.1)',
};

export function cyclePhoto<T extends string>(options: readonly T[], current: T): T {
  const i = options.indexOf(current);
  return options[(i + 1) % options.length];
}

export function sanitizeCaption(raw: string): string {
  return String(raw ?? '').replace(/[<>&"]/g, '').slice(0, 80);
}

export const PHOTO_PROMPTS = [
  'Frame the tower through the golden mist.',
  'Ajaye, blue Sleeve on the left forearm, facing the gate.',
  'Cipher\'s hologram against the circuit sky.',
  'The settlement at dusk, pylons aligned.',
];

export function photoPrompt(date = new Date()): string {
  const key = date.toISOString().slice(0, 10);
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PHOTO_PROMPTS[hash % PHOTO_PROMPTS.length];
}

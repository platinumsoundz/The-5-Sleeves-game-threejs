// Local leaderboards: run/match history boards for Boss Rush, the Arena
// Ladder and Raid attempts, plus the personal-bests board derived from the
// existing records.
//
// Scope honesty: these are records on this device only. There is no global
// board and no fake rivals — an empty board says so and explains how to
// fill it. Points/ranks/titles are display-only: they grant nothing, buy
// nothing, and never map to credits or any paid balance.
//
// The aggregate records (bossRush.ts / arenaLadder.ts / style-bests-photo.ts)
// remain the source of truth for personal bests; this module adds the
// per-run history those aggregates cannot show (every run, sortable), and
// links entries to their match replay when one was recorded.
import { BOSS_RUSH_TOTAL, type BossRushBest, type BossRushRank } from './bossRush';
import { ARENA_RUNGS, type ArenaLadderState } from './arenaLadder';
import type { PersonalBests } from './style-bests-photo';
import { RAIDS, raidBest, totalRaidClears, type RaidRecords } from './raid';
import { isDifficultyId, type DifficultyId } from './difficulty';

export const LEADERBOARDS_KEY = 'sleeves-threejs.leaderboards.v1';
export const MAX_BOARD_ENTRIES = 50;

export interface BossRushEntry {
  id: string;
  /** ISO timestamp the run finished. */
  at: string;
  bossesCleared: number;
  totalBosses: number;
  elapsedMs: number;
  completed: boolean;
  rank: BossRushRank;
  displayPoints: number;
  /** Replay of the run's final boss match, when recorded. */
  replayId: string | null;
}

export interface ArenaEntry {
  id: string;
  at: string;
  rung: number;
  rungTitle: string;
  won: boolean;
  pointsEarned: number;
  p1Hp: number;
  bestCombo: number;
  timerLeft: number;
  newlyCleared: boolean;
  replayId: string | null;
}

export interface RaidEntry {
  id: string;
  at: string;
  raidId: string;
  raidTitle: string;
  phasesCleared: number;
  totalPhases: number;
  elapsedMs: number;
  completed: boolean;
  rank: BossRushRank;
  displayPoints: number;
  difficulty: DifficultyId;
  ngTier: number;
  /** Replay of the attempt's final phase match, when recorded. */
  replayId: string | null;
}

export interface LeaderboardStore {
  scope: 'local-device';
  bossRush: BossRushEntry[];
  arena: ArenaEntry[];
  raid: RaidEntry[];
}

export const EMPTY_LEADERBOARDS: LeaderboardStore = {
  scope: 'local-device', bossRush: [], arena: [], raid: [],
};

const RANKS: readonly BossRushRank[] = ['S', 'A', 'B', 'C', 'D', 'E', 'F'];
const MAX_RUN_MS = 4 * 60 * 60_000;

function clampInt(v: unknown, min: number, max: number, fallback = min): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function cleanId(raw: unknown, fallback: string): string {
  const cleaned = String(raw ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || fallback;
}

function cleanTitle(raw: unknown, fallback: string): string {
  const cleaned = String(raw ?? '')
    .replace(/[<>&"'`\\]/g, '')
    .split('')
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  return cleaned || fallback;
}

function cleanAt(raw: unknown): string {
  return typeof raw === 'string' && !Number.isNaN(Date.parse(raw))
    ? new Date(raw).toISOString()
    : new Date(0).toISOString();
}

function cleanReplayId(raw: unknown): string | null {
  const cleaned = cleanId(raw, '');
  return cleaned || null;
}

export function sanitizeBossRushEntry(raw: unknown): BossRushEntry | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<BossRushEntry>;
  const bossesCleared = clampInt(r.bossesCleared, 0, BOSS_RUSH_TOTAL);
  const at = cleanAt(r.at);
  return {
    id: cleanId(r.id, `boss-${at}`),
    at,
    bossesCleared,
    totalBosses: BOSS_RUSH_TOTAL,
    elapsedMs: clampInt(r.elapsedMs, 0, MAX_RUN_MS),
    completed: bossesCleared >= BOSS_RUSH_TOTAL,
    rank: RANKS.includes(r.rank as BossRushRank) ? (r.rank as BossRushRank) : 'F',
    displayPoints: clampInt(r.displayPoints, 0, 1_000_000),
    replayId: cleanReplayId(r.replayId),
  };
}

export function sanitizeArenaEntry(raw: unknown): ArenaEntry | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ArenaEntry>;
  const rung = clampInt(r.rung, 1, ARENA_RUNGS.length, 1);
  const at = cleanAt(r.at);
  return {
    id: cleanId(r.id, `arena-${at}`),
    at,
    rung,
    rungTitle: cleanTitle(r.rungTitle, ARENA_RUNGS[rung - 1].title),
    won: r.won === true,
    pointsEarned: clampInt(r.pointsEarned, 0, 1_000_000),
    p1Hp: clampInt(r.p1Hp, 0, 100),
    bestCombo: clampInt(r.bestCombo, 0, 999),
    timerLeft: clampInt(r.timerLeft, 0, 99),
    newlyCleared: r.newlyCleared === true && r.won === true,
    replayId: cleanReplayId(r.replayId),
  };
}

export function sanitizeRaidEntry(raw: unknown): RaidEntry | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<RaidEntry>;
  const raid = RAIDS.find((def) => def.id === r.raidId) ?? RAIDS[0];
  const phasesCleared = clampInt(r.phasesCleared, 0, raid.phases.length);
  const at = cleanAt(r.at);
  return {
    id: cleanId(r.id, `raid-${at}`),
    at,
    raidId: raid.id,
    raidTitle: raid.title,
    phasesCleared,
    totalPhases: raid.phases.length,
    elapsedMs: clampInt(r.elapsedMs, 0, MAX_RUN_MS),
    completed: phasesCleared >= raid.phases.length,
    rank: RANKS.includes(r.rank as BossRushRank) ? (r.rank as BossRushRank) : 'F',
    displayPoints: clampInt(r.displayPoints, 0, 1_000_000),
    difficulty: isDifficultyId(r.difficulty) ? r.difficulty : 'normal',
    ngTier: clampInt(r.ngTier, 0, 10),
    replayId: cleanReplayId(r.replayId),
  };
}

export function sanitizeLeaderboards(raw: unknown): LeaderboardStore {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<LeaderboardStore>;
  const dedupe = <T extends { id: string; at: string }>(entries: (T | null)[]): T[] => {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const entry of entries) {
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      out.push(entry);
    }
    return out
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, MAX_BOARD_ENTRIES);
  };
  return {
    scope: 'local-device',
    bossRush: dedupe((Array.isArray(r.bossRush) ? r.bossRush : []).map(sanitizeBossRushEntry)),
    arena: dedupe((Array.isArray(r.arena) ? r.arena : []).map(sanitizeArenaEntry)),
    // Optional in pre-raid stores/bundles: absent means no raid history yet.
    raid: dedupe((Array.isArray(r.raid) ? r.raid : []).map(sanitizeRaidEntry)),
  };
}

export interface LeaderboardsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadLeaderboards(storage: Pick<Storage, 'getItem'> = localStorage): LeaderboardStore {
  try { return sanitizeLeaderboards(JSON.parse(storage.getItem(LEADERBOARDS_KEY) ?? 'null')); }
  catch { return sanitizeLeaderboards(null); }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveLeaderboards(
  store: LeaderboardStore,
  storage: LeaderboardsStorage = localStorage,
): boolean {
  try {
    const text = JSON.stringify(sanitizeLeaderboards(store));
    storage.setItem(LEADERBOARDS_KEY, text);
    return storage.getItem(LEADERBOARDS_KEY) === text;
  } catch { return false; }
}

export function leaderboardsStatesEqual(a: LeaderboardStore, b: LeaderboardStore): boolean {
  return JSON.stringify(sanitizeLeaderboards(a)) === JSON.stringify(sanitizeLeaderboards(b));
}

export type LeaderboardsCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One change as a transaction: a stale tab refuses and hands back the
 *  stored slot instead of erasing another tab's progress; a failed or
 *  silent write hands back `base`, so nothing is announced as banked
 *  when a reload would lose it. Host adopts `state` in every outcome
 *  (and may replay its one real event onto a stale slot once). */
export function commitLeaderboardsChange({ base, next, storage }: {
  base: LeaderboardStore;
  next: LeaderboardStore;
  storage?: LeaderboardsStorage;
}): { status: LeaderboardsCommitStatus; state: LeaderboardStore } {
  const stored = loadLeaderboards(storage);
  if (!leaderboardsStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveLeaderboards(next, storage)) {
    return { status: 'write-failed', state: sanitizeLeaderboards(base) };
  }
  return { status: 'saved', state: sanitizeLeaderboards(next) };
}


export function addBossRushEntry(store: LeaderboardStore, entry: BossRushEntry): LeaderboardStore {
  return sanitizeLeaderboards({ ...store, bossRush: [entry, ...store.bossRush] });
}

export function addArenaEntry(store: LeaderboardStore, entry: ArenaEntry): LeaderboardStore {
  return sanitizeLeaderboards({ ...store, arena: [entry, ...store.arena] });
}

export function addRaidEntry(store: LeaderboardStore, entry: RaidEntry): LeaderboardStore {
  return sanitizeLeaderboards({ ...store, raid: [entry, ...(store.raid ?? [])] });
}

/** Attach a replay id to the most recent matching entry that lacks one.
 *  Used when the replay lands just after the result was banked. Pure. */
export function linkReplayToLatest(
  store: LeaderboardStore,
  board: 'bossRush' | 'arena' | 'raid',
  replayId: string,
): LeaderboardStore {
  const entries = store[board];
  const idx = entries.findIndex((e) => e.replayId === null);
  if (idx < 0) return store;
  const next = entries.map((e, i) => (i === idx ? { ...e, replayId } : e));
  return sanitizeLeaderboards({ ...store, [board]: next });
}

export function clearLeaderboards(): LeaderboardStore {
  return { scope: 'local-device', bossRush: [], arena: [], raid: [] };
}

// --- Sorting (stable, total orders; ties break by recency then id) ---

export type BossRushSort = 'best-run' | 'fastest-clear' | 'most-points' | 'recent';
export type RaidSort = 'best-attempt' | 'fastest-clear' | 'most-points' | 'recent';

export const RAID_SORTS: { id: RaidSort; label: string }[] = [
  { id: 'best-attempt', label: 'Best attempt (phases, then time)' },
  { id: 'fastest-clear', label: 'Fastest full clear' },
  { id: 'most-points', label: 'Most display points' },
  { id: 'recent', label: 'Most recent' },
];
export type ArenaSort = 'most-points' | 'highest-rung' | 'best-combo' | 'recent';

export const BOSS_RUSH_SORTS: { id: BossRushSort; label: string }[] = [
  { id: 'best-run', label: 'Best run (bosses, then time)' },
  { id: 'fastest-clear', label: 'Fastest full clear' },
  { id: 'most-points', label: 'Most display points' },
  { id: 'recent', label: 'Most recent' },
];

export const ARENA_SORTS: { id: ArenaSort; label: string }[] = [
  { id: 'most-points', label: 'Most points earned' },
  { id: 'highest-rung', label: 'Highest rung' },
  { id: 'best-combo', label: 'Best combo' },
  { id: 'recent', label: 'Most recent' },
];

function byRecent<T extends { at: string; id: string }>(a: T, b: T): number {
  return b.at.localeCompare(a.at) || a.id.localeCompare(b.id);
}

export function sortBossRushEntries(entries: BossRushEntry[], sort: BossRushSort): BossRushEntry[] {
  const list = [...entries];
  switch (sort) {
    case 'fastest-clear':
      // Clears first by time; partial runs after, by bosses then time.
      return list.sort((a, b) =>
        Number(b.completed) - Number(a.completed)
        || (a.completed && b.completed
          ? a.elapsedMs - b.elapsedMs
          : b.bossesCleared - a.bossesCleared || a.elapsedMs - b.elapsedMs)
        || byRecent(a, b));
    case 'most-points':
      return list.sort((a, b) => b.displayPoints - a.displayPoints || byRecent(a, b));
    case 'recent':
      return list.sort(byRecent);
    case 'best-run':
    default:
      return list.sort((a, b) =>
        b.bossesCleared - a.bossesCleared
        || a.elapsedMs - b.elapsedMs
        || byRecent(a, b));
  }
}

export function sortArenaEntries(entries: ArenaEntry[], sort: ArenaSort): ArenaEntry[] {
  const list = [...entries];
  switch (sort) {
    case 'highest-rung':
      return list.sort((a, b) =>
        b.rung - a.rung || Number(b.won) - Number(a.won)
        || b.pointsEarned - a.pointsEarned || byRecent(a, b));
    case 'best-combo':
      return list.sort((a, b) => b.bestCombo - a.bestCombo || byRecent(a, b));
    case 'recent':
      return list.sort(byRecent);
    case 'most-points':
    default:
      return list.sort((a, b) => b.pointsEarned - a.pointsEarned || byRecent(a, b));
  }
}

export function sortRaidEntries(entries: RaidEntry[], sort: RaidSort): RaidEntry[] {
  const list = [...entries];
  switch (sort) {
    case 'fastest-clear':
      return list.sort((a, b) =>
        Number(b.completed) - Number(a.completed)
        || (a.completed && b.completed
          ? a.elapsedMs - b.elapsedMs
          : b.phasesCleared - a.phasesCleared || a.elapsedMs - b.elapsedMs)
        || byRecent(a, b));
    case 'most-points':
      return list.sort((a, b) => b.displayPoints - a.displayPoints || byRecent(a, b));
    case 'recent':
      return list.sort(byRecent);
    case 'best-attempt':
    default:
      return list.sort((a, b) =>
        b.phasesCleared - a.phasesCleared
        || a.elapsedMs - b.elapsedMs
        || byRecent(a, b));
  }
}

// --- Personal-bests board (derived from the aggregate records) ---

export interface BestRow {
  id: string;
  label: string;
  value: string;
  detail: string;
  /** True when nothing has been recorded for this row yet. */
  empty: boolean;
}

/**
 * One board unifying every personal best: style/combo, Boss Rush and Arena
 * aggregates. Rows with no record yet are marked empty so the UI can show
 * an honest "not set yet" state instead of a misleading zero.
 */
export function personalBestRows(
  bests: PersonalBests,
  bossBest: BossRushBest,
  ladder: ArenaLadderState,
  formatTime: (ms: number) => string,
  raidRecords?: RaidRecords,
): BestRow[] {
  const raidClears = raidRecords ? totalRaidClears(raidRecords) : 0;
  const raidAttempts = raidRecords
    ? RAIDS.reduce((sum, raid) => sum + raidBest(raidRecords, raid).attempts, 0)
    : 0;
  const fastestRaid = raidRecords
    ? RAIDS
      .map((raid) => ({ raid, best: raidBest(raidRecords, raid) }))
      .filter(({ best }) => best.bestTimeMs !== null)
      .sort((a, b) => (a.best.bestTimeMs ?? 0) - (b.best.bestTimeMs ?? 0))[0]
    : undefined;
  return [
    {
      id: 'raid-clear',
      label: 'Raid — fastest world-boss clear',
      value: fastestRaid?.best.bestTimeMs != null
        ? formatTime(fastestRaid.best.bestTimeMs)
        : 'Not set yet',
      detail: fastestRaid
        ? `${fastestRaid.raid.title} · Rank ${fastestRaid.best.bestRank ?? '—'} · ${raidClears} clears in ${raidAttempts} attempts`
        : raidAttempts > 0
          ? `${raidAttempts} attempts, no full clear yet.`
          : 'Clear a multi-phase Raid to set this record.',
      empty: !fastestRaid,
    },
    {
      id: 'boss-clear',
      label: 'Boss Rush — fastest clear',
      value: bossBest.bestTimeMs !== null ? formatTime(bossBest.bestTimeMs) : 'Not set yet',
      detail: bossBest.bestTimeMs !== null
        ? `Rank ${bossBest.bestRank ?? '—'} · ${bossBest.clears} clears in ${bossBest.runs} runs`
        : bossBest.runs > 0
          ? `Best run ${bossBest.bestBossesCleared}/${BOSS_RUSH_TOTAL} bosses · ${bossBest.runs} runs`
          : 'Finish a Boss Rush run to set this record.',
      empty: bossBest.bestTimeMs === null,
    },
    {
      id: 'arena-rank',
      label: 'Arena Ladder — highest rung',
      value: ladder.highestCleared > 0
        ? `Rung ${ladder.highestCleared}/${ARENA_RUNGS.length}`
        : 'Not set yet',
      detail: ladder.highestCleared > 0
        ? `${ladder.points.toLocaleString()} pts · ${ladder.wins}W–${ladder.losses}L · best streak ${ladder.bestStreak}`
        : 'Clear Arena rung 1 to set this record.',
      empty: ladder.highestCleared === 0,
    },
    {
      id: 'best-combo',
      label: 'Best combo',
      value: bests.bestCombo > 0 ? `×${bests.bestCombo}` : 'Not set yet',
      detail: ladder.bestCombo > 0 ? `Arena best ×${ladder.bestCombo}` : 'Land a combo chain in any fight.',
      empty: bests.bestCombo === 0,
    },
    {
      id: 'best-style',
      label: 'Best style rank',
      value: bests.bestStyleRank ? `${bests.bestStyleRank} · ${bests.bestStyleScore}` : 'Not set yet',
      detail: 'Style score grows with combo chains.',
      empty: !bests.bestStyleRank,
    },
    {
      id: 'highest-level',
      label: 'Highest story level',
      value: bests.highestLevel > 0 ? String(bests.highestLevel) : 'Not set yet',
      detail: `${bests.mostDefeated} hostiles defeated at most in a run.`,
      empty: bests.highestLevel === 0,
    },
    {
      id: 'wall-run',
      label: 'Longest wall-run',
      value: bests.longestWallRun > 0 ? `${bests.longestWallRun}m` : 'Not set yet',
      detail: 'Story Mode traversal record.',
      empty: bests.longestWallRun === 0,
    },
  ];
}

export function hasAnyRecord(
  bests: PersonalBests,
  bossBest: BossRushBest,
  ladder: ArenaLadderState,
  store: LeaderboardStore,
  raidRecords?: RaidRecords,
): boolean {
  return (raidRecords ? totalRaidClears(raidRecords) > 0 : false)
    || (store.raid?.length ?? 0) > 0
    || bossBest.runs > 0
    || ladder.highestCleared > 0
    || ladder.wins + ladder.losses > 0
    || bests.bestCombo > 0
    || bests.highestLevel > 0
    || store.bossRush.length > 0
    || store.arena.length > 0;
}

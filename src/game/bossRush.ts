// Guild Boss Rush: one sequential run through eight escalating bosses.
//
// Built on the Arena Ladder's proven shape (arenaLadder.ts): the same eight
// escalating modifier steps (opponent HP, AI aggression, round timer,
// starting meter) and the same existing fighters/stages, but chained into a
// single timed run instead of unlock-one-at-a-time rungs. Win a boss and the
// next one steps in automatically; lose and the run ends. There is no
// mid-run save and no skipping — the run timer and personal best are the
// point.
//
// Rewards are display-only: display points and display titles are a record
// on this device. They grant nothing, buy nothing, and never map to credits
// or any paid balance.
//
// Canon guard: the four elemental domains are Wind, Water, Earth and Fire.
// Cipher is a distinct ally who appears here only as a sparring-hologram
// boss; she is not a domain and is never selectable as one. Boss Rush
// fighter selection is isolated from any legacy 'cipher' sleeve value (see
// bossRushFighterConfig) and the selectable domain list in canon.ts
// (DOMAIN_LIST) contains only the four domains.
import type { CharacterConfig, ElementDomain, FightingStageId } from '../types/game';
import { ARENA_RUNGS } from './arenaLadder';

/** The only selectable Sleeve domains, in canon order. Cipher is not one. */
export const BOSS_RUSH_DOMAINS: readonly ElementDomain[] = ['wind', 'water', 'earth', 'fire'];

export interface BossRushBoss {
  /** 1-based position in the run. */
  boss: number;
  id: string;
  title: string;
  opponentId: string;
  stageId: FightingStageId;
  modifierLabel: string;
  /** Opponent HP multiplier applied by the engine (1 = standard 100 HP). */
  p2HpMultiplier: number;
  /** Extra AI aggression (faster decisions, faster approach). */
  aiAggroBonus: number;
  timerSeconds: number;
  p1StartEnergy: number;
  /** Display-only points for clearing this boss in a run. */
  displayPoints: number;
  /** Display-only title shown on the results screen when cleared. */
  rewardTitle: string;
}

const BOSS_TITLES: { title: string; rewardTitle: string }[] = [
  { title: 'Gatekeeper Sentinel', rewardTitle: 'Gatebreaker' },
  { title: 'Ash-Zone Enforcer', rewardTitle: 'Ashwalker' },
  { title: 'MK-V Rebind Unit', rewardTitle: 'Circuit Breaker' },
  { title: 'Cipher Sparring Hologram', rewardTitle: 'Hologram Duelist' },
  { title: 'Sensei — First Examination', rewardTitle: 'Dojo Tested' },
  { title: "Warden's Shadow", rewardTitle: 'Shadow Lifter' },
  { title: 'Cipher Prime Hologram', rewardTitle: 'Prime Duelist' },
  { title: 'Sensei — Sleevebound Final', rewardTitle: 'Sleevebound Rush Champion' },
];

/**
 * The eight bosses, in run order. Opponents, stages and the escalating
 * modifiers are reused verbatim from the Arena Ladder rungs so the two modes
 * stay in step; only the boss framing and display rewards differ.
 */
export const BOSS_RUSH_BOSSES: BossRushBoss[] = ARENA_RUNGS.map((rung, i) => ({
  boss: rung.rung,
  id: `boss-rush-${rung.id}`,
  title: BOSS_TITLES[i].title,
  opponentId: rung.opponentId,
  stageId: rung.stageId,
  modifierLabel: rung.modifierLabel,
  p2HpMultiplier: rung.p2HpMultiplier,
  aiAggroBonus: rung.aiAggroBonus,
  timerSeconds: rung.timerSeconds,
  p1StartEnergy: rung.p1StartEnergy,
  displayPoints: rung.basePoints,
  rewardTitle: BOSS_TITLES[i].rewardTitle,
}));

export const BOSS_RUSH_TOTAL = BOSS_RUSH_BOSSES.length;

export type BossRushRank = 'S' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

const RANK_ORDER: BossRushRank[] = ['S', 'A', 'B', 'C', 'D', 'E', 'F'];

/**
 * Rank for one finished run. A full clear ranks by run time; a partial run
 * ranks by bosses cleared and can never outrank a clear.
 */
export function bossRushRank(bossesCleared: number, elapsedMs: number): BossRushRank {
  const cleared = Math.min(BOSS_RUSH_TOTAL, Math.max(0, Math.floor(bossesCleared) || 0));
  if (cleared >= BOSS_RUSH_TOTAL) {
    if (elapsedMs <= 10 * 60_000) return 'S';
    if (elapsedMs <= 14 * 60_000) return 'A';
    if (elapsedMs <= 20 * 60_000) return 'B';
    return 'C';
  }
  if (cleared >= 7) return 'D';
  if (cleared >= 4) return 'E';
  return 'F';
}

function betterRank(a: BossRushRank | null, b: BossRushRank): BossRushRank {
  if (!a) return b;
  return RANK_ORDER.indexOf(b) < RANK_ORDER.indexOf(a) ? b : a;
}

/** Display-only points for a finished run (cleared bosses + clear time bonus). */
export function displayPointsForRun(bossesCleared: number, elapsedMs: number): number {
  const cleared = Math.min(BOSS_RUSH_TOTAL, Math.max(0, Math.floor(bossesCleared) || 0));
  const bossPoints = BOSS_RUSH_BOSSES.slice(0, cleared).reduce((sum, b) => sum + b.displayPoints, 0);
  if (cleared < BOSS_RUSH_TOTAL) return bossPoints;
  const minutesUnderPar = Math.max(0, 20 - Math.floor(elapsedMs / 60_000));
  return bossPoints + minutesUnderPar * 25;
}

/** Run-clock formatting: m:ss.t, or h:mm:ss once past an hour. */
export function formatRunTime(ms: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(ms) ? ms : 0));
  const tenths = Math.floor((total % 1000) / 100);
  const seconds = Math.floor(total / 1000) % 60;
  const minutes = Math.floor(total / 60_000) % 60;
  const hours = Math.floor(total / 3_600_000);
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${ss}`;
  return `${minutes}:${ss}.${tenths}`;
}

export interface BossRushBest {
  scope: 'local-device';
  /** Finished runs (cleared or knocked out; abandoned runs are not counted). */
  runs: number;
  /** Full eight-boss clears. */
  clears: number;
  /** Most bosses cleared in a single run, 0..BOSS_RUSH_TOTAL. */
  bestBossesCleared: number;
  /** Fastest full-clear time in ms; null until the first clear. */
  bestTimeMs: number | null;
  /** Best rank ever earned; null until the first finished run. */
  bestRank: BossRushRank | null;
}

export const EMPTY_BOSS_RUSH_BEST: BossRushBest = {
  scope: 'local-device', runs: 0, clears: 0, bestBossesCleared: 0,
  bestTimeMs: null, bestRank: null,
};

export const BOSS_RUSH_KEY = 'sleeves-threejs.boss-rush.v1';

const MAX_RUN_MS = 4 * 60 * 60_000;

function clampInt(v: unknown, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

export function sanitizeBossRushBest(raw: unknown): BossRushBest {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<BossRushBest>;
  const clears = clampInt(r.clears, 0, 100000);
  const runs = Math.max(clears, clampInt(r.runs, 0, 100000));
  const bestTimeRaw = Number(r.bestTimeMs);
  const bestTimeMs = clears > 0 && Number.isFinite(bestTimeRaw) && bestTimeRaw >= 1000
    ? Math.min(MAX_RUN_MS, Math.floor(bestTimeRaw))
    : null;
  const bestRank = RANK_ORDER.includes(r.bestRank as BossRushRank)
    ? (r.bestRank as BossRushRank)
    : null;
  return {
    scope: 'local-device',
    runs,
    clears,
    bestBossesCleared: clears > 0
      ? BOSS_RUSH_TOTAL
      : clampInt(r.bestBossesCleared, 0, BOSS_RUSH_TOTAL),
    bestTimeMs,
    bestRank: runs > 0 ? bestRank : null,
  };
}

export interface BossRushBestStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadBossRushBest(storage: Pick<Storage, 'getItem'> = localStorage): BossRushBest {
  try { return sanitizeBossRushBest(JSON.parse(storage.getItem(BOSS_RUSH_KEY) ?? 'null')); }
  catch { return sanitizeBossRushBest(null); }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveBossRushBest(s: BossRushBest, storage: BossRushBestStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizeBossRushBest(s));
    storage.setItem(BOSS_RUSH_KEY, text);
    return storage.getItem(BOSS_RUSH_KEY) === text;
  } catch { return false; }
}

export function bossRushBestStatesEqual(a: BossRushBest, b: BossRushBest): boolean {
  return JSON.stringify(sanitizeBossRushBest(a)) === JSON.stringify(sanitizeBossRushBest(b));
}

export type BossRushBestCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One change as a transaction: a stale tab refuses and hands back the
 *  stored slot instead of erasing another tab's progress; a failed or
 *  silent write hands back `base`, so nothing is announced as banked
 *  when a reload would lose it. Host adopts `state` in every outcome
 *  (and may replay its one real event onto a stale slot once). */
export function commitBossRushBestChange({ base, next, storage }: {
  base: BossRushBest;
  next: BossRushBest;
  storage?: BossRushBestStorage;
}): { status: BossRushBestCommitStatus; state: BossRushBest } {
  const stored = loadBossRushBest(storage);
  if (!bossRushBestStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveBossRushBest(next, storage)) {
    return { status: 'write-failed', state: sanitizeBossRushBest(base) };
  }
  return { status: 'saved', state: sanitizeBossRushBest(next) };
}


export function resetBossRushBest(): BossRushBest {
  return { ...EMPTY_BOSS_RUSH_BEST };
}

export interface BossRushRunOutcome {
  bossesCleared: number;
  elapsedMs: number;
}

export interface BossRushRunResult {
  best: BossRushBest;
  bossesCleared: number;
  totalBosses: number;
  elapsedMs: number;
  completed: boolean;
  rank: BossRushRank;
  displayPoints: number;
  /** Display titles earned this run, in boss order. */
  rewardTitles: string[];
  isNewBestTime: boolean;
  isNewBestProgress: boolean;
  isNewBestRank: boolean;
}

/**
 * Bank one finished run. Pure: returns the next personal-best state, never
 * mutates input. Only a full clear can set the best time; partial runs still
 * count toward runs, best progress and best rank.
 */
export function recordBossRushRun(prev: BossRushBest, outcome: BossRushRunOutcome): BossRushRunResult {
  const s = sanitizeBossRushBest(prev);
  const bossesCleared = clampInt(outcome.bossesCleared, 0, BOSS_RUSH_TOTAL);
  const elapsedMs = clampInt(outcome.elapsedMs, 0, MAX_RUN_MS);
  const completed = bossesCleared >= BOSS_RUSH_TOTAL;
  const rank = bossRushRank(bossesCleared, elapsedMs);
  const isNewBestTime = completed && (s.bestTimeMs === null || elapsedMs < s.bestTimeMs);
  const isNewBestProgress = bossesCleared > s.bestBossesCleared;
  const nextRank = betterRank(s.bestRank, rank);
  const next: BossRushBest = {
    scope: 'local-device',
    runs: s.runs + 1,
    clears: s.clears + (completed ? 1 : 0),
    bestBossesCleared: Math.max(s.bestBossesCleared, bossesCleared),
    bestTimeMs: isNewBestTime ? elapsedMs : s.bestTimeMs,
    bestRank: nextRank,
  };
  return {
    best: next,
    bossesCleared,
    totalBosses: BOSS_RUSH_TOTAL,
    elapsedMs,
    completed,
    rank,
    displayPoints: displayPointsForRun(bossesCleared, elapsedMs),
    rewardTitles: BOSS_RUSH_BOSSES.slice(0, bossesCleared).map((b) => b.rewardTitle),
    isNewBestTime,
    isNewBestProgress,
    isNewBestRank: nextRank !== s.bestRank,
  };
}

/**
 * Canon isolation for fighter selection: a legacy custom character whose
 * saved sleeve is 'cipher' (from before the selectable list was corrected)
 * enters Boss Rush attuned to Wind instead. Cipher is never selectable as a
 * domain here, and the saved character itself is left untouched.
 */
export function bossRushFighterConfig(config: CharacterConfig): CharacterConfig {
  if (BOSS_RUSH_DOMAINS.includes(config.sleeveDomain)) return config;
  return { ...config, sleeveDomain: 'wind' };
}

// Guild Arena Ladder: an 8-rung ranked climb on top of the fighting engine.
//
// Distinct from the 4-stage Arcade run inside Fighting Mode: rungs unlock one
// at a time and stay unlocked, each rung carries a real modifier (opponent
// HP, AI aggression, round timer, starting meter) that the engine applies,
// and results bank local ladder points / rank / streak on this device only.
// Points are a personal record — they grant nothing, buy nothing, and never
// map to credits or any paid balance. Cipher appears only as a sparring
// hologram trial; she is not a domain and there is no fifth domain.
import type { FightingStageId } from '../types/game';

export interface ArenaRung {
  /** 1-based rung number. */
  rung: number;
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
  /** Base points for a first clear, before performance bonuses. */
  basePoints: number;
}

export const ARENA_RUNGS: ArenaRung[] = [
  { rung: 1, id: 'gate-initiate', title: 'Gate Initiate', opponentId: 'soldier', stageId: 'rebind-rooftop', modifierLabel: 'Standard duel — learn the ladder', p2HpMultiplier: 1, aiAggroBonus: 0, timerSeconds: 60, p1StartEnergy: 40, basePoints: 100 },
  { rung: 2, id: 'ash-contender', title: 'Ash Contender', opponentId: 'orc', stageId: 'rebind-rooftop', modifierLabel: 'Enforcer armour: +10% opponent HP', p2HpMultiplier: 1.1, aiAggroBonus: 0.02, timerSeconds: 60, p1StartEnergy: 40, basePoints: 150 },
  { rung: 3, id: 'circuit-adept', title: 'Circuit Adept', opponentId: 'robot', stageId: 'tower-spire', modifierLabel: 'Spire clock: 55s rounds, sharper AI', p2HpMultiplier: 1.15, aiAggroBonus: 0.04, timerSeconds: 55, p1StartEnergy: 40, basePoints: 200 },
  { rung: 4, id: 'hologram-trial', title: 'Hologram Trial', opponentId: 'cipher', stageId: 'tower-spire', modifierLabel: 'Cipher sparring hologram — a trial, not a domain', p2HpMultiplier: 1.2, aiAggroBonus: 0.06, timerSeconds: 55, p1StartEnergy: 50, basePoints: 300 },
  { rung: 5, id: 'dojo-challenger', title: 'Dojo Challenger', opponentId: 'sensei', stageId: 'sanctuary-dojo', modifierLabel: 'Sensei: first to 3 clean touches, nonlethal — stop at the yield (50s rounds)', p2HpMultiplier: 1.25, aiAggroBonus: 0.08, timerSeconds: 50, p1StartEnergy: 50, basePoints: 400 },
  { rung: 6, id: 'wardens-shadow', title: "Warden's Shadow", opponentId: 'orc', stageId: 'tower-spire', modifierLabel: 'Heavy frame: +35% opponent HP', p2HpMultiplier: 1.35, aiAggroBonus: 0.1, timerSeconds: 50, p1StartEnergy: 40, basePoints: 550 },
  { rung: 7, id: 'cipher-prime', title: 'Cipher Prime', opponentId: 'cipher', stageId: 'rebind-rooftop', modifierLabel: 'Prime hologram: 45s rounds, full aggression', p2HpMultiplier: 1.45, aiAggroBonus: 0.12, timerSeconds: 45, p1StartEnergy: 60, basePoints: 700 },
  { rung: 8, id: 'sleevebound-champion', title: 'Sleevebound Champion', opponentId: 'sensei', stageId: 'sanctuary-dojo', modifierLabel: 'Final examination: first to 3 clean touches, nonlethal — stop at the yield (+60% HP, 45s rounds)', p2HpMultiplier: 1.6, aiAggroBonus: 0.14, timerSeconds: 45, p1StartEnergy: 60, basePoints: 1000 },
];

export interface ArenaLadderState {
  scope: 'local-device';
  /** Highest rung cleared, 0 (none) .. ARENA_RUNGS.length (champion). */
  highestCleared: number;
  points: number;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  bestCombo: number;
}

export const EMPTY_LADDER: ArenaLadderState = {
  scope: 'local-device', highestCleared: 0, points: 0, wins: 0, losses: 0,
  streak: 0, bestStreak: 0, bestCombo: 0,
};

export const ARENA_LADDER_KEY = 'sleeves-threejs.arena-ladder.v1';

function clampInt(v: unknown, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

export function sanitizeLadder(raw: unknown): ArenaLadderState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ArenaLadderState>;
  const streak = clampInt(r.streak, 0, 100000);
  return {
    scope: 'local-device',
    highestCleared: clampInt(r.highestCleared, 0, ARENA_RUNGS.length),
    points: clampInt(r.points, 0, 100000000),
    wins: clampInt(r.wins, 0, 100000),
    losses: clampInt(r.losses, 0, 100000),
    streak,
    bestStreak: Math.max(streak, clampInt(r.bestStreak, 0, 100000)),
    bestCombo: clampInt(r.bestCombo, 0, 100000),
  };
}

export interface LadderStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadLadder(storage: Pick<Storage, 'getItem'> = localStorage): ArenaLadderState {
  try { return sanitizeLadder(JSON.parse(storage.getItem(ARENA_LADDER_KEY) ?? 'null')); }
  catch { return sanitizeLadder(null); }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveLadder(s: ArenaLadderState, storage: LadderStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizeLadder(s));
    storage.setItem(ARENA_LADDER_KEY, text);
    return storage.getItem(ARENA_LADDER_KEY) === text;
  } catch { return false; }
}

export function ladderStatesEqual(a: ArenaLadderState, b: ArenaLadderState): boolean {
  return JSON.stringify(sanitizeLadder(a)) === JSON.stringify(sanitizeLadder(b));
}

export type LadderCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One change as a transaction: a stale tab refuses and hands back the
 *  stored slot instead of erasing another tab's progress; a failed or
 *  silent write hands back `base`, so nothing is announced as banked
 *  when a reload would lose it. Host adopts `state` in every outcome
 *  (and may replay its one real event onto a stale slot once). */
export function commitLadderChange({ base, next, storage }: {
  base: ArenaLadderState;
  next: ArenaLadderState;
  storage?: LadderStorage;
}): { status: LadderCommitStatus; state: ArenaLadderState } {
  const stored = loadLadder(storage);
  if (!ladderStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveLadder(next, storage)) {
    return { status: 'write-failed', state: sanitizeLadder(base) };
  }
  return { status: 'saved', state: sanitizeLadder(next) };
}


/** Highest rung the player may challenge (cleared rungs stay replayable). */
export function unlockedRung(s: ArenaLadderState): number {
  return Math.min(ARENA_RUNGS.length, sanitizeLadder(s).highestCleared + 1);
}

export function canChallenge(s: ArenaLadderState, rung: number): boolean {
  return Number.isInteger(rung) && rung >= 1 && rung <= unlockedRung(s);
}

export function isChampion(s: ArenaLadderState): boolean {
  return sanitizeLadder(s).highestCleared >= ARENA_RUNGS.length;
}

/** Rank title earned from the highest rung cleared. */
export function rankTitle(s: ArenaLadderState): string {
  const cleared = sanitizeLadder(s).highestCleared;
  if (cleared <= 0) return 'Unranked';
  return ARENA_RUNGS[cleared - 1].title;
}

export interface ArenaOutcome {
  won: boolean;
  /** Player HP remaining at match end (0..100). */
  p1Hp: number;
  /** Best combo landed in the final round state. */
  p1Combo: number;
  /** Seconds left on the round timer at match end. */
  timer: number;
  /** Rounds won by the player (0..2; 0..3 vs Sensei, first to 3). */
  p1Wins: number;
}

export interface ArenaResult {
  state: ArenaLadderState;
  pointsEarned: number;
  /** True when this win cleared a rung for the first time. */
  newlyCleared: boolean;
  champion: boolean;
  rankTitle: string;
}

/**
 * Bank one ladder match. Pure: returns the next state, never mutates input.
 * Locked or unknown rungs are refused (state returned sanitised, 0 points) so
 * a forged result can never skip the climb. Replaying a cleared rung pays
 * half base points; a loss pays a small consolation for rounds taken.
 */
export function recordArenaResult(
  prev: ArenaLadderState,
  rung: number,
  outcome: ArenaOutcome,
): ArenaResult {
  const s = sanitizeLadder(prev);
  const def = ARENA_RUNGS.find((r) => r.rung === rung);
  if (!def || !canChallenge(s, rung)) {
    return { state: s, pointsEarned: 0, newlyCleared: false, champion: isChampion(s), rankTitle: rankTitle(s) };
  }
  const hpBonus = clampInt(outcome.p1Hp, 0, 100);
  const comboBonus = clampInt(outcome.p1Combo, 0, 99) * 10;
  const timeBonus = clampInt(outcome.timer, 0, 99) * 2;
  const firstClear = outcome.won && rung === s.highestCleared + 1;
  const pointsEarned = outcome.won
    ? Math.floor((firstClear ? def.basePoints : def.basePoints / 2) + hpBonus + comboBonus + timeBonus)
    : 10 + clampInt(outcome.p1Wins, 0, 3) * 15;
  const streak = outcome.won ? s.streak + 1 : 0;
  const next: ArenaLadderState = {
    scope: 'local-device',
    highestCleared: firstClear ? rung : s.highestCleared,
    points: s.points + pointsEarned,
    wins: s.wins + (outcome.won ? 1 : 0),
    losses: s.losses + (outcome.won ? 0 : 1),
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
    bestCombo: Math.max(s.bestCombo, clampInt(outcome.p1Combo, 0, 99)),
  };
  return {
    state: next,
    pointsEarned,
    newlyCleared: firstClear,
    champion: isChampion(next),
    rankTitle: rankTitle(next),
  };
}

export function resetLadder(): ArenaLadderState {
  return { ...EMPTY_LADDER };
}

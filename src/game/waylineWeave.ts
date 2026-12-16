// Wayline Weave: an original route-planning pastime for the minigames
// hub, cross-pollinated with the 3D game — both deal the identical
// seeded board, judge identically and share this record contract, so
// a seed means the same weave everywhere
// (scripts/check-wayline-weave.mjs pins the shared boards). Written
// from scratch for this project; no third-party minigame code, assets
// or names.
//
// A 5x4 survey board: walk from the start stone to the gate stone,
// stepping only to neighbouring stones, gathering all three waymarks
// on the way and never crossing an ash seam. Fewer steps score more:
// the board's shortest true route is computed exactly, and every step
// beyond it dims the score. Every reward is a display-only title: no
// XP, cash, items, healing or Sleeve power, and nothing here touches
// the campaign save. The personal best persists on this device only,
// in its own corrupt/forged-safe store.
//
// Canon guards: this is a Guild survey pastime and carries no domain
// tag at all, so the hub's four flavour slots stay exactly the four
// domains — Wind, Water, Earth and Fire. Cipher is not a stone, a
// waymark or selectable; Dark is the Darkness-spirit identity
// (Dark reserved for Kael only, not a fifth domain) and appears nowhere here.
// There is no combat, so the telegraph floor does not apply.
export const WAYLINE_WEAVE_KEY = 'five-sleeves.wayline-weave.v1';

export const WAYLINE_COLS = 5;
export const WAYLINE_ROWS = 4;
export const WAYLINE_CELLS = WAYLINE_COLS * WAYLINE_ROWS; // 20
export const WAYLINE_START = 15; // bottom-left stone
export const WAYLINE_GATE = 4; // top-right stone
export const WAYLINE_WAYMARK_COUNT = 3;
export const WAYLINE_BLOCKER_COUNT = 4;
// A weave must stay readable: generation only accepts seams that keep
// a true route (all waymarks, then the gate) within this many steps.
export const WAYLINE_ROUTE_BUDGET = 18;
// Session cap: wandering past this records nothing, so a forged
// payload cannot pad thousands of steps to look patient.
export const WAYLINE_MAX_STEPS = 40;
export const WAYLINE_MAX_SCORE = 600;
export const WAYLINE_EXTRA_STEP_PENALTY = 25;
export const WAYLINE_MIN_SCORE = 50;

export function normalizeWaylineSeed(seed: unknown): number | null {
  return typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff
    ? seed >>> 0 : null;
}

// Same hash family as the other hub games, so both codebases derive
// their boards from a seed the same way.
function seedUnit(seed: number, index: number, salt: number): number {
  let hash = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39) >>> 0;
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

function neighbours(index: number): number[] {
  const col = index % WAYLINE_COLS;
  const row = Math.floor(index / WAYLINE_COLS);
  const out: number[] = [];
  if (col > 0) out.push(index - 1);
  if (col < WAYLINE_COLS - 1) out.push(index + 1);
  if (row > 0) out.push(index - WAYLINE_COLS);
  if (row < WAYLINE_ROWS - 1) out.push(index + WAYLINE_COLS);
  return out;
}

// Exact shortest true route (start -> every waymark -> gate) by BFS
// over (stone, waymarks gathered). Returns null when unreachable.
function shortestRoute(waymarks: readonly number[], blockers: readonly number[]): number | null {
  const blocked = new Set(blockers);
  const markBit = new Map(waymarks.map((cell, i) => [cell, 1 << i]));
  const full = (1 << waymarks.length) - 1;
  const seen = new Set<number>([WAYLINE_START * 8]);
  let frontier: { cell: number; mask: number }[] = [{ cell: WAYLINE_START, mask: 0 }];
  let steps = 0;
  while (frontier.length) {
    const next: { cell: number; mask: number }[] = [];
    for (const { cell, mask } of frontier) {
      if (cell === WAYLINE_GATE && mask === full) return steps;
      for (const near of neighbours(cell)) {
        if (blocked.has(near)) continue;
        const nextMask = mask | (markBit.get(near) ?? 0);
        const key = near * 8 + nextMask;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ cell: near, mask: nextMask });
      }
    }
    frontier = next;
    steps += 1;
  }
  return null;
}

export interface WaylineBoard {
  seed: number; cols: number; rows: number; start: number; gate: number;
  waymarks: readonly number[]; blockers: readonly number[];
  optimalSteps: number;
}

/**
 * Deterministic seeded board. A monotone start-to-gate path is dealt
 * first and kept seam-free, waymarks are ranked off that path so the
 * weave always asks for a detour, and each ash seam is only laid when
 * an exact route within budget survives it — every seed is solvable.
 */
export function waylineBoard(seed: unknown): WaylineBoard | null {
  const cleanSeed = normalizeWaylineSeed(seed);
  if (cleanSeed === null) return null;
  // Monotone path: four steps right, three steps up, seeded order.
  const moves = ['R', 'R', 'R', 'R', 'U', 'U', 'U'];
  for (let i = moves.length - 1; i > 0; i--) {
    const j = Math.floor(seedUnit(cleanSeed, i, 31) * (i + 1));
    [moves[i], moves[j]] = [moves[j], moves[i]];
  }
  const path = new Set<number>([WAYLINE_START]);
  let cell = WAYLINE_START;
  for (const move of moves) {
    cell += move === 'R' ? 1 : -WAYLINE_COLS;
    path.add(cell);
  }
  const offPath: number[] = [];
  for (let i = 0; i < WAYLINE_CELLS; i++) if (!path.has(i)) offPath.push(i);
  const ranked = (salt: number): number[] => [...offPath].sort(
    (a, b) => seedUnit(cleanSeed, a, salt) - seedUnit(cleanSeed, b, salt) || a - b,
  );
  // Deal attempts until the weave genuinely asks for a detour (a
  // shortest route of at least nine steps, not the seven-step walk
  // straight to the gate); the first attempt that qualifies wins, so
  // the board stays a pure function of the seed.
  let waymarks: number[] | null = null;
  let blockers: number[] | null = null;
  for (let attempt = 0; attempt < 40 && !waymarks; attempt++) {
    const marks = ranked(32 + attempt * 101).slice(0, WAYLINE_WAYMARK_COUNT).sort((a, b) => a - b);
    const seams: number[] = [];
    for (const candidate of ranked(33 + attempt * 101)) {
      if (seams.length >= WAYLINE_BLOCKER_COUNT) break;
      if (marks.includes(candidate)) continue;
      const trial = [...seams, candidate];
      const route = shortestRoute(marks, trial);
      if (route !== null && route <= WAYLINE_ROUTE_BUDGET) seams.push(candidate);
    }
    seams.sort((a, b) => a - b);
    const route = shortestRoute(marks, seams);
    if (attempt === 39 || (route !== null && route >= 9)) {
      waymarks = marks;
      blockers = seams;
    }
  }
  const finalMarks = waymarks as number[];
  const finalSeams = blockers as number[];
  return {
    seed: cleanSeed,
    cols: WAYLINE_COLS,
    rows: WAYLINE_ROWS,
    start: WAYLINE_START,
    gate: WAYLINE_GATE,
    waymarks: finalMarks,
    blockers: finalSeams,
    optimalSteps: shortestRoute(finalMarks, finalSeams) as number,
  };
}

export function waylineScore(steps: number, optimalSteps: number): number {
  if (!Number.isFinite(steps) || !Number.isFinite(optimalSteps)) return 0;
  const extra = Math.max(0, Math.floor(steps) - Math.floor(optimalSteps));
  return Math.max(WAYLINE_MIN_SCORE, WAYLINE_MAX_SCORE - extra * WAYLINE_EXTRA_STEP_PENALTY);
}

export interface WaylineGrade { grade: string; label: string; reward: string }

const GRADE_LABELS: Record<string, string> = {
  S: 'WAYLINE KEEPER', A: 'SEAM READER', B: 'ROUTE WALKER', C: 'FIRST WEAVE',
};

export function waylineGrade(score: number): WaylineGrade {
  const clean = Number.isFinite(score) ? Math.max(0, Math.min(WAYLINE_MAX_SCORE, Math.round(score))) : 0;
  const grade = clean >= 575 ? 'S' : clean >= 475 ? 'A' : clean >= 325 ? 'B' : 'C';
  return {
    grade,
    label: GRADE_LABELS[grade],
    reward: `Title · ${GRADE_LABELS[grade].toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())} (display only)`,
  };
}

export interface WaylineSessionResult {
  seed: number; score: number; steps: number; optimalSteps: number;
  waymarks: number; grade: string; label: string; reward: string;
}

/**
 * Validate a finished weave from seed + moves alone. The score is
 * always recomputed; forged claims, illegal steps, an unfinished
 * weave and padding after completion record nothing.
 */
export function evaluateWaylineSession(payload: unknown): WaylineSessionResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as { seed?: unknown; moves?: unknown; score?: unknown; steps?: unknown };
  const board = waylineBoard(raw.seed);
  if (!board || !Array.isArray(raw.moves)) return null;
  if (raw.moves.length === 0 || raw.moves.length > WAYLINE_MAX_STEPS) return null;
  const blocked = new Set(board.blockers);
  const marks = new Set(board.waymarks);
  const found = new Set<number>();
  let cell = board.start;
  for (let i = 0; i < raw.moves.length; i++) {
    const move: unknown = raw.moves[i];
    if (typeof move !== 'number' || !Number.isInteger(move) || move < 0 || move >= WAYLINE_CELLS) return null;
    if (blocked.has(move) || !neighbours(cell).includes(move)) return null;
    cell = move;
    if (marks.has(cell)) found.add(cell);
    const complete = cell === board.gate && found.size === WAYLINE_WAYMARK_COUNT;
    if (complete && i < raw.moves.length - 1) return null; // padding
    if (i === raw.moves.length - 1 && !complete) return null; // unfinished
  }
  const steps = raw.moves.length;
  const score = waylineScore(steps, board.optimalSteps);
  if (raw.score !== undefined && raw.score !== score) return null;
  if (raw.steps !== undefined && raw.steps !== steps) return null;
  const { grade, label, reward } = waylineGrade(score);
  return {
    seed: board.seed, score, steps, optimalSteps: board.optimalSteps,
    waymarks: WAYLINE_WAYMARK_COUNT, grade, label, reward,
  };
}

export type WaylineCellKind = 'start' | 'gate' | 'seam' | 'waymark' | 'waymark-found' | 'stone';
export interface WaylineCell {
  index: number; kind: WaylineCellKind;
  current: boolean; visited: boolean; reachable: boolean;
}
export interface WaylineMove {
  index: number; kind: 'gate' | 'waymark' | 'stone';
  waymarksFound: number; steps: number; optimalSteps: number;
  score: number; complete: boolean;
}
export interface WaylineSnapshot {
  seed: number; cols: number; rows: number; optimalSteps: number;
  cells: WaylineCell[]; waymarksFound: number; waymarkCount: number;
  steps: number; score: number; complete: boolean;
}
export interface WaylineSession {
  readonly seed: number;
  readonly board: WaylineBoard;
  readonly complete: boolean;
  readonly steps: number;
  readonly waymarksFound: number;
  readonly score: number;
  move(index: number): WaylineMove | null;
  payload(): { seed: number; moves: number[] } | null;
  snapshot(): WaylineSnapshot;
}

/** Live session for the UI; the gate completes only with all waymarks. */
export function createWaylineSession(seed: unknown): WaylineSession | null {
  const board = waylineBoard(seed);
  if (!board) return null;
  const blocked = new Set(board.blockers);
  const marks = new Set(board.waymarks);
  const found = new Set<number>();
  const visited = new Set<number>([board.start]);
  const moves: number[] = [];
  let cell = board.start;
  let complete = false;
  const session: WaylineSession = {
    get seed() { return board.seed; },
    get board() { return board; },
    get complete() { return complete; },
    get steps() { return moves.length; },
    get waymarksFound() { return found.size; },
    get score() {
      return waylineScore(Math.max(moves.length, board.optimalSteps), board.optimalSteps);
    },
    move(index: number): WaylineMove | null {
      if (complete || moves.length >= WAYLINE_MAX_STEPS) return null;
      if (!Number.isInteger(index) || index < 0 || index >= WAYLINE_CELLS) return null;
      if (blocked.has(index) || !neighbours(cell).includes(index)) return null;
      cell = index;
      moves.push(index);
      visited.add(index);
      const gathered = marks.has(index) && !found.has(index);
      if (gathered) found.add(index);
      complete = cell === board.gate && found.size === WAYLINE_WAYMARK_COUNT;
      return {
        index,
        kind: index === board.gate ? 'gate' : gathered ? 'waymark' : 'stone',
        waymarksFound: found.size,
        steps: moves.length,
        optimalSteps: board.optimalSteps,
        score: waylineScore(moves.length, board.optimalSteps),
        complete,
      };
    },
    payload() {
      return complete ? { seed: board.seed, moves: [...moves] } : null;
    },
    snapshot(): WaylineSnapshot {
      const reachable = new Set(complete ? [] : neighbours(cell).filter((n) => !blocked.has(n)));
      return {
        seed: board.seed,
        cols: board.cols,
        rows: board.rows,
        optimalSteps: board.optimalSteps,
        cells: Array.from({ length: WAYLINE_CELLS }, (_, index) => ({
          index,
          kind: index === board.start ? 'start' as const
            : index === board.gate ? 'gate' as const
              : blocked.has(index) ? 'seam' as const
                : marks.has(index) ? (found.has(index) ? 'waymark-found' as const : 'waymark' as const)
                  : 'stone' as const,
          current: index === cell,
          visited: visited.has(index),
          reachable: reachable.has(index),
        })),
        waymarksFound: found.size,
        waymarkCount: WAYLINE_WAYMARK_COUNT,
        steps: moves.length,
        score: session.score,
        complete,
      };
    },
  };
  return session;
}

// ---- Personal-best store (local device only, forged-safe) -----------------

export interface WaylineWeaveState {
  sessions: number;
  bestScore: number | null;
  fewestSteps: number | null;
  lastSession: {
    score: number; steps: number; optimalSteps: number; grade: string; label: string;
  } | null;
}

function cleanCount(value: unknown, max = Infinity): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(max, Math.floor(value)) : 0;
}

/** Corrupt/foreign state normalises; a hand-edited store invents nothing. */
export function normalizeWaylineWeaveState(raw: unknown): WaylineWeaveState {
  const state: WaylineWeaveState = {
    sessions: 0, bestScore: null, fewestSteps: null, lastSession: null,
  };
  if (!raw || typeof raw !== 'object') return state;
  const input = raw as Record<string, unknown>;
  state.sessions = cleanCount(input.sessions);
  if (state.sessions > 0 && typeof input.bestScore === 'number'
    && Number.isFinite(input.bestScore) && input.bestScore >= 0) {
    state.bestScore = Math.min(WAYLINE_MAX_SCORE, Math.round(input.bestScore));
  }
  if (state.bestScore !== null && typeof input.fewestSteps === 'number'
    && Number.isFinite(input.fewestSteps) && input.fewestSteps >= 7) {
    state.fewestSteps = Math.min(WAYLINE_MAX_STEPS, Math.floor(input.fewestSteps));
  }
  if (state.sessions > 0 && input.lastSession && typeof input.lastSession === 'object') {
    const last = input.lastSession as Record<string, unknown>;
    if (typeof last.score === 'number' && Number.isFinite(last.score)) {
      const score = Math.max(0, Math.min(WAYLINE_MAX_SCORE, Math.round(last.score)));
      const optimalSteps = typeof last.optimalSteps === 'number' && Number.isFinite(last.optimalSteps)
        ? Math.max(7, Math.min(WAYLINE_ROUTE_BUDGET, Math.floor(last.optimalSteps))) : 7;
      const steps = typeof last.steps === 'number' && Number.isFinite(last.steps)
        ? Math.max(optimalSteps, Math.min(WAYLINE_MAX_STEPS, Math.floor(last.steps)))
        : optimalSteps;
      const { grade, label } = waylineGrade(score);
      state.lastSession = { score, steps, optimalSteps, grade, label };
    }
  }
  return state;
}

export interface WaylineRecorded extends WaylineSessionResult { personalBest: boolean }

/** Record a finished weave into a state copy; forged payloads return null. */
export function recordWaylineSession(
  state: WaylineWeaveState, payload: unknown,
): { state: WaylineWeaveState; result: WaylineRecorded } | null {
  const session = evaluateWaylineSession(payload);
  if (!session) return null;
  const next = normalizeWaylineWeaveState(state);
  const personalBest = next.bestScore === null || session.score > next.bestScore;
  next.sessions += 1;
  if (personalBest) next.bestScore = session.score;
  next.fewestSteps = next.fewestSteps === null
    ? session.steps : Math.min(next.fewestSteps, session.steps);
  next.lastSession = {
    score: session.score, steps: session.steps, optimalSteps: session.optimalSteps,
    grade: session.grade, label: session.label,
  };
  return { state: next, result: { ...session, personalBest } };
}

export function loadWaylineWeave(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): WaylineWeaveState {
  try {
    return normalizeWaylineWeaveState(JSON.parse(storage?.getItem(WAYLINE_WEAVE_KEY) || 'null'));
  } catch {
    return normalizeWaylineWeaveState(null);
  }
}

export interface WaylineWeaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** False on quota/private mode, missing storage, or a silent no-op
 *  write (read-back) — never report an unbanked record as saved. */
export function saveWaylineWeave(
  storage: WaylineWeaveStorage | null | undefined, state: WaylineWeaveState,
): boolean {
  if (!storage) return false;
  try {
    const text = JSON.stringify(normalizeWaylineWeaveState(state));
    storage.setItem(WAYLINE_WEAVE_KEY, text);
    return storage.getItem(WAYLINE_WEAVE_KEY) === text;
  } catch {
    return false;
  }
}

export function waylineWeaveStatesEqual(a: WaylineWeaveState, b: WaylineWeaveState): boolean {
  return JSON.stringify(normalizeWaylineWeaveState(a)) === JSON.stringify(normalizeWaylineWeaveState(b));
}

export type WaylineWeaveCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One Wayline Weave record as a transaction: a stale tab refuses and hands
 *  back the stored records instead of erasing another tab's sessions
 *  or best; a failed write hands back `base`, so a result is never
 *  announced as banked (or a new personal best) when a reload would
 *  lose it. Host adopts `state` in every outcome. */
export function commitWaylineWeave({ base, next, storage }: {
  base: WaylineWeaveState;
  next: WaylineWeaveState;
  storage: WaylineWeaveStorage;
}): { status: WaylineWeaveCommitStatus; state: WaylineWeaveState } {
  const stored = loadWaylineWeave(storage);
  if (!waylineWeaveStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveWaylineWeave(storage, next)) {
    return { status: 'write-failed', state: normalizeWaylineWeaveState(base) };
  }
  return { status: 'saved', state: normalizeWaylineWeaveState(next) };
}

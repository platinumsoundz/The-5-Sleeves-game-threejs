// Basalt Breaker Trials: an original memory pastime for the
// minigames hub, cross-pollinated with the 3D game's Stonepath Steps
// slot — both games deal the identical seeded stonepath, judge steps
// identically and share this record contract, so a seed means the
// same twelve steps everywhere (scripts/check-stonepath-steps.mjs
// pins the shared plan). Written from scratch for this project; no
// third-party minigame code, assets or names.
//
// Twelve stepping stones cross the basalt seams in four crossings of
// three. Each crossing is previewed stone by stone, then the path
// dims and you retrace it from memory: a true step scores 75, a wrong
// stone cracks the seam for −25 and the step waits to be retried.
// Every reward is a display-only title: no XP, cash, items, healing
// or Sleeve power, and nothing here touches the campaign save. The
// personal best persists on this device only, in its own
// corrupt/forged-safe store. Reduced motion lengthens the preview in
// the UI; scoring never changes, so scores stay comparable.
//
// Canon guards: the four domains are Wind, Water, Earth and Fire.
// Cipher is not a stone, a seam or selectable; Dark is the
// Darkness-spirit identity (Dark reserved for Kael only, not a fifth domain) and
// appears nowhere here. This is a memory pastime, not combat, so the
// telegraph readability floor does not apply.
export const STONEPATH_KEY = 'five-sleeves.stonepath-steps.v1';

export interface StonepathStone { id: number; name: string; glyph: string }

export const STONEPATH_STONES: readonly StonepathStone[] = [
  { id: 0, name: 'Basalt', glyph: '⬢' },
  { id: 1, name: 'Slate', glyph: '◆' },
  { id: 2, name: 'Quartz', glyph: '◇' },
  { id: 3, name: 'Flint', glyph: '▲' },
];
export const STONEPATH_CROSSINGS = 4;
export const STONEPATH_STEPS_PER_CROSSING = 3;
export const STONEPATH_STEP_COUNT = STONEPATH_CROSSINGS * STONEPATH_STEPS_PER_CROSSING; // 12
export const STONEPATH_STEP_POINTS = 75;
export const STONEPATH_CRACK_PENALTY = 25;
export const STONEPATH_MAX_SCORE = STONEPATH_STEP_COUNT * STONEPATH_STEP_POINTS; // 900
export const STONEPATH_MAX_PRESSES = STONEPATH_STEP_COUNT * 3; // 36

export function normalizeStonepathSeed(seed: unknown): number | null {
  return typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff
    ? seed >>> 0 : null;
}

function seedUnit(seed: number, index: number, salt: number): number {
  let hash = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39) >>> 0;
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

/** Deterministic per-seed path: twelve stone ids, never a repeat in a row. */
export function stonepathPlan(seed: unknown): readonly number[] | null {
  const cleanSeed = normalizeStonepathSeed(seed);
  if (cleanSeed === null) return null;
  const steps: number[] = [];
  for (let i = 0; i < STONEPATH_STEP_COUNT; i++) {
    let stone = Math.floor(seedUnit(cleanSeed, i, 23) * STONEPATH_STONES.length);
    if (i > 0 && stone === steps[i - 1]) stone = (stone + 1) % STONEPATH_STONES.length;
    steps.push(stone);
  }
  return Object.freeze(steps);
}

export interface StonepathGrade { grade: string; label: string; reward: string }

const GRADE_LABELS: Record<string, string> = {
  S: 'STONEPATH KEEPER', A: 'SEAM READER', B: 'BASALT WALKER', C: 'FIRST STEPS',
};

export function stonepathGrade(score: number): StonepathGrade {
  const clean = Number.isFinite(score) ? Math.max(0, Math.min(STONEPATH_MAX_SCORE, Math.round(score))) : 0;
  const grade = clean >= 850 ? 'S' : clean >= 700 ? 'A' : clean >= 500 ? 'B' : 'C';
  return {
    grade,
    label: GRADE_LABELS[grade],
    reward: `Title · ${GRADE_LABELS[grade].toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())} (display only)`,
  };
}

export interface StonepathResultRow {
  press: number; target: number; hit: boolean; step: number; points: number;
}
export interface StonepathSessionResult {
  seed: number; score: number; cracks: number; steps: number;
  flawless: boolean; grade: string; label: string; reward: string;
  results: StonepathResultRow[];
}

/** Validate from seed + presses alone; forged claims record nothing. */
export function evaluateStonepathSession(payload: unknown): StonepathSessionResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as { seed?: unknown; presses?: unknown; score?: unknown; cracks?: unknown };
  const seed = normalizeStonepathSeed(raw.seed);
  if (seed === null || !Array.isArray(raw.presses)
    || raw.presses.length < STONEPATH_STEP_COUNT
    || raw.presses.length > STONEPATH_MAX_PRESSES) return null;
  const plan = stonepathPlan(seed) as readonly number[];
  const results: StonepathResultRow[] = [];
  let stepIndex = 0;
  let cracks = 0;
  for (const press of raw.presses as unknown[]) {
    if (stepIndex >= STONEPATH_STEP_COUNT) return null; // padding after completion
    if (typeof press !== 'number' || !Number.isInteger(press)
      || press < 0 || press >= STONEPATH_STONES.length) return null;
    const target = plan[stepIndex];
    const hit = press === target;
    if (hit) stepIndex += 1; else cracks += 1;
    results.push({
      press, target, hit,
      step: hit ? stepIndex : stepIndex + 1,
      points: hit ? STONEPATH_STEP_POINTS : -STONEPATH_CRACK_PENALTY,
    });
  }
  if (stepIndex < STONEPATH_STEP_COUNT) return null; // unfinished path
  const score = Math.max(0, STONEPATH_MAX_SCORE - cracks * STONEPATH_CRACK_PENALTY);
  if (raw.score !== undefined && raw.score !== score) return null;
  if (raw.cracks !== undefined && raw.cracks !== cracks) return null;
  const { grade, label, reward } = stonepathGrade(score);
  return {
    seed, score, cracks, steps: STONEPATH_STEP_COUNT,
    flawless: cracks === 0, grade, label, reward, results,
  };
}

export interface StonepathStep {
  stone: number; target: number; hit: boolean; step: number; cracks: number;
  crossing: number; crossingComplete: boolean; points: number;
  score: number; complete: boolean;
}
export interface StonepathSession {
  readonly seed: number;
  readonly stepIndex: number;
  readonly cracks: number;
  readonly complete: boolean;
  readonly score: number;
  readonly crossingIndex: number;
  plan(): readonly number[];
  previewSteps(crossing?: number): readonly number[] | null;
  step(stone: number): StonepathStep | null;
  payload(): { seed: number; presses: number[] } | null;
}

/** Live session for the UI: preview a crossing, then retrace it. */
export function createStonepathSession(seed: unknown): StonepathSession | null {
  const cleanSeed = normalizeStonepathSeed(seed);
  if (cleanSeed === null) return null;
  const plan = stonepathPlan(cleanSeed) as readonly number[];
  const presses: number[] = [];
  let stepIndex = 0;
  let cracks = 0;
  const score = () => Math.max(0,
    stepIndex * STONEPATH_STEP_POINTS - cracks * STONEPATH_CRACK_PENALTY);
  const session: StonepathSession = {
    get seed() { return cleanSeed; },
    get stepIndex() { return stepIndex; },
    get cracks() { return cracks; },
    get complete() { return stepIndex >= STONEPATH_STEP_COUNT; },
    get score() { return score(); },
    get crossingIndex() {
      return Math.min(STONEPATH_CROSSINGS - 1,
        Math.floor(stepIndex / STONEPATH_STEPS_PER_CROSSING));
    },
    plan: () => plan,
    previewSteps(crossing = session.crossingIndex) {
      if (!Number.isInteger(crossing) || crossing < 0 || crossing >= STONEPATH_CROSSINGS) return null;
      const start = crossing * STONEPATH_STEPS_PER_CROSSING;
      return Object.freeze(plan.slice(start, start + STONEPATH_STEPS_PER_CROSSING));
    },
    step(stone: number): StonepathStep | null {
      if (session.complete) return null;
      if (!Number.isInteger(stone) || stone < 0 || stone >= STONEPATH_STONES.length) return null;
      if (presses.length >= STONEPATH_MAX_PRESSES) return null;
      const target = plan[stepIndex];
      const hit = stone === target;
      presses.push(stone);
      if (hit) stepIndex += 1; else cracks += 1;
      return {
        stone, target, hit,
        step: stepIndex, cracks,
        crossing: session.crossingIndex,
        crossingComplete: hit && !session.complete
          && stepIndex % STONEPATH_STEPS_PER_CROSSING === 0,
        points: hit ? STONEPATH_STEP_POINTS : -STONEPATH_CRACK_PENALTY,
        score: score(), complete: session.complete,
      };
    },
    payload: () => (session.complete ? { seed: cleanSeed, presses: [...presses] } : null),
  };
  return session;
}

// ---- Personal-best store (local device only, forged-safe) -----------------

export interface StonepathState {
  sessions: number;
  bestScore: number | null;
  flawlessSessions: number;
  lastSession: { score: number; cracks: number; grade: string; label: string } | null;
}

function cleanCount(value: unknown, max = Infinity): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(max, Math.floor(value)) : 0;
}

/** Corrupt/foreign state normalises; a hand-edited store invents nothing. */
export function normalizeStonepathState(raw: unknown): StonepathState {
  const state: StonepathState = {
    sessions: 0, bestScore: null, flawlessSessions: 0, lastSession: null,
  };
  if (!raw || typeof raw !== 'object') return state;
  const input = raw as Record<string, unknown>;
  state.sessions = cleanCount(input.sessions);
  state.flawlessSessions = cleanCount(input.flawlessSessions, state.sessions);
  if (state.sessions > 0 && typeof input.bestScore === 'number'
    && Number.isFinite(input.bestScore) && input.bestScore >= 0) {
    state.bestScore = Math.min(STONEPATH_MAX_SCORE, Math.round(input.bestScore));
  }
  if (state.sessions > 0 && input.lastSession && typeof input.lastSession === 'object') {
    const last = input.lastSession as Record<string, unknown>;
    if (typeof last.score === 'number' && Number.isFinite(last.score)) {
      const score = Math.max(0, Math.min(STONEPATH_MAX_SCORE, Math.round(last.score)));
      const { grade, label } = stonepathGrade(score);
      state.lastSession = {
        score,
        cracks: cleanCount(last.cracks, STONEPATH_MAX_PRESSES - STONEPATH_STEP_COUNT),
        grade, label,
      };
    }
  }
  return state;
}

export interface StonepathRecorded extends StonepathSessionResult { personalBest: boolean }

/** Record a finished session into a state copy; forged payloads return null. */
export function recordStonepathSession(
  state: StonepathState, payload: unknown,
): { state: StonepathState; result: StonepathRecorded } | null {
  const session = evaluateStonepathSession(payload);
  if (!session) return null;
  const next = normalizeStonepathState(state);
  const personalBest = next.bestScore === null || session.score > next.bestScore;
  next.sessions += 1;
  if (session.flawless) next.flawlessSessions += 1;
  if (personalBest) next.bestScore = session.score;
  next.lastSession = {
    score: session.score, cracks: session.cracks,
    grade: session.grade, label: session.label,
  };
  return { state: next, result: { ...session, personalBest } };
}

export function loadStonepath(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): StonepathState {
  try {
    return normalizeStonepathState(JSON.parse(storage?.getItem(STONEPATH_KEY) || 'null'));
  } catch {
    return normalizeStonepathState(null);
  }
}

export interface StonepathStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** False on quota/private mode, missing storage, or a silent no-op
 *  write (read-back) — never report an unbanked record as saved. */
export function saveStonepath(
  storage: StonepathStorage | null | undefined, state: StonepathState,
): boolean {
  if (!storage) return false;
  try {
    const text = JSON.stringify(normalizeStonepathState(state));
    storage.setItem(STONEPATH_KEY, text);
    return storage.getItem(STONEPATH_KEY) === text;
  } catch {
    return false;
  }
}

export function stonepathStatesEqual(a: StonepathState, b: StonepathState): boolean {
  return JSON.stringify(normalizeStonepathState(a)) === JSON.stringify(normalizeStonepathState(b));
}

export type StonepathCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One Basalt Breaker record as a transaction: a stale tab refuses and hands
 *  back the stored records instead of erasing another tab's sessions
 *  or best; a failed write hands back `base`, so a result is never
 *  announced as banked (or a new personal best) when a reload would
 *  lose it. Host adopts `state` in every outcome. */
export function commitStonepath({ base, next, storage }: {
  base: StonepathState;
  next: StonepathState;
  storage: StonepathStorage;
}): { status: StonepathCommitStatus; state: StonepathState } {
  const stored = loadStonepath(storage);
  if (!stonepathStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveStonepath(storage, next)) {
    return { status: 'write-failed', state: normalizeStonepathState(base) };
  }
  return { status: 'saved', state: normalizeStonepathState(next) };
}

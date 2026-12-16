// Pylon Pulse Rhythm: an original rhythm pastime for the minigames
// hub, cross-pollinated with the 3D game's Ember Bell slot — both
// games deal the identical seeded pulse plan, judge presses
// identically and share this record contract, so a seed means the
// same eight pulses everywhere (scripts/check-pulse-bell.mjs pins the
// shared plan). Written from scratch for this project; no third-party
// minigame code, assets or names.
//
// Eight pulses ring out from the pylon bell. Strike as each pulse
// lands: the closer to the ring, the brighter the note. Every reward
// is a display-only title: no XP, cash, items, healing or Sleeve
// power, and nothing here touches the campaign save. The personal
// best persists on this device only, in its own corrupt/forged-safe
// store. Reduced motion lengthens the visual flash in the UI; the
// judging windows never change, so scores stay comparable.
//
// Canon guards: the four domains are Wind, Water, Earth and Fire.
// Cipher is not a pulse, a bell or selectable; Dark is the
// Darkness-spirit identity (Dark reserved for Kael only, not a fifth domain) and
// appears nowhere here. This is a rhythm pastime, not combat, so the
// telegraph readability floor does not apply.
export const PULSE_BELL_KEY = 'five-sleeves.pulse-bell.v1';

export const PULSE_COUNT = 8;
export const PULSE_MAX_SCORE = PULSE_COUNT * 100; // 800
export const PULSE_PERFECT_MS = 60;
export const PULSE_GOOD_MS = 140;
export const PULSE_OK_MS = 260;
export const PULSE_MIN_INTERVAL_MS = 900;
export const PULSE_MAX_INTERVAL_MS = 1400;
export const PULSE_MIN_GAP_MS = 300;

export function normalizePulseSeed(seed: unknown): number | null {
  return typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff
    ? seed >>> 0 : null;
}

function seedUnit(seed: number, index: number, salt: number): number {
  let hash = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39) >>> 0;
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

/** Deterministic per-seed pulse plan: eight ring times (ms). */
export function pulsePlan(seed: unknown): readonly number[] | null {
  const cleanSeed = normalizePulseSeed(seed);
  if (cleanSeed === null) return null;
  const times: number[] = [];
  let at = 0;
  for (let i = 0; i < PULSE_COUNT; i++) {
    const span = PULSE_MAX_INTERVAL_MS - PULSE_MIN_INTERVAL_MS;
    at += PULSE_MIN_INTERVAL_MS + Math.round(seedUnit(cleanSeed, i, 11) * span);
    times.push(at);
  }
  return Object.freeze(times);
}

export type PulseTier = 'perfect' | 'good' | 'ok' | 'miss';
export interface PulseJudgement { tier: PulseTier; points: number }

export function judgePulse(offsetMs: number): PulseJudgement | null {
  if (!Number.isFinite(offsetMs)) return null;
  const distance = Math.abs(offsetMs);
  if (distance <= PULSE_PERFECT_MS) return { tier: 'perfect', points: 100 };
  if (distance <= PULSE_GOOD_MS) return { tier: 'good', points: 70 };
  if (distance <= PULSE_OK_MS) return { tier: 'ok', points: 40 };
  return { tier: 'miss', points: 0 };
}

export interface PulseGrade { grade: string; label: string; reward: string }

const GRADE_LABELS: Record<string, string> = {
  S: 'BELL KEEPER', A: 'PULSE READER', B: 'EMBER LISTENER', C: 'FIRST RINGS',
};

export function pulseGrade(score: number): PulseGrade {
  const clean = Number.isFinite(score) ? Math.max(0, Math.min(PULSE_MAX_SCORE, Math.round(score))) : 0;
  const grade = clean >= 720 ? 'S' : clean >= 560 ? 'A' : clean >= 380 ? 'B' : 'C';
  return {
    grade,
    label: GRADE_LABELS[grade],
    reward: `Title · ${GRADE_LABELS[grade].toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())} (display only)`,
  };
}

export interface PulseResultRow {
  pulse: number; targetMs: number; strikeMs: number;
  offsetMs: number; tier: PulseTier; points: number;
}
export interface PulseSessionResult {
  seed: number; score: number; perfects: number; pulses: number;
  grade: string; label: string; reward: string; results: PulseResultRow[];
}

/** Validate from seed + strike times alone; forged claims record nothing. */
export function evaluatePulseSession(payload: unknown): PulseSessionResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as {
    seed?: unknown; strikeTimesMs?: unknown; score?: unknown; perfects?: unknown;
  };
  const seed = normalizePulseSeed(raw.seed);
  if (seed === null || !Array.isArray(raw.strikeTimesMs)
    || raw.strikeTimesMs.length !== PULSE_COUNT) return null;
  const plan = pulsePlan(seed) as readonly number[];
  const results: PulseResultRow[] = [];
  let previous = 0;
  for (let i = 0; i < PULSE_COUNT; i++) {
    const strike: unknown = raw.strikeTimesMs[i];
    if (typeof strike !== 'number' || !Number.isFinite(strike) || strike <= previous) return null;
    if (i > 0 && strike - previous < PULSE_MIN_GAP_MS) return null;
    if (strike > plan[PULSE_COUNT - 1] + PULSE_OK_MS + 1000) return null;
    previous = strike;
    const offsetMs = Math.round(strike - plan[i]);
    const judged = judgePulse(offsetMs) as PulseJudgement;
    results.push({
      pulse: i + 1, targetMs: plan[i], strikeMs: Math.round(strike),
      offsetMs, tier: judged.tier, points: judged.points,
    });
  }
  const score = results.reduce((sum, row) => sum + row.points, 0);
  const perfects = results.filter((row) => row.tier === 'perfect').length;
  if (raw.score !== undefined && raw.score !== score) return null;
  if (raw.perfects !== undefined && raw.perfects !== perfects) return null;
  const { grade, label, reward } = pulseGrade(score);
  return { seed, score, perfects, pulses: PULSE_COUNT, grade, label, reward, results };
}

export interface PulseStrike {
  pulse: number; offsetMs: number; tier: PulseTier; points: number;
  score: number; complete: boolean;
}
export interface PulseSession {
  readonly seed: number;
  readonly pulseIndex: number;
  readonly complete: boolean;
  readonly score: number;
  readonly perfects: number;
  plan(): readonly number[];
  nextTargetMs(): number | null;
  strike(strikeMs: number): PulseStrike | null;
  payload(): { seed: number; strikeTimesMs: number[] } | null;
}

/** Live session for the UI: strike once per pulse. */
export function createPulseSession(seed: unknown): PulseSession | null {
  const cleanSeed = normalizePulseSeed(seed);
  if (cleanSeed === null) return null;
  const plan = pulsePlan(cleanSeed) as readonly number[];
  const strikes: number[] = [];
  const results: PulseStrike[] = [];
  const session: PulseSession = {
    get seed() { return cleanSeed; },
    get pulseIndex() { return strikes.length; },
    get complete() { return strikes.length >= PULSE_COUNT; },
    get score() { return results.reduce((sum, row) => sum + row.points, 0); },
    get perfects() { return results.filter((row) => row.tier === 'perfect').length; },
    plan: () => plan,
    nextTargetMs: () => (session.complete ? null : plan[strikes.length]),
    strike(strikeMs: number): PulseStrike | null {
      if (session.complete) return null;
      if (!Number.isFinite(strikeMs) || strikeMs <= 0) return null;
      const previous = strikes.length ? strikes[strikes.length - 1] : 0;
      if (strikeMs <= previous) return null;
      if (strikes.length && strikeMs - previous < PULSE_MIN_GAP_MS) return null;
      const index = strikes.length;
      const offsetMs = Math.round(strikeMs - plan[index]);
      const judged = judgePulse(offsetMs) as PulseJudgement;
      strikes.push(Math.round(strikeMs));
      const result: PulseStrike = {
        pulse: index + 1, offsetMs, tier: judged.tier, points: judged.points,
        score: session.score + judged.points, complete: strikes.length >= PULSE_COUNT,
      };
      results.push(result);
      return result;
    },
    payload: () => (session.complete ? { seed: cleanSeed, strikeTimesMs: [...strikes] } : null),
  };
  return session;
}

// ---- Personal-best store (local device only, forged-safe) -----------------

export interface PulseBellState {
  sessions: number;
  bestScore: number | null;
  bestPerfects: number;
  totalPerfects: number;
  lastSession: { score: number; perfects: number; grade: string; label: string } | null;
}

function cleanCount(value: unknown, max = Infinity): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(max, Math.floor(value)) : 0;
}

/** Corrupt/foreign state normalises; a hand-edited store invents nothing. */
export function normalizePulseBellState(raw: unknown): PulseBellState {
  const state: PulseBellState = {
    sessions: 0, bestScore: null, bestPerfects: 0, totalPerfects: 0, lastSession: null,
  };
  if (!raw || typeof raw !== 'object') return state;
  const input = raw as Record<string, unknown>;
  state.sessions = cleanCount(input.sessions);
  state.totalPerfects = cleanCount(input.totalPerfects, state.sessions * PULSE_COUNT);
  state.bestPerfects = state.sessions > 0 ? cleanCount(input.bestPerfects, PULSE_COUNT) : 0;
  if (state.sessions > 0 && typeof input.bestScore === 'number'
    && Number.isFinite(input.bestScore) && input.bestScore >= 0) {
    state.bestScore = Math.min(PULSE_MAX_SCORE, Math.round(input.bestScore));
  }
  if (state.sessions > 0 && input.lastSession && typeof input.lastSession === 'object') {
    const last = input.lastSession as Record<string, unknown>;
    if (typeof last.score === 'number' && Number.isFinite(last.score)) {
      const score = Math.max(0, Math.min(PULSE_MAX_SCORE, Math.round(last.score)));
      const { grade, label } = pulseGrade(score);
      state.lastSession = {
        score, perfects: cleanCount(last.perfects, PULSE_COUNT), grade, label,
      };
    }
  }
  return state;
}

export interface PulseRecorded extends PulseSessionResult { personalBest: boolean }

/** Record a finished session into a state copy; forged payloads return null. */
export function recordPulseSession(
  state: PulseBellState, payload: unknown,
): { state: PulseBellState; result: PulseRecorded } | null {
  const session = evaluatePulseSession(payload);
  if (!session) return null;
  const next = normalizePulseBellState(state);
  const personalBest = next.bestScore === null || session.score > next.bestScore;
  next.sessions += 1;
  next.totalPerfects += session.perfects;
  next.bestPerfects = Math.max(next.bestPerfects, session.perfects);
  if (personalBest) next.bestScore = session.score;
  next.lastSession = {
    score: session.score, perfects: session.perfects,
    grade: session.grade, label: session.label,
  };
  return { state: next, result: { ...session, personalBest } };
}

export function loadPulseBell(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): PulseBellState {
  try {
    return normalizePulseBellState(JSON.parse(storage?.getItem(PULSE_BELL_KEY) || 'null'));
  } catch {
    return normalizePulseBellState(null);
  }
}

export interface PulseBellStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** False on quota/private mode, missing storage, or a silent no-op
 *  write (read-back) — never report an unbanked record as saved. */
export function savePulseBell(
  storage: PulseBellStorage | null | undefined, state: PulseBellState,
): boolean {
  if (!storage) return false;
  try {
    const text = JSON.stringify(normalizePulseBellState(state));
    storage.setItem(PULSE_BELL_KEY, text);
    return storage.getItem(PULSE_BELL_KEY) === text;
  } catch {
    return false;
  }
}

export function pulseBellStatesEqual(a: PulseBellState, b: PulseBellState): boolean {
  return JSON.stringify(normalizePulseBellState(a)) === JSON.stringify(normalizePulseBellState(b));
}

export type PulseBellCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One Pylon Pulse record as a transaction: a stale tab refuses and hands
 *  back the stored records instead of erasing another tab's sessions
 *  or best; a failed write hands back `base`, so a result is never
 *  announced as banked (or a new personal best) when a reload would
 *  lose it. Host adopts `state` in every outcome. */
export function commitPulseBell({ base, next, storage }: {
  base: PulseBellState;
  next: PulseBellState;
  storage: PulseBellStorage;
}): { status: PulseBellCommitStatus; state: PulseBellState } {
  const stored = loadPulseBell(storage);
  if (!pulseBellStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!savePulseBell(storage, next)) {
    return { status: 'write-failed', state: normalizePulseBellState(base) };
  }
  return { status: 'saved', state: normalizePulseBellState(next) };
}

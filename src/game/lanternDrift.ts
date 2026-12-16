// Lantern Drift Pairs: an original memory-match pastime for the
// minigames hub, cross-pollinated with the 3D game's Lantern Drift
// slot — both games deal the identical seeded deck, score identically
// and share this record contract, so a seed means the same board
// everywhere (scripts/check-lantern-drift.mjs pins the shared decks).
// Written from scratch for this project; no third-party minigame
// code, assets or names.
//
// Twelve lanterns drift face-down in the golden mist: six pairs.
// Flip two at a time; a matched pair stays lit, a mismatch dims and
// counts against the score. Every reward is a display-only title:
// no XP, cash, items, healing or Sleeve power, and nothing here
// touches the campaign save. The personal best persists on this
// device only, in its own corrupt/forged-safe store.
//
// Canon guards: the four domains are Wind, Water, Earth and Fire.
// Cipher is not a lantern, a pair or selectable; Dark is the
// Darkness-spirit identity (Dark reserved for Kael only, not a fifth domain) and
// appears nowhere here. There is no combat, so the telegraph floor
// does not apply.
export const LANTERN_DRIFT_KEY = 'five-sleeves.lantern-drift.v1';

export interface LanternPair { id: string; name: string; glyph: string }

export const LANTERN_PAIRS: readonly LanternPair[] = [
  { id: 'gale-lantern', name: 'Gale Lantern', glyph: '✧' },
  { id: 'mist-lantern', name: 'Mist Lantern', glyph: '≈' },
  { id: 'stone-lantern', name: 'Stone Lantern', glyph: '⬢' },
  { id: 'ember-lantern', name: 'Ember Lantern', glyph: '◉' },
  { id: 'tide-lantern', name: 'Tide Lantern', glyph: '≋' },
  { id: 'bloom-lantern', name: 'Bloom Lantern', glyph: '❖' },
];

export const LANTERN_PAIR_COUNT = LANTERN_PAIRS.length; // 6
export const LANTERN_CARD_COUNT = LANTERN_PAIR_COUNT * 2; // 12
export const LANTERN_MATCH_POINTS = 100;
export const LANTERN_MISMATCH_PENALTY = 15;
export const LANTERN_MAX_SCORE = LANTERN_PAIR_COUNT * LANTERN_MATCH_POINTS; // 600
export const LANTERN_MIN_FLIPS = LANTERN_CARD_COUNT;
export const LANTERN_MAX_FLIPS = 120;

const PAIR_BY_ID = new Map(LANTERN_PAIRS.map((row) => [row.id, row]));

export function lanternPairById(id: string): LanternPair | null {
  return PAIR_BY_ID.get(id) ?? null;
}

export function normalizeLanternSeed(seed: unknown): number | null {
  return typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff
    ? seed >>> 0 : null;
}

// Same hash family as Sleeve Fishing's seed derivation in the 3D game,
// so both hub games derive boards from a seed the same way.
function seedUnit(seed: number, index: number, salt: number): number {
  let hash = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39) >>> 0;
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

/** Deterministic seeded shuffle: same seed, same twelve lanterns. */
export function lanternDeck(seed: unknown): readonly string[] | null {
  const cleanSeed = normalizeLanternSeed(seed);
  if (cleanSeed === null) return null;
  const deck = LANTERN_PAIRS.flatMap((pair) => [pair.id, pair.id]);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(seedUnit(cleanSeed, i, 7) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return Object.freeze(deck);
}

export function lanternScore(matchedPairs: number, mismatches: number): number {
  const pairs = Number.isFinite(matchedPairs)
    ? Math.max(0, Math.min(LANTERN_PAIR_COUNT, Math.floor(matchedPairs))) : 0;
  const misses = Number.isFinite(mismatches) ? Math.max(0, Math.floor(mismatches)) : 0;
  return Math.max(0, pairs * LANTERN_MATCH_POINTS - misses * LANTERN_MISMATCH_PENALTY);
}

export interface LanternGrade { grade: string; label: string; reward: string }

const GRADE_LABELS: Record<string, string> = {
  S: 'LANTERN KEEPER', A: 'MIST READER', B: 'DRIFT WATCHER', C: 'FIRST LIGHTS',
};

export function lanternGrade(score: number): LanternGrade {
  const clean = Number.isFinite(score) ? Math.max(0, Math.min(LANTERN_MAX_SCORE, Math.round(score))) : 0;
  const grade = clean >= 540 ? 'S' : clean >= 450 ? 'A' : clean >= 330 ? 'B' : 'C';
  return {
    grade,
    label: GRADE_LABELS[grade],
    reward: `Title · ${GRADE_LABELS[grade].toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())} (display only)`,
  };
}

export interface LanternSessionResult {
  seed: number; score: number; mismatches: number; flips: number;
  pairs: number; grade: string; label: string; reward: string;
}

/**
 * Validate a finished board from seed + flips alone. The score is
 * always recomputed; forged claims, illegal flips, unfinished boards
 * and padding after completion record nothing.
 */
export function evaluateLanternSession(payload: unknown): LanternSessionResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as { seed?: unknown; flips?: unknown; score?: unknown; mismatches?: unknown };
  const seed = normalizeLanternSeed(raw.seed);
  if (seed === null || !Array.isArray(raw.flips)) return null;
  if (raw.flips.length < LANTERN_MIN_FLIPS || raw.flips.length > LANTERN_MAX_FLIPS) return null;
  if (raw.flips.length % 2 !== 0) return null;
  const deck = lanternDeck(seed);
  if (!deck) return null;
  const matched = new Set<number>();
  let mismatches = 0;
  for (let turn = 0; turn < raw.flips.length; turn += 2) {
    const a: unknown = raw.flips[turn];
    const b: unknown = raw.flips[turn + 1];
    for (const index of [a, b]) {
      if (typeof index !== 'number' || !Number.isInteger(index)
        || index < 0 || index >= LANTERN_CARD_COUNT || matched.has(index)) return null;
    }
    if (a === b) return null;
    if (deck[a as number] === deck[b as number]) {
      matched.add(a as number);
      matched.add(b as number);
    } else {
      mismatches += 1;
    }
    if (matched.size === LANTERN_CARD_COUNT && turn + 2 < raw.flips.length) return null;
  }
  if (matched.size !== LANTERN_CARD_COUNT) return null;
  const score = lanternScore(LANTERN_PAIR_COUNT, mismatches);
  if (raw.score !== undefined && raw.score !== score) return null;
  if (raw.mismatches !== undefined && raw.mismatches !== mismatches) return null;
  const { grade, label, reward } = lanternGrade(score);
  return {
    seed, score, mismatches, flips: raw.flips.length,
    pairs: LANTERN_PAIR_COUNT, grade, label, reward,
  };
}

export type LanternCardState = 'face-down' | 'face-up' | 'matched';
export interface LanternCard {
  index: number; state: LanternCardState;
  pairId: string | null; name: string | null; glyph: string | null;
}
export interface LanternFlip {
  index: number; pairId: string; name: string; glyph: string;
  state: 'first' | 'match' | 'mismatch';
  matchedPairs: number; mismatches: number; score: number; complete: boolean;
}
export interface LanternSnapshot {
  seed: number; cards: LanternCard[]; matchedPairs: number;
  mismatches: number; flips: number; score: number; complete: boolean;
}
export interface LanternSession {
  readonly seed: number;
  readonly complete: boolean;
  readonly matchedPairs: number;
  readonly mismatches: number;
  readonly score: number;
  flip(index: number): LanternFlip | null;
  payload(): { seed: number; flips: number[] } | null;
  snapshot(): LanternSnapshot;
}

/** Live session for the UI; a mismatch stays visible until next flip. */
export function createLanternSession(seed: unknown): LanternSession | null {
  const cleanSeed = normalizeLanternSeed(seed);
  if (cleanSeed === null) return null;
  const deck = lanternDeck(cleanSeed) as readonly string[];
  const matched = new Set<number>();
  const flips: number[] = [];
  let faceUp: number | null = null;
  let lastMismatch: [number, number] | null = null;
  let mismatches = 0;
  const session: LanternSession = {
    get seed() { return cleanSeed; },
    get complete() { return matched.size >= LANTERN_CARD_COUNT; },
    get matchedPairs() { return matched.size / 2; },
    get mismatches() { return mismatches; },
    get score() { return lanternScore(session.matchedPairs, mismatches); },
    flip(index: number): LanternFlip | null {
      if (session.complete) return null;
      if (!Number.isInteger(index) || index < 0 || index >= LANTERN_CARD_COUNT) return null;
      if (matched.has(index) || index === faceUp) return null;
      lastMismatch = null;
      flips.push(index);
      const pair = PAIR_BY_ID.get(deck[index]) as LanternPair;
      const base = { index, pairId: pair.id, name: pair.name, glyph: pair.glyph };
      if (faceUp === null) {
        faceUp = index;
        return {
          ...base, state: 'first', matchedPairs: session.matchedPairs,
          mismatches, score: session.score, complete: false,
        };
      }
      const first = faceUp;
      faceUp = null;
      if (deck[first] === deck[index]) {
        matched.add(first);
        matched.add(index);
        return {
          ...base, state: 'match', matchedPairs: session.matchedPairs,
          mismatches, score: session.score, complete: session.complete,
        };
      }
      mismatches += 1;
      lastMismatch = [first, index];
      return {
        ...base, state: 'mismatch', matchedPairs: session.matchedPairs,
        mismatches, score: session.score, complete: false,
      };
    },
    payload() {
      return session.complete ? { seed: cleanSeed, flips: [...flips] } : null;
    },
    snapshot(): LanternSnapshot {
      const visible = new Set<number>(matched);
      if (faceUp !== null) visible.add(faceUp);
      if (lastMismatch) for (const index of lastMismatch) visible.add(index);
      return {
        seed: cleanSeed,
        cards: deck.map((pairId, index) => {
          const pair = PAIR_BY_ID.get(pairId) as LanternPair;
          const isMatched = matched.has(index);
          const isVisible = visible.has(index);
          return {
            index,
            state: isMatched ? 'matched' : isVisible ? 'face-up' : 'face-down',
            pairId: isVisible ? pairId : null,
            name: isVisible ? pair.name : null,
            glyph: isVisible ? pair.glyph : null,
          };
        }),
        matchedPairs: session.matchedPairs,
        mismatches,
        flips: flips.length,
        score: session.score,
        complete: session.complete,
      };
    },
  };
  return session;
}

// ---- Personal-best store (local device only, forged-safe) -----------------

export interface LanternDriftState {
  sessions: number;
  bestScore: number | null;
  fewestMismatches: number | null;
  lastSession: { score: number; mismatches: number; grade: string; label: string } | null;
}

function cleanCount(value: unknown, max = Infinity): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(max, Math.floor(value)) : 0;
}

/** Corrupt/foreign state normalises; a hand-edited store invents nothing. */
export function normalizeLanternDriftState(raw: unknown): LanternDriftState {
  const state: LanternDriftState = {
    sessions: 0, bestScore: null, fewestMismatches: null, lastSession: null,
  };
  if (!raw || typeof raw !== 'object') return state;
  const input = raw as Record<string, unknown>;
  state.sessions = cleanCount(input.sessions);
  if (state.sessions > 0 && typeof input.bestScore === 'number'
    && Number.isFinite(input.bestScore) && input.bestScore >= 0) {
    state.bestScore = Math.min(LANTERN_MAX_SCORE, Math.round(input.bestScore));
  }
  if (state.bestScore !== null && typeof input.fewestMismatches === 'number'
    && Number.isFinite(input.fewestMismatches) && input.fewestMismatches >= 0) {
    const floor = Math.ceil((LANTERN_MAX_SCORE - state.bestScore) / LANTERN_MISMATCH_PENALTY);
    state.fewestMismatches = Math.max(
      floor, Math.min(LANTERN_MAX_FLIPS / 2, Math.floor(input.fewestMismatches)),
    );
  }
  if (state.sessions > 0 && input.lastSession && typeof input.lastSession === 'object') {
    const last = input.lastSession as Record<string, unknown>;
    if (typeof last.score === 'number' && Number.isFinite(last.score)) {
      const score = Math.max(0, Math.min(LANTERN_MAX_SCORE, Math.round(last.score)));
      const { grade, label } = lanternGrade(score);
      state.lastSession = {
        score, mismatches: cleanCount(last.mismatches, LANTERN_MAX_FLIPS / 2), grade, label,
      };
    }
  }
  return state;
}

export interface LanternRecorded extends LanternSessionResult { personalBest: boolean }

/** Record a finished board into a state copy; forged payloads return null. */
export function recordLanternSession(
  state: LanternDriftState, payload: unknown,
): { state: LanternDriftState; result: LanternRecorded } | null {
  const session = evaluateLanternSession(payload);
  if (!session) return null;
  const next = normalizeLanternDriftState(state);
  const personalBest = next.bestScore === null || session.score > next.bestScore;
  next.sessions += 1;
  if (personalBest) next.bestScore = session.score;
  next.fewestMismatches = next.fewestMismatches === null
    ? session.mismatches : Math.min(next.fewestMismatches, session.mismatches);
  next.lastSession = {
    score: session.score, mismatches: session.mismatches,
    grade: session.grade, label: session.label,
  };
  return { state: next, result: { ...session, personalBest } };
}

export function loadLanternDrift(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): LanternDriftState {
  try {
    return normalizeLanternDriftState(JSON.parse(storage?.getItem(LANTERN_DRIFT_KEY) || 'null'));
  } catch {
    return normalizeLanternDriftState(null);
  }
}

export interface LanternDriftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** False on quota/private mode, missing storage, or a silent no-op
 *  write (read-back) — never report an unbanked record as saved. */
export function saveLanternDrift(
  storage: LanternDriftStorage | null | undefined, state: LanternDriftState,
): boolean {
  if (!storage) return false;
  try {
    const text = JSON.stringify(normalizeLanternDriftState(state));
    storage.setItem(LANTERN_DRIFT_KEY, text);
    return storage.getItem(LANTERN_DRIFT_KEY) === text;
  } catch {
    return false;
  }
}

export function lanternDriftStatesEqual(a: LanternDriftState, b: LanternDriftState): boolean {
  return JSON.stringify(normalizeLanternDriftState(a)) === JSON.stringify(normalizeLanternDriftState(b));
}

export type LanternDriftCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One Lantern Drift record as a transaction: a stale tab refuses and hands
 *  back the stored records instead of erasing another tab's sessions
 *  or best; a failed write hands back `base`, so a result is never
 *  announced as banked (or a new personal best) when a reload would
 *  lose it. Host adopts `state` in every outcome. */
export function commitLanternDrift({ base, next, storage }: {
  base: LanternDriftState;
  next: LanternDriftState;
  storage: LanternDriftStorage;
}): { status: LanternDriftCommitStatus; state: LanternDriftState } {
  const stored = loadLanternDrift(storage);
  if (!lanternDriftStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveLanternDrift(storage, next)) {
    return { status: 'write-failed', state: normalizeLanternDriftState(base) };
  }
  return { status: 'saved', state: normalizeLanternDriftState(next) };
}

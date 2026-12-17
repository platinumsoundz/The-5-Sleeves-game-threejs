// Guild Minigames hub shell + Sleeve Fishing.
//
// An original integration shell for future minigames: one playable timing
// game (Sleeve Fishing, written from scratch for this project) plus locked
// placeholder slots for original games that do not exist yet. Nothing here
// is copied from any other minigame collection — no code, assets or names.
//
// Rewards are display-only: display points and catch records live on this
// device. They grant nothing, buy nothing, and never map to credits or any
// paid balance.
//
// Canon guard: the four elemental Sleeve domains are Wind, Water, Earth and
// Fire. Cipher is a distinct ally, not a domain, and is never selectable
// here — attunement choices come from MINIGAME_DOMAINS (the same four as
// DOMAIN_LIST in canon.ts), and any forged/legacy 'cipher' value sanitises
// to Water. Fish affinities likewise only ever name one of the four.
import type { ElementDomain } from '../types/game';

/** The only selectable Sleeve domains, in canon order. Cipher is not one. */
export const MINIGAME_DOMAINS: readonly ElementDomain[] = ['wind', 'water', 'earth', 'fire'];

export function isMinigameDomain(v: unknown): v is ElementDomain {
  return typeof v === 'string' && (MINIGAME_DOMAINS as readonly string[]).includes(v);
}

/** Forged/legacy values (including 'cipher') fall back to Water attunement. */
export function sanitizeMinigameDomain(v: unknown): ElementDomain {
  return isMinigameDomain(v) ? v : 'water';
}

// --- Hub slots ---------------------------------------------------------------

export interface MinigameSlot {
  id: string;
  title: string;
  blurb: string;
  status: 'playable' | 'locked';
  /** Shown on locked slots instead of a play button. */
  lockHint?: string;
}

/**
 * Hub catalogue. All four slots are playable original games:
 * Sleeve Fishing, Lantern Drift Pairs, Pylon Pulse Rhythm and
 * Basalt Breaker Trials. Nothing here is a locked shell.
 */
export const MINIGAME_SLOTS: readonly MinigameSlot[] = [
  {
    id: 'sleeve-fishing',
    title: 'Sleeve Fishing',
    blurb: 'Time the cast, wait for the bite, then land three reel hits before the fish slips the line.',
    status: 'playable',
  },
  {
    id: 'lantern-drift-pairs',
    title: 'Lantern Drift Pairs',
    blurb: 'Twelve lanterns drift face-down in the golden mist. Flip two at a time and light all six pairs; mismatches dim the score.',
    status: 'playable',
  },
  {
    id: 'pylon-pulse-rhythm',
    title: 'Pylon Pulse Rhythm',
    blurb: 'Eight pulses ring from the pylon bell. Strike as each pulse lands — the closer to the ring, the brighter the note.',
    status: 'playable',
  },
  {
    id: 'basalt-breaker-trials',
    title: 'Basalt Breaker Trials',
    blurb: 'Twelve stepping stones in four crossings of three. Watch each crossing preview, then retrace it from memory; a wrong stone cracks the seam.',
    status: 'playable',
  },
];

// --- Sleeve Fishing rules ----------------------------------------------------

export type CastZone = 'shallows' | 'current' | 'deep';

export const CAST_ZONE_LABEL: Record<CastZone, string> = {
  shallows: 'Shallows',
  current: 'Sleeve Current',
  deep: 'Deep Mist',
};

/** Cast power 0..100: further casts reach rarer fish and harder reels. */
export function castZoneForPower(power: number): CastZone {
  const p = Number.isFinite(power) ? Math.min(100, Math.max(0, power)) : 0;
  if (p >= 75) return 'deep';
  if (p >= 40) return 'current';
  return 'shallows';
}

export type FishRarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export interface FishDef {
  id: string;
  name: string;
  zone: CastZone;
  rarity: FishRarity;
  /** Relative pick weight inside its zone. */
  weight: number;
  /** Base display-only points. */
  displayPoints: number;
  minKg: number;
  maxKg: number;
  /** One of the four domains — never Cipher. */
  affinity: ElementDomain;
  flavour: string;
}

export const FISH_TABLE: readonly FishDef[] = [
  { id: 'gale-minnow', name: 'Gale Minnow', zone: 'shallows', rarity: 'common', weight: 10, displayPoints: 20, minKg: 0.2, maxKg: 0.8, affinity: 'wind', flavour: 'Darts like a loose ribbon of green Sleeve current.' },
  { id: 'sakura-koi', name: 'Sakura Koi', zone: 'shallows', rarity: 'uncommon', weight: 5, displayPoints: 45, minKg: 0.8, maxKg: 2.4, affinity: 'water', flavour: 'Petals seem to follow it just under the surface.' },
  { id: 'basalt-carp', name: 'Basalt Carp', zone: 'current', rarity: 'common', weight: 9, displayPoints: 40, minKg: 1.2, maxKg: 4.5, affinity: 'earth', flavour: 'Heavy as a river stone and twice as stubborn.' },
  { id: 'circuit-eel', name: 'Circuit Eel', zone: 'current', rarity: 'uncommon', weight: 5, displayPoints: 75, minKg: 0.6, maxKg: 2.0, affinity: 'water', flavour: 'Its flank lights trace a perfect cyan circuit.' },
  { id: 'emberfin', name: 'Emberfin', zone: 'current', rarity: 'rare', weight: 2, displayPoints: 120, minKg: 0.9, maxKg: 3.1, affinity: 'fire', flavour: 'Warm to the touch, as if it swallowed a forge spark.' },
  { id: 'mist-sturgeon', name: 'Mist Sturgeon', zone: 'deep', rarity: 'uncommon', weight: 6, displayPoints: 110, minKg: 4.0, maxKg: 11.0, affinity: 'earth', flavour: 'An old river guardian from below the golden mist.' },
  { id: 'storm-sleeve-ray', name: 'Storm Sleeve Ray', zone: 'deep', rarity: 'rare', weight: 3, displayPoints: 180, minKg: 2.5, maxKg: 7.5, affinity: 'wind', flavour: 'Glides in slow spirals, trailing a gale behind it.' },
  { id: 'golden-mist-leviathan', name: 'Golden Mist Leviathan', zone: 'deep', rarity: 'legendary', weight: 1, displayPoints: 320, minKg: 9.0, maxKg: 22.0, affinity: 'fire', flavour: 'The catch every Guild angler swears they almost landed.' },
];

const FISH_BY_ID = new Map(FISH_TABLE.map((f) => [f.id, f]));
export function fishById(id: unknown): FishDef | null {
  return typeof id === 'string' ? FISH_BY_ID.get(id) ?? null : null;
}

/** Weighted pick inside a cast zone. rng is a 0..1 value (injectable). */
export function pickFish(zone: CastZone, rng: number): FishDef {
  const pool = FISH_TABLE.filter((f) => f.zone === zone);
  const total = pool.reduce((sum, f) => sum + f.weight, 0);
  let roll = (Number.isFinite(rng) ? Math.min(0.999999, Math.max(0, rng)) : 0) * total;
  for (const fish of pool) {
    roll -= fish.weight;
    if (roll < 0) return fish;
  }
  return pool[pool.length - 1];
}

export function rollFishKg(fish: FishDef, rng: number): number {
  const r = Number.isFinite(rng) ? Math.min(1, Math.max(0, rng)) : 0;
  return Math.round((fish.minKg + r * (fish.maxKg - fish.minKg)) * 10) / 10;
}

export const REEL_HITS_NEEDED = 3;
export const REEL_MISSES_ALLOWED = 1;

const RARITY_ZONE_SCALE: Record<FishRarity, number> = {
  common: 1, uncommon: 0.88, rare: 0.74, legendary: 0.6,
};

/** Reel target width (percent of bar) for hit n: shrinks as you close in. */
export function reelZoneWidth(hitIndex: number, rarity: FishRarity): number {
  const base = [30, 24, 18][Math.min(REEL_HITS_NEEDED - 1, Math.max(0, Math.floor(hitIndex) || 0))];
  return Math.round(base * RARITY_ZONE_SCALE[rarity] * 10) / 10;
}

export type ReelJudgement = 'perfect' | 'good' | 'miss';

/** Judge a reel press: marker/centre/width are all 0..100 bar positions. */
export function judgeReel(marker: number, centre: number, width: number): ReelJudgement {
  const distance = Math.abs(marker - centre);
  if (distance <= Math.max(2.5, width * 0.16)) return 'perfect';
  if (distance <= width / 2) return 'good';
  return 'miss';
}

export const ATTUNEMENT_BONUS = 15;

/**
 * Display-only score for a landed fish. Pure and capped by construction:
 * no combination of inputs can exceed MAX_FISHING_SCORE, which is what the
 * save sanitiser clamps forged bests to.
 */
export function scoreCatch(
  fish: FishDef,
  kg: number,
  judgements: readonly ReelJudgement[],
  attunement: ElementDomain,
): number {
  const safeKg = Math.min(fish.maxKg, Math.max(fish.minKg, Number.isFinite(kg) ? kg : fish.minKg));
  const accuracy = judgements.slice(0, REEL_HITS_NEEDED)
    .reduce((sum, j) => sum + (j === 'perfect' ? 30 : j === 'good' ? 10 : 0), 0);
  const attuned = sanitizeMinigameDomain(attunement) === fish.affinity ? ATTUNEMENT_BONUS : 0;
  return fish.displayPoints + accuracy + attuned + Math.round(safeKg * 2);
}

export const MAX_FISHING_SCORE = Math.max(
  ...FISH_TABLE.map((f) => scoreCatch(f, f.maxKg, ['perfect', 'perfect', 'perfect'], f.affinity)),
);

export type CatchGrade = 'S' | 'A' | 'B' | 'C';

export function catchGrade(score: number): CatchGrade {
  if (score >= 300) return 'S';
  if (score >= 170) return 'A';
  if (score >= 90) return 'B';
  return 'C';
}

// --- Personal best (local device only, forged-safe) --------------------------

export interface MinigamesBest {
  scope: 'local-device';
  /** Completed casts (landed, escaped or scared off). */
  casts: number;
  catches: number;
  /** Best single-catch display score; 0 until the first catch. */
  bestScore: number;
  /** Fish of the best-scoring catch; null until the first catch. */
  bestFishId: string | null;
  bestFishKg: number;
  /** Last chosen attunement (one of the four domains, never Cipher). */
  attunement: ElementDomain;
  /** Traverse Yard display-only bests, folded into this same local save
   *  (universal tailoring: one profile/save, not a slice-only store). */
  traverseBmxBest: number;
  traverseVoxelBest: number;
  /** Slices completed at least once: settlement|bmx|voxel. */
  traverseSlices: string[];
}

export const EMPTY_MINIGAMES_BEST: MinigamesBest = {
  scope: 'local-device', casts: 0, catches: 0, bestScore: 0,
  bestFishId: null, bestFishKg: 0, attunement: 'water',
  traverseBmxBest: 0, traverseVoxelBest: 0, traverseSlices: [],
};

export const MINIGAMES_KEY = 'sleeves-threejs.minigames.v1';

function clampInt(v: unknown, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

/**
 * Forged-safe sanitiser: counts are clamped and internally consistent
 * (catches can never exceed casts), the best score can never exceed what
 * the scoring rules can actually produce, and the best fish must be a real
 * table entry whose weight range contains the stored weight.
 */
export function sanitizeMinigamesBest(raw: unknown): MinigamesBest {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<MinigamesBest>;
  const casts = clampInt(r.casts, 0, 100000);
  const catches = Math.min(casts, clampInt(r.catches, 0, 100000));
  const bestFish = catches > 0 ? fishById(r.bestFishId) : null;
  const bestScore = bestFish ? clampInt(r.bestScore, 0, MAX_FISHING_SCORE) : 0;
  const kgRaw = Number(r.bestFishKg);
  const bestFishKg = bestFish && Number.isFinite(kgRaw)
    ? Math.min(bestFish.maxKg, Math.max(bestFish.minKg, Math.round(kgRaw * 10) / 10))
    : 0;
  return {
    scope: 'local-device',
    casts,
    catches,
    bestScore,
    bestFishId: bestFish && bestScore > 0 ? bestFish.id : null,
    bestFishKg: bestFish && bestScore > 0 ? bestFishKg : 0,
    attunement: sanitizeMinigameDomain(r.attunement),
    traverseBmxBest: clampInt(r.traverseBmxBest, 0, 100000),
    traverseVoxelBest: clampInt(r.traverseVoxelBest, 0, 1000),
    traverseSlices: [...new Set((Array.isArray(r.traverseSlices) ? r.traverseSlices : [])
      .filter((v): v is string => v === 'settlement' || v === 'bmx' || v === 'voxel'))],
  };
}

/** Bank one Traverse Yard result into the shared minigames save. Pure. */
export function recordTraverseResult(
  prev: MinigamesBest,
  result: { slice: 'settlement' | 'bmx' | 'voxel'; score?: number; completed?: boolean },
): MinigamesBest {
  const s = sanitizeMinigamesBest(prev);
  const score = clampInt(result.score, 0, result.slice === 'voxel' ? 1000 : 100000);
  return {
    ...s,
    traverseBmxBest: result.slice === 'bmx' ? Math.max(s.traverseBmxBest, score) : s.traverseBmxBest,
    traverseVoxelBest: result.slice === 'voxel' ? Math.max(s.traverseVoxelBest, score) : s.traverseVoxelBest,
    traverseSlices: result.completed && !s.traverseSlices.includes(result.slice)
      ? [...s.traverseSlices, result.slice] : s.traverseSlices,
  };
}

export interface MinigamesStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadMinigamesBest(storage: MinigamesStorage = localStorage): MinigamesBest {
  try { return sanitizeMinigamesBest(JSON.parse(storage.getItem(MINIGAMES_KEY) ?? 'null')); }
  catch { return { ...EMPTY_MINIGAMES_BEST }; }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveMinigamesBest(s: MinigamesBest, storage: MinigamesStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizeMinigamesBest(s));
    storage.setItem(MINIGAMES_KEY, text);
    return storage.getItem(MINIGAMES_KEY) === text;
  } catch { return false; }
}

export function minigamesBestEqual(a: MinigamesBest, b: MinigamesBest): boolean {
  return JSON.stringify(sanitizeMinigamesBest(a)) === JSON.stringify(sanitizeMinigamesBest(b));
}

export type MinigamesCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One records change (cast, attunement, reset) as a transaction: a
 *  stale tab refuses and hands back the stored records instead of
 *  erasing another tab's casts/best (or resurrecting reset records);
 *  a failed write hands back `base`, so a cast is never announced as
 *  banked when a reload would lose it. Host adopts `state`. */
export function commitMinigamesBest({ base, next, storage = localStorage }: {
  base: MinigamesBest;
  next: MinigamesBest;
  storage?: MinigamesStorage;
}): { status: MinigamesCommitStatus; state: MinigamesBest } {
  const stored = loadMinigamesBest(storage);
  if (!minigamesBestEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveMinigamesBest(next, storage)) {
    return { status: 'write-failed', state: sanitizeMinigamesBest(base) };
  }
  return { status: 'saved', state: sanitizeMinigamesBest(next) };
}

export function resetMinigamesBest(): MinigamesBest {
  return { ...EMPTY_MINIGAMES_BEST };
}

/** Shape check for the save-bundle allowlist (deep sanitising on load). */
export function isMinigamesSave(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const r = v as Record<string, unknown>;
  return Number.isFinite(r.casts) && Number.isFinite(r.catches)
    && (r.bestFishId === null || r.bestFishId === undefined || typeof r.bestFishId === 'string');
}

export interface FishingOutcome {
  caught: boolean;
  /** Display score when caught; ignored otherwise. */
  score: number;
  fishId: string | null;
  kg: number;
  attunement: ElementDomain;
}

export interface FishingRecordResult {
  best: MinigamesBest;
  isNewBest: boolean;
}

/** Bank one finished cast. Pure: never mutates the previous state. */
export function recordFishingOutcome(
  prev: MinigamesBest,
  outcome: FishingOutcome,
): FishingRecordResult {
  const s = sanitizeMinigamesBest(prev);
  const fish = outcome.caught ? fishById(outcome.fishId) : null;
  const caught = fish !== null;
  const score = caught ? clampInt(outcome.score, 0, MAX_FISHING_SCORE) : 0;
  const isNewBest = caught && score > s.bestScore;
  const kgRaw = Number(outcome.kg);
  const next: MinigamesBest = {
    scope: 'local-device',
    casts: s.casts + 1,
    catches: s.catches + (caught ? 1 : 0),
    bestScore: isNewBest ? score : s.bestScore,
    bestFishId: isNewBest ? fish.id : s.bestFishId,
    bestFishKg: isNewBest && Number.isFinite(kgRaw)
      ? Math.min(fish.maxKg, Math.max(fish.minKg, Math.round(kgRaw * 10) / 10))
      : s.bestFishKg,
    attunement: sanitizeMinigameDomain(outcome.attunement),
    traverseBmxBest: s.traverseBmxBest,
    traverseVoxelBest: s.traverseVoxelBest,
    traverseSlices: s.traverseSlices,
  };
  return { best: next, isNewBest };
}

export function minigamesSummary(best: MinigamesBest): string {
  const s = sanitizeMinigamesBest(best);
  const fish = fishById(s.bestFishId);
  if (fish && s.bestScore > 0) {
    return `Best catch: ${fish.name} • ${s.bestScore} display pts (${s.catches}/${s.casts} landed).`;
  }
  const yard = s.traverseSlices.length
    ? ` Traverse Yard ${s.traverseSlices.length}/3 slices · BMX best ${s.traverseBmxBest} · Voxel best ${s.traverseVoxelBest}.` : '';
  if (s.casts > 0) return `${s.casts} cast${s.casts === 1 ? '' : 's'} made — first catch still out there.${yard}`;
  return `Sleeve Fishing + Traverse Yard await.${yard}`;
}

// Course Trials: four original pastimes for the minigames hub,
// cross-pollinated with the 3D game — both deal the identical seeded
// courses/hands, judge identically and share this record contract, so
// a seed means the same trial everywhere (scripts/check-course-trials.mjs
// pins the shared seeds). Written from scratch for this project; no
// third-party minigame code, assets or names.
//
// The trials sit beside the hub's four domain-tagged slots and carry
// no domain tag of their own, so the four domains stay Wind, Water,
// Earth and Fire:
//   - Sakura Rooftop Run — a parkour course: read each rooftop
//     obstacle and pick the technique that keeps your flow.
//   - Mistfall Obby — an obstacle course: eight stages of three
//     platforms, two checkpoint clues per stage, one true platform.
//   - Tower Sigils — an original card game: five tricks against the
//     house lead, a rotating trump, and a fifth Dark-region trick
//     with no trump at all.
//   - Pylon Stack — drop eight pylon blocks onto a drifting target.
//
// Every reward is a display-only title: no XP, cash, items, healing
// or Sleeve power, and nothing here touches the campaign save. The
// personal bests persist on this device only, in one corrupt/
// forged-safe store, and a session is only believed when it can be
// recomputed from its seed plus the player's choices.
//
// Canon guards (Blueprint A): one mega-map disc of diameter 9,200,
// settlements on ring r=2,300, towers on ring r=3,700. Dark is a
// REGION, not a domain — it is never a card suit, a trump or a
// selectable tag; the fifth card trick is simply played in the Dark
// region with no trump. Cipher is not a domain or a suit either: the
// Cipher Echo card is only ever dealt after the first tower is
// linked/stabilised (callers pass that flag; it defaults to false),
// and a payload claiming the card without the flag records nothing.
// There is no combat here, so the telegraph floor does not apply.

export const COURSE_TRIALS_KEY = 'five-sleeves.course-trials.v1';

// Blueprint A geometry, mirrored as flavour anchors for the courses.
export const TRIAL_DISC_DIAMETER = 9200;
export const TRIAL_SETTLEMENT_RING_RADIUS = 2300;
export const TRIAL_TOWER_RING_RADIUS = 3700;

export type TrialGameId = 'parkour' | 'obby' | 'cards' | 'stack';
export type TrialDomain = 'wind' | 'water' | 'earth' | 'fire';

export const TRIAL_DOMAINS: readonly TrialDomain[] = ['wind', 'water', 'earth', 'fire'];

// The five Blueprint A spokes plus the centre. Dark is a region with
// no domain; Cipher is not a place on this map.
export const TRIAL_REGIONS: readonly {
  id: string; label: string; domain: TrialDomain | null; isDomain: boolean;
}[] = [
  { id: 'centre', label: 'Centre — Training Yard', domain: null, isDomain: false },
  { id: 'wind', label: 'Wind Region', domain: 'wind', isDomain: true },
  { id: 'water', label: 'Water Region', domain: 'water', isDomain: true },
  { id: 'earth', label: 'Earth Region', domain: 'earth', isDomain: true },
  { id: 'fire', label: 'Fire Region', domain: 'fire', isDomain: true },
  { id: 'dark', label: 'Dark Region', domain: null, isDomain: false },
];

export interface TrialCatalogueEntry {
  id: TrialGameId;
  title: string;
  subtitle: string;
  glyph: string;
  desc: string;
  reward: string;
  maxScore: number;
}

export const PARKOUR_CHECKPOINTS = 10;
export const PARKOUR_MAX_SCORE = 775;
export const OBBY_STAGES = 8;
export const OBBY_MAX_FALLS = 12;
export const OBBY_MAX_SCORE = 600;
export const CARDS_TRICKS = 5;
export const CARDS_MAX_SCORE = 650;
export const STACK_BLOCKS = 8;
export const STACK_MAX_SCORE = 600;

export const COURSE_TRIALS: readonly TrialCatalogueEntry[] = [
  {
    id: 'parkour', title: 'Sakura Rooftop Run', subtitle: 'Parkour Course', glyph: '⌁',
    desc: 'Ten rooftops from the Training Yard to the tower scaffold. Read each obstacle and pick the technique that keeps your flow — clean lines build a streak.',
    reward: 'Title · Rooftop Runner (display only)', maxScore: PARKOUR_MAX_SCORE,
  },
  {
    id: 'obby', title: 'Mistfall Obby', subtitle: 'Obstacle Course', glyph: '⬡',
    desc: 'Eight stages of three platforms over the mist. Two checkpoint clues name the one true platform; a wrong step drops you back to the checkpoint.',
    reward: 'Title · Mistfall Crosser (display only)', maxScore: OBBY_MAX_SCORE,
  },
  {
    id: 'cards', title: 'Tower Sigils', subtitle: 'Card Game', glyph: '❖',
    desc: 'Five tricks against the house lead. Trump rotates Wind, Water, Earth, Fire — then a Dark-region trick with no trump at all. Original rules, display-only titles.',
    reward: 'Title · Sigil Keeper (display only)', maxScore: CARDS_MAX_SCORE,
  },
  {
    id: 'stack', title: 'Pylon Stack', subtitle: 'Block Drop', glyph: '▦',
    desc: 'Drop eight pylon blocks onto a drifting target. The closer to the heart, the steadier the stack.',
    reward: 'Title · Pylon Mason (display only)', maxScore: STACK_MAX_SCORE,
  },
];

const TRIAL_BY_ID = new Map(COURSE_TRIALS.map((row) => [row.id, row]));

export function trialById(id: unknown): TrialCatalogueEntry | null {
  return typeof id === 'string' ? TRIAL_BY_ID.get(id as TrialGameId) ?? null : null;
}

export function normalizeTrialSeed(seed: unknown): number | null {
  return typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff
    ? seed >>> 0 : null;
}

// Same hash family as the other hub games, so both codebases derive
// their courses and hands from a seed the same way.
function seedUnit(seed: number, index: number, salt: number): number {
  let hash = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39) >>> 0;
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

function seedPick(seed: number, index: number, salt: number, count: number): number {
  return Math.min(count - 1, Math.floor(seedUnit(seed, index, salt) * count));
}

export interface TrialGrade { grade: string; label: string; reward: string }

function gradeFor(
  score: number, maxScore: number, bands: readonly [number, string][],
  labels: Record<string, string>,
): TrialGrade {
  const clean = Number.isFinite(score)
    ? Math.max(0, Math.min(maxScore, Math.round(score))) : 0;
  let grade = 'C';
  for (const [floor, letter] of bands) {
    if (clean >= floor) { grade = letter; break; }
  }
  const label = labels[grade];
  return {
    grade, label,
    reward: `Title · ${label.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())} (display only)`,
  };
}

export interface TrialResult {
  gameId: TrialGameId;
  seed: number;
  score: number;
  maxScore: number;
  grade: string;
  label: string;
  reward: string;
  detail: string;
}

// ---- Sakura Rooftop Run (parkour course) ----------------------------------

export const PARKOUR_TECHNIQUES: readonly { id: string; label: string; glyph: string }[] = [
  { id: 'vault', label: 'Vault', glyph: '⤴' },
  { id: 'mantle', label: 'Mantle', glyph: '⤒' },
  { id: 'wall-run', label: 'Wall-Run', glyph: '≋' },
  { id: 'slide', label: 'Slide', glyph: '⤵' },
];

interface ParkourObstacle {
  id: string; name: string; cue: string; ideal: string; flow: string;
}

// Each obstacle advertises its line in the cue: the ideal technique
// keeps the streak, the flow technique still crosses cleanly, and
// anything else is a stumble (the run continues; nobody falls).
export const PARKOUR_OBSTACLES: readonly ParkourObstacle[] = [
  { id: 'awning-gap', name: 'Awning Gap', cue: 'A clean gap between two awnings, nothing above or below to catch.', ideal: 'vault', flow: 'mantle' },
  { id: 'high-ledge', name: 'High Ledge', cue: 'The next roof sits a full storey higher, its lip right at hand height.', ideal: 'mantle', flow: 'wall-run' },
  { id: 'long-wall', name: 'Long Wall', cue: 'A long blank wall runs beside a drop — the only way on is along it.', ideal: 'wall-run', flow: 'vault' },
  { id: 'low-beam', name: 'Low Beam', cue: 'A beam crosses the route at shin height with clear space beneath it.', ideal: 'slide', flow: 'vault' },
  { id: 'chimney-hop', name: 'Chimney Hop', cue: 'Two chimneys with a short hop between their caps.', ideal: 'vault', flow: 'wall-run' },
  { id: 'scaffold-climb', name: 'Scaffold Climb', cue: 'Scaffold planks step up to a ledge you can pull yourself onto.', ideal: 'mantle', flow: 'vault' },
  { id: 'banner-line', name: 'Banner Line', cue: 'Festival banners hang low across the roof; the gap under them is wide.', ideal: 'slide', flow: 'mantle' },
  { id: 'mist-chute', name: 'Mist Chute', cue: 'A sloped chute of wet slate drops away under your feet.', ideal: 'slide', flow: 'wall-run' },
];

const PARKOUR_SITES: readonly { site: string; ringRadius: number }[] = [
  { site: 'Centre — Training Yard roofs', ringRadius: 0 },
  { site: 'Wind Settlement roofs', ringRadius: TRIAL_SETTLEMENT_RING_RADIUS },
  { site: 'Water Settlement roofs', ringRadius: TRIAL_SETTLEMENT_RING_RADIUS },
  { site: 'Earth Settlement roofs', ringRadius: TRIAL_SETTLEMENT_RING_RADIUS },
  { site: 'Fire Settlement roofs', ringRadius: TRIAL_SETTLEMENT_RING_RADIUS },
  { site: 'Dark Region settlement roofs', ringRadius: TRIAL_SETTLEMENT_RING_RADIUS },
  { site: 'Wind Settlement roofs', ringRadius: TRIAL_SETTLEMENT_RING_RADIUS },
  { site: 'Water Settlement roofs', ringRadius: TRIAL_SETTLEMENT_RING_RADIUS },
  { site: 'Earth Settlement roofs', ringRadius: TRIAL_SETTLEMENT_RING_RADIUS },
  { site: 'Tower scaffold (tower ring)', ringRadius: TRIAL_TOWER_RING_RADIUS },
];

export interface ParkourCheckpoint {
  index: number; obstacleId: string; name: string; cue: string;
  site: string; ringRadius: number;
}

export function parkourCourse(seed: unknown): readonly ParkourCheckpoint[] | null {
  const cleanSeed = normalizeTrialSeed(seed);
  if (cleanSeed === null) return null;
  const course: ParkourCheckpoint[] = [];
  let previous = -1;
  for (let index = 0; index < PARKOUR_CHECKPOINTS; index++) {
    let pick = seedPick(cleanSeed, index, 41, PARKOUR_OBSTACLES.length);
    if (pick === previous) pick = (pick + 1 + seedPick(cleanSeed, index, 42, PARKOUR_OBSTACLES.length - 1)) % PARKOUR_OBSTACLES.length;
    previous = pick;
    const obstacle = PARKOUR_OBSTACLES[pick];
    course.push(Object.freeze({
      index, obstacleId: obstacle.id, name: obstacle.name, cue: obstacle.cue,
      site: PARKOUR_SITES[index].site, ringRadius: PARKOUR_SITES[index].ringRadius,
    }));
  }
  return Object.freeze(course);
}

export function parkourGrade(score: number): TrialGrade {
  return gradeFor(score, PARKOUR_MAX_SCORE, [[700, 'S'], [550, 'A'], [380, 'B']],
    { S: 'ROOFTOP RUNNER', A: 'FLOW KEEPER', B: 'ROOF WALKER', C: 'FIRST RUN' });
}

export interface ParkourResult extends TrialResult {
  cleanLines: number; stumbles: number; bestStreak: number;
}

export function evaluateParkourSession(payload: unknown): ParkourResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const input = payload as Record<string, unknown>;
  const course = parkourCourse(input.seed);
  if (!course || !Array.isArray(input.choices) || input.choices.length !== PARKOUR_CHECKPOINTS) return null;
  const valid = new Set(PARKOUR_TECHNIQUES.map((row) => row.id));
  let score = 0; let streak = 0; let bestStreak = 0; let cleanLines = 0; let stumbles = 0;
  for (let index = 0; index < PARKOUR_CHECKPOINTS; index++) {
    const choice = input.choices[index];
    if (typeof choice !== 'string' || !valid.has(choice)) return null;
    const obstacle = PARKOUR_OBSTACLES.find((row) => row.id === course[index].obstacleId)!;
    if (choice === obstacle.ideal) {
      score += 60 + Math.min(25, streak * 5);
      streak += 1; cleanLines += 1;
    } else if (choice === obstacle.flow) {
      score += 35; streak = 0;
    } else {
      score += 5; streak = 0; stumbles += 1;
    }
    bestStreak = Math.max(bestStreak, streak);
  }
  if (input.score !== undefined && input.score !== score) return null;
  const { grade, label, reward } = parkourGrade(score);
  return {
    gameId: 'parkour', seed: normalizeTrialSeed(input.seed)!, score,
    maxScore: PARKOUR_MAX_SCORE, grade, label, reward, cleanLines, stumbles, bestStreak,
    detail: `${cleanLines} of ${PARKOUR_CHECKPOINTS} clean lines, best flow streak ${bestStreak}, ${stumbles} stumble${stumbles === 1 ? '' : 's'}`,
  };
}

export interface ParkourSession {
  readonly seed: number;
  readonly complete: boolean;
  readonly checkpointIndex: number;
  readonly score: number;
  readonly streak: number;
  current(): ParkourCheckpoint | null;
  choose(techniqueId: string): { tier: string; points: number; complete: boolean } | null;
  payload(): { seed: number; choices: string[] } | null;
  snapshot(): {
    seed: number; checkpointIndex: number; checkpoints: number;
    current: ParkourCheckpoint | null; score: number; streak: number; complete: boolean;
  };
}

export function createParkourSession(seed: unknown): ParkourSession | null {
  const course = parkourCourse(seed);
  if (!course) return null;
  const cleanSeed = normalizeTrialSeed(seed)!;
  const choices: string[] = [];
  let score = 0; let streak = 0;
  const session: ParkourSession = {
    get seed() { return cleanSeed; },
    get complete() { return choices.length >= PARKOUR_CHECKPOINTS; },
    get checkpointIndex() { return choices.length; },
    get score() { return score; },
    get streak() { return streak; },
    current() { return session.complete ? null : course[choices.length]; },
    choose(techniqueId) {
      if (session.complete) return null;
      const obstacle = PARKOUR_OBSTACLES.find((row) => row.id === course[choices.length].obstacleId)!;
      let tier: string; let points: number;
      if (techniqueId === obstacle.ideal) {
        tier = 'clean'; points = 60 + Math.min(25, streak * 5); streak += 1;
      } else if (techniqueId === obstacle.flow) {
        tier = 'flow'; points = 35; streak = 0;
      } else if (PARKOUR_TECHNIQUES.some((row) => row.id === techniqueId)) {
        tier = 'stumble'; points = 5; streak = 0;
      } else return null;
      choices.push(techniqueId);
      score += points;
      return { tier, points, complete: session.complete };
    },
    payload() {
      return session.complete ? { seed: cleanSeed, choices: [...choices] } : null;
    },
    snapshot() {
      return {
        seed: cleanSeed, checkpointIndex: choices.length,
        checkpoints: PARKOUR_CHECKPOINTS, current: session.current(),
        score, streak, complete: session.complete,
      };
    },
  };
  return session;
}

// ---- Mistfall Obby (obstacle course) ---------------------------------------

export const OBBY_MATERIALS: readonly { id: string; label: string; glyph: string }[] = [
  { id: 'basalt', label: 'Basalt', glyph: '⬢' },
  { id: 'timber', label: 'Timber', glyph: '▤' },
  { id: 'glass', label: 'Glass', glyph: '◇' },
];

const OBBY_HAZARDS: readonly string[] = [
  'golden mist', 'ember vents', 'stillwater pool', 'ash seam',
  'circuit sparks', 'sakura drift', 'basalt drop', 'tower shadow',
];

export interface ObbyPlatform { index: number; material: string; materialLabel: string; runes: number }
export interface ObbyStage {
  index: number; hazard: string; clues: readonly string[];
  platforms: readonly ObbyPlatform[];
}

// Seeded stage with exactly one true platform: the two clues (a
// material exclusion and a rune parity) each eliminate one decoy, so
// the stage is always solvable by reading, never by guessing.
function obbyStage(seed: number, index: number): { stage: ObbyStage; safeIndex: number } {
  const safeMaterial = seedPick(seed, index, 51, OBBY_MATERIALS.length);
  const safeRunes = 1 + seedPick(seed, index, 52, 3);
  const excluded = (safeMaterial + 1 + seedPick(seed, index, 53, OBBY_MATERIALS.length - 1)) % OBBY_MATERIALS.length;
  const parityWord = safeRunes % 2 === 0 ? 'even' : 'odd';
  const decoyA = { material: excluded, runes: safeRunes % 2 === 0 ? 2 : 1 };
  const decoyB = {
    material: seedPick(seed, index, 54, OBBY_MATERIALS.length) === excluded
      ? safeMaterial : seedPick(seed, index, 54, OBBY_MATERIALS.length),
    runes: safeRunes % 2 === 0 ? 1 : 2,
  };
  const rows = [{ material: safeMaterial, runes: safeRunes }, decoyA, decoyB];
  // Seeded shuffle of the three platform slots.
  for (let i = rows.length - 1; i > 0; i--) {
    const j = seedPick(seed, index * 4 + i, 55, i + 1);
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  const safeIndex = rows.findIndex(
    (row) => row.material !== excluded && row.runes % 2 === safeRunes % 2,
  );
  const stage: ObbyStage = Object.freeze({
    index,
    hazard: OBBY_HAZARDS[seedPick(seed, index, 56, OBBY_HAZARDS.length)],
    clues: Object.freeze([
      `The true platform is not ${OBBY_MATERIALS[excluded].label.toLowerCase()}.`,
      `Its runes are ${parityWord}.`,
    ]),
    platforms: Object.freeze(rows.map((row, slot) => Object.freeze({
      index: slot,
      material: OBBY_MATERIALS[row.material].id,
      materialLabel: OBBY_MATERIALS[row.material].label,
      runes: row.runes,
    }))),
  });
  return { stage, safeIndex };
}

export function obbyCourse(seed: unknown): readonly ObbyStage[] | null {
  const cleanSeed = normalizeTrialSeed(seed);
  if (cleanSeed === null) return null;
  return Object.freeze(
    Array.from({ length: OBBY_STAGES }, (_, index) => obbyStage(cleanSeed, index).stage),
  );
}

export function obbyGrade(score: number): TrialGrade {
  return gradeFor(score, OBBY_MAX_SCORE, [[560, 'S'], [440, 'A'], [300, 'B']],
    { S: 'MISTFALL CROSSER', A: 'PLATFORM READER', B: 'CHECKPOINT WALKER', C: 'FIRST FALLS' });
}

export interface ObbyResult extends TrialResult { cleared: number; falls: number }

export function evaluateObbySession(payload: unknown): ObbyResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const input = payload as Record<string, unknown>;
  const cleanSeed = normalizeTrialSeed(input.seed);
  if (cleanSeed === null || !Array.isArray(input.choices)) return null;
  if (input.choices.length === 0 || input.choices.length > OBBY_STAGES + OBBY_MAX_FALLS) return null;
  let stageIndex = 0; let falls = 0;
  for (let step = 0; step < input.choices.length; step++) {
    const choice = input.choices[step];
    if (!Number.isInteger(choice) || (choice as number) < 0 || (choice as number) > 2) return null;
    const { safeIndex } = obbyStage(cleanSeed, stageIndex);
    if (choice === safeIndex) stageIndex += 1;
    else falls += 1;
    const done = stageIndex >= OBBY_STAGES || falls >= OBBY_MAX_FALLS;
    if (done && step < input.choices.length - 1) return null; // padding
    if (step === input.choices.length - 1 && !done) return null; // unfinished
  }
  const score = Math.max(50, stageIndex * 75 - falls * 20);
  if (input.score !== undefined && input.score !== score) return null;
  const { grade, label, reward } = obbyGrade(score);
  return {
    gameId: 'obby', seed: cleanSeed, score, maxScore: OBBY_MAX_SCORE,
    grade, label, reward, cleared: stageIndex, falls,
    detail: `${stageIndex} of ${OBBY_STAGES} stages cleared with ${falls} fall${falls === 1 ? '' : 's'}`,
  };
}

export interface ObbySession {
  readonly seed: number;
  readonly complete: boolean;
  readonly stageIndex: number;
  readonly falls: number;
  readonly score: number;
  current(): ObbyStage | null;
  choose(platformIndex: number): { safe: boolean; complete: boolean } | null;
  payload(): { seed: number; choices: number[] } | null;
  snapshot(): {
    seed: number; stageIndex: number; stages: number; current: ObbyStage | null;
    falls: number; score: number; complete: boolean;
  };
}

export function createObbySession(seed: unknown): ObbySession | null {
  const course = obbyCourse(seed);
  if (!course) return null;
  const cleanSeed = normalizeTrialSeed(seed)!;
  const choices: number[] = [];
  let stageIndex = 0; let falls = 0;
  const session: ObbySession = {
    get seed() { return cleanSeed; },
    get complete() { return stageIndex >= OBBY_STAGES || falls >= OBBY_MAX_FALLS; },
    get stageIndex() { return stageIndex; },
    get falls() { return falls; },
    get score() { return Math.max(0, stageIndex * 75 - falls * 20); },
    current() { return session.complete ? null : course[stageIndex]; },
    choose(platformIndex) {
      if (session.complete) return null;
      if (!Number.isInteger(platformIndex) || platformIndex < 0 || platformIndex > 2) return null;
      const { safeIndex } = obbyStage(cleanSeed, stageIndex);
      choices.push(platformIndex);
      const safe = platformIndex === safeIndex;
      if (safe) stageIndex += 1; else falls += 1;
      return { safe, complete: session.complete };
    },
    payload() {
      return session.complete ? { seed: cleanSeed, choices: [...choices] } : null;
    },
    snapshot() {
      return {
        seed: cleanSeed, stageIndex, stages: OBBY_STAGES,
        current: session.current(), falls, score: session.score,
        complete: session.complete,
      };
    },
  };
  return session;
}

// ---- Tower Sigils (original card game) --------------------------------------

// Suits are the four domains as flavour only. Dark is a region, never
// a suit or a trump; Cipher is never a suit either (see Cipher Echo).
export const CARD_SUITS: readonly { id: TrialDomain; label: string; glyph: string }[] = [
  { id: 'wind', label: 'Wind', glyph: '≋' },
  { id: 'water', label: 'Water', glyph: '≈' },
  { id: 'earth', label: 'Earth', glyph: '⬢' },
  { id: 'fire', label: 'Fire', glyph: '◉' },
];
export const CARD_RANKS = 7;
// Trump rotates through the four domains; the fifth trick is played
// in the Dark region, where there is no trump at all.
export const CARD_TRUMPS: readonly (TrialDomain | null)[] = ['wind', 'water', 'earth', 'fire', null];
export const CIPHER_ECHO_ID = 'cipher-echo';

export interface SigilCard {
  id: string; suit: TrialDomain | 'cipher'; suitLabel: string;
  rank: number; glyph: string; cipher: boolean;
}

function sigilDeck(): SigilCard[] {
  const deck: SigilCard[] = [];
  for (const suit of CARD_SUITS) {
    for (let rank = 1; rank <= CARD_RANKS; rank++) {
      deck.push({
        id: `${suit.id}-${rank}`, suit: suit.id, suitLabel: suit.label,
        rank, glyph: suit.glyph, cipher: false,
      });
    }
  }
  return deck;
}

export interface CardsDeal {
  seed: number;
  firstTowerLinked: boolean;
  playerHand: readonly SigilCard[];
  houseHand: readonly SigilCard[];
  trumps: readonly (TrialDomain | null)[];
}

// Seeded deal: five cards each from the 28-card sigil deck. The
// Cipher Echo (wild, counts as trump rank 8) replaces the player's
// lowest card ONLY when the first tower is already linked — before
// that moment Cipher does not appear, in this game or any other.
export function cardsDeal(seed: unknown, firstTowerLinked = false): CardsDeal | null {
  const cleanSeed = normalizeTrialSeed(seed);
  if (cleanSeed === null) return null;
  const deck = sigilDeck();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = seedPick(cleanSeed, i, 61, i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const playerHand = deck.slice(0, CARDS_TRICKS).map((card) => ({ ...card }));
  const houseHand = deck.slice(CARDS_TRICKS, CARDS_TRICKS * 2).map((card) => ({ ...card }));
  const linked = firstTowerLinked === true;
  if (linked) {
    let lowest = 0;
    for (let i = 1; i < playerHand.length; i++) {
      if (playerHand[i].rank < playerHand[lowest].rank) lowest = i;
    }
    playerHand[lowest] = {
      id: CIPHER_ECHO_ID, suit: 'cipher', suitLabel: 'Cipher Echo',
      rank: 8, glyph: '✦', cipher: true,
    };
  }
  return Object.freeze({
    seed: cleanSeed, firstTowerLinked: linked,
    playerHand: Object.freeze(playerHand.map((card) => Object.freeze(card))),
    houseHand: Object.freeze(houseHand.map((card) => Object.freeze(card))),
    trumps: CARD_TRUMPS,
  });
}

// Original trick rules: the house leads. A trump beats any non-trump;
// the Cipher Echo counts as trump rank 8. Otherwise the led suit
// holds unless you follow it higher — off-suit non-trump never wins.
export function judgeSigilTrick(
  lead: SigilCard, played: SigilCard, trump: TrialDomain | null,
): { won: boolean; margin: number } {
  const leadTrump = trump !== null && lead.suit === trump;
  const playedTrump = played.cipher || (trump !== null && played.suit === trump);
  if (playedTrump && !leadTrump) return { won: true, margin: played.rank };
  if (leadTrump && !playedTrump) return { won: false, margin: 0 };
  if (playedTrump && leadTrump) {
    return played.rank > lead.rank
      ? { won: true, margin: played.rank - lead.rank } : { won: false, margin: 0 };
  }
  if (played.suit === lead.suit && played.rank > lead.rank) {
    return { won: true, margin: played.rank - lead.rank };
  }
  return { won: false, margin: 0 };
}

export function cardsGrade(score: number): TrialGrade {
  return gradeFor(score, CARDS_MAX_SCORE, [[500, 'S'], [380, 'A'], [220, 'B']],
    { S: 'SIGIL KEEPER', A: 'TRICK READER', B: 'TABLE GUEST', C: 'FIRST HAND' });
}

export interface CardsResult extends TrialResult { tricksWon: number; firstTowerLinked: boolean }

export function evaluateCardsSession(payload: unknown): CardsResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const input = payload as Record<string, unknown>;
  const linked = input.firstTowerLinked === true;
  const deal = cardsDeal(input.seed, linked);
  if (!deal || !Array.isArray(input.plays) || input.plays.length !== CARDS_TRICKS) return null;
  const hand = new Map(deal.playerHand.map((card) => [card.id, card]));
  let score = 0; let tricksWon = 0;
  for (let trick = 0; trick < CARDS_TRICKS; trick++) {
    const playId = input.plays[trick];
    if (typeof playId !== 'string' || !hand.has(playId)) return null;
    const played = hand.get(playId)!;
    hand.delete(playId);
    const judged = judgeSigilTrick(deal.houseHand[trick], played, CARD_TRUMPS[trick]);
    if (judged.won) {
      tricksWon += 1;
      score += 80 + Math.min(30, judged.margin * 5);
    }
  }
  if (tricksWon === CARDS_TRICKS) score += 100; // clean sweep
  score = Math.min(CARDS_MAX_SCORE, score);
  if (input.score !== undefined && input.score !== score) return null;
  const { grade, label, reward } = cardsGrade(score);
  return {
    gameId: 'cards', seed: deal.seed, score, maxScore: CARDS_MAX_SCORE,
    grade, label, reward, tricksWon, firstTowerLinked: linked,
    detail: `${tricksWon} of ${CARDS_TRICKS} tricks won${tricksWon === CARDS_TRICKS ? ' — clean sweep' : ''}`,
  };
}

export interface CardsSession {
  readonly seed: number;
  readonly complete: boolean;
  readonly trickIndex: number;
  readonly score: number;
  readonly tricksWon: number;
  readonly firstTowerLinked: boolean;
  hand(): readonly SigilCard[];
  lead(): SigilCard | null;
  trump(): TrialDomain | null;
  play(cardId: string): { won: boolean; points: number; complete: boolean } | null;
  payload(): { seed: number; plays: string[]; firstTowerLinked: boolean } | null;
  snapshot(): {
    seed: number; trickIndex: number; tricks: number; hand: readonly SigilCard[];
    lead: SigilCard | null; trump: TrialDomain | null; trumpLabel: string;
    score: number; tricksWon: number; complete: boolean; firstTowerLinked: boolean;
  };
}

export function createCardsSession(
  seed: unknown, options: { firstTowerLinked?: boolean } = {},
): CardsSession | null {
  const deal = cardsDeal(seed, options.firstTowerLinked === true);
  if (!deal) return null;
  const remaining = [...deal.playerHand];
  const plays: string[] = [];
  let score = 0; let tricksWon = 0;
  const session: CardsSession = {
    get seed() { return deal.seed; },
    get complete() { return plays.length >= CARDS_TRICKS; },
    get trickIndex() { return plays.length; },
    get score() { return score; },
    get tricksWon() { return tricksWon; },
    get firstTowerLinked() { return deal.firstTowerLinked; },
    hand() { return [...remaining]; },
    lead() { return session.complete ? null : deal.houseHand[plays.length]; },
    trump() { return session.complete ? null : CARD_TRUMPS[plays.length]; },
    play(cardId) {
      if (session.complete) return null;
      const at = remaining.findIndex((card) => card.id === cardId);
      if (at < 0) return null;
      const [played] = remaining.splice(at, 1);
      const judged = judgeSigilTrick(deal.houseHand[plays.length], played, CARD_TRUMPS[plays.length]);
      plays.push(cardId);
      let points = 0;
      if (judged.won) {
        tricksWon += 1;
        points = 80 + Math.min(30, judged.margin * 5);
        if (session.complete && tricksWon === CARDS_TRICKS) points += 100;
        score = Math.min(CARDS_MAX_SCORE, score + points);
      }
      return { won: judged.won, points, complete: session.complete };
    },
    payload() {
      return session.complete
        ? { seed: deal.seed, plays: [...plays], firstTowerLinked: deal.firstTowerLinked }
        : null;
    },
    snapshot() {
      const trump = session.trump();
      return {
        seed: deal.seed, trickIndex: plays.length, tricks: CARDS_TRICKS,
        hand: session.hand(), lead: session.lead(), trump,
        trumpLabel: session.complete ? '—'
          : trump === null ? 'Dark region — no trump'
            : `${CARD_SUITS.find((suit) => suit.id === trump)!.label} trump`,
        score, tricksWon, complete: session.complete,
        firstTowerLinked: deal.firstTowerLinked,
      };
    },
  };
  return session;
}

// ---- Pylon Stack (block drop) -----------------------------------------------

export const STACK_SWEEP_MS = 1600;
export const STACK_REDUCED_SWEEP_MS = 2800;
export const STACK_MIN_DROP_MS = 250;
export const STACK_MAX_DROP_MS = 60000;

export interface StackPlan { index: number; block: number; center: number; width: number }

export function stackPlan(seed: unknown, index: number): StackPlan | null {
  const cleanSeed = normalizeTrialSeed(seed);
  if (cleanSeed === null || !Number.isInteger(index) || index < 0 || index >= STACK_BLOCKS) return null;
  const width = Math.round((0.3 - index * 0.02) * 10000) / 10000; // 0.30 → 0.16
  const center = Math.round((0.2 + seedUnit(cleanSeed, index, 71) * 0.6) * 10000) / 10000;
  return Object.freeze({ index, block: index + 1, center, width });
}

export function stackMarkerPosition(elapsedMs: number, sweepMs = STACK_SWEEP_MS): number {
  const sweep = Number.isFinite(sweepMs) && sweepMs > 0 ? sweepMs : STACK_SWEEP_MS;
  const elapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const phase = (elapsed % (sweep * 2)) / sweep;
  return phase <= 1 ? phase : 2 - phase;
}

export function scoreStackDrop(
  plan: StackPlan | null, position: number,
): { tier: string; points: number } | null {
  if (!plan || !Number.isFinite(position) || position < 0 || position > 1) return null;
  const distance = Math.abs(position - plan.center);
  if (distance <= plan.width * 0.12 + 1e-9) return { tier: 'heart', points: 75 };
  if (distance <= plan.width / 2 + 1e-9) return { tier: 'steady', points: 55 };
  if (distance <= plan.width + 1e-9) return { tier: 'leaning', points: 35 };
  if (distance <= plan.width * 1.6 + 1e-9) return { tier: 'wobbling', points: 15 };
  return { tier: 'toppled', points: 0 };
}

export function stackGrade(score: number): TrialGrade {
  return gradeFor(score, STACK_MAX_SCORE, [[520, 'S'], [400, 'A'], [250, 'B']],
    { S: 'PYLON MASON', A: 'STEADY HAND', B: 'BLOCK LAYER', C: 'FIRST STACK' });
}

export interface StackResult extends TrialResult { hearts: number; toppled: number }

export function evaluateStackSession(payload: unknown): StackResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const input = payload as Record<string, unknown>;
  const cleanSeed = normalizeTrialSeed(input.seed);
  if (cleanSeed === null) return null;
  if (!Array.isArray(input.presses) || input.presses.length !== STACK_BLOCKS) return null;
  if (!Array.isArray(input.dropTimesMs) || input.dropTimesMs.length !== STACK_BLOCKS) return null;
  let score = 0; let hearts = 0; let toppled = 0;
  for (let index = 0; index < STACK_BLOCKS; index++) {
    const dropMs = input.dropTimesMs[index];
    if (!Number.isFinite(dropMs) || (dropMs as number) < STACK_MIN_DROP_MS
      || (dropMs as number) > STACK_MAX_DROP_MS) return null;
    const scored = scoreStackDrop(stackPlan(cleanSeed, index), input.presses[index] as number);
    if (!scored) return null;
    score += scored.points;
    if (scored.tier === 'heart') hearts += 1;
    if (scored.tier === 'toppled') toppled += 1;
  }
  if (input.score !== undefined && input.score !== score) return null;
  const { grade, label, reward } = stackGrade(score);
  return {
    gameId: 'stack', seed: cleanSeed, score, maxScore: STACK_MAX_SCORE,
    grade, label, reward, hearts, toppled,
    detail: `${hearts} heart drop${hearts === 1 ? '' : 's'}, ${toppled} toppled of ${STACK_BLOCKS} blocks`,
  };
}

export interface StackSession {
  readonly seed: number;
  readonly complete: boolean;
  readonly blockIndex: number;
  readonly score: number;
  plan(): StackPlan | null;
  drop(position: number, dropMs: number): { tier: string; points: number; complete: boolean } | null;
  payload(): { seed: number; presses: number[]; dropTimesMs: number[] } | null;
  snapshot(): {
    seed: number; blockIndex: number; blocks: number;
    plan: StackPlan | null; score: number; complete: boolean;
  };
}

export function createStackSession(seed: unknown): StackSession | null {
  const cleanSeed = normalizeTrialSeed(seed);
  if (cleanSeed === null) return null;
  const presses: number[] = [];
  const dropTimesMs: number[] = [];
  let score = 0;
  const session: StackSession = {
    get seed() { return cleanSeed; },
    get complete() { return presses.length >= STACK_BLOCKS; },
    get blockIndex() { return presses.length; },
    get score() { return score; },
    plan() { return session.complete ? null : stackPlan(cleanSeed, presses.length); },
    drop(position, dropMs) {
      if (session.complete) return null;
      if (!Number.isFinite(dropMs) || dropMs < STACK_MIN_DROP_MS || dropMs > STACK_MAX_DROP_MS) return null;
      const scored = scoreStackDrop(stackPlan(cleanSeed, presses.length), position);
      if (!scored) return null;
      presses.push(Math.round(position * 10000) / 10000);
      dropTimesMs.push(Math.round(dropMs));
      score += scored.points;
      return { tier: scored.tier, points: scored.points, complete: session.complete };
    },
    payload() {
      return session.complete
        ? { seed: cleanSeed, presses: [...presses], dropTimesMs: [...dropTimesMs] } : null;
    },
    snapshot() {
      return {
        seed: cleanSeed, blockIndex: presses.length, blocks: STACK_BLOCKS,
        plan: session.plan(), score, complete: session.complete,
      };
    },
  };
  return session;
}

// ---- Personal-best store (local device only, forged-safe) -------------------

export interface TrialRecord { sessions: number; bestScore: number | null; lastScore: number | null }
export type CourseTrialsState = Record<TrialGameId, TrialRecord>;

export const EMPTY_COURSE_TRIALS: CourseTrialsState = {
  parkour: { sessions: 0, bestScore: null, lastScore: null },
  obby: { sessions: 0, bestScore: null, lastScore: null },
  cards: { sessions: 0, bestScore: null, lastScore: null },
  stack: { sessions: 0, bestScore: null, lastScore: null },
};

function cleanCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value) : 0;
}

function cleanScore(value: unknown, maxScore: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.min(maxScore, Math.round(value)) : null;
}

/**
 * Corrupt/foreign state normalises to a safe shape. A best score is
 * only kept when the record also shows a finished session and is
 * capped at what the game's scoring can actually produce — a
 * hand-edited store cannot invent a record.
 */
export function normalizeCourseTrialsState(raw: unknown): CourseTrialsState {
  const state: CourseTrialsState = JSON.parse(JSON.stringify(EMPTY_COURSE_TRIALS));
  if (!raw || typeof raw !== 'object') return state;
  const input = raw as Record<string, unknown>;
  for (const entry of COURSE_TRIALS) {
    const row = input[entry.id];
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const sessions = cleanCount(record.sessions);
    state[entry.id] = {
      sessions,
      bestScore: sessions > 0 ? cleanScore(record.bestScore, entry.maxScore) : null,
      lastScore: sessions > 0 ? cleanScore(record.lastScore, entry.maxScore) : null,
    };
  }
  return state;
}

export function evaluateTrialSession(gameId: unknown, payload: unknown): TrialResult | null {
  switch (gameId) {
    case 'parkour': return evaluateParkourSession(payload);
    case 'obby': return evaluateObbySession(payload);
    case 'cards': return evaluateCardsSession(payload);
    case 'stack': return evaluateStackSession(payload);
    default: return null;
  }
}

export interface TrialRecorded extends TrialResult { personalBest: boolean; firstSession: boolean }

/** Record a finished trial into a state copy; forged payloads return null. */
export function recordCourseTrial(
  state: CourseTrialsState, gameId: TrialGameId, payload: unknown,
): { state: CourseTrialsState; result: TrialRecorded } | null {
  const session = evaluateTrialSession(gameId, payload);
  if (!session) return null;
  const next = normalizeCourseTrialsState(state);
  const record = next[gameId];
  const personalBest = record.bestScore === null || session.score > record.bestScore;
  const firstSession = record.sessions === 0;
  record.sessions += 1;
  if (personalBest) record.bestScore = session.score;
  record.lastScore = session.score;
  return { state: next, result: { ...session, personalBest, firstSession } };
}

export function loadCourseTrials(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): CourseTrialsState {
  try {
    return normalizeCourseTrialsState(JSON.parse(storage?.getItem(COURSE_TRIALS_KEY) || 'null'));
  } catch {
    return normalizeCourseTrialsState(null);
  }
}

export interface CourseTrialsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** False on quota/private mode, missing storage, or a silent no-op
 *  write (read-back) — never report an unbanked record as saved. */
export function saveCourseTrials(
  storage: CourseTrialsStorage | null | undefined, state: CourseTrialsState,
): boolean {
  if (!storage) return false;
  try {
    const text = JSON.stringify(normalizeCourseTrialsState(state));
    storage.setItem(COURSE_TRIALS_KEY, text);
    return storage.getItem(COURSE_TRIALS_KEY) === text;
  } catch {
    return false;
  }
}

export function courseTrialsStatesEqual(a: CourseTrialsState, b: CourseTrialsState): boolean {
  return JSON.stringify(normalizeCourseTrialsState(a)) === JSON.stringify(normalizeCourseTrialsState(b));
}

export type CourseTrialsCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One Course Trials record as a transaction: a stale tab refuses and hands
 *  back the stored records instead of erasing another tab's sessions
 *  or best; a failed write hands back `base`, so a result is never
 *  announced as banked (or a new personal best) when a reload would
 *  lose it. Host adopts `state` in every outcome. */
export function commitCourseTrials({ base, next, storage }: {
  base: CourseTrialsState;
  next: CourseTrialsState;
  storage: CourseTrialsStorage;
}): { status: CourseTrialsCommitStatus; state: CourseTrialsState } {
  const stored = loadCourseTrials(storage);
  if (!courseTrialsStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveCourseTrials(storage, next)) {
    return { status: 'write-failed', state: normalizeCourseTrialsState(base) };
  }
  return { status: 'saved', state: normalizeCourseTrialsState(next) };
}

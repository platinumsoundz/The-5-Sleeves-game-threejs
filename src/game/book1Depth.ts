// Book 1 depth (2026-12-17): chapter flow beyond Chapter 1, character
// rig/animation descriptors and CC0 asset slots with provenance.
// Pure/DOM-free, test-checked headlessly; NOT playtested, not staged
// in-world yet. The 2D game mirrors this spec in
// public/src/book1-depth.js — keep ids in sync.
//
// Canon (locked): Dark is Kael-only (never selectable, no domain, no
// socket grant); Cipher is Ajaye-only, non-playable, appears only after
// the first tower is stabilised, so she is absent from Chapters 1-2;
// Ajaye (16, "A-J") wears the blue Sleeve on his LEFT forearm until
// Cipher; operatives choose Wind/Water/Earth/Fire only (Spirit is the
// fifth tower, not selectable); Blueprint A disc r4,600, settlements
// r2,300, towers r3,700; Ajaye never kills (no kill event exists);
// morality choices are games-only. Chapter 2's title is a working
// title, not authored canon. Faces are approved-master artwork only.
//
// Assets: slots only. Nothing is downloaded or shipped by this module.
// A slot may be filled only with a CC0-1.0 entry carrying full
// provenance (source, URL, sha256, credit, retrieval date, verifier).
// Quaternius QAL raw, Mixamo and Sonniss raw never ship; unknown
// provenance stays held. Personal media comes first (masters never
// ship, renditions hash-pinned) and is not a CC0 slot.

export const BOOK1_DEPTH_ID = 'book1-depth-v1';
export const BOOK1_DEPTH_VERSION = 1;
export const CHAPTER2_ID = 'book1-chapter2-road-to-edge-rock';
export const CHAPTER2_WORKING_TITLE = 'Road to Edge-Rock';
export const CHAPTER2_REWARD_CREDITS = 40;
export const BOOK1_DEPTH_STORAGE_KEY = 'sleeves-threejs.book1-depth.v1';

export const BOOK1_DEPTH_CANON = Object.freeze({
  ajaye: Object.freeze({
    name: 'Ajaye', pronunciation: 'A-J', age: 16, neverKills: true,
    sleeveSide: 'left forearm', sleeveColour: 'blue',
    sleeveColourUntil: 'Cipher appears (after the first tower)',
  }),
  cipher: Object.freeze({
    holder: 'Ajaye only', playable: false,
    appears: 'only after the first tower is stabilised',
    inChapter1: false, inChapter2: false, rigSockets: 'none (hologram only)',
  }),
  dark: Object.freeze({
    holder: 'Kael only', selectable: false, isDomain: false,
    grantsSocket: false,
  }),
  elements: Object.freeze(['wind', 'water', 'earth', 'fire']),
  spirit: Object.freeze({ fifth: true, selectable: false }),
  moralityScope: 'games only (never the authored anime/comic)',
  blueprintA: Object.freeze({
    discRadius: 4600, settlementRingRadius: 2300, towerRingRadius: 3700,
  }),
});

/** Chapter flow: each chapter unlocks only from the previous claim. */
export const BOOK1_CHAPTERS = Object.freeze([
  Object.freeze({
    id: 'book1-chapter1-before-the-fogline', order: 1,
    title: 'Before the Fogline', titleStatus: 'authored-outline',
    unlock: 'creation', cipherPresent: false,
  }),
  Object.freeze({
    id: CHAPTER2_ID, order: 2, title: CHAPTER2_WORKING_TITLE,
    titleStatus: 'working-title-not-canon',
    unlock: 'chapter1-claim-complete', cipherPresent: false,
  }),
  Object.freeze({
    id: 'book1-first-tower', order: 3, title: 'First Tower',
    titleStatus: 'working-title-not-canon',
    unlock: 'chapter2-claim-complete', cipherPresent: false,
    note: 'Cipher may appear only after this tower is stabilised.',
  }),
]);

/** Blueprint A anchors: settlement ring r2,300, tower ring r3,700. */
export const CHAPTER2_PLACES = Object.freeze([
  Object.freeze({ id: 'home', label: 'Home (Mother)', x: 1626, z: 1626, ring: 2300 }),
  Object.freeze({ id: 'training-yard', label: 'Training yard (Sensei)', x: 1812, z: 1416, ring: 2300 }),
  Object.freeze({ id: 'scout-porch', label: "Settlement Scout's porch", x: 1416, z: 1812, ring: 2300 }),
  Object.freeze({ id: 'road-beacon', label: 'Road beacon', x: 2300, z: 0, ring: 2300 }),
  Object.freeze({ id: 'edge-rock-approach', label: 'Edge-Rock approach (Warden)', x: 2616, z: 2616, ring: 3700 }),
]);

export const CHAPTER2_NPCS = Object.freeze([
  Object.freeze({ id: 'npc-sensei', role: 'Sensei', nameStatus: 'role-title', place: 'training-yard' }),
  Object.freeze({ id: 'npc-scout', role: 'Settlement Scout', nameStatus: 'role-title', place: 'scout-porch' }),
  Object.freeze({ id: 'npc-mother', role: 'Mother', nameStatus: 'role-title', place: 'home' }),
  // Role title only: no invented personal name for the Warden.
  Object.freeze({ id: 'npc-edge-rock-warden', role: 'Edge-Rock Warden', nameStatus: 'role-title-only-no-invented-name', place: 'edge-rock-approach' }),
]);

export const CHAPTER2_QUESTS = Object.freeze([
  Object.freeze({
    id: 'pack-for-the-road', giver: 'npc-sensei', place: 'home',
    items: Object.freeze(['travel-ration', 'water-flask']),
    morality: Object.freeze({ share: 2, keep: -1 }),
    routes: Object.freeze([] as string[]),
  }),
  Object.freeze({
    id: 'mend-the-road-beacon', giver: 'npc-scout', place: 'road-beacon',
    items: Object.freeze(['beacon-cell', 'lens-cloth']),
    routes: Object.freeze([] as string[]),
  }),
  Object.freeze({
    id: 'choose-the-approach', giver: 'npc-scout', place: 'scout-porch',
    items: Object.freeze([] as string[]),
    routes: Object.freeze(['ridge', 'valley']),
    note: 'Both routes are viable; ridge is exposed to weather fronts, valley is sheltered but slower. Neither route is a morality gate.',
  }),
  Object.freeze({
    id: 'report-to-the-warden', giver: 'npc-edge-rock-warden',
    place: 'edge-rock-approach',
    items: Object.freeze([] as string[]),
    routes: Object.freeze([] as string[]),
  }),
]);

export const CHAPTER2_STAGES = Object.freeze([
  'locked', 'briefing', 'packing', 'beacon', 'route', 'turnin',
  'claim', 'complete',
]);

const ITEM_SOURCES = Object.freeze({
  'travel-ration': 'home stores (Mother)',
  'water-flask': 'home stores (Mother)',
  'beacon-cell': 'perimeter repair stall',
  'lens-cloth': 'workshop',
});

export interface Chapter2State {
  version: number; revision: number; updatedAt: string | null;
  stage: string; briefingChoice: string | null;
  items: Record<string, number>; moralityChoice: string | null;
  moralityDelta: number; beaconRepaired: boolean;
  route: string | null; wardenChoice: string | null;
  met: string[];
  claim: { claimId: string | null; claimed: boolean; creditsAwarded: number };
}
export interface Chapter2Event {
  type: string; choice?: string; item?: string; route?: string;
  element?: string; chapter1Complete?: boolean;
}
export interface Chapter2Result {
  ok: boolean; state: Chapter2State; error: string | null;
  hint: string | null; notice: string;
}

export function emptyChapter2State(): Chapter2State {
  return {
    version: BOOK1_DEPTH_VERSION, revision: 0, updatedAt: null,
    stage: 'locked', briefingChoice: null, items: {},
    moralityChoice: null, moralityDelta: 0, beaconRepaired: false,
    route: null, wardenChoice: null, met: [],
    claim: { claimId: null, claimed: false, creditsAwarded: 0 },
  };
}

const clone = (s: Chapter2State): Chapter2State =>
  JSON.parse(JSON.stringify(s)) as Chapter2State;
const refuse = (state: Chapter2State, error: string, hint: string): Chapter2Result =>
  ({ ok: false, state, error, hint, notice: hint });
const accept = (state: Chapter2State, notice: string, now?: number): Chapter2Result => {
  state.revision += 1;
  state.updatedAt = new Date(now ?? Date.now()).toISOString();
  return { ok: true, state, error: null, hint: null, notice };
};
const meet = (s: Chapter2State, npc: string) => {
  if (!s.met.includes(npc)) s.met.push(npc);
};

/**
 * Chapter 2 machine. Out-of-order events are refused with a hint and
 * no state change; missing items name what is missing and where it
 * is; nothing soft-locks (every refusal leaves a recoverable path).
 */
export function applyChapter2Event(
  input: Chapter2State, event: Chapter2Event, opts: { now?: number } = {},
): Chapter2Result {
  const state = clone(sanitizeChapter2State(input));
  const type = event?.type ?? '';
  if (type === 'kill') {
    return refuse(state, 'no-kill-event',
      'Ajaye never kills; there is no kill event in Book 1.');
  }
  if (type === 'summon-cipher' || type === 'equip-cipher') {
    return refuse(state, 'cipher-not-yet',
      'Cipher is Ajaye-only and appears only after the first tower is stabilised; she is absent from Chapter 2.');
  }
  if (type === 'select-element') {
    const el = String(event.element ?? '').toLowerCase();
    if (el === 'dark') {
      return refuse(state, 'dark-kael-only', 'Dark is Kael-only and never selectable.');
    }
    if (el === 'spirit' || el === 'cipher') {
      return refuse(state, 'element-not-selectable',
        'Only Wind, Water, Earth and Fire are selectable; Spirit is the fifth tower.');
    }
    return refuse(state, 'element-fixed-in-creation',
      'Element is chosen at creation (Wind/Water/Earth/Fire) and does not change in Chapter 2.');
  }
  switch (type) {
    case 'begin-chapter2': {
      if (state.stage !== 'locked') {
        return refuse(state, 'already-begun', 'Chapter 2 has already begun.');
      }
      if (event.chapter1Complete !== true) {
        return refuse(state, 'chapter1-incomplete',
          'Finish Chapter 1 (Before the Fogline) and claim its reward first.');
      }
      state.stage = 'briefing';
      return accept(state, 'Sensei is waiting at the training yard at dawn.', opts.now);
    }
    case 'talk-sensei': {
      if (state.stage !== 'briefing') {
        return refuse(state, 'out-of-order', 'Sensei briefing comes first, at the training yard.');
      }
      if (!['ready', 'nervous'].includes(event.choice ?? '')) {
        return refuse(state, 'choice-required', 'Answer Sensei: ready, or nervous (both are heard).');
      }
      state.briefingChoice = event.choice ?? null;
      meet(state, 'npc-sensei');
      state.stage = 'packing';
      return accept(state, 'Pack for the road: travel ration and water flask from home stores.', opts.now);
    }
    case 'gather': {
      const item = event.item ?? '';
      const packingItems = CHAPTER2_QUESTS[0].items as readonly string[];
      const beaconItems = CHAPTER2_QUESTS[1].items as readonly string[];
      const wanted = state.stage === 'packing' ? packingItems
        : state.stage === 'beacon' ? beaconItems : null;
      if (!wanted) {
        return refuse(state, 'out-of-order', 'Nothing to gather right now; follow the tracker.');
      }
      if (!wanted.includes(item)) {
        return refuse(state, 'wrong-item',
          `You need ${wanted.join(' and ')}; ${item || 'that'} is not part of this quest.`);
      }
      if ((state.items[item] ?? 0) >= 1) {
        return refuse(state, 'already-held', `You already carry the ${item}.`);
      }
      state.items[item] = 1;
      return accept(state, `Packed ${item} from ${ITEM_SOURCES[item as keyof typeof ITEM_SOURCES]}.`, opts.now);
    }
    case 'morality-choice': {
      if (state.stage !== 'packing') {
        return refuse(state, 'out-of-order', 'The spare-ration choice happens while packing.');
      }
      const packingItems = CHAPTER2_QUESTS[0].items as readonly string[];
      const missing = packingItems.filter((i) => !(state.items[i] > 0));
      if (missing.length) {
        return refuse(state, 'missing-items',
          `Still missing ${missing.join(', ')} — ${missing.map((i) => ITEM_SOURCES[i as keyof typeof ITEM_SOURCES]).join('; ')}.`);
      }
      if (!['share-spare', 'keep-spare'].includes(event.choice ?? '')) {
        return refuse(state, 'choice-required',
          'A neighbour asks for your spare ration: share it, or keep it for the road.');
      }
      state.moralityChoice = event.choice ?? null;
      state.moralityDelta = event.choice === 'share-spare' ? 2 : -1;
      meet(state, 'npc-mother');
      state.stage = 'beacon';
      return accept(state, 'The Scout needs the road beacon mended before you leave.', opts.now);
    }
    case 'repair-beacon': {
      if (state.stage !== 'beacon') {
        return refuse(state, 'out-of-order', 'Pack first, then mend the road beacon for the Scout.');
      }
      const beaconItems = CHAPTER2_QUESTS[1].items as readonly string[];
      const missing = beaconItems.filter((i) => !(state.items[i] > 0));
      if (missing.length) {
        return refuse(state, 'missing-items',
          `Beacon still needs ${missing.join(', ')} — ${missing.map((i) => ITEM_SOURCES[i as keyof typeof ITEM_SOURCES]).join('; ')}. Nothing was consumed.`);
      }
      for (const i of beaconItems) delete state.items[i];
      state.beaconRepaired = true;
      meet(state, 'npc-scout');
      state.stage = 'route';
      return accept(state, 'Beacon lit. The Scout lays out two approaches to Edge-Rock.', opts.now);
    }
    case 'choose-route': {
      if (state.stage !== 'route') {
        return refuse(state, 'out-of-order', 'Mend the beacon before choosing the approach.');
      }
      if (!['ridge', 'valley'].includes(event.route ?? '')) {
        return refuse(state, 'route-required',
          'Choose ridge (exposed, faster) or valley (sheltered, slower); both reach Edge-Rock.');
      }
      state.route = event.route ?? null;
      state.stage = 'turnin';
      return accept(state, `The ${state.route} approach it is. Report to the Edge-Rock Warden.`, opts.now);
    }
    case 'talk-warden': {
      if (state.stage !== 'turnin') {
        return refuse(state, 'out-of-order', 'Reach Edge-Rock by your chosen route first.');
      }
      if (!['honest', 'guarded'].includes(event.choice ?? '')) {
        return refuse(state, 'choice-required',
          'The Warden asks what the beacon showed: answer honestly, or stay guarded.');
      }
      state.wardenChoice = event.choice ?? null;
      meet(state, 'npc-edge-rock-warden');
      state.stage = 'claim';
      return accept(state, 'The Warden logs your arrival. Claim the chapter reward.', opts.now);
    }
    case 'claim-reward': {
      if (state.claim.claimed) {
        return refuse(state, 'already-claimed',
          'Chapter 2 reward already claimed; claims are exactly-once.');
      }
      if (state.stage !== 'claim') {
        return refuse(state, 'out-of-order', 'Report to the Warden before claiming.');
      }
      state.claim = {
        claimId: `${CHAPTER2_ID}:claim:v1`, claimed: true,
        creditsAwarded: CHAPTER2_REWARD_CREDITS,
      };
      state.stage = 'complete';
      return accept(state,
        `${CHAPTER2_REWARD_CREDITS} in-game credits (never a paid balance). The first tower is next; Cipher appears only after it is stabilised.`,
        opts.now);
    }
    default:
      return refuse(state, 'unknown-event', `Unknown Chapter 2 event: ${type || '(none)'}.`);
  }
}

/** Next objective line for HUD/tracker; pure, no side effects. */
export function chapter2Tracker(state: Chapter2State): string {
  const s = sanitizeChapter2State(state);
  switch (s.stage) {
    case 'locked': return 'Finish Chapter 1 to unlock the road to Edge-Rock.';
    case 'briefing': return 'Meet Sensei at the training yard.';
    case 'packing': return 'Pack a travel ration and water flask at home.';
    case 'beacon': return 'Mend the road beacon for the Scout (beacon cell + lens cloth).';
    case 'route': return 'Choose the ridge or valley approach with the Scout.';
    case 'turnin': return `Take the ${s.route ?? 'chosen'} approach and report to the Edge-Rock Warden.`;
    case 'claim': return 'Claim the Chapter 2 reward.';
    default: return 'Chapter 2 complete. The first tower is next.';
  }
}

/**
 * Clamp any forged/corrupt save to a reachable canon-safe state:
 * unknown stages reset to locked, claimed-without-turnin is undone,
 * credits never exceed the chapter reward, NPC ids are allowlisted.
 */
export function sanitizeChapter2State(raw: unknown): Chapter2State {
  const base = emptyChapter2State();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const stage = CHAPTER2_STAGES.includes(r.stage as never)
    ? (r.stage as string) : 'locked';
  const items: Record<string, number> = {};
  if (r.items && typeof r.items === 'object') {
    for (const k of Object.keys(ITEM_SOURCES)) {
      const v = (r.items as Record<string, unknown>)[k];
      if (typeof v === 'number' && v > 0) items[k] = Math.min(1, Math.floor(v));
    }
  }
  const npcIds = CHAPTER2_NPCS.map((n) => n.id) as string[];
  const met = Array.isArray(r.met)
    ? [...new Set(r.met.filter((m): m is string => npcIds.includes(m as string)))]
    : [];
  const claimRaw = (r.claim && typeof r.claim === 'object')
    ? r.claim as Record<string, unknown> : {};
  const claimed = claimRaw.claimed === true && stage === 'complete';
  return {
    version: BOOK1_DEPTH_VERSION,
    revision: Number.isFinite(r.revision as number)
      ? Math.max(0, Math.floor(r.revision as number)) : 0,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : null,
    stage: claimed ? 'complete' : stage === 'complete' ? 'claim' : stage,
    briefingChoice: ['ready', 'nervous'].includes(r.briefingChoice as string)
      ? r.briefingChoice as string : null,
    items,
    moralityChoice: ['share-spare', 'keep-spare'].includes(r.moralityChoice as string)
      ? r.moralityChoice as string : null,
    moralityDelta: r.moralityChoice === 'share-spare' ? 2
      : r.moralityChoice === 'keep-spare' ? -1 : 0,
    beaconRepaired: r.beaconRepaired === true
      && ['route', 'turnin', 'claim', 'complete'].includes(stage),
    route: ['ridge', 'valley'].includes(r.route as string)
      ? r.route as string : null,
    wardenChoice: ['honest', 'guarded'].includes(r.wardenChoice as string)
      ? r.wardenChoice as string : null,
    met,
    claim: {
      claimId: claimed ? `${CHAPTER2_ID}:claim:v1` : null,
      claimed,
      creditsAwarded: claimed ? CHAPTER2_REWARD_CREDITS : 0,
    },
  };
}

export function serializeChapter2Save(state: Chapter2State): string {
  return JSON.stringify({
    format: 'five-sleeves-book1-depth', version: BOOK1_DEPTH_VERSION,
    chapter: CHAPTER2_ID, state: sanitizeChapter2State(state),
  });
}

export function parseChapter2Save(text: string): Chapter2State {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed.format !== 'five-sleeves-book1-depth'
      || parsed.chapter !== CHAPTER2_ID) return emptyChapter2State();
    return sanitizeChapter2State(parsed.state);
  } catch {
    return emptyChapter2State();
  }
}

/** Monotonic merge for cross-tab saves: higher revision wins, claim sticks. */
export function mergeChapter2States(a: Chapter2State, b: Chapter2State): Chapter2State {
  const sa = sanitizeChapter2State(a);
  const sb = sanitizeChapter2State(b);
  const winner = sb.revision > sa.revision ? sb : sa;
  const loser = winner === sa ? sb : sa;
  if (loser.claim.claimed && !winner.claim.claimed) {
    return sanitizeChapter2State({
      ...winner, stage: 'complete', claim: loser.claim,
      revision: Math.max(sa.revision, sb.revision),
    });
  }
  return winner;
}

// ---------------------------------------------------------------------
// Character rig + animation descriptors (original, procedural).
// Socket ids match the visual-spec parity set so 2D/3D/Unity/Roblox
// share one vocabulary. No mesh, face or asset id is invented here.
// ---------------------------------------------------------------------

export const RIG_SOCKETS = Object.freeze([
  'shadow-anchor', 'aura', 'back', 'weapon-offhand', 'legs', 'footwear',
  'waist', 'torso-clothing', 'sleeve-left', 'sleeve-right',
  'weapon-main', 'face', 'hair', 'headwear',
].map((id, drawOrder) => Object.freeze({
  id, drawOrder,
  mirror: ['weapon-offhand', 'legs', 'footwear', 'weapon-main'].includes(id),
  canon: id === 'sleeve-left' ? 'ajaye-blue-sleeve-left-forearm-only'
    : id === 'sleeve-right' ? 'plain-clothing-never-sleeve-light'
      : id === 'face' ? 'approved-master-only' : null,
})));

export const RIG_RULES = Object.freeze({
  onePerSocket: true,
  sleeveLightSocket: 'sleeve-left',
  faceSource: 'approved-master-only',
  darkGrantsSocket: false,
  cipherSocket: null,
  headwearFullHidesHair: true,
  weaponHolsterSocket: 'waist',
  weaponGripSocket: 'weapon-main',
});

/** Original procedural clip descriptors; timings, not shipped animation. */
export const ANIMATION_CLIPS = Object.freeze([
  { id: 'idle', durationMs: 2400, loop: true, rootMotion: false, reducedMotionPose: 'idle-pose' },
  { id: 'walk', durationMs: 800, loop: true, rootMotion: false, reducedMotionPose: 'walk-pose' },
  { id: 'run', durationMs: 560, loop: true, rootMotion: false, reducedMotionPose: 'run-pose' },
  { id: 'block', durationMs: 320, loop: false, rootMotion: false, reducedMotionPose: 'block-pose' },
  { id: 'strike', durationMs: 420, loop: false, rootMotion: false, reducedMotionPose: 'strike-pose', nonlethal: true },
  { id: 'yield', durationMs: 900, loop: false, rootMotion: false, reducedMotionPose: 'yield-pose', note: 'Sensei training stops at the yield; no defeat/death clip for Ajaye.' },
  { id: 'hurt', durationMs: 380, loop: false, rootMotion: false, reducedMotionPose: 'hurt-pose', hpFloor: 1 },
  { id: 'repair', durationMs: 1600, loop: true, rootMotion: false, reducedMotionPose: 'repair-pose' },
  { id: 'carry', durationMs: 900, loop: true, rootMotion: false, reducedMotionPose: 'carry-pose' },
  { id: 'celebrate', durationMs: 1200, loop: false, rootMotion: false, reducedMotionPose: 'celebrate-pose' },
].map((c) => Object.freeze(c)));

/**
 * Validate a socket assignment map {socketId: {kind, source}}.
 * Sleeve light only on sleeve-left; Dark/Cipher grant nothing; face
 * must be approved-master; full headwear hides hair.
 */
export function validateRigAssignment(
  assignments: Record<string, { kind?: string; source?: string }>,
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const socketIds = RIG_SOCKETS.map((s) => s.id) as string[];
  for (const [socket, item] of Object.entries(assignments ?? {})) {
    if (!socketIds.includes(socket)) errors.push(`unknown socket: ${socket}`);
    const kind = String(item?.kind ?? '').toLowerCase();
    if (kind === 'sleeve-light' && socket !== 'sleeve-left') {
      errors.push(`sleeve light belongs on sleeve-left (Ajaye left forearm), not ${socket}`);
    }
    if (kind === 'dark' || kind === 'cipher') {
      errors.push(`${kind} grants no rig socket (Dark Kael-only; Cipher hologram only)`);
    }
    if (socket === 'face' && item?.source !== 'approved-master') {
      errors.push('face source must be approved-master artwork, never generated/invented');
    }
  }
  if (assignments?.headwear?.kind === 'headwear-full' && assignments?.hair) {
    errors.push('full headwear hides hair: remove the hair assignment');
  }
  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------
// CC0 asset slots with provenance. Empty/held until a verified CC0
// entry is recorded; this module downloads and ships nothing.
// ---------------------------------------------------------------------

export const ASSET_SLOT_PROVENANCE_FIELDS = Object.freeze([
  'source', 'sourceUrl', 'licence', 'sha256', 'credit',
  'retrievedAt', 'verifiedBy',
]);

export const CC0_ASSET_SLOTS = Object.freeze([
  { id: 'character-body', kind: '3d-model', candidates: ['kenney', 'quaternius'] },
  { id: 'clothing-set', kind: '3d-model', candidates: ['kenney', 'kaykit'] },
  { id: 'hair-set', kind: '3d-model', candidates: ['kenney', 'quaternius'] },
  { id: 'weapon-prop', kind: '3d-model', candidates: ['kenney', 'kaykit'] },
  { id: 'settlement-props', kind: '3d-model', candidates: ['kenney', 'kaykit', 'quaternius'] },
  { id: 'terrain-texture', kind: 'texture', candidates: ['poly-haven', 'ambientcg'] },
  { id: 'sky-hdri', kind: 'hdri', candidates: ['poly-haven'] },
  { id: 'ui-icons', kind: 'icons', candidates: ['kenney'] },
  { id: 'animation-pack', kind: 'animation', candidates: ['quaternius-ual'], note: 'Baked/retargeted only; QAL raw never ships.' },
  { id: 'ambience-sfx', kind: 'audio', candidates: ['kenney'], note: 'CC0 packs only; Sonniss raw never ships.' },
].map((s) => Object.freeze({
  ...s,
  status: 'empty-held',
  allowedLicences: Object.freeze(['CC0-1.0']),
  provenanceRequired: ASSET_SLOT_PROVENANCE_FIELDS,
  download: false,
  rawQalShips: false,
  personalMediaFirst: true,
})));

/**
 * Gate for filling a slot later. Rejects anything that is not a
 * fully-provenanced CC0-1.0 entry; CC-BY belongs in a credits-gated
 * slot, not a CC0 slot. No entry is created by calling this.
 */
export function validateAssetSlotFill(
  slotId: string,
  entry: Record<string, unknown> | null | undefined,
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const slot = CC0_ASSET_SLOTS.find((s) => s.id === slotId);
  if (!slot) return { ok: false, errors: [`unknown asset slot: ${slotId}`] };
  if (!entry || typeof entry !== 'object') {
    return { ok: false, errors: ['provenance entry required; slot stays empty-held'] };
  }
  for (const field of ASSET_SLOT_PROVENANCE_FIELDS) {
    if (!String(entry[field] ?? '').trim()) {
      errors.push(`missing provenance field: ${field}`);
    }
  }
  const licence = String(entry.licence ?? '').trim();
  if (licence !== 'CC0-1.0') {
    errors.push(`licence must be CC0-1.0 for this slot, got: ${licence || '(none)'}`);
  }
  const source = String(entry.source ?? '').toLowerCase();
  for (const banned of ['qal', 'mixamo', 'sonniss']) {
    if (source.includes(banned) && entry.form !== 'baked') {
      errors.push(`${banned} raw never ships; baked/retargeted form with notice only`);
    }
  }
  if (entry.faceSource !== undefined && entry.faceSource !== 'approved-master') {
    errors.push('faces are approved-master only, never generated/invented');
  }
  if (!/^[0-9a-f]{64}$/i.test(String(entry.sha256 ?? ''))) {
    errors.push('sha256 must be a 64-hex hash pin of the exact file');
  }
  if (!/^https:\/\//.test(String(entry.sourceUrl ?? ''))) {
    errors.push('sourceUrl must be an https provenance URL');
  }
  return { ok: errors.length === 0, errors };
}

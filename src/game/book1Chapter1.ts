// Book 1, Chapter 1 — "Before the Fogline" vertical slice (Slice B,
// 2026-12-17). One polished first-session chain built on the existing
// systems (creation, tutorial, quest, NPC dialogue, morality, tiered
// local-first saves) instead of five disconnected descriptors:
//
//   creation -> dawn tutorial with Sensei -> first quest (filter repair
//   for a neighbour) -> NPC turn-in with Mother -> exactly-once save claim
//
// Canon (platinum, locked): Ajaye is 16, pronounced "A-J", blue Sleeve on
// his LEFT forearm until Cipher appears; Cipher is Ajaye-only, non-playable
// and appears only after the first tower, so she does not appear in
// Chapter 1 at all. Dark is Kael-only. New operatives choose one of the
// four elements — Wind (green), Water (blue), Earth (amber-brown), Fire
// (red); Spirit is the fifth tower/element and is not selectable here.
// Morality choices live in the games only. Sensei's training is nonlethal
// (first to 3 clean touches, stop at the yield) and Ajaye never kills:
// there is deliberately no kill event in this machine. Blueprint A: home
// settlement on the r2,300 ring inside the r4,600 disc, towers on r3,700.
//
// Failure is designed, not a soft-lock: out-of-order events are refused
// with a hint and no state change; a repair attempted without the tool or
// parts names what is missing and where it is; storage write failure
// reports session-only and never claims to have saved; the reward claim
// is exactly-once across replays, tabs and imported claim packets, and
// in-game credits never convert to any paid balance.
//
// Pure/DOM-free so the whole chain is testable headlessly. The 2D
// game carries the same spec in public/src/book1-chapter1.js; keep the stage
// ids, event ids and canon constants in sync.

export const CHAPTER1_ID = 'book1-chapter1-before-the-fogline';
export const CHAPTER1_TITLE = 'Before the Fogline';
export const CHAPTER1_STORAGE_KEY = 'sleeves-threejs.book1-chapter1.v1';
export const CHAPTER1_SAVE_FORMAT = 'five-sleeves-book1-chapter1';
export const CHAPTER1_VERSION = 1;
export const CHAPTER1_REWARD_CREDITS = 25;

export const CHAPTER1_ELEMENTS = Object.freeze([
  Object.freeze({ id: 'wind', label: 'Wind', colour: 'green', hex: '#22c55e' }),
  Object.freeze({ id: 'water', label: 'Water', colour: 'blue', hex: '#38bdf8' }),
  Object.freeze({ id: 'earth', label: 'Earth', colour: 'amber-brown', hex: '#d97706' }),
  Object.freeze({ id: 'fire', label: 'Fire', colour: 'red', hex: '#ef4444' }),
]);

export const CHAPTER1_CANON = Object.freeze({
  ajaye: Object.freeze({
    name: 'Ajaye', pronunciation: 'A-J', age: 16,
    sleeveSide: 'left forearm', sleeveColour: 'blue',
    sleeveColourUntil: 'Cipher appears (after the first tower)',
    neverKills: true,
  }),
  cipher: Object.freeze({
    holder: 'Ajaye only', playable: false,
    appears: 'only after the first tower is stabilised',
    inChapter1: false,
  }),
  dark: Object.freeze({ holder: 'Kael only', selectable: false, isDomain: false }),
  spirit: Object.freeze({ fifth: true, selectableInChapter1: false }),
  moralityScope: 'games only (never the authored anime/comic)',
  senseiTraining: Object.freeze({
    nonlethal: true, cleanTouchesToWin: 3, hpFloor: 1, stopAtYield: true,
  }),
  blueprintA: Object.freeze({
    discRadius: 4600, settlementRingRadius: 2300, towerRingRadius: 3700,
  }),
});

/** Blueprint A anchors for the chapter (settlement ring, r2,300). */
export const CHAPTER1_PLACES = Object.freeze([
  Object.freeze({ id: 'home', label: 'Home (Mother)', x: 1626, z: 1626 }),
  Object.freeze({ id: 'training-yard', label: 'Training yard (Sensei)', x: 1812, z: 1416 }),
  Object.freeze({ id: 'scout-porch', label: "Settlement Scout's porch", x: 1416, z: 1812 }),
  Object.freeze({ id: 'perimeter-stall', label: 'Perimeter repair stall', x: 2101, z: 935 }),
  Object.freeze({ id: 'workshop', label: 'Workshop', x: 935, z: 2101 }),
]);

export const CHAPTER1_STAGES = Object.freeze([
  'creation', 'tutorial', 'quest', 'npc', 'claim', 'complete',
] as const);
export type Chapter1Stage = typeof CHAPTER1_STAGES[number];
export type Chapter1ElementId = 'wind' | 'water' | 'earth' | 'fire';

export interface Chapter1Character {
  mode: 'ajaye' | 'operative'; name: string; pronunciation: string | null;
  age: number | null; element: Chapter1ElementId | null;
  sleeveSide: string; sleeveColour: string;
}

export interface Chapter1State {
  version: number; revision: number; updatedAt: string | null;
  stage: Chapter1Stage; character: Chapter1Character | null;
  tutorial: { done: string[]; skipped: boolean; cleanTouches: number; yielded: boolean };
  quest: {
    status: string; tool: string | null; items: Record<string, number>;
    repaired: boolean; moralityChoice: string | null; moralityDelta: number;
  };
  npc: { met: string[]; motherChoice: string | null };
  claim: {
    claimId: string | null; claimed: boolean; creditsAwarded: number;
    importedClaimIds: string[];
  };
}

export interface Chapter1Event {
  type: string; mode?: string; name?: string; element?: string;
  step?: string; item?: string; choice?: string;
}

export interface Chapter1Result {
  ok: boolean; state: Chapter1State; error: string | null;
  hint: string | null; notice: string;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- forged-save boundary
type RawRecord = Record<string, any>;

export const CHAPTER1_TUTORIAL_STEPS = Object.freeze([
  Object.freeze({
    id: 'move', title: 'Move like you mean it',
    line: 'Sensei: "Feet first, Ajaye. The Fogline does not wait for anyone standing still."',
    hint: 'Move / strafe to complete this step.',
  }),
  Object.freeze({
    id: 'block', title: 'Guard, do not flinch',
    line: 'Sensei: "A guard is a promise you keep with your whole arm — left forearm up."',
    hint: 'Block Sensei\'s slow strike.',
  }),
  Object.freeze({
    id: 'strike', title: 'Three clean touches',
    line: 'Sensei: "First to three clean touches. Clean, Ajaye. We stop at the yield — always."',
    hint: 'Land 3 clean touches. Nobody is harmed; this is training.',
  }),
  Object.freeze({
    id: 'yield', title: 'Stop at the yield',
    line: 'Sensei yields, grinning: "Good. Knowing when to stop is the whole lesson."',
    hint: 'Lower your guard and accept the yield.',
  }),
]);

export const CHAPTER1_QUEST = Object.freeze({
  id: 'fogline-filter-repair',
  title: 'Before the Fogline: the Scout\'s filter',
  giver: 'npc-scout',
  giverName: 'Settlement Scout',
  tool: 'repair-kit',
  toolLabel: 'Repair kit',
  needs: Object.freeze([
    Object.freeze({ id: 'repair-wire', label: 'Repair wire', from: 'perimeter-stall' }),
    Object.freeze({ id: 'filter-seal', label: 'Filter seal', from: 'workshop' }),
  ]),
  morality: Object.freeze({
    prompt: 'The Scout asks for your spare seal — another neighbour\'s filter is failing too.',
    choices: Object.freeze([
      Object.freeze({ id: 'share-spare', label: 'Share the spare seal', delta: 2 }),
      Object.freeze({ id: 'keep-spare', label: 'Keep it for your family', delta: -1 }),
    ]),
  }),
});

const ELEMENT_IDS = new Set(CHAPTER1_ELEMENTS.map((e) => e.id));
const STAGE_INDEX = new Map(CHAPTER1_STAGES.map((s, i) => [s, i]));

export function emptyChapter1State(): Chapter1State {
  return {
    version: CHAPTER1_VERSION,
    revision: 0,
    updatedAt: null,
    stage: 'creation',
    character: null,
    tutorial: { done: [], skipped: false, cleanTouches: 0, yielded: false },
    quest: {
      status: 'not-accepted', tool: null,
      items: { 'repair-wire': 0, 'filter-seal': 0, 'spare-seal': 0 },
      repaired: false, moralityChoice: null, moralityDelta: 0,
    },
    npc: { met: [], motherChoice: null },
    claim: { claimId: null, claimed: false, creditsAwarded: 0, importedClaimIds: [] },
  };
}

function clone(state: Chapter1State): Chapter1State {
  return JSON.parse(JSON.stringify(state));
}

function cleanName(value: unknown): string | null {
  const name = String(value || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  return /^[A-Za-z][A-Za-z0-9 '-]*$/.test(name) ? name : null;
}

export function chapter1ClaimId(character: Chapter1Character | null): string | null {
  if (!character) return null;
  const slug = String(character.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${CHAPTER1_ID}:${character.mode}:${slug}`;
}

/**
 * Sanitise any stored/forged state back to a canon-safe, reachable one.
 * Forged Cipher/Dark/Spirit elements, skipped prerequisites, inflated
 * credits and impossible stages are clamped, never honoured.
 */
export function sanitizeChapter1State(rawInput: unknown): Chapter1State {
  const base = emptyChapter1State();
  if (!rawInput || typeof rawInput !== 'object') return base;
  const raw = rawInput as RawRecord;
  const state = clone(base);
  state.revision = Number.isSafeInteger(raw.revision) && raw.revision >= 0
    ? raw.revision : 0;
  state.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : null;

  const c = raw.character;
  if (c && typeof c === 'object' && (c.mode === 'ajaye' || c.mode === 'operative')) {
    if (c.mode === 'ajaye') {
      state.character = {
        mode: 'ajaye', name: 'Ajaye', pronunciation: 'A-J', age: 16,
        element: null, sleeveSide: 'left forearm', sleeveColour: 'blue',
      };
    } else if (ELEMENT_IDS.has(c.element) && cleanName(c.name)) {
      const el = CHAPTER1_ELEMENTS.find((e) => e.id === c.element)!;
      state.character = {
        mode: 'operative', name: cleanName(c.name)!, pronunciation: null,
        age: null, element: el.id as Chapter1ElementId, sleeveSide: 'left forearm',
        sleeveColour: el.colour,
      };
    }
  }

  const tut = raw.tutorial && typeof raw.tutorial === 'object' ? raw.tutorial : {};
  const stepIds = CHAPTER1_TUTORIAL_STEPS.map((s) => s.id);
  state.tutorial.done = stepIds.filter(
    (id, i) => Array.isArray(tut.done) && tut.done.includes(id)
      && stepIds.slice(0, i).every((prev) => (tut.done as string[]).includes(prev)),
  );
  state.tutorial.skipped = tut.skipped === true;
  state.tutorial.cleanTouches = state.tutorial.done.includes('strike')
    ? 3
    : Math.min(2, Math.max(0, Math.trunc(Number(tut.cleanTouches) || 0)));
  state.tutorial.yielded = state.tutorial.done.includes('yield');

  const q = raw.quest && typeof raw.quest === 'object' ? raw.quest : {};
  const items = q.items && typeof q.items === 'object' ? q.items : {};
  for (const id of Object.keys(state.quest.items)) {
    state.quest.items[id] = Math.min(1, Math.max(0, Math.trunc(Number(items[id]) || 0)));
  }
  state.quest.tool = q.tool === CHAPTER1_QUEST.tool ? q.tool : null;
  state.quest.repaired = q.repaired === true;
  const morality = CHAPTER1_QUEST.morality.choices.find((m) => m.id === q.moralityChoice);
  state.quest.moralityChoice = morality ? morality.id : null;
  state.quest.moralityDelta = morality ? morality.delta : 0;
  state.quest.status = state.quest.repaired
    ? (state.quest.moralityChoice ? 'ready-to-report' : 'repaired')
    : q.status === 'accepted' ? 'accepted' : 'not-accepted';

  const npc = raw.npc && typeof raw.npc === 'object' ? raw.npc : {};
  state.npc.met = ['npc-sensei', 'npc-scout', 'npc-mother'].filter(
    (id) => Array.isArray(npc.met) && npc.met.includes(id),
  );
  state.npc.motherChoice = ['honest', 'rushed'].includes(npc.motherChoice)
    ? npc.motherChoice : null;

  const claim = raw.claim && typeof raw.claim === 'object' ? raw.claim : {};
  state.claim.importedClaimIds = Array.isArray(claim.importedClaimIds)
    ? [...new Set((claim.importedClaimIds as unknown[]).filter(
      (id): id is string => typeof id === 'string' && id.startsWith(`${CHAPTER1_ID}:`),
    ))].slice(0, 32)
    : [];
  state.claim.claimId = chapter1ClaimId(state.character);
  const alreadyImported = state.claim.claimId
    && state.claim.importedClaimIds.includes(state.claim.claimId);
  // A bare forged `claimed: true` earns nothing: the claim is honoured
  // only with its prerequisites met, or via the imported-claim ledger.
  state.claim.claimed = Boolean(alreadyImported)
    || (claim.claimed === true && Boolean(state.character)
      && state.quest.repaired && Boolean(state.quest.moralityChoice)
      && Boolean(state.npc.motherChoice));
  state.claim.creditsAwarded = state.claim.claimed ? CHAPTER1_REWARD_CREDITS : 0;

  // Stage is derived from prerequisites, never trusted from storage.
  const tutorialDone = state.tutorial.skipped
    || state.tutorial.done.length === CHAPTER1_TUTORIAL_STEPS.length;
  if (!state.character) state.stage = 'creation';
  else if (!tutorialDone) state.stage = 'tutorial';
  else if (!state.quest.repaired || !state.quest.moralityChoice) state.stage = 'quest';
  else if (!state.npc.motherChoice) state.stage = 'npc';
  else if (!state.claim.claimed) state.stage = 'claim';
  else state.stage = 'complete';
  return state;
}

export function isChapter1Save(value: unknown): boolean {
  const v = value as RawRecord | null;
  return Boolean(v && typeof v === 'object'
    && v.format === CHAPTER1_SAVE_FORMAT
    && v.version === CHAPTER1_VERSION
    && typeof v.checksum === 'string'
    && v.state && typeof v.state === 'object');
}

export function chapter1Progress(state: unknown) {
  const s = sanitizeChapter1State(state);
  const total = 1 + CHAPTER1_TUTORIAL_STEPS.length + 4 + 1 + 1;
  let done = 0;
  if (s.character) done += 1;
  done += s.tutorial.skipped ? CHAPTER1_TUTORIAL_STEPS.length : s.tutorial.done.length;
  if (s.quest.status !== 'not-accepted') done += 1;
  if (s.quest.repaired) done += 1;
  if (s.quest.moralityChoice) done += 1;
  if (s.npc.motherChoice) done += 1;
  if (s.claim.claimed) done += 1;
  // One spare slot keeps creation->claim at 11 beats; clamp for display.
  return { done: Math.min(done, total - 1), total: total - 1, stage: s.stage };
}

function refuse(state: Chapter1State, error: string, hint: string): Chapter1Result {
  return { ok: false, state, error, hint, notice: hint };
}

function accept(state: Chapter1State, notice: string, now: number): Chapter1Result {
  const next = sanitizeChapter1State(state);
  next.revision = (Number.isSafeInteger(state.revision) ? state.revision : 0) + 1;
  next.updatedAt = new Date(now).toISOString();
  return { ok: true, state: next, error: null, hint: null, notice };
}

/**
 * The one entry point for every beat of the chain. Events are intents
 * only; the machine validates stage, tools, items and canon, so a UI (or
 * a forged payload) can never skip creation, wield Cipher/Dark, kill in
 * training, or claim the reward twice.
 */
export function applyChapter1Event(
  rawState: unknown, event: Chapter1Event | null | undefined,
  { now = Date.now() }: { now?: number } = {},
): Chapter1Result {
  const state = sanitizeChapter1State(rawState);
  const type = event && typeof event === 'object' ? event.type : null;
  if (!event || typeof event !== 'object') {
    return refuse(state, 'unknown-event', 'That action is not part of Chapter 1.');
  }

  if (type === 'kill' || type === 'lethal-strike') {
    return refuse(state, 'canon-nonlethal',
      'Training is nonlethal and Ajaye never kills. Land a clean touch and stop at the yield.');
  }

  switch (type) {
    case 'create-character': {
      if (state.character) {
        return refuse(state, 'already-created',
          `${state.character.name} is already created. Reset the chapter to start over.`);
      }
      if (event.mode === 'ajaye') {
        state.character = {
          mode: 'ajaye', name: 'Ajaye', pronunciation: 'A-J', age: 16,
          element: null, sleeveSide: 'left forearm', sleeveColour: 'blue',
        };
        state.npc.met.push('npc-sensei');
        return accept(state,
          'Ajaye (A-J), 16 — blue Sleeve on your left forearm. Dawn training with Sensei awaits.', now);
      }
      if (event.mode === 'operative') {
        if (!ELEMENT_IDS.has(event.element as Chapter1ElementId)) {
          return refuse(state, 'element-not-selectable',
            'Choose Wind (green), Water (blue), Earth (amber-brown) or Fire (red). '
            + 'Dark is Kael-only, Cipher is Ajaye-only, and Spirit is the fifth tower — none are selectable.');
        }
        const name = cleanName(event.name);
        if (!name || name.toLowerCase() === 'ajaye') {
          return refuse(state, 'name-invalid',
            'Give your operative a name (letters, up to 24 characters). Ajaye is the authored hero, not a custom name.');
        }
        const el = CHAPTER1_ELEMENTS.find((e) => e.id === event.element)!;
        state.character = {
          mode: 'operative', name, pronunciation: null, age: null,
          element: el.id as Chapter1ElementId, sleeveSide: 'left forearm', sleeveColour: el.colour,
        };
        state.npc.met.push('npc-sensei');
        return accept(state,
          `${name}, ${el.label} operative — ${el.colour} Sleeve on your left forearm. Dawn training with Sensei awaits.`, now);
      }
      return refuse(state, 'mode-invalid', 'Choose Ajaye (authored) or create your own operative.');
    }

    case 'tutorial-step': {
      if (state.stage !== 'tutorial') {
        return refuse(state, 'wrong-stage',
          state.character ? 'Dawn training is already behind you.' : 'Create your character first.');
      }
      const expected = CHAPTER1_TUTORIAL_STEPS[state.tutorial.done.length];
      if (!expected || event.step !== expected.id) {
        return refuse(state, 'out-of-order',
          `Sensei shakes his head. Next: ${expected ? expected.title : 'finish training'}. ${expected ? expected.hint : ''}`);
      }
      if (expected.id === 'strike') {
        state.tutorial.cleanTouches += 1;
        if (state.tutorial.cleanTouches < CHAPTER1_CANON.senseiTraining.cleanTouchesToWin) {
          return accept(state,
            `Clean touch ${state.tutorial.cleanTouches} of 3. Sensei: "Again — clean, not hard."`, now);
        }
      }
      state.tutorial.done.push(expected.id);
      if (expected.id === 'yield') {
        state.tutorial.yielded = true;
        state.quest.tool = CHAPTER1_QUEST.tool;
        state.quest.items['spare-seal'] = 1;
        return accept(state,
          'Sensei yields. He hands you the repair kit: "Neighbours next. The Scout\'s filter is failing."', now);
      }
      return accept(state, expected.line, now);
    }

    case 'tutorial-skip': {
      if (state.stage !== 'tutorial') {
        return refuse(state, 'wrong-stage', 'There is no tutorial to skip right now.');
      }
      state.tutorial.skipped = true;
      state.quest.tool = CHAPTER1_QUEST.tool;
      state.quest.items['spare-seal'] = 1;
      return accept(state,
        'Skipped dawn training (replay it any time). Sensei still lends you the repair kit.', now);
    }

    case 'accept-quest': {
      if (state.stage !== 'quest' || state.quest.status !== 'not-accepted') {
        return refuse(state, 'wrong-stage',
          state.stage === 'quest'
            ? 'The Scout already trusts you with the filter.'
            : 'Finish creation and dawn training first — the Scout is next.');
      }
      state.quest.status = 'accepted';
      if (!state.npc.met.includes('npc-scout')) state.npc.met.push('npc-scout');
      return accept(state,
        'Settlement Scout: "Filter\'s coughing Fog, and my porch shift starts at noon. '
        + 'Repair wire from the perimeter stall, a seal from the workshop — please."', now);
    }

    case 'gather': {
      if (state.quest.status !== 'accepted' || state.quest.repaired) {
        return refuse(state, 'quest-not-active',
          'Accept the Scout\'s filter job first, then gather parts.');
      }
      const need = CHAPTER1_QUEST.needs.find((n) => n.id === event.item);
      if (!need) return refuse(state, 'unknown-item', 'That is not a part this repair needs.');
      if (state.quest.items[need.id] >= 1) {
        return refuse(state, 'already-carried',
          `You already carry the ${need.label.toLowerCase()} — parts are scarce, one is enough.`);
      }
      state.quest.items[need.id] = 1;
      const place = CHAPTER1_PLACES.find((p) => p.id === need.from)!;
      return accept(state, `${need.label} collected at the ${place.label.toLowerCase()}.`, now);
    }

    case 'repair-filter': {
      if (state.quest.status !== 'accepted' || state.quest.repaired) {
        return refuse(state, 'quest-not-active', 'Accept the Scout\'s filter job before repairing anything.');
      }
      const missing = [];
      if (state.quest.tool !== CHAPTER1_QUEST.tool) missing.push('the repair kit (Sensei lends it after training)');
      for (const need of CHAPTER1_QUEST.needs) {
        if (state.quest.items[need.id] < 1) {
          const place = CHAPTER1_PLACES.find((p) => p.id === need.from)!;
          missing.push(`${need.label.toLowerCase()} (${place.label.toLowerCase()})`);
        }
      }
      if (missing.length) {
        return refuse(state, 'missing-parts',
          `The filter stays open on the porch. Still needed: ${missing.join('; ')}. Nothing is consumed.`);
      }
      state.quest.items['repair-wire'] = 0;
      state.quest.items['filter-seal'] = 0;
      state.quest.repaired = true;
      return accept(state,
        'Wire seated, seal pressed home. The filter hums clean — the Scout can breathe easy on shift.', now);
    }

    case 'morality-choice': {
      if (!state.quest.repaired || state.quest.moralityChoice) {
        return refuse(state, 'wrong-stage',
          state.quest.moralityChoice
            ? 'That choice is made; the road remembers it.'
            : 'Repair the filter first — then the Scout asks about your spare seal.');
      }
      const choice = CHAPTER1_QUEST.morality.choices.find((m) => m.id === event.choice);
      if (!choice) return refuse(state, 'choice-invalid', CHAPTER1_QUEST.morality.prompt);
      if (choice.id === 'share-spare') {
        if (state.quest.items['spare-seal'] < 1) {
          return refuse(state, 'missing-parts', 'You have no spare seal left to share.');
        }
        state.quest.items['spare-seal'] = 0;
      }
      state.quest.moralityChoice = choice.id;
      state.quest.moralityDelta = choice.delta;
      return accept(state, choice.id === 'share-spare'
        ? 'You hand over the spare seal. Light deed — the settlement notices who shares. (Morality lives in the games.)'
        : 'You keep the spare for your family. Understandable — and the settlement notices that too. (Morality lives in the games.)', now);
    }

    case 'talk-mother': {
      if (state.stage !== 'npc') {
        return refuse(state, 'wrong-stage',
          'Mother is home when the job is done — finish the Scout\'s filter first.');
      }
      if (!['honest', 'rushed'].includes(event.choice ?? '')) {
        return refuse(state, 'choice-invalid',
          'Mother: "Well? Tell me properly, or rush it like always?"');
      }
      state.npc.motherChoice = event.choice ?? null;
      if (!state.npc.met.includes('npc-mother')) state.npc.met.push('npc-mother');
      return accept(state, event.choice === 'honest'
        ? 'Mother listens, then slides breakfast across: "Properly told. Eat. The Fogline can wait ten minutes."'
        : 'Mother catches your sleeve: "Rushed. Sit. Eat first — heroes included."', now);
    }

    case 'claim-reward': {
      if (state.claim.claimed) {
        return refuse(state, 'already-claimed',
          'Chapter 1 reward already claimed — exactly once, across replays and devices.');
      }
      if (state.stage !== 'claim') {
        return refuse(state, 'wrong-stage',
          'The reward waits at the end of the chain: creation, training, the repair, then home to Mother.');
      }
      state.claim.claimed = true;
      state.claim.creditsAwarded = CHAPTER1_REWARD_CREDITS;
      if (state.claim.claimId
        && !state.claim.importedClaimIds.includes(state.claim.claimId)) {
        state.claim.importedClaimIds.push(state.claim.claimId);
      }
      return accept(state,
        `Chapter 1 complete — ${CHAPTER1_REWARD_CREDITS} in-game credits claimed (never a paid balance). `
        + 'Edge-Rock and the first tower lie ahead; Cipher appears only after that tower.', now);
    }

    case 'reset': {
      const fresh = emptyChapter1State();
      // The claim ledger survives reset so the reward cannot be farmed.
      fresh.claim.importedClaimIds = state.claim.importedClaimIds;
      fresh.revision = state.revision;
      return accept(fresh, 'Chapter 1 reset. Your claimed-reward ledger is kept.', now);
    }

    default:
      return refuse(state, 'unknown-event', 'That action is not part of Chapter 1.');
  }
}

// --- local-first persistence + claim packet (save claim tier) -----------

function checksum(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function serializeChapter1Save(state: unknown): string {
  const clean = sanitizeChapter1State(state);
  const body = JSON.stringify(clean);
  return JSON.stringify({
    format: CHAPTER1_SAVE_FORMAT, version: CHAPTER1_VERSION,
    revision: clean.revision, updatedAt: clean.updatedAt,
    checksum: checksum(body), state: clean,
  });
}

export function parseChapter1Save(text: unknown): { ok: boolean; error?: string; state?: Chapter1State } {
  try {
    const parsed = (typeof text === 'string' ? JSON.parse(text) : text) as RawRecord;
    if (!isChapter1Save(parsed)) return { ok: false, error: 'not-a-chapter1-save' };
    if (checksum(JSON.stringify(parsed.state)) !== parsed.checksum) {
      return { ok: false, error: 'checksum-mismatch' };
    }
    return { ok: true, state: sanitizeChapter1State(parsed.state) };
  } catch {
    return { ok: false, error: 'unreadable-save' };
  }
}

function defaultStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function loadChapter1State(storage?: StorageLike): { status: string; error?: string; state: Chapter1State } {
  const store = defaultStorage(storage);
  try {
    const raw = store?.getItem(CHAPTER1_STORAGE_KEY);
    if (!raw) return { status: 'empty', state: emptyChapter1State() };
    const parsed = parseChapter1Save(raw);
    return parsed.ok
      ? { status: 'loaded', state: parsed.state! }
      : { status: 'corrupt', error: parsed.error, state: emptyChapter1State() };
  } catch {
    return { status: 'unavailable', state: emptyChapter1State() };
  }
}

/** Verified write: false means session-only, never announced as saved. */
export function saveChapter1State(state: unknown, storage?: StorageLike) {
  const store = defaultStorage(storage);
  const clean = sanitizeChapter1State(state);
  if (!store) return { status: 'write-failed', state: clean };
  try {
    const text = serializeChapter1Save(clean);
    store.setItem(CHAPTER1_STORAGE_KEY, text);
    return store.getItem(CHAPTER1_STORAGE_KEY) === text
      ? { status: 'saved', state: clean }
      : { status: 'write-failed', state: clean };
  } catch {
    return { status: 'write-failed', state: clean };
  }
}

/** Monotonic cross-tab merge: progress and the claim ledger only grow. */
export function mergeChapter1States(a: unknown, b: unknown): Chapter1State {
  const left = sanitizeChapter1State(a);
  const right = sanitizeChapter1State(b);
  const winner = (STAGE_INDEX.get(right.stage) ?? 0) > (STAGE_INDEX.get(left.stage) ?? 0)
    || (right.stage === left.stage && right.revision > left.revision)
    ? right : left;
  const merged = clone(winner);
  merged.revision = Math.max(left.revision, right.revision);
  merged.claim.importedClaimIds = [...new Set([
    ...left.claim.importedClaimIds, ...right.claim.importedClaimIds,
  ])].slice(0, 32);
  if (left.claim.claimed || right.claim.claimed) {
    // A claim in either tab is honoured in both (same claimId only).
    if (merged.claim.claimId
      && (left.claim.claimId === merged.claim.claimId
        || right.claim.claimId === merged.claim.claimId)) {
      merged.claim.claimed = true;
      merged.claim.creditsAwarded = CHAPTER1_REWARD_CREDITS;
    }
  }
  return sanitizeChapter1State(merged);
}

/**
 * Claim packet for the email/host claim tier: export on one device,
 * import on another. Deduplicated by claimId; an older packet never
 * overwrites newer local progress; credits are re-derived, never read
 * from the packet.
 */
export function exportChapter1ClaimPacket(state: unknown): string | null {
  const clean = sanitizeChapter1State(state);
  if (!clean.claim.claimed || !clean.claim.claimId) return null;
  const body = JSON.stringify({
    claimId: clean.claim.claimId, revision: clean.revision,
  });
  return JSON.stringify({
    format: `${CHAPTER1_SAVE_FORMAT}-claim`, version: CHAPTER1_VERSION,
    claimId: clean.claim.claimId, revision: clean.revision,
    checksum: checksum(body),
  });
}

export function importChapter1ClaimPacket(
  rawState: unknown, packetText: string,
  { now = Date.now() }: { now?: number } = {},
): Chapter1Result {
  const state = sanitizeChapter1State(rawState);
  let packet: RawRecord;
  try { packet = JSON.parse(packetText); } catch {
    return refuse(state, 'packet-unreadable', 'That claim packet could not be read. Nothing changed.');
  }
  const body = JSON.stringify({ claimId: packet?.claimId, revision: packet?.revision });
  if (!packet || packet.format !== `${CHAPTER1_SAVE_FORMAT}-claim`
    || packet.version !== CHAPTER1_VERSION
    || typeof packet.claimId !== 'string'
    || !packet.claimId.startsWith(`${CHAPTER1_ID}:`)
    || checksum(body) !== packet.checksum) {
    return refuse(state, 'packet-invalid', 'That claim packet failed verification. Nothing changed.');
  }
  if (state.claim.importedClaimIds.includes(packet.claimId)
    || (state.claim.claimed && state.claim.claimId === packet.claimId)) {
    return refuse(state, 'already-claimed',
      'That Chapter 1 claim was already imported — exactly once.');
  }
  if (state.character && state.claim.claimId !== packet.claimId) {
    return refuse(state, 'claim-mismatch',
      'That packet belongs to a different character. Nothing changed.');
  }
  state.claim.importedClaimIds.push(packet.claimId);
  if (state.claim.claimId === packet.claimId) {
    state.claim.claimed = true;
    state.claim.creditsAwarded = CHAPTER1_REWARD_CREDITS;
  }
  return accept(state,
    'Claim packet imported. The reward is recorded exactly once; local progress was not overwritten.', now);
}

/** One-line tracker for HUD/menu: where am I, what next. */
export function chapter1Tracker(state: unknown) {
  const s = sanitizeChapter1State(state);
  const next = {
    creation: 'Create Ajaye or your operative',
    tutorial: `Dawn training: ${CHAPTER1_TUTORIAL_STEPS[s.tutorial.done.length]?.title || 'finish'}`,
    quest: s.quest.status === 'not-accepted'
      ? 'Talk to the Settlement Scout'
      : !s.quest.repaired ? 'Gather parts and repair the filter'
        : 'Answer the Scout about your spare seal',
    npc: 'Go home and tell Mother',
    claim: 'Claim your Chapter 1 reward',
    complete: 'Chapter 1 complete — Edge-Rock awaits',
  }[s.stage];
  return {
    id: CHAPTER1_ID, title: `Book 1 · Chapter 1 — ${CHAPTER1_TITLE}`,
    stage: s.stage, next, progress: chapter1Progress(s),
  };
}

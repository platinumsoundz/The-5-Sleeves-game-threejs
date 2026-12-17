// First-run onboarding cards: a short, device-aware card deck shown
// once and reopenable any time (HOW TO PLAY), ported from the 3D
// game's onboarding.js with this game's real bindings (tutorial.ts
// briefing + inputManager.ts gamepad map + TouchControls). Pure and
// DOM-free so the flow is testable; the host owns rendering/focus.
//
// Reconciliation: tutorial.ts owns the longer briefing steps and its
// own seen/completed key. These cards are the device-specific layer
// (the same step, worded for keyboard / gamepad / touch) plus a
// progress model — the host must auto-open only one of the two on
// first run, never stack both. Display-only: grants nothing and
// never touches campaign saves or progression.
//
// Canon: Ajaye's blue Sleeve is on his left forearm only; Wind,
// Water, Earth and Fire are the four domains, Dark is a
// Darkness-spirit identity (not a fifth domain), and Cipher is a
// non-playable ally who appears only after the first tower.
export const ONBOARDING_CARDS_KEY = 'sleeves-threejs.onboarding-cards.v1';

export type OnboardingDevice = 'pc' | 'pad' | 'touch';
export const ONBOARDING_DEVICES: readonly OnboardingDevice[] = Object.freeze([
  'pc', 'pad', 'touch',
]);

/**
 * Normalise host device spellings once: inputManager speaks
 * keyboard/gamepad/touch, these cards speak pc/pad/touch.
 */
export function onboardingDevice(device: unknown): OnboardingDevice {
  if (device === 'touch') return 'touch';
  if (device === 'gamepad' || device === 'pad') return 'pad';
  return 'pc';
}

export interface OnboardingCard {
  id: string;
  glyph: string;
  kicker: string;
  title: string;
  body: Record<OnboardingDevice, string>;
}

export const ONBOARDING_CARDS: readonly OnboardingCard[] = Object.freeze([
  {
    id: 'welcome', glyph: '✦', kicker: 'WELCOME',
    title: 'One world, two eras',
    body: {
      pc: 'Choose a path from the title screen: Story Mode as Ajaye — blue Sleeve on his left forearm — Fighting Mode, the Arena Ladder, or build an operative in Character Studio. Nothing here is timed; look around first.',
      pad: 'Choose a path from the title screen: Story Mode as Ajaye — blue Sleeve on his left forearm — Fighting Mode, the Arena Ladder, or build an operative in Character Studio. Nothing here is timed; look around first.',
      touch: 'Choose a path from the title screen: Story Mode as Ajaye — blue Sleeve on his left forearm — Fighting Mode, the Arena Ladder, or build an operative in Character Studio. Nothing here is timed; look around first.',
    },
  },
  {
    id: 'move', glyph: '➤', kicker: 'STEP 1 · MOVE',
    title: 'Move and look',
    body: {
      pc: 'Move with WASD or arrows, Shift to sprint. Space jumps, climbs and mantles — in mid-air it deploys the Rebind Glider. Q / C turn the camera, V changes view.',
      pad: 'Move with the left stick, click it (L3) to toggle sprint on/off — it also stops when you stop. A / Cross jumps and climbs; R3 glides in mid-air. The right stick looks around.',
      touch: 'Move with the on-screen stick. The jump button climbs and mantles, and glides in mid-air. Drag to look around.',
    },
  },
  {
    id: 'strike-cast', glyph: '⚔', kicker: 'STEP 2 · STRIKE & CAST',
    title: 'Strike, then cast',
    body: {
      pc: 'J melee, K cast, L / F blaster, Tab swaps weapon. Keys 1–4 switch domain — Wind, Water, Earth, Fire. Dark is a Darkness-spirit identity, not a fifth domain, and Cipher joins only after the first tower.',
      pad: 'X / Square melee, Y / Triangle cast, RB / R1 blaster. The D-pad covers kick, slam, cover and slide. Wind, Water, Earth and Fire are the four domains; Cipher joins only after the first tower.',
      touch: 'Use the on-screen melee, cast and blaster buttons, and the domain chips to switch between Wind, Water, Earth and Fire. Cipher joins only after the first tower.',
    },
  },
  {
    id: 'guard', glyph: '⛨', kicker: 'STEP 3 · DEFENCE',
    title: 'Guard, dodge, slide',
    body: {
      pc: 'In Fighting Mode hold S or Down to block, A / D to move, W or Space to jump. In Story, Ctrl slides and drops. Bouts with Sensei are first to 3 clean touches and nonlethal — stop at the yield.',
      pad: 'Hold LB / L1 to block. LT / L2 dashes, RT / R2 is your overdrive. Bouts with Sensei are first to 3 clean touches and nonlethal — stop at the yield.',
      touch: 'Hold the on-screen guard button to block and flick the stick to dodge. Bouts with Sensei are first to 3 clean touches and nonlethal — stop at the yield.',
    },
  },
  {
    id: 'find-things', glyph: '☰', kicker: 'FINDING THINGS',
    title: 'Shop, map, skills, photo',
    body: {
      pc: 'B opens the Supply Shop, M the map, T skills, P photo mode, Esc closes panels. E interacts, loots and talks. Settings, Achievements, Daily and Codex live on the menu chips.',
      pad: 'Start pauses, Select / Back opens the map, B / Circle interacts. Settings, Achievements, Daily and Codex live on the menu chips.',
      touch: 'Tap the menu chips for shop, map, skills and photo mode, and the interact button to loot and talk. Settings, Achievements, Daily and Codex live on the menu chips.',
    },
  },
  {
    id: 'journal-codex', glyph: '❖', kicker: 'JOURNAL & CODEX',
    title: 'Field Journal, Codex and Daily',
    body: {
      pc: 'The Codex gathers established canon by category, with search and read/unread tracking. The Field Journal shows your expedition stamps and relief-caravan ledger — display-only titles, no power. The Daily panel holds one seeded challenge, the login plaque and today’s photo prompt; credits never convert to a paid balance.',
      pad: 'The Codex gathers established canon by category, with search and read/unread tracking. The Field Journal shows your expedition stamps and relief-caravan ledger — display-only titles, no power. The Daily panel holds one seeded challenge, the login plaque and today’s photo prompt; credits never convert to a paid balance.',
      touch: 'The Codex gathers established canon by category, with search and read/unread tracking. The Field Journal shows your expedition stamps and relief-caravan ledger — display-only titles, no power. The Daily panel holds one seeded challenge, the login plaque and today’s photo prompt; credits never convert to a paid balance.',
    },
  },
  {
    id: 'mods-saves', glyph: '⚙', kicker: 'MODS & SAVES',
    title: 'Offline mods and your saves',
    body: {
      pc: 'Story saves live on this device first — no account needed. Export a save file from the menu to back them up, and import offline personal mods: account-bound look-and-feel tweaks that only apply offline and can never grant items, credits or power.',
      pad: 'Story saves live on this device first — no account needed. Export a save file from the menu to back them up, and import offline personal mods: account-bound look-and-feel tweaks that only apply offline and can never grant items, credits or power.',
      touch: 'Story saves live on this device first — no account needed. Export a save file from the menu to back them up, and import offline personal mods: account-bound look-and-feel tweaks that only apply offline and can never grant items, credits or power.',
    },
  },
  {
    id: 'skip-replay', glyph: '↺', kicker: 'NO PRESSURE',
    title: 'Skip now, replay later',
    body: {
      pc: 'Skip is always on screen during onboarding, and HOW TO PLAY on the title screen replays these cards any time without touching campaign progress or equipment.',
      pad: 'Skip is always on screen during onboarding, and HOW TO PLAY on the title screen replays these cards any time without touching campaign progress or equipment.',
      touch: 'Skip is always on screen during onboarding, and HOW TO PLAY on the title screen replays these cards any time without touching campaign progress or equipment.',
    },
  },
].map((card) => Object.freeze({ ...card, body: Object.freeze(card.body) })));

export interface OnboardingCardView {
  id: string;
  glyph: string;
  kicker: string;
  title: string;
  body: string;
  device: OnboardingDevice;
  index: number;
  total: number;
  first: boolean;
  last: boolean;
  progressLabel: string;
  progress: OnboardingProgress;
}

export interface OnboardingProgress {
  index: number;
  total: number;
  /** Cards before the current one, or all when completed. */
  done: number;
  percent: number;
  label: string;
  pips: { id: string; state: 'done' | 'current' | 'todo' }[];
}

/** Progress model for the deck (donor tutorialProgressModel shape). */
export function onboardingProgressModel(input: {
  index?: number;
  total?: number;
  completed?: boolean;
} = {}): OnboardingProgress {
  const total = typeof input.total === 'number' && Number.isFinite(input.total)
    && input.total > 0
    ? Math.min(ONBOARDING_CARDS.length, Math.floor(input.total))
    : ONBOARDING_CARDS.length;
  const index = Math.max(0, Math.min(
    total - 1,
    Math.floor(Number(input.index) || 0),
  ));
  const completed = input.completed === true;
  const done = completed ? total : index;
  return {
    index,
    total,
    done,
    percent: Math.round((done / total) * 100),
    label: completed
      ? 'ONBOARDING COMPLETE'
      : `CARD ${index + 1} OF ${total} · ${ONBOARDING_CARDS[index].kicker}`,
    pips: ONBOARDING_CARDS.slice(0, total).map((card, i) => ({
      id: card.id,
      state: completed || i < index ? 'done' : i === index ? 'current' : 'todo',
    })),
  };
}

export function onboardingCardView(
  index: number,
  device: unknown = 'pc',
): OnboardingCardView {
  const cleanDevice = onboardingDevice(device);
  const clamped = Math.max(0, Math.min(
    ONBOARDING_CARDS.length - 1,
    Math.floor(Number(index) || 0),
  ));
  const card = ONBOARDING_CARDS[clamped];
  return {
    id: card.id,
    glyph: card.glyph,
    kicker: card.kicker,
    title: card.title,
    body: card.body[cleanDevice] ?? card.body.pc,
    device: cleanDevice,
    index: clamped,
    total: ONBOARDING_CARDS.length,
    first: clamped === 0,
    last: clamped === ONBOARDING_CARDS.length - 1,
    progressLabel: `Card ${clamped + 1} of ${ONBOARDING_CARDS.length}`,
    progress: onboardingProgressModel({ index: clamped }),
  };
}

// ---- Persisted seen/completed state ----------------------------------

export interface OnboardingCardsState {
  version: 1;
  seen: boolean;
  completed: boolean;
  device: OnboardingDevice | null;
  /** Furthest card index reached, for resume copy. */
  furthestIndex: number;
}

export function emptyOnboardingCardsState(): OnboardingCardsState {
  return {
    version: 1, seen: false, completed: false, device: null, furthestIndex: 0,
  };
}

export function sanitizeOnboardingCardsState(raw: unknown): OnboardingCardsState {
  const state = emptyOnboardingCardsState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  const input = raw as Record<string, unknown>;
  state.seen = input.seen === true;
  state.completed = input.completed === true;
  if (state.completed) state.seen = true;
  state.device = typeof input.device === 'string'
    && (ONBOARDING_DEVICES as readonly string[]).includes(input.device)
    ? input.device as OnboardingDevice
    : null;
  state.furthestIndex = typeof input.furthestIndex === 'number'
    && Number.isFinite(input.furthestIndex)
    ? Math.max(0, Math.min(
      ONBOARDING_CARDS.length - 1,
      Math.floor(input.furthestIndex),
    ))
    : 0;
  if (state.completed) state.furthestIndex = ONBOARDING_CARDS.length - 1;
  return state;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function resolveStorage(
  storage: StorageLike | null | undefined,
): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadOnboardingCardsState(
  storage?: StorageLike | null,
): OnboardingCardsState {
  try {
    const store = resolveStorage(storage);
    return sanitizeOnboardingCardsState(
      JSON.parse(store?.getItem(ONBOARDING_CARDS_KEY) ?? 'null'),
    );
  } catch {
    return emptyOnboardingCardsState();
  }
}

export function saveOnboardingCardsState(
  state: OnboardingCardsState,
  storage?: StorageLike | null,
): boolean {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    const text = JSON.stringify(sanitizeOnboardingCardsState(state));
    store.setItem(ONBOARDING_CARDS_KEY, text);
    return store.getItem(ONBOARDING_CARDS_KEY) === text;
  } catch {
    return false; // quota/private mode: onboarding just shows again
  }
}

/** Seen/completed/furthest are monotonic: union merge, so a stale
 *  tab skipping the deck never un-completes it elsewhere. */
export function mergeOnboardingCardsStates(
  a: OnboardingCardsState, b: OnboardingCardsState,
): OnboardingCardsState {
  const left = sanitizeOnboardingCardsState(a);
  const right = sanitizeOnboardingCardsState(b);
  return sanitizeOnboardingCardsState({
    version: 1,
    seen: left.seen || right.seen,
    completed: left.completed || right.completed,
    device: right.device ?? left.device,
    furthestIndex: Math.max(left.furthestIndex, right.furthestIndex),
  });
}

export function commitOnboardingCardsChange({ base, next, storage }: {
  base: OnboardingCardsState;
  next: OnboardingCardsState;
  storage?: StorageLike | null;
}): { status: 'saved' | 'write-failed'; state: OnboardingCardsState } {
  const stored = loadOnboardingCardsState(storage);
  const final = JSON.stringify(stored) === JSON.stringify(sanitizeOnboardingCardsState(base))
    ? sanitizeOnboardingCardsState(next)
    : mergeOnboardingCardsStates(stored, next);
  return saveOnboardingCardsState(final, storage)
    ? { status: 'saved', state: final }
    : { status: 'write-failed', state: final };
}

/**
 * Auto-open only for a genuinely first run: never seen, and the
 * player is sitting on the title screen (not mid-game or in a
 * panel). The host must also not auto-open tutorial.ts in the same
 * first run — one deck, not two.
 */
export function shouldAutoOpenOnboardingCards(
  state: unknown,
  screen: string,
): boolean {
  return sanitizeOnboardingCardsState(state).seen !== true && screen === 'title';
}

// ---- Card-deck state machine ------------------------------------------

export interface OnboardingDeck {
  readonly open: boolean;
  readonly index: number;
  readonly device: OnboardingDevice;
  readonly total: number;
  readonly state: OnboardingCardsState;
  card: () => OnboardingCardView;
  /** (Re)open at the first card, optionally for a new device. */
  show: (device?: unknown) => OnboardingCardView;
  /** Advance; on the last card this finishes the deck. */
  next: () => OnboardingCardView | OnboardingCardsState | null;
  back: () => OnboardingCardView | null;
  /** End early; marks seen so the deck never auto-opens again. */
  skip: () => OnboardingCardsState | null;
  finish: () => OnboardingCardsState | null;
  setDevice: (device: unknown) => OnboardingCardView | null;
}

export function createOnboardingDeck(options: {
  device?: unknown;
  state?: unknown;
} = {}): OnboardingDeck {
  let index = 0;
  let open = false;
  let device = onboardingDevice(options.device ?? 'pc');
  let persisted = sanitizeOnboardingCardsState(options.state);
  const snapshot = (): OnboardingCardsState => ({ ...persisted });
  const deck: OnboardingDeck = {
    get open() { return open; },
    get index() { return index; },
    get device() { return device; },
    get total() { return ONBOARDING_CARDS.length; },
    get state() { return snapshot(); },
    card() { return onboardingCardView(index, device); },
    show(nextDevice) {
      if (nextDevice !== undefined) device = onboardingDevice(nextDevice);
      index = 0;
      open = true;
      return deck.card();
    },
    next() {
      if (!open) return null;
      if (index >= ONBOARDING_CARDS.length - 1) return deck.finish();
      index += 1;
      persisted = {
        ...persisted,
        furthestIndex: Math.max(persisted.furthestIndex, index),
      };
      return deck.card();
    },
    back() {
      if (!open) return null;
      index = Math.max(0, index - 1);
      return deck.card();
    },
    skip() {
      if (!open) return null;
      open = false;
      persisted = { ...persisted, seen: true, device };
      return snapshot();
    },
    finish() {
      if (!open) return null;
      open = false;
      persisted = {
        ...persisted,
        seen: true,
        completed: true,
        device,
        furthestIndex: ONBOARDING_CARDS.length - 1,
      };
      return snapshot();
    },
    setDevice(nextDevice) {
      device = onboardingDevice(nextDevice);
      return open ? deck.card() : null;
    },
  };
  return deck;
}

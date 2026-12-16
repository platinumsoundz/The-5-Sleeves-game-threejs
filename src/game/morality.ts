// Morality slice — identical contract in The-5-Sleeves-game-threejs (this file) and
// The-5-Sleeves-3D (src/morality.js). Keep constants, ids,
// deltas, bands, prices, consent, temptation, endings and UI rows in exact
// parity; the morality tests in both trees pin the same values.
//
// Canon (platinum 2026-12-15): four selectable elements only — Wind, Water,
// Earth, Fire. Dark is reserved for Kael only and Cipher for Ajaye only;
// both are spirits turned artificial intelligence, exclusively bonded to
// their holder. Neither is a selectable element, identity, faction or
// class for any player/operative, and no morality path ever grants either
// bond. The Cipher scanner is Ajaye-granted only (see scanner grant below);
// a player/operative Cipher bond does not exist and legacy bond flags are
// stripped on sanitize. Morality is what the player *does* (light/dark
// deeds and choices), never which spirit they hold.
//
// Persistence (Slice B): the morality section of the unified versioned
// store (unifiedStore.ts), migrating once from the legacy
// 'five-sleeves.morality.v1' key. Saves merge with the stored state, so
// an older in-memory copy can never erase newer deeds.


export type ElementId = 'wind' | 'water' | 'earth' | 'fire';
export type SpiritAiId = 'dark' | 'cipher';
export type MoralityBandId = 'radiant' | 'trusted' | 'neutral' | 'feared' | 'dreaded';
export type ConsentStatus = 'granted' | 'denied' | 'withdrawn' | 'unasked';
export interface MoralityLogEntry {
  instanceId: string; actionId: string | null; choiceId: string | null;
  optionId: string | null; delta: number; at: number;
}
export interface MoralityArchived {
  score: number; lightDeeds: number; darkDeeds: number; deeds: number;
  kaelAccepted: number; kaelRefused: number;
  finalKael: 'accepted' | 'refused' | null;
}
export interface MoralityState {
  version: number; score: number; log: MoralityLogEntry[];
  seenInstanceIds: string[]; archived: MoralityArchived;
  choices: Record<string, { choiceId: string; optionId: string }>;
  spiritConsent: Record<string, { status: string; holderId: string | null; purpose: string | null; at: number }>;
  kaelTemptation: { offeredBeats: string[]; accepted: number; refused: number; lastBeatId: string | null };
  endingId: string | null;
}
export interface AjayeScannerGrant {
  kind: 'ajaye-scanner-grant'; grantedBy: 'ajaye'; grantedToId: string;
  storyBeat: string; at: number; cipherBond: false;
}
import { readUnifiedSection, writeUnifiedSection } from './unifiedStore';

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?: (key: string) => void;
} | null | undefined;

/** Legacy key, migrated into the unified store on first load. */
export const MORALITY_STORAGE_KEY = 'five-sleeves.morality.v1';
export const MORALITY_VERSION = 1;
export const MORALITY_MIN = -100;
export const MORALITY_MAX = 100;
export const MORALITY_LOG_LIMIT = 200;
// Exactly-once ledger: the log is display/history-capped at 200, so deed
// instance ids are retained separately (far longer) or a replayed deed
// would double-count once it fell out of the log. Pruned deeds fold into
// `archived` totals so score/counts/ending inputs survive pruning too.
export const MORALITY_SEEN_LIMIT = 1000;

export const SELECTABLE_ELEMENTS = Object.freeze(['wind', 'water', 'earth', 'fire']);
export const SPIRIT_AI_HOLDERS: Readonly<Record<SpiritAiId, Readonly<{ spiritId: SpiritAiId; holderId: string; holderName: string; selectable: false }>>> = Object.freeze({
  dark: Object.freeze({ spiritId: 'dark', holderId: 'kael', holderName: 'Kael', selectable: false }),
  cipher: Object.freeze({ spiritId: 'cipher', holderId: 'ajaye', holderName: 'Ajaye', selectable: false })
});
export const ELEMENT_SPIRITS = Object.freeze(['wind', 'water', 'earth', 'fire']);

export function isSelectableElement(value: unknown): value is ElementId {
  return (SELECTABLE_ELEMENTS as readonly string[]).includes(value as string);
}
// Platinum decisions 2026-12-16: element colours + module canon, exact
// parity with 2D server/morality.js + Playfield morality.js. Elements are
// stored in swappable modules; each selected Sleeve carries a piece of
// Cipher's spirit (incl. Korb/cast). Dark (black/red) stays Kael-only,
// Cipher (white/purple, blue holographs, green hacker text) Ajaye-only;
// Ajaye's Sleeve is blue until Cipher appears. Neither reserved identity
// is a selectable element or a module a player can hold.
export const ELEMENT_MODULE_TOKENS = Object.freeze({
  wind: Object.freeze({ colour: '#22c55e', colourName: 'green', glyph: '◆' }),
  water: Object.freeze({ colour: '#2563eb', colourName: 'blue', glyph: '◆' }),
  earth: Object.freeze({ colour: '#b45309', colourName: 'amber/brown', glyph: '◆' }),
  fire: Object.freeze({ colour: '#dc2626', colourName: 'red', glyph: '◆' }),
  dark: Object.freeze({ colour: '#0a0a0a', accent: '#dc2626', colourName: 'black/red', holder: 'kael', selectable: false }),
  cipher: Object.freeze({ colour: '#f8f7ff', accent: '#8b5cf6', holograph: '#38bdf8', hackerText: '#22ff88', colourName: 'white/purple', holder: 'ajaye', selectable: false }),
  ajayeSleevePreCipher: Object.freeze({ colour: '#2563eb', colourName: 'blue' }),
});

export function elementModuleDescriptor(element: unknown) {
  const raw = typeof element === 'string' ? element.toLowerCase() : '';
  const el = isSelectableElement(raw) ? raw : null;
  const token = el ? ELEMENT_MODULE_TOKENS[el] : null;
  return Object.freeze({
    element: el, storedInModule: true, swappable: true,
    cipherPieceInSleeve: true,
    colour: token?.colour ?? null, colourName: token?.colourName ?? null,
    label: el && token
      ? `◆ ${el[0].toUpperCase() + el.slice(1)} module (${token.colourName}) — a piece of Cipher’s spirit lives in your Sleeve; swap modules to change element`
      : '◆ Choose a Wind, Water, Earth or Fire module — a piece of Cipher’s spirit lives in the selected Sleeve',
    darkHolder: 'kael', cipherHolder: 'ajaye',
    selectable: [...SELECTABLE_ELEMENTS],
    creditsMoved: 0, paidBalance: false, willTrade: true,
  });
}

/**
 * Resolve one element-module swap (pure; caller persists on `changed`).
 * Fail-closed: 'dark'/'cipher'/forged requests change nothing and grant
 * nothing; re-selecting the held module is an idempotent no-op, so a
 * replayed key/button event never re-saves or re-announces. A swap moves
 * no credits (never a paid balance), grants no power beyond the module's
 * own signature, and never closes trade — no soft-lock.
 */
export function resolveElementModuleSwap(current: unknown, requested: unknown) {
  const held = isSelectableElement(current) ? current : null;
  const raw = typeof requested === 'string' ? requested.toLowerCase() : '';
  if (!isSelectableElement(raw)) {
    return Object.freeze({
      ok: false, changed: false, element: held,
      reason: raw === 'dark' ? 'dark-kael-only'
        : raw === 'cipher' ? 'cipher-ajaye-only' : 'unknown-element',
      notice: raw === 'dark'
        ? 'Dark (black/red) is Kael’s spirit-AI only — never a selectable module.'
        : raw === 'cipher'
          ? 'Cipher (white/purple) is Ajaye’s spirit-AI only — never a selectable module.'
          : 'Choose a Wind, Water, Earth or Fire module.',
      descriptor: elementModuleDescriptor(held),
      creditsMoved: 0, paidBalance: false, willTrade: true, grantsPower: false,
    });
  }
  if (raw === held) {
    return Object.freeze({
      ok: true, changed: false, element: held, reason: 'already-held',
      notice: null, descriptor: elementModuleDescriptor(held),
      creditsMoved: 0, paidBalance: false, willTrade: true, grantsPower: false,
    });
  }
  const descriptor = elementModuleDescriptor(raw);
  return Object.freeze({
    ok: true, changed: true, element: raw, reason: null,
    notice: `◆ Element module swapped: ${raw[0].toUpperCase() + raw.slice(1)} (${descriptor.colourName}) — a piece of Cipher’s spirit lives in your Sleeve.`,
    descriptor,
    creditsMoved: 0, paidBalance: false, willTrade: true, grantsPower: false,
  });
}

export function spiritAiHolder(spiritId: string) {
  return (SPIRIT_AI_HOLDERS as Record<string, typeof SPIRIT_AI_HOLDERS.dark>)[spiritId] || null;
}

// --- Deeds -----------------------------------------------------------------
// delta > 0 is a light deed, delta < 0 a dark deed. Instance ids make each
// recorded deed idempotent (a replayed event never double-counts).
export const MORALITY_ACTIONS = Object.freeze([
  { id: 'help-stranger', label: 'Help a stranger', delta: 6 },
  { id: 'spare-defeated', label: 'Spare the defeated', delta: 8 },
  { id: 'donate-supplies', label: 'Donate supplies', delta: 5 },
  { id: 'gift-given', label: 'Give a gift', delta: 3 },
  { id: 'gift-received', label: 'Receive a gift', delta: 1 },
  { id: 'keep-promise', label: 'Keep a costly promise', delta: 7 },
  { id: 'protect-settlement', label: 'Protect a settlement', delta: 10 },
  { id: 'free-captive', label: 'Free a captive', delta: 9 },
  { id: 'tell-truth-costly', label: 'Tell a costly truth', delta: 6 },
  { id: 'heal-rival', label: 'Heal a rival', delta: 8 },
  { id: 'steal-supplies', label: 'Steal supplies', delta: -6 },
  { id: 'threaten-npc', label: 'Threaten an NPC', delta: -7 },
  { id: 'break-promise', label: 'Break a promise', delta: -8 },
  { id: 'extort-traveller', label: 'Extort a traveller', delta: -9 },
  { id: 'abandon-wounded', label: 'Abandon the wounded', delta: -8 },
  { id: 'sell-out-ally', label: 'Sell out an ally', delta: -12 },
  { id: 'coerce-spirit', label: 'Coerce a spirit', delta: -12 },
  { id: 'accept-kael-bargain', label: "Accept Kael's bargain", delta: -15 },
  { id: 'refuse-kael-bargain', label: "Refuse Kael's bargain", delta: 7 }
].map(row => Object.freeze({ ...row, alignment: row.delta > 0 ? 'light' : 'dark' })));

const ACTION_BY_ID = new Map<string, (typeof MORALITY_ACTIONS)[number]>(MORALITY_ACTIONS.map(row => [row.id, row]));
export function moralityAction(id: string) { return ACTION_BY_ID.get(id) || null; }

// --- Choices ---------------------------------------------------------------
// Each choice resolves once per instance; options carry their own delta and
// consequence copy. Neutral options are real options, not a missing answer.
export const MORALITY_CHOICES = Object.freeze([
  {
    id: 'roadside-cache', title: 'The roadside cache',
    prompt: 'A supply cache sits unguarded. Its owner is nowhere in sight.',
    options: [
      { id: 'share', label: 'Leave it and mark it for its owner', delta: 6, consequence: 'Word travels: the road remembers honesty.' },
      { id: 'take-needed', label: 'Take only what you need', delta: 0, consequence: 'Nobody praises or condemns it.' },
      { id: 'empty-it', label: 'Empty the whole cache', delta: -8, consequence: 'Word travels: the road remembers that too.' }
    ]
  },
  {
    id: 'defeated-raider', title: 'The defeated raider',
    prompt: 'The raider is down and disarmed. Their pack is within reach.',
    options: [
      { id: 'spare', label: 'Spare them and send them home', delta: 8, consequence: 'A life owed is a debt the road collects kindly.' },
      { id: 'release', label: 'Release them without a word', delta: 2, consequence: 'No debt, no grudge.' },
      { id: 'rob', label: 'Rob them while they are down', delta: -9, consequence: 'Fear of you spreads faster than you do.' }
    ]
  },
  {
    id: 'settlement-tithe', title: 'The settlement tithe',
    prompt: 'The settlement asks for supplies before the hard season.',
    options: [
      { id: 'give-freely', label: 'Give freely', delta: 7, consequence: 'The settlement opens its stores to you in return.' },
      { id: 'trade-fair', label: 'Trade at a fair price', delta: 0, consequence: 'Fair dealing, fairly remembered.' },
      { id: 'demand-payment', label: 'Demand payment first', delta: -7, consequence: 'They pay. They also remember.' }
    ]
  },
  {
    id: 'spirit-plea', title: "The spirit's plea",
    prompt: 'A Sleeve spirit asks not to be pushed further today. It is an agent, not a button.',
    options: [
      { id: 'honour-consent', label: 'Honour the refusal and rest', delta: 6, consequence: 'Consent honoured is trust earned.' },
      { id: 'ask-once', label: 'Ask once, accept the answer', delta: 2, consequence: 'The spirit notes that you listened.' },
      { id: 'force-it', label: 'Force the Sleeve anyway', delta: -12, consequence: 'The spirit withdraws its consent.' }
    ]
  },
  {
    id: 'kael-offer', title: "Kael's offer",
    prompt: 'Kael offers a shortcut — supplies, passage, silence — at a price he does not name. Dark stays his; the debt would be yours.',
    options: [
      { id: 'refuse', label: 'Refuse Kael', delta: 7, consequence: 'Kael smiles like a door closing slowly.' },
      { id: 'walk-away', label: 'Walk away without answering', delta: 0, consequence: 'The offer stays open. Kael is patient.' },
      { id: 'accept', label: "Accept Kael's bargain", delta: -15, consequence: 'The shortcut is real. So is the debt.' }
    ]
  }
].map(choice => Object.freeze({
  ...choice,
  options: Object.freeze(choice.options.map(option => Object.freeze({ ...option })))
})));

const CHOICE_BY_ID = new Map<string, (typeof MORALITY_CHOICES)[number]>(MORALITY_CHOICES.map(row => [row.id, row]));
export function moralityChoice(id: string) { return CHOICE_BY_ID.get(id) || null; }


// --- Anime beats ------------------------------------------------------------
// Playable anime-style story beats for every morality choice: staged panels
// (shot + speaker + line) that play before the choice, tied to a quest
// anchor. Identical in both trees; the panel UI renders panels in order,
// then the choice options. Kael speaks as Dark's holder (never offering
// Dark itself); Cipher is Ajaye's alone and never addresses the operative.
export const MORALITY_BEATS = Object.freeze([
  {
    id: 'beat-roadside-cache', choiceId: 'roadside-cache',
    title: 'Episode beat — The Cache on the Road', questAnchor: 'stabilise-the-road',
    setting: 'Golden mist, a supply cache, nobody watching. That is the test.',
    panels: [
      { shot: 'wide', speaker: 'Narrator', line: 'The road is empty. The cache is full. Nobody would know.' },
      { shot: 'close-up', speaker: 'Ajaye', line: 'Somebody packed this for a reason. Somebody is coming back for it.' },
      { shot: 'over-shoulder', speaker: 'Sensei', line: 'Character is what the road cannot see, Ajaye.' }
    ]
  },
  {
    id: 'beat-defeated-raider', choiceId: 'defeated-raider',
    title: 'Episode beat — Down, Not Out', questAnchor: 'quiet-the-stalker',
    setting: 'Dust settles. The raider breathes. The fight is already won.',
    panels: [
      { shot: 'two-shot', speaker: 'Raider', line: 'Go on then. Everyone takes something.' },
      { shot: 'close-up', speaker: 'Ajaye', line: 'I am not everyone. And this was never about your pack.' },
      { shot: 'wide', speaker: 'Narrator', line: 'Mercy and cruelty both travel faster than feet.' }
    ]
  },
  {
    id: 'beat-settlement-tithe', choiceId: 'settlement-tithe',
    title: 'Episode beat — Before the Hard Season', questAnchor: 'return-to-haven',
    setting: 'Settlement lamps, counted stores, a queue that pretends not to hope.',
    panels: [
      { shot: 'wide', speaker: 'Settlement Elder', line: 'We would not ask if the season gave us a choice.' },
      { shot: 'close-up', speaker: 'Ajaye', line: 'Then let me answer like the season is watching.' },
      { shot: 'two-shot', speaker: 'Narrator', line: 'Prices remember. So do people.' }
    ]
  },
  {
    id: 'beat-spirit-plea', choiceId: 'spirit-plea',
    title: "Episode beat — The Spirit Says No", questAnchor: 'first-link',
    setting: 'The Sleeve dims. Not broken — unwilling. There is a difference.',
    panels: [
      { shot: 'close-up', speaker: 'Element Spirit', line: 'Not today. I am an agent, not a button.' },
      { shot: 'over-shoulder', speaker: 'Ajaye', line: 'Cipher taught me that much. Consent first — always.' },
      { shot: 'wide', speaker: 'Narrator', line: 'Power has cost: energy, fatigue, and a spirit who can refuse.' }
    ]
  },
  {
    id: 'beat-kael-offer', choiceId: 'kael-offer',
    title: "Episode beat — Kael's Shortcut", questAnchor: 'break-the-gatekeeper',
    setting: 'Black high collar, restrained red seams. Kael smiles like a door.',
    panels: [
      { shot: 'wide', speaker: 'Kael', line: 'I can make this road shorter. Dark stays mine — the debt would be yours.' },
      { shot: 'close-up', speaker: 'Ajaye', line: 'You never offer anything for free, Kael.' },
      { shot: 'two-shot', speaker: 'Kael', line: 'Correct. Choose anyway.' }
    ]
  }
].map(beat => Object.freeze({
  ...beat,
  panels: Object.freeze(beat.panels.map(panel => Object.freeze({ ...panel })))
})));

export function moralityBeat(id: string) {
  return MORALITY_BEATS.find(beat => beat.id === id) || null;
}

/** Next unresolved anime beat + its choice, or null when all are played. */
export function nextMoralityBeat(state: unknown) {
  const current = sanitizeMoralityState(state);
  const beat = MORALITY_BEATS.find(row =>
    !current.log.some(entry => entry.choiceId === row.choiceId)
    && !Object.values(current.choices).some(choice => choice.choiceId === row.choiceId));
  if (!beat) return null;
  return Object.freeze({ beat, choice: moralityChoice(beat.choiceId) });
}

/** Play a beat: record its choice exactly once (instance = choice id). */
export function resolveMoralityBeat(state: unknown, beatId: string, optionId: string, { at = 0 }: { at?: number } = {}) {
  const beat = moralityBeat(beatId);
  const current = sanitizeMoralityState(state);
  if (!beat) {
    return { ok: false, reason: 'unknown-beat', state: current, delta: 0, band: moralityBand(current.score), beat: null };
  }
  const result = applyMoralityChoice(current, beat.choiceId, optionId, {
    instanceId: `choice:${beat.choiceId}`, at
  });
  return { ...result, beat };
}

// --- Bands, NPC prices ------------------------------------------------------
export const MORALITY_BANDS = Object.freeze([
  { id: 'radiant', label: 'Radiant', min: 60, blackMarketBuy: 1.15, blackMarketSell: 0.85, npcLine: 'NPCs trust you on sight.' },
  { id: 'trusted', label: 'Trusted', min: 25, blackMarketBuy: 1.07, blackMarketSell: 0.92, npcLine: 'NPCs give you the benefit of the doubt.' },
  { id: 'neutral', label: 'Neutral', min: -24, blackMarketBuy: 1, blackMarketSell: 1, npcLine: 'NPCs judge you by the deal in front of them.' },
  { id: 'feared', label: 'Feared', min: -59, blackMarketBuy: 0.92, blackMarketSell: 1.07, npcLine: 'Settlement NPCs charge for the risk of you.' },
  { id: 'dreaded', label: 'Dreaded', min: -100, blackMarketBuy: 0.85, blackMarketSell: 1.15, npcLine: 'Settlements price you as a threat; fences welcome you.' }
].map(row => Object.freeze({ ...row })));

export function moralityBand(score: number) {
  const value = clampScore(score);
  return MORALITY_BANDS.find(band => value >= band.min) || MORALITY_BANDS[MORALITY_BANDS.length - 1];
}

// Settlement reputation multiplier: EXACTLY the 2D server formula
// (The-5-Sleeves-2D server/morality.js priceModifier/sellModifier),
// verified 2026-12-15. Continuous in score, not band-stepped:
//   buy:  score >= 0 -> 1 - (score/100)*0.15
//         score <  0 -> 1 + (-score/100)*0.20
//   sell: score >= 0 -> 1 + (score/100)*0.10
//         score <  0 -> 1 - (-score/100)*0.15
// e.g. +100 buy x0.85/sell x1.10, +60 x0.91/x1.06, 0 x1/x1,
// -60 x1.12/x0.91, -100 x1.20/x0.85. The region factor (below) then
// multiplies this and the product is round3'd, exactly as 2D's
// regionReactionEffect; price = max(0, round(base * multiplier)).
// Black-market: 2D gained its counterpart 2026-12-15 (Seam Fence,
// server blackMarketEffect — same band table, same region-factor
// stacking), so the arithmetic is 2D-equal; this game's live
// black-market NPC caller is seamFence.ts (Nocturne, Dark-region
// shop, 2026-12-16). The 3D tree still has no live fence caller.
export function moralityReputationMultiplier(score: number, side = 'buy'): number {
  const value = clampScore(score);
  if (side === 'sell') {
    return value >= 0 ? 1 + (value / 100) * 0.10 : 1 - (-value / 100) * 0.15;
  }
  return value >= 0 ? 1 - (value / 100) * 0.15 : 1 + (-value / 100) * 0.20;
}

export function npcPriceMultiplier(state: unknown, { npcKind = 'settlement', side = 'buy' }: { npcKind?: string; side?: string } = {}): number {
  const score = sanitizeMoralityState(state).score;
  if (npcKind === 'black-market') {
    const band = moralityBand(score);
    return side === 'sell' ? band.blackMarketSell : band.blackMarketBuy;
  }
  return moralityReputationMultiplier(score, side);
}

/** Integer NPC price after morality (2D rounding), never a paid balance. */
export function moralityPrice(basePrice: number, state: unknown, options: Record<string, unknown> = {}): number {
  return moralityTillPrice(basePrice, state, options).price;
}

// --- State ------------------------------------------------------------------
function clampScore(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(MORALITY_MIN, Math.min(MORALITY_MAX, Math.trunc(n)));
}
const validInstanceId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 80
  && /^[a-zA-Z0-9:_-]+$/.test(value);
const cleanAt = (value: unknown): number => (Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : 0);

const emptyArchived = (): MoralityArchived => ({
  score: 0, lightDeeds: 0, darkDeeds: 0, deeds: 0,
  kaelAccepted: 0, kaelRefused: 0, finalKael: null
});

export function emptyMoralityState(): MoralityState {
  return {
    version: MORALITY_VERSION,
    score: 0,
    log: [],
    seenInstanceIds: [],
    archived: emptyArchived(),
    choices: {},
    spiritConsent: {},
    kaelTemptation: { offeredBeats: [], accepted: 0, refused: 0, lastBeatId: null },
    endingId: null
  };
}

function deriveFromLog(log: MoralityLogEntry[], archived: MoralityArchived = emptyArchived()) {
  let score = archived.score;
  let lightDeeds = archived.lightDeeds;
  let darkDeeds = archived.darkDeeds;
  for (const entry of log) {
    score = clampScore(score + entry.delta);
    if (entry.delta > 0) lightDeeds += 1;
    if (entry.delta < 0) darkDeeds += 1;
  }
  return { score, lightDeeds, darkDeeds };
}

const cleanCount = (value: unknown): number => {
  const n = Math.floor(Number(value));
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, 100000) : 0;
};
// Archived totals are only honoured alongside a seen ledger that covers
// pruned deeds (seen ids beyond the log): a bare forged archived/score
// with no ledger is dropped, exactly like a forged score always was.
// This is a local save either way — morality never moves credits, paid
// balance or ranked power, and no host/server trusts this score.
function cleanArchived(raw: unknown, prunedSeenCount: number): MoralityArchived {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || prunedSeenCount <= 0) {
    return emptyArchived();
  }
  const row = raw as MoralityArchived;
  const deeds = cleanCount(row.deeds);
  if (deeds < prunedSeenCount) return emptyArchived();
  return {
    score: clampScore(row.score),
    lightDeeds: Math.min(cleanCount(row.lightDeeds), deeds),
    darkDeeds: Math.min(cleanCount(row.darkDeeds), deeds),
    deeds,
    kaelAccepted: Math.min(cleanCount(row.kaelAccepted), deeds),
    kaelRefused: Math.min(cleanCount(row.kaelRefused), deeds),
    finalKael: row.finalKael === 'accepted' || row.finalKael === 'refused' ? row.finalKael : null
  };
}
function foldArchived(archived: MoralityArchived, prunedEntries: MoralityLogEntry[]): MoralityArchived {
  const next = { ...archived };
  for (const entry of prunedEntries) {
    next.score = clampScore(next.score + entry.delta);
    next.deeds += 1;
    if (entry.delta > 0) next.lightDeeds += 1;
    if (entry.delta < 0) next.darkDeeds += 1;
    if (entry.actionId === 'accept-kael-bargain'
      || (entry.choiceId === 'kael-offer' && entry.optionId === 'accept')) next.kaelAccepted += 1;
    if (entry.actionId === 'refuse-kael-bargain'
      || (entry.choiceId === 'kael-offer' && entry.optionId === 'refuse')) next.kaelRefused += 1;
    if (entry.instanceId === 'kael-temptation:final-offer') {
      next.finalKael = entry.actionId === 'accept-kael-bargain' ? 'accepted' : 'refused';
    }
  }
  return next;
}

/**
 * Corrupt/forged state normalises safely: score, band and counts are always
 * re-derived from the validated deed log (a forged score is dropped), deed
 * deltas must match the catalogue, duplicate instances collapse, and any
 * legacy player Cipher-bond flag is stripped — that bond does not exist.
 */
export function sanitizeMoralityState(raw: unknown): MoralityState {
  const state = emptyMoralityState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  const seen = new Set<string>();
  const log: MoralityLogEntry[] = [];
  for (const entry of (Array.isArray((raw as MoralityState).log) ? (raw as MoralityState).log : []) as MoralityLogEntry[]) {
    if (!entry || typeof entry !== 'object') continue;
    const action = entry.actionId ? ACTION_BY_ID.get(entry.actionId) : undefined;
    const choice = entry.choiceId ? CHOICE_BY_ID.get(entry.choiceId) : undefined;
    const option = choice?.options.find(row => row.id === entry.optionId) || null;
    const delta = action ? action.delta : option ? option.delta : null;
    if (delta === null || entry.delta !== delta) continue;
    if (!validInstanceId(entry.instanceId) || seen.has(entry.instanceId)) continue;
    seen.add(entry.instanceId);
    log.push({
      instanceId: entry.instanceId,
      actionId: action ? action.id : null,
      choiceId: choice ? choice.id : null,
      optionId: option ? option.id : null,
      delta,
      at: cleanAt(entry.at)
    });
  }
  const rawState = raw as MoralityState;
  // An overlong raw log (legacy/import) folds its pruned prefix into
  // archived instead of silently losing those deeds' score/counts.
  let archived: MoralityArchived | null = null;
  if (log.length > MORALITY_LOG_LIMIT) {
    archived = foldArchived(emptyArchived(), log.slice(0, -MORALITY_LOG_LIMIT));
  }
  state.log = log.slice(-MORALITY_LOG_LIMIT);
  const seenIds: string[] = [];
  const seenSet = new Set<string>();
  for (const id of [...(Array.isArray(rawState.seenInstanceIds) ? rawState.seenInstanceIds : []),
    ...log.map(entry => entry.instanceId)]) {
    if (validInstanceId(id) && !seenSet.has(id)) { seenSet.add(id); seenIds.push(id); }
  }
  state.seenInstanceIds = seenIds.slice(-MORALITY_SEEN_LIMIT);
  const logIds = new Set(state.log.map(entry => entry.instanceId));
  const prunedSeenCount = state.seenInstanceIds.filter(id => !logIds.has(id)).length;
  state.archived = archived && archived.deeds >= prunedSeenCount
    ? archived : cleanArchived(rawState.archived, prunedSeenCount);
  state.score = deriveFromLog(state.log, state.archived).score;
  // Choices survive log pruning (a resolved beat must not re-offer):
  // validated stored choices first, log-derived choices win conflicts.
  if (rawState.choices && typeof rawState.choices === 'object' && !Array.isArray(rawState.choices)) {
    for (const [instanceId, row] of Object.entries(rawState.choices).slice(-MORALITY_SEEN_LIMIT)) {
      const choice = row ? CHOICE_BY_ID.get(row.choiceId) : undefined;
      if (validInstanceId(instanceId) && choice
        && choice.options.some(option => option.id === row.optionId)) {
        state.choices[instanceId] = { choiceId: choice.id, optionId: row.optionId };
      }
    }
  }
  for (const entry of state.log) {
    if (entry.choiceId && entry.optionId) state.choices[entry.instanceId] = { choiceId: entry.choiceId, optionId: entry.optionId };
  }
  if (rawState.spiritConsent && typeof rawState.spiritConsent === 'object' && !Array.isArray(rawState.spiritConsent)) {
    for (const spiritId of [...ELEMENT_SPIRITS, 'dark', 'cipher']) {
      const row = rawState.spiritConsent[spiritId];
      if (!row || typeof row !== 'object') continue;
      if (!['granted', 'denied', 'withdrawn'].includes(row.status)) continue;
      state.spiritConsent[spiritId] = {
        status: row.status,
        holderId: typeof row.holderId === 'string' ? row.holderId : null,
        purpose: typeof row.purpose === 'string' ? row.purpose.slice(0, 60) : null,
        at: cleanAt(row.at)
      };
    }
  }
  const temptation = rawState.kaelTemptation;
  if (temptation && typeof temptation === 'object' && !Array.isArray(temptation)) {
    const beats: string[] = [];
    for (const beat of Array.isArray(temptation.offeredBeats) ? temptation.offeredBeats : []) {
      if (validInstanceId(beat) && !beats.includes(beat)) beats.push(beat);
      if (beats.length >= 40) break;
    }
    state.kaelTemptation = {
      offeredBeats: beats,
      accepted: state.archived.kaelAccepted + state.log.filter(entry => entry.actionId === 'accept-kael-bargain'
        || (entry.choiceId === 'kael-offer' && entry.optionId === 'accept')).length,
      refused: state.archived.kaelRefused + state.log.filter(entry => entry.actionId === 'refuse-kael-bargain'
        || (entry.choiceId === 'kael-offer' && entry.optionId === 'refuse')).length,
      lastBeatId: validInstanceId(temptation.lastBeatId) ? temptation.lastBeatId : null
    };
  }
  state.endingId = MORALITY_ENDINGS.some(row => row.id === rawState.endingId) ? rawState.endingId : null;
  return state;
}

function appendDeed(state: unknown, entry: MoralityLogEntry) {
  const current = sanitizeMoralityState(state);
  if (current.seenInstanceIds.includes(entry.instanceId)
    || current.log.some(row => row.instanceId === entry.instanceId)) {
    return { ok: false, reason: 'duplicate', state: current, delta: 0, band: moralityBand(current.score) };
  }
  const fullLog = [...current.log, entry];
  const pruned = fullLog.slice(0, Math.max(0, fullLog.length - MORALITY_LOG_LIMIT));
  const next = sanitizeMoralityState({
    ...current,
    log: fullLog.slice(-MORALITY_LOG_LIMIT),
    seenInstanceIds: [...current.seenInstanceIds, entry.instanceId].slice(-MORALITY_SEEN_LIMIT),
    archived: foldArchived(current.archived, pruned)
  });
  return { ok: true, reason: null, state: next, delta: entry.delta, band: moralityBand(next.score) };
}


// Consent consequences of a recorded deed (exactly-once: duplicates
// never re-apply them). Coercion, forcing a spirit and accepting Kael's
// bargain withdraw every element spirit's consent; any later light deed
// restores denied/withdrawn consent (atonement, Fighting/Playfield
// parity) so optional surfaces can never stick shut with no way back.
function consentAfterDeed(result: { ok: boolean; state: MoralityState },
  { withdraw = false, restore = false, at = 0 }: { withdraw?: boolean; restore?: boolean; at?: number } = {}) {
  if (!result.ok || (!withdraw && !restore)) return result;
  const spiritConsent = { ...result.state.spiritConsent };
  let changed = false;
  for (const spiritId of ELEMENT_SPIRITS) {
    if (withdraw) {
      spiritConsent[spiritId] = { status: 'withdrawn', holderId: null, purpose: null, at: cleanAt(at) };
      changed = true;
    } else if (['denied', 'withdrawn'].includes(spiritConsent[spiritId]?.status)) {
      spiritConsent[spiritId] = { status: 'granted', holderId: null, purpose: null, at: cleanAt(at) };
      changed = true;
    }
  }
  if (changed) result.state = sanitizeMoralityState({ ...result.state, spiritConsent });
  return result;
}

export function applyMoralityAction(state: unknown, actionId: string, { instanceId, at = 0 }: { instanceId?: string; at?: number } = {}) {
  const action = moralityAction(actionId);
  const current = sanitizeMoralityState(state);
  if (!action) return { ok: false, reason: 'unknown-action', state: current, delta: 0, band: moralityBand(current.score) };
  if (!validInstanceId(instanceId)) return { ok: false, reason: 'invalid-instance', state: current, delta: 0, band: moralityBand(current.score) };
  const result = appendDeed(current, {
    instanceId, actionId: action.id, choiceId: null, optionId: null, delta: action.delta, at: cleanAt(at)
  });
  consentAfterDeed(result, {
    withdraw: action.id === 'coerce-spirit' || action.id === 'accept-kael-bargain',
    restore: action.delta > 0, at
  });
  return { ...result, action };
}

export function applyMoralityChoice(state: unknown, choiceId: string, optionId: string, { instanceId, at = 0 }: { instanceId?: string; at?: number } = {}) {
  const choice = moralityChoice(choiceId);
  const current = sanitizeMoralityState(state);
  const option = choice?.options.find(row => row.id === optionId) || null;
  if (!choice || !option) {
    return { ok: false, reason: 'unknown-choice', state: current, delta: 0, band: moralityBand(current.score), choice, option };
  }
  if (!validInstanceId(instanceId)) {
    return { ok: false, reason: 'invalid-instance', state: current, delta: 0, band: moralityBand(current.score), choice, option };
  }
  const result = appendDeed(current, {
    instanceId, actionId: null, choiceId: choice.id, optionId: option.id, delta: option.delta, at: cleanAt(at)
  });
  consentAfterDeed(result, {
    withdraw: (choice.id === 'spirit-plea' && option.id === 'force-it')
      || (choice.id === 'kael-offer' && option.id === 'accept'),
    restore: option.delta > 0, at
  });
  return { ...result, choice, option, consequence: result.ok ? option.consequence : null };
}

// --- Spirit consent ---------------------------------------------------------
// Spirits are agents: consent is asked, purpose-specific, revocable, and
// never bought. Dark answers only to Kael, Cipher only to Ajaye — a player
// or operative asking either is refused as reserved, whatever their score.
export function requestSpiritConsent(state: unknown, { spiritId, holderId = null, purpose = 'sleeve-use', at = 0 }: { spiritId: string; holderId?: string | null; purpose?: string; at?: number }) {
  const current = sanitizeMoralityState(state);
  const reserved = spiritAiHolder(spiritId);
  const record = (status: string) => sanitizeMoralityState({
    ...current,
    spiritConsent: {
      ...current.spiritConsent,
      [spiritId]: { status, holderId: typeof holderId === 'string' ? holderId : null, purpose: String(purpose).slice(0, 60), at: cleanAt(at) }
    }
  });
  if (reserved) {
    if (holderId !== reserved.holderId) {
      return {
        ok: false, granted: false, reason: 'reserved-holder', state: current,
        message: `${spiritId === 'dark' ? 'Dark' : 'Cipher'} is reserved for ${reserved.holderName} only. No other holder can ask for or receive that consent.`
      };
    }
    return {
      ok: true, granted: true, reason: null, state: record('granted'),
      message: `${reserved.holderName}'s bonded spirit consents.`
    };
  }
  if (!(ELEMENT_SPIRITS as readonly string[]).includes(spiritId)) {
    return { ok: false, granted: false, reason: 'unknown-spirit', state: current, message: 'No such spirit.' };
  }
  const prior = current.spiritConsent[spiritId];
  // A refusal never downgrades withdrawn to denied: re-asking must not
  // launder a withdrawal into a grantable denial.
  const deniedStatus = prior?.status === 'withdrawn' ? 'withdrawn' : 'denied';
  if (prior?.status === 'withdrawn' && current.score < 25) {
    return {
      ok: false, granted: false, reason: 'consent-withdrawn', state: record(deniedStatus),
      message: 'The spirit withdrew consent and has not forgiven it yet. Light deeds rebuild trust.'
    };
  }
  if (current.score <= -60) {
    return {
      ok: false, granted: false, reason: 'spirit-refuses', state: record(deniedStatus),
      message: 'The spirit refuses a dreaded host. Consent is not a button.'
    };
  }
  if (current.score <= -25 && purpose !== 'essential') {
    return {
      ok: false, granted: false, reason: 'spirit-wary', state: record(deniedStatus),
      message: 'The spirit is wary of a feared host and refuses non-essential use.'
    };
  }
  return { ok: true, granted: true, reason: null, state: record('granted'), message: 'The spirit consents.' };
}

export function withdrawSpiritConsent(state: unknown, spiritId: string, { at = 0 }: { at?: number } = {}) {
  const current = sanitizeMoralityState(state);
  if (![...ELEMENT_SPIRITS, 'dark', 'cipher'].includes(spiritId as ElementId)) {
    return { ok: false, reason: 'unknown-spirit', state: current };
  }
  return {
    ok: true, reason: null,
    state: sanitizeMoralityState({
      ...current,
      spiritConsent: {
        ...current.spiritConsent,
        [spiritId]: { status: 'withdrawn', holderId: null, purpose: null, at: cleanAt(at) }
      }
    })
  };
}

export function spiritConsentStatus(state: unknown, spiritId: string): ConsentStatus {
  return (sanitizeMoralityState(state).spiritConsent[spiritId]?.status || 'unasked') as ConsentStatus;
}

// --- Spirit-consent reader (Fighting/Playfield parity) ----------------------
// The gameplay reader for consent: withheld consent closes only OPTIONAL
// surfaces (advanced ability unlocks, premium shop stock, quest bonus
// rewards) while basic abilities, essential stock and core quests always
// stay open, so the light deed that restores consent is always reachable
// (no soft-lock, willTrade always). Already-unlocked abilities and owned
// items are never revoked. Unknown surfaces fail open to the essential
// rule rather than locking progress on a typo. Withheld means: the
// operative's own element spirit has denied/withdrawn consent (withdrawn
// is forgiven once score >= 25, matching requestSpiritConsent), or the
// score is feared-or-worse (<= -25, the spirit-wary threshold for
// non-essential use). With no valid operative element, only a unanimous
// denial/withdrawal of all four element spirits withholds — one spirit's
// refusal never gates another operative. Dark/Cipher are never an
// operative element (Kael/Ajaye only), so they resolve to no element.
export const CONSENT_GATED_SURFACES = Object.freeze(
  ['ability-advanced', 'shop-premium', 'quest-bonus']);
export const CONSENT_OPEN_SURFACES = Object.freeze(
  ['ability-basic', 'shop-essential', 'quest-core']);
const CONSENT_FALLBACKS: Record<string, string> = Object.freeze({
  'ability-advanced': 'Basic abilities and already-unlocked forms stay usable; a light deed restores consent.',
  'shop-premium': 'Essential stock still trades at your standing price; a light deed restores consent.',
  'quest-bonus': 'The core quest reward still claims (and that light deed restores consent); only the spirit bonus waits.'
});
function consentElement(options: { element?: string | null; spiritId?: string | null } = {}) {
  const raw = String(options.element ?? options.spiritId ?? '').toLowerCase();
  return (ELEMENT_SPIRITS as readonly string[]).includes(raw) ? raw : null;
}
function consentWithheld(current: MoralityState, element: string | null) {
  if (current.score <= -25) return true;
  const blocked = (status?: string) => status === 'denied'
    || (status === 'withdrawn' && current.score < 25);
  if (element) return blocked(current.spiritConsent[element]?.status);
  return ELEMENT_SPIRITS.every(
    spiritId => blocked(current.spiritConsent[spiritId]?.status));
}
export function spiritConsentDescriptor(state: unknown,
  options: { element?: string | null; spiritId?: string | null } = {}) {
  const current = sanitizeMoralityState(state);
  const element = consentElement(options);
  const withheld = consentWithheld(current, element);
  const who = element
    ? `Your ${element[0].toUpperCase()}${element.slice(1)} spirit` : 'Your spirit';
  return Object.freeze({
    consent: withheld ? 'withheld' : 'granted',
    status: element
      ? (current.spiritConsent[element]?.status || 'unasked') : null,
    element, score: current.score,
    line: withheld
      ? `${who} withholds consent. Essentials stay open — basic abilities, essential shop stock and core quests — but advanced unlocks, premium stock and quest bonuses wait; a light deed (mercy, help, a gift, a quest) restores it.`
      : `${who} consents to walk with you, deed by deed.`,
    softLocksProgress: false, grantsPower: false, willTrade: true,
    creditsMoved: 0, paidBalance: false,
    darkHolder: 'kael', cipherHolder: 'ajaye'
  });
}
export function spiritConsentGate(state: unknown, surface: string,
  options: { element?: string | null; spiritId?: string | null } = {}) {
  const descriptor = spiritConsentDescriptor(state, options);
  const gated = (CONSENT_GATED_SURFACES as readonly string[]).includes(surface);
  const allowed = !gated || descriptor.consent !== 'withheld';
  return Object.freeze({
    surface: gated || (CONSENT_OPEN_SURFACES as readonly string[]).includes(surface)
      ? surface : 'essential',
    consent: descriptor.consent, status: descriptor.status,
    element: descriptor.element, score: descriptor.score,
    allowed, gated,
    reason: allowed
      ? (gated ? 'Spirit consent allows this.' : 'Essentials stay open whatever your standing.')
      : `Your spirit withholds consent — this waits until a light deed restores it. ${CONSENT_FALLBACKS[surface]}`,
    fallback: gated ? CONSENT_FALLBACKS[surface] : null,
    softLocksProgress: false, grantsPower: false, willTrade: true,
    creditsMoved: 0, paidBalance: false,
    darkHolder: 'kael', cipherHolder: 'ajaye'
  });
}

// Live-surface classification for the engine callers (3D skills.js
// parity: a skill node with a prerequisite is advanced, a root node
// is basic; Fighting settlement-shop parity: premium stock waits,
// essential stock trades). Shop premium = rare-or-better rarity;
// common/uncommon consumables and gear are essential, so healing,
// energy and antidotes never wait on consent. Pure classifiers only:
// the gate above decides, callers refuse before any debit/unlock.
export function consentSurfaceForSkill(
  node: { requires?: string | null } | null | undefined,
): 'ability-advanced' | 'ability-basic' {
  return node?.requires ? 'ability-advanced' : 'ability-basic';
}
export function consentSurfaceForShopItem(
  item: { rarity?: string | null } | null | undefined,
): 'shop-premium' | 'shop-essential' {
  return ['rare', 'epic', 'legendary', 'mythic']
    .includes(String(item?.rarity ?? '').toLowerCase())
    ? 'shop-premium' : 'shop-essential';
}

// --- Kael temptation --------------------------------------------------------
// Kael tempts; he never transfers Dark. The bargain is a shortcut and a
// debt, priced in morality, NPC fear and spirit trust — never a bond.
export function kaelTemptationOffer(state: unknown, beatId: string) {
  const current = sanitizeMoralityState(state);
  if (!validInstanceId(beatId)) return null;
  if (current.kaelTemptation.offeredBeats.includes(beatId)) return null;
  const { darkDeeds } = deriveFromLog(current.log, current.archived);
  const eligible = current.score <= -10 || darkDeeds >= 2 || beatId === 'final-offer';
  if (!eligible) return null;
  return Object.freeze({
    beatId,
    title: "Kael's offer",
    line: '“I can make this road shorter. Dark stays mine — the debt would be yours.”',
    acceptDelta: moralityAction('accept-kael-bargain')!.delta,
    refuseDelta: moralityAction('refuse-kael-bargain')!.delta,
    grantsDark: false,
    grantsCipher: false
  });
}

export function resolveKaelTemptation(state: unknown, beatId: string, accept: boolean, { at = 0 }: { at?: number } = {}) {
  const current = sanitizeMoralityState(state);
  const offer = kaelTemptationOffer(current, beatId);
  if (!offer) return { ok: false, reason: 'no-offer', state: current, delta: 0, band: moralityBand(current.score) };
  const result = applyMoralityAction(
    current,
    accept === true ? 'accept-kael-bargain' : 'refuse-kael-bargain',
    { instanceId: `kael-temptation:${beatId}`, at }
  );
  if (!result.ok) return result;
  const next = sanitizeMoralityState({
    ...result.state,
    kaelTemptation: {
      ...result.state.kaelTemptation,
      offeredBeats: [...result.state.kaelTemptation.offeredBeats, beatId],
      lastBeatId: beatId
    }
  });
  return { ...result, state: next, offer, accepted: accept === true };
}

// --- Endings ----------------------------------------------------------------
export const MORALITY_ENDINGS = Object.freeze([
  { id: 'rebind-together', label: 'Rebind Together', alignment: 'light', epilogue: 'The towers stabilise — never fixed, but held by people who trust each other. Spirits consent to the work, and settlements open their doors.' },
  { id: 'uneasy-rebind', label: 'The Uneasy Rebind', alignment: 'neutral', epilogue: 'The towers stabilise. Nobody calls it healing. The road keeps its own ledger of you.' },
  { id: 'rebind-by-fear', label: 'Rebind by Fear', alignment: 'dark', epilogue: 'The towers stabilise because nobody dares refuse you. Settlements pay, spirits go quiet, and the quiet is not consent.' },
  { id: 'kaels-bargain', label: "Kael's Bargain", alignment: 'dark', epilogue: 'Kael collects. Dark was always his; what he takes is your name on his side of the ledger. The towers hold. So does the debt.' },
  { id: 'redemption', label: 'The Long Way Back', alignment: 'light', epilogue: 'You refused Kael at the last door and paid the longer road yourself. The towers stabilise, and trust — slowly — starts again.' }
].map(row => Object.freeze({ ...row })));

export function resolveEnding(state: unknown, { finalChoice = null }: { finalChoice?: string | null } = {}) {
  const current = sanitizeMoralityState(state);
  const band = moralityBand(current.score);
  const acceptedFinal = finalChoice === 'accept-kael'
    || current.archived.finalKael === 'accepted'
    || current.log.some(entry => entry.instanceId === 'kael-temptation:final-offer'
      && entry.actionId === 'accept-kael-bargain');
  const refusedFinal = finalChoice === 'refuse-kael'
    || current.archived.finalKael === 'refused'
    || current.log.some(entry => entry.instanceId === 'kael-temptation:final-offer'
      && entry.actionId === 'refuse-kael-bargain');
  let ending;
  if (acceptedFinal) ending = MORALITY_ENDINGS.find(row => row.id === 'kaels-bargain');
  else if (refusedFinal && current.score < 25) ending = MORALITY_ENDINGS.find(row => row.id === 'redemption');
  else if (band.id === 'radiant' || band.id === 'trusted') ending = MORALITY_ENDINGS.find(row => row.id === 'rebind-together');
  else if (band.id === 'feared' || band.id === 'dreaded') ending = MORALITY_ENDINGS.find(row => row.id === 'rebind-by-fear');
  else ending = MORALITY_ENDINGS.find(row => row.id === 'uneasy-rebind');
  return Object.freeze({
    ...ending,
    score: current.score,
    band: band.id,
    grantsDark: false,
    grantsCipher: false,
    state: sanitizeMoralityState({ ...current, endingId: ending!.id })
  });
}

// --- Ajaye-granted scanner --------------------------------------------------
// The scanner is Cipher's, bonded to Ajaye. Use is granted by Ajaye (story
// beat) to a named holder; it is never a player Cipher bond, never bought,
// and a grant forged by anyone else — or naming a bond — is refused.
export function createAjayeScannerGrant({ grantedToId, storyBeat = 'first-tower', at = 0 }: { grantedToId: string; storyBeat?: string; at?: number }): AjayeScannerGrant {
  if (!validInstanceId(grantedToId)) throw new TypeError('Scanner grant needs a named holder.');
  return Object.freeze({
    kind: 'ajaye-scanner-grant',
    grantedBy: 'ajaye',
    grantedToId,
    storyBeat: validInstanceId(storyBeat) ? storyBeat : 'first-tower',
    at: cleanAt(at),
    cipherBond: false
  });
}

export function validateAjayeScannerGrant(grant: unknown, holderId: string): boolean {
  if (!grant || typeof grant !== 'object' || Array.isArray(grant)) return false;
  const row = grant as Record<string, unknown>;
  return row.kind === 'ajaye-scanner-grant'
    && row.grantedBy === 'ajaye'
    && typeof holderId === 'string' && row.grantedToId === holderId
    && row.cipherBond !== true;
}

/** Strip legacy player-bond flags from a save-shaped object (shallow copy). */
export function stripPlayerCipherBond<T>(record: T): T {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return record;
  const next = { ...(record as Record<string, unknown>) };
  delete next.cipherBond;
  delete next.cipherBonded;
  delete next.playerCipherBond;
  delete next.cipherScanner;
  return next as T;
}

// --- Standing / branch parity ----------------------------------------------
// Same descriptor shape Fighting/Playfield expose as moralityBranch and
// 2D as publicMoralityState.standing: band path, alignment, NPC
// disposition, settlement price multiplier, projected ending, region
// reaction and distance to the next band — one resolver per game, same
// thresholds (60/25/-24/-59), flavour only. grantsPower/darkIdentity
// are always false; a dreaded operative is still not a Dark holder
// (Kael only) nor a Cipher holder (Ajaye only), and no band soft-locks
// trade. `region` is a Blueprint A branch: four domains, the Dark
// REGION (not a domain), or centre.
export const MORALITY_BRANCH_REGIONS = Object.freeze(
  ['wind', 'water', 'earth', 'fire', 'dark-region', 'centre']);
// Locked Blueprint A settlement anchors (disc r4600, settlements r2300,
// centre/Training Yard 0,0; bearings Wind 0, Water 72, Earth 144,
// Fire 216, Dark-region 288). Display/planning only: previewing a
// region reaction moves nobody, unlocks nothing and records no deed.
export const MORALITY_REGION_ANCHORS: Readonly<Record<string,
  Readonly<{ x: number; z: number; ringRadius: number; bearingDeg: number | null }>>> =
  Object.freeze({
  centre: Object.freeze({ x: 0, z: 0, ringRadius: 0, bearingDeg: null }),
  wind: Object.freeze({ x: 0, z: -2300, ringRadius: 2300, bearingDeg: 0 }),
  water: Object.freeze({ x: 2188, z: -711, ringRadius: 2300, bearingDeg: 72 }),
  earth: Object.freeze({ x: 1352, z: 1861, ringRadius: 2300, bearingDeg: 144 }),
  fire: Object.freeze({ x: -1352, z: 1861, ringRadius: 2300, bearingDeg: 216 }),
  'dark-region': Object.freeze({ x: -2188, z: -711, ringRadius: 2300, bearingDeg: 288 })
});
export const MORALITY_REGION_ORDER = Object.freeze(
  ['centre', 'wind', 'water', 'earth', 'fire', 'dark-region']);
// --- Region till parity (client-side, honest: NOT server-authoritative) ---
// 2D derives these on its server; here the same contract runs locally from
// the sanitized deed log, the Blueprint A region the player stands in and
// their validated home element. Forged Dark/Cipher claims are rejected and
// ignored (home falls back to none) but trade NEVER soft-locks: willTrade
// is always true in all six branches, every band. Credits are in-game only,
// never a paid balance. Operatives choose Wind/Water/Earth/Fire only; Dark
// (spirit-AI) is Kael-only, Cipher (spirit-AI) is Ajaye-only.
export function normalizeMoralityRegion(region?: unknown): string {
  const raw = String(region || 'centre').toLowerCase();
  if (raw === 'dark') return 'dark-region';
  return MORALITY_BRANCH_REGIONS.includes(raw) ? raw : 'centre';
}
export function moralityRegionLabel(region?: unknown): string {
  const branch = normalizeMoralityRegion(region);
  return branch === 'dark-region' ? 'Dark region'
    : branch === 'centre' ? 'Centre'
      : `${branch[0].toUpperCase()}${branch.slice(1)} domain`;
}
// Sector approximation (improved 2026-12-15): the till region is the
// NEAREST Blueprint A settlement anchor (centre 0,0; spokes r2300),
// not a bearing wedge with a hard centre radius. Boundaries are the
// anchors' perpendicular bisectors (on a spoke, centre/spoke flips at
// r1150 exactly); ties keep MORALITY_REGION_ORDER. This is still an
// approximation: 2D derives region from the actual shop/zone on its
// server, while here the shop is a menu and region follows where the
// player stands. Units matter: 'atlas' is Blueprint A space (disc
// r4600); 'diorama' is the Three.js playable projection (disc r150,
// scale 150/4600) and is converted before resolving — feeding local
// scene units in as atlas units would pin every position to centre.
// Off-disc positions resolve to the nearest anchor sector and report
// offDisc; junk positions fall back to centre with valid:false.
// Dark region always reports domain:null, selectable:false.
export const MORALITY_SECTOR_UNITS = Object.freeze({
  atlas: Object.freeze({ discRadius: 4600, toAtlas: 1 }),
  diorama: Object.freeze({ discRadius: 150, toAtlas: 4600 / 150 })
});
export function moralitySectorForPosition(
  x: unknown, z: unknown, options: Record<string, unknown> = {}
) {
  const units = options.units === 'diorama' ? 'diorama' : 'atlas';
  const scale = MORALITY_SECTOR_UNITS[units];
  const px = Number(x); const pz = Number(z);
  const valid = Number.isFinite(px) && Number.isFinite(pz);
  const ax = valid ? px * scale.toAtlas : 0;
  const az = valid ? pz * scale.toAtlas : 0;
  let region = 'centre'; let distance = Infinity;
  for (const id of MORALITY_REGION_ORDER) {
    const anchor = MORALITY_REGION_ANCHORS[id];
    const d = Math.hypot(ax - anchor.x, az - anchor.z);
    if (d < distance) { distance = d; region = id; }
  }
  const radius = Math.hypot(ax, az);
  return Object.freeze({
    region, regionLabel: moralityRegionLabel(region),
    domain: (SELECTABLE_ELEMENTS as readonly string[]).includes(region) ? region : null,
    selectable: (SELECTABLE_ELEMENTS as readonly string[]).includes(region),
    anchor: MORALITY_REGION_ANCHORS[region],
    distanceToAnchor: Math.round(distance * 100) / 100,
    radius: Math.round(radius * 100) / 100,
    bearingDeg: radius === 0 ? null
      : Math.round((((Math.atan2(ax, -az) * 180 / Math.PI) + 360) % 360) * 100) / 100,
    units, valid, offDisc: radius > 4600,
    approximation: 'nearest-settlement-anchor',
    willTrade: true, serverAuthoritative: false,
    darkHolder: 'kael', cipherHolder: 'ajaye'
  });
}
export function moralityRegionForPosition(
  x: unknown, z: unknown, options: Record<string, unknown> = {}
): string {
  return moralitySectorForPosition(x, z, options).region;
}
/** Validate an element/spirit claim. Dark only for Kael, Cipher only for
 *  Ajaye; any operative Dark/Cipher (or bond flag) claim is forged. */
export function validateSpiritClaim(claim: Record<string, unknown> = {}) {
  const raw: Record<string, unknown> = claim && typeof claim === 'object' ? claim : {};
  const holderId = String(raw.holderId || raw.id || '').toLowerCase() || null;
  const element = String(raw.element ?? raw.sleeveDomain ?? raw.domain
    ?? raw.spiritId ?? '').toLowerCase() || null;
  const reject = (reason: string) => Object.freeze({
    ok: false, rejected: true, reason, element: null, homeRegion: null,
    holderId, darkHolder: 'kael', cipherHolder: 'ajaye',
    selectableElements: SELECTABLE_ELEMENTS
  });
  if ((raw.cipherBond === true || raw.playerCipherBond === true) && holderId !== 'ajaye') {
    return reject('forged-cipher-holder');
  }
  if ((raw.darkBond === true || raw.playerDarkBond === true) && holderId !== 'kael') {
    return reject('forged-dark-holder');
  }
  if (!element) {
    return Object.freeze({
      ok: true, rejected: false, reason: null, element: null, homeRegion: null,
      holderId, darkHolder: 'kael', cipherHolder: 'ajaye',
      selectableElements: SELECTABLE_ELEMENTS
    });
  }
  if (element === 'dark') {
    return holderId === 'kael'
      ? Object.freeze({ ok: true, rejected: false, reason: null, element, homeRegion: null, holderId, darkHolder: 'kael', cipherHolder: 'ajaye', selectableElements: SELECTABLE_ELEMENTS })
      : reject('forged-dark-element');
  }
  if (element === 'cipher') {
    return holderId === 'ajaye'
      ? Object.freeze({ ok: true, rejected: false, reason: null, element, homeRegion: null, holderId, darkHolder: 'kael', cipherHolder: 'ajaye', selectableElements: SELECTABLE_ELEMENTS })
      : reject('forged-cipher-holder');
  }
  if (!isSelectableElement(element)) return reject('unknown-element');
  return Object.freeze({
    ok: true, rejected: false, reason: null, element, homeRegion: element,
    holderId, darkHolder: 'kael', cipherHolder: 'ajaye',
    selectableElements: SELECTABLE_ELEMENTS
  });
}
function tillClaim(options: Record<string, unknown>) {
  if (options.claim && typeof options.claim === 'object') {
    return validateSpiritClaim(options.claim as Record<string, unknown>);
  }
  if (options.homeElement !== undefined || options.element !== undefined) {
    return validateSpiritClaim({
      element: options.homeElement ?? options.element,
      holderId: options.holderId as string | undefined
    });
  }
  return validateSpiritClaim({});
}
// Region factor: EXACTLY 2D regionReactionEffect's buyFactor/
// sellFactor table (verified 2026-12-15). Affinity is home (region
// is the operative's validated Wind/Water/Earth/Fire element),
// dark-region, centre or away; Dark/Cipher never count as home.
//   home        score >= 25: buy x0.95 sell x1.05 (trust)
//               score <=-25: buy x1.05 sell x0.95 (disappointment)
//   dark-region score <=-25: buy x0.95 sell x1.05 (appeasement)
//               score >= 25: buy x1.05 sell x0.95 (distrust)
//   centre/away, or -24..24 anywhere: x1/x1 (global pricing exactly)
// Combined settlement multiplier = round3(reputation x factor), so
// e.g. +60 home buy round3(0.91*0.95)=0.864, -100 dark-region buy
// round3(1.20*0.95)=1.14 (still above catalogue), -25 dark-region
// buy round3(1.05*0.95)=0.997. willTrade always; the Dark region
// grants no Dark identity/power (Kael-only, domain:null).
export function regionPriceMultiplier(state: unknown, options: Record<string, unknown> = {}): number {
  const region = normalizeMoralityRegion(options.region);
  const claim = tillClaim(options);
  const side = options.side === 'sell' ? 'sell' : 'buy';
  const score = sanitizeMoralityState(state).score;
  const affinity = region === 'dark-region' ? 'dark-region'
    : region === 'centre' ? 'centre'
      : claim.homeRegion === region ? 'home' : 'away';
  let buyFactor = 1; let sellFactor = 1;
  if (affinity === 'home' && score >= 25) { buyFactor = 0.95; sellFactor = 1.05; }
  else if (affinity === 'home' && score <= -25) { buyFactor = 1.05; sellFactor = 0.95; }
  else if (affinity === 'dark-region' && score <= -25) { buyFactor = 0.95; sellFactor = 1.05; }
  else if (affinity === 'dark-region' && score >= 25) { buyFactor = 1.05; sellFactor = 0.95; }
  return side === 'sell' ? sellFactor : buyFactor;
}
/** Full till quote actually charged/credited by the shop. Atomic debit/
 *  grant is the shop's job; this quote is the single price source for
 *  display and charge so they can never diverge. */
export function moralityTillPrice(basePrice: number, state: unknown, options: Record<string, unknown> = {}) {
  const current = sanitizeMoralityState(state);
  const band = moralityBand(current.score);
  const region = normalizeMoralityRegion(options.region);
  const claim = tillClaim(options);
  const side = options.side === 'sell' ? 'sell' : 'buy';
  const npcKind = options.npcKind === 'black-market' ? 'black-market' : 'settlement';
  const base = Number(basePrice);
  // Settlement: globalMultiplier x regionFactor, round3 product and
  // round() price — arithmetic identical to 2D moralityPrice/
  // moralitySellPrice. Black-market swaps the global term for its
  // band table; the region factor still applies — identical to 2D
  // blackMarketPrice/blackMarketSellPrice (Seam Fence, 2026-12-15).
  const globalMultiplier = npcPriceMultiplier(current, { npcKind, side });
  const regionMultiplier = regionPriceMultiplier(current, { ...options, region, side });
  const multiplier = Math.round(globalMultiplier * regionMultiplier * 1000) / 1000;
  const price = Math.max(0, Math.round((Number(basePrice) || 0) * multiplier));
  const isHomeRegion = Boolean(claim.homeRegion && region === claim.homeRegion);
  const isDarkRegion = region === 'dark-region';
  const affinity = isDarkRegion ? 'dark-region'
    : region === 'centre' ? 'centre' : isHomeRegion ? 'home' : 'away';
  return Object.freeze({
    kind: 'morality-till', basePrice: Number.isFinite(base) ? base : 0, price,
    side, npcKind, region, regionLabel: moralityRegionLabel(region),
    domain: SELECTABLE_ELEMENTS.includes(region) ? region : null,
    selectable: SELECTABLE_ELEMENTS.includes(region),
    affinity,
    homeRegion: claim.homeRegion, isHomeRegion, isDarkRegion,
    band: band.id, score: current.score,
    globalMultiplier: Math.round(globalMultiplier * 1000) / 1000,
    bandMultiplier: globalMultiplier, regionMultiplier, multiplier,
    // Both kinds are 2D-equal arithmetic since the 2D Seam Fence
    // landed (2026-12-15); live fence caller here is seamFence.ts.
    twoDEqual: true,
    willTrade: true, claimRejected: claim.rejected, claimReason: claim.reason,
    currency: 'in-game-credits', paidBalance: false, serverAuthoritative: false,
    darkHolder: 'kael', cipherHolder: 'ajaye', minTargetPx: 44,
    label: `◆ ${side === 'sell' ? 'Sell' : 'Buy'} · ${price} in-game credits · `
      + `${moralityRegionLabel(region)}${isHomeRegion ? ' (home)' : ''} · will trade`
  });
}

const BRANCH_SCENES: Readonly<Record<string, string>> = Object.freeze({
  radiant: 'Settlement doors open before you knock; keepers save you a seat.',
  trusted: 'Word of your kindness travels the road ahead of you.',
  neutral: 'The settlements judge you deed by deed, as they should.',
  feared: 'Conversations pause when you enter; prices quietly rise.',
  dreaded: 'People step aside and still trade — fear buys nothing here.'
});
const BAND_DISPOSITION: Readonly<Record<string, string>> = Object.freeze({
  radiant: 'trusted', trusted: 'warm', neutral: 'neutral',
  feared: 'wary', dreaded: 'feared'
});
export function moralityStanding(state: unknown, { region = 'centre', homeElement, claim, holderId }: { region?: string; homeElement?: string | null; claim?: Record<string, unknown>; holderId?: string } = {}) {
  const current = sanitizeMoralityState(state);
  const band = moralityBand(current.score);
  const ending = resolveEnding(current);
  const branchRegion = normalizeMoralityRegion(region);
  const regionLabel = moralityRegionLabel(branchRegion);
  const tillOpts = { region: branchRegion, homeElement, claim, holderId };
  const buyTill = moralityTillPrice(100, current, { ...tillOpts, side: 'buy' });
  const sellTill = moralityTillPrice(100, current, { ...tillOpts, side: 'sell' });
  const idx = MORALITY_BANDS.findIndex(row => row.id === band.id);
  const up = idx > 0 ? MORALITY_BANDS[idx - 1] : null;
  const down = idx < MORALITY_BANDS.length - 1 ? MORALITY_BANDS[idx + 1] : null;
  const { lightDeeds, darkDeeds } = deriveFromLog(current.log, current.archived);
  return Object.freeze({
    branchId: `${band.id}-path`,
    band: band.id, label: band.label, score: current.score,
    alignment: band.id === 'radiant' || band.id === 'trusted' ? 'light'
      : band.id === 'neutral' ? 'balanced' : 'dark-leaning',
    npcDisposition: BAND_DISPOSITION[band.id],
    priceMultiplier: buyTill.multiplier,
    sellPriceMultiplier: sellTill.multiplier,
    homeRegion: buyTill.homeRegion, isHomeRegion: buyTill.isHomeRegion,
    isDarkRegion: buyTill.isDarkRegion,
    domain: buyTill.domain, selectable: buyTill.selectable,
    affinity: buyTill.affinity,
    claimRejected: buyTill.claimRejected, claimReason: buyTill.claimReason,
    currency: 'in-game-credits', paidBalance: false, serverAuthoritative: false,
    willTrade: true,
    endingId: ending.id, endingLabel: ending.label,
    lightDeeds, darkDeeds,
    region: branchRegion, regionLabel,
    blueprint: 'A', anchor: MORALITY_REGION_ANCHORS[branchRegion],
    worldReaction: `${regionLabel}: ${BRANCH_SCENES[band.id]}`
      + (branchRegion === 'dark-region'
        ? ' Dark is a region here, never a domain; its spirit-AI stays Kael-only.' : ''),
    nextBandUp: up ? Object.freeze({ id: up.id, label: up.label, pointsNeeded: up.min - current.score }) : null,
    nextBandDown: down ? Object.freeze({ id: down.id, label: down.label, pointsNeeded: current.score - (band.min - 1) }) : null,
    grantsPower: false, darkIdentity: false,
    darkHolder: 'kael', cipherHolder: 'ajaye'
  });
}

// Every Blueprint A branch reaction for the current band, in map order
// (centre, then spokes clockwise). Same standing resolver per region;
// flavour only, willTrade always true, no deed/power/credit movement.
export function moralityRegionReactions(state: unknown, options: { homeElement?: string | null; claim?: Record<string, unknown>; holderId?: string } = {}) {
  return Object.freeze(MORALITY_REGION_ORDER.map(
    region => moralityStanding(state, { ...options, region })));
}

// --- Deed journal -----------------------------------------------------------
// Receipt explanation, parity with Fighting/Playfield (identical in
// Three.js and 3D): why the meter moved, from the saved log/archived
// totals — latest deeds first (label, delta, friendly source, lean;
// neutral choices lean neutral), exact light/dark/neutral counts, and
// cap honesty: the log retains the latest 200, pruned deeds fold into
// archived totals (their per-deed breakdown is NOT retained, and the
// journal says so), and the exactly-once seen ledger keeps up to 1000
// receipts. Raw instance ids and timestamps are never shown. Display
// only: creditsMoved is always 0, no power, no Dark/Cipher holder
// state (Dark is Kael-only, Cipher is Ajaye-only).
export const MORALITY_JOURNAL_LIMIT = 8;
const JOURNAL_SOURCES: Readonly<Record<string, string>> = Object.freeze({
  world: 'World event', choice: 'Story choice',
  'kael-temptation': 'Kael’s offer'
});
export function moralityJournal(state: unknown, { limit = MORALITY_JOURNAL_LIMIT }: { limit?: number } = {}) {
  const current = sanitizeMoralityState(state);
  const cap = Number.isInteger(limit)
    ? Math.max(1, Math.min(MORALITY_LOG_LIMIT, limit)) : MORALITY_JOURNAL_LIMIT;
  const describe = (entry: MoralityLogEntry) => {
    const action = entry.actionId ? moralityAction(entry.actionId) : null;
    const choice = entry.choiceId ? moralityChoice(entry.choiceId) : null;
    const option = choice?.options.find(row => row.id === entry.optionId) || null;
    const tag = String(entry.instanceId || '').split(':')[0];
    return {
      action: action ? action.id : `${entry.choiceId}:${entry.optionId}`,
      label: action ? action.label : option ? option.label : 'Recorded deed',
      category: choice ? 'choice' : 'deed',
      delta: entry.delta, catalogueDelta: entry.delta,
      signedDelta: `${entry.delta > 0 ? '+' : ''}${entry.delta}`,
      meterMoved: entry.delta !== 0,
      lean: entry.delta > 0 ? 'light' : entry.delta < 0 ? 'dark' : 'neutral',
      source: choice ? choice.title : JOURNAL_SOURCES[tag] || 'Recorded deed',
      receipt: 'counted-once'
    };
  };
  const entries = current.log.slice(-cap).reverse()
    .map(entry => Object.freeze(describe(entry)));
  const breakdownByKey = new Map<string, { action: string; label: string; count: number; deltaEach: number; lean: string }>();
  for (const entry of current.log) {
    const row = describe(entry);
    const prior = breakdownByKey.get(row.action);
    if (prior) prior.count += 1;
    else breakdownByKey.set(row.action, {
      action: row.action, label: row.label, count: 1,
      deltaEach: row.delta, lean: row.lean
    });
  }
  const breakdown = [...breakdownByKey.values()]
    .map(row => Object.freeze(row))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const { lightDeeds, darkDeeds } = deriveFromLog(current.log, current.archived);
  const totalDeeds = current.archived.deeds + current.log.length;
  const neutralDeeds = Math.max(0, totalDeeds - lightDeeds - darkDeeds);
  const last = current.log[current.log.length - 1] || null;
  const lastRow = last ? describe(last) : null;
  return Object.freeze({
    kind: 'morality-journal', entries: Object.freeze(entries),
    breakdown: Object.freeze(breakdown),
    lightDeeds, darkDeeds, neutralDeeds, totalDeeds,
    isEmpty: totalDeeds === 0 && entries.length === 0,
    lastAction: lastRow ? lastRow.action : null,
    lastActionLabel: lastRow ? lastRow.label : null,
    shown: entries.length, historyRetained: current.log.length,
    historyCap: MORALITY_LOG_LIMIT, seenReceipts: current.seenInstanceIds.length,
    seenCap: MORALITY_SEEN_LIMIT, olderNotShown: Math.max(0, totalDeeds - entries.length),
    archivedDeeds: current.archived.deeds,
    breakdownRetainedOnly: current.archived.deeds > 0,
    timestampsRecorded: current.log.some(entry => entry.at > 0),
    timestampsShown: false, creditsMoved: 0, grantsPower: false,
    darkHolder: 'kael', cipherHolder: 'ajaye'
  });
}

// --- Universal UI view ------------------------------------------------------
// One view model for every Sleeves game: same rows, same order, same meter
// semantics, label never colour-only, 44px minimum targets, and the same
// touch / mouse / keyboard / controller hints in both trees.
export function moralityUiView(state: unknown, { region = 'centre', homeElement, claim, holderId }: { region?: string; homeElement?: string | null; claim?: Record<string, unknown>; holderId?: string } = {}) {
  const current = sanitizeMoralityState(state);
  const band = moralityBand(current.score);
  const { lightDeeds, darkDeeds } = deriveFromLog(current.log, current.archived);
  const standing = moralityStanding(current, { region, homeElement, claim, holderId });
  const settlementBuy = standing.priceMultiplier;
  const priceText = (settlementBuy === 1
    ? 'Till prices: standard'
    : settlementBuy < 1
      ? `Till prices: ${Math.round((1 - settlementBuy) * 100)}% kinder`
      : `Till prices: ${Math.round((settlementBuy - 1) * 100)}% harsher`)
    + ` · ${standing.regionLabel}${standing.isHomeRegion ? ' (home)' : ''}`
    + ' · will trade · in-game credits only, never paid';
  const consentText = ELEMENT_SPIRITS
    .map(spiritId => `${spiritId[0].toUpperCase()}${spiritId.slice(1)}: ${spiritConsentStatus(current, spiritId)}`)
    .join(' · ');
  const ending = current.endingId
    ? MORALITY_ENDINGS.find(row => row.id === current.endingId)
    : null;
  return Object.freeze({
    id: 'morality',
    title: 'Morality',
    kicker: 'LIGHT · DARK · DEEDS, NOT DOMAINS',
    score: current.score,
    band: band.id,
    bandLabel: band.label,
    meterPercent: Math.round(((current.score - MORALITY_MIN) / (MORALITY_MAX - MORALITY_MIN)) * 100),
    meterMin: MORALITY_MIN,
    meterMax: MORALITY_MAX,
    ariaLabel: `Morality ${current.score}, ${band.label}. Light deeds ${lightDeeds}, dark deeds ${darkDeeds}.`,
    lightDeeds,
    darkDeeds,
    standing,
    regionReactions: moralityRegionReactions(current, { homeElement, claim, holderId }),
    journal: moralityJournal(current),
    projectedEnding: Object.freeze({ id: standing.endingId, label: standing.endingLabel }),
    minTargetPx: 44,
    inputHints: Object.freeze(['Touch: tap', 'Mouse: click', 'Keyboard: arrows + Enter', 'Controller: D-pad + A']),
    canonLine: 'Four elements only: Wind, Water, Earth, Fire. Dark is Kael’s alone; Cipher is Ajaye’s alone — both spirits turned AI, never selectable.',
    rows: Object.freeze([
      Object.freeze({ id: 'band', label: 'Standing', value: `${band.label} (${current.score > 0 ? '+' : ''}${current.score})` }),
      Object.freeze({
        id: 'path', label: 'Path',
        value: `${standing.label} path · ${standing.alignment} · ${standing.worldReaction}`
      }),
      Object.freeze({
        id: 'next-band', label: 'Next band',
        value: standing.nextBandUp
          ? `${standing.nextBandUp.pointsNeeded} more toward ${standing.nextBandUp.label}`
          : 'Highest band reached'
      }),
      Object.freeze({ id: 'deeds', label: 'Deeds', value: `${lightDeeds} light · ${darkDeeds} dark` }),
      Object.freeze({ id: 'npc-prices', label: 'NPC prices', value: priceText }),
      Object.freeze({ id: 'npc-line', label: 'NPCs', value: band.npcLine }),
      Object.freeze({ id: 'spirit-consent', label: 'Spirit consent', value: consentText }),
      Object.freeze({
        id: 'kael-temptation', label: "Kael's bargains",
        value: `${current.kaelTemptation.accepted} accepted · ${current.kaelTemptation.refused} refused`
      }),
      Object.freeze({
        id: 'ending', label: 'Ending',
        value: ending ? ending.label
          : `Projected: ${standing.endingLabel} — deeds and the final choice decide it.`
      })
    ])
  });
}

// --- Persistence (unified store section 'morality') -------------------------
/**
 * Merge two morality states without losing deeds: the deed log is a
 * union by instance id (the first argument wins an instance conflict —
 * pass the stored state first so stored history is authoritative),
 * consent keeps the later record per spirit (withdrawn wins ties,
 * fail-safe), temptation beats union, and a recorded ending is never
 * rewritten by a different one. Score re-derives from the merged log.
 */
export function mergeMoralityStates(stored: unknown, incoming: unknown): MoralityState {
  const a = sanitizeMoralityState(stored);
  const b = sanitizeMoralityState(incoming);
  const byInstance = new Map<string, MoralityLogEntry>();
  for (const entry of [...a.log, ...b.log]) {
    if (!byInstance.has(entry.instanceId)) byInstance.set(entry.instanceId, entry);
  }
  const sortedLog = [...byInstance.values()]
    .sort((x, y) => (x.at - y.at) || x.instanceId.localeCompare(y.instanceId));
  const log = sortedLog.slice(-MORALITY_LOG_LIMIT);
  const seenInstanceIds = [...new Set([
    ...a.seenInstanceIds, ...b.seenInstanceIds, ...sortedLog.map(entry => entry.instanceId),
  ])].slice(-MORALITY_SEEN_LIMIT);
  // Archived totals cannot be summed (shared pruned deeds would double):
  // the state with the larger seen ledger is the later lineage and its
  // archived totals win; log-union deeds on top re-derive the rest.
  const archivedBase = b.seenInstanceIds.length > a.seenInstanceIds.length ? b : a;
  const prunedByMerge = sortedLog.slice(0, Math.max(0, sortedLog.length - MORALITY_LOG_LIMIT))
    .filter(entry => !archivedBase.seenInstanceIds.includes(entry.instanceId)
      || archivedBase.log.some(row => row.instanceId === entry.instanceId));
  const archived = foldArchived(archivedBase.archived, prunedByMerge);
  const choices = { ...b.choices, ...a.choices };
  const spiritConsent: MoralityState['spiritConsent'] = {};
  for (const spiritId of [...ELEMENT_SPIRITS, 'dark', 'cipher']) {
    const rows = [a.spiritConsent[spiritId], b.spiritConsent[spiritId]]
      .filter(Boolean) as MoralityState['spiritConsent'][string][];
    if (rows.length === 0) continue;
    rows.sort((x, y) => (x.at - y.at)
      || (x.status === 'withdrawn' ? 1 : 0) - (y.status === 'withdrawn' ? 1 : 0));
    spiritConsent[spiritId] = rows[rows.length - 1];
  }
  const offeredBeats = [...new Set([
    ...a.kaelTemptation.offeredBeats, ...b.kaelTemptation.offeredBeats,
  ])].slice(0, 40);
  return sanitizeMoralityState({
    version: MORALITY_VERSION,
    log,
    seenInstanceIds,
    archived,
    choices,
    spiritConsent,
    kaelTemptation: {
      offeredBeats,
      lastBeatId: b.kaelTemptation.lastBeatId ?? a.kaelTemptation.lastBeatId,
    },
    // First recorded ending wins; a stale copy cannot rewrite the finale.
    endingId: a.endingId ?? b.endingId,
  });
}

function moralityVersionOf(data: unknown): number {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 0;
  const v = Number((data as MoralityState).version);
  return Number.isSafeInteger(v) && v > 0 ? v : 0;
}

export function loadMoralityState(storage: StorageLike): MoralityState {
  const read = readUnifiedSection(storage, 'morality');
  // Corrupt/future unified document: defaults in memory, disk untouched
  // (fail-closed in unifiedStore.ts). A future morality schema inside a
  // readable document is likewise never sanitised down or overwritten.
  if (read.status === 'corrupt' || read.status === 'future-version') {
    return emptyMoralityState();
  }
  if (moralityVersionOf(read.data) > MORALITY_VERSION) return emptyMoralityState();
  const state = sanitizeMoralityState(read.data);
  if (read.source === 'legacy') {
    // One-time migration: sanitised state into the unified document,
    // legacy key removed by the write.
    writeUnifiedSection(storage, 'morality', state, { baseRevision: 0 });
  }
  return state;
}

/**
 * Persist morality, merging with whatever is already stored so an
 * older in-memory copy never overwrites newer deeds (union merge
 * above). Returns the winning merged state for the caller to adopt.
 * Corrupt/future storage refuses the write and returns the incoming
 * state for in-session play; quota/private mode never blocks play.
 */
export function saveMoralityState(storage: StorageLike, state: unknown): MoralityState {
  const incoming = sanitizeMoralityState(state);
  const read = readUnifiedSection(storage, 'morality');
  if (read.status === 'corrupt' || read.status === 'future-version'
    || moralityVersionOf(read.data) > MORALITY_VERSION) {
    return incoming;
  }
  const merged = mergeMoralityStates(read.data, incoming);
  const result = writeUnifiedSection(storage, 'morality', merged, {
    baseRevision: read.revision,
  });
  if (result.ok) return merged;
  if (result.reason === 'stale-revision' || result.reason === 'older-timestamp') {
    // Someone wrote between our read and write: merge once more against
    // the winning data and retry at its revision.
    const retryMerged = mergeMoralityStates(result.data, incoming);
    const retry = writeUnifiedSection(storage, 'morality', retryMerged, {
      baseRevision: result.revision,
    });
    return retry.ok ? retryMerged : mergeMoralityStates(result.data, incoming);
  }
  return merged;
}

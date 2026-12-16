// Shared 3D fighter-mode rules — the Three.js arena duel slice of the
// standalone Fighting game's fighter rules (src/fighters.js CANON_ROLES +
// src/morality.js spirit-AI holders there), expressed once here so the
// engine, HUD and checks all read the same canon:
//
// - Dark is Kael-only: Kael is a CPU/boss opponent, never player-selectable
//   and never the human Player 2. Dark is not a domain/element.
// - Cipher is Ajaye-only: never a selectable fighter or human Player 2
//   (her existing arena-ladder sparring-hologram trial stays a hologram,
//   not a bond or a domain).
// - Ajaye never kills: every arena bout stops at the yield — health floors
//   at 1, rounds end on yield/timer, nobody dies in the arena.
// - Morality: winning a CPU duel and honouring the yield records the
//   existing 'spare-defeated' deed (+8) once per opponent, so rematches
//   cannot farm the meter. Sensei keeps his own first-bout deed instead.
// - Input glyphs follow the active modality (keyboard / mouse / touch /
//   gamepad family), never glyph-only: every prompt carries a text label.
//
// Pure module: no engine, DOM or storage access. The engine applies the
// morality deed through morality.ts; this module only decides outcomes.

import { buttonPrompt, type ControllerFamily } from './controllerGlyphs';
import type { ElementDomain, FightVsMode } from '../types/game';

export interface FighterCanonRole {
  selectable: boolean;
  role: 'player' | 'npc-boss' | 'ally-hologram';
  /** Selectable element, or null: Ajaye/Sensei/Kael/Cipher carry none. */
  element: 'wind' | 'water' | 'earth' | 'fire' | null;
  cipherHolder: boolean;
  darkHolder: boolean;
}

export const FIGHTER_CANON_ROLES: Readonly<Record<string, Readonly<FighterCanonRole>>> = Object.freeze({
  ajaye: Object.freeze({ selectable: true, role: 'player', element: null, cipherHolder: true, darkHolder: false }),
  sensei: Object.freeze({ selectable: true, role: 'player', element: null, cipherHolder: false, darkHolder: false }),
  korb: Object.freeze({ selectable: true, role: 'player', element: 'wind', cipherHolder: false, darkHolder: false }),
  kael: Object.freeze({ selectable: false, role: 'npc-boss', element: null, cipherHolder: false, darkHolder: true }),
  cipher: Object.freeze({ selectable: false, role: 'ally-hologram', element: null, cipherHolder: false, darkHolder: false }),
});

export const PLAYER_SELECTABLE_FIGHTER_IDS: readonly string[] = Object.freeze(
  Object.entries(FIGHTER_CANON_ROLES).filter(([, r]) => r.selectable).map(([id]) => id),
);
export const CPU_ONLY_FIGHTER_IDS: readonly string[] = Object.freeze(['kael', 'cipher']);

/** Roster opponents the arena can field (CPU side). */
export const DUEL_OPPONENT_IDS: readonly string[] = Object.freeze(
  ['ajaye', 'korb', 'orc', 'soldier', 'robot', 'sensei', 'kael', 'cipher'],
);

const norm = (id: unknown): string => String(id ?? '').trim().toLowerCase();

export function isPlayerSelectableFighter(id: unknown): boolean {
  return PLAYER_SELECTABLE_FIGHTER_IDS.includes(norm(id));
}

/**
 * Legacy/forged Kael/Dark/Cipher player picks migrate to Ajaye (standalone
 * Fighting parity). Custom operatives (unknown ids) stay selectable.
 */
export function resolvePlayerFighterId(id: unknown): string {
  const key = norm(id);
  if (key === 'kael' || key === 'dark' || key === 'cipher') return 'ajaye';
  return key || 'ajaye';
}

/**
 * Resolve the opponent side of a duel. Kael (Dark) and Cipher are CPU-only:
 * a human Player 2 pick of either falls back to Sensei. A bare 'dark' pick
 * means its holder, Kael. Unknown ids fall back to Sensei, never crash.
 */
export function resolveDuelOpponentId(opponentId: unknown, vsMode: FightVsMode): string {
  let key = norm(opponentId);
  if (key === 'dark') key = 'kael';
  if (!DUEL_OPPONENT_IDS.includes(key)) return 'sensei';
  if (vsMode === 'local-2p' && CPU_ONLY_FIGHTER_IDS.includes(key)) return 'sensei';
  return key;
}

/**
 * Player Sleeve domain guard: only Wind/Water/Earth/Fire are selectable.
 * A forged/legacy 'dark'/'cipher'/unknown sleeve deploys attuned to Wind —
 * Dark stays Kael-only and Cipher stays Ajaye-only, neither is wielded.
 */
export function sanitizePlayerSleeveDomain(domain: unknown): ElementDomain {
  return domain === 'water' || domain === 'earth' || domain === 'fire' || domain === 'wind'
    ? domain
    : 'wind';
}

// --- Player-1 fighter profiles ---------------------------------------------
// Ajaye, Korb and Sensei are fieldable as P1 (plus the custom operative).
// Kael/Dark and Cipher are never P1: resolveP1FighterChoice migrates any
// forged/legacy pick of them to Ajaye. Stats are arena-only tuning (the
// bout is nonlethal for every pairing); move names are what the select
// screen and command list label the shared EX/Super inputs with, so Korb
// reads as emerald Wind and Sensei as the nonlethal trainer, not Ajaye
// clones with a different nameplate.

export type P1FighterChoice = 'ajaye' | 'korb' | 'sensei' | 'custom';

export interface P1FighterProfile {
  id: P1FighterChoice;
  name: string;
  /** Select-screen line: canon identity, never a selectable Dark/Cipher. */
  label: string;
  maxHp: number;
  /** Multiplier on arena damage dealt (normals, throw, EX, Super). */
  damageScale: number;
  /** Multiplier on arena walk/dash speed. */
  speedScale: number;
  specialName: string;
  superName: string;
}

export const P1_FIGHTER_PROFILES: Readonly<Record<P1FighterChoice, Readonly<P1FighterProfile>>> =
  Object.freeze({
    ajaye: Object.freeze({
      id: 'ajaye', name: 'Ajaye',
      label: 'Blue Sleeve (left forearm) until Cipher appears · Cipher companion only',
      maxHp: 100, damageScale: 1, speedScale: 1,
      specialName: 'EX Sleeve Special', superName: '5-Sleeves Super',
    }),
    korb: Object.freeze({
      id: 'korb', name: 'Korb',
      label: 'Wind ally · emerald Wind Sleeve · fast, lighter hits',
      maxHp: 92, damageScale: 0.92, speedScale: 1.12,
      specialName: 'EX Gale Push', superName: 'Emerald Gale Super',
    }),
    sensei: Object.freeze({
      id: 'sensei', name: 'Sensei',
      label: 'Trainer · nonlethal clean touches vs Ajaye (first to 3)',
      maxHp: 112, damageScale: 1.08, speedScale: 0.94,
      specialName: 'EX Clean Touch', superName: 'First-to-Three Super',
    }),
    custom: Object.freeze({
      id: 'custom', name: 'Custom Operative',
      label: 'Custom operative · Wind/Water/Earth/Fire only',
      maxHp: 100, damageScale: 1, speedScale: 1,
      specialName: 'EX Sleeve Special', superName: '5-Sleeves Super',
    }),
  });

export const P1_FIGHTER_CHOICES: readonly P1FighterChoice[] = Object.freeze(
  ['ajaye', 'korb', 'sensei', 'custom'],
);

/**
 * Sanitise a stored/requested P1 choice. Kael, Dark and Cipher are never
 * player-selectable, so they (and anything unknown) fall back to Ajaye.
 */
export function resolveP1FighterChoice(choice: unknown): P1FighterChoice {
  const key = norm(choice);
  return (P1_FIGHTER_CHOICES as readonly string[]).includes(key)
    ? key as P1FighterChoice
    : 'ajaye';
}

/** Arena stat profile for any fighter id (CPU Korb/Sensei/Ajaye included). */
export function fighterProfileFor(id: unknown): Readonly<P1FighterProfile> {
  const key = norm(id);
  if (key === 'ajaye' || key === 'ajaye-canon') return P1_FIGHTER_PROFILES.ajaye;
  if (key === 'korb' || key === 'korb-companion') return P1_FIGHTER_PROFILES.korb;
  if (key === 'sensei') return P1_FIGHTER_PROFILES.sensei;
  return P1_FIGHTER_PROFILES.custom;
}

/** Normalised P1 id stored on the fight state ('custom' for operatives). */
export function p1FighterIdFor(configId: unknown): P1FighterChoice {
  const key = norm(configId);
  if (key === 'korb' || key === 'korb-companion') return 'korb';
  if (key === 'sensei') return 'sensei';
  if (key === 'ajaye' || key === 'ajaye-canon' || key === 'kael'
    || key === 'dark' || key === 'cipher') return 'ajaye';
  return 'custom';
}

/**
 * Sleeve attunement a fielded P1 brings into ladder/boss/raid modifiers.
 * Mirrors the canon configs App fields (Ajaye/Korb Wind, Sensei's
 * earth-toned trainer gear — not a selectable element or spirit bond);
 * a custom operative's legacy/forged domain sanitises to the four.
 */
export function p1FighterDomain(
  choice: unknown,
  customDomain: unknown,
): ElementDomain {
  const safe = resolveP1FighterChoice(choice);
  if (safe === 'sensei') return 'earth';
  if (safe === 'custom') return sanitizePlayerSleeveDomain(customDomain);
  return 'wind';
}

/** Sensei training Ajaye, whichever side the player fields Sensei on. */
export function isSenseiAjayePair(p1Id: unknown, opponentId: unknown): boolean {
  const p1 = p1FighterIdFor(p1Id);
  const opp = norm(opponentId);
  return (p1 === 'sensei' && opp === 'ajaye') || (p1 === 'ajaye' && opp === 'sensei');
}

export interface DuelRules {
  /** Round wins needed: Sensei first-to-3 clean touches, others first-to-2. */
  winsNeeded: number;
  maxRounds: number;
  /** Health floor: bouts stop at the yield, Ajaye never kills. */
  hpFloor: number;
  nonlethal: true;
  /** Default round clock when the match options do not override it. */
  timerSeconds: number;
}

export function duelRulesFor(
  opponentId: unknown,
  _vsMode: FightVsMode = 'ai',
  p1Id?: unknown,
): DuelRules {
  // First-to-3 clean touches is Sensei's training rule: it applies when
  // Sensei is the opponent (any student) and when the player fields
  // Sensei against Ajaye. Sensei vs anyone else is a normal first-to-2
  // nonlethal arena bout.
  const sensei = norm(opponentId) === 'sensei' || isSenseiAjayePair(p1Id, opponentId);
  return {
    winsNeeded: sensei ? 3 : 2,
    maxRounds: sensei ? 5 : 3,
    hpFloor: 1,
    nonlethal: true,
    timerSeconds: 60,
  };
}

/** Round winner by remaining health (yield or timer expiry); tie = draw. */
export function duelRoundWinner(p1Hp: number, p2Hp: number): 'p1' | 'p2' | 'draw' {
  if (p1Hp > p2Hp) return 'p1';
  if (p2Hp > p1Hp) return 'p2';
  return 'draw';
}

/**
 * Match outcome after a round: decided on reaching winsNeeded, or at the
 * round cap by round wins (drawn rounds cannot loop a match forever).
 */
export function duelMatchOutcome(input: {
  p1Wins: number;
  p2Wins: number;
  round: number;
  rules: DuelRules;
}): { over: boolean; winner: 'p1' | 'p2' | 'draw' | null } {
  const { p1Wins, p2Wins, round, rules } = input;
  if (p1Wins >= rules.winsNeeded) return { over: true, winner: 'p1' };
  if (p2Wins >= rules.winsNeeded) return { over: true, winner: 'p2' };
  if (round >= rules.maxRounds) {
    return { over: true, winner: p1Wins === p2Wins ? 'draw' : p1Wins > p2Wins ? 'p1' : 'p2' };
  }
  return { over: false, winner: null };
}

export interface DuelMoralityOutcome {
  actionId: 'spare-defeated';
  /** Mirrors morality.ts MORALITY_ACTIONS 'spare-defeated' delta. */
  delta: 8;
  /** Idempotent per opponent: first honoured yield only, no rematch farm. */
  instanceId: string;
  label: string;
}

/**
 * Morality for a finished duel: only a player win over the CPU in a duel
 * mode records mercy. Training, local 2P, boss-rush and raid keep their own
 * (or no) reward paths; Sensei's first bout keeps its dedicated deed.
 */
export function duelMoralityOutcome(input: {
  winner: 'p1' | 'p2' | 'draw' | null;
  vsMode: FightVsMode;
  opponentId: unknown;
  p1Id?: unknown;
}): DuelMoralityOutcome | null {
  const opponent = norm(input.opponentId);
  if (input.winner !== 'p1') return null;
  if (input.vsMode !== 'ai' && input.vsMode !== 'arcade' && input.vsMode !== 'arena-ladder') return null;
  // Sensei keeps his own first-bout deed, and Sensei training Ajaye (either
  // side fielded by the player) is instruction, not a mercy deed to farm.
  if (opponent === 'sensei' || !opponent) return null;
  if (isSenseiAjayePair(input.p1Id, opponent)) return null;
  return {
    actionId: 'spare-defeated',
    delta: 8,
    instanceId: `fighter-duel-spare:${opponent}`,
    label: 'Spare the defeated',
  };
}

/** One-line result note shown under the match banner. */
export function duelResultNote(input: {
  winner: 'p1' | 'p2' | 'draw' | null;
  opponentName: string;
  moralityRecorded: boolean;
  moralityEligible: boolean;
  /** Fielded P1 id; Ajaye's never-kills line is his, not Korb/Sensei's. */
  p1Id?: unknown;
}): string {
  if (input.winner === 'draw') return 'Drawn bout — yield honoured, nobody dies in the arena.';
  if (input.winner === 'p2') return 'Yield honoured — nobody dies in the arena. Rematch when ready.';
  const closer = p1FighterIdFor(input.p1Id ?? 'ajaye') === 'ajaye'
    ? 'Ajaye never kills.'
    : 'Nobody dies in the arena.';
  if (input.moralityRecorded) {
    return `Yield honoured — ${input.opponentName} spared · Morality +8 (Spare the defeated). ${closer}`;
  }
  if (input.moralityEligible) {
    return `Yield honoured — ${input.opponentName} spared · Morality already recorded for this opponent.`;
  }
  return `Yield honoured — ${input.opponentName} spared. ${closer}`;
}

// --- Input glyph modality ---------------------------------------------------

export type FighterInputModality = 'keyboard' | 'mouse' | 'touch' | 'gamepad';
export type FighterActionId =
  | 'move' | 'jump' | 'block' | 'dash'
  | 'lp' | 'mp' | 'hp' | 'lk' | 'mk' | 'hk'
  | 'throw' | 'launcher' | 'special' | 'super';

interface FighterActionDef {
  action: FighterActionId;
  label: string;
  keyboard: string;
  /** Standard-mapping pad button (inputManager fight map), if any. */
  padButton?: number;
  padGlyph?: string;
  padName?: string;
}

// Pad indices mirror GamepadPoller's fight map exactly, so prompts can
// never drift from what the buttons actually do.
export const FIGHTER_ACTIONS: readonly FighterActionDef[] = Object.freeze([
  { action: 'move', label: 'Move', keyboard: 'A / D', padGlyph: 'Left stick / D-pad ←→', padName: 'Left stick or D-pad left/right' },
  { action: 'jump', label: 'Jump', keyboard: 'W', padButton: 12 },
  { action: 'block', label: 'Block (hold)', keyboard: 'Hold S', padButton: 4 },
  { action: 'dash', label: 'Dash', keyboard: 'Shift', padButton: 6 },
  { action: 'lp', label: 'Light Punch', keyboard: 'J', padButton: 2 },
  { action: 'mp', label: 'Medium Punch', keyboard: 'I', padButton: 3 },
  { action: 'hp', label: 'Heavy Punch', keyboard: 'K', padButton: 5 },
  { action: 'lk', label: 'Light Kick', keyboard: 'N', padButton: 0 },
  { action: 'mk', label: 'Medium Kick', keyboard: 'M', padButton: 1 },
  { action: 'hk', label: 'Heavy Kick', keyboard: ',', padButton: 7 },
  { action: 'throw', label: 'Throw (breaks block)', keyboard: 'U', padButton: 14 },
  { action: 'launcher', label: 'Breaker Slam', keyboard: 'X', padButton: 13 },
  { action: 'special', label: 'EX Sleeve Special (35% meter)', keyboard: 'L', padButton: 15 },
  { action: 'super', label: '5-Sleeves Super (100% meter)', keyboard: 'H', padButton: 11 },
]);

export interface FighterInputPrompt {
  action: FighterActionId;
  label: string;
  glyph: string;
  /** e.g. "□ (Square button) — Light Punch"; never glyph-only. */
  display: string;
  ariaLabel: string;
}

export function fighterInputPrompts(
  modality: FighterInputModality,
  family: ControllerFamily = 'generic',
): FighterInputPrompt[] {
  return FIGHTER_ACTIONS.map((def) => {
    if (modality === 'gamepad') {
      const prompt = def.padButton !== undefined
        ? buttonPrompt(family, def.padButton)
        : { glyph: def.padGlyph ?? 'Left stick', name: def.padName ?? 'Left stick' };
      return {
        action: def.action,
        label: def.label,
        glyph: prompt.glyph,
        display: prompt.glyph === prompt.name
          ? `${prompt.name} — ${def.label}`
          : `${prompt.glyph} (${prompt.name}) — ${def.label}`,
        ariaLabel: `${def.label}: ${prompt.name}`,
      };
    }
    if (modality === 'touch') {
      const glyph = def.action === 'move' ? 'Joystick' : `Tap ${def.label.split(' ')[0]}`;
      return {
        action: def.action, label: def.label, glyph,
        display: `${glyph} — ${def.label}`,
        ariaLabel: `${def.label}: on-screen touch control`,
      };
    }
    if (modality === 'mouse') {
      const glyph = def.action === 'move' ? 'A / D keys' : 'Click deck';
      return {
        action: def.action, label: def.label, glyph,
        display: def.action === 'move'
          ? `A / D keys — ${def.label} (mouse deck covers attacks)`
          : `Click the deck button — ${def.label}`,
        ariaLabel: `${def.label}: ${def.action === 'move' ? 'A and D keys' : 'click the on-screen deck button'}`,
      };
    }
    return {
      action: def.action, label: def.label, glyph: def.keyboard,
      display: `[${def.keyboard}] — ${def.label}`,
      ariaLabel: `${def.label}: ${def.keyboard} key`,
    };
  });
}

/**
 * Bracketed glyph for one action on the in-fight deck. Mouse/touch get no
 * bracket (the button itself is the control); keyboard/gamepad show the
 * active modality's real key/button glyph.
 */
export function fighterGlyph(
  action: FighterActionId,
  modality: FighterInputModality,
  family: ControllerFamily = 'generic',
): string {
  if (modality === 'mouse' || modality === 'touch') return '';
  const prompt = fighterInputPrompts(modality, family).find((p) => p.action === action);
  return prompt ? `[${prompt.glyph}]` : '';
}

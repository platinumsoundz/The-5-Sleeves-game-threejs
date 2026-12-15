// Exit guard (universal pause/title/quick-settings spec, platinum
// 2026-12-15): every exit action — pause Exit to Menu / Exit to Title
// Screen / Return to Guild, Quick Settings Exit Game / Return to
// Guild — saves first (App.saveBeforeExit), and asks for confirmation
// ONLY where unsaved progress is genuinely at risk: a live fighting
// match or an unbanked Arena Ladder / Boss Rush / Raid run. Story,
// customizer and menu exits save first, so they are one tap. Before
// this module the pause confirm covered mode 'fighting' only, and
// Quick Settings exits + pause Return to Guild never confirmed at
// all, so a live run could be abandoned by a single stray tap.
// Pure decisions only: no save, navigation or bridge side effects.

import type { GameMode } from '../types/game';

export const EXIT_ACTIONS = [
  'exit-menu', 'exit-title', 'exit-game', 'return-guild',
] as const;
export type ExitAction = (typeof EXIT_ACTIONS)[number];

export interface UnsavedExitRiskInput {
  mode: GameMode;
  /** Live fighting match with no winner yet. */
  matchLive?: boolean;
  /** Arena Ladder run started, rung result not banked. */
  arenaRunActive?: boolean;
  /** Boss Rush run started, results not banked. */
  bossRunActive?: boolean;
  /** Raid attempt started, results not banked. */
  raidRunActive?: boolean;
}

/**
 * True only where leaving now would lose progress that save-first
 * cannot preserve. Banked results / finished matches / story (saved
 * before exit) / customizer / menu are never at risk.
 */
export function unsavedExitRisk(input: UnsavedExitRiskInput): boolean {
  if (input.arenaRunActive || input.bossRunActive || input.raidRunActive) {
    return true;
  }
  if (input.mode === 'arena' || input.mode === 'boss-rush' || input.mode === 'raid') {
    return true;
  }
  return input.mode === 'fighting' && Boolean(input.matchLive);
}

export interface ExitConfirmStep {
  proceed: boolean;
  confirmRequired: boolean;
  /** Action now armed for its confirming second tap, if any. */
  armedAction: ExitAction | null;
  /** Save story progress before leaving (always, on proceed). */
  saveFirst: boolean;
}

/**
 * Per-action two-tap confirm: arming Exit Game must never let a first
 * tap on Return to Guild slip through. Unknown actions never proceed.
 * No risk -> proceed immediately (confirm only unsaved risk).
 */
export function exitConfirmStep(input: {
  armedAction?: ExitAction | null;
  action: string;
  atRisk: boolean;
}): ExitConfirmStep {
  const known = (EXIT_ACTIONS as readonly string[]).includes(input.action);
  if (!known) {
    return { proceed: false, confirmRequired: false, armedAction: null, saveFirst: false };
  }
  const action = input.action as ExitAction;
  if (input.atRisk && input.armedAction !== action) {
    return { proceed: false, confirmRequired: true, armedAction: action, saveFirst: false };
  }
  return { proceed: true, confirmRequired: false, armedAction: null, saveFirst: true };
}

// Controller glyphs + action labels (Xbox / PlayStation / generic), built
// on bindings.ts: prompts resolve the player's actual (possibly remapped)
// gamepad binding for each of the 22 actions, so a remap UI or HUD hint
// never shows a stale default. Platinum steer 2026-12-15: controllers work
// with glyphs + action labels — and never glyph-only: every prompt carries
// a text button name and the action label, so it stays readable for
// players who don't know the symbols and for screen readers.
//
// Pure: family detection takes the gamepad `id` string; the coordinator
// feeds navigator.getGamepads()[i].id and renders `display` (or glyph +
// label spans). Button indices are the standard mapping bindings.ts uses.

import {
  ACTION_LABELS,
  BINDING_ACTIONS,
  type BindingAction,
  type Bindings,
} from './bindings';

export type ControllerFamily = 'xbox' | 'playstation' | 'nintendo' | 'generic';

export const CONTROLLER_FAMILY_LABELS: Record<ControllerFamily, string> = {
  xbox: 'Xbox controller',
  playstation: 'PlayStation controller',
  nintendo: 'Nintendo controller',
  generic: 'Controller',
};

/**
 * Detect family from a Gamepad.id. Chrome/Firefox ids embed the USB
 * vendor/product ("Vendor: 045e" = Microsoft, "054c" = Sony) and often a
 * marketing name; Safari ids are bare names. Nintendo pads are matched
 * only on an explicit Nintendo/Switch/Joy-Con name or vendor 057e (a bare
 * "Pro Controller" stays generic) and labelled positionally, since their
 * A/B sit swapped vs Xbox. Anything else unrecognised falls back to
 * generic numbered buttons rather than wrong glyphs.
 */
export function detectControllerFamily(gamepadId: unknown): ControllerFamily {
  const id = String(gamepadId ?? '').toLowerCase();
  if (!id) return 'generic';
  if (/xbox|xinput|microsoft|vendor:\s*045e/.test(id)) return 'xbox';
  if (/dualsense|dualshock|playstation|sony|vendor:\s*054c/.test(id)) return 'playstation';
  if (/nintendo|switch|joy-?con|vendor:\s*057e/.test(id)) return 'nintendo';
  return 'generic';
}

interface ButtonName {
  glyph: string;
  /** Spoken/plain-text name, e.g. "A button", "Cross button", "Button 0". */
  name: string;
}

// Standard-mapping indices 0–17 (bindings.ts isButton range).
const XBOX_BUTTONS: readonly ButtonName[] = Object.freeze([
  { glyph: 'A', name: 'A button' },
  { glyph: 'B', name: 'B button' },
  { glyph: 'X', name: 'X button' },
  { glyph: 'Y', name: 'Y button' },
  { glyph: 'LB', name: 'Left bumper (LB)' },
  { glyph: 'RB', name: 'Right bumper (RB)' },
  { glyph: 'LT', name: 'Left trigger (LT)' },
  { glyph: 'RT', name: 'Right trigger (RT)' },
  { glyph: '⧉', name: 'View button' },
  { glyph: '☰', name: 'Menu button' },
  { glyph: 'LS', name: 'Left stick click (LS)' },
  { glyph: 'RS', name: 'Right stick click (RS)' },
  { glyph: 'D-pad ↑', name: 'D-pad up' },
  { glyph: 'D-pad ↓', name: 'D-pad down' },
  { glyph: 'D-pad ←', name: 'D-pad left' },
  { glyph: 'D-pad →', name: 'D-pad right' },
  { glyph: 'Ⓧ', name: 'Xbox button' },
  { glyph: 'Touchpad', name: 'Touchpad' },
]);

const PLAYSTATION_BUTTONS: readonly ButtonName[] = Object.freeze([
  { glyph: '✕', name: 'Cross button' },
  { glyph: '○', name: 'Circle button' },
  { glyph: '□', name: 'Square button' },
  { glyph: '△', name: 'Triangle button' },
  { glyph: 'L1', name: 'L1 button' },
  { glyph: 'R1', name: 'R1 button' },
  { glyph: 'L2', name: 'L2 trigger' },
  { glyph: 'R2', name: 'R2 trigger' },
  { glyph: 'Create', name: 'Create / Share button' },
  { glyph: 'Options', name: 'Options button' },
  { glyph: 'L3', name: 'Left stick click (L3)' },
  { glyph: 'R3', name: 'Right stick click (R3)' },
  { glyph: 'D-pad ↑', name: 'D-pad up' },
  { glyph: 'D-pad ↓', name: 'D-pad down' },
  { glyph: 'D-pad ←', name: 'D-pad left' },
  { glyph: 'D-pad →', name: 'D-pad right' },
  { glyph: 'PS', name: 'PlayStation button' },
  { glyph: 'Touchpad', name: 'Touchpad' },
]);

const NINTENDO_BUTTONS: readonly ButtonName[] = Object.freeze([
  // Standard mapping is positional: button 0 is the bottom face button,
  // which is B on Nintendo pads (A is right / button 1) — labelling by
  // position keeps prompts correct instead of falling back to generic.
  { glyph: 'B', name: 'B button' },
  { glyph: 'A', name: 'A button' },
  { glyph: 'Y', name: 'Y button' },
  { glyph: 'X', name: 'X button' },
  { glyph: 'L', name: 'L button' },
  { glyph: 'R', name: 'R button' },
  { glyph: 'ZL', name: 'ZL trigger' },
  { glyph: 'ZR', name: 'ZR trigger' },
  { glyph: '−', name: 'Minus button' },
  { glyph: '+', name: 'Plus button' },
  { glyph: 'L stick', name: 'Left stick click' },
  { glyph: 'R stick', name: 'Right stick click' },
  { glyph: 'D-pad ↑', name: 'D-pad up' },
  { glyph: 'D-pad ↓', name: 'D-pad down' },
  { glyph: 'D-pad ←', name: 'D-pad left' },
  { glyph: 'D-pad →', name: 'D-pad right' },
  { glyph: 'HOME', name: 'HOME button' },
  { glyph: 'Capture', name: 'Capture button' },
]);

const FAMILY_BUTTONS: Record<Exclude<ControllerFamily, 'generic'>, readonly ButtonName[]> = {
  xbox: XBOX_BUTTONS,
  playstation: PLAYSTATION_BUTTONS,
  nintendo: NINTENDO_BUTTONS,
};

function isButtonIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 17;
}

/**
 * Glyph + text name for one standard-mapping button. Generic (and any
 * out-of-table index) falls back to "Button N" for both, matching
 * bindings.formatBindingValue's numbering so remap rows agree.
 */
export function buttonPrompt(
  family: ControllerFamily,
  button: number,
): { glyph: string; name: string } {
  if (family !== 'generic' && isButtonIndex(button)) {
    const entry = FAMILY_BUTTONS[family][button];
    if (entry) return { ...entry };
  }
  const label = isButtonIndex(button) ? `Button ${button}` : 'Unbound';
  return { glyph: label, name: label };
}

// Movement is stick-only in bindings.ts (empty gamepad defaults); prompts
// say so instead of claiming "not bound".
const STICK_PROMPTS: Partial<Record<BindingAction, { glyph: string; name: string }>> = {
  forward: { glyph: 'Left stick ↑', name: 'Left stick up' },
  back: { glyph: 'Left stick ↓', name: 'Left stick down' },
  left: { glyph: 'Left stick ←', name: 'Left stick left' },
  right: { glyph: 'Left stick →', name: 'Left stick right' },
};

export interface ActionPrompt {
  action: BindingAction;
  /** e.g. "A", "✕", "RT", "Button 7", "Left stick ↑", "—" when unbound. */
  glyph: string;
  /** Text button name, e.g. "A button" — never empty, never glyph-only. */
  buttonName: string;
  /** From bindings.ACTION_LABELS, e.g. "Jump / get up". */
  actionLabel: string;
  bound: boolean;
  /** Ready-to-render "A (A button) — Jump / get up"; generic/stick/unbound
   *  forms drop the redundant parenthetical. */
  display: string;
  /** Screen-reader form: "Jump / get up: A button". */
  ariaLabel: string;
}

/** Prompt for one action from the player's current gamepad bindings. */
export function promptForAction(
  bindings: Bindings,
  action: BindingAction,
  family: ControllerFamily,
): ActionPrompt {
  const actionLabel = ACTION_LABELS[action];
  const stick = STICK_PROMPTS[action];
  const button = bindings.gamepad[action]?.[0];

  if (button === undefined && stick) {
    return {
      action, glyph: stick.glyph, buttonName: stick.name, actionLabel, bound: true,
      display: `${stick.glyph} — ${actionLabel}`,
      ariaLabel: `${actionLabel}: ${stick.name}`,
    };
  }
  if (button === undefined) {
    return {
      action, glyph: '—', buttonName: 'Not bound', actionLabel, bound: false,
      display: `Not bound — ${actionLabel}`,
      ariaLabel: `${actionLabel}: not bound`,
    };
  }
  const { glyph, name } = buttonPrompt(family, button);
  return {
    action, glyph, buttonName: name, actionLabel, bound: true,
    display: glyph === name
      ? `${name} — ${actionLabel}`
      : `${glyph} (${name}) — ${actionLabel}`,
    ariaLabel: `${actionLabel}: ${name}`,
  };
}

/** All 22 action prompts in bindings order, for a controls/help screen. */
export function allActionPrompts(
  bindings: Bindings,
  family: ControllerFamily,
): ActionPrompt[] {
  return BINDING_ACTIONS.map((action) => promptForAction(bindings, action, family));
}

/**
 * Universal interact prompt: engine labels are authored keyboard-first
 * ("[E] Revive Oscar…"). Render the same prompt for the active input —
 * touch gets a tappable "Tap · …" (the HUD prompt is a real button),
 * gamepad gets the player's actual remapped interact glyph + text name
 * (never glyph-only), keyboard keeps [E]. Labels without a leading
 * [E] (sealed/guidance prompts) pass through unchanged on every input.
 */
export function interactPromptLabel(
  label: string,
  activeInput: 'touch' | 'keyboard' | 'gamepad',
  bindings: Bindings,
  family: ControllerFamily,
): string {
  if (!label.startsWith('[E] ')) return label;
  const rest = label.slice(4);
  if (activeInput === 'touch') return `Tap · ${rest}`;
  if (activeInput === 'gamepad') {
    const prompt = promptForAction(bindings, 'interact', family);
    return prompt.bound
      ? `${prompt.glyph} (${prompt.buttonName}) · ${rest}`
      : `Interact (not bound) · ${rest}`;
  }
  return label;
}

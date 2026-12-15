// Remappable keyboard + gamepad bindings (22 actions), ported from the 3D
// game's src/bindings.js. Movement sticks stay fixed (left move, right
// look); every button/action here can be rebound. Pure + storage-injected
// so it is unit-testable without a browser.
//
// Defaults are THIS game's taught controls (onboardingCards/tutorial/HUD:
// J melee, K Sleeve cast, E interact, ; guard, Tab weapon, M map, , mount,
// gamepad X melee / Y cast / B interact / LB guard), not the donor's —
// wiring the donor defaults would have silently remapped every control the
// tutorial teaches. Three.js is the universal-UI reference implementation,
// so other games converge on these defaults. Wired 2026-12-15 via the
// translate* helpers below: hosts translate a physical code/button to the
// canonical default code/button for its bound action before their existing
// fixed-mapping logic, so story, fighting, movement and guard all honour a
// rebind with no second input path to drift.

/** Namespaced for this game (donor: 'five-sleeves.bindings.v1') so the two
 * games never share a key if they are ever served from one origin. */
export const BINDINGS_KEY = 'sleeves-threejs.bindings.v1';

export const BINDING_ACTIONS = [
  'forward', 'back', 'left', 'right', 'attack', 'sleeve', 'jump', 'guard', 'sprint',
  'aim', 'crouch', 'interact', 'confirm', 'menu', 'map',
  'weaponPrev', 'weaponNext', 'menuUp', 'menuDown', 'heal', 'mount', 'fish',
] as const;

export type BindingAction = (typeof BINDING_ACTIONS)[number];
export type BindingDevice = 'keyboard' | 'gamepad';

export const ACTION_LABELS: Record<BindingAction, string> = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right',
  attack: 'Attack / unarmed combo', sleeve: 'Sleeve cast / pulse', jump: 'Jump / get up',
  guard: 'Guard / dodge / parry', sprint: 'Sprint', aim: 'Dash / lock-on (mouse aim on PC)',
  crouch: 'Crouch / slide / glide', interact: 'Interact / use', confirm: 'Confirm', menu: 'Menu / pause',
  map: 'Map', weaponPrev: 'Previous weapon', weaponNext: 'Next weapon',
  menuUp: 'Menu navigation up', menuDown: 'Menu navigation down', heal: 'Use field kit',
  mount: 'Summon / dismount ride', fish: 'Fish at a pond or spring',
};

/** KeyboardEvent.code values. Empty = deliberately unbound by default
 * (aim/dash is R, menuUp/menuDown are arrows via forward/back). */
export const DEFAULT_KEYBOARD: Readonly<Record<BindingAction, readonly string[]>> = Object.freeze({
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  attack: ['KeyJ'], sleeve: ['KeyK'], jump: ['Space'], guard: ['Semicolon'],
  sprint: ['ShiftLeft', 'ShiftRight'], aim: ['KeyR'],
  crouch: ['ControlLeft', 'ControlRight'], interact: ['KeyE'],
  confirm: ['Enter'], menu: ['Escape'], map: ['KeyM'],
  weaponPrev: ['BracketLeft'], weaponNext: ['Tab', 'BracketRight'], menuUp: [], menuDown: [],
  heal: ['KeyH'], mount: ['Comma'], fish: ['Digit0'],
});

/** Standard-mapping gamepad button indices. Movement actions are stick-only
 * (empty); mount/fish ship unbound, exactly as in the donor. */
export const DEFAULT_GAMEPAD: Readonly<Record<BindingAction, readonly number[]>> = Object.freeze({
  forward: [], back: [], left: [], right: [],
  attack: [2], sleeve: [3], jump: [0], guard: [4], sprint: [10], aim: [6],
  crouch: [11], interact: [1], confirm: [], menu: [9], map: [8],
  weaponPrev: [], weaponNext: [], menuUp: [12], menuDown: [13], heal: [],
  mount: [], fish: [],
});

export interface Bindings {
  keyboard: Record<BindingAction, string[]>;
  gamepad: Record<BindingAction, number[]>;
}

/** Minimal storage surface (localStorage satisfies this). */
export interface BindingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const isKey = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 24;
const isButton = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 17;

export function isBindingAction(value: unknown): value is BindingAction {
  return typeof value === 'string' && (BINDING_ACTIONS as readonly string[]).includes(value);
}

function sanitizeDevice<T extends string | number>(
  raw: unknown,
  defaults: Readonly<Record<BindingAction, readonly T[]>>,
  isValid: (value: unknown) => value is T,
): Record<BindingAction, T[]> {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = {} as Record<BindingAction, T[]>;
  const owners = new Map<T, BindingAction>();

  // Explicit user bindings win over another action's default, so a remapped
  // d-pad or button is never silently stolen back by the action that ships
  // with it by default.
  for (const action of BINDING_ACTIONS) {
    const list: T[] = [];
    for (const value of Array.isArray(source[action]) ? source[action] : []) {
      if (!isValid(value) || owners.has(value) || list.includes(value)) continue;
      list.push(value);
      owners.set(value, action);
    }
    out[action] = list;
  }

  // Fill anything still unbound from defaults, in action order, skipping
  // values already taken. Actions whose defaults are all taken (or empty)
  // stay unbound rather than double-binding.
  for (const action of BINDING_ACTIONS) {
    if (out[action].length || !defaults[action].length) continue;
    for (const value of defaults[action]) {
      if (!isValid(value) || owners.has(value)) continue;
      out[action].push(value);
      owners.set(value, action);
    }
  }
  return out;
}

/** Coerce any persisted/corrupt value into a complete, conflict-free set. */
export function sanitizeBindings(raw: unknown = {}): Bindings {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    keyboard: sanitizeDevice(source.keyboard, DEFAULT_KEYBOARD, isKey),
    gamepad: sanitizeDevice(source.gamepad, DEFAULT_GAMEPAD, isButton),
  };
}

export function defaultBindings(): Bindings {
  return sanitizeBindings();
}

export function loadBindings(storage: BindingsStorage | null | undefined): Bindings {
  try {
    return sanitizeBindings(JSON.parse(storage?.getItem(BINDINGS_KEY) || '{}'));
  } catch {
    return sanitizeBindings();
  }
}

export function saveBindings(
  storage: BindingsStorage | null | undefined,
  bindings: unknown,
): Bindings {
  const safe = sanitizeBindings(bindings);
  try {
    storage?.setItem(BINDINGS_KEY, JSON.stringify(safe));
  } catch {
    // Blocked/full storage must never block play.
  }
  return safe;
}

/**
 * Rebind one action to a single key/button. On conflict the previous owner
 * receives this action's old primary binding (swap) instead of silently
 * losing its input; if this action had none, the previous owner is left
 * unbound (its default is taken, so sanitize will not resurrect it).
 * Invalid action/device/value returns the sanitised input unchanged.
 */
export function rebind(
  bindings: unknown,
  device: BindingDevice,
  action: BindingAction,
  value: string | number,
): Bindings {
  const next = sanitizeBindings(bindings);
  if (!isBindingAction(action) || (device !== 'keyboard' && device !== 'gamepad')) return next;
  if (device === 'keyboard' ? !isKey(value) : !isButton(value)) return next;

  const table = next[device] as Record<BindingAction, (string | number)[]>;
  const previousOwner = BINDING_ACTIONS.find((key) => table[key].includes(value));
  if (previousOwner && previousOwner !== action) {
    const displaced = table[action][0];
    table[previousOwner] = displaced === undefined ? [] : [displaced];
  }
  table[action] = [value];
  return sanitizeBindings(next);
}

/** Reverse lookup for the engine's keydown handler. */
export function keyboardActionForCode(bindings: Bindings, code: string): BindingAction | null {
  if (!isKey(code)) return null;
  return BINDING_ACTIONS.find((action) => bindings.keyboard[action].includes(code)) ?? null;
}

/** Reverse lookup for the gamepad poller. */
export function gamepadActionForButton(bindings: Bindings, button: number): BindingAction | null {
  if (!isButton(button)) return null;
  return BINDING_ACTIONS.find((action) => bindings.gamepad[action].includes(button)) ?? null;
}

/** Short human label for a binding value, for a remap UI row. */
export function formatBindingValue(device: BindingDevice, value: string | number): string {
  if (device === 'gamepad') return `Button ${value}`;
  return String(value)
    .replace(/^Key/, '')
    .replace(/^Digit/, '')
    .replace(/^Arrow/, '')
    .replace(/Left$/, ' (left)')
    .replace(/Right$/, ' (right)');
}

// --- Host translation (the wiring) ------------------------------------------
// Hosts keep their existing fixed-mapping logic and translate each physical
// input to the canonical (default) code/button of the action it is bound
// to. A physical input bound to an action whose canonical slot is empty
// (gamepad weapon/heal/mount/fish/confirm, keyboard menuUp/menuDown)
// translates to null here; the gamepad poller emits those actions directly
// instead. A canonical code/button that the player has rebound away also
// translates to null, so the old key really stops working. Anything else
// (domain digits, consumables, camera, party orders…) passes through.

const CANONICAL_KEYBOARD = new Set(Object.values(DEFAULT_KEYBOARD).flat());
const CANONICAL_GAMEPAD = new Set(Object.values(DEFAULT_GAMEPAD).flat());

export function translateKeyboardCode(bindings: Bindings, code: string): string | null {
  const action = keyboardActionForCode(bindings, code);
  if (action) return DEFAULT_KEYBOARD[action][0] ?? null;
  return CANONICAL_KEYBOARD.has(code) ? null : code;
}

export function translateGamepadButton(bindings: Bindings, button: number): number | null {
  const action = gamepadActionForButton(bindings, button);
  if (action) return DEFAULT_GAMEPAD[action][0] ?? null;
  return CANONICAL_GAMEPAD.has(button) ? null : button;
}

/** Window event hosts dispatch after saving bindings so live hosts reload. */
export const BINDINGS_CHANGED_EVENT = 'sleeves-bindings-changed';

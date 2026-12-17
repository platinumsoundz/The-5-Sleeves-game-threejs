// @ts-nocheck — descriptor/settings port shared with the JS games; see header below.
/*
 * phone-controller-layout — layout descriptor + guest customization
 * for the phone-controller page (2026-12-17).
 *
 * The descriptor is the single source for what this game's phone pad
 * shows: clusters/controls labelled to match the in-game touch
 * layout, the movement kind (D-pad/joystick swap, dual stick where
 * the game has a camera stick), and the physical-gamepad mapping.
 * Descriptor button ids are a subset of the existing pad protocol
 * vocabulary, so Guild-hub and direct-pairing hosts need no change.
 *
 * Settings (movement swap, side swap, sensitivity, deadzone, curve,
 * vibration, motion tilt, button size/opacity, invert camera Y) are
 * guest-local presentation/input shaping only: they persist in
 * localStorage profiles on the phone, never reach accounts, saves,
 * tokens or the host, and cannot unlock anything.
 *
 * Gamepad passthrough: a pad plugged into / paired with the phone
 * (e.g. GameSir over USB-C or Bluetooth) is read through the Gamepad
 * API and merged into the same snapshot the touch controls send, so
 * the host sees one ordinary guest controller. Browsers only expose
 * a pad after a button press on it; standard mapping is assumed
 * (GameSir XInput/Android modes report it), with the same indices
 * used as a fallback for non-standard mapping.
 */
export const PHONE_LAYOUT_DESCRIPTOR = Object.freeze({
  "version": 1,
  "game": "sleeves",
  "layoutId": "sleeves-three-dual-stick",
  "title": "Three.js 3D \u2014 Dual stick / camera",
  "defaultMovement": "joystick",
  "movement": {
    "kind": "dual-stick",
    "label": "Move + Camera",
    "axes": [
      "moveX",
      "moveY"
    ],
    "cameraAxes": [
      "camX",
      "camY"
    ],
    "swap": [
      "joystick",
      "dpad"
    ]
  },
  "clusters": [
    {
      "id": "sticks",
      "label": "Sticks",
      "side": "both",
      "controls": [
        {
          "id": "move",
          "label": "Move",
          "kind": "stick",
          "ariaLabel": "Move stick (left)"
        },
        {
          "id": "camera",
          "label": "Camera",
          "kind": "stick",
          "ariaLabel": "Camera stick (right)"
        }
      ]
    },
    {
      "id": "actions",
      "label": "Actions",
      "side": "right",
      "controls": [
        {
          "id": "jump",
          "label": "Jump",
          "kind": "button",
          "ariaLabel": "Jump"
        },
        {
          "id": "attack",
          "label": "Attack",
          "kind": "button",
          "sublabel": "ATK",
          "ariaLabel": "Melee combo attack"
        },
        {
          "id": "cast",
          "label": "Cast",
          "kind": "button",
          "sublabel": "SLEEVE",
          "ariaLabel": "Use Sleeve ability"
        },
        {
          "id": "dash",
          "label": "Dash",
          "kind": "button",
          "ariaLabel": "Dash"
        },
        {
          "id": "block",
          "label": "Block",
          "kind": "button",
          "sublabel": "BLK",
          "ariaLabel": "Hold to block"
        },
        {
          "id": "sprint",
          "label": "Sprint",
          "kind": "button",
          "sublabel": "RUN",
          "ariaLabel": "Hold to run"
        },
        {
          "id": "interact",
          "label": "Interact",
          "kind": "button",
          "sublabel": "USE",
          "ariaLabel": "Use, talk, loot or drive"
        },
        {
          "id": "pause",
          "label": "Pause",
          "kind": "button",
          "ariaLabel": "Pause"
        }
      ]
    }
  ],
  "gamepad": {
    "axes": {
      "move": [
        0,
        1
      ],
      "camera": [
        2,
        3
      ]
    },
    "dpadButtons": [
      12,
      13,
      14,
      15
    ],
    "buttons": {
      "0": "jump",
      "1": "dash",
      "2": "attack",
      "3": "cast",
      "4": "block",
      "5": "sprint",
      "6": "interact",
      "7": "attack",
      "8": "pause",
      "9": "start",
      "10": "sprint",
      "11": "interact"
    },
    "note": "Left stick move, right stick camera, D-pad move; A Jump, B Dash, X/RT Attack, Y Cast, LB Block, RB/L3 Sprint, LT/R3 Interact."
  },
  "touchParity": [
    "Matches TouchControls story pad subset: ATK/SLEEVE/JUMP/DASH/RUN/USE (+ Block/Pause), camera is the second stick.",
    "FIRE/FISH/SLIDE and fighting-mode LP..HK touch buttons are not in the pad protocol and are not sent."
  ]
});

export const PHONE_CURVES = Object.freeze(['linear', 'soft', 'aggressive', 's-curve']);
export const PHONE_MOTION_MODES = Object.freeze(['off', 'tilt-move', 'tilt-camera']);
export const PHONE_MOVEMENT_MODES = Object.freeze(['dpad', 'joystick']);
export const PHONE_PROFILE_STORAGE_KEY =
  `sleeves.phonePad.${PHONE_LAYOUT_DESCRIPTOR.layoutId}.profiles.v1`;

export const PHONE_SETTINGS_DEFAULTS = Object.freeze({
  profile: 'Default',
  movementMode: PHONE_LAYOUT_DESCRIPTOR.defaultMovement,
  swapSides: false,
  sensitivity: 1,
  deadzone: 0.12,
  curve: 'linear',
  vibration: true,
  motion: 'off',
  buttonScale: 1,
  opacity: 1,
  invertCameraY: false,
});

const clamp = (value, min, max, fallback) => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const cleanProfileName = (value) => {
  const name = String(value ?? '').replace(/[^\w \-']/g, '').trim().slice(0, 24);
  return name || PHONE_SETTINGS_DEFAULTS.profile;
};

/** Sanitise persisted/forged settings; unknown values -> defaults. */
export function normalizePhoneSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const d = PHONE_SETTINGS_DEFAULTS;
  return Object.freeze({
    profile: cleanProfileName(source.profile),
    movementMode: PHONE_MOVEMENT_MODES.includes(source.movementMode)
      ? source.movementMode : d.movementMode,
    swapSides: source.swapSides === true,
    sensitivity: clamp(source.sensitivity, 0.4, 2, d.sensitivity),
    deadzone: clamp(source.deadzone, 0, 0.4, d.deadzone),
    curve: PHONE_CURVES.includes(source.curve) ? source.curve : d.curve,
    vibration: source.vibration !== false,
    motion: PHONE_MOTION_MODES.includes(source.motion) ? source.motion : d.motion,
    buttonScale: clamp(source.buttonScale, 0.8, 1.4, d.buttonScale),
    opacity: clamp(source.opacity, 0.5, 1, d.opacity),
    invertCameraY: source.invertCameraY === true,
  });
}

/** Issues with a descriptor vs the wire vocabulary ([] = valid). */
export function validatePhoneLayoutDescriptor(descriptor, allowedButtons, allowedAxes) {
  const issues = [];
  if (!descriptor || typeof descriptor !== 'object') return ['descriptor missing'];
  const buttons = new Set(allowedButtons ?? []);
  const axes = new Set(allowedAxes ?? []);
  const seen = new Set();
  for (const cluster of descriptor.clusters ?? []) {
    for (const control of cluster.controls ?? []) {
      if (seen.has(control.id)) issues.push(`duplicate control ${control.id}`);
      seen.add(control.id);
      if (!control.label?.trim()) issues.push(`control ${control.id} unlabelled`);
      if (control.kind === 'button' && buttons.size && !buttons.has(control.id)) {
        issues.push(`button ${control.id} not in pad protocol`);
      }
    }
  }
  for (const axis of [...(descriptor.movement?.axes ?? []),
    ...(descriptor.movement?.cameraAxes ?? [])]) {
    if (axes.size && !axes.has(axis)) issues.push(`axis ${axis} not in pad protocol`);
  }
  for (const button of Object.values(descriptor.gamepad?.buttons ?? {})) {
    if (buttons.size && !buttons.has(button)) {
      issues.push(`gamepad button ${button} not in pad protocol`);
    }
  }
  if (!PHONE_MOVEMENT_MODES.includes(descriptor.defaultMovement)) {
    issues.push('defaultMovement must be dpad or joystick');
  }
  return issues;
}

function curveMagnitude(magnitude, curve) {
  if (curve === 'soft') return magnitude ** 1.6;        // finer centre
  if (curve === 'aggressive') return magnitude ** 0.6;  // faster ramp
  if (curve === 's-curve') return magnitude * magnitude * (3 - 2 * magnitude);
  return magnitude;
}

/**
 * Shape one stick pair: radial deadzone (rescaled so full tilt still
 * reaches 1), response curve, sensitivity, clamped to the unit disc.
 */
export function shapeAxisPair(x, y, rawSettings) {
  const settings = normalizePhoneSettings(rawSettings);
  let dx = clamp(x, -1, 1, 0);
  let dy = clamp(y, -1, 1, 0);
  const magnitude = Math.hypot(dx, dy);
  if (magnitude <= settings.deadzone || magnitude === 0) return { x: 0, y: 0 };
  const rescaled = Math.min(1, (magnitude - settings.deadzone) / (1 - settings.deadzone));
  const shaped = Math.min(1, curveMagnitude(rescaled, settings.curve) * settings.sensitivity);
  dx = (dx / magnitude) * shaped;
  dy = (dy / magnitude) * shaped;
  return { x: Math.round(dx * 1000) / 1000, y: Math.round(dy * 1000) / 1000 };
}

/** Shape every axis pair present on a pad snapshot. Pure; clones. */
export function shapePadInput(input, rawSettings, options = {}) {
  const settings = normalizePhoneSettings(rawSettings);
  const axes = { ...(input?.axes ?? {}) };
  const pair = (xKey, yKey, invertY = false) => {
    if (!(xKey in axes) && !(yKey in axes)) return;
    const shaped = shapeAxisPair(axes[xKey] ?? 0,
      (axes[yKey] ?? 0) * (invertY ? -1 : 1), settings);
    axes[xKey] = shaped.x;
    axes[yKey] = shaped.y;
  };
  /* D-pad movement is digital: sensitivity/deadzone/curve shape
     analogue sticks, gamepad axes and tilt, never a held direction
     (a low sensitivity must not drop it under the host threshold). */
  if (!options.digitalMove) pair('moveX', 'moveY');
  pair('camX', 'camY', settings.invertCameraY);
  if ('steer' in axes) axes.steer = shapeAxisPair(axes.steer, 0, settings).x;
  if ('throttle' in axes) axes.throttle = shapeAxisPair(0, axes.throttle, settings).y;
  return { axes, buttons: { ...(input?.buttons ?? {}) } };
}

/**
 * Device-orientation tilt -> stick axes. ~25 degrees of tilt from the
 * calibration pose is full deflection; deadzone/curve/sensitivity are
 * applied later by shapePadInput. Returns null when motion is off.
 */
export function motionToAxes(orientation, rawSettings, calibration = {}) {
  const settings = normalizePhoneSettings(rawSettings);
  if (settings.motion === 'off' || !orientation) return null;
  const gamma = clamp(orientation.gamma, -90, 90, 0) - clamp(calibration.gamma, -90, 90, 0);
  const beta = clamp(orientation.beta, -180, 180, 0) - clamp(calibration.beta, -180, 180, 0);
  const x = clamp(gamma / 25, -1, 1, 0);
  const y = clamp(beta / 25, -1, 1, 0);
  return settings.motion === 'tilt-camera'
    ? { camX: x, camY: y } : { moveX: x, moveY: y };
}

/** iOS needs an explicit grant; elsewhere orientation just works. */
export async function requestMotionPermission(windowRef) {
  const ctor = windowRef?.DeviceOrientationEvent;
  if (typeof ctor?.requestPermission !== 'function') return true;
  try { return (await ctor.requestPermission()) === 'granted'; }
  catch { return false; }
}

/* --- Physical gamepad passthrough (GameSir USB-C / Bluetooth) --- */

export function isGameSirPad(pad) {
  return /gamesir/i.test(String(pad?.id ?? ''));
}

/** Best-effort transport guess from the Gamepad id string. */
export function gamepadConnectionKind(pad) {
  const id = String(pad?.id ?? '').toLowerCase();
  if (/bluetooth|ble|wireless/.test(id)) return 'bluetooth';
  if (/usb|wired|vendor:.*product:/.test(id)) return 'usb';
  return 'unknown';
}

export function describeGamepad(pad) {
  if (!pad?.connected) return null;
  return Object.freeze({
    id: String(pad.id ?? 'Gamepad'),
    index: pad.index ?? 0,
    mapping: pad.mapping || 'non-standard',
    gameSir: isGameSirPad(pad),
    connection: gamepadConnectionKind(pad),
  });
}

/** Prefer a connected GameSir, else the first connected pad. */
export function pickGamepad(pads) {
  const connected = [...(pads ?? [])].filter((pad) => pad?.connected);
  return connected.find(isGameSirPad) ?? connected[0] ?? null;
}

const padButtonDown = (pad, index) => {
  const button = pad?.buttons?.[index];
  return Boolean(button?.pressed || (button?.value ?? 0) > 0.5);
};

/**
 * Merge a physical pad into a touch snapshot: per stick pair the
 * stronger deflection wins, D-pad drives movement, descriptor
 * gamepad buttons OR into the snapshot. Pure; clones the base.
 */
export function mergeGamepadInput(baseInput, pad, rawSettings, options = {}) {
  const shaped = shapePadInput(baseInput, rawSettings, options);
  if (!pad?.connected) return shaped;
  const settings = normalizePhoneSettings(rawSettings);
  const map = PHONE_LAYOUT_DESCRIPTOR.gamepad;
  const axis = (index) => clamp(pad.axes?.[index], -1, 1, 0);
  const mergePair = (xKey, yKey, indices, invertY = false) => {
    if (!indices || (!(xKey in shaped.axes) && !(yKey in shaped.axes))) return;
    const fromPad = shapeAxisPair(axis(indices[0]),
      axis(indices[1]) * (invertY ? -1 : 1), settings);
    if (Math.hypot(fromPad.x, fromPad.y)
        >= Math.hypot(shaped.axes[xKey] ?? 0, shaped.axes[yKey] ?? 0)) {
      shaped.axes[xKey] = fromPad.x;
      shaped.axes[yKey] = fromPad.y;
    }
  };
  mergePair('moveX', 'moveY', map.axes.move);
  mergePair('camX', 'camY', map.axes.camera, settings.invertCameraY);
  const [up, down, left, right] = map.dpadButtons;
  if (padButtonDown(pad, left)) shaped.axes.moveX = -1;
  if (padButtonDown(pad, right)) shaped.axes.moveX = 1;
  if (padButtonDown(pad, up)) shaped.axes.moveY = -1;
  if (padButtonDown(pad, down)) shaped.axes.moveY = 1;
  for (const [index, name] of Object.entries(map.buttons)) {
    if (padButtonDown(pad, Number(index)) && name in shaped.buttons) {
      shaped.buttons[name] = true;
    }
  }
  return shaped;
}

/* --- Profile persistence (phone-local only) --- */

const defaultStorage = () => {
  try { return globalThis.localStorage ?? null; } catch { return null; }
};

/** { active, profiles: { name: settings } }; corrupt data -> defaults. */
export function loadPhoneProfiles(storage = defaultStorage()) {
  const fallback = { active: PHONE_SETTINGS_DEFAULTS.profile, profiles: {} };
  try {
    const parsed = JSON.parse(storage?.getItem(PHONE_PROFILE_STORAGE_KEY) ?? 'null');
    if (!parsed || typeof parsed !== 'object') return fallback;
    const profiles = {};
    for (const [name, settings] of Object.entries(parsed.profiles ?? {})) {
      profiles[cleanProfileName(name)] = normalizePhoneSettings(
        { ...settings, profile: name });
    }
    const active = cleanProfileName(parsed.active);
    return { active: profiles[active] ? active : fallback.active, profiles };
  } catch { return fallback; }
}

export function persistPhoneSettings(rawSettings, storage = defaultStorage()) {
  const settings = normalizePhoneSettings(rawSettings);
  const store = loadPhoneProfiles(storage);
  store.profiles[settings.profile] = settings;
  store.active = settings.profile;
  try {
    storage?.setItem(PHONE_PROFILE_STORAGE_KEY, JSON.stringify(store));
  } catch { /* private mode / quota: settings still apply this session */ }
  return settings;
}

export function loadPhoneSettings(storage = defaultStorage()) {
  const store = loadPhoneProfiles(storage);
  return store.profiles[store.active]
    ?? normalizePhoneSettings({ profile: store.active });
}

/** Vibrate if enabled (and the phone supports it). */
export function vibratePhone(rawSettings, pattern = 12, navigatorRef = undefined) {
  const settings = normalizePhoneSettings(rawSettings);
  const nav = navigatorRef ?? globalThis.navigator;
  if (!settings.vibration) return false;
  try { return nav?.vibrate?.(pattern) === true; } catch { return false; }
}

/** Apply size/opacity/swap presentation vars to the pad container. */
export function applyPhoneLayoutCustomization(element, rawSettings) {
  const settings = normalizePhoneSettings(rawSettings);
  if (element) {
    element.dataset.movementMode = settings.movementMode;
    element.dataset.swapSides = String(settings.swapSides);
    element.style?.setProperty('--pad-button-scale', String(settings.buttonScale));
    element.style?.setProperty('--pad-opacity', String(settings.opacity));
  }
  return settings;
}

/**
 * Pointer joystick for the D-pad<->joystick swap: radial clamp, nub
 * follows, snap back on release. onAxes({x, y}) on every change.
 */
export function bindJoystick(element, onAxes) {
  if (!element) return () => {};
  const nub = element.querySelector?.('.nub');
  let pointerId = null;
  const emit = (x, y) => onAxes?.({ x, y });
  const update = (event) => {
    const rect = element.getBoundingClientRect();
    let dx = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    let dy = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const length = Math.hypot(dx, dy);
    if (length > 1) { dx /= length; dy /= length; }
    if (nub) {
      nub.style.transform =
        `translate(calc(-50% + ${dx * rect.width * 0.28}px), calc(-50% + ${dy * rect.height * 0.28}px))`;
    }
    emit(Math.round(dx * 1000) / 1000, Math.round(dy * 1000) / 1000);
  };
  const release = (event) => {
    if (pointerId !== event.pointerId) return;
    pointerId = null;
    if (nub) nub.style.transform = 'translate(-50%,-50%)';
    emit(0, 0);
  };
  const down = (event) => {
    event.preventDefault();
    pointerId = event.pointerId;
    element.setPointerCapture?.(event.pointerId);
    update(event);
  };
  const move = (event) => { if (pointerId === event.pointerId) update(event); };
  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
  return () => {
    element.removeEventListener('pointerdown', down);
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerup', release);
    element.removeEventListener('pointercancel', release);
  };
}

/**
 * Build the Customize controls into `root` from the descriptor and
 * persisted profiles. onChange(settings) fires on every edit (already
 * persisted). Returns { getSettings, setGamepadStatus }.
 */
export function mountPhoneControllerSettings(root, { onChange, storage } = {}) {
  if (!root) return { getSettings: () => loadPhoneSettings(storage), setGamepadStatus: () => {} };
  let settings = loadPhoneSettings(storage);
  const store = loadPhoneProfiles(storage);
  const profileNames = [...new Set([settings.profile, ...Object.keys(store.profiles)])];
  const options = (values, current) => values.map((value) =>
    `<option value="${value}"${value === current ? ' selected' : ''}>${value}</option>`).join('');
  root.innerHTML = `
    <div class="pad-settings" style="display:grid;gap:8px">
      <p class="note" style="margin:0">${PHONE_LAYOUT_DESCRIPTOR.title} layout.
        Settings save on this phone only.</p>
      <label>Profile
        <select data-padset="profileSelect">${options(profileNames, settings.profile)}</select>
        <input data-padset="profileName" type="text" maxlength="24"
          value="${settings.profile}" aria-label="Profile name" style="text-transform:none;letter-spacing:normal;width:10em">
        <button type="button" data-padset="saveProfile">Save profile</button>
      </label>
      <label>Movement
        <select data-padset="movementMode">
          <option value="dpad"${settings.movementMode === 'dpad' ? ' selected' : ''}>D-pad</option>
          <option value="joystick"${settings.movementMode === 'joystick' ? ' selected' : ''}>Joystick</option>
        </select>
      </label>
      <label><input data-padset="swapSides" type="checkbox"${settings.swapSides ? ' checked' : ''}>
        Swap sides (left-handed)</label>
      <label>Sensitivity <input data-padset="sensitivity" type="range" min="0.4" max="2" step="0.05" value="${settings.sensitivity}"></label>
      <label>Deadzone <input data-padset="deadzone" type="range" min="0" max="0.4" step="0.01" value="${settings.deadzone}"></label>
      <label>Curve <select data-padset="curve">${options(PHONE_CURVES, settings.curve)}</select></label>
      <label><input data-padset="vibration" type="checkbox"${settings.vibration ? ' checked' : ''}> Vibration</label>
      <label>Motion tilt <select data-padset="motion">${options(PHONE_MOTION_MODES, settings.motion)}</select></label>
      <label>Button size <input data-padset="buttonScale" type="range" min="0.8" max="1.4" step="0.05" value="${settings.buttonScale}"></label>
      <label>Opacity <input data-padset="opacity" type="range" min="0.5" max="1" step="0.05" value="${settings.opacity}"></label>
      <label><input data-padset="invertCameraY" type="checkbox"${settings.invertCameraY ? ' checked' : ''}> Invert camera Y</label>
      <p class="note" data-padset="gamepadStatus" role="status" style="margin:0">
        GameSir / gamepad: connect by USB-C or Bluetooth, then press any
        pad button — it passes through this phone to the game.</p>
    </div>`;
  const field = (name) => root.querySelector(`[data-padset="${name}"]`);
  const collect = () => normalizePhoneSettings({
    profile: field('profileName').value,
    movementMode: field('movementMode').value,
    swapSides: field('swapSides').checked,
    sensitivity: field('sensitivity').value,
    deadzone: field('deadzone').value,
    curve: field('curve').value,
    vibration: field('vibration').checked,
    motion: field('motion').value,
    buttonScale: field('buttonScale').value,
    opacity: field('opacity').value,
    invertCameraY: field('invertCameraY').checked,
  });
  const apply = (next, { persist = true } = {}) => {
    settings = persist ? persistPhoneSettings(next, storage) : normalizePhoneSettings(next);
    onChange?.(settings);
  };
  root.addEventListener('change', (event) => {
    if (event.target === field('profileSelect')) {
      const picked = loadPhoneProfiles(storage).profiles[event.target.value];
      if (picked) {
        field('profileName').value = picked.profile;
        field('movementMode').value = picked.movementMode;
        field('swapSides').checked = picked.swapSides;
        field('sensitivity').value = picked.sensitivity;
        field('deadzone').value = picked.deadzone;
        field('curve').value = picked.curve;
        field('vibration').checked = picked.vibration;
        field('motion').value = picked.motion;
        field('buttonScale').value = picked.buttonScale;
        field('opacity').value = picked.opacity;
        field('invertCameraY').checked = picked.invertCameraY;
        apply(picked);
        return;
      }
    }
    apply(collect());
  });
  root.addEventListener('input', (event) => {
    if (event.target?.type === 'range') apply(collect());
  });
  field('saveProfile').addEventListener('click', () => apply(collect()));
  let lastGamepadStatus = '';
  return {
    getSettings: () => settings,
    setGamepadStatus(text) {
      if (text === lastGamepadStatus) return;
      lastGamepadStatus = text;
      const el = field('gamepadStatus');
      if (el) el.textContent = text;
    },
  };
}

/** Human status line for a (possibly absent) physical pad. */
export function gamepadStatusText(pad) {
  const described = describeGamepad(pad);
  if (!described) {
    return 'GameSir / gamepad: connect by USB-C or Bluetooth, then press any '
      + 'pad button — it passes through this phone to the game.';
  }
  const kind = described.connection === 'usb' ? 'USB-C'
    : described.connection === 'bluetooth' ? 'Bluetooth' : 'connected';
  return `Gamepad passthrough on: ${described.id} (${kind}, ${described.mapping} mapping). `
    + PHONE_LAYOUT_DESCRIPTOR.gamepad.note;
}

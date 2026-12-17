/**
 * splitscreen.ts — local co-op slots, split viewports and the
 * `guild.controllers` bridge contract (2026-12-17).
 *
 * Architecture: The Guild hub owns controllers and player slots
 * (profiles, colours, element, input source, phone pairing). When a
 * game runs inside the Guild it receives slot state + per-slot input
 * over `guild.controllers` v1 postMessages (exact Guild origin +
 * parent window, enforced in guildBridge.ts). Standalone, the game
 * falls back to its own pairing panel and default slot profiles.
 * Either way this module is the single pure definition of slots,
 * layout geometry and split quality scaling, mirrored in the legacy
 * 3D game (src/splitscreen.js) and the Guild (src/lib/guildControllers.ts).
 *
 * Canon: a new operative chooses one of Wind/Water/Earth/Fire. Dark
 * (Kael-only) and Cipher (Ajaye-only) are never slot elements.
 */
import {
  PAD_AXES, PAD_BUTTONS, neutralPadInput,
  type PadButton, type PadInput,
} from './phonePad';

export const GUILD_CONTROLLERS_CHANNEL = 'guild.controllers';
export const GUILD_CONTROLLERS_VERSION = 1;

export type SlotElement = 'wind' | 'water' | 'earth' | 'fire';
export const SLOT_ELEMENTS: readonly SlotElement[] = ['wind', 'water', 'earth', 'fire'];
/** Platinum 2026-12-16 element colours. */
export const SLOT_ELEMENT_COLOURS: Record<SlotElement, string> = {
  wind: '#22c55e', water: '#2563eb', earth: '#b45309', fire: '#dc2626',
};

export type SlotSource = 'keyboard-mouse' | 'gamepad' | 'phone' | 'keyboard-p2' | 'none';
export const SLOT_SOURCES: readonly SlotSource[] = [
  'keyboard-mouse', 'gamepad', 'phone', 'keyboard-p2', 'none',
];

export type SlotIndex = 1 | 2 | 3 | 4;
export const SLOT_INDEXES: readonly SlotIndex[] = [1, 2, 3, 4];
/** Default splitscreen is 2P; 3-4P use quadrants (see splitGeometry). */
export const MAX_LOCAL_PLAYERS = 4;

export interface PlayerSlot {
  /** 1 = host player; 2-4 = local co-op partners (Guild lobby slots). */
  slot: SlotIndex;
  profileId: string;
  name: string;
  /** HUD/ring/outfit accent, #rrggbb. */
  colour: string;
  element: SlotElement;
  source: SlotSource;
  /** Physical gamepad index when source is 'gamepad' (Guild-assigned). */
  gamepadIndex: number | null;
  connected: boolean;
  /**
   * Was connected, dropped mid-session: the game pauses, keeps this
   * player's viewport/avatar, and waits for rejoin (same room/pad) or
   * an explicit drop. Never set for a slot that never joined.
   */
  awaitingRejoin: boolean;
}

export type SplitLayoutPreference = 'auto' | 'side-by-side' | 'top-bottom';
export type SplitLayout = 'side-by-side' | 'top-bottom' | 'quadrant' | 'trio';

export interface ControllerSlotsState {
  slots: [PlayerSlot, PlayerSlot, PlayerSlot, PlayerSlot];
  /** Splitscreen renders when true AND slot 2 is connected. */
  splitscreen: boolean;
  layout: SplitLayoutPreference;
  /** Who owns physical gamepads: Guild forwards them, game must not
   * also read them locally (double-input). Standalone = 'game'. */
  gamepadOwner: 'guild' | 'game';
}

export const DEFAULT_SLOTS: ControllerSlotsState = {
  slots: [
    {
      slot: 1, profileId: 'player-1', name: 'Player 1', colour: '#e8b13c',
      element: 'wind', source: 'keyboard-mouse', gamepadIndex: null, connected: true, awaitingRejoin: false,
    },
    {
      slot: 2, profileId: 'player-2', name: 'Player 2', colour: '#2563eb',
      element: 'water', source: 'none', gamepadIndex: null, connected: false, awaitingRejoin: false,
    },
    {
      slot: 3, profileId: 'player-3', name: 'Player 3', colour: '#22c55e',
      element: 'earth', source: 'none', gamepadIndex: null, connected: false, awaitingRejoin: false,
    },
    {
      slot: 4, profileId: 'player-4', name: 'Player 4', colour: '#dc2626',
      element: 'fire', source: 'none', gamepadIndex: null, connected: false, awaitingRejoin: false,
    },
  ],
  splitscreen: false,
  layout: 'auto',
  gamepadOwner: 'game',
};

const COLOUR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const PROFILE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function sanitiseSlot(raw: unknown, slot: SlotIndex): PlayerSlot {
  const fallback = DEFAULT_SLOTS.slots[slot - 1];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...fallback };
  const m = raw as Record<string, unknown>;
  const cleaned = typeof m.name === 'string'
    // eslint-disable-next-line no-control-regex -- strip control chars from names
    ? m.name.replace(/[\u0000-\u001f\u007f]/g, '') : '';
  const name = cleaned.trim().slice(0, 24);
  return {
    slot,
    profileId: typeof m.profileId === 'string' && PROFILE_ID_PATTERN.test(m.profileId)
      ? m.profileId : fallback.profileId,
    name: name || fallback.name,
    colour: typeof m.colour === 'string' && COLOUR_PATTERN.test(m.colour)
      ? m.colour.toLowerCase() : fallback.colour,
    element: SLOT_ELEMENTS.includes(m.element as SlotElement)
      ? (m.element as SlotElement) : fallback.element,
    source: SLOT_SOURCES.includes(m.source as SlotSource)
      ? (m.source as SlotSource) : fallback.source,
    gamepadIndex: Number.isInteger(m.gamepadIndex)
      && (m.gamepadIndex as number) >= 0 && (m.gamepadIndex as number) <= 7
      ? (m.gamepadIndex as number) : null,
    connected: m.connected === true,
    awaitingRejoin: m.awaitingRejoin === true && m.connected !== true,
  };
}

export function sanitiseSlotsState(raw: unknown): ControllerSlotsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return structuredCloneSafe(DEFAULT_SLOTS);
  }
  const m = raw as Record<string, unknown>;
  const rawSlots = Array.isArray(m.slots) ? m.slots : [];
  const slots = SLOT_INDEXES.map(
    (slot, i) => sanitiseSlot(rawSlots[i], slot),
  ) as ControllerSlotsState['slots'];
  // Slot 1 is the host: always present. A guest with no source is not
  // connected/awaiting whatever the sender claims.
  slots[0].connected = true;
  slots[0].awaitingRejoin = false;
  for (const guest of slots.slice(1)) {
    if (guest.source === 'none') {
      guest.connected = false;
      guest.awaitingRejoin = false;
    }
  }
  return {
    slots,
    splitscreen: m.splitscreen === true && activeGuestCount({ slots } as ControllerSlotsState) > 0,
    layout: m.layout === 'side-by-side' || m.layout === 'top-bottom' ? m.layout : 'auto',
    gamepadOwner: m.gamepadOwner === 'guild' ? 'guild' : 'game',
  };
}

function structuredCloneSafe(state: ControllerSlotsState): ControllerSlotsState {
  return {
    ...state,
    slots: state.slots.map((slot) => ({ ...slot })) as ControllerSlotsState['slots'],
  };
}

/** Guests occupying a viewport (connected or paused awaiting rejoin). */
export const activeGuests = (state: ControllerSlotsState): PlayerSlot[] =>
  state.slots.slice(1).filter((slot) => slot.connected || slot.awaitingRejoin);
export const activeGuestCount = (state: ControllerSlotsState): number =>
  activeGuests(state).length;
/** Total local players incl. host (1-4). */
export const localPlayerCount = (state: ControllerSlotsState): number =>
  1 + activeGuestCount(state);

/** True when split viewports should actually render. */
export const splitActive = (state: ControllerSlotsState): boolean =>
  state.splitscreen && activeGuestCount(state) > 0;

/** Slots currently holding the disconnect pause, if any. */
export const awaitingRejoinSlots = (state: ControllerSlotsState): SlotIndex[] =>
  state.slots.filter((slot) => slot.awaitingRejoin).map((slot) => slot.slot);

/* ---------------- Viewport geometry ---------------------------------- */

export interface SplitViewport {
  /** CSS-pixel rect, origin top-left (DOM/HUD space). */
  x: number; y: number; width: number; height: number;
  aspect: number;
}

export interface SplitGeometry {
  layout: SplitLayout;
  /** One viewport per local player, in slot order (P1 first). */
  viewports: SplitViewport[];
  /** Divider thickness in CSS px between the viewports. */
  divider: number;
}

/**
 * Responsive layout: auto = side-by-side on landscape, top-bottom on
 * portrait/square (each player keeps a usable aspect). Explicit
 * preference always wins. Viewports are exact halves minus the
 * divider, clamped so tiny windows still produce positive sizes.
 */
export function splitGeometry(
  width: number, height: number,
  preference: SplitLayoutPreference = 'auto', divider = 4,
  players = 2,
): SplitGeometry {
  const w = Math.max(2, Math.floor(Number.isFinite(width) ? width : 2));
  const h = Math.max(2, Math.floor(Number.isFinite(height) ? height : 2));
  const gap = Math.max(0, Math.min(divider, Math.floor(Math.min(w, h) / 4)));
  const count = Math.max(1, Math.min(MAX_LOCAL_PLAYERS,
    Number.isFinite(players) ? Math.floor(players) : 2));
  const make = (x: number, y: number, vw: number, vh: number): SplitViewport => ({
    x, y, width: Math.max(1, vw), height: Math.max(1, vh),
    aspect: Math.max(1, vw) / Math.max(1, vh),
  });
  if (count === 1) {
    return { layout: 'side-by-side', divider: 0, viewports: [make(0, 0, w, h)] };
  }
  if (count >= 3) {
    // Quadrant grid. 3P: P1/P2 top row, P3 bottom-left, bottom-right
    // stays clear (divider-coloured) rather than stretching P3 —
    // equal viewports are fairer and the empty quadrant is where the
    // disconnect/rejoin card sits. 4P fills the grid.
    const halfW = Math.floor((w - gap) / 2);
    const halfH = Math.floor((h - gap) / 2);
    const cells = [
      make(0, 0, halfW, halfH),
      make(halfW + gap, 0, w - halfW - gap, halfH),
      make(0, halfH + gap, halfW, h - halfH - gap),
      make(halfW + gap, halfH + gap, w - halfW - gap, h - halfH - gap),
    ];
    return {
      layout: count === 3 ? 'trio' : 'quadrant', divider: gap,
      viewports: cells.slice(0, count),
    };
  }
  const layout: SplitLayout = preference === 'side-by-side' || preference === 'top-bottom'
    ? preference
    : w >= h ? 'side-by-side' : 'top-bottom';
  if (layout === 'side-by-side') {
    const half = Math.floor((w - gap) / 2);
    return {
      layout, divider: gap,
      viewports: [make(0, 0, half, h), make(half + gap, 0, w - half - gap, h)],
    };
  }
  const half = Math.floor((h - gap) / 2);
  return {
    layout, divider: gap,
    viewports: [make(0, 0, w, half), make(0, half + gap, w, h - half - gap)],
  };
}

/** WebGL viewport/scissor rect (origin bottom-left, device px). */
export function glViewport(
  viewport: SplitViewport, canvasCssHeight: number, pixelRatio: number,
): { x: number; y: number; width: number; height: number } {
  const ratio = Number.isFinite(pixelRatio) && pixelRatio > 0 ? pixelRatio : 1;
  return {
    x: Math.round(viewport.x * ratio),
    y: Math.round((canvasCssHeight - viewport.y - viewport.height) * ratio),
    width: Math.max(1, Math.round(viewport.width * ratio)),
    height: Math.max(1, Math.round(viewport.height * ratio)),
  };
}

/* ---------------- Split performance governor ------------------------- */

export type QualityName = 'performance' | 'balanced' | 'sharp' | 'cinematic';

export interface SplitQuality {
  /** Effective quality tier while split (one step down, floor performance). */
  quality: QualityName;
  /** Multiplier on the normal pixel ratio (two scene renders). */
  pixelRatioFactor: number;
  /** Post-processing (bloom/grade) is single-camera; off while split. */
  post: boolean;
  /** Shadow map size while split (halved, floor 512). */
  shadowMapSize: number;
}

/**
 * Two viewports render the scene twice: drop one quality tier, scale
 * pixel ratio to 0.75 (total pixels stay near the single-view budget
 * because each viewport is half the screen), disable post, halve
 * shadows. The existing frame governor still adapts on top.
 */
export function splitQuality(
  base: QualityName, baseShadowMapSize = 1024, players = 2,
): SplitQuality {
  const quality: QualityName = (base === 'sharp' || base === 'cinematic')
    && players <= 2 ? 'balanced' : 'performance';
  return {
    quality,
    // 2P: 0.75 (half-screen viewports). 3-4P: 0.6, scene renders 3-4x.
    pixelRatioFactor: players >= 3 ? 0.6 : 0.75,
    post: false,
    shadowMapSize: Math.max(512, Math.floor(baseShadowMapSize / 2)),
  };
}

/* ---------------- guild.controllers wire messages -------------------- */

export interface GuildSlotsMessage {
  channel: typeof GUILD_CONTROLLERS_CHANNEL;
  version: typeof GUILD_CONTROLLERS_VERSION;
  gameId: string;
  type: 'slots.state';
  state: ControllerSlotsState;
}

export interface GuildSlotInputMessage {
  channel: typeof GUILD_CONTROLLERS_CHANNEL;
  version: typeof GUILD_CONTROLLERS_VERSION;
  gameId: string;
  type: 'slot.input';
  slot: SlotIndex;
  seq: number;
  axes: PadInput['axes'];
  buttons: PadInput['buttons'];
}

export function createGuildSlotsMessage(
  gameId: string, state: ControllerSlotsState,
): GuildSlotsMessage {
  return {
    channel: GUILD_CONTROLLERS_CHANNEL, version: GUILD_CONTROLLERS_VERSION,
    gameId, type: 'slots.state', state: sanitiseSlotsState(state),
  };
}

export function createGuildSlotInputMessage(
  gameId: string, slot: SlotIndex, seq: number, input: PadInput,
): GuildSlotInputMessage {
  const checked = sanitisePadInput(input);
  return {
    channel: GUILD_CONTROLLERS_CHANNEL, version: GUILD_CONTROLLERS_VERSION,
    gameId, type: 'slot.input', slot,
    seq: Number.isSafeInteger(seq) && seq >= 0 ? seq : 0,
    axes: checked.axes, buttons: checked.buttons,
  };
}

/** Clamp/rebuild a pad snapshot from untrusted fields. */
export function sanitisePadInput(raw: unknown): PadInput {
  const input = neutralPadInput();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return input;
  const m = raw as Record<string, unknown>;
  const axes = (m.axes && typeof m.axes === 'object' && !Array.isArray(m.axes))
    ? m.axes as Record<string, unknown> : {};
  const buttons = (m.buttons && typeof m.buttons === 'object' && !Array.isArray(m.buttons))
    ? m.buttons as Record<string, unknown> : {};
  for (const axis of PAD_AXES) {
    const value = axes[axis];
    if (typeof value === 'number' && Number.isFinite(value)) {
      input.axes[axis] = Math.round(Math.max(-1, Math.min(1, value)) * 1000) / 1000;
    }
  }
  for (const button of PAD_BUTTONS) input.buttons[button] = buttons[button] === true;
  return input;
}

export type ParsedGuildControllersMessage =
  | { type: 'slots.state'; state: ControllerSlotsState }
  | { type: 'slot.input'; slot: SlotIndex; seq: number; input: PadInput };

/**
 * Strict parser for host -> game controllers messages. The caller
 * (guildBridge) has already enforced exact origin + parent source;
 * this enforces channel/version/gameId and rebuilds every field, so
 * extra sender fields (tokens included) never survive.
 */
export function parseGuildControllersMessage(
  data: unknown, expectedGameId: string,
): ParsedGuildControllersMessage | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const m = data as Record<string, unknown>;
  if (m.channel !== GUILD_CONTROLLERS_CHANNEL
    || m.version !== GUILD_CONTROLLERS_VERSION
    || m.gameId !== expectedGameId) return null;
  if (m.type === 'slots.state') {
    return { type: 'slots.state', state: sanitiseSlotsState(m.state) };
  }
  if (m.type === 'slot.input') {
    if (!SLOT_INDEXES.includes(m.slot as SlotIndex)) return null;
    if (!Number.isSafeInteger(m.seq) || (m.seq as number) < 0) return null;
    return {
      type: 'slot.input', slot: m.slot as SlotIndex, seq: m.seq as number,
      input: sanitisePadInput(m),
    };
  }
  return null;
}

/* ---------------- P2 vitals (shared, display + sim) ------------------ */

export interface P2Vitals {
  hp: number; maxHp: number;
  stamina: number; maxStamina: number;
  energy: number; maxEnergy: number;
}

export const freshP2Vitals = (): P2Vitals => ({
  hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, energy: 100, maxEnergy: 100,
});

/**
 * P2 resource tick: sprint drains stamina (floor 0, sprint denied at
 * 0 by caller), otherwise regen; energy regens for casts. HP only
 * changes through damage/heal calls — no passive drain, P2 is a
 * guest operative, not a second survival sim.
 */
export function tickP2Vitals(
  vitals: P2Vitals, dt: number, sprinting: boolean,
): P2Vitals {
  const step = Math.max(0, Math.min(dt, 0.05));
  const stamina = sprinting
    ? Math.max(0, vitals.stamina - 22 * step)
    : Math.min(vitals.maxStamina, vitals.stamina + 16 * step);
  const energy = Math.min(vitals.maxEnergy, vitals.energy + 10 * step);
  return { ...vitals, stamina, energy };
}

export const P2_CAST_ENERGY_COST = 25;
export const P2_ATTACK_DAMAGE = 16;
export const P2_CAST_DAMAGE = 24;

/** Buttons that are actions (rising edge), vs held modifiers. */
export const P2_ACTION_BUTTONS: readonly PadButton[] = [
  'jump', 'attack', 'cast', 'dash', 'interact',
];

/* ---- Controller fine-tune slice C (2026-12-17): HUD identity,
   safe-area/minimap scaling, input smoothing/prediction. Pure and
   mirrored in the legacy 3D game (src/splitscreen.js). ---- */

/** Phone-pad layout this host game wants the Guild hub to present. */
export const HOST_PHONE_LAYOUT_ID = 'sleeves-three-dual-stick';

/** Shape per slot so identity never relies on colour alone. */
export const SLOT_GLYPHS: Record<SlotIndex, string> = {
  1: '●', 2: '▲', 3: '■', 4: '◆',
};
export const SLOT_FALLBACK_COLOURS: Record<SlotIndex, string> = {
  1: '#e8b13c', 2: '#38bdf8', 3: '#4ade80', 4: '#fb7185',
};

export function contrastTextColour(hex: string): '#111827' | '#f8fafc' {
  const m = /^#([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return '#f8fafc';
  const n = parseInt(m[1], 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin(n >> 16 & 255) + 0.7152 * lin(n >> 8 & 255)
    + 0.0722 * lin(n & 255);
  return lum > 0.35 ? '#111827' : '#f8fafc';
}

export interface SlotHudIdentity {
  slot: SlotIndex; label: string; shortLabel: string; glyph: string;
  colour: string; elementColour: string; textColour: string;
  status: 'host' | 'connected' | 'reconnecting' | 'empty';
  ariaLabel: string;
}

export function slotHudIdentity(
  slot: PlayerSlot, colourOverride?: string,
): SlotHudIdentity {
  const colour = colourOverride && COLOUR_PATTERN.test(colourOverride)
    ? colourOverride.toLowerCase()
    : COLOUR_PATTERN.test(slot.colour) ? slot.colour.toLowerCase()
      : SLOT_FALLBACK_COLOURS[slot.slot];
  const status = slot.slot === 1 ? 'host'
    : slot.awaitingRejoin ? 'reconnecting'
      : slot.connected ? 'connected' : 'empty';
  const element = slot.element[0].toUpperCase() + slot.element.slice(1);
  return {
    slot: slot.slot,
    label: `P${slot.slot} · ${slot.name}`,
    shortLabel: `P${slot.slot}`,
    glyph: SLOT_GLYPHS[slot.slot],
    colour,
    elementColour: SLOT_ELEMENT_COLOURS[slot.element],
    textColour: contrastTextColour(colour),
    status,
    ariaLabel: `Player ${slot.slot}, ${slot.name}, ${element} Sleeve, ${status}`,
  };
}

/** Identities for all slots; duplicate colours fall back per-slot. */
export function slotHudIdentities(
  state: ControllerSlotsState,
): SlotHudIdentity[] {
  const seen = new Set<string>();
  return state.slots.map((slot) => {
    let identity = slotHudIdentity(slot);
    if (seen.has(identity.colour)) {
      identity = slotHudIdentity(slot, SLOT_FALLBACK_COLOURS[slot.slot]);
      // Fallback could itself collide with an earlier custom colour.
      if (seen.has(identity.colour)) {
        const alt = SLOT_INDEXES.map((i) => SLOT_FALLBACK_COLOURS[i])
          .find((c) => !seen.has(c));
        if (alt) identity = slotHudIdentity(slot, alt);
      }
    }
    seen.add(identity.colour);
    return identity;
  });
}

export interface SafeInsets { top: number; right: number; bottom: number; left: number }
export const sanitiseSafeInsets = (
  raw?: Partial<SafeInsets> | null,
): SafeInsets => {
  const one = (v: unknown) => (typeof v === 'number' && Number.isFinite(v)
    ? Math.max(0, Math.min(64, v)) : 0);
  return {
    top: one(raw?.top), right: one(raw?.right),
    bottom: one(raw?.bottom), left: one(raw?.left),
  };
};

export interface SplitHudLayout {
  chip: { x: number; y: number; width: number };
  minimap: { x: number; y: number; size: number; scale: number };
  fontScale: number; compact: boolean;
}

/**
 * Per-viewport HUD geometry: chip top-left and minimap top-right,
 * both inside the viewport and the device safe area (notch/home
 * bar), scaled down as player count grows so 3-4P quadrants and
 * small windows stay readable instead of overflowing.
 */
export function splitHudLayout(
  viewport: SplitViewport, players = 2,
  safeInsets?: Partial<SafeInsets> | null,
  options: { largeText?: boolean } = {},
): SplitHudLayout {
  const count = Math.max(1, Math.min(MAX_LOCAL_PLAYERS,
    Number.isFinite(players) ? Math.floor(players) : 2));
  const insets = sanitiseSafeInsets(safeInsets);
  const compact = count >= 3 || viewport.width < 520 || viewport.height < 380;
  const pad = compact ? 8 : 12;
  const availW = Math.max(48, viewport.width - insets.left - insets.right - pad * 2);
  const chipWidth = Math.round(Math.max(48, Math.min(
    availW, compact ? 168 : 196,
    Math.max(120, viewport.width * 0.42) * (options.largeText ? 1.12 : 1),
  )));
  const baseMinimap = 112;
  const playerFactor = count === 1 ? 1 : count === 2 ? 0.8 : 0.66;
  const fit = Math.min(viewport.width, viewport.height) * 0.34;
  const size = Math.round(Math.max(48, Math.min(
    baseMinimap * playerFactor, fit,
    Math.max(48, availW - chipWidth - pad) > 56
      ? availW - chipWidth - pad : baseMinimap * playerFactor,
  )));
  return {
    chip: {
      x: Math.round(viewport.x + insets.left + pad),
      y: Math.round(viewport.y + insets.top + pad),
      width: chipWidth,
    },
    minimap: {
      x: Math.round(viewport.x + viewport.width - insets.right - pad - size),
      y: Math.round(viewport.y + insets.top + pad),
      size, scale: Math.round((size / baseMinimap) * 1000) / 1000,
    },
    fontScale: (compact ? 0.92 : 1) * (options.largeText ? 1.15 : 1),
    compact,
  };
}

/* ---- Input smoothing / prediction (simulated-pad friendly) ---- */

export interface PadSmootherOptions {
  moveTauMs?: number; camTauMs?: number; deadzone?: number;
  predictionMs?: number; staleMs?: number;
}
export interface PadSmoother {
  push(input: PadInput, nowMs: number): void;
  sample(nowMs: number): PadInput;
  reset(): void;
}

const clampAxisValue = (v: number) => Math.max(-1, Math.min(1,
  Number.isFinite(v) ? v : 0));

/** Frame-rate independent exponential approach; never overshoots. */
export function smoothAxis(
  prev: number, target: number, dtMs: number, tauMs: number,
): number {
  const dt = Math.max(0, Math.min(250, Number.isFinite(dtMs) ? dtMs : 0));
  const tau = Math.max(1, Number.isFinite(tauMs) ? tauMs : 45);
  const alpha = 1 - Math.exp(-dt / tau);
  return clampAxisValue(prev + (clampAxisValue(target) - prev) * alpha);
}

function applyDeadzone(input: PadInput, deadzone: number): PadInput {
  const out = sanitisePadInput(input);
  const dz = Math.max(0, Math.min(0.45, deadzone));
  const mag = Math.hypot(out.axes.moveX, out.axes.moveY);
  if (mag <= dz) { out.axes.moveX = 0; out.axes.moveY = 0; }
  else {
    const scaled = Math.min(1, (mag - dz) / (1 - dz)) / mag;
    out.axes.moveX *= scaled; out.axes.moveY *= scaled;
  }
  for (const axis of ['camX', 'camY'] as const) {
    const v = out.axes[axis];
    out.axes[axis] = Math.abs(v) <= dz ? 0
      : Math.sign(v) * Math.min(1, (Math.abs(v) - dz) / (1 - dz));
  }
  return out;
}

/**
 * Axes are smoothed (move tau 45ms, camera 35ms) and extrapolated
 * by at most predictionMs using the velocity between pad samples,
 * hiding phone/bridge jitter without steady-state offset (velocity
 * decays as repeat samples arrive). Buttons are never smoothed, so
 * rising edges fire exactly once. After staleMs with no sample the
 * axes fade to neutral and buttons clear — a dropped pad can never
 * leave a guest running or blocking forever.
 */
export function createPadSmoother(options: PadSmootherOptions = {}): PadSmoother {
  const moveTau = options.moveTauMs ?? 45;
  const camTau = options.camTauMs ?? 35;
  const deadzone = options.deadzone ?? 0.08;
  const predictionMs = Math.max(0, Math.min(80, options.predictionMs ?? 40));
  const staleMs = Math.max(80, options.staleMs ?? 400);
  let target = neutralPadInput();
  let smoothed = neutralPadInput();
  let velocity: Record<string, number> = { moveX: 0, moveY: 0, camX: 0, camY: 0 };
  let lastPushMs: number | null = null;
  let lastSampleMs: number | null = null;
  return {
    push(input, nowMs) {
      const next = applyDeadzone(input, deadzone);
      if (lastPushMs !== null && nowMs > lastPushMs) {
        const dtSec = Math.max(0.004, (nowMs - lastPushMs) / 1000);
        for (const axis of PAD_AXES) {
          const inst = Math.max(-8, Math.min(8,
            (next.axes[axis] - target.axes[axis]) / dtSec));
          velocity[axis] = velocity[axis] * 0.5 + inst * 0.5;
        }
      }
      target = next;
      lastPushMs = nowMs;
      if (lastSampleMs === null) smoothed = sanitisePadInput(next);
    },
    sample(nowMs) {
      if (lastPushMs === null) return neutralPadInput();
      const dtMs = lastSampleMs === null ? 16
        : Math.max(0, Math.min(250, nowMs - lastSampleMs));
      lastSampleMs = nowMs;
      const ageMs = Math.max(0, nowMs - lastPushMs);
      const stale = ageMs > staleMs;
      const fade = stale ? Math.exp(-(ageMs - staleMs) / 120) : 1;
      const horizonSec = (Math.min(predictionMs, ageMs) / 1000) * fade;
      const out = neutralPadInput();
      for (const axis of PAD_AXES) {
        const predicted = clampAxisValue(
          (target.axes[axis] + velocity[axis] * horizonSec) * fade);
        smoothed.axes[axis] = smoothAxis(
          smoothed.axes[axis], predicted, dtMs,
          axis.startsWith('cam') ? camTau : moveTau);
        out.axes[axis] = Math.round(smoothed.axes[axis] * 1000) / 1000;
      }
      for (const button of PAD_BUTTONS) {
        out.buttons[button] = !stale && target.buttons[button];
      }
      return out;
    },
    reset() {
      target = neutralPadInput();
      smoothed = neutralPadInput();
      velocity = { moveX: 0, moveY: 0, camX: 0, camY: 0 };
      lastPushMs = null; lastSampleMs = null;
    },
  };
}

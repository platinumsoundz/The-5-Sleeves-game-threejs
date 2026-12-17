import type { GuildBgmStateInput, GuildBgmStateSnapshot } from './audio';
import {
  HOST_PHONE_LAYOUT_ID, parseGuildControllersMessage,
  type ControllerSlotsState,
} from './splitscreen';
import type { PadInput } from './phonePad';
import type { SlotIndex } from './splitscreen';

/**
 * guild.game v1 host bridge (BGM, host pause/resume/exit-to-title,
 * quick-settings request, screen.state, exit).
 *
 * Music priority: Guild music KEEPS playing after game launch and
 * suppresses in-game BGM (pause/duck, incl. launch-preview Darkness);
 * Guild pause/end/stop/mute resumes/reverts in-game BGM to the
 * player's own volume/mute. SFX unaffected. Both dialects accepted:
 * protocol music.state/host.command and channel bgm/command twins.
 *
 * Opt-in and exact-origin: the bridge installs only when the page is framed,
 * `?guildGameId=the-5-sleeves-threejs` is present, and the browser-supplied
 * `document.referrer` origin is exactly https://guild-world.vercel.app.
 * That referrer-derived origin becomes `parentOrigin`; inbound messages must
 * match it (`event.origin === parentOrigin`) and come from the parent window
 * (`event.source === window.parent`), and every outbound message is posted to
 * that exact origin — never `*`. No other Guild/preview origin is trusted.
 *
 * Inbound (host -> game), envelope
 * `{ channel: 'guild.game', version: 1, gameId: 'the-5-sleeves-threejs',
 *    type: 'command', command, duckLevel?, requestId? }`:
 *   - `bgm-pause`  silence BGM (synth loop stops advancing, real track gain 0)
 *   - `bgm-duck`   scale BGM by `duckLevel` (clamped 0..1, default 0.25)
 *   - `bgm-resume` restore the player's own music volume
 *   - `exit`       host asks the game to request exit (acked, then `exit`)
 * Outbound (game -> host), same envelope:
 *   - `{ type: 'ready', capabilities }` once on install
 *   - `{ type: 'ack', command, bgmState, requestId }` per accepted command
 *   - `{ type: 'exit' }` from `requestExit()` / `requestGuildExit()`
 * `bgmState` is the audio snapshot `{ mode, factor, duckLevel, paused,
 * ducked }`; `requestId` echoes the host's string/number id (else null).
 * Host pause/resume/exit-to-title go through the registered handler
 * (App); BGM commands never touch gameplay, the player's mute, or
 * their persisted volume.
 */

export const GUILD_GAME_CHANNEL = 'guild.game';
export const GUILD_GAME_VERSION = 1;
export const GUILD_GAME_ID = 'the-5-sleeves-threejs';
export const GUILD_PARENT_ORIGIN = 'https://guild-world.vercel.app';
export const GUILD_DEFAULT_DUCK_LEVEL = 0.25;

export const GUILD_CAPABILITIES = Object.freeze({
  controllers: true,
  localPlayers: 4,
  splitscreen: true,
  bgm: true,
  bgmDuck: true,
  exit: true,
  pause: true,
  quickSettings: true,
  screenState: true,
  keyboard: false,
  pointer: false,
  activity: false,
  mode: false,
  metrics: false,
});

export type GuildCommand = 'bgm-pause' | 'bgm-duck' | 'bgm-resume' | 'exit'
  | 'pause' | 'resume' | 'exit-to-title';
export type GuildHostCommand = 'pause' | 'resume' | 'exit-to-title';
export type GuildScreenState = 'title' | 'playing' | 'paused';

const GUILD_COMMANDS: ReadonlySet<string> = new Set([
  'bgm-pause',
  'bgm-duck',
  'bgm-resume',
  'exit',
  'pause',
  'resume',
  'exit-to-title',
]);
const MUSIC_ACTIONS: Record<string, 'paused' | 'ducked' | 'playing'> = {
  'pause-bgm': 'paused', 'duck-bgm': 'ducked', 'resume-bgm': 'playing',
};

/** The slice of SoundFXManager the bridge drives (the `soundFX` singleton). */
export interface GuildBgmController {
  setGuildBgmState(next: GuildBgmStateInput): GuildBgmStateSnapshot;
  getGuildBgmState?: () => GuildBgmStateSnapshot;
}

export interface GuildBridgeHandle {
  readonly gameId: string;
  readonly parentOrigin: string;
  /** Ask the Guild host to close/return. Returns false once destroyed. */
  requestExit(): boolean;
  requestQuickSettings(): boolean;
  reportScreenState(screen: GuildScreenState): boolean;
  getBgmState(): GuildBgmStateSnapshot | null;
  destroy(): void;
}

/** Structural window/document slices so the bridge is unit-testable. */
export interface GuildBridgeWindow {
  parent: unknown;
  location?: { search?: string } | null;
  addEventListener(type: string, listener: (event: GuildMessageEvent) => void): void;
  removeEventListener(type: string, listener: (event: GuildMessageEvent) => void): void;
}

export interface GuildBridgeDocument {
  referrer?: string;
}

export interface GuildMessageEvent {
  origin: string;
  source: unknown;
  data: unknown;
}

interface GuildParentWindow {
  postMessage(message: unknown, targetOrigin: string): void;
}

/** Clamp a host-supplied duck level to 0..1; missing/invalid -> 0.25. */
export function normalizeGuildDuckLevel(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : GUILD_DEFAULT_DUCK_LEVEL;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeRequestId(value: unknown): string | number | null {
  if (typeof value === 'string' && value.length > 0 && value.length <= 128) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

export function createGuildBridge(options: {
  audio: GuildBgmController;
  windowRef?: GuildBridgeWindow | null;
  documentRef?: GuildBridgeDocument | null;
  onHostCommand?: (command: GuildHostCommand) => void;
  /** Guild lobby slots (P1-P4 profiles/colours/sources/layout). */
  onSlotsState?: (state: ControllerSlotsState) => void;
  /** Per-slot forwarded input (phone/gamepad owned by the Guild). */
  onSlotInput?: (slot: SlotIndex, seq: number, input: PadInput) => void;
}): GuildBridgeHandle | null {
  const windowRef = options.windowRef
    ?? (typeof window !== 'undefined' ? (window as unknown as GuildBridgeWindow) : null);
  const documentRef = options.documentRef
    ?? (typeof document !== 'undefined' ? document : null);
  if (!windowRef || !documentRef || !options.audio) return null;
  // Framed only: standalone play never installs the bridge.
  if (!windowRef.parent || windowRef.parent === windowRef) return null;
  const params = new URLSearchParams(windowRef.location?.search ?? '');
  if (params.get('guildGameId') !== GUILD_GAME_ID) return null;
  // Referrer-derived parent origin, exact match only. A `guildOrigin` query
  // parameter (or any other claimed origin) is never trusted.
  let parentOrigin: string;
  try {
    parentOrigin = new URL(documentRef.referrer ?? '').origin;
  } catch {
    return null;
  }
  if (parentOrigin !== GUILD_PARENT_ORIGIN) return null;

  const parent = windowRef.parent as GuildParentWindow;
  let destroyed = false;
  let lastScreen: GuildScreenState | null = null;

  const send = (payload: Record<string, unknown>): boolean => {
    if (destroyed) return false;
    try {
      parent.postMessage(
        {
          channel: GUILD_GAME_CHANNEL,
          version: GUILD_GAME_VERSION,
          gameId: GUILD_GAME_ID,
          ...payload,
        },
        parentOrigin,
      );
      return true;
    } catch {
      return false;
    }
  };

  const sendProtocol = (payload: Record<string, unknown>): boolean => {
    if (destroyed) return false;
    try {
      parent.postMessage(
        { protocol: GUILD_GAME_CHANNEL, version: GUILD_GAME_VERSION,
          gameId: GUILD_GAME_ID, ...payload },
        parentOrigin,
      );
      return true;
    } catch { return false; }
  };
  const currentBgmState = (): GuildBgmStateSnapshot | null =>
    options.audio.getGuildBgmState?.() ?? null;

  const applyBgm = (mode: 'paused' | 'ducked' | 'playing', duckLevel: unknown,
    command: string, requestId: string | number | null): void => {
    const bgmState = options.audio.setGuildBgmState(
      mode === 'ducked'
        ? { mode, duckLevel: normalizeGuildDuckLevel(duckLevel) }
        : { mode });
    // Launch-preview Darkness follows the same factor.
    try {
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('sleeves:guild-bgm', {
        detail: { state: mode, duckLevel: normalizeGuildDuckLevel(duckLevel) },
      }));
    } catch { /* preview already gone */ }
    sendProtocol({ type: 'bgm.state', state: mode,
      volumeFactor: bgmState?.factor ?? (mode === 'paused' ? 0 : mode === 'ducked' ? normalizeGuildDuckLevel(duckLevel) : 1),
      requestId });
    send({ type: 'ack', command, bgmState, requestId });
  };
  const handleMessage = (event: GuildMessageEvent): void => {
    if (destroyed) return;
    if (event.origin !== parentOrigin || event.source !== windowRef.parent) return;
    const message = event.data;
    if (!isRecord(message) || message.version !== GUILD_GAME_VERSION) return;
    const requestId = normalizeRequestId(message.requestId);
    if (message.protocol === GUILD_GAME_CHANNEL) {
      if (message.type === 'music.state' && typeof message.action === 'string') {
        const mode = MUSIC_ACTIONS[message.action];
        if (!mode) return;
        // State/action must agree; contradictory pairs fail closed.
        if (message.state !== undefined
          && message.state !== (message.action === 'resume-bgm' ? 'paused' : 'playing')) return;
        applyBgm(mode, message.duckLevel, message.action, requestId);
      } else if (message.type === 'host.command'
        && (message.command === 'pause' || message.command === 'resume'
          || message.command === 'exit-to-title')) {
        (options.onHostCommand ?? hostCommandHandler)?.(message.command);
        send({ type: 'ack', command: message.command,
          bgmState: currentBgmState(), requestId });
      }
      return;
    }
    // guild.controllers: Guild-owned lobby slots + forwarded input.
    // Same exact origin + parent-source gate as everything above.
    const controllers = parseGuildControllersMessage(message, GUILD_GAME_ID);
    if (controllers) {
      if (controllers.type === 'slots.state') {
        (options.onSlotsState ?? slotsStateHandler)?.(controllers.state);
        send({ type: 'ack', command: 'slots.state', bgmState: currentBgmState(), requestId });
      } else {
        (options.onSlotInput ?? slotInputHandler)?.(
          controllers.slot, controllers.seq, controllers.input);
      }
      return;
    }
    if (
      message.channel !== GUILD_GAME_CHANNEL
      || message.gameId !== GUILD_GAME_ID
      || message.type !== 'command'
      || typeof message.command !== 'string'
      || !GUILD_COMMANDS.has(message.command)
    ) {
      return;
    }
    const command = message.command as GuildCommand;
    if (command === 'bgm-pause') applyBgm('paused', message.duckLevel, command, requestId);
    else if (command === 'bgm-duck') applyBgm('ducked', message.duckLevel, command, requestId);
    else if (command === 'bgm-resume') applyBgm('playing', message.duckLevel, command, requestId);
    else if (command === 'pause' || command === 'resume' || command === 'exit-to-title') {
      (options.onHostCommand ?? hostCommandHandler)?.(command);
      send({ type: 'ack', command, bgmState: currentBgmState(), requestId });
    } else {
      send({ type: 'ack', command, bgmState: currentBgmState(), requestId });
      send({ type: 'exit' });
    }
  };

  windowRef.addEventListener('message', handleMessage);
  send({ type: 'ready', capabilities: { ...GUILD_CAPABILITIES } });
  // guild.controllers dialect: ask the Guild hub to (re)send the
  // P1-P4 lobby roster + current slot input.
  try {
    parent.postMessage({
      protocol: 'guild.controllers', version: 1, gameId: GUILD_GAME_ID,
      type: 'controllers.ready', maxPlayers: 4,
      layoutId: HOST_PHONE_LAYOUT_ID, hostLayoutId: HOST_PHONE_LAYOUT_ID,
    }, parentOrigin);
  } catch { /* host gone */ }

  const handle: GuildBridgeHandle = {
    gameId: GUILD_GAME_ID,
    parentOrigin,
    requestExit: () => send({ type: 'exit' }),
    requestQuickSettings: () => send({ type: 'quick-settings' })
      && sendProtocol({ type: 'quick-settings' }),
    reportScreenState: (screen) => {
      if (screen === lastScreen) return false;
      lastScreen = screen;
      return send({ type: 'screen.state', screen })
        && sendProtocol({ type: 'screen.state', screen });
    },
    getBgmState: currentBgmState,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      windowRef.removeEventListener('message', handleMessage);
      if (activeBridge === handle) activeBridge = null;
    },
  };
  return handle;
}

let activeBridge: GuildBridgeHandle | null = null;
let hostCommandHandler: ((command: GuildHostCommand) => void) | null = null;
let slotsStateHandler: ((state: ControllerSlotsState) => void) | null = null;
let slotInputHandler: ((slot: SlotIndex, seq: number, input: PadInput) => void) | null = null;

/** App registers Guild lobby slot/input handling here. */
export function setGuildControllersHandlers(handlers: {
  onSlotsState?: ((state: ControllerSlotsState) => void) | null;
  onSlotInput?: ((slot: SlotIndex, seq: number, input: PadInput) => void) | null;
}): void {
  slotsStateHandler = handlers.onSlotsState ?? null;
  slotInputHandler = handlers.onSlotInput ?? null;
}

/** App registers host pause/resume/exit-to-title handling here. */
export function setGuildHostCommandHandler(
  handler: ((command: GuildHostCommand) => void) | null,
): void {
  hostCommandHandler = handler;
}

/**
 * Install the bridge once (idempotent, e.g. under StrictMode/HMR) against the
 * shared `soundFX` singleton. Returns null standalone / untrusted referrer.
 */
export function installGuildBridge(
  audio: GuildBgmController,
  windowRef?: GuildBridgeWindow | null,
  documentRef?: GuildBridgeDocument | null,
): GuildBridgeHandle | null {
  if (activeBridge) return activeBridge;
  activeBridge = createGuildBridge({ audio, windowRef, documentRef });
  return activeBridge;
}

/** Exit request via the installed bridge; false when standalone. */
export function requestGuildExit(): boolean {
  return activeBridge?.requestExit() ?? false;
}

/** True only when framed by the exact Guild origin (bridge installed). */
export function isGuildBridgeActive(): boolean {
  return activeBridge !== null;
}

/** Home/guide embedded: request the Guild host Quick Settings overlay. */
export function requestGuildQuickSettings(): boolean {
  return activeBridge?.requestQuickSettings() ?? false;
}

export function reportGuildScreenState(screen: GuildScreenState): boolean {
  return activeBridge?.reportScreenState(screen) ?? false;
}

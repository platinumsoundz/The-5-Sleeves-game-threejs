import type { GuildBgmStateInput, GuildBgmStateSnapshot } from './audio';

/**
 * guild.game v1 host bridge (BGM + exit only).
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
 * Gameplay pause is not supported (`capabilities.pause: false`): BGM commands
 * never touch gameplay, the player's mute, or their persisted volume.
 */

export const GUILD_GAME_CHANNEL = 'guild.game';
export const GUILD_GAME_VERSION = 1;
export const GUILD_GAME_ID = 'the-5-sleeves-threejs';
export const GUILD_PARENT_ORIGIN = 'https://guild-world.vercel.app';
export const GUILD_DEFAULT_DUCK_LEVEL = 0.25;

export const GUILD_CAPABILITIES = Object.freeze({
  bgm: true,
  bgmDuck: true,
  exit: true,
  pause: false,
  keyboard: false,
  pointer: false,
  activity: false,
  mode: false,
  metrics: false,
});

export type GuildCommand = 'bgm-pause' | 'bgm-duck' | 'bgm-resume' | 'exit';

const GUILD_COMMANDS: ReadonlySet<string> = new Set([
  'bgm-pause',
  'bgm-duck',
  'bgm-resume',
  'exit',
]);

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

  const currentBgmState = (): GuildBgmStateSnapshot | null =>
    options.audio.getGuildBgmState?.() ?? null;

  const handleMessage = (event: GuildMessageEvent): void => {
    if (destroyed) return;
    if (event.origin !== parentOrigin || event.source !== windowRef.parent) return;
    const message = event.data;
    if (!isRecord(message)) return;
    if (
      message.channel !== GUILD_GAME_CHANNEL
      || message.version !== GUILD_GAME_VERSION
      || message.gameId !== GUILD_GAME_ID
      || message.type !== 'command'
      || typeof message.command !== 'string'
      || !GUILD_COMMANDS.has(message.command)
    ) {
      return;
    }
    const command = message.command as GuildCommand;
    const requestId = normalizeRequestId(message.requestId);
    let bgmState: GuildBgmStateSnapshot | null;
    if (command === 'bgm-pause') {
      bgmState = options.audio.setGuildBgmState({ mode: 'paused' });
    } else if (command === 'bgm-duck') {
      bgmState = options.audio.setGuildBgmState({
        mode: 'ducked',
        duckLevel: normalizeGuildDuckLevel(message.duckLevel),
      });
    } else if (command === 'bgm-resume') {
      bgmState = options.audio.setGuildBgmState({ mode: 'playing' });
    } else {
      // Host-requested exit: BGM state is unchanged; ack, then ask to exit.
      bgmState = currentBgmState();
    }
    send({ type: 'ack', command, bgmState, requestId });
    if (command === 'exit') send({ type: 'exit' });
  };

  windowRef.addEventListener('message', handleMessage);
  send({ type: 'ready', capabilities: { ...GUILD_CAPABILITIES } });

  const handle: GuildBridgeHandle = {
    gameId: GUILD_GAME_ID,
    parentOrigin,
    requestExit: () => send({ type: 'exit' }),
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

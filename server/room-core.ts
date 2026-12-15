// Port slice 6 (3D -> Three.js): optional hosted room authority core.
// Donor: The-5-Sleeves-3D server/room-core.js, with its two dependencies
// inlined so the server folder is self-contained: src/multiplayer-
// intents.js (intent validation + canon-id guard) and src/multiplayer-
// state-hash.js (desync hash).
//
// This is an OPTIONAL hosted fallback. The shipped game is peer-to-peer
// (src/game/peerCoop.ts, serverRequired: false); nothing here is deployed,
// no deploy config or secrets live in this folder, and accounts stay
// anonymous-only. Intents are requests, never authoritative outcomes:
// the room repeats validation and enforces rate/state independently.
//
// Canon held: ids claiming a Dark/Cipher domain or a selectable Cipher
// are rejected. Credits/rank are never carried or trusted here.

export const SERVER_LIMITS = Object.freeze({
  roomId: 40, playerId: 40, displayName: 24, members: 4,
  packetBytes: 8192, chatLength: 240, moveSpeed: 6, worldBound: 100000,
  idleTimeoutMs: 30_000, rateCapacity: 20, rateRefillPerSecond: 8,
});

const idPattern = /^[a-zA-Z0-9:_-]{1,40}$/;
export const isSafeRoomId = (value: unknown): value is string =>
  typeof value === 'string' && idPattern.test(value);

export const cleanDisplayName = (value: unknown): string =>
  typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim()
      .slice(0, SERVER_LIMITS.displayName) || 'Sleeve'
    : 'Sleeve';

// --- Canon id guard (donor src/canon-id.js) --------------------------------
const CANON_FORBIDDEN_ID = /(^|[-_:])(dark|cipher)[-_:]?domain($|[-_:])|(^|[-_:])domain[-_:](dark|cipher)($|[-_:])|(^|[-_:])cipher[-_:]?(selectable|fighter|character)($|[-_:])|(^|[-_:])select[-_:]?cipher($|[-_:])/;

/** True for ids claiming a Dark/Cipher domain or a selectable Cipher. */
export const isCanonForbiddenId = (value: unknown): boolean =>
  typeof value === 'string' && CANON_FORBIDDEN_ID.test(value.trim().toLowerCase());

// --- Intent validation (donor src/multiplayer-intents.js) ------------------
export const MP_INTENT_LIMITS = Object.freeze({
  idLength: 40,
  nameLength: 24,
  chatLength: 240,
  moduleCount: 2,
  movementMagnitude: 1,
  movementDelta: 0.1,
});

// Control, zero-width and bidi-override characters are rejected outright:
// they are how display-name/chat spoofing is done.
const UNSAFE_TEXT = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;
const cleanString = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0
  && value.length <= max && !UNSAFE_TEXT.test(value);

export type MultiplayerIntent = Record<string, unknown> & { type: string };

export function validateMultiplayerIntent(packet: unknown): packet is MultiplayerIntent {
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) return false;
  const p = packet as Record<string, unknown>;
  if (typeof p.type !== 'string') return false;
  const fields: Record<string, string[]> = {
    hello: ['type', 'protocolVersion', 'from', 'name', 'at'],
    join: ['type', 'lobby', 'from', 'at'],
    leave: ['type', 'lobby', 'from', 'at'],
    'party-leave': ['type', 'from', 'at'],
    'room-resume': ['type', 'lobby', 'from', 'reconnectToken', 'at'],
    ready: ['type', 'from', 'ready', 'at'],
    'party-invite': ['type', 'from', 'to', 'lobby', 'at'],
    'party-accept': ['type', 'from', 'to', 'lobby', 'at'],
    'party-decline': ['type', 'from', 'to', 'lobby', 'at'],
    chat: ['type', 'id', 'from', 'name', 'text', 'at'],
    'weapon-modules-configure': ['type', 'from', 'moduleIds', 'at'],
    'move-intent': ['type', 'from', 'dx', 'dz', 'deltaSeconds', 'at'],
    'attack-intent': ['type', 'from', 'targetId', 'at'],
  };
  const allowed = fields[p.type];
  if (!allowed || Object.keys(p).some((key) => !allowed.includes(key))) return false;
  if (p.at !== undefined && (!Number.isFinite(p.at) || (p.at as number) < 0)) return false;
  const idOk = (v: unknown): boolean => typeof v === 'string' && idPattern.test(v);
  switch (p.type) {
    case 'hello':
      return p.protocolVersion === 1 && idOk(p.from)
        && cleanString(p.name, MP_INTENT_LIMITS.nameLength);
    case 'join':
      return idOk(p.lobby) && idOk(p.from);
    case 'room-resume':
      return idOk(p.lobby) && idOk(p.from) && cleanString(p.reconnectToken, 256);
    case 'leave':
    case 'party-leave':
      return idOk(p.from) && (p.type === 'party-leave' || idOk(p.lobby));
    case 'ready':
      return idOk(p.from) && typeof p.ready === 'boolean';
    case 'party-invite':
    case 'party-accept':
    case 'party-decline':
      return idOk(p.from) && idOk(p.to) && p.from !== p.to && idOk(p.lobby);
    case 'chat':
      return idOk(p.from) && cleanString(p.id, 40)
        && cleanString(p.name, MP_INTENT_LIMITS.nameLength)
        && cleanString(p.text, MP_INTENT_LIMITS.chatLength)
        && Number.isFinite(p.at) && (p.at as number) >= 0;
    case 'weapon-modules-configure':
      return idOk(p.from) && Array.isArray(p.moduleIds)
        && p.moduleIds.length === MP_INTENT_LIMITS.moduleCount
        && p.moduleIds.every((id) => idOk(id) && !isCanonForbiddenId(id))
        && new Set(p.moduleIds).size === p.moduleIds.length;
    case 'move-intent': {
      const { dx, dz, deltaSeconds } = p as { dx: unknown; dz: unknown; deltaSeconds: unknown };
      return idOk(p.from) && Number.isFinite(dx) && Number.isFinite(dz)
        && Number.isFinite(deltaSeconds)
        && Math.hypot(dx as number, dz as number) <= MP_INTENT_LIMITS.movementMagnitude
        && (deltaSeconds as number) >= 0
        && (deltaSeconds as number) <= MP_INTENT_LIMITS.movementDelta;
    }
    case 'attack-intent':
      return idOk(p.from) && idOk(p.targetId) && p.from !== p.targetId;
    default:
      return false;
  }
}

/** Client-side token bucket; not a substitute for server rate limiting. */
export class MultiplayerIntentRateLimiter {
  capacity: number;
  refillPerSecond: number;
  private nowFn: () => number;
  tokens: number;
  private last: number;

  constructor({ capacity = 12, refillPerSecond = 6, now = () => Date.now() }: {
    capacity?: number; refillPerSecond?: number; now?: () => number;
  } = {}) {
    if (!Number.isFinite(capacity) || capacity < 1 || capacity > 100
      || !Number.isFinite(refillPerSecond) || refillPerSecond <= 0 || refillPerSecond > 100
      || typeof now !== 'function') {
      throw new TypeError('Invalid multiplayer intent rate limit settings.');
    }
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.nowFn = now;
    this.tokens = capacity;
    this.last = now();
  }

  allow(cost = 1): boolean {
    if (!Number.isFinite(cost) || cost <= 0 || cost > this.capacity) return false;
    const current = this.nowFn();
    const elapsed = Math.max(0, current - this.last) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSecond);
    this.last = Math.max(this.last, current);
    if (this.tokens < cost) return false;
    this.tokens -= cost;
    return true;
  }

  reset(): void {
    this.tokens = this.capacity;
    this.last = this.nowFn();
  }
}

export function createMultiplayerIntentRateLimiter(
  options?: ConstructorParameters<typeof MultiplayerIntentRateLimiter>[0],
): MultiplayerIntentRateLimiter {
  return new MultiplayerIntentRateLimiter(options);
}

// --- State hash (donor src/multiplayer-state-hash.js) ----------------------
// FNV-1a over a canonical encoding. Consistency check, NOT a signature.
const quantise = (value: number): number => Math.round(value * 1e4) / 1e4;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(',')}}`;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? String(quantise(value)) : 'null';
  return JSON.stringify(value) ?? 'null';
}

export function stateHashOf(value: unknown): string {
  const text = canonical(value);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export const STATE_HASH_PATTERN = /^[0-9a-f]{8}$/;

export interface GameplaySnapshotPlayer {
  id: string; x: number; z: number; vx: number; vz: number;
  yaw: number; animation: string;
}
export interface GameplaySnapshot {
  roomId: string; revision: number; serverTime: number;
  players: GameplaySnapshotPlayer[]; stateHash: string;
}

/** Hash of authoritative content; serverTime excluded, players sorted. */
export function gameplayStateHash(snapshot: {
  roomId?: unknown; revision?: unknown; players?: GameplaySnapshotPlayer[];
}): string {
  const players = [...(snapshot?.players ?? [])]
    .map((player) => ({
      id: player.id, x: player.x, z: player.z, vx: player.vx, vz: player.vz,
      yaw: player.yaw, animation: player.animation,
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return stateHashOf({ roomId: snapshot?.roomId, revision: snapshot?.revision, players });
}

export function verifyGameplayStateHash(snapshot: {
  roomId?: unknown; revision?: unknown;
  players?: GameplaySnapshotPlayer[]; stateHash?: unknown;
}): boolean {
  return typeof snapshot?.stateHash === 'string'
    && STATE_HASH_PATTERN.test(snapshot.stateHash)
    && snapshot.stateHash === gameplayStateHash(snapshot);
}

// --- Room authority (donor server/room-core.js) ----------------------------
export interface RoomPlayer {
  id: string; name: string; ready: boolean;
  x: number; z: number; vx: number; vz: number; yaw: number;
  animation: string; lastSeen: number; lastMoveAt: number;
  tokens: number; tokenAt: number;
}

export function createPlayer(id: string, name: unknown, now: number): RoomPlayer {
  return {
    id, name: cleanDisplayName(name), ready: false,
    x: 0, z: 0, vx: 0, vz: 0, yaw: 0, animation: 'idle',
    lastSeen: now, lastMoveAt: now,
    tokens: SERVER_LIMITS.rateCapacity, tokenAt: now,
  };
}

const clampWorld = (value: number): number =>
  Math.round(Math.max(-SERVER_LIMITS.worldBound,
    Math.min(SERVER_LIMITS.worldBound, value)) * 1e4) / 1e4;

export function consumeRateToken(player: RoomPlayer, now: number, cost = 1): boolean {
  if (!player || !Number.isFinite(now) || !Number.isFinite(cost) || cost <= 0) return false;
  const elapsed = Math.max(0, now - player.tokenAt) / 1000;
  player.tokens = Math.min(
    SERVER_LIMITS.rateCapacity, player.tokens + elapsed * SERVER_LIMITS.rateRefillPerSecond);
  player.tokenAt = Math.max(player.tokenAt, now);
  if (player.tokens < cost) return false;
  player.tokens -= cost;
  return true;
}

export function applyMoveIntent(
  player: RoomPlayer,
  packet: { dx?: unknown; dz?: unknown },
  now: number,
): boolean {
  if (!player || !packet || !Number.isFinite(packet.dx)
    || !Number.isFinite(packet.dz) || !Number.isFinite(now)) return false;
  const dxIn = packet.dx as number;
  const dzIn = packet.dz as number;
  const magnitude = Math.hypot(dxIn, dzIn);
  if (magnitude > 1.001 || !consumeRateToken(player, now, 1.5)) return false;
  const elapsed = Math.max(0, Math.min(0.05, (now - player.lastMoveAt) / 1000));
  player.lastMoveAt = now;
  const scale = magnitude > 1 ? 1 / magnitude : 1;
  const dx = dxIn * scale;
  const dz = dzIn * scale;
  player.vx = dx * SERVER_LIMITS.moveSpeed;
  player.vz = dz * SERVER_LIMITS.moveSpeed;
  player.x = clampWorld(player.x + player.vx * elapsed);
  player.z = clampWorld(player.z + player.vz * elapsed);
  if (magnitude > 0.001) {
    player.yaw = (Math.atan2(dx, dz) + Math.PI * 2) % (Math.PI * 2);
    player.animation = 'run';
  } else {
    player.vx = 0;
    player.vz = 0;
    player.animation = 'idle';
  }
  player.lastSeen = now;
  return true;
}

export function createGameplaySnapshot(
  roomId: string, revision: number,
  players: Map<string, RoomPlayer>, now: number,
): GameplaySnapshot {
  const snapshot: GameplaySnapshot = {
    roomId, revision, serverTime: now,
    players: [...players.values()].map((p) => ({
      id: p.id, x: p.x, z: p.z, vx: p.vx, vz: p.vz,
      yaw: p.yaw, animation: p.animation,
    })),
    stateHash: '',
  };
  snapshot.stateHash = gameplayStateHash(snapshot);
  return snapshot;
}

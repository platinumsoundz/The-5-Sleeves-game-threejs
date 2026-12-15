// Port slice 6 (3D -> Three.js): OPTIONAL hosted room worker fallback.
// Donor: The-5-Sleeves-3D server/cloudflare-worker.js.
//
// Not deployed, no deploy config/secrets in this folder, and the shipped
// game stays peer-to-peer (peerCoop.ts). If an owner ever hosts this,
// they supply: a Durable Object binding named ROOMS (class
// MultiplayerRoom) and an ALLOWED_ORIGINS env var listing exact https
// origins (comma-separated). Localhost origins are allowed for dev.
// Accounts are anonymous-only; socket identity is authoritative and
// packet.from is never used to select a player.

import {
  applyMoveIntent, cleanDisplayName, consumeRateToken, createGameplaySnapshot,
  createPlayer, isSafeRoomId, validateMultiplayerIntent, SERVER_LIMITS,
  type RoomPlayer,
} from './room-core';

// Minimal Cloudflare Workers surface, declared locally so this file
// type-checks without @cloudflare/workers-types installed.
interface WorkerEnv {
  ALLOWED_ORIGINS?: string;
  ROOMS: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
}
interface DurableObjectState {
  acceptWebSocket(socket: WorkerSocket): void;
  getWebSockets(): WorkerSocket[];
}
interface WorkerSocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}
declare const WebSocketPair: new () => Record<string, WorkerSocket>;

interface Attachment {
  playerId?: string;
  greeted?: boolean;
  player?: RoomPlayer | null;
}

const json = (value: unknown, status = 200): Response => new Response(
  JSON.stringify(value),
  { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } },
);

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return json({
        ok: true, service: 'the-5-sleeves-multiplayer',
        mode: 'free-tier-preview', movementAuthority: 'server-side',
        accounts: 'anonymous-only',
      });
    }
    if (request.method !== 'GET' || url.pathname !== '/room') {
      return json({ error: 'not_found' }, 404);
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return json({ error: 'websocket_upgrade_required' }, 426);
    }
    const origin = request.headers.get('Origin') ?? '';
    const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((v) => v.trim()).filter(Boolean);
    const localOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (!localOrigin && (!origin || !allowed.includes(origin))) {
      return json({ error: 'origin_not_allowed' }, 403);
    }
    const roomId = url.searchParams.get('room') ?? '';
    if (!isSafeRoomId(roomId)) return json({ error: 'invalid_room' }, 400);
    const id = env.ROOMS.idFromName(roomId);
    return env.ROOMS.get(id).fetch(request);
  },
};

export class MultiplayerRoom {
  private state: DurableObjectState;
  private revision = 0;
  private players = new Map<string, RoomPlayer>();
  private roomId = '';

  constructor(state: DurableObjectState) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    this.roomId = new URL(request.url).searchParams.get('room') ?? '';
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return json({ error: 'websocket_upgrade_required' }, 426);
    }
    const sockets = new WebSocketPair();
    const [client, server] = Object.values(sockets);
    const playerId = crypto.randomUUID().replace(/-/g, '').slice(0, 24);
    const now = Date.now();
    const player = createPlayer(playerId, 'Sleeve', now);
    this.refreshPlayers();
    if (this.players.size >= SERVER_LIMITS.members) {
      return json({ error: 'room_full' }, 409);
    }
    this.players.set(playerId, player);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ playerId, greeted: false, player } satisfies Attachment);
    server.send(JSON.stringify({
      type: 'connected', playerId, protocolVersion: 1,
      roomCapacity: SERVER_LIMITS.members,
    }));
    this.broadcastRoom();
    return new Response(null, { status: 101, webSocket: client } as ResponseInit);
  }

  private sockets(): WorkerSocket[] { return this.state.getWebSockets(); }

  private attachment(socket: WorkerSocket): Attachment {
    try { return (socket.deserializeAttachment() as Attachment) ?? {}; }
    catch { return {}; }
  }

  private send(socket: WorkerSocket, packet: unknown): boolean {
    try { socket.send(JSON.stringify(packet)); return true; }
    catch { return false; }
  }

  private broadcast(packet: unknown, except: WorkerSocket | null = null): void {
    const data = JSON.stringify(packet);
    for (const socket of this.sockets()) {
      if (socket !== except) {
        try { socket.send(data); } catch { /* dead socket */ }
      }
    }
  }

  private refreshPlayers(): void {
    for (const socket of this.sockets()) {
      const player = this.attachment(socket).player;
      if (player) this.players.set(player.id, player);
    }
  }

  private broadcastRoom(): void {
    this.refreshPlayers();
    this.revision += 1;
    const members = [...this.players.values()]
      .map((p) => ({ id: p.id, name: p.name, ready: p.ready }));
    for (const socket of this.sockets()) {
      const playerId = this.attachment(socket).playerId;
      this.send(socket, {
        type: 'room-snapshot', roomId: this.roomId, playerId,
        revision: this.revision, members, leaderId: members[0]?.id ?? '',
      });
    }
  }

  private broadcastGameplay(now: number = Date.now()): void {
    this.refreshPlayers();
    this.revision += 1;
    this.broadcast({
      type: 'gameplay-snapshot',
      snapshot: createGameplaySnapshot(this.roomId, this.revision, this.players, now),
    });
  }

  private remove(socket: WorkerSocket): void {
    const attachment = this.attachment(socket);
    const { playerId } = attachment;
    attachment.player = null;
    try { socket.serializeAttachment(attachment); } catch { /* gone */ }
    if (playerId && this.players.delete(playerId)) {
      this.broadcastRoom();
      this.broadcastGameplay();
    }
  }

  webSocketMessage(socket: WorkerSocket, message: string): void {
    const attachment = this.attachment(socket);
    const player = attachment.player;
    if (player) this.players.set(player.id, player);
    if (!player || typeof message !== 'string'
      || new TextEncoder().encode(message).byteLength > SERVER_LIMITS.packetBytes) {
      socket.close(1009, 'Invalid packet');
      return;
    }
    let packet: Record<string, unknown>;
    try { packet = JSON.parse(message) as Record<string, unknown>; }
    catch { socket.close(1007, 'Invalid JSON'); return; }
    if (!validateMultiplayerIntent(packet)) {
      // Invalid packets still cost a rate token; exhausted budget closes.
      if (!consumeRateToken(player, Date.now())) {
        socket.close(1008, 'Rate limited');
        return;
      }
      this.send(socket, { type: 'error', code: 'invalid_intent' });
      return;
    }
    if (['join', 'leave'].includes(packet.type)
      && packet.lobby !== this.roomId) {
      this.send(socket, { type: 'error', code: 'room_mismatch' });
      return;
    }
    const now = Date.now();
    if (!attachment.greeted) {
      if (packet.type !== 'hello' || !consumeRateToken(player, now)) {
        socket.close(1008, 'Hello required');
        return;
      }
      attachment.greeted = true;
      player.name = cleanDisplayName(packet.name);
      attachment.player = player;
      socket.serializeAttachment(attachment);
      this.send(socket, { type: 'hello-accepted', playerId: player.id, protocolVersion: 1 });
      this.broadcastRoom();
      return;
    }
    if (packet.type === 'hello') {
      if (!consumeRateToken(player, now)) {
        this.send(socket, { type: 'error', code: 'rate_limited' });
        return;
      }
      this.send(socket, { type: 'error', code: 'already_greeted' });
      return;
    }
    if (['join', 'leave', 'party-invite', 'party-accept', 'party-decline',
      'room-resume', 'party-leave', 'weapon-modules-configure', 'attack-intent']
      .includes(packet.type) && !consumeRateToken(player, now)) {
      this.send(socket, { type: 'error', code: 'rate_limited' });
      return;
    }
    switch (packet.type) {
      case 'join':
        player.lastSeen = now;
        this.send(socket, { type: 'joined', roomId: packet.lobby, playerId: player.id });
        this.broadcastRoom();
        break;
      case 'ready':
        if (!consumeRateToken(player, now)) {
          this.send(socket, { type: 'error', code: 'rate_limited' });
          return;
        }
        player.ready = packet.ready as boolean;
        player.lastSeen = now;
        attachment.player = player;
        socket.serializeAttachment(attachment);
        this.broadcastRoom();
        break;
      case 'chat':
        if (!consumeRateToken(player, now, 2)) {
          this.send(socket, { type: 'error', code: 'rate_limited' });
          return;
        }
        this.broadcast({
          type: 'chat', id: crypto.randomUUID(), from: player.id,
          name: player.name,
          text: String(packet.text).slice(0, SERVER_LIMITS.chatLength), at: now,
        });
        break;
      case 'move-intent':
        if (applyMoveIntent(player, packet, now)) {
          attachment.player = player;
          socket.serializeAttachment(attachment);
          this.broadcastGameplay(now);
        } else {
          this.send(socket, { type: 'error', code: 'movement_rejected' });
        }
        break;
      case 'leave':
        this.remove(socket);
        socket.close(1000, 'Left room');
        break;
      default:
        this.send(socket, { type: 'error', code: 'not_implemented' });
    }
  }

  webSocketClose(socket: WorkerSocket): void { this.remove(socket); }
  webSocketError(socket: WorkerSocket): void { this.remove(socket); }
}

// Peer-hosted co-op party (platinum directive 2026-12-15: all online
// modes peer-to-peer until a persistent server is set up).
//
// Transport audit, honestly: this game previously had NO online
// transport at all — socialDaily.ts is a local shell (party plan,
// drafts, queued gift intents, bundled notices, local daily quests)
// and guildSocial.ts is local labels. This module adds the first
// real transport: a WebRTC data channel to a peer host, with manual
// invite/answer codes because no signalling server exists. The host
// is authoritative for the party roster, ready flags, party chat and
// gift routing; guests send intents only. Roster contains only
// actually-connected peers — empty slots stay empty, no fake players.
//
// What this is not: account social. Friend lists, direct messages to
// offline accounts, developer notices as a live feed and any ranked
// mode still need the Sanctuary/SmartHub account service (endpoint
// null) and stay disabled in socialDaily.ts. Party chat and display
// gift plaques between connected peers work now; gifts are the
// existing socialDaily catalogue, display only — no credits, Shards
// or paid balance move, ever. Received gifts persist local-first
// (save tier: local, cloud endpoint null).
//
// Host migration: the host checkpoints a bundle (party code, chat
// log, applied gift ids) to guests. A guest can promote: epoch+1,
// same party code, roster restarts with only the new host (players
// rejoin by invite — nobody invented or duplicated), gift ids already
// applied stay applied, bundle replay is refused. World-state sync
// of the 3D scene itself is not claimed; this is the party/social
// layer the engine can attach presence to.
import { GIFT_CATALOGUE, MAX_PARTY_COMPANIONS, giftById } from './socialDaily';
import {
  filterChatForViewer, isBlocked, sanitizeSocialSafety, stripContactDetails,
  type SocialSafetyState,
} from './socialSafety';

export const PEER_COOP_TRANSPORT = Object.freeze({
  mode: 'peer-hosted', transport: 'webrtc-datachannel',
  signalling: 'manual-invite-code', serverRequired: false,
  hostAuthoritative: true, accountEndpoint: null,
  ranked: 'closed-until-sanctuary-smarthub-verification',
  worldSync: 'presence-only-not-authoritative-world-sim',
  calls: 'flag-off-turn-not-configured',
});
export const PEER_PARTY_MAX = MAX_PARTY_COMPANIONS + 1; // host + 3
export const PEER_GIFTS_PER_DAY = 5;
export const PEER_CHAT_MAX = 280;
export { GIFT_CATALOGUE };

export type PeerElement = 'wind' | 'water' | 'earth' | 'fire';
export interface PeerPresence {
  x: number; y: number; z: number; heading: number;
  element: PeerElement | null; at: number;
}
export interface PeerMember {
  id: string; name: string; ready: boolean; host: boolean; connected: boolean;
  presence?: PeerPresence | null;
}
export interface PeerChatLine { id: string; fromName: string; text: string; at: number }
export interface PeerGiftEntry {
  id: string; giftId: string; giftName: string; fromName: string;
  at: number; claimed: boolean; displayOnly: true;
}
export interface PeerPartyView {
  code: string; epoch: number; members: PeerMember[];
  chat: PeerChatLine[]; maxMembers: number;
}
export interface MigrationBundle {
  version: 1; kind: 'peer-party-migration'; id: string; epoch: number;
  code: string; chat: PeerChatLine[]; appliedGiftIds: string[];
  exportedAt: number;
}
type Packet = { version: 1; type: string; [key: string]: unknown };
type Send = (packet: Packet) => void;

const cleanName = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 28) return null;
  if ([...name].some((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return ch === '<' || ch === '>' || code <= 0x1f || (code >= 0x7f && code <= 0x9f);
  })) return null;
  // Cipher is Ajaye’s bonded ally after the first tower, never a peer
  // party identity. Dark is a Darkness-spirit identity, not a domain.
  if (name.toLowerCase() === 'cipher') return null;
  return name;
};
const cleanChat = (raw: unknown): string => typeof raw === 'string'
  ? [...raw].filter((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code > 0x1f && !(code >= 0x7f && code <= 0x9f) && ch !== '<' && ch !== '>';
    }).join('').trim().slice(0, PEER_CHAT_MAX)
  : '';

// --- Manual signalling codes (same S5P1 format as Fighting) ------------
const SIGNAL_PREFIX = 'S5P1.';
export function encodeSignal(input: {
  kind: 'offer' | 'answer'; description: { type: string; sdp: string };
  partyCode?: string | null; epoch?: number;
}): string {
  if (input.description?.type !== input.kind || !input.description?.sdp) {
    throw new TypeError('a matching SDP description is required');
  }
  const json = JSON.stringify({
    v: 1, kind: input.kind, sdp: input.description.sdp,
    lobbyCode: input.partyCode || null, epoch: input.epoch || 1,
  });
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return SIGNAL_PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeSignal(code: unknown):
  | { ok: true; kind: 'offer' | 'answer'; description: { type: string; sdp: string }; partyCode: string | null; epoch: number }
  | { ok: false; reason: string } {
  if (typeof code !== 'string' || code.length > 24000) return { ok: false, reason: 'invalid-code' };
  const trimmed = code.trim();
  if (!trimmed.startsWith(SIGNAL_PREFIX)) return { ok: false, reason: 'invalid-code' };
  try {
    const base64 = trimmed.slice(SIGNAL_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
    const parsed = JSON.parse(new TextDecoder().decode(
      Uint8Array.from(atob(padded), (ch) => ch.charCodeAt(0))));
    if (!parsed || parsed.v !== 1 || (parsed.kind !== 'offer' && parsed.kind !== 'answer')
      || typeof parsed.sdp !== 'string' || !parsed.sdp || parsed.sdp.length > 20000) {
      return { ok: false, reason: 'invalid-code' };
    }
    return {
      ok: true, kind: parsed.kind,
      description: { type: parsed.kind, sdp: parsed.sdp },
      partyCode: typeof parsed.lobbyCode === 'string' ? parsed.lobbyCode : null,
      epoch: Number.isSafeInteger(parsed.epoch) && parsed.epoch > 0 ? parsed.epoch : 1,
    };
  } catch { return { ok: false, reason: 'invalid-code' }; }
}

// Minimal RTC shapes so tests can inject fakes; browsers pass the real
// RTCPeerConnection/RTCDataChannel.
export interface RtcChannelLike {
  readyState: string;
  send(data: string): void;
  close(): void;
  addEventListener?: (type: string, fn: (event: never) => void) => void;
  onmessage?: ((event: { data: unknown }) => void) | null;
  onopen?: (() => void) | null;
  onclose?: (() => void) | null;
}
export interface RtcPeerLike {
  iceGatheringState?: string;
  localDescription?: { type: string; sdp: string } | null;
  createDataChannel(label: string, init?: object): RtcChannelLike;
  createOffer(): Promise<{ type: string; sdp: string }>;
  createAnswer(): Promise<{ type: string; sdp: string }>;
  setLocalDescription(d: { type: string; sdp: string }): Promise<void>;
  setRemoteDescription(d: { type: string; sdp: string }): Promise<void>;
  addEventListener?: (type: string, fn: (event: never) => void) => void;
  ondatachannel?: ((event: { channel: RtcChannelLike }) => void) | null;
  close?: () => void;
}
export type RtcFactory = (config: { iceServers: unknown[] }) => RtcPeerLike;
const defaultRtcFactory: RtcFactory = (config) => {
  const Impl = (globalThis as { RTCPeerConnection?: unknown }).RTCPeerConnection;
  if (typeof Impl !== 'function') throw new Error('WebRTC is unavailable in this browser');
  return new (Impl as new (c: unknown) => RtcPeerLike)(config);
};
function waitIceComplete(pc: RtcPeerLike, timeoutMs = 3000): Promise<void> {
  if (pc.iceGatheringState === 'complete' || typeof pc.addEventListener !== 'function') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    pc.addEventListener?.('icegatheringstatechange', (() => {
      if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); }
    }) as never);
  });
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
let idCounter = 0;
const defaultId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(++idCounter).toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;

// --- Host -----------------------------------------------------------------
interface HostMember extends PeerMember { send: Send; chatTimes: number[]; presenceTimes: number[] }
export class PeerPartyHost {
  readonly code: string;
  readonly epoch: number;
  private members = new Map<string, HostMember>();
  private chat: PeerChatLine[] = [];
  private appliedGiftIds = new Set<string>();
  private appliedBundles = new Set<string>();
  private giftSent = new Map<string, { day: string; total: number }>();
  private pendingPeers: RtcPeerLike[] = [];
  private peers = new Set<RtcPeerLike>();
  private channels = new Set<RtcChannelLike>();
  private now: () => number;
  private makeId: (prefix: string) => string;
  private rtcFactory: RtcFactory;
  private iceServers: unknown[];
  private safety: SocialSafetyState;
  onChange: (view: PeerPartyView) => void = () => {};
  onGift: (entry: PeerGiftEntry) => void = () => {};

  constructor(options: {
    hostName: string; code?: string; epoch?: number;
    chat?: PeerChatLine[]; appliedGiftIds?: string[];
    now?: () => number; makeId?: (prefix: string) => string;
    rtcFactory?: RtcFactory; iceServers?: unknown[];
    onLocalPacket?: Send; safety?: SocialSafetyState;
  }) {
    this.now = options.now || (() => Date.now());
    this.makeId = options.makeId || defaultId;
    this.rtcFactory = options.rtcFactory || defaultRtcFactory;
    this.iceServers = options.iceServers || [];
    this.safety = sanitizeSocialSafety(options.safety ?? null);
    this.epoch = options.epoch || 1;
    this.code = options.code || Array.from({ length: 6 },
      () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
    this.chat = (options.chat || []).slice(-50);
    this.appliedGiftIds = new Set(options.appliedGiftIds || []);
    const name = cleanName(options.hostName) || 'Ajaye';
    this.members.set('host', {
      id: 'host', name, ready: false, host: true, connected: true,
      chatTimes: [], presenceTimes: [], presence: null,
      send: options.onLocalPacket || (() => {}),
    });
  }

  view(): PeerPartyView {
    return {
      code: this.code, epoch: this.epoch, maxMembers: PEER_PARTY_MAX,
      members: [...this.members.values()].map(({ send: _s, chatTimes: _c, presenceTimes: _p, ...m }) => m),
      chat: [...this.chat],
    };
  }
  private broadcast(packet: Packet): void {
    for (const member of this.members.values()) {
      if (member.connected) { try { member.send(packet); } catch { /* dead channel */ } }
    }
    this.onChange(this.view());
  }
  private publishState(): void {
    this.broadcast({ version: 1, type: 'party_state', party: this.view() });
  }

  // Local host intents go through the same validation as guests.
  localIntent(packet: Packet): { ok: boolean; reason?: string; entryId?: string } {
    return this.route('host', packet);
  }

  route(memberId: string, raw: unknown): { ok: boolean; reason?: string; entryId?: string } {
    const member = this.members.get(memberId);
    if (!member || !member.connected) return { ok: false, reason: 'unknown-member' };
    const packet = raw as Packet;
    if (!packet || packet.version !== 1 || typeof packet.type !== 'string') {
      return { ok: false, reason: 'unsupported' };
    }
    const fail = (reason: string) => {
      member.send({ version: 1, type: 'error', reason });
      return { ok: false, reason };
    };
    switch (packet.type) {
      case 'hello': {
        const name = cleanName(packet.name);
        if (!name) return fail('invalid-name');
        if (memberId !== 'host' && isBlocked(this.safety, name)) {
          const result = fail('blocked-by-host');
          this.disconnect(memberId);
          return result;
        }
        member.name = name;
        member.send({ version: 1, type: 'welcome', you: memberId, party: this.view() });
        this.publishState();
        return { ok: true };
      }
      case 'ready':
        member.ready = packet.ready !== false;
        this.publishState();
        return { ok: true };
      case 'chat': {
        if (memberId !== 'host' && isBlocked(this.safety, member.name)) return fail('blocked-by-host');
        const rawText = cleanChat(packet.text);
        const text = this.safety.ageBand === 'adult' ? rawText : stripContactDetails(rawText);
        if (!text) return fail('empty-chat');
        const at = this.now();
        member.chatTimes = member.chatTimes.filter((t) => at - t < 60000);
        if (member.chatTimes.length >= 20) return fail('chat-rate-limited');
        member.chatTimes.push(at);
        const line = { id: this.makeId('chat'), fromName: member.name, text, at };
        this.chat = [...this.chat.slice(-49), line];
        this.broadcast({ version: 1, type: 'chat', line, party: this.view() });
        return { ok: true };
      }
      case 'gift': {
        if (memberId !== 'host' && isBlocked(this.safety, member.name)) return fail('blocked-by-host');
        const gift = giftById(packet.giftId);
        if (!gift) return fail('unknown-gift');
        const target = typeof packet.toId === 'string'
          ? this.members.get(packet.toId) : undefined;
        if (!target || !target.connected || target.id === member.id) {
          return fail('no-peer-to-gift');
        }
        const day = new Date(this.now()).toISOString().slice(0, 10);
        const sent = this.giftSent.get(member.id);
        const sentToday = sent?.day === day ? sent.total : 0;
        if (sentToday >= PEER_GIFTS_PER_DAY) return fail('gift-daily-cap');
        this.giftSent.set(member.id, { day, total: sentToday + 1 });
        const entry: PeerGiftEntry = {
          id: this.makeId('peer-gift'), giftId: gift.id, giftName: gift.name,
          fromName: member.name, at: this.now(), claimed: false, displayOnly: true,
        };
        if (this.appliedGiftIds.has(entry.id)) return fail('duplicate-gift');
        this.appliedGiftIds.add(entry.id);
        if (target.id === 'host') this.onGift(entry);
        else target.send({ version: 1, type: 'gift_received', entry });
        member.send({
          version: 1, type: 'gift_sent', entryId: entry.id, giftName: gift.name,
          targetName: target.name, giftsRemainingToday: PEER_GIFTS_PER_DAY - sentToday - 1,
        });
        return { ok: true, entryId: entry.id };
      }
      case 'presence': {
        // Presence port-gap slice: bounded, rate-limited position/heading
        // for rendering remote operatives. Host validates shape only —
        // this is NOT authoritative world simulation, combat, loot or
        // save state, and a modified client can lie about position.
        const at = this.now();
        member.presenceTimes = member.presenceTimes.filter((t) => at - t < 1000);
        if (member.presenceTimes.length >= 10) return fail('presence-rate-limited');
        const num = (v: unknown, limit: number) =>
          typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit ? v : null;
        const x = num(packet.x, 9200); const y = num(packet.y, 500);
        const z = num(packet.z, 9200); const heading = num(packet.heading, Math.PI * 2);
        if (x === null || y === null || z === null || heading === null) {
          return fail('invalid-presence');
        }
        const element = packet.element === 'wind' || packet.element === 'water'
          || packet.element === 'earth' || packet.element === 'fire'
          ? packet.element : null; // Dark/Spirit are never selectable elements
        member.presenceTimes.push(at);
        member.presence = { x, y, z, heading, element, at };
        this.publishState();
        return { ok: true };
      }
      case 'leave':
        this.disconnect(memberId);
        return { ok: true };
      default:
        return fail('unsupported');
    }
  }

  disconnect(memberId: string): void {
    const member = this.members.get(memberId);
    if (!member || member.host) return;
    this.members.delete(memberId);
    this.publishState();
  }

  attachChannel(channel: RtcChannelLike): { memberId: () => string | null } {
    this.channels.add(channel);
    let memberId: string | null = null;
    const start = () => {
      if (memberId) return;
      if (this.members.size >= PEER_PARTY_MAX) {
        channel.send(JSON.stringify({ version: 1, type: 'error', reason: 'party-full' }));
        channel.close();
        return;
      }
      memberId = this.makeId('peer');
      this.members.set(memberId, {
        id: memberId, name: 'Guest', ready: false, host: false, connected: true,
        chatTimes: [], presenceTimes: [], presence: null,
        send: (packet) => {
          if (channel.readyState === 'open') channel.send(JSON.stringify(packet));
        },
      });
      this.publishState();
    };
    const onMessage = (event: { data?: unknown }) => {
      if (!memberId) return;
      let packet: unknown = event?.data ?? event;
      if (typeof packet === 'string') {
        if (packet.length > 65536) return;
        try { packet = JSON.parse(packet); } catch { return; }
      }
      this.route(memberId, packet);
    };
    const onClose = () => { if (memberId) this.disconnect(memberId); };
    if (typeof channel.addEventListener === 'function') {
      channel.addEventListener('message', onMessage as never);
      channel.addEventListener('close', onClose as never);
      if (channel.readyState === 'open') start();
      else channel.addEventListener('open', start as never);
    } else {
      channel.onmessage = onMessage; channel.onclose = onClose;
      if (channel.readyState === 'open') start(); else channel.onopen = start;
    }
    return { memberId: () => memberId };
  }

  /** Leave: close every peer connection/channel this host opened.
   *  Guests see a disconnect (and can promote from a checkpoint);
   *  nothing is sent after close and the party is not kept alive. */
  close(): void {
    for (const channel of this.channels) {
      try { channel.close(); } catch { /* already closed */ }
    }
    for (const pc of this.peers) {
      try { pc.close?.(); } catch { /* already closed */ }
    }
    this.channels.clear();
    this.peers.clear();
    this.pendingPeers = [];
  }

  async createInvite(): Promise<string> {
    const pc = this.rtcFactory({ iceServers: this.iceServers });
    this.peers.add(pc);
    const channel = pc.createDataChannel('the-5-sleeves', { ordered: true });
    this.attachChannel(channel);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIceComplete(pc);
    this.pendingPeers.push(pc);
    return encodeSignal({
      kind: 'offer', description: pc.localDescription || offer,
      partyCode: this.code, epoch: this.epoch,
    });
  }

  async acceptAnswer(code: string): Promise<{ ok: boolean; reason?: string }> {
    const decoded = decodeSignal(code);
    if (!decoded.ok || decoded.kind !== 'answer') return { ok: false, reason: 'invalid-answer' };
    const pc = this.pendingPeers.shift();
    if (!pc) return { ok: false, reason: 'no-pending-invite' };
    await pc.setRemoteDescription(decoded.description);
    return { ok: true };
  }

  migrationBundle(): MigrationBundle {
    return {
      version: 1, kind: 'peer-party-migration', id: this.makeId('migration'),
      epoch: this.epoch, code: this.code, chat: [...this.chat],
      appliedGiftIds: [...this.appliedGiftIds], exportedAt: this.now(),
    };
  }
  checkpointToGuests(): MigrationBundle {
    const bundle = this.migrationBundle();
    this.broadcast({ version: 1, type: 'checkpoint', bundle });
    return bundle;
  }

  static fromMigration(bundle: unknown, options: {
    hostName: string; rtcFactory?: RtcFactory; iceServers?: unknown[];
    now?: () => number; onLocalPacket?: Send; safety?: SocialSafetyState;
  }): { ok: true; host: PeerPartyHost; epoch: number; note: string }
    | { ok: false; reason: string } {
    const b = bundle as MigrationBundle;
    if (!b || b.version !== 1 || b.kind !== 'peer-party-migration'
      || typeof b.id !== 'string' || !Number.isSafeInteger(b.epoch)
      || typeof b.code !== 'string' || !b.code) {
      return { ok: false, reason: 'invalid-bundle' };
    }
    const host = new PeerPartyHost({
      ...options, code: b.code, epoch: b.epoch + 1,
      chat: Array.isArray(b.chat) ? b.chat : [],
      appliedGiftIds: Array.isArray(b.appliedGiftIds) ? b.appliedGiftIds : [],
    });
    host.appliedBundles.add(b.id);
    return {
      ok: true, host, epoch: host.epoch,
      note: 'Party code reopened with only the new host; peers rejoin by invite. Chat and applied gift ids carried over — nothing duplicated.',
    };
  }
  importMigration(bundle: unknown): { ok: boolean; reason?: string } {
    const b = bundle as MigrationBundle;
    if (!b || typeof b.id !== 'string') return { ok: false, reason: 'invalid-bundle' };
    if (this.appliedBundles.has(b.id)) return { ok: false, reason: 'already-applied' };
    if (!Number.isSafeInteger(b.epoch) || b.epoch < this.epoch) {
      return { ok: false, reason: 'stale-epoch' };
    }
    return { ok: false, reason: 'promote-with-fromMigration' };
  }
}

// --- Guest ------------------------------------------------------------------
export class PeerPartyGuest {
  party: PeerPartyView | null = null;
  you: string | null = null;
  checkpoint: MigrationBundle | null = null;
  notice: string | null = null;
  inbox: PeerGiftInbox;
  onChange: () => void = () => {};
  /** Host-confirmed gift receipt (entry id) — deed hook, never the click. */
  onGiftSent: (entryId: string) => void = () => {};
  /** Newly received gift entry (duplicates do not re-fire). */
  onGiftReceived: (entry: PeerGiftEntry) => void = () => {};
  private channel: RtcChannelLike | null = null;
  private storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  private safety: SocialSafetyState;

  constructor(
    storage: Pick<Storage, 'getItem' | 'setItem'> | null = null,
    safety?: SocialSafetyState,
  ) {
    this.storage = storage;
    this.safety = sanitizeSocialSafety(safety ?? null);
    this.inbox = loadPeerGiftInbox(storage || undefined);
  }
  attach(channel: RtcChannelLike, name: string): void {
    this.channel = channel;
    const onMessage = (event: { data?: unknown }) => {
      let packet: unknown = event?.data ?? event;
      if (typeof packet === 'string') {
        try { packet = JSON.parse(packet); } catch { return; }
      }
      this.receive(packet as Packet);
    };
    if (typeof channel.addEventListener === 'function') {
      channel.addEventListener('message', onMessage as never);
      channel.addEventListener('close', (() => {
        this.notice = this.checkpoint
          ? 'Host disconnected. You hold a checkpoint and can take over hosting.'
          : 'Host disconnected.';
        this.onChange();
      }) as never);
    } else channel.onmessage = onMessage;
    const hello = () => this.send({ version: 1, type: 'hello', name });
    if (channel.readyState === 'open') hello();
    else if (typeof channel.addEventListener === 'function') {
      channel.addEventListener('open', hello as never);
    } else channel.onopen = hello;
  }
  /** Leave: close the data channel to the host. */
  close(): void {
    try { this.channel?.close(); } catch { /* already closed */ }
    this.channel = null;
  }
  send(packet: Packet): boolean {
    if (!this.channel || this.channel.readyState !== 'open') return false;
    this.channel.send(JSON.stringify(packet));
    return true;
  }
  setReady(ready: boolean): boolean { return this.send({ version: 1, type: 'ready', ready }); }
  chat(text: string): boolean { return this.send({ version: 1, type: 'chat', text }); }
  gift(toId: string, giftId: string): boolean {
    return this.send({ version: 1, type: 'gift', toId, giftId });
  }
  presence(p: Omit<PeerPresence, 'at'>): boolean {
    return this.send({ version: 1, type: 'presence', ...p });
  }
  private filtered(party: PeerPartyView): PeerPartyView {
    return { ...party, chat: filterChatForViewer(party.chat || [], this.safety) };
  }
  receive(packet: Packet): void {
    if (!packet || packet.version !== 1) return;
    switch (packet.type) {
      case 'welcome':
        this.you = typeof packet.you === 'string' ? packet.you : null;
        this.party = this.filtered(packet.party as PeerPartyView);
        break;
      case 'party_state': case 'chat':
        this.party = this.filtered(packet.party as PeerPartyView);
        break;
      case 'gift_received': {
        const entry = packet.entry as PeerGiftEntry;
        if (entry && isBlocked(this.safety, entry.fromName || '')) break;
        let result = receivePeerGift(this.inbox, entry);
        if (result.ok && !result.duplicate) {
          let commit = commitPeerGiftInboxChange({
            base: this.inbox, next: result.inbox, storage: this.storage || undefined,
          });
          if (commit.status === 'stale') {
            // Another tab banked gifts meanwhile: replay this receipt
            // onto the stored inbox once instead of erasing theirs.
            result = receivePeerGift(commit.state, entry);
            commit = result.ok && !result.duplicate
              ? commitPeerGiftInboxChange({
                base: commit.state, next: result.inbox, storage: this.storage || undefined,
              })
              : { status: 'saved', state: commit.state };
          }
          this.inbox = commit.state;
          if (commit.status === 'saved') {
            this.notice = `${entry.fromName} sent you ${entry.giftName} (display only, kept on this device).`;
            this.onGiftReceived(entry);
          } else {
            this.notice = `${entry.fromName} sent you ${entry.giftName}, but it could not be kept on this device (storage unavailable).`;
          }
        }
        break;
      }
      case 'gift_sent':
        this.notice = `${String(packet.giftName)} sent to ${String(packet.targetName)} (display only).`;
        if (typeof packet.entryId === 'string' && packet.entryId) {
          this.onGiftSent(packet.entryId);
        }
        break;
      case 'checkpoint':
        if ((packet.bundle as MigrationBundle)?.kind === 'peer-party-migration') {
          this.checkpoint = packet.bundle as MigrationBundle;
        }
        break;
      case 'error':
        this.notice = `Peer party: ${String(packet.reason)}`;
        break;
      default: break;
    }
    this.onChange();
  }
}

export async function acceptPeerInvite(code: string, options: {
  name: string; rtcFactory?: RtcFactory; iceServers?: unknown[];
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  safety?: SocialSafetyState;
}): Promise<{ ok: true; answerCode: string; partyCode: string | null; guest: PeerPartyGuest }
  | { ok: false; reason: string }> {
  const decoded = decodeSignal(code);
  if (!decoded.ok || decoded.kind !== 'offer') return { ok: false, reason: 'invalid-invite' };
  const pc = (options.rtcFactory || defaultRtcFactory)({ iceServers: options.iceServers || [] });
  const guest = new PeerPartyGuest(options.storage || null, options.safety);
  const onChannel = (event: { channel: RtcChannelLike }) => guest.attach(event.channel, options.name);
  if (typeof pc.addEventListener === 'function') pc.addEventListener('datachannel', onChannel as never);
  else pc.ondatachannel = onChannel;
  await pc.setRemoteDescription(decoded.description);
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await waitIceComplete(pc);
  return {
    ok: true, guest, partyCode: decoded.partyCode,
    answerCode: encodeSignal({
      kind: 'answer', description: pc.localDescription || answer, epoch: decoded.epoch,
    }),
  };
}

// --- Local-first peer gift inbox -------------------------------------------
export const PEER_COOP_KEY = 'sleeves-threejs.peer-gifts.v1';
export const PEER_GIFT_SAVE_TIER = Object.freeze({
  tier: 'local-first', cloudEndpoint: null,
  note: 'Peer gifts persist on this device only; email/cloud is optional and not set up (endpoint null).',
});
export interface PeerGiftInbox { version: 1; entries: PeerGiftEntry[] }

export function sanitizePeerGiftInbox(raw: unknown): PeerGiftInbox {
  const rows = Array.isArray((raw as PeerGiftInbox)?.entries)
    ? (raw as PeerGiftInbox).entries : Array.isArray(raw) ? raw : [];
  const seen = new Set<string>();
  const entries: PeerGiftEntry[] = [];
  for (const row of rows as PeerGiftEntry[]) {
    if (!row || typeof row.id !== 'string' || !row.id || seen.has(row.id)) continue;
    const gift = giftById(row.giftId);
    const fromName = cleanName(row.fromName);
    if (!gift || !fromName) continue;
    seen.add(row.id);
    entries.push({
      id: row.id.slice(0, 64), giftId: gift.id, giftName: gift.name, fromName,
      at: Number.isFinite(row.at) ? row.at : 0,
      claimed: row.claimed === true, displayOnly: true,
    });
    if (entries.length >= 50) break;
  }
  return { version: 1, entries };
}
export function loadPeerGiftInbox(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof localStorage !== 'undefined' ? localStorage : undefined,
): PeerGiftInbox {
  try {
    const raw = storage?.getItem(PEER_COOP_KEY);
    return raw ? sanitizePeerGiftInbox(JSON.parse(raw)) : sanitizePeerGiftInbox(null);
  } catch { return sanitizePeerGiftInbox(null); }
}
export interface PeerGiftInboxStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** False on quota/private mode or a silent no-op write (read-back);
 *  false also when no storage exists at all (session-only inbox). */
export function savePeerGiftInbox(
  inbox: PeerGiftInbox,
  storage: PeerGiftInboxStorage | undefined =
    typeof localStorage !== 'undefined' ? localStorage : undefined,
): boolean {
  if (!storage) return false;
  try {
    const text = JSON.stringify(sanitizePeerGiftInbox(inbox));
    storage.setItem(PEER_COOP_KEY, text);
    return storage.getItem(PEER_COOP_KEY) === text;
  } catch { return false; }
}

export function peerGiftInboxStatesEqual(a: PeerGiftInbox, b: PeerGiftInbox): boolean {
  return JSON.stringify(sanitizePeerGiftInbox(a)) === JSON.stringify(sanitizePeerGiftInbox(b));
}

export type PeerGiftInboxCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One inbox change as a transaction: a stale tab refuses and hands
 *  back the stored inbox instead of erasing another tab's gifts; a
 *  failed/silent write hands back `base` so a gift is never announced
 *  as kept when a reload would lose it. With no storage at all the
 *  inbox is session-only by design and the change applies in-session. */
export function commitPeerGiftInboxChange({ base, next, storage }: {
  base: PeerGiftInbox;
  next: PeerGiftInbox;
  storage?: PeerGiftInboxStorage;
}): { status: PeerGiftInboxCommitStatus; state: PeerGiftInbox } {
  const resolved = storage
    ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!resolved) return { status: 'saved', state: sanitizePeerGiftInbox(next) };
  const stored = loadPeerGiftInbox(resolved);
  if (!peerGiftInboxStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!savePeerGiftInbox(next, resolved)) {
    return { status: 'write-failed', state: sanitizePeerGiftInbox(base) };
  }
  return { status: 'saved', state: sanitizePeerGiftInbox(next) };
}
export function receivePeerGift(inbox: PeerGiftInbox, entry: PeerGiftEntry):
  { ok: boolean; duplicate?: boolean; reason?: string; inbox: PeerGiftInbox } {
  const current = sanitizePeerGiftInbox(inbox);
  if (!entry || !giftById(entry.giftId) || !cleanName(entry.fromName)
    || typeof entry.id !== 'string' || !entry.id) {
    return { ok: false, reason: 'invalid-gift', inbox: current };
  }
  if (current.entries.some((row) => row.id === entry.id)) {
    return { ok: true, duplicate: true, inbox: current };
  }
  return {
    ok: true, duplicate: false,
    inbox: sanitizePeerGiftInbox({ entries: [entry, ...current.entries] }),
  };
}
export function claimPeerGift(inbox: PeerGiftInbox, entryId: string):
  { ok: boolean; reason?: string; inbox: PeerGiftInbox } {
  const current = sanitizePeerGiftInbox(inbox);
  const entry = current.entries.find((row) => row.id === entryId);
  if (!entry) return { ok: false, reason: 'entry-not-found', inbox: current };
  entry.claimed = true;
  return { ok: true, inbox: current };
}

/**
 * phonePad.ts — phone-as-controller pairing for local co-op (2026-12-17).
 *
 * Original implementation reusing the ecosystem's own Playfield
 * phone-controller pattern (room codes, compact WebRTC session codes,
 * BroadcastChannel same-device transport, fail-closed validation,
 * 1.5 s silence neutralise). No third-party code.
 *
 * Ownership: when the game runs inside The Guild, the Guild hub owns
 * controller slots/profiles and forwards input over the
 * `guild.controllers` bridge (see guildBridge.ts); this module is the
 * standalone fallback (game opened directly) and the wire protocol the
 * Guild's own phone page speaks. A guest phone sends input only — no
 * account, no tokens, nothing to spend/unlock/save. No signalling
 * server: players exchange compact session codes by QR/copy-paste; a
 * public STUN server only discovers addresses already inside those
 * codes, and host candidates alone work on the same Wi-Fi.
 */

export const PAD_PROTOCOL = 1;
export const PAD_GAME = 'sleeves';
export const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; /* no 0/O/1/I/L */
export const ROOM_LENGTH = 6;
export const INPUT_TIMEOUT_MS = 1500;
const MAX_MESSAGE_BYTES = 2048;

export const PAD_AXES = ['moveX', 'moveY', 'camX', 'camY'] as const;
export const PAD_BUTTONS = [
  'jump', 'attack', 'cast', 'dash', 'block', 'sprint', 'interact', 'start', 'pause',
] as const;
export type PadAxis = (typeof PAD_AXES)[number];
export type PadButton = (typeof PAD_BUTTONS)[number];

export interface PadInput {
  axes: Record<PadAxis, number>;
  buttons: Record<PadButton, boolean>;
}

export const neutralPadInput = (): PadInput => ({
  axes: { moveX: 0, moveY: 0, camX: 0, camY: 0 },
  buttons: Object.fromEntries(PAD_BUTTONS.map((name) => [name, false])) as Record<PadButton, boolean>,
});

export function makeRoomCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_LENGTH; i += 1) {
    code += ROOM_ALPHABET[Math.min(ROOM_ALPHABET.length - 1,
      Math.floor(random() * ROOM_ALPHABET.length))];
  }
  return code;
}
export const isRoomCode = (value: unknown): value is string =>
  typeof value === 'string' && value.length === ROOM_LENGTH
  && [...value].every((ch) => ROOM_ALPHABET.includes(ch));
export const normalizeRoomCode = (value: unknown): string | null => {
  const code = String(value ?? '').trim().toUpperCase().replace(/[\s-]/g, '');
  return isRoomCode(code) ? code : null;
};

/** Controller-page URL for a room, relative to the host page. */
export function controllerUrl(base: string, room: string): string | null {
  if (!isRoomCode(room)) return null;
  try {
    const url = new URL('controller.html', base);
    url.searchParams.set('c', room);
    return url.toString();
  } catch { return null; }
}

const clampAxis = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(-1, Math.min(1, value)) : null;

export type PadMessage =
  | { type: 'hello' | 'welcome' | 'ping' | 'pong' | 'bye'; room: string }
  | { type: 'input'; room: string; seq: number; axes: PadInput['axes']; buttons: PadInput['buttons'] };

/**
 * Validate + normalise one wire message. Null for anything malformed,
 * oversized, wrong protocol/room/game, or with non-finite axes — the
 * caller drops it and keeps prior state (fail-closed).
 */
export function validatePadMessage(raw: unknown, room: string): PadMessage | null {
  let message: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > MAX_MESSAGE_BYTES) return null;
    try { message = JSON.parse(raw); } catch { return null; }
  }
  if (!message || typeof message !== 'object' || Array.isArray(message)) return null;
  const m = message as Record<string, unknown>;
  if (m.v !== PAD_PROTOCOL || m.room !== room || m.game !== PAD_GAME) return null;
  if (m.type === 'hello' || m.type === 'welcome' || m.type === 'ping'
    || m.type === 'pong' || m.type === 'bye') {
    return { type: m.type, room };
  }
  if (m.type !== 'input') return null;
  if (!Number.isSafeInteger(m.seq) || (m.seq as number) < 0) return null;
  if (!m.axes || typeof m.axes !== 'object' || Array.isArray(m.axes)) return null;
  if (!m.buttons || typeof m.buttons !== 'object' || Array.isArray(m.buttons)) return null;
  const axesRaw = m.axes as Record<string, unknown>;
  const buttonsRaw = m.buttons as Record<string, unknown>;
  const input = neutralPadInput();
  for (const axis of PAD_AXES) {
    if (axesRaw[axis] === undefined) continue;
    const value = clampAxis(axesRaw[axis]);
    if (value === null) return null;
    input.axes[axis] = Math.round(value * 1000) / 1000;
  }
  for (const button of PAD_BUTTONS) {
    if (buttonsRaw[button] === undefined) continue;
    if (typeof buttonsRaw[button] !== 'boolean') return null;
    input.buttons[button] = buttonsRaw[button] as boolean;
  }
  return { type: 'input', room, seq: m.seq as number, ...input };
}

export const padMessage = (type: string, room: string, extra: Record<string, unknown> = {}) =>
  ({ v: PAD_PROTOCOL, type, room, game: PAD_GAME, ...extra });

/** Rising-edge buttons between two snapshots (neutralise never fires). */
export function padButtonEdges(next: PadInput, previous: PadInput): PadButton[] {
  return PAD_BUTTONS.filter((b) => next.buttons[b] && !previous.buttons[b]);
}

/* ---------------- Compact WebRTC session codes ----------------------- */
/* Same scheme as Playfield: only ICE credentials, DTLS fingerprint,
 * setup role and pruned candidates cross; the receiver rebuilds a
 * standard datachannel SDP. Prefix SL1. keeps Sleeves codes distinct
 * from Playfield PF1. codes so a code pasted into the wrong game
 * fails closed instead of half-pairing. */
const CODE_PREFIX = 'SL1.';
const b64urlEncode = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64urlDecode = (text: string): Uint8Array => {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/')
    + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
};
const fingerprintToB64 = (hex: string) => b64urlEncode(
  Uint8Array.from(hex.split(':'), (part) => parseInt(part, 16)));
const fingerprintFromB64 = (text: string) => [...b64urlDecode(text)]
  .map((byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join(':');

const CANDIDATE_TYPES: Record<string, string> = { host: 'h', srflx: 's', relay: 'r', prflx: 'p' };
const CANDIDATE_TYPE_NAMES: Record<string, string> = Object.fromEntries(
  Object.entries(CANDIDATE_TYPES).map(([name, code]) => [code, name]));

export function encodeSessionCode(
  sdp: string, room: string, role: 'offer' | 'answer',
): string | null {
  if (typeof sdp !== 'string' || !isRoomCode(room)
    || !['offer', 'answer'].includes(role)) return null;
  const pick = (pattern: RegExp) => sdp.match(pattern)?.[1] ?? null;
  const ufrag = pick(/a=ice-ufrag:(\S+)/);
  const pwd = pick(/a=ice-pwd:(\S+)/);
  const fingerprint = pick(/a=fingerprint:sha-256 ([0-9A-Fa-f:]+)/);
  const setup = pick(/a=setup:(\S+)/) ?? (role === 'offer' ? 'actpass' : 'active');
  if (!ufrag || !pwd || pwd.length < 22 || !fingerprint
    || fingerprint.split(':').length !== 32) return null;
  const found: unknown[][] = [];
  for (const line of sdp.split(/\r?\n/)) {
    const match = line.match(/^a=candidate:\S+ \d+ (udp|tcp) (\d+) (\S+) (\d+) typ (\w+)(.*)$/i);
    if (!match) continue;
    const [, protocol, priority, ip, port, type, rest] = match;
    if (protocol.toLowerCase() !== 'udp') continue;
    const typeCode = CANDIDATE_TYPES[type.toLowerCase()];
    if (!typeCode) continue;
    const related = rest.match(/raddr (\S+) rport (\d+)/);
    found.push([typeCode, ip, Number(port), Number(priority).toString(36),
      ...(related ? [related[1], Number(related[2])] : [])]);
  }
  if (!found.length) return null;
  const hostRank = (ip: string) => (/^\d+\.\d+\.\d+\.\d+$/.test(ip) ? 0
    : ip.endsWith('.local') ? 1 : 2);
  const candidates: unknown[][] = [];
  const hosts = found.filter((c) => c[0] === 'h')
    .sort((a, b) => hostRank(String(a[1])) - hostRank(String(b[1])));
  if (hosts.length) candidates.push(hosts[0]);
  for (const typeCode of ['s', 'r', 'p']) {
    const candidate = found.find((c) => c[0] === typeCode);
    if (candidate) candidates.push(candidate);
  }
  if (!candidates.length) candidates.push(found[0]);
  const payload = [room, role === 'offer' ? 'o' : 'a', ufrag, pwd,
    fingerprintToB64(fingerprint),
    setup === 'actpass' ? 'p' : setup === 'active' ? 'a' : 'v', candidates];
  return CODE_PREFIX + b64urlEncode(new TextEncoder().encode(JSON.stringify(payload)));
}

const isIpLike = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 64
  && (/^[0-9A-Fa-f:.]+$/.test(value) || /^[a-z0-9-]+\.local$/i.test(value));

export interface DecodedSessionCode {
  room: string; role: 'offer' | 'answer'; sdp: string;
}

/** Decode a session code back to { room, role, sdp } or null. */
export function decodeSessionCode(code: unknown): DecodedSessionCode | null {
  if (typeof code !== 'string') return null;
  const text = code.trim().replace(/\s+/g, '');
  if (!text.startsWith(CODE_PREFIX) || text.length > 4096) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(b64urlDecode(text.slice(CODE_PREFIX.length))));
  } catch { return null; }
  if (!Array.isArray(payload) || payload.length !== 7) return null;
  const [room, t, ufrag, pwd, f, setupCode, candidates] = payload as unknown[];
  const setup = ({ p: 'actpass', a: 'active', v: 'passive' } as Record<string, string>)[setupCode as string];
  if (!isRoomCode(room) || !setup || !['o', 'a'].includes(t as string)) return null;
  if (typeof ufrag !== 'string' || !/^[\w+/]{4,32}$/.test(ufrag)) return null;
  if (typeof pwd !== 'string' || pwd.length < 22 || pwd.length > 64
    || !/^[\w+/]+$/.test(pwd)) return null;
  if (!Array.isArray(candidates) || !candidates.length || candidates.length > 12) return null;
  let fingerprint: string;
  try { fingerprint = fingerprintFromB64(f as string); } catch { return null; }
  if (fingerprint.split(':').length !== 32) return null;
  const candidateLines: string[] = [];
  for (const [index, candidate] of candidates.entries()) {
    if (!Array.isArray(candidate)) return null;
    const [typeCode, ip, port, priorityText, relatedIp, relatedPort] = candidate as unknown[];
    const priority = typeof priorityText === 'string'
      && /^[0-9a-z]{1,7}$/.test(priorityText) ? parseInt(priorityText, 36) : NaN;
    const type = CANDIDATE_TYPE_NAMES[typeCode as string];
    if (!type || !isIpLike(ip)) return null;
    if (!Number.isInteger(port) || (port as number) < 1 || (port as number) > 65535) return null;
    if (!Number.isInteger(priority) || priority < 0 || priority > 4294967295) return null;
    let line = `a=candidate:${index + 1} 1 udp ${priority} ${ip} ${port} typ ${type}`;
    if (relatedIp !== undefined) {
      if (!isIpLike(relatedIp) || !Number.isInteger(relatedPort)
        || (relatedPort as number) < 1 || (relatedPort as number) > 65535) return null;
      line += ` raddr ${relatedIp} rport ${relatedPort}`;
    }
    candidateLines.push(line);
  }
  const sdp = [
    'v=0', 'o=- 0 0 IN IP4 0.0.0.0', 's=-', 't=0 0',
    'a=group:BUNDLE 0', 'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...candidateLines,
    'a=end-of-candidates',
    `a=ice-ufrag:${ufrag}`,
    `a=ice-pwd:${pwd}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${fingerprint}`,
    `a=setup:${setup}`,
    'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', '',
  ].join('\r\n');
  return { room, role: t === 'o' ? 'offer' : 'answer', sdp };
}

/* ---------------- Transports + endpoints ----------------------------- */

export interface PadTransport {
  kind: 'broadcast' | 'webrtc';
  send(message: unknown): void;
  onMessage(fn: (raw: unknown) => void): void;
  onClose?(fn: () => void): void;
  close(): void;
}

export const broadcastChannelName = (room: string) => `sleeves-phone-pad-${room}`;

export function createBroadcastTransport(
  room: string,
  ChannelImpl: typeof BroadcastChannel | undefined = globalThis.BroadcastChannel,
): PadTransport | null {
  if (!isRoomCode(room) || typeof ChannelImpl !== 'function') return null;
  const channel = new ChannelImpl(broadcastChannelName(room));
  let handler: ((raw: unknown) => void) | null = null;
  channel.onmessage = (event) => handler?.(event.data);
  return {
    kind: 'broadcast',
    send: (message) => { try { channel.postMessage(message); } catch { /* closed */ } },
    onMessage: (fn) => { handler = fn; },
    close: () => { handler = null; try { channel.close(); } catch { /* already closed */ } },
  };
}

export function createDataChannelTransport(channel: RTCDataChannel): PadTransport {
  let handler: ((raw: unknown) => void) | null = null;
  let closeHandler: (() => void) | null = null;
  channel.onmessage = (event) => handler?.(event.data);
  channel.onclose = () => closeHandler?.();
  return {
    kind: 'webrtc',
    send: (message) => {
      if (channel.readyState === 'open') {
        try { channel.send(JSON.stringify(message)); } catch { /* closing */ }
      }
    },
    onMessage: (fn) => { handler = fn; },
    onClose: (fn) => { closeHandler = fn; },
    close: () => { handler = null; try { channel.close(); } catch { /* already closed */ } },
  };
}

export type PadHostStatus = 'waiting' | 'connected' | 'timeout' | 'disconnected';

/**
 * Host side: one guest pad for one room. Validated input goes to
 * onInput; silence beyond INPUT_TIMEOUT_MS or a bye/disconnect
 * neutralises input exactly once and reports status. Reconnect is a
 * fresh hello (seq resets) on the same or a new transport — the slot
 * survives, the avatar never keeps running on stale input.
 */
export function createPadHost(options: {
  room: string;
  onInput: (input: PadInput & { seq?: number; neutralised?: string }) => void;
  onStatus?: (status: PadHostStatus) => void;
  setTimer?: typeof setTimeout;
  clearTimer?: typeof clearTimeout;
}) {
  const { room, onInput, onStatus } = options;
  const setTimer = options.setTimer ?? setTimeout;
  const clearTimer = options.clearTimer ?? clearTimeout;
  let transport: PadTransport | null = null;
  let lastSeq = -1;
  let connected = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const neutralise = (reason: 'timeout' | 'disconnected') => {
    if (timer) { clearTimer(timer); timer = null; }
    if (connected) onInput({ ...neutralPadInput(), neutralised: reason });
    connected = false;
    onStatus?.(reason);
  };
  const armTimeout = () => {
    if (timer) clearTimer(timer);
    timer = setTimer(() => neutralise('timeout'), INPUT_TIMEOUT_MS);
    (timer as { unref?: () => void })?.unref?.();
  };
  const host = {
    get connected() { return connected; },
    attach(nextTransport: PadTransport) {
      transport?.close();
      transport = nextTransport;
      lastSeq = -1;
      transport.onMessage((raw) => {
        if (disposed) return;
        const message = validatePadMessage(raw, room);
        if (!message) return;
        if (message.type === 'hello') {
          connected = true;
          lastSeq = -1;
          transport?.send(padMessage('welcome', room));
          onStatus?.('connected');
          armTimeout();
        } else if (message.type === 'input') {
          if (!connected || message.seq <= lastSeq) return;
          lastSeq = message.seq;
          onInput({ axes: message.axes, buttons: message.buttons, seq: message.seq });
          armTimeout();
        } else if (message.type === 'ping') {
          if (connected) { transport?.send(padMessage('pong', room)); armTimeout(); }
        } else if (message.type === 'bye') {
          neutralise('disconnected');
        }
      });
      transport.onClose?.(() => { if (!disposed) neutralise('disconnected'); });
      onStatus?.('waiting');
    },
    detach() { transport?.close(); transport = null; neutralise('disconnected'); },
    dispose() { disposed = true; host.detach(); },
  };
  return host;
}

/** Guest side (phone page): sequence-numbered input sender. */
export function createPadGuest(options: {
  room: string;
  onStatus?: (status: PadHostStatus) => void;
}) {
  const { room, onStatus } = options;
  let transport: PadTransport | null = null;
  let seq = 0;
  let welcomed = false;
  return {
    get welcomed() { return welcomed; },
    attach(nextTransport: PadTransport) {
      transport?.close();
      transport = nextTransport;
      welcomed = false;
      transport.onMessage((raw) => {
        const message = validatePadMessage(raw, room);
        if (!message) return;
        if (message.type === 'welcome' || message.type === 'pong') {
          welcomed = true;
          onStatus?.('connected');
        }
      });
      transport.onClose?.(() => { welcomed = false; onStatus?.('disconnected'); });
      transport.send(padMessage('hello', room));
      onStatus?.('waiting');
    },
    sendInput(input: PadInput): boolean {
      if (!transport) return false;
      const checked = validatePadMessage(
        padMessage('input', room, { seq, axes: input?.axes ?? {}, buttons: input?.buttons ?? {} }),
        room);
      if (!checked || checked.type !== 'input') return false;
      seq += 1;
      transport.send(padMessage('input', room,
        { seq: checked.seq, axes: checked.axes, buttons: checked.buttons }));
      return true;
    },
    ping() { transport?.send(padMessage('ping', room)); },
    dispose() {
      transport?.send(padMessage('bye', room));
      transport?.close();
      transport = null;
      welcomed = false;
    },
  };
}

/* ---------------- WebRTC manual pairing (browser) -------------------- */

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

function waitForIceGathering(peer: RTCPeerConnection, timeoutMs = 4000): Promise<void> {
  if (peer.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => { clearTimeout(timer); resolve(); };
    const timer = setTimeout(finish, timeoutMs);
    peer.addEventListener('icegatheringstatechange', () => {
      if (peer.iceGatheringState === 'complete') finish();
    });
  });
}

const peerConnection = (iceServers: RTCIceServer[]): RTCPeerConnection | null =>
  typeof RTCPeerConnection === 'function' ? new RTCPeerConnection({ iceServers }) : null;

export interface HostOffer {
  code: string;
  transportReady: Promise<PadTransport>;
  acceptAnswer(answerCode: string): Promise<boolean>;
  close(): void;
}

export async function createHostOffer(
  room: string, iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS,
): Promise<HostOffer | null> {
  const peer = peerConnection(iceServers);
  if (!peer) return null;
  const channel = peer.createDataChannel('sleeves-pad', { ordered: true });
  const transportReady = new Promise<PadTransport>((resolve) => {
    channel.onopen = () => resolve(createDataChannelTransport(channel));
  });
  await peer.setLocalDescription(await peer.createOffer());
  await waitForIceGathering(peer);
  const code = peer.localDescription
    ? encodeSessionCode(peer.localDescription.sdp, room, 'offer') : null;
  if (!code) { peer.close(); return null; }
  return {
    code, transportReady,
    async acceptAnswer(answerCode: string) {
      const decoded = decodeSessionCode(answerCode);
      if (!decoded || decoded.role !== 'answer' || decoded.room !== room) return false;
      await peer.setRemoteDescription({ type: 'answer', sdp: decoded.sdp });
      return true;
    },
    close: () => { try { channel.close(); peer.close(); } catch { /* closed */ } },
  };
}

export interface GuestAnswer {
  code: string;
  room: string;
  transportReady: Promise<PadTransport>;
  close(): void;
}

export async function createGuestAnswer(
  offerCode: string, iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS,
): Promise<GuestAnswer | null> {
  const decoded = decodeSessionCode(offerCode);
  if (!decoded || decoded.role !== 'offer') return null;
  const peer = peerConnection(iceServers);
  if (!peer) return null;
  const transportReady = new Promise<PadTransport>((resolve) => {
    peer.ondatachannel = (event) => {
      const channel = event.channel;
      if (channel.readyState === 'open') resolve(createDataChannelTransport(channel));
      else channel.onopen = () => resolve(createDataChannelTransport(channel));
    };
  });
  await peer.setRemoteDescription({ type: 'offer', sdp: decoded.sdp });
  await peer.setLocalDescription(await peer.createAnswer());
  await waitForIceGathering(peer);
  const code = peer.localDescription
    ? encodeSessionCode(peer.localDescription.sdp, decoded.room, 'answer') : null;
  if (!code) { peer.close(); return null; }
  return {
    code, room: decoded.room, transportReady,
    close: () => { try { peer.close(); } catch { /* closed */ } },
  };
}

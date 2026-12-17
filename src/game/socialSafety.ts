// Online/social safety for the peer-hosted party (Slice D, 2026-12-17).
//
// Honesty: there is still NO account service (endpoint null), so
// friends/party here are local labels + actually-connected peers only.
// Block/mute/report are enforced on THIS device (and by a host for its
// own party); a report is queued locally and never sent anywhere until
// a Sanctuary/SmartHub moderation endpoint exists. Nothing here claims
// server moderation, presence, DMs to offline accounts or ranked play.
//
// Minor safety is fail-closed: an unknown age band is treated as a
// minor. Minors/unknown: no DMs, no voice/video calls, no stranger
// invites, party chat only with invited peers, links/contact details
// stripped from chat they send or receive, display gifts only from
// invited party members. Adults still get no DM/call until the account
// service + TURN exist (calls flag-off, see CALLS_POLICY).
export type AgeBand = 'unknown' | 'minor' | 'adult';
export type SocialAction =
  | 'party-chat' | 'party-gift' | 'friend-invite' | 'stranger-invite'
  | 'direct-message' | 'voice-call' | 'video-call';

export const SOCIAL_SAFETY_KEY = 'sleeves-threejs.social-safety.v1';
export const SOCIAL_SAFETY_ENDPOINT = null;
export const CALLS_POLICY = Object.freeze({
  enabled: false as const,
  transport: 'webrtc-flag-off',
  turn: 'not-configured-flag-off',
  signalling: 'none-in-threejs',
  note: 'Voice/video calls stay off in Three.js until Sanctuary/Guild calling is approved, TURN is provisioned and two-device tested. No microphone/camera is requested.',
});
export const MAX_BLOCKED = 100;
export const MAX_MUTED = 100;
export const MAX_REPORTS = 50;
export const REPORT_REASONS = Object.freeze([
  'harassment', 'hate-or-slurs', 'sexual-content', 'threats',
  'cheating', 'spam', 'other',
] as const);
export type ReportReason = (typeof REPORT_REASONS)[number];

export interface SafetyReport {
  id: string; subjectName: string; reason: ReportReason;
  detail: string; at: number; status: 'queued-local-unsent';
  endpoint: null;
}
export interface SocialSafetyState {
  version: 1; ageBand: AgeBand;
  blocked: string[]; muted: string[]; reports: SafetyReport[];
}
export const EMPTY_SOCIAL_SAFETY: SocialSafetyState = Object.freeze({
  version: 1, ageBand: 'unknown', blocked: [], muted: [], reports: [],
}) as SocialSafetyState;

const norm = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 28 || /[<>]/.test(name)) return null;
  if (name.toLowerCase() === 'cipher') return null; // bonded ally, never a peer identity
  return name;
};
const key = (name: string) => name.toLowerCase();
const cleanList = (raw: unknown, max: number): string[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(); const out: string[] = [];
  for (const item of raw) {
    const name = norm(item);
    if (!name || seen.has(key(name))) continue;
    seen.add(key(name)); out.push(name);
    if (out.length >= max) break;
  }
  return out;
};
export function sanitizeSocialSafety(raw: unknown): SocialSafetyState {
  const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const reports: SafetyReport[] = [];
  const seen = new Set<string>();
  if (Array.isArray(row.reports)) {
    for (const item of row.reports as Record<string, unknown>[]) {
      if (!item || typeof item !== 'object') continue;
      const subjectName = norm(item.subjectName);
      const id = typeof item.id === 'string' ? item.id.slice(0, 64) : '';
      if (!subjectName || !id || seen.has(id)) continue;
      if (!(REPORT_REASONS as readonly string[]).includes(String(item.reason))) continue;
      seen.add(id);
      reports.push({
        id, subjectName, reason: item.reason as ReportReason,
        detail: typeof item.detail === 'string'
          ? item.detail.replace(/[<>]/g, '').trim().slice(0, 500) : '',
        at: Number.isFinite(item.at) ? Number(item.at) : 0,
        status: 'queued-local-unsent', endpoint: null,
      });
      if (reports.length >= MAX_REPORTS) break;
    }
  }
  return {
    version: 1,
    ageBand: row.ageBand === 'minor' || row.ageBand === 'adult' ? row.ageBand : 'unknown',
    blocked: cleanList(row.blocked, MAX_BLOCKED),
    muted: cleanList(row.muted, MAX_MUTED),
    reports,
  };
}
export function loadSocialSafety(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof localStorage !== 'undefined' ? localStorage : undefined,
): SocialSafetyState {
  try {
    const raw = storage?.getItem(SOCIAL_SAFETY_KEY);
    return raw ? sanitizeSocialSafety(JSON.parse(raw)) : sanitizeSocialSafety(null);
  } catch { return sanitizeSocialSafety(null); }
}
export function saveSocialSafety(
  state: SocialSafetyState,
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined =
    typeof localStorage !== 'undefined' ? localStorage : undefined,
): boolean {
  if (!storage) return false;
  try {
    const text = JSON.stringify(sanitizeSocialSafety(state));
    storage.setItem(SOCIAL_SAFETY_KEY, text);
    return storage.getItem(SOCIAL_SAFETY_KEY) === text;
  } catch { return false; }
}

export const isMinorSafe = (state: Pick<SocialSafetyState, 'ageBand'>) =>
  state.ageBand !== 'adult';
export const isBlocked = (state: SocialSafetyState, name: string) =>
  state.blocked.some((n) => key(n) === key(name));
export const isMuted = (state: SocialSafetyState, name: string) =>
  state.muted.some((n) => key(n) === key(name));

function toggle(list: string[], rawName: string, max: number): string[] | null {
  const name = norm(rawName);
  if (!name) return null;
  if (list.some((n) => key(n) === key(name))) {
    return list.filter((n) => key(n) !== key(name));
  }
  return list.length >= max ? null : [...list, name];
}
/** Block also mutes; unblocking does not silently unmute. Local only. */
export function toggleBlock(state: SocialSafetyState, rawName: string):
  { ok: boolean; state: SocialSafetyState; message: string } {
  const current = sanitizeSocialSafety(state);
  const next = toggle(current.blocked, rawName, MAX_BLOCKED);
  if (!next) return { ok: false, state: current, message: 'That name cannot be blocked, or your block list is full.' };
  const name = norm(rawName) as string;
  const nowBlocked = next.some((n) => key(n) === key(name));
  const muted = nowBlocked && !isMuted(current, name)
    ? [...current.muted, name].slice(0, MAX_MUTED) : current.muted;
  return {
    ok: true, state: { ...current, blocked: next, muted },
    message: nowBlocked
      ? `${name} is blocked on this device: their chat and gifts are hidden and a party you host will refuse them. Nothing was sent to a server.`
      : `${name} is unblocked on this device (still muted until you unmute).`,
  };
}
export function toggleMute(state: SocialSafetyState, rawName: string):
  { ok: boolean; state: SocialSafetyState; message: string } {
  const current = sanitizeSocialSafety(state);
  const next = toggle(current.muted, rawName, MAX_MUTED);
  if (!next) return { ok: false, state: current, message: 'That name cannot be muted, or your mute list is full.' };
  const name = norm(rawName) as string;
  const nowMuted = next.some((n) => key(n) === key(name));
  return {
    ok: true, state: { ...current, muted: next },
    message: nowMuted ? `${name} is muted on this device.` : `${name} is unmuted on this device.`,
  };
}
export function queueReport(
  state: SocialSafetyState,
  input: { subjectName: string; reason: string; detail?: string },
  nowMs = Date.now(),
): { ok: boolean; state: SocialSafetyState; message: string; sent: false; endpoint: null } {
  const current = sanitizeSocialSafety(state);
  const subjectName = norm(input.subjectName);
  if (!subjectName || !(REPORT_REASONS as readonly string[]).includes(input.reason)) {
    return { ok: false, state: current, sent: false, endpoint: null,
      message: 'Pick a valid player and report reason.' };
  }
  if (current.reports.length >= MAX_REPORTS) {
    return { ok: false, state: current, sent: false, endpoint: null,
      message: 'Your local report queue is full. Reports cannot be sent yet (no moderation endpoint).' };
  }
  const report: SafetyReport = {
    id: `report-${nowMs.toString(36)}-${current.reports.length}`,
    subjectName, reason: input.reason as ReportReason,
    detail: typeof input.detail === 'string'
      ? input.detail.replace(/[<>]/g, '').trim().slice(0, 500) : '',
    at: nowMs, status: 'queued-local-unsent', endpoint: null,
  };
  // Reporting also blocks locally so the player is protected now,
  // without pretending a moderator has seen anything.
  const blocked = isBlocked(current, subjectName)
    ? current.blocked : [...current.blocked, subjectName].slice(0, MAX_BLOCKED);
  const muted = isMuted(current, subjectName)
    ? current.muted : [...current.muted, subjectName].slice(0, MAX_MUTED);
  return {
    ok: true, sent: false, endpoint: null,
    state: { ...current, blocked, muted, reports: [report, ...current.reports] },
    message: `Report about ${subjectName} is queued on this device only — not sent, no moderator has seen it (endpoint: none). They are blocked here now.`,
  };
}

/** Strip links / emails / phone-like runs. Applied to chat a minor-safe
 *  player sends or receives; adults keep normal party chat. */
export function stripContactDetails(text: string): string {
  return text
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link removed]')
    .replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g, '[contact removed]')
    .replace(/(?:\+?\d[\s().-]?){7,}\d/g, '[contact removed]')
    .replace(/\s+/g, ' ').trim();
}
export function filterChatForViewer<T extends { fromName: string; text: string }>(
  lines: readonly T[], state: SocialSafetyState,
): T[] {
  return lines
    .filter((line) => !isBlocked(state, line.fromName) && !isMuted(state, line.fromName))
    .map((line) => isMinorSafe(state)
      ? { ...line, text: stripContactDetails(line.text) } : line);
}

/** Fail-closed action policy. `invitedPeer` = connected via an invite
 *  code the player shared/accepted; `isFriend` = local friend label. */
export function canSocialAction(
  state: SocialSafetyState, action: SocialAction,
  ctx: { otherName?: string; invitedPeer?: boolean; isFriend?: boolean } = {},
): { allowed: boolean; reason: string } {
  if (ctx.otherName && isBlocked(state, ctx.otherName)) {
    return { allowed: false, reason: 'blocked-on-this-device' };
  }
  switch (action) {
    case 'voice-call': case 'video-call':
      return { allowed: false, reason: CALLS_POLICY.turn };
    case 'direct-message':
      return { allowed: false, reason: 'account-endpoint-null' };
    case 'stranger-invite':
      return { allowed: false, reason: isMinorSafe(state)
        ? 'minor-safe-no-stranger-invites' : 'account-endpoint-null' };
    case 'friend-invite':
      return ctx.isFriend
        ? { allowed: true, reason: 'local-friend-invite-code-only' }
        : { allowed: false, reason: 'not-a-local-friend' };
    case 'party-chat': case 'party-gift':
      return ctx.invitedPeer
        ? { allowed: true, reason: 'invited-peer-party-only' }
        : { allowed: false, reason: 'not-an-invited-peer' };
    default:
      return { allowed: false, reason: 'unsupported' };
  }
}
export function socialSafetyView(state: SocialSafetyState) {
  const current = sanitizeSocialSafety(state);
  return {
    ageBand: current.ageBand, minorSafe: isMinorSafe(current),
    blockedCount: current.blocked.length, mutedCount: current.muted.length,
    queuedReports: current.reports.length,
    reportsSent: 0, endpoint: null, calls: CALLS_POLICY,
    note: isMinorSafe(current)
      ? 'Minor-safe defaults on (age unknown or under 18): invited-party chat only, links/contact details stripped, no DMs, calls or stranger invites.'
      : 'Adult party chat with invited peers. DMs and calls stay off until the account service and TURN exist.',
  };
}

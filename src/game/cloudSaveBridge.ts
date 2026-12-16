// Cloud save / cross-game progression + Guild/SmartHub deep-link bridge —
// PREP SHELL ONLY. There is no backend, no auth, no token and no network
// call in this module: the cloud endpoint is null and the deep-link origin
// allowlist is empty (placeholder) until the owner supplies the canonical
// Guild/SmartHub origins and approves a backend. What exists today is the
// portable, versioned progression bundle (export/import as a JSON string
// the player moves themselves), its checksum, a merge that can only ever
// union/max existing progress, and strict deep-link parse/build logic.
//
// Safety model:
// - Bundle carries gameplay progress ids + counters only. Forbidden keys
//   (tokens, passwords, email, user ids, session/backend keys) are rejected
//   at any depth on import, and never emitted on export.
// - Checksum is FNV-1a over canonical JSON: detects truncation/tampering
//   accidents, it is NOT a signature and proves nothing about authenticity.
//   Import therefore grants nothing by itself; callers must treat merged
//   progress as display/cosmetic until a server authority exists.
// - Merge is monotonic: achievements/quests/abilities/codex union (earliest
//   unlock time kept), level/xp/counters take the max (never sum, so
//   re-importing the same bundle cannot inflate anything).
// - Deep links: exact-origin allowlist (empty by default), https only, no
//   credentials/hash, exact path per target, allowlisted query params only,
//   no tokens/PII params ever. With no origin configured, build returns an
//   error and parse rejects everything — honestly inert, not fake-live.

export const CROSS_GAME_FORMAT = 'five-sleeves.cross-game-progression';
export const CROSS_GAME_VERSION = 1;
export const MAX_CROSS_GAME_BYTES = 256_000;
export const MAX_IDS_PER_SECTION = 512;
export const MAX_ID_LENGTH = 96;

/** No backend exists yet. Do not invent one: owner must supply + approve. */
export const CLOUD_SAVE_ENDPOINT: string | null = null;
export const CLOUD_SAVE_ENABLED = false;

export const SOURCE_GAMES = ['threejs', 'roblox', '2d', 'fighting', '3d', 'playfield'] as const;
export type SourceGame = (typeof SOURCE_GAMES)[number];

export interface CrossGameProgression {
  level: number;
  experience: number;
  /** achievement id -> unlock time, epoch seconds (0 = unknown). */
  achievements: Record<string, number>;
  completedQuests: string[];
  unlockedAbilities: string[];
  codexUnlocked: string[];
  /** Monotonic counters (e.g. boss-rush clears); merge takes max. */
  counters: Record<string, number>;
}

export interface CrossGameBundle {
  format: typeof CROSS_GAME_FORMAT;
  version: number;
  sourceGame: SourceGame;
  exportedAt: string; // ISO 8601
  progression: CrossGameProgression;
  checksum: string;
}

const ID_RE = /^[a-z0-9][a-z0-9._-]*$/;
const FORBIDDEN_KEYS = new Set([
  'token', 'tokens', 'accesstoken', 'refreshtoken', 'password', 'secret',
  'email', 'userid', 'username', 'playername', 'displayname', 'session',
  'sessionlock', 'backendkey', 'datastorekey', 'apikey', 'authorization',
  'cookie', 'phone', 'address',
  // Display-only progression: currency/reward/entitlement fields are
  // forged-claim material and refuse the whole bundle, mirroring the 3D
  // game's cloud-save guard. Nothing here may map to a paid balance.
  'balance', 'credits', 'currency', 'payment', 'entitlement',
  'entitlements', 'reward', 'rewards', 'claim', 'claims',
  // Identity/morality are earned on-device and never transfer (parity
  // with the other games' cloud-save clients): refuse, never honour.
  'morality', 'element', 'identity', 'operative', 'alignment',
]);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Canon guard, mirroring the 3D game: the four selectable domains are
// Wind/Water/Earth/Fire. Dark is a Darkness-spirit identity, not a domain,
// and Cipher is never a selectable fighter/character/domain — ids claiming
// otherwise are dropped during sanitisation, never honoured. Legit ids
// like 'cipher-night' or 'darkness-awaits' do not match (segment-exact).
const CANON_FORBIDDEN_ID =
  /(^|[-_.])(dark|cipher)[-_.]?domain($|[-_.])|(^|[-_.])domain[-_.](dark|cipher)($|[-_.])|(^|[-_.])cipher[-_.]?(selectable|fighter|character)($|[-_.])|(^|[-_.])select[-_.]?cipher($|[-_.])/;

export function isValidProgressionId(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= MAX_ID_LENGTH
    && ID_RE.test(v) && !CANON_FORBIDDEN_ID.test(v);
}

// Sanity caps for display-only counters: a forged bundle cannot display
// absurd level/xp/counter values. Generous, not gameplay tuning — the
// merge is max-only and grants nothing either way.
export const MAX_PROGRESSION_LEVEL = 999;
export const MAX_PROGRESSION_COUNT = 1_000_000_000;

function cleanCount(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0
    ? Math.min(Math.floor(v), MAX_PROGRESSION_COUNT) : 0;
}

function cleanIdList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out = [...new Set(v.filter(isValidProgressionId))].sort();
  return out.slice(0, MAX_IDS_PER_SECTION);
}

function cleanCountMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(v)) return out;
  for (const key of Object.keys(v).sort()) {
    if (Object.keys(out).length >= MAX_IDS_PER_SECTION) break;
    if (isValidProgressionId(key)) out[key] = cleanCount(v[key]);
  }
  return out;
}

/** Sanitise arbitrary input into a safe progression record. */
export function sanitizeProgression(v: unknown): CrossGameProgression {
  const src = isRecord(v) ? v : {};
  return {
    level: Math.min(MAX_PROGRESSION_LEVEL, Math.max(1, cleanCount(src.level) || 1)),
    experience: cleanCount(src.experience),
    achievements: cleanCountMap(src.achievements),
    completedQuests: cleanIdList(src.completedQuests),
    unlockedAbilities: cleanIdList(src.unlockedAbilities),
    codexUnlocked: cleanIdList(src.codexUnlocked),
    counters: cleanCountMap(src.counters),
  };
}

function hasForbiddenKey(v: unknown, depth = 0): boolean {
  if (depth > 12 || !isRecord(v)) {
    return Array.isArray(v) && v.some((item) => hasForbiddenKey(item, depth + 1));
  }
  return Object.entries(v).some(
    ([key, value]) => FORBIDDEN_KEYS.has(key.toLowerCase().replace(/[_-]/g, ''))
      || hasForbiddenKey(value, depth + 1),
  );
}

/** Canonical JSON: recursively sorted keys, so checksums are stable. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (isRecord(v)) {
    const parts = Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`);
    return `{${parts.join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

export function bundleChecksum(bundleWithoutChecksum: unknown): string {
  const text = canonicalJson(bundleWithoutChecksum);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    // Byte-wise FNV-1a, mirroring the Roblox Luau module exactly. All
    // bundle content is ASCII by construction (ids are ID_RE-restricted).
    hash ^= text.charCodeAt(i) & 0xff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function buildCrossGameBundle(
  progression: unknown,
  sourceGame: SourceGame = 'threejs',
  exportedAt: string = new Date().toISOString(),
): CrossGameBundle {
  const base = {
    format: CROSS_GAME_FORMAT,
    version: CROSS_GAME_VERSION,
    sourceGame: (SOURCE_GAMES as readonly string[]).includes(sourceGame) ? sourceGame : 'threejs',
    exportedAt,
    progression: sanitizeProgression(progression),
  } as const;
  return { ...base, checksum: bundleChecksum(base) };
}

export function exportCrossGameBundle(
  progression: unknown,
  sourceGame: SourceGame = 'threejs',
  exportedAt?: string,
): string {
  return JSON.stringify(buildCrossGameBundle(progression, sourceGame, exportedAt), null, 2);
}

export type ImportResult =
  | { ok: true; bundle: CrossGameBundle }
  | { ok: false; error: string };

const BUNDLE_KEYS = new Set(['format', 'version', 'sourceGame', 'exportedAt', 'progression', 'checksum']);
const PROGRESSION_KEYS = new Set([
  'level', 'experience', 'achievements', 'completedQuests',
  'unlockedAbilities', 'codexUnlocked', 'counters',
]);

/** Parse + validate an imported bundle string. All-or-nothing. */
export function importCrossGameBundle(text: unknown): ImportResult {
  if (typeof text !== 'string' || text.length === 0) return { ok: false, error: 'empty bundle' };
  if (text.length > MAX_CROSS_GAME_BYTES) return { ok: false, error: 'bundle too large' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'not valid JSON' };
  }
  if (!isRecord(parsed)) return { ok: false, error: 'bundle is not an object' };
  if (hasForbiddenKey(parsed)) return { ok: false, error: 'bundle contains a forbidden key (token/PII)' };
  if (Object.keys(parsed).some((k) => !BUNDLE_KEYS.has(k))) return { ok: false, error: 'unknown bundle key' };
  if (parsed.format !== CROSS_GAME_FORMAT) return { ok: false, error: 'unknown bundle format' };
  if (parsed.version !== CROSS_GAME_VERSION) return { ok: false, error: `unsupported bundle version: ${String(parsed.version)}` };
  if (!(SOURCE_GAMES as readonly string[]).includes(parsed.sourceGame as string)) {
    return { ok: false, error: 'unknown source game' };
  }
  if (typeof parsed.exportedAt !== 'string' || Number.isNaN(Date.parse(parsed.exportedAt))) {
    return { ok: false, error: 'invalid exportedAt' };
  }
  if (!isRecord(parsed.progression)
    || Object.keys(parsed.progression).some((k) => !PROGRESSION_KEYS.has(k))) {
    return { ok: false, error: 'invalid progression section' };
  }
  if (typeof parsed.checksum !== 'string') return { ok: false, error: 'missing checksum' };
  const { checksum, ...base } = parsed;
  // Verify against the sanitised form so a bundle whose raw values would
  // sanitise differently (e.g. duplicate ids) cannot smuggle a mismatch.
  const sanitisedBase = { ...base, progression: sanitizeProgression(parsed.progression) };
  if (bundleChecksum(sanitisedBase) !== checksum) return { ok: false, error: 'checksum mismatch' };
  return {
    ok: true,
    bundle: {
      format: CROSS_GAME_FORMAT,
      version: CROSS_GAME_VERSION,
      sourceGame: parsed.sourceGame as SourceGame,
      exportedAt: parsed.exportedAt,
      progression: sanitisedBase.progression,
      checksum,
    },
  };
}

/** Monotonic merge: union of unlocks, max of numbers. Never sums. */
export function mergeProgression(
  local: unknown,
  incoming: unknown,
): CrossGameProgression {
  const a = sanitizeProgression(local);
  const b = sanitizeProgression(incoming);
  const achievements: Record<string, number> = { ...a.achievements };
  for (const [id, at] of Object.entries(b.achievements)) {
    const prev = achievements[id];
    achievements[id] = prev === undefined ? at
      : prev === 0 ? at
      : at === 0 ? prev
      : Math.min(prev, at); // earliest unlock wins
  }
  const counters: Record<string, number> = { ...a.counters };
  for (const [id, n] of Object.entries(b.counters)) {
    counters[id] = Math.max(counters[id] ?? 0, n);
  }
  const union = (x: string[], y: string[]) => [...new Set([...x, ...y])].sort().slice(0, MAX_IDS_PER_SECTION);
  return {
    level: Math.max(a.level, b.level),
    experience: Math.max(a.experience, b.experience),
    achievements: cleanCountMap(achievements),
    completedQuests: union(a.completedQuests, b.completedQuests),
    unlockedAbilities: union(a.unlockedAbilities, b.unlockedAbilities),
    codexUnlocked: union(a.codexUnlocked, b.codexUnlocked),
    counters: cleanCountMap(counters),
  };
}

export function mergeBundles(local: CrossGameBundle, incoming: CrossGameBundle): CrossGameBundle {
  const exportedAt = Date.parse(local.exportedAt) >= Date.parse(incoming.exportedAt)
    ? local.exportedAt : incoming.exportedAt;
  return buildCrossGameBundle(
    mergeProgression(local.progression, incoming.progression),
    local.sourceGame,
    exportedAt,
  );
}

// --- Guild / SmartHub deep-link bridge prep -------------------------------

export const DEEP_LINK_TARGETS = {
  guild: '/guild',
  smarthub: '/smarthub',
} as const;
export type DeepLinkTarget = keyof typeof DEEP_LINK_TARGETS;

/**
 * Placeholder allowlist: canonical Guild/SmartHub origins are NOT verified
 * yet, so this stays empty and every build/parse is inert. Owner fills in
 * exact origins (e.g. 'https://example.invalid' shape) once verified —
 * never a wildcard, never a guessed domain.
 */
export const DEEP_LINK_ALLOWED_ORIGINS: readonly string[] = [];

const DEEP_LINK_PARAMS = new Set(['game', 'achievement', 'quest', 'panel']);

export interface DeepLinkParams {
  game?: string;
  achievement?: string;
  quest?: string;
  panel?: string;
}

export type DeepLinkResult =
  | { ok: true; url: string; target: DeepLinkTarget; params: DeepLinkParams }
  | { ok: false; error: string };

function isExactHttpsOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return u.protocol === 'https:' && u.origin === origin && !u.username && !u.password;
  } catch {
    return false;
  }
}

function cleanParams(params: DeepLinkParams): DeepLinkParams | null {
  const out: DeepLinkParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (!DEEP_LINK_PARAMS.has(key) || !isValidProgressionId(value)) return null;
    out[key as keyof DeepLinkParams] = value;
  }
  return out;
}

export function buildDeepLink(
  target: DeepLinkTarget,
  params: DeepLinkParams = {},
  allowedOrigins: readonly string[] = DEEP_LINK_ALLOWED_ORIGINS,
): DeepLinkResult {
  const path = DEEP_LINK_TARGETS[target];
  if (!path) return { ok: false, error: 'unknown deep-link target' };
  const origin = allowedOrigins.find(isExactHttpsOrigin);
  if (!origin) return { ok: false, error: 'no verified Guild/SmartHub origin configured yet' };
  const clean = cleanParams(params);
  if (!clean) return { ok: false, error: 'invalid deep-link parameter' };
  const url = new URL(path, origin);
  for (const key of Object.keys(clean).sort()) {
    url.searchParams.set(key, clean[key as keyof DeepLinkParams] as string);
  }
  return { ok: true, url: url.toString(), target, params: clean };
}

export function parseDeepLink(
  raw: unknown,
  allowedOrigins: readonly string[] = DEEP_LINK_ALLOWED_ORIGINS,
): DeepLinkResult {
  if (typeof raw !== 'string' || raw.length > 2048) return { ok: false, error: 'invalid deep link' };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: 'not a URL' };
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
    return { ok: false, error: 'deep link must be plain https with no credentials or fragment' };
  }
  // Exact origin match only: no suffix/subdomain matching, ever.
  if (!allowedOrigins.some((o) => isExactHttpsOrigin(o) && o === url.origin)) {
    return { ok: false, error: 'origin not on the exact-origin allowlist' };
  }
  const target = (Object.entries(DEEP_LINK_TARGETS) as [DeepLinkTarget, string][])
    .find(([, path]) => path === url.pathname)?.[0];
  if (!target) return { ok: false, error: 'unknown deep-link path' };
  const params: DeepLinkParams = {};
  for (const [key, value] of url.searchParams) {
    if (!DEEP_LINK_PARAMS.has(key)) return { ok: false, error: `disallowed deep-link parameter: ${key}` };
    if (params[key as keyof DeepLinkParams] !== undefined) return { ok: false, error: 'duplicate deep-link parameter' };
    if (!isValidProgressionId(value)) return { ok: false, error: 'invalid deep-link parameter value' };
    params[key as keyof DeepLinkParams] = value;
  }
  return { ok: true, url: url.toString(), target, params };
}

// --- Tiered save model (platinum directive 2026-12-15, mirrored in the
// 3D game's cloud-save.js — same ids, labels and rules; do not fork) ---
//
// 1. OFFLINE/story/local: LOCAL FIRST. The on-device save is the source
//    of truth and always works with no account. Email-account cloud save
//    (Sanctuary-issued email account / SmartHub ranks) is SECONDARY and
//    optional: a sync copy only, endpoint null/disabled until Ashley +
//    platinum approve. Cloud never blocks play and never overwrites a
//    newer local save — revision, then checksum, decides (below).
// 2. ONLINE (peer-to-peer host/lobbies until a persistent server): the
//    HOST holds the authoritative session save snapshot per player,
//    checksum-verified. Guests get an export on session end and the
//    whole store exports for host migration, so nobody loses data when
//    the host leaves. When persistent servers + email login go live,
//    host-saved data is claimed/imported into the email account —
//    verified by checksum+revision, once only, never duplicated.
// 3. Client-claimed rank/credits are never trusted and never carried in
//    a tiered save; credits never convert to the paid/unified balance.
//    The cheat-assisted flag travels with the save and merge can only
//    set it, never clear it. Canon holds via sanitizeProgression (Dark
//    is a region/identity, not a domain; Cipher is never selectable).

export const SAVE_TIERS = [
  'local-primary', 'email-cloud-secondary', 'host-online',
] as const;
export type SaveTier = (typeof SAVE_TIERS)[number];
export type SaveMode = 'offline' | 'online';
export type SaveOrigin = 'local' | 'host' | 'email-cloud';
export const SAVE_TIER_FORMAT = 'five-sleeves.tiered-save';
export const SAVE_TIER_VERSION = 1;

export interface SaveTierConfig {
  offline: {
    primary: 'local-primary'; secondary: 'email-cloud-secondary';
    accountRequired: false; emailSyncEnabled: boolean; endpoint: string | null;
  };
  online: {
    primary: 'host-online'; futurePrimary: 'email-cloud-secondary';
    persistentServerLive: boolean; endpoint: string | null;
  };
  clientRankTrusted: false;
  clientCreditsTrusted: false;
  creditsConvertToPaidBalance: false;
}

export const SAVE_TIER_CONFIG: SaveTierConfig = {
  offline: {
    primary: 'local-primary',
    secondary: 'email-cloud-secondary',
    accountRequired: false,
    // Secondary sync is prep only: no endpoint exists or is invented.
    emailSyncEnabled: false,
    endpoint: null,
  },
  online: {
    primary: 'host-online',
    futurePrimary: 'email-cloud-secondary',
    persistentServerLive: false,
    endpoint: null,
  },
  clientRankTrusted: false,
  clientCreditsTrusted: false,
  creditsConvertToPaidBalance: false,
};

export interface TieredSave {
  format: typeof SAVE_TIER_FORMAT;
  version: number;
  mode: SaveMode;
  tier: SaveTier;
  origin: SaveOrigin;
  revision: number;
  updatedAt: string;
  cheatAssisted: boolean;
  progression: CrossGameProgression;
  sessionId?: string;
  playerSlot?: string;
  checksum: string;
}

const TIER_FOR_MODE: Record<SaveMode, SaveTier> = {
  offline: 'local-primary', online: 'host-online',
};
const TIER_ORIGINS: readonly string[] = ['local', 'host', 'email-cloud'];

function cleanRevision(v: unknown): number | null {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null;
}

function cleanSlotId(v: unknown): string | null {
  // Session/player-slot ids are opaque local ids — never an email/PII.
  if (typeof v !== 'string') return null;
  const id = v.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9:_-]{0,63}$/.test(id) ? id : null;
}

function cleanUpdatedAt(v: unknown, fallbackMs: number): string {
  const ms = typeof v === 'number' ? v
    : typeof v === 'string' ? Date.parse(v) : NaN;
  return new Date(Number.isFinite(ms) && ms >= 0 ? ms : fallbackMs).toISOString();
}

/**
 * Build a tiered save envelope around the sanitised, display-only
 * progression. Rank/credits/balance fields in the input are dropped by
 * sanitisation and never emitted; cheatAssisted is carried explicitly.
 */
export function createTieredSave(opts: {
  mode: SaveMode; progression: unknown; revision?: number;
  cheatAssisted?: boolean; origin?: SaveOrigin; sessionId?: string;
  playerSlot?: string; updatedAt?: string | number; now?: () => number;
}): TieredSave {
  const tier = TIER_FOR_MODE[opts.mode];
  if (!tier) throw new Error(`Unknown save mode: ${String(opts.mode)}`);
  const revision = cleanRevision(opts.revision ?? 0);
  if (revision === null) throw new Error('Tiered save revision must be a non-negative integer');
  const base: Omit<TieredSave, 'checksum'> = {
    format: SAVE_TIER_FORMAT,
    version: SAVE_TIER_VERSION,
    mode: opts.mode,
    tier,
    origin: opts.origin && TIER_ORIGINS.includes(opts.origin)
      ? opts.origin : (opts.mode === 'online' ? 'host' : 'local'),
    revision,
    updatedAt: cleanUpdatedAt(opts.updatedAt, (opts.now ?? Date.now)()),
    cheatAssisted: opts.cheatAssisted === true,
    progression: sanitizeProgression(opts.progression),
  };
  const session = cleanSlotId(opts.sessionId);
  const slot = cleanSlotId(opts.playerSlot);
  if (session) base.sessionId = session;
  if (slot) base.playerSlot = slot;
  return { ...base, checksum: bundleChecksum(base) };
}

export type TieredSaveResult =
  | { ok: true; save: TieredSave }
  | { ok: false; error: string };

/** Validate an untrusted tiered save. All-or-nothing, like bundles. */
export function validateTieredSave(raw: unknown): TieredSaveResult {
  if (!isRecord(raw)) return { ok: false, error: 'not-an-object' };
  if (hasForbiddenKey(raw)) return { ok: false, error: 'forbidden-field' };
  if (raw.format !== SAVE_TIER_FORMAT) return { ok: false, error: 'wrong-format' };
  if (raw.version !== SAVE_TIER_VERSION) return { ok: false, error: 'unsupported-version' };
  if (raw.mode !== 'offline' && raw.mode !== 'online') return { ok: false, error: 'bad-mode' };
  if (raw.tier !== TIER_FOR_MODE[raw.mode]) return { ok: false, error: 'tier-mode-mismatch' };
  if (typeof raw.origin !== 'string' || !TIER_ORIGINS.includes(raw.origin)) {
    return { ok: false, error: 'bad-origin' };
  }
  const revision = cleanRevision(raw.revision);
  if (revision === null) return { ok: false, error: 'bad-revision' };
  const updatedMs = typeof raw.updatedAt === 'string' ? Date.parse(raw.updatedAt) : NaN;
  if (!Number.isFinite(updatedMs) || updatedMs < 0) return { ok: false, error: 'bad-updated-at' };
  if (typeof raw.checksum !== 'string') return { ok: false, error: 'missing-checksum' };
  const base: Omit<TieredSave, 'checksum'> = {
    format: SAVE_TIER_FORMAT,
    version: SAVE_TIER_VERSION,
    mode: raw.mode,
    tier: raw.tier as SaveTier,
    origin: raw.origin as SaveOrigin,
    revision,
    updatedAt: new Date(updatedMs).toISOString(),
    cheatAssisted: raw.cheatAssisted === true,
    progression: sanitizeProgression(raw.progression),
  };
  const session = cleanSlotId(raw.sessionId);
  const slot = cleanSlotId(raw.playerSlot);
  if (raw.sessionId !== undefined && !session) return { ok: false, error: 'bad-session-id' };
  if (raw.playerSlot !== undefined && !slot) return { ok: false, error: 'bad-player-slot' };
  if (session) base.sessionId = session;
  if (slot) base.playerSlot = slot;
  if (bundleChecksum(base) !== raw.checksum.toLowerCase()) {
    return { ok: false, error: 'checksum-mismatch' };
  }
  return { ok: true, save: { ...base, checksum: raw.checksum.toLowerCase() } };
}

export type TieredConflictResult =
  | { ok: true; save: TieredSave; source: 'local' | 'incoming'; conflict: boolean; action: string }
  | { ok: false; error: string };

/**
 * Revision/checksum conflict resolution between a local save and an
 * incoming one (email-cloud copy, host snapshot or import):
 * - higher revision wins; a lower-revision cloud copy NEVER overwrites
 *   newer local progress (action says to push local up instead);
 * - equal revision + equal checksum = identical, no conflict;
 * - equal revision + different checksum = conflict: local stays the
 *   source of truth offline; online, the host snapshot wins because the
 *   host is authoritative for the session;
 * - progression merges monotonically and cheatAssisted only ever sets.
 */
export function resolveTieredConflict(
  localRaw: unknown, incomingRaw: unknown,
): TieredConflictResult {
  const local = validateTieredSave(localRaw);
  const incoming = validateTieredSave(incomingRaw);
  if (!local.ok) return incoming.ok
    ? { ok: true, save: incoming.save, source: 'incoming', conflict: false, action: 'accept-incoming' }
    : incoming;
  if (!incoming.ok) {
    return { ok: true, save: local.save, source: 'local', conflict: false, action: 'keep-local' };
  }
  const a = local.save;
  const b = incoming.save;
  if (a.mode !== b.mode) return { ok: false, error: 'mode-mismatch' };
  if (a.revision === b.revision && a.checksum === b.checksum) {
    return { ok: true, save: a, source: 'local', conflict: false, action: 'identical' };
  }
  let winner: TieredSave;
  let action: string;
  let conflict = false;
  if (b.revision > a.revision) {
    winner = b; action = 'accept-incoming';
  } else if (a.revision > b.revision) {
    winner = a;
    action = b.origin === 'email-cloud' ? 'keep-local-push-to-cloud' : 'keep-local';
  } else {
    conflict = true;
    const hostWins = a.mode === 'online' && b.origin === 'host' && a.origin !== 'host';
    winner = hostWins ? b : a;
    action = hostWins ? 'accept-host-equal-revision' : 'keep-local-equal-revision';
  }
  const merged = createTieredSave({
    mode: winner.mode,
    progression: mergeProgression(a.progression, b.progression),
    revision: Math.max(a.revision, b.revision),
    cheatAssisted: a.cheatAssisted || b.cheatAssisted,
    origin: winner.origin,
    sessionId: winner.sessionId,
    playerSlot: winner.playerSlot,
    updatedAt: winner.updatedAt,
  });
  return {
    ok: true, save: merged,
    source: winner === a ? 'local' : 'incoming', conflict, action,
  };
}

/**
 * Where a save goes, in order, under the shipped config. Email sync and
 * the persistent server are disabled (endpoint null), so offline routes
 * local-only and online routes host-only today; the future legs appear
 * only when a caller passes an approved config with them live AND the
 * session is server-validated (client claims never count).
 */
export function planSaveRoute(opts: {
  mode: SaveMode; serverValidated?: boolean; config?: SaveTierConfig;
}): Record<string, unknown> {
  const config = opts.config ?? SAVE_TIER_CONFIG;
  if (opts.mode === 'offline') {
    const emailLive = config.offline.emailSyncEnabled === true
      && typeof config.offline.endpoint === 'string'
      && opts.serverValidated === true;
    return {
      mode: 'offline',
      route: emailLive ? ['local-primary', 'email-cloud-secondary'] : ['local-primary'],
      accountRequired: false,
      emailSync: emailLive ? 'secondary-sync' : 'disabled-endpoint-null',
      localIsSourceOfTruth: true,
    };
  }
  if (opts.mode === 'online') {
    const serverLive = config.online.persistentServerLive === true
      && typeof config.online.endpoint === 'string'
      && opts.serverValidated === true;
    return {
      mode: 'online',
      route: serverLive ? ['email-cloud-secondary'] : ['host-online'],
      accountRequired: serverLive,
      emailSync: serverLive ? 'primary-after-login' : 'claim-after-server-live',
      hostIsAuthority: !serverLive,
      exportOnSessionEnd: !serverLive,
    };
  }
  return { ok: false, error: 'bad-mode' };
}

export interface HostSaveSnapshot {
  format: 'five-sleeves.host-save-snapshot';
  version: number;
  sessionId: string;
  saves: TieredSave[];
}

/**
 * Host-authoritative online session store (prep): the host records one
 * checksum-verified snapshot per player slot; stale revisions refuse,
 * re-recording the identical snapshot is idempotent (no duplication).
 * exportFor gives a guest their data at session end; exportAll /
 * importSnapshot move the whole store to a new host (migration).
 */
export function createHostSaveStore(opts: { sessionId: string }) {
  const session = cleanSlotId(opts.sessionId);
  if (!session) throw new Error('Host save store needs a valid session id');
  const bySlot = new Map<string, TieredSave>();
  const store = {
    sessionId: session,
    record(playerSlot: string, rawSave: unknown):
      { ok: true; save: TieredSave; duplicate: boolean } | { ok: false; error: string } {
      const slot = cleanSlotId(playerSlot);
      if (!slot) return { ok: false, error: 'bad-player-slot' };
      const checked = validateTieredSave(rawSave);
      if (!checked.ok) return checked;
      const save = checked.save;
      if (save.mode !== 'online') return { ok: false, error: 'not-online-save' };
      if (save.sessionId && save.sessionId !== session) {
        return { ok: false, error: 'wrong-session' };
      }
      const stored = createTieredSave({
        mode: save.mode, progression: save.progression, revision: save.revision,
        cheatAssisted: save.cheatAssisted, origin: 'host',
        sessionId: session, playerSlot: slot, updatedAt: save.updatedAt,
      });
      const existing = bySlot.get(slot);
      if (existing) {
        if (save.revision < existing.revision) return { ok: false, error: 'stale-revision' };
        if (save.revision === existing.revision) {
          return stored.checksum === existing.checksum
            ? { ok: true, save: existing, duplicate: true }
            : { ok: false, error: 'equal-revision-conflict' };
        }
      }
      bySlot.set(slot, stored);
      return { ok: true, save: stored, duplicate: false };
    },
    exportFor(playerSlot: string):
      { ok: true; save: TieredSave } | { ok: false; error: string } {
      const slot = cleanSlotId(playerSlot);
      const save = slot ? bySlot.get(slot) : undefined;
      return save ? { ok: true, save: { ...save } } : { ok: false, error: 'no-save-for-slot' };
    },
    exportAll(): HostSaveSnapshot {
      return {
        format: 'five-sleeves.host-save-snapshot',
        version: SAVE_TIER_VERSION,
        sessionId: session,
        saves: [...bySlot.values()].map((save) => ({ ...save })),
      };
    },
    importSnapshot(snapshot: unknown):
      { ok: true; imported: number; duplicates: number } | { ok: false; error: string } {
      if (!isRecord(snapshot)
        || snapshot.format !== 'five-sleeves.host-save-snapshot'
        || snapshot.version !== SAVE_TIER_VERSION
        || !Array.isArray(snapshot.saves)) {
        return { ok: false, error: 'bad-snapshot' };
      }
      let imported = 0;
      let duplicates = 0;
      for (const raw of snapshot.saves) {
        const slot = isRecord(raw) ? cleanSlotId(raw.playerSlot) : null;
        if (!slot) return { ok: false, error: 'bad-player-slot' };
        // Re-home to this session on migration; checksum recomputes over
        // the re-homed envelope, progression/revision/flag unchanged.
        const checked = validateTieredSave(raw);
        if (!checked.ok) return checked;
        const result = store.record(slot, createTieredSave({
          mode: checked.save.mode, progression: checked.save.progression,
          revision: checked.save.revision, cheatAssisted: checked.save.cheatAssisted,
          origin: checked.save.origin, sessionId: session, playerSlot: slot,
          updatedAt: checked.save.updatedAt,
        }));
        if (!result.ok) return result;
        if (result.duplicate) duplicates += 1; else imported += 1;
      }
      return { ok: true, imported, duplicates };
    },
    slots(): string[] { return [...bySlot.keys()].sort(); },
  };
  return store;
}

/**
 * Future claim path: host-saved online data imports into the player's
 * email account once persistent servers + email login are live. Under
 * the shipped config this always refuses; a checksum already claimed
 * refuses again so data can never duplicate into credits/rewards.
 */
export function planHostSaveClaim(rawSave: unknown, opts: {
  serverValidated?: boolean; claimedChecksums?: string[]; config?: SaveTierConfig;
} = {}): Record<string, unknown> {
  const checked = validateTieredSave(rawSave);
  if (!checked.ok) return { ...checked };
  const save = checked.save;
  if (save.mode !== 'online' || save.origin !== 'host') {
    return { ok: false, error: 'not-host-online-save' };
  }
  const config = opts.config ?? SAVE_TIER_CONFIG;
  if (config.online.persistentServerLive !== true
    || typeof config.online.endpoint !== 'string') {
    return { ok: false, error: 'persistent-server-not-live' };
  }
  if (opts.serverValidated !== true) return { ok: false, error: 'email-login-required' };
  if (Array.isArray(opts.claimedChecksums)
    && opts.claimedChecksums.includes(save.checksum)) {
    return { ok: false, error: 'already-claimed-no-duplication' };
  }
  return {
    ok: true,
    action: 'import-to-email-account',
    checksum: save.checksum,
    revision: save.revision,
    cheatAssisted: save.cheatAssisted,
    rankSource: 'server-only',
    creditsExcluded: true,
    creditsConvertToPaidBalance: false,
  };
}

/**
 * Cross-game bundle cloud attempt: same fail-closed contract as the
 * other games' attemptCloudSync. Endpoint is null and no allowlist
 * exists, so this always refuses before any network call; even a
 * caller-supplied endpoint/allowlist/fetch never sends anything —
 * real sync belongs behind approved Sanctuary/SmartHub auth and this
 * client never invents or carries credentials.
 */
export async function attemptCloudSync(
  bundle: unknown,
  opts: { endpoint?: string | null; endpointAllowlist?: readonly string[];
    fetchImpl?: unknown } = {},
): Promise<{ ok: false; synced: false; error: string }> {
  const checked = importCrossGameBundle(
    typeof bundle === 'string' ? bundle : JSON.stringify(bundle ?? null));
  if (!checked.ok) return { ok: false, synced: false, error: checked.error };
  const endpoint = opts.endpoint ?? CLOUD_SAVE_ENDPOINT;
  if (!endpoint) return { ok: false, synced: false, error: 'endpoint-not-configured' };
  let origin: string;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('bad endpoint');
    }
    origin = url.origin;
  } catch {
    return { ok: false, synced: false, error: 'endpoint-not-allowed' };
  }
  if (!Array.isArray(opts.endpointAllowlist)
    || !opts.endpointAllowlist.includes(origin)) {
    return { ok: false, synced: false, error: 'endpoint-not-allowed' };
  }
  if (typeof opts.fetchImpl !== 'function') {
    return { ok: false, synced: false, error: 'transport-unavailable' };
  }
  return { ok: false, synced: false, error: 'sync-not-implemented' };
}

/** Email-cloud sync prep: refuses while the endpoint is disabled. */
export async function attemptEmailCloudSync(
  rawSave: unknown, opts: { config?: SaveTierConfig } = {},
): Promise<{ ok: false; synced: false; error: string }> {
  const checked = validateTieredSave(rawSave);
  if (!checked.ok) return { ok: false, synced: false, error: checked.error };
  const config = opts.config ?? SAVE_TIER_CONFIG;
  if (config.offline.emailSyncEnabled !== true
    || typeof config.offline.endpoint !== 'string') {
    return { ok: false, synced: false, error: 'endpoint-not-configured' };
  }
  // Deliberately unimplemented: real sync belongs behind the approved
  // Sanctuary/SmartHub auth service; this client never sends tokens.
  return { ok: false, synced: false, error: 'sync-not-implemented' };
}

/** Honest save-status copy for menus (mirrored verbatim in the 3D game). */
export function saveTierStatus(opts: { mode?: SaveMode } = {}): {
  mode: SaveMode; tier: SaveTier; accountRequired: false; label: string;
} {
  if (opts.mode === 'online') {
    return {
      mode: 'online', tier: 'host-online', accountRequired: false,
      label: 'Online progress is saved by the session host until proper '
        + 'servers and email login are live — you keep an export when the '
        + 'session ends, then it can be claimed to your email account.',
    };
  }
  return {
    mode: 'offline', tier: 'local-primary', accountRequired: false,
    label: 'Saved on this device first — no account needed. Email cloud '
      + 'save via your Sanctuary/SmartHub account is optional, secondary, '
      + 'and not connected yet; it will never overwrite newer local progress.',
  };
}

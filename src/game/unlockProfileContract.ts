
// Shared unlock / profile / achievement / autosave descriptor contract v1
// (2026-12-16 local slice; descriptor + pure helpers only, no push).
//
// One shape across Fighting / 2D / 3D / Three.js / Playfield / Studio /
// Roblox (Applied=false) / Unity (prep drop-in). It does NOT replace each
// game's existing achievements/save-tiers modules; registry examples below
// reference live catalogue ids and tests cross-check them where a live
// catalogue exists, so the descriptor cannot drift silently.
//
// Hard rules, enforced by the pure helpers (not just documented):
//  * Guild SSO profile import is FAIL-CLOSED: anything unverified,
//    offline, malformed or unapproved imports nothing and the player
//    continues as a local guest. Offline/guest play never needs an
//    account and is never blocked by SSO state.
//  * Imported profiles are allowlist-only (display name, cosmetic avatar,
//    element, morality band). Email, tokens, rank, credits, paid balance
//    and claimed entitlements are stripped / never trusted from a claim;
//    rank and entitlements are re-derived server-side when that exists.
//  * Autosave is tiered (local-primary, email-cloud-secondary,
//    host-online) and EXACTLY-ONCE per idempotency key
//    (game:profile:tier:revision:checksum): a repeat is a no-op, an
//    older revision never overwrites a newer one, a diverged pair is a
//    conflict needing a choice, never auto-applied.
//  * Unlock awards are exactly-once per (game, profile, unlock id);
//    a repeat grants nothing twice.
//  * Entitlements are COSMETIC ONLY. Stat/power/currency/vehicle/gun/
//    ranked-advantage kinds are denied even if claimed as owned, and
//    unknown kinds fail closed. No pay-to-win path exists here.
//  * In-game credits are play-earned only and NEVER convert to, map to,
//    or get bought with any paid balance.

export interface UnlockProfileDescriptor { contractId: string; version: number; gameId: string;
  applied: boolean; descriptorOnly: boolean;
  profile: { ssoImportFailClosed: boolean; guestOfflinePlayable: boolean; requiresAccountOffline: boolean;
    importAllowlist: readonly string[]; neverTrustedFromClaim: readonly string[]; sources: readonly string[];
    handoff: typeof GUILD_PROFILE_HANDOFF };
  autosave: { tiers: readonly string[]; exactlyOnce: boolean; olderNeverOverwritesNewer: boolean;
    conflictNeedsChoice: boolean; triggers: readonly string[] };
  entitlements: { cosmeticOnly: boolean; payToWin: boolean; allowedKinds: readonly string[];
    deniedKinds: readonly string[]; unknownKindFailClosed: boolean };
  credits: { playEarnedOnly: boolean; convertibleToPaidBalance: boolean; purchasableWithPaidBalance: boolean };
  unlocks: { exactlyOnce: boolean; cheatAssistedLatches: boolean };
  achievementRegistryExamples: readonly { id: string; title: string; grantsPower: boolean }[] }
// Untrusted claim/descriptor bag: every field is re-validated below
// before use, so the loose record type never leaks into trusted state.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see above
type AnyRecord = Record<string, any>;

export const UNLOCK_PROFILE_CONTRACT_ID = 'sleeves.unlock-profile';
export const UNLOCK_PROFILE_CONTRACT_VERSION = 1;
export const AUTOSAVE_TIERS = Object.freeze(['local-primary', 'email-cloud-secondary', 'host-online']);
export const COSMETIC_ENTITLEMENT_KINDS = Object.freeze(['cosmetic', 'title', 'emote', 'profile-frame', 'avatar', 'music-track', 'theme']);
export const DENIED_ENTITLEMENT_KINDS = Object.freeze(['stat', 'power', 'damage', 'health', 'currency', 'credits', 'paid-balance', 'vehicle', 'gun', 'weapon', 'ranked-advantage', 'ability', 'unlock-skip']);
const PROFILE_ALLOWLIST = Object.freeze(['displayName', 'avatarCosmeticId', 'element', 'moralityBand']);
const ELEMENTS = new Set(['wind', 'water', 'earth', 'fire']); // Dark/Cipher never selectable
const cleanId = (v: unknown, max = 80): string | null => (typeof v === 'string' && /^[a-z0-9][a-z0-9._:-]*$/i.test(v.trim()) ? v.trim().slice(0, max) : null);
// Guild profile handoff (mirrors The Guild guildSsoHandoff.ts): exact
// canonical origin only, SHA-256 digest of a one-time code only (never a
// raw code/token), short expiry, endpoint null + disabled, so even a
// shape-valid handoff redeems/imports NOTHING until an approved server
// endpoint exists. Fail-closed to guest-local, play unblocked.
export const GUILD_PROFILE_HANDOFF = Object.freeze({
  enabled: false, endpoint: null, protocol: 'guild.sso', version: 1,
  issuerOrigin: 'https://guild-world.vercel.app', digestOnly: true,
  rawCredentialFieldsRejected: true, maxTtlMs: 5 * 60 * 1000,
  redeemAllowed: false, importAllowed: false,
});
const RAW_CREDENTIAL_FIELD = /token|password|secret|session|authorization|jwt|refresh|credential|cookie|^code$/i;
const CODE_DIGEST = /^[a-f0-9]{64}$/;
const validReturnPath = (v: unknown): v is string => typeof v === 'string' && v.startsWith('/') && !v.startsWith('//')
  && !v.includes('\\') && !/[\s\x00-\x1f]/.test(v) && v.length <= 256;

/** Validate an untrusted Guild handoff message. `messageOrigin` must equal
 *  the exact issuer origin byte-for-byte. Always redeem/import-disallowed
 *  while endpoint is null; a valid shape is evidence only, not auth. */
export function validateGuildProfileHandoff(raw: unknown, { messageOrigin, now = Date.now(), audience }: AnyRecord = {}) {
  const deny = (reason: string) => ({ ok: false, reason, redeemAllowed: false, importAllowed: false, endpoint: null });
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return deny('not-an-object');
  const r = raw as AnyRecord;
  for (const key of Object.keys(r)) if (RAW_CREDENTIAL_FIELD.test(key)) return deny('raw-credential-field');
  if (r.protocol !== 'guild.sso' || r.version !== 1 || r.type !== 'handoff') return deny('bad-envelope');
  if (r.issuerOrigin !== GUILD_PROFILE_HANDOFF.issuerOrigin) return deny('unknown-issuer');
  if (messageOrigin !== r.issuerOrigin) return deny('origin-mismatch');
  if (!audience || r.audience !== audience) return deny('audience-not-allowed');
  if (typeof r.codeDigest !== 'string' || !CODE_DIGEST.test(r.codeDigest)) return deny('bad-code-digest');
  if (![r.issuedAt, r.expiresAt, now].every(Number.isFinite)) return deny('bad-timestamps');
  if (r.expiresAt <= r.issuedAt || r.expiresAt - r.issuedAt > GUILD_PROFILE_HANDOFF.maxTtlMs) return deny('ttl-too-long');
  if (r.issuedAt > now + 60 * 1000) return deny('issued-in-future');
  if (r.expiresAt <= now) return deny('expired');
  if (!validReturnPath(r.returnPath)) return deny('bad-return-path');
  return { ok: true, reason: 'shape-valid-endpoint-null', redeemAllowed: false,
    importAllowed: false, endpoint: null,
    handoff: Object.freeze({ protocol: 'guild.sso', version: 1, type: 'handoff',
      issuerOrigin: r.issuerOrigin, audience: r.audience, codeDigest: r.codeDigest,
      issuedAt: r.issuedAt, expiresAt: r.expiresAt, returnPath: r.returnPath }) };
}

/** Small stable checksum for autosave identity (not a signature). */
export function autosaveChecksum(text: unknown): string {
  let h = 0x811c9dc5;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}


export function guestProfile(gameId: string) {
  return Object.freeze({ source: 'guest-local', gameId, profileKey: 'guest:local', displayName: 'Guest',
    avatarCosmeticId: null, element: null, moralityBand: null, rank: 'guest', entitlements: Object.freeze([]),
    credits: 0, creditsConvertibleToPaidBalance: false, offlinePlayable: true, requiresAccount: false });
}

/** Fail-closed Guild SSO import. `verified` must come from a real,
 *  server-validated Guild/Sanctuary session — never from client claims.
 *  Any doubt => guest-local profile, imported:false, play unblocked. */
export function importGuildSsoProfile(claim: unknown, { gameId, verified = false, online = false, origin, messageOrigin, codeDigest, digest }: AnyRecord = {}) {
  const guest = (reason: string) => ({ ok: false, imported: false, reason, profile: guestProfile(gameId), blocked: false });
  if (!online) return guest('offline-guest');
  if (verified !== true) return guest('unverified-claim');
  if (!claim || typeof claim !== 'object' || Array.isArray(claim)) return guest('malformed-claim');
  if (Object.keys(claim as AnyRecord).some((k) => RAW_CREDENTIAL_FIELD.test(k))) return guest('raw-credential-field');
  const c = claim as AnyRecord;
  const accountId = cleanId(c.accountId, 64);
  if (!accountId) return guest('no-account-id');
  if ((messageOrigin ?? origin) !== GUILD_PROFILE_HANDOFF.issuerOrigin) return guest('origin-mismatch');
  if (!CODE_DIGEST.test(codeDigest ?? digest ?? '')) return guest('bad-code-digest');
  const profile = { source: 'guild-sso', gameId, profileKey: `account:${accountId}`,
    displayName: typeof c.displayName === 'string' && c.displayName.trim() ? c.displayName.trim().slice(0, 40) : 'Operative',
    avatarCosmeticId: cleanId(c.avatarCosmeticId, 64),
    element: ELEMENTS.has(c.element) ? c.element : null,
    moralityBand: typeof c.moralityBand === 'string' ? c.moralityBand.slice(0, 24) : null,
    // Never from the claim: re-derived server-side / cosmetic check only.
    rank: 'player', entitlements: Object.freeze([]), credits: 0,
    creditsConvertibleToPaidBalance: false, offlinePlayable: true, requiresAccount: false };
  return { ok: true, imported: true, reason: 'verified', profile: Object.freeze(profile), blocked: false,
    strippedFields: Object.freeze(Object.keys(claim as AnyRecord).filter((k) => !PROFILE_ALLOWLIST.includes(k) && k !== 'accountId')) };
}

export function autosaveIdempotencyKey({ gameId, profileKey, tier, revision, checksum }: AnyRecord): string {
  return `${gameId}:${profileKey}:${tier}:${revision}:${checksum}`;
}

/** Tiered autosave plan, exactly-once. Pure: caller performs the write
 *  only when action==='write', then records idempotencyKey as applied. */
export function planAutosave({ gameId, profileKey = 'guest:local', mode = 'offline', accountLinked = false,
  cloudEnabled = false, cloudEndpoint = null, hostAvailable = false, revision = 1, checksum = 'none',
  appliedKeys = [], currentRevision = 0, currentChecksum = null }: AnyRecord = {}) {
  const online = ['online', 'ranked', 'casual', 'multiplayer', 'pvp', 'co-op', 'coop', 'lobby', 'world'].includes(String(mode).toLowerCase());
  // Email-cloud is fail-closed while its endpoint is null (shipped state):
  // cloudEnabled alone never schedules a sync to an invented endpoint.
  let cloudReady = false;
  if (accountLinked && cloudEnabled && typeof cloudEndpoint === 'string') {
    try { const u = new URL(cloudEndpoint); cloudReady = u.protocol === 'https:' && !u.username && !u.password; } catch { cloudReady = false; }
  }
  const tier = !online ? 'local-primary'
    : (cloudReady ? 'email-cloud-secondary' : 'host-online');
  const key = autosaveIdempotencyKey({ gameId, profileKey, tier, revision, checksum });
  const base = { tier, idempotencyKey: key, exactlyOnce: true, creditsConvertibleToPaidBalance: false,
    cloudEndpoint: cloudReady ? cloudEndpoint : null, endpointConfigured: cloudReady,
    secondary: !online ? (cloudReady ? 'email-cloud-secondary' : null) : 'local-primary' };
  if (!cleanId(gameId, 64)) return { ...base, action: 'refuse', reason: 'bad-game-id', blocked: false };
  if (!Number.isSafeInteger(revision) || revision < 1) return { ...base, action: 'refuse', reason: 'bad-revision', blocked: false };
  if (typeof checksum !== 'string' || !checksum) return { ...base, action: 'refuse', reason: 'bad-checksum', blocked: false };
  const applied = Array.isArray(appliedKeys) ? appliedKeys : [];
  if (applied.includes(key)) return { ...base, action: 'no-op-duplicate', reason: 'already-applied', blocked: false };
  if (revision === currentRevision && currentRevision > 0 && currentChecksum && checksum === currentChecksum) {
    return { ...base, action: 'no-op-duplicate', reason: 'already-applied', blocked: false };
  }
  if (revision < currentRevision) return { ...base, action: 'refuse', reason: 'older-never-overwrites-newer', blocked: false };
  if (revision === currentRevision && currentRevision > 0) return { ...base, action: 'conflict-needs-choice', reason: 'diverged-same-revision', blocked: false };
  if (tier === 'host-online' && !hostAvailable) return { ...base, action: 'keep-local-export', reason: 'no-host-available', blocked: false };
  return { ...base, action: 'write', reason: 'ready', blocked: false,
    steps: Object.freeze(tier === 'local-primary' && base.secondary ? ['save-local', 'sync-email-cloud'] : [`save-${tier}`]) };
}

/** Cosmetic-only entitlement check, fail-closed on unknown kinds. */
export function checkEntitlement(entitlement: unknown, ownedIds: string[] = []) {
  const kind = entitlement && typeof entitlement === 'object' ? (entitlement as AnyRecord).kind : null;
  const id = entitlement && typeof entitlement === 'object' ? cleanId((entitlement as AnyRecord).id, 80) : null;
  if (!id || !kind) return { allowed: false, reason: 'malformed-entitlement', payToWin: false };
  if (DENIED_ENTITLEMENT_KINDS.includes(kind)) return { allowed: false, reason: 'non-cosmetic-denied', payToWin: false };
  if (!COSMETIC_ENTITLEMENT_KINDS.includes(kind)) return { allowed: false, reason: 'unknown-kind-fail-closed', payToWin: false };
  if (!ownedIds.includes(id)) return { allowed: false, reason: 'not-owned', payToWin: false };
  return { allowed: true, reason: 'cosmetic-owned', payToWin: false, grantsPower: false };
}

/** Exactly-once unlock award. Repeat = no-op, no double credits. */
export function awardUnlock(state: AnyRecord | null, unlockId: unknown, { gameId, profileKey = 'guest:local', rewardCredits = 0 }: AnyRecord = {}) {
  const id = cleanId(unlockId, 80);
  const unlocked: string[] = Array.isArray(state?.unlocked) ? [...new Set(state.unlocked.filter((x: unknown) => typeof x === 'string'))] as string[] : [];
  const rawCredits: unknown = state?.credits;
  const credits = Number.isSafeInteger(rawCredits) && (rawCredits as number) > 0 ? (rawCredits as number) : 0;
  if (!id) return { ok: false, action: 'refuse', reason: 'bad-unlock-id', state: { unlocked, credits } };
  const key = `${gameId}:${profileKey}:${id}`;
  if (unlocked.includes(id)) return { ok: true, action: 'no-op-duplicate', idempotencyKey: key, grantedCredits: 0, state: { unlocked, credits } };
  const grant = Number.isSafeInteger(rewardCredits) && rewardCredits > 0 ? Math.min(rewardCredits, 10000) : 0;
  return { ok: true, action: 'unlocked', idempotencyKey: key, grantedCredits: grant,
    creditsConvertibleToPaidBalance: false, state: { unlocked: [...unlocked, id], credits: credits + grant } };
}

export function validateUnlockProfileDescriptor(d: AnyRecord | null | undefined) {
  const errors: string[] = [];
  if (!d || typeof d !== 'object') return { ok: false, errors: ['not-an-object'] };
  if (d.contractId !== UNLOCK_PROFILE_CONTRACT_ID) errors.push('wrong-contract-id');
  if (d.version !== UNLOCK_PROFILE_CONTRACT_VERSION) errors.push('wrong-version');
  if (!cleanId(d.gameId, 64)) errors.push('bad-game-id');
  if (d.profile?.ssoImportFailClosed !== true) errors.push('sso-not-fail-closed');
  const h = d.profile?.handoff;
  if (!h || h.endpoint !== null || h.enabled !== false || h.digestOnly !== true
    || h.issuerOrigin !== GUILD_PROFILE_HANDOFF.issuerOrigin
    || h.redeemAllowed !== false || h.importAllowed !== false) errors.push('guild-handoff-not-fail-closed');
  if (d.profile?.guestOfflinePlayable !== true || d.profile?.requiresAccountOffline !== false) errors.push('guest-offline-not-guaranteed');
  if (d.autosave?.exactlyOnce !== true) errors.push('autosave-not-exactly-once');
  if (JSON.stringify(d.autosave?.tiers) !== JSON.stringify([...AUTOSAVE_TIERS])) errors.push('autosave-tiers-drift');
  if (d.entitlements?.cosmeticOnly !== true || d.entitlements?.payToWin !== false) errors.push('entitlements-not-cosmetic-only');
  if (d.credits?.convertibleToPaidBalance !== false || d.credits?.purchasableWithPaidBalance !== false) errors.push('credits-paid-link');
  const ids = (d.achievementRegistryExamples || []).map((a: AnyRecord) => a?.id);
  if (!ids.length || ids.some((id: unknown) => !cleanId(id, 80)) || new Set(ids).size !== ids.length) errors.push('bad-registry-examples');
  if ((d.achievementRegistryExamples || []).some((a: AnyRecord) => a.grantsPower !== false)) errors.push('registry-grants-power');
  return { ok: errors.length === 0, errors };
}

/** Exactly-once autosave guard for a main-loop persist seam. A changed
 *  checksum gets the next revision; an unchanged checksum is a duplicate
 *  no-op (caller skips the write). commit() only after a successful write;
 *  state persists best-effort beside the save, memory is authoritative
 *  in-session. Never blocks a changed save, never touches the cloud. */
export function createAutosaveGuard({ gameId, storage = null, storageKey }: AnyRecord = {}) {
  const key = storageKey || `${gameId}:unlock-profile-autosave:v1`;
  let state: { revision: number; checksum: string | null; appliedKeys: string[] } = { revision: 0, checksum: null, appliedKeys: [] };
  try {
    const raw = storage?.getItem?.(key);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Number.isSafeInteger(parsed.revision) && parsed.revision >= 0
      && (typeof parsed.checksum === 'string' || parsed.checksum === null)) {
      state = { revision: parsed.revision, checksum: parsed.checksum,
        appliedKeys: Array.isArray(parsed.appliedKeys)
          ? parsed.appliedKeys.filter((x: unknown) => typeof x === 'string').slice(-50) : [] };
    }
  } catch { /* corrupt guard state: start fresh, save itself untouched */ }
  return Object.freeze({
    state: () => ({ ...state, appliedKeys: [...state.appliedKeys] }),
    plan(checksum: unknown, opts: AnyRecord = {}) {
      if (typeof checksum !== 'string' || !checksum) {
        return { action: 'refuse', reason: 'bad-checksum', blocked: false, revision: state.revision, checksum };
      }
      if (state.checksum === checksum && state.revision > 0) {
        return { ...planAutosave({ gameId, revision: state.revision, checksum,
          currentRevision: state.revision, currentChecksum: state.checksum, ...opts }),
          revision: state.revision, checksum };
      }
      const revision = state.revision + 1;
      return { ...planAutosave({ gameId, revision, checksum,
        currentRevision: state.revision, currentChecksum: state.checksum, ...opts }),
        revision, checksum };
    },
    commit(plan: AnyRecord | null | undefined) {
      if (!plan || plan.action !== 'write') return { ok: false, action: plan?.action || 'refuse' };
      if (state.appliedKeys.includes(plan.idempotencyKey)) return { ok: true, action: 'no-op-duplicate' };
      state = { revision: plan.revision, checksum: plan.checksum,
        appliedKeys: [...state.appliedKeys, plan.idempotencyKey].slice(-50) };
      try { storage?.setItem?.(key, JSON.stringify(state)); } catch { /* memory still guards */ }
      return { ok: true, action: 'committed', revision: state.revision };
    },
  });
}

function descriptor(gameId: string, examples: { id: string; title: string }[], extra: AnyRecord = {}): UnlockProfileDescriptor {
  return Object.freeze({
    contractId: UNLOCK_PROFILE_CONTRACT_ID, version: UNLOCK_PROFILE_CONTRACT_VERSION, gameId,
    applied: extra.applied !== false, descriptorOnly: extra.descriptorOnly === true,
    profile: Object.freeze({ sources: Object.freeze(['guest-local', 'guild-sso']), ssoImportFailClosed: true,
      guestOfflinePlayable: true, requiresAccountOffline: false, importAllowlist: PROFILE_ALLOWLIST,
      neverTrustedFromClaim: Object.freeze(['email', 'token', 'rank', 'credits', 'paidBalance', 'entitlements']),
      handoff: GUILD_PROFILE_HANDOFF }),
    autosave: Object.freeze({ tiers: AUTOSAVE_TIERS, exactlyOnce: true, olderNeverOverwritesNewer: true,
      conflictNeedsChoice: true, triggers: Object.freeze(extra.triggers || ['checkpoint', 'session-end', 'unlock']) }),
    entitlements: Object.freeze({ cosmeticOnly: true, payToWin: false, allowedKinds: COSMETIC_ENTITLEMENT_KINDS,
      deniedKinds: DENIED_ENTITLEMENT_KINDS, unknownKindFailClosed: true }),
    credits: Object.freeze({ playEarnedOnly: true, convertibleToPaidBalance: false, purchasableWithPaidBalance: false }),
    unlocks: Object.freeze({ exactlyOnce: true, cheatAssistedLatches: true }),
    achievementRegistryExamples: Object.freeze(examples.map((a: { id: string; title: string }) => Object.freeze({ grantsPower: false, ...a }))),
  });
}


export const UNLOCK_PROFILE_DESCRIPTOR: UnlockProfileDescriptor = descriptor('sleeves-threejs', [
    { id: 'first-down', title: 'First Down' },
    { id: 'first-quest', title: 'First Thread' },
    { id: 'tower-entered', title: 'Into the First Tower' },
  ]);

// Token catalogue (Slice C games 2026-12-16): own + shared cosmetic items,
// fail-closed server entitlement, endpoint null. See tokenCatalogue.ts.
export * from './tokenCatalogue';

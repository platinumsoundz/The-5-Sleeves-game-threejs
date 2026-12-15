// Developer/cheat codes, ported from the 3D game's devcodes.js with
// the same four codes and effects, plus the guards the donor lacked:
// each code redeems exactly once per save-slot state, any successful
// redemption latches cheatAssisted (achievements/leaderboards pause,
// mirroring ranksCheats.ts), and every attempt — redeemed, repeat or
// unknown — is audit-logged in the persisted state.
//
// Effects are returned as explicit increments so the host routes XP
// through the real level curve, cash through the real in-game ledger
// (scrap credits, in-game only — never the paid/unified balance and
// never convertible), items through the real inventory and the
// permission into the save. This module applies nothing itself
// except in the legacy save-shaped helper, and even there items are
// returned for the host to grant. Dev codes are not canon: the
// sleeve-prototype permission is a developer test asset, never story
// acquisition of a Sleeve, and no code grants a domain or Cipher.

export interface DevCodeDef {
  label: string;
  xp?: number;
  /** In-game scrap credits only. Never paid balance, never convertible. */
  cash?: number;
  permission?: string;
  items?: readonly string[];
}

export const DEV_CODES: Readonly<Record<string, Readonly<DevCodeDef>>> = Object.freeze({
  'DEV-XP-500': Object.freeze({
    label: 'Gained 500 XP (dev).',
    xp: 500,
  }),
  'DEV-CASH-1000': Object.freeze({
    label: 'Gained 1000 cash (dev).',
    cash: 1000,
  }),
  'DEV-GEAR-SLEEVE': Object.freeze({
    label: 'Sleeve prototype permission granted (dev).',
    permission: 'sleeve-prototype',
  }),
  'DEV-GEAR-FIELD': Object.freeze({
    label: 'Granted a field kit (dev).',
    items: Object.freeze(['reinforced-staff', 'scout-boots', 'filter-coat']),
  }),
});

export const DEV_CODE_LIST: readonly string[] = Object.freeze(Object.keys(DEV_CODES));

export const DEV_CODES_KEY = 'sleeves-threejs.devcodes.v1';
export const DEV_CODE_AUDIT_LIMIT = 100;

export interface DevCodeEffect {
  xp: number;
  /** In-game scrap credits only. */
  cash: number;
  currency: 'scrap-credits-in-game-only';
  /** Credits from a dev code never touch any paid/unified balance. */
  paidBalance: false;
  convertsCredits: false;
  permission: string;
  items: string[];
  /** Dev/cheat effect, explicitly not canon progression. */
  canon: false;
}

export type DevCodeOutcome = 'redeemed' | 'already-redeemed' | 'unknown-code' | 'empty';

export interface DevCodeAuditEntry {
  at: number;
  /** Normalised code as entered, truncated; never a credential. */
  code: string;
  outcome: DevCodeOutcome;
  ok: boolean;
}

export interface DevCodeState {
  version: 1;
  /** code -> epoch ms redeemed. Presence is what makes redeem-once. */
  redeemed: Record<string, number>;
  /**
   * Latched true by the first successful redemption and never
   * cleared by sanitising: a hand-edit that keeps a redemption
   * record re-derives it, and a stored true stays true.
   */
  cheatAssisted: boolean;
  audit: DevCodeAuditEntry[];
}

export function emptyDevCodeState(): DevCodeState {
  return { version: 1, redeemed: {}, cheatAssisted: false, audit: [] };
}

const OUTCOMES = new Set<DevCodeOutcome>([
  'redeemed', 'already-redeemed', 'unknown-code', 'empty',
]);

export function normalizeDevCode(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toUpperCase().slice(0, 64) : '';
}

/** Corrupt/foreign state normalises; unknown redeemed codes drop. */
export function sanitizeDevCodeState(raw: unknown): DevCodeState {
  const state = emptyDevCodeState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  const input = raw as Record<string, unknown>;
  const redeemed = input.redeemed;
  if (redeemed && typeof redeemed === 'object' && !Array.isArray(redeemed)) {
    for (const [code, at] of Object.entries(redeemed as Record<string, unknown>)) {
      if (Object.prototype.hasOwnProperty.call(DEV_CODES, code)
        && typeof at === 'number' && Number.isFinite(at) && at > 0) {
        state.redeemed[code] = Math.floor(at);
      }
    }
  }
  if (Array.isArray(input.audit)) {
    for (const entry of input.audit.slice(-DEV_CODE_AUDIT_LIMIT)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const row = entry as Record<string, unknown>;
      const outcome = typeof row.outcome === 'string' && OUTCOMES.has(row.outcome as DevCodeOutcome)
        ? row.outcome as DevCodeOutcome : null;
      if (!outcome) continue;
      state.audit.push({
        at: typeof row.at === 'number' && Number.isFinite(row.at) && row.at > 0
          ? Math.floor(row.at) : 0,
        code: normalizeDevCode(row.code),
        outcome,
        ok: outcome === 'redeemed',
      });
    }
  }
  // The latch: any surviving redemption record means cheat-assisted,
  // whatever the stored flag claims; a stored true also stays true.
  state.cheatAssisted = input.cheatAssisted === true
    || Object.keys(state.redeemed).length > 0;
  return state;
}

export interface DevCodeResult {
  ok: boolean;
  outcome: DevCodeOutcome;
  code: string;
  message: string;
  effect: DevCodeEffect | null;
  /** Next state to persist (audit appended even on failure). */
  state: DevCodeState;
  cheatAssisted: boolean;
  achievementsPaused: boolean;
  leaderboardsPaused: boolean;
  auditEntry: DevCodeAuditEntry;
}

function effectFor(def: Readonly<DevCodeDef>): DevCodeEffect {
  return {
    xp: def.xp ?? 0,
    cash: def.cash ?? 0,
    currency: 'scrap-credits-in-game-only',
    paidBalance: false,
    convertsCredits: false,
    permission: def.permission ?? '',
    items: def.items ? [...def.items] : [],
    canon: false,
  };
}

/**
 * Redeem one code against the persisted state. Pure: the caller
 * persists result.state and routes result.effect through the real
 * XP/cash/inventory/permission systems. A code that has already
 * redeemed (in this state) grants nothing again; unknown codes
 * grant nothing; both are audited. `onAudit` lets the host mirror
 * the entry into the shared ranksCheats audit log if it wants.
 */
export function redeemDevCode(
  state: unknown,
  raw: unknown,
  nowMs: number = Date.now(),
  onAudit?: (entry: DevCodeAuditEntry) => void,
): DevCodeResult {
  const clean = sanitizeDevCodeState(state);
  const code = normalizeDevCode(raw);
  const at = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  const def = code ? DEV_CODES[code] : undefined;

  let outcome: DevCodeOutcome;
  let message: string;
  let effect: DevCodeEffect | null = null;
  const redeemed = { ...clean.redeemed };
  let cheatAssisted = clean.cheatAssisted;

  if (!code) {
    outcome = 'empty';
    message = 'Enter a code.';
  } else if (!def) {
    outcome = 'unknown-code';
    message = 'Unknown code.';
  } else if (redeemed[code] !== undefined) {
    outcome = 'already-redeemed';
    message = 'That code has already been redeemed on this save.';
  } else {
    outcome = 'redeemed';
    message = def.label;
    effect = effectFor(def);
    redeemed[code] = at;
    cheatAssisted = true; // sticky latch
  }

  const auditEntry: DevCodeAuditEntry = {
    at, code, outcome, ok: outcome === 'redeemed',
  };
  const next: DevCodeState = {
    version: 1,
    redeemed,
    cheatAssisted,
    audit: [...clean.audit, auditEntry].slice(-DEV_CODE_AUDIT_LIMIT),
  };
  try {
    onAudit?.({ ...auditEntry });
  } catch {
    // A host audit mirror must never block or fake a redemption.
  }
  return {
    ok: outcome === 'redeemed',
    outcome,
    code,
    message,
    effect,
    state: next,
    cheatAssisted,
    achievementsPaused: cheatAssisted,
    leaderboardsPaused: cheatAssisted,
    auditEntry,
  };
}

export interface DevCodeSaveShape {
  xp?: number;
  cash?: number;
  permissions?: string[];
  [key: string]: unknown;
}

/**
 * Legacy donor-shaped helper: apply XP/cash/permission increments to
 * a plain save object (items still returned for the host inventory).
 * Prefer redeemDevCode + host routing so XP goes through the real
 * level curve; this exists for hosts with a donor-shaped save.
 */
export function redeemDevCodeIntoSave<S extends DevCodeSaveShape>(
  save: S,
  state: unknown,
  raw: unknown,
  nowMs: number = Date.now(),
): DevCodeResult & { save: S } {
  const result = redeemDevCode(state, raw, nowMs);
  if (!result.ok || !result.effect) return { ...result, save };
  const next: S = { ...save };
  if (result.effect.xp) {
    next.xp = (typeof next.xp === 'number' && Number.isFinite(next.xp) ? next.xp : 0)
      + result.effect.xp;
  }
  if (result.effect.cash) {
    next.cash = (typeof next.cash === 'number' && Number.isFinite(next.cash) ? next.cash : 0)
      + result.effect.cash;
  }
  if (result.effect.permission) {
    const existing = Array.isArray(next.permissions) ? next.permissions : [];
    next.permissions = [...new Set([...existing, result.effect.permission])];
  }
  return { ...result, save: next };
}

export interface DevCodeStatus {
  redeemedCodes: string[];
  remainingCodes: string[];
  cheatAssisted: boolean;
  achievementsPaused: boolean;
  leaderboardsPaused: boolean;
  auditCount: number;
}

export function devCodeStatus(state: unknown): DevCodeStatus {
  const clean = sanitizeDevCodeState(state);
  return {
    redeemedCodes: DEV_CODE_LIST.filter((code) => clean.redeemed[code] !== undefined),
    remainingCodes: DEV_CODE_LIST.filter((code) => clean.redeemed[code] === undefined),
    cheatAssisted: clean.cheatAssisted,
    achievementsPaused: clean.cheatAssisted,
    leaderboardsPaused: clean.cheatAssisted,
    auditCount: clean.audit.length,
  };
}

// ---- Persistence -----------------------------------------------------

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function resolveStorage(
  storage: StorageLike | null | undefined,
): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadDevCodeState(storage?: StorageLike | null): DevCodeState {
  try {
    const store = resolveStorage(storage);
    return sanitizeDevCodeState(JSON.parse(store?.getItem(DEV_CODES_KEY) ?? 'null'));
  } catch {
    return emptyDevCodeState();
  }
}

export function saveDevCodeState(
  state: DevCodeState,
  storage?: StorageLike | null,
): boolean {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    store.setItem(DEV_CODES_KEY, JSON.stringify(sanitizeDevCodeState(state)));
    return true;
  } catch {
    return false; // quota/private mode: redemption record may not persist
  }
}

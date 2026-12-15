// Cipher scan readout: pure logic ported from the 3D game's scan.js
// (scanEnemy), extended with the range/cooldown/gating rules the
// donor enforced only in its host. No rendering, no targeting: the
// host supplies the target snapshot and context, this module judges.
//
// Canon guards: the readout is Cipher-exclusive and only after
// Ajaye's story-earned bond AND Sleeve ownership — both, always
// (the codex "Cipher Scanner" entry). Cipher is an allied ancient
// intelligence, never a domain; Dark is a Darkness-spirit identity,
// not a fifth domain, and no scan field ever reports a domain for
// either. The readout reveals limited tactical data only — level,
// vitals, observed capabilities, a physical weakness. It does not
// reveal story knowledge, intent, memory or future powers, and it
// grants nothing. Pre-bond target basics stay in the normal HUD.

export const SCAN_RANGE_METRES = 30;
export const SCAN_COOLDOWN_MS = 4000;
export const SCAN_NOTE = 'Partial Cipher readout. Capability does not reveal intent or memory.';

const WEAPON_ABILITIES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  staff: Object.freeze(['STAFF SWEEP', 'GUARD', 'PARRY', 'DODGE']),
  katana: Object.freeze(['QUICK SLASH', 'GUARD', 'PARRY', 'DODGE']),
  unarmed: Object.freeze(['CLOSE STRIKE', 'GUARD', 'PARRY', 'DODGE']),
});

const DEFAULT_WEAKNESSES: readonly string[] = Object.freeze([
  'Guard pressure breaks after repeated blocks.',
  'Recovery leaves a short opening after a missed swing.',
]);

export type ScanAlertState = 'DOWN' | 'HOSTILE' | 'ALERT' | 'CALM';

export interface ScanReadout {
  id: string;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  healthPercent: number;
  healthBand: 'down' | 'critical' | 'hurt' | 'steady' | 'fresh';
  state: ScanAlertState;
  abilities: string[];
  weaknesses: string[];
  confidence: 'CACHED' | 'LIVE';
  /** Metres from scanner to target when the host supplied a distance. */
  distanceMetres: number | null;
  note: string;
  /** Tactical data only: never story knowledge or intent. */
  revealsIntent: false;
  grants: false;
}

/** Loose enemy snapshot, donor-shaped; every field is sanitised. */
export interface ScanTargetInput {
  id?: unknown;
  name?: unknown;
  level?: unknown;
  weapon?: unknown;
  abilities?: unknown;
  weaknesses?: unknown;
  scannedBefore?: unknown;
  distanceMetres?: unknown;
  position?: { x?: unknown; z?: unknown } | null;
  state?: { hp?: unknown; maxHp?: unknown; isDown?: unknown } | null;
  ai?: { alert?: unknown } | null;
}

function cleanText(value: unknown, max: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  // eslint-disable-next-line no-control-regex -- stripping control chars from untrusted labels
  const text = value.replace(/[<>\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, max).trim();
  return text || fallback;
}

function cleanStringList(value: unknown, maxItems: number, maxChars: number): string[] {
  if (!Array.isArray(value)) return [];
  const rows: string[] = [];
  for (const item of value) {
    const text = cleanText(item, maxChars, '');
    if (text && !rows.includes(text)) rows.push(text);
    if (rows.length >= maxItems) break;
  }
  return rows;
}

function finiteOr(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function healthBand(percent: number, isDown: boolean): ScanReadout['healthBand'] {
  if (isDown || percent <= 0) return 'down';
  if (percent <= 25) return 'critical';
  if (percent <= 55) return 'hurt';
  if (percent <= 85) return 'steady';
  return 'fresh';
}

/**
 * Donor scanEnemy equivalent: build the readout from a target
 * snapshot, or null when there is no target. Ungated — hosts that
 * need the canon bond/range/cooldown rules use evaluateScan.
 */
export function scanEnemyReadout(
  enemy: ScanTargetInput | null | undefined,
  distanceMetres?: number | null,
): ScanReadout | null {
  if (!enemy || typeof enemy !== 'object') return null;
  const state = enemy.state && typeof enemy.state === 'object' ? enemy.state : {};
  const ai = enemy.ai && typeof enemy.ai === 'object' ? enemy.ai : {};
  const maxHp = Math.max(1, Math.min(999999, finiteOr(state.maxHp, 1)));
  const hp = Math.max(0, Math.min(maxHp, finiteOr(state.hp, 0)));
  const weapon = typeof enemy.weapon === 'string' ? enemy.weapon.toLowerCase() : '';
  const abilities = cleanStringList(enemy.abilities, 8, 40);
  const weaknesses = cleanStringList(enemy.weaknesses, 4, 120);
  const isDown = state.isDown === true || hp <= 0;
  const percent = Math.round((hp / maxHp) * 100);
  const distance = typeof distanceMetres === 'number' && Number.isFinite(distanceMetres)
    ? Math.max(0, Math.round(distanceMetres * 10) / 10)
    : typeof enemy.distanceMetres === 'number' && Number.isFinite(enemy.distanceMetres)
      ? Math.max(0, Math.round(enemy.distanceMetres * 10) / 10)
      : null;
  return {
    id: cleanText(enemy.id, 64, 'enemy'),
    name: cleanText(enemy.name, 64, 'UNKNOWN CONTACT'),
    level: Math.max(1, Math.min(99, Math.floor(finiteOr(enemy.level, 1)) || 1)),
    hp: Math.ceil(hp),
    maxHp: Math.ceil(maxHp),
    healthPercent: percent,
    healthBand: healthBand(percent, isDown),
    state: isDown ? 'DOWN'
      : ai.alert === 'spotted' ? 'HOSTILE'
        : ai.alert === 'suspicious' ? 'ALERT' : 'CALM',
    abilities: abilities.length
      ? abilities
      : [...(WEAPON_ABILITIES[weapon] ?? WEAPON_ABILITIES.staff)],
    weaknesses: weaknesses.length ? weaknesses : [...DEFAULT_WEAKNESSES],
    confidence: enemy.scannedBefore === true ? 'CACHED' : 'LIVE',
    distanceMetres: distance,
    note: SCAN_NOTE,
    revealsIntent: false,
    grants: false,
  };
}

// ---- Gating: bond, range, cooldown -----------------------------------

export interface ScanState {
  version: 1;
  lastScanAtMs: number | null;
  lastTargetId: string | null;
  /** Target ids scanned before (drives CACHED confidence). */
  scannedIds: string[];
}

export function emptyScanState(): ScanState {
  return { version: 1, lastScanAtMs: null, lastTargetId: null, scannedIds: [] };
}

export function sanitizeScanState(raw: unknown): ScanState {
  const state = emptyScanState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  const input = raw as Record<string, unknown>;
  if (typeof input.lastScanAtMs === 'number' && Number.isFinite(input.lastScanAtMs)
    && input.lastScanAtMs > 0) {
    state.lastScanAtMs = Math.floor(input.lastScanAtMs);
  }
  const lastTargetId = cleanText(input.lastTargetId, 64, '');
  state.lastTargetId = lastTargetId || null;
  state.scannedIds = cleanStringList(input.scannedIds, 200, 64);
  return state;
}

export interface ScanContext {
  /** Story bond with Cipher earned (after the first tower). */
  cipherBonded?: boolean;
  /** Ajaye owns/wears the Sleeve. Both gates are required. */
  sleeveOwned?: boolean;
  /** Metres to target; or supply both positions and it is computed. */
  distanceMetres?: number | null;
  playerPosition?: { x: number; z: number } | null;
  rangeMetres?: number;
  cooldownMs?: number;
  nowMs?: number;
  scanState?: unknown;
}

export type ScanRefusal =
  | 'no-target'
  | 'cipher-bond-required'
  | 'sleeve-required'
  | 'out-of-range'
  | 'cooldown';

export type ScanResult =
  | {
    ok: true;
    readout: ScanReadout;
    scannedAtMs: number;
    cooldownUntilMs: number;
    /** Persist this to keep cooldown + CACHED confidence honest. */
    state: ScanState;
  }
  | {
    ok: false;
    reason: ScanRefusal;
    message: string;
    distanceMetres: number | null;
    rangeMetres: number;
    cooldownRemainingMs: number;
    state: ScanState;
  };

function resolveDistance(
  enemy: ScanTargetInput | null | undefined,
  context: ScanContext,
): number | null {
  if (typeof context.distanceMetres === 'number'
    && Number.isFinite(context.distanceMetres)) {
    return Math.max(0, context.distanceMetres);
  }
  const player = context.playerPosition;
  const target = enemy?.position;
  if (player && target
    && Number.isFinite(player.x) && Number.isFinite(player.z)
    && typeof target.x === 'number' && Number.isFinite(target.x)
    && typeof target.z === 'number' && Number.isFinite(target.z)) {
    return Math.hypot(target.x - player.x, target.z - player.z);
  }
  if (typeof enemy?.distanceMetres === 'number'
    && Number.isFinite(enemy.distanceMetres)) {
    return Math.max(0, enemy.distanceMetres);
  }
  return null;
}

/**
 * Judged scan: fails closed without the Cipher bond or the Sleeve,
 * beyond range, or inside cooldown. A successful scan returns the
 * readout plus the next scan state; refusals change no state (a
 * refused scan never starts the cooldown). Unknown distance is
 * refused as out-of-range rather than assumed close.
 */
export function evaluateScan(
  enemy: ScanTargetInput | null | undefined,
  context: ScanContext = {},
): ScanResult {
  const state = sanitizeScanState(context.scanState);
  const rangeMetres = typeof context.rangeMetres === 'number'
    && Number.isFinite(context.rangeMetres) && context.rangeMetres > 0
    ? context.rangeMetres : SCAN_RANGE_METRES;
  const cooldownMs = typeof context.cooldownMs === 'number'
    && Number.isFinite(context.cooldownMs) && context.cooldownMs >= 0
    ? context.cooldownMs : SCAN_COOLDOWN_MS;
  const nowMs = typeof context.nowMs === 'number' && Number.isFinite(context.nowMs)
    ? Math.floor(context.nowMs) : Date.now();
  const distance = resolveDistance(enemy, context);
  const refuse = (reason: ScanRefusal, message: string, cooldownRemainingMs = 0): ScanResult => ({
    ok: false,
    reason,
    message,
    distanceMetres: distance === null ? null : Math.round(distance * 10) / 10,
    rangeMetres,
    cooldownRemainingMs,
    state,
  });

  if (!enemy || typeof enemy !== 'object') {
    return refuse('no-target', 'No target to scan.');
  }
  if (context.cipherBonded !== true) {
    return refuse(
      'cipher-bond-required',
      'Cipher scan locked: it needs Ajaye’s story-earned bond with Cipher first.',
    );
  }
  if (context.sleeveOwned !== true) {
    return refuse(
      'sleeve-required',
      'Cipher scan locked: it needs Sleeve ownership as well as the bond — both, always.',
    );
  }
  if (distance === null || distance > rangeMetres) {
    return refuse(
      'out-of-range',
      distance === null
        ? 'Cipher scan needs a target within range; distance unknown.'
        : `Target out of scan range (${Math.round(distance)}m of ${rangeMetres}m).`,
    );
  }
  if (state.lastScanAtMs !== null && nowMs - state.lastScanAtMs < cooldownMs) {
    const remaining = cooldownMs - (nowMs - state.lastScanAtMs);
    return refuse(
      'cooldown',
      `Cipher scan recharging (${Math.ceil(remaining / 1000)}s).`,
      remaining,
    );
  }

  const targetId = cleanText(enemy.id, 64, 'enemy');
  const readout = scanEnemyReadout(
    { ...enemy, scannedBefore: enemy.scannedBefore === true || state.scannedIds.includes(targetId) },
    distance,
  );
  if (!readout) return refuse('no-target', 'No target to scan.');
  const scannedIds = state.scannedIds.includes(targetId)
    ? state.scannedIds
    : [...state.scannedIds, targetId].slice(-200);
  return {
    ok: true,
    readout,
    scannedAtMs: nowMs,
    cooldownUntilMs: nowMs + cooldownMs,
    state: {
      version: 1,
      lastScanAtMs: nowMs,
      lastTargetId: targetId,
      scannedIds,
    },
  };
}

/** Cooldown view for HUD copy without attempting a scan. */
export function scanCooldownView(
  scanState: unknown,
  nowMs: number = Date.now(),
  cooldownMs: number = SCAN_COOLDOWN_MS,
): { ready: boolean; remainingMs: number; lastTargetId: string | null } {
  const state = sanitizeScanState(scanState);
  const cleanCooldown = Number.isFinite(cooldownMs) && cooldownMs >= 0
    ? cooldownMs : SCAN_COOLDOWN_MS;
  const remaining = state.lastScanAtMs === null
    ? 0
    : Math.max(0, cleanCooldown - (nowMs - state.lastScanAtMs));
  return { ready: remaining === 0, remainingMs: remaining, lastTargetId: state.lastTargetId };
}

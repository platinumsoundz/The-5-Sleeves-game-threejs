// Port slice 6 (3D -> Three.js): Cipher holographic presence, module
// loadout custody, acquisition pages, tower-response pulse and scan gate.
// Donor: The-5-Sleeves-3D src/cipher-presence.js, src/cipher-loadout.js,
// src/cipher-story.js, src/cipher-response.js, src/cipher-scan.js.
//
// Already present and NOT duplicated: the Cipher orb mesh / comms in the
// engine and the Cipher Scanner lock copy (presentation.ts CODEX). This
// module is the pure, deterministic presence model the renderer can drive.
//
// Canon held: Cipher is a spirit turned AI, exclusively bonded to Ajaye —
// not a domain, not a faction, not a player unlock or player bond. Dark is
// likewise Kael's alone. Its first genuine
// communication is story-gated around first tower activation, so before
// that link the presence is unlabelled foreshadow only: it never speaks,
// explains lore, or reveals intent/memory. Light, rings and fragments.

import { validateAjayeScannerGrant } from './morality';

export const CIPHER_CANON = Object.freeze({
  playable: false,
  domain: null,
  holderId: 'ajaye',
  playerBond: false,
  labelledAfter: 'first-tower-link',
  speaksBeforeFirstTower: false,
} as const);

export const CIPHER_PRESENCE_PALETTE = Object.freeze({
  hologramBlue: '#57b6ff',
  hologramPurple: '#9a6bff',
  matrixGreen: '#39ff88',
  core: '#dff6ff',
});

export type CipherPresenceContext = 'menu' | 'scan' | 'tower' | 'bond' | 'idle';
const CONTEXTS = new Set<string>(['menu', 'scan', 'tower', 'bond', 'idle']);

export interface CipherPresenceRing { radius: number; color: string; arc: number; speed: number }
export interface CipherPresenceState {
  context: CipherPresenceContext;
  visible: boolean;
  /** Named presence only after the first tower link. */
  labelled: boolean;
  label: string;
  sublabel: string;
  intensity: number;
  flicker: number;
  rotation: number;
  rings: readonly CipherPresenceRing[];
  palette: typeof CIPHER_PRESENCE_PALETTE;
}

// Presence is only shown once Cipher is story-acquired, except the menu
// attract state which shows a faint, unlabelled signal fragment (no name,
// no claim that Ajaye has acquired anything).
export function cipherPresenceState({
  context = 'idle', acquired = false, firstTowerLinked = false,
  elapsed = 0, reducedMotion = false,
}: {
  context?: string; acquired?: boolean; firstTowerLinked?: boolean;
  elapsed?: number; reducedMotion?: boolean;
} = {}): CipherPresenceState {
  const safeContext = (CONTEXTS.has(context) ? context : 'idle') as CipherPresenceContext;
  const time = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0;
  const visible = acquired === true || safeContext === 'menu';
  const labelled = acquired === true && firstTowerLinked === true;
  const intensity = !visible ? 0
    : safeContext === 'tower' || safeContext === 'bond' ? 1
    : safeContext === 'scan' ? 0.85
    : safeContext === 'menu' ? 0.35
    : 0.55;
  const flicker = reducedMotion === true
    ? 1
    : 0.82 + 0.18 * Math.sin(time * 7.3) * Math.sin(time * 2.1 + 1.7);
  const rotation = reducedMotion === true ? 0 : (time * 0.35) % (Math.PI * 2);
  return Object.freeze({
    context: safeContext,
    visible,
    labelled,
    label: labelled ? 'CIPHER' : '',
    sublabel: labelled ? 'SIGNAL // INCOMPLETE' : '',
    intensity,
    flicker: Math.max(0, Math.min(1, flicker)),
    rotation,
    rings: Object.freeze([
      Object.freeze({ radius: 0.42, color: CIPHER_PRESENCE_PALETTE.hologramBlue, arc: 4.4, speed: 1 }),
      Object.freeze({ radius: 0.32, color: CIPHER_PRESENCE_PALETTE.hologramPurple, arc: 3.6, speed: -1.6 }),
      Object.freeze({ radius: 0.22, color: CIPHER_PRESENCE_PALETTE.matrixGreen, arc: 2.8, speed: 2.3 }),
    ]),
    palette: CIPHER_PRESENCE_PALETTE,
  });
}

/** Minimal canvas-2D-like surface, so drawing is unit-testable headless. */
export interface CipherDrawContext {
  save(): void; restore(): void; beginPath(): void; stroke(): void; fill(): void;
  arc(x: number, y: number, r: number, start: number, end: number): void;
  moveTo(x: number, y: number): void; lineTo(x: number, y: number): void;
  fillText(text: string, x: number, y: number): void;
  strokeStyle: string; fillStyle: string; globalAlpha: number;
  lineWidth: number; textAlign: string; font: string;
}

// Draw the presence centred in a width×height box. Returns false (drawing
// nothing) when the state is not visible or the box is unusable.
export function drawCipherPresence(
  ctx: CipherDrawContext | null | undefined,
  state: CipherPresenceState | null | undefined,
  { width = 0, height = 0 }: { width?: number; height?: number } = {},
): boolean {
  if (!ctx || !state?.visible) return false;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return false;
  const cx = width / 2;
  const cy = height / 2;
  const unit = Math.min(width, height);
  const alpha = state.intensity * state.flicker;
  ctx.save();
  try {
    for (const ring of state.rings) {
      ctx.beginPath();
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(1, unit * 0.012);
      const start = state.rotation * ring.speed;
      ctx.arc(cx, cy, unit * ring.radius, start, start + ring.arc);
      ctx.stroke();
    }
    ctx.strokeStyle = state.palette.matrixGreen;
    ctx.globalAlpha = alpha * 0.8;
    for (let i = 0; i < 8; i += 1) {
      const angle = state.rotation * 0.6 + (i / 8) * Math.PI * 2;
      const inner = unit * 0.13;
      const outer = unit * (i % 2 ? 0.17 : 0.2);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.fillStyle = state.palette.core;
    ctx.globalAlpha = alpha;
    ctx.arc(cx, cy, unit * 0.055, 0, Math.PI * 2);
    ctx.fill();
    if (state.labelled) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = state.palette.matrixGreen;
      ctx.textAlign = 'center';
      ctx.font = `600 ${Math.max(9, unit * 0.07)}px monospace`;
      ctx.fillText(state.label, cx, cy + unit * 0.52);
      ctx.font = `${Math.max(7, unit * 0.045)}px monospace`;
      ctx.fillText(state.sublabel, cx, cy + unit * 0.6);
    }
  } finally {
    ctx.restore();
  }
  return true;
}

// --- Cipher module / ammunition custody (donor cipher-loadout.js) ---------
// Ajaye-only persistence foundation: deliberately defines no module
// catalogue, ammo types, combat effects or acquisition rates. Module
// allocation itself remains an open canon decision — nothing invented.
const validId = (value: unknown): value is string =>
  typeof value === 'string'
  && value.length > 0
  && value.length <= 40
  && /^[a-zA-Z0-9:_-]+$/.test(value)
  && !['__proto__', 'prototype', 'constructor'].includes(value);

export const CIPHER_ACTIVE_MODULE_LIMIT = 2;
export const CIPHER_MODULE_KINDS = Object.freeze(['gun', 'element'] as const);
export type CipherModuleKind = typeof CIPHER_MODULE_KINDS[number];
export type CipherModuleKindOrLegacy = CipherModuleKind | 'unassigned';

export interface CipherModule { id: string; kind: CipherModuleKindOrLegacy }
export interface CipherLoadout {
  ownedModules: CipherModule[];
  activeModules: string[];
  ammunition: Record<string, number>;
}

const cleanModule = (value: unknown): CipherModule | null => {
  // Older saves stored bare IDs: preserve as unclassified legacy entries
  // rather than guessing gun vs element.
  const id = typeof value === 'string' ? value : (value as { id?: unknown } | null)?.id;
  const kind = typeof value === 'string'
    ? 'unassigned' : (value as { kind?: unknown } | null)?.kind;
  if (!validId(id) || ![...CIPHER_MODULE_KINDS, 'unassigned'].includes(kind as string)) return null;
  return { id, kind: kind as CipherModuleKindOrLegacy };
};

export function emptyCipherLoadout(): CipherLoadout {
  return { ownedModules: [], activeModules: [], ammunition: {} };
}

export function sanitizeCipherLoadout(raw: unknown): CipherLoadout {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyCipherLoadout();
  const source = raw as { ownedModules?: unknown; activeModules?: unknown; ammunition?: unknown };
  const ownedModules: CipherModule[] = [];
  for (const entry of Array.isArray(source.ownedModules) ? source.ownedModules : []) {
    const mod = cleanModule(entry);
    if (!mod || ownedModules.some((item) => item.id === mod.id)) continue;
    ownedModules.push(mod);
  }
  const activeModules: string[] = [];
  for (const id of Array.isArray(source.activeModules) ? source.activeModules : []) {
    if (!validId(id) || !ownedModules.some((item) => item.id === id)
      || activeModules.includes(id)) continue;
    if (activeModules.length >= CIPHER_ACTIVE_MODULE_LIMIT) break;
    activeModules.push(id);
  }
  const ammunition: Record<string, number> = {};
  if (source.ammunition && typeof source.ammunition === 'object'
    && !Array.isArray(source.ammunition)) {
    for (const [id, count] of Object.entries(source.ammunition as Record<string, unknown>)) {
      if (!validId(id) || !Number.isSafeInteger(count) || (count as number) < 0) continue;
      if ((count as number) > 0) ammunition[id] = count as number;
    }
  }
  return { ownedModules, activeModules, ammunition };
}

export function addCipherModule(
  loadout: unknown, moduleId: string, kind: CipherModuleKind,
): CipherLoadout {
  const current = sanitizeCipherLoadout(loadout);
  if (!validId(moduleId) || !CIPHER_MODULE_KINDS.includes(kind)) {
    throw new TypeError('Cipher module requires a valid ID and a gun or element category.');
  }
  const existing = current.ownedModules.find((item) => item.id === moduleId);
  if (existing) {
    if (existing.kind !== kind && existing.kind !== 'unassigned') {
      throw new TypeError('That Cipher module ID is already registered with a different category.');
    }
    if (existing.kind === 'unassigned') {
      return {
        ...current,
        ownedModules: current.ownedModules.map(
          (item) => (item.id === moduleId ? { id: moduleId, kind } : item)),
      };
    }
    return current;
  }
  return { ...current, ownedModules: [...current.ownedModules, { id: moduleId, kind }] };
}

export function setActiveCipherModules(loadout: unknown, moduleIds: string[]): CipherLoadout {
  const current = sanitizeCipherLoadout(loadout);
  if (!Array.isArray(moduleIds) || moduleIds.length > CIPHER_ACTIVE_MODULE_LIMIT
    || moduleIds.some((id) => !validId(id)
      || !current.ownedModules.some((item) => item.id === id))
    || new Set(moduleIds).size !== moduleIds.length) {
    throw new TypeError('Choose up to two unique modules already collected by Ajaye.');
  }
  return { ...current, activeModules: [...moduleIds] };
}

export function getCipherModuleKinds(
  loadout: unknown,
  moduleIds: readonly string[] = sanitizeCipherLoadout(loadout).activeModules,
): CipherModuleKindOrLegacy[] {
  const current = sanitizeCipherLoadout(loadout);
  return moduleIds.map(
    (id) => current.ownedModules.find((item) => item.id === id)?.kind ?? 'unassigned');
}

export function isTypicalCipherModulePair(loadout: unknown): boolean {
  const kinds = getCipherModuleKinds(loadout);
  return kinds.length === 2 && kinds.includes('gun') && kinds.includes('element');
}

export function addCipherAmmunition(
  loadout: unknown, ammoId: string, amount = 1,
): CipherLoadout {
  const current = sanitizeCipherLoadout(loadout);
  if (!validId(ammoId) || !Number.isSafeInteger(amount) || amount <= 0
    || (current.ammunition[ammoId] ?? 0) > Number.MAX_SAFE_INTEGER - amount) {
    throw new TypeError('Cipher ammunition award is invalid.');
  }
  return {
    ...current,
    ammunition: { ...current.ammunition, [ammoId]: (current.ammunition[ammoId] ?? 0) + amount },
  };
}

export function consumeCipherAmmunition(
  loadout: unknown, ammoId: string, amount = 1,
): CipherLoadout | null {
  const current = sanitizeCipherLoadout(loadout);
  if (!validId(ammoId) || !Number.isSafeInteger(amount) || amount <= 0
    || (current.ammunition[ammoId] ?? 0) < amount) return null;
  const ammunition = { ...current.ammunition, [ammoId]: current.ammunition[ammoId] - amount };
  if (ammunition[ammoId] === 0) delete ammunition[ammoId];
  return { ...current, ammunition };
}

// --- Acquisition pages (donor cipher-story.js) ----------------------------
// A story event, not a starting loadout or shop reward. Kept nonverbal:
// first genuine communication belongs around first tower activation.
export const CIPHER_ACQUISITION_PAGES = Object.freeze([
  Object.freeze({
    id: 'cipher-discovery',
    title: 'SOMETHING LEFT BEHIND',
    body: Object.freeze([
      'Among the things time has hidden away, Ajaye finds a Sleeve unlike the familiar equipment people still use. Its surface is worn, its systems quiet, and its purpose is not clear.',
      'It does not announce itself. It gives no explanation and offers no promise.',
    ]),
  }),
  Object.freeze({
    id: 'cipher-bond',
    title: 'THE BOND',
    body: Object.freeze([
      'When Ajaye reaches for it, the dormant hardware responds. A blue light travels across its surface; the Sleeve closes around his left forearm and locks into place.',
      'For a moment there is only a pulse against his skin — not a voice, not an answer. Whatever has joined with him is still incomplete.',
    ]),
  }),
  Object.freeze({
    id: 'cipher-first-signal',
    title: 'A SIGNAL, NOT AN ANSWER',
    body: Object.freeze([
      'The interface flickers with fragments that Ajaye cannot yet read. The Sleeve can show traces and incomplete information, but it does not explain what it is or what it can become.',
      'Ajaye has gained no mastery from the bond. He has something to understand, and a long way to go.',
    ]),
  }),
]);

// --- First tower response + scan gate (donor cipher-response/scan.js) -----
export const CIPHER_TOWER_RESPONSE_DURATION = 2.4;

/** Deterministic visual envelope for Cipher's first nonverbal response. */
export function cipherTowerResponsePulse(elapsed: number): number {
  if (!Number.isFinite(elapsed) || elapsed < 0
    || elapsed >= CIPHER_TOWER_RESPONSE_DURATION) return 0;
  const progress = elapsed / CIPHER_TOWER_RESPONSE_DURATION;
  return Math.pow(Math.max(0, Math.sin(progress * Math.PI * 6)), 2) * (1 - progress);
}

/** Tactical readout is Ajaye-granted only (morality.ts grant naming the
 * holder); aiming/target alone never suffice and no player bond exists. */
export function canUseCipherScan({
  scannerGrant = null, holderId = null, aiming = false, target = null,
}: {
  scannerGrant?: unknown; holderId?: string | null;
  aiming?: boolean; target?: unknown;
} = {}): boolean {
  return validateAjayeScannerGrant(scannerGrant, holderId ?? '')
    && aiming === true && target != null;
}

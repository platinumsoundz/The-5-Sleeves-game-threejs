// Mounts & summonable vehicles: story-mode traversal only.
//
// Every mount is earned from a milestone the game already records —
// achievements, Arena Ladder rungs, Boss Rush progress or New Game+
// prestige tiers. Unlocks are both derived (recomputed from those records,
// so a milestone earned before this slice existed counts immediately) and
// persisted (the unlocked id set is banked in the mounts slot, so a later
// story reset can never re-lock something already earned). The selected
// mount persists in the same slot and rides save export/import (see
// saveTransfer.ts); old saves without the slot simply load with nothing
// selected, and old export bundles without the slot still import.
//
// A mount changes traversal only: cruise/boost speed, handling (turn
// smoothing + acceleration damping in controller.ts) and its own stamina
// pool, which boost drains instead of the player's stamina. It grants no
// HP, damage, armour, currency, XP or paid balance, it cannot attack, and
// the engine auto-dismounts for combat, arena/fighting modes and world
// vehicles. Rewards that unlock mounts stay display-only records; the
// mount itself is the traversal reward.
//
// No new asset files: each mount reuses an existing in-world rig (the
// wildlife deer/wolf meshes or the drivable-vehicle meshes from
// aiHandler.ts), tinted and scaled, and the catalogue says so honestly.
//
// Canon guards: the four elemental domains are Wind, Water, Earth and
// Fire. Cipher is a distinct ally, never a domain, and no mount is a
// domain selection. "Dark" appears only as Darkness-spirit identity copy
// (Dark reserved for Kael only) — never as a fifth domain or a power source.
import { ACHIEVEMENTS } from './presentation';
import type { WardrobeMilestones } from './wardrobe';

export const MOUNTS_KEY = 'sleeves-threejs.mounts.v1';

/** Existing rigs a mount can reuse; no mount ships its own model file. */
export type MountRigKind = 'deer' | 'wolf' | 'hover-rover' | 'ash-buggy' | 'patrol-drone';

export type MountUnlockSource =
  | { kind: 'achievement'; achievementId: string }
  | { kind: 'arena'; rung: number }
  | { kind: 'boss-rush'; bestBossesCleared?: number; clears?: number }
  | { kind: 'prestige'; tier: number };

export interface MountDef {
  id: string;
  name: string;
  kind: 'mount' | 'vehicle';
  description: string;
  source: MountUnlockSource;
  /** Cruise speed in m/s (on foot: 5.5 walk / 8.8 sprint, before bonuses). */
  cruiseSpeed: number;
  /** Boost speed in m/s while Shift is held and mount stamina remains. */
  boostSpeed: number;
  /** 1 (heavy, wide turns, slow to settle) .. 10 (nimble, settles fast). */
  handling: number;
  /** Mount stamina pool; boost drains it, cruising/idle/dismounted refills. */
  stamina: number;
  staminaDrainPerSec: number;
  staminaRegenPerSec: number;
  rig: MountRigKind;
  /** Honest rig provenance shown in the catalogue. */
  rigLabel: string;
  /** Tint applied to the reused rig's materials. */
  tint: string;
  /** Uniform scale applied to the reused rig. */
  scale: number;
  /** Height of the rider's feet above the controller position. */
  seatHeight: number;
}

export const MOUNTS: MountDef[] = [
  {
    id: 'sanctuary-stag', name: 'Sanctuary Stag', kind: 'mount',
    description: 'A calm sector stag that answers the Rebind whistle. Steady first mount for the plaza-to-tower run.',
    source: { kind: 'achievement', achievementId: 'first-steps' },
    cruiseSpeed: 8.4, boostSpeed: 11.2, handling: 7,
    stamina: 80, staminaDrainPerSec: 11, staminaRegenPerSec: 14,
    rig: 'deer', rigLabel: 'Reuses the in-world deer rig, emerald-tinted', tint: '#34d399', scale: 1.35, seatHeight: 1.28,
  },
  {
    id: 'circuit-buggy', name: 'Circuit Buggy', kind: 'vehicle',
    description: 'Arena-issue ash buggy with a summon beacon. Quick in a straight line, heavy through turns.',
    source: { kind: 'arena', rung: 2 },
    cruiseSpeed: 9.6, boostSpeed: 13.0, handling: 5,
    stamina: 100, staminaDrainPerSec: 12, staminaRegenPerSec: 13,
    rig: 'ash-buggy', rigLabel: 'Reuses the drivable ash-buggy rig, circuit-tinted', tint: '#22d3ee', scale: 0.92, seatHeight: 1.18,
  },
  {
    id: 'gale-wolf', name: 'Gale Wolf', kind: 'mount',
    description: 'A wall-runner’s wolf: the nimblest paws in the sector, but it tires fast at full stretch.',
    source: { kind: 'achievement', achievementId: 'wall-runner' },
    cruiseSpeed: 10.2, boostSpeed: 14.0, handling: 9,
    stamina: 70, staminaDrainPerSec: 13, staminaRegenPerSec: 16,
    rig: 'wolf', rigLabel: 'Reuses the in-world wolf rig, wind-green tinted', tint: '#22c55e', scale: 1.55, seatHeight: 1.02,
  },
  {
    id: 'tide-rover', name: 'Tide Rover', kind: 'vehicle',
    description: 'Hydro-basin hover-rover retuned for long crossings. Modest pace, deep charge reserve.',
    source: { kind: 'achievement', achievementId: 'pylons' },
    cruiseSpeed: 9.8, boostSpeed: 13.4, handling: 6,
    stamina: 120, staminaDrainPerSec: 10, staminaRegenPerSec: 12,
    rig: 'hover-rover', rigLabel: 'Reuses the drivable hover-rover rig, tide-blue tinted', tint: '#38bdf8', scale: 0.92, seatHeight: 1.18,
  },
  {
    id: 'warden-shadow-stag', name: "Warden's Shadow Stag", kind: 'mount',
    description: 'Darkness-spirit violet stag — an identity adjacent to Cipher, not a domain and not a power source.',
    source: { kind: 'boss-rush', bestBossesCleared: 4 },
    cruiseSpeed: 10.8, boostSpeed: 14.8, handling: 8,
    stamina: 110, staminaDrainPerSec: 11, staminaRegenPerSec: 14,
    rig: 'deer', rigLabel: 'Reuses the in-world deer rig, Darkness-spirit violet tint', tint: '#a855f7', scale: 1.42, seatHeight: 1.34,
  },
  {
    id: 'champion-rover', name: 'Champion Rover', kind: 'vehicle',
    description: 'The Sleevebound Champion’s gold-trim rover. Fast, composed, and hard to tire.',
    source: { kind: 'arena', rung: 8 },
    cruiseSpeed: 11.4, boostSpeed: 15.6, handling: 7,
    stamina: 130, staminaDrainPerSec: 10, staminaRegenPerSec: 13,
    rig: 'hover-rover', rigLabel: 'Reuses the drivable hover-rover rig, champion-gold tinted', tint: '#e8c66f', scale: 0.95, seatHeight: 1.22,
  },
  {
    id: 'rush-champion-buggy', name: 'Rush Champion Buggy', kind: 'vehicle',
    description: 'Eight bosses, one run, one very smug buggy. The fastest wheels here; mind the drift.',
    source: { kind: 'boss-rush', clears: 1 },
    cruiseSpeed: 11.8, boostSpeed: 16.2, handling: 6,
    stamina: 140, staminaDrainPerSec: 10, staminaRegenPerSec: 13,
    rig: 'ash-buggy', rigLabel: 'Reuses the drivable ash-buggy rig, rush-rose tinted', tint: '#fb7185', scale: 0.95, seatHeight: 1.22,
  },
  {
    id: 'rebind-circuit-drone', name: 'Rebind Circuit Drone', kind: 'vehicle',
    description: 'A patrol drone refitted as a hover platform. Turns on a circuit node; charge runs short.',
    source: { kind: 'prestige', tier: 1 },
    cruiseSpeed: 10.6, boostSpeed: 15.0, handling: 10,
    stamina: 90, staminaDrainPerSec: 12, staminaRegenPerSec: 15,
    rig: 'patrol-drone', rigLabel: 'Reuses the patrol-drone rig, scaled up as a hover platform', tint: '#67e8f9', scale: 1.7, seatHeight: 1.95,
  },
  {
    id: 'golden-mist-stag', name: 'Golden Mist Stag', kind: 'mount',
    description: 'Menu-mist gold over three loops of the tower. The fastest, longest-winded mount in the sector.',
    source: { kind: 'prestige', tier: 3 },
    cruiseSpeed: 12.2, boostSpeed: 16.8, handling: 9,
    stamina: 150, staminaDrainPerSec: 9, staminaRegenPerSec: 14,
    rig: 'deer', rigLabel: 'Reuses the in-world deer rig, golden-mist tinted', tint: '#fbbf24', scale: 1.45, seatHeight: 1.38,
  },
];

const MOUNT_BY_ID = new Map(MOUNTS.map((m) => [m.id, m]));

export function mountById(id: unknown): MountDef | null {
  return typeof id === 'string' ? MOUNT_BY_ID.get(id) ?? null : null;
}

/** Human-readable unlock requirement, e.g. "Arena Ladder: clear rung 2". */
export function mountUnlockLabel(source: MountUnlockSource): string {
  switch (source.kind) {
    case 'achievement': {
      const a = ACHIEVEMENTS.find((x) => x.id === source.achievementId);
      return a ? `Achievement: ${a.name} — ${a.description}` : 'Achievement';
    }
    case 'arena':
      return `Arena Ladder: clear rung ${source.rung}`;
    case 'boss-rush':
      return source.clears
        ? 'Boss Rush: clear all 8 bosses in one run'
        : `Boss Rush: clear ${source.bestBossesCleared ?? 0} bosses in one run`;
    case 'prestige':
      return `New Game+: reach prestige tier ${source.tier}`;
  }
}

/**
 * Milestone snapshot the unlock derivation reads — the same records the
 * wardrobe/home-base derivations use (seasonal badges unlock no mounts).
 */
export type MountMilestones = WardrobeMilestones;

function clampCount(v: unknown, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(max, Math.max(0, Math.floor(n)));
}

export function isMountUnlockedBy(mount: MountDef, milestones: MountMilestones): boolean {
  const s = mount.source;
  switch (s.kind) {
    case 'achievement':
      return Array.isArray(milestones.achievementIds)
        && milestones.achievementIds.includes(s.achievementId);
    case 'arena':
      return clampCount(milestones.arenaHighestCleared, 8) >= s.rung;
    case 'boss-rush':
      return (s.bestBossesCleared === undefined
        || clampCount(milestones.bossRushBestBossesCleared, 8) >= s.bestBossesCleared)
        && (s.clears === undefined
          || clampCount(milestones.bossRushClears, 100000) >= s.clears);
    case 'prestige':
      return clampCount(milestones.prestigeHighestTier, 10) >= s.tier;
  }
}

/** Ids unlocked by the milestone records alone. */
export function derivedMountIds(milestones: MountMilestones): string[] {
  return MOUNTS.filter((m) => isMountUnlockedBy(m, milestones)).map((m) => m.id);
}

export interface MountState {
  scope: 'local-device';
  version: 1;
  /** Banked unlocks: once earned, never re-locked by a story reset. */
  unlockedIds: string[];
  /** Selected mount id, or null when nothing is selected/unlocked yet. */
  selectedId: string | null;
  /** Successful summons on this device (display record only). */
  summons: number;
}

export const EMPTY_MOUNTS: MountState = {
  scope: 'local-device',
  version: 1,
  unlockedIds: [],
  selectedId: null,
  summons: 0,
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function sanitizeMounts(raw: unknown): MountState {
  const r = isRecord(raw) ? raw : {};
  const unlockedIds = Array.isArray(r.unlockedIds)
    ? [...new Set(r.unlockedIds.filter((id): id is string => mountById(id) !== null))]
    : [];
  const selected = mountById(r.selectedId);
  return {
    scope: 'local-device',
    version: 1,
    unlockedIds: unlockedIds.slice(0, MOUNTS.length),
    // A selected id that is unknown is dropped; a known-but-locked id is
    // kept in the slot but never honoured by effectiveSelectedMount, so a
    // hand-edited save cannot summon a locked mount.
    selectedId: selected ? selected.id : null,
    summons: clampCount(r.summons, 1000000),
  };
}

/** Save-bundle shape check (deep sanitising happens in sanitizeMounts). */
export function isMountSave(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.unlockedIds)
    && (value.selectedId === null || value.selectedId === undefined
      || typeof value.selectedId === 'string');
}

/** Every id the player may select/summon: banked ∪ milestone-derived. */
export function unlockedMountIds(state: MountState, milestones: MountMilestones): string[] {
  const banked = new Set(sanitizeMounts(state).unlockedIds);
  return MOUNTS
    .filter((m) => banked.has(m.id) || isMountUnlockedBy(m, milestones))
    .map((m) => m.id);
}

/**
 * Bank any milestone-derived unlocks into the persisted set, and default
 * the selection to the first unlocked mount when none is selected yet.
 * Pure; returns the newly unlocked defs so the UI can announce them once.
 */
export function mergeMountUnlocks(
  state: MountState,
  milestones: MountMilestones,
): { state: MountState; newlyUnlocked: MountDef[] } {
  const clean = sanitizeMounts(state);
  const banked = new Set(clean.unlockedIds);
  const newlyUnlocked = MOUNTS.filter(
    (m) => !banked.has(m.id) && isMountUnlockedBy(m, milestones),
  );
  const unlockedIds = [...clean.unlockedIds, ...newlyUnlocked.map((m) => m.id)];
  const selectedId = clean.selectedId && unlockedIds.includes(clean.selectedId)
    ? clean.selectedId
    : unlockedIds[0] ?? null;
  if (newlyUnlocked.length === 0 && selectedId === clean.selectedId) {
    // Identity-stable no-op so callers can effect on the state safely.
    return { state, newlyUnlocked };
  }
  return { state: { ...clean, unlockedIds, selectedId }, newlyUnlocked };
}

/**
 * The mount that actually summons: the selected id only when unlocked,
 * otherwise the first unlocked mount, otherwise null (nothing earned yet,
 * or a hand-edited/pre-mounts save).
 */
export function effectiveSelectedMount(
  state: MountState,
  milestones: MountMilestones,
): MountDef | null {
  const clean = sanitizeMounts(state);
  const unlocked = unlockedMountIds(clean, milestones);
  if (clean.selectedId && unlocked.includes(clean.selectedId)) {
    return mountById(clean.selectedId);
  }
  return unlocked.length > 0 ? mountById(unlocked[0]) : null;
}

/** Select one mount. Pure; locked/unknown ids are refused unchanged. */
export function selectMount(
  state: MountState,
  milestones: MountMilestones,
  mountId: string,
): { state: MountState; selected: boolean } {
  const clean = sanitizeMounts(state);
  const candidate = mountById(mountId);
  if (!candidate || !unlockedMountIds(clean, milestones).includes(candidate.id)) {
    return { state: clean, selected: false };
  }
  // Selecting also banks the unlock, so the choice survives a story reset
  // even if the milestone record that derived it is later cleared.
  const unlockedIds = clean.unlockedIds.includes(candidate.id)
    ? clean.unlockedIds
    : [...clean.unlockedIds, candidate.id];
  return {
    state: { ...clean, unlockedIds, selectedId: candidate.id },
    selected: true,
  };
}

/** Record one successful summon (display record; grants nothing). */
export function recordSummon(state: MountState): MountState {
  const clean = sanitizeMounts(state);
  return { ...clean, summons: clampCount(clean.summons + 1, 1000000) };
}

export function mountSummary(state: MountState, milestones: MountMilestones): string {
  const unlocked = unlockedMountIds(state, milestones).length;
  const selected = effectiveSelectedMount(state, milestones);
  return selected
    ? `${unlocked}/${MOUNTS.length} unlocked • ${selected.name} selected`
    : `${unlocked}/${MOUNTS.length} unlocked • reach level 2 for your first mount`;
}

// --- Traversal maths shared by the engine and the catalogue UI. ---

/** Controller turn smoothing for a handling rating (lower = snappier). */
export function turnSmoothingFor(mount: MountDef): number {
  const h = Math.min(10, Math.max(1, mount.handling));
  return 0.36 - (h - 1) * (0.28 / 9);
}

/** Velocity damping lambda for a handling rating (higher = settles fast). */
export function accelDampFor(mount: MountDef): number {
  const h = Math.min(10, Math.max(1, mount.handling));
  return 2.2 + h * 0.55;
}

/** Boost needs a little charge in reserve, like on-foot sprint stamina. */
export const MOUNT_BOOST_MIN_STAMINA = 2;

export function canBoostMount(stamina: number): boolean {
  return Number.isFinite(stamina) && stamina > MOUNT_BOOST_MIN_STAMINA;
}

/**
 * One stamina step. Boosting (Shift held, moving, charge remaining) drains
 * the pool; anything else refills it. Pure and clamped to [0, pool].
 */
export function stepMountStamina(
  current: number,
  mount: MountDef,
  boosting: boolean,
  dt: number,
): number {
  const safeDt = Number.isFinite(dt) ? Math.min(0.25, Math.max(0, dt)) : 0;
  const start = Number.isFinite(current)
    ? Math.min(mount.stamina, Math.max(0, current))
    : mount.stamina;
  const next = boosting && canBoostMount(start)
    ? start - mount.staminaDrainPerSec * safeDt
    : start + mount.staminaRegenPerSec * safeDt;
  return Math.min(mount.stamina, Math.max(0, next));
}

export interface MountStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Migration-safe load: a missing/corrupt/pre-mounts slot is empty, never an error. */
export function loadMounts(storage: MountStorage = localStorage): MountState {
  try {
    const raw = storage.getItem(MOUNTS_KEY);
    return sanitizeMounts(raw === null ? null : JSON.parse(raw));
  } catch {
    return sanitizeMounts(null);
  }
}

/** Returns false when storage is unavailable (quota/private mode) or the
 *  write does not read back — a silent no-op write must never look saved. */
export function saveMounts(state: MountState, storage: MountStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizeMounts(state));
    storage.setItem(MOUNTS_KEY, text);
    return storage.getItem(MOUNTS_KEY) === text;
  } catch {
    return false;
  }
}

export function mountStatesEqual(a: MountState, b: MountState): boolean {
  return JSON.stringify(sanitizeMounts(a)) === JSON.stringify(sanitizeMounts(b));
}

export type MountCommitStatus = 'saved' | 'stale' | 'write-failed';

/**
 * One mounts change (unlock banking, select, summon record) as a
 * transaction, mirroring commitWardrobeChange: a stored slot that no
 * longer matches `base` was changed in another tab/window, so refuse
 * and hand it back to adopt/rebase onto rather than overwriting its
 * banked unlocks, selection or summon count. A failed write hands
 * back `base`, so a mount is never announced unlocked/selected when
 * a reload would silently re-lock/revert it.
 */
export function commitMountChange({ base, next, storage = localStorage }: {
  base: MountState;
  next: MountState;
  storage?: MountStorage;
}): { status: MountCommitStatus; state: MountState } {
  const stored = loadMounts(storage);
  if (!mountStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveMounts(next, storage)) {
    return { status: 'write-failed', state: sanitizeMounts(base) };
  }
  return { status: 'saved', state: sanitizeMounts(next) };
}

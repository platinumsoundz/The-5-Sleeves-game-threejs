// Home Base / housing — display-only base-building shell.
//
// A 6×4 plot grid the player decorates with structures, furnishings and
// decor unlocked from milestones the game already records: achievements,
// Arena Ladder rungs, Boss Rush progress and New Game+ prestige tiers
// (the same derivation the wardrobe uses). Placing something grants zero
// gameplay stats: nothing here touches HP, damage, speed, currency, XP,
// rest bonuses or any paid balance, there is no build cost, no upkeep and
// nothing to buy — it is a plaque you arrange, not a power system. It is
// also a local shell only: no visiting, no sharing, no server.
//
// Unlocks are both derived (recomputed from the milestone records, so a
// milestone earned before this slice existed counts immediately) and
// persisted (the unlocked id set is banked in the home-base slot, so a
// later story reset can never re-lock something already earned).
// Placements persist in the same slot and ride save export/import (see
// saveTransfer.ts); old saves without the slot simply load with an empty
// plot and the starter pieces unlocked.
//
// Base building (claim a house plot, build walls/floors/furniture/
// defences, permissions) lives in baseBuilding.ts and rides inside this
// same save slot as `base`, preserved through every display-plot edit;
// old saves without it load unclaimed.
//
// Canon guards: affinities use only the four elemental domains (Wind,
// Water, Earth, Fire — DOMAIN_LIST in canon.ts) plus 'neutral'. Cipher is
// a distinct ally, never a domain, and no piece here is a domain
// selection. "Dark" appears only as Darkness-spirit identity copy
// (Dark reserved for Kael only) — never as a fifth domain or a power source.
import { DOMAIN_LIST } from './canon';
import { sanitizeBase, type BaseState } from './baseBuilding';
import {
  sanitizeMilestones,
  unlockSourceLabel,
  type CosmeticUnlockSource,
  type WardrobeMilestones,
} from './wardrobe';

export const HOME_BASE_KEY = 'sleeves-threejs.home-base.v1';
export const HOME_BASE_COLS = 6;
export const HOME_BASE_ROWS = 4;

/** Milestone snapshot the unlock derivation reads (shared with wardrobe). */
export type HomeBaseMilestones = WardrobeMilestones;

/** Seasonal badges are deliberately not a home-base source. */
export type HomeBaseUnlockSource = Exclude<CosmeticUnlockSource, { kind: 'seasonal' }>;

export type HomeBaseCategory = 'structure' | 'furnishing' | 'decor';

export const HOME_BASE_CATEGORIES: { id: HomeBaseCategory; label: string }[] = [
  { id: 'structure', label: 'Structures' },
  { id: 'furnishing', label: 'Furnishings' },
  { id: 'decor', label: 'Decor' },
];

/** Four canon domains only, plus neutral. Never 'cipher' or 'dark'. */
export type HomeBaseAffinity = 'wind' | 'water' | 'earth' | 'fire' | 'neutral';

/** Filter chips: the four DOMAIN_LIST domains plus neutral — nothing else. */
export const HOME_BASE_AFFINITIES: { id: HomeBaseAffinity; label: string; color: string }[] = [
  ...DOMAIN_LIST.map((d) => ({ id: d.id as HomeBaseAffinity, label: d.name, color: d.color })),
  { id: 'neutral', label: 'Neutral', color: '#e8c66f' },
];

export interface HomeBaseItemDef {
  id: string;
  category: HomeBaseCategory;
  name: string;
  description: string;
  source: HomeBaseUnlockSource;
  affinity: HomeBaseAffinity;
  /** Footprint in plot cells at rotation 0. */
  width: number;
  height: number;
  glyph: string;
  primary: string;
  secondary: string;
}

const def = (partial: HomeBaseItemDef): HomeBaseItemDef => partial;

export const HOME_BASE_ITEMS: HomeBaseItemDef[] = [
  // --- Starter pieces (available from the start, no cost) ---
  def({
    id: 'settlement-tent', category: 'structure', name: 'Settlement Tent',
    description: 'Canvas, rebind struts and a warm lamp — home in the sector.',
    source: { kind: 'default' }, affinity: 'neutral',
    width: 2, height: 2, glyph: '⌂', primary: '#2e1065', secondary: '#0e7490',
  }),
  def({
    id: 'rebind-lantern', category: 'decor', name: 'Rebind Lantern',
    description: 'Cyan circuit light. It holds, it is not fixed.',
    source: { kind: 'default' }, affinity: 'neutral',
    width: 1, height: 1, glyph: '✦', primary: '#0e7490', secondary: '#67e8f9',
  }),
  def({
    id: 'training-mat', category: 'furnishing', name: 'Dojo Training Mat',
    description: 'Sensei’s forms, practised at dawn. Display-only — no stat bonus.',
    source: { kind: 'default' }, affinity: 'neutral',
    width: 2, height: 1, glyph: '▦', primary: '#14532d', secondary: '#e8c66f',
  }),
  def({
    id: 'supply-crates', category: 'furnishing', name: 'Supply Crates',
    description: 'Salvage sorted and stacked, settlement style.',
    source: { kind: 'default' }, affinity: 'earth',
    width: 1, height: 1, glyph: '▤', primary: '#78350f', secondary: '#f59e0b',
  }),

  // --- Achievement pieces ---
  def({
    id: 'camp-cot', category: 'furnishing', name: 'Operative Cot',
    description: 'First proper rest since the collapse. Purely decorative.',
    source: { kind: 'achievement', achievementId: 'first-steps' }, affinity: 'neutral',
    width: 2, height: 1, glyph: '▬', primary: '#1e3a5f', secondary: '#38bdf8',
  }),
  def({
    id: 'study-desk', category: 'furnishing', name: 'Sleeve Study Desk',
    description: 'Circuit diagrams and a chipped mug, for an adept’s evenings.',
    source: { kind: 'achievement', achievementId: 'sleeve-adept' }, affinity: 'neutral',
    width: 2, height: 1, glyph: '▭', primary: '#3b0764', secondary: '#67e8f9',
  }),
  def({
    id: 'gale-banner-pole', category: 'decor', name: 'Gale Banner Pole',
    description: 'Wind-green banner for the high routes you ran.',
    source: { kind: 'achievement', achievementId: 'wall-runner' }, affinity: 'wind',
    width: 1, height: 1, glyph: '≋', primary: '#052e16', secondary: '#22c55e',
  }),
  def({
    id: 'four-domain-shrine', category: 'structure', name: 'Four Domains Shrine',
    description: 'Four pylons in miniature — Wind, Water, Earth and Fire. There is no fifth.',
    source: { kind: 'achievement', achievementId: 'pylons' }, affinity: 'neutral',
    width: 2, height: 2, glyph: '◆', primary: '#14532d', secondary: '#f59e0b',
  }),
  def({
    id: 'tide-basin', category: 'decor', name: 'Tide Basin',
    description: 'Hydro-basin water, kept still and lantern-lit.',
    source: { kind: 'achievement', achievementId: 'hostiles-down' }, affinity: 'water',
    width: 1, height: 1, glyph: '◎', primary: '#0c2d48', secondary: '#38bdf8',
  }),
  def({
    id: 'ember-brazier', category: 'decor', name: 'Ember Brazier',
    description: 'Forge-ridge coals that never quite go out.',
    source: { kind: 'achievement', achievementId: 'hostiles-25' }, affinity: 'fire',
    width: 1, height: 1, glyph: '♨', primary: '#7c2d12', secondary: '#f97316',
  }),
  def({
    id: 'warden-trophy-plinth', category: 'decor', name: 'Warden Trophy Plinth',
    description: 'A shard of the Tower Warden’s casing, mounted and labelled.',
    source: { kind: 'achievement', achievementId: 'boss' }, affinity: 'neutral',
    width: 1, height: 1, glyph: '▲', primary: '#292524', secondary: '#e8c66f',
  }),
  def({
    id: 'rebind-arch', category: 'structure', name: 'Rebind Arch',
    description: 'A stabilised archway over the plot path — held together, proudly.',
    source: { kind: 'achievement', achievementId: 'stabilised' }, affinity: 'neutral',
    width: 2, height: 1, glyph: '∩', primary: '#1e1b4b', secondary: '#67e8f9',
  }),

  // --- Arena Ladder pieces ---
  def({
    id: 'arena-banner', category: 'decor', name: 'Arena Ladder Banner',
    description: 'Spire rust and circuit trim, two rungs up and climbing.',
    source: { kind: 'arena', rung: 2 }, affinity: 'fire',
    width: 1, height: 1, glyph: '⚑', primary: '#7c2d12', secondary: '#fb923c',
  }),
  def({
    id: 'champion-dais', category: 'structure', name: 'Champion Dais',
    description: 'A raised circuit dais for ladder victories, five rungs deep.',
    source: { kind: 'arena', rung: 5 }, affinity: 'neutral',
    width: 2, height: 2, glyph: '✧', primary: '#312e81', secondary: '#e8c66f',
  }),
  def({
    id: 'champion-trophy', category: 'decor', name: 'Sleevebound Trophy',
    description: 'Top of the Guild Arena Ladder, all eight rungs cleared.',
    source: { kind: 'arena', rung: 8 }, affinity: 'neutral',
    width: 1, height: 1, glyph: '♛', primary: '#78350f', secondary: '#fbbf24',
  }),

  // --- Boss Rush pieces ---
  def({
    id: 'rush-monument', category: 'structure', name: 'Rush Monument',
    description: 'Three bosses deep in one run, carved into settlement stone.',
    source: { kind: 'boss-rush', bestBossesCleared: 3 }, affinity: 'earth',
    width: 1, height: 2, glyph: '♜', primary: '#292524', secondary: '#f59e0b',
  }),
  def({
    id: 'darkness-spirit-lantern', category: 'decor', name: 'Darkness-Spirit Lantern',
    description: 'Violet glass for a Darkness-spirit identity adjacent to Cipher — not a domain, not a power source.',
    source: { kind: 'boss-rush', bestBossesCleared: 6 }, affinity: 'neutral',
    width: 1, height: 1, glyph: '☾', primary: '#3b0764', secondary: '#a855f7',
  }),
  def({
    id: 'eight-boss-obelisk', category: 'structure', name: 'Eight-Boss Obelisk',
    description: 'Eight bosses, one run, no second chances — the full clear, in stone.',
    source: { kind: 'boss-rush', clears: 1 }, affinity: 'neutral',
    width: 1, height: 2, glyph: '♞', primary: '#1e1b4b', secondary: '#fb7185',
  }),

  // --- New Game+ prestige pieces ---
  def({
    id: 'golden-mist-fountain', category: 'structure', name: 'Golden Mist Fountain',
    description: 'The menu’s golden mist, gathered into a quiet fountain.',
    source: { kind: 'prestige', tier: 1 }, affinity: 'water',
    width: 2, height: 2, glyph: '❀', primary: '#0c2d48', secondary: '#e8c66f',
  }),
  def({
    id: 'prestige-garden', category: 'furnishing', name: 'Prestige Garden',
    description: 'Rebind gold planters, loop after loop, still growing.',
    source: { kind: 'prestige', tier: 2 }, affinity: 'earth',
    width: 2, height: 1, glyph: '❧', primary: '#14532d', secondary: '#e8c66f',
  }),
  def({
    id: 'circuit-observatory', category: 'structure', name: 'Circuit Observatory',
    description: 'Three turns around the tower circuit, watching the sector hold.',
    source: { kind: 'prestige', tier: 3 }, affinity: 'neutral',
    width: 2, height: 2, glyph: '✶', primary: '#1e1b4b', secondary: '#7c3aed',
  }),
];

const ITEM_BY_ID = new Map(HOME_BASE_ITEMS.map((item) => [item.id, item]));

export function homeBaseItem(id: unknown): HomeBaseItemDef | null {
  return typeof id === 'string' ? ITEM_BY_ID.get(id) ?? null : null;
}

/** Human-readable unlock requirement, e.g. "Arena Ladder: clear rung 5". */
export function homeBaseUnlockLabel(source: HomeBaseUnlockSource): string {
  return unlockSourceLabel(source);
}

export function isHomeBaseUnlockedBy(
  item: HomeBaseItemDef,
  milestones: HomeBaseMilestones,
): boolean {
  const m = sanitizeMilestones(milestones);
  const s = item.source;
  switch (s.kind) {
    case 'default':
      return true;
    case 'achievement':
      return m.achievementIds.includes(s.achievementId);
    case 'arena':
      return m.arenaHighestCleared >= s.rung;
    case 'boss-rush':
      return (s.bestBossesCleared === undefined || m.bossRushBestBossesCleared >= s.bestBossesCleared)
        && (s.clears === undefined || m.bossRushClears >= s.clears);
    case 'prestige':
      return m.prestigeHighestTier >= s.tier;
  }
}

/** Ids unlocked by the milestone records alone (defaults included). */
export function derivedHomeBaseUnlockedIds(milestones: HomeBaseMilestones): string[] {
  return HOME_BASE_ITEMS.filter((item) => isHomeBaseUnlockedBy(item, milestones)).map((i) => i.id);
}

export type HomeBaseRotation = 0 | 90;

export interface HomeBasePlacement {
  itemId: string;
  /** Top-left plot cell, 0-based. */
  x: number;
  y: number;
  rotation: HomeBaseRotation;
}

export interface HomeBaseState {
  scope: 'local-device';
  version: 1;
  /** Banked unlocks: once earned, never re-locked by a story reset. */
  unlockedIds: string[];
  /** One copy of each piece, placed at most once. */
  placements: HomeBasePlacement[];
  /** Claimed house/base (baseBuilding.ts); absent when unclaimed. */
  base?: BaseState;
}

export const EMPTY_HOME_BASE: HomeBaseState = {
  scope: 'local-device',
  version: 1,
  unlockedIds: derivedHomeBaseUnlockedIds({
    achievementIds: [],
    arenaHighestCleared: 0,
    bossRushBestBossesCleared: 0,
    bossRushClears: 0,
    prestigeHighestTier: 0,
    seasonalBadges: [],
  }),
  placements: [],
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Footprint after rotation (90° swaps width/height). */
export function homeBaseFootprint(
  item: HomeBaseItemDef,
  rotation: HomeBaseRotation,
): { width: number; height: number } {
  return rotation === 90
    ? { width: item.height, height: item.width }
    : { width: item.width, height: item.height };
}

/** Plot cells a placement covers, or null when it falls off the plot. */
export function homeBaseCells(
  placement: HomeBasePlacement,
): { x: number; y: number }[] | null {
  const item = homeBaseItem(placement.itemId);
  if (!item) return null;
  if (!Number.isInteger(placement.x) || !Number.isInteger(placement.y)) return null;
  const { width, height } = homeBaseFootprint(item, placement.rotation);
  if (placement.x < 0 || placement.y < 0
    || placement.x + width > HOME_BASE_COLS
    || placement.y + height > HOME_BASE_ROWS) {
    return null;
  }
  const cells: { x: number; y: number }[] = [];
  for (let dy = 0; dy < height; dy += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      cells.push({ x: placement.x + dx, y: placement.y + dy });
    }
  }
  return cells;
}

function sanitizePlacement(raw: unknown): HomeBasePlacement | null {
  if (!isRecord(raw)) return null;
  const item = homeBaseItem(raw.itemId);
  if (!item) return null;
  if (typeof raw.x !== 'number' || typeof raw.y !== 'number') return null;
  const placement: HomeBasePlacement = {
    itemId: item.id,
    x: Math.floor(raw.x),
    y: Math.floor(raw.y),
    rotation: raw.rotation === 90 ? 90 : 0,
  };
  return homeBaseCells(placement) ? placement : null;
}

/**
 * Migration-safe sanitising: unknown ids, duplicate pieces, off-plot or
 * overlapping placements and forged fields are dropped (first valid
 * placement of a piece wins). A placement only survives when its piece is
 * in the banked unlock set — placing a piece banks it (see
 * placeHomeBaseItem), so a hand-edited slot can never display a locked
 * piece, and defaults are always unlocked whatever an old slot says.
 */
export function sanitizeHomeBase(raw: unknown): HomeBaseState {
  const r = isRecord(raw) ? raw : {};
  const unlockedIds = Array.isArray(r.unlockedIds)
    ? [...new Set(r.unlockedIds.filter((id): id is string => homeBaseItem(id) !== null))]
    : [];
  for (const id of EMPTY_HOME_BASE.unlockedIds) {
    if (!unlockedIds.includes(id)) unlockedIds.push(id);
  }
  const unlocked = new Set(unlockedIds);
  const placements: HomeBasePlacement[] = [];
  const placedIds = new Set<string>();
  const occupied = new Set<string>();
  if (Array.isArray(r.placements)) {
    for (const entry of r.placements) {
      if (placements.length >= HOME_BASE_ITEMS.length) break;
      const placement = sanitizePlacement(entry);
      if (!placement || placedIds.has(placement.itemId) || !unlocked.has(placement.itemId)) continue;
      const cells = homeBaseCells(placement) ?? [];
      if (cells.some((c) => occupied.has(`${c.x},${c.y}`))) continue;
      cells.forEach((c) => occupied.add(`${c.x},${c.y}`));
      placedIds.add(placement.itemId);
      placements.push(placement);
    }
  }
  const state: HomeBaseState = {
    scope: 'local-device',
    version: 1,
    unlockedIds: unlockedIds.slice(0, HOME_BASE_ITEMS.length),
    placements,
  };
  if ('base' in r) {
    const base = sanitizeBase(r.base);
    if (base.claim) state.base = base;
  }
  return state;
}

/** Shape check for the save-bundle allowlist; deep sanitising happens here.
 *  Rejects absurd forged payloads (oversized lists) outright. */
export function isHomeBaseSave(value: unknown): boolean {
  if (!isRecord(value) || !Array.isArray(value.unlockedIds) || !Array.isArray(value.placements)) {
    return false;
  }
  if (value.unlockedIds.length > HOME_BASE_ITEMS.length
    || value.placements.length > HOME_BASE_ITEMS.length) {
    return false;
  }
  if (!value.unlockedIds.every((id) => typeof id === 'string' && id.length <= 64)) return false;
  if ('base' in value && value.base !== undefined) {
    if (!isRecord(value.base)) return false;
    const pieces = value.base.pieces;
    const members = value.base.members;
    if (pieces !== undefined && (!Array.isArray(pieces) || pieces.length > 120)) return false;
    if (members !== undefined
      && (!isRecord(members) || Object.keys(members).length > 12)) return false;
  }
  return value.placements.every((p) => isRecord(p)
    && typeof p.itemId === 'string' && p.itemId.length <= 64
    && typeof p.x === 'number' && Number.isFinite(p.x)
    && typeof p.y === 'number' && Number.isFinite(p.y)
    && (p.rotation === undefined || p.rotation === 0 || p.rotation === 90));
}

/** Every id the player may place: banked unlocks ∪ milestone-derived. */
export function unlockedHomeBaseIds(
  state: HomeBaseState,
  milestones: HomeBaseMilestones,
): string[] {
  const banked = new Set(sanitizeHomeBase(state).unlockedIds);
  return HOME_BASE_ITEMS
    .filter((item) => banked.has(item.id) || isHomeBaseUnlockedBy(item, milestones))
    .map((item) => item.id);
}

/**
 * Bank any milestone-derived unlocks into the persisted set. Pure; returns
 * the newly unlocked defs so the UI can announce them exactly once.
 */
export function mergeHomeBaseUnlocks(
  state: HomeBaseState,
  milestones: HomeBaseMilestones,
): { state: HomeBaseState; newlyUnlocked: HomeBaseItemDef[] } {
  const clean = sanitizeHomeBase(state);
  const banked = new Set(clean.unlockedIds);
  const newlyUnlocked = HOME_BASE_ITEMS.filter(
    (item) => !banked.has(item.id) && isHomeBaseUnlockedBy(item, milestones),
  );
  if (newlyUnlocked.length === 0) return { state: clean, newlyUnlocked };
  return {
    state: {
      ...clean,
      unlockedIds: [...clean.unlockedIds, ...newlyUnlocked.map((item) => item.id)],
    },
    newlyUnlocked,
  };
}

export interface HomeBaseResult {
  state: HomeBaseState;
  /** Human-readable refusal, or null when the change was applied. */
  error: string | null;
}

function placementConflict(
  state: HomeBaseState,
  candidate: HomeBasePlacement,
): string | null {
  const item = homeBaseItem(candidate.itemId);
  if (!item) return 'That piece is not in the home-base catalogue.';
  const cells = homeBaseCells(candidate);
  if (!cells) {
    const { width, height } = homeBaseFootprint(item, candidate.rotation);
    return `${item.name} needs a ${width}×${height} space inside the ${HOME_BASE_COLS}×${HOME_BASE_ROWS} plot.`;
  }
  const wanted = new Set(cells.map((c) => `${c.x},${c.y}`));
  for (const existing of state.placements) {
    if (existing.itemId === candidate.itemId) continue; // moving itself
    const clash = (homeBaseCells(existing) ?? []).some((c) => wanted.has(`${c.x},${c.y}`));
    if (clash) {
      const other = homeBaseItem(existing.itemId);
      return `That space overlaps ${other ? other.name : 'another piece'} — pick a clear space or move it first.`;
    }
  }
  return null;
}

/** Would this piece fit here? Pure check for UI hints; placing re-validates. */
export function canPlaceHomeBaseItem(
  state: HomeBaseState,
  milestones: HomeBaseMilestones,
  itemId: string,
  x: number,
  y: number,
  rotation: HomeBaseRotation = 0,
): { ok: boolean; error: string | null } {
  const clean = sanitizeHomeBase(state);
  const item = homeBaseItem(itemId);
  if (!item) return { ok: false, error: 'That piece is not in the home-base catalogue.' };
  if (!unlockedHomeBaseIds(clean, milestones).includes(item.id)) {
    return { ok: false, error: `${item.name} is locked — ${homeBaseUnlockLabel(item.source)}.` };
  }
  const error = placementConflict(clean, { itemId: item.id, x, y, rotation });
  return { ok: error === null, error };
}

/**
 * Place (or move) one unlocked piece. Pure and display-only: no cost is
 * deducted and nothing is granted. Placing banks the unlock so the
 * placement survives sanitising and story resets. Locked, unknown,
 * off-plot or overlapping placements are refused unchanged.
 */
export function placeHomeBaseItem(
  state: HomeBaseState,
  milestones: HomeBaseMilestones,
  itemId: string,
  x: number,
  y: number,
  rotation: HomeBaseRotation = 0,
): HomeBaseResult {
  const clean = sanitizeHomeBase(state);
  const check = canPlaceHomeBaseItem(clean, milestones, itemId, x, y, rotation);
  if (!check.ok) return { state: clean, error: check.error };
  const item = homeBaseItem(itemId) as HomeBaseItemDef;
  const placement: HomeBasePlacement = { itemId: item.id, x, y, rotation };
  return {
    error: null,
    state: {
      ...clean,
      unlockedIds: clean.unlockedIds.includes(item.id)
        ? clean.unlockedIds
        : [...clean.unlockedIds, item.id],
      placements: [
        ...clean.placements.filter((p) => p.itemId !== item.id),
        placement,
      ],
    },
  };
}

/** Rotate a placed piece in place; refused when the new footprint clashes. */
export function rotateHomeBaseItem(state: HomeBaseState, itemId: string): HomeBaseResult {
  const clean = sanitizeHomeBase(state);
  const existing = clean.placements.find((p) => p.itemId === itemId);
  const item = homeBaseItem(itemId);
  if (!existing || !item) return { state: clean, error: 'That piece is not placed on the plot.' };
  if (item.width === item.height) {
    return { state: clean, error: `${item.name} is square — rotating it changes nothing.` };
  }
  const rotated: HomeBasePlacement = {
    ...existing,
    rotation: existing.rotation === 90 ? 0 : 90,
  };
  const error = placementConflict(clean, rotated);
  if (error) return { state: clean, error };
  return {
    error: null,
    state: {
      ...clean,
      placements: clean.placements.map((p) => (p.itemId === itemId ? rotated : p)),
    },
  };
}

/** Return a placed piece to the catalogue. The unlock stays banked. */
export function removeHomeBaseItem(state: HomeBaseState, itemId: string): HomeBaseResult {
  const clean = sanitizeHomeBase(state);
  if (!clean.placements.some((p) => p.itemId === itemId)) {
    return { state: clean, error: 'That piece is not placed on the plot.' };
  }
  return {
    error: null,
    state: { ...clean, placements: clean.placements.filter((p) => p.itemId !== itemId) },
  };
}

/** Clear the whole plot. Unlocks stay banked; nothing is lost. */
export function clearHomeBase(state: HomeBaseState): HomeBaseState {
  return { ...sanitizeHomeBase(state), placements: [] };
}

export interface HomeBasePlacedView {
  item: HomeBaseItemDef;
  placement: HomeBasePlacement;
  cells: { x: number; y: number }[];
}

/** Placements that actually render (sanitised, so always unlocked). */
export function placedHomeBaseView(state: HomeBaseState): HomeBasePlacedView[] {
  return sanitizeHomeBase(state).placements.flatMap((placement) => {
    const item = homeBaseItem(placement.itemId);
    const cells = homeBaseCells(placement);
    return item && cells ? [{ item, placement, cells }] : [];
  });
}

/** "x,y" -> placed view covering that cell, for grid rendering. */
export function homeBaseOccupancy(state: HomeBaseState): Map<string, HomeBasePlacedView> {
  const map = new Map<string, HomeBasePlacedView>();
  for (const view of placedHomeBaseView(state)) {
    for (const cell of view.cells) map.set(`${cell.x},${cell.y}`, view);
  }
  return map;
}

export function homeBaseSummary(state: HomeBaseState, milestones: HomeBaseMilestones): string {
  const clean = sanitizeHomeBase(state);
  const unlocked = unlockedHomeBaseIds(clean, milestones).length;
  const placed = clean.placements.length;
  return `${placed} placed · ${unlocked}/${HOME_BASE_ITEMS.length} unlocked`;
}

export interface HomeBaseStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Migration-safe load: a missing/corrupt/pre-home-base slot is an empty
 *  plot with the starter pieces, never an error. */
export function loadHomeBase(storage: HomeBaseStorage = localStorage): HomeBaseState {
  try {
    const raw = storage.getItem(HOME_BASE_KEY);
    return sanitizeHomeBase(raw === null ? null : JSON.parse(raw));
  } catch {
    return sanitizeHomeBase(null);
  }
}

/** Returns false when storage is unavailable (quota/private mode) or the
 *  write does not read back — a silent no-op write must never look saved. */
export function saveHomeBase(state: HomeBaseState, storage: HomeBaseStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizeHomeBase(state));
    storage.setItem(HOME_BASE_KEY, text);
    return storage.getItem(HOME_BASE_KEY) === text;
  } catch {
    return false;
  }
}

export function homeBaseStatesEqual(a: HomeBaseState, b: HomeBaseState): boolean {
  return JSON.stringify(sanitizeHomeBase(a)) === JSON.stringify(sanitizeHomeBase(b));
}

export type HomeBaseCommitStatus = 'saved' | 'stale' | 'write-failed' | 'charge-failed';

/**
 * One home-base change as a transaction. This slot carries both the
 * display plot and the Shard-paid base building, so it is
 * currency-bearing: the caller computes `next` from `base`; if the
 * stored slot no longer matches `base`, another tab/window changed
 * it, so refuse (charging nothing) and hand back the stored state
 * instead of overwriting its placements/claim/pieces. Otherwise
 * charge first, then save; a failed save refunds the charge, so a
 * claim/build/upgrade can never eat Shards for a piece that vanishes
 * on reload, and a demolish refund can never resurrect the piece to
 * be demolished again. `state` is what the host adopts in every
 * outcome.
 */
export function commitHomeBaseChange({ base, next, storage = localStorage, charge, refund }: {
  base: HomeBaseState;
  next: HomeBaseState;
  storage?: HomeBaseStorage;
  charge?: () => boolean;
  refund?: () => boolean;
}): { status: HomeBaseCommitStatus; state: HomeBaseState } {
  const stored = loadHomeBase(storage);
  if (!homeBaseStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (charge && !charge()) return { status: 'charge-failed', state: sanitizeHomeBase(base) };
  if (!saveHomeBase(next, storage)) {
    refund?.();
    return { status: 'write-failed', state: sanitizeHomeBase(base) };
  }
  return { status: 'saved', state: sanitizeHomeBase(next) };
}

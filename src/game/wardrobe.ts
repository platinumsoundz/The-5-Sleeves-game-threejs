// Wardrobe cosmetics + emotes: display-only self-expression.
//
// Cosmetics (outfit / palette / aura / title / banner) unlock from real
// milestones the game already records — achievements, Arena Ladder rungs,
// Boss Rush progress, New Game+ prestige tiers and seasonal festival
// badges. They grant zero gameplay stats: nothing here touches HP, damage,
// speed, currency, XP or any paid balance, and equipping one only changes
// colours, a trim/aura ring and the title/banner plaque.
//
// Unlocks are both derived (recomputed from the milestone records, so a
// milestone earned before this slice existed counts immediately) and
// persisted (the unlocked id set is banked in the wardrobe slot, so a
// later story reset can never re-lock something already earned). The
// equipped selection persists in the same slot and rides save
// export/import (see saveTransfer.ts); old saves without the slot simply
// load with the default look.
//
// Canon guards: the four elemental domains are Wind, Water, Earth and
// Fire. Cipher is a distinct ally, never a domain, and no cosmetic is a
// domain selection. "Dark" appears only as Darkness-spirit identity copy
// (Dark reserved for Kael only) — never as a fifth domain or a power source.
import { ACHIEVEMENTS } from './presentation';
import { SEASONAL_EVENTS } from './seasonal';

export const WARDROBE_KEY = 'sleeves-threejs.wardrobe.v1';

export type CosmeticCategory = 'outfit' | 'palette' | 'aura' | 'title' | 'banner';

export const COSMETIC_CATEGORIES: { id: CosmeticCategory; label: string }[] = [
  { id: 'outfit', label: 'Outfit' },
  { id: 'palette', label: 'Palette' },
  { id: 'aura', label: 'Aura' },
  { id: 'title', label: 'Title' },
  { id: 'banner', label: 'Banner' },
];

export type CosmeticUnlockSource =
  | { kind: 'default' }
  | { kind: 'achievement'; achievementId: string }
  | { kind: 'arena'; rung: number }
  | { kind: 'boss-rush'; bestBossesCleared?: number; clears?: number }
  | { kind: 'prestige'; tier: number }
  | { kind: 'seasonal'; badge: string };

export interface CosmeticDef {
  id: string;
  category: CosmeticCategory;
  name: string;
  description: string;
  source: CosmeticUnlockSource;
  /** Outfit colour / palette primary / aura colour / banner start. */
  primary: string;
  /** Palette secondary / banner end. */
  secondary: string;
  /** Banner/title glyph shown on the plaque. */
  glyph: string;
  /** Aura only: null means no aura ring is drawn. */
  auraColor: string | null;
  /** Title only: the displayed title text. */
  titleText: string;
}

const def = (
  partial: Omit<CosmeticDef, 'secondary' | 'glyph' | 'auraColor' | 'titleText'> &
    Partial<Pick<CosmeticDef, 'secondary' | 'glyph' | 'auraColor' | 'titleText'>>,
): CosmeticDef => ({
  secondary: partial.primary,
  glyph: '◆',
  auraColor: null,
  titleText: '',
  ...partial,
});

export const COSMETICS: CosmeticDef[] = [
  // --- Outfits (jacket colour on the rig; trim comes from the palette) ---
  def({
    id: 'outfit-settlement', category: 'outfit', name: 'Canon / Studio Look',
    description: 'Ajaye’s charcoal layers, or your Character Studio colours — unchanged.',
    source: { kind: 'default' }, primary: '#27272a',
  }),
  def({
    id: 'outfit-gale', category: 'outfit', name: 'Gale Runner Jacket',
    description: 'Wind-green weave for the high routes.',
    source: { kind: 'achievement', achievementId: 'wall-runner' }, primary: '#14532d',
  }),
  def({
    id: 'outfit-circuit', category: 'outfit', name: 'Circuit Adept Coat',
    description: 'Arena-issue coat in spire rust and circuit trim.',
    source: { kind: 'arena', rung: 3 }, primary: '#7c2d12',
  }),
  def({
    id: 'outfit-warden-shadow', category: 'outfit', name: "Warden's Shadow Weave",
    description: 'Darkness-spirit violet weave — an identity adjacent to Cipher, not a domain and not a power source.',
    source: { kind: 'boss-rush', bestBossesCleared: 6 }, primary: '#3b0764',
  }),

  // --- Palettes (trim ring + plaque accents; never the Sleeve colour,
  //     which stays the active domain's) ---
  def({
    id: 'palette-circuit', category: 'palette', name: 'No Trim',
    description: 'Clean collar, no palette trim. Earned palettes add the trim ring and sash.',
    source: { kind: 'default' }, primary: '#67e8f9', secondary: '#e8c66f',
  }),
  def({
    id: 'palette-four-domains', category: 'palette', name: 'Four Domains',
    description: 'Wind green into Earth amber, for all four pylons aligned.',
    source: { kind: 'achievement', achievementId: 'pylons' }, primary: '#22c55e', secondary: '#f59e0b',
  }),
  def({
    id: 'palette-ember', category: 'palette', name: 'Ember Festival',
    description: 'Brazier orange and lantern gold from the autumn festival.',
    source: { kind: 'seasonal', badge: 'Ember Warden' }, primary: '#f97316', secondary: '#fbbf24',
  }),
  def({
    id: 'palette-prestige', category: 'palette', name: 'Prestige Gold',
    description: 'Rebind gold over Darkness-spirit violet, loop after loop.',
    source: { kind: 'prestige', tier: 2 }, primary: '#e8c66f', secondary: '#a855f7',
  }),

  // --- Auras (a ring at the feet; purely decorative) ---
  def({
    id: 'aura-none', category: 'aura', name: 'No Aura',
    description: 'Clean silhouette, no ring.',
    source: { kind: 'default' }, primary: '#67e8f9', auraColor: null,
  }),
  def({
    id: 'aura-circuit', category: 'aura', name: 'Circuit Ring',
    description: 'A cyan circuit ring that hums at your feet.',
    source: { kind: 'achievement', achievementId: 'sleeve-adept' }, primary: '#67e8f9', auraColor: '#67e8f9',
  }),
  def({
    id: 'aura-golden-mist', category: 'aura', name: 'Golden Mist',
    description: 'The golden mist from the menu, gathered around your boots.',
    source: { kind: 'prestige', tier: 1 }, primary: '#e8c66f', auraColor: '#e8c66f',
  }),
  def({
    id: 'aura-tide', category: 'aura', name: 'Tide Lanterns',
    description: 'Hydro-basin blue, like the summer tide-line lanterns.',
    source: { kind: 'seasonal', badge: 'Tide Keeper' }, primary: '#38bdf8', auraColor: '#38bdf8',
  }),

  // --- Titles (plaque text only) ---
  def({
    id: 'title-operative', category: 'title', name: 'Settlement Operative',
    description: 'The standard settlement designation.',
    source: { kind: 'default' }, primary: '#67e8f9', titleText: 'Settlement Operative',
  }),
  def({
    id: 'title-warden', category: 'title', name: 'Warden Down',
    description: 'For the operative who brought the Tower Warden down.',
    source: { kind: 'achievement', achievementId: 'boss' }, primary: '#e8c66f', titleText: 'Warden Down',
  }),
  def({
    id: 'title-champion', category: 'title', name: 'Sleevebound Champion',
    description: 'Top of the Guild Arena Ladder, all eight rungs cleared.',
    source: { kind: 'arena', rung: 8 }, primary: '#f59e0b', titleText: 'Sleevebound Champion',
  }),
  def({
    id: 'title-rush-champion', category: 'title', name: 'Sleevebound Rush Champion',
    description: 'Eight bosses, one run, no second chances.',
    source: { kind: 'boss-rush', clears: 1 }, primary: '#fb7185', titleText: 'Sleevebound Rush Champion',
  }),

  // --- Banners (plaque gradient + glyph only) ---
  def({
    id: 'banner-rebind', category: 'banner', name: 'Rebind Circuit',
    description: 'Deep purple glass and cyan circuit — it holds, it is not fixed.',
    source: { kind: 'default' }, primary: '#2e1065', secondary: '#0e7490', glyph: '◆',
  }),
  def({
    id: 'banner-gale', category: 'banner', name: 'Gale Festival Banner',
    description: 'Circuit kites over spring green.',
    source: { kind: 'seasonal', badge: 'Gale Runner' }, primary: '#052e16', secondary: '#16a34a', glyph: '≋',
  }),
  def({
    id: 'banner-stone', category: 'banner', name: 'Stone Festival Banner',
    description: 'Winter stone-lanterns ringing the settlement.',
    source: { kind: 'seasonal', badge: 'Stone Holder' }, primary: '#292524', secondary: '#b45309', glyph: '◆',
  }),
  def({
    id: 'banner-circuit-adept', category: 'banner', name: 'Circuit Adept Banner',
    description: 'Three turns around the tower circuit, and counting.',
    source: { kind: 'prestige', tier: 3 }, primary: '#1e1b4b', secondary: '#7c3aed', glyph: '✦',
  }),
];

export const DEFAULT_EQUIPPED: Record<CosmeticCategory, string> = {
  outfit: 'outfit-settlement',
  palette: 'palette-circuit',
  aura: 'aura-none',
  title: 'title-operative',
  banner: 'banner-rebind',
};

const COSMETIC_BY_ID = new Map(COSMETICS.map((c) => [c.id, c]));
const KNOWN_ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map((a) => a.id));
const KNOWN_BADGES = new Set(SEASONAL_EVENTS.map((e) => e.badge));

export function cosmeticById(id: unknown): CosmeticDef | null {
  return typeof id === 'string' ? COSMETIC_BY_ID.get(id) ?? null : null;
}

/** Human-readable unlock requirement, e.g. "Arena Ladder: clear rung 3". */
export function unlockSourceLabel(source: CosmeticUnlockSource): string {
  switch (source.kind) {
    case 'default':
      return 'Available from the start';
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
    case 'seasonal':
      return `Seasonal festival: earn the ${source.badge} badge`;
  }
}

/** Milestone snapshot the unlock derivation reads. All fields optional in
 *  practice: missing/corrupt values count as "not earned yet". */
export interface WardrobeMilestones {
  /** Carried (NG+) + currently derived achievement ids. */
  achievementIds: readonly string[];
  arenaHighestCleared: number;
  bossRushBestBossesCleared: number;
  bossRushClears: number;
  /** Highest prestige tier ever reached (not just the current run). */
  prestigeHighestTier: number;
  seasonalBadges: readonly string[];
}

export const EMPTY_MILESTONES: WardrobeMilestones = {
  achievementIds: [],
  arenaHighestCleared: 0,
  bossRushBestBossesCleared: 0,
  bossRushClears: 0,
  prestigeHighestTier: 0,
  seasonalBadges: [],
};

function clampCount(v: unknown, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(max, Math.max(0, Math.floor(n)));
}

export function sanitizeMilestones(raw: Partial<WardrobeMilestones> | null | undefined): WardrobeMilestones {
  const r = raw ?? EMPTY_MILESTONES;
  return {
    achievementIds: Array.isArray(r.achievementIds)
      ? [...new Set(r.achievementIds.filter((id) => KNOWN_ACHIEVEMENT_IDS.has(id)))]
      : [],
    arenaHighestCleared: clampCount(r.arenaHighestCleared, 8),
    bossRushBestBossesCleared: clampCount(r.bossRushBestBossesCleared, 8),
    bossRushClears: clampCount(r.bossRushClears, 100000),
    prestigeHighestTier: clampCount(r.prestigeHighestTier, 10),
    seasonalBadges: Array.isArray(r.seasonalBadges)
      ? [...new Set(r.seasonalBadges.filter((b) => KNOWN_BADGES.has(b)))]
      : [],
  };
}

export function isCosmeticUnlockedBy(cosmetic: CosmeticDef, milestones: WardrobeMilestones): boolean {
  const m = sanitizeMilestones(milestones);
  const s = cosmetic.source;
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
    case 'seasonal':
      return m.seasonalBadges.includes(s.badge);
  }
}

/** Ids unlocked by the milestone records alone (defaults included). */
export function derivedUnlockedIds(milestones: WardrobeMilestones): string[] {
  return COSMETICS.filter((c) => isCosmeticUnlockedBy(c, milestones)).map((c) => c.id);
}

export interface WardrobeState {
  scope: 'local-device';
  version: 1;
  /** Banked unlocks: once earned, never re-locked by a story reset. */
  unlockedIds: string[];
  equipped: Record<CosmeticCategory, string>;
}

export const EMPTY_WARDROBE: WardrobeState = {
  scope: 'local-device',
  version: 1,
  unlockedIds: derivedUnlockedIds(EMPTY_MILESTONES),
  equipped: { ...DEFAULT_EQUIPPED },
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function sanitizeWardrobe(raw: unknown): WardrobeState {
  const r = isRecord(raw) ? raw : {};
  const unlockedIds = Array.isArray(r.unlockedIds)
    ? [...new Set(r.unlockedIds.filter((id): id is string => cosmeticById(id) !== null))]
    : [];
  // Defaults are always unlocked, whatever an old/corrupt slot says.
  for (const id of derivedUnlockedIds(EMPTY_MILESTONES)) {
    if (!unlockedIds.includes(id)) unlockedIds.push(id);
  }
  const rawEquipped = isRecord(r.equipped) ? r.equipped : {};
  const equipped = { ...DEFAULT_EQUIPPED };
  for (const { id: category } of COSMETIC_CATEGORIES) {
    const candidate = cosmeticById(rawEquipped[category]);
    if (candidate && candidate.category === category) equipped[category] = candidate.id;
  }
  return {
    scope: 'local-device',
    version: 1,
    unlockedIds: unlockedIds.slice(0, COSMETICS.length),
    equipped,
  };
}

/** Every id the player may equip: banked unlocks ∪ milestone-derived. */
export function unlockedCosmeticIds(state: WardrobeState, milestones: WardrobeMilestones): string[] {
  const banked = new Set(sanitizeWardrobe(state).unlockedIds);
  return COSMETICS
    .filter((c) => banked.has(c.id) || isCosmeticUnlockedBy(c, milestones))
    .map((c) => c.id);
}

/**
 * Bank any milestone-derived unlocks into the persisted set. Pure; returns
 * the newly unlocked defs so the UI can announce them exactly once.
 */
export function mergeWardrobeUnlocks(
  state: WardrobeState,
  milestones: WardrobeMilestones,
): { state: WardrobeState; newlyUnlocked: CosmeticDef[] } {
  const clean = sanitizeWardrobe(state);
  const banked = new Set(clean.unlockedIds);
  const newlyUnlocked = COSMETICS.filter(
    (c) => !banked.has(c.id) && isCosmeticUnlockedBy(c, milestones),
  );
  if (newlyUnlocked.length === 0) return { state: clean, newlyUnlocked };
  return {
    state: {
      ...clean,
      unlockedIds: [...clean.unlockedIds, ...newlyUnlocked.map((c) => c.id)],
    },
    newlyUnlocked,
  };
}

/**
 * The look that actually renders: an equipped id that is unknown, in the
 * wrong category, or not unlocked falls back to that category's default,
 * so a hand-edited or pre-wardrobe save can never show a locked cosmetic.
 */
export function effectiveEquipped(
  state: WardrobeState,
  milestones: WardrobeMilestones,
): Record<CosmeticCategory, CosmeticDef> {
  const clean = sanitizeWardrobe(state);
  const unlocked = new Set(unlockedCosmeticIds(clean, milestones));
  const out = {} as Record<CosmeticCategory, CosmeticDef>;
  for (const { id: category } of COSMETIC_CATEGORIES) {
    const chosen = cosmeticById(clean.equipped[category]);
    out[category] = chosen && chosen.category === category && unlocked.has(chosen.id)
      ? chosen
      : COSMETIC_BY_ID.get(DEFAULT_EQUIPPED[category]) as CosmeticDef;
  }
  return out;
}

/** Equip one cosmetic. Pure; locked/unknown/wrong-category ids are refused
 *  (state returned sanitised and unchanged). */
export function equipCosmetic(
  state: WardrobeState,
  milestones: WardrobeMilestones,
  category: CosmeticCategory,
  cosmeticId: string,
): { state: WardrobeState; equipped: boolean } {
  const clean = sanitizeWardrobe(state);
  const candidate = cosmeticById(cosmeticId);
  if (!candidate || candidate.category !== category) return { state: clean, equipped: false };
  if (!unlockedCosmeticIds(clean, milestones).includes(candidate.id)) {
    return { state: clean, equipped: false };
  }
  return {
    state: { ...clean, equipped: { ...clean.equipped, [category]: candidate.id } },
    equipped: true,
  };
}

/** Everything the 3D rig + plaque need to render the equipped look. */
export interface WardrobeVisual {
  /** Null = keep the rig's canon/Character Studio outfit colour. */
  outfitColor: string | null;
  /** Null = no palette trim (the default palette). */
  palettePrimary: string | null;
  paletteSecondary: string | null;
  auraColor: string | null;
  titleText: string;
  bannerName: string;
  bannerFrom: string;
  bannerTo: string;
  bannerGlyph: string;
}

export function wardrobeVisual(
  state: WardrobeState,
  milestones: WardrobeMilestones,
): WardrobeVisual {
  const eq = effectiveEquipped(state, milestones);
  return {
    // Defaults never override the existing canon/studio look; only an
    // earned, equipped cosmetic recolours the rig.
    outfitColor: eq.outfit.source.kind === 'default' ? null : eq.outfit.primary,
    palettePrimary: eq.palette.source.kind === 'default' ? null : eq.palette.primary,
    paletteSecondary: eq.palette.source.kind === 'default' ? null : eq.palette.secondary,
    auraColor: eq.aura.auraColor,
    titleText: eq.title.titleText || eq.title.name,
    bannerName: eq.banner.name,
    bannerFrom: eq.banner.primary,
    bannerTo: eq.banner.secondary,
    bannerGlyph: eq.banner.glyph,
  };
}

export function wardrobeSummary(state: WardrobeState, milestones: WardrobeMilestones): string {
  const unlocked = unlockedCosmeticIds(state, milestones).length;
  const visual = wardrobeVisual(state, milestones);
  return `${unlocked}/${COSMETICS.length} unlocked • ${visual.titleText}`;
}

export interface WardrobeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Migration-safe load: a missing/corrupt/pre-wardrobe slot is the
 *  default look, never an error. */
export function loadWardrobe(storage: WardrobeStorage = localStorage): WardrobeState {
  try {
    const raw = storage.getItem(WARDROBE_KEY);
    return sanitizeWardrobe(raw === null ? null : JSON.parse(raw));
  } catch {
    return sanitizeWardrobe(null);
  }
}

/** Returns false when storage is unavailable (quota/private mode) or the
 *  write does not read back — a silent no-op write must never look saved. */
export function saveWardrobe(state: WardrobeState, storage: WardrobeStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(sanitizeWardrobe(state));
    storage.setItem(WARDROBE_KEY, text);
    return storage.getItem(WARDROBE_KEY) === text;
  } catch {
    return false;
  }
}

export function wardrobeStatesEqual(a: WardrobeState, b: WardrobeState): boolean {
  return JSON.stringify(sanitizeWardrobe(a)) === JSON.stringify(sanitizeWardrobe(b));
}

export type WardrobeCommitStatus = 'saved' | 'stale' | 'write-failed';

/**
 * One wardrobe change (unlock banking or equip) as a transaction. The
 * caller computes `next` from `base`; if the stored slot no longer
 * matches `base`, another tab/window changed it, so refuse and hand
 * back the stored state to adopt/rebase onto instead of overwriting
 * its banked unlocks or equipped look. A failed write hands back
 * `base`, so an unlock/equip is never announced as banked when a
 * reload (or story reset) would silently re-lock/revert it.
 * `state` is what the host should adopt in every outcome.
 */
export function commitWardrobeChange({ base, next, storage = localStorage }: {
  base: WardrobeState;
  next: WardrobeState;
  storage?: WardrobeStorage;
}): { status: WardrobeCommitStatus; state: WardrobeState } {
  const stored = loadWardrobe(storage);
  if (!wardrobeStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveWardrobe(next, storage)) {
    return { status: 'write-failed', state: sanitizeWardrobe(base) };
  }
  return { status: 'saved', state: sanitizeWardrobe(next) };
}

// --- Emotes: display-only gestures with a shared cooldown. ---
// An emote never moves the player, deals damage, or changes any stat; it
// poses the rig (where one is on screen) and shows a glyph bubble. Under
// reduced motion the pose is held static and the bubble does not animate.

export type EmotePose = 'wave' | 'bow' | 'salute' | 'cheer' | 'meditate' | 'point' | 'laugh' | 'dance';

export interface EmoteDef {
  id: string;
  name: string;
  glyph: string;
  description: string;
  pose: EmotePose;
  durationMs: number;
}

export const EMOTES: EmoteDef[] = [
  { id: 'wave', name: 'Wave', glyph: '∿', description: 'A friendly settlement wave.', pose: 'wave', durationMs: 2000 },
  { id: 'bow', name: 'Bow', glyph: '⌒', description: 'Sensei’s dojo bow.', pose: 'bow', durationMs: 2200 },
  { id: 'salute', name: 'Salute', glyph: '▲', description: 'Rebind guard salute.', pose: 'salute', durationMs: 2000 },
  { id: 'cheer', name: 'Cheer', glyph: '✦', description: 'Both arms up — the sector holds!', pose: 'cheer', durationMs: 2200 },
  { id: 'meditate', name: 'Meditate', glyph: '◎', description: 'Stillness between the towers.', pose: 'meditate', durationMs: 2600 },
  { id: 'point', name: 'Point', glyph: '➤', description: 'That way — tower sector.', pose: 'point', durationMs: 1800 },
  { id: 'laugh', name: 'Laugh', glyph: '☺', description: 'Even post-collapse, some things are funny.', pose: 'laugh', durationMs: 2000 },
  { id: 'dance', name: 'Circuit Dance', glyph: '♪', description: 'A little Sakura Haze shuffle.', pose: 'dance', durationMs: 2600 },
];

/** Shared anti-spam cooldown between any two emotes. */
export const EMOTE_COOLDOWN_MS = 2500;

export function emoteById(id: unknown): EmoteDef | null {
  return typeof id === 'string' ? EMOTES.find((e) => e.id === id) ?? null : null;
}

export interface EmoteState {
  activeId: string | null;
  startedAtMs: number;
  endsAtMs: number;
  cooldownUntilMs: number;
  /** True when triggered under reduced motion: static pose, no animation. */
  reducedMotion: boolean;
}

export const EMPTY_EMOTE_STATE: EmoteState = {
  activeId: null,
  startedAtMs: 0,
  endsAtMs: 0,
  cooldownUntilMs: 0,
  reducedMotion: false,
};

export type EmoteTriggerResult =
  | { accepted: true; state: EmoteState; emote: EmoteDef }
  | { accepted: false; state: EmoteState; reason: 'unknown-emote' | 'cooldown'; cooldownRemainingMs: number };

/** Pure emote trigger: unknown ids and cooldown spam are refused without
 *  touching the current state. */
export function tryTriggerEmote(
  prev: EmoteState,
  emoteId: string,
  nowMs: number,
  reducedMotion: boolean,
): EmoteTriggerResult {
  const emote = emoteById(emoteId);
  if (!emote) {
    return { accepted: false, state: prev, reason: 'unknown-emote', cooldownRemainingMs: 0 };
  }
  const now = Number.isFinite(nowMs) ? nowMs : 0;
  if (now < prev.cooldownUntilMs) {
    return {
      accepted: false,
      state: prev,
      reason: 'cooldown',
      cooldownRemainingMs: Math.ceil(prev.cooldownUntilMs - now),
    };
  }
  return {
    accepted: true,
    emote,
    state: {
      activeId: emote.id,
      startedAtMs: now,
      endsAtMs: now + emote.durationMs,
      cooldownUntilMs: now + EMOTE_COOLDOWN_MS,
      reducedMotion,
    },
  };
}

/** The emote currently on display at `nowMs`, or null once it ends. */
export function activeEmote(state: EmoteState, nowMs: number): EmoteDef | null {
  if (!state.activeId || nowMs >= state.endsAtMs) return null;
  return emoteById(state.activeId);
}

export function emoteCooldownRemainingMs(state: EmoteState, nowMs: number): number {
  return Math.max(0, Math.ceil(state.cooldownUntilMs - (Number.isFinite(nowMs) ? nowMs : 0)));
}

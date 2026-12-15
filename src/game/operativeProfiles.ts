// Ported from The-5-Sleeves-3D src/campaign-profiles.js and
// src/operative-profile-store.js (port slice 1: profiles/customization).
// Up to 8 local Next Era operative profiles, each with its own per-profile
// campaign save envelope, active-profile selection, progression awards and
// corrupt-save sanitising. Storage keys and profile shape are unchanged
// from the donor so existing saves keep working.
//
// Canon: Wind/Water/Earth/Fire are the four elemental domains. 'dark' is
// the Darkness-spirit / Cipher-adjacent identity, NOT a fifth domain
// (option B, platinum 2026-12-12) — its domain is null. Cipher is a
// distinct identity, never a selectable faction/profile identity.
// Ajaye's authored identity is fixed; custom operatives are Next Era only.
//
// The donor's campaign-quest and game-save sanitisers belong to later port
// slices, so the envelope carries `campaignQuests`/`game` as opaque
// JSON-safe payloads, preserved verbatim across profile writes.

import { ECONOMY, xpForNextLevel } from './economy';
import {
  isOperativeAppearancePreset,
  isValidCustomizationLoadout,
  sanitizeCustomizationLoadout,
  type CustomizationLoadout,
  type OperativeAppearancePresetId,
} from './customizationCatalog';

export const CAMPAIGN_IDS = {
  AJAYE_SAGA: 'ajaye-saga',
  NEXT_ERA: 'next-era',
} as const;
export type CampaignId = typeof CAMPAIGN_IDS[keyof typeof CAMPAIGN_IDS];

export type ElementalDomainId = 'wind' | 'water' | 'earth' | 'fire';
/** The five playable Sleeve identities: four domains + Dark identity. */
export type SleeveIdentityId = ElementalDomainId | 'dark';

export interface SleeveIdentity {
  id: SleeveIdentityId;
  label: string;
  kind: 'elemental-domain' | 'darkness-spirit-identity';
  /** Null for Dark: an identity, never a domain. */
  domain: ElementalDomainId | null;
}

export const SLEEVE_IDENTITIES: readonly SleeveIdentity[] = [
  { id: 'wind', label: 'Wind', kind: 'elemental-domain', domain: 'wind' },
  { id: 'water', label: 'Water', kind: 'elemental-domain', domain: 'water' },
  { id: 'earth', label: 'Earth', kind: 'elemental-domain', domain: 'earth' },
  { id: 'fire', label: 'Fire', kind: 'elemental-domain', domain: 'fire' },
  { id: 'dark', label: 'Dark', kind: 'darkness-spirit-identity', domain: null },
];

export const PLAYABLE_SLEEVE_DOMAINS: readonly SleeveIdentityId[] =
  SLEEVE_IDENTITIES.map((identity) => identity.id);

export function sleeveIdentity(id: string): SleeveIdentity | null {
  return SLEEVE_IDENTITIES.find((identity) => identity.id === id) ?? null;
}

export function isSleeveIdentityId(value: unknown): value is SleeveIdentityId {
  return typeof value === 'string' && sleeveIdentity(value) !== null;
}

export const OPERATIVE_WEAPON_CHOICES = ['staff', 'katana', 'unarmed'] as const;
export type OperativeWeaponChoice = typeof OPERATIVE_WEAPON_CHOICES[number];

export const AJAYE_STORY_IDENTITY = Object.freeze({
  campaignId: CAMPAIGN_IDS.AJAYE_SAGA,
  characterId: 'ajaye',
  displayName: 'Ajaye',
  identityType: 'authored-protagonist',
  identityLocked: true,
} as const);

export interface OperativeProgression {
  level: number;
  xp: number;
  /** In-game credits only — never the unified paid balance. */
  credits: number;
}

export interface OperativeProfile {
  schemaVersion: 1;
  campaignId: typeof CAMPAIGN_IDS.NEXT_ERA;
  id: string;
  displayName: string;
  identityType: 'player-operative';
  /** Donor field name kept for save compatibility; 'dark' is an identity. */
  sleeveDomain: SleeveIdentityId;
  loadout: {
    preferredWeapon: OperativeWeaponChoice;
    /** Offline Sleeve data-card ids, not weapon attachments. */
    modules: readonly string[];
  };
  appearance: {
    preset: OperativeAppearancePresetId;
    customization: CustomizationLoadout;
  };
  progression: OperativeProgression;
  sleeveAwarded: boolean;
  /** Separate story unlock, Dark identity only. */
  rareDarknessUnlocked: boolean;
  createdAt: number;
  updatedAt: number;
}

const cleanDisplayName = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex -- donor name cleaning strips controls
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
};

const validId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 40
  && /^[a-zA-Z0-9:_-]+$/.test(value);

const validTimestamp = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

export interface CreateOperativeProfileInput {
  id: string;
  displayName: string;
  sleeveDomain: SleeveIdentityId;
  preferredWeapon?: OperativeWeaponChoice;
  appearancePreset?: OperativeAppearancePresetId;
  customization?: unknown;
  createdAt?: number;
}

export function createOperativeProfile({
  id,
  displayName,
  sleeveDomain,
  preferredWeapon = 'staff',
  appearancePreset = 'field',
  customization = {},
  createdAt = 0,
}: CreateOperativeProfileInput): OperativeProfile {
  if (!validId(id)) throw new TypeError('Operative id is invalid.');
  const name = cleanDisplayName(displayName);
  if (name.length < 2 || name.length > 24) {
    throw new TypeError('Operative display name must be 2–24 characters.');
  }
  if (!isSleeveIdentityId(sleeveDomain)) {
    throw new TypeError('Choose one of the five playable Sleeve identities (the four domains, or Dark, the Darkness-spirit identity).');
  }
  if (!OPERATIVE_WEAPON_CHOICES.includes(preferredWeapon)) {
    throw new TypeError('Choose a supported starting weapon preference.');
  }
  if (!isOperativeAppearancePreset(appearancePreset)) {
    throw new TypeError('Choose a supported operative appearance preset.');
  }
  if (!validTimestamp(createdAt)) {
    throw new TypeError('Operative creation timestamp is invalid.');
  }
  return Object.freeze({
    schemaVersion: 1 as const,
    campaignId: CAMPAIGN_IDS.NEXT_ERA,
    id,
    displayName: name,
    identityType: 'player-operative' as const,
    sleeveDomain,
    loadout: Object.freeze({ preferredWeapon, modules: Object.freeze([]) }),
    appearance: Object.freeze({
      preset: appearancePreset,
      customization: Object.freeze(sanitizeCustomizationLoadout(customization)),
    }),
    progression: Object.freeze({ level: 1, xp: 0, credits: 0 }),
    sleeveAwarded: false,
    rareDarknessUnlocked: false,
    createdAt,
    updatedAt: createdAt,
  });
}

/** Strict donor validation: any forged/out-of-range field invalidates. */
export function validateOperativeProfile(profile: unknown): profile is OperativeProfile {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return false;
  const p = profile as Record<string, unknown>;
  if (p.schemaVersion !== 1 || p.campaignId !== CAMPAIGN_IDS.NEXT_ERA) return false;
  if (p.identityType !== 'player-operative' || !validId(p.id)) return false;
  const name = cleanDisplayName(p.displayName);
  if (name.length < 2 || name.length > 24 || name !== p.displayName) return false;
  if (!isSleeveIdentityId(p.sleeveDomain)) return false;
  // Older v1 profiles had no loadout/appearance; keep them valid, UI defaults them.
  if (p.loadout != null) {
    const loadout = p.loadout as Record<string, unknown>;
    if (typeof loadout !== 'object' || Array.isArray(loadout)
      || !OPERATIVE_WEAPON_CHOICES.includes(loadout.preferredWeapon as OperativeWeaponChoice)
      || (loadout.modules !== undefined && (!Array.isArray(loadout.modules)
        || loadout.modules.some((id) => !validId(id))
        || new Set(loadout.modules).size !== loadout.modules.length))) return false;
  }
  if (p.appearance != null) {
    const appearance = p.appearance as Record<string, unknown>;
    if (typeof appearance !== 'object' || Array.isArray(appearance)
      || !isOperativeAppearancePreset(appearance.preset)
      || (appearance.customization !== undefined
        && !isValidCustomizationLoadout(appearance.customization))) return false;
  }
  if (p.sleeveAwarded !== undefined && typeof p.sleeveAwarded !== 'boolean') return false;
  // Rare Darkness is a separate story unlock for the Dark identity only; a
  // forged unlock on any other identity invalidates the profile.
  if (p.rareDarknessUnlocked !== undefined
    && typeof p.rareDarknessUnlocked !== 'boolean') return false;
  if (p.rareDarknessUnlocked === true && p.sleeveDomain !== 'dark') return false;
  if (!p.progression || typeof p.progression !== 'object'
    || Array.isArray(p.progression)) return false;
  const { level, xp, credits } = p.progression as Record<string, unknown>;
  if (!Number.isSafeInteger(level) || (level as number) < 1
    || (level as number) > ECONOMY.maxLevel) return false;
  if (!Number.isSafeInteger(xp) || (xp as number) < 0) return false;
  if (level === ECONOMY.maxLevel ? xp !== 0 : (xp as number) >= xpForNextLevel(level as number)) {
    return false;
  }
  if (!Number.isSafeInteger(credits) || (credits as number) < 0) return false;
  return validTimestamp(p.createdAt) && validTimestamp(p.updatedAt)
    && (p.updatedAt as number) >= (p.createdAt as number);
}

/**
 * Repair a possibly-corrupt stored profile into a complete valid one, or
 * return null when identity-critical fields (id, name, identity) cannot be
 * trusted. Optional fields default, progression is clamped onto the shared
 * XP curve, and a forged Rare Darkness unlock is stripped.
 */
export function sanitizeOperativeProfile(input: unknown): OperativeProfile | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const p = input as Record<string, unknown>;
  if (p.schemaVersion !== 1 || p.campaignId !== CAMPAIGN_IDS.NEXT_ERA) return null;
  if (p.identityType !== 'player-operative' || !validId(p.id)) return null;
  const name = cleanDisplayName(p.displayName);
  if (name.length < 2 || name.length > 24) return null;
  if (!isSleeveIdentityId(p.sleeveDomain)) return null;

  const loadout = (p.loadout && typeof p.loadout === 'object' && !Array.isArray(p.loadout))
    ? p.loadout as Record<string, unknown> : {};
  const modules = Array.isArray(loadout.modules)
    ? [...new Set(loadout.modules.filter(validId))] : [];
  const appearance = (p.appearance && typeof p.appearance === 'object'
    && !Array.isArray(p.appearance)) ? p.appearance as Record<string, unknown> : {};

  const rawProgression = (p.progression && typeof p.progression === 'object'
    && !Array.isArray(p.progression)) ? p.progression as Record<string, unknown> : {};
  const clampWhole = (value: unknown, fallback: number): number =>
    Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : fallback;
  let level = Math.min(ECONOMY.maxLevel, Math.max(1, clampWhole(rawProgression.level, 1)));
  let xp = clampWhole(rawProgression.xp, 0);
  // Roll overflow XP forward so the result always satisfies validate.
  while (level < ECONOMY.maxLevel && xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level += 1;
  }
  if (level >= ECONOMY.maxLevel) xp = 0;
  const createdAt = validTimestamp(p.createdAt) ? p.createdAt : 0;
  const updatedAt = validTimestamp(p.updatedAt) && p.updatedAt >= createdAt
    ? p.updatedAt : createdAt;

  const sanitized: OperativeProfile = {
    schemaVersion: 1,
    campaignId: CAMPAIGN_IDS.NEXT_ERA,
    id: p.id,
    displayName: name,
    identityType: 'player-operative',
    sleeveDomain: p.sleeveDomain,
    loadout: {
      preferredWeapon: OPERATIVE_WEAPON_CHOICES.includes(
        loadout.preferredWeapon as OperativeWeaponChoice)
        ? loadout.preferredWeapon as OperativeWeaponChoice : 'staff',
      modules,
    },
    appearance: {
      preset: isOperativeAppearancePreset(appearance.preset) ? appearance.preset : 'field',
      customization: sanitizeCustomizationLoadout(appearance.customization),
    },
    progression: { level, xp, credits: clampWhole(rawProgression.credits, 0) },
    sleeveAwarded: p.sleeveAwarded === true,
    rareDarknessUnlocked: p.rareDarknessUnlocked === true && p.sleeveDomain === 'dark',
    createdAt,
    updatedAt,
  };
  return validateOperativeProfile(sanitized) ? sanitized : null;
}

export interface OperativeReward {
  xp?: number;
  credits?: number;
  updatedAt?: number;
}

/** Award XP/credits on the shared curve (donor Progression.addXp semantics). */
export function awardOperativeProgress(
  profile: OperativeProfile,
  { xp = 0, credits = 0, updatedAt = Date.now() }: OperativeReward = {},
): OperativeProfile {
  if (!validateOperativeProfile(profile)) {
    throw new TypeError('Cannot award progression to an invalid Next Era operative.');
  }
  if (!validTimestamp(updatedAt) || updatedAt < profile.createdAt) {
    throw new TypeError('Operative update timestamp is invalid.');
  }
  let { level, xp: currentXp } = profile.progression;
  let remaining = Number.isSafeInteger(xp) && xp > 0 ? xp : 0;
  while (level < ECONOMY.maxLevel && remaining > 0) {
    const needed = xpForNextLevel(level) - currentXp;
    if (remaining < needed) {
      currentXp += remaining;
      remaining = 0;
    } else {
      remaining -= needed;
      level += 1;
      currentXp = 0;
    }
  }
  if (level >= ECONOMY.maxLevel) currentXp = 0;
  const creditGain = Number.isSafeInteger(credits) && credits > 0
    ? Math.min(credits, Number.MAX_SAFE_INTEGER - profile.progression.credits)
    : 0;
  return Object.freeze({
    ...profile,
    progression: Object.freeze({
      level,
      xp: currentXp,
      credits: profile.progression.credits + creditGain,
    }),
    updatedAt,
  });
}

export function syncOperativeProgress(
  profile: OperativeProfile,
  progression: { level?: unknown; xp?: unknown; cash?: unknown; credits?: unknown },
  updatedAt: number = Math.max(Date.now(), profile?.createdAt || 0),
): OperativeProfile {
  if (!validateOperativeProfile(profile)) {
    throw new TypeError('Cannot sync progression to an invalid Next Era operative.');
  }
  const level = progression?.level;
  const xp = progression?.xp;
  const credits = progression?.cash ?? progression?.credits;
  if (!Number.isSafeInteger(level) || !Number.isSafeInteger(xp)
    || !Number.isSafeInteger(credits) || !validTimestamp(updatedAt)
    || updatedAt < profile.createdAt) {
    throw new TypeError('Operative game progression is invalid.');
  }
  const next: OperativeProfile = {
    ...profile,
    progression: {
      level: level as number, xp: xp as number, credits: credits as number,
    },
    updatedAt,
  };
  if (!validateOperativeProfile(next)) {
    throw new TypeError('Operative game progression is outside the supported range.');
  }
  return Object.freeze({ ...next, progression: Object.freeze({ ...next.progression }) });
}

export function setOperativeSleeveModules(
  profile: OperativeProfile,
  moduleIds: readonly string[],
  updatedAt: number = Date.now(),
): OperativeProfile {
  if (!validateOperativeProfile(profile)) {
    throw new TypeError('Cannot update modules on an invalid Next Era operative.');
  }
  if (!Array.isArray(moduleIds) || moduleIds.some((id) => !validId(id))
    || new Set(moduleIds).size !== moduleIds.length) {
    throw new TypeError('Sleeve module IDs must be a unique list of valid identifiers.');
  }
  if (!validTimestamp(updatedAt) || updatedAt < profile.createdAt) {
    throw new TypeError('Operative module update timestamp is invalid.');
  }
  const next: OperativeProfile = {
    ...profile,
    loadout: { ...profile.loadout, modules: [...moduleIds] },
    updatedAt,
  };
  if (!validateOperativeProfile(next)) throw new TypeError('Sleeve module loadout is invalid.');
  return Object.freeze({
    ...next,
    loadout: Object.freeze({
      ...next.loadout, modules: Object.freeze([...next.loadout.modules]),
    }),
  });
}

// Grants the rare Darkness unlock. Deliberately not called by profile
// creation, the first-Sleeve award, or any shop/level path: a future story
// discovery/attunement event is the only intended caller.
export function unlockRareDarkness(
  profile: OperativeProfile,
  updatedAt: number = Date.now(),
): OperativeProfile {
  if (!validateOperativeProfile(profile) || profile.sleeveDomain !== 'dark') {
    throw new TypeError('Rare Darkness can only be unlocked for a valid Dark operative.');
  }
  if (!validTimestamp(updatedAt) || updatedAt < profile.createdAt) {
    throw new TypeError('Operative update timestamp is invalid.');
  }
  if (profile.rareDarknessUnlocked === true) return profile;
  return Object.freeze({ ...profile, rareDarknessUnlocked: true, updatedAt });
}

export function isAjayeStoryIdentity(identity: unknown): boolean {
  if (!identity || typeof identity !== 'object') return false;
  const candidate = identity as Record<string, unknown>;
  return candidate.campaignId === AJAYE_STORY_IDENTITY.campaignId
    && candidate.characterId === AJAYE_STORY_IDENTITY.characterId
    && candidate.identityType === AJAYE_STORY_IDENTITY.identityType
    && candidate.identityLocked === true;
}

// --- Local profile store (donor operative-profile-store.js) -----------------

export const MAX_OPERATIVE_PROFILES = 8;
export const OPERATIVE_PROFILE_INDEX_KEY = 'five-sleeves:next-era:profiles:v1';
export const ACTIVE_OPERATIVE_PROFILE_KEY = 'five-sleeves:next-era:active-profile';
const MAX_INDEX_BYTES = 12000;
const MAX_ENVELOPE_BYTES = 512000;

/** Structural subset of the Web Storage API; pass localStorage or a test fake. */
export interface OperativeProfileStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface OperativeCampaignState {
  operative: OperativeProfile;
  /** Opaque until the campaign-quests slice ports; preserved verbatim. */
  campaignQuests: unknown;
  /** Opaque until the game-save slice ports; preserved verbatim. */
  game: unknown;
}

export interface OperativeCampaignEnvelope {
  schemaVersion: number;
  campaignId: typeof CAMPAIGN_IDS.NEXT_ERA;
  profileId: string;
  savedAt: number;
  state: OperativeCampaignState;
}

export function operativeSaveKey(profileId: string): string {
  if (!validId(profileId)) throw new TypeError('Profile id is invalid.');
  return `five-sleeves:${CAMPAIGN_IDS.NEXT_ERA}:${profileId}:save`;
}

function jsonSafe(value: unknown): unknown {
  if (value === undefined) return null;
  try {
    const text = JSON.stringify(value);
    return text === undefined ? null : JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function loadOperativeCampaignState(
  storage: OperativeProfileStorage | null | undefined,
  profileId: string,
): OperativeCampaignEnvelope | null {
  try {
    if (!validId(profileId)) return null;
    const raw = storage?.getItem(operativeSaveKey(profileId));
    if (!raw || raw.length > MAX_ENVELOPE_BYTES) return null;
    const envelope = JSON.parse(raw) as Record<string, unknown>;
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) return null;
    if (!Number.isSafeInteger(envelope.schemaVersion)
      || (envelope.schemaVersion as number) < 1
      || envelope.campaignId !== CAMPAIGN_IDS.NEXT_ERA
      || envelope.profileId !== profileId
      || !validTimestamp(envelope.savedAt)) return null;
    const state = envelope.state as Record<string, unknown> | null;
    if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
    const operative = sanitizeOperativeProfile(state.operative);
    if (!operative || operative.id !== profileId) return null;
    return {
      schemaVersion: envelope.schemaVersion as number,
      campaignId: CAMPAIGN_IDS.NEXT_ERA,
      profileId,
      savedAt: envelope.savedAt as number,
      state: {
        operative,
        campaignQuests: state.campaignQuests ?? null,
        game: state.game ?? null,
      },
    };
  } catch {
    return null;
  }
}

export function loadOperativeProfiles(
  storage: OperativeProfileStorage | null | undefined,
): OperativeProfile[] {
  try {
    const raw = storage?.getItem(OPERATIVE_PROFILE_INDEX_KEY);
    if (!raw || raw.length > MAX_INDEX_BYTES) return [];
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries)) return [];
    const seen = new Set<string>();
    const profiles: OperativeProfile[] = [];
    for (const entry of entries.slice(0, MAX_OPERATIVE_PROFILES)) {
      const indexed = sanitizeOperativeProfile(entry);
      if (!indexed || seen.has(indexed.id)) continue;
      seen.add(indexed.id);
      // The per-profile envelope is authoritative over the index copy.
      const saved = loadOperativeCampaignState(storage, indexed.id);
      profiles.push(saved?.state.operative ?? indexed);
    }
    return profiles;
  } catch {
    return [];
  }
}

function persistOperativeProfile(
  storage: OperativeProfileStorage | null | undefined,
  profile: OperativeProfile,
  gameState?: unknown,
  campaignQuests?: unknown,
): OperativeCampaignEnvelope {
  if (!validateOperativeProfile(profile)) {
    throw new TypeError('Cannot save an invalid Next Era operative profile.');
  }
  const profiles = loadOperativeProfiles(storage);
  const index = profiles.findIndex((entry) => entry.id === profile.id);
  if (index >= 0) profiles[index] = profile;
  else {
    if (profiles.length >= MAX_OPERATIVE_PROFILES) {
      throw new RangeError(`You can save up to ${MAX_OPERATIVE_PROFILES} local operatives.`);
    }
    profiles.push(profile);
  }

  const previous = loadOperativeCampaignState(storage, profile.id);
  const previousIndex = storage?.getItem(OPERATIVE_PROFILE_INDEX_KEY) ?? null;
  const previousActive = storage?.getItem(ACTIVE_OPERATIVE_PROFILE_KEY) ?? null;
  const previousEnvelope = storage?.getItem(operativeSaveKey(profile.id)) ?? null;
  const wasIndexed = index >= 0;
  const envelope: OperativeCampaignEnvelope = {
    schemaVersion: previous?.schemaVersion ?? 1,
    campaignId: CAMPAIGN_IDS.NEXT_ERA,
    profileId: profile.id,
    savedAt: Date.now(),
    state: {
      operative: profile,
      campaignQuests: campaignQuests === undefined
        ? previous?.state.campaignQuests ?? null
        : jsonSafe(campaignQuests),
      game: gameState === undefined
        ? previous?.state.game ?? null
        : jsonSafe(gameState),
    },
  };
  try {
    storage?.setItem(operativeSaveKey(profile.id), JSON.stringify(envelope));
    const persisted = loadOperativeCampaignState(storage, profile.id);
    if (!persisted
      || JSON.stringify(persisted.state.operative)
        !== JSON.stringify(sanitizeOperativeProfile(profile))
      || JSON.stringify(persisted.state.game) !== JSON.stringify(envelope.state.game)
      || JSON.stringify(persisted.state.campaignQuests)
        !== JSON.stringify(envelope.state.campaignQuests)) {
      throw new Error('Browser storage is unavailable. The operative save could not be persisted.');
    }
    storage?.setItem(OPERATIVE_PROFILE_INDEX_KEY, JSON.stringify(profiles));
    if (!previousActive) storage?.setItem(ACTIVE_OPERATIVE_PROFILE_KEY, profile.id);
  } catch (error) {
    try {
      if (previousIndex !== null) storage?.setItem(OPERATIVE_PROFILE_INDEX_KEY, previousIndex);
      else storage?.removeItem(OPERATIVE_PROFILE_INDEX_KEY);
      if (previousActive !== null) storage?.setItem(ACTIVE_OPERATIVE_PROFILE_KEY, previousActive);
      else storage?.removeItem(ACTIVE_OPERATIVE_PROFILE_KEY);
      if (previousEnvelope !== null) storage?.setItem(operativeSaveKey(profile.id), previousEnvelope);
      else if (!wasIndexed) storage?.removeItem(operativeSaveKey(profile.id));
    } catch {
      // Keep the original storage failure visible to the caller.
    }
    throw error instanceof Error
      ? error
      : new Error('Browser storage is unavailable. The operative profile could not be indexed.');
  }
  return envelope;
}

export function saveOperativeProfile(
  storage: OperativeProfileStorage | null | undefined,
  profile: OperativeProfile,
): OperativeCampaignEnvelope {
  return persistOperativeProfile(storage, profile);
}

/** Write this profile's campaign/game payload, preserving its quest payload. */
export function writeOperativeCampaignState(
  storage: OperativeProfileStorage | null | undefined,
  profile: OperativeProfile,
  gameState: unknown,
): OperativeCampaignEnvelope {
  return persistOperativeProfile(storage, profile, gameState);
}

export function clearOperativeCampaignState(
  storage: OperativeProfileStorage | null | undefined,
  profile: OperativeProfile,
): OperativeCampaignEnvelope {
  return persistOperativeProfile(storage, profile, null);
}

export function loadActiveOperativeProfile(
  storage: OperativeProfileStorage | null | undefined,
): OperativeProfile | null {
  try {
    const id = storage?.getItem(ACTIVE_OPERATIVE_PROFILE_KEY);
    return loadOperativeProfiles(storage).find((profile) => profile.id === id) ?? null;
  } catch {
    return null;
  }
}

export function selectOperativeProfile(
  storage: OperativeProfileStorage | null | undefined,
  profileId: string,
): OperativeProfile | null {
  const profile = loadOperativeProfiles(storage).find((entry) => entry.id === profileId);
  if (!profile) return null;
  try {
    storage?.setItem(ACTIVE_OPERATIVE_PROFILE_KEY, profile.id);
    return profile;
  } catch {
    return null;
  }
}

export function awardOperativeProfileProgress(
  storage: OperativeProfileStorage | null | undefined,
  profileId: string,
  reward: OperativeReward = {},
): OperativeProfile | null {
  const profile = loadOperativeProfiles(storage).find((entry) => entry.id === profileId);
  if (!profile) return null;
  const updated = awardOperativeProgress(profile, reward);
  saveOperativeProfile(storage, updated);
  return updated;
}

export function deleteOperativeProfile(
  storage: OperativeProfileStorage | null | undefined,
  profileId: string,
): boolean {
  if (!validId(profileId)) return false;
  let previousIndex: string | null = null;
  let previousActive: string | null = null;
  let previousEnvelope: string | null = null;
  let touched = false;
  try {
    const profiles = loadOperativeProfiles(storage);
    if (!profiles.some((profile) => profile.id === profileId)) return false;
    const remaining = profiles.filter((profile) => profile.id !== profileId);
    previousIndex = storage?.getItem(OPERATIVE_PROFILE_INDEX_KEY) ?? null;
    previousActive = storage?.getItem(ACTIVE_OPERATIVE_PROFILE_KEY) ?? null;
    previousEnvelope = storage?.getItem(operativeSaveKey(profileId)) ?? null;
    touched = true;
    storage?.setItem(OPERATIVE_PROFILE_INDEX_KEY, JSON.stringify(remaining));
    if (previousActive === profileId) {
      if (remaining.length) storage?.setItem(ACTIVE_OPERATIVE_PROFILE_KEY, remaining[0].id);
      else storage?.removeItem(ACTIVE_OPERATIVE_PROFILE_KEY);
    }
    storage?.removeItem(operativeSaveKey(profileId));
    if (storage?.getItem(operativeSaveKey(profileId)) != null) {
      throw new Error('Operative save could not be deleted.');
    }
    return true;
  } catch {
    try {
      if (storage && touched) {
        if (previousIndex !== null) storage.setItem(OPERATIVE_PROFILE_INDEX_KEY, previousIndex);
        else storage.removeItem(OPERATIVE_PROFILE_INDEX_KEY);
        if (previousActive !== null) storage.setItem(ACTIVE_OPERATIVE_PROFILE_KEY, previousActive);
        else storage.removeItem(ACTIVE_OPERATIVE_PROFILE_KEY);
        if (previousEnvelope !== null) storage.setItem(operativeSaveKey(profileId), previousEnvelope);
      }
    } catch {
      // Storage is unavailable; leave the failure visible to the caller.
    }
    return false;
  }
}

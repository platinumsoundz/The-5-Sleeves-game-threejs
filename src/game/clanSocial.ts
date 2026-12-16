// Port slice 6 (3D -> Three.js): clan view/contribution layer.
// Donor: The-5-Sleeves-3D src/clan-social.js.
//
// ALREADY PRESENT in Three.js and deliberately NOT duplicated here:
// guildSocial.ts already ports the donor's core shell — local guild
// create/join/leave, banner choice, friends list (max 50), sanitising,
// persistence and a derived guild level/contribution. Re-porting that
// storage would create two competing social stores.
//
// The genuine gaps ported here, as a pure layer over guildSocial state:
//  1. The donor banner catalogue copy, including the Darkness-spirit
//     banner (display only; Dark is an identity, not a fifth domain).
//  2. Reserved-name guard: Cipher can never be a friend/roster entry.
//  3. Contribution derived from achievement/quest/boss-rush records
//     (guildSocial derives from arena/prestige/daily records instead).
//  4. The honest menu view model: roster is the local player plus a
//     labelled empty/demo note; nobody is ever shown as online.
//
// Nothing here grants rewards, currency, stats, XP or Sleeve power.
// Credits never convert to any unified paid balance.

import { sanitizeGuildSocial, type GuildSocialState } from './guildSocial';
import { TRACKED_ACHIEVEMENT_IDS } from './achievementsTracker';

export const CLAN_DOMAINS = Object.freeze(['wind', 'water', 'earth', 'fire'] as const);
export const MAX_CLAN_LEVEL = 10;
export const LOCAL_PLAYER_NAME = 'Ajaye';

export interface ClanBanner {
  id: string; name: string; glyph: string;
  domain: typeof CLAN_DOMAINS[number] | null;
  desc: string; displayOnly: true;
}

// Banner dressing only. No banner carries a stat, currency or unlock.
// Cipher is never a selectable banner; Dark appears once, as copy only.
const CLAN_BANNER_DEFS: Omit<ClanBanner, 'displayOnly'>[] = [
  { id: 'circuit-banner', name: 'Circuit Banner', glyph: '✦', domain: null, desc: 'Cyan circuit frame over deep violet, as on the title screen.' },
  { id: 'gale-banner', name: 'Gale Banner', glyph: '❀', domain: 'wind', desc: 'Spring lantern-green on the first warm Wind.' },
  { id: 'tide-banner', name: 'Tide Banner', glyph: '❄', domain: 'water', desc: 'Lanterns over dark Water. It stabilises — it does not fix.' },
  { id: 'stone-banner', name: 'Stone Banner', glyph: '⬢', domain: 'earth', desc: 'Counted stores and patched walls: Earth tones, held together.' },
  { id: 'ember-banner', name: 'Ember Banner', glyph: '☀', domain: 'fire', desc: 'Long-light ember, for the Fire vigil through bright nights.' },
  { id: 'darkness-spirit-banner', name: 'Darkness Spirit Banner', glyph: '◈', domain: null, desc: 'Deep violet for the Darkness-spirit identity (Dark reserved for Kael only, not a fifth domain). Display only; it grants no Sleeve and no power.' },
];
export const CLAN_BANNERS: readonly ClanBanner[] = Object.freeze(
  CLAN_BANNER_DEFS.map((row) => Object.freeze({ ...row, displayOnly: true as const })));

const BANNER_BY_ID = new Map(CLAN_BANNERS.map((row) => [row.id, row]));
export const DEFAULT_CLAN_BANNER_ID = 'circuit-banner';
export function clanBannerById(id: unknown): ClanBanner | null {
  return typeof id === 'string' ? BANNER_BY_ID.get(id) ?? null : null;
}

// Cipher is a bonded relic/ally, not a player: never a friend/roster row.
const RESERVED_NAMES = new Set(['cipher']);

export function isReservedSocialName(raw: unknown): boolean {
  return typeof raw === 'string' && RESERVED_NAMES.has(raw.trim().toLowerCase());
}

/** Why a friend name is refused by the clan layer, or null if allowed. */
export function clanFriendNameRefusal(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return 'invalid-name';
  const key = raw.trim().toLowerCase();
  if (key === LOCAL_PLAYER_NAME.toLowerCase()) return 'self';
  if (RESERVED_NAMES.has(key)) return 'reserved-cipher';
  return null;
}

// --- Contribution from achievement/quest/boss-rush records ----------------
// Points are a display tally only, recomputed from source records on
// every read; unknown ids are dropped and counts clamped, so forged
// source data can at most claim the real catalogue.
export const CLAN_CONTRIBUTION_WEIGHTS = Object.freeze({
  achievement: 10, quest: 15, bossRushClear: 50, bossRushChainStep: 5,
});
export const CLAN_LEVEL_THRESHOLDS = Object.freeze(
  [0, 50, 120, 220, 350, 520, 730, 990, 1300, 1680]);

const ACHIEVEMENT_IDS = new Set(TRACKED_ACHIEVEMENT_IDS);

function idList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === 'string');
  if (raw instanceof Set) return [...raw].filter((id): id is string => typeof id === 'string');
  if (raw && typeof raw === 'object') {
    const unlocked = (raw as { unlocked?: unknown }).unlocked;
    if (unlocked && typeof unlocked === 'object') return Object.keys(unlocked);
    return Object.keys(raw).filter((id) => (raw as Record<string, unknown>)[id]);
  }
  return [];
}

function cleanCount(value: unknown, cap: number): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.min(cap, Math.floor(number));
}

export interface ClanContributionSources {
  achievements: string[];
  questsCompleted: string[];
  bossRush: { clears: number; bestChain: number };
}

export function normalizeClanContributionSources(
  raw: {
    achievements?: unknown; questsCompleted?: unknown; quests?: unknown;
    bossRush?: { clears?: unknown; bestChain?: unknown } | null;
  } = {},
  { knownQuestIds = [], bossRushChainLength = 5 }: {
    knownQuestIds?: readonly string[]; bossRushChainLength?: number;
  } = {},
): ClanContributionSources {
  const source = raw && typeof raw === 'object' ? raw : {};
  const questIds = new Set(knownQuestIds);
  const achievements = [...new Set(idList(source.achievements))]
    .filter((id) => ACHIEVEMENT_IDS.has(id));
  const questsCompleted = [...new Set(idList(source.questsCompleted ?? source.quests))]
    .filter((id) => questIds.has(id));
  const rush = source.bossRush && typeof source.bossRush === 'object' ? source.bossRush : {};
  const clears = cleanCount(rush.clears, 999);
  const chainLength = Math.max(0, Math.floor(bossRushChainLength) || 0);
  return {
    achievements,
    questsCompleted,
    bossRush: {
      clears,
      // A recorded clear means the whole chain was walked, whatever a
      // forged bestChain claims; without a clear it caps at the chain.
      bestChain: clears > 0 ? chainLength : cleanCount(rush.bestChain, chainLength),
    },
  };
}

export interface ClanContribution {
  points: number; level: number; maxLevel: number;
  nextLevelAt: number | null; pointsToNextLevel: number; progress: number;
  breakdown: readonly {
    id: string; label: string; count: number; points: number; displayOnly: true;
  }[];
  displayOnly: true;
}

export function deriveClanContribution(
  rawSources: Parameters<typeof normalizeClanContributionSources>[0],
  options?: Parameters<typeof normalizeClanContributionSources>[1],
): ClanContribution {
  const sources = normalizeClanContributionSources(rawSources, options);
  const breakdown = [
    { id: 'achievements', label: 'Achievements', count: sources.achievements.length, points: sources.achievements.length * CLAN_CONTRIBUTION_WEIGHTS.achievement },
    { id: 'quests', label: 'Quests completed', count: sources.questsCompleted.length, points: sources.questsCompleted.length * CLAN_CONTRIBUTION_WEIGHTS.quest },
    { id: 'boss-rush-clears', label: 'Boss-rush clears', count: sources.bossRush.clears, points: sources.bossRush.clears * CLAN_CONTRIBUTION_WEIGHTS.bossRushClear },
    { id: 'boss-rush-chain', label: 'Best boss-rush chain', count: sources.bossRush.bestChain, points: sources.bossRush.bestChain * CLAN_CONTRIBUTION_WEIGHTS.bossRushChainStep },
  ].map((row) => Object.freeze({ ...row, displayOnly: true as const }));
  const points = breakdown.reduce((sum, row) => sum + row.points, 0);
  let level = 1;
  while (level < MAX_CLAN_LEVEL && points >= CLAN_LEVEL_THRESHOLDS[level]) level += 1;
  const levelFloor = CLAN_LEVEL_THRESHOLDS[level - 1];
  const nextLevelAt = level < MAX_CLAN_LEVEL ? CLAN_LEVEL_THRESHOLDS[level] : null;
  return Object.freeze({
    points,
    level,
    maxLevel: MAX_CLAN_LEVEL,
    nextLevelAt,
    pointsToNextLevel: nextLevelAt === null ? 0 : nextLevelAt - points,
    progress: nextLevelAt === null ? 1 : (points - levelFloor) / (nextLevelAt - levelFloor),
    breakdown: Object.freeze(breakdown),
    displayOnly: true as const,
  });
}

// --- Honest menu view over guildSocial state ------------------------------
export interface ClanSocialView {
  shell: true;
  online: false;
  displayOnly: true;
  guild: Readonly<{
    name: string; tag: string; displayName: string; role: string;
    level: number; banner: ClanBanner | null; displayOnly: true;
  }> | null;
  contribution: ClanContribution;
  roster: readonly Readonly<{
    name: string; role: string; status: string;
    isLocalPlayer: true; displayOnly: true;
  }>[];
  rosterNote: string;
  friends: readonly Readonly<{
    name: string; status: string; online: false; displayOnly: true;
  }>[];
  friendsNote: string;
}

export function clanSocialView(
  state: GuildSocialState | unknown,
  rawSources: Parameters<typeof normalizeClanContributionSources>[0] = {},
  { playerName = LOCAL_PLAYER_NAME, bannerId, knownQuestIds, bossRushChainLength }: {
    playerName?: string; bannerId?: string;
    knownQuestIds?: readonly string[]; bossRushChainLength?: number;
  } = {},
): ClanSocialView {
  const safe = sanitizeGuildSocial(state);
  const contribution = deriveClanContribution(rawSources, { knownQuestIds, bossRushChainLength });
  const localName = typeof playerName === 'string' && playerName.trim()
    && !isReservedSocialName(playerName) ? playerName.trim() : LOCAL_PLAYER_NAME;
  // Reserved entries that somehow reached the store never surface.
  const friends = safe.friends.filter((friend) => !isReservedSocialName(friend.name));
  const guild = safe.guild ? Object.freeze({
    name: safe.guild.name,
    tag: safe.guild.tag,
    displayName: `[${safe.guild.tag}] ${safe.guild.name}`,
    role: safe.guild.origin === 'created' ? 'Founder (this device)' : 'Member (this device)',
    level: contribution.level,
    banner: clanBannerById(bannerId ?? safe.guild.bannerId),
    displayOnly: true as const,
  }) : null;
  return Object.freeze({
    shell: true as const,
    online: false as const,
    displayOnly: true as const,
    guild,
    contribution,
    roster: Object.freeze(guild ? [Object.freeze({
      name: localName,
      role: guild.role,
      status: 'This device',
      isLocalPlayer: true as const,
      displayOnly: true as const,
    })] : []),
    rosterNote: guild
      ? 'Roster shell: only you, on this device. No other members are known — demo/empty slots are not real players, and nobody here is shown as online.'
      : 'No local guild yet. Create or join a shell above; the roster will show only you, on this device.',
    friends: Object.freeze(friends.map((friend) => Object.freeze({
      name: friend.name,
      status: 'Unknown — offline shell',
      online: false as const,
      displayOnly: true as const,
    }))),
    friendsNote: friends.length
      ? 'Local labels only. Presence is unknown for everyone — this shell cannot see whether anyone is online.'
      : 'No friends listed yet. Names you add are local labels on this device; presence stays unknown.',
  });
}

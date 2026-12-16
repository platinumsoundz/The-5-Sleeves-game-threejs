// Guild/clan + friends list — local display shell only.
//
// There is no server, account, invite, presence or online roster behind
// this: creating/joining a guild records a name/tag/banner on this device,
// the roster contains only the local player (plus a labelled empty state —
// never invented "online" members), and friends are names the player typed
// whose status is always unknown/offline because nothing is connected.
// Guild level/contribution is derived at read time from records the game
// already keeps (Arena, Boss Rush, achievements, prestige, bests, daily
// claims); it is never stored, so a forged slot cannot mint a level, and
// it grants no rewards, currency or gameplay stats of any kind.
// The slot travels in save export/import (see saveTransfer.ts); bundles
// exported before this slot existed simply omit it and still import.

export const GUILD_SOCIAL_STORAGE_KEY = 'sleeves-threejs.guild-social.v1';
export const MAX_FRIENDS = 50;
export const GUILD_NAME_MIN = 3;
export const GUILD_NAME_MAX = 28;
export const GUILD_TAG_MIN = 2;
export const GUILD_TAG_MAX = 5;
export const FRIEND_NAME_MIN = 2;
export const FRIEND_NAME_MAX = 28;

export interface GuildBanner {
  id: string;
  label: string;
  glyph: string;
  /** CSS gradient for the banner preview (decorative; label carries meaning). */
  background: string;
}

// Canon-safe banners: the four elemental domains plus Unity/golden-mist
// presentation motifs. Cipher is a distinct ally, not a domain, so there
// is deliberately no Cipher banner and nothing here is domain-selectable.
export const GUILD_BANNERS: GuildBanner[] = [
  { id: 'unity-circuit', label: 'Unity Circuit', glyph: '◎', background: 'linear-gradient(135deg, #1e1b4b, #155e75)' },
  { id: 'wind-gale', label: 'Wind Gale', glyph: '≋', background: 'linear-gradient(135deg, #064e3b, #0e7490)' },
  { id: 'water-tide', label: 'Water Tide', glyph: '≈', background: 'linear-gradient(135deg, #172554, #0369a1)' },
  { id: 'earth-basalt', label: 'Earth Basalt', glyph: '⬢', background: 'linear-gradient(135deg, #292524, #713f12)' },
  { id: 'fire-ember', label: 'Fire Ember', glyph: '✦', background: 'linear-gradient(135deg, #450a0a, #9a3412)' },
  { id: 'golden-mist', label: 'Golden Mist', glyph: '☁', background: 'linear-gradient(135deg, #3b0764, #854d0e)' },
];

export function guildBanner(bannerId: unknown): GuildBanner {
  return GUILD_BANNERS.find((b) => b.id === bannerId) ?? GUILD_BANNERS[0];
}

export interface GuildMembership {
  name: string;
  tag: string;
  bannerId: string;
  /** 'founder' when created here, 'member' when joined by name/tag here.
   *  Both are local labels only — no server verified either. */
  role: 'founder' | 'member';
  origin: 'created' | 'joined';
  joinedAt: string;
}

export interface FriendEntry {
  id: string;
  name: string;
  addedAt: string;
  // Deliberately no status/online/lastSeen field: presence is unknown in
  // this shell, and any such forged field is stripped on sanitise.
}

export interface GuildSocialState {
  version: 1;
  scope: 'local-device';
  guild: GuildMembership | null;
  friends: FriendEntry[];
}

export const EMPTY_GUILD_SOCIAL: GuildSocialState = {
  version: 1,
  scope: 'local-device',
  guild: null,
  friends: [],
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Strip control/format characters and markup, collapse whitespace. */
export function cleanSocialName(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return [...raw]
    .filter((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code > 0x1f && !(code >= 0x7f && code <= 0x9f)
        && !(code >= 0x200b && code <= 0x200f)
        && !(code >= 0x202a && code <= 0x202e)
        && !(code >= 0x2060 && code <= 0x2064)
        && code !== 0xfeff && ch !== '<' && ch !== '>';
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

export function cleanGuildTag(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, GUILD_TAG_MAX);
}

function cleanIsoDate(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) || parsed.getTime() === 0
    ? ''
    : parsed.toISOString();
}

function sanitizeGuild(raw: unknown): GuildMembership | null {
  if (!isRecord(raw)) return null;
  const name = cleanSocialName(raw.name, GUILD_NAME_MAX);
  const tag = cleanGuildTag(raw.tag);
  if (name.length < GUILD_NAME_MIN || tag.length < GUILD_TAG_MIN) return null;
  const origin = raw.origin === 'joined' ? 'joined' : 'created';
  return {
    name,
    tag,
    bannerId: guildBanner(raw.bannerId).id,
    role: origin === 'joined' ? 'member' : 'founder',
    origin,
    joinedAt: cleanIsoDate(raw.joinedAt),
  };
}

function friendId(name: string): string {
  return `friend-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

export function sanitizeGuildSocial(raw: unknown): GuildSocialState {
  const r = isRecord(raw) ? raw : {};
  const seen = new Set<string>();
  const friends: FriendEntry[] = [];
  if (Array.isArray(r.friends)) {
    for (const entry of r.friends) {
      if (friends.length >= MAX_FRIENDS) break;
      if (!isRecord(entry)) continue;
      const name = cleanSocialName(entry.name, FRIEND_NAME_MAX);
      if (name.length < FRIEND_NAME_MIN) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      friends.push({ id: friendId(name), name, addedAt: cleanIsoDate(entry.addedAt) });
    }
  }
  return {
    version: 1,
    scope: 'local-device',
    guild: sanitizeGuild(r.guild),
    friends,
  };
}

/** Shape check for the save-bundle allowlist; deep sanitising happens here.
 *  Rejects absurd forged payloads (oversized lists/names) outright. */
export function isGuildSocialSave(value: unknown): boolean {
  if (!isRecord(value) || !Array.isArray(value.friends)) return false;
  if (value.friends.length > MAX_FRIENDS) return false;
  if (!value.friends.every((f) => isRecord(f)
    && typeof f.name === 'string' && f.name.length <= FRIEND_NAME_MAX * 2)) return false;
  if (value.guild === null || value.guild === undefined) return true;
  return isRecord(value.guild)
    && typeof value.guild.name === 'string' && value.guild.name.length <= GUILD_NAME_MAX * 2
    && typeof value.guild.tag === 'string' && value.guild.tag.length <= GUILD_TAG_MAX * 2;
}

export interface GuildSocialStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadGuildSocial(
  storage: Pick<Storage, 'getItem'> = localStorage,
): GuildSocialState {
  try {
    return sanitizeGuildSocial(JSON.parse(storage.getItem(GUILD_SOCIAL_STORAGE_KEY) ?? 'null'));
  } catch {
    return { ...EMPTY_GUILD_SOCIAL, friends: [] };
  }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveGuildSocial(
  state: GuildSocialState,
  storage: GuildSocialStorage = localStorage,
): boolean {
  try {
    const text = JSON.stringify(sanitizeGuildSocial(state));
    storage.setItem(GUILD_SOCIAL_STORAGE_KEY, text);
    return storage.getItem(GUILD_SOCIAL_STORAGE_KEY) === text;
  } catch {
    return false;
  }
}

export function guildSocialStatesEqual(a: GuildSocialState, b: GuildSocialState): boolean {
  return JSON.stringify(sanitizeGuildSocial(a)) === JSON.stringify(sanitizeGuildSocial(b));
}

export type GuildSocialCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One guild/friends change as a transaction: a stale tab refuses and
 *  hands back the stored list instead of erasing another tab's guild or
 *  friends; a failed write hands back `base`. Host adopts `state`. */
export function commitGuildSocialChange({ base, next, storage = localStorage }: {
  base: GuildSocialState;
  next: GuildSocialState;
  storage?: GuildSocialStorage;
}): { status: GuildSocialCommitStatus; state: GuildSocialState } {
  const stored = loadGuildSocial(storage);
  if (!guildSocialStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveGuildSocial(next, storage)) {
    return { status: 'write-failed', state: sanitizeGuildSocial(base) };
  }
  return { status: 'saved', state: sanitizeGuildSocial(next) };
}

export interface GuildSocialResult {
  state: GuildSocialState;
  /** Human-readable refusal, or null when the change was applied. */
  error: string | null;
}

function validateGuildInput(name: string, tag: string): string | null {
  if (name.length < GUILD_NAME_MIN) {
    return `Guild name needs at least ${GUILD_NAME_MIN} characters.`;
  }
  if (tag.length < GUILD_TAG_MIN) {
    return `Guild tag needs ${GUILD_TAG_MIN}–${GUILD_TAG_MAX} letters or numbers.`;
  }
  return null;
}

function setGuild(
  state: GuildSocialState,
  input: { name: string; tag: string; bannerId: string },
  origin: 'created' | 'joined',
  now: Date,
): GuildSocialResult {
  const clean = sanitizeGuildSocial(state);
  if (clean.guild) {
    return { state: clean, error: `Leave [${clean.guild.tag}] ${clean.guild.name} before ${origin === 'created' ? 'creating' : 'joining'} another guild.` };
  }
  const name = cleanSocialName(input.name, GUILD_NAME_MAX);
  const tag = cleanGuildTag(input.tag);
  const error = validateGuildInput(name, tag);
  if (error) return { state: clean, error };
  return {
    error: null,
    state: {
      ...clean,
      guild: {
        name,
        tag,
        bannerId: guildBanner(input.bannerId).id,
        role: origin === 'joined' ? 'member' : 'founder',
        origin,
        joinedAt: now.toISOString(),
      },
    },
  };
}

/** Create a local guild (this device only; nothing is registered anywhere). */
export function createGuild(
  state: GuildSocialState,
  input: { name: string; tag: string; bannerId: string },
  now: Date = new Date(),
): GuildSocialResult {
  return setGuild(state, input, 'created', now);
}

/** Join by name/tag locally. No server checks the guild exists — the shell
 *  simply records the membership label on this device. */
export function joinGuild(
  state: GuildSocialState,
  input: { name: string; tag: string; bannerId: string },
  now: Date = new Date(),
): GuildSocialResult {
  return setGuild(state, input, 'joined', now);
}

export function leaveGuild(state: GuildSocialState): GuildSocialResult {
  const clean = sanitizeGuildSocial(state);
  if (!clean.guild) return { state: clean, error: 'You are not in a guild on this device.' };
  return { state: { ...clean, guild: null }, error: null };
}

export function setGuildBanner(state: GuildSocialState, bannerId: string): GuildSocialResult {
  const clean = sanitizeGuildSocial(state);
  if (!clean.guild) return { state: clean, error: 'Join or create a guild before choosing a banner.' };
  return {
    state: { ...clean, guild: { ...clean.guild, bannerId: guildBanner(bannerId).id } },
    error: null,
  };
}

export function addFriend(
  state: GuildSocialState,
  rawName: string,
  now: Date = new Date(),
): GuildSocialResult {
  const clean = sanitizeGuildSocial(state);
  const name = cleanSocialName(rawName, FRIEND_NAME_MAX);
  if (name.length < FRIEND_NAME_MIN) {
    return { state: clean, error: `Friend name needs at least ${FRIEND_NAME_MIN} characters.` };
  }
  if (clean.friends.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
    return { state: clean, error: `${name} is already on your local friends list.` };
  }
  if (clean.friends.length >= MAX_FRIENDS) {
    return { state: clean, error: `Friends list is full (${MAX_FRIENDS} names on this device).` };
  }
  return {
    error: null,
    state: {
      ...clean,
      friends: [...clean.friends, { id: friendId(name), name, addedAt: now.toISOString() }],
    },
  };
}

export function removeFriend(state: GuildSocialState, id: string): GuildSocialResult {
  const clean = sanitizeGuildSocial(state);
  const friends = clean.friends.filter((f) => f.id !== id);
  if (friends.length === clean.friends.length) {
    return { state: clean, error: 'That friend is not on your local list.' };
  }
  return { state: { ...clean, friends }, error: null };
}

// --- Derived guild level / contribution (display only) ---------------------

export interface GuildRecordInputs {
  arenaHighestCleared: number;
  arenaWins: number;
  bossRushBestBossesCleared: number;
  bossRushClears: number;
  achievementCount: number;
  prestigeTier: number;
  highestLevel: number;
  dailyTotalClaims: number;
}

export interface GuildContributionRow {
  id: string;
  label: string;
  points: number;
}

export interface GuildContribution {
  points: number;
  level: number;
  /** Points needed for the next level, or null at the display cap. */
  nextLevelAt: number | null;
  /** 0..1 progress through the current level band. */
  progress: number;
  breakdown: GuildContributionRow[];
}

/** Cumulative contribution points at which each guild level starts. */
export const GUILD_LEVEL_THRESHOLDS = [0, 50, 120, 250, 450, 700, 1000, 1400, 1900, 2500];

function capped(value: unknown, max: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.floor(n)) : 0;
}

/**
 * Contribution is a transparent, capped read-out of records already on
 * this device — never stored in the guild slot, so editing/importing the
 * slot cannot change it, and it buys/unlocks nothing.
 */
export function guildContribution(records: GuildRecordInputs): GuildContribution {
  const breakdown: GuildContributionRow[] = [
    { id: 'arena-rungs', label: 'Arena rungs cleared', points: capped(records.arenaHighestCleared, 50) * 15 },
    { id: 'arena-wins', label: 'Arena wins', points: capped(records.arenaWins, 100) },
    { id: 'boss-rush-best', label: 'Boss Rush best bosses', points: capped(records.bossRushBestBossesCleared, 50) * 10 },
    { id: 'boss-rush-clears', label: 'Boss Rush full clears', points: capped(records.bossRushClears, 50) * 5 },
    { id: 'achievements', label: 'Achievements unlocked', points: capped(records.achievementCount, 200) * 5 },
    { id: 'prestige', label: 'New Game+ prestige tier', points: capped(records.prestigeTier, 10) * 25 },
    { id: 'story-level', label: 'Highest story level', points: capped(records.highestLevel, 100) },
    { id: 'daily-claims', label: 'Daily plaques claimed', points: capped(records.dailyTotalClaims, 365) },
  ];
  const points = breakdown.reduce((sum, row) => sum + row.points, 0);
  let level = 1;
  for (let i = 0; i < GUILD_LEVEL_THRESHOLDS.length; i += 1) {
    if (points >= GUILD_LEVEL_THRESHOLDS[i]) level = i + 1;
  }
  const bandStart = GUILD_LEVEL_THRESHOLDS[level - 1];
  const nextLevelAt = level < GUILD_LEVEL_THRESHOLDS.length
    ? GUILD_LEVEL_THRESHOLDS[level]
    : null;
  const progress = nextLevelAt === null
    ? 1
    : Math.min(1, Math.max(0, (points - bandStart) / (nextLevelAt - bandStart)));
  return { points, level, nextLevelAt, progress, breakdown };
}

export function guildSocialSummary(
  state: GuildSocialState,
  contribution?: GuildContribution,
): string {
  const clean = sanitizeGuildSocial(state);
  const friends = clean.friends.length
    ? `${clean.friends.length} local friend${clean.friends.length === 1 ? '' : 's'}`
    : 'no local friends yet';
  if (!clean.guild) return `No guild on this device · ${friends}.`;
  const level = contribution ? ` · guild level ${contribution.level}` : '';
  return `[${clean.guild.tag}] ${clean.guild.name}${level} · ${friends}.`;
}

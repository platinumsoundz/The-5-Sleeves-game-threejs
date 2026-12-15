// Ranks, permissions, achievement-unlocked cheats, owner panel and
// account/multiplayer prep — SHARED DESIGN, mirrored from the 3D game
// (src/ranks-cheats.js). Keep ids, rank order and rules identical in
// both; do not fork divergent systems.
//
// Rank source (prep, NOT live): SmartHub permissions via the Sanctuary
// shared account. The client is NEVER trusted: a rank only counts when a
// server/auth-service has validated the session. The auth endpoint is
// null/disabled and no URL or secret is invented here, so validation
// always fails closed to guest. Offline story needs NO account; an
// account is optional, for cloud saves and multiplayer only.
//
// Cheats are fun, achievement-unlocked, and always labelled CHEAT.
// Vehicles and guns exist ONLY as achievement-unlocked cheats — never as
// canon rewards — and are disabled in ranked/PvP/story-critical play.
// In multiplayer, cheats need the host/owner-set cheat-session flag.
// Any cheat use flags the session cheat-assisted: achievements and
// leaderboards pause for that session (sticky, even after toggling off).
//
// VIP early access covers ONLY cosmetic/QoL cheats/features (flagged
// vipEarlyAccess / kind cosmetic|qol, power:false) and only for a
// server-validated VIP-or-above rank; an unvalidated claim gets nothing.
// Staff help + in-game-money gifts are moderator-and-above, capped,
// cooled-down and audit-logged; gifts are scrap credits only and NEVER
// convert to paid/unified balance (see IN_GAME_CURRENCY).
//
// Canon held: four domains (Wind/Water/Earth/Fire); Dark is a
// Darkness-spirit identity, not a domain; Cipher is never selectable;
// the Rebind stabilises, never fixes. Nothing here grants Sleeve power.

export const RANKS = ['owner', 'admin', 'moderator', 'vip', 'player', 'guest'] as const;
export type Rank = (typeof RANKS)[number];
const RANK_INDEX = new Map<string, number>(RANKS.map((rank, i) => [rank, i]));

// Explicit permission sets (cumulative by rank). VIP is cosmetic/QoL
// only: no power, no moderation. Guest is offline/local only.
export const RANK_PERMISSIONS: Record<Rank, readonly string[]> = {
  guest: ['play.offline', 'cheats.use'],
  player: ['play.offline', 'cheats.use', 'play.online', 'cloud.save',
    'report.create', 'leaderboard.submit', 'help.request'],
  vip: ['play.offline', 'cheats.use', 'play.online', 'cloud.save',
    'report.create', 'leaderboard.submit', 'help.request',
    'cosmetic.vip', 'qol.vip', 'vip.early-access'],
  moderator: ['play.offline', 'cheats.use', 'play.online', 'cloud.save',
    'report.create', 'leaderboard.submit', 'help.request',
    'cosmetic.vip', 'qol.vip', 'vip.early-access',
    'moderation.kick', 'moderation.mute', 'moderation.reports.review',
    'help.respond', 'help.gift.money'],
  admin: ['play.offline', 'cheats.use', 'play.online', 'cloud.save',
    'report.create', 'leaderboard.submit', 'help.request',
    'cosmetic.vip', 'qol.vip', 'vip.early-access',
    'moderation.kick', 'moderation.mute', 'moderation.reports.review',
    'help.respond', 'help.gift.money', 'help.manage',
    'moderation.ban', 'world.controls',
    'rank.grant.moderator', 'rank.grant.vip', 'rank.grant.player',
    'cheat.session.host'],
  owner: ['play.offline', 'cheats.use', 'play.online', 'cloud.save',
    'report.create', 'leaderboard.submit', 'help.request',
    'cosmetic.vip', 'qol.vip', 'vip.early-access',
    'moderation.kick', 'moderation.mute', 'moderation.reports.review',
    'help.respond', 'help.gift.money', 'help.manage',
    'moderation.ban', 'world.controls',
    'rank.grant.owner', 'rank.grant.admin', 'rank.grant.moderator',
    'rank.grant.vip', 'rank.grant.player', 'rank.grant.guest',
    'cheat.session.host', 'owner.panel', 'audit.view'],
};

export function isRank(value: unknown): value is Rank {
  return typeof value === 'string' && RANK_INDEX.has(value);
}

export function rankAtLeast(rank: unknown, minimum: unknown): boolean {
  return isRank(rank) && isRank(minimum)
    && (RANK_INDEX.get(rank) ?? 99) <= (RANK_INDEX.get(minimum) ?? -1);
}

export function permissionsFor(rank: unknown): string[] {
  return isRank(rank) ? [...RANK_PERMISSIONS[rank]] : [...RANK_PERMISSIONS.guest];
}

export function can(rank: unknown, permission: string): boolean {
  return isRank(rank) && RANK_PERMISSIONS[rank].includes(permission);
}

/** Owner grants any rank; admin grants moderator/vip/player only. */
export function canGrantRank(actorRank: unknown, targetRank: unknown): boolean {
  return isRank(targetRank) && can(actorRank, `rank.grant.${targetRank}`);
}

// --- Account / session prep (disabled endpoint, fail-closed) -------------

export interface AccountConfig {
  provider: string;
  endpoint: string | null;
  enabled: boolean;
  sessionValidation: 'server';
  clientTrusted: false;
  offlineStoryRequiresAccount: false;
  accountOptionalFor: readonly string[];
}

export const ACCOUNT_CONFIG: AccountConfig = {
  provider: 'SmartHub permissions via Sanctuary shared account',
  // Null + disabled by construction. A future owner-approved auth service
  // supplies the exact endpoint in owner-controlled config; never invent
  // a URL, never accept one from a link, save bundle or client claim.
  endpoint: null,
  enabled: false,
  sessionValidation: 'server',
  clientTrusted: false,
  offlineStoryRequiresAccount: false,
  accountOptionalFor: ['cloud-saves', 'multiplayer'],
};

export interface SessionClaim {
  serverValidated?: boolean;
  rank?: unknown;
}

export interface ResolvedRank {
  rank: Rank;
  authenticated: boolean;
  reason: string;
}

/**
 * Resolve the effective rank from a session claim. Only a server-validated
 * session counts; anything else fails closed to guest, who can still
 * play offline story.
 */
export function resolveRank(claim: SessionClaim = {}): ResolvedRank {
  if (!claim || claim.serverValidated !== true) {
    return { rank: 'guest', authenticated: false, reason: 'session-not-server-validated' };
  }
  if (!isRank(claim.rank) || claim.rank === 'guest') {
    return { rank: 'player', authenticated: true, reason: 'validated-account-default-player' };
  }
  return { rank: claim.rank, authenticated: true, reason: 'server-validated' };
}

/** Prep shell: always refuses while disabled, before any network call. */
export async function validateSession(
  _claim: SessionClaim = {}, config: AccountConfig = ACCOUNT_CONFIG,
): Promise<{ ok: false; rank: Rank; authenticated: false; error: string }> {
  if (!config?.enabled || !config?.endpoint) {
    return { ok: false, rank: 'guest', authenticated: false, error: 'auth-endpoint-disabled' };
  }
  // Deliberately unimplemented: real validation belongs to the approved
  // SmartHub/Sanctuary auth service. This client never mints its own rank.
  return { ok: false, rank: 'guest', authenticated: false, error: 'auth-not-implemented' };
}

export function accountPrepDescriptor(claim: SessionClaim = {}) {
  const resolved = resolveRank(claim);
  return {
    ...resolved,
    provider: ACCOUNT_CONFIG.provider,
    endpoint: ACCOUNT_CONFIG.endpoint,
    enabled: ACCOUNT_CONFIG.enabled,
    offlineStoryRequiresAccount: false as const,
    cloudSaveAvailable: ACCOUNT_CONFIG.enabled && can(resolved.rank, 'cloud.save'),
    multiplayerAvailable: ACCOUNT_CONFIG.enabled && can(resolved.rank, 'play.online'),
    label: resolved.authenticated
      ? `Signed in via Sanctuary shared account · rank ${resolved.rank}`
      : 'Guest (offline/local) — no account needed for story. '
        + 'Account optional for cloud saves/multiplayer (not connected yet).',
  };
}

/** Cloud-save sync prep: refuses while the endpoint is disabled. */
export async function attemptAccountCloudSync(
  claim: SessionClaim = {}, config: AccountConfig = ACCOUNT_CONFIG,
): Promise<{ ok: false; synced: false; error: string; rank: Rank }> {
  const resolved = resolveRank(claim);
  if (!config?.enabled || !config?.endpoint) {
    return { ok: false, synced: false, error: 'auth-endpoint-disabled', rank: resolved.rank };
  }
  if (!can(resolved.rank, 'cloud.save')) {
    return { ok: false, synced: false, error: 'cloud-save-not-permitted', rank: resolved.rank };
  }
  return { ok: false, synced: false, error: 'cloud-sync-not-implemented', rank: resolved.rank };
}

// --- Cheat registry -------------------------------------------------------
// unlockAnyOf lists equivalent achievement ids from BOTH 3D games (their
// catalogues differ), so one registry serves both without divergence.

export interface CheatEffects {
  gravityScale: number;
  headScale: number;
  rainbowTrail: boolean;
  weatherControl: boolean;
  timeControl: boolean;
  infiniteGlideStamina: boolean;
  companionSpawn: boolean;
  photoFilter: string | null;
  vehicleMode: boolean;
  gunMode: boolean;
  bodyScale: number;
  confettiTrail: boolean;
  lightRadiusScale: number;
  wardrobePreviewAll: boolean;
  mapReveal: boolean;
  moveSpeedScale: number;
  jumpScale: number;
  infiniteSprintStamina: boolean;
  fallDamageScale: number;
  damageTakenScale: number;
  timeScale: number;
  lootMagnetRadius: number;
}

export interface CheatDef {
  id: string;
  category: 'fun' | 'vehicle' | 'gun' | 'cosmetic' | 'qol';
  vipEarlyAccess?: boolean;
  label: string;
  desc: string;
  unlockAnyOf: readonly string[];
  allowedModes: readonly string[];
  effect: Partial<CheatEffects>;
}

const FREE_ROAM = ['free-roam'] as const;
const COSMETIC_MODES = ['free-roam', 'story'] as const;

export const CHEATS: readonly CheatDef[] = [
  { id: 'moon-gravity', category: 'fun', label: 'CHEAT — Moon Gravity',
    desc: 'Floaty low gravity for free-roam exploring. Not a Sleeve power.',
    unlockAnyOf: ['rising', 'sleeve-adept'], allowedModes: FREE_ROAM,
    effect: { gravityScale: 0.35 } },
  { id: 'big-head', category: 'fun', label: 'CHEAT — Big Head',
    desc: 'Oversized head, purely cosmetic.',
    unlockAnyOf: ['first-quest', 'first-steps'], allowedModes: COSMETIC_MODES,
    effect: { headScale: 1.8 } },
  { id: 'rainbow-trail', category: 'cosmetic', vipEarlyAccess: true, label: 'CHEAT — Rainbow Trail',
    desc: 'A rainbow trail behind you. Cosmetic only.',
    unlockAnyOf: ['landmarks', 'wall-runner'], allowedModes: COSMETIC_MODES,
    effect: { rainbowTrail: true } },
  { id: 'weather-time-control', category: 'fun', label: 'CHEAT — Weather & Time Control',
    desc: 'Pick free-roam weather and time of day. Story weather/time is untouched.',
    unlockAnyOf: ['five-channels', 'pylons'], allowedModes: FREE_ROAM,
    effect: { weatherControl: true, timeControl: true } },
  { id: 'infinite-glide-stamina', category: 'fun', label: 'CHEAT — Infinite Glide Stamina',
    desc: 'Gliding drains no stamina in free-roam.',
    unlockAnyOf: ['perfect-parry', 'combo-5'], allowedModes: FREE_ROAM,
    effect: { infiniteGlideStamina: true } },
  { id: 'companion-spawn', category: 'fun', label: 'CHEAT — Companion Spawn',
    desc: 'Spawn a free-roam companion on demand. Never Cipher, never a domain.',
    unlockAnyOf: ['held-together', 'boss'], allowedModes: FREE_ROAM,
    effect: { companionSpawn: true } },
  { id: 'photo-filters', category: 'cosmetic', vipEarlyAccess: true, label: 'CHEAT — Photo Filters',
    desc: 'Silly full-screen colour filters for screenshots.',
    unlockAnyOf: ['caches', 'arena-win'], allowedModes: COSMETIC_MODES,
    effect: { photoFilter: 'rainbow' } },
  { id: 'cheat-vehicle', category: 'vehicle', label: 'CHEAT — Cheat Vehicle',
    desc: 'Spawn a cheat vehicle in free-roam. A cheat toy, not a canon reward or story vehicle.',
    unlockAnyOf: ['road-held', 'hostiles-25'], allowedModes: FREE_ROAM,
    effect: { vehicleMode: true } },
  { id: 'cheat-gun', category: 'gun', label: 'CHEAT — Cheat Gun',
    desc: 'A labelled cheat gun for free-roam target fun. Not canon, not a Sleeve weapon.',
    unlockAnyOf: ['boss-rush-clear', 'stabilised'], allowedModes: FREE_ROAM,
    effect: { gunMode: true } },
  { id: 'tiny-mode', category: 'cosmetic', vipEarlyAccess: true, label: 'CHEAT — Tiny Mode',
    desc: 'Shrink to pocket size. Cosmetic only.',
    unlockAnyOf: ['first-quest', 'first-steps'], allowedModes: COSMETIC_MODES,
    effect: { bodyScale: 0.6 } },
  { id: 'confetti-trail', category: 'cosmetic', vipEarlyAccess: true, label: 'CHEAT — Confetti Trail',
    desc: 'Confetti bursts as you move. Cosmetic only.',
    unlockAnyOf: ['caches', 'arena-win'], allowedModes: COSMETIC_MODES,
    effect: { confettiTrail: true } },
  { id: 'lantern-glow', category: 'qol', vipEarlyAccess: true, label: 'CHEAT — Lantern Glow',
    desc: 'A wider personal light radius for exploring. No Sleeve power.',
    unlockAnyOf: ['landmarks', 'wall-runner'], allowedModes: COSMETIC_MODES,
    effect: { lightRadiusScale: 1.8 } },
  { id: 'wardrobe-preview', category: 'qol', vipEarlyAccess: true, label: 'CHEAT — Wardrobe Preview',
    desc: 'Preview every cosmetic in the wardrobe. Preview only — nothing is granted or kept.',
    unlockAnyOf: ['questing', 'combo-5'], allowedModes: COSMETIC_MODES,
    effect: { wardrobePreviewAll: true } },
  { id: 'map-reveal', category: 'qol', vipEarlyAccess: true, label: 'CHEAT — Map Reveal',
    desc: 'Reveal the free-roam map for exploring. Story discovery is untouched.',
    unlockAnyOf: ['new-region', 'hostiles-down'], allowedModes: FREE_ROAM,
    effect: { mapReveal: true } },
  { id: 'super-speed', category: 'fun', label: 'CHEAT — Super Speed',
    desc: 'Run much faster in free-roam. Not a Wind ability.',
    unlockAnyOf: ['seasoned', 'sleeve-adept'], allowedModes: FREE_ROAM,
    effect: { moveSpeedScale: 1.6 } },
  { id: 'super-jump', category: 'fun', label: 'CHEAT — Super Jump',
    desc: 'Leap far higher in free-roam.',
    unlockAnyOf: ['tower-entered', 'wall-runner'], allowedModes: FREE_ROAM,
    effect: { jumpScale: 1.8 } },
  { id: 'infinite-sprint', category: 'fun', label: 'CHEAT — Infinite Sprint',
    desc: 'Sprinting drains no stamina in free-roam.',
    unlockAnyOf: ['raider-bane', 'hostiles-down'], allowedModes: FREE_ROAM,
    effect: { infiniteSprintStamina: true } },
  { id: 'no-fall-damage', category: 'fun', label: 'CHEAT — No Fall Damage',
    desc: 'Falls never hurt in free-roam.',
    unlockAnyOf: ['perfect-parry', 'combo-5'], allowedModes: FREE_ROAM,
    effect: { fallDamageScale: 0 } },
  { id: 'invulnerable', category: 'fun', label: 'CHEAT — Invulnerable',
    desc: 'Take no damage in free-roam. Never in ranked/PvP/story-critical play.',
    unlockAnyOf: ['boss-rush-clear', 'boss'], allowedModes: FREE_ROAM,
    effect: { damageTakenScale: 0 } },
  { id: 'slow-motion', category: 'fun', label: 'CHEAT — Slow Motion',
    desc: 'Free-roam runs at half speed for screenshots and silliness.',
    unlockAnyOf: ['spar-won', 'arena-win'], allowedModes: FREE_ROAM,
    effect: { timeScale: 0.5 } },
  { id: 'loot-magnet', category: 'qol', label: 'CHEAT — Loot Magnet',
    desc: 'Nearby free-roam salvage drifts to you. Grants no currency by itself.',
    unlockAnyOf: ['caches', 'hostiles-25'], allowedModes: FREE_ROAM,
    effect: { lootMagnetRadius: 8 } },
  { id: 'zero-gravity', category: 'fun', label: 'CHEAT — Zero Gravity',
    desc: 'Almost no gravity in free-roam. Not a Sleeve power.',
    unlockAnyOf: ['first-link', 'stabilised'], allowedModes: FREE_ROAM,
    effect: { gravityScale: 0.08 } },
];

const CHEAT_BY_ID = new Map(CHEATS.map((row) => [row.id, row]));
export function cheatById(id: string): CheatDef | null {
  return CHEAT_BY_ID.get(id) || null;
}

export const CHEAT_VEHICLES = [
  { id: 'cheat-buggy', label: 'CHEAT vehicle — Buggy', maxSpeed: 14, acceleration: 7, turnRate: 1.6 },
  { id: 'cheat-hover-scooter', label: 'CHEAT vehicle — Hover Scooter', maxSpeed: 12, acceleration: 8, turnRate: 2.1 },
] as const;

export const CHEAT_GUNS = [
  { id: 'cheat-pulse-gun', label: 'CHEAT gun — Pulse Gun', damage: 12, pellets: 1, cooldownMs: 220, range: 40 },
  { id: 'cheat-scatter-gun', label: 'CHEAT gun — Scatter Gun', damage: 7, pellets: 5, cooldownMs: 650, range: 18 },
] as const;

export const CHEAT_BLOCKED_MODES = ['ranked', 'pvp', 'story-critical'] as const;

export type IdInput = readonly string[] | Set<string> | Record<string, unknown> | null | undefined;

function idSet(raw: IdInput): Set<string> {
  if (Array.isArray(raw)) return new Set(raw.filter((id) => typeof id === 'string'));
  if (raw instanceof Set) return new Set([...raw].filter((id) => typeof id === 'string'));
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    return new Set(Object.keys(record).filter((id) => record[id] !== undefined && record[id] !== false));
  }
  return new Set();
}

export function isCheatUnlocked(cheatId: string, unlockedAchievementIds: IdInput): boolean {
  const cheat = cheatById(cheatId);
  if (!cheat) return false;
  const unlocked = idSet(unlockedAchievementIds);
  return cheat.unlockAnyOf.some((id) => unlocked.has(id));
}

export function unlockedCheats(unlockedAchievementIds: IdInput): string[] {
  return CHEATS.filter((cheat) => isCheatUnlocked(cheat.id, unlockedAchievementIds)).map((c) => c.id);
}

/**
 * VIP early access: ONLY cosmetic/QoL cheats flagged vipEarlyAccess, and
 * only for a server-validated VIP-or-above rank (moderator/admin/owner
 * inherit it). An unvalidated client claim gets nothing (fail-closed).
 * It never unlocks power/vehicle/gun cheats and never bypasses mode or
 * multiplayer cheat-session rules.
 */
export function hasVipEarlyAccess(cheatId: string, rank: unknown, rankServerValidated: unknown): boolean {
  const cheat = cheatById(cheatId);
  return Boolean(cheat?.vipEarlyAccess)
    && (cheat?.category === 'cosmetic' || cheat?.category === 'qol')
    && rankServerValidated === true
    && can(rank, 'vip.early-access');
}

/** How a player can reach a cheat: achievement, VIP early access, or neither. */
export function cheatAccess(cheatId: string, context: CheatContext = {}) {
  const unlocked = isCheatUnlocked(cheatId, context.unlockedAchievementIds);
  const vipEarlyAccess = hasVipEarlyAccess(
    cheatId, context.rank, context.rankServerValidated);
  return { unlocked, vipEarlyAccess, accessible: unlocked || vipEarlyAccess };
}

export function accessibleCheats(context: CheatContext = {}): string[] {
  return CHEATS.filter((cheat) => cheatAccess(cheat.id, context).accessible)
    .map((cheat) => cheat.id);
}

// --- VIP early-access features (cosmetic/QoL only, never power) -----------

export const VIP_EARLY_ACCESS_FEATURES = [
  { id: 'early-cosmetic-cheats', kind: 'cosmetic', label: 'Early cosmetic/QoL cheats',
    desc: 'Use flagged cosmetic/QoL cheats before earning their achievement. Everyone else unlocks them by achievement.' },
  { id: 'photo-filter-pack', kind: 'cosmetic', label: 'Photo filter pack (early)',
    desc: 'New screenshot filters during their early-access window.' },
  { id: 'trail-colours', kind: 'cosmetic', label: 'Trail colours (early)',
    desc: 'Extra trail colour choices during their early-access window.' },
  { id: 'menu-themes', kind: 'cosmetic', label: 'Menu themes (early)',
    desc: 'Extra menu background/theme choices during their early-access window.' },
  { id: 'extra-preset-slots', kind: 'qol', label: 'Extra cosmetic preset slots',
    desc: 'Two extra saved cosmetic/appearance preset slots. No stats, no loadout power.' },
  { id: 'minimap-zoom-presets', kind: 'qol', label: 'Minimap zoom presets (early)',
    desc: 'Saved minimap zoom presets during their early-access window.' },
].map((row) => ({ ...row, power: false as const, moderation: false as const, earlyAccessRank: 'vip' as const }));

const VIP_FEATURE_BY_ID = new Map(VIP_EARLY_ACCESS_FEATURES.map((row) => [row.id, row]));

/**
 * Feature access by release phase. 'early': server-validated VIP-or-above
 * only. 'general': open to every rank (guest included, offline cosmetic).
 * Unknown feature/phase fails closed. VIP never grants power/moderation.
 */
export interface VipFeatureContext {
  rank?: unknown; rankServerValidated?: boolean; phase?: string;
}

export function evaluateVipFeature(featureId: string, context: VipFeatureContext = {}) {
  const feature = VIP_FEATURE_BY_ID.get(featureId);
  if (!feature) return { allowed: false, reason: 'unknown-feature' };
  if (context.phase === 'general') return { allowed: true, reason: 'general-release', feature };
  if (context.phase !== 'early') return { allowed: false, reason: 'unknown-phase' };
  if (context.rankServerValidated !== true) {
    return { allowed: false, reason: 'rank-not-server-validated' };
  }
  if (!can(context.rank, 'vip.early-access')) {
    return { allowed: false, reason: 'vip-early-access-required' };
  }
  return { allowed: true, reason: 'vip-early-access', feature };
}

export function vipFeatureAccess(context: VipFeatureContext = {}) {
  return VIP_EARLY_ACCESS_FEATURES.map((feature) => ({
    id: feature.id, kind: feature.kind, label: feature.label,
    allowed: evaluateVipFeature(feature.id, context).allowed,
  }));
}

export interface CheatContext {
  mode?: string;
  multiplayer?: boolean;
  cheatSessionFlag?: boolean;
  cheatSessionFlagSetByHost?: boolean;
  cheatSessionFlagSetByRank?: unknown;
  unlockedAchievementIds?: IdInput;
  rank?: unknown;
  rankServerValidated?: boolean;
}

/**
 * Decide whether a cheat may be used. Multiplayer cheats need the
 * cheat-session flag set by the host or an owner; a flag claimed by
 * anyone else is ignored (fail-closed).
 */
export function evaluateCheatUse(
  cheatId: string, context: CheatContext = {},
): { allowed: boolean; reason: string; unlockAnyOf?: string[] } {
  const cheat = cheatById(cheatId);
  if (!cheat) return { allowed: false, reason: 'unknown-cheat' };
  const mode = typeof context.mode === 'string' ? context.mode : 'free-roam';
  if ((CHEAT_BLOCKED_MODES as readonly string[]).includes(mode)) {
    return { allowed: false, reason: `cheats-disabled-in-${mode}` };
  }
  const access = cheatAccess(cheatId, context);
  if (!access.accessible) {
    return { allowed: false, reason: 'achievement-not-unlocked', unlockAnyOf: [...cheat.unlockAnyOf] };
  }
  if (context.multiplayer === true || mode === 'multiplayer') {
    const flagOk = context.cheatSessionFlag === true
      && (context.cheatSessionFlagSetByHost === true
        || context.cheatSessionFlagSetByRank === 'owner');
    if (!flagOk) return { allowed: false, reason: 'multiplayer-needs-host-or-owner-cheat-session' };
    return { allowed: true, reason: 'multiplayer-cheat-session' };
  }
  if (!cheat.allowedModes.includes(mode)) {
    return { allowed: false, reason: `cheat-not-allowed-in-${mode}` };
  }
  return { allowed: true, reason: access.unlocked ? 'unlocked' : 'vip-early-access' };
}

export interface CheatSession {
  toggle: (cheatId: string, on?: boolean, ctx?: CheatContext) =>
    { ok: boolean; reason?: string; active: string[]; cheatAssisted: boolean };
  /** Latch cheat-assisted from outside the toggle path (dev codes). */
  markCheatAssisted: () => void;
  isActive: (cheatId: string) => boolean;
  activeIds: () => string[];
  effects: () => CheatEffects;
  readonly cheatAssisted: boolean;
  readonly achievementsPaused: boolean;
  readonly leaderboardsPaused: boolean;
  snapshot: () => {
    active: string[]; cheatAssisted: boolean;
    achievementsPaused: boolean; leaderboardsPaused: boolean; label: string;
  };
}

/** Cheat session: enabling any cheat pauses achievements/leaderboards. */
export function createCheatSession(context: CheatContext = {}): CheatSession {
  const active = new Set<string>();
  let cheatAssisted = false;
  return {
    toggle(cheatId, on, toggleContext = {}) {
      if (on === false || (on === undefined && active.has(cheatId))) {
        active.delete(cheatId);
        return { ok: true, active: [...active], cheatAssisted };
      }
      const verdict = evaluateCheatUse(cheatId, { ...context, ...toggleContext });
      if (!verdict.allowed) {
        return { ok: false, reason: verdict.reason, active: [...active], cheatAssisted };
      }
      active.add(cheatId);
      cheatAssisted = true; // sticky
      return { ok: true, active: [...active], cheatAssisted };
    },
    markCheatAssisted() { cheatAssisted = true; },
    isActive: (cheatId) => active.has(cheatId),
    activeIds: () => [...active],
    effects: () => cheatEffects([...active]),
    get cheatAssisted() { return cheatAssisted; },
    get achievementsPaused() { return cheatAssisted; },
    get leaderboardsPaused() { return cheatAssisted; },
    snapshot() {
      return {
        active: [...active], cheatAssisted,
        achievementsPaused: cheatAssisted, leaderboardsPaused: cheatAssisted,
        label: cheatAssisted ? 'CHEAT-ASSISTED SESSION — achievements/leaderboards paused' : '',
      };
    },
  };
}

/** Combined effect descriptor the engines consume each frame. */
export function cheatEffects(activeIds: IdInput): CheatEffects {
  const effects: CheatEffects = {
    gravityScale: 1, headScale: 1, rainbowTrail: false,
    weatherControl: false, timeControl: false, infiniteGlideStamina: false,
    companionSpawn: false, photoFilter: null, vehicleMode: false, gunMode: false,
    bodyScale: 1, confettiTrail: false, lightRadiusScale: 1,
    wardrobePreviewAll: false, mapReveal: false, moveSpeedScale: 1,
    jumpScale: 1, infiniteSprintStamina: false, fallDamageScale: 1,
    damageTakenScale: 1, timeScale: 1, lootMagnetRadius: 0,
  };
  for (const id of idSet(activeIds)) {
    const cheat = cheatById(id);
    if (cheat) Object.assign(effects, cheat.effect);
  }
  return effects;
}

export interface CheatVehicleState {
  vehicleId?: string; x?: number; z?: number; yaw?: number; speed?: number;
}

/** Pure cheat-vehicle step (free-roam toy physics, shared by both games). */
export function stepCheatVehicle(
  state: CheatVehicleState, input: { throttle?: number; steer?: number } = {}, dt = 0,
) {
  const vehicle = CHEAT_VEHICLES.find((v) => v.id === state?.vehicleId) || CHEAT_VEHICLES[0];
  const step = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
  const throttle = Math.max(-1, Math.min(1, Number(input.throttle) || 0));
  const steer = Math.max(-1, Math.min(1, Number(input.steer) || 0));
  let speed = Number(state?.speed) || 0;
  speed += throttle * vehicle.acceleration * step;
  if (!throttle) speed *= Math.max(0, 1 - 1.6 * step);
  speed = Math.max(-vehicle.maxSpeed * 0.4, Math.min(vehicle.maxSpeed, speed));
  const yaw = (Number(state?.yaw) || 0) + steer * vehicle.turnRate * step
    * Math.min(1, Math.abs(speed) / 3) * (speed < 0 ? -1 : 1);
  return {
    vehicleId: vehicle.id, label: vehicle.label, cheat: true as const,
    x: (Number(state?.x) || 0) + Math.sin(yaw) * speed * step,
    z: (Number(state?.z) || 0) + Math.cos(yaw) * speed * step,
    yaw, speed,
  };
}

/** Pure cheat-gun fire gate: cooldown only, labelled cheat, no canon stats. */
export function fireCheatGun(
  state: { gunId?: string; lastFiredAt?: number }, nowMs = Date.now(),
) {
  const gun = CHEAT_GUNS.find((g) => g.id === state?.gunId) || CHEAT_GUNS[0];
  const last = Number(state?.lastFiredAt) || 0;
  if (nowMs - last < gun.cooldownMs) {
    return { fired: false, reason: 'cooldown', gunId: gun.id, label: gun.label, cheat: true as const, lastFiredAt: last };
  }
  return {
    fired: true, gunId: gun.id, label: gun.label, cheat: true as const,
    damage: gun.damage, pellets: gun.pellets, range: gun.range, lastFiredAt: nowMs,
  };
}

// --- Owner panel + audit log ----------------------------------------------

export const OWNER_PANEL_ACTIONS = [
  'rank.grant', 'moderation.kick', 'moderation.mute', 'moderation.ban',
  'moderation.reports.review', 'world.controls', 'cheat.session.host',
  'help.respond', 'help.gift.money', 'help.manage', 'audit.view',
] as const;

/** Owner panel descriptor: visible ONLY to owner, hidden otherwise. */
export function ownerPanelDescriptor(rank: unknown) {
  if (rank !== 'owner') return { visible: false, actions: [] as string[], auditLog: [] as AuditEntry[] };
  return { visible: true, title: 'OWNER PANEL', actions: [...OWNER_PANEL_ACTIONS] };
}

export interface AuditEntry {
  at: number; actorRank: Rank; action: string; target: string; detail: string; ok: boolean;
}

export interface AuditLog {
  append: (entry: Partial<AuditEntry>) => AuditEntry;
  list: (rank: unknown) => AuditEntry[];
  readonly size: number;
}

export function createAuditLog(limit = 200): AuditLog {
  const entries: AuditEntry[] = [];
  return {
    append(entry) {
      const clean: AuditEntry = {
        at: Number.isFinite(entry?.at) ? (entry.at as number) : Date.now(),
        actorRank: isRank(entry?.actorRank) ? entry.actorRank : 'guest',
        action: typeof entry?.action === 'string' ? entry.action.slice(0, 64) : 'unknown',
        target: typeof entry?.target === 'string' ? entry.target.slice(0, 64) : '',
        detail: typeof entry?.detail === 'string' ? entry.detail.slice(0, 160) : '',
        ok: entry?.ok === true,
      };
      entries.push(clean);
      if (entries.length > limit) entries.splice(0, entries.length - limit);
      return clean;
    },
    list(rank) {
      return can(rank, 'audit.view') ? entries.map((e) => ({ ...e })) : [];
    },
    get size() { return entries.length; },
  };
}

/**
 * Grant a rank (prep: intent + audit; the server/auth-service persists).
 * Denied grants are audited too.
 */
export function grantRank(
  actorRank: unknown, targetId: unknown, targetRank: unknown, auditLog?: AuditLog,
) {
  const ok = canGrantRank(actorRank, targetRank)
    && typeof targetId === 'string' && targetId.length > 0;
  auditLog?.append({
    actorRank: isRank(actorRank) ? actorRank : 'guest',
    action: 'rank.grant', target: String(targetId || ''),
    detail: `grant ${String(targetRank)}`, ok,
  });
  return ok
    ? { ok: true, targetId: targetId as string, rank: targetRank as Rank, persisted: false, note: 'prep: server must persist' }
    : { ok: false, reason: 'grant-not-permitted', persisted: false };
}

/** Moderation/world-control intent, permission-checked and audited. */
export function moderationAction(
  actorRank: unknown, action: string, targetId: unknown, auditLog?: AuditLog,
) {
  const permission = ({
    kick: 'moderation.kick', mute: 'moderation.mute', ban: 'moderation.ban',
    'reports-review': 'moderation.reports.review', 'world-controls': 'world.controls',
  } as Record<string, string>)[action];
  const ok = Boolean(permission) && can(actorRank, permission);
  auditLog?.append({
    actorRank: isRank(actorRank) ? actorRank : 'guest',
    action: `moderation.${String(action)}`, target: String(targetId || ''), ok,
  });
  return ok
    ? { ok: true, action, targetId: targetId as string, enforcedBy: 'server', note: 'prep: intent only' }
    : { ok: false, reason: 'not-permitted' };
}

// --- Staff help queue + in-game-money gifts (admin/mod help) --------------
// Moderator-and-above help players (claim/escalate/resolve) and may gift
// IN-GAME money only: scrap credits, the local earnable currency. Gifts
// NEVER convert to paid currency or the unified Sanctuary/Guild/SmartHub
// balance, are capped per gift/recipient/actor per UTC day, cooled down,
// reason-coded, idempotent and audit-logged (denied attempts too). Every
// staff action needs a server-validated rank; unvalidated claims and
// VIP/player/guest fail closed. Prep only: the server persists/applies.

export const IN_GAME_CURRENCY = {
  id: 'scrap-credits',
  label: 'Scrap credits (in-game only)',
  paidConversion: false,
  convertibleToPaid: false,
  unifiedBalance: false,
  note: 'Earned and spent in-game only. Never converts to paid currency '
    + 'or the unified balance, in either direction.',
} as const;

export const GIFT_REASON_CODES = [
  'stuck-compensation', 'lost-progress', 'event-prize', 'goodwill',
] as const;

// Caps sized to the local economy (quest rewards are ~10-25 credits).
export const GIFT_CAPS: Partial<Record<Rank, GiftCaps>> = {
  moderator: {
    perGift: 50, perRecipientPerDay: 100, perActorPerDay: 250, cooldownMs: 5 * 60 * 1000,
  },
  admin: {
    perGift: 200, perRecipientPerDay: 400, perActorPerDay: 1000, cooldownMs: 2 * 60 * 1000,
  },
  owner: {
    perGift: 1000, perRecipientPerDay: 2000, perActorPerDay: 5000, cooldownMs: 30 * 1000,
  },
};

export function giftCapsFor(rank: unknown): GiftCaps | null {
  return isRank(rank) && GIFT_CAPS[rank] ? { ...GIFT_CAPS[rank] } : null;
}

/** Staff help panel descriptor: moderator-and-above only, hidden otherwise. */
export function staffHelpDescriptor(rank: unknown, rankServerValidated: unknown) {
  if (rankServerValidated !== true || !can(rank, 'help.respond')) {
    return { visible: false, actions: [], giftCaps: null, currency: IN_GAME_CURRENCY };
  }
  const actions = ['help.claim', 'help.escalate', 'help.resolve', 'help.gift.money'];
  if (can(rank, 'help.manage')) actions.push('help.manage');
  return {
    visible: true, title: 'STAFF HELP', actions,
    giftCaps: giftCapsFor(rank), currency: IN_GAME_CURRENCY,
    note: 'Gifts are scrap credits (in-game only), capped, cooled down and '
      + 'audit-logged. They never convert to paid/unified balance.',
  };
}

export const HELP_CATEGORIES = [
  'stuck', 'lost-progress', 'harassment', 'bug', 'other',
] as const;
export const HELP_LIMITS = {
  maxOpenPerPlayer: 3, requestCooldownMs: 60 * 1000, maxMessageLength: 280,
} as const;

function cleanId(value: unknown): string {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim().slice(0, 64) : '';
}
function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
function staffGate(rank: unknown, rankServerValidated: unknown, permission: string): string | null {
  if (rankServerValidated !== true) return 'rank-not-server-validated';
  if (!can(rank, permission)) return 'not-permitted';
  return null;
}

/**
 * Help-ticket queue (prep shell; server persists). Players with a
 * server-validated account request help; moderator+ claim/resolve,
 * escalated tickets need admin+ (help.manage) to claim/resolve. Ticket
 * messages never enter the audit log.
 */
export interface GiftCaps {
  perGift: number; perRecipientPerDay: number; perActorPerDay: number; cooldownMs: number;
}

export interface HelpTicket {
  id: string; playerId: string; category: string; message: string;
  status: 'open' | 'claimed' | 'escalated' | 'resolved';
  claimedBy: string; createdAt: number; updatedAt: number; resolution: string;
}

export interface HelpRequestInput {
  playerId?: unknown; playerRank?: unknown; rankServerValidated?: boolean;
  category?: string; message?: unknown; at?: number;
}

export interface HelpActionInput {
  ticketId?: string; actorId?: unknown; actorRank?: unknown;
  rankServerValidated?: boolean; resolution?: unknown; at?: number;
}

export function createHelpQueue({ auditLog }: { auditLog?: AuditLog } = {}) {
  const tickets: HelpTicket[] = [];
  let sequence = 0;
  const audit = (actorRank: unknown, action: string, target: string, ok: boolean, detail = '') => auditLog?.append({
    actorRank: isRank(actorRank) ? actorRank : 'guest', action, target, detail, ok,
  });
  const find = (id?: string) => tickets.find((ticket) => ticket.id === id) || null;
  return {
    request({ playerId, playerRank, rankServerValidated, category, message, at = Date.now() }: HelpRequestInput = {}) {
      const id = cleanId(playerId);
      const text = cleanText(message, HELP_LIMITS.maxMessageLength);
      const gate = staffGate(playerRank, rankServerValidated, 'help.request');
      if (gate) return { ok: false, reason: gate };
      if (!id) return { ok: false, reason: 'invalid-player' };
      if (!(HELP_CATEGORIES as readonly string[]).includes(category || '')) return { ok: false, reason: 'unknown-category' };
      if (text.length < 3) return { ok: false, reason: 'message-too-short' };
      const mine = tickets.filter((ticket) => ticket.playerId === id);
      if (mine.filter((ticket) => ticket.status !== 'resolved').length
        >= HELP_LIMITS.maxOpenPerPlayer) {
        return { ok: false, reason: 'too-many-open-tickets' };
      }
      const last = mine.reduce((max, ticket) => Math.max(max, ticket.createdAt), 0);
      if (mine.length && at - last < HELP_LIMITS.requestCooldownMs) {
        return { ok: false, reason: 'request-cooldown', retryAfterMs: HELP_LIMITS.requestCooldownMs - (at - last) };
      }
      sequence += 1;
      const ticket: HelpTicket = {
        id: `help-${sequence}`, playerId: id, category: category as string, message: text,
        status: 'open', claimedBy: '', createdAt: at, updatedAt: at, resolution: '',
      };
      tickets.push(ticket);
      return { ok: true, ticket: { ...ticket } };
    },
    claim({ ticketId, actorId, actorRank, rankServerValidated, at = Date.now() }: HelpActionInput = {}) {
      const ticket = find(ticketId);
      const gate = staffGate(actorRank, rankServerValidated, 'help.respond');
      const ok = !gate && Boolean(ticket) && Boolean(cleanId(actorId))
        && (ticket?.status === 'open'
          || (ticket?.status === 'escalated' && can(actorRank, 'help.manage')));
      audit(actorRank, 'help.claim', String(ticketId || ''), ok);
      if (!ok || !ticket) return { ok: false, reason: gate || 'ticket-not-claimable' };
      ticket.status = 'claimed'; ticket.claimedBy = cleanId(actorId); ticket.updatedAt = at;
      return { ok: true, ticket: { ...ticket } };
    },
    escalate({ ticketId, actorId, actorRank, rankServerValidated, at = Date.now() }: HelpActionInput = {}) {
      const ticket = find(ticketId);
      const gate = staffGate(actorRank, rankServerValidated, 'help.respond');
      const ok = !gate && Boolean(ticket) && ticket?.status !== 'resolved'
        && ticket?.status !== 'escalated'
        && (ticket?.claimedBy === cleanId(actorId) || can(actorRank, 'help.manage')
          || ticket?.status === 'open');
      audit(actorRank, 'help.escalate', String(ticketId || ''), ok);
      if (!ok || !ticket) return { ok: false, reason: gate || 'ticket-not-escalatable' };
      ticket.status = 'escalated'; ticket.claimedBy = ''; ticket.updatedAt = at;
      return { ok: true, ticket: { ...ticket } };
    },
    resolve({ ticketId, actorId, actorRank, rankServerValidated, resolution = '', at = Date.now() }: HelpActionInput = {}) {
      const ticket = find(ticketId);
      const gate = staffGate(actorRank, rankServerValidated, 'help.respond');
      const ok = !gate && Boolean(ticket) && ticket?.status !== 'resolved'
        && (can(actorRank, 'help.manage')
          || (ticket?.status === 'claimed' && ticket.claimedBy === cleanId(actorId)));
      audit(actorRank, 'help.resolve', String(ticketId || ''), ok);
      if (!ok || !ticket) return { ok: false, reason: gate || 'ticket-not-resolvable-by-actor' };
      ticket.status = 'resolved'; ticket.updatedAt = at;
      ticket.resolution = cleanText(resolution, HELP_LIMITS.maxMessageLength);
      return { ok: true, ticket: { ...ticket } };
    },
    list(rank: unknown, rankServerValidated: unknown): HelpTicket[] {
      if (staffGate(rank, rankServerValidated, 'help.respond')) return [];
      return tickets.map((ticket) => ({ ...ticket }));
    },
    snapshot() {
      const counts = { open: 0, claimed: 0, escalated: 0, resolved: 0 };
      for (const ticket of tickets) counts[ticket.status] += 1;
      return { total: tickets.length, ...counts };
    },
  };
}

/**
 * Gift ledger for in-game scrap credits. Enforces rank caps, per-day
 * recipient/actor caps (UTC), per-actor cooldown, reason codes, no
 * self-gifts, no guest recipients, no paid/unified currency, and
 * idempotency keys. Every attempt is audit-logged. The server is the
 * authority that would persist and apply a gift (persisted: false).
 */
export interface GiftInput {
  actorId?: unknown; actorRank?: unknown; rankServerValidated?: boolean;
  recipientId?: unknown; recipientRank?: unknown; amount?: unknown;
  currency?: string; reasonCode?: string; ticketId?: unknown;
  idempotencyKey?: unknown; at?: number;
}

export interface GiftReceipt {
  ok: true; actorId: string; actorRank: Rank; recipientId: string;
  recipientRank: Rank; amount: number; currency: string; reasonCode: string;
  ticketId: string; at: number; duplicate: boolean; paidConversion: false;
  convertibleToPaid: false; unifiedBalance: false; persisted: false; note: string;
}

export function createGiftLedger({ auditLog }: { auditLog?: AuditLog } = {}) {
  const gifts: GiftReceipt[] = [];
  const byIdempotencyKey = new Map<string, GiftReceipt>();
  const dayKey = (at: number) => new Date(at).toISOString().slice(0, 10);
  const sumDay = (at: number, pick: (gift: GiftReceipt) => boolean) => gifts
    .filter((gift) => dayKey(gift.at) === dayKey(at) && pick(gift))
    .reduce((total, gift) => total + gift.amount, 0);
  return {
    gift({
      actorId, actorRank, rankServerValidated, recipientId, recipientRank,
      amount, currency = IN_GAME_CURRENCY.id, reasonCode, ticketId = '',
      idempotencyKey, at = Date.now(),
    }: GiftInput = {}) {
      const actor = cleanId(actorId);
      const recipient = cleanId(recipientId);
      const key = cleanId(idempotencyKey);
      const deny = (reason: string) => {
        auditLog?.append({
          actorRank: isRank(actorRank) ? actorRank : 'guest',
          action: 'help.gift.money', target: recipient, at,
          detail: `gift ${String(amount)} ${String(currency)} ${String(reasonCode)} denied:${reason}`,
          ok: false,
        });
        return { ok: false, reason, currency: IN_GAME_CURRENCY.id, paidConversion: false, persisted: false };
      };
      if (key && byIdempotencyKey.has(`${actor}:${key}`)) {
        const prior = byIdempotencyKey.get(`${actor}:${key}`);
        if (prior && prior.recipientId === recipient && prior.amount === amount
          && prior.reasonCode === reasonCode) {
          return { ...prior, duplicate: true };
        }
        return deny('idempotency-key-reused');
      }
      const gate = staffGate(actorRank, rankServerValidated, 'help.gift.money');
      if (gate) return deny(gate);
      const caps = giftCapsFor(actorRank);
      if (!caps) return deny('not-permitted');
      if (!actor || !recipient) return deny('invalid-actor-or-recipient');
      if (actor === recipient) return deny('self-gift-not-allowed');
      if (!isRank(recipientRank) || recipientRank === 'guest') {
        return deny('recipient-needs-account');
      }
      if (currency !== IN_GAME_CURRENCY.id) return deny('in-game-currency-only');
      if (!(GIFT_REASON_CODES as readonly string[]).includes(reasonCode || '')) return deny('unknown-reason-code');
      if (!Number.isSafeInteger(amount) || (amount as number) <= 0) return deny('invalid-amount');
      if ((amount as number) > caps.perGift) return deny('over-per-gift-cap');
      const lastGiftAt = gifts.filter((gift) => gift.actorId === actor)
        .reduce((max, gift) => Math.max(max, gift.at), 0);
      if (gifts.some((gift) => gift.actorId === actor)
        && at - lastGiftAt < caps.cooldownMs) return deny('gift-cooldown');
      if (sumDay(at, (gift) => gift.recipientId === recipient) + (amount as number)
        > caps.perRecipientPerDay) return deny('over-recipient-daily-cap');
      if (sumDay(at, (gift) => gift.actorId === actor) + (amount as number)
        > caps.perActorPerDay) return deny('over-actor-daily-cap');
      const receipt: GiftReceipt = {
        ok: true, actorId: actor, actorRank: actorRank as Rank, recipientId: recipient,
        recipientRank: recipientRank as Rank,
        amount: amount as number, currency: IN_GAME_CURRENCY.id, reasonCode: reasonCode as string,
        ticketId: cleanId(ticketId), at, duplicate: false,
        paidConversion: false, convertibleToPaid: false, unifiedBalance: false,
        persisted: false, note: 'prep: server must persist and apply in-game only',
      };
      gifts.push(receipt);
      if (key) byIdempotencyKey.set(`${actor}:${key}`, receipt);
      auditLog?.append({
        actorRank: actorRank as Rank, action: 'help.gift.money', target: recipient, at,
        detail: `gift ${amount} ${IN_GAME_CURRENCY.id} ${reasonCode}`, ok: true,
      });
      return { ...receipt };
    },
    totals({ actorId = '', recipientId = '', at = Date.now() }: { actorId?: unknown; recipientId?: unknown; at?: number } = {}) {
      return {
        actorToday: actorId ? sumDay(at, (gift) => gift.actorId === cleanId(actorId)) : 0,
        recipientToday: recipientId
          ? sumDay(at, (gift) => gift.recipientId === cleanId(recipientId)) : 0,
        giftCount: gifts.length,
        currency: IN_GAME_CURRENCY.id, paidConversion: false,
      };
    },
    list(rank: unknown, rankServerValidated: unknown): GiftReceipt[] {
      // Gift history is owner-only, like the audit log.
      if (rankServerValidated !== true || !can(rank, 'audit.view')) return [];
      return gifts.map((gift) => ({ ...gift }));
    },
  };
}

// --- Multiplayer session/rank prep -----------------------------------------

export const MULTIPLAYER_PREP = {
  enabled: false, // no live service wired; scaffolding only
  rankSource: 'SmartHub permissions via Sanctuary shared account (server-validated)',
  guestAllowed: false, // multiplayer needs an account; offline story does not
  cheatSessionFlagSetBy: ['host', 'owner'] as const,
};

export interface MultiplayerMemberInput { id?: string; claim?: SessionClaim }

/**
 * Prep a multiplayer session from server-validated claims. Unvalidated
 * members fail closed to guest and cannot join; the cheat-session flag
 * can only be set by the host or an owner-ranked member.
 */
export function prepareMultiplayerSession({
  members = [], hostId = '', cheatSessionFlag = false, cheatSessionFlagSetById = '',
}: {
  members?: MultiplayerMemberInput[]; hostId?: string;
  cheatSessionFlag?: boolean; cheatSessionFlagSetById?: string;
} = {}) {
  const resolved = (Array.isArray(members) ? members : []).map((member) => {
    const { rank, authenticated } = resolveRank(member?.claim || {});
    return {
      id: typeof member?.id === 'string' ? member.id : '',
      rank, authenticated, canJoin: authenticated && can(rank, 'play.online'),
      isHost: member?.id === hostId,
    };
  }).filter((member) => member.id);
  const setter = resolved.find((member) => member.id === cheatSessionFlagSetById);
  const flagValid = cheatSessionFlag === true && Boolean(setter)
    && (setter!.isHost || setter!.rank === 'owner');
  return {
    enabled: MULTIPLAYER_PREP.enabled,
    members: resolved,
    hostId,
    cheatSessionFlag: flagValid,
    cheatSessionFlagSetByHost: flagValid && Boolean(setter?.isHost),
    cheatSessionFlagSetByRank: flagValid ? setter!.rank : null,
    note: 'prep only: server validates sessions, ranks and moderation',
  };
}

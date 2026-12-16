/**
 * Live world stations (2026-12-15): the dungeon / camp / shop-keeper /
 * safe-zone geometry in blueprintWorld.ts stops being scenery.
 *
 * Pure rules + persisted state only — no THREE/React imports. The engine
 * owns meshes, prompts, item grants (canon.SHOP_ITEMS via its existing
 * inventory path) and teleport execution; this module judges eligibility
 * so grants are exactly-once and gates are honest:
 *
 * - Dungeon main hoard: locked until that dungeon's crystal-order puzzle
 *   is solved (blue, green, gold). Side cache: claimable on reaching it.
 * - Camp spoils: locked while any live hostile is inside the camp ring
 *   (the guard markers themselves never spawn — `spawns: false` stays
 *   true in blueprintWorld; a real hostile wandering in still blocks).
 * - Shop keeper: sells the first affordable, unowned stock item at its
 *   canon Shard price, only inside shop hours. Shards are in-game only
 *   and never convert to credits / paid balance.
 * - Safe zones: slow heal-over-time and enemy aggro blocked (engine/AI
 *   consume `safeZoneAt` + `safeZoneHealPerSecond`).
 * - Fast travel: discovery is recorded by physically entering a
 *   settlement safe zone; execution itself is judged by
 *   handoverSystems.evaluateFastTravel (first tower stabilised,
 *   discovered destination, origin node, not in combat, Shard cost).
 *
 * Canon: four domains (Wind/Water/Earth/Fire); Dark is a
 * Darkness-spirit identity, not a domain (its stations carry
 * `domain: null` upstream); Cipher is non-playable and appears only
 * after the first tower — nothing here summons her.
 */

export const LIVE_STATIONS_KEY = 'sleeves-threejs.live-stations.v1';
export const STATION_INTERACT_RADIUS = 3.4;
export const SAFE_ZONE_HEAL_PER_SECOND = 2;

export interface StationPoint { x: number; z: number }

export interface LiveStationsState {
  claimedCacheIds: string[];
  solvedDungeonIds: string[];
  /** In-progress crystal presses per dungeon id (solution order). */
  puzzlePressed: Record<string, string[]>;
  /** Atlas settlement ids physically entered (fast-travel discovery). */
  discoveredSettlementIds: string[];
  fastTravelCount: number;
}

export function emptyLiveStationsState(): LiveStationsState {
  return {
    claimedCacheIds: [],
    solvedDungeonIds: [],
    puzzlePressed: {},
    discoveredSettlementIds: ['training-yard'],
    fastTravelCount: 0,
  };
}

const cleanIds = (raw: unknown, cap = 64): string[] => {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v === 'string' && v.length > 0 && v.length <= 80
      && !out.includes(v)) out.push(v);
    if (out.length >= cap) break;
  }
  return out;
};

export function sanitizeLiveStationsState(raw: unknown): LiveStationsState {
  const base = emptyLiveStationsState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const pressed: Record<string, string[]> = {};
  if (r.puzzlePressed && typeof r.puzzlePressed === 'object') {
    for (const [k, v] of Object.entries(r.puzzlePressed as Record<string, unknown>)) {
      if (k.length <= 80) pressed[k] = cleanIds(v, 8);
    }
  }
  const discovered = cleanIds(r.discoveredSettlementIds);
  if (!discovered.includes('training-yard')) discovered.unshift('training-yard');
  return {
    claimedCacheIds: cleanIds(r.claimedCacheIds),
    solvedDungeonIds: cleanIds(r.solvedDungeonIds),
    puzzlePressed: pressed,
    discoveredSettlementIds: discovered,
    fastTravelCount: Number.isFinite(r.fastTravelCount)
      ? Math.max(0, Math.min(9999, Math.floor(r.fastTravelCount as number)))
      : 0,
  };
}

export interface StationsStorage {
  getItem: (k: string) => string | null;
  setItem: (k: string, v: string) => void;
}

export function loadLiveStations(
  storage: StationsStorage | null | undefined,
): LiveStationsState {
  try {
    return sanitizeLiveStationsState(
      JSON.parse(storage?.getItem(LIVE_STATIONS_KEY) ?? 'null'));
  } catch {
    return emptyLiveStationsState();
  }
}

export function saveLiveStations(
  storage: StationsStorage | null | undefined,
  state: LiveStationsState,
): boolean {
  try {
    if (!storage) return false;
    storage.setItem(LIVE_STATIONS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// --- Structural views of blueprintWorld handles (no THREE import) ---------

export interface StationCache {
  id: string; label: string;
  itemIds: readonly string[];
  position: StationPoint;
}
export interface StationDungeon {
  id: string; label: string;
  loot: readonly StationCache[];
  puzzle: {
    id: string; label: string; hint: string;
    solution: readonly string[];
    switchPositions: readonly StationPoint[];
  };
}
export interface StationCamp {
  id: string; label: string;
  centre: StationPoint; radius: number;
  loot: readonly StationCache[];
}
export interface StationShop {
  id: string; label: string; keeperName: string;
  /** Blueprint A spoke; Dark-region shops carry domain null (never a
   *  domain). The Seam Fence derivation (seamFence.ts) reads these. */
  region?: string;
  domain?: string | null;
  position: StationPoint;
  stockItemIds: readonly string[];
  hours: { opens: number; closes: number };
}
export interface StationWorld {
  dungeons: readonly StationDungeon[];
  camps: readonly StationCamp[];
  shops: readonly StationShop[];
}

export type StationAction =
  | { kind: 'dungeon-switch'; dungeon: StationDungeon; switchId: string;
      switchIndex: number; label: string }
  | { kind: 'cache'; cache: StationCache; sourceLabel: string;
      lockedReason: string | null; label: string }
  | { kind: 'shop-keeper'; shop: StationShop; label: string };

const SWITCH_NAMES = ['green', 'blue', 'gold'] as const;

const dist = (a: StationPoint, b: StationPoint): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

/** Is a dungeon's main hoard unlocked (puzzle solved)? */
export function dungeonHoardUnlocked(
  state: LiveStationsState, dungeonId: string,
): boolean {
  return state.solvedDungeonIds.includes(dungeonId);
}

/**
 * Nearest live station within interact radius, or null. Claimed caches
 * and solved switches stop prompting. `hostilesNearCamp` is judged by
 * the engine from live enemies; `shopLabel` lets the engine name the
 * current offer (price/hours) without this module knowing the catalogue.
 */
export function nearestStation(
  state: LiveStationsState,
  world: StationWorld,
  pos: StationPoint,
  opts: {
    hostilesInCamp?: (camp: StationCamp) => boolean;
    shopLabel?: (shop: StationShop) => string;
    radius?: number;
  } = {},
): StationAction | null {
  const radius = opts.radius ?? STATION_INTERACT_RADIUS;
  let best: { action: StationAction; d: number } | null = null;
  const consider = (action: StationAction, at: StationPoint) => {
    const d = dist(pos, at);
    if (d <= radius && (!best || d < best.d)) best = { action, d };
  };

  for (const dungeon of world.dungeons) {
    if (!dungeonHoardUnlocked(state, dungeon.id)) {
      dungeon.puzzle.switchPositions.forEach((at, i) => {
        const switchId = dungeon.puzzle.solution.includes(
          `dungeon-${dungeon.id.replace(/^dungeon-/, '')}-switch-${'abc'[i]}`)
          ? `dungeon-${dungeon.id.replace(/^dungeon-/, '')}-switch-${'abc'[i]}`
          : dungeon.puzzle.solution[i];
        consider({
          kind: 'dungeon-switch', dungeon, switchId, switchIndex: i,
          label: `[E] Press the ${SWITCH_NAMES[i] ?? 'crystal'} crystal — `
            + `${dungeon.puzzle.label} (${dungeon.puzzle.hint})`,
        }, at);
      });
    }
    for (const cache of dungeon.loot) {
      if (state.claimedCacheIds.includes(cache.id)) continue;
      const isMain = cache.id.endsWith('-loot-main');
      const locked = isMain && !dungeonHoardUnlocked(state, dungeon.id)
        ? `Sealed by the crystal order — solve ${dungeon.puzzle.label} first `
          + `(${dungeon.puzzle.hint})`
        : null;
      consider({
        kind: 'cache', cache, sourceLabel: dungeon.label,
        lockedReason: locked,
        label: locked
          ? `${cache.label} — sealed (crystal order unsolved)`
          : `[E] Open ${cache.label}`,
      }, cache.position);
    }
  }

  for (const camp of world.camps) {
    for (const cache of camp.loot) {
      if (state.claimedCacheIds.includes(cache.id)) continue;
      const guarded = opts.hostilesInCamp?.(camp) === true;
      consider({
        kind: 'cache', cache, sourceLabel: camp.label,
        lockedReason: guarded
          ? `Hostiles hold ${camp.label} — clear the ring before looting.`
          : null,
        label: guarded
          ? `${cache.label} — guarded (hostiles in the ring)`
          : `[E] Loot ${cache.label}`,
      }, cache.position);
    }
  }

  for (const shop of world.shops) {
    consider({
      kind: 'shop-keeper', shop,
      label: opts.shopLabel?.(shop)
        ?? `[E] Trade with ${shop.keeperName} — ${shop.label}`,
    }, shop.position);
  }

  return (best as { action: StationAction; d: number } | null)?.action ?? null;
}

export interface SwitchPressResult {
  state: LiveStationsState;
  solved: boolean;
  reset: boolean;
  message: string;
}

/** Press one crystal. Wrong order resets; full order solves exactly once. */
export function pressDungeonSwitch(
  state: LiveStationsState,
  dungeon: StationDungeon,
  switchId: string,
): SwitchPressResult {
  if (dungeonHoardUnlocked(state, dungeon.id)) {
    return { state, solved: true, reset: false,
      message: `${dungeon.puzzle.label} is already solved — the hoard seal is open.` };
  }
  if (!dungeon.puzzle.solution.includes(switchId)) {
    return { state, solved: false, reset: false,
      message: 'That crystal is not part of this order.' };
  }
  const pressed = [...(state.puzzlePressed[dungeon.id] ?? []), switchId];
  const correct = pressed.every((id, i) => dungeon.puzzle.solution[i] === id);
  if (!correct) {
    return {
      state: { ...state, puzzlePressed: { ...state.puzzlePressed, [dungeon.id]: [] } },
      solved: false, reset: true,
      message: `Wrong order — the crystals dim and reset. ${dungeon.puzzle.hint}`,
    };
  }
  if (pressed.length === dungeon.puzzle.solution.length) {
    return {
      state: {
        ...state,
        solvedDungeonIds: [...state.solvedDungeonIds, dungeon.id],
        puzzlePressed: { ...state.puzzlePressed, [dungeon.id]: [] },
      },
      solved: true, reset: false,
      message: `${dungeon.puzzle.label} solved — the ${dungeon.label} hoard seal opens.`,
    };
  }
  return {
    state: { ...state, puzzlePressed: { ...state.puzzlePressed, [dungeon.id]: pressed } },
    solved: false, reset: false,
    message: `Crystal ${pressed.length} of ${dungeon.puzzle.solution.length} holds its light.`,
  };
}

export interface CacheClaimResult {
  state: LiveStationsState;
  ok: boolean;
  /** Canon SHOP_ITEMS ids for the engine to grant; empty when refused. */
  grantItemIds: string[];
  message: string;
}

/** Exactly-once cache claim. Locked/claimed caches grant nothing. */
export function claimStationCache(
  state: LiveStationsState,
  cache: StationCache,
  lockedReason: string | null,
): CacheClaimResult {
  if (state.claimedCacheIds.includes(cache.id)) {
    return { state, ok: false, grantItemIds: [],
      message: `${cache.label} is already empty.` };
  }
  if (lockedReason) {
    return { state, ok: false, grantItemIds: [], message: lockedReason };
  }
  return {
    state: { ...state, claimedCacheIds: [...state.claimedCacheIds, cache.id] },
    ok: true,
    grantItemIds: [...cache.itemIds],
    message: `${cache.label} opened.`,
  };
}

// --- Shop keeper -----------------------------------------------------------

export interface ShopOfferItem {
  id: string; name: string; cost: number; kind: string;
}

export type ShopOffer =
  | { ok: true; item: ShopOfferItem; label: string }
  | { ok: false; reason: 'closed' | 'nothing-affordable' | 'sold-out';
      label: string };

export function shopOpenAtHour(
  hour: number, hours: { opens: number; closes: number },
): boolean {
  if (!Number.isFinite(hour)) return false;
  const h = ((hour % 24) + 24) % 24;
  return hours.opens <= hours.closes
    ? h >= hours.opens && h < hours.closes
    : h >= hours.opens || h < hours.closes;
}

/**
 * The keeper's current offer: first stock item the player can afford and
 * does not already own as an upgrade, at canon price, inside hours.
 * Buying itself reuses the engine's buyShopItem (Shard deduction +
 * inventory); this only judges what is offered.
 */
export function shopKeeperOffer(
  shop: StationShop,
  catalogue: readonly ShopOfferItem[],
  ctx: {
    hour: number; shards: number; ownedUpgradeIds: readonly string[];
    /** Till quote for an item (engine.shopTill). When supplied,
     *  affordability and the label use it, so quote = charge;
     *  omitted, the canon catalogue price is quoted. */
    priceFor?: (item: ShopOfferItem) => number;
  },
): ShopOffer {
  if (!shopOpenAtHour(ctx.hour, shop.hours)) {
    return { ok: false, reason: 'closed',
      label: `${shop.keeperName} is shut — ${shop.label} opens `
        + `${shop.hours.opens}:00–${shop.hours.closes}:00.` };
  }
  const stock = shop.stockItemIds
    .map((id) => catalogue.find((i) => i.id === id))
    .filter((i): i is ShopOfferItem => Boolean(i))
    .filter((i) => !(i.kind === 'upgrade' && ctx.ownedUpgradeIds.includes(i.id)));
  if (stock.length === 0) {
    return { ok: false, reason: 'sold-out',
      label: `${shop.keeperName} has nothing left you do not already own.` };
  }
  const priceOf = (i: ShopOfferItem) => ctx.priceFor ? ctx.priceFor(i) : i.cost;
  const affordable = stock.find((i) => ctx.shards >= priceOf(i));
  if (!affordable) {
    const cheapest = Math.min(...stock.map(priceOf));
    return { ok: false, reason: 'nothing-affordable',
      label: `${shop.keeperName}: cheapest stock is ${cheapest} Shards `
        + `(you carry ${ctx.shards}). Shards never convert to credits.` };
  }
  return { ok: true, item: affordable,
    label: `[E] Buy ${affordable.name} — ${priceOf(affordable)} Shards `
      + `(${shop.keeperName}, ${shop.label})` };
}

// --- Safe zones + discovery ------------------------------------------------

/** Heal applied this tick inside a safe zone (0 outside / at full HP). */
export function safeZoneHeal(
  hp: number, maxHp: number, dt: number, inSafeZone: boolean,
): number {
  if (!inSafeZone || !Number.isFinite(hp) || !Number.isFinite(maxHp)
    || !Number.isFinite(dt) || dt <= 0 || hp >= maxHp) return 0;
  return Math.min(maxHp - hp, SAFE_ZONE_HEAL_PER_SECOND * dt);
}

/** Record physical discovery of a settlement; returns state + whether new. */
export function discoverSettlement(
  state: LiveStationsState, settlementId: string,
): { state: LiveStationsState; discovered: boolean } {
  if (!settlementId || state.discoveredSettlementIds.includes(settlementId)) {
    return { state, discovered: false };
  }
  return {
    state: {
      ...state,
      discoveredSettlementIds: [...state.discoveredSettlementIds, settlementId],
    },
    discovered: true,
  };
}

/** Caches claimed in one spoke (dungeon main/side + camp spoils ids). */
export function regionCachesClaimed(
  state: LiveStationsState, spoke: string,
): number {
  return state.claimedCacheIds.filter((id) =>
    id.startsWith(`dungeon-${spoke}-loot-`) || id === `camp-${spoke}-loot`).length;
}

/**
 * Summary counters the sector chapters (questChain VII–X) read. Every
 * counter is physical: settlement discovery by entering its ring,
 * dungeon crystal order solved, caches opened exactly once, executed
 * fast travel. Dark counters carry no domain — Dark is a
 * Darkness-spirit region/identity, never a fifth domain.
 */
export function stationProgress(state: LiveStationsState): {
  waterDiscovered: boolean;
  earthDiscovered: boolean;
  fireDiscovered: boolean;
  darkDiscovered: boolean;
  cachesClaimed: number;
  stationCachesClaimed: number;
  earthCachesClaimed: number;
  fireCachesClaimed: number;
  darkCachesClaimed: number;
  dungeonsSolved: number;
  waterDungeonSolved: boolean;
  earthDungeonSolved: boolean;
  fireDungeonSolved: boolean;
  darkDungeonSolved: boolean;
  fastTravelCount: number;
  discoveredSettlementIds: string[];
} {
  const discovered = (spoke: string) =>
    state.discoveredSettlementIds.includes(`settlement-${spoke}`);
  const solved = (spoke: string) =>
    state.solvedDungeonIds.includes(`dungeon-${spoke}`);
  return {
    waterDiscovered: discovered('water'),
    earthDiscovered: discovered('earth'),
    fireDiscovered: discovered('fire'),
    darkDiscovered: discovered('dark'),
    cachesClaimed: state.claimedCacheIds.length,
    stationCachesClaimed: state.claimedCacheIds.length,
    earthCachesClaimed: regionCachesClaimed(state, 'earth'),
    fireCachesClaimed: regionCachesClaimed(state, 'fire'),
    darkCachesClaimed: regionCachesClaimed(state, 'dark'),
    dungeonsSolved: state.solvedDungeonIds.length,
    waterDungeonSolved: solved('water'),
    earthDungeonSolved: solved('earth'),
    fireDungeonSolved: solved('fire'),
    darkDungeonSolved: solved('dark'),
    fastTravelCount: state.fastTravelCount,
    discoveredSettlementIds: [...state.discoveredSettlementIds],
  };
}

/** Live fast-travel gates the World Map renders (engine-supplied). */
export interface FastTravelView {
  discoveredIds: string[];
  originId: string | null;
  towerStabilized: boolean;
  inCombat: boolean;
  shards: number;
}

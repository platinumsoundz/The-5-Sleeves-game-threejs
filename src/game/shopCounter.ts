// Shop counter prompt — the in-world front end for the existing
// shop catalogue, not a second shop, currency or inventory system.
//
// End to end: buying/selling already exists end-to-end (canon.ts
// SHOP_ITEMS priced in Shards, engine.buyShopItem applying the
// purchase, field-tool/gathering sales alongside, all chosen in
// the shop/workbench [B]) -> step inside an enterable settlement
// shop, near its counter -> [E] reports the carried Shard balance
// and what the existing catalogue offers for it (cheapest item not
// already owned as an upgrade), and points at [B] to buy or sell.
// The counter itself buys, sells and grants nothing, waives no
// price, and invents no stock: the keeper stall outside stays
// purchasesWired: false. Shards are earned in play only and never
// convert to credits, real money or any paid balance.
//
// The prompt only fires inside the building (local-footprint test),
// so standing behind the back wall outside never triggers it through
// the wall, and only within the station's interact radius.

import type { EnterableBuildingHandle } from './blueprintWorld';
import { isInsideEnterableBuilding } from './hearthCooking';
import { SHOP_ITEMS } from './canon';
import type { ShopItem } from '../types/game';

/** Snapshot of the engine's existing shop state (read-only here). */
export interface ShopCounterSnapshot {
  /** Carried Shards (engine stats.coins). */
  shards: number;
  /** Upgrade ids already owned (engine stats.ownedUpgrades). */
  ownedUpgradeIds: readonly string[];
}

/**
 * The counter station the player can use right now: inside its
 * shop and within the station radius of the counter. Null outside,
 * behind a wall, too far away, or for any other building kind.
 */
export function usableCounterStation(
  buildings: readonly EnterableBuildingHandle[], x: number, z: number,
): EnterableBuildingHandle | null {
  for (const building of buildings) {
    const station = building.counterStation;
    if (!station) continue;
    if (!isInsideEnterableBuilding(building, x, z)) continue;
    if (Math.hypot(x - station.position.x, z - station.position.z)
      <= station.interactRadius) return building;
  }
  return null;
}

/** Forged balances/ids sanitise to the existing catalogue only. */
function cleanSnapshot(snapshot: ShopCounterSnapshot): {
  shards: number; owned: ReadonlySet<string>;
} {
  const shards = Number.isFinite(snapshot.shards)
    ? Math.max(0, Math.floor(snapshot.shards)) : 0;
  const known = new Set(SHOP_ITEMS
    .filter((item) => item.kind === 'upgrade').map((item) => item.id));
  const owned = new Set((snapshot.ownedUpgradeIds ?? [])
    .filter((id) => known.has(id)));
  return { shards, owned };
}

/** Catalogue rows still buyable: consumables + unowned upgrades. */
function buyable(owned: ReadonlySet<string>): ShopItem[] {
  return SHOP_ITEMS.filter(
    (item) => item.kind !== 'upgrade' || !owned.has(item.id));
}

export interface ShopCounterView {
  /** Nearby-prompt label. */
  label: string;
  shards: number;
  /** Buyable catalogue rows the balance already covers. */
  affordable: number;
  catalogueSize: number;
  grants: false;
}

export function shopCounterView(
  building: EnterableBuildingHandle, snapshot: ShopCounterSnapshot,
): ShopCounterView {
  const station = building.counterStation?.label ?? 'Shop Counter';
  const { shards, owned } = cleanSnapshot(snapshot);
  const rows = buyable(owned);
  const affordable = rows.filter((item) => item.cost <= shards).length;
  return {
    label: `[E] ${station} — check the catalogue `
      + `(${shards} Shards; ${affordable} of ${rows.length} item(s) `
      + 'affordable; buy/sell in the shop [B])',
    shards,
    affordable,
    catalogueSize: SHOP_ITEMS.length,
    grants: false,
  };
}

export interface ShopCounterResult {
  ok: true;
  shards: number;
  affordable: number;
  message: string;
  grants: false;
}

/**
 * Check the counter once. Pure report only: reads the existing
 * Shard balance and canon catalogue, names the cheapest buyable
 * item and whether the balance covers it, and guides to the shop
 * [B] where the existing buy/sell paths run; buys, sells and
 * grants nothing.
 */
export function useShopCounter(
  building: EnterableBuildingHandle, snapshot: ShopCounterSnapshot,
): ShopCounterResult {
  const view = shopCounterView(building, snapshot);
  const { shards, owned } = cleanSnapshot(snapshot);
  const rows = buyable(owned)
    .slice().sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));
  const cheapest = rows[0];
  const detail = !cheapest
    ? 'the catalogue has nothing left to buy'
    : shards >= cheapest.cost
      ? `cheapest in the catalogue is ${cheapest.name} at `
        + `${cheapest.cost} Shards, which your ${shards} Shards cover`
      : `cheapest in the catalogue is ${cheapest.name} at `
        + `${cheapest.cost} Shards — ${cheapest.cost - shards} more `
        + 'than you carry; Shards are earned in play and from '
        + 'selling in the shop [B]';
  return {
    ok: true,
    shards: view.shards,
    affordable: view.affordable,
    message: `${building.label} — ${detail}. Buy and sell through `
      + 'the existing shop [B]; this counter buys, sells and grants '
      + 'nothing, and Shards never convert to credits or any paid '
      + 'balance.',
    grants: false,
  };
}

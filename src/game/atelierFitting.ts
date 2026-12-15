// Atelier fitting-stand prompt — the in-world front end for the
// existing armour/accessories system, not a second equipment,
// shop or tailoring system.
//
// End to end: armour/accessories already exist end-to-end
// (armourAccessories.ts catalogue, owned/worn state, bonuses and
// enchantments, managed in the Armoury panel and applied by the
// engine) -> step inside an enterable sleeve atelier, near its
// fitting stand -> [E] reports the existing owned/worn summary
// (armourSummary, single-sourced) and points at the Armoury panel
// to change pieces. The stand grants/equips/buys/sells nothing,
// waives no cost, and never touches credits/paid balance.
//
// The prompt only fires inside the building (local-footprint test),
// so standing behind the back wall outside never triggers it through
// the wall, and only within the station's interact radius.

import type { EnterableBuildingHandle } from './blueprintWorld';
import { isInsideEnterableBuilding } from './hearthCooking';
import {
  ARMOUR_SLOTS, armourSummary, type ArmourState,
} from './armourAccessories';

/**
 * The fitting station the player can use right now: inside its
 * atelier and within the station radius of the stand. Null outside,
 * behind a wall, too far away, or for any other building kind.
 */
export function usableFittingStation(
  buildings: readonly EnterableBuildingHandle[], x: number, z: number,
): EnterableBuildingHandle | null {
  for (const building of buildings) {
    const station = building.fittingStation;
    if (!station) continue;
    if (!isInsideEnterableBuilding(building, x, z)) continue;
    if (Math.hypot(x - station.position.x, z - station.position.z)
      <= station.interactRadius) return building;
  }
  return null;
}

export interface AtelierFittingView {
  /** Nearby-prompt label. */
  label: string;
  owned: number;
  equipped: number;
  slots: number;
  catalogueSize: number;
  grants: false;
}

export function atelierFittingView(
  building: EnterableBuildingHandle, state: ArmourState,
): AtelierFittingView {
  const station = building.fittingStation?.label ?? 'Fitting Stand';
  const summary = armourSummary(state);
  return {
    label: `[E] ${station} — check your fit `
      + `(${summary.equipped}/${ARMOUR_SLOTS.length} worn, `
      + `${summary.owned} owned; change pieces in the Armoury)`,
    owned: summary.owned,
    equipped: summary.equipped,
    slots: ARMOUR_SLOTS.length,
    catalogueSize: summary.catalogueSize,
    grants: false,
  };
}

export interface AtelierFittingResult {
  ok: true;
  owned: number;
  equipped: number;
  message: string;
  grants: false;
}

/**
 * Check the fit once at the stand. Pure report only: reads the
 * existing armour summary and guides to the Armoury panel (or to
 * earning pieces through the existing shop/loot/crafting routes
 * when nothing is owned); grants/equips/buys/sells nothing.
 */
export function useFittingStand(
  building: EnterableBuildingHandle, state: ArmourState,
): AtelierFittingResult {
  const view = atelierFittingView(building, state);
  const guidance = view.owned === 0
    ? 'No armour or accessories owned yet — earn pieces through the '
      + 'existing shop, loot and crafting routes, then manage them in '
      + 'the Armoury. The atelier itself sells and grants nothing.'
    : view.equipped === 0
      ? `${view.owned} piece(s) owned, none worn — open the Armoury `
        + 'to equip them; the stand itself equips nothing.'
      : `${view.equipped}/${view.slots} slots worn from ${view.owned} `
        + `owned piece(s) (${view.catalogueSize} in the catalogue) — `
        + 'open the Armoury to change pieces or enchantments.';
  return {
    ok: true,
    owned: view.owned,
    equipped: view.equipped,
    message: `${building.label} — ${guidance}`,
    grants: false,
  };
}

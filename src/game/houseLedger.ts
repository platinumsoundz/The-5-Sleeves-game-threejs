// House household-ledger prompt — the in-world front end for the
// existing home-base / base-building systems, not a second housing,
// claim or storage system.
//
// End to end: housing already exists end-to-end (homeBase.ts display
// plot + banked unlocks, baseBuilding.ts claimed house plot with
// costs/permissions, both managed in the Home Base panel and riding
// the same save slot) -> step inside an enterable settlement house,
// near its household ledger -> [E] reports the existing placed-piece
// count and claimed-plot summary (baseSummary, single-sourced) and
// points at the Home Base panel. This house is a settlement
// building, not the player's claimed plot: the ledger claims,
// builds, stores and grants nothing, waives no claim cost, and never
// touches credits/paid balance.
//
// The prompt only fires inside the building (local-footprint test),
// so standing behind the back wall outside never triggers it through
// the wall, and only within the station's interact radius.

import type { EnterableBuildingHandle } from './blueprintWorld';
import { isInsideEnterableBuilding } from './hearthCooking';
import { sanitizeHomeBase, type HomeBaseState } from './homeBase';
import { baseSummary } from './baseBuilding';

/**
 * The household station the player can use right now: inside its
 * house and within the station radius of the ledger. Null outside,
 * behind a wall, too far away, or for any other building kind.
 */
export function usableHouseholdStation(
  buildings: readonly EnterableBuildingHandle[], x: number, z: number,
): EnterableBuildingHandle | null {
  for (const building of buildings) {
    const station = building.householdStation;
    if (!station) continue;
    if (!isInsideEnterableBuilding(building, x, z)) continue;
    if (Math.hypot(x - station.position.x, z - station.position.z)
      <= station.interactRadius) return building;
  }
  return null;
}

export interface HouseLedgerView {
  /** Nearby-prompt label. */
  label: string;
  placed: number;
  claimed: boolean;
  grants: false;
}

export function houseLedgerView(
  building: EnterableBuildingHandle, state: HomeBaseState,
): HouseLedgerView {
  const station = building.householdStation?.label ?? 'Household Ledger';
  const clean = sanitizeHomeBase(state);
  const claimed = Boolean(clean.base?.claim);
  return {
    label: `[E] ${station} — check your home base `
      + `(${clean.placements.length} placed, `
      + `${claimed ? 'house plot claimed' : 'no house plot claimed'}; `
      + 'manage it in Home Base)',
    placed: clean.placements.length,
    claimed,
    grants: false,
  };
}

export interface HouseLedgerResult {
  ok: true;
  placed: number;
  claimed: boolean;
  message: string;
  grants: false;
}

/**
 * Read the household ledger once. Pure report only: reads the
 * existing home-base state and claimed-plot summary and guides to
 * the Home Base panel; claims/builds/stores/grants nothing and
 * waives no claim cost.
 */
export function useHouseholdLedger(
  building: EnterableBuildingHandle, state: HomeBaseState,
): HouseLedgerResult {
  const view = houseLedgerView(building, state);
  const clean = sanitizeHomeBase(state);
  const guidance = view.claimed
    ? `${baseSummary(clean.base)}; ${view.placed} display piece(s) `
      + 'placed — manage building, permissions and pieces in Home '
      + 'Base. This settlement house is not your claimed plot.'
    : `No house plot claimed yet and ${view.placed} display piece(s) `
      + 'placed — claim and build through Home Base at the existing '
      + 'costs; this ledger claims and grants nothing.';
  return {
    ok: true,
    placed: view.placed,
    claimed: view.claimed,
    message: `${building.label} — ${guidance}`,
    grants: false,
  };
}

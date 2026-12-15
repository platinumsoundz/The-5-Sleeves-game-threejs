// Inn-hearth cooking prompt — the in-world front end for the existing
// field-tools chain (fieldTools.ts), not a second cooking system.
//
// End to end: catch raw fish at a pond/spring ([0], rod + optional
// bait) -> bring it to an enterable inn's hearth -> [E] cooks one fish
// via cookFish (Field Cook Kit still required, exactly as in the shop
// menu; the hearth grants nothing and waives nothing) -> the Cooked
// Fish feeds hunger (+55) when eaten ([E] again at the hearth, or in
// the shop/inventory [B]) or sells for Shards in the shop [B].
// Shards are in-game only and never convert to credits/paid balance.
//
// The prompt only fires inside the building (local-footprint test), so
// standing behind the back wall outside never triggers it through the
// wall, and only within the station's interact radius of the fire.

import type { EnterableBuildingHandle } from './blueprintWorld';
import {
  COOKED_FISH, FISH_SPECIES, cookFish, eatFish, hasCookKit,
  type FieldToolsState, type FishDef,
} from './fieldTools';

/** Player position in building-local coords (lx across, lz to door). */
export function buildingLocalPoint(
  building: EnterableBuildingHandle, x: number, z: number,
): { lx: number; lz: number } {
  const dx = x - building.centre.x;
  const dz = z - building.centre.z;
  const cos = Math.cos(building.rotationY);
  const sin = Math.sin(building.rotationY);
  // Inverse of blueprintWorld's at(): world = centre + (lx*cos+lz*sin,
  // -lx*sin+lz*cos).
  return { lx: dx * cos - dz * sin, lz: dx * sin + dz * cos };
}

export function isInsideEnterableBuilding(
  building: EnterableBuildingHandle, x: number, z: number,
): boolean {
  const { lx, lz } = buildingLocalPoint(building, x, z);
  return Math.abs(lx) <= building.footprint.width / 2
    && Math.abs(lz) <= building.footprint.depth / 2;
}

/**
 * The cooking station the player can use right now: inside its
 * building and within the station radius of the fire. Null outside,
 * behind a wall, or too far from the hearth.
 */
export function usableCookingStation(
  buildings: readonly EnterableBuildingHandle[], x: number, z: number,
): EnterableBuildingHandle | null {
  for (const building of buildings) {
    const station = building.cookingStation;
    if (!station) continue; // forge: workbench, not a hearth
    if (!isInsideEnterableBuilding(building, x, z)) continue;
    if (Math.hypot(x - station.position.x, z - station.position.z)
      <= station.interactRadius) return building;
  }
  return null;
}

/** Lowest-rarity raw fish carried (species order), so a hearth cook
 *  never spends a rare catch while a common one is in the bag. */
export function nextRawFish(state: FieldToolsState): FishDef | null {
  for (const fish of FISH_SPECIES) {
    if ((state.fish[fish.id] || 0) > 0) return fish;
  }
  return null;
}

export type HearthAction = 'cook' | 'eat' | 'guidance';

export interface HearthView {
  action: HearthAction;
  /** Nearby-prompt label. */
  label: string;
  rawFish: FishDef | null;
  rawCount: number;
  cookedCount: number;
  hasKit: boolean;
}

export function hearthView(
  building: EnterableBuildingHandle, state: FieldToolsState,
): HearthView {
  const station = building.cookingStation?.label ?? 'Inn Hearth';
  const rawFish = nextRawFish(state);
  const rawCount = rawFish ? (state.fish[rawFish.id] || 0) : 0;
  const cookedCount = state.cookedFish || 0;
  const hasKit = hasCookKit(state);
  const base = { rawFish, rawCount, cookedCount, hasKit };
  if (rawFish && hasKit) {
    return {
      ...base, action: 'cook',
      label: `[E] Cook ${rawFish.name} at the ${station} `
        + `(x${rawCount} raw -> ${COOKED_FISH.name}, +${COOKED_FISH.hunger} hunger)`,
    };
  }
  if (cookedCount > 0) {
    return {
      ...base, action: 'eat',
      label: `[E] Eat ${COOKED_FISH.name} at the ${station} `
        + `(+${COOKED_FISH.hunger} hunger, x${cookedCount} carried; sell in the shop [B])`,
    };
  }
  if (rawFish) {
    return {
      ...base, action: 'guidance',
      label: `${station} — cooking ${rawFish.name} needs a Field Cook Kit (shop [B]); `
        + 'raw fish can be eaten or sold there too',
    };
  }
  return {
    ...base, action: 'guidance',
    label: `${station} — bring raw fish (catch at a pond/spring [0] with rod + bait) `
      + 'and a Field Cook Kit (shop [B]) to cook here',
  };
}

export interface HearthResult {
  ok: boolean;
  action: HearthAction;
  reason: string;
  message: string;
  /** Hunger the host applies (eat only; 0 otherwise). */
  hungerGain: number;
}

/**
 * Use the hearth once. Cooking/eating delegate to fieldTools
 * (cookFish/eatFish) so kit gating, carry caps, full-hunger refusal
 * and counts stay single-sourced; guidance changes nothing.
 */
export function useHearth(
  building: EnterableBuildingHandle, state: FieldToolsState, hunger = 0,
): HearthResult {
  const view = hearthView(building, state);
  if (view.action === 'cook' && view.rawFish) {
    const result = cookFish(state, view.rawFish.id);
    return {
      ok: result.ok, action: 'cook', reason: result.reason,
      message: result.ok
        ? `${result.message} Eat it here with [E], or sell it in the shop [B] `
          + `for ${COOKED_FISH.sellShards} Shards.`
        : (result.message ?? 'Nothing to cook.'),
      hungerGain: 0,
    };
  }
  if (view.action === 'eat') {
    const result = eatFish(state, COOKED_FISH.id, hunger);
    return {
      ok: result.ok, action: 'eat', reason: result.reason,
      message: result.message ?? 'Nothing to eat.',
      hungerGain: result.ok ? result.hungerGain : 0,
    };
  }
  return {
    ok: false, action: 'guidance', reason: view.rawFish ? 'no-cook-kit' : 'no-raw-fish',
    message: view.label, hungerGain: 0,
  };
}

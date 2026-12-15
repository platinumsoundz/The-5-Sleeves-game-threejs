// Forge-workbench prompt — the in-world front end for the existing
// crafting systems, not a second crafting/economy system.
//
// End to end: gather/earn materials in the world -> step inside an
// enterable forge, near its workbench -> [E] reports which existing
// crafting.ts CRAFT_RECIPES the carried materials can already make
// (canCraft, single-sourced) and points at the shop/workbench [B],
// where the player chooses a recipe and craftItem/craftGathering
// consume the materials. The workbench grants nothing, waives no
// cost, never auto-crafts, and never touches credits/paid balance
// (Shards are in-game only and never convert).
//
// The prompt only fires inside the building (local-footprint test),
// so standing behind the back wall outside never triggers it through
// the wall, and only within the station's interact radius.

import type { EnterableBuildingHandle } from './blueprintWorld';
import { CRAFT_RECIPES, canCraft, missingMaterials } from './crafting';
import { isInsideEnterableBuilding } from './hearthCooking';
import type { MaterialInventory } from '../types/game';

/**
 * The workbench the player can use right now: inside its forge and
 * within the station radius of the bench. Null outside, behind a
 * wall, too far away, or for inns (no workbench station).
 */
export function usableWorkbenchStation(
  buildings: readonly EnterableBuildingHandle[], x: number, z: number,
): EnterableBuildingHandle | null {
  for (const building of buildings) {
    const station = building.workbenchStation;
    if (!station) continue;
    if (!isInsideEnterableBuilding(building, x, z)) continue;
    if (Math.hypot(x - station.position.x, z - station.position.z)
      <= station.interactRadius) return building;
  }
  return null;
}

export interface WorkbenchView {
  /** Nearby-prompt label. */
  label: string;
  /** Existing recipes the carried materials can already make. */
  readyRecipeIds: readonly string[];
  readyRecipeNames: readonly string[];
  grants: false;
}

export function workbenchView(
  building: EnterableBuildingHandle, materials: MaterialInventory,
): WorkbenchView {
  const station = building.workbenchStation?.label ?? 'Forge Workbench';
  const ready = CRAFT_RECIPES.filter((recipe) => canCraft(materials, recipe));
  const readyRecipeNames = ready.map((recipe) => recipe.name);
  return {
    label: ready.length > 0
      ? `[E] ${station} — ${ready.length} recipe(s) ready `
        + `(${readyRecipeNames.join(', ')}); choose one in the shop/workbench [B]`
      : `[E] ${station} — no recipe ready yet; gather materials, `
        + 'then craft in the shop/workbench [B]',
    readyRecipeIds: ready.map((recipe) => recipe.id),
    readyRecipeNames,
    grants: false,
  };
}

export interface WorkbenchResult {
  ok: false;
  reason: 'choose-in-shop' | 'missing-materials';
  message: string;
  readyRecipeIds: readonly string[];
  grants: false;
}

/**
 * Use the workbench once. Guidance only: choosing/crafting stays in
 * the existing shop/workbench [B] (craftItem consumes materials
 * there), so this changes no inventory, currency or stats.
 */
export function useWorkbench(
  building: EnterableBuildingHandle, materials: MaterialInventory,
): WorkbenchResult {
  const view = workbenchView(building, materials);
  if (view.readyRecipeIds.length > 0) {
    return {
      ok: false, reason: 'choose-in-shop', grants: false,
      readyRecipeIds: view.readyRecipeIds,
      message: `${building.label}: ${view.readyRecipeNames.join(', ')} `
        + 'ready to craft — open the shop/workbench [B] and choose one; '
        + 'materials are consumed there, nothing is granted here.',
    };
  }
  const nearest = CRAFT_RECIPES
    .map((recipe) => ({ recipe, missing: missingMaterials(materials, recipe) }))
    .sort((a, b) => a.missing.length - b.missing.length)[0];
  const missing = nearest.missing
    .map((m) => `${m.name} ${m.have}/${m.need}`).join(', ');
  return {
    ok: false, reason: 'missing-materials', grants: false,
    readyRecipeIds: [],
    message: `${building.label}: no recipe ready yet — closest is `
      + `${nearest.recipe.name} (needs ${missing}); gather materials, `
      + 'then craft in the shop/workbench [B].',
  };
}

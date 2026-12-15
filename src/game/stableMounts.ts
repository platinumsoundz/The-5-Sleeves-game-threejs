// Stable tack-rack prompt — the in-world front end for the existing
// mounts system, not a second mount, shop or summoning system.
//
// End to end: mounts already exist end-to-end (mounts.ts catalogue,
// milestone unlocks, selected-mount persistence; the engine summons
// the selected mount with [,] in story mode, out of combat) -> step
// inside an enterable stable, near its tack rack -> [E] reports the
// existing selected/mounted mount and its stamina, or the first
// mount's existing unlock requirement when none is selected, and
// points at the Mounts panel / [,] outside. The stable grants,
// unlocks, selects and summons nothing, waives no requirement, and
// never touches credits/paid balance. (Cheat vehicles are a separate
// achievement-cheat system and are not stabled or mentioned here.)
//
// The prompt only fires inside the building (local-footprint test),
// so standing behind the back wall outside never triggers it through
// the wall, and only within the station's interact radius.

import type { EnterableBuildingHandle } from './blueprintWorld';
import { isInsideEnterableBuilding } from './hearthCooking';
import { MOUNTS, mountById, mountUnlockLabel } from './mounts';

/** Snapshot of the engine's existing mount state (read-only here). */
export interface StableMountSnapshot {
  selectedId: string | null;
  mountedId: string | null;
  stamina: number;
  staminaMax: number;
}

/**
 * The mount station the player can use right now: inside its stable
 * and within the station radius of the tack rack. Null outside,
 * behind a wall, too far away, or for any other building kind.
 */
export function usableMountStation(
  buildings: readonly EnterableBuildingHandle[], x: number, z: number,
): EnterableBuildingHandle | null {
  for (const building of buildings) {
    const station = building.mountStation;
    if (!station) continue;
    if (!isInsideEnterableBuilding(building, x, z)) continue;
    if (Math.hypot(x - station.position.x, z - station.position.z)
      <= station.interactRadius) return building;
  }
  return null;
}

export interface StableMountView {
  /** Nearby-prompt label. */
  label: string;
  selectedName: string | null;
  mounted: boolean;
  catalogueSize: number;
  grants: false;
}

export function stableMountView(
  building: EnterableBuildingHandle, snapshot: StableMountSnapshot,
): StableMountView {
  const station = building.mountStation?.label ?? 'Tack Rack';
  const selected = mountById(snapshot.selectedId);
  const detail = selected
    ? `${selected.name} selected; summon outside with [,], `
      + 'change mounts in the Mounts panel'
    : `no mount selected yet; first mount: ${MOUNTS[0].name} — `
      + mountUnlockLabel(MOUNTS[0].source);
  return {
    label: `[E] ${station} — check your mount (${detail})`,
    selectedName: selected?.name ?? null,
    mounted: mountById(snapshot.mountedId) !== null,
    catalogueSize: MOUNTS.length,
    grants: false,
  };
}

export interface StableMountResult {
  ok: true;
  selectedName: string | null;
  message: string;
  grants: false;
}

/**
 * Check the tack rack once. Pure report only: reads the existing
 * mount catalogue/state and guides to the Mounts panel and the [,]
 * summon (outside, story mode, out of combat — the engine's rules);
 * grants/unlocks/selects/summons nothing.
 */
export function useTackRack(
  building: EnterableBuildingHandle, snapshot: StableMountSnapshot,
): StableMountResult {
  const view = stableMountView(building, snapshot);
  const selected = mountById(snapshot.selectedId);
  const guidance = !selected
    ? `No mount selected yet — ${MOUNTS[0].name} is first: `
      + `${mountUnlockLabel(MOUNTS[0].source)}. Unlocks come from the `
      + 'existing milestones; the stable itself grants and unlocks '
      + 'nothing.'
    : `${selected.name} is selected (cruise ${selected.cruiseSpeed} m/s, `
      + `boost ${selected.boostSpeed} m/s, stamina `
      + `${Math.max(0, Math.floor(snapshot.stamina))}/`
      + `${Math.max(0, Math.floor(snapshot.staminaMax))}) — summon it `
      + 'outside with [,] or change mounts in the Mounts panel; the '
      + 'stable summons nothing indoors.';
  return {
    ok: true,
    selectedName: view.selectedName,
    message: `${building.label} — ${guidance}`,
    grants: false,
  };
}

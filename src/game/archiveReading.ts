// Archive-reading prompt — the in-world front end for the existing
// Codex, not a second lore system and not an unlock gate.
//
// End to end: the Codex already exists (presentation.CODEX, readable
// on the menu chips) -> step inside an enterable archive, near its
// reading desk -> [E] reads the next Codex entry in place, in order,
// wrapping after the last. The archive grants/unlocks nothing, waives
// nothing, and never touches credits/paid balance.
//
// The prompt only fires inside the building (local-footprint test),
// so standing behind the back wall outside never triggers it through
// the wall, and only within the station's interact radius.

import type { EnterableBuildingHandle } from './blueprintWorld';
import { isInsideEnterableBuilding } from './hearthCooking';
import { CODEX, type CodexEntry } from './presentation';

/**
 * The reading station the player can use right now: inside its
 * archive and within the station radius of the desk. Null outside,
 * behind a wall, too far away, or for inns/forges/infirmaries.
 */
export function usableReadingStation(
  buildings: readonly EnterableBuildingHandle[], x: number, z: number,
): EnterableBuildingHandle | null {
  for (const building of buildings) {
    const station = building.readingStation;
    if (!station) continue;
    if (!isInsideEnterableBuilding(building, x, z)) continue;
    if (Math.hypot(x - station.position.x, z - station.position.z)
      <= station.interactRadius) return building;
  }
  return null;
}

/** Sanitise a carried reading index into the Codex range. */
export function archiveCodexIndex(index: number): number {
  if (!Number.isFinite(index) || CODEX.length === 0) return 0;
  const whole = Math.floor(index);
  return ((whole % CODEX.length) + CODEX.length) % CODEX.length;
}

export interface ArchiveView {
  /** Nearby-prompt label. */
  label: string;
  entry: CodexEntry;
  index: number;
  total: number;
  grants: false;
}

export function archiveView(
  building: EnterableBuildingHandle, index: number,
): ArchiveView {
  const station = building.readingStation?.label ?? 'Reading Desk';
  const at = archiveCodexIndex(index);
  const entry = CODEX[at];
  return {
    label: `[E] ${station} — read Codex: ${entry.title} `
      + `(${at + 1}/${CODEX.length}; full Codex on the menu chips)`,
    entry, index: at, total: CODEX.length, grants: false,
  };
}

export interface ArchiveResult {
  ok: true;
  entry: CodexEntry;
  /** Index the engine should carry for the next read (wraps). */
  nextIndex: number;
  message: string;
  grants: false;
}

/**
 * Read once at the desk. Pure decision only: returns the existing
 * Codex entry's own copy and the next index; grants/unlocks nothing.
 */
export function useArchive(
  building: EnterableBuildingHandle, index: number,
): ArchiveResult {
  const view = archiveView(building, index);
  return {
    ok: true,
    entry: view.entry,
    nextIndex: archiveCodexIndex(view.index + 1),
    message: `${building.label} — Codex (${view.index + 1}/${view.total}) `
      + `${view.entry.title}: ${view.entry.body}`,
    grants: false,
  };
}

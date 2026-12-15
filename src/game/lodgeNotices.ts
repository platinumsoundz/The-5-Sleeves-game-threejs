// Lodge notice-board prompt — the in-world front end for the
// existing bundled developer notices, not a live feed and not a
// second notice system.
//
// End to end: the notices already exist (socialDaily
// DEVELOPER_NOTICES, bundled with this build, live: false,
// displayOnly, also readable in the social panel) -> step inside an
// enterable guild lodge, near its notice board -> [E] reads the
// next bundled notice in place, in order, wrapping after the last.
// The lodge grants/sends nothing, marks nothing read (the social
// panel owns read/unread), and never touches credits/paid balance.
//
// The prompt only fires inside the building (local-footprint test),
// so standing behind the back wall outside never triggers it through
// the wall, and only within the station's interact radius.

import type { EnterableBuildingHandle } from './blueprintWorld';
import { isInsideEnterableBuilding } from './hearthCooking';
import { DEVELOPER_NOTICES, type DeveloperNotice } from './socialDaily';

/**
 * The notice station the player can use right now: inside its lodge
 * and within the station radius of the board. Null outside, behind
 * a wall, too far away, or for any other building kind.
 */
export function usableNoticeStation(
  buildings: readonly EnterableBuildingHandle[], x: number, z: number,
): EnterableBuildingHandle | null {
  for (const building of buildings) {
    const station = building.noticeStation;
    if (!station) continue;
    if (!isInsideEnterableBuilding(building, x, z)) continue;
    if (Math.hypot(x - station.position.x, z - station.position.z)
      <= station.interactRadius) return building;
  }
  return null;
}

/** Sanitise a carried notice index into the bundled-notice range. */
export function lodgeNoticeIndex(index: number): number {
  if (!Number.isFinite(index) || DEVELOPER_NOTICES.length === 0) return 0;
  const whole = Math.floor(index);
  return ((whole % DEVELOPER_NOTICES.length) + DEVELOPER_NOTICES.length)
    % DEVELOPER_NOTICES.length;
}

export interface LodgeNoticeView {
  /** Nearby-prompt label. */
  label: string;
  notice: DeveloperNotice;
  index: number;
  total: number;
  grants: false;
}

export function lodgeNoticeView(
  building: EnterableBuildingHandle, index: number,
): LodgeNoticeView {
  const station = building.noticeStation?.label ?? 'Lodge Notice Board';
  const at = lodgeNoticeIndex(index);
  const notice = DEVELOPER_NOTICES[at];
  return {
    label: `[E] ${station} — read bundled notice: ${notice.title} `
      + `(${at + 1}/${DEVELOPER_NOTICES.length}; bundled with this build, not a live feed)`,
    notice, index: at, total: DEVELOPER_NOTICES.length, grants: false,
  };
}

export interface LodgeNoticeResult {
  ok: true;
  notice: DeveloperNotice;
  /** Index the engine should carry for the next read (wraps). */
  nextIndex: number;
  message: string;
  grants: false;
}

/**
 * Read once at the board. Pure decision only: returns the existing
 * bundled notice's own copy and the next index; grants/sends
 * nothing and marks nothing read.
 */
export function useLodgeNoticeBoard(
  building: EnterableBuildingHandle, index: number,
): LodgeNoticeResult {
  const view = lodgeNoticeView(building, index);
  return {
    ok: true,
    notice: view.notice,
    nextIndex: lodgeNoticeIndex(view.index + 1),
    message: `${building.label} — bundled notice `
      + `(${view.index + 1}/${view.total}, ${view.notice.date}, not live) `
      + `${view.notice.title}: ${view.notice.body}`,
    grants: false,
  };
}

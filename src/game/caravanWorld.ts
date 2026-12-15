// Caravan world-entity prep: turns today's spoke-caravan schedule
// (spokeCaravans.ts, Blueprint A disc space) into render-ready entity
// descriptors mapped into a host scene's bounds — the same disc->bounds
// mapping gathering nodes use (gathering.ts mapGatherNode). This is prep:
// no scene spawns these yet, and aid is still recorded from the Host
// Links panel in Story mode after arrival. When the Blueprint A host
// lands (Ashley + Valerie gate), the scene consumes these descriptors
// directly: position, heading, crate count and a proximity aid prompt.
//
// Canon: four domains; the Dark spoke is a region route with domain
// null, never a fifth domain. Cipher is never cargo, escort or route.
// Caravans stabilise settlement life; they do not fix the world, grant
// Sleeve power, or touch credits / any paid balance.
import {
  caravanAt, caravanRoute, caravanSchedule,
  type CaravanAt, type CaravanSpoke,
} from './spokeCaravans';

export interface CaravanBounds { minX: number; maxX: number; minZ: number; maxZ: number }

/** Blueprint A settlement ring radius the caravan routes run to. */
export const CARAVAN_DISC_RADIUS = 2300;
/** How close (scene metres) a player must be for the aid prompt. */
export const CARAVAN_AID_RADIUS_METRES = 6;

export interface CaravanEntity {
  id: string;
  spoke: CaravanSpoke;
  domain: 'wind' | 'water' | 'earth' | 'fire' | null;
  state: CaravanAt['state'];
  /** Scene-space position (disc position mapped into host bounds). */
  x: number;
  z: number;
  /** Heading in radians, atan2(dx, dz) convention like enemy yaw. */
  heading: number;
  crates: number;
  cargoLabel: string;
  progress: number;
  /** True only while en route or arrived — scheduled/held stay at Centre. */
  visibleOnRoad: boolean;
  prompt: string;
}

const clamp01 = (value: number): number =>
  (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);

/** Map a Blueprint A disc point into host scene bounds (centre = bounds centre). */
export function mapCaravanPoint(
  point: { x: number; z: number },
  bounds: CaravanBounds,
): { x: number; z: number } {
  const u = clamp01((point.x / CARAVAN_DISC_RADIUS + 1) / 2);
  const v = clamp01((point.z / CARAVAN_DISC_RADIUS + 1) / 2);
  return {
    x: bounds.minX + u * (bounds.maxX - bounds.minX),
    z: bounds.minZ + v * (bounds.maxZ - bounds.minZ),
  };
}

export function caravanEntity(at: CaravanAt, bounds: CaravanBounds): CaravanEntity {
  const route = caravanRoute(at.spoke);
  const pos = mapCaravanPoint(at.position, bounds);
  const dest = route ? mapCaravanPoint(route.to, bounds) : pos;
  const heading = Math.atan2(dest.x - pos.x, dest.z - pos.z);
  const label = `${at.spoke[0].toUpperCase() + at.spoke.slice(1)} relief caravan`;
  return {
    id: at.id,
    spoke: at.spoke,
    domain: at.domain,
    state: at.state,
    x: pos.x,
    z: pos.z,
    heading: Number.isFinite(heading) ? heading : 0,
    crates: at.crates,
    cargoLabel: at.cargoLabel,
    progress: clamp01(at.progress),
    visibleOnRoad: at.state === 'en-route' || at.state === 'arrived',
    prompt: at.state === 'arrived'
      ? `${label} arrived — ${at.cargoLabel.toLowerCase()} delivered. Aid can be recorded in Host Links.`
      : at.state === 'en-route'
        ? `${label} on the road — ${at.crates} crates of ${at.cargoLabel.toLowerCase()}.`
        : at.notice,
  };
}

/** All five of today's caravan entities for a host scene's bounds. */
export function caravanEntities(
  dayIndex: number,
  hourUtc: number,
  bounds: CaravanBounds,
): CaravanEntity[] {
  return (caravanSchedule(dayIndex) ?? [])
    .map((entry) => caravanAt(dayIndex, entry.spoke, hourUtc))
    .filter((entry): entry is CaravanAt => entry !== null)
    .map((entry) => caravanEntity(entry, bounds));
}

/** Nearest visible caravan within aid radius of a scene position, or null. */
export function nearestCaravanEntity(
  entities: readonly CaravanEntity[],
  position: { x: number; z: number },
  maxDistance = CARAVAN_AID_RADIUS_METRES,
): (CaravanEntity & { distance: number }) | null {
  let best: (CaravanEntity & { distance: number }) | null = null;
  for (const entity of entities) {
    if (!entity.visibleOnRoad) continue;
    const distance = Math.hypot(entity.x - position.x, entity.z - position.z);
    if (distance <= maxDistance && (!best || distance < best.distance)) {
      best = { ...entity, distance };
    }
  }
  return best;
}

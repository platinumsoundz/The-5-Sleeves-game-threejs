// Spoke route planner (mass-dev slice B, local only, not playtested):
// links the Blueprint A waypoint atlas (handoverSystems WAYPOINTS /
// suggestedRoute / travelTimes) into the World Map + Minimap, which
// previously showed markers/fast-travel but no walkable route. Pure
// logic only: planning or pinning a route grants no travel, unlock,
// discovery or reward — walking/fast-travel stay host-validated.
// Canon: Blueprint A disc r4600, settlements r2300, towers r3700;
// Dark is a Darkness-spirit identity (domain null), never a domain;
// Cipher has no waypoint and appears only after the first tower.

import type { AtlasPoint } from './atlasMirror';
import {
  WAYPOINTS, cardinalOf, guidanceTo, suggestedRoute, travelTimes,
  waypointById, type Waypoint,
} from './handoverSystems';

export const ROUTE_PIN_STORAGE_KEY = 'five_sleeves_route_pin_v1';
export const ROUTE_PIN_EVENT = 'five-sleeves:route-pin';

export interface RouteLeg {
  fromLabel: string;
  toLabel: string;
  distance: number;
  bearingDeg: number;
  cardinal: string;
}

export interface SpokeRoutePlan {
  destination: Waypoint;
  legs: RouteLeg[];
  totalDistance: number;
  /** Seconds at walk / sprint-cycle (stamina-aware) / mount gallop. */
  etaSec: { walk: number; sprintCycle: number; mountGallop: number };
  viaCentre: boolean;
  arrived: boolean;
  notes: string[];
}

const labelFor = (point: AtlasPoint, destination: Waypoint, isLast: boolean): string => {
  if (isLast) return destination.label;
  if (point.x === 0 && point.z === 0) return 'Centre (Training Yard)';
  return 'Your position';
};

/** Plan a spoke-road route from an Atlas-space position to a waypoint. */
export function planSpokeRoute(
  from: AtlasPoint,
  destinationId: unknown,
  opts: { firstTowerStabilised?: boolean } = {},
): SpokeRoutePlan | null {
  const destination = waypointById(destinationId);
  if (!destination || !Number.isFinite(from?.x) || !Number.isFinite(from?.z)) return null;
  const points = suggestedRoute(from, destination);
  const legs: RouteLeg[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const g = guidanceTo(points[i - 1], points[i]);
    if (g.distance < 1) continue;
    legs.push({
      fromLabel: i === 1 ? 'Your position' : labelFor(points[i - 1], destination, false),
      toLabel: labelFor(points[i], destination, i === points.length - 1),
      distance: Math.round(g.distance),
      bearingDeg: Math.round(g.bearingDeg),
      cardinal: cardinalOf(g.bearingDeg),
    });
  }
  const totalDistance = legs.reduce((sum, leg) => sum + leg.distance, 0);
  const times = travelTimes(totalDistance);
  const notes: string[] = [
    'Guidance only — pinning a route grants no travel, discovery or unlock.',
  ];
  if (destination.region === 'dark') {
    notes.push('Dark is the Darkness-spirit identity, not a domain (domain: none).');
  }
  if (destination.kind === 'tower' && !opts.firstTowerStabilised) {
    notes.push('Cipher appears only after the first tower is stabilised; '
      + 'fast travel stays locked until then — walk the spoke road.');
  }
  if (legs.length > 1) notes.push('Cross-spoke route via the Centre spoke roads.');
  return {
    destination,
    legs,
    totalDistance,
    etaSec: {
      walk: Math.round(times.walkSec),
      sprintCycle: Math.round(times.sprintCycleRoadSec),
      mountGallop: Math.round(times.mountGallopSec),
    },
    viaCentre: legs.length > 1,
    arrived: totalDistance <= 24,
    notes,
  };
}

/** Destinations offered by the planner: settlements + towers + centre. */
export const ROUTE_DESTINATIONS: readonly Waypoint[] = Object.freeze(
  WAYPOINTS.filter((w) => w.kind !== 'road-via'),
);

export function formatEta(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return 'here';
  if (sec < 60) return `${Math.round(sec)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s ? `${m}m ${s}s` : `${m}m`;
}

// --- Pin persistence (injected storage so checks run in Node) --------------
export interface RoutePinStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function loadRoutePin(storage?: RoutePinStorage | null): Waypoint | null {
  try {
    const raw = storage?.getItem(ROUTE_PIN_STORAGE_KEY);
    return raw ? waypointById(raw) : null;
  } catch {
    return null;
  }
}

export function saveRoutePin(
  destinationId: unknown,
  storage?: RoutePinStorage | null,
): Waypoint | null {
  const destination = waypointById(destinationId);
  try {
    if (destination) storage?.setItem(ROUTE_PIN_STORAGE_KEY, destination.id);
    else storage?.removeItem(ROUTE_PIN_STORAGE_KEY);
  } catch {
    // Storage blocked/full: pin simply does not persist.
  }
  return destination;
}

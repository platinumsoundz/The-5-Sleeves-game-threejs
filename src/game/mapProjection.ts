import { DIORAMA_DISC_RADIUS } from './atlasMirror';

/**
 * One projection for every map surface (radar minimap, tactical map,
 * Blueprint A disc inset) so they cannot disagree about where things
 * are. Conventions, shared with the 3D world: north is -z (up on
 * every map), east is +x (right), bearings run clockwise from north.
 * The controller's yaw faces (sin yaw, cos yaw), so yaw = PI faces
 * north (-z) and yaw = PI/2 faces east (+x).
 */

/** Screen rotation (deg, clockwise from up) for a controller yaw. */
export function headingDegFromYaw(yaw: number): number {
  return (Math.atan2(Math.sin(yaw), -Math.cos(yaw)) * 180) / Math.PI;
}

/**
 * Tactical-map bounds: a square, so x and z share one scale and
 * headings/distances are not stretched. +/-84 covers the on-foot
 * clamp (r82) and every settlement (r75) with a small margin;
 * towers (r~121) sit off this map and belong to the disc atlas.
 */
export const TACTICAL_HALF_EXTENT = 84;

export function tacticalPercent(
  x: number,
  z: number,
  halfExtent = TACTICAL_HALF_EXTENT,
): { left: string; top: string; xPercent: number; yPercent: number; offMap: boolean } {
  const rawX = ((x + halfExtent) / (halfExtent * 2)) * 100;
  const rawY = ((z + halfExtent) / (halfExtent * 2)) * 100;
  const clamp = (value: number) => Math.min(98, Math.max(2, value));
  const xPercent = clamp(rawX);
  const yPercent = clamp(rawY);
  return {
    left: `${xPercent.toFixed(2)}%`,
    top: `${yPercent.toFixed(2)}%`,
    xPercent,
    yPercent,
    offMap: rawX !== xPercent || rawY !== yPercent,
  };
}

/** Diameter of a world-space circle as a % of the tactical map. */
export function tacticalDiameterPercent(radius: number, halfExtent = TACTICAL_HALF_EXTENT): number {
  return ((radius * 2) / (halfExtent * 2)) * 100;
}

export interface RadarOffset {
  x: number;
  y: number;
  /** True when the point lies beyond range and was pulled to the rim. */
  clamped: boolean;
  distance: number;
}

/**
 * Player-centred radar offset in pixels. Points beyond `worldRange`
 * are clamped onto the rim (direction stays true) and flagged, so
 * callers can dim/hide them instead of plotting a false position.
 */
export function radarOffset(
  dx: number,
  dz: number,
  radarRadius: number,
  worldRange: number,
): RadarOffset {
  const scale = radarRadius / worldRange;
  let rx = dx * scale;
  let ry = dz * scale;
  const dist = Math.hypot(rx, ry);
  const rim = radarRadius - 6;
  let clamped = false;
  if (dist > rim) {
    const ratio = rim / dist;
    rx *= ratio;
    ry *= ratio;
    clamped = true;
  }
  return {
    x: radarRadius + rx,
    y: radarRadius + ry,
    clamped,
    distance: Math.hypot(dx, dz),
  };
}

/**
 * Player position on the Blueprint A disc inset. The story world is
 * the locked disc built at diorama scale (r150), so the player's
 * diorama position projects onto the disc with the same scale the
 * settlements/towers use — at a settlement the dot sits on that
 * settlement's marker. Clamped to the disc rim.
 */
export function dioramaDiscPercent(x: number, z: number): { xPercent: number; yPercent: number } {
  const scale = 50 / DIORAMA_DISC_RADIUS;
  let px = 50 + x * scale;
  let py = 50 + z * scale;
  const dx = px - 50;
  const dy = py - 50;
  const dist = Math.hypot(dx, dy);
  if (dist > 48) {
    px = 50 + (dx / dist) * 48;
    py = 50 + (dy / dist) * 48;
  }
  return { xPercent: px, yPercent: py };
}

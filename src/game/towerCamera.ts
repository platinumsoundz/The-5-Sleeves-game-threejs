/**
 * Tower-shaft camera mitigation (2026-12-15).
 *
 * Problem (measured, scripts/check-tower-camera.mjs baseline): inside a
 * tower shaft (inner radius ~2.65–2.97m) the generic third-person
 * camera (combatDepth.collideCamera, minDistance 0.9) ended up INSIDE
 * a collider in ~380–459 of 3680 sampled head/yaw/pitch/dist poses per
 * configuration. Two causes: (1) minDistance forces the camera 0.9m
 * from the head even when the wall behind the player is closer, so it
 * sits inside/through the ring wall at landing edges; (2) the engine
 * damps the camera position toward the safe point, and the damped path
 * cuts corners through wall/floor segments while swinging around the
 * spiral. Top-down 2.5D (minDistance 2.2, +13.5m up) always clipped
 * the landing/roof slabs in the shaft.
 *
 * Mitigation, pull-in + swing (no wall fade: shaft walls are shared-
 * material InstancedMeshes, fading would need per-tower transparent
 * materials, sorting cost and would fade every tower at once):
 *  - In the shaft the desired distance is capped (SHAFT_CAMERA.maxDist)
 *    so the camera stops trying to leave the tower.
 *  - `resolveShaftCamera` tries the desired direction first, then a
 *    deterministic fan of yaw offsets (and lowered-elevation variants
 *    for the top-down case), picking the first candidate that keeps a
 *    preferred clearance, else the longest clear candidate. There is
 *    NO min-distance floor that can push through a wall: the returned
 *    segment head→camera never enters a collider (boxes the head is
 *    already inside are exempt, same rule as collideCamera — doorway
 *    lintels / the slab above the stair must not pin the camera), and
 *    the camera keeps `margin` clearance before the hit face (margin
 *    0.35 > camera near plane 0.1).
 *  - The engine re-runs the resolver on the DAMPED position every
 *    frame in the shaft, so damping can no longer carry the camera
 *    through a wall between frames.
 *
 * Perf bound: colliders are prefiltered to the candidate segment's
 * AABB (cheap comparisons, no hypot) before any slab test; the engine
 * passes a cached tower-local collider list, not all ~3k world
 * colliders. Fast path (desired direction clear) is one candidate.
 * Worst case is a fixed fan of 13 candidates over the prefiltered set;
 * `segmentTests` in the result lets checks assert the bound.
 *
 * Pure logic only — no THREE, no DOM — so check-tower-camera.mjs can
 * drive ascent/descent camera sims headlessly. Test-checked, not
 * playtested: see docs/TOWER-CAMERA-PLAYTEST.md.
 */
import {
  segmentBoxEntryT, type CameraBox, type Vec3Like,
} from './combatDepth';

export const SHAFT_CAMERA = Object.freeze({
  /** Desired third-person distance cap inside a shaft (inner r ~2.9). */
  maxDist: 3.4,
  /** Clearance kept before a hit face; must exceed the near plane. */
  margin: 0.35,
  /** A candidate this clear is accepted without trying more of the fan. */
  preferredClear: 0.9,
  /** Horizontal distance from tower centre that counts as "in shaft". */
  shaftRadius: 3.8,
  /** Above the tower base; crown roof top is +13.15 (TOWER_ASCENT). */
  shaftTop: 13.4,
});

/** Structural tower shape (blueprintWorld TowerHandle satisfies it). */
export interface ShaftTowerLike {
  atlasId: string;
  centre: Vec3Like;
}

/** Tower whose shaft the position is inside, or null (open world). */
export function towerShaftAt<T extends ShaftTowerLike>(
  towers: readonly T[], pos: Vec3Like,
): T | null {
  for (const tower of towers) {
    if (Math.hypot(pos.x - tower.centre.x, pos.z - tower.centre.z)
      > SHAFT_CAMERA.shaftRadius) continue;
    const dy = pos.y - tower.centre.y;
    if (dy >= -0.6 && dy <= SHAFT_CAMERA.shaftTop) return tower;
  }
  return null;
}

/**
 * Colliders that can possibly block a camera inside this tower: AABB
 * intersects the shaft cylinder's bounding box expanded by the camera
 * cap. Computed once per tower by the engine and cached.
 */
export function shaftColliders(
  colliders: readonly CameraBox[], tower: ShaftTowerLike,
): CameraBox[] {
  const r = SHAFT_CAMERA.shaftRadius + SHAFT_CAMERA.maxDist;
  const minX = tower.centre.x - r;
  const maxX = tower.centre.x + r;
  const minZ = tower.centre.z - r;
  const maxZ = tower.centre.z + r;
  const minY = tower.centre.y - 1;
  const maxY = tower.centre.y + SHAFT_CAMERA.shaftTop + 1;
  return colliders.filter((b) => b.maxX >= minX && b.minX <= maxX
    && b.maxZ >= minZ && b.minZ <= maxZ
    && b.maxY >= minY && b.minY <= maxY);
}

export interface ShaftCameraResult {
  position: Vec3Like;
  /** True when the desired pose was pulled in / swung aside. */
  adjusted: boolean;
  /** Clear distance from head along the chosen direction. */
  clearDistance: number;
  /** Slab tests performed (perf-bound evidence for checks). */
  segmentTests: number;
  /** Colliders surviving the segment-AABB prefilter. */
  examined: number;
}

const YAW_FAN_DEG: readonly number[] = [
  0, 25, -25, 50, -50, 80, -80, 115, -115, 150, -150, 180,
];

/**
 * Resolve a shaft camera pose. `desired` is the engine's uncapped
 * third-person (or top-down) target; distance is capped to maxDist.
 * Deterministic: same inputs, same pose (fan order is fixed).
 */
export function resolveShaftCamera(
  head: Vec3Like,
  desired: Vec3Like,
  colliders: readonly CameraBox[],
  opts: { maxDist?: number; margin?: number; pullInOnly?: boolean } = {},
): ShaftCameraResult {
  const maxDist = opts.maxDist ?? SHAFT_CAMERA.maxDist;
  const margin = opts.margin ?? SHAFT_CAMERA.margin;
  let dx = desired.x - head.x;
  let dy = desired.y - head.y;
  let dz = desired.z - head.z;
  const desiredDist = Math.hypot(dx, dy, dz);
  if (desiredDist < 1e-6) {
    return {
      position: { ...head }, adjusted: false, clearDistance: 0,
      segmentTests: 0, examined: 0,
    };
  }
  const capped = Math.min(desiredDist, maxDist);
  const scale = capped / desiredDist;
  dx *= scale; dy *= scale; dz *= scale;

  let segmentTests = 0;
  let examined = 0;
  let best: { pos: Vec3Like; clear: number; order: number } | null = null;

  // Candidate directions: yaw fan at full elevation, then the same
  // fan flattened (dy scaled down) so a top-down pose can settle into
  // a tight over-shoulder instead of pinning under a slab. The
  // flattened pass only runs when nothing preferred was found.
  // pullInOnly (damped-pose re-resolve): only shorten along the
  // current direction, never swing/lengthen — damping stays smooth.
  const elevations = opts.pullInOnly ? [1] : [1, 0.35, 0];
  const fan = opts.pullInOnly ? [0] : YAW_FAN_DEG;
  for (const elevationScale of elevations) {
    for (let i = 0; i < fan.length; i++) {
      const rad = (fan[i] * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const cx = dx * cos - dz * sin;
      const cz = dx * sin + dz * cos;
      const cy = dy * elevationScale;
      const candDist = Math.hypot(cx, cy, cz);
      if (candDist < 1e-6) continue;
      const target = { x: head.x + cx, y: head.y + cy, z: head.z + cz };
      // Segment-AABB prefilter: only boxes overlapping the segment's
      // bounding box (expanded by margin) can be entered.
      const loX = Math.min(head.x, target.x) - margin;
      const hiX = Math.max(head.x, target.x) + margin;
      const loY = Math.min(head.y, target.y) - margin;
      const hiY = Math.max(head.y, target.y) + margin;
      const loZ = Math.min(head.z, target.z) - margin;
      const hiZ = Math.max(head.z, target.z) + margin;
      let bestT = 1;
      for (const box of colliders) {
        if (box.maxX < loX || box.minX > hiX || box.maxY < loY
          || box.minY > hiY || box.maxZ < loZ || box.minZ > hiZ) continue;
        examined++;
        const headInside = head.x > box.minX && head.x < box.maxX
          && head.y > box.minY && head.y < box.maxY
          && head.z > box.minZ && head.z < box.maxZ;
        if (headInside) continue;
        segmentTests++;
        const t = segmentBoxEntryT(head, target, box);
        if (t !== null && t < bestT) bestT = t;
      }
      // No min-distance floor: clear can shrink toward 0 rather than
      // push the camera through the wall behind the player.
      const clear = bestT >= 1
        ? candDist
        : Math.max(0, bestT * candDist - margin);
      const order = (elevationScale === 1 ? 0 : elevationScale === 0.35 ? 100 : 200) + i;
      if (!best || clear > best.clear + 1e-9) {
        const t = clear / candDist;
        best = {
          pos: { x: head.x + cx * t, y: head.y + cy * t, z: head.z + cz * t },
          clear, order,
        };
      }
      // Desired direction clear enough: fast path, no fan needed.
      if (i === 0 && elevationScale === 1
        && clear >= Math.min(capped, SHAFT_CAMERA.preferredClear)
        && bestT >= 1) break;
      if (best.clear >= Math.min(capped, SHAFT_CAMERA.preferredClear)
        && i >= 2) break;
    }
    if (best && best.clear >= Math.min(capped, SHAFT_CAMERA.preferredClear)) break;
  }

  const chosen = best ?? { pos: { ...head }, clear: 0, order: 0 };
  return {
    position: chosen.pos,
    adjusted: chosen.order !== 0 || chosen.clear < capped - 1e-6
      || desiredDist > maxDist,
    clearDistance: chosen.clear,
    segmentTests,
    examined,
  };
}

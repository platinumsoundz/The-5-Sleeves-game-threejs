// BMX sport yard + pelican companion — original traversal slice.
//
// Canon/cheat boundary (standing rules): vehicles are cheat-only in the
// story game and never canon rewards. This slice therefore lives entirely
// OUTSIDE the story: it is a labelled non-canon sport mode in the Guild
// minigames yard. The bike cannot enter story, ranked, PvP or
// story-critical play, grants no progression, credits or unlocks, and its
// display score never maps to any paid balance. `evaluateSportEntry`
// enforces that gate in code, not just in copy.
//
// The pelican is an original companion character for the yard: it scouts
// the next ring, perches when the rider rests, and answers a call. No
// code, assets, names or course layouts come from any other project; the
// only inspiration is the generic idea of bike traversal with a bird
// companion.

export const SPORT_YARD = Object.freeze({
  id: 'guild-sport-yard',
  canon: false as const,
  mode: 'sport' as const,
  rewards: 'display-only' as const,
});

export type SportEntryContext = {
  mode: string;
  ranked?: boolean;
  pvp?: boolean;
  storyCritical?: boolean;
};

export function evaluateSportEntry(ctx: SportEntryContext): { allowed: boolean; reason: string } {
  if (ctx.ranked) return { allowed: false, reason: 'sport-yard-blocked-ranked' };
  if (ctx.pvp) return { allowed: false, reason: 'sport-yard-blocked-pvp' };
  if (ctx.storyCritical) return { allowed: false, reason: 'sport-yard-blocked-story-critical' };
  if (ctx.mode !== 'sport' && ctx.mode !== 'minigames' && ctx.mode !== 'menu') {
    return { allowed: false, reason: `sport-yard-not-in-${ctx.mode}` };
  }
  return { allowed: true, reason: 'non-canon-sport-yard' };
}

// --- Course ------------------------------------------------------------------

export interface CourseRing {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface CourseRamp {
  id: string;
  x: number;
  z: number;
  radius: number;
  /** Launch strength multiplier at full speed. */
  power: number;
}

/** Original fixed ring course around the yard (sequential checkpoints). */
export const SPORT_RINGS: readonly CourseRing[] = Object.freeze([
  { id: 'ring-1', x: 0, y: 1.4, z: -14, radius: 2.6 },
  { id: 'ring-2', x: 12, y: 1.4, z: -20, radius: 2.6 },
  { id: 'ring-3', x: 22, y: 2.2, z: -6, radius: 2.6 },
  { id: 'ring-4', x: 18, y: 1.4, z: 10, radius: 2.6 },
  { id: 'ring-5', x: 4, y: 2.6, z: 20, radius: 2.6 },
  { id: 'ring-6', x: -12, y: 1.4, z: 16, radius: 2.6 },
  { id: 'ring-7', x: -22, y: 2.2, z: 0, radius: 2.6 },
  { id: 'ring-8', x: -10, y: 1.4, z: -16, radius: 2.6 },
]);

export const SPORT_RAMPS: readonly CourseRamp[] = Object.freeze([
  { id: 'ramp-1', x: 16, z: -14, radius: 3, power: 1 },
  { id: 'ramp-2', x: -2, z: 14, radius: 3, power: 1.15 },
  { id: 'ramp-3', x: -18, z: -8, radius: 3, power: 0.9 },
]);

export const SPORT_BOUNDS = 34;
export const BIKE_MAX_SPEED = 13;
export const BIKE_MAX_REVERSE = -3;
const GRAVITY = 18;

// --- Bike --------------------------------------------------------------------

export interface BikeState {
  x: number;
  z: number;
  y: number;
  vy: number;
  yaw: number;
  speed: number;
  airborne: boolean;
  /** Accumulated spin (radians) during the current air. */
  airSpin: number;
  /** Display score banked from rings and landed tricks. */
  score: number;
  ringsCleared: number;
  elapsedMs: number;
  finished: boolean;
}

export interface BikeInput {
  /** -1 brake/reverse .. 1 pedal. */
  pedal: number;
  /** -1 left .. 1 right. */
  steer: number;
  /** Bunny-hop request (edge-triggered by caller). */
  hop: boolean;
  /** Spin trick held while airborne. */
  trick: boolean;
}

export function createBikeState(): BikeState {
  return {
    x: 0, z: 6, y: 0, vy: 0, yaw: Math.PI, speed: 0,
    airborne: false, airSpin: 0, score: 0, ringsCleared: 0,
    elapsedMs: 0, finished: false,
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * One fixed-ish step of bike movement. Pure: returns a new state.
 * Pedalling accelerates, steering authority grows with speed, ramps
 * launch a fast rider, hops work at any speed, spinning in the air
 * banks trick points only on a clean landing, and rings must be taken
 * in order. The yard fence clamps position (speed bleeds on contact).
 */
export function stepBike(prev: BikeState, input: BikeInput, dtSeconds: number): BikeState {
  const dt = clamp(Number.isFinite(dtSeconds) ? dtSeconds : 0, 0, 0.05);
  const s: BikeState = { ...prev };
  if (s.finished || dt === 0) return s;
  s.elapsedMs += dt * 1000;

  const pedal = clamp(input.pedal || 0, -1, 1);
  const steer = clamp(input.steer || 0, -1, 1);

  if (!s.airborne) {
    if (pedal > 0) s.speed += pedal * 7.5 * dt;
    else if (pedal < 0) s.speed += pedal * 10 * dt;
    // Rolling resistance.
    s.speed -= s.speed * 0.55 * dt;
    if (Math.abs(s.speed) < 0.04 && pedal === 0) s.speed = 0;
    s.speed = clamp(s.speed, BIKE_MAX_REVERSE, BIKE_MAX_SPEED);
    const authority = clamp(Math.abs(s.speed) / 6, 0, 1);
    s.yaw -= steer * 2.1 * authority * dt * (s.speed < 0 ? -1 : 1);

    if (input.hop) {
      s.vy = 5.2;
      s.airborne = true;
      s.airSpin = 0;
    } else {
      // Ramp launch needs real speed; a slow roll-over does nothing.
      const ramp = SPORT_RAMPS.find(
        (r) => Math.hypot(s.x - r.x, s.z - r.z) < r.radius,
      );
      if (ramp && s.speed > 5) {
        s.vy = (4 + s.speed * 0.55) * ramp.power;
        s.airborne = true;
        s.airSpin = 0;
      }
    }
  } else {
    if (input.trick) s.airSpin += 6.5 * dt;
    s.yaw -= steer * 0.7 * dt;
  }

  s.x += Math.sin(s.yaw) * s.speed * dt;
  s.z += Math.cos(s.yaw) * s.speed * dt;

  // Yard fence.
  const dist = Math.hypot(s.x, s.z);
  if (dist > SPORT_BOUNDS) {
    s.x *= SPORT_BOUNDS / dist;
    s.z *= SPORT_BOUNDS / dist;
    s.speed *= 0.6;
  }

  if (s.airborne) {
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= 0) {
      s.y = 0;
      s.vy = 0;
      s.airborne = false;
      const spins = Math.floor(Math.abs(s.airSpin) / (Math.PI * 2));
      if (spins > 0) s.score += spins * 150;
      s.airSpin = 0;
    }
  }

  // Next ring only — skipping ahead earns nothing.
  const ring = SPORT_RINGS[s.ringsCleared];
  if (ring) {
    const dx = s.x - ring.x;
    const dz = s.z - ring.z;
    const dy = (s.y + 1) - ring.y;
    if (Math.hypot(dx, dz) < ring.radius && Math.abs(dy) < 2.2) {
      s.ringsCleared += 1;
      s.score += 100;
      if (s.ringsCleared >= SPORT_RINGS.length) {
        s.finished = true;
        // Time bonus: par 90s, capped so a forged clock cannot inflate it.
        const seconds = s.elapsedMs / 1000;
        s.score += Math.max(0, Math.round((90 - Math.min(90, seconds)) * 5));
      }
    }
  }
  return s;
}

/** Display-score ceiling, for forged-save clamping. */
export const SPORT_MAX_SCORE = SPORT_RINGS.length * 100 + 450 + 8 * 150;

// --- Pelican companion ---------------------------------------------------------

export type PelicanMode = 'scout' | 'follow' | 'perched' | 'called';

export interface PelicanState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  mode: PelicanMode;
  flapPhase: number;
  /** 0..1; scouting drains slowly, perching restores. */
  stamina: number;
}

export function createPelicanState(): PelicanState {
  return { x: 3, y: 4, z: 2, yaw: 0, mode: 'scout', flapPhase: 0, stamina: 1 };
}

/**
 * Pelican behaviour: scouts (circles) the rider's next ring so the course
 * is readable without a minimap, drops to follow when tired, perches on
 * the nearest perch when the rider is stopped, and swoops to the rider
 * when called. Pure step, returns a new state.
 */
export function stepPelican(
  prev: PelicanState,
  bike: BikeState,
  perches: readonly { x: number; y: number; z: number }[],
  dtSeconds: number,
  called: boolean,
  timeSeconds: number,
): PelicanState {
  const dt = clamp(Number.isFinite(dtSeconds) ? dtSeconds : 0, 0, 0.05);
  const s: PelicanState = { ...prev };
  if (dt === 0) return s;
  s.flapPhase += dt * (s.mode === 'perched' ? 0.6 : 7);

  const riderStopped = Math.abs(bike.speed) < 0.4 && !bike.airborne;
  const nextRing = SPORT_RINGS[bike.ringsCleared];

  if (called) s.mode = 'called';
  else if (riderStopped && perches.length) s.mode = 'perched';
  else if (s.stamina < 0.2) s.mode = 'follow';
  else if (nextRing) s.mode = 'scout';
  else s.mode = 'follow';

  let tx = bike.x;
  let ty = bike.y + 3.2;
  let tz = bike.z;
  if (s.mode === 'scout' && nextRing) {
    const orbit = timeSeconds * 0.9;
    tx = nextRing.x + Math.cos(orbit) * 3.4;
    ty = nextRing.y + 2.4 + Math.sin(timeSeconds * 1.7) * 0.4;
    tz = nextRing.z + Math.sin(orbit) * 3.4;
    s.stamina = clamp(s.stamina - dt * 0.012, 0, 1);
  } else if (s.mode === 'perched') {
    let best = perches[0];
    let bestDist = Infinity;
    for (const perch of perches) {
      const d = Math.hypot(perch.x - bike.x, perch.z - bike.z);
      if (d < bestDist) { bestDist = d; best = perch; }
    }
    tx = best.x; ty = best.y + 0.55; tz = best.z;
    s.stamina = clamp(s.stamina + dt * 0.08, 0, 1);
  } else if (s.mode === 'called') {
    tx = bike.x + Math.sin(bike.yaw) * 2.2;
    ty = bike.y + 2.1;
    tz = bike.z + Math.cos(bike.yaw) * 2.2;
  } else {
    tx = bike.x - Math.sin(bike.yaw) * 3.4;
    ty = bike.y + 3 + Math.sin(timeSeconds * 1.3) * 0.35;
    tz = bike.z - Math.cos(bike.yaw) * 3.4;
    s.stamina = clamp(s.stamina + dt * 0.02, 0, 1);
  }

  const ease = 1 - Math.exp(-dt * (s.mode === 'called' ? 3.2 : 1.8));
  const dx = tx - s.x;
  const dz = tz - s.z;
  s.x += dx * ease;
  s.y += (ty - s.y) * ease;
  s.z += dz * ease;
  if (Math.hypot(dx, dz) > 0.2) s.yaw = Math.atan2(dx, dz);
  return s;
}

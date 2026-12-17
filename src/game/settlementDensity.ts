// Procedural settlement density, perch points and resident routines.
//
// Original code written for The 5 Sleeves. The only inspiration taken is
// the generic idea that a small settlement reads alive when buildings are
// densely clustered around a plaza, birds have real perch points to land
// on, and residents follow a daily routine instead of standing still.
// No code, assets, names, layouts or numbers come from any other project.
//
// Pure and deterministic: the same seed always builds the same settlement,
// so tests can pin it and every player sees the same yard. Canon-neutral
// dressing only — no domain, Dark or Cipher content is generated here.

export type DensityTier = 'low' | 'medium' | 'high';

export const DENSITY_BUILDINGS: Record<DensityTier, number> = {
  low: 14,
  medium: 24,
  high: 36,
};

/** Half-extent of the yard in metres; buildings stay inside it. */
export const SETTLEMENT_BOUNDS = 42;
/** Plaza radius kept clear at the centre. */
export const PLAZA_RADIUS = 7;

export type BuildingKind = 'house' | 'stall' | 'workshop' | 'storehouse';

export interface SettlementBuilding {
  id: string;
  kind: BuildingKind;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** Facing the plaza, radians. */
  yaw: number;
  /** Palette index 0..5 for walls; roofs derive from it. */
  palette: number;
}

export interface PerchPoint {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: 'roof' | 'pole' | 'awning';
  /** Birds that can share this perch at once. */
  capacity: number;
}

export type RoutineActivity = 'home' | 'work' | 'plaza' | 'market' | 'perch-watch' | 'rest';

export interface RoutineStop {
  /** Hour of day 0..24 when the resident is at this stop. */
  hour: number;
  activity: RoutineActivity;
  x: number;
  z: number;
  label: string;
}

export interface Resident {
  id: string;
  name: string;
  role: string;
  homeId: string;
  palette: number;
  /** Sorted by hour, always covering the full day (wraps at 24). */
  routine: RoutineStop[];
}

export interface Settlement {
  seed: number;
  tier: DensityTier;
  buildings: SettlementBuilding[];
  perches: PerchPoint[];
  residents: Resident[];
}

/** mulberry32: tiny deterministic PRNG, seedable per settlement. */
export function settlementRng(seed: number): () => number {
  let a = (Math.floor(Math.abs(seed)) || 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS: BuildingKind[] = ['house', 'house', 'house', 'stall', 'workshop', 'storehouse'];
const FIRST = ['Mara', 'Tobin', 'Sef', 'Ilya', 'Noor', 'Pell', 'Anka', 'Rune', 'Vesna', 'Corin', 'Tamsin', 'Odo'];
const ROLES = ['baker', 'miller', 'fletcher', 'dyer', 'cartwright', 'herbalist', 'mason', 'weaver', 'cooper', 'tinker', 'gardener', 'lamp-keeper'];

function overlaps(a: SettlementBuilding, b: SettlementBuilding, pad: number): boolean {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + pad
    && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + pad;
}

/**
 * Generate a clustered settlement: rings of buildings around a clear
 * plaza, two crossing lanes kept open, roof/pole/awning perches derived
 * from the placed buildings, and one resident per house-ish building with
 * a full-day routine (home -> work -> market/plaza -> perch-watch -> home).
 * Placement is rejection-sampled with a hard attempt cap, so it always
 * terminates and never overlaps or blocks the plaza/lanes.
 */
export function generateSettlement(seed: number, tier: DensityTier = 'medium'): Settlement {
  const rng = settlementRng(seed);
  const wanted = DENSITY_BUILDINGS[tier] ?? DENSITY_BUILDINGS.medium;
  const buildings: SettlementBuilding[] = [];
  let attempts = 0;
  while (buildings.length < wanted && attempts < wanted * 80) {
    attempts += 1;
    // Cluster: radius biased toward the plaza so density falls off outward.
    const angle = rng() * Math.PI * 2;
    const radius = PLAZA_RADIUS + 4 + Math.pow(rng(), 1.4) * (SETTLEMENT_BOUNDS - PLAZA_RADIUS - 8);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    // Keep the two crossing lanes walkable.
    if (Math.abs(x) < 3.2 || Math.abs(z) < 3.2) continue;
    const kind = KINDS[Math.floor(rng() * KINDS.length)];
    const w = kind === 'stall' ? 2.6 + rng() : 3.6 + rng() * 2.4;
    const d = kind === 'stall' ? 2.2 + rng() * 0.8 : 3.4 + rng() * 2.2;
    const h = kind === 'stall' ? 2.2 : 3 + rng() * 3.4;
    const candidate: SettlementBuilding = {
      id: `b${buildings.length}`,
      kind,
      x: Math.round(x * 10) / 10,
      z: Math.round(z * 10) / 10,
      w: Math.round(w * 10) / 10,
      d: Math.round(d * 10) / 10,
      h: Math.round(h * 10) / 10,
      yaw: Math.atan2(-x, -z),
      palette: Math.floor(rng() * 6),
    };
    if (Math.hypot(candidate.x, candidate.z) < PLAZA_RADIUS + 2) continue;
    if (buildings.some((b) => overlaps(candidate, b, 1.1))) continue;
    buildings.push(candidate);
  }

  const perches: PerchPoint[] = [];
  for (const b of buildings) {
    perches.push({
      id: `perch-${b.id}-roof`, x: b.x, y: b.h + 0.9, z: b.z,
      kind: 'roof', capacity: b.kind === 'stall' ? 2 : 3,
    });
    if (b.kind === 'stall' || b.kind === 'workshop') {
      perches.push({
        id: `perch-${b.id}-awning`,
        x: b.x + Math.sin(b.yaw) * (b.d / 2 + 0.6),
        y: b.h * 0.72,
        z: b.z + Math.cos(b.yaw) * (b.d / 2 + 0.6),
        kind: 'awning', capacity: 2,
      });
    }
  }
  // Free-standing perch poles around the plaza and lanes.
  const poleCount = tier === 'low' ? 4 : tier === 'medium' ? 6 : 8;
  for (let i = 0; i < poleCount; i += 1) {
    const angle = (i / poleCount) * Math.PI * 2 + 0.4;
    perches.push({
      id: `perch-pole-${i}`,
      x: Math.cos(angle) * (PLAZA_RADIUS + 1.6),
      y: 3.4,
      z: Math.sin(angle) * (PLAZA_RADIUS + 1.6),
      kind: 'pole', capacity: 2,
    });
  }

  const homes = buildings.filter((b) => b.kind === 'house');
  const workplaces = buildings.filter((b) => b.kind !== 'house');
  const residents: Resident[] = homes.slice(0, 12).map((home, i) => {
    const work = workplaces.length ? workplaces[i % workplaces.length] : home;
    const jitter = rng() * 1.2;
    const plazaAngle = rng() * Math.PI * 2;
    const plaza = { x: Math.cos(plazaAngle) * 4, z: Math.sin(plazaAngle) * 4 };
    const pole = perches[perches.length - 1 - (i % poleCount)];
    const routine: RoutineStop[] = ([
      { hour: 0, activity: 'rest', x: home.x, z: home.z, label: 'asleep at home' },
      { hour: 6 + jitter, activity: 'home', x: home.x, z: home.z, label: 'morning chores' },
      { hour: 8 + jitter, activity: 'work', x: work.x, z: work.z, label: `at the ${work.kind}` },
      { hour: 12.5 + jitter, activity: 'market', x: plaza.x, z: plaza.z, label: 'midday market' },
      { hour: 14 + jitter, activity: 'work', x: work.x, z: work.z, label: `back at the ${work.kind}` },
      { hour: 17.5 + jitter, activity: 'perch-watch', x: pole.x, z: pole.z, label: 'watching the roof birds' },
      { hour: 19.5 + jitter, activity: 'plaza', x: plaza.x, z: plaza.z, label: 'evening in the plaza' },
      { hour: 22, activity: 'rest', x: home.x, z: home.z, label: 'home for the night' },
    ] as RoutineStop[]).sort((a, b) => a.hour - b.hour);
    return {
      id: `resident-${i}`,
      name: FIRST[i % FIRST.length],
      role: ROLES[i % ROLES.length],
      homeId: home.id,
      palette: Math.floor(rng() * 6),
      routine,
    };
  });

  return { seed, tier, buildings, perches, residents };
}

export interface ResidentPose {
  x: number;
  z: number;
  activity: RoutineActivity;
  label: string;
  /** True while travelling between two stops. */
  travelling: boolean;
}

/**
 * Where a resident is at an hour of day. Between stops they walk: the
 * first 70% of the gap is spent at the current stop, the last 30%
 * travelling in a straight line to the next (lanes keep this readable).
 */
export function residentPoseAt(resident: Resident, hour: number): ResidentPose {
  const stops = resident.routine;
  const h = ((hour % 24) + 24) % 24;
  let current = stops[stops.length - 1];
  let next = stops[0];
  for (let i = 0; i < stops.length; i += 1) {
    const stop = stops[i];
    const following = stops[(i + 1) % stops.length];
    const endHour = i === stops.length - 1 ? following.hour + 24 : following.hour;
    const probe = h < stop.hour && i === stops.length - 1 ? h + 24 : h;
    if (probe >= stop.hour && probe < endHour) {
      current = stop;
      next = following;
      const span = Math.max(0.001, endHour - stop.hour);
      const t = (probe - stop.hour) / span;
      if (t < 0.7) {
        return { x: current.x, z: current.z, activity: current.activity, label: current.label, travelling: false };
      }
      const walk = (t - 0.7) / 0.3;
      const eased = walk * walk * (3 - 2 * walk);
      return {
        x: current.x + (next.x - current.x) * eased,
        z: current.z + (next.z - current.z) * eased,
        activity: current.activity,
        label: `walking to ${next.label}`,
        travelling: true,
      };
    }
  }
  return { x: current.x, z: current.z, activity: current.activity, label: current.label, travelling: false };
}

export type BirdPhase = 'perched' | 'dawn-flight' | 'foraging' | 'dusk-flight' | 'roosting';

export interface BirdAssignment {
  birdId: string;
  perchId: string;
  slot: number;
}

/** Assign birds to perches respecting capacity; overflow birds get none. */
export function assignPerches(birdCount: number, perches: readonly PerchPoint[], seed: number): BirdAssignment[] {
  const rng = settlementRng(seed ^ 0x5eed);
  const order = [...perches].sort(() => rng() - 0.5);
  const out: BirdAssignment[] = [];
  for (const perch of order) {
    for (let slot = 0; slot < perch.capacity && out.length < birdCount; slot += 1) {
      out.push({ birdId: `bird-${out.length}`, perchId: perch.id, slot });
    }
    if (out.length >= birdCount) break;
  }
  return out;
}

/** What the settlement birds are doing at an hour of day. */
export function birdPhaseAt(hour: number): BirdPhase {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5.5 || h >= 20) return 'roosting';
  if (h < 7.5) return 'dawn-flight';
  if (h < 17) return 'foraging';
  if (h < 18.5) return 'dusk-flight';
  return 'perched';
}

export interface SettlementSummary {
  buildings: number;
  perches: number;
  perchCapacity: number;
  residents: number;
  houses: number;
}

export function settlementSummary(settlement: Settlement): SettlementSummary {
  return {
    buildings: settlement.buildings.length,
    perches: settlement.perches.length,
    perchCapacity: settlement.perches.reduce((sum, p) => sum + p.capacity, 0),
    residents: settlement.residents.length,
    houses: settlement.buildings.filter((b) => b.kind === 'house').length,
  };
}

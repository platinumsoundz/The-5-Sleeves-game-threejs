// Expedition Stamp Card: an original exploration pastime shared with
// the 3D game — both deal the identical eleven-stamp card over the
// locked Blueprint A mega-map, judge visits identically and share this
// record contract, so a stamp means the same place everywhere
// (scripts/check-expedition-stamps.mjs pins the shared featured
// stamps and tiers). Written from scratch for this project; no
// third-party code, assets or names.
//
// Eleven stamps: the Centre — Training Yard, the five spoke
// settlements on ring r=2300 and the five towers on ring r=3700, at
// their locked Blueprint A coordinates. A visit only stamps when the
// reported position is genuinely within stamp range of that place —
// distance is always recomputed here, never trusted from the caller.
// Points and tiers are display-only titles: no XP, cash, items,
// healing or Sleeve power, and nothing here touches the campaign
// save. The card persists on this device only, in its own
// corrupt/forged-safe store. A seeded daily featured stamp gives both
// games the same gentle suggestion of where to walk next; it carries
// no bonus, so cards stay comparable.
//
// Canon guards: the four domains are Wind, Water, Earth and Fire.
// Dark is a region on this map, not a fifth domain, so its settlement
// and tower stamps carry domain null; Cipher is not a domain, a place
// or a stamp. Blueprint A geometry is locked and branch-only — this
// module reads its coordinates, it does not move them, and nothing
// here merges or publishes without Ashley + Valerie approval.
export const EXPEDITION_KEY = 'five-sleeves.expedition-stamps.v1';

// How close (blueprint units) a reported position must be to a place
// for the visit to stamp. The nearest two stamps sit 1400 units
// apart (settlement to its tower), so ranges never overlap.
export const EXPEDITION_STAMP_RADIUS = 120;
export const EXPEDITION_MAP_RADIUS = 4600;

export type ExpeditionStampKind = 'centre' | 'settlement' | 'tower';
export type ExpeditionDomain = 'wind' | 'water' | 'earth' | 'fire';

export interface ExpeditionStamp {
  id: string; label: string; kind: ExpeditionStampKind;
  spoke: string | null; domain: ExpeditionDomain | null; glyph: string;
  ringRadius: number; x: number; z: number; points: number;
}

// Locked Blueprint A coordinates. `domain` is null for the centre and
// for Dark by design.
export const EXPEDITION_STAMPS: readonly ExpeditionStamp[] = [
  { id: 'centre', label: 'Centre — Training Yard', kind: 'centre',
    spoke: null, domain: null, glyph: '◎', ringRadius: 0, x: 0, z: 0, points: 50 },
  { id: 'wind-settlement', label: 'Wind Settlement', kind: 'settlement',
    spoke: 'wind', domain: 'wind', glyph: '≋', ringRadius: 2300, x: 0, z: -2300, points: 100 },
  { id: 'water-settlement', label: 'Water Settlement', kind: 'settlement',
    spoke: 'water', domain: 'water', glyph: '≈', ringRadius: 2300, x: 2188, z: -711, points: 100 },
  { id: 'earth-settlement', label: 'Earth Settlement', kind: 'settlement',
    spoke: 'earth', domain: 'earth', glyph: '⬢', ringRadius: 2300, x: 1352, z: 1861, points: 100 },
  { id: 'fire-settlement', label: 'Fire Settlement', kind: 'settlement',
    spoke: 'fire', domain: 'fire', glyph: '✺', ringRadius: 2300, x: -1352, z: 1861, points: 100 },
  { id: 'dark-settlement', label: 'Dark Settlement', kind: 'settlement',
    spoke: 'dark', domain: null, glyph: '☾', ringRadius: 2300, x: -2188, z: -711, points: 100 },
  { id: 'wind-tower', label: 'Wind Tower', kind: 'tower',
    spoke: 'wind', domain: 'wind', glyph: '≋', ringRadius: 3700, x: 0, z: -3700, points: 150 },
  { id: 'water-tower', label: 'Water Tower', kind: 'tower',
    spoke: 'water', domain: 'water', glyph: '≈', ringRadius: 3700, x: 3519, z: -1143, points: 150 },
  { id: 'earth-tower', label: 'Earth Tower', kind: 'tower',
    spoke: 'earth', domain: 'earth', glyph: '⬢', ringRadius: 3700, x: 2175, z: 2993, points: 150 },
  { id: 'fire-tower', label: 'Fire Tower', kind: 'tower',
    spoke: 'fire', domain: 'fire', glyph: '✺', ringRadius: 3700, x: -2175, z: 2993, points: 150 },
  { id: 'dark-tower', label: 'Dark Tower', kind: 'tower',
    spoke: 'dark', domain: null, glyph: '☾', ringRadius: 3700, x: -3519, z: -1143, points: 150 },
];

export const EXPEDITION_STAMP_COUNT = EXPEDITION_STAMPS.length; // 11
export const EXPEDITION_MAX_POINTS = EXPEDITION_STAMPS
  .reduce((sum, stamp) => sum + stamp.points, 0); // 1300

const STAMP_BY_ID = new Map(EXPEDITION_STAMPS.map(stamp => [stamp.id, stamp]));
const SETTLEMENT_IDS = EXPEDITION_STAMPS
  .filter(stamp => stamp.kind !== 'tower').map(stamp => stamp.id); // centre + 5
const TOWER_IDS = EXPEDITION_STAMPS
  .filter(stamp => stamp.kind === 'tower').map(stamp => stamp.id); // 5

export function expeditionStamp(id: unknown): ExpeditionStamp | null {
  return typeof id === 'string' ? (STAMP_BY_ID.get(id) ?? null) : null;
}

function cleanPosition(position: unknown): { x: number; z: number } | null {
  if (!position || typeof position !== 'object') return null;
  const { x, z } = position as Record<string, unknown>;
  if (typeof x !== 'number' || typeof z !== 'number'
    || !Number.isFinite(x) || !Number.isFinite(z)) return null;
  // Off the locked disc entirely: not a plausible visit anywhere.
  if (Math.hypot(x, z) > EXPEDITION_MAP_RADIUS) return null;
  return { x, z };
}

export interface ExpeditionVisit {
  stampId: string; label: string; kind: ExpeditionStampKind;
  domain: ExpeditionDomain | null; glyph: string;
  distance: number; points: number;
}

/** Judge a claimed visit; distance is recomputed, forgeries record nothing. */
export function evaluateExpeditionVisit(payload: unknown): ExpeditionVisit | null {
  if (!payload || typeof payload !== 'object') return null;
  const stamp = expeditionStamp((payload as Record<string, unknown>).stampId);
  if (!stamp) return null;
  const position = cleanPosition(payload);
  if (!position) return null;
  const distance = Math.hypot(position.x - stamp.x, position.z - stamp.z);
  if (distance > EXPEDITION_STAMP_RADIUS) return null;
  return {
    stampId: stamp.id, label: stamp.label, kind: stamp.kind,
    domain: stamp.domain, glyph: stamp.glyph,
    distance: Math.round(distance), points: stamp.points,
  };
}

export interface ExpeditionTier {
  count: number; total: number; points: number; maxPoints: number;
  percent: number; settlementsComplete: boolean; towersComplete: boolean;
  complete: boolean; label: string; reward: string;
}

/** Tier is always re-derived from the stamped set, never stored. */
export function expeditionTier(stampedIds: unknown): ExpeditionTier {
  const stamped = new Set(Array.isArray(stampedIds)
    ? stampedIds.filter((id): id is string =>
      typeof id === 'string' && STAMP_BY_ID.has(id)) : []);
  const count = stamped.size;
  const points = EXPEDITION_STAMPS
    .filter(stamp => stamped.has(stamp.id))
    .reduce((sum, stamp) => sum + stamp.points, 0);
  const settlementsComplete = SETTLEMENT_IDS.every(id => stamped.has(id));
  const towersComplete = TOWER_IDS.every(id => stamped.has(id));
  const complete = count === EXPEDITION_STAMP_COUNT;
  const label = complete ? 'FULL CIRCUIT'
    : towersComplete ? 'TOWER WITNESS'
    : settlementsComplete ? 'RING WALKER'
    : count > 0 ? 'FIRST FOOTFALL'
    : 'UNSTAMPED CARD';
  return {
    count, total: EXPEDITION_STAMP_COUNT, points,
    maxPoints: EXPEDITION_MAX_POINTS,
    percent: Math.round((count / EXPEDITION_STAMP_COUNT) * 100),
    settlementsComplete, towersComplete, complete, label,
    reward: `Title · ${label.toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase())} (display only)`,
  };
}

// Same hash family as the minigames hub, so the daily featured stamp
// derives identically in both codebases.
function seedUnit(seed: number, index: number, salt: number): number {
  let hash = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39) >>> 0;
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

/** The day's suggested walk, seeded by YYYY-MM-DD; guidance only, no bonus. */
export function expeditionFeaturedStamp(dateKey: unknown): ExpeditionStamp | null {
  if (typeof dateKey !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const seed = (year * 372 + month * 31 + day) >>> 0;
  const index = Math.floor(seedUnit(seed, 0, 41) * EXPEDITION_STAMP_COUNT);
  return EXPEDITION_STAMPS[index];
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export interface NearestUnstamped {
  stampId: string; label: string; kind: ExpeditionStampKind; glyph: string;
  distance: number; bearingDeg: number; compass: string;
}

/** Nearest stamp still needed, with distance and compass bearing (north = -Z). */
export function nearestUnstampedStamp(
  position: unknown, stampedIds: unknown,
): NearestUnstamped | null {
  const clean = cleanPosition(position);
  if (!clean) return null;
  const stamped = new Set(Array.isArray(stampedIds)
    ? stampedIds.filter((id): id is string =>
      typeof id === 'string' && STAMP_BY_ID.has(id)) : []);
  let best: NearestUnstamped | null = null;
  let bestRawDistance = Infinity;
  for (const stamp of EXPEDITION_STAMPS) {
    if (stamped.has(stamp.id)) continue;
    const dx = stamp.x - clean.x;
    const dz = stamp.z - clean.z;
    const distance = Math.hypot(dx, dz);
    if (distance < bestRawDistance) {
      bestRawDistance = distance;
      const bearingDeg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      best = {
        stampId: stamp.id, label: stamp.label, kind: stamp.kind,
        glyph: stamp.glyph, distance: Math.round(distance),
        bearingDeg: Math.round(bearingDeg),
        compass: COMPASS[Math.round(bearingDeg / 45) % 8],
      };
    }
  }
  return best;
}

// ---- Stamp-card store (local device only, forged-safe) -------------------

const MAX_VISITS_PER_STAMP = 999;

export interface ExpeditionState {
  visits: Record<string, number>;
  lastStampId: string | null;
}

function cleanVisits(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(MAX_VISITS_PER_STAMP, Math.floor(value)) : 0;
}

/** Corrupt/foreign state normalises; points/tier are never read from storage. */
export function normalizeExpeditionState(raw: unknown): ExpeditionState {
  const state: ExpeditionState = { visits: {}, lastStampId: null };
  if (!raw || typeof raw !== 'object') return state;
  const input = raw as Record<string, unknown>;
  if (input.visits && typeof input.visits === 'object') {
    const visits = input.visits as Record<string, unknown>;
    for (const stamp of EXPEDITION_STAMPS) {
      const count = cleanVisits(visits[stamp.id]);
      if (count > 0) state.visits[stamp.id] = count;
    }
  }
  if (typeof input.lastStampId === 'string' && state.visits[input.lastStampId]) {
    state.lastStampId = input.lastStampId;
  }
  return state;
}

export function expeditionStampedIds(state: ExpeditionState): string[] {
  const clean = normalizeExpeditionState(state);
  return EXPEDITION_STAMPS
    .filter(stamp => clean.visits[stamp.id] > 0).map(stamp => stamp.id);
}

export interface ExpeditionNotice {
  id: string; title: string; desc: string; tier: string; glyph: string;
}

export interface ExpeditionRecorded extends ExpeditionVisit {
  newStamp: boolean; visits: number; stamped: number; total: number;
  points: number; maxPoints: number; percent: number; label: string;
  complete: boolean; notice: ExpeditionNotice | null;
}

/** Record a visit into a state copy; forged payloads return null. */
export function recordExpeditionVisit(
  state: ExpeditionState, payload: unknown,
): { state: ExpeditionState; result: ExpeditionRecorded } | null {
  const visit = evaluateExpeditionVisit(payload);
  if (!visit) return null;
  const next = normalizeExpeditionState(state);
  const before = expeditionTier(expeditionStampedIds(next));
  const newStamp = !next.visits[visit.stampId];
  next.visits[visit.stampId] = Math.min(
    MAX_VISITS_PER_STAMP, (next.visits[visit.stampId] ?? 0) + 1);
  next.lastStampId = visit.stampId;
  const tier = expeditionTier(expeditionStampedIds(next));
  let notice: ExpeditionNotice | null = null;
  if (newStamp && tier.complete) {
    notice = {
      id: 'expedition-full-circuit', title: 'Expedition Stamp Card · Full Circuit',
      desc: `All ${tier.total} stamps collected for ${tier.points} points. Grade — ${tier.label}. Display only.`,
      tier: 'gold', glyph: '◎',
    };
  } else if (newStamp && tier.towersComplete && !before.towersComplete) {
    notice = {
      id: 'expedition-tower-witness', title: 'Expedition Stamp Card · Tower Witness',
      desc: `All five towers stamped (${tier.count}/${tier.total}). Display only.`,
      tier: 'silver', glyph: '◎',
    };
  } else if (newStamp && tier.settlementsComplete && !before.settlementsComplete) {
    notice = {
      id: 'expedition-ring-walker', title: 'Expedition Stamp Card · Ring Walker',
      desc: `Centre and all five settlements stamped (${tier.count}/${tier.total}). Display only.`,
      tier: 'silver', glyph: '◎',
    };
  } else if (newStamp && before.count === 0) {
    notice = {
      id: 'expedition-first-stamp', title: 'Expedition Stamp Card · First Footfall',
      desc: `${visit.label} stamped (${tier.count}/${tier.total}). Display only.`,
      tier: 'gold', glyph: visit.glyph,
    };
  }
  return {
    state: next,
    result: {
      ...visit, newStamp, visits: next.visits[visit.stampId],
      stamped: tier.count, total: tier.total,
      points: tier.points, maxPoints: tier.maxPoints,
      percent: tier.percent, label: tier.label,
      complete: tier.complete, notice,
    },
  };
}

export interface ExpeditionStatus extends ExpeditionTier {
  stampedIds: string[]; visits: Record<string, number>;
  totalVisits: number; lastStampId: string | null;
}

export function expeditionStatus(state: ExpeditionState): ExpeditionStatus {
  const clean = normalizeExpeditionState(state);
  const stampedIds = expeditionStampedIds(clean);
  return {
    stampedIds,
    visits: { ...clean.visits },
    totalVisits: Object.values(clean.visits).reduce((sum, n) => sum + n, 0),
    lastStampId: clean.lastStampId,
    ...expeditionTier(stampedIds),
  };
}

export function loadExpeditionStamps(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): ExpeditionState {
  try {
    return normalizeExpeditionState(JSON.parse(storage?.getItem(EXPEDITION_KEY) || 'null'));
  } catch {
    return normalizeExpeditionState(null);
  }
}

export function saveExpeditionStamps(
  storage: Pick<Storage, 'setItem'> | null | undefined, state: ExpeditionState,
): void {
  try {
    storage?.setItem(EXPEDITION_KEY, JSON.stringify(normalizeExpeditionState(state)));
  } catch {
    // Private mode or a full quota should never block play.
  }
}

// Shared master-map atlas — locked Blueprint A, mirrored as typed pure data.
//
// Blueprint A (locked coordinates; see docs/BLUEPRINT-A-ATLAS.md):
//   - One disc, radius 4600, centred on (0, 0).
//   - Centre (0, 0) is the Training Yard.
//   - Five settlements on the r2300 ring, five towers on the r3700 ring,
//     on the same five bearings (72 degrees apart, clockwise from north,
//     where north is -z): Wind 0, Water 72, Earth 144, Fire 216, Dark 288.
//   - Five roads: one spoke per bearing, centre -> settlement -> tower.
// Coordinates below are the exact locked values (integers, as specified);
// ring radii/bearings are the nominal blueprint values those integers
// round to. Units are blueprint units, not claimed metres.
//
// This is a display/planning mirror only. It does not move the player,
// unlock anything, grant rewards, or change any save format: fast travel
// here is candidate-only (`traversable: false` on every plan) until a real
// traversal system is built and approved. Sector-local gameplay
// coordinates (the playable Sector 01 slice, roughly +/-68) are a
// different space and are never plotted as atlas coordinates.
//
// Canon guards: the four elemental domains are Wind, Water, Earth and
// Fire. Dark has a settlement, sector, road and tower on the disc, but
// Dark is a Darkness-spirit identity, NOT a domain: every Dark entry
// carries `domain: null`, and the bare ids 'dark' and 'cipher' resolve to
// null like any forged id. Cipher is a distinct ally, never a domain and
// never an atlas entry. Nothing here is selectable as a domain.
//
// Gate: this local integration is not a merge/deploy/publish approval.
// Anything beyond local source (merge, deploy, enabling traversal, canon
// sign-off) is gated on Ashley + Valerie — see docs/BLUEPRINT-A-ATLAS.md.

export type AtlasKind = 'region' | 'settlement' | 'road' | 'tower';

/** The four elemental Sleeve domains. Dark and Cipher are never domains. */
export type AtlasDomainId = 'wind' | 'water' | 'earth' | 'fire';

/** Disc affiliation of a spoke: a domain, Dark (not a domain), or centre. */
export type AtlasAffiliation = AtlasDomainId | 'dark' | 'centre';

export type AtlasRegionId =
  | 'sector-wind'
  | 'sector-water'
  | 'sector-earth'
  | 'sector-fire'
  | 'sector-dark';

export type AtlasSettlementId =
  | 'training-yard'
  | 'settlement-wind'
  | 'settlement-water'
  | 'settlement-earth'
  | 'settlement-fire'
  | 'settlement-dark';

export type AtlasRoadId =
  | 'road-wind'
  | 'road-water'
  | 'road-earth'
  | 'road-fire'
  | 'road-dark';

export type AtlasTowerId =
  | 'tower-wind'
  | 'tower-water'
  | 'tower-earth'
  | 'tower-fire'
  | 'tower-dark';

export type AtlasId = AtlasRegionId | AtlasSettlementId | AtlasRoadId | AtlasTowerId;

export interface AtlasPoint {
  readonly x: number;
  readonly z: number;
}

export interface AtlasRegion {
  readonly kind: 'region';
  readonly id: AtlasRegionId;
  readonly label: string;
  readonly affiliation: Exclude<AtlasAffiliation, 'centre'>;
  /** Elemental domain of the sector, or null for Dark (not a domain). */
  readonly domain: AtlasDomainId | null;
  /** Bearing clockwise from north (-z), degrees. */
  readonly bearingDeg: number;
  /** Wedge half-angle: sectors tile the disc in 72-degree wedges. */
  readonly halfAngleDeg: number;
  readonly innerRadius: number;
  readonly outerRadius: number;
  /** Sector marker point: the sector's settlement, exact locked coords. */
  readonly position: AtlasPoint;
}

export interface AtlasSettlement {
  readonly kind: 'settlement';
  readonly id: AtlasSettlementId;
  readonly label: string;
  readonly affiliation: AtlasAffiliation;
  /** Elemental domain, or null for the centre and for Dark (not a domain). */
  readonly domain: AtlasDomainId | null;
  /** Sector the settlement sits in; null for the central Training Yard. */
  readonly regionId: AtlasRegionId | null;
  readonly isCentre: boolean;
  /** Nominal blueprint ring radius (0 centre, 2300 settlements). */
  readonly radius: number;
  /** Bearing clockwise from north (-z), degrees; null at the centre. */
  readonly bearingDeg: number | null;
  readonly position: AtlasPoint;
}

export interface AtlasRoad {
  readonly kind: 'road';
  readonly id: AtlasRoadId;
  readonly label: string;
  readonly affiliation: Exclude<AtlasAffiliation, 'centre'>;
  /** Elemental domain of the spoke, or null for Dark (not a domain). */
  readonly domain: AtlasDomainId | null;
  readonly regionId: AtlasRegionId;
  /** Spokes run centre -> settlement -> tower. */
  readonly fromSettlementId: AtlasSettlementId;
  readonly toSettlementId: AtlasSettlementId;
  readonly towerId: AtlasTowerId;
  /** Exact locked points along the spoke: centre, settlement, tower. */
  readonly points: readonly AtlasPoint[];
  /** Centre-to-settlement midpoint, used for the road's map marker. */
  readonly position: AtlasPoint;
}

export interface AtlasTower {
  readonly kind: 'tower';
  readonly id: AtlasTowerId;
  readonly label: string;
  readonly ordinal: number;
  readonly affiliation: Exclude<AtlasAffiliation, 'centre'>;
  /** Elemental domain, or null for Dark (not a domain). */
  readonly domain: AtlasDomainId | null;
  /** Settlement on the same spoke. */
  readonly settlementId: AtlasSettlementId;
  readonly regionId: AtlasRegionId;
  /** Nominal blueprint ring radius (3700). */
  readonly radius: number;
  /** Bearing clockwise from north (-z), degrees. */
  readonly bearingDeg: number;
  readonly position: AtlasPoint;
}

export type AtlasEntry = AtlasRegion | AtlasSettlement | AtlasRoad | AtlasTower;

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/** Locked Blueprint A disc. Coordinates are exact; not provisional. */
export const ATLAS_DISC = deepFreeze({
  blueprint: 'A',
  centre: { x: 0, z: 0 },
  radius: 4600,
  settlementRingRadius: 2300,
  towerRingRadius: 3700,
  locked: true,
  provisional: false,
});

/** Bounding square of the disc, for map projection. */
export const ATLAS_BOUNDS = deepFreeze({
  xMin: -4600,
  xMax: 4600,
  zMin: -4600,
  zMax: 4600,
  provisional: false,
});

/** The centre of the disc: the Training Yard at (0, 0). */
export const ATLAS_CENTRE: AtlasPoint = deepFreeze({ x: 0, z: 0 });

/**
 * Playable diorama projection of the locked disc: the story world is a
 * 420-unit terrain, so the r4600 disc is built at r150 (settlements
 * r75, towers r~121). One scale for every consumer (scene builder,
 * interiors, dungeons) so nothing re-derives it. Atlas coordinates stay
 * authoritative; this only projects them into scene space.
 */
export const DIORAMA_DISC_RADIUS = 150;
export const DIORAMA_SCALE = DIORAMA_DISC_RADIUS / ATLAS_DISC.radius;

export function atlasToDiorama(point: AtlasPoint): AtlasPoint {
  return { x: point.x * DIORAMA_SCALE, z: point.z * DIORAMA_SCALE };
}

export function dioramaToAtlas(point: AtlasPoint): AtlasPoint {
  return { x: point.x / DIORAMA_SCALE, z: point.z / DIORAMA_SCALE };
}

/** Sector affiliation at a diorama point, or 'centre' inside r12 / null off-disc. */
export function dioramaRegionAt(x: number, z: number): AtlasAffiliation | null {
  const r = Math.hypot(x, z);
  if (r > DIORAMA_DISC_RADIUS) return null;
  if (r <= 12) return 'centre';
  const bearing = ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360;
  const spokes: readonly (readonly [number, AtlasAffiliation])[] = [
    [0, 'wind'], [72, 'water'], [144, 'earth'], [216, 'fire'], [288, 'dark'],
  ];
  let best: AtlasAffiliation = 'wind';
  let bestDiff = 361;
  for (const [deg, affiliation] of spokes) {
    const diff = Math.min(Math.abs(bearing - deg), 360 - Math.abs(bearing - deg));
    if (diff < bestDiff) { bestDiff = diff; best = affiliation; }
  }
  return best;
}

export const ATLAS_REGIONS: readonly AtlasRegion[] = deepFreeze([
  {
    kind: 'region',
    id: 'sector-wind',
    label: 'Wind Sector',
    affiliation: 'wind',
    domain: 'wind',
    bearingDeg: 0,
    halfAngleDeg: 36,
    innerRadius: 0,
    outerRadius: 4600,
    position: { x: 0, z: -2300 },
  },
  {
    kind: 'region',
    id: 'sector-water',
    label: 'Water Sector',
    affiliation: 'water',
    domain: 'water',
    bearingDeg: 72,
    halfAngleDeg: 36,
    innerRadius: 0,
    outerRadius: 4600,
    position: { x: 2188, z: -711 },
  },
  {
    kind: 'region',
    id: 'sector-earth',
    label: 'Earth Sector',
    affiliation: 'earth',
    domain: 'earth',
    bearingDeg: 144,
    halfAngleDeg: 36,
    innerRadius: 0,
    outerRadius: 4600,
    position: { x: 1352, z: 1861 },
  },
  {
    kind: 'region',
    id: 'sector-fire',
    label: 'Fire Sector',
    affiliation: 'fire',
    domain: 'fire',
    bearingDeg: 216,
    halfAngleDeg: 36,
    innerRadius: 0,
    outerRadius: 4600,
    position: { x: -1352, z: 1861 },
  },
  {
    kind: 'region',
    id: 'sector-dark',
    label: 'Dark Sector (Darkness-spirit identity — not a domain)',
    affiliation: 'dark',
    domain: null,
    bearingDeg: 288,
    halfAngleDeg: 36,
    innerRadius: 0,
    outerRadius: 4600,
    position: { x: -2188, z: -711 },
  },
]);

export const ATLAS_SETTLEMENTS: readonly AtlasSettlement[] = deepFreeze([
  {
    kind: 'settlement',
    id: 'training-yard',
    label: 'Training Yard',
    affiliation: 'centre',
    domain: null,
    regionId: null,
    isCentre: true,
    radius: 0,
    bearingDeg: null,
    position: { x: 0, z: 0 },
  },
  {
    kind: 'settlement',
    id: 'settlement-wind',
    label: 'Wind Settlement',
    affiliation: 'wind',
    domain: 'wind',
    regionId: 'sector-wind',
    isCentre: false,
    radius: 2300,
    bearingDeg: 0,
    position: { x: 0, z: -2300 },
  },
  {
    kind: 'settlement',
    id: 'settlement-water',
    label: 'Water Settlement',
    affiliation: 'water',
    domain: 'water',
    regionId: 'sector-water',
    isCentre: false,
    radius: 2300,
    bearingDeg: 72,
    position: { x: 2188, z: -711 },
  },
  {
    kind: 'settlement',
    id: 'settlement-earth',
    label: 'Earth Settlement',
    affiliation: 'earth',
    domain: 'earth',
    regionId: 'sector-earth',
    isCentre: false,
    radius: 2300,
    bearingDeg: 144,
    position: { x: 1352, z: 1861 },
  },
  {
    kind: 'settlement',
    id: 'settlement-fire',
    label: 'Fire Settlement',
    affiliation: 'fire',
    domain: 'fire',
    regionId: 'sector-fire',
    isCentre: false,
    radius: 2300,
    bearingDeg: 216,
    position: { x: -1352, z: 1861 },
  },
  {
    kind: 'settlement',
    id: 'settlement-dark',
    label: 'Dark Settlement (Darkness-spirit identity — not a domain)',
    affiliation: 'dark',
    domain: null,
    regionId: 'sector-dark',
    isCentre: false,
    radius: 2300,
    bearingDeg: 288,
    position: { x: -2188, z: -711 },
  },
]);

export const ATLAS_ROADS: readonly AtlasRoad[] = deepFreeze([
  {
    kind: 'road',
    id: 'road-wind',
    label: 'Wind Road',
    affiliation: 'wind',
    domain: 'wind',
    regionId: 'sector-wind',
    fromSettlementId: 'training-yard',
    toSettlementId: 'settlement-wind',
    towerId: 'tower-wind',
    points: [
      { x: 0, z: 0 },
      { x: 0, z: -2300 },
      { x: 0, z: -3700 },
    ],
    position: { x: 0, z: -1150 },
  },
  {
    kind: 'road',
    id: 'road-water',
    label: 'Water Road',
    affiliation: 'water',
    domain: 'water',
    regionId: 'sector-water',
    fromSettlementId: 'training-yard',
    toSettlementId: 'settlement-water',
    towerId: 'tower-water',
    points: [
      { x: 0, z: 0 },
      { x: 2188, z: -711 },
      { x: 3519, z: -1143 },
    ],
    position: { x: 1094, z: -355.5 },
  },
  {
    kind: 'road',
    id: 'road-earth',
    label: 'Earth Road',
    affiliation: 'earth',
    domain: 'earth',
    regionId: 'sector-earth',
    fromSettlementId: 'training-yard',
    toSettlementId: 'settlement-earth',
    towerId: 'tower-earth',
    points: [
      { x: 0, z: 0 },
      { x: 1352, z: 1861 },
      { x: 2175, z: 2993 },
    ],
    position: { x: 676, z: 930.5 },
  },
  {
    kind: 'road',
    id: 'road-fire',
    label: 'Fire Road',
    affiliation: 'fire',
    domain: 'fire',
    regionId: 'sector-fire',
    fromSettlementId: 'training-yard',
    toSettlementId: 'settlement-fire',
    towerId: 'tower-fire',
    points: [
      { x: 0, z: 0 },
      { x: -1352, z: 1861 },
      { x: -2175, z: 2993 },
    ],
    position: { x: -676, z: 930.5 },
  },
  {
    kind: 'road',
    id: 'road-dark',
    label: 'Dark Road (Darkness-spirit identity — not a domain)',
    affiliation: 'dark',
    domain: null,
    regionId: 'sector-dark',
    fromSettlementId: 'training-yard',
    toSettlementId: 'settlement-dark',
    towerId: 'tower-dark',
    points: [
      { x: 0, z: 0 },
      { x: -2188, z: -711 },
      { x: -3519, z: -1143 },
    ],
    position: { x: -1094, z: -355.5 },
  },
]);

export const ATLAS_TOWERS: readonly AtlasTower[] = deepFreeze([
  {
    kind: 'tower',
    id: 'tower-wind',
    label: 'Wind Tower',
    ordinal: 1,
    affiliation: 'wind',
    domain: 'wind',
    settlementId: 'settlement-wind',
    regionId: 'sector-wind',
    radius: 3700,
    bearingDeg: 0,
    position: { x: 0, z: -3700 },
  },
  {
    kind: 'tower',
    id: 'tower-water',
    label: 'Water Tower',
    ordinal: 2,
    affiliation: 'water',
    domain: 'water',
    settlementId: 'settlement-water',
    regionId: 'sector-water',
    radius: 3700,
    bearingDeg: 72,
    position: { x: 3519, z: -1143 },
  },
  {
    kind: 'tower',
    id: 'tower-earth',
    label: 'Earth Tower',
    ordinal: 3,
    affiliation: 'earth',
    domain: 'earth',
    settlementId: 'settlement-earth',
    regionId: 'sector-earth',
    radius: 3700,
    bearingDeg: 144,
    position: { x: 2175, z: 2993 },
  },
  {
    kind: 'tower',
    id: 'tower-fire',
    label: 'Fire Tower',
    ordinal: 4,
    affiliation: 'fire',
    domain: 'fire',
    settlementId: 'settlement-fire',
    regionId: 'sector-fire',
    radius: 3700,
    bearingDeg: 216,
    position: { x: -2175, z: 2993 },
  },
  {
    kind: 'tower',
    id: 'tower-dark',
    label: 'Dark Tower (Darkness-spirit identity — not a domain)',
    ordinal: 5,
    affiliation: 'dark',
    domain: null,
    settlementId: 'settlement-dark',
    regionId: 'sector-dark',
    radius: 3700,
    bearingDeg: 288,
    position: { x: -3519, z: -1143 },
  },
]);

/**
 * Diorama-space anchors for scene dressing that hangs off the locked
 * disc (settlement halls, tower chambers, dungeon mouths/chambers,
 * enemy camps). One definition shared by the scene builder, the
 * interiors and the terrain grading, so a hall, its terrain pad and
 * its colliders can never drift apart. These are scene-layout
 * offsets, not atlas coordinates: the locked settlement/tower
 * positions above never move. Perpendicular offsets keep annexes
 * clear of the spoke road and the settlement building ring.
 */
export type DioramaSpoke = Exclude<AtlasAffiliation, 'centre'>;

export const dioramaPolar = (bearingDeg: number, radius: number): AtlasPoint => {
  const rad = (bearingDeg * Math.PI) / 180;
  return { x: radius * Math.sin(rad), z: -radius * Math.cos(rad) };
};

export const dioramaBearingOf = (spoke: DioramaSpoke): number =>
  ATLAS_REGIONS.find((region) => region.affiliation === spoke)?.bearingDeg ?? 0;

/** Unit vectors along (centre -> tower) and across a spoke road. */
export const dioramaSpokeAxes = (
  spoke: DioramaSpoke,
): { along: AtlasPoint; across: AtlasPoint } => {
  const rad = (dioramaBearingOf(spoke) * Math.PI) / 180;
  return {
    along: { x: Math.sin(rad), z: -Math.cos(rad) },
    across: { x: Math.cos(rad), z: Math.sin(rad) },
  };
};

const offsetFrom = (anchor: AtlasPoint, across: AtlasPoint, distance: number): AtlasPoint => ({
  x: anchor.x + across.x * distance,
  z: anchor.z + across.z * distance,
});

/** Settlement hall annex: 25 units across from the settlement centre. */
export const dioramaHallOrigin = (spoke: DioramaSpoke): AtlasPoint => {
  const settlement = ATLAS_SETTLEMENTS.find((entry) => entry.affiliation === spoke);
  const anchor = settlement ? atlasToDiorama(settlement.position) : { x: 0, z: 0 };
  return offsetFrom(anchor, dioramaSpokeAxes(spoke).across, 25);
};

/** Tower chamber annex: 22 units across from the tower shaft. */
export const dioramaTowerChamberOrigin = (spoke: DioramaSpoke): AtlasPoint => {
  const tower = ATLAS_TOWERS.find((entry) => entry.affiliation === spoke);
  const anchor = tower ? atlasToDiorama(tower.position) : { x: 0, z: 0 };
  return offsetFrom(anchor, dioramaSpokeAxes(spoke).across, -22);
};

/** Dungeon mouth / chamber / camp anchors, off the road centreline. */
export const dioramaDungeonEntrance = (spoke: DioramaSpoke): AtlasPoint =>
  dioramaPolar(dioramaBearingOf(spoke) + 18, 101);
export const dioramaDungeonChamber = (spoke: DioramaSpoke): AtlasPoint =>
  dioramaPolar(dioramaBearingOf(spoke) + 18, 113);
export const dioramaCampCentre = (spoke: DioramaSpoke): AtlasPoint =>
  dioramaPolar(dioramaBearingOf(spoke) - 20, 88);

export const ATLAS_ENTRIES: readonly AtlasEntry[] = deepFreeze([
  ...ATLAS_REGIONS,
  ...ATLAS_SETTLEMENTS,
  ...ATLAS_ROADS,
  ...ATLAS_TOWERS,
]);

export const ATLAS_IDS: readonly AtlasId[] = deepFreeze(ATLAS_ENTRIES.map((entry) => entry.id));

// A Map (not a plain object) so forged ids like 'constructor' or
// '__proto__' can never resolve through the prototype chain.
const ATLAS_BY_ID: ReadonlyMap<string, AtlasEntry> = new Map(
  ATLAS_ENTRIES.map((entry) => [entry.id, entry]),
);

/**
 * Resolve an untrusted id to its typed atlas entry. Exact matches only:
 * forged ids, bare domain/identity names ('wind', 'dark', 'cipher'),
 * superseded pre-Blueprint-A ids ('haven-*', 'wild-*', region bands),
 * non-strings, padded or differently-cased variants all return null.
 */
export function resolveAtlasId(id: unknown): AtlasEntry | null {
  if (typeof id !== 'string') return null;
  return ATLAS_BY_ID.get(id) ?? null;
}

export function isAtlasId(id: unknown): id is AtlasId {
  return resolveAtlasId(id) !== null;
}

/** Exact locked coordinates for an atlas id, or null if it does not resolve. */
export function resolveAtlasPosition(id: unknown): AtlasPoint | null {
  return resolveAtlasId(id)?.position ?? null;
}

/**
 * Project an atlas point to map percentages (0-100 on each axis) across
 * the disc's bounding square: xPercent grows east, yPercent grows with z
 * (south, down the map), so north (-z) is up.
 */
export function atlasPointPercent(point: AtlasPoint): { xPercent: number; yPercent: number } {
  const clamp = (value: number): number => Math.min(100, Math.max(0, value));
  return {
    xPercent: clamp(((point.x - ATLAS_BOUNDS.xMin) / (ATLAS_BOUNDS.xMax - ATLAS_BOUNDS.xMin)) * 100),
    yPercent: clamp(((point.z - ATLAS_BOUNDS.zMin) / (ATLAS_BOUNDS.zMax - ATLAS_BOUNDS.zMin)) * 100),
  };
}

export interface AtlasMapMarker {
  readonly id: AtlasId;
  readonly kind: AtlasKind;
  readonly label: string;
  /** Exact locked coordinates behind the projected percentages. */
  readonly position: AtlasPoint;
  readonly xPercent: number;
  readonly yPercent: number;
}

/** Display markers for atlas entries, optionally filtered by kind. */
export function atlasMapMarkers(kinds?: readonly AtlasKind[]): AtlasMapMarker[] {
  const wanted = kinds ? new Set<AtlasKind>(kinds) : null;
  return ATLAS_ENTRIES.filter((entry) => !wanted || wanted.has(entry.kind)).map((entry) => ({
    id: entry.id,
    kind: entry.kind,
    label: entry.label,
    position: entry.position,
    ...atlasPointPercent(entry.position),
  }));
}

function toUnlockedSet(unlockedIds: Iterable<unknown> | null | undefined): ReadonlySet<string> {
  const unlocked = new Set<string>();
  if (!unlockedIds || typeof unlockedIds === 'string') return unlocked;
  try {
    for (const id of unlockedIds) {
      // Only real settlement ids can unlock a destination; forged ids,
      // 'dark'/'cipher', sectors, roads and towers unlock nothing.
      const entry = resolveAtlasId(id);
      if (entry?.kind === 'settlement') unlocked.add(entry.id);
    }
  } catch {
    // A non-iterable forged value unlocks nothing.
  }
  return unlocked;
}

export interface FastTravelDestination {
  readonly id: AtlasSettlementId;
  readonly label: string;
  readonly affiliation: AtlasAffiliation;
  /** Elemental domain, or null for the centre and Dark (not a domain). */
  readonly domain: AtlasDomainId | null;
  readonly regionId: AtlasRegionId | null;
  readonly isCentre: boolean;
  /** Exact locked coordinates of the destination. */
  readonly position: AtlasPoint;
  readonly xPercent: number;
  readonly yPercent: number;
  readonly unlocked: boolean;
  readonly locked: boolean;
}

/**
 * Candidate fast-travel destinations (the Training Yard centre plus the
 * five r2300 settlements) with locked flags derived from the
 * caller-supplied unlocked ids. Pure display data: this never unlocks,
 * moves or saves anything, and with no ids supplied every destination is
 * locked.
 */
export function fastTravelDestinations(
  unlockedIds: Iterable<unknown> = [],
): FastTravelDestination[] {
  const unlocked = toUnlockedSet(unlockedIds);
  return ATLAS_SETTLEMENTS.map((settlement) => {
    const isUnlocked = unlocked.has(settlement.id);
    return {
      id: settlement.id,
      label: settlement.label,
      affiliation: settlement.affiliation,
      domain: settlement.domain,
      regionId: settlement.regionId,
      isCentre: settlement.isCentre,
      position: settlement.position,
      ...atlasPointPercent(settlement.position),
      unlocked: isUnlocked,
      locked: !isUnlocked,
    };
  });
}

export type FastTravelPlanReason =
  | 'candidate-only'
  | 'unknown-endpoint'
  | 'not-a-settlement'
  | 'same-destination'
  | 'no-route';

export interface FastTravelPlan {
  /** A route between two distinct settlements exists on the disc. */
  readonly candidate: boolean;
  /** Always false: plans are candidates only, never traversable travel. */
  readonly traversable: false;
  readonly reason: FastTravelPlanReason;
  readonly from: AtlasSettlement | null;
  readonly to: AtlasSettlement | null;
  /**
   * Alternating settlement/road ids, origin first; empty if no route.
   * Settlement-to-settlement routes pass through the Training Yard centre
   * (spokes only — there is no ring road in Blueprint A).
   */
  readonly route: readonly AtlasId[];
  readonly roadIds: readonly AtlasRoadId[];
  /** Straight-line total along the route, in blueprint units. */
  readonly distanceAtlasUnits: number;
  /** Whether the destination is locked; null if it did not resolve. */
  readonly destinationLocked: boolean | null;
}

function settlementOrNull(id: unknown): AtlasSettlement | null {
  const entry = resolveAtlasId(id);
  return entry?.kind === 'settlement' ? entry : null;
}

/**
 * Plan a candidate fast-travel route between two settlements along the
 * five spoke roads (via the Training Yard centre when neither endpoint is
 * the centre). Candidate-only by design: `traversable` is always false,
 * even when the destination is unlocked, and planning grants no unlocks
 * and moves nobody. Enabling real traversal is gated on Ashley + Valerie.
 */
export function planFastTravel(
  fromId: unknown,
  toId: unknown,
  unlockedIds: Iterable<unknown> = [],
): FastTravelPlan {
  const from = settlementOrNull(fromId);
  const to = settlementOrNull(toId);
  const destinationLocked = to ? !toUnlockedSet(unlockedIds).has(to.id) : null;
  const base = {
    traversable: false as const,
    from,
    to,
    route: [] as readonly AtlasId[],
    roadIds: [] as readonly AtlasRoadId[],
    distanceAtlasUnits: 0,
    destinationLocked,
  };

  if (!from || !to) {
    const forged = resolveAtlasId(fromId) === null || resolveAtlasId(toId) === null;
    return deepFreeze({
      ...base,
      candidate: false,
      reason: forged ? ('unknown-endpoint' as const) : ('not-a-settlement' as const),
    });
  }
  if (from.id === to.id) {
    return deepFreeze({ ...base, candidate: false, reason: 'same-destination' as const });
  }

  // Breadth-first search over the settlement/road spoke graph.
  const previous = new Map<AtlasSettlementId, { via: AtlasRoadId; from: AtlasSettlementId }>();
  const visited = new Set<AtlasSettlementId>([from.id]);
  const queue: AtlasSettlementId[] = [from.id];
  while (queue.length > 0 && !visited.has(to.id)) {
    const current = queue.shift() as AtlasSettlementId;
    for (const road of ATLAS_ROADS) {
      const next =
        road.fromSettlementId === current
          ? road.toSettlementId
          : road.toSettlementId === current
            ? road.fromSettlementId
            : null;
      if (next && !visited.has(next)) {
        visited.add(next);
        previous.set(next, { via: road.id, from: current });
        queue.push(next);
      }
    }
  }
  if (!visited.has(to.id)) {
    return deepFreeze({ ...base, candidate: false, reason: 'no-route' as const });
  }

  const route: AtlasId[] = [to.id];
  const roadIds: AtlasRoadId[] = [];
  let cursor = to.id;
  while (cursor !== from.id) {
    const step = previous.get(cursor) as { via: AtlasRoadId; from: AtlasSettlementId };
    roadIds.unshift(step.via);
    route.unshift(step.from, step.via);
    cursor = step.from;
  }

  let distanceAtlasUnits = 0;
  const stops = route
    .map((id) => settlementOrNull(id))
    .filter((stop): stop is AtlasSettlement => stop !== null);
  for (let i = 1; i < stops.length; i += 1) {
    distanceAtlasUnits += Math.hypot(
      stops[i].position.x - stops[i - 1].position.x,
      stops[i].position.z - stops[i - 1].position.z,
    );
  }

  return deepFreeze({
    ...base,
    candidate: true,
    reason: 'candidate-only' as const,
    route,
    roadIds,
    distanceAtlasUnits,
  });
}

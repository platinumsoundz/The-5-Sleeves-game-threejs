// Region dressing — Wind -> Water -> Earth -> Fire -> Dark (Blueprint A).
//
// Display-only dressing layer on top of the locked atlas
// (game/atlasMirror.ts) and the shared world catalogue/placements
// (game/sharedWorldDesign.ts): extra scenery placements, enemy markers and
// quest previews for all five spokes, in roadmap order.
//
// Nothing here spawns, unlocks, grants, saves or moves anything: enemy
// entries are map markers (no live hostiles), quests are locked previews
// (not part of the Book One chain in game/questChain.ts, no rewards), and
// placements are scenery data for the atlas display. Enabling any of it as
// gameplay stays gated (Ashley + Valerie, docs/BLUEPRINT-A-ATLAS.md).
//
// Geometry is Blueprint A exactly: disc r4600, settlements r2300, towers
// r3700, bearings Wind 0 / Water 72 / Earth 144 / Fire 216 / Dark 288 (clockwise
// from north, north = -z). Dressing points sit inside their sector wedge
// (bearing +/-36) and inside the disc. Dark is a Darkness-spirit identity,
// NOT a domain: its domain is null everywhere below, and Cipher (not a
// domain or place) gets no region, enemy or quest here.

import {
  ATLAS_DISC,
  ATLAS_ROADS,
  ATLAS_SETTLEMENTS,
  ATLAS_TOWERS,
  resolveAtlasId,
  type AtlasDomainId,
  type AtlasId,
  type AtlasPoint,
  type AtlasRegionId,
  type AtlasRoadId,
  type AtlasSettlementId,
  type AtlasTowerId,
} from './atlasMirror';
import { catalogueById, placementsForRegion } from './sharedWorldDesign';
import { spriteFor } from './spriteCatalogue';

export type DressingRegionId = 'wind' | 'water' | 'earth' | 'fire' | 'dark';

/** Roadmap order: Wind, then Water, Earth, Fire, Dark. */
export const REGION_DRESSING_ORDER: readonly DressingRegionId[] = Object.freeze([
  'wind',
  'water',
  'earth',
  'fire',
  'dark',
]);

export type DressingLayer = 'roadside' | 'settlement' | 'wilds' | 'tower-approach';

export interface DressingPlacement {
  readonly id: string;
  /** Item id in the shared world catalogue (sharedWorldDesign.ts). */
  readonly itemId: string;
  readonly label: string;
  readonly region: DressingRegionId;
  readonly layer: DressingLayer;
  readonly position: AtlasPoint;
  /** Nominal polar radius / bearing the position was derived from. */
  readonly radius: number;
  readonly bearingDeg: number;
  readonly scale: number;
  /** Sprite under public/, e.g. assets/sprites25d/lake.png. */
  readonly spriteUri: string;
  readonly displayOnly: true;
}

export interface DressingEnemyMarker {
  readonly id: string;
  readonly region: DressingRegionId;
  /** Elemental domain, or null for Dark (not a domain). */
  readonly domain: AtlasDomainId | null;
  readonly affinity: 'darkness-spirit' | null;
  readonly label: string;
  readonly layer: DressingLayer;
  readonly position: AtlasPoint;
  readonly radius: number;
  readonly bearingDeg: number;
  /** Display level band only; no stats are attached or applied. */
  readonly levelBand: string;
  readonly telegraph: string;
  readonly spriteId: string;
  readonly spriteUri: string;
  /** Map marker only — nothing is spawned from this data. */
  readonly spawns: false;
}

export interface DressingQuestPreview {
  readonly id: string;
  readonly region: DressingRegionId;
  readonly domain: AtlasDomainId | null;
  readonly title: string;
  readonly description: string;
  readonly atlasId: AtlasId;
  readonly position: AtlasPoint;
  /** Previous preview in the Wind -> Water -> Earth -> Fire -> Dark chain. */
  readonly prerequisiteQuestId: string | null;
  readonly prerequisiteLabel: string;
  readonly spriteUri: string;
  readonly status: 'preview-locked';
  readonly rewardLabel: string;
}

export interface RegionDressing {
  readonly region: DressingRegionId;
  readonly label: string;
  readonly tagline: string;
  /** Elemental domain, or null for Dark (not a domain). */
  readonly domain: AtlasDomainId | null;
  readonly affinity: 'darkness-spirit' | null;
  readonly bearingDeg: number;
  readonly palette: string;
  readonly sectorId: AtlasRegionId;
  readonly settlementId: AtlasSettlementId;
  readonly roadId: AtlasRoadId;
  readonly towerId: AtlasTowerId;
  readonly settlement: AtlasPoint;
  readonly tower: AtlasPoint;
  readonly towerSpriteUri: string;
  readonly villagerSpriteId: string;
  readonly villagerSpriteUri: string;
  readonly enemySpriteId: string;
  /** Shared-design placements already on this spoke (buildings/landmarks). */
  readonly sharedPlacementCount: number;
  readonly sharedLandmarks: readonly string[];
  readonly placements: readonly DressingPlacement[];
  readonly enemies: readonly DressingEnemyMarker[];
  readonly quests: readonly DressingQuestPreview[];
  readonly displayOnly: true;
}

/** Blueprint A polar -> disc coordinates: bearing clockwise from north (-z). */
export function blueprintPolar(bearingDeg: number, radius: number): AtlasPoint {
  const rad = (bearingDeg * Math.PI) / 180;
  return {
    x: Math.round(radius * Math.sin(rad)),
    z: Math.round(-radius * Math.cos(rad)),
  };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

interface RegionSpec {
  readonly region: DressingRegionId;
  readonly label: string;
  readonly tagline: string;
  readonly bearingDeg: number;
  readonly palette: string;
  /** Region environment items from the shared catalogue, in display order. */
  readonly environment: readonly string[];
  readonly settlementProp: string;
  readonly wildsProp: string;
  readonly enemyLabel: string;
  readonly enemyTelegraphs: readonly [string, string, string];
  readonly levelBands: readonly [string, string, string];
  readonly questTitles: readonly [string, string, string];
  readonly questDescriptions: readonly [string, string, string];
}

const SPECS: readonly RegionSpec[] = [
  {
    region: 'wind',
    label: 'Wind',
    tagline: 'Cliffs, windmill and gale pines along the 0° spoke.',
    bearingDeg: 0,
    palette: '#4ade80',
    environment: ['windmill', 'cliff', 'cloud-bank', 'sky-arch', 'gale-pines'],
    settlementProp: 'garden',
    wildsProp: 'bench',
    enemyLabel: 'Gale-corrupted hostile',
    enemyTelegraphs: [
      'Crouches before a gust dash — sidestep the green streak.',
      'Spins up a cyclone column; leave the marked circle.',
      'Tower approach guard: gust dash chained into a cyclone column.',
    ],
    levelBands: ['Lv 1–3 (display)', 'Lv 3–5 (display)', 'Lv 5–7 (display)'],
    questTitles: ['Reach the Wind Settlement', 'Patrol the Wind Road', 'Scout the Wind Tower Approach'],
    questDescriptions: [
      'Follow the Wind Road from the Training Yard to the r2300 settlement and meet its villagers.',
      'Clear the gale-corrupted markers troubling the road between settlement and tower.',
      'Reach the Wind Tower gate at r3700 and read its approach before any stabilisation attempt.',
    ],
  },
  {
    region: 'water',
    label: 'Water',
    tagline: 'Lakes, docks and reed beds along the 72° spoke.',
    bearingDeg: 72,
    palette: '#38bdf8',
    environment: ['lake', 'river', 'waterfall', 'dock', 'reed-bed'],
    settlementProp: 'garden',
    wildsProp: 'bench',
    enemyLabel: 'Tide-corrupted hostile',
    enemyTelegraphs: [
      'Raises a spray ring before a sweeping lunge — dash sideways.',
      'Channels a rising column; the marked circle is the danger zone.',
      'Tower approach guard: alternating spray ring and column.',
    ],
    levelBands: ['Lv 6–8 (display)', 'Lv 8–10 (display)', 'Lv 10–12 (display)'],
    questTitles: ['Reach the Water Settlement', 'Patrol the Water Road', 'Scout the Water Tower Approach'],
    questDescriptions: [
      'Follow the Water Road from the Training Yard to the r2300 settlement and meet its villagers.',
      'Clear the tide-corrupted markers troubling the road between settlement and tower.',
      'Reach the Water Tower gate at r3700 and read its approach before any stabilisation attempt.',
    ],
  },
  {
    region: 'earth',
    label: 'Earth',
    tagline: 'Mountains, quarry and pine forest along the 144° spoke.',
    bearingDeg: 144,
    palette: '#f59e0b',
    environment: ['mountain', 'cave', 'stone-circle', 'quarry', 'pine-forest'],
    settlementProp: 'garden',
    wildsProp: 'statue',
    enemyLabel: 'Stone-corrupted hostile',
    enemyTelegraphs: [
      'Plants both feet before a ground slam — jump or dash out of the ring.',
      'Shakes loose falling rock; shadows mark where it lands.',
      'Tower approach guard: ground slam chained into falling rock.',
    ],
    levelBands: ['Lv 12–14 (display)', 'Lv 14–16 (display)', 'Lv 16–18 (display)'],
    questTitles: ['Reach the Earth Settlement', 'Patrol the Earth Road', 'Scout the Earth Tower Approach'],
    questDescriptions: [
      'Follow the Earth Road from the Training Yard to the r2300 settlement and meet its villagers.',
      'Clear the stone-corrupted markers troubling the road between settlement and tower.',
      'Reach the Earth Tower gate at r3700 and read its approach before any stabilisation attempt.',
    ],
  },
  {
    region: 'fire',
    label: 'Fire',
    tagline: 'Volcano, lava pools and ash dunes along the 216° spoke.',
    bearingDeg: 216,
    palette: '#fb7185',
    environment: ['volcano', 'lava-pool', 'obsidian-spire', 'hot-spring', 'ash-dunes'],
    settlementProp: 'campfire',
    wildsProp: 'statue',
    enemyLabel: 'Ember-corrupted hostile',
    enemyTelegraphs: [
      'Glows bright before an ember burst — break line of sight or dash through.',
      'Leaves a burning trail; do not stand where it has walked.',
      'Tower approach guard: ember burst over a burning-trail arena.',
    ],
    levelBands: ['Lv 18–20 (display)', 'Lv 20–22 (display)', 'Lv 22–24 (display)'],
    questTitles: ['Reach the Fire Settlement', 'Patrol the Fire Road', 'Scout the Fire Tower Approach'],
    questDescriptions: [
      'Follow the Fire Road from the Training Yard to the r2300 settlement and meet its villagers.',
      'Clear the ember-corrupted markers troubling the road between settlement and tower.',
      'Reach the Fire Tower gate at r3700 and read its approach before any stabilisation attempt.',
    ],
  },
  {
    region: 'dark',
    label: 'Dark',
    tagline: 'Ruins and mist on the 288° spoke — a Darkness-spirit identity, not a domain.',
    bearingDeg: 288,
    palette: '#a78bfa',
    environment: ['ruins', 'mist-bank', 'dead-trees', 'broken-arch', 'cipher-obelisk'],
    settlementProp: 'bench',
    wildsProp: 'statue',
    enemyLabel: 'Mist-corrupted hostile',
    enemyTelegraphs: [
      'Fades into mist before reappearing behind you — watch the violet shimmer.',
      'Splits into two silhouettes; only the solid one can strike.',
      'Tower approach guard: mist-fade chained into the split silhouette.',
    ],
    levelBands: ['Lv 24–26 (display)', 'Lv 26–28 (display)', 'Lv 28–30 (display)'],
    questTitles: ['Reach the Dark Settlement', 'Patrol the Dark Road', 'Scout the Dark Tower Approach'],
    questDescriptions: [
      'Follow the Dark Road from the Training Yard to the r2300 settlement. Dark is a Darkness-spirit identity, not a fifth domain.',
      'Clear the mist-corrupted markers troubling the road between settlement and tower.',
      'Reach the Dark Tower gate at r3700 and read its approach. Cipher is an ally, not a domain or a place on this spoke.',
    ],
  },
];

// Dressing pattern shared by all five spokes: [item slot, bearing offset
// from the spoke, radius, scale]. Offsets stay within the +/-36 sector
// wedge and radii within the r4600 disc; slots resolve per region above.
type Slot = 'env0' | 'env1' | 'env2' | 'env3' | 'env4' | 'settlementProp' | 'wildsProp' | 'lamp-post' | 'notice-board' | 'gate' | 'campfire';
const PLACEMENT_PATTERN: readonly (readonly [Slot, number, number, number, DressingLayer])[] = [
  ['env0', -26, 1300, 1.2, 'roadside'],
  ['env1', 22, 1600, 1.0, 'roadside'],
  ['settlementProp', -7, 1950, 1.0, 'settlement'],
  ['notice-board', 6, 2150, 1.0, 'settlement'],
  ['wildsProp', 8, 2650, 1.0, 'wilds'],
  ['env2', -18, 2850, 1.2, 'wilds'],
  ['lamp-post', -5, 3050, 1.0, 'wilds'],
  ['env3', 24, 3250, 1.1, 'wilds'],
  ['gate', 0, 3450, 1.1, 'tower-approach'],
  ['campfire', -14, 3650, 1.0, 'tower-approach'],
  ['env0', 14, 4050, 1.1, 'wilds'],
  ['env4', -10, 4250, 1.2, 'wilds'],
];

const ENEMY_PATTERN: readonly (readonly [number, number, DressingLayer])[] = [
  [10, 1750, 'roadside'],
  [-16, 3150, 'wilds'],
  [9, 3550, 'tower-approach'],
];

function slotItem(spec: RegionSpec, slot: Slot): string {
  if (slot.startsWith('env')) return spec.environment[Number(slot.slice(3))];
  if (slot === 'settlementProp') return spec.settlementProp;
  if (slot === 'wildsProp') return spec.wildsProp;
  return slot;
}

function buildRegion(spec: RegionSpec, previousTowerQuestId: string | null): RegionDressing {
  const { region } = spec;
  const domain: AtlasDomainId | null = region === 'dark' ? null : region;
  const affinity = region === 'dark' ? ('darkness-spirit' as const) : null;
  const settlement = ATLAS_SETTLEMENTS.find((s) => s.affiliation === region);
  const road = ATLAS_ROADS.find((r) => r.affiliation === region);
  const tower = ATLAS_TOWERS.find((t) => t.affiliation === region);
  if (!settlement || !road || !tower) throw new Error(`missing atlas spoke for ${region}`);

  const villagerSpriteId = `npc-villager-${region}`;
  const enemySpriteId = `enemy-${region}`;
  const villager = spriteFor(villagerSpriteId);
  const enemy = spriteFor(enemySpriteId);
  const towerSpriteUri = `assets/sprites25d/tower-${region}.png`;

  const placements: DressingPlacement[] = PLACEMENT_PATTERN.map(([slot, offset, radius, scale, layer], i) => {
    const itemId = slotItem(spec, slot);
    const item = catalogueById(itemId);
    const bearingDeg = spec.bearingDeg + offset;
    return {
      id: `${region}-dressing-${i}-${itemId}`,
      itemId,
      label: item?.label ?? itemId,
      region,
      layer,
      position: blueprintPolar(bearingDeg, radius),
      radius,
      bearingDeg,
      scale,
      spriteUri: `assets/sprites25d/${item?.sprite ?? `${itemId}.png`}`,
      displayOnly: true,
    };
  });

  const enemies: DressingEnemyMarker[] = ENEMY_PATTERN.map(([offset, radius, layer], i) => {
    const bearingDeg = spec.bearingDeg + offset;
    return {
      id: `${region}-enemy-marker-${i}`,
      region,
      domain,
      affinity,
      label: spec.enemyLabel,
      layer,
      position: blueprintPolar(bearingDeg, radius),
      radius,
      bearingDeg,
      levelBand: spec.levelBands[i],
      telegraph: spec.enemyTelegraphs[i],
      spriteId: enemySpriteId,
      spriteUri: enemy?.spriteUri ?? `assets/sprites25d/${enemySpriteId}.png`,
      spawns: false,
    };
  });

  const questAnchors: readonly (readonly [AtlasId, AtlasPoint, string, string])[] = [
    [settlement.id, settlement.position, villager?.spriteUri ?? `assets/sprites25d/${villagerSpriteId}.png`, previousTowerQuestId ?? 'Training Yard orientation complete'],
    [road.id, road.position, enemy?.spriteUri ?? `assets/sprites25d/${enemySpriteId}.png`, `${spec.label} settlement reached`],
    [tower.id, tower.position, towerSpriteUri, `${spec.label} road patrolled`],
  ];
  const quests: DressingQuestPreview[] = questAnchors.map(([atlasId, position, spriteUri, prerequisiteLabel], i) => ({
    id: `${region}-preview-${['settlement', 'road-patrol', 'tower-approach'][i]}`,
    region,
    domain,
    title: spec.questTitles[i],
    description: spec.questDescriptions[i],
    atlasId,
    position,
    prerequisiteQuestId: i === 0 ? previousTowerQuestId : `${region}-preview-${['settlement', 'road-patrol'][i - 1]}`,
    prerequisiteLabel,
    spriteUri,
    status: 'preview-locked',
    rewardLabel: 'Display only — no Shards, items, XP or unlocks',
  }));

  const shared = placementsForRegion(region);
  const sharedLandmarks = shared
    .map((p) => catalogueById(p.item))
    .filter((item) => item?.category === 'environment')
    .map((item) => item?.label ?? '');

  return deepFreeze({
    region,
    label: spec.label,
    tagline: spec.tagline,
    domain,
    affinity,
    bearingDeg: spec.bearingDeg,
    palette: spec.palette,
    sectorId: road.regionId,
    settlementId: settlement.id,
    roadId: road.id,
    towerId: tower.id,
    settlement: settlement.position,
    tower: tower.position,
    towerSpriteUri,
    villagerSpriteId,
    villagerSpriteUri: villager?.spriteUri ?? `assets/sprites25d/${villagerSpriteId}.png`,
    enemySpriteId,
    sharedPlacementCount: shared.length,
    sharedLandmarks,
    placements,
    enemies,
    quests,
    displayOnly: true,
  });
}

export const REGION_DRESSING: readonly RegionDressing[] = deepFreeze(
  SPECS.map((spec, i) =>
    buildRegion(spec, i === 0 ? null : `${SPECS[i - 1].region}-preview-tower-approach`),
  ),
);

export function dressingForRegion(region: DressingRegionId): RegionDressing {
  const found = REGION_DRESSING.find((d) => d.region === region);
  if (!found) throw new Error(`no region dressing for ${region}`);
  return found;
}

export const REGION_DRESSING_TOTALS = deepFreeze({
  regions: REGION_DRESSING.length,
  placements: REGION_DRESSING.reduce((n, d) => n + d.placements.length, 0),
  enemyMarkers: REGION_DRESSING.reduce((n, d) => n + d.enemies.length, 0),
  questPreviews: REGION_DRESSING.reduce((n, d) => n + d.quests.length, 0),
});

const angularDiff = (a: number, b: number): number => {
  const diff = Math.abs(((a - b) % 360 + 360) % 360);
  return diff > 180 ? 360 - diff : diff;
};

/**
 * Self-check for the dressing data. An empty errors list means: roadmap
 * order and bearings match Blueprint A, every point is inside the r4600
 * disc and its +/-36 sector wedge, catalogue items are region-legal,
 * enemy/villager sprites match the region (Dark domain null), quest
 * atlasIds resolve and chain Wind -> Water -> Earth -> Fire -> Dark, and nothing
 * claims to spawn or reward.
 */
export function validateRegionDressing(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const expectedBearings: Record<DressingRegionId, number> = { wind: 0, water: 72, earth: 144, fire: 216, dark: 288 };
  if (REGION_DRESSING.map((d) => d.region).join(',') !== REGION_DRESSING_ORDER.join(',')) {
    errors.push('region order is not wind,water,earth,fire,dark');
  }
  const ids = new Set<string>();
  const claimId = (id: string) => {
    if (ids.has(id)) errors.push(`duplicate id ${id}`);
    ids.add(id);
  };
  let previousTowerQuestId: string | null = null;

  for (const dressing of REGION_DRESSING) {
    const { region } = dressing;
    if (dressing.bearingDeg !== expectedBearings[region]) errors.push(`${region} bearing`);
    if (region === 'dark' ? dressing.domain !== null : dressing.domain !== region) {
      errors.push(`${region} domain`);
    }
    if (Math.hypot(dressing.settlement.x, dressing.settlement.z) > ATLAS_DISC.settlementRingRadius + 1) {
      errors.push(`${region} settlement off r2300 ring`);
    }
    if (Math.hypot(dressing.tower.x, dressing.tower.z) > ATLAS_DISC.towerRingRadius + 1) {
      errors.push(`${region} tower off r3700 ring`);
    }
    for (const spriteId of [dressing.villagerSpriteId, dressing.enemySpriteId]) {
      const sprite = spriteFor(spriteId);
      if (!sprite) errors.push(`${region} missing sprite ${spriteId}`);
      else if (sprite.domain !== dressing.domain || sprite.affinity !== dressing.affinity) {
        errors.push(`${region} sprite ${spriteId} domain/affinity mismatch`);
      }
    }

    const checkPoint = (id: string, position: AtlasPoint, bearingDeg: number) => {
      if (Math.hypot(position.x, position.z) > ATLAS_DISC.radius) errors.push(`${id} outside disc`);
      if (angularDiff(bearingDeg, dressing.bearingDeg) > 36) errors.push(`${id} outside sector wedge`);
    };

    for (const placement of dressing.placements) {
      claimId(placement.id);
      checkPoint(placement.id, placement.position, placement.bearingDeg);
      const item = catalogueById(placement.itemId);
      if (!item) errors.push(`${placement.id} unknown catalogue item`);
      else if (!(item.regions as readonly string[]).includes(region)) {
        errors.push(`${placement.id} item not legal in ${region}`);
      }
      if (!/^assets\/sprites25d\/[a-z0-9-]+\.png$/.test(placement.spriteUri)) {
        errors.push(`${placement.id} sprite uri`);
      }
    }
    for (const enemy of dressing.enemies) {
      claimId(enemy.id);
      checkPoint(enemy.id, enemy.position, enemy.bearingDeg);
      if (enemy.spawns !== false) errors.push(`${enemy.id} must not spawn`);
      if (enemy.domain !== dressing.domain) errors.push(`${enemy.id} domain`);
    }
    dressing.quests.forEach((quest, i) => {
      claimId(quest.id);
      if (resolveAtlasId(quest.atlasId) === null) errors.push(`${quest.id} atlasId`);
      if (quest.status !== 'preview-locked') errors.push(`${quest.id} status`);
      const expectedPrereq =
        i === 0 ? previousTowerQuestId : dressing.quests[i - 1].id;
      if (quest.prerequisiteQuestId !== expectedPrereq) errors.push(`${quest.id} prerequisite chain`);
    });
    previousTowerQuestId = dressing.quests[dressing.quests.length - 1]?.id ?? null;
    if (dressing.placements.length === 0 || dressing.enemies.length === 0 || dressing.quests.length === 0) {
      errors.push(`${region} empty dressing`);
    }
  }
  return { ok: errors.length === 0, errors };
}

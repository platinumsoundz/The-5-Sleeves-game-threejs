import * as THREE from 'three';
import {
  sharedAsphaltTexture, sharedRoofPbrMaps, sharedRoofTexture,
  sharedWallPbrMaps, sharedWallTexture,
} from './proceduralTextures';
import { buildingKitPlan, materialParams, type KitRole } from './visualOverhaul';
import {
  ATLAS_DISC, ATLAS_REGIONS, ATLAS_ROADS, ATLAS_SETTLEMENTS, ATLAS_TOWERS,
  DIORAMA_DISC_RADIUS, atlasToDiorama, dioramaBearingOf, dioramaCampCentre,
  dioramaDungeonChamber, dioramaDungeonEntrance, dioramaHallOrigin,
  dioramaPolar, dioramaRegionAt, dioramaSpokeAxes, dioramaTowerChamberOrigin,
  type AtlasAffiliation, type AtlasDomainId, type AtlasPoint,
} from './atlasMirror';
import { REGION_DRESSING, type DressingRegionId } from './regionDressing';
import { WORLD_PLACEMENTS, catalogueById } from './sharedWorldDesign';
import {
  TERRAIN_BODIES, createLavaMaterial, createWaterMaterial, moistureAt,
} from './terrainWaterLava';
import { SHOP_ITEMS } from './canon';
import { resolvePbrPreset } from './graphicsReferencePatterns';
import type { PlatformBox } from './controller';

/**
 * Blueprint A world scene — the locked r4600 disc built in the story
 * world at diorama scale (r150, settlements r75, towers r~121; see
 * atlasMirror.atlasToDiorama). This improves the incumbent Sector 01
 * diorama rather than replacing it: the Training Yard centre, parkour
 * sector, terrain/water/lava and interiors stay, and this layer adds
 * the five spoke roads, dressed settlements/towers, region dressing
 * for all five spokes, full environment features (ocean, river,
 * waterfall, forests, cliffs, hills, volcano, …), enterable caves /
 * dungeons, enemy camps, friendly safe zones and settlement NPC shops.
 *
 * Host wiring prep, gated as before (Ashley + Valerie for merge /
 * publish / enabling travel): everything here is scene + data.
 * Dungeons/camps are enterable geometry with loot, guardian and
 * puzzle data; caches grant their canon items exactly once via
 * liveStations.ts (`grants: true`, puzzle/hostile gates judged there),
 * no guardian marker is a live hostile (`spawns: false`), shop keepers
 * sell canon stock in hours via liveStations, and safe zones heal +
 * block aggro through the engine/AI (`safeZoneAt`). Canon: domains
 * are Wind/Water/Earth/Fire only; Dark is a Darkness-spirit region
 * (`domain: null` everywhere), Cipher has no place here.
 */

export type SpokeId = DressingRegionId;

export const SPOKE_ORDER: readonly SpokeId[] = Object.freeze([
  'wind', 'water', 'earth', 'fire', 'dark',
]);

export const SPOKE_PALETTE: Record<SpokeId, number> = {
  // Platinum 2026-12-16: Wind green, Water blue, Earth amber/brown, Fire red, Dark black/red.
  wind: 0x22c55e, water: 0x2563eb, earth: 0xb45309, fire: 0xdc2626, dark: 0x450a0a,
};

// --- Shared world polish layer (mirrored in 3d blueprint-world.js) -------
// One design, two scales (diorama units here, disc units there): shore
// foam + beach at the ocean rim, capped hills, lit windows/torches that
// answer darkness, readable safe-zone rings, shop hours on the world
// clock, priority/glyph minimap markers, and distance culling tiers so
// scatter/detail stop drawing across the disc. Landmarks never cull.
export const WORLD_POLISH = Object.freeze({
  shopHours: Object.freeze({ opens: 7, closes: 21 }),
  cullDistance: Object.freeze({ scatter: 55, detail: 85 }),
  qualityScale: Object.freeze({ performance: 0.55, balanced: 0.8, high: 1.15 }),
  cullHysteresis: 0.08,
  shore: Object.freeze({ beachWidth: 4.2, foamWidth: 1.5 }),
});
export type WorldMarkerKind = 'settlement' | 'tower' | 'shop' | 'safe-zone'
  | 'inn' | 'forge' | 'infirmary' | 'archive' | 'lodge' | 'atelier'
  | 'stable' | 'house'
  | 'cave' | 'dungeon' | 'enemy-camp' | 'enemy-base';
export const BLUEPRINT_MARKER_LEGEND: Readonly<Record<WorldMarkerKind,
  { glyph: string; priority: number; label: string }>> = Object.freeze({
  settlement: Object.freeze({ glyph: '●', priority: 1, label: 'Settlement' }),
  tower: Object.freeze({ glyph: '◆', priority: 1, label: 'Tower' }),
  shop: Object.freeze({ glyph: '£', priority: 2, label: 'NPC shop' }),
  'safe-zone': Object.freeze({ glyph: '◎', priority: 3, label: 'Safe zone' }),
  inn: Object.freeze({ glyph: '⌂', priority: 2, label: 'Enterable inn (hearth + shelter)' }),
  forge: Object.freeze({ glyph: '⚒', priority: 2, label: 'Enterable forge (workbench + shelter)' }),
  infirmary: Object.freeze({ glyph: '✚', priority: 2, label: 'Enterable infirmary (treatment + shelter)' }),
  archive: Object.freeze({ glyph: '▤', priority: 2, label: 'Enterable archive (codex + shelter)' }),
  lodge: Object.freeze({ glyph: '⚑', priority: 2, label: 'Enterable guild lodge (notices + shelter)' }),
  atelier: Object.freeze({ glyph: '✂', priority: 2, label: 'Enterable sleeve atelier (fitting + shelter)' }),
  stable: Object.freeze({ glyph: '♞', priority: 2, label: 'Enterable stable (mounts + shelter)' }),
  house: Object.freeze({ glyph: '⌂', priority: 2, label: 'Enterable house (home base + shelter)' }),
  cave: Object.freeze({ glyph: '◐', priority: 2, label: 'Cave' }),
  dungeon: Object.freeze({ glyph: '⬢', priority: 2, label: 'Dungeon' }),
  'enemy-camp': Object.freeze({ glyph: '▲', priority: 2, label: 'Enemy camp' }),
  'enemy-base': Object.freeze({ glyph: '⬣', priority: 2, label: 'Enemy base' }),
});
export interface WorldMarker {
  id: string; kind: WorldMarkerKind; label: string;
  region: string; domain: AtlasDomainId | null;
  x: number; z: number; glyph: string; priority: number;
  distance: number | null;
}
/** Shop hours on the shared world clock; forged hours sanitise shut. */
export function shopOpenAt(
  hour: number, shop?: { hours?: { opens: number; closes: number } } | null,
): boolean {
  if (!Number.isFinite(hour)) return false;
  const { opens, closes } = shop?.hours ?? WORLD_POLISH.shopHours;
  const h = ((hour % 24) + 24) % 24;
  return opens <= closes ? h >= opens && h < closes : h >= opens || h < closes;
}
export interface BlueprintUpdateEnv {
  player?: { x: number; z: number } | null;
  quality?: string; darkness?: number; weather?: string;
  disasterKind?: string | null; reducedMotion?: boolean;
  /**
   * Graphics-profile detail radius (graphicsPost detailDistance:
   * 72/96/124/156 by tier). When present it is the detail-tier cull
   * limit and scatter culls proportionally closer; absent/invalid
   * falls back to the legacy qualityScale tiers.
   */
  detailDistance?: number;
}

/**
 * Cull limits for a graphics detailDistance. Detail props draw out to
 * the profile radius; micro scatter keeps the WORLD_POLISH ratio
 * (55/85) so it still sheds first. Clamped to a sane band so a forged
 * settings value can neither blank the world nor disable culling.
 */
export function cullDistancesForDetailDistance(
  detailDistance: unknown,
): { scatter: number; detail: number } | null {
  if (typeof detailDistance !== 'number' || !Number.isFinite(detailDistance)) return null;
  const detail = Math.min(220, Math.max(36, detailDistance));
  return {
    detail,
    scatter: detail * (WORLD_POLISH.cullDistance.scatter / WORLD_POLISH.cullDistance.detail),
  };
}

const polar = dioramaPolar;

export interface LootCache {
  id: string;
  label: string;
  /** Canon SHOP_ITEMS ids granted exactly once via liveStations. */
  itemIds: readonly string[];
  position: THREE.Vector3;
  grants: true;
}

export interface GuardianMarker {
  id: string;
  label: string;
  region: SpokeId;
  domain: AtlasDomainId | null;
  position: THREE.Vector3;
  hp: number;
  attackPower: number;
  telegraph: string;
  /** Dormant scene marker; the host spawns live hostiles when approved. */
  spawns: false;
}

export interface DungeonPuzzle {
  id: string;
  label: string;
  hint: string;
  /** Switch ids in the order they must be pressed. */
  solution: readonly string[];
  switchPositions: readonly THREE.Vector3[];
}

export interface PuzzleState {
  puzzleId: string;
  pressed: readonly string[];
  solved: boolean;
  attempts: number;
}

export function createPuzzleState(puzzle: DungeonPuzzle): PuzzleState {
  return { puzzleId: puzzle.id, pressed: [], solved: false, attempts: 0 };
}

/** Pure puzzle logic for the host: press switches in solution order. */
export function pressPuzzleSwitch(
  puzzle: DungeonPuzzle, state: PuzzleState, switchId: string,
): PuzzleState {
  if (state.solved || state.puzzleId !== puzzle.id) return state;
  if (!puzzle.solution.includes(switchId)) return state;
  const pressed = [...state.pressed, switchId];
  const correctSoFar = pressed.every((id, i) => puzzle.solution[i] === id);
  if (!correctSoFar) {
    return { puzzleId: puzzle.id, pressed: [], solved: false, attempts: state.attempts + 1 };
  }
  return {
    puzzleId: puzzle.id,
    pressed,
    solved: pressed.length === puzzle.solution.length,
    attempts: state.attempts,
  };
}

export interface DungeonHandle {
  id: string;
  label: string;
  region: SpokeId;
  domain: AtlasDomainId | null;
  /** Cave mouth on the spoke wilds; chamber sits behind it. */
  entrance: THREE.Vector3;
  chamberCentre: THREE.Vector3;
  spawn: THREE.Vector3;
  exit: THREE.Vector3;
  loot: readonly LootCache[];
  guardians: readonly GuardianMarker[];
  puzzle: DungeonPuzzle;
  enterable: true;
  /** Twin entrance torches flanking the mouth (lit at night). */
  entranceTorches: readonly THREE.Vector3[];
}

export interface CampHandle {
  id: string;
  label: string;
  region: SpokeId;
  domain: AtlasDomainId | null;
  centre: THREE.Vector3;
  radius: number;
  guards: readonly GuardianMarker[];
  loot: readonly LootCache[];
  /** Campfire glow anchor (hostile camps read warm at night). */
  fire: THREE.Vector3;
}

export interface SafeZone {
  id: string;
  label: string;
  affiliation: AtlasAffiliation;
  domain: AtlasDomainId | null;
  centre: AtlasPoint;
  radius: number;
  /** Host-enforced rules; engine/AI consume these (liveStations). */
  rules: { noCombat: true; healOverTime: true; enemyAggroBlocked: true };
}

export interface ShopHandle {
  id: string;
  label: string;
  region: SpokeId;
  domain: AtlasDomainId | null;
  keeperName: string;
  keeperSpriteUri: string;
  position: THREE.Vector3;
  /** Canon catalogue ids on sale; keeper purchase wired via liveStations. */
  stockItemIds: readonly string[];
  purchasesWired: true;
  hours: { opens: number; closes: number };
  signLabel: string;
}

/**
 * Building enterability audit (2026-12-15): the 50 shared-design
 * settlement buildings (10 per spoke) were all solid scenery boxes
 * with a painted door decal, and the 5 tower shafts are solid
 * cylinders with a door decal. The 12 rooms in interiors.ts (dojo,
 * lodge, 5 settlement halls, 5 tower chambers) are enterable
 * annexes beside their anchors, not interiors of those buildings.
 * The Wind Inn was converted in place first (hollow walls, real
 * doorway, hearth cooking anchor); the Water, Earth, Fire and then
 * Dark-region Inns followed with the same shell, proving the pattern
 * generalises per spoke (Dark is a Darkness-spirit region, never a
 * domain: its inn handle carries `domain: null`). The Wind Forge
 * (`wind-forge-2`) is the sixth, first non-inn: same hollow shell at
 * forge scale (4.2x3.8x2.9m), furnished as a workshop whose workbench
 * fronts the existing crafting recipes (shop/workbench [B]) and
 * grants nothing. The Wind Infirmary (`wind-infirmary-3`, the next
 * Wind placement after the forge) is the seventh: same hollow shell
 * at infirmary scale (4.2x3.8x2.9m), furnished as a treatment room
 * whose station fronts the existing carried-treatment systems
 * (med pack [H] / trauma kit [6] / antidote [N] via the engine's
 * useConsumable) and grants no free heal. The Wind Archive
 * (`wind-archive-4`, the next Wind placement after the infirmary)
 * is the eighth: same hollow shell at archive scale (4.2x3.8x3.6m),
 * furnished as a reading room whose desk fronts the existing Codex
 * (presentation.CODEX, already readable on the menu chips) and
 * grants/unlocks nothing. The Wind Guild Lodge (`wind-lodge-5`,
 * the next Wind placement after the archive) is the ninth: same
 * hollow shell at lodge scale (4.2x3.8x2.9m), furnished as a lodge
 * hall whose notice board fronts the existing bundled developer
 * notices (socialDaily.DEVELOPER_NOTICES, live: false) and
 * grants/sends nothing. The Wind Sleeve Atelier (`wind-atelier-6`,
 * the next Wind placement after the lodge) is the tenth: same
 * hollow shell at atelier scale (4.2x3.8x2.9m), furnished as a
 * fitting room whose stand fronts the existing armour/accessories
 * summary (armourAccessories.armourSummary) and grants/equips/
 * buys nothing. The Wind Stable (`wind-stable-8`, the next Wind
 * placement after the inn in ring order) is the eleventh: same
 * hollow shell at stable scale (5.2x3.8x2.9m, the wider shared
 * stable footprint), furnished as a stable whose tack rack fronts
 * the existing mounts system (mounts.ts catalogue/unlocks, engine
 * [,] summon) and grants/unlocks/selects/summons nothing. The Wind
 * House (`wind-house-9`, the next Wind placement after the stable)
 * is the twelfth: same hollow shell at house scale (4.2x3.8x2.9m),
 * furnished as a dwelling whose household ledger fronts the
 * existing home-base/base-building state (homeBase.ts +
 * baseBuilding.baseSummary) and claims/builds/stores/grants
 * nothing — it is a settlement house, not the player's claimed
 * plot. The second Wind House (`wind-house-0`, the last Wind ring
 * placement) is the thirteenth: same house shell/ledger, with its
 * own id/label/station so the two Wind houses never collide. The
 * Wind Shop (`wind-shop-1`, completing the Wind ring) is the
 * fourteenth and first shop: same hollow shell at shop scale
 * (4.2x3.8x2.9m), furnished as a shop whose counter fronts the
 * existing canon catalogue (canon.SHOP_ITEMS, bought/sold for
 * Shards in the shop [B]) and buys/sells/grants nothing itself —
 * the keeper stall outside sells via liveStations (purchasesWired: true). The Water
 * Forge (`water-forge-2`) and Water Infirmary (`water-infirmary-3`)
 * are the fifteenth and sixteenth, starting the Water ring in the
 * same order as Wind: same forge/infirmary shells, furniture and
 * grant-free stations fronting the existing crafting recipes and
 * carried-treatment consumables, no smith/medic NPC or new
 * currency/loot. The Water Archive (`water-archive-4`) and Water
 * Guild Lodge (`water-lodge-5`) are the seventeenth and eighteenth,
 * continuing the Water ring in the same order: same archive/lodge
 * shells, furniture and grant-free stations fronting the existing
 * Codex and bundled developer notices, no archivist/lodgekeeper
 * NPC or new currency/loot. The Water Sleeve Atelier
 * (`water-atelier-6`) and Water Stable (`water-stable-8`; -7 is the
 * Water Inn, already enterable) are the nineteenth and twentieth,
 * continuing the Water ring: same atelier/stable shells, furniture
 * and grant-free stations fronting the existing armour/accessories
 * summary and mounts system, no tailor/stablehand NPC or new
 * currency/loot. The Water Houses (`water-house-9`/`water-house-0`)
 * and Water Shop (`water-shop-1`) complete the Water ring (23/50).
 * The Earth ring (`earth-forge-2` … `earth-shop-1`, the inn already
 * enterable) follows in the same order with the same furnished
 * shells and grant-free stations (grants: false; the keeper stall
 * outside sells via liveStations), completing the Earth ring at
 * 32/50. The Fire ring (`fire-forge-2` … `fire-shop-1`) and the
 * Dark-region ring (`dark-forge-2` … `dark-shop-1`; Dark is a
 * Darkness-spirit region, `domain: null`, never selectable/a domain)
 * then followed in the same order with the same furnished shells
 * and grant-free stations, completing all five rings at 50/50 —
 * no settlement building remains solid scenery. Each tower shaft
 * also gained an enterable ground-floor staging room in place
 * (segmented ring wall, real doorway facing the road, furnished
 * plinth/benches, grant-free staging prompt, disaster shelter).
 * The upper shaft is now hollow too (2026-12-15): a continuous
 * central spiral stair (42 instanced treads, 0.236m rise — inside
 * the controller's 0.45m step-up) climbs past three furnished
 * annulus landings per tower (harmonic / watch / crown), each
 * with a grant-free prompt-wired station (`grants: false`) and
 * disaster shelter. The crown hatch above the top landing stays
 * sealed: the crystal is story-gated (warden / host approval),
 * so no stabilisation, loot or Cipher access is granted or
 * claimed here — Rebind stabilises, it never fixes. Dark tower
 * landings carry `domain: null` (Darkness-spirit region, never
 * selectable/a domain).
 */
export const ENTERABLE_BUILDING_PLACEMENT_IDS: readonly string[] =
  Object.freeze([
    'wind-inn-7', 'water-inn-7', 'earth-inn-7', 'fire-inn-7', 'dark-inn-7',
    'wind-forge-2', 'wind-infirmary-3', 'wind-archive-4',
    'wind-lodge-5', 'wind-atelier-6', 'wind-stable-8', 'wind-house-9',
    'wind-house-0', 'wind-shop-1', 'water-forge-2', 'water-infirmary-3',
    'water-archive-4', 'water-lodge-5', 'water-atelier-6',
    'water-stable-8', 'water-house-9', 'water-house-0', 'water-shop-1',
    'earth-forge-2', 'earth-infirmary-3', 'earth-archive-4',
    'earth-lodge-5', 'earth-atelier-6', 'earth-stable-8',
    'earth-house-9', 'earth-house-0', 'earth-shop-1',
    'fire-forge-2', 'fire-infirmary-3', 'fire-archive-4',
    'fire-lodge-5', 'fire-atelier-6', 'fire-stable-8',
    'fire-house-9', 'fire-house-0', 'fire-shop-1',
    'dark-forge-2', 'dark-infirmary-3', 'dark-archive-4',
    'dark-lodge-5', 'dark-atelier-6', 'dark-stable-8',
    'dark-house-9', 'dark-house-0', 'dark-shop-1',
  ]);
/** First converted building; kept for existing references. */
export const ENTERABLE_BUILDING_PLACEMENT_ID = ENTERABLE_BUILDING_PLACEMENT_IDS[0];
export const BUILDING_ENTERABILITY_AUDIT = Object.freeze({
  settlementBuildings: 50,
  enterableInPlace: 50,
  solidSceneryBuildings: 0,
  towerShaftsSolid: 0,
  towerGroundFloorsEnterable: 5,
  /** 3 furnished landings x 5 towers, reached by the spiral stair. */
  towerUpperFloorsEnterable: 15,
  /** Crystal hatch above each crown landing: story-gated, sealed. */
  towerCrownHatchesSealed: 5,
  annexInteriors: 12,
});

/**
 * Tower vertical ascent design (one design, all five towers).
 * Floor-to-floor 3.3m; 14 treads per turn of the central spiral,
 * rise 3.3/14 ≈ 0.236m — walkable with the controller's 0.45m
 * step-up, no jump/climb/glide needed and none claimed. Treads,
 * annulus floor segments and upper ring-wall segments are
 * InstancedMeshes (one draw call per part per tower, interior
 * parts cast no shadow) with individual AABB colliders.
 */
export const TOWER_ASCENT = Object.freeze({
  upperFloors: 3,
  treadsPerFloor: 14,
  treadCount: 42,
  floorHeight: 3.3,
  rise: 3.3 / 14,
  /** First landing floor top above the tower base; then +3.3 each. */
  firstFloorTop: 3.6,
  roofTop: 13.15,
  crownHatchSealed: true,
  crystalAccess: false,
});

export interface EnterableBuildingHandle {
  id: string;
  placementId: string;
  label: string;
  kind: 'inn' | 'forge' | 'infirmary' | 'archive' | 'lodge' | 'atelier'
    | 'stable' | 'house' | 'shop';
  region: SpokeId;
  domain: AtlasDomainId | null;
  centre: THREE.Vector3;
  rotationY: number;
  footprint: { width: number; depth: number; wallHeight: number };
  /** Clear doorway opening; player radius is 0.42 (controller). */
  door: { width: number; height: number };
  doorPosition: THREE.Vector3;
  /** Outside the door, on the doorway axis. */
  entry: THREE.Vector3;
  /** Inside, on the doorway axis, clear of furniture. */
  interiorSpawn: THREE.Vector3;
  /** Same axis point as entry; leaving needs no trigger/teleport. */
  exit: THREE.Vector3;
  furnitureIds: readonly string[];
  /**
   * Hearth cooking station. Cooking itself already exists end-to-end
   * in fieldTools (raw fish + Field Cook Kit -> cooked fish ->
   * hunger/sell); the engine proximity prompt + [E] interact
   * (hearthCooking.ts) is the in-world front end for that chain, not
   * a second cooking system. The hearth grants nothing and waives
   * nothing: the cook kit is still required, ingredients are still
   * consumed, and eating/selling reuse eatFish/sellFish.
   */
  cookingStation: {
    id: string; label: string; position: THREE.Vector3;
    /** Prompt/interact range from the fire, inside the building. */
    interactRadius: number;
    reuses: 'fieldTools.cookFish'; grants: false; promptWired: true;
  } | null;
  /**
   * Forge workbench (forge kind only; null for inns). Crafting itself
   * already exists end-to-end (crafting.ts CRAFT_RECIPES +
   * gathering.craftGathering, chosen in the shop/workbench [B]);
   * the engine proximity prompt + [E] (forgeWorkbench.ts) reports
   * which existing recipes the carried materials can already make
   * and points at [B] to choose one. It grants nothing, waives no
   * material cost, and never auto-crafts or touches credits/paid
   * balance (Shards are in-game only).
   */
  workbenchStation: {
    id: string; label: string; position: THREE.Vector3;
    interactRadius: number;
    reuses: 'crafting.CRAFT_RECIPES'; grants: false; promptWired: true;
  } | null;
  /**
   * Infirmary treatment station (infirmary kind only; null otherwise).
   * Treatment itself already exists end-to-end as carried consumables
   * (med pack [H] +55 HP, trauma kit [6] full heal, antidote [N],
   * bought/crafted via the shop/workbench [B] and consumed by the
   * engine's useConsumable); the proximity prompt + [E]
   * (infirmaryTreatment.ts) is the in-world front end: it uses one
   * carried med pack when hurt, otherwise guides to the carried
   * trauma kit/antidote or [B]. It grants no free heal, waives no
   * item cost, and never touches credits/paid balance.
   */
  treatmentStation: {
    id: string; label: string; position: THREE.Vector3;
    interactRadius: number;
    reuses: 'engine.useConsumable'; grants: false; promptWired: true;
  } | null;
  /**
   * Archive reading desk (archive kind only; null otherwise). The
   * Codex itself already exists end-to-end (presentation.CODEX,
   * readable on the menu chips); the proximity prompt + [E]
   * (archiveReading.ts) reads its entries in place, in order. It
   * grants/unlocks nothing and never touches credits/paid balance.
   */
  readingStation: {
    id: string; label: string; position: THREE.Vector3;
    interactRadius: number;
    reuses: 'presentation.CODEX'; grants: false; promptWired: true;
  } | null;
  /**
   * Lodge notice board (lodge kind only; null otherwise). The
   * notices themselves already exist end-to-end (socialDaily
   * DEVELOPER_NOTICES, bundled with the build, live: false,
   * displayOnly, also readable in the social panel); the proximity
   * prompt + [E] (lodgeNotices.ts) reads them in place, in order.
   * It grants/sends nothing and never touches credits/paid balance.
   */
  noticeStation: {
    id: string; label: string; position: THREE.Vector3;
    interactRadius: number;
    reuses: 'socialDaily.DEVELOPER_NOTICES'; grants: false; promptWired: true;
  } | null;
  /**
   * Atelier fitting stand (atelier kind only; null otherwise).
   * Armour/accessories already exist end-to-end
   * (armourAccessories.ts catalogue/state/bonuses, managed in the
   * Armoury panel); the proximity prompt + [E] (atelierFitting.ts)
   * reports the existing owned/worn summary and points at that
   * panel. It grants/equips/buys/sells nothing and never touches
   * credits/paid balance.
   */
  fittingStation: {
    id: string; label: string; position: THREE.Vector3;
    interactRadius: number;
    reuses: 'armourAccessories.armourSummary'; grants: false; promptWired: true;
  } | null;
  /**
   * Stable tack rack (stable kind only; null otherwise). Mounts
   * already exist end-to-end (mounts.ts catalogue/milestone
   * unlocks/selection, engine [,] summon in story mode); the
   * proximity prompt + [E] (stableMounts.ts) reports the existing
   * selected mount/stamina or first unlock requirement and points
   * at the Mounts panel. It grants/unlocks/selects/summons nothing
   * and never touches credits/paid balance.
   */
  mountStation: {
    id: string; label: string; position: THREE.Vector3;
    interactRadius: number;
    reuses: 'mounts.MOUNTS'; grants: false; promptWired: true;
  } | null;
  /**
   * House household ledger (house kind only; null otherwise).
   * Housing already exists end-to-end (homeBase.ts display plot +
   * baseBuilding.ts claimed house plot, managed in the Home Base
   * panel); the proximity prompt + [E] (houseLedger.ts) reports
   * the existing placed/claimed summary. This settlement house is
   * not the player's claimed plot: it claims/builds/stores/grants
   * nothing and never touches credits/paid balance.
   */
  householdStation: {
    id: string; label: string; position: THREE.Vector3;
    interactRadius: number;
    reuses: 'homeBase.sanitizeHomeBase+baseBuilding.baseSummary';
    grants: false; promptWired: true;
  } | null;
  /**
   * Shop counter (shop kind only; null otherwise). Buying/selling
   * already exists end-to-end (canon.SHOP_ITEMS priced in Shards,
   * engine.buyShopItem, chosen in the shop/workbench [B] alongside
   * field-tool/gathering sales); the proximity prompt + [E]
   * (shopCounter.ts) reports the carried Shard balance and what the
   * existing catalogue offers for it, and points at [B]. The
   * counter buys/sells/grants nothing, invents no currency or
   * inventory, and Shards never convert to credits/paid balance.
   * The keeper stall outside sells via liveStations (purchasesWired: true).
   */
  counterStation: {
    id: string; label: string; position: THREE.Vector3;
    interactRadius: number;
    reuses: 'canon.SHOP_ITEMS'; grants: false; promptWired: true;
  } | null;
  enterable: true;
}

/** Does any collider block a player circle at (x, z)? */
export function colliderBlocksPoint(
  colliders: readonly PlatformBox[], x: number, z: number,
  feetY: number, radius = 0.42, height = 1.7,
): boolean {
  return colliders.some((box) =>
    x + radius > box.minX && x - radius < box.maxX &&
    z + radius > box.minZ && z - radius < box.maxZ &&
    feetY + height > box.minY && feetY < box.maxY);
}

/** Swept entry -> interior spawn check against the real colliders. */
export function enterableBuildingPathClear(
  colliders: readonly PlatformBox[], building: EnterableBuildingHandle,
): boolean {
  const feetY = building.centre.y + 0.05;
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = building.entry.x + (building.interiorSpawn.x - building.entry.x) * t;
    const z = building.entry.z + (building.interiorSpawn.z - building.entry.z) * t;
    if (colliderBlocksPoint(colliders, x, z, feetY)) return false;
  }
  return true;
}

export interface SettlementHandle {
  atlasId: string;
  label: string;
  region: SpokeId;
  domain: AtlasDomainId | null;
  centre: THREE.Vector3;
  safeZoneId: string;
  shopId: string;
  hallInteriorId: string;
}

/** Grant-free tower station (staging plinth / landing lectern). */
export interface TowerStation {
  id: string;
  label: string;
  /** Anchor; y is the floor top the player stands on. */
  position: THREE.Vector3;
  interactRadius: number;
  grants: false;
  promptWired: true;
}

/** One furnished upper landing of a tower (annulus floor + station). */
export interface TowerLanding {
  /** 1 = harmonic, 2 = watch, 3 = crown (sealed hatch above). */
  level: 1 | 2 | 3;
  id: string;
  label: string;
  /** Floor top height above the tower base (centre.y). */
  floorTop: number;
  /** Inner wall radius at this level (tapered shaft). */
  innerRadius: number;
  /** Clear standing point on the annulus, door side. */
  spawn: THREE.Vector3;
  furnitureIds: readonly string[];
  station: TowerStation;
  enterable: true;
}

export interface TowerHandle {
  atlasId: string;
  label: string;
  region: SpokeId;
  domain: AtlasDomainId | null;
  centre: THREE.Vector3;
  crystal: THREE.Mesh;
  beam: THREE.Mesh;
  chamberInteriorId: string;
  /**
   * Enterable ground-floor staging room inside the shaft itself
   * (segmented ring wall + real doorway facing the road), opening
   * onto the central spiral stair to the upper landings. The
   * staging plinth prompt (engine) grants/stabilises nothing;
   * indoors counts as disaster shelter. Dark tower: domain null.
   */
  groundFloor: {
    enterable: true;
    radius: number;
    door: { width: number; height: number };
    doorPosition: THREE.Vector3;
    entry: THREE.Vector3;
    interiorSpawn: THREE.Vector3;
    exit: THREE.Vector3;
    furnitureIds: readonly string[];
    stagingStation: TowerStation;
    upperShaftSealed: false;
  };
  /** Three furnished landings above the staging room. */
  upperFloors: readonly TowerLanding[];
  ascent: {
    enterable: true;
    treadCount: number;
    rise: number;
    /** Tread centres bottom -> top (y = tread top), for checks/NPCs. */
    treadWaypoints: readonly THREE.Vector3[];
    /** Crown hatch above level 3: story-gated, sealed, no crystal access. */
    crownHatchSealed: true;
    crystalAccess: false;
  };
}

/**
 * Tower station the player can use right now (staging plinth or a
 * landing lectern), or null. Height-gated: a station only fires
 * while the player stands on its own floor, never through a slab
 * from the floor above/below or from outside the shaft.
 */
export function usableTowerStation(
  towers: readonly TowerHandle[],
  pos: { x: number; y: number; z: number },
): { tower: TowerHandle; station: TowerStation; level: 0 | 1 | 2 | 3 } | null {
  for (const tower of towers) {
    if (Math.hypot(pos.x - tower.centre.x, pos.z - tower.centre.z)
      > tower.groundFloor.radius) continue;
    const rows: { station: TowerStation; level: 0 | 1 | 2 | 3 }[] = [
      { station: tower.groundFloor.stagingStation, level: 0 },
      ...tower.upperFloors.map((floor) => ({
        station: floor.station, level: floor.level as 1 | 2 | 3,
      })),
    ];
    for (const row of rows) {
      if (Math.abs(pos.y - row.station.position.y) > 1.4) continue;
      if (Math.hypot(pos.x - row.station.position.x,
        pos.z - row.station.position.z) <= row.station.interactRadius) {
        return { tower, station: row.station, level: row.level };
      }
    }
  }
  return null;
}

/** Universal HUD prompt label for a tower station ([E] -> Tap/glyph). */
export function towerStationPromptLabel(
  tower: TowerHandle, level: 0 | 1 | 2 | 3,
): string {
  if (level === 0) {
    return `[E] ${tower.label} Staging Plinth — spiral stair to 3 landings, shelter (grants nothing)`;
  }
  const floor = tower.upperFloors[level - 1];
  return level === 3
    ? `[E] ${floor.label} — sealed crown hatch, shelter (grants nothing)`
    : `[E] ${floor.label} — shelter, stair continues up (grants nothing)`;
}

/** Canon-safe station readout; grants/stabilises/summons nothing. */
export function towerStationMessage(
  tower: TowerHandle, level: 0 | 1 | 2 | 3,
): string {
  const dark = tower.region === 'dark'
    ? ' Dark is a Darkness-spirit region, never a domain you select.' : '';
  if (level === 0) {
    return `${tower.label} staging room: shelter and a staging plinth, `
      + 'with the spiral stair climbing to three landings. Nothing is '
      + `granted or stabilised here.${dark}`;
  }
  const floor = tower.upperFloors[level - 1];
  if (level === 1) {
    return `${floor.label}: maintenance lectern and shelter. Rebind `
      + 'stabilises the world; it does not fix it — and nothing is '
      + `granted here. The stair continues up.${dark}`;
  }
  if (level === 2) {
    return `${floor.label}: view slits over the spoke road and shelter. `
      + 'Spirits consent to the link; no module is taken or granted '
      + `here. The stair continues to the crown landing.${dark}`;
  }
  return `${floor.label}: the crown hatch above is sealed — the crystal `
    + 'is story-gated and no stabilisation happens from this landing. '
    + `Shelter only; nothing is granted.${dark}`;
}

export interface RoadHandle {
  atlasId: string;
  region: SpokeId;
  domain: AtlasDomainId | null;
  /** Diorama waypoints centre -> settlement -> tower -> rim. */
  waypoints: readonly AtlasPoint[];
}

export interface BlueprintWorldHandle {
  group: THREE.Group;
  colliders: PlatformBox[];
  settlements: readonly SettlementHandle[];
  towers: readonly TowerHandle[];
  roads: readonly RoadHandle[];
  dungeons: readonly DungeonHandle[];
  camps: readonly CampHandle[];
  safeZones: readonly SafeZone[];
  shops: readonly ShopHandle[];
  /** Settlement buildings converted to hollow, enterable shells. */
  enterableBuildings: readonly EnterableBuildingHandle[];
  /** Region-dressing enemy markers in scene space; nothing spawns. */
  enemyMarkers: readonly GuardianMarker[];
  counts: {
    sharedPlacementsBuilt: number;
    dressingPlacementsBuilt: number;
    environmentFeatures: number;
    forestTrees: number;
    cullables: number;
    detailScatter: number;
    litWindows: number;
    entranceTorches: number;
  };
  regionAt: (x: number, z: number) => AtlasAffiliation | null;
  safeZoneAt: (x: number, z: number) => SafeZone | null;
  campAt: (x: number, z: number) => CampHandle | null;
  update: (elapsed: number, env?: BlueprintUpdateEnv) => void;
}

/** Friendly safe zones: Training Yard centre + every settlement. */
export const SAFE_ZONES: readonly SafeZone[] = Object.freeze([
  {
    id: 'safe-training-yard', label: 'Training Yard Safe Zone',
    affiliation: 'centre' as const, domain: null,
    centre: { x: 0, z: 0 }, radius: 14,
    rules: { noCombat: true as const, healOverTime: true as const, enemyAggroBlocked: true as const },
  },
  ...ATLAS_SETTLEMENTS.filter((s) => !s.isCentre).map((s) => ({
    id: `safe-${s.affiliation}`,
    label: `${s.label} Safe Zone`,
    affiliation: s.affiliation,
    domain: s.domain,
    centre: atlasToDiorama(s.position),
    radius: 16,
    rules: { noCombat: true as const, healOverTime: true as const, enemyAggroBlocked: true as const },
  })),
]);

export function safeZoneAt(x: number, z: number): SafeZone | null {
  return SAFE_ZONES.find(
    (zone) => Math.hypot(x - zone.centre.x, z - zone.centre.z) <= zone.radius,
  ) ?? null;
}

/** Minimap/world markers for every navigable place (diorama coords). */
export function blueprintWorldMarkers(
  world: BlueprintWorldHandle,
  options: {
    kinds?: readonly WorldMarkerKind[] | null;
    player?: { x: number; z: number } | null;
    maxMarkers?: number;
  } = {},
): WorldMarker[] {
  const tag = (m: Omit<WorldMarker, 'glyph' | 'priority' | 'distance'>): WorldMarker => ({
    ...m,
    glyph: BLUEPRINT_MARKER_LEGEND[m.kind].glyph,
    priority: BLUEPRINT_MARKER_LEGEND[m.kind].priority,
    distance: options.player && Number.isFinite(options.player.x)
      ? Math.round(Math.hypot(options.player.x - m.x, options.player.z - m.z) * 10) / 10
      : null,
  });
  const all: WorldMarker[] = [
    ...world.settlements.map((s) => tag({
      id: s.atlasId, kind: 'settlement' as const, label: s.label,
      region: s.region, domain: s.domain, x: s.centre.x, z: s.centre.z })),
    ...world.towers.map((t) => tag({
      id: t.atlasId, kind: 'tower' as const, label: t.label,
      region: t.region, domain: t.domain, x: t.centre.x, z: t.centre.z })),
    ...world.shops.map((shop) => tag({
      id: shop.id, kind: 'shop' as const, label: shop.signLabel,
      region: shop.region, domain: shop.domain,
      x: shop.position.x, z: shop.position.z })),
    ...world.enterableBuildings.map((b) => tag({
      id: b.id, kind: b.kind, label: b.label,
      region: b.region, domain: b.domain, x: b.centre.x, z: b.centre.z })),
    ...world.safeZones.map((z) => tag({
      id: z.id, kind: 'safe-zone' as const, label: z.label,
      region: z.affiliation, domain: z.domain, x: z.centre.x, z: z.centre.z })),
    ...world.camps.map((c) => tag({
      id: c.id, kind: 'enemy-camp' as const, label: c.label,
      region: c.region, domain: c.domain, x: c.centre.x, z: c.centre.z })),
    ...world.dungeons.map((d) => tag({
      id: d.id, kind: 'dungeon' as const, label: d.label,
      region: d.region, domain: d.domain, x: d.entrance.x, z: d.entrance.z })),
  ];
  const wanted = options.kinds?.length ? new Set(options.kinds) : null;
  const sorted = all
    .filter((m) => !wanted || wanted.has(m.kind))
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity)
      || a.priority - b.priority);
  const cap = options.maxMarkers && options.maxMarkers > 0
    ? Math.floor(options.maxMarkers) : Infinity;
  return sorted.filter((m, i) => i < cap || m.priority === 1);
}

const bearingOf = dioramaBearingOf;

/** Dungeon/camp anchors in diorama space, off the road centreline. */
export const dungeonEntranceAt = dioramaDungeonEntrance;
export const campCentreAt = dioramaCampCentre;

type GroundFn = (x: number, z: number) => number;
export type SpriteLoader = (spriteUri: string) => THREE.Texture | null;

/**
 * Shared materials/geometries. The scene builds ~1,700 meshes;
 * giving every box its own material and geometry meant ~1,700
 * unique programs/state blocks for a few dozen actual looks.
 * Caching by parameter key keeps the same visuals with a small
 * shared set (meshes still draw individually, but state changes
 * and GPU uploads collapse).
 */
const materialCache = new Map<string, THREE.MeshStandardMaterial>();
// Defaults resolve through the PBR registry ('world-generic' matches the
// previous literals exactly: roughness .85, metalness .05, env 1), so
// every mat() surface is registry-described with no visual change.
const mat = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const base = resolvePbrPreset('world-generic').materialParams;
  const key = [
    color, opts.roughness ?? base.roughness, opts.metalness ?? base.metalness,
    opts.emissive ?? base.emissive, opts.emissiveIntensity ?? base.emissiveIntensity,
    opts.envMapIntensity ?? base.envMapIntensity, opts.flatShading ? 1 : 0,
    opts.transparent ? 1 : 0, opts.opacity ?? 1, opts.side ?? 0,
    opts.map ? (opts.map as THREE.Texture).uuid : '', opts.bumpScale ?? base.bumpScale,
    opts.normalMap ? (opts.normalMap as THREE.Texture).uuid : '',
    opts.roughnessMap ? (opts.roughnessMap as THREE.Texture).uuid : '',
  ].join('|');
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      ...base, color,
      ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== undefined)),
    });
    materialCache.set(key, material);
  }
  return material;
};

const geometryCache = new Map<string, THREE.BufferGeometry>();
function sharedGeometry<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let geometry = geometryCache.get(key) as T | undefined;
  if (!geometry) {
    geometry = make();
    geometryCache.set(key, geometry);
  }
  return geometry;
}
const boxGeometry = (w: number, h: number, d: number) =>
  sharedGeometry(`box|${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cylinderGeometry = (rTop: number, rBottom: number, h: number, segments: number) =>
  sharedGeometry(
    `cyl|${rTop}|${rBottom}|${h}|${segments}`,
    () => new THREE.CylinderGeometry(rTop, rBottom, h, segments),
  );

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

interface Ctx {
  group: THREE.Group;
  colliders: PlatformBox[];
  ground: GroundFn;
  loadSprite: SpriteLoader;
  animated: { obj: THREE.Object3D; kind: 'crystal' | 'ring' | 'blades' | 'bob'; phase: number; baseY: number }[];
  shaderMats: THREE.ShaderMaterial[];
  counts: BlueprintWorldHandle['counts'];
  // Shared glow materials (one instance per kind, driven once per
  // update from darkness/weather/disaster) + distance-cull registry.
  windowMat: THREE.MeshStandardMaterial;
  safeRingMat: THREE.MeshStandardMaterial;
  foamMat: THREE.MeshStandardMaterial;
  detailGlowMat: THREE.MeshBasicMaterial;
  lampMats: Set<THREE.MeshStandardMaterial>;
  cullables: { obj: THREE.Object3D; x: number; z: number;
    tier: 'scatter' | 'detail'; visible: boolean; radius?: number }[];
  /** Building-kit trim pieces awaiting instanced flush (visualOverhaul). */
  kitPieces: { spec: InstancedBoxSpec; role: KitRole; accent: number }[];
}
function cullable(
  ctx: Ctx, obj: THREE.Object3D, x: number, z: number,
  tier: 'scatter' | 'detail' = 'detail', radius = 0,
): void {
  ctx.cullables.push({ obj, x, z, tier, visible: true, radius });
}

function addBox(
  ctx: Ctx, parent: THREE.Object3D, x: number, y: number, z: number,
  w: number, h: number, d: number, material: THREE.Material,
  name: string, collides = false, rotY = 0, climbable = true,
  castShadow?: boolean,
): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.name = name;
  // Only substantial geometry casts: hundreds of lamp posts, rails
  // and fence stakes in the shadow map cost more than they show.
  // Interior walls/furniture pass castShadow=false: under a roof
  // they only bloat the shadow map (50 interiors made that matter).
  mesh.castShadow = castShadow ?? (collides && h >= 1.4 && w * d >= 0.8);
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (collides) pushBoxCollider(ctx, x, y, z, w, h, d, rotY, climbable);
  return mesh;
}

/** AABB collider(s) for a (possibly rotated) box; see addBox. */
function pushBoxCollider(
  ctx: Ctx, x: number, y: number, z: number,
  w: number, h: number, d: number, rotY = 0, climbable = true,
): void {
  // Long rotated boxes (dungeon walls, gates) get segmented
  // colliders whose AABBs hug the box; one ballooned AABB would
  // seal doorways and block paths beside the visible geometry.
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const long = Math.max(w, d);
  const segments = long > 2.6 && Math.abs(sin) > 0.05 && Math.abs(cos) > 0.05
    ? Math.ceil(long / 1.4)
    : 1;
  for (let i = 0; i < segments; i++) {
    const t = segments === 1 ? 0 : (i / (segments - 1) - 0.5) * (long - long / segments);
    const localX = w >= d ? t : 0;
    const localZ = w >= d ? 0 : t;
    const segW = w >= d ? w / segments : w;
    const segD = w >= d ? d : d / segments;
    const hx = (segW * Math.abs(cos) + segD * Math.abs(sin)) / 2;
    const hz = (segW * Math.abs(sin) + segD * Math.abs(cos)) / 2;
    const cx = x + localX * cos + localZ * sin;
    const cz = z - localX * sin + localZ * cos;
    ctx.colliders.push({
      minX: cx - hx, maxX: cx + hx, minY: y - h / 2, maxY: y + h / 2,
      minZ: cz - hz, maxZ: cz + hz,
      ...(climbable ? {} : { climbable: false }),
    });
  }
}

interface InstancedBoxSpec {
  x: number; y: number; z: number;
  w: number; h: number; d: number; rotY: number;
  collides?: boolean; climbable?: boolean;
  /** Collider footprint when it must hug tighter than the mesh
   * (spiral treads: full-size rotated AABBs overlap the tread
   * three steps up and block the ascent). */
  cw?: number; cd?: number;
  /** Collider centre offset along the box's local +z (radial for
   * landing floors: pushes the AABB out of the stairwell). */
  coff?: number;
}

/**
 * Many same-material boxes as ONE InstancedMesh (tower treads,
 * landing floor/wall segments): one draw call per part per tower
 * instead of ~150 meshes, interior parts cast no shadow. Each
 * spec still pushes its own AABB collider when it collides.
 */
function addInstancedBoxes(
  ctx: Ctx, specs: readonly InstancedBoxSpec[],
  material: THREE.Material, name: string, castShadow = false,
): THREE.InstancedMesh {
  const geometry = sharedGeometry('box|1|1|1', () => new THREE.BoxGeometry(1, 1, 1));
  const mesh = new THREE.InstancedMesh(geometry, material, specs.length);
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  specs.forEach((spec, i) => {
    euler.set(0, spec.rotY, 0);
    quat.setFromEuler(euler);
    matrix.compose(
      new THREE.Vector3(spec.x, spec.y, spec.z), quat,
      new THREE.Vector3(spec.w, spec.h, spec.d));
    mesh.setMatrixAt(i, matrix);
    if (spec.collides) {
      const coff = spec.coff ?? 0;
      pushBoxCollider(ctx,
        spec.x + Math.sin(spec.rotY) * coff, spec.y,
        spec.z + Math.cos(spec.rotY) * coff,
        spec.cw ?? spec.w, spec.h, spec.cd ?? spec.d,
        spec.rotY, spec.climbable ?? true);
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.name = name;
  ctx.group.add(mesh);
  return mesh;
}

function addCylinder(
  ctx: Ctx, parent: THREE.Object3D, x: number, y: number, z: number,
  rTop: number, rBottom: number, h: number, material: THREE.Material,
  name: string, segments = 12, collides = false, climbable = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(cylinderGeometry(rTop, rBottom, h, segments), material);
  mesh.position.set(x, y, z);
  mesh.name = name;
  mesh.castShadow = collides && h >= 1.4 && Math.max(rTop, rBottom) >= 0.4;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (collides) {
    const r = Math.max(rTop, rBottom);
    ctx.colliders.push({
      minX: x - r, maxX: x + r, minY: y - h / 2, maxY: y + h / 2,
      minZ: z - r, maxZ: z + r,
      ...(climbable ? {} : { climbable: false }),
    });
  }
  return mesh;
}

const spriteMaterialCache = new Map<string, THREE.MeshBasicMaterial>();

function spriteBillboard(
  ctx: Ctx, uri: string, x: number, z: number, size: number, name: string, lift = 0,
): THREE.Group {
  const group = new THREE.Group();
  const y = ctx.ground(x, z) + lift;
  group.position.set(x, y, z);
  group.name = name;
  const texture = ctx.loadSprite(uri);
  if (texture) {
    let material = spriteMaterialCache.get(uri);
    if (!material) {
      material = new THREE.MeshBasicMaterial({
        map: texture, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide,
      });
      spriteMaterialCache.set(uri, material);
    }
    for (const rotY of [0, Math.PI / 2]) {
      const plane = new THREE.Mesh(
        sharedGeometry(`plane|${size}`, () => new THREE.PlaneGeometry(size, size)),
        material,
      );
      plane.position.y = size / 2;
      plane.rotation.y = rotY;
      group.add(plane);
    }
  } else {
    const marker = new THREE.Mesh(
      new THREE.ConeGeometry(size * 0.32, size, 6),
      mat(0x64748b, { emissive: 0x1e293b, emissiveIntensity: 0.6 }),
    );
    marker.position.y = size / 2;
    group.add(marker);
  }
  ctx.group.add(group);
  cullable(ctx, group, x, z, 'detail');
  return group;
}

/** Terrain-following ribbon (roads, river) between diorama points. */
function ribbon(
  ctx: Ctx, points: readonly AtlasPoint[], width: number,
  material: THREE.Material, name: string, lift = 0.07,
): THREE.Mesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  points.forEach((point, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * (width / 2);
    const nz = (dx / len) * (width / 2);
    for (const side of [-1, 1]) {
      const x = point.x + nx * side;
      const z = point.z + nz * side;
      positions.push(x, ctx.ground(x, z) + lift, z);
      uvs.push(side < 0 ? 0 : 1, i / 4);
    }
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  ctx.group.add(mesh);
  return mesh;
}

/**
 * Terrain-following ground decal: a radial grid draped over the
 * heightfield. Flat discs/rings/wedges at a fixed Y are buried by
 * the hills beyond the flat centre (the old sector tints and
 * settlement/tower rings were invisible over most of the disc);
 * draped geometry stays readable everywhere without z-fighting.
 */
function groundDisc(
  ctx: Ctx, cx: number, cz: number, radius: number,
  material: THREE.Material, name: string, lift = 0.06,
  innerRadius = 0, bearingFromDeg?: number, bearingToDeg?: number,
): THREE.Mesh {
  const angularSteps = bearingFromDeg === undefined ? 48 : 24;
  const radialSteps = Math.max(2, Math.round(radius / 9));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let ring = 0; ring <= radialSteps; ring++) {
    const r = innerRadius + ((radius - innerRadius) * ring) / radialSteps;
    for (let step = 0; step <= angularSteps; step++) {
      const bearing = bearingFromDeg === undefined
        ? (step / angularSteps) * 360
        : bearingFromDeg + ((bearingToDeg! - bearingFromDeg) * step) / angularSteps;
      const at = polar(bearing, r);
      const x = cx + at.x;
      const z = cz + at.z;
      positions.push(x, ctx.ground(x, z) + lift, z);
      uvs.push(0.5 + at.x / (radius * 2), 0.5 + at.z / (radius * 2));
    }
  }
  const row = angularSteps + 1;
  for (let ring = 0; ring < radialSteps; ring++) {
    for (let step = 0; step < angularSteps; step++) {
      const a = ring * row + step;
      indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  ctx.group.add(mesh);
  return mesh;
}

/** Terrain-following ring line (safe zones, disc rings, rim). */
function groundRing(
  ctx: Ctx, cx: number, cz: number, radius: number, width: number,
  material: THREE.Material, name: string, lift = 0.09,
): THREE.Mesh {
  return groundDisc(ctx, cx, cz, radius + width / 2, material, name, lift, radius - width / 2);
}

function lampPost(ctx: Ctx, x: number, z: number, colour: number, name: string): void {
  const y = ctx.ground(x, z);
  // Slim collider so the player walks around the post, not through it.
  addCylinder(ctx, ctx.group, x, y + 1.1, z, 0.06, 0.09, 2.2, mat(0x334155), `${name}-post`, 6, true, false);
  const orbMat = mat(colour, { emissive: colour, emissiveIntensity: 1.1 });
  ctx.lampMats.add(orbMat);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), orbMat);
  orb.position.set(x, y + 2.35, z);
  orb.name = `${name}-orb`;
  ctx.group.add(orb);
}

function pineTree(
  ctx: Ctx, x: number, z: number, scale: number, foliage: number, name: string,
): void {
  const y = ctx.ground(x, z);
  addCylinder(ctx, ctx.group, x, y + 0.7 * scale, z, 0.14 * scale, 0.2 * scale, 1.4 * scale, mat(0x4a3225), `${name}-trunk`, 6, true, false);
  for (let tier = 0; tier < 3; tier++) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry((1.5 - tier * 0.38) * scale, 1.9 * scale, 8),
      mat(foliage),
    );
    cone.position.set(x, y + (1.7 + tier * 1.05) * scale, z);
    cone.name = `${name}-tier-${tier}`;
    cone.castShadow = true;
    ctx.group.add(cone);
  }
}

function buildLandscape(ctx: Ctx): void {
  // Sector tint wedges + settlement/tower rings + disc rim, draped
  // over the terrain so they read across the whole disc (flat
  // versions sank under the hills beyond the flat centre).
  for (const region of ATLAS_REGIONS) {
    const spoke = region.affiliation as SpokeId;
    groundDisc(
      ctx, 0, 0, DIORAMA_DISC_RADIUS,
      new THREE.MeshBasicMaterial({
        color: SPOKE_PALETTE[spoke], transparent: true, opacity: 0.07,
        depthWrite: false, side: THREE.DoubleSide,
      }),
      `sector-tint-${spoke}`, 0.05, 12,
      region.bearingDeg - 36, region.bearingDeg + 36,
    );
  }
  for (const [radius, colour, name, width] of [
    [75, 0xe2e8f0, 'settlement-ring', 0.5],
    [DIORAMA_DISC_RADIUS * (3700 / ATLAS_DISC.radius), 0xcbd5e1, 'tower-ring', 0.5],
    [DIORAMA_DISC_RADIUS, 0x4dc9ff, 'disc-rim', 1.1],
  ] as const) {
    groundRing(
      ctx, 0, 0, radius, width,
      mat(colour, {
        emissive: colour,
        emissiveIntensity: name === 'disc-rim' ? 0.9 : 0.35,
        transparent: true, opacity: name === 'disc-rim' ? 0.95 : 0.55,
      }),
      name, 0.1,
    );
  }

  // Ocean beyond the rim: animated water annulus; hills poke through
  // as coastline islands. Reuses the terrain water shader.
  const oceanMat = createWaterMaterial();
  ctx.shaderMats.push(oceanMat);
  const ocean = new THREE.Mesh(
    new THREE.RingGeometry(DIORAMA_DISC_RADIUS - 2, 208, 72), oceanMat,
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = 0.18;
  ocean.name = 'ocean';
  ctx.group.add(ocean);
  ctx.counts.environmentFeatures += 1;
  // Beach band inside the rim + animated shore-foam ring where the
  // disc meets the ocean, so the coastline reads instead of a cliff
  // dropping straight into flat water.
  const beach = new THREE.Mesh(
    new THREE.RingGeometry(
      DIORAMA_DISC_RADIUS - WORLD_POLISH.shore.beachWidth,
      DIORAMA_DISC_RADIUS, 72),
    mat(0xd8c49a),
  );
  beach.rotation.x = -Math.PI / 2;
  beach.position.y = 0.22;
  beach.name = 'shore-beach';
  beach.receiveShadow = true;
  ctx.group.add(beach);
  const foam = new THREE.Mesh(
    new THREE.RingGeometry(
      DIORAMA_DISC_RADIUS - 0.3,
      DIORAMA_DISC_RADIUS + WORLD_POLISH.shore.foamWidth, 72),
    ctx.foamMat,
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = 0.26;
  foam.name = 'shore-foam';
  ctx.group.add(foam);

  // Distant hills + rim cliffs silhouetting the disc.
  const rand = seeded(20261214);
  for (let i = 0; i < 42; i++) {
    const bearing = (i / 42) * 360 + rand() * 6;
    const hillAt = polar(bearing, 168 + rand() * 26);
    const height = 12 + rand() * 16;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(13 + rand() * 10, height, 7),
      mat(i % 3 === 0 ? 0x3f4a5a : 0x2d4739),
    );
    hill.position.set(hillAt.x, height / 2 - 1.5, hillAt.z);
    hill.name = `distant-hill-${i}`;
    ctx.group.add(hill);
    if (height > 20) {
      // Snow cap so high ground reads at distance and in weather.
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry((13 + rand() * 10) * 0.34, height * 0.34, 7),
        mat(0xf2f6fa),
      );
      cap.position.set(hillAt.x, height * 0.83 - 1.5, hillAt.z);
      cap.name = `distant-hill-${i}-snowcap`;
      ctx.group.add(cap);
    }
    if (i % 2 === 0) {
      const cliffAt = polar(bearing + 4, DIORAMA_DISC_RADIUS + 3);
      addBox(ctx, ctx.group, cliffAt.x, 3.2, cliffAt.z, 5.5, 7.5, 3.2,
        mat(0x57534e), `rim-cliff-${i}`, false, (bearing * Math.PI) / 180);
    }
  }
  ctx.counts.environmentFeatures += 2;

  // Forest belts per sector (instanced pines), clear of roads,
  // settlements, dungeons and camps. Dark = dead grey, Fire = sparse.
  const treeSpots: { x: number; z: number; scale: number; colour: number }[] = [];
  const density: Record<SpokeId, number> = { wind: 46, water: 40, earth: 64, fire: 16, dark: 34 };
  const foliage: Record<SpokeId, number> = {
    wind: 0x2f7d4f, water: 0x276749, earth: 0x1f5130, fire: 0x5b4a3a, dark: 0x4b4453,
  };
  for (const spoke of SPOKE_ORDER) {
    const rng = seeded(1000 + bearingOf(spoke) * 7);
    let placed = 0;
    let guard = 0;
    while (placed < density[spoke] && guard++ < 600) {
      const bearing = bearingOf(spoke) + (rng() - 0.5) * 62;
      const radius = 84 + rng() * 58;
      const point = polar(bearing, radius);
      const angularToRoad = Math.abs(((bearing - bearingOf(spoke)) % 360 + 360) % 360);
      if (Math.min(angularToRoad, 360 - angularToRoad) < 5) continue;
      const dungeon = dungeonEntranceAt(spoke);
      const camp = campCentreAt(spoke);
      if (Math.hypot(point.x - dungeon.x, point.z - dungeon.z) < 15) continue;
      if (Math.hypot(point.x - camp.x, point.z - camp.z) < 13) continue;
      // Keep belts out of every dressed anchor, not just the road:
      // settlements (building ring + hall), towers (+ chamber).
      const settlement = atlasToDiorama(
        ATLAS_SETTLEMENTS.find((entry) => entry.affiliation === spoke)!.position,
      );
      const tower = atlasToDiorama(
        ATLAS_TOWERS.find((entry) => entry.affiliation === spoke)!.position,
      );
      const hall = dioramaHallOrigin(spoke);
      const chamber = dioramaTowerChamberOrigin(spoke);
      if (Math.hypot(point.x - settlement.x, point.z - settlement.z) < 19) continue;
      if (Math.hypot(point.x - tower.x, point.z - tower.z) < 12) continue;
      if (Math.hypot(point.x - hall.x, point.z - hall.z) < 11) continue;
      if (Math.hypot(point.x - chamber.x, point.z - chamber.z) < 10) continue;
      treeSpots.push({ ...point, scale: 0.9 + rng() * 0.9, colour: foliage[spoke] });
      placed++;
    }
  }
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.6, 6);
  const canopyGeo = new THREE.ConeGeometry(1.55, 4.4, 8);
  const trunks = new THREE.InstancedMesh(trunkGeo, mat(0x4a3225), treeSpots.length);
  const canopies = new THREE.InstancedMesh(
    canopyGeo, new THREE.MeshStandardMaterial(resolvePbrPreset('foliage-canopy').materialParams), treeSpots.length,
  );
  // Second, narrower canopy tier offset up the trunk: layered pines
  // read as trees at distance instead of single green cones, for one
  // extra instanced draw call total.
  const canopiesTop = new THREE.InstancedMesh(
    canopyGeo, canopies.material, treeSpots.length,
  );
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  treeSpots.forEach((spot, i) => {
    const y = ctx.ground(spot.x, spot.z);
    dummy.position.set(spot.x, y + 0.8 * spot.scale, spot.z);
    dummy.scale.setScalar(spot.scale);
    dummy.rotation.y = (i * 37) % Math.PI;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.y = y + 3.4 * spot.scale;
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
    // Deterministic per-tree tint variation so belts are not uniform.
    const tint = 0.82 + ((i * 37) % 13) / 13 * 0.36;
    canopies.setColorAt(i, colour.setHex(spot.colour).multiplyScalar(tint));
    dummy.position.y = y + 5.1 * spot.scale;
    dummy.scale.setScalar(spot.scale * 0.62);
    dummy.rotation.y += 0.7;
    dummy.updateMatrix();
    canopiesTop.setMatrixAt(i, dummy.matrix);
    canopiesTop.setColorAt(i, colour.setHex(spot.colour).multiplyScalar(tint * 1.08));
  });
  trunks.name = 'forest-trunks';
  canopies.name = 'forest-canopies';
  canopiesTop.name = 'forest-canopies-top';
  trunks.castShadow = true;
  canopies.castShadow = true;
  canopiesTop.castShadow = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  if (canopiesTop.instanceColor) canopiesTop.instanceColor.needsUpdate = true;
  ctx.group.add(trunks, canopies, canopiesTop);
  ctx.counts.forestTrees = treeSpots.length;
  ctx.counts.environmentFeatures += 1;
}

function buildRoads(ctx: Ctx): RoadHandle[] {
  const roads: RoadHandle[] = [];
  const asphalt = sharedAsphaltTexture();
  const roadMat = mat(0xc9ccd2, {
    roughness: 0.94, metalness: 0, map: asphalt ?? undefined,
  });
  for (const road of ATLAS_ROADS) {
    const spoke = road.affiliation as SpokeId;
    const rad = (bearingOf(spoke) * Math.PI) / 180;
    const across = { x: Math.cos(rad), z: Math.sin(rad) };
    // Waypoints every 2.5 units from the Training Yard ring to the
    // rim: at the old 5-unit spacing the flat ribbon chords cut
    // through rises and floated over dips between samples.
    const waypoints: AtlasPoint[] = [];
    for (let r = 12; r <= DIORAMA_DISC_RADIUS; r += 2.5) {
      waypoints.push(polar(bearingOf(spoke), r));
    }
    ribbon(ctx, waypoints, 3.4, roadMat, `road-${spoke}`, 0.06);
    // Domain-coloured edge glow strips.
    for (const side of [-1, 1]) {
      const edge = waypoints.map((point) => ({
        x: point.x + across.x * 1.85 * side,
        z: point.z + across.z * 1.85 * side,
      }));
      ribbon(ctx, edge, 0.28,
        mat(SPOKE_PALETTE[spoke], { emissive: SPOKE_PALETTE[spoke], emissiveIntensity: 0.8 }),
        `road-${spoke}-edge-${side < 0 ? 'west' : 'east'}`, 0.09);
    }
    // Lamp posts + waystones, clear of the carriageway (road half
    // width 1.7 + player radius): posts at 2.9, stones at 3.1.
    for (let r = 22; r <= 142; r += 20) {
      const side = Math.round(r / 20) % 2 === 0 ? 1 : -1;
      const at = polar(bearingOf(spoke), r);
      lampPost(ctx, at.x + across.x * 2.9 * side, at.z + across.z * 2.9 * side,
        SPOKE_PALETTE[spoke], `road-${spoke}-lamp-${r}`);
    }
    for (const r of [38, 75, 104]) {
      if (r === 75) continue; // settlement plaza centre: no stone in the fountain
      const at = polar(bearingOf(spoke), r);
      const sx = at.x + across.x * 3.1;
      const sz = at.z + across.z * 3.1;
      const y = ctx.ground(sx, sz);
      // Collider and mesh at the same spot (the stone used to be
      // shifted after creation, leaving an invisible blocker on
      // the road centreline and a walk-through visible stone).
      addBox(ctx, ctx.group, sx, y + 0.9, sz, 0.7, 1.8, 0.45,
        mat(0x475569), `waystone-${spoke}-${r}`, true, rad, false);
    }
    roads.push({
      atlasId: road.id, region: spoke, domain: road.domain, waypoints,
    });
  }
  return roads;
}

const BUILDING_STYLE: Record<string, { wall: number; roof: number; sign: string }> = {
  house: { wall: 0xe7dcc8, roof: 0x8e3b2e, sign: 'House' },
  shop: { wall: 0xf3e5c3, roof: 0x0e7490, sign: 'Shop' },
  forge: { wall: 0x9a8f85, roof: 0x44403c, sign: 'Forge' },
  infirmary: { wall: 0xf1f5f9, roof: 0x16a34a, sign: 'Infirmary' },
  archive: { wall: 0xd6c9a8, roof: 0x4c1d95, sign: 'Archive' },
  lodge: { wall: 0xc9a876, roof: 0x6b4a30, sign: 'Guild Lodge' },
  atelier: { wall: 0xe9d5ff, roof: 0x7e22ce, sign: 'Sleeve Atelier' },
  inn: { wall: 0xfde8c8, roof: 0xb45309, sign: 'Inn' },
  stable: { wall: 0xb08968, roof: 0x5c3f2e, sign: 'Stable' },
  'merchant-hall': { wall: 0xf3e5c3, roof: 0x0f766e, sign: 'Merchant Hall' },
};

function buildBuilding(
  ctx: Ctx, item: string, x: number, z: number, rotY: number, spoke: SpokeId, name: string,
): EnterableBuildingHandle | null {
  const style = BUILDING_STYLE[item] ?? BUILDING_STYLE.house;
  const y = ctx.ground(x, z);
  const w = item === 'stable' || item === 'merchant-hall' ? 5.2 : 4.2;
  const d = 3.8;
  const h = item === 'archive' || item === 'inn' ? 3.6 : 2.9;
  const enterable = ENTERABLE_BUILDING_PLACEMENT_IDS.includes(name);
  // Local (lx = across, lz = toward the door/plaza) -> world, matching
  // addBox's rotated-collider convention.
  const at = (lx: number, lz: number) => ({
    x: x + lx * Math.cos(rotY) + lz * Math.sin(rotY),
    z: z - lx * Math.sin(rotY) + lz * Math.cos(rotY),
  });
  // Foundation sunk into the hillside, walls, prism roof, door, windows.
  // An enterable building's foundation sits lower so its floor slab, not
  // the foundation top, is the walkable surface at ground height.
  addBox(ctx, ctx.group, x, enterable ? y - 0.85 : y - 0.7, z, w + 0.5, 1.6, d + 0.5,
    mat(0x57534e), `${name}-foundation`, false, rotY);
  const furnitureIds: string[] = [];
  if (!enterable) {
    // Solid scenery shell: painted door, whole-footprint collider.
    addBox(ctx, ctx.group, x, y + h / 2, z, w, h, d,
      mat(style.wall, { map: sharedWallTexture() ?? undefined, normalMap: sharedWallPbrMaps()?.normalMap, roughnessMap: sharedWallPbrMaps()?.roughnessMap, ...materialParams('plaster') }), name, true, rotY);
  } else {
    // Hollow shell at the same footprint/scale as the solid shell:
    // 0.3m walls, a 1.4 x 2.2m doorway (player diameter 0.84m), a
    // furnished interior and a ceiling under the existing roof. The
    // centre corridor (local |lx| <= 0.7) stays furniture-free so
    // entry -> interior -> exit is a straight walk, no trigger.
    // The infirmary, archive, atelier, stable, house and shop sit
    // diagonally: rotated AABB wall colliders narrow a 1.4m doorway
    // below player clearance on the swept path, so they get a 1.6m
    // double doorway (stretcher / book-cart / garment-rail / tack /
    // goods access), which the swept check verifies clear. The lodge
    // (180deg) is axis-aligned, so its 1.4m doorway clears as the
    // inns' do.
    const wall = mat(style.wall, {
      map: sharedWallTexture() ?? undefined,
      normalMap: sharedWallPbrMaps()?.normalMap,
      roughnessMap: sharedWallPbrMaps()?.roughnessMap,
      ...materialParams('plaster'),
    });
    const doorW = item === 'infirmary' || item === 'archive'
      || item === 'atelier' || item === 'stable' || item === 'house'
      || item === 'shop'
      ? 1.6 : 1.4;
    const doorH = 2.2;
    const seg = (w - doorW) / 2;
    // Floor slab carries the placement id itself (centred on the
    // building), so scene lookups by placement id keep resolving
    // exactly as they do for the solid shells.
    addBox(ctx, ctx.group, x, y - 0.04, z, w, 0.12, d,
      mat(0x6b4a30), name, false, rotY);
    const back = at(0, -d / 2 + 0.15);
    addBox(ctx, ctx.group, back.x, y + h / 2, back.z, w, h, 0.3,
      wall, `${name}-wall-back`, true, rotY, false, false);
    for (const side of [-1, 1]) {
      const sideAt = at(side * (w / 2 - 0.15), 0);
      addBox(ctx, ctx.group, sideAt.x, y + h / 2, sideAt.z, 0.3, h, d,
        wall, `${name}-wall-${side < 0 ? 'west' : 'east'}`, true, rotY, false, false);
      const frontAt = at(side * (doorW / 2 + seg / 2), d / 2 - 0.15);
      addBox(ctx, ctx.group, frontAt.x, y + h / 2, frontAt.z, seg, h, 0.3,
        wall, `${name}-wall-front-${side < 0 ? 'west' : 'east'}`, true, rotY, false, false);
    }
    const lintel = at(0, d / 2 - 0.15);
    addBox(ctx, ctx.group, lintel.x, y + doorH + (h - doorH) / 2, lintel.z,
      doorW, h - doorH, 0.3, wall, `${name}-door-lintel`, true, rotY, false, false);
    // Threshold step + open door leaf flat against the inside front
    // wall (visual only; a colliding leaf would narrow the doorway).
    const step = at(0, d / 2 + 0.35);
    addBox(ctx, ctx.group, step.x, y + 0.03, step.z, doorW + 0.4, 0.1, 0.8,
      mat(0x78716c), `${name}-threshold`, false, rotY);
    const leaf = at(-(doorW / 2 + 0.68), d / 2 - 0.36);
    addBox(ctx, ctx.group, leaf.x, y + doorH / 2, leaf.z, 1.3, doorH, 0.08,
      mat(0x4a3225), `${name}-door-open`, false, rotY);
    // Ceiling + beams so the room reads enclosed from inside; the
    // cone roof above stays the exterior silhouette.
    addBox(ctx, ctx.group, x, y + h - 0.06, z, w, 0.12, d,
      mat(0x5c3f2e), `${name}-ceiling`, false, rotY);
    for (const bx of [-1.2, 0, 1.2]) {
      const beam = at(bx, 0);
      addBox(ctx, ctx.group, beam.x, y + h - 0.24, beam.z, 0.22, 0.24, d - 0.4,
        mat(0x4a3225), `${name}-ceiling-beam`, false, rotY);
    }
    // Furnished interior, reusing the annex halls' furniture language
    // at building scale. All colliding rows sit outside the doorway
    // corridor. Inns: hearth/table/bed/shelf/lamp/rug. Forge:
    // anvil (same back-corner anchor as the inn hearth) / workbench /
    // quench barrel / tool rack / lamp / rug. Infirmary: treatment
    // bed (same back-corner anchor) / medicine cabinet / cot /
    // supply shelf / lamp / rug, same anchors as the other kinds.
    // Archive: reading desk (same back-corner anchor) / bookshelf /
    // scroll rack / archive shelf / lamp / rug, same anchors.
    // Lodge: notice board (same back-corner anchor) / long table /
    // bench row / trophy shelf / lamp / rug, same anchors.
    // Atelier: fitting stand (same back-corner anchor) / armour
    // rack / cloth rack / dye shelf / lamp / rug, same anchors
    // (cloth rack a touch narrower/shallower: at the atelier's
    // 126deg rotation its AABB collider would otherwise balloon
    // into the doorway corridor and block the swept path).
    // Stable (wider 5.2m footprint, same anchors so the corridor
    // and station probe stay shared): tack rack (back-corner
    // anchor) / stall divider / hay bale (narrower, as the cloth
    // rack, for its diagonal AABB) / feed shelf / lamp / straw
    // mat. House: household ledger (back-corner anchor) / dining
    // table / bed / pantry shelf / lamp / rug, same anchors.
    // Shop: counter (back-corner anchor) / goods shelf / crate
    // stack (narrower, as the house bed, for its diagonal AABB) /
    // stock shelf / lamp / rug, same anchors.
    const furniture: readonly {
      id: string; lx: number; lz: number; fw: number; fd: number;
      fh: number; color: number; emissive?: number; collides: boolean;
    }[] = item === 'shop' ? [
      { id: 'counter', lx: -1.15, lz: -1.28, fw: 1.1, fd: 0.62, fh: 1.05, color: 0x0e7490, emissive: 0x155e75, collides: true },
      { id: 'goods-shelf', lx: 1.08, lz: -0.55, fw: 1.3, fd: 0.8, fh: 1.9, color: 0x6b4a30, collides: true },
      { id: 'crate-stack', lx: 1.42, lz: 0.98, fw: 0.7, fd: 0.95, fh: 1.1, color: 0x8a6a48, collides: true },
      { id: 'stock-shelf', lx: -1.48, lz: 0.35, fw: 0.55, fd: 1.6, fh: 1.9, color: 0x4a3225, collides: true },
      { id: 'lamp', lx: 1.55, lz: -1.32, fw: 0.35, fd: 0.35, fh: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, collides: true },
      { id: 'rug', lx: 0, lz: 0.15, fw: 1.5, fd: 2.3, fh: 0.05, color: 0x0e7490, collides: false },
    ] : item === 'stable' ? [
      { id: 'tack-rack', lx: -1.15, lz: -1.28, fw: 1.1, fd: 0.62, fh: 1.6, color: 0x5c3f2e, emissive: 0xb08968, collides: true },
      { id: 'stall-divider', lx: 1.08, lz: -0.55, fw: 1.3, fd: 0.8, fh: 1.4, color: 0x8a6a48, collides: true },
      { id: 'hay-bale', lx: 1.42, lz: 0.98, fw: 0.7, fd: 0.95, fh: 0.8, color: 0xd9a441, collides: true },
      { id: 'feed-shelf', lx: -1.48, lz: 0.35, fw: 0.55, fd: 1.6, fh: 1.9, color: 0x6b4a30, collides: true },
      { id: 'lamp', lx: 1.55, lz: -1.32, fw: 0.35, fd: 0.35, fh: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, collides: true },
      { id: 'rug', lx: 0, lz: 0.15, fw: 1.5, fd: 2.3, fh: 0.05, color: 0xb08968, collides: false },
    ] : item === 'house' ? [
      { id: 'household-ledger', lx: -1.15, lz: -1.28, fw: 1.1, fd: 0.62, fh: 1.1, color: 0x8e3b2e, emissive: 0xd9a441, collides: true },
      { id: 'dining-table', lx: 1.08, lz: -0.55, fw: 1.3, fd: 0.8, fh: 0.85, color: 0x5c3f2e, collides: true },
      { id: 'bed', lx: 1.42, lz: 0.98, fw: 0.7, fd: 0.95, fh: 0.65, color: 0x7a5b6e, collides: true },
      { id: 'pantry-shelf', lx: -1.48, lz: 0.35, fw: 0.55, fd: 1.6, fh: 1.9, color: 0x4a3225, collides: true },
      { id: 'lamp', lx: 1.55, lz: -1.32, fw: 0.35, fd: 0.35, fh: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, collides: true },
      { id: 'rug', lx: 0, lz: 0.15, fw: 1.5, fd: 2.3, fh: 0.05, color: 0x2f7d4f, collides: false },
    ] : item === 'atelier' ? [
      { id: 'fitting-stand', lx: -1.15, lz: -1.28, fw: 1.1, fd: 0.62, fh: 1.7, color: 0x7e22ce, emissive: 0xa855f7, collides: true },
      { id: 'armour-rack', lx: 1.08, lz: -0.55, fw: 1.3, fd: 0.8, fh: 1.9, color: 0x44403c, collides: true },
      { id: 'cloth-rack', lx: 1.42, lz: 0.98, fw: 0.7, fd: 0.95, fh: 1.5, color: 0xe9d5ff, collides: true },
      { id: 'dye-shelf', lx: -1.48, lz: 0.35, fw: 0.55, fd: 1.6, fh: 1.9, color: 0x5c3f2e, collides: true },
      { id: 'lamp', lx: 1.55, lz: -1.32, fw: 0.35, fd: 0.35, fh: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, collides: true },
      { id: 'rug', lx: 0, lz: 0.15, fw: 1.5, fd: 2.3, fh: 0.05, color: 0x7e22ce, collides: false },
    ] : item === 'lodge' ? [
      { id: 'notice-board', lx: -1.15, lz: -1.28, fw: 1.1, fd: 0.62, fh: 1.6, color: 0x6b4a30, emissive: 0xb99b68, collides: true },
      { id: 'long-table', lx: 1.08, lz: -0.55, fw: 1.3, fd: 0.8, fh: 0.85, color: 0x5c3f2e, collides: true },
      { id: 'bench-row', lx: 1.3, lz: 0.85, fw: 0.7, fd: 1.2, fh: 0.55, color: 0x8a6a48, collides: true },
      { id: 'trophy-shelf', lx: -1.48, lz: 0.35, fw: 0.55, fd: 1.6, fh: 1.9, color: 0x4a3225, collides: true },
      { id: 'lamp', lx: 1.55, lz: -1.32, fw: 0.35, fd: 0.35, fh: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, collides: true },
      { id: 'rug', lx: 0, lz: 0.15, fw: 1.5, fd: 2.3, fh: 0.05, color: 0x2f7d4f, collides: false },
    ] : item === 'archive' ? [
      { id: 'reading-desk', lx: -1.15, lz: -1.28, fw: 1.1, fd: 0.62, fh: 0.95, color: 0x4c1d95, emissive: 0x7e22ce, collides: true },
      { id: 'bookshelf', lx: 1.08, lz: -0.55, fw: 1.3, fd: 0.8, fh: 1.9, color: 0x4a3225, collides: true },
      { id: 'scroll-rack', lx: 1.3, lz: 0.85, fw: 0.7, fd: 1.2, fh: 1.3, color: 0xd6c9a8, collides: true },
      { id: 'archive-shelf', lx: -1.48, lz: 0.35, fw: 0.55, fd: 1.6, fh: 1.9, color: 0x5c3f2e, collides: true },
      { id: 'lamp', lx: 1.55, lz: -1.32, fw: 0.35, fd: 0.35, fh: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, collides: true },
      { id: 'rug', lx: 0, lz: 0.15, fw: 1.5, fd: 2.3, fh: 0.05, color: 0x4c1d95, collides: false },
    ] : item === 'infirmary' ? [
      { id: 'treatment-bed', lx: -1.15, lz: -1.28, fw: 1.1, fd: 0.62, fh: 0.85, color: 0xf1f5f9, emissive: 0x16a34a, collides: true },
      { id: 'medicine-cabinet', lx: 1.08, lz: -0.55, fw: 1.3, fd: 0.8, fh: 1.4, color: 0xe2e8f0, collides: true },
      { id: 'cot', lx: 1.3, lz: 0.85, fw: 0.7, fd: 1.2, fh: 0.65, color: 0x99f6e4, collides: true },
      { id: 'supply-shelf', lx: -1.48, lz: 0.35, fw: 0.55, fd: 1.6, fh: 1.9, color: 0x5c3f2e, collides: true },
      { id: 'lamp', lx: 1.55, lz: -1.32, fw: 0.35, fd: 0.35, fh: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, collides: true },
      { id: 'rug', lx: 0, lz: 0.15, fw: 1.5, fd: 2.3, fh: 0.05, color: 0x0f766e, collides: false },
    ] : item === 'forge' ? [
      { id: 'anvil', lx: -1.15, lz: -1.28, fw: 1.1, fd: 0.62, fh: 1.05, color: 0x374151, emissive: 0x8e3b12, collides: true },
      { id: 'workbench', lx: 1.08, lz: -0.55, fw: 1.3, fd: 0.8, fh: 0.95, color: 0x5c3f2e, collides: true },
      { id: 'quench', lx: 1.18, lz: 0.85, fw: 0.8, fd: 0.8, fh: 0.9, color: 0x155e75, collides: true },
      { id: 'tool-rack', lx: -1.48, lz: 0.35, fw: 0.55, fd: 1.6, fh: 1.9, color: 0x44403c, collides: true },
      { id: 'lamp', lx: 1.55, lz: -1.32, fw: 0.35, fd: 0.35, fh: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, collides: true },
      { id: 'rug', lx: 0, lz: 0.15, fw: 1.5, fd: 2.3, fh: 0.05, color: 0x57534e, collides: false },
    ] : [
      { id: 'hearth', lx: -1.15, lz: -1.28, fw: 1.1, fd: 0.62, fh: 1.5, color: 0x4b4542, emissive: 0x8e3b12, collides: true },
      { id: 'table', lx: 1.08, lz: -0.55, fw: 1.3, fd: 0.8, fh: 0.85, color: 0x5c3f2e, collides: true },
      { id: 'bed', lx: 1.18, lz: 0.85, fw: 1.0, fd: 1.4, fh: 0.65, color: 0x7a5b6e, collides: true },
      { id: 'shelf', lx: -1.48, lz: 0.35, fw: 0.55, fd: 1.6, fh: 1.9, color: 0x4a3225, collides: true },
      { id: 'lamp', lx: 1.55, lz: -1.32, fw: 0.35, fd: 0.35, fh: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, collides: true },
      { id: 'rug', lx: 0, lz: 0.15, fw: 1.5, fd: 2.3, fh: 0.05, color: 0x8e3b2e, collides: false },
    ];
    for (const row of furniture) {
      const pos = at(row.lx, row.lz);
      const id = `${name}-${row.id}`;
      furnitureIds.push(id);
      addBox(ctx, ctx.group, pos.x, y + row.fh / 2, pos.z, row.fw, row.fh, row.fd,
        mat(row.color, row.emissive
          ? { emissive: row.emissive, emissiveIntensity: 0.75 } : {}),
        id, row.collides, rotY, false, false);
    }
    // Fire glow at the hearth mouth (inn cooking anchor) / forge
    // coals beside the anvil (workbench anchor is the bench itself).
    // The infirmary/archive/lodge/atelier/stable/house have no
    // fire: treatment bed / reading desk / notice board / fitting
    // stand / tack rack / household ledger / shop counter anchor them.
    if (item === 'inn' || item === 'forge') {
      const fire = at(-1.15, -0.92);
      addBox(ctx, ctx.group, fire.x, y + 0.42, fire.z, 0.62, 0.7, 0.16,
        mat(0xff9a3d, { emissive: 0xea580c, emissiveIntensity: 1.5 }),
        item === 'forge' ? `${name}-forge-coals` : `${name}-hearth-fire`,
        false, rotY);
    }
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.35, 1.7, 4),
    mat(style.roof, { map: sharedRoofTexture() ?? undefined, normalMap: sharedRoofPbrMaps()?.normalMap, roughnessMap: sharedRoofPbrMaps()?.roughnessMap, ...materialParams('roof') }));
  roof.position.set(x, y + h + 0.85, z);
  roof.rotation.y = rotY + Math.PI / 4;
  roof.scale.set(w / Math.hypot(w, d) * 1.42, 1, d / Math.hypot(w, d) * 1.42);
  roof.name = `${name}-roof`;
  roof.castShadow = true;
  ctx.group.add(roof);
  const fx = Math.sin(rotY);
  const fz = Math.cos(rotY);
  if (!enterable) {
    addBox(ctx, ctx.group, x + fx * (d / 2 + 0.06), y + 0.95, z + fz * (d / 2 + 0.06),
      0.95, 1.9, 0.12, mat(0x4a3225), `${name}-door`, false, rotY);
  }
  for (const side of [-1, 1]) {
    addBox(ctx, ctx.group,
      x + fx * (d / 2 + 0.06) + Math.cos(rotY) * side * (w / 3),
      y + 1.8,
      z + fz * (d / 2 + 0.06) - Math.sin(rotY) * side * (w / 3),
      0.7, 0.8, 0.1, ctx.windowMat,
      `${name}-window-${side}`, false, rotY);
    ctx.counts.litWindows += 1;
  }
  // Spoke-colour banner + sign post so each settlement reads by region.
  addBox(ctx, ctx.group, x + Math.cos(rotY) * (w / 2 + 0.35), y + 1.7, z - Math.sin(rotY) * (w / 2 + 0.35),
    0.08, 2.6, 0.08, mat(0x4a3225), `${name}-banner-pole`);
  addBox(ctx, ctx.group, x + Math.cos(rotY) * (w / 2 + 0.35), y + 2.45, z - Math.sin(rotY) * (w / 2 + 0.35),
    0.75, 1.05, 0.06, mat(SPOKE_PALETTE[spoke]), `${name}-banner`, false, rotY);
  if (item === 'forge' || item === 'inn') {
    addBox(ctx, ctx.group, x - fx * 1.1, y + h + 1.15, z - fz * 1.1, 0.55, 1.5, 0.55,
      mat(0x78716c), `${name}-chimney`, false, rotY);
  }
  if (item === 'shop' || item === 'merchant-hall') {
    addBox(ctx, ctx.group, x + fx * (d / 2 + 0.75), y + 2.25, z + fz * (d / 2 + 0.75),
      w * 0.8, 0.12, 1.5, mat(SPOKE_PALETTE[spoke]), `${name}-awning`, false, rotY);
  }
  // Building-kit trim (visualOverhaul.buildingKitPlan): corner boards,
  // fascia/gutter/downpipes, door frame, framed+shuttered windows on
  // all four walls, lantern, sign and yard props at metre scale.
  // Pieces are queued and instanced in spatial chunks at flush time —
  // ~83 pieces per building as a handful of draw calls, no colliders,
  // nothing in the doorway corridor.
  const kitDoorW = enterable
    ? (item === 'infirmary' || item === 'archive' || item === 'atelier'
      || item === 'stable' || item === 'house' || item === 'shop' ? 1.6 : 1.4)
    : 0.95;
  for (const piece of buildingKitPlan({
    width: w, depth: d, wallHeight: h,
    doorWidth: kitDoorW, doorHeight: enterable ? 2.2 : 1.9,
    windowXs: [-w / 3, w / 3], windowY: 1.8, windowW: 0.7, windowH: 0.8,
  })) {
    const pos = at(piece.lx, piece.lz);
    ctx.kitPieces.push({
      role: piece.role, accent: SPOKE_PALETTE[spoke],
      spec: {
        x: pos.x, y: y + piece.y, z: pos.z,
        w: piece.sx, h: piece.sy, d: piece.sz, rotY: rotY + piece.rotY,
      },
    });
  }
  if (!enterable) return null;
  const vec = (lx: number, lz: number) => {
    const pos = at(lx, lz);
    return new THREE.Vector3(pos.x, y, pos.z);
  };
  const spokeLabel = `${spoke[0].toUpperCase()}${spoke.slice(1)}`;
  const isForge = item === 'forge';
  const isInfirmary = item === 'infirmary';
  const isArchive = item === 'archive';
  const isLodge = item === 'lodge';
  const isAtelier = item === 'atelier';
  const isStable = item === 'stable';
  const isHouse = item === 'house';
  const isShop = item === 'shop';
  // Two houses share a spoke ring (…-house-0 and …-house-9): the
  // first converted keeps the bare `${spoke}-house` id/label/station;
  // any other house carries its placement suffix so ids, map
  // markers and prompt targets never collide.
  const houseSuffix = isHouse ? name.match(/-(\d+)$/)?.[1] ?? '' : '';
  const houseId = houseSuffix === '9' ? `${spoke}-house` : name;
  return {
    id: isForge ? `${spoke}-forge`
      : isInfirmary ? `${spoke}-infirmary`
        : isArchive ? `${spoke}-archive`
          : isLodge ? `${spoke}-lodge`
            : isAtelier ? `${spoke}-atelier`
              : isStable ? `${spoke}-stable`
                : isHouse ? houseId
                  : isShop ? `${spoke}-shop` : `${spoke}-inn`,
    placementId: name,
    // Dark label spells out canon: a Darkness-spirit region inn,
    // never a fifth domain (domain stays null below).
    label: spoke === 'dark' && !isForge && !isInfirmary && !isArchive
      && !isLodge && !isAtelier && !isStable && !isHouse && !isShop
      ? 'Dark Settlement Inn (Darkness-spirit region — not a domain)'
      : (isForge
      ? `${spokeLabel} Settlement Forge`
      : isInfirmary
        ? `${spokeLabel} Settlement Infirmary`
        : isArchive
          ? `${spokeLabel} Settlement Archive`
          : isLodge
            ? `${spokeLabel} Settlement Guild Lodge`
            : isAtelier
              ? `${spokeLabel} Settlement Sleeve Atelier`
              : isStable
                ? `${spokeLabel} Settlement Stable`
                : isHouse
                  ? houseSuffix === '9'
                    ? `${spokeLabel} Settlement House`
                    : `${spokeLabel} Settlement House ${houseSuffix}`
                  : isShop
                    ? `${spokeLabel} Settlement Shop`
          : `${spokeLabel} Settlement Inn`)
        + (spoke === 'dark' && (isForge || isInfirmary || isArchive
          || isLodge || isAtelier || isStable || isHouse || isShop)
          ? ' (Darkness-spirit region — not a domain)' : ''),
    kind: isForge ? 'forge' : isInfirmary ? 'infirmary' : isArchive ? 'archive'
      : isLodge ? 'lodge' : isAtelier ? 'atelier'
        : isStable ? 'stable' : isHouse ? 'house'
        : isShop ? 'shop' : 'inn',
    region: spoke,
    domain: spoke === 'dark' ? null : spoke,
    centre: new THREE.Vector3(x, y, z),
    rotationY: rotY,
    footprint: { width: w, depth: d, wallHeight: h },
    door: { width: item === 'infirmary' || item === 'archive'
      || item === 'atelier' || item === 'stable' || item === 'house'
      || item === 'shop'
      ? 1.6 : 1.4, height: 2.2 },
    doorPosition: vec(0, d / 2),
    entry: vec(0, d / 2 + 1.5),
    interiorSpawn: vec(0, 0.9),
    exit: vec(0, d / 2 + 1.5),
    furnitureIds,
    cookingStation: isForge || isInfirmary || isArchive || isLodge || isAtelier || isStable || isHouse || isShop ? null : {
      id: `${spoke}-inn-hearth`,
      label: 'Inn Hearth',
      position: vec(-1.15, -0.92),
      interactRadius: 2.6,
      reuses: 'fieldTools.cookFish',
      grants: false,
      promptWired: true,
    },
    workbenchStation: isForge ? {
      id: `${spoke}-forge-workbench`,
      label: 'Forge Workbench',
      position: vec(1.08, -0.55),
      interactRadius: 2.6,
      reuses: 'crafting.CRAFT_RECIPES',
      grants: false,
      promptWired: true,
    } : null,
    treatmentStation: isInfirmary ? {
      id: `${spoke}-infirmary-treatment`,
      label: 'Treatment Bed',
      position: vec(-1.15, -0.92),
      interactRadius: 2.6,
      reuses: 'engine.useConsumable',
      grants: false,
      promptWired: true,
    } : null,
    readingStation: isArchive ? {
      id: `${spoke}-archive-reading-desk`,
      label: 'Reading Desk',
      position: vec(-1.15, -0.92),
      interactRadius: 2.6,
      reuses: 'presentation.CODEX',
      grants: false,
      promptWired: true,
    } : null,
    noticeStation: isLodge ? {
      id: `${spoke}-lodge-notice-board`,
      label: 'Lodge Notice Board',
      position: vec(-1.15, -0.92),
      interactRadius: 2.6,
      reuses: 'socialDaily.DEVELOPER_NOTICES',
      grants: false,
      promptWired: true,
    } : null,
    fittingStation: isAtelier ? {
      id: `${spoke}-atelier-fitting-stand`,
      label: 'Fitting Stand',
      position: vec(-1.15, -0.92),
      interactRadius: 2.6,
      reuses: 'armourAccessories.armourSummary',
      grants: false,
      promptWired: true,
    } : null,
    mountStation: isStable ? {
      id: `${spoke}-stable-tack-rack`,
      label: 'Tack Rack',
      position: vec(-1.15, -0.92),
      interactRadius: 2.6,
      reuses: 'mounts.MOUNTS',
      grants: false,
      promptWired: true,
    } : null,
    householdStation: isHouse ? {
      id: `${houseId}-household-ledger`,
      label: 'Household Ledger',
      position: vec(-1.15, -0.92),
      interactRadius: 2.6,
      reuses: 'homeBase.sanitizeHomeBase+baseBuilding.baseSummary',
      grants: false,
      promptWired: true,
    } : null,
    counterStation: isShop ? {
      id: `${spoke}-shop-counter`,
      label: 'Shop Counter',
      position: vec(-1.15, -0.92),
      interactRadius: 2.6,
      reuses: 'canon.SHOP_ITEMS',
      grants: false,
      promptWired: true,
    } : null,
    enterable: true,
  };
}

function buildProp(
  ctx: Ctx, item: string, x: number, z: number, rotY: number, spoke: SpokeId, name: string,
): void {
  const y = ctx.ground(x, z);
  switch (item) {
    case 'lamp-post': lampPost(ctx, x, z, SPOKE_PALETTE[spoke], name); return;
    case 'well':
      addCylinder(ctx, ctx.group, x, y + 0.45, z, 0.85, 0.95, 0.9, mat(0x78716c), name, 10, true);
      addCylinder(ctx, ctx.group, x, y + 0.92, z, 0.72, 0.72, 0.08,
        mat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.5 }), `${name}-water`, 10);
      return;
    case 'notice-board':
      addBox(ctx, ctx.group, x, y + 1.15, z, 1.7, 1.25, 0.12, mat(0x6b4a30), name, true, rotY);
      addBox(ctx, ctx.group, x, y + 1.9, z, 1.95, 0.14, 0.5, mat(0x4a3225), `${name}-cap`, false, rotY);
      return;
    case 'gate': {
      for (const side of [-1, 1]) {
        addBox(ctx, ctx.group, x + Math.cos(rotY) * side * 2.1, y + 1.7, z - Math.sin(rotY) * side * 2.1,
          0.5, 3.4, 0.5, mat(0x57534e), `${name}-post-${side}`, true, rotY);
      }
      addBox(ctx, ctx.group, x, y + 3.55, z, 4.9, 0.45, 0.55,
        mat(SPOKE_PALETTE[spoke], { emissive: SPOKE_PALETTE[spoke], emissiveIntensity: 0.45 }),
        `${name}-lintel`, false, rotY);
      return;
    }
    case 'campfire': {
      addCylinder(ctx, ctx.group, x, y + 0.18, z, 0.85, 1.0, 0.36, mat(0x44403c), name, 9);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 8),
        mat(0xff9a3d, { emissive: 0xea580c, emissiveIntensity: 1.6, transparent: true, opacity: 0.9 }));
      flame.position.set(x, y + 0.85, z);
      flame.name = `${name}-flame`;
      ctx.group.add(flame);
      ctx.animated.push({ obj: flame, kind: 'bob', phase: x + z, baseY: y + 0.85 });
      return;
    }
    case 'bridge': {
      // Deck top sits a step above the road it carries (bridges sit
      // on the spoke centreline), rails block the sides.
      addBox(ctx, ctx.group, x, y + 0.1, z, 3.2, 0.28, 7.5, mat(0x8a6a48), name, true, rotY, false);
      for (const side of [-1, 1]) {
        addBox(ctx, ctx.group, x + Math.cos(rotY) * side * 1.45, y + 0.7, z - Math.sin(rotY) * side * 1.45,
          0.16, 0.9, 7.5, mat(0x6b4a30), `${name}-rail-${side}`, true, rotY, false);
      }
      return;
    }
    case 'bench':
      addBox(ctx, ctx.group, x, y + 0.45, z, 1.8, 0.14, 0.55, mat(0x8a6a48), name, true, rotY);
      return;
    case 'garden': {
      addBox(ctx, ctx.group, x, y + 0.16, z, 3.4, 0.32, 2.4, mat(0x3f6212), name, false, rotY);
      for (let i = 0; i < 6; i++) {
        const flower = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8),
          mat([0xf472b6, 0xfacc15, 0xffffff][i % 3], { emissive: 0x831843, emissiveIntensity: 0.25 }));
        flower.position.set(x - 1.3 + (i % 3) * 1.3, y + 0.55, z - 0.6 + Math.floor(i / 3) * 1.2);
        flower.name = `${name}-flower-${i}`;
        ctx.group.add(flower);
      }
      return;
    }
    case 'statue': {
      addBox(ctx, ctx.group, x, y + 0.5, z, 1.1, 1.0, 1.1, mat(0x78716c), `${name}-plinth`, true, rotY);
      const figure = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.15, 5, 10), mat(0xa8a29e));
      figure.position.set(x, y + 2.05, z);
      figure.name = name;
      figure.castShadow = true;
      ctx.group.add(figure);
      return;
    }
    case 'fence':
      for (let i = -2; i <= 2; i++) {
        addBox(ctx, ctx.group, x + Math.cos(rotY) * i * 0.85, y + 0.55, z - Math.sin(rotY) * i * 0.85,
          0.14, 1.1, 0.14, mat(0x8a6a48), `${name}-${i}`, true, rotY, false);
      }
      return;
    default:
      spriteBillboard(ctx, `assets/sprites25d/${catalogueById(item)?.sprite ?? `${item}.png`}`,
        x, z, 3.2, name);
  }
}

/** Full procedural environment feature per shared-design env item. */
function buildEnvironmentFeature(
  ctx: Ctx, item: string, x: number, z: number, spoke: SpokeId, name: string,
): void {
  const y = ctx.ground(x, z);
  const colour = SPOKE_PALETTE[spoke];
  ctx.counts.environmentFeatures += 1;
  switch (item) {
    case 'cliff': case 'mountain': case 'volcano': {
      const height = item === 'mountain' ? 17 : item === 'volcano' ? 14 : 10;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(height * 0.72, height, 8),
        mat(item === 'volcano' ? 0x44403c : 0x6b7280));
      peak.position.set(x, y + height / 2 - 0.6, z);
      peak.name = name;
      peak.castShadow = true;
      ctx.group.add(peak);
      // Block the cone core without making it a climbable wall
      // (standing on an invisible AABB summit reads as a bug).
      const coreHalf = height * 0.72 * 0.52;
      ctx.colliders.push({
        minX: x - coreHalf, maxX: x + coreHalf,
        minY: y - 0.6, maxY: y + height - 0.6,
        minZ: z - coreHalf, maxZ: z + coreHalf,
        climbable: false,
      });
      if (item === 'mountain') {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(height * 0.26, height * 0.34, 8), mat(0xf8fafc));
        cap.position.set(x, y + height * 0.83 - 0.6, z);
        cap.name = `${name}-snowcap`;
        ctx.group.add(cap);
      }
      if (item === 'volcano') {
        const lavaMat = createLavaMaterial();
        ctx.shaderMats.push(lavaMat);
        const crater = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), lavaMat);
        crater.rotation.x = -Math.PI / 2;
        crater.position.set(x, y + height - 1.15, z);
        crater.name = `${name}-crater-lava`;
        ctx.group.add(crater);
        ribbon(ctx, [{ x, z: z + 2 }, { x: x + 3, z: z + 9 }, { x: x + 1, z: z + 16 }],
          1.5, lavaMat, `${name}-lava-flow`, 0.12);
      }
      return;
    }
    case 'windmill': {
      addCylinder(ctx, ctx.group, x, y + 3.4, z, 1.5, 2.1, 6.8, mat(0xe7dcc8), name, 10, true);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.6, 10), mat(0x8e3b2e));
      roof.position.set(x, y + 7.6, z);
      roof.name = `${name}-roof`;
      ctx.group.add(roof);
      const blades = new THREE.Group();
      blades.position.set(x, y + 6.4, z - 1.9);
      blades.name = `${name}-blades`;
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.6, 0.08), mat(0xf5f0e1));
        blade.position.y = 2.3;
        const pivot = new THREE.Group();
        pivot.rotation.z = (i * Math.PI) / 2;
        pivot.add(blade);
        blades.add(pivot);
      }
      ctx.group.add(blades);
      ctx.animated.push({ obj: blades, kind: 'blades', phase: 0, baseY: y + 6.4 });
      return;
    }
    case 'cloud-bank': case 'mist-bank': {
      for (let i = 0; i < 7; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.6 + (i % 3) * 0.7, 10, 8),
          new THREE.MeshStandardMaterial({
            color: item === 'mist-bank' ? 0xc4b5fd : 0xffffff,
            transparent: true, opacity: item === 'mist-bank' ? 0.34 : 0.72, roughness: 1,
          }));
        puff.scale.y = 0.42;
        puff.position.set(x - 4 + i * 1.35, y + 1.1 + (i % 2) * 0.7, z + ((i * 29) % 5) - 2);
        puff.name = `${name}-puff-${i}`;
        ctx.group.add(puff);
        ctx.animated.push({ obj: puff, kind: 'bob', phase: i * 1.3, baseY: puff.position.y });
      }
      return;
    }
    case 'sky-arch': case 'broken-arch': {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(4.6, 0.75, 8, 22, item === 'broken-arch' ? Math.PI * 0.72 : Math.PI),
        mat(item === 'broken-arch' ? 0x57534e : 0x9db8c9),
      );
      arch.position.set(x, y + 0.4, z);
      arch.rotation.y = (bearingOf(spoke) * Math.PI) / 180;
      arch.name = name;
      arch.castShadow = true;
      ctx.group.add(arch);
      for (const side of [-1, 1]) {
        const rad = (bearingOf(spoke) * Math.PI) / 180;
        addBox(ctx, ctx.group,
          x + Math.cos(rad) * side * 4.6, y + 1.4, z - Math.sin(rad) * side * 4.6,
          1.3, 2.8, 1.3, mat(0x6b7280), `${name}-foot-${side}`, true, rad, false);
      }
      return;
    }
    case 'gale-pines': case 'pine-forest': case 'dead-trees': {
      const rng = seeded(Math.round(x * 10 + z));
      for (let i = 0; i < 11; i++) {
        const tx = x + (rng() - 0.5) * 13;
        const tz = z + (rng() - 0.5) * 13;
        if (item === 'dead-trees') {
          const ty = ctx.ground(tx, tz);
          addCylinder(ctx, ctx.group, tx, ty + 1.6, tz, 0.09, 0.24, 3.2, mat(0x3f3a45), `${name}-${i}`, 6, true, false);
          addBox(ctx, ctx.group, tx + 0.7, ty + 2.9, tz, 1.5, 0.13, 0.13, mat(0x3f3a45), `${name}-${i}-branch`, false, rng() * 3);
        } else {
          pineTree(ctx, tx, tz, 0.95 + rng() * 0.7, item === 'gale-pines' ? 0x2f7d4f : 0x1f5130, `${name}-${i}`);
        }
      }
      return;
    }
    case 'lake': case 'lava-pool': case 'hot-spring': {
      const material = item === 'lava-pool' ? createLavaMaterial() : createWaterMaterial();
      ctx.shaderMats.push(material);
      const radius = item === 'lake' ? 9.5 : 5.2;
      // Draped over the terrain: a flat disc at centre height
      // floats/buries its edges on any slope.
      groundDisc(ctx, x, z, radius, material, name, 0.16);
      groundRing(ctx, x, z, radius, 0.55, mat(0x8a7a5f), `${name}-rim`, 0.14);
      if (item === 'hot-spring') {
        for (let i = 0; i < 4; i++) {
          const steam = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8),
            new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 }));
          steam.scale.y = 0.5;
          steam.position.set(x - 2 + i * 1.4, y + 1.1, z + (i % 2) * 1.6 - 0.8);
          steam.name = `${name}-steam-${i}`;
          ctx.group.add(steam);
          ctx.animated.push({ obj: steam, kind: 'bob', phase: i * 1.7, baseY: y + 1.1 });
        }
      }
      return;
    }
    case 'river': {
      const waterMat = createWaterMaterial();
      ctx.shaderMats.push(waterMat);
      const start = atlasToDiorama({ x: 1297, z: -863 }); // shared lake anchor
      const mid = { x, z };
      const dock = atlasToDiorama({ x: 3193, z: -533 });
      const mouth = polar(72, DIORAMA_DISC_RADIUS + 14);
      const points: AtlasPoint[] = [];
      const curve = [start, mid, dock, mouth];
      for (let i = 0; i < curve.length - 1; i++) {
        for (let t = 0; t < 8; t++) {
          points.push({
            x: curve[i].x + ((curve[i + 1].x - curve[i].x) * t) / 8,
            z: curve[i].z + ((curve[i + 1].z - curve[i].z) * t) / 8,
          });
        }
      }
      points.push(mouth);
      ribbon(ctx, points, 4.6, waterMat, name, 0.16);
      return;
    }
    case 'waterfall': {
      addBox(ctx, ctx.group, x, y + 4.4, z, 7.5, 9.5, 3.4, mat(0x6b7280), `${name}-cliff`, true);
      const waterMat = createWaterMaterial();
      ctx.shaderMats.push(waterMat);
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 8.6), waterMat);
      fall.position.set(x, y + 4.4, z + 1.85);
      fall.name = name;
      ctx.group.add(fall);
      const plunge = new THREE.Mesh(new THREE.CircleGeometry(3.4, 24), waterMat);
      plunge.rotation.x = -Math.PI / 2;
      plunge.position.set(x, y + 0.24, z + 4.4);
      plunge.name = `${name}-plunge-pool`;
      ctx.group.add(plunge);
      return;
    }
    case 'dock': {
      addBox(ctx, ctx.group, x, y + 0.7, z, 3.4, 0.35, 11, mat(0x8a6a48), name, false, 0.6);
      for (let i = 0; i < 5; i++) {
        addCylinder(ctx, ctx.group, x - 1.4 + (i % 2) * 2.8, y + 0.2, z - 4.6 + i * 2.3,
          0.17, 0.17, 1.7, mat(0x5c3f2e), `${name}-post-${i}`, 7);
      }
      addBox(ctx, ctx.group, x + 2.6, y + 0.75, z + 2.2, 1.25, 1.1, 1.25, mat(0xa87c50), `${name}-crate`, true, 0.4);
      addCylinder(ctx, ctx.group, x - 2.7, y + 0.65, z - 2.4, 0.48, 0.55, 1.3, mat(0x7c5a36), `${name}-barrel`, 10, true);
      return;
    }
    case 'reed-bed': {
      const waterMat = createWaterMaterial();
      ctx.shaderMats.push(waterMat);
      groundDisc(ctx, x, z, 6.4, waterMat, name, 0.14);
      const rng = seeded(4242);
      for (let i = 0; i < 26; i++) {
        const rx = x + (rng() - 0.5) * 10.5;
        const rz = z + (rng() - 0.5) * 10.5;
        addCylinder(ctx, ctx.group, rx, ctx.ground(rx, rz) + 1.0, rz, 0.035, 0.06, 2.0,
          mat(0x4d7c0f), `${name}-reed-${i}`, 5);
      }
      return;
    }
    case 'cave': {
      // Rock face with a dark mouth; the Earth dungeon chamber is the
      // enterable interior behind the spoke dungeon entrance.
      addBox(ctx, ctx.group, x - 3.4, y + 2.6, z, 3.4, 5.6, 3.2, mat(0x57534e), `${name}-rock-west`, true, 0.3);
      addBox(ctx, ctx.group, x + 3.4, y + 2.6, z, 3.4, 5.6, 3.2, mat(0x625d57), `${name}-rock-east`, true, -0.3);
      addBox(ctx, ctx.group, x, y + 5.6, z, 8.6, 1.8, 3.6, mat(0x4c4844), `${name}-lintel`, false);
      addBox(ctx, ctx.group, x, y + 2.1, z + 0.4, 3.6, 4.3, 0.4, mat(0x0b0f16), name, false);
      return;
    }
    case 'stone-circle': {
      for (let i = 0; i < 9; i++) {
        const at = { x: x + Math.cos((i / 9) * Math.PI * 2) * 4.6, z: z + Math.sin((i / 9) * Math.PI * 2) * 4.6 };
        addBox(ctx, ctx.group, at.x, ctx.ground(at.x, at.z) + 1.5, at.z, 0.95, 3.1, 0.6,
          mat(0x78716c), `${name}-stone-${i}`, true, (i / 9) * Math.PI * 2);
      }
      return;
    }
    case 'quarry': {
      for (let tier = 0; tier < 3; tier++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2 + tier * 1.9, 0.75, 6, 26),
          mat([0x8a7a5f, 0x77664e, 0x655741][tier]));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(x, y + 0.5 + tier * 0.85, z);
        ring.name = `${name}-terrace-${tier}`;
        ctx.group.add(ring);
      }
      addBox(ctx, ctx.group, x + 4.6, y + 0.7, z + 2.4, 1.5, 1.4, 1.5, mat(0xa87c50), `${name}-crate`, true, 0.5);
      return;
    }
    case 'obsidian-spire': {
      for (let i = 0; i < 5; i++) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.85 - i * 0.1, 5.6 - i * 0.65, 5),
          mat(0x1c1917, { emissive: 0x7c2d12, emissiveIntensity: 0.28, roughness: 0.35 }));
        const sx = x + (i - 2) * 1.55;
        spire.position.set(sx, ctx.ground(sx, z) + (5.6 - i * 0.65) / 2, z + (i % 2) * 1.1);
        spire.rotation.z = (i - 2) * 0.07;
        spire.name = `${name}-${i}`;
        spire.castShadow = true;
        ctx.group.add(spire);
      }
      return;
    }
    case 'ash-dunes': {
      for (let i = 0; i < 6; i++) {
        const dune = new THREE.Mesh(new THREE.SphereGeometry(3.4 + (i % 3), 12, 8), mat(0x8d857c));
        dune.scale.y = 0.24;
        const dx = x - 6 + i * 2.5;
        dune.position.set(dx, ctx.ground(dx, z) + 0.25, z + ((i * 37) % 7) - 3);
        dune.name = `${name}-${i}`;
        dune.receiveShadow = true;
        ctx.group.add(dune);
      }
      return;
    }
    case 'ruins': {
      for (let i = 0; i < 6; i++) {
        const rx = x - 5 + i * 2.05;
        const height = [3.8, 2.2, 4.4, 1.6, 3.1, 2.6][i];
        addCylinder(ctx, ctx.group, rx, ctx.ground(rx, z) + height / 2, z, 0.52, 0.62, height,
          mat(0x8d857c), `${name}-column-${i}`, 9, true);
      }
      addBox(ctx, ctx.group, x, y + 0.45, z + 3.1, 8.5, 0.9, 0.8, mat(0x776f66), `${name}-fallen-wall`, true, 0.22);
      return;
    }
    case 'cipher-obelisk': {
      // Inert Dark scenery: Cipher is an ally, never a domain/place;
      // the obelisk is not enterable and grants nothing.
      addBox(ctx, ctx.group, x, y + 3.1, z, 1.25, 6.2, 1.25,
        mat(0x2a2340, { emissive: 0x7e22ce, emissiveIntensity: 0.35 }), name, true, 0.4);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0),
        mat(colour, { emissive: colour, emissiveIntensity: 1.2 }));
      crystal.position.set(x, y + 7.1, z);
      crystal.name = `${name}-crystal`;
      ctx.group.add(crystal);
      ctx.animated.push({ obj: crystal, kind: 'crystal', phase: 2, baseY: y + 7.1 });
      return;
    }
    default:
      spriteBillboard(ctx, `assets/sprites25d/${catalogueById(item)?.sprite ?? `${item}.png`}`,
        x, z, 6.5, name);
  }
}

const SHOP_KEEPERS: Record<SpokeId, string> = {
  wind: 'Wren the Wind Trader', water: 'Mara the Tide Trader',
  earth: 'Bram the Stone Trader', fire: 'Sable the Ember Trader',
  dark: 'Nocturne the Mist Trader',
};

function buildSettlementsAndTowers(
  ctx: Ctx,
): {
  settlements: SettlementHandle[]; towers: TowerHandle[]; shops: ShopHandle[];
  enterableBuildings: EnterableBuildingHandle[];
} {
  const settlements: SettlementHandle[] = [];
  const towers: TowerHandle[] = [];
  const shops: ShopHandle[] = [];
  const enterableBuildings: EnterableBuildingHandle[] = [];

  for (const settlement of ATLAS_SETTLEMENTS.filter((s) => !s.isCentre)) {
    const spoke = settlement.affiliation as SpokeId;
    const centre = atlasToDiorama(settlement.position);
    const y = ctx.ground(centre.x, centre.z);
    // Plaza platform flush with the graded pad (top at pad height,
    // so feet neither sink into it nor step up onto it), draped
    // safe-zone ring at the safe-zone radius, and the fountain the
    // spoke road splits around.
    addCylinder(ctx, ctx.group, centre.x, y - 0.75, centre.z, 6.4, 7.2, 1.5,
      mat(0x6b7280), `settlement-${spoke}-plaza`, 28);
    groundRing(ctx, centre.x, centre.z, 16, 0.45, ctx.safeRingMat,
      `safe-zone-ring-${spoke}`, 0.12);
    addCylinder(ctx, ctx.group, centre.x, y + 0.55, centre.z, 1.5, 1.8, 1.1,
      mat(0x78716c), `settlement-${spoke}-fountain`, 14, true);
    const fountainWater = new THREE.Mesh(new THREE.CircleGeometry(1.32, 20),
      mat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.65 }));
    fountainWater.rotation.x = -Math.PI / 2;
    fountainWater.position.set(centre.x, y + 1.12, centre.z);
    fountainWater.name = `settlement-${spoke}-fountain-water`;
    ctx.group.add(fountainWater);
    const spout = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.5, 8),
      mat(0xbae6fd, { transparent: true, opacity: 0.75, emissive: 0x38bdf8, emissiveIntensity: 0.5 }));
    spout.position.set(centre.x, y + 1.95, centre.z);
    spout.name = `settlement-${spoke}-fountain-spout`;
    ctx.group.add(spout);
    ctx.animated.push({ obj: spout, kind: 'bob', phase: centre.x, baseY: y + 1.95 });
    // Banner poles around the plaza.
    for (let i = 0; i < 5; i++) {
      const at = {
        x: centre.x + Math.cos((i / 5) * Math.PI * 2) * 5.6,
        z: centre.z + Math.sin((i / 5) * Math.PI * 2) * 5.6,
      };
      const by = ctx.ground(at.x, at.z);
      addCylinder(ctx, ctx.group, at.x, by + 1.9, at.z, 0.07, 0.09, 3.8, mat(0x4a3225), `settlement-${spoke}-banner-pole-${i}`, 6, true, false);
      addBox(ctx, ctx.group, at.x, by + 3.15, at.z, 0.95, 1.35, 0.07,
        mat(SPOKE_PALETTE[spoke]), `settlement-${spoke}-banner-${i}`, false, (i / 5) * Math.PI * 2);
    }
    settlements.push({
      atlasId: settlement.id, label: settlement.label, region: spoke,
      domain: settlement.domain,
      centre: new THREE.Vector3(centre.x, y, centre.z),
      safeZoneId: `safe-${spoke}`, shopId: `shop-${spoke}`,
      hallInteriorId: `${spoke}-hall`,
    });
  }

  // Centre safe-zone ring (Training Yard plaza already dressed).
  groundRing(ctx, 0, 0, 14, 0.45, ctx.safeRingMat,
    'safe-zone-ring-centre', 0.12);

  for (const tower of ATLAS_TOWERS) {
    const spoke = tower.affiliation as SpokeId;
    const centre = atlasToDiorama(tower.position);
    const y = ctx.ground(centre.x, centre.z);
    const colour = SPOKE_PALETTE[spoke];
    addCylinder(ctx, ctx.group, centre.x, y - 0.8, centre.z, 7.4, 8.4, 1.6,
      mat(0x4b5563), `tower-${spoke}-terrace`, 24);
    // Enterable tower in place of the old solid shaft: ground-floor
    // staging room (12-segment ring wall, doorway facing the road)
    // plus a hollow upper shaft — central spiral stair past three
    // furnished annulus landings to a sealed crown hatch (crystal
    // story-gated). Tapered silhouette kept (wall centre r3.25 ->
    // r2.92, roof top y+13.15); treads/floors/walls are instanced.
    const toCentre = Math.atan2(-centre.x, -centre.z);
    const doorDir = { x: Math.sin(toCentre), z: Math.cos(toCentre) };
    const tangent = { x: doorDir.z, z: -doorDir.x };
    const shaftPreset = resolvePbrPreset('tower-stone').materialParams;
    const shaftMat = mat(shaftPreset.color, { roughness: shaftPreset.roughness,
      metalness: shaftPreset.metalness, envMapIntensity: shaftPreset.envMapIntensity });
    // Local frame: angle 0 = door side, +angle toward tangent.
    const polarAt = (angle: number, radius: number, height: number) => ({
      x: centre.x + doorDir.x * Math.cos(angle) * radius
        + tangent.x * Math.sin(angle) * radius,
      y: y + height,
      z: centre.z + doorDir.z * Math.cos(angle) * radius
        + tangent.z * Math.sin(angle) * radius,
    });
    const landingDefs = [
      { level: 1 as const, name: 'Harmonic Landing', floorTop: 3.6, wallR: 3.25 },
      { level: 2 as const, name: 'Watch Landing', floorTop: 6.9, wallR: 3.08 },
      { level: 3 as const, name: 'Crown Landing', floorTop: 10.2, wallR: 2.92 },
    ];
    const wallSpecs: InstancedBoxSpec[] = [];
    const floorSpecs: InstancedBoxSpec[] = [];
    const upperFloors: TowerLanding[] = [];
    for (const def of landingDefs) {
      const innerR = def.wallR - 0.275;
      const wallTop = def.level === 3
        ? TOWER_ASCENT.roofTop : def.floorTop + TOWER_ASCENT.floorHeight;
      // 32 segments: at diagonal spoke bearings a 16-segment box's
      // AABB intrudes ~0.7m past the inner face and eats the
      // annulus walkway; half-width segments hug the ring.
      for (let i = 0; i < 32; i++) {
        const angle = (i / 32) * Math.PI * 2;
        const at = polarAt(angle, def.wallR, (def.floorTop + wallTop) / 2);
        wallSpecs.push({
          ...at, w: (2 * Math.PI * def.wallR) / 32 + 0.08,
          h: wallTop - def.floorTop, d: 0.55, rotY: toCentre + angle,
          collides: true, climbable: false,
        });
      }
      // Annulus floor: stairwell opening r<1.72 stays clear so the
      // spiral (outer edge r1.67) passes with headroom.
      const floorCentreR = (1.72 + innerR) / 2;
      for (let i = 0; i < 36; i++) {
        const angle = (i / 36) * Math.PI * 2;
        const at = polarAt(angle, floorCentreR, def.floorTop - 0.09);
        floorSpecs.push({
          ...at, w: (2 * Math.PI * floorCentreR) / 36 + 0.06,
          h: 0.18, d: innerR - 1.72 + 0.1, rotY: toCentre + angle,
          // Tighter collider: full-depth rotated AABBs intrude over
          // the stairwell and block headroom on the treads below.
          collides: true, climbable: false, cw: 0.42, cd: 0.8, coff: def.level === 3 ? 0.2 : 0.12,
        });
      }
      const label = spoke === 'dark'
        ? `Dark Tower (Darkness-spirit region) ${def.name}`
        : `${tower.label} ${def.name}`;
      const furnitureIds: readonly string[] = [
        `tower-${spoke}-landing-${def.level}-lectern`,
        `tower-${spoke}-landing-${def.level}-bench`,
        `tower-${spoke}-landing-${def.level}-shelf`,
        `tower-${spoke}-landing-${def.level}-lamp`,
        `tower-${spoke}-landing-${def.level}-rug`,
      ];
      const furnish = (
        angle: number, radius: number, lift: number,
        w: number, h: number, d: number,
        material: THREE.Material, name: string, collides = true,
      ) => {
        const at = polarAt(angle, radius, def.floorTop + lift);
        addBox(ctx, ctx.group, at.x, at.y, at.z, w, h, d, material,
          name, collides, toCentre + angle, false, false);
      };
      furnish(Math.PI, innerR - 0.32, 0.575, 0.9, 1.15, 0.45,
        mat(0x4b5563, { emissive: colour, emissiveIntensity: 0.35 }),
        furnitureIds[0]);
      furnish(2.4, innerR - 0.3, 0.25, 1.3, 0.5, 0.45,
        mat(0x5c3f2e), furnitureIds[1]);
      furnish(-2.4, innerR - 0.3, 0.75, 1.0, 1.5, 0.4,
        mat(0x6b4a30), furnitureIds[2]);
      furnish(Math.PI + 0.85, innerR - 0.28, 0.75, 0.32, 1.5, 0.32,
        mat(0xf7ebd2, { emissive: 0xd9a441, emissiveIntensity: 0.75 }),
        furnitureIds[3]);
      furnish(0, floorCentreR, 0.025, 1.1, 0.05, 0.8,
        mat(colour), furnitureIds[4], false);
      // Spawn pulled in from the wall: diagonal ring-wall segment
      // AABBs intrude past the inner face, so innerR-0.55 is not
      // clear of them at every spoke bearing.
      const spawnAt = polarAt(0, Math.min(innerR - 0.55, 1.85), def.floorTop);
      const stationAt = polarAt(Math.PI, innerR - 0.85, def.floorTop);
      upperFloors.push({
        level: def.level,
        id: `${spoke}-tower-landing-${def.level}`,
        label,
        floorTop: def.floorTop,
        innerRadius: innerR,
        spawn: new THREE.Vector3(spawnAt.x, spawnAt.y, spawnAt.z),
        furnitureIds,
        station: {
          id: `${spoke}-tower-landing-${def.level}-station`,
          label: `${label} Lectern`,
          position: new THREE.Vector3(stationAt.x, stationAt.y, stationAt.z),
          interactRadius: 2.4,
          grants: false,
          promptWired: true,
        },
        enterable: true,
      });
    }
    // Roof annulus + sealed crown hatch over the stair core: the
    // crystal above stays story-gated, nothing opens from inside.
    const roofInnerR = landingDefs[2].wallR - 0.275;
    const roofCentreR = (1.0 + roofInnerR) / 2;
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2;
      const at = polarAt(angle, roofCentreR, TOWER_ASCENT.roofTop - 0.09);
      floorSpecs.push({
        ...at, w: (2 * Math.PI * roofCentreR) / 36 + 0.06,
        h: 0.18, d: roofInnerR - 1.0 + 0.1, rotY: toCentre + angle,
        collides: true, climbable: false, cw: 0.42, cd: 0.9, coff: 0.2,
      });
    }
    addInstancedBoxes(ctx, wallSpecs, shaftMat, `tower-${spoke}`, true);
    addInstancedBoxes(ctx, floorSpecs, mat(0x4b5563),
      `tower-${spoke}-landing-floors`);
    const hatch = addCylinder(ctx, ctx.group, centre.x,
      y + TOWER_ASCENT.roofTop - 0.09, centre.z, 1.05, 1.05, 0.18,
      mat(0x1f2937, { emissive: colour, emissiveIntensity: 0.3 }),
      `tower-${spoke}-crown-hatch-sealed`, 20, true, false);
    hatch.castShadow = false;
    const hatchRim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 6, 28),
      mat(colour, { emissive: colour, emissiveIntensity: 0.9 }));
    hatchRim.rotation.x = Math.PI / 2;
    hatchRim.position.set(centre.x, y + TOWER_ASCENT.roofTop - 0.2, centre.z);
    hatchRim.name = `tower-${spoke}-crown-hatch-rim`;
    ctx.group.add(hatchRim);
    // Central spiral stair: 42 treads around a core column, first
    // tread on the tangent side so the doorway path stays clear.
    const core = addCylinder(ctx, ctx.group, centre.x,
      y + TOWER_ASCENT.roofTop / 2, centre.z, 0.55, 0.55,
      TOWER_ASCENT.roofTop, shaftMat, `tower-${spoke}-stair-core`,
      14, false, false);
    core.castShadow = false;
    // Tighter than the cylinder's square AABB (half 0.55, corners
    // at r0.78): those corners snag the walking chord between
    // treads at diagonal spoke bearings.
    ctx.colliders.push({
      minX: centre.x - 0.38, maxX: centre.x + 0.38,
      minY: y, maxY: y + TOWER_ASCENT.roofTop,
      minZ: centre.z - 0.38, maxZ: centre.z + 0.38,
      climbable: false,
    });
    const treadSpecs: InstancedBoxSpec[] = [];
    const treadEdgeSpecs: InstancedBoxSpec[] = [];
    const treadWaypoints: THREE.Vector3[] = [];
    for (let i = 0; i < TOWER_ASCENT.treadCount; i++) {
      const angle = Math.PI / 2
        + (i * Math.PI * 2) / TOWER_ASCENT.treadsPerFloor;
      const top = (i + 1) * TOWER_ASCENT.rise;
      const at = polarAt(angle, 1.12, top - 0.09);
      treadSpecs.push({
        ...at, w: 0.62, h: 0.18, d: 1.1, rotY: toCentre + angle,
        collides: true, climbable: false, cw: 0.5, cd: 0.8,
      });
      const edge = polarAt(angle, 1.62, top + 0.025);
      treadEdgeSpecs.push({
        ...edge, w: 0.62, h: 0.05, d: 0.08, rotY: toCentre + angle,
      });
      const wp = polarAt(angle, 1.12, top);
      treadWaypoints.push(new THREE.Vector3(wp.x, wp.y, wp.z));
    }
    addInstancedBoxes(ctx, treadSpecs, mat(0x57534e),
      `tower-${spoke}-stair-treads`);
    addInstancedBoxes(ctx, treadEdgeSpecs,
      mat(colour, { emissive: colour, emissiveIntensity: 0.85 }),
      `tower-${spoke}-stair-edge`);
    for (let i = 1; i < 12; i++) {
      const angle = toCentre + (i / 12) * Math.PI * 2;
      addBox(ctx, ctx.group,
        centre.x + Math.sin(angle) * 3.32, y + 1.625,
        centre.z + Math.cos(angle) * 3.32,
        1.85, 3.95, 0.55, shaftMat, `tower-${spoke}-wall-${i}`, true, angle, false);
    }
    // Door lintel (collider base y+2.4 clears the 1.7m player),
    // threshold step and an open leaf flat inside beside the gap.
    addBox(ctx, ctx.group,
      centre.x + doorDir.x * 3.32, y + 3.0, centre.z + doorDir.z * 3.32,
      1.5, 1.2, 0.55, shaftMat, `tower-${spoke}-door-lintel`, true, toCentre, false);
    addBox(ctx, ctx.group,
      centre.x + doorDir.x * 3.85, y + 0.03, centre.z + doorDir.z * 3.85,
      1.8, 0.1, 0.9, mat(0x78716c), `tower-${spoke}-threshold`, false, toCentre);
    addBox(ctx, ctx.group,
      centre.x + doorDir.x * 2.95 - tangent.x * 1.15, y + 1.2,
      centre.z + doorDir.z * 2.95 - tangent.z * 1.15,
      1.3, 2.4, 0.08, mat(0x1f2937, { emissive: colour, emissiveIntensity: 0.22 }),
      `tower-${spoke}-door-open`, false, toCentre + Math.PI / 2);
    // Ground floor disc (the level-1 annulus above is its ceiling,
    // stairwell opening over the spiral) and furnished staging:
    // plinth opposite the door (staging station anchor), benches, lamp, rug.
    addCylinder(ctx, ctx.group, centre.x, y - 0.04, centre.z, 3.35, 3.35, 0.12,
      mat(0x57534e), `tower-${spoke}-ground-floor`, 20);
    const towerFurniture: readonly string[] = [
      `tower-${spoke}-staging-plinth`, `tower-${spoke}-bench-west`,
      `tower-${spoke}-bench-east`, `tower-${spoke}-lamp`,
      `tower-${spoke}-rug`,
    ];
    addBox(ctx, ctx.group,
      centre.x - doorDir.x * 2.2, y + 0.55, centre.z - doorDir.z * 2.2,
      1.2, 1.1, 0.7, mat(0x4b5563, { emissive: colour, emissiveIntensity: 0.35 }),
      towerFurniture[0], true, toCentre, false);
    const plinthShard = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0),
      mat(colour, { emissive: colour, emissiveIntensity: 1.1, roughness: 0.25 }));
    plinthShard.position.set(
      centre.x - doorDir.x * 2.2, y + 1.55, centre.z - doorDir.z * 2.2);
    plinthShard.name = `tower-${spoke}-staging-shard`;
    ctx.group.add(plinthShard);
    ctx.animated.push({ obj: plinthShard, kind: 'crystal', phase: tower.bearingDeg, baseY: y + 1.55 });
    for (const side of [-1, 1]) {
      addBox(ctx, ctx.group,
        centre.x + tangent.x * side * 2.35, y + 0.28,
        centre.z + tangent.z * side * 2.35,
        0.55, 0.55, 1.7, mat(0x5c3f2e),
        side < 0 ? towerFurniture[1] : towerFurniture[2], true, toCentre, false);
    }
    addBox(ctx, ctx.group,
      centre.x - doorDir.x * 1.4 + tangent.x * 2.2, y + 0.75,
      centre.z - doorDir.z * 1.4 + tangent.z * 2.2,
      0.35, 1.5, 0.35, mat(0xf7ebd2, { emissive: 0xd9a441, emissiveIntensity: 0.75 }),
      towerFurniture[3], true, toCentre, false);
    addBox(ctx, ctx.group,
      centre.x + doorDir.x * 2.35, y + 0.03, centre.z + doorDir.z * 2.35,
      1.4, 0.05, 1.6, mat(colour), towerFurniture[4], false, toCentre);
    // Battlements + circuit trim rings.
    for (let i = 0; i < 8; i++) {
      const at = {
        x: centre.x + Math.cos((i / 8) * Math.PI * 2) * 2.85,
        z: centre.z + Math.sin((i / 8) * Math.PI * 2) * 2.85,
      };
      addBox(ctx, ctx.group, at.x, y + 13.7, at.z, 0.85, 1.15, 0.6,
        mat(0x4b5563), `tower-${spoke}-battlement-${i}`, false, (i / 8) * Math.PI * 2);
    }
    for (const [ringY, ringR] of [[4.2, 3.6], [8.6, 3.32], [12.4, 3.08]] as const) {
      const trim = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.11, 6, 32),
        mat(colour, { emissive: colour, emissiveIntensity: 0.95 }));
      trim.rotation.x = Math.PI / 2;
      trim.position.set(centre.x, y + ringY, centre.z);
      trim.name = `tower-${spoke}-trim-${ringY}`;
      ctx.group.add(trim);
    }
    // (Doorway is the real gap in the ring wall above, facing the
    // road toward the centre; no painted door decal remains.)
    // Lit window slits spiralling up the tower toward the crystal,
    // hugging the tapered ring-wall outer face at each height.
    for (let w = 0; w < 6; w++) {
      const angle = w * 1.05;
      const slitY = 2.6 + w * 1.8;
      const tierR = slitY < 3.6 ? 3.62
        : slitY < 6.9 ? 3.55 : slitY < 10.2 ? 3.38 : 3.22;
      addBox(ctx, ctx.group,
        centre.x + Math.sin(angle) * tierR, y + 2.6 + w * 1.8,
        centre.z + Math.cos(angle) * tierR,
        0.42, 0.85, 0.12, ctx.windowMat, `tower-${spoke}-window-${w}`,
        false, angle);
      ctx.counts.litWindows += 1;
    }
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.35, 0),
      mat(colour, { ...resolvePbrPreset('tower-crystal').materialParams,
        color: colour, emissive: colour }));
    crystal.position.set(centre.x, y + 15.6, centre.z);
    crystal.name = `tower-${spoke}-crystal`;
    ctx.group.add(crystal);
    ctx.animated.push({ obj: crystal, kind: 'crystal', phase: tower.bearingDeg, baseY: y + 15.6 });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.6, 30, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: colour, transparent: true, opacity: 0.24,
        side: THREE.DoubleSide, depthWrite: false,
      }));
    beam.position.set(centre.x, y + 29, centre.z);
    beam.name = `tower-${spoke}-beam`;
    ctx.group.add(beam);
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.09, 6, 32),
      mat(colour, { emissive: colour, emissiveIntensity: 1.1 }));
    orbit.rotation.x = Math.PI / 2.4;
    orbit.position.set(centre.x, y + 15.6, centre.z);
    orbit.name = `tower-${spoke}-orbit-ring`;
    ctx.group.add(orbit);
    ctx.animated.push({ obj: orbit, kind: 'ring', phase: tower.bearingDeg, baseY: y + 15.6 });
    const gfVec = (along: number, across = 0) => new THREE.Vector3(
      centre.x + doorDir.x * along + tangent.x * across, y,
      centre.z + doorDir.z * along + tangent.z * across);
    towers.push({
      atlasId: tower.id, label: tower.label, region: spoke, domain: tower.domain,
      centre: new THREE.Vector3(centre.x, y, centre.z),
      crystal, beam, chamberInteriorId: `${spoke}-tower-chamber`,
      groundFloor: {
        enterable: true,
        radius: 3.32,
        door: { width: 1.6, height: 2.4 },
        doorPosition: gfVec(3.32),
        entry: gfVec(5.2),
        interiorSpawn: gfVec(1.2),
        exit: gfVec(5.2),
        furnitureIds: towerFurniture,
        stagingStation: {
          id: `${spoke}-tower-staging`,
          label: 'Tower Staging Plinth',
          position: gfVec(-1.85),
          interactRadius: 2.6,
          grants: false,
          promptWired: true,
        },
        upperShaftSealed: false,
      },
      upperFloors,
      ascent: {
        enterable: true,
        treadCount: TOWER_ASCENT.treadCount,
        rise: TOWER_ASCENT.rise,
        treadWaypoints,
        crownHatchSealed: true,
        crystalAccess: false,
      },
    });
  }

  // Shared-design placements for the five spokes (centre stays the
  // incumbent Training Yard dressing): buildings dress settlements,
  // props line them, environment items build full features.
  //
  // Settlement layout: the shared design rings 10 buildings at
  // atlas radius 150 around each settlement, which projects to a
  // 4.9-unit diorama ring — buildings 3 units apart, 4.2 wide,
  // overlapping each other, the plaza and the road. The atlas
  // placements stay authoritative for the shared design; the
  // diorama scene expands each building/prop offset from the
  // settlement centre by 2.8x (ring radius ~13.7, ~8.5 between
  // neighbours, clear of the road and plaza) and turns doors to
  // face the plaza. Environment features keep their projection.
  const SETTLEMENT_LAYOUT_EXPANSION = 2.8;
  for (const placement of WORLD_PLACEMENTS) {
    if (placement.region === 'centre') continue;
    const spoke = placement.region as SpokeId;
    const projected = atlasToDiorama(placement);
    const item = catalogueById(placement.item);
    const settlementCentre = atlasToDiorama(
      ATLAS_SETTLEMENTS.find((entry) => entry.affiliation === spoke)!.position,
    );
    const offset = {
      x: projected.x - settlementCentre.x,
      z: projected.z - settlementCentre.z,
    };
    const offsetDist = Math.hypot(offset.x, offset.z);
    const isSettlementDressing =
      item?.category === 'building' ||
      (item?.category !== 'environment' && offsetDist < 8);
    const expansion = placement.item === 'gate'
      ? 1.9
      : isSettlementDressing ? SETTLEMENT_LAYOUT_EXPANSION : 1;
    const at = {
      x: settlementCentre.x + offset.x * expansion,
      z: settlementCentre.z + offset.z * expansion,
    };
    if (isSettlementDressing && placement.item !== 'gate') {
      // Nothing dressed around the settlement may encroach on the
      // carriageway: buildings keep 5 units from the centreline,
      // props 3.4 (road half-width 1.7 + player + margin).
      const rad = (bearingOf(spoke) * Math.PI) / 180;
      const across = { x: Math.cos(rad), z: Math.sin(rad) };
      const perp = at.x * across.x + at.z * across.z;
      const clearance = item?.category === 'building' ? 5 : 3.4;
      if (Math.abs(perp) < clearance) {
        const sign = perp !== 0 ? Math.sign(perp) : Math.sign(offset.x * across.x + offset.z * across.z) || 1;
        at.x += across.x * (sign * clearance - perp);
        at.z += across.z * (sign * clearance - perp);
      }
    }
    let rotY = ((placement.rotation ?? 0) * Math.PI) / 180;
    if (item?.category === 'building' && offsetDist > 0.1) {
      // Door faces the plaza, not an arbitrary compass point.
      rotY = Math.atan2(-offset.x, -offset.z);
    } else if (placement.item === 'bridge') {
      // Deck runs along local z; align it with the spoke road
      // (placement rotation = bearing would mirror it across).
      rotY = Math.PI - (bearingOf(spoke) * Math.PI) / 180;
    } else if (placement.item === 'gate') {
      // Gate posts straddle the spoke road.
      rotY = -(bearingOf(spoke) * Math.PI) / 180;
    } else if (placement.item === 'notice-board' && offsetDist > 0.1) {
      rotY = Math.atan2(-offset.x, -offset.z);
    }
    if (item?.category === 'building') {
      const built = buildBuilding(ctx, placement.item, at.x, at.z, rotY, spoke, placement.id);
      if (built) enterableBuildings.push(built);
    } else if (item?.category === 'environment') {
      buildEnvironmentFeature(ctx, placement.item, at.x, at.z, spoke, placement.id);
    } else {
      buildProp(ctx, placement.item, at.x, at.z, rotY, spoke, placement.id);
    }
    ctx.counts.sharedPlacementsBuilt += 1;

    if (placement.item === 'shop') {
      // NPC shop: keeper + stall in front of the shop door, on the
      // plaza side, stocking canon items (keeper purchase wired via liveStations.ts).
      const doorDir = { x: Math.sin(rotY), z: Math.cos(rotY) };
      const sideDir = { x: doorDir.z, z: -doorDir.x };
      const keeperAt = { x: at.x + doorDir.x * 3.6, z: at.z + doorDir.z * 3.6 };
      spriteBillboard(ctx, `assets/sprites25d/npc-villager-${spoke}.png`,
        keeperAt.x, keeperAt.z, 2.1, `shopkeeper-${spoke}`);
      const stallAt = {
        x: keeperAt.x + sideDir.x * 2.0,
        z: keeperAt.z + sideDir.z * 2.0,
      };
      const stallY = ctx.ground(stallAt.x, stallAt.z);
      addBox(ctx, ctx.group, stallAt.x, stallY + 0.55, stallAt.z, 2.2, 1.1, 1.1,
        mat(0x8a6a48), `shop-${spoke}-stall`, true, rotY);
      addBox(ctx, ctx.group, stallAt.x, stallY + 1.95, stallAt.z, 2.5, 0.12, 1.5,
        mat(SPOKE_PALETTE[spoke]), `shop-${spoke}-stall-canopy`, false, rotY);
      for (let i = 0; i < 3; i++) {
        addBox(ctx, ctx.group,
          stallAt.x + sideDir.x * (i - 1) * 0.65, stallY + 1.32,
          stallAt.z + sideDir.z * (i - 1) * 0.65,
          0.42, 0.42, 0.42, mat([0xf59e0b, 0x38bdf8, 0x22c55e][i]), `shop-${spoke}-goods-${i}`, false, rotY);
      }
      const order = SPOKE_ORDER.indexOf(spoke);
      shops.push({
        id: `shop-${spoke}`,
        label: `${spoke[0].toUpperCase()}${spoke.slice(1)} Settlement Shop`,
        region: spoke,
        domain: spoke === 'dark' ? null : spoke,
        keeperName: SHOP_KEEPERS[spoke],
        keeperSpriteUri: `assets/sprites25d/npc-villager-${spoke}.png`,
        position: new THREE.Vector3(keeperAt.x, ctx.ground(keeperAt.x, keeperAt.z), keeperAt.z),
        stockItemIds: SHOP_ITEMS.filter((_, i) => i % SPOKE_ORDER.length === order || i < 2)
          .map((itemDef) => itemDef.id),
        purchasesWired: true,
        hours: { ...WORLD_POLISH.shopHours },
        signLabel: `${spoke[0].toUpperCase()}${spoke.slice(1)} Shop`,
      });
    }
  }
  shops.sort((a, b) => SPOKE_ORDER.indexOf(a.region) - SPOKE_ORDER.indexOf(b.region));
  return { settlements, towers, shops, enterableBuildings };
}

const DUNGEON_NAMES: Record<SpokeId, string> = {
  wind: 'Galehowl Cave', water: 'Tideworn Grotto', earth: 'Basalt Deep Cave',
  fire: 'Embervein Dungeon', dark: 'Mistbound Hollow',
};
const CAMP_NAMES: Record<SpokeId, string> = {
  wind: 'Gale Raider Camp', water: 'Tide Raider Camp', earth: 'Stone Raider Camp',
  fire: 'Ember Raider Camp', dark: 'Mist Raider Camp',
};

function guardian(
  ctx: Ctx, id: string, label: string, spoke: SpokeId,
  x: number, z: number, tier: number, telegraph: string,
): GuardianMarker {
  spriteBillboard(ctx, `assets/sprites25d/enemy-${spoke}.png`, x, z, 2.3, id);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 6, 24),
    mat(0xef4444, { emissive: 0xb91c1c, emissiveIntensity: 0.8, transparent: true, opacity: 0.8 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, ctx.ground(x, z) + 0.14, z);
  ring.name = `${id}-telegraph-ring`;
  ctx.group.add(ring);
  const order = SPOKE_ORDER.indexOf(spoke);
  return {
    id, label, region: spoke, domain: spoke === 'dark' ? null : spoke,
    position: new THREE.Vector3(x, ctx.ground(x, z), z),
    hp: 70 + order * 35 + tier * 25,
    attackPower: 8 + order * 3 + tier * 2,
    telegraph, spawns: false,
  };
}

function lootChest(
  ctx: Ctx, id: string, label: string, x: number, z: number, itemIds: readonly string[],
): LootCache {
  const y = ctx.ground(x, z);
  addBox(ctx, ctx.group, x, y + 0.42, z, 1.25, 0.85, 0.9, mat(0x6b4a30), id, true, 0.3);
  addBox(ctx, ctx.group, x, y + 0.95, z, 1.35, 0.28, 0.98, mat(0x8a6a48), `${id}-lid`, false, 0.3);
  addBox(ctx, ctx.group, x, y + 0.72, z + 0.48, 0.3, 0.4, 0.1,
    mat(0xfacc15, { emissive: 0xa16207, emissiveIntensity: 0.8 }), `${id}-lock`, false, 0.3);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 6, 24),
    mat(0xfacc15, { emissive: 0xa16207, emissiveIntensity: 0.9, transparent: true, opacity: 0.85 }));
  glow.rotation.x = Math.PI / 2;
  glow.position.set(x, y + 0.12, z);
  glow.name = `${id}-glow-ring`;
  ctx.group.add(glow);
  return { id, label, itemIds, position: new THREE.Vector3(x, y, z), grants: true };
}

function buildDungeons(ctx: Ctx): DungeonHandle[] {
  const dungeons: DungeonHandle[] = [];
  for (const spoke of SPOKE_ORDER) {
    const entrance = dungeonEntranceAt(spoke);
    const bearing = bearingOf(spoke) + 18;
    const chamber = dioramaDungeonChamber(spoke);
    const ey = ctx.ground(entrance.x, entrance.z);
    const cy = ctx.ground(chamber.x, chamber.z);
    const colour = SPOKE_PALETTE[spoke];
    const rock = mat(spoke === 'dark' ? 0x3f3a4d : spoke === 'fire' ? 0x4a3830 : 0x57534e);
    const rad = (bearing * Math.PI) / 180;
    const fx = Math.sin(rad);
    const fz = -Math.cos(rad);
    const px = Math.cos(rad);
    const pz = Math.sin(rad);

    // Cave mouth: rock cheeks + lintel + dark opening + torches.
    for (const side of [-1, 1]) {
      addBox(ctx, ctx.group, entrance.x + px * side * 3.1, ey + 2.7, entrance.z + pz * side * 3.1,
        3.6, 5.8, 3.4, rock, `dungeon-${spoke}-mouth-rock-${side}`, true, rad);
      lampPost(ctx, entrance.x + px * side * 2.2 - fx * 1.6,
        entrance.z + pz * side * 2.2 - fz * 1.6, 0xff9a3d, `dungeon-${spoke}-torch-${side}`);
    }
    addBox(ctx, ctx.group, entrance.x, ey + 5.9, entrance.z, 9.4, 2.0, 3.8,
      rock, `dungeon-${spoke}-mouth-lintel`, false, rad);
    addBox(ctx, ctx.group, entrance.x + fx * 0.6, ey + 2.2, entrance.z + fz * 0.6,
      3.8, 4.5, 0.4, mat(0x070a12), `dungeon-${spoke}-mouth-dark`, false, rad);
    // Crystal marker over the mouth, region-coloured.
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0),
      mat(colour, { emissive: colour, emissiveIntensity: 1.25 }));
    marker.position.set(entrance.x, ey + 7.6, entrance.z);
    marker.name = `dungeon-${spoke}-marker`;
    ctx.group.add(marker);
    ctx.animated.push({ obj: marker, kind: 'crystal', phase: bearing, baseY: ey + 7.6 });

    // Enterable chamber behind the mouth: rock walls with a doorway
    // gap facing back toward the entrance, stalactites, floor slab.
    const W = 17;
    const D = 13;
    const H = 5.2;
    addBox(ctx, ctx.group, chamber.x, cy - 0.12, chamber.z, W + 1.4, 0.24, D + 1.4,
      mat(0x44403c), `dungeon-${spoke}-floor`, false, rad);
    const wallAt = (along: number, across: number, w: number, d: number, name: string) => {
      addBox(ctx, ctx.group,
        chamber.x + fx * along + px * across, cy + H / 2,
        chamber.z + fz * along + pz * across,
        w, H, d, rock, name, true, rad);
    };
    wallAt(D / 2, 0, W, 0.7, `dungeon-${spoke}-wall-back`);
    wallAt(0, -W / 2, 0.7, D, `dungeon-${spoke}-wall-west`);
    wallAt(0, W / 2, 0.7, D, `dungeon-${spoke}-wall-east`);
    const segment = (W - 3) / 2;
    wallAt(-D / 2, -(1.5 + segment / 2), segment, 0.7, `dungeon-${spoke}-wall-front-west`);
    wallAt(-D / 2, 1.5 + segment / 2, segment, 0.7, `dungeon-${spoke}-wall-front-east`);
    for (let i = 0; i < 8; i++) {
      const along = -D / 2 + 1.6 + (i % 4) * 3.1;
      const across = -W / 2 + 2.4 + Math.floor(i / 4) * (W - 4.8);
      const stalactite = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.1, 6), rock);
      stalactite.rotation.x = Math.PI;
      stalactite.position.set(
        chamber.x + fx * along + px * across, cy + H + 0.7,
        chamber.z + fz * along + pz * across,
      );
      stalactite.name = `dungeon-${spoke}-stalactite-${i}`;
      ctx.group.add(stalactite);
      addCylinder(ctx, ctx.group,
        chamber.x + fx * along + px * (across * 0.82), cy + 0.65,
        chamber.z + fz * along + pz * (across * 0.82),
        0.06, 0.4, 1.3, rock, `dungeon-${spoke}-stalagmite-${i}`, 6);
    }
    // Braziers dressing the chamber.
    for (const side of [-1, 1]) {
      const bx = chamber.x + px * side * (W / 2 - 1.7);
      const bz = chamber.z + pz * side * (W / 2 - 1.7);
      addCylinder(ctx, ctx.group, bx, cy + 0.55, bz, 0.55, 0.38, 1.1, mat(0x44403c), `dungeon-${spoke}-brazier-${side}`, 9, true);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.05, 8),
        mat(colour, { emissive: colour, emissiveIntensity: 1.5, transparent: true, opacity: 0.92 }));
      flame.position.set(bx, cy + 1.6, bz);
      flame.name = `dungeon-${spoke}-brazier-flame-${side}`;
      ctx.group.add(flame);
      ctx.animated.push({ obj: flame, kind: 'bob', phase: side * 2 + bearing, baseY: cy + 1.6 });
    }

    // Puzzle: three crystal switches; press in banner order.
    const switchIds = ['a', 'b', 'c'].map((suffix) => `dungeon-${spoke}-switch-${suffix}`);
    const switchPositions = switchIds.map((id, i) => {
      const across = (i - 1) * 4.6;
      const sx = chamber.x + fx * (D / 2 - 1.5) + px * across;
      const sz = chamber.z + fz * (D / 2 - 1.5) + pz * across;
      addCylinder(ctx, ctx.group, sx, cy + 0.6, sz, 0.5, 0.68, 1.2, mat(0x334155), `${id}-pedestal`, 8, true);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0),
        mat([0x4ade80, 0x38bdf8, 0xfacc15][i],
          { emissive: [0x16a34a, 0x0284c7, 0xa16207][i], emissiveIntensity: 1.15 }));
      crystal.position.set(sx, cy + 1.75, sz);
      crystal.name = id;
      ctx.group.add(crystal);
      ctx.animated.push({ obj: crystal, kind: 'crystal', phase: i * 2.1 + bearing, baseY: cy + 1.75 });
      // Pressure plate in front of each switch.
      addCylinder(ctx, ctx.group, sx - fx * 1.7, cy + 0.09, sz - fz * 1.7, 0.78, 0.78, 0.18,
        mat(0x64748b, { emissive: colour, emissiveIntensity: 0.35 }), `${id}-plate`, 14);
      return new THREE.Vector3(sx, cy, sz);
    });
    const solutionOrder = [1, 0, 2].map((i) => switchIds[i]);
    const puzzle: DungeonPuzzle = {
      id: `dungeon-${spoke}-puzzle`,
      label: `${DUNGEON_NAMES[spoke]} Crystal Order`,
      hint: 'Press the crystals in banner order: blue, green, gold. A wrong press resets the sequence.',
      solution: solutionOrder,
      switchPositions,
    };

    const order = SPOKE_ORDER.indexOf(spoke);
    const loot = [
      lootChest(ctx, `dungeon-${spoke}-loot-main`, `${DUNGEON_NAMES[spoke]} Hoard`,
        chamber.x + fx * (D / 2 - 3.4), chamber.z + fz * (D / 2 - 3.4),
        [SHOP_ITEMS[(order * 2) % SHOP_ITEMS.length].id, SHOP_ITEMS[(order * 2 + 3) % SHOP_ITEMS.length].id]),
      lootChest(ctx, `dungeon-${spoke}-loot-side`, `${DUNGEON_NAMES[spoke]} Cache`,
        chamber.x - px * (W / 2 - 2.1), chamber.z - pz * (W / 2 - 2.1),
        [SHOP_ITEMS[(order + 5) % SHOP_ITEMS.length].id]),
    ];
    const guardians = [0, 1, 2].map((tier) => {
      const across = (tier - 1) * 4.8;
      const along = tier === 1 ? 2.4 : -1.2;
      return guardian(ctx, `dungeon-${spoke}-guardian-${tier}`,
        `${DUNGEON_NAMES[spoke]} Guardian ${tier + 1}`, spoke,
        chamber.x + fx * along + px * across,
        chamber.z + fz * along + pz * across,
        tier,
        tier === 2
          ? 'Elite guardian: alternating slam ring and charge — dash through the gap.'
          : 'Winds up a slam; the red ring marks the danger zone.');
    });

    dungeons.push({
      entranceTorches: [-1, 1].map((side) => new THREE.Vector3(
        entrance.x + px * side * 2.2 - fx * 1.6, ey,
        entrance.z + pz * side * 2.2 - fz * 1.6)),
      id: `dungeon-${spoke}`, label: DUNGEON_NAMES[spoke], region: spoke,
      domain: spoke === 'dark' ? null : spoke,
      entrance: new THREE.Vector3(entrance.x, ey, entrance.z),
      chamberCentre: new THREE.Vector3(chamber.x, cy, chamber.z),
      spawn: new THREE.Vector3(chamber.x - fx * (D / 2 - 1.6), cy, chamber.z - fz * (D / 2 - 1.6)),
      exit: new THREE.Vector3(entrance.x - fx * 3.2, ey, entrance.z - fz * 3.2),
      loot, guardians, puzzle, enterable: true,
    });
  }
  return dungeons;
}

function buildCamps(ctx: Ctx): CampHandle[] {
  const camps: CampHandle[] = [];
  for (const spoke of SPOKE_ORDER) {
    const centre = campCentreAt(spoke);
    const y = ctx.ground(centre.x, centre.z);
    const colour = SPOKE_PALETTE[spoke];
    // Scorched ground disc + palisade ring with a gate gap.
    groundDisc(ctx, centre.x, centre.z, 8.6, mat(0x4a3b30), `camp-${spoke}-ground`, 0.07);
    for (let i = 0; i < 22; i++) {
      const angle = (i / 22) * Math.PI * 2;
      if (Math.abs(((angle - Math.PI * 0.75) % (Math.PI * 2))) < 0.24) continue; // gate gap
      const sx = centre.x + Math.cos(angle) * 8.2;
      const sz = centre.z + Math.sin(angle) * 8.2;
      const stake = new THREE.Mesh(new THREE.ConeGeometry(0.3, 2.7, 6), mat(0x5c3f2e));
      stake.position.set(sx, ctx.ground(sx, sz) + 1.15, sz);
      stake.rotation.z = Math.cos(angle) * 0.14;
      stake.rotation.x = -Math.sin(angle) * 0.14;
      stake.name = `camp-${spoke}-palisade-${i}`;
      stake.castShadow = true;
      ctx.group.add(stake);
      // The ring actually keeps people out; the gate gap is the way in.
      const stakeY = ctx.ground(sx, sz);
      ctx.colliders.push({
        minX: sx - 0.34, maxX: sx + 0.34,
        minY: stakeY, maxY: stakeY + 2.5,
        minZ: sz - 0.34, maxZ: sz + 0.34,
        climbable: false,
      });
    }
    // Tents, watchtower, campfire, banners, crates.
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + 0.6;
      const tx = centre.x + Math.cos(angle) * 5.1;
      const tz = centre.z + Math.sin(angle) * 5.1;
      const ty = ctx.ground(tx, tz);
      const tent = new THREE.Mesh(new THREE.ConeGeometry(2.15, 2.7, 4),
        mat(spoke === 'dark' ? 0x3b3350 : 0x7a6248));
      tent.position.set(tx, ty + 1.35, tz);
      tent.rotation.y = angle + Math.PI / 4;
      tent.name = `camp-${spoke}-tent-${i}`;
      tent.castShadow = true;
      ctx.group.add(tent);
      ctx.colliders.push({
        minX: tx - 1.5, maxX: tx + 1.5, minY: ty, maxY: ty + 2.7,
        minZ: tz - 1.5, maxZ: tz + 1.5,
      });
    }
    const towerAt = { x: centre.x - 5.6, z: centre.z - 4.6 };
    const twy = ctx.ground(towerAt.x, towerAt.z);
    for (const [ox, oz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]] as const) {
      addCylinder(ctx, ctx.group, towerAt.x + ox, twy + 2.1, towerAt.z + oz,
        0.14, 0.17, 4.2, mat(0x5c3f2e), `camp-${spoke}-watchtower-leg`, 6);
    }
    addBox(ctx, ctx.group, towerAt.x, twy + 4.35, towerAt.z, 2.7, 0.28, 2.7,
      mat(0x8a6a48), `camp-${spoke}-watchtower-deck`, true);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.3, 4), mat(0x6e3b4a));
    canopy.position.set(towerAt.x, twy + 5.9, towerAt.z);
    canopy.rotation.y = Math.PI / 4;
    canopy.name = `camp-${spoke}-watchtower-canopy`;
    ctx.group.add(canopy);
    buildProp(ctx, 'campfire', centre.x, centre.z, 0, spoke, `camp-${spoke}-campfire`);
    for (const side of [-1, 1]) {
      addCylinder(ctx, ctx.group, centre.x + side * 2.6, y + 1.8, centre.z + 3.4,
        0.07, 0.09, 3.6, mat(0x4a3225), `camp-${spoke}-banner-pole-${side}`, 6);
      addBox(ctx, ctx.group, centre.x + side * 2.6, y + 2.9, centre.z + 3.4,
        0.9, 1.3, 0.07, mat(colour), `camp-${spoke}-banner-${side}`);
    }
    addBox(ctx, ctx.group, centre.x + 3.4, y + 0.6, centre.z - 3.2, 1.3, 1.2, 1.3,
      mat(0xa87c50), `camp-${spoke}-crate`, true, 0.4);
    addCylinder(ctx, ctx.group, centre.x + 4.6, y + 0.65, centre.z - 2.2, 0.5, 0.57, 1.3,
      mat(0x7c5a36), `camp-${spoke}-barrel`, 10, true);

    const order = SPOKE_ORDER.indexOf(spoke);
    const guards = [0, 1, 2].map((tier) => guardian(
      ctx, `camp-${spoke}-guard-${tier}`, `${CAMP_NAMES[spoke]} Guard ${tier + 1}`, spoke,
      centre.x + (tier - 1) * 3.6, centre.z + (tier === 1 ? -3.4 : 2.6), tier,
      'Patrol guard: raises its weapon before a lunging strike — sidestep.',
    ));
    camps.push({
      fire: new THREE.Vector3(centre.x, y, centre.z),
      id: `camp-${spoke}`, label: CAMP_NAMES[spoke], region: spoke,
      domain: spoke === 'dark' ? null : spoke,
      centre: new THREE.Vector3(centre.x, y, centre.z),
      radius: 8.6, guards,
      loot: [lootChest(ctx, `camp-${spoke}-loot`, `${CAMP_NAMES[spoke]} Spoils`,
        centre.x - 3.2, centre.z + 3.6,
        [SHOP_ITEMS[(order * 3 + 1) % SHOP_ITEMS.length].id])],
    });
  }
  return camps;
}

function buildRegionDressingScene(ctx: Ctx): GuardianMarker[] {
  const markers: GuardianMarker[] = [];
  for (const dressing of REGION_DRESSING) {
    for (const placement of dressing.placements) {
      const at = atlasToDiorama(placement.position);
      spriteBillboard(ctx, placement.spriteUri, at.x, at.z,
        3.4 * placement.scale, placement.id);
      ctx.counts.dressingPlacementsBuilt += 1;
    }
    dressing.enemies.forEach((enemy, tier) => {
      const at = atlasToDiorama(enemy.position);
      markers.push(guardian(ctx, enemy.id, enemy.label, dressing.region,
        at.x, at.z, tier, enemy.telegraph));
    });
    // Villager at each settlement plaza (friendly dressing).
    const settlement = atlasToDiorama(dressing.settlement);
    const rad = (bearingOf(dressing.region) * Math.PI) / 180;
    spriteBillboard(ctx, dressing.villagerSpriteUri,
      settlement.x + Math.cos(rad) * 4.6 - Math.sin(rad) * 2.0,
      settlement.z + Math.sin(rad) * 4.6 + Math.cos(rad) * 2.0,
      2.0, `villager-${dressing.region}`);
  }
  return markers;
}


// --- Poisson-disk detail scatter ---------------------------------------
// Micro-detail (grass tufts, flowers, pebbles, reeds, embers, mist
// motes) by jittered-grid candidates + spatial-hash rejection: no two
// pieces closer than DETAIL_MIN_SPACING (blue noise, no clumps).
// Density/kind follow moisture/region/shore; reeds hug the lake bank,
// embers only near the Fire caldera, mist motes only in Dark (region,
// domain null). Presentation only: no colliders, clear of roads, safe
// zones, anchors, bodies and solid collider boxes. Mirrors 3d
// blueprint-world.js detailScatter at diorama scale.
export const DETAIL_MIN_SPACING = 4.6;
export type DetailKind = 'grass-tuft' | 'flower' | 'pebble' | 'reed'
  | 'ember' | 'mist-mote';
export interface DetailPiece {
  id: string; kind: DetailKind; region: string;
  domain: AtlasDomainId | null;
  x: number; z: number; y: number; scale: number; rotation: number;
  color: number;
}
const DETAIL_COLORS: Record<DetailKind, number> = {
  'grass-tuft': 0x5d8a4a, flower: 0xe8a8c8, pebble: 0x8a867c,
  reed: 0x4a7d5e, ember: 0xff8a3d, 'mist-mote': 0xc4b5fd,
};
/** Instance queued building-kit trim by role + 75 m chunk, registered
 *  as distance-cullable detail (same budget language as scatter). */
function flushBuildingKit(ctx: Ctx): void {
  const roleMaterial = (role: KitRole, accent: number): THREE.Material => {
    switch (role) {
      case 'glass': return ctx.windowMat;
      case 'accent': return mat(accent, {
        emissive: accent, emissiveIntensity: 0.35, ...materialParams('cloth-worn'),
      });
      case 'stone': return mat(0x78716c, materialParams('stone'));
      case 'metal': return mat(0x5b666b, materialParams('metal-worn'));
      case 'prop': return mat(0x8a6a48, materialParams('wood'));
      default: return mat(0x4a3225, materialParams('wood-dark'));
    }
  };
  const groups = new Map<string, typeof ctx.kitPieces>();
  for (const piece of ctx.kitPieces) {
    const chunk = `${Math.floor((piece.spec.x + 150) / 75)},${Math.floor((piece.spec.z + 150) / 75)}`;
    const key = `${chunk}|${piece.role}|${piece.role === 'accent' ? piece.accent : 0}`;
    const group = groups.get(key) ?? [];
    group.push(piece);
    groups.set(key, group);
  }
  let index = 0;
  for (const pieces of groups.values()) {
    const mesh = addInstancedBoxes(
      ctx, pieces.map((piece) => piece.spec),
      roleMaterial(pieces[0].role, pieces[0].accent),
      `building-kit-${pieces[0].role}-${index++}`,
    );
    const cx = pieces.reduce((n, piece) => n + piece.spec.x, 0) / pieces.length;
    const cz = pieces.reduce((n, piece) => n + piece.spec.z, 0) / pieces.length;
    cullable(ctx, mesh, cx, cz, 'detail', 38);
  }
  ctx.kitPieces = [];
}

export function buildDetailScatterPlan(
  ground: GroundFn,
  avoidBoxes: readonly PlatformBox[] = [],
): DetailPiece[] {
  const rand = seeded(0x5eed);
  const cell = DETAIL_MIN_SPACING;
  const hash = new Map<string, DetailPiece[]>();
  const key = (cx: number, cz: number) => `${cx},${cz}`;
  const pieces: DetailPiece[] = [];
  const anchors: { x: number; z: number; clear: number }[] = [
    ...ATLAS_SETTLEMENTS.filter((entry) => !entry.isCentre)
      .map((entry) => ({ ...atlasToDiorama(entry.position), clear: 19 })),
    ...ATLAS_TOWERS.map((entry) => ({ ...atlasToDiorama(entry.position), clear: 12 })),
    ...SPOKE_ORDER.flatMap((spoke) => [
      { ...dioramaHallOrigin(spoke), clear: 11 },
      { ...dioramaTowerChamberOrigin(spoke), clear: 10 },
      { ...dioramaDungeonEntrance(spoke), clear: 12 },
      { ...dioramaCampCentre(spoke), clear: 13 },
    ]),
  ];
  const attempt = (x: number, z: number, forced: DetailKind | null): void => {
    const r = Math.hypot(x, z);
    if (r < 16 || r > DIORAMA_DISC_RADIUS - 5) return;
    const region = dioramaRegionAt(x, z) ?? 'centre';
    const moisture = moistureAt(x, z);
    if (!forced) {
      const density = region === 'fire' ? 0.34 : region === 'dark' ? 0.42
        : 0.45 + moisture * 0.5;
      if (rand() > density) return;
    }
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const q of hash.get(key(cx + i, cz + j)) ?? []) {
        if (Math.hypot(q.x - x, q.z - z) < DETAIL_MIN_SPACING) return;
      }
    }
    if (anchors.some((a) => Math.hypot(x - a.x, z - a.z) < a.clear)) return;
    if (SAFE_ZONES.some((zone) =>
      Math.hypot(x - zone.centre.x, z - zone.centre.z) < zone.radius + 1)) return;
    let waterBank = Infinity, lavaBank = Infinity;
    for (const body of TERRAIN_BODIES) {
      const bank = Math.hypot(x - body.x, z - body.z) - body.radius;
      if (bank < 0.4) return;
      if (body.kind === 'lava') lavaBank = Math.min(lavaBank, bank);
      else waterBank = Math.min(waterBank, bank);
    }
    for (const spoke of SPOKE_ORDER) {
      const axes = dioramaSpokeAxes(spoke);
      const alongDist = x * axes.along.x + z * axes.along.z;
      if (alongDist < 10 || alongDist > 150) continue;
      if (Math.abs(x * axes.across.x + z * axes.across.z) < 3.2) return;
    }
    if (avoidBoxes.some((box) => x > box.minX - 0.6 && x < box.maxX + 0.6
      && z > box.minZ - 0.6 && z < box.maxZ + 0.6)) return;
    const grade = Math.hypot(ground(x + 1, z) - ground(x - 1, z),
      ground(x, z + 1) - ground(x, z - 1)) / 2;
    const maxGrade = forced === 'ember' ? 1.1 : forced === 'reed' ? 0.8 : 0.55;
    if (grade > maxGrade) return;
    const roll = rand();
    let kind: DetailKind = forced ?? 'grass-tuft';
    if (!forced) {
      if (waterBank < 4 && roll < 0.75) kind = 'reed';
      else if (region === 'fire' && lavaBank < 9 && roll < 0.8) kind = 'ember';
      else if (region === 'dark' && roll < 0.45) kind = 'mist-mote';
      else if (region === 'fire' || grade > 0.3 || roll > 0.82) kind = 'pebble';
      else if (moisture > 0.52 && roll < 0.3) kind = 'flower';
    }
    const piece: DetailPiece = {
      id: `detail-${pieces.length}`, kind, region,
      domain: region === 'dark' || region === 'centre'
        ? null : region as AtlasDomainId,
      x, z, y: ground(x, z),
      scale: Math.round((0.7 + rand() * 0.8) * 100) / 100,
      rotation: Math.round(rand() * 360), color: DETAIL_COLORS[kind],
    };
    pieces.push(piece);
    const k = key(cx, cz);
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k)!.push(piece);
  };
  const grid = 6;
  for (let gz = -DIORAMA_DISC_RADIUS; gz < DIORAMA_DISC_RADIUS; gz += grid) {
    for (let gx = -DIORAMA_DISC_RADIUS; gx < DIORAMA_DISC_RADIUS; gx += grid) {
      attempt(Math.round((gx + rand() * grid) * 10) / 10,
        Math.round((gz + rand() * grid) * 10) / 10, null);
    }
  }
  // Shoreline rings: grid candidates rarely land in the bank band.
  for (const body of TERRAIN_BODIES) {
    const kind: DetailKind = body.kind === 'lava' ? 'ember' : 'reed';
    const steps = Math.max(10, Math.floor((Math.PI * 2 * body.radius) / 5.5));
    for (let i = 0; i < steps; i++) {
      if (rand() < 0.3) continue;
      const a = (i / steps) * Math.PI * 2 + rand() * 0.2;
      const grow = 1.03 + rand() * 0.1;
      attempt(Math.round((body.x + Math.cos(a) * body.radius * grow) * 10) / 10,
        Math.round((body.z + Math.sin(a) * body.radius * grow) * 10) / 10, kind);
    }
  }
  return pieces;
}

function buildDetailScatter(ctx: Ctx): void {
  const pieces = buildDetailScatterPlan(ctx.ground, ctx.colliders);
  ctx.counts.detailScatter = pieces.length;
  const buckets = {
    cone: {
      geo: sharedGeometry('detail-cone', () => new THREE.ConeGeometry(1, 1, 5)),
      material: mat(0xffffff),
      kinds: { 'grass-tuft': [0.34, 0.95, 0.34, 0.42], reed: [0.2, 1.6, 0.2, 0.75] },
    },
    sphere: {
      geo: sharedGeometry('detail-sphere', () => new THREE.SphereGeometry(1, 8, 6)),
      material: mat(0xffffff),
      kinds: { pebble: [0.48, 0.26, 0.38, 0.1], flower: [0.3, 0.3, 0.3, 0.42] },
    },
    glow: {
      geo: sharedGeometry('detail-sphere', () => new THREE.SphereGeometry(1, 8, 6)),
      material: ctx.detailGlowMat,
      kinds: { ember: [0.26, 0.26, 0.26, 0.34], 'mist-mote': [0.36, 0.36, 0.36, 1.15] },
    },
  } as const;
  const groups = new Map<string, { bucket: keyof typeof buckets; pieces: DetailPiece[] }>();
  for (const piece of pieces) {
    const bucket = piece.kind in buckets.cone.kinds ? 'cone'
      : piece.kind in buckets.sphere.kinds ? 'sphere' : 'glow';
    const k = `${Math.floor((piece.x + 150) / 75)},${Math.floor((piece.z + 150) / 75)}|${bucket}`;
    if (!groups.has(k)) groups.set(k, { bucket, pieces: [] });
    groups.get(k)!.pieces.push(piece);
  }
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  let chunk = 0;
  for (const { bucket, pieces: chunkPieces } of groups.values()) {
    const spec = buckets[bucket];
    const mesh = new THREE.InstancedMesh(spec.geo, spec.material, chunkPieces.length);
    mesh.name = `detail-scatter-${bucket}-${chunk++}`;
    chunkPieces.forEach((piece, i) => {
      const [sx, sy, sz, lift] = (spec.kinds as Record<string, readonly number[]>)[piece.kind];
      dummy.position.set(piece.x, piece.y + lift * piece.scale, piece.z);
      dummy.rotation.set(0, (piece.rotation * Math.PI) / 180, 0);
      dummy.scale.set(sx * piece.scale, sy * piece.scale, sz * piece.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, colour.setHex(piece.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.matrixAutoUpdate = false;
    ctx.group.add(mesh);
    const cx = chunkPieces.reduce((n, q) => n + q.x, 0) / chunkPieces.length;
    const cz = chunkPieces.reduce((n, q) => n + q.z, 0) / chunkPieces.length;
    cullable(ctx, mesh, cx, cz, 'scatter', 38);
  }
}

export function buildBlueprintWorld(options: {
  groundHeightAt: GroundFn;
  loadSprite?: SpriteLoader;
}): BlueprintWorldHandle {
  const ctx: Ctx = {
    group: new THREE.Group(),
    colliders: [],
    ground: options.groundHeightAt,
    loadSprite: options.loadSprite ?? (() => null),
    animated: [],
    shaderMats: [],
    counts: {
      sharedPlacementsBuilt: 0, dressingPlacementsBuilt: 0,
      environmentFeatures: 0, forestTrees: 0,
      cullables: 0, detailScatter: 0, litWindows: 0, entranceTorches: 0,
    },
    windowMat: new THREE.MeshStandardMaterial(
      resolvePbrPreset('lit-window').materialParams),
    safeRingMat: new THREE.MeshStandardMaterial({
      ...resolvePbrPreset('safe-ring').materialParams,
      transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
    foamMat: new THREE.MeshStandardMaterial({
      ...resolvePbrPreset('shore-foam').materialParams,
      transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
    detailGlowMat: new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.85 }),
    lampMats: new Set(),
    cullables: [],
    kitPieces: [],
  };
  ctx.group.name = 'blueprint-a-world';
  buildLandscape(ctx);
  const roads = buildRoads(ctx);
  const { settlements, towers, shops, enterableBuildings } = buildSettlementsAndTowers(ctx);
  const dungeons = buildDungeons(ctx);
  const camps = buildCamps(ctx);
  const enemyMarkers = buildRegionDressingScene(ctx);
  flushBuildingKit(ctx);
  buildDetailScatter(ctx);
  ctx.counts.cullables = ctx.cullables.length;
  ctx.counts.entranceTorches = dungeons.reduce(
    (n, d) => n + d.entranceTorches.length, 0);

  return {
    group: ctx.group,
    colliders: ctx.colliders,
    settlements, towers, roads, dungeons, camps, shops, enterableBuildings,
    safeZones: SAFE_ZONES,
    enemyMarkers,
    counts: ctx.counts,
    regionAt: dioramaRegionAt,
    safeZoneAt,
    campAt: (x, z) => camps.find(
      (camp) => Math.hypot(x - camp.centre.x, z - camp.centre.z) <= camp.radius,
    ) ?? null,
    update: (elapsed: number, env: BlueprintUpdateEnv = {}) => {
      // Polish layer: shared glow answers darkness/weather/disaster;
      // scatter/detail cull by player distance with hysteresis.
      const darkness = Number.isFinite(env.darkness)
        ? Math.max(0, Math.min(1, env.darkness as number)) : 0.35;
      const reduced = env.reducedMotion === true;
      ctx.windowMat.emissiveIntensity = 0.25 + darkness * 1.5;
      ctx.safeRingMat.emissiveIntensity = 0.35 + darkness * 0.8
        + (env.disasterKind && !reduced ? Math.sin(elapsed * 4) * 0.25 : 0);
      ctx.detailGlowMat.opacity = reduced ? 0.85
        : 0.72 + Math.sin(elapsed * 2.6) * 0.16;
      ctx.foamMat.opacity = reduced ? 0.5
        : 0.42 + Math.sin(elapsed * (env.weather === 'storm' ? 2.6 : 1.1)) * 0.14;
      for (const lampMat of ctx.lampMats) {
        lampMat.emissiveIntensity = 0.7 + darkness * 1.1
          + (reduced ? 0 : Math.sin(elapsed * 7.3) * 0.08);
      }
      const player = env.player;
      if (player && Number.isFinite(player.x) && Number.isFinite(player.z)) {
        const scale = (WORLD_POLISH.qualityScale as Record<string, number>)[
          env.quality ?? 'balanced'] ?? WORLD_POLISH.qualityScale.balanced;
        // detailDistance (graphics profile) wins over the legacy quality
        // scale — Sharp/Cinematic previously fell back to the Balanced
        // scale here, so their longer detail radius never drew anything.
        const cull = cullDistancesForDetailDistance(env.detailDistance);
        for (const entry of ctx.cullables) {
          const limit = (cull ? cull[entry.tier] : WORLD_POLISH.cullDistance[entry.tier] * scale)
            + (entry.radius ?? 0); // chunk radius: near pieces never pop
          const d = Math.hypot(player.x - entry.x, player.z - entry.z);
          const visible = entry.visible
            ? d <= limit * (1 + WORLD_POLISH.cullHysteresis)
            : d <= limit * (1 - WORLD_POLISH.cullHysteresis);
          if (visible !== entry.visible) {
            entry.visible = visible;
            entry.obj.visible = visible;
          }
        }
      }
      for (const material of ctx.shaderMats) {
        if (material.uniforms.uTime) material.uniforms.uTime.value = elapsed;
      }
      for (const entry of ctx.animated) {
        if (entry.kind === 'crystal') {
          entry.obj.rotation.y = elapsed * 0.9 + entry.phase;
          entry.obj.position.y = entry.baseY + Math.sin(elapsed * 1.7 + entry.phase) * 0.22;
        } else if (entry.kind === 'ring') {
          entry.obj.rotation.z = elapsed * 0.55 + entry.phase;
        } else if (entry.kind === 'blades') {
          entry.obj.rotation.z = elapsed * 0.85;
        } else {
          entry.obj.position.y = entry.baseY + Math.sin(elapsed * 2.3 + entry.phase) * 0.14;
          const s = 1 + Math.sin(elapsed * 3.1 + entry.phase) * 0.07;
          entry.obj.scale.set(s, 1, s);
        }
      }
    },
  };
}

/** Structural self-check over a built handle; empty means it holds. */
export function validateBlueprintWorld(world: BlueprintWorldHandle): string[] {
  const problems: string[] = [];
  const expectFive = (label: string, rows: readonly { region: SpokeId }[]) => {
    if (rows.length !== 5) problems.push(`${label}: expected 5, got ${rows.length}`);
    if (rows.map((r) => r.region).join(',') !== SPOKE_ORDER.join(',')) {
      problems.push(`${label}: region order is not ${SPOKE_ORDER.join(',')}`);
    }
  };
  expectFive('settlements', world.settlements);
  expectFive('towers', world.towers);
  expectFive('roads', world.roads);
  expectFive('dungeons', world.dungeons);
  expectFive('camps', world.camps);
  expectFive('shops', world.shops);
  if (world.safeZones.length !== 6) problems.push('safe zones: centre + 5 settlements required');
  for (const row of [...world.settlements, ...world.towers, ...world.dungeons, ...world.camps, ...world.shops]) {
    if (row.region === 'dark' && row.domain !== null) problems.push(`${row.region}: Dark must not claim a domain`);
    if (row.region !== 'dark' && row.domain !== row.region) problems.push(`${row.region}: domain mismatch`);
  }
  for (const settlement of world.settlements) {
    const r = Math.hypot(settlement.centre.x, settlement.centre.z);
    if (Math.abs(r - 75) > 0.6) problems.push(`${settlement.atlasId}: settlement off diorama r75 (${r.toFixed(1)})`);
    if (!world.safeZoneAt(settlement.centre.x, settlement.centre.z)) {
      problems.push(`${settlement.atlasId}: settlement centre must be a safe zone`);
    }
  }
  for (const tower of world.towers) {
    const r = Math.hypot(tower.centre.x, tower.centre.z);
    if (Math.abs(r - DIORAMA_DISC_RADIUS * (3700 / ATLAS_DISC.radius)) > 0.6) {
      problems.push(`${tower.atlasId}: tower off diorama tower ring (${r.toFixed(1)})`);
    }
    // Ground-floor staging room: enterable in place, furnished,
    // grant-free station, open spiral ascent, swept doorway path
    // clear at the 0.42m player radius, ring wall opposite the
    // door blocks, interior spawn clear.
    const gf = tower.groundFloor;
    if (!gf.enterable || gf.upperShaftSealed !== false
      || gf.furnitureIds.length < 5
      || gf.stagingStation.grants !== false
      || gf.stagingStation.promptWired !== true
      || gf.door.width < 0.84 + 0.4 || gf.door.height < 2.0) {
      problems.push(`${tower.atlasId}: ground floor must be enterable, furnished, grant-free, ascent open`);
    }
    // Upper landings: 3 furnished floors, grant-free stations,
    // walkable rise, sealed crown hatch, clear spawns, lectern
    // blocks, station height-gated to its own floor.
    if (tower.upperFloors.length !== TOWER_ASCENT.upperFloors
      || tower.ascent.treadCount !== TOWER_ASCENT.treadCount
      || tower.ascent.treadWaypoints.length !== TOWER_ASCENT.treadCount
      || tower.ascent.rise > 0.45
      || tower.ascent.crownHatchSealed !== true
      || tower.ascent.crystalAccess !== false) {
      problems.push(`${tower.atlasId}: ascent must be 3 landings, 42 walkable treads, crown hatch sealed`);
    }
    for (const floor of tower.upperFloors) {
      if (!floor.enterable || floor.furnitureIds.length < 5
        || floor.station.grants !== false
        || floor.station.promptWired !== true
        || Math.abs(floor.spawn.y - (tower.centre.y + floor.floorTop)) > 0.01
        || Math.abs(floor.station.position.y
          - (tower.centre.y + floor.floorTop)) > 0.01) {
        problems.push(`${floor.id}: landing must be enterable, furnished, grant-free`);
      }
      if (colliderBlocksPoint(world.colliders,
        floor.spawn.x, floor.spawn.z, floor.spawn.y + 0.05)) {
        problems.push(`${floor.id}: landing spawn must be clear`);
      }
      const lectern = {
        x: tower.centre.x + (floor.station.position.x - tower.centre.x) * 1.3,
        z: tower.centre.z + (floor.station.position.z - tower.centre.z) * 1.3,
      };
      if (!colliderBlocksPoint(world.colliders,
        lectern.x, lectern.z, floor.spawn.y + 0.05, 0)) {
        problems.push(`${floor.id}: lectern/wall must block`);
      }
      const here = usableTowerStation(world.towers, {
        x: floor.station.position.x, y: floor.spawn.y,
        z: floor.station.position.z,
      });
      const above = usableTowerStation(world.towers, {
        x: floor.station.position.x,
        y: floor.spawn.y + TOWER_ASCENT.floorHeight,
        z: floor.station.position.z,
      });
      if (here?.station.id !== floor.station.id
        || above?.station.id === floor.station.id) {
        problems.push(`${floor.id}: station must fire on its floor only`);
      }
    }
    // Tread tops climb monotonically by one rise each.
    for (let i = 1; i < tower.ascent.treadWaypoints.length; i++) {
      const step = tower.ascent.treadWaypoints[i].y
        - tower.ascent.treadWaypoints[i - 1].y;
      if (Math.abs(step - TOWER_ASCENT.rise) > 0.001) {
        problems.push(`${tower.atlasId}: tread ${i} rise ${step.toFixed(3)}`);
        break;
      }
    }
    const feetY = tower.centre.y + 0.05;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const x = gf.entry.x + (gf.interiorSpawn.x - gf.entry.x) * t;
      const z = gf.entry.z + (gf.interiorSpawn.z - gf.entry.z) * t;
      if (colliderBlocksPoint(world.colliders, x, z, feetY)) {
        problems.push(`${tower.atlasId}: ground-floor entry path blocked`);
        break;
      }
    }
    const backWall = {
      x: tower.centre.x - (gf.doorPosition.x - tower.centre.x),
      z: tower.centre.z - (gf.doorPosition.z - tower.centre.z),
    };
    if (!colliderBlocksPoint(world.colliders, backWall.x, backWall.z, feetY, 0)) {
      problems.push(`${tower.atlasId}: ground-floor ring wall must block`);
    }
    if (colliderBlocksPoint(
      world.colliders, gf.interiorSpawn.x, gf.interiorSpawn.z, feetY)) {
      problems.push(`${tower.atlasId}: ground-floor interior spawn must be clear`);
    }
  }
  if (BUILDING_ENTERABILITY_AUDIT.towerGroundFloorsEnterable !== world.towers.length
    || BUILDING_ENTERABILITY_AUDIT.towerUpperFloorsEnterable
      !== world.towers.length * TOWER_ASCENT.upperFloors
    || BUILDING_ENTERABILITY_AUDIT.towerCrownHatchesSealed !== world.towers.length
    || BUILDING_ENTERABILITY_AUDIT.solidSceneryBuildings !== 0) {
    problems.push('audit: tower ground floors + 15 landings enterable, crown hatches sealed, no solid scenery');
  }
  for (const dungeon of world.dungeons) {
    if (!dungeon.enterable) problems.push(`${dungeon.id}: must be enterable`);
    if (dungeon.loot.length < 2 || dungeon.loot.some((loot) => loot.grants !== true)) {
      problems.push(`${dungeon.id}: loot caches required, grants must stay false`);
    }
    if (dungeon.guardians.length !== 3 || dungeon.guardians.some((g) => g.spawns !== false)) {
      problems.push(`${dungeon.id}: 3 dormant guardians required`);
    }
    let state = createPuzzleState(dungeon.puzzle);
    for (const switchId of dungeon.puzzle.solution) {
      state = pressPuzzleSwitch(dungeon.puzzle, state, switchId);
    }
    if (!state.solved) problems.push(`${dungeon.id}: puzzle solution must solve`);
    const wrong = pressPuzzleSwitch(dungeon.puzzle, createPuzzleState(dungeon.puzzle),
      dungeon.puzzle.solution[2]);
    if (wrong.solved || wrong.pressed.length !== 0) problems.push(`${dungeon.id}: wrong press must reset`);
    if (world.safeZoneAt(dungeon.chamberCentre.x, dungeon.chamberCentre.z)) {
      problems.push(`${dungeon.id}: dungeon must not be a safe zone`);
    }
  }
  for (const camp of world.camps) {
    if (!world.campAt(camp.centre.x, camp.centre.z)) problems.push(`${camp.id}: campAt must resolve centre`);
    if (world.safeZoneAt(camp.centre.x, camp.centre.z)) problems.push(`${camp.id}: camp must not be a safe zone`);
    if (camp.guards.length !== 3) problems.push(`${camp.id}: 3 guards required`);
  }
  for (const shop of world.shops) {
    if (shop.purchasesWired !== true) problems.push(`${shop.id}: keeper purchases must be wired`);
    if (shop.stockItemIds.length === 0) problems.push(`${shop.id}: empty stock`);
    for (const itemId of shop.stockItemIds) {
      if (!SHOP_ITEMS.some((item) => item.id === itemId)) problems.push(`${shop.id}: unknown stock ${itemId}`);
    }
  }
  if (world.counts.sharedPlacementsBuilt !== 105) {
    problems.push(`shared placements built ${world.counts.sharedPlacementsBuilt}, expected 105 (21 x 5 spokes)`);
  }
  if (world.counts.dressingPlacementsBuilt !== 60) {
    problems.push(`dressing placements built ${world.counts.dressingPlacementsBuilt}, expected 60 (12 x 5)`);
  }
  if (world.enemyMarkers.length !== 15) problems.push('enemy markers: 3 per region x 5 required');
  if (world.regionAt(0, -100) !== 'wind') problems.push('regionAt north must be wind');
  if (world.regionAt(0, 0) !== 'centre') problems.push('regionAt centre must be centre');
  if (world.regionAt(0, -400) !== null) problems.push('regionAt off-disc must be null');
  // Enterable-building audit: all 50 settlement buildings (five
  // complete rings incl. Fire and the Dark region, domain null)
  // are hollow;
  // each doorway must
  // clear the 0.42-radius player, the swept
  // entry path must be collider-free, walls/furniture must block.
  if (world.enterableBuildings.length !== BUILDING_ENTERABILITY_AUDIT.enterableInPlace) {
    problems.push(`enterable buildings ${world.enterableBuildings.length}, expected ${BUILDING_ENTERABILITY_AUDIT.enterableInPlace}`);
  }
  for (const building of world.enterableBuildings) {
    if (!ENTERABLE_BUILDING_PLACEMENT_IDS.includes(building.placementId)) {
      problems.push(`${building.id}: unexpected enterable placement`);
    }
    if (building.door.width < 0.84 + 0.4 || building.door.height < 2.0) {
      problems.push(`${building.id}: doorway too small for the player`);
    }
    if (building.furnitureIds.length < 5) {
      problems.push(`${building.id}: interior must be furnished`);
    }
    // Exactly one station per building, matching its kind, grant-free.
    const stations = [building.cookingStation, building.workbenchStation,
      building.treatmentStation, building.readingStation,
      building.noticeStation, building.fittingStation,
      building.mountStation, building.householdStation,
      building.counterStation];
    const station = building.kind === 'forge'
      ? building.workbenchStation
      : building.kind === 'infirmary'
        ? building.treatmentStation
        : building.kind === 'archive'
          ? building.readingStation
          : building.kind === 'lodge'
            ? building.noticeStation
            : building.kind === 'atelier'
              ? building.fittingStation
              : building.kind === 'stable'
                ? building.mountStation
                : building.kind === 'house'
                  ? building.householdStation
                  : building.kind === 'shop'
                    ? building.counterStation : building.cookingStation;
    if (!station || stations.filter((s) => s !== null).length !== 1
      || station.grants !== false || station.promptWired !== true
      || !(station.interactRadius > 0)) {
      problems.push(`${building.id}: station must match kind, stay grant-free, prompt wired`);
    }
    if (!enterableBuildingPathClear(world.colliders, building)) {
      problems.push(`${building.id}: entry path blocked by a collider`);
    }
    const feetY = building.centre.y + 0.05;
    const local = (lx: number, lz: number) => ({
      x: building.centre.x + lx * Math.cos(building.rotationY)
        + lz * Math.sin(building.rotationY),
      z: building.centre.z - lx * Math.sin(building.rotationY)
        + lz * Math.cos(building.rotationY),
    });
    // Front-wall segment, side wall, back wall and the station
    // furniture (shared back-corner anchor) all block;
    // interior spawn does not.
    const sideWallLx = -(building.footprint.width / 2 - 0.15);
    for (const [lx, lz] of [[1.4, 1.75], [sideWallLx, 0], [0, -1.75], [-1.15, -1.28]] as const) {
      const probe = local(lx, lz);
      if (!colliderBlocksPoint(world.colliders, probe.x, probe.z, feetY, 0)) {
        problems.push(`${building.id}: wall/furniture probe (${lx},${lz}) must block`);
      }
    }
    if (colliderBlocksPoint(
      world.colliders, building.interiorSpawn.x, building.interiorSpawn.z, feetY)) {
      problems.push(`${building.id}: interior spawn must be clear`);
    }
    // Shelter: the building sits inside its settlement safe zone, so the
    // interior is disaster shelter (engine indoors check) in a
    // no-combat zone; it grants nothing by itself.
    const zone = world.safeZoneAt(building.centre.x, building.centre.z);
    if (!zone || zone.affiliation !== building.region) {
      problems.push(`${building.id}: must sit in its settlement safe zone`);
    }
  }
  // Polish-layer invariants: hours, torches, markers, culling, windows.
  for (const shop of world.shops) {
    if (!shopOpenAt(12, shop) || shopOpenAt(3, shop)) {
      problems.push(`${shop.id}: shop hours`);
    }
  }
  for (const dungeon of world.dungeons) {
    if (dungeon.entranceTorches.length !== 2) {
      problems.push(`${dungeon.id}: entrance torches`);
    }
  }
  const markers = blueprintWorldMarkers(world);
  if (markers.length !== 5 + 5 + 5
    + BUILDING_ENTERABILITY_AUDIT.enterableInPlace + 6 + 5 + 5) {
    problems.push(`markers ${markers.length}, expected ${5 + 5 + 5 + BUILDING_ENTERABILITY_AUDIT.enterableInPlace + 6 + 5 + 5} (incl. all 50 enterable buildings, five complete rings)`);
  }
  for (const building of world.enterableBuildings) {
    if (!markers.some((m) => m.kind === building.kind && m.id === building.id
      && m.domain === building.domain)) {
      problems.push(`${building.id}: enterable building missing its map marker`);
    }
  }
  if (markers.some((m) => m.domain === ('dark' as string))) {
    problems.push('marker canon: Dark domain');
  }
  if (!(world.counts.cullables > 50)) problems.push('cullables thin');
  if (!(world.counts.detailScatter >= 250)) problems.push('detail scatter thin');
  if (!(world.counts.litWindows > 50)) problems.push('lit windows thin');
  return problems;
}

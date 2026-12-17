import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

/**
 * KayKit CC0 environment density (graphics upgrade, 2026-12-17).
 *
 * Trees, buildings and street props from Kay Lousberg's KayKit packs
 * (CC0-1.0, credited in THIRD_PARTY_NOTICES.md) stream at runtime from
 * commit-pinned CDN mirrors — the snapshot push is text-only, so no
 * model binary ships in this repo. Every placement is instanced
 * (one InstancedMesh per model part), seeded/deterministic, and
 * tier-scaled: potato/software-GL/data-saver devices skip the
 * downloads entirely and keep the procedural settlement exactly as
 * it was. Any load failure (offline, CDN down, parse error) drops
 * that model only; the game never blocks on these downloads.
 *
 * Realistic replacement layer (2026-12-17): photogrammetry/PBR props
 * from Poly Haven (CC0, big catalogue: 522 models / 876 textures /
 * 1,004 HDRIs at audit; ambientCG adds 2,502 CC0 materials/models/
 * HDRIs for the texture pipeline) replace the stylised KayKit
 * barrel/crate/bench/bush/rock/lamp placements at medium tier and
 * up. Low tier and any Poly Haven load failure fall back to the
 * KayKit model named in fallbackId, so nothing regresses offline.
 * An outdoor Poly Haven HDRI likewise replaces the indoor
 * RoomEnvironment reflections once it arrives (medium+ only).
 *
 * Environment only: no characters, no selectable domain content.
 * Dark-region dressing (dead trees) is scenery for Kael's region,
 * never a selectable Dark/Cipher option.
 */

export interface KaykitEnvPack {
  id: string;
  repo: string;
  commit: string;
  /** Repo-relative folder the model paths below hang from. */
  basePath: string;
}

export const KAYKIT_ENV_PACKS: readonly KaykitEnvPack[] = Object.freeze([
  Object.freeze({
    id: 'medieval',
    repo: 'KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0',
    commit: '84fa4e91af6a88989be7c99e0891cede11f2ca38',
    basePath: 'addons/kaykit_medieval_hexagon_pack/Assets/gltf/',
  }),
  Object.freeze({
    id: 'city',
    repo: 'KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0',
    commit: '63976910ca04d16f0fc531b9c614244be8128713',
    basePath: 'addons/kaykit_city_builder_bits/Assets/gltf/',
  }),
  Object.freeze({
    id: 'furniture',
    repo: 'KayKit-Game-Assets/KayKit-Furniture-Bits-1.0',
    commit: '96d5930a8dbdb363409bbc2d3341718b00e17c9c',
    basePath: 'addons/kaykit_furniture_bits/Assets/gltf/',
  }),
  Object.freeze({
    id: 'halloween',
    repo: 'KayKit-Game-Assets/KayKit-Halloween-Bits-1.0',
    commit: '6dc69bf6b2fa766a985754f35ec6a0324090e6c6',
    basePath: 'addons/kaykit_halloween_bits/Assets/gltf/',
  }),
  Object.freeze({
    id: 'prototype',
    repo: 'KayKit-Game-Assets/KayKit-Prototype-Bits-1.0',
    commit: 'bb159596f4f5106b663741d002c8eb45c80c0f41',
    basePath: 'addons/kaykit_prototype_bits/Assets/gltf/',
  }),
  Object.freeze({
    id: 'dungeon',
    repo: 'KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0',
    commit: 'b0ca9bd96a8072ab36a3a5464f00ed1e06a16d07',
    basePath: 'addons/kaykit_dungeon_remastered/Assets/gltf/',
  }),
]);

const PACK_BY_ID = new Map(KAYKIT_ENV_PACKS.map((p) => [p.id, p]));

export type EnvModelKind =
  | 'tree' | 'dead-tree' | 'bush' | 'rock' | 'house' | 'market'
  | 'well' | 'fence' | 'bench' | 'lamp' | 'prop' | 'table'
  | 'plant' | 'banner' | 'target' | 'weapon' | 'tool';

export interface KaykitEnvModel {
  id: string;
  pack: string;
  /** Path under the pack basePath. Internal only, never UI copy. */
  file: string;
  kind: EnvModelKind;
  /** Normalised world height in metres (footprint centre grounded). */
  height: number;
  /** Lowest density rank that downloads this model (0 = core set). */
  rank: 0 | 1 | 2 | 3;
  /** 'polyhaven' = realistic CC0 catalogue model streamed from
   *  dl.polyhaven.org (file = Poly Haven asset id); default KayKit. */
  source?: 'kaykit' | 'polyhaven';
  /** KayKit model used below this model's rank or on load failure. */
  fallbackId?: string;
  /** Poly Haven resolution folder holding the .bin geometry. */
  binRes?: string;
  /** Approx total 1k download bytes (gltf + bin + textures). */
  approxBytes?: number;
  /** 'length' = height field is longest-dimension metres (weapons/tools). */
  fit?: 'height' | 'length';
}

const M = (
  id: string, pack: string, file: string, kind: EnvModelKind,
  height: number, rank: 0 | 1 | 2 | 3 = 0,
): KaykitEnvModel => Object.freeze({ id, pack, file, kind, height, rank });

const MED = 'medieval';
const NAT = 'decoration/nature/';
const PROP = 'decoration/props/';

export const KAYKIT_ENV_MODELS: readonly KaykitEnvModel[] = Object.freeze([
  // Medieval Hexagon — vegetation / rocks (neutral)
  M('tree-a', MED, `${NAT}tree_single_A.gltf`, 'tree', 5.2),
  M('tree-b', MED, `${NAT}tree_single_B.gltf`, 'tree', 4.2),
  M('trees-a-small', MED, `${NAT}trees_A_small.gltf`, 'tree', 3.4, 1),
  M('trees-b-medium', MED, `${NAT}trees_B_medium.gltf`, 'tree', 4.4, 1),
  M('trees-a-large', MED, `${NAT}trees_A_large.gltf`, 'tree', 5.6, 2),
  M('rock-a', MED, `${NAT}rock_single_A.gltf`, 'rock', 0.55),
  M('rock-c', MED, `${NAT}rock_single_C.gltf`, 'rock', 0.45, 1),
  M('rock-e', MED, `${NAT}rock_single_E.gltf`, 'rock', 0.7, 2),
  M('waterplant', MED, `${NAT}waterplant_B.gltf`, 'plant', 0.9, 2),
  // Medieval Hexagon — props / fences / flags (neutral)
  M('barrel', MED, `${PROP}barrel.gltf`, 'prop', 0.95),
  M('crate-big', MED, `${PROP}crate_A_big.gltf`, 'prop', 1.05),
  M('crate-small', MED, `${PROP}crate_B_small.gltf`, 'prop', 0.7, 1),
  M('crate-long', MED, `${PROP}crate_long_A.gltf`, 'prop', 0.8, 1),
  M('sack', MED, `${PROP}sack.gltf`, 'prop', 0.75, 1),
  M('wheelbarrow', MED, `${PROP}wheelbarrow.gltf`, 'prop', 0.95, 2),
  M('tent', MED, `${PROP}tent.gltf`, 'house', 2.6, 2),
  M('fence-wood', MED, 'buildings/neutral/fence_wood_straight.gltf', 'fence', 1.05, 1),
  M('fence-stone', MED, 'buildings/neutral/fence_stone_straight.gltf', 'fence', 1.0, 2),
  M('flag-green', MED, `${PROP}flag_green.gltf`, 'banner', 3.2, 1),
  M('flag-blue', MED, `${PROP}flag_blue.gltf`, 'banner', 3.2, 1),
  M('flag-red', MED, `${PROP}flag_red.gltf`, 'banner', 3.2, 1),
  M('flag-yellow', MED, `${PROP}flag_yellow.gltf`, 'banner', 3.2, 1),
  // Medieval Hexagon — colour-variant buildings. Colour reads as the
  // settlement's domain accent (green Wind / blue Water / red Fire /
  // yellow Earth); scenery only, nothing selectable.
  ...(['green', 'blue', 'red', 'yellow'] as const).flatMap((colour) => [
    M(`home-a-${colour}`, MED, `buildings/${colour}/building_home_A_${colour}.gltf`, 'house', 5.2),
    M(`home-b-${colour}`, MED, `buildings/${colour}/building_home_B_${colour}.gltf`, 'house', 6.0, 1),
    M(`market-${colour}`, MED, `buildings/${colour}/building_market_${colour}.gltf`, 'market', 3.2),
    M(`tavern-${colour}`, MED, `buildings/${colour}/building_tavern_${colour}.gltf`, 'house', 6.4, 2),
    M(`well-${colour}`, MED, `buildings/${colour}/building_well_${colour}.gltf`, 'well', 2.4, 1),
    M(`windmill-${colour}`, MED, `buildings/${colour}/building_windmill_${colour}.gltf`, 'house', 7.5, 2),
  ]),
  // City Builder Bits — street furniture (bush/bench/lamp read in any
  // settlement; the modern buildings stay out of the canon world).
  M('bush', 'city', 'bush.gltf', 'bush', 0.85),
  M('bench-city', 'city', 'bench.gltf', 'bench', 0.5),
  M('streetlight', 'city', 'streetlight.gltf', 'lamp', 4.4, 1),
  M('box-city', 'city', 'box_A.gltf', 'prop', 0.8, 2),
  // Furniture Bits — plaza cafe / market dressing
  M('table-medium', 'furniture', 'table_medium.gltf', 'table', 0.95, 1),
  M('chair-wood', 'furniture', 'chair_A_wood.gltf', 'bench', 1.0, 1),
  M('cactus', 'furniture', 'cactus_medium_A.gltf', 'plant', 1.1, 2),
  M('lamp-standing', 'furniture', 'lamp_standing.gltf', 'lamp', 1.8, 2),
  // Halloween Bits — Dark-region / horror-shard scenery only
  M('dead-tree-large', 'halloween', 'tree_dead_large.gltf', 'dead-tree', 5.4, 1),
  M('dead-tree-medium', 'halloween', 'tree_dead_medium.gltf', 'dead-tree', 4.2, 1),
  M('pine-orange', 'halloween', 'tree_pine_orange_medium.gltf', 'tree', 4.6, 2),
  M('pumpkin', 'halloween', 'pumpkin_orange.gltf', 'prop', 0.55, 2),
  M('lantern-post', 'halloween', 'post_lantern.gltf', 'lamp', 2.6, 2),
  M('fence-gothic', 'halloween', 'fence.gltf', 'fence', 1.3, 2),
  M('ruin', MED, 'buildings/neutral/building_destroyed.gltf', 'house', 4.2, 2),
  // Prototype Bits — training-yard dressing
  M('barrel-proto', 'prototype', 'Barrel_A.gltf', 'prop', 0.95, 1),
  M('box-proto', 'prototype', 'Box_A.gltf', 'prop', 0.9, 1),
  M('pallet', 'prototype', 'Pallet_Small.gltf', 'prop', 0.35, 2),
  M('target-stand', 'prototype', 'target_stand_A.gltf', 'target', 1.7, 2),
  // Dungeon Remastered — single-file GLB props (already proven here)
  M('banner-green', 'dungeon', 'banner_green.gltf.glb', 'banner', 3.4, 1),
  M('torch', 'dungeon', 'torch_lit.gltf.glb', 'lamp', 1.5, 1),
  M('crates-stacked', 'dungeon', 'crates_stacked.gltf.glb', 'prop', 1.7, 1),
  // Poly Haven realistic replacements (CC0, 1k textures). Rank 1 =
  // medium/balanced and up (~3.4 MB total); rank 2 = high/ultra only
  // (~12.6 MB more, one-time, runtime-cached where a SW exists).
  // Below rank, placements resolve to the KayKit fallback instead.
  ...([
    ['ph-barrel', 'barrel_03', 'prop', 0.93, 1, 'barrel', '4k', 570000],
    ['ph-wine-barrel', 'wine_barrel_01', 'prop', 0.87, 1, 'barrel', '8k', 920000],
    ['ph-grass', 'grass_medium_02', 'plant', 0.75, 1, 'bush', '4k', 790000],
    ['ph-fern', 'fern_02', 'plant', 0.55, 1, 'bush', '8k', 1140000],
    ['ph-bench', 'painted_wooden_bench', 'bench', 0.89, 2, 'bench-city', '4k', 1990000],
    ['ph-crate', 'wooden_crate_01', 'prop', 0.6, 2, 'crate-big', '8k', 2270000],
    ['ph-fire-pit', 'stone_fire_pit', 'prop', 0.45, 2, 'rock-a', '4k', 2530000],
    ['ph-street-lamp', 'street_lamp_01', 'lamp', 3.87, 2, 'streetlight', '8k', 2170000],
    ['ph-rock', 'rock_07', 'rock', 0.5, 2, 'rock-a', '8k', 2180000],
    ['ph-lantern', 'Lantern_01', 'lamp', 0.55, 2, 'torch', '4k', 1420000],
  ] as const).map(([id, file, kind, height, rank, fallbackId, binRes, approxBytes]) =>
    Object.freeze({
      id, pack: 'polyhaven', file, kind, height, rank,
      source: 'polyhaven' as const, fallbackId, binRes, approxBytes,
    })),
  // Photorealistic catalogue expansion (2026-12-17, platinum: keep
  // collecting photorealistic assets for world/props/weapons/tools).
  // All real 3D glTF geometry + 1k PBR textures from Poly Haven CC0,
  // verified via its public API (522 models); NOT 2D images. Rank 3 =
  // ultra/cinematic only so phones on high/balanced never download
  // the heavy weapon/tool set; unplaced catalogue entries download
  // nothing until loadRealisticProp() is called for them (held
  // weapons, forge/shop displays). Firearms in the catalogue are
  // deliberately excluded (canon: guns past/cheat-only).
  // fit:'length' scales by longest dimension (weapons/tools may lie
  // flat in the scan); height field then means length in metres.
  ...([
    ['ph-dagger', 'ornate_medieval_dagger', 'weapon', 0.38, 3, 'target-stand', '8k', 2136712, 'length'],
    ['ph-war-hammer', 'ornate_war_hammer', 'weapon', 1.05, 3, 'target-stand', '8k', 2089819, 'length'],
    ['ph-kite-shield', 'kite_shield', 'weapon', 1.1, 3, 'target-stand', '4k', 3817680, 'height'],
    ['ph-wooden-axe', 'wooden_axe', 'weapon', 1.1, 3, 'target-stand', '4k', 2030240, 'length'],
    ['ph-hatchet', 'hatchet', 'weapon', 0.45, 3, 'target-stand', '8k', 1968020, 'length'],
    ['ph-hammer', 'cross_pein_hammer', 'tool', 0.34, 3, 'crate-small', '8k', 1508699, 'length'],
    ['ph-handsaw', 'handsaw_wood', 'tool', 0.65, 3, 'crate-small', '4k', 2479289, 'length'],
    ['ph-wrench', 'adjustable_wrench', 'tool', 0.28, 3, 'crate-small', '8k', 2642182, 'length'],
    ['ph-pliers', 'pliers', 'tool', 0.22, 3, 'crate-small', '4k', 2016360, 'length'],
    ['ph-crowbar', 'crowbar_01', 'tool', 0.7, 3, 'crate-small', '8k', 1588321, 'length'],
    ['ph-spade', 'rusted_spade_01', 'tool', 1.15, 3, 'crate-small', '4k', 2423156, 'length'],
    ['ph-toolbox', 'metal_toolbox', 'tool', 0.28, 3, 'crate-small', '4k', 2746835, 'height'],
    ['ph-sledgehammer', 'sledgehammer_01', 'tool', 1.0, 3, 'crate-small', '8k', 1784129, 'length'],
    ['ph-trowel', 'trowel_01', 'tool', 0.32, 3, 'crate-small', '8k', 1973386, 'length'],
    ['ph-screwdriver', 'screwdriver', 'tool', 0.24, 3, 'crate-small', '4k', 1536547, 'length'],
    ['ph-watering-can', 'watering_can_metal_01', 'tool', 0.35, 3, 'crate-small', '8k', 2611187, 'height'],
    ['ph-medical-box', 'medical_box', 'tool', 0.25, 3, 'crate-small', '4k', 1975384, 'height'],
    ['ph-bucket', 'wooden_bucket_01', 'prop', 0.35, 2, 'barrel', '8k', 2331642, 'height'],
    ['ph-basket', 'wicker_basket_01', 'prop', 0.4, 3, 'sack', '8k', 2730151, 'height'],
    ['ph-stump', 'tree_stump_01', 'prop', 0.55, 3, 'rock-a', '8k', 3939674, 'height'],
    ['ph-dead-trunk', 'dead_tree_trunk', 'dead-tree', 2.2, 3, 'dead-tree-medium', '8k', 4787539, 'height'],
    ['ph-bush-real', 'wild_rooibos_bush', 'bush', 0.8, 2, 'bush', '8k', 2464496, 'height'],
    ['ph-flower', 'flower_gazania', 'plant', 0.45, 2, 'bush', '8k', 2848844, 'height'],
    ['ph-rock-09', 'rock_09', 'rock', 0.6, 3, 'rock-a', '8k', 1964421, 'height'],
    ['ph-ladder', 'wooden_ladder', 'prop', 2.6, 3, 'fence-wood', '4k', 2593249, 'height'],
    ['ph-table-real', 'painted_wooden_table', 'table', 0.78, 2, 'table-medium', '4k', 1779493, 'height'],
    ['ph-chair-real', 'painted_wooden_chair_01', 'bench', 0.92, 1, 'chair-wood', '8k', 492550, 'height'],
    ['ph-bookshelf', 'wooden_bookshelf_worn', 'prop', 1.9, 3, 'crate-big', '4k', 2777194, 'height'],
    ['ph-brass-pot', 'brass_pot_01', 'prop', 0.3, 3, 'crate-small', '8k', 1523474, 'height'],
    ['ph-compass', 'seadogs_compass', 'tool', 0.12, 3, 'crate-small', '8k', 2695701, 'length'],
    ['ph-binoculars', 'binoculars', 'tool', 0.18, 3, 'crate-small', '8k', 1950923, 'length'],
    ['ph-oil-lamp', 'vintage_oil_lamp', 'lamp', 0.3, 3, 'torch', '4k', 2070002, 'height'],
    ['ph-crate-02', 'wooden_crate_02', 'prop', 0.6, 3, 'crate-big', '8k', 2236220, 'height'],
    ['ph-grass-bermuda', 'grass_bermuda_01', 'plant', 0.6, 3, 'bush', '8k', 1450530, 'height'],
    ['ph-drawer-cabinet', 'drawer_cabinet', 'prop', 1.1, 3, 'crate-big', '4k', 1143429, 'height'],
    ['ph-cabinet', 'painted_wooden_cabinet', 'prop', 1.4, 3, 'crate-big', '4k', 1861779, 'height'],
    ['ph-planter', 'planter_pot_clay', 'plant', 0.4, 3, 'bush', '4k', 1797158, 'height'],
    ['ph-treasure-chest', 'treasure_chest', 'prop', 0.7, 3, 'crate-big', '8k', 5483750, 'height'],
    ['ph-books', 'book_encyclopedia_set_01', 'prop', 0.35, 3, 'crate-small', '8k', 3261046, 'height'],
  ] as const).map(([id, file, kind, height, rank, fallbackId, binRes, approxBytes, fit]) =>
    Object.freeze({
      id, pack: 'polyhaven', file, kind, height, rank,
      source: 'polyhaven' as const, fallbackId, binRes, approxBytes, fit,
    })),
]);

/** Big free realistic catalogues audited 2026-12-17 (counts live-checked
 *  via each catalogue's public API that day). Only CC0 sources are
 *  wired at runtime; Sketchfab CC0 is per-asset verification only. */
export const REALISTIC_CATALOGUES = Object.freeze([
  Object.freeze({ id: 'polyhaven', licence: 'CC0-1.0', models: 522, textures: 876, hdris: 1004, wired: true }),
  Object.freeze({ id: 'ambientcg', licence: 'CC0-1.0', assets: 2502, wired: false }),
  Object.freeze({ id: 'makehuman', licence: 'CC0-1.0 assets', wired: true }),
  Object.freeze({ id: 'sketchfab-cc0', licence: 'CC0 per asset', wired: false }),
]);

const MODEL_BY_ID = new Map(KAYKIT_ENV_MODELS.map((m) => [m.id, m]));

export function kaykitEnvModel(id: string): KaykitEnvModel | null {
  return MODEL_BY_ID.get(id) ?? null;
}

/** Pinned CDN URLs for a model: jsDelivr primary, raw GitHub fallback. */
export function kaykitEnvModelUrls(id: string): string[] {
  const model = MODEL_BY_ID.get(id);
  if (!model) return [];
  if (model.source === 'polyhaven') {
    return [`https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/${model.file}/${model.file}_1k.gltf`];
  }
  const pack = PACK_BY_ID.get(model.pack);
  if (!pack) return [];
  const path = `${pack.basePath}${model.file}`;
  return [
    `https://cdn.jsdelivr.net/gh/${pack.repo}@${pack.commit}/${path}`,
    `https://raw.githubusercontent.com/${pack.repo}/${pack.commit}/${path}`,
  ];
}

// --- Tier budgets ------------------------------------------------------------
// 'off' = potato / software-GL / data-saver: no downloads at all, the
// procedural world stands. Higher tiers raise both the instance count
// (density fraction of the planned placements) and the model variety
// (rank) that is allowed to download.

export type EnvDensityTier = 'off' | 'low' | 'medium' | 'high' | 'ultra';

export interface EnvBudget {
  /** Fraction of planned placements actually instanced (0..1). */
  density: number;
  /** Highest model rank allowed to download. */
  maxRank: 0 | 1 | 2 | 3;
}

export const ENV_BUDGETS: Readonly<Record<EnvDensityTier, EnvBudget>> =
  Object.freeze({
    off: Object.freeze({ density: 0, maxRank: 0 }),
    low: Object.freeze({ density: 0.35, maxRank: 0 }),
    medium: Object.freeze({ density: 0.6, maxRank: 1 }),
    high: Object.freeze({ density: 0.85, maxRank: 2 }),
    ultra: Object.freeze({ density: 1, maxRank: 3 }),
  });

/**
 * Gate + tier from device/quality hints. Software GL, potato /
 * performance quality, save-data and 2G all skip downloads entirely.
 */
export function envTierForHints(hints: {
  softwareGl?: boolean;
  saveData?: boolean;
  effectiveType?: string;
  /** Game quality tier name, either game's vocabulary. */
  qualityTier?: string;
}): EnvDensityTier {
  if (
    hints.softwareGl === true
    || hints.saveData === true
    || /(^|-)2g$/.test(String(hints.effectiveType || ''))
  ) return 'off';
  switch (hints.qualityTier) {
    case 'potato':
    case 'performance':
      return 'off';
    case 'low':
      return 'low';
    case 'balanced':
    case 'medium':
      return 'medium';
    case 'sharp':
    case 'high':
      return 'high';
    case 'ultra':
    case 'cinematic':
      return 'ultra';
    default:
      return 'medium';
  }
}

// --- Seeded placement planning (pure) ----------------------------------------

export interface EnvPlacement {
  modelId: string;
  x: number;
  z: number;
  yaw: number;
  /** Height multiplier around the model's normalised height. */
  scale: number;
  /** 0..1 thinning rank: lower survives lower density tiers. */
  rank: number;
}

export interface EnvAvoidCircle { x: number; z: number; r: number }
export interface EnvAvoidRect { minX: number; maxX: number; minZ: number; maxZ: number }

export interface EnvScatterZone {
  cx: number;
  cz: number;
  rMin: number;
  rMax: number;
  count: number;
  modelIds: readonly string[];
  avoid?: readonly EnvAvoidCircle[];
  avoidRects?: readonly EnvAvoidRect[];
  /** Keep this half-width clear of the straight line through (cx,cz)
   *  at angleRad (a road corridor). */
  lane?: { angleRad: number; halfWidth: number };
  /** Additional road corridors through (cx,cz) to keep clear. */
  lanes?: readonly { angleRad: number; halfWidth: number }[];
  /** Minimum spacing between placements in this zone. */
  minSpacing?: number;
  scaleMin?: number;
  scaleMax?: number;
  /** Face the zone centre (buildings/benches) instead of random yaw. */
  faceCentre?: boolean;
}

/** mulberry32: tiny deterministic PRNG, same family as the yard's. */
export function envRng(seed: number): () => number {
  let a = (Math.floor(Math.abs(seed)) || 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function blocked(
  zone: EnvScatterZone, x: number, z: number,
  placed: readonly EnvPlacement[], spacing: number,
): boolean {
  for (const c of zone.avoid ?? []) {
    if (Math.hypot(x - c.x, z - c.z) < c.r) return true;
  }
  for (const r of zone.avoidRects ?? []) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return true;
  }
  const lanes = zone.lane ? [zone.lane, ...(zone.lanes ?? [])] : (zone.lanes ?? []);
  for (const lane of lanes) {
    const dx = x - zone.cx;
    const dz = z - zone.cz;
    const perp = Math.abs(
      -Math.sin(lane.angleRad) * dx + Math.cos(lane.angleRad) * dz,
    );
    if (perp < lane.halfWidth) return true;
  }
  if (spacing > 0) {
    for (const p of placed) {
      if (Math.hypot(x - p.x, z - p.z) < spacing) return true;
    }
  }
  return false;
}

/**
 * Deterministic scatter: same seed + zones = same placements on every
 * device, so density tiers thin one shared layout instead of each
 * tier growing a different settlement. Unknown model ids are dropped.
 */
export function planEnvScatter(
  seed: number, zones: readonly EnvScatterZone[],
): EnvPlacement[] {
  const rng = envRng(seed);
  const out: EnvPlacement[] = [];
  for (const zone of zones) {
    const models = zone.modelIds.filter((id) => MODEL_BY_ID.has(id));
    if (models.length === 0 || zone.count <= 0) continue;
    const spacing = zone.minSpacing ?? 0;
    const scaleMin = zone.scaleMin ?? 0.85;
    const scaleMax = zone.scaleMax ?? 1.2;
    const placed: EnvPlacement[] = [];
    let attempts = 0;
    while (placed.length < zone.count && attempts < zone.count * 60) {
      attempts += 1;
      const angle = rng() * Math.PI * 2;
      const radius = zone.rMin
        + Math.sqrt(rng()) * Math.max(0, zone.rMax - zone.rMin);
      const x = zone.cx + Math.cos(angle) * radius;
      const z = zone.cz + Math.sin(angle) * radius;
      if (blocked(zone, x, z, placed, spacing)) continue;
      placed.push({
        modelId: models[Math.floor(rng() * models.length)],
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        yaw: zone.faceCentre
          ? Math.atan2(zone.cx - x, zone.cz - z)
          : rng() * Math.PI * 2,
        scale: scaleMin + rng() * (scaleMax - scaleMin),
        rank: rng(),
      });
    }
    out.push(...placed);
  }
  return out;
}

/** Even ring of one model (fences, lamps, banners) facing tangent. */
export function planEnvRing(opts: {
  modelId: string;
  cx: number;
  cz: number;
  radius: number;
  count: number;
  startAngle?: number;
  /** Skip angles (radians, absolute) within gapHalfWidth of these. */
  gaps?: readonly number[];
  gapHalfWidth?: number;
  faceCentre?: boolean;
  scale?: number;
}): EnvPlacement[] {
  if (!MODEL_BY_ID.has(opts.modelId) || opts.count <= 0) return [];
  const out: EnvPlacement[] = [];
  for (let i = 0; i < opts.count; i += 1) {
    const angle = (opts.startAngle ?? 0) + (i / opts.count) * Math.PI * 2;
    const inGap = (opts.gaps ?? []).some((gap) => {
      let d = Math.abs(angle - gap) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      return d < (opts.gapHalfWidth ?? 0.3);
    });
    if (inGap) continue;
    const x = opts.cx + Math.cos(angle) * opts.radius;
    const z = opts.cz + Math.sin(angle) * opts.radius;
    out.push({
      modelId: opts.modelId,
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100,
      yaw: opts.faceCentre
        ? Math.atan2(opts.cx - x, opts.cz - z)
        : angle + Math.PI / 2,
      scale: opts.scale ?? 1,
      rank: i / opts.count,
    });
  }
  return out;
}

/** Model a placement resolves to at a tier: realistic Poly Haven
 *  models below their rank resolve to their KayKit fallback, so low
 *  tier keeps the stylised prop instead of losing the placement. */
export function effectiveEnvModelId(id: string, tier: EnvDensityTier): string {
  const model = MODEL_BY_ID.get(id);
  if (!model) return id;
  if (model.rank > ENV_BUDGETS[tier].maxRank && model.fallbackId) {
    return model.fallbackId;
  }
  return id;
}

/** Placements a tier actually instances (rank + model-rank filtered). */
export function placementsForTier(
  placements: readonly EnvPlacement[], tier: EnvDensityTier,
): EnvPlacement[] {
  const budget = ENV_BUDGETS[tier];
  if (budget.density <= 0) return [];
  return placements
    .filter((p) => {
      const model = MODEL_BY_ID.get(p.modelId);
      return model !== undefined && p.rank <= budget.density
        && (model.rank <= budget.maxRank || model.fallbackId !== undefined);
    })
    .map((p) => ({ ...p, modelId: effectiveEnvModelId(p.modelId, tier) }));
}

// --- Instanced build ----------------------------------------------------------

export interface EnvBuildStats {
  modelsLoaded: number;
  modelsFailed: number;
  instances: number;
  drawCalls: number;
}

export interface EnvHandle {
  group: THREE.Group;
  /** Resolves once every model settled (loaded or dropped). */
  ready: Promise<EnvBuildStats>;
  /** Thin/restore instances without re-downloading (0..1). */
  setDensity: (fraction: number) => void;
  dispose: () => void;
}

// Medieval Hexagon duplicates its (byte-identical) atlas per subfolder;
// rewrite to one canonical URL so it downloads/uploads once. The raw
// fallback host keeps its own canonical copy for the same reason.
/** Poly Haven glTFs reference textures/ + a sibling .bin, but the
 *  files actually live under Models/jpg/1k/<id>/ and
 *  Models/gltf/<binRes>/<id>/. Rewrite both to the real locations. */
export function polyhavenAssetUrlRewrite(url: string): string {
  const tex = url.match(
    /^(https:\/\/dl\.polyhaven\.org\/file\/ph-assets\/Models\/)gltf\/1k\/([^/]+)\/textures\/(.+)$/,
  );
  if (tex) return `${tex[1]}jpg/1k/${tex[2]}/${tex[3]}`;
  const bin = url.match(
    /^(https:\/\/dl\.polyhaven\.org\/file\/ph-assets\/Models\/gltf\/)1k\/([^/]+)\/([^/]+\.bin)$/,
  );
  if (bin) {
    const model = KAYKIT_ENV_MODELS.find(
      (m) => m.source === 'polyhaven' && m.file === bin[2],
    );
    if (model?.binRes && model.binRes !== '1k') {
      return `${bin[1]}${model.binRes}/${bin[2]}/${bin[3]}`;
    }
  }
  return url;
}

const manager = new THREE.LoadingManager();
manager.setURLModifier((url) => {
  const rewritten = polyhavenAssetUrlRewrite(url);
  if (rewritten !== url) return rewritten;
  if (!url.endsWith('/hexagons_medieval.png')) return url;
  const pack = PACK_BY_ID.get('medieval')!;
  const canonical = `${pack.basePath}decoration/nature/hexagons_medieval.png`;
  return url.includes('raw.githubusercontent.com')
    ? `https://raw.githubusercontent.com/${pack.repo}/${pack.commit}/${canonical}`
    : `https://cdn.jsdelivr.net/gh/${pack.repo}@${pack.commit}/${canonical}`;
});
const loader = new GLTFLoader(manager);
const modelCache = new Map<string, Promise<GLTF | null>>();
const warned = new Set<string>();

function loadEnvModel(id: string): Promise<GLTF | null> {
  let cached = modelCache.get(id);
  if (!cached) {
    const [primary, fallback] = kaykitEnvModelUrls(id);
    cached = loader.loadAsync(primary)
      .catch(() => (fallback ? loader.loadAsync(fallback) : Promise.reject(new Error(id))))
      .catch(() => {
        // Do not poison the cache: a later visit can retry online.
        if (modelCache.get(id) === cached) modelCache.delete(id);
        if (!warned.has(id)) {
          warned.add(id);
          console.warn(
            `[kaykit-env] ${id} failed to load from pinned CDN; `
            + 'procedural dressing kept.',
          );
        }
        return null;
      });
    modelCache.set(id, cached);
  }
  return cached;
}

interface InstancedPart {
  mesh: THREE.InstancedMesh;
  fullCount: number;
}

/**
 * Instance placements into a parent group. Fire-and-forget safe:
 * returns immediately, models pop in as they arrive, failures drop
 * silently. Placements are sorted by rank per model so setDensity
 * thins the layout evenly. Ground height comes from the host world.
 */
export function buildKaykitEnvironment(
  parent: THREE.Object3D,
  placements: readonly EnvPlacement[],
  opts: {
    tier?: EnvDensityTier;
    groundY?: (x: number, z: number) => number;
    castShadow?: boolean;
    name?: string;
  } = {},
): EnvHandle {
  const tier = opts.tier ?? 'medium';
  const budget = ENV_BUDGETS[tier];
  const group = new THREE.Group();
  group.name = opts.name ?? 'kaykit-environment';
  parent.add(group);

  const parts: InstancedPart[] = [];
  let density = budget.density;
  let disposed = false;

  const applyDensity = () => {
    for (const part of parts) {
      part.mesh.count = Math.max(
        0, Math.min(part.fullCount, Math.round(part.fullCount * density)),
      );
    }
  };

  const wanted = budget.density <= 0
    ? []
    : placements
      .filter((p) => {
        const model = MODEL_BY_ID.get(p.modelId);
        return model !== undefined
          && (model.rank <= budget.maxRank || model.fallbackId !== undefined);
      })
      .map((p) => ({ ...p, modelId: effectiveEnvModelId(p.modelId, tier) }));

  const byModel = new Map<string, EnvPlacement[]>();
  for (const p of wanted) {
    const list = byModel.get(p.modelId) ?? [];
    list.push(p);
    byModel.set(p.modelId, list);
  }

  const stats: EnvBuildStats = {
    modelsLoaded: 0, modelsFailed: 0, instances: 0, drawCalls: 0,
  };

  const jobs = [...byModel.entries()].map(async ([modelId, list]) => {
    let model = MODEL_BY_ID.get(modelId)!;
    let gltf = await loadEnvModel(modelId);
    if (disposed) return;
    if (!gltf && model.fallbackId) {
      // Realistic catalogue unreachable: instance the KayKit fallback
      // at its own normalised height instead of dropping the prop.
      const fallbackModel = MODEL_BY_ID.get(model.fallbackId);
      const fallbackGltf = await loadEnvModel(model.fallbackId);
      if (disposed) return;
      if (fallbackModel && fallbackGltf) {
        model = fallbackModel;
        gltf = fallbackGltf;
      }
    }
    if (!gltf) {
      stats.modelsFailed += 1;
      return;
    }
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    if (!(size.y > 0.001)) {
      stats.modelsFailed += 1;
      return;
    }
    const baseScale = model.fit === 'length'
      ? model.height / Math.max(size.x, size.y, size.z)
      : model.height / size.y;
    const sorted = [...list].sort((a, b) => a.rank - b.rank);

    const meshes: THREE.Mesh[] = [];
    scene.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) meshes.push(node as THREE.Mesh);
    });
    if (meshes.length === 0) {
      stats.modelsFailed += 1;
      return;
    }

    for (const source of meshes) {
      const materials = Array.isArray(source.material)
        ? source.material : [source.material];
      // InstancedMesh takes one material; multi-material parts get one
      // InstancedMesh per material group via geometry groups is overkill
      // for these single-atlas models — use the first material.
      const material = materials[0].clone() as THREE.MeshStandardMaterial;
      if (material.map) {
        material.map.colorSpace = THREE.SRGBColorSpace;
        material.map.anisotropy = 16;
      }
      if (typeof material.roughness === 'number') {
        material.roughness = Math.max(0.45, Math.min(0.95, material.roughness));
      }
      material.envMapIntensity = model.source === 'polyhaven' ? 0.65 : 0.45;
      if (material.normalMap) {
        material.normalMap.anisotropy = 16;
        material.normalScale.set(1.15, 1.15);
      }
      if (material.roughnessMap) material.roughnessMap.anisotropy = 16;

      const inst = new THREE.InstancedMesh(
        source.geometry, material, sorted.length,
      );
      inst.name = `kaykit-env-${modelId}`;
      inst.castShadow = opts.castShadow ?? true;
      inst.receiveShadow = true;

      const m = new THREE.Matrix4();
      const rot = new THREE.Matrix4();
      const scl = new THREE.Matrix4();
      const offset = new THREE.Matrix4()
        .makeTranslation(-centre.x, -box.min.y, -centre.z);
      sorted.forEach((p, i) => {
        const s = baseScale * p.scale;
        const gy = opts.groundY ? opts.groundY(p.x, p.z) : 0;
        m.makeTranslation(p.x, gy, p.z)
          .multiply(rot.makeRotationY(p.yaw))
          .multiply(scl.makeScale(s, s, s))
          .multiply(offset)
          .multiply(source.matrixWorld);
        inst.setMatrixAt(i, m);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
      parts.push({ mesh: inst, fullCount: sorted.length });
      stats.drawCalls += 1;
    }
    stats.modelsLoaded += 1;
    stats.instances += sorted.length;
    applyDensity();
  });

  return {
    group,
    ready: Promise.all(jobs).then(() => stats),
    setDensity: (fraction: number) => {
      density = Math.max(0, Math.min(1, fraction));
      applyDensity();
    },
    dispose: () => {
      disposed = true;
      group.parent?.remove(group);
      // Geometries/textures belong to the shared model cache; only the
      // per-build cloned materials and instance buffers are ours.
      for (const part of parts) {
        part.mesh.dispose();
        (part.mesh.material as THREE.Material).dispose();
      }
      parts.length = 0;
    },
  };
}

// --- Realistic outdoor HDRI environment (Poly Haven CC0) ---------------------
// Replaces the indoor RoomEnvironment studio reflections with a real
// partly-cloudy sky once downloaded. Medium tier and up only; the
// caller keeps its RoomEnvironment/hemisphere fallback on any failure,
// and its day/night driver still owns scene.environmentIntensity.

export const REALISTIC_HDRI = Object.freeze({
  id: 'kloofendal_48d_partly_cloudy_puresky',
  licence: 'CC0-1.0',
  url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
  approxBytes: 1435119,
});

export async function applyRealisticEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  tier: EnvDensityTier,
): Promise<boolean> {
  if (tier === 'off' || tier === 'low') return false;
  try {
    const texture = await new RGBELoader().loadAsync(REALISTIC_HDRI.url);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(texture).texture;
    scene.environment = env;
    texture.dispose();
    pmrem.dispose();
    return true;
  } catch {
    return false; // RoomEnvironment / hemisphere fallback stands.
  }
}


// --- Photorealistic PBR texture sets (Poly Haven CC0, 1k) -------------------
// Real scanned diffuse/normal/roughness maps for ground, stone, wood,
// plaster, roof, bark, sand and snow. Applied over existing materials
// (detail/normal first where vertex colour owns the tint) at medium+
// tier; any failure leaves the procedural texture untouched.
export interface RealisticTextureSet {
  id: string; use: string; approxBytes: number;
}
export const REALISTIC_TEXTURE_SETS: readonly RealisticTextureSet[] = Object.freeze([
  Object.freeze({ id: 'grass_ground', use: 'terrain detail', approxBytes: 2515590 }),
  Object.freeze({ id: 'cobblestone_floor_01', use: 'plaza/stone floors', approxBytes: 1572569 }),
  Object.freeze({ id: 'medieval_wood', use: 'training pads/tables/doors', approxBytes: 1895302 }),
  Object.freeze({ id: 'plaster_stone_wall_01', use: 'settlement walls', approxBytes: 1843212 }),
  Object.freeze({ id: 'clay_roof_tiles', use: 'roofs', approxBytes: 2285715 }),
  Object.freeze({ id: 'bark_brown_01', use: 'tree trunks', approxBytes: 2157264 }),
  Object.freeze({ id: 'coast_sand_01', use: 'water-domain shore', approxBytes: 2490552 }),
  Object.freeze({ id: 'snow_01', use: 'wind-domain high ground', approxBytes: 1922975 }),
  Object.freeze({ id: 'dirt_floor', use: 'paths/interiors', approxBytes: 2459864 }),
  Object.freeze({ id: 'stone_pathway', use: 'spoke paths', approxBytes: 2080299 }),
]);

export function realisticTextureUrls(id: string): { diffuse: string; normal: string; roughness: string } {
  const base = `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${id}/${id}`;
  return {
    diffuse: `${base}_diff_1k.jpg`,
    normal: `${base}_nor_gl_1k.jpg`,
    roughness: `${base}_rough_1k.jpg`,
  };
}

const texLoader = new THREE.TextureLoader();
function loadPbrTexture(url: string, srgb: boolean, repeat: number): Promise<THREE.Texture> {
  return texLoader.loadAsync(url).then((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 16;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/**
 * Sharpen an existing material with a scanned PBR set. `detailOnly`
 * keeps the material's own diffuse/vertex tint and adds only normal +
 * roughness detail (terrain). Medium tier and up; failure = no-op.
 */
export async function applyRealisticTextureSet(
  material: THREE.MeshStandardMaterial,
  setId: string,
  tier: EnvDensityTier,
  opts: { repeat?: number; detailOnly?: boolean } = {},
): Promise<boolean> {
  if (tier === 'off' || tier === 'low') return false;
  if (!REALISTIC_TEXTURE_SETS.some((t) => t.id === setId)) return false;
  const urls = realisticTextureUrls(setId);
  const repeat = opts.repeat ?? 8;
  try {
    const [normal, roughness, diffuse] = await Promise.all([
      loadPbrTexture(urls.normal, false, repeat),
      loadPbrTexture(urls.roughness, false, repeat),
      opts.detailOnly ? Promise.resolve(null) : loadPbrTexture(urls.diffuse, true, repeat),
    ]);
    if (diffuse) material.map = diffuse;
    material.normalMap = normal;
    material.normalScale.set(1.1, 1.1);
    material.roughnessMap = roughness;
    material.envMapIntensity = Math.max(material.envMapIntensity, 0.55);
    material.needsUpdate = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * On-demand photorealistic prop (weapon/tool/furniture) as a grounded,
 * correctly-sized group for held items, forge/shop displays and racks.
 * Downloads only that model; null on failure/offline/unknown id.
 */
export async function loadRealisticProp(id: string): Promise<THREE.Group | null> {
  const model = MODEL_BY_ID.get(id);
  if (!model || model.source !== 'polyhaven') return null;
  const gltf = await loadEnvModel(id);
  if (!gltf) return null;
  const group = gltf.scene.clone(true) as THREE.Group;
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const scale = model.fit === 'length'
    ? model.height / Math.max(size.x, size.y, size.z)
    : model.height / Math.max(size.y, 0.001);
  const inner = new THREE.Group();
  inner.add(group);
  group.position.set(-centre.x, -box.min.y, -centre.z);
  inner.scale.setScalar(scale);
  inner.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const mat = m as THREE.MeshStandardMaterial;
      if (mat.map) { mat.map.colorSpace = THREE.SRGBColorSpace; mat.map.anisotropy = 16; }
      if (mat.normalMap) mat.normalMap.anisotropy = 16;
      mat.envMapIntensity = 0.65;
    }
  });
  const outer = new THREE.Group();
  outer.name = `realistic-prop-${id}`;
  outer.add(inner);
  return outer;
}

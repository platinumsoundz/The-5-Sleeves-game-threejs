// Digging, gardening, harvest tools and material crafting — shared design,
// identical in the Three.js game (src/game/gathering.ts) and the 3D game
// (src/gathering.js): same catalogue, prices, nodes and state shape.
// Keep the two modules in step; the pinned values in the tests/check
// script fail if they drift.
//
// Map safety is the core rule: digging and gathering happen ONLY at the
// designated nodes below (seeded in Blueprint A disc space, every one
// validated clear of roads, settlements and towers). There is no terrain
// mutation anywhere in this system — a dug hole is timed overlay state on
// its node and refills itself; roads, settlements and the map can never
// be broken. attemptDigAt() refuses every non-designated point.
//
// Canon guards: tools, crops and materials are ordinary field craft. No
// item grants a Sleeve or a domain; the four domains stay Wind, Water,
// Earth and Fire, Dark is a region / Darkness-spirit identity (never a
// domain), and Cipher is never a tool, crop or material. Animal skin is
// shed hide gathered with shears — wildlife is never hunted for loot.
// Prices are in-game scrap (3D) / Shards (Three.js) only; the currencies
// never convert to each other, credits or any paid balance.


import type { RarityId } from './rarity';

export type GatherToolKind = 'shovel' | 'hoe' | 'axe' | 'pickaxe' | 'sickle' | 'shears';
export type GatherCurrency = 'scrap' | 'shards';
export interface GatherToolDef {
  id: string; name: string; kind: GatherToolKind; rarity: RarityId; glyph: string;
  maxDurability: number; yieldBonus: number; priceScrap: number; priceShards: number;
  description: string;
}
export interface GatherMaterialDef {
  id: string; name: string; rarity: RarityId; glyph: string;
  sellScrap: number; sellShards: number; description: string;
}
export interface CropDef {
  id: string; name: string; seedId: string; rarity: RarityId; glyph: string;
  growSeconds: number; harvestTool: GatherToolKind;
  yieldFood?: string; yieldMaterial?: string; yieldCount: number; seedReturn: number;
  seedPriceScrap: number; seedPriceShards: number; seedPack: number; description: string;
}
export interface GatherFoodDef {
  id: string; name: string; rarity: RarityId; glyph: string;
  hunger: number; thirst: number; sellScrap: number; sellShards: number; description: string;
}
export interface GatherNode {
  id: string; kind: string; label: string; glyph: string; region: string;
  domain: string | null; x: number; z: number; u: number; v: number; radius: number;
  tool: GatherToolKind; cooldownSeconds: number; yieldMaterial: string | null;
}
export interface MappedGatherNode extends GatherNode {
  radiusMetres: number; distance?: number; cooldownSeconds: number;
  holeSeconds?: number; plotStage?: string | null; plotCrop?: CropDef | null;
  plotSecondsLeft?: number;
}
export interface GatherRecipeOutput {
  kind: 'material' | 'tool' | 'armour' | 'weapon'; id: string;
  count?: number; name?: string; attack?: number; defense?: number;
}
export interface GatherRecipe {
  id: string; name: string; rarity: RarityId; cost: Readonly<Record<string, number>>;
  output: GatherRecipeOutput; description: string;
}
export interface GatheringState {
  tools: Record<string, number>;
  materials: Record<string, number>;
  foods: Record<string, number>;
  plots: Record<string, { cropId: string; ageSeconds: number }>;
  holes: Record<string, number>;
  cooldowns: Record<string, number>;
  elapsed: number;
  totals: { dug: number; planted: number; harvested: number; gathered: number; crafted: number };
}
export interface GatherBounds { minX: number; maxX: number; minZ: number; maxZ: number }
export interface GatherResult {
  ok: boolean; reason: string; message: string;
  node?: GatherNode | null; crop?: CropDef | null; tool?: GatherToolDef;
  toolBroke?: boolean; yields?: Record<string, number>;
  cooldownSeconds?: number; stage?: string;
  recipe?: GatherRecipe | null; output?: GatherRecipeOutput;
  missing?: { id: string; name: string; need: number; have: number }[];
}

export const GATHERING_VERSION = 1;
export const MAX_GATHER_COUNT = 99;
// One in-game day on the shared world clock (world-atmosphere.js).
export const GATHER_DAY_SECONDS = 12 * 60;
export const DIG_HOLE_REFILL_SECONDS = 240;
// Blueprint A safety margins (disc r4600, settlements r2300, towers
// r3700, road width 72): no node may sit inside these.
export const GATHER_ROAD_CLEARANCE = 190;
export const GATHER_SETTLEMENT_CLEARANCE = 420;
export const GATHER_TOWER_CLEARANCE = 420;
export const GATHER_DISC_RADIUS = 4600;

const RARITY_ORDER: Record<RarityId, number> = Object.freeze({
  common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5
});

export const GATHER_TOOL_KINDS: readonly GatherToolKind[] = Object.freeze(
  ['shovel', 'hoe', 'axe', 'pickaxe', 'sickle', 'shears'] as GatherToolKind[]);

// Four tiers per tool kind. Higher rarity = more durability, +1 yield per
// tier step on gather nodes, and access to harder veins (ember ore needs
// a rare-or-better pickaxe). Starter kit (below) covers dig/plant/harvest
// from minute one; axe/pickaxe/shears are bought or crafted.
const TOOL_TIERS = Object.freeze([
  Object.freeze({ suffix: '', label: 'Field', rarity: 'common' as RarityId, durability: 40, priceScrap: 50, priceShards: 2 }),
  Object.freeze({ suffix: '-iron', label: 'Iron', rarity: 'uncommon' as RarityId, durability: 90, priceScrap: 160, priceShards: 5 }),
  Object.freeze({ suffix: '-towersteel', label: 'Towersteel', rarity: 'rare' as RarityId, durability: 180, priceScrap: 380, priceShards: 9 }),
  Object.freeze({ suffix: '-roadwarden', label: 'Roadwarden', rarity: 'epic' as RarityId, durability: 340, priceScrap: 720, priceShards: 14 })
]);
const TOOL_BASE: Record<GatherToolKind, { name: string; glyph: string; use: string }> = Object.freeze({
  shovel: Object.freeze({ name: 'Shovel', glyph: '⛏', use: 'Dig designated dig spots for stone, seeds and buried ore.' }),
  hoe: Object.freeze({ name: 'Hoe', glyph: '⌒', use: 'Till and plant designated garden plots.' }),
  axe: Object.freeze({ name: 'Axe', glyph: '🪓', use: 'Cut deadfall timber (living trees are left standing).' }),
  pickaxe: Object.freeze({ name: 'Pickaxe', glyph: '⚒', use: 'Break stone outcrops and ore veins.' }),
  sickle: Object.freeze({ name: 'Sickle', glyph: '☾', use: 'Harvest ripe garden crops.' }),
  shears: Object.freeze({ name: 'Shears', glyph: '✂', use: 'Clip cotton bolls and gather shed animal hide.' })
});

export const GATHER_TOOLS: readonly GatherToolDef[] = Object.freeze(GATHER_TOOL_KINDS.flatMap(kind =>
  TOOL_TIERS.map(tier => Object.freeze({
    id: `${kind}${tier.suffix}`,
    name: `${tier.label} ${TOOL_BASE[kind].name}`,
    kind,
    rarity: tier.rarity,
    glyph: TOOL_BASE[kind].glyph,
    maxDurability: tier.durability,
    yieldBonus: RARITY_ORDER[tier.rarity],
    priceScrap: tier.priceScrap,
    priceShards: tier.priceShards,
    description: TOOL_BASE[kind].use
  }))));

// Counted materials (never unique gear, never inventory slots). Seeds and
// finished leather/cloth live here too so one bag feeds every recipe.
export const GATHER_MATERIALS: readonly GatherMaterialDef[] = Object.freeze([
  Object.freeze({ id: 'timber', name: 'Timber', rarity: 'common', glyph: '▤', sellScrap: 8, sellShards: 1, description: 'Deadfall wood, cut and stacked. Handles, shafts and frames.' }),
  Object.freeze({ id: 'stone', name: 'Stone', rarity: 'common', glyph: '⬢', sellScrap: 6, sellShards: 1, description: 'Broken outcrop stone. Heads, weights and building fill.' }),
  Object.freeze({ id: 'iron-ore', name: 'Iron Ore', rarity: 'uncommon', glyph: '◆', sellScrap: 25, sellShards: 1, description: 'Workable iron from designated veins and deep dig spots.' }),
  Object.freeze({ id: 'ember-ore', name: 'Ember Ore', rarity: 'rare', glyph: '✦', sellScrap: 70, sellShards: 3, description: 'Heat-veined ore. Needs a Towersteel pickaxe or better to break free.' }),
  Object.freeze({ id: 'animal-skin', name: 'Animal Skin', rarity: 'common', glyph: '▱', sellScrap: 20, sellShards: 1, description: 'Shed hide gathered with shears. No animal is harmed for it.' }),
  Object.freeze({ id: 'cotton', name: 'Cotton', rarity: 'common', glyph: '❀', sellScrap: 12, sellShards: 1, description: 'Clipped cotton bolls, seeds picked out for replanting.' }),
  Object.freeze({ id: 'leather', name: 'Leather', rarity: 'uncommon', glyph: '▦', sellScrap: 45, sellShards: 2, description: 'Tanned shed hide, supple and road-tough.' }),
  Object.freeze({ id: 'cloth', name: 'Cloth', rarity: 'uncommon', glyph: '≋', sellScrap: 35, sellShards: 1, description: 'Woven cotton cloth for coats, wraps and linings.' }),
  Object.freeze({ id: 'grain-seed', name: 'Grain Seed', rarity: 'common', glyph: '·', sellScrap: 4, sellShards: 1, description: 'Road grain seed for a designated garden plot.' }),
  Object.freeze({ id: 'root-seed', name: 'Root Seed', rarity: 'common', glyph: '·', sellScrap: 5, sellShards: 1, description: 'Root vegetable seed. Slow, filling, worth the wait.' }),
  Object.freeze({ id: 'greens-seed', name: 'Greens Seed', rarity: 'common', glyph: '·', sellScrap: 4, sellShards: 1, description: 'Fast garden greens. A light meal with a drink in it.' }),
  Object.freeze({ id: 'cotton-seed', name: 'Cotton Seed', rarity: 'common', glyph: '·', sellScrap: 5, sellShards: 1, description: 'Cotton seed for cloth, not dinner.' })
]);

// Crops grow on in-game time (tickGathering dt; 720s = one day).
// Harvesting returns the food/material plus seed, so a plot sustains
// itself once started. Food feeds the existing hunger meter via
// eatGatheredFood, exactly like cooked fish.
export const CROPS: readonly CropDef[] = Object.freeze([
  Object.freeze({
    id: 'road-grain', name: 'Road Grain', seedId: 'grain-seed', rarity: 'common',
    glyph: '♆', growSeconds: GATHER_DAY_SECONDS, harvestTool: 'sickle',
    yieldFood: 'grain-cake', yieldCount: 3, seedReturn: 1,
    seedPriceScrap: 15, seedPriceShards: 1, seedPack: 3,
    description: 'One in-game day from seed to grain cakes.'
  }),
  Object.freeze({
    id: 'root-veg', name: 'Root Vegetables', seedId: 'root-seed', rarity: 'common',
    glyph: '⬣', growSeconds: Math.round(GATHER_DAY_SECONDS * 1.5), harvestTool: 'sickle',
    yieldFood: 'roasted-roots', yieldCount: 2, seedReturn: 1,
    seedPriceScrap: 20, seedPriceShards: 1, seedPack: 3,
    description: 'A day and a half underground; the most filling garden food.'
  }),
  Object.freeze({
    id: 'garden-greens', name: 'Garden Greens', seedId: 'greens-seed', rarity: 'common',
    glyph: '❧', growSeconds: Math.round(GATHER_DAY_SECONDS * 0.75), harvestTool: 'sickle',
    yieldFood: 'garden-greens', yieldCount: 3, seedReturn: 1,
    seedPriceScrap: 12, seedPriceShards: 1, seedPack: 3,
    description: 'Fast greens; light food that also wets the mouth.'
  }),
  Object.freeze({
    id: 'cotton-plant', name: 'Cotton Plant', seedId: 'cotton-seed', rarity: 'common',
    glyph: '❀', growSeconds: Math.round(GATHER_DAY_SECONDS * 1.25), harvestTool: 'shears',
    yieldMaterial: 'cotton', yieldCount: 3, seedReturn: 1,
    seedPriceScrap: 18, seedPriceShards: 1, seedPack: 3,
    description: 'Grow your own cloth: clip with shears (a sickle works too).'
  })
]);

export const GATHER_FOODS: readonly GatherFoodDef[] = Object.freeze([
  Object.freeze({ id: 'grain-cake', name: 'Grain Cake', rarity: 'common', glyph: '▣', hunger: 34, thirst: 0, sellScrap: 16, sellShards: 1, description: 'Baked road grain. Honest travelling food you grew yourself.' }),
  Object.freeze({ id: 'roasted-roots', name: 'Roasted Roots', rarity: 'uncommon', glyph: '◍', hunger: 52, thirst: 4, sellScrap: 28, sellShards: 1, description: 'Slow roots roasted through. A proper meal.' }),
  Object.freeze({ id: 'garden-greens', name: 'Garden Greens', rarity: 'common', glyph: '❧', hunger: 24, thirst: 10, sellScrap: 14, sellShards: 1, description: 'Fresh greens, still cool from the plot.' })
]);

// ---- Designated nodes (Blueprint A disc space) -----------------------
// Spoke bearings clockwise from north; Dark is a region, domain null.
const SPOKES = Object.freeze([
  Object.freeze({ region: 'wind', label: 'Wind', bearingDeg: 0, domain: 'wind' }),
  Object.freeze({ region: 'water', label: 'Water', bearingDeg: 72, domain: 'water' }),
  Object.freeze({ region: 'earth', label: 'Earth', bearingDeg: 144, domain: 'earth' }),
  Object.freeze({ region: 'fire', label: 'Fire', bearingDeg: 216, domain: 'fire' }),
  Object.freeze({ region: 'dark', label: 'Dark', bearingDeg: 288, domain: null })
]);
const SETTLEMENT_POINTS = Object.freeze([
  Object.freeze({ id: 'centre', x: 0, z: 0 }),
  ...SPOKES.map(spoke => {
    const rad = spoke.bearingDeg * Math.PI / 180;
    return Object.freeze({
      id: `${spoke.region}-settlement`,
      x: Math.round(Math.sin(rad) * 2300), z: Math.round(-Math.cos(rad) * 2300)
    });
  })
]);
const TOWER_POINTS = Object.freeze(SPOKES.map(spoke => {
  const rad = spoke.bearingDeg * Math.PI / 180;
  return Object.freeze({
    id: `${spoke.region}-tower`,
    x: Math.round(Math.sin(rad) * 3700), z: Math.round(-Math.cos(rad) * 3700)
  });
}));

// Is a Blueprint A point clear of everything that must never be dug?
// Roads are the five centre->tower spokes (width 72 + margin).
export function gatheringSafetyAt(point: { x: number; z: number } | null | undefined): { safe: boolean; reason: string; nearId?: string } {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) {
    return { safe: false, reason: 'invalid-point' };
  }
  if (Math.hypot(point.x, point.z) > GATHER_DISC_RADIUS) {
    return { safe: false, reason: 'outside-map' };
  }
  for (const settlement of SETTLEMENT_POINTS) {
    if (Math.hypot(point.x - settlement.x, point.z - settlement.z)
      < GATHER_SETTLEMENT_CLEARANCE) {
      return { safe: false, reason: 'settlement', nearId: settlement.id };
    }
  }
  for (const tower of TOWER_POINTS) {
    if (Math.hypot(point.x - tower.x, point.z - tower.z) < GATHER_TOWER_CLEARANCE) {
      return { safe: false, reason: 'tower', nearId: tower.id };
    }
  }
  for (const spoke of SPOKES) {
    const rad = spoke.bearingDeg * Math.PI / 180;
    const ux = Math.sin(rad); const uz = -Math.cos(rad);
    const along = Math.max(0, Math.min(3700, point.x * ux + point.z * uz));
    const distance = Math.hypot(point.x - ux * along, point.z - uz * along);
    if (distance < GATHER_ROAD_CLEARANCE) {
      return { safe: false, reason: 'road', nearId: `road-${spoke.region}` };
    }
  }
  return { safe: true, reason: 'clear' };
}

// Node kinds: tool needed, base yield, regrow/refill cooldown. Garden
// plots have no cooldown — their state is the crop growing in them.
export const GATHER_NODE_KINDS = Object.freeze({
  'dig-spot': Object.freeze({ label: 'Dig Spot', glyph: '⛏', tool: 'shovel', cooldownSeconds: DIG_HOLE_REFILL_SECONDS }),
  'garden-plot': Object.freeze({ label: 'Garden Plot', glyph: '❧', tool: 'hoe', cooldownSeconds: 0 }),
  'deadfall-timber': Object.freeze({ label: 'Deadfall Timber', glyph: '▤', tool: 'axe', cooldownSeconds: 600 }),
  'stone-outcrop': Object.freeze({ label: 'Stone Outcrop', glyph: '⬢', tool: 'pickaxe', cooldownSeconds: 600 }),
  'ore-vein': Object.freeze({ label: 'Ore Vein', glyph: '◆', tool: 'pickaxe', cooldownSeconds: 900 }),
  'cotton-patch': Object.freeze({ label: 'Cotton Patch', glyph: '❀', tool: 'shears', cooldownSeconds: 480 }),
  'shed-hide': Object.freeze({ label: 'Shed Hide', glyph: '▱', tool: 'shears', cooldownSeconds: 900 })
});

// Ring/offset per kind: offset from the spoke bearing keeps every node
// hundreds of units clear of its road; rings avoid the settlement ring.
const NODE_LAYOUT = Object.freeze([
  Object.freeze({ kind: 'dig-spot', ring: 950, offsetDeg: 20 }),
  Object.freeze({ kind: 'garden-plot', ring: 1750, offsetDeg: -20 }),
  Object.freeze({ kind: 'garden-plot', ring: 1750, offsetDeg: 24 }),
  Object.freeze({ kind: 'deadfall-timber', ring: 1450, offsetDeg: 22 }),
  Object.freeze({ kind: 'stone-outcrop', ring: 2850, offsetDeg: -20 }),
  Object.freeze({ kind: 'ore-vein', ring: 3250, offsetDeg: 20 }),
  Object.freeze({ kind: 'cotton-patch', ring: 1150, offsetDeg: -22 }),
  Object.freeze({ kind: 'shed-hide', ring: 2050, offsetDeg: 21 })
]);

function buildNodes(): GatherNode[] {
  const nodes: GatherNode[] = [];
  const regions = [
    // Centre nodes hug the midway bearing between the Wind and Water
    // roads at modest rings, clear of the Training Yard and both roads.
    { region: 'centre', label: 'Centre', bearingDeg: 36, domain: null, ringScale: 0 },
    ...SPOKES.map(spoke => ({ ...spoke, ringScale: 1 }))
  ];
  for (const region of regions) {
    NODE_LAYOUT.forEach((layout, index) => {
      const ring = region.ringScale === 0
        ? 780 + index * 115
        : Math.round(layout.ring * region.ringScale);
      const offsetDeg = region.ringScale === 0
        ? (index % 2 === 0 ? 10 : -10) : layout.offsetDeg;
      const bearing = (region.bearingDeg + offsetDeg) * Math.PI / 180;
      const x = Math.round(Math.sin(bearing) * ring);
      const z = Math.round(-Math.cos(bearing) * ring);
      const kindDef = GATHER_NODE_KINDS[layout.kind];
      nodes.push(Object.freeze({
        id: `${region.region}-${layout.kind}-${index + 1}`,
        kind: layout.kind,
        label: `${region.label} ${kindDef.label}`,
        glyph: kindDef.glyph,
        region: region.region,
        domain: region.domain,
        x, z,
        u: x / GATHER_DISC_RADIUS,
        v: z / GATHER_DISC_RADIUS,
        radius: 0.045,
        tool: kindDef.tool,
        cooldownSeconds: kindDef.cooldownSeconds,
        // Fire veins run ember-hot; every other vein is iron.
        yieldMaterial: layout.kind === 'ore-vein'
          ? (region.region === 'fire' ? 'ember-ore' : 'iron-ore')
          : layout.kind === 'deadfall-timber' ? 'timber'
            : layout.kind === 'stone-outcrop' ? 'stone'
              : layout.kind === 'cotton-patch' ? 'cotton'
                : layout.kind === 'shed-hide' ? 'animal-skin' : null
      }));
    });
  }
  return Object.freeze(nodes) as GatherNode[];
}

export const GATHER_NODES: readonly GatherNode[] = buildNodes();

// ---- Crafting ---------------------------------------------------------
// Material -> material / tool recipes apply inside this module. Armour
// and weapon recipes output EXISTING gear ids (the 3D inventory catalogue
// / Three.js upgrade list share these ids) — the host grants the item and
// must pre-check ownership/space; craftGathering refuses an owned output
// before consuming anything, so materials are never eaten by a duplicate.
export const GATHER_RECIPES: readonly GatherRecipe[] = Object.freeze([
  Object.freeze({ id: 'tan-leather', name: 'Tan Leather', rarity: 'uncommon', cost: Object.freeze({ 'animal-skin': 2 }), output: Object.freeze({ kind: 'material', id: 'leather', count: 1 }), description: 'Two shed hides tanned into one road-tough leather.' }),
  Object.freeze({ id: 'weave-cloth', name: 'Weave Cloth', rarity: 'uncommon', cost: Object.freeze({ cotton: 3 }), output: Object.freeze({ kind: 'material', id: 'cloth', count: 1 }), description: 'Three cotton clips woven into one length of cloth.' }),
  Object.freeze({ id: 'craft-axe', name: 'Craft Field Axe', rarity: 'common', cost: Object.freeze({ timber: 3, stone: 2 }), output: Object.freeze({ kind: 'tool', id: 'axe' }), description: 'A stone-headed deadfall axe. Or buy a better one.' }),
  Object.freeze({ id: 'craft-pickaxe', name: 'Craft Field Pickaxe', rarity: 'common', cost: Object.freeze({ timber: 3, stone: 3 }), output: Object.freeze({ kind: 'tool', id: 'pickaxe' }), description: 'A stone pick for outcrops and iron veins.' }),
  Object.freeze({ id: 'craft-shears', name: 'Craft Field Shears', rarity: 'common', cost: Object.freeze({ timber: 2, stone: 2 }), output: Object.freeze({ kind: 'tool', id: 'shears' }), description: 'Knapped shears for cotton and shed hide.' }),
  Object.freeze({ id: 'craft-iron-shovel', name: 'Craft Iron Shovel', rarity: 'uncommon', cost: Object.freeze({ timber: 2, 'iron-ore': 3 }), output: Object.freeze({ kind: 'tool', id: 'shovel-iron' }), description: 'Iron blade, timber shaft: digs deeper, lasts longer.' }),
  Object.freeze({ id: 'craft-iron-pickaxe', name: 'Craft Iron Pickaxe', rarity: 'uncommon', cost: Object.freeze({ timber: 2, 'iron-ore': 4 }), output: Object.freeze({ kind: 'tool', id: 'pickaxe-iron' }), description: 'Iron pick; ember veins still want Towersteel.' }),
  Object.freeze({ id: 'craft-cloth-vest', name: 'Sew Patched Vest', rarity: 'common', cost: Object.freeze({ cloth: 2 }), output: Object.freeze({ kind: 'armour', id: 'patched-vest', name: 'PATCHED VEST', defense: 3 }), description: 'Layered cloth armour, sewn from your own cotton.' }),
  Object.freeze({ id: 'craft-leather-coat', name: 'Sew Filter Coat', rarity: 'uncommon', cost: Object.freeze({ leather: 2, cloth: 1 }), output: Object.freeze({ kind: 'armour', id: 'filter-coat', name: 'FILTER COAT', defense: 5 }), description: 'Leather and cloth weatherproof coat with filter pockets.' }),
  Object.freeze({ id: 'craft-guardian-plate', name: 'Forge Guardian Plate', rarity: 'epic', cost: Object.freeze({ leather: 3, 'iron-ore': 4, 'ember-ore': 1 }), output: Object.freeze({ kind: 'armour', id: 'guardian-plate', name: 'GUARDIAN PLATE', defense: 10 }), description: 'Ember-forged plate over tanned leather. Serious protection.' }),
  Object.freeze({ id: 'craft-bokken', name: 'Shape Training Bokken', rarity: 'common', cost: Object.freeze({ timber: 4 }), output: Object.freeze({ kind: 'weapon', id: 'training-bokken', name: 'TRAINING BOKKEN', attack: 3 }), description: 'Shaped hardwood practice sword from deadfall timber.' }),
  Object.freeze({ id: 'craft-katana', name: 'Forge Field Katana', rarity: 'rare', cost: Object.freeze({ 'iron-ore': 5, timber: 2, leather: 1 }), output: Object.freeze({ kind: 'weapon', id: 'field-katana', name: 'FIELD KATANA', attack: 7 }), description: 'Iron blade, timber grip core, leather wrap.' }),
  Object.freeze({ id: 'craft-honed-katana', name: 'Forge Honed Katana', rarity: 'epic', cost: Object.freeze({ 'ember-ore': 2, 'iron-ore': 3, leather: 1 }), output: Object.freeze({ kind: 'weapon', id: 'honed-katana', name: 'HONED KATANA', attack: 10 }), description: 'Ember-ore edge that sings a little when it moves.' })
]);

const TOOL_BY_ID = new Map(GATHER_TOOLS.map(tool => [tool.id, tool]));
const MATERIAL_BY_ID = new Map(GATHER_MATERIALS.map(material => [material.id, material]));
const CROP_BY_ID = new Map(CROPS.map(crop => [crop.id, crop]));
const FOOD_BY_ID = new Map(GATHER_FOODS.map(food => [food.id, food]));
const NODE_BY_ID = new Map(GATHER_NODES.map(node => [node.id, node]));
const RECIPE_BY_ID = new Map(GATHER_RECIPES.map(recipe => [recipe.id, recipe]));

export function gatherToolById(id: string) { return TOOL_BY_ID.get(id) || null; }
export function gatherMaterialById(id: string) { return MATERIAL_BY_ID.get(id) || null; }
export function cropById(id: string | null | undefined) { return (id && CROP_BY_ID.get(id)) || null; }
export function gatherFoodById(id: string) { return FOOD_BY_ID.get(id) || null; }
export function gatherNodeById(id: string) { return NODE_BY_ID.get(id) || null; }
export function gatherRecipeById(id: string) { return RECIPE_BY_ID.get(id) || null; }

// Starter kit: dig, plant and harvest work from the first minute in new
// and migrated saves alike; timber/stone enough to craft a first axe.
export function emptyGathering(): GatheringState {
  return {
    tools: { shovel: 40, hoe: 40, sickle: 40 },
    materials: { timber: 3, stone: 2, 'grain-seed': 3, 'greens-seed': 2 },
    foods: {},
    plots: {},
    holes: {},
    cooldowns: {},
    elapsed: 0,
    totals: { dug: 0, planted: 0, harvested: 0, gathered: 0, crafted: 0 }
  };
}

const cleanCount = (value: unknown): number => {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) && number > 0
    ? Math.min(MAX_GATHER_COUNT, number) : 0;
};
const cleanCounts = (raw: unknown, catalogue: readonly { id: string }[]): Record<string, number> => {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const row of catalogue) {
    const count = cleanCount((raw as Record<string, unknown>)[row.id]);
    if (count > 0) out[row.id] = count;
  }
  return out;
};

export function sanitizeGathering(rawInput: unknown): GatheringState {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) return emptyGathering();
  const raw = rawInput as Record<string, unknown>;
  const state = emptyGathering();
  state.tools = {};
  if (raw.tools && typeof raw.tools === 'object' && !Array.isArray(raw.tools)) {
    for (const tool of GATHER_TOOLS) {
      if (!(tool.id in raw.tools)) continue;
      const durability = Math.floor(Number((raw.tools as Record<string, unknown>)[tool.id]));
      if (Number.isFinite(durability)) {
        state.tools[tool.id] = Math.max(0, Math.min(tool.maxDurability, durability));
      }
    }
  }
  state.materials = cleanCounts(raw.materials, GATHER_MATERIALS);
  state.foods = cleanCounts(raw.foods, GATHER_FOODS);
  state.plots = {};
  if (raw.plots && typeof raw.plots === 'object' && !Array.isArray(raw.plots)) {
    for (const [nodeId, plot] of Object.entries(raw.plots)) {
      const node = NODE_BY_ID.get(nodeId);
      const crop = plot && typeof plot === 'object' ? CROP_BY_ID.get((plot as { cropId?: string }).cropId || '') : null;
      if (!node || node.kind !== 'garden-plot' || !crop) continue;
      const age = Number((plot as { ageSeconds?: unknown }).ageSeconds);
      state.plots[nodeId] = {
        cropId: crop.id,
        ageSeconds: Number.isFinite(age)
          ? Math.max(0, Math.min(crop.growSeconds, age)) : 0
      };
    }
  }
  state.holes = {};
  state.cooldowns = {};
  for (const [field, kind] of [['holes', 'dig-spot'], ['cooldowns', null]] as [keyof GatheringState, string | null][]) {
    const source = (raw as Record<string, unknown>)[field];
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    for (const [nodeId, value] of Object.entries(source)) {
      const node = NODE_BY_ID.get(nodeId);
      const left = Number(value);
      if (!node || (kind && node.kind !== kind) || !Number.isFinite(left) || left <= 0) continue;
      (state[field] as Record<string, number>)[nodeId] = Math.min(
        kind ? DIG_HOLE_REFILL_SECONDS : node.cooldownSeconds || DIG_HOLE_REFILL_SECONDS, left);
    }
  }
  const elapsed = Number(raw.elapsed);
  state.elapsed = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0;
  state.totals = { dug: 0, planted: 0, harvested: 0, gathered: 0, crafted: 0 };
  if (raw.totals && typeof raw.totals === 'object' && !Array.isArray(raw.totals)) {
    for (const key of Object.keys(state.totals) as (keyof GatheringState['totals'])[]) {
      const value = Math.floor(Number((raw.totals as Record<string, unknown>)[key]));
      state.totals[key] = Number.isFinite(value) && value > 0 ? value : 0;
    }
  }
  return state;
}

export function gatheringSnapshot(state: GatheringState): GatheringState {
  return sanitizeGathering(state);
}

// Best unbroken tool of a kind (highest rarity, then most durability).
export function bestGatherTool(state: GatheringState, kind: GatherToolKind): { tool: GatherToolDef; durability: number } | null {
  let best: { tool: GatherToolDef; durability: number } | null = null;
  for (const [id, durability] of Object.entries(state.tools || {})) {
    const tool = TOOL_BY_ID.get(id);
    if (!tool || tool.kind !== kind || !(durability > 0)) continue;
    if (!best || RARITY_ORDER[tool.rarity] > RARITY_ORDER[best.tool.rarity]
      || (tool.rarity === best.tool.rarity && durability > best.durability)) {
      best = { tool, durability };
    }
  }
  return best;
}

export function addGatherMaterial(state: GatheringState, id: string, count = 1): number {
  if (!MATERIAL_BY_ID.has(id)) return 0;
  const amount = Math.max(0, Math.floor(Number(count) || 0));
  const current = cleanCount(state.materials[id]);
  const next = Math.min(MAX_GATHER_COUNT, current + amount);
  if (next > 0) state.materials[id] = next;
  return next - current;
}

function addFood(state: GatheringState, id: string, count: number): number {
  if (!FOOD_BY_ID.has(id)) return 0;
  const current = cleanCount(state.foods[id]);
  const next = Math.min(MAX_GATHER_COUNT, current + Math.max(0, Math.floor(count) || 0));
  if (next > 0) state.foods[id] = next;
  return next - current;
}

// Wear the best tool of a kind by one use. Returns the tool used (and
// whether it just broke) or null when no unbroken tool is carried.
function wearTool(state: GatheringState, kind: GatherToolKind) {
  const best = bestGatherTool(state, kind);
  if (!best) return null;
  state.tools[best.tool.id] = Math.max(0, best.durability - 1);
  return { tool: best.tool, durability: state.tools[best.tool.id], broke: state.tools[best.tool.id] <= 0 };
}

const priceOf = (row: GatherToolDef, currency: GatherCurrency) => (currency === 'shards' ? row.priceShards : row.priceScrap);

const cleanMultiplier = (value: number) =>
  (Number.isFinite(value) && value > 0 ? value : 1);
// Till rounding identical to moralityTillPrice: round(base * multiplier).
const tillRound = (base: number, multiplier: number) =>
  Math.max(1, Math.round(base * cleanMultiplier(multiplier)));

// Single quote source for display AND charge (repair included): an
// owned-but-damaged tool repairs for the missing share of its
// catalogue price, then the morality/region till multiplier applies
// with till rounding once — display price is the debit. In-game
// currency only, never a paid balance.
export function gatherToolQuote(state: GatheringState, id: string, { currency = 'scrap', priceMultiplier = 1 }: { currency?: GatherCurrency; priceMultiplier?: number } = {}) {
  const tool = gatherToolById(id);
  if (!tool) return null;
  const owned = id in (state.tools || {});
  const durability = owned ? state.tools[id] : 0;
  const fullPrice = priceOf(tool, currency);
  const isRepair = owned && durability < tool.maxDurability;
  const basePrice = isRepair
    ? Math.max(1, Math.ceil(fullPrice * (1 - durability / tool.maxDurability)))
    : fullPrice;
  const price = owned && !isRepair ? 0 : tillRound(basePrice, priceMultiplier);
  const unit = currency === 'shards' ? 'Shards' : 'cash';
  return Object.freeze({
    tool, owned, durability, maxDurability: tool.maxDurability,
    currency, fullPrice, basePrice, isRepair, price,
    priceMultiplier: cleanMultiplier(priceMultiplier),
    paidBalance: false, minTargetPx: 44,
    label: owned && !isRepair ? `◆ Owned · full durability`
      : isRepair ? `◆ Repair · ${price} ${unit}` : `◆ Buy · ${price} ${unit}`
  });
}

// Cap-aware pack quote (3D parity): near the bag cap only part of a
// seed pack fits, so the quote sells (and prices) just that part —
// pro-rated from the pack base, till-rounded once — instead of
// charging full pack price for the 1 that fits. At the cap nothing
// is for sale (price 0). Display price is the debit.
export function seedQuote(state: GatheringState, cropId: string, { currency = 'scrap', priceMultiplier = 1 }: { currency?: GatherCurrency; priceMultiplier?: number } = {}) {
  const crop = cropById(cropId);
  if (!crop) return null;
  const basePrice = currency === 'shards' ? crop.seedPriceShards : crop.seedPriceScrap;
  const carried = cleanCount(state?.materials?.[crop.seedId]);
  const room = Math.max(0, MAX_GATHER_COUNT - carried);
  const added = Math.min(crop.seedPack, room);
  const full = added <= 0;
  const partial = !full && added < crop.seedPack;
  const price = full ? 0
    : tillRound(basePrice * added / crop.seedPack, priceMultiplier);
  const unit = currency === 'shards' ? 'Shards' : 'cash';
  return Object.freeze({
    crop, currency, basePrice, price, carried, room, added, full, partial,
    packCount: crop.seedPack, maxCount: MAX_GATHER_COUNT,
    priceMultiplier: cleanMultiplier(priceMultiplier),
    paidBalance: false, minTargetPx: 44,
    label: full ? `◆ Bag full · ${carried}/${MAX_GATHER_COUNT}`
      : partial ? `◆ Buy ${added} of seed pack ${crop.seedPack} (bag nearly full) · ${price} ${unit}`
        : `◆ Buy seed pack · ${price} ${unit}`
  });
}

// Shop purchase via gatherToolQuote (repair = re-buy at the missing
// share). Host deducts `cost` (== quote.price); durability is only
// restored after the balance gate, and the host must roll it back if
// that debit somehow fails.
export function purchaseGatherTool(state: GatheringState, id: string, { currency = 'scrap', balance = 0, priceMultiplier = 1 }: { currency?: GatherCurrency; balance?: number; priceMultiplier?: number } = {}) {
  const quote = gatherToolQuote(state, id, { currency, priceMultiplier });
  if (!quote) return { ok: false, reason: 'unknown-tool', tool: null, cost: 0 };
  const { tool } = quote;
  if (quote.owned && !quote.isRepair) {
    return { ok: false, reason: 'already-owned', tool, cost: 0, quote };
  }
  const cost = quote.price;
  if (!(Number(balance) >= cost)) {
    return { ok: false, reason: 'not-enough-currency', tool, cost, quote };
  }
  state.tools[id] = tool.maxDurability;
  return {
    ok: true, reason: quote.isRepair ? 'repaired' : 'purchased',
    tool, cost, quote
  };
}

export function purchaseSeed(state: GatheringState, cropId: string, { currency = 'scrap', balance = 0, priceMultiplier = 1 }: { currency?: GatherCurrency; balance?: number; priceMultiplier?: number } = {}) {
  const quote = seedQuote(state, cropId, { currency, priceMultiplier });
  if (!quote) return { ok: false, reason: 'unknown-crop', crop: null, cost: 0, added: 0 };
  const { crop } = quote;
  const cost = quote.price;
  if (quote.full) {
    return { ok: false, reason: 'bag-full', crop, cost: 0, added: 0, quote };
  }
  if (!(Number(balance) >= cost)) {
    return { ok: false, reason: 'not-enough-currency', crop, cost, added: 0, quote };
  }
  // Grant exactly what the (possibly partial-pack) quote priced.
  const added = addGatherMaterial(state, crop.seedId, quote.added);
  return { ok: true, reason: 'purchased', crop, cost, added, quote };
}

// Sell one gathered material or garden food back to the shop.
export function sellGatheringItem(state: GatheringState, id: string) {
  const material = gatherMaterialById(id);
  const food = material ? null : gatherFoodById(id);
  const row = material || food;
  if (!row) return { ok: false, reason: 'unknown-item', item: null, sellScrap: 0, sellShards: 0 };
  const bag = material ? state.materials : state.foods;
  if (!(bag[id] > 0)) {
    return { ok: false, reason: 'none-carried', item: row, sellScrap: 0, sellShards: 0 };
  }
  bag[id] -= 1;
  if (bag[id] <= 0) delete bag[id];
  return {
    ok: true, reason: 'sold', item: row,
    sellScrap: row.sellScrap, sellShards: row.sellShards,
    message: `Sold ${row.name}.`
  };
}

export function eatGatheredFood(state: GatheringState, id: string, hunger = 0) {
  const food = gatherFoodById(id);
  if (!food || !(state.foods[id] > 0)) {
    return { ok: false, reason: 'none-carried', food, hungerGain: 0, thirstGain: 0, message: 'No garden food carried.' };
  }
  const hungerGain = Math.min(food.hunger, Math.max(0, 100 - (Number(hunger) || 0)));
  if (hungerGain <= 0 && food.thirst <= 0) {
    return { ok: false, reason: 'already-full', food, hungerGain: 0, thirstGain: 0, message: `Already full — save the ${food.name}.` };
  }
  state.foods[id] -= 1;
  if (state.foods[id] <= 0) delete state.foods[id];
  return {
    ok: true, reason: 'eaten', food, hungerGain, thirstGain: food.thirst,
    message: `Ate ${food.name} (+${Math.round(hungerGain)} hunger).`
  };
}

// Map a node onto a game's local playable bounds (same projection as
// survival sources, so both games place nodes identically).
export function mapGatherNode(node: GatherNode, bounds: GatherBounds): MappedGatherNode {
  const { minX, maxX, minZ, maxZ } = bounds;
  const x = minX + ((node.u + 1) / 2) * (maxX - minX);
  const z = minZ + ((node.v + 1) / 2) * (maxZ - minZ);
  const scale = ((maxX - minX) + (maxZ - minZ)) / 4;
  return { ...node, x, z, radiusMetres: Math.max(2.4, node.radius * scale) };
}

export function plotStage(plot: { cropId: string; ageSeconds: number } | null | undefined): string {
  if (!plot) return 'empty';
  const crop = CROP_BY_ID.get(plot.cropId);
  if (!crop) return 'empty';
  const ratio = plot.ageSeconds / crop.growSeconds;
  if (ratio >= 1) return 'ready';
  if (ratio >= 0.66) return 'growing';
  if (ratio >= 0.33) return 'sprouting';
  return 'seeded';
}

export function plotView(state: GatheringState, nodeId: string) {
  const node = gatherNodeById(nodeId);
  if (!node || node.kind !== 'garden-plot') return null;
  const plot = state.plots[nodeId] || null;
  const crop = plot ? cropById(plot.cropId) : null;
  return {
    node, plot, crop, stage: plotStage(plot),
    secondsLeft: crop ? Math.max(0, crop.growSeconds - plot.ageSeconds) : 0
  };
}

export function nearestGatherNode(state: GatheringState, position: { x: number; z: number } | null | undefined, bounds: GatherBounds, maxDistance = Infinity): MappedGatherNode | null {
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return null;
  let nearest: MappedGatherNode | null = null;
  for (const node of GATHER_NODES) {
    const mapped = mapGatherNode(node, bounds);
    const distance = Math.hypot(position.x - mapped.x, position.z - mapped.z);
    const limit = Math.min(mapped.radiusMetres,
      Number.isFinite(maxDistance) ? maxDistance : mapped.radiusMetres);
    if (distance > limit || (nearest && distance >= (nearest.distance ?? Infinity))) continue;
    const view = node.kind === 'garden-plot' ? plotView(state, node.id) : null;
    nearest = {
      ...mapped, distance,
      cooldownSeconds: state.cooldowns[node.id] || 0,
      holeSeconds: state.holes[node.id] || 0,
      plotStage: view?.stage || null,
      plotCrop: view?.crop || null,
      plotSecondsLeft: view?.secondsLeft || 0
    };
  }
  return nearest;
}

const clampRng = (value: number) => (Number.isFinite(value)
  ? Math.min(Math.max(value, 0), 0.999999999) : 0);

// Use a designated node: dig, plant, harvest or gather. Every refusal
// leaves state untouched (no tool wear, no seed spent).
export function useGatherNode(state: GatheringState, nodeId: string, { cropId = null, rng = Math.random }: { cropId?: string | null; rng?: () => number } = {}): GatherResult {
  const node = gatherNodeById(nodeId);
  if (!node) return { ok: false, reason: 'unknown-node', node: null, message: 'Nothing to gather here.' };
  const safety = gatheringSafetyAt(node);
  if (!safety.safe) {
    // Defensive: authored nodes all pass; a forged node never digs.
    return { ok: false, reason: 'protected-ground', node, message: 'Protected ground — the map is never dug here.' };
  }
  const roll = () => clampRng(typeof rng === 'function' ? rng() : NaN);

  if (node.kind === 'garden-plot') return usePlot(state, node, cropId);

  const cooldown = state.cooldowns[node.id] || 0;
  if (cooldown > 0) {
    return {
      ok: false, reason: node.kind === 'dig-spot' ? 'hole-refilling' : 'regrowing',
      node, cooldownSeconds: cooldown,
      message: node.kind === 'dig-spot'
        ? `The hole is refilling (${Math.ceil(cooldown)}s) — the ground settles itself.`
        : `${node.label} needs time to recover (${Math.ceil(cooldown)}s).`
    };
  }

  // Cotton and shed hide take shears or a sickle; everything else its tool.
  const toolKinds: GatherToolKind[] = (node.kind === 'cotton-patch' || node.kind === 'shed-hide')
    ? ['shears', 'sickle'] : [node.tool];
  const held = toolKinds.map(kind => bestGatherTool(state, kind)).find(Boolean);
  if (!held) {
    const wanted = toolKinds.map(kind => TOOL_BASE[kind].name.toLowerCase()).join(' or ');
    return { ok: false, reason: 'missing-tool', node, message: `You need a ${wanted} for the ${node.label.toLowerCase()} — buy or craft one in the shop.` };
  }
  if (node.yieldMaterial === 'ember-ore' && RARITY_ORDER[held.tool.rarity] < RARITY_ORDER.rare) {
    return { ok: false, reason: 'tool-too-weak', node, message: 'Ember ore needs a Towersteel pickaxe or better.' };
  }
  // Bag-full refusal BEFORE tool wear/cooldown/totals (3D parity):
  // if every yield this node could grant is at the carry cap,
  // working it would wear the tool and start the regrow timer for
  // zero gain. Any one yield with room still works the node.
  const possibleYields = node.kind === 'dig-spot'
    ? ['stone', 'grain-seed', 'root-seed', 'greens-seed', 'cotton-seed',
      'iron-ore', 'ember-ore']
    : [node.yieldMaterial!,
      ...(node.kind === 'cotton-patch' ? ['cotton-seed'] : []),
      ...(node.kind === 'ore-vein' && node.region === 'dark'
        ? ['ember-ore'] : [])];
  if (possibleYields.every(id => cleanCount(state.materials[id]) >= MAX_GATHER_COUNT)) {
    return {
      ok: false, reason: 'bag-full', node,
      message: `Your bag cannot hold more from the ${node.label.toLowerCase()} (${MAX_GATHER_COUNT}/${MAX_GATHER_COUNT}) — sell or use some first. Nothing was gathered.`
    };
  }

  const worn = wearTool(state, held.tool.kind)!;
  const bonus = worn.tool.yieldBonus;
  const yields: Record<string, number> = {};
  const grant = (id: string, count: number) => {
    const added = addGatherMaterial(state, id, count);
    if (added > 0) yields[id] = (yields[id] || 0) + added;
  };

  if (node.kind === 'dig-spot') {
    grant('stone', 2 + bonus);
    if (roll() < 0.55) grant(['grain-seed', 'root-seed', 'greens-seed', 'cotton-seed'][Math.floor(roll() * 4)], 1);
    if (roll() < 0.3) grant('iron-ore', 1);
    if (roll() < 0.08) grant('ember-ore', 1);
    state.holes[node.id] = DIG_HOLE_REFILL_SECONDS;
    state.totals.dug += 1;
  } else {
    const base = node.kind === 'ore-vein' ? 2 : 3;
    grant(node.yieldMaterial!, base + bonus);
    if (node.kind === 'cotton-patch') grant('cotton-seed', 1);
    if (node.kind === 'ore-vein' && node.region === 'dark' && roll() < 0.25) grant('ember-ore', 1);
    state.totals.gathered += 1;
  }
  state.cooldowns[node.id] = node.cooldownSeconds;

  const gained = Object.entries(yields)
    .map(([id, count]) => `${count} ${gatherMaterialById(id)?.name || id}`).join(', ');
  return {
    ok: true, reason: node.kind === 'dig-spot' ? 'dug' : 'gathered', node,
    yields, tool: worn.tool, toolBroke: worn.broke,
    message: `${node.kind === 'dig-spot' ? 'Dug' : 'Gathered'} at the ${node.label.toLowerCase()}: ${gained || 'nothing (bag full)'}.`
      + (node.kind === 'dig-spot' ? ' The hole will refill itself.' : '')
      + (worn.broke ? ` Your ${worn.tool.name} broke — repair or replace it in the shop.` : '')
  };
}

function usePlot(state: GatheringState, node: GatherNode, cropId: string | null): GatherResult {
  const view = plotView(state, node.id)!;
  if (!view.plot) {
    // Plant: chosen crop, else the first seed carried.
    const crop = cropById(cropId)
      || CROPS.find(row => (state.materials[row.seedId] || 0) > 0) || null;
    if (!crop || !(state.materials[crop.seedId] > 0)) {
      return { ok: false, reason: 'no-seed', node, message: 'No seed carried — buy seed packs in the shop, then plant here with a hoe.' };
    }
    if (!bestGatherTool(state, 'hoe')) {
      return { ok: false, reason: 'missing-tool', node, message: 'You need a hoe to till and plant this plot — buy or craft one in the shop.' };
    }
    const worn = wearTool(state, 'hoe')!;
    state.materials[crop.seedId] -= 1;
    if (state.materials[crop.seedId] <= 0) delete state.materials[crop.seedId];
    state.plots[node.id] = { cropId: crop.id, ageSeconds: 0 };
    state.totals.planted += 1;
    return {
      ok: true, reason: 'planted', node, crop, tool: worn.tool, toolBroke: worn.broke,
      message: `Planted ${crop.name} — ready after about ${(crop.growSeconds / GATHER_DAY_SECONDS).toFixed(crop.growSeconds % GATHER_DAY_SECONDS ? 2 : 0)} in-game day(s) of world time.`
        + (worn.broke ? ` Your ${worn.tool.name} broke.` : '')
    };
  }
  if (view.stage !== 'ready') {
    return {
      ok: false, reason: 'still-growing', node, crop: view.crop, stage: view.stage,
      cooldownSeconds: view.secondsLeft,
      message: `${view.crop!.name} is ${view.stage} (${Math.ceil(view.secondsLeft)}s of in-game time left).`
    };
  }
  const toolKinds: GatherToolKind[] = view.crop!.harvestTool === 'shears' ? ['shears', 'sickle'] : ['sickle'];
  const held = toolKinds.map(kind => bestGatherTool(state, kind)).find(Boolean);
  if (!held) {
    return { ok: false, reason: 'missing-tool', node, crop: view.crop, message: `You need a ${toolKinds.join(' or ')} to harvest ${view.crop!.name}.` };
  }
  // Same no-waste rule (3D parity): a ripe plot whose yield AND seed
  // return are both at the cap stays standing (no tool wear, plot
  // not deleted) until the player makes room.
  const yieldBag = view.crop!.yieldMaterial ? state.materials : state.foods;
  const yieldId = view.crop!.yieldMaterial || view.crop!.yieldFood!;
  if (cleanCount(yieldBag[yieldId]) >= MAX_GATHER_COUNT
    && cleanCount(state.materials[view.crop!.seedId]) >= MAX_GATHER_COUNT) {
    return {
      ok: false, reason: 'bag-full', node, crop: view.crop,
      message: `Your bag cannot hold the ${view.crop!.name} harvest or its seed (${MAX_GATHER_COUNT}/${MAX_GATHER_COUNT}) — sell or use some first. The crop stays ripe.`
    };
  }
  const worn = wearTool(state, held.tool.kind)!;
  const yields: Record<string, number> = {};
  let foodAdded = 0;
  if (view.crop!.yieldMaterial) {
    const added = addGatherMaterial(state, view.crop!.yieldMaterial,
      view.crop!.yieldCount + worn.tool.yieldBonus);
    if (added > 0) yields[view.crop!.yieldMaterial] = added;
  } else {
    foodAdded = addFood(state, view.crop!.yieldFood!, view.crop!.yieldCount);
    if (foodAdded > 0) yields[view.crop!.yieldFood!] = foodAdded;
  }
  const seedAdded = addGatherMaterial(state, view.crop!.seedId, view.crop!.seedReturn);
  if (seedAdded > 0) yields[view.crop!.seedId] = seedAdded;
  delete state.plots[node.id];
  state.totals.harvested += 1;
  const gained = Object.entries(yields).map(([id, count]) =>
    `${count} ${gatherMaterialById(id)?.name || gatherFoodById(id)?.name || id}`).join(', ');
  return {
    ok: true, reason: 'harvested', node, crop: view.crop, yields,
    tool: worn.tool, toolBroke: worn.broke,
    message: `Harvested ${view.crop!.name}: ${gained}. The plot is ready to replant.`
      + (worn.broke ? ` Your ${worn.tool.name} broke.` : '')
  };
}

// Digging anywhere that is not a designated dig spot is refused, with
// the protected reason named. This is the map-safety guarantee: roads,
// settlements, towers and open ground can never be dug or broken.
export function attemptDigAt(state: GatheringState, point: { x: number; z: number }, options: { cropId?: string | null; rng?: () => number } = {}): GatherResult {
  const safety = gatheringSafetyAt(point);
  if (!safety.safe) {
    const labels = {
      road: 'Roads are never dug — the road is held, not holed.',
      settlement: 'Settlement ground is never dug.',
      tower: 'Tower ground is never dug.',
      'outside-map': 'Beyond the map edge there is nothing to dig.',
      'invalid-point': 'Nowhere to dig there.'
    };
    return { ok: false, reason: safety.reason, message: (labels as Record<string, string>)[safety.reason] || labels['invalid-point'] };
  }
  const node = GATHER_NODES.find(row => row.kind === 'dig-spot'
    && Math.hypot(point.x - row.x, point.z - row.z) <= 90);
  if (!node) {
    return { ok: false, reason: 'not-designated', message: 'Digging only happens at marked dig spots — open ground stays whole.' };
  }
  return useGatherNode(state, node.id, options);
}

// Advance in-game time: crops grow, holes refill, nodes regrow.
export function tickGathering(state: GatheringState, dt: number): { refilled: string[]; ready: string[] } {
  const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 3600) : 0;
  const events: { refilled: string[]; ready: string[] } = { refilled: [], ready: [] };
  if (!step) return events;
  state.elapsed += step;
  for (const [nodeId, left] of Object.entries(state.holes)) {
    const next = left - step;
    if (next <= 0) { delete state.holes[nodeId]; events.refilled.push(nodeId); }
    else state.holes[nodeId] = next;
  }
  for (const [nodeId, left] of Object.entries(state.cooldowns)) {
    const next = left - step;
    if (next <= 0) delete state.cooldowns[nodeId];
    else state.cooldowns[nodeId] = next;
  }
  for (const [nodeId, plot] of Object.entries(state.plots)) {
    const crop = CROP_BY_ID.get(plot.cropId);
    if (!crop) { delete state.plots[nodeId]; continue; }
    const wasReady = plot.ageSeconds >= crop.growSeconds;
    plot.ageSeconds = Math.min(crop.growSeconds, plot.ageSeconds + step);
    if (!wasReady && plot.ageSeconds >= crop.growSeconds) events.ready.push(nodeId);
  }
  return events;
}

export function craftGathering(state: GatheringState, recipeId: string, { ownedGear = [] }: { ownedGear?: string[] | Set<string> } = {}): GatherResult {
  const recipe = gatherRecipeById(recipeId);
  if (!recipe) return { ok: false, reason: 'unknown-recipe', recipe: null, message: 'That recipe is unavailable.' };
  const owned = ownedGear instanceof Set ? ownedGear : new Set(ownedGear);
  if ((recipe.output.kind === 'armour' || recipe.output.kind === 'weapon')
    && owned.has(recipe.output.id)) {
    return { ok: false, reason: 'already-owned', recipe, message: `${recipe.output.name} is already in your kit.` };
  }
  if (recipe.output.kind === 'tool') {
    const tool = gatherToolById(recipe.output.id)!;
    if ((state.tools[tool.id] || 0) >= tool.maxDurability) {
      return { ok: false, reason: 'already-owned', recipe, message: `${tool.name} is already in your kit at full durability.` };
    }
  }
  const missing = Object.entries(recipe.cost)
    .filter(([id, amount]) => (state.materials[id] || 0) < amount)
    .map(([id, amount]) => ({
      id, name: gatherMaterialById(id)?.name || id,
      need: amount, have: state.materials[id] || 0
    }));
  if (missing.length) {
    return {
      ok: false, reason: 'missing-materials', recipe, missing,
      message: `Cannot craft ${recipe.name} yet — missing ${missing.map(row => `${row.name} ${row.have}/${row.need}`).join(', ')}.`
    };
  }
  // Material output at the carry cap (3D parity): refuse before
  // consuming, or the cost would be eaten for a clamped-to-zero
  // grant still reported as "Crafted". Room is judged after the
  // cost itself is spent, so a recipe consuming its own output
  // material still works.
  if (recipe.output.kind === 'material') {
    const carriedAfterCost = cleanCount(state.materials[recipe.output.id])
      - (recipe.cost[recipe.output.id] || 0);
    if (carriedAfterCost + (recipe.output.count ?? 0) > MAX_GATHER_COUNT) {
      const output = gatherMaterialById(recipe.output.id);
      return {
        ok: false, reason: 'bag-full', recipe, output: recipe.output,
        message: `Your bag cannot hold more ${output?.name || recipe.output.id} (${cleanCount(state.materials[recipe.output.id])}/${MAX_GATHER_COUNT}) — sell or use some first. Nothing was crafted.`
      };
    }
  }
  for (const [id, amount] of Object.entries(recipe.cost)) {
    state.materials[id] -= amount;
    if (state.materials[id] <= 0) delete state.materials[id];
  }
  if (recipe.output.kind === 'material') {
    addGatherMaterial(state, recipe.output.id, recipe.output.count);
  } else if (recipe.output.kind === 'tool') {
    const tool = gatherToolById(recipe.output.id)!;
    state.tools[tool.id] = tool.maxDurability;
  }
  state.totals.crafted += 1;
  return {
    ok: true, reason: 'crafted', recipe, output: recipe.output,
    message: `Crafted ${recipe.name}.`
  };
}

// Compact summary for shop/HUD surfaces.
export function gatheringView(state: GatheringState) {
  const plots = GATHER_NODES.filter(node => node.kind === 'garden-plot')
    .map(node => plotView(state, node.id)!);
  return {
    tools: GATHER_TOOLS.filter(tool => tool.id in (state.tools || {}))
      .map(tool => ({ ...tool, durability: state.tools[tool.id] })),
    materials: GATHER_MATERIALS
      .map(material => ({ ...material, count: state.materials[material.id] || 0 })),
    foods: GATHER_FOODS
      .map(food => ({ ...food, count: state.foods[food.id] || 0 })),
    plotsGrowing: plots.filter(view => view.plot && view.stage !== 'ready').length,
    plotsReady: plots.filter(view => view.stage === 'ready').length,
    holesRefilling: Object.keys(state.holes || {}).length,
    totals: { ...state.totals }
  };
}

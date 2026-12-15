import type { MaterialId, MaterialInventory } from '../types/game';
import { rollLootEntry, rollRarity, type RarityId } from './rarity';

export interface MaterialDef {
  id: MaterialId;
  name: string;
  description: string;
  glyph: string;
  rarity: RarityId;
}

export const MATERIALS: MaterialDef[] = [
  { id: 'salvage', name: 'Tower Salvage', description: 'Scrap stripped from corrupted machines.', glyph: '⬢', rarity: 'common' },
  { id: 'fibre', name: 'Charcoal Fibre', description: 'Woven layering fibre for field dressings.', glyph: '≋', rarity: 'common' },
  { id: 'cell-scrap', name: 'Cell Scrap', description: 'Spent capacitor parts that still hold charge.', glyph: 'ϟ', rarity: 'rare' },
  { id: 'herb', name: 'Sanctuary Herb', description: 'Clean-grown herb that counters blight toxins.', glyph: '❧', rarity: 'uncommon' },
];

export type CraftOutput = 'medPacks' | 'energyCells' | 'antidotes' | 'traumaKits' | 'staminaBoosts';

export interface CraftRecipe {
  id: string;
  name: string;
  description: string;
  output: CraftOutput;
  outputLabel: string;
  cost: Partial<MaterialInventory>;
  /** Tier of the crafted output, shown on the recipe card. */
  rarity: RarityId;
}

export const CRAFT_RECIPES: CraftRecipe[] = [
  {
    id: 'craft-med-pack',
    name: 'Rebind Med-Pack',
    description: 'Pack trauma gel into a charcoal-fibre dressing.',
    output: 'medPacks',
    outputLabel: '+1 Med-Pack',
    cost: { fibre: 2, herb: 1 },
    rarity: 'common',
  },
  {
    id: 'craft-energy-cell',
    name: 'Sleeve Capacitor',
    description: 'Rebind cell scrap around a salvage coil.',
    output: 'energyCells',
    outputLabel: '+1 Capacitor',
    cost: { 'cell-scrap': 2, salvage: 1 },
    rarity: 'common',
  },
  {
    id: 'craft-antidote',
    name: 'Rebind Antidote Vial',
    description: 'Steep sanctuary herbs into a blight counter.',
    output: 'antidotes',
    outputLabel: '+1 Antidote',
    cost: { herb: 2 },
    rarity: 'uncommon',
  },
  {
    id: 'craft-stamina-boost',
    name: 'Adrenaline Stamina Surge',
    description: 'Distil herb and fibre into a stim injector.',
    output: 'staminaBoosts',
    outputLabel: '+1 Stamina Surge',
    cost: { herb: 1, fibre: 1, 'cell-scrap': 1 },
    rarity: 'uncommon',
  },
  {
    id: 'craft-trauma-kit',
    name: 'Full Trauma Med-Kit',
    description: 'A full surgical kit: dressings, herbs and a charged cell.',
    output: 'traumaKits',
    outputLabel: '+1 Trauma Kit',
    cost: { fibre: 3, herb: 2, 'cell-scrap': 1 },
    rarity: 'epic',
  },
];

export const STARTER_MATERIALS: MaterialInventory = {
  salvage: 2,
  fibre: 2,
  'cell-scrap': 1,
  herb: 1,
};

export function emptyMaterials(): MaterialInventory {
  return { salvage: 0, fibre: 0, 'cell-scrap': 0, herb: 0 };
}

/** Corrupt/foreign save data can never mint materials: unknown ids dropped, counts floored at 0. */
export function sanitiseMaterials(raw: unknown): MaterialInventory {
  const out = emptyMaterials();
  if (!raw || typeof raw !== 'object') return { ...STARTER_MATERIALS };
  const record = raw as Record<string, unknown>;
  for (const material of MATERIALS) {
    const value = record[material.id];
    out[material.id] =
      typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  }
  return out;
}

export function canCraft(materials: MaterialInventory, recipe: CraftRecipe): boolean {
  return Object.entries(recipe.cost).every(
    ([id, amount]) => (materials[id as MaterialId] ?? 0) >= (amount ?? 0),
  );
}

export function missingMaterials(
  materials: MaterialInventory,
  recipe: CraftRecipe,
): { id: MaterialId; name: string; need: number; have: number }[] {
  return Object.entries(recipe.cost)
    .filter(([id, amount]) => (materials[id as MaterialId] ?? 0) < (amount ?? 0))
    .map(([id, amount]) => ({
      id: id as MaterialId,
      name: MATERIALS.find((m) => m.id === id)?.name ?? id,
      need: amount ?? 0,
      have: materials[id as MaterialId] ?? 0,
    }));
}

/** Pure: returns the post-craft inventory, or null if unaffordable. Never mutates input. */
export function applyCraft(
  materials: MaterialInventory,
  recipe: CraftRecipe,
): MaterialInventory | null {
  if (!canCraft(materials, recipe)) return null;
  const next = { ...materials };
  for (const [id, amount] of Object.entries(recipe.cost)) {
    next[id as MaterialId] -= amount ?? 0;
  }
  return next;
}

/** Deterministic salvage from a defeated enemy — no RNG, so drops are testable and fair. */
export function salvageForDefeat(defeatedCount: number, isBoss: boolean): Partial<MaterialInventory> {
  if (isBoss) return { salvage: 3, 'cell-scrap': 2, herb: 1 };
  const cycle: MaterialId[] = ['salvage', 'fibre', 'cell-scrap', 'herb'];
  const drop: Partial<MaterialInventory> = { [cycle[Math.abs(defeatedCount) % cycle.length]]: 1 };
  if (defeatedCount % 3 === 0) drop.salvage = (drop.salvage ?? 0) + 1;
  return drop;
}

export function addMaterials(
  materials: MaterialInventory,
  gained: Partial<MaterialInventory>,
): MaterialInventory {
  const next = { ...materials };
  for (const material of MATERIALS) {
    next[material.id] += Math.max(0, Math.floor(gained[material.id] ?? 0));
  }
  return next;
}

// ---------------------------------------------------------------------------
// Weighted bonus loot (rarity.ts lootWeight table). The authored,
// deterministic rewards stay exactly as they were — salvageForDefeat's
// cycle and each crate's fixed lootKind — and these rolls only add a
// bonus on top, so weighting can never take a guaranteed drop away.
// ---------------------------------------------------------------------------

/**
 * Bonus material from a defeated enemy: roll a tier (capped at rare —
 * materials top out there), then a uniform material of that tier.
 * Bosses roll with luck so cell-scrap/herb show up more often.
 */
export function rollBonusMaterial(
  rng: () => number = Math.random,
  { isBoss = false }: { isBoss?: boolean } = {},
): MaterialDef {
  const tier = rollRarity(rng, { maxRarity: 'rare', luck: isBoss ? 1 : 0 });
  const pool = MATERIALS.filter((material) => material.rarity === tier);
  const index = Math.floor(Math.min(Math.max(rng(), 0), 0.999999999) * pool.length);
  return pool[Math.min(index, pool.length - 1)] ?? MATERIALS[0];
}

export type CrateBonusKind =
  | 'material'
  | 'bait'
  | 'stamina-boost'
  | 'energy-cell'
  | 'trauma-kit'
  | 'shards'
  | 'skill-point';

export interface CrateBonusLoot {
  id: string;
  name: string;
  rarity: RarityId;
  kind: CrateBonusKind;
  /** Material id when kind is 'material'. */
  materialId?: MaterialId;
  /** Bait id (fieldTools.ts BAIT_ITEMS) when kind is 'bait'. */
  baitId?: string;
  amount: number;
}

/** Supply-crate bonus table: one entry per tier step, weighted by rarity. */
export const CRATE_BONUS_LOOT: CrateBonusLoot[] = [
  { id: 'bonus-salvage', name: 'Tower Salvage ×2', rarity: 'common', kind: 'material', materialId: 'salvage', amount: 2 },
  { id: 'bonus-fibre', name: 'Charcoal Fibre ×2', rarity: 'common', kind: 'material', materialId: 'fibre', amount: 2 },
  { id: 'bonus-herb', name: 'Sanctuary Herb ×2', rarity: 'uncommon', kind: 'material', materialId: 'herb', amount: 2 },
  // Field-chain link: bait also drops from crates, not only the shop,
  // so rod -> bait -> catch -> cook/sell never hard-locks behind cash.
  // Amounts match the shop pack sizes in fieldTools.ts BAIT_ITEMS.
  { id: 'bonus-crumb-bait', name: 'Crumb Bait ×5', rarity: 'common', kind: 'bait', baitId: 'crumb-bait', amount: 5 },
  { id: 'bonus-herb-bait', name: 'Herb Bait ×3', rarity: 'uncommon', kind: 'bait', baitId: 'herb-bait', amount: 3 },
  { id: 'bonus-stamina', name: 'Adrenaline Stamina Surge', rarity: 'uncommon', kind: 'stamina-boost', amount: 1 },
  { id: 'bonus-cell-scrap', name: 'Cell Scrap ×2', rarity: 'rare', kind: 'material', materialId: 'cell-scrap', amount: 2 },
  { id: 'bonus-capacitor', name: 'Sleeve Capacitor', rarity: 'rare', kind: 'energy-cell', amount: 1 },
  { id: 'bonus-trauma', name: 'Full Trauma Med-Kit', rarity: 'epic', kind: 'trauma-kit', amount: 1 },
  { id: 'bonus-shards', name: 'Shard Cache (+5 Shards)', rarity: 'legendary', kind: 'shards', amount: 5 },
  { id: 'bonus-core', name: 'Module Data Core (+1 Skill Point)', rarity: 'mythic', kind: 'skill-point', amount: 1 },
];

/** Weighted crate bonus roll; every tier incl. mythic is reachable. */
export function rollCrateBonusLoot(rng: () => number = Math.random): CrateBonusLoot {
  return rollLootEntry(rng, CRATE_BONUS_LOOT) ?? CRATE_BONUS_LOOT[0];
}

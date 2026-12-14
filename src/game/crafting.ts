import type { MaterialId, MaterialInventory } from '../types/game';

export interface MaterialDef {
  id: MaterialId;
  name: string;
  description: string;
  glyph: string;
}

export const MATERIALS: MaterialDef[] = [
  { id: 'salvage', name: 'Tower Salvage', description: 'Scrap stripped from corrupted machines.', glyph: '⬢' },
  { id: 'fibre', name: 'Charcoal Fibre', description: 'Woven layering fibre for field dressings.', glyph: '≋' },
  { id: 'cell-scrap', name: 'Cell Scrap', description: 'Spent capacitor parts that still hold charge.', glyph: 'ϟ' },
  { id: 'herb', name: 'Sanctuary Herb', description: 'Clean-grown herb that counters blight toxins.', glyph: '❧' },
];

export type CraftOutput = 'medPacks' | 'energyCells' | 'antidotes' | 'traumaKits' | 'staminaBoosts';

export interface CraftRecipe {
  id: string;
  name: string;
  description: string;
  output: CraftOutput;
  outputLabel: string;
  cost: Partial<MaterialInventory>;
}

export const CRAFT_RECIPES: CraftRecipe[] = [
  {
    id: 'craft-med-pack',
    name: 'Rebind Med-Pack',
    description: 'Pack trauma gel into a charcoal-fibre dressing.',
    output: 'medPacks',
    outputLabel: '+1 Med-Pack',
    cost: { fibre: 2, herb: 1 },
  },
  {
    id: 'craft-energy-cell',
    name: 'Sleeve Capacitor',
    description: 'Rebind cell scrap around a salvage coil.',
    output: 'energyCells',
    outputLabel: '+1 Capacitor',
    cost: { 'cell-scrap': 2, salvage: 1 },
  },
  {
    id: 'craft-antidote',
    name: 'Rebind Antidote Vial',
    description: 'Steep sanctuary herbs into a blight counter.',
    output: 'antidotes',
    outputLabel: '+1 Antidote',
    cost: { herb: 2 },
  },
  {
    id: 'craft-stamina-boost',
    name: 'Adrenaline Stamina Surge',
    description: 'Distil herb and fibre into a stim injector.',
    output: 'staminaBoosts',
    outputLabel: '+1 Stamina Surge',
    cost: { herb: 1, fibre: 1, 'cell-scrap': 1 },
  },
  {
    id: 'craft-trauma-kit',
    name: 'Full Trauma Med-Kit',
    description: 'A full surgical kit: dressings, herbs and a charged cell.',
    output: 'traumaKits',
    outputLabel: '+1 Trauma Kit',
    cost: { fibre: 3, herb: 2, 'cell-scrap': 1 },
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

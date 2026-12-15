// Shared rarity tiers for weapons, tools (modules/upgrades) and loot,
// mirrored in the 3D game (src/items.js) so a tier means the same colour
// and relative scarcity in both. Colour is never the only signal: every
// surface also prints the text label (see components/RarityTag.tsx and
// rarityTag() for plain-text comms/logs).
//
// `lootWeight` is the relative chance of that tier in a weighted loot
// roll before luck shifts: common ~58%, uncommon ~26%, rare ~11%,
// epic ~3.5%, legendary ~1%, mythic ~0.2% of an uncapped roll.

export type RarityId =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export interface RarityTier {
  id: RarityId;
  label: string;
  /** Grey / green / blue / purple / gold / crimson. */
  color: string;
  order: number;
  lootWeight: number;
}

export const RARITIES: Record<RarityId, RarityTier> = {
  common: { id: 'common', label: 'Common', color: '#aab3ae', order: 0, lootWeight: 1000 },
  uncommon: { id: 'uncommon', label: 'Uncommon', color: '#79c986', order: 1, lootWeight: 450 },
  rare: { id: 'rare', label: 'Rare', color: '#6db7e8', order: 2, lootWeight: 180 },
  epic: { id: 'epic', label: 'Epic', color: '#c08cf0', order: 3, lootWeight: 60 },
  legendary: { id: 'legendary', label: 'Legendary', color: '#e8b75f', order: 4, lootWeight: 18 },
  mythic: { id: 'mythic', label: 'Mythic', color: '#ff4d6d', order: 5, lootWeight: 4 },
};

export const RARITY_LIST: RarityTier[] = Object.values(RARITIES).sort(
  (a, b) => a.order - b.order,
);

export function isRarity(value: unknown): value is RarityId {
  return typeof value === 'string' && value in RARITIES;
}

/** Tier for an item-like object or raw id; unknown falls back to common. */
export function rarityOf(
  itemOrRarity: { rarity?: unknown } | RarityId | null | undefined,
): RarityTier {
  const id = typeof itemOrRarity === 'string' ? itemOrRarity : itemOrRarity?.rarity;
  return isRarity(id) ? RARITIES[id] : RARITIES.common;
}

/** Plain-text tag for comms/logs where colour cannot travel: '[EPIC]'. */
export function rarityTag(
  itemOrRarity: { rarity?: unknown } | RarityId | null | undefined,
): string {
  return `[${rarityOf(itemOrRarity).label.toUpperCase()}]`;
}

/** '[EPIC] Full Trauma Med-Kit' — loot label with its tier word. */
export function lootName(item: { name: string; rarity?: unknown }): string {
  return `${rarityTag(item)} ${item.name}`;
}

const clampRngValue = (value: number): number =>
  Number.isFinite(value) ? Math.min(Math.max(value, 0), 0.999999999) : 0;

export interface RollRarityOptions {
  minRarity?: RarityId;
  maxRarity?: RarityId;
  /** >= 0; each tier's weight is multiplied by (1 + luck) ** order. */
  luck?: number;
}

/**
 * Weighted rarity roll. `rng` is injectable (defaults to Math.random)
 * so drops are testable; corrupt rng output clamps instead of throwing.
 * minRarity/maxRarity cap the table so early loot cannot roll mythic.
 */
export function rollRarity(
  rng: () => number = Math.random,
  { minRarity = 'common', maxRarity = 'mythic', luck = 0 }: RollRarityOptions = {},
): RarityId {
  const min = RARITIES[minRarity]?.order ?? 0;
  const max = Math.max(min, RARITIES[maxRarity]?.order ?? RARITIES.mythic.order);
  const safeLuck = Number.isFinite(luck) ? Math.min(Math.max(luck, 0), 4) : 0;
  const tiers = RARITY_LIST.filter((tier) => tier.order >= min && tier.order <= max);
  const weights = tiers.map((tier) => tier.lootWeight * (1 + safeLuck) ** tier.order);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = clampRngValue(typeof rng === 'function' ? rng() : NaN) * total;
  for (let i = 0; i < tiers.length; i += 1) {
    roll -= weights[i];
    if (roll < 0) return tiers[i].id;
  }
  return tiers[tiers.length - 1].id;
}

/**
 * Weighted pick from a loot table: roll a tier by lootWeight, then a
 * uniform entry from that tier. If the rolled tier has no entries, fall
 * to the nearest lower tier with one (never upgrade a roll for free);
 * null only for an empty table.
 */
export function rollLootEntry<T extends { rarity: RarityId }>(
  rng: () => number,
  table: readonly T[],
  options: RollRarityOptions = {},
): T | null {
  if (!table.length) return null;
  const rolled = RARITIES[rollRarity(rng, options)];
  for (let order = rolled.order; order >= 0; order -= 1) {
    const pool = table.filter((entry) => RARITIES[entry.rarity].order === order);
    if (!pool.length) continue;
    const index = Math.floor(
      clampRngValue(typeof rng === 'function' ? rng() : NaN) * pool.length,
    );
    return pool[Math.min(index, pool.length - 1)];
  }
  return null;
}

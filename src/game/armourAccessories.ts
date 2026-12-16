// Armour & accessories — shared design for the two Three.js Sleeves games
// (this game and The-5-Sleeves-3D, src/armour-accessories.js, which is the
// same module with types stripped). A long catalogue: 12 equip slots x 10
// pieces = 120 items across the six shared rarity tiers (colour + label,
// never colour alone), with stats, inherent enchantments, player-applied
// enchantment sockets, shop stock, weighted loot, equip/unequip and
// aggregate bonuses. Pure state helpers only — no rendering, no save I/O;
// each game wires its own UI/save around armour state snapshots.
//
// Canon held: the four domains are Wind/Water/Earth/Fire and appear here
// only as flavour/field-kit synergy — no item grants a Sleeve, a domain or
// spirit power. Dark pieces carry the Darkness-spirit identity, never a
// fifth domain. Cipher is never an item or an enchantment. Enchantment
// abilities are field craft/tech: active ones cost finite Sleeve energy
// and/or host stamina and carry cooldowns, and nothing here overrides
// spirit consent or lets Rebind "fix" anything. Hand/bracelet pieces are
// cut to leave the left forearm (the Sleeve) uncovered. Prices: scrap
// prices use the shared economy multipliers; Shard prices are a separate
// tier table — the currencies never convert to each other or to credits.

import { ECONOMY } from './economy';
import {
  RARITIES, isRarity, rarityOf, rarityTag, rollRarity, type RarityId,
} from './rarity';

export type ArmourSlot =
  | 'head' | 'shoulders' | 'chest' | 'back' | 'hands' | 'waist'
  | 'legs' | 'feet' | 'neck' | 'ring' | 'bracelet' | 'charm';

export type ArmourCategory = 'armour' | 'accessory';
export type ArmourDomain = 'wind' | 'water' | 'earth' | 'fire';

export const ARMOUR_SLOTS: readonly ArmourSlot[] = Object.freeze([
  'head', 'shoulders', 'chest', 'back', 'hands', 'waist',
  'legs', 'feet', 'neck', 'ring', 'bracelet', 'charm',
]);

export const ARMOUR_SLOT_LABELS: Record<ArmourSlot, string> = Object.freeze({
  head: 'Head', shoulders: 'Shoulders', chest: 'Chest', back: 'Back',
  hands: 'Hands', waist: 'Waist', legs: 'Legs', feet: 'Feet',
  neck: 'Neck', ring: 'Ring', bracelet: 'Bracelet', charm: 'Charm',
});

export const ARMOUR_SLOT_CATEGORY: Record<ArmourSlot, ArmourCategory> = Object.freeze({
  head: 'armour', shoulders: 'armour', chest: 'armour', back: 'armour',
  hands: 'armour', waist: 'armour', legs: 'armour', feet: 'armour',
  neck: 'accessory', ring: 'accessory', bracelet: 'accessory', charm: 'accessory',
});

export const ARMOUR_STAT_KEYS = Object.freeze([
  'attack', 'defense', 'maxHp', 'maxStamina', 'maxEnergy',
  'speed', 'critChance', 'dodgeChance', 'energyRegen', 'lootLuck',
] as const);
export type ArmourStatKey = (typeof ARMOUR_STAT_KEYS)[number];
export type ArmourStats = Partial<Record<ArmourStatKey, number>>;

export const ARMOUR_STAT_LABELS: Record<ArmourStatKey, string> = Object.freeze({
  attack: 'ATK', defense: 'DEF', maxHp: 'HP', maxStamina: 'STA',
  maxEnergy: 'EN', speed: 'SPD', critChance: 'CRIT', dodgeChance: 'DODGE',
  energyRegen: 'EN/s', lootLuck: 'LUCK',
});

const FRACTION_STATS: ReadonlySet<ArmourStatKey> = new Set(['speed', 'critChance', 'dodgeChance']);

// ---- Enchantments -------------------------------------------------------
// Field-craft/tech abilities stitched, wired or fitted into a piece.
// `effect` is either a stat key (passive, folded into armourBonuses) or a
// named active effect the combat/exploration layer resolves; actives carry
// finite energy/stamina costs and cooldowns. Magnitude scales with the
// rarity of the piece carrying the enchantment.
export type EnchantmentTrigger =
  | 'passive' | 'on-hit' | 'on-dodge' | 'on-block'
  | 'low-health' | 'on-cast' | 'exploration';

export interface EnchantmentDef {
  id: string;
  name: string;
  trigger: EnchantmentTrigger;
  effect: ArmourStatKey | string;
  magnitude: number;
  unit: string;
  cooldownSec: number;
  energyCost: number;
  staminaCost: number;
  slots: readonly ArmourSlot[] | 'all';
  domain: ArmourDomain | null;
  description: string;
}

const ench = (
  id: string, name: string, trigger: EnchantmentTrigger,
  effect: ArmourStatKey | string, magnitude: number, unit: string,
  slots: readonly ArmourSlot[] | 'all', domain: ArmourDomain | null,
  description: string, cooldownSec = 0, energyCost = 0, staminaCost = 0,
): EnchantmentDef => Object.freeze({
  id, name, trigger, effect, magnitude, unit, slots, domain, description,
  cooldownSec, energyCost, staminaCost,
});

export const ENCHANTMENTS: readonly EnchantmentDef[] = Object.freeze([
  ench('reinforced-seams', 'Reinforced Seams', 'passive', 'defense', 2, 'DEF', 'all', 'earth',
    'Double-stitched load seams spread a blow across the whole piece.'),
  ench('vitality-stitch', 'Vitality Stitch', 'passive', 'maxHp', 10, 'HP', 'all', null,
    'Padded pressure stitching that keeps a tired host upright longer.'),
  ench('steady-breath', 'Steady Breath', 'passive', 'energyRegen', 0.4, 'EN/s',
    ['head', 'neck', 'chest', 'charm'], 'wind',
    'A breathing rhythm worked into the lining. Energy still comes from the host and spirit together — this only wastes less of it.'),
  ench('capacitor-mesh', 'Capacitor Mesh', 'passive', 'maxEnergy', 6, 'EN',
    ['chest', 'back', 'waist', 'bracelet'], null,
    'Salvaged capacitor mesh buffers a little extra Sleeve energy. Finite, like everything else.'),
  ench('sprint-weave', 'Sprint Weave', 'passive', 'speed', 0.03, 'speed',
    ['feet', 'legs', 'waist'], 'wind',
    'Low-drag weave that argues with the Wind a little less.'),
  ench('gale-step', 'Gale Step', 'passive', 'dodgeChance', 0.02, 'dodge',
    ['feet', 'legs', 'ring', 'charm'], 'wind',
    'Feather-light fittings that make the first step of a dodge come easier.'),
  ench('focus-lens', 'Focus Lens', 'passive', 'critChance', 0.02, 'crit',
    ['head', 'neck', 'ring'], null,
    'A polished salvage lens that helps the eye find the weak seam.'),
  ench('grip-tape', 'Grip Tape', 'passive', 'attack', 2, 'ATK',
    ['hands', 'bracelet', 'ring'], null,
    'Fresh grip wrap and wrist support. The first strike lands where it was aimed.'),
  ench('roadwise', 'Roadwise', 'passive', 'lootLuck', 0.05, 'luck',
    ['charm', 'neck', 'ring', 'back'], null,
    'Roadwarden knotwork. The road provides a little more often — never on demand.'),
  ench('packframe', 'Packframe', 'passive', 'maxStamina', 8, 'STA',
    ['back', 'waist', 'shoulders'], 'earth',
    'A fitted frame that moves the load onto the hips, where it belongs.'),
  ench('second-wind', 'Second Wind', 'on-dodge', 'restoreStamina', 12, 'STA',
    ['feet', 'legs', 'waist', 'charm'], 'wind',
    'A clean dodge vents heat and returns a breath of stamina.', 6, 0, 0),
  ench('thornweave', 'Thornweave', 'on-block', 'reflectDamage', 4, 'dmg',
    ['chest', 'shoulders', 'hands', 'back'], 'earth',
    'Barbed salvage weave bites back when a blow is turned aside.', 3, 0, 2),
  ench('stonewall', 'Stonewall', 'on-block', 'guardShield', 14, 'shield',
    ['shoulders', 'chest', 'bracelet'], 'earth',
    'Interlocking plates lock for a heartbeat after a solid block.', 12, 4, 4),
  ench('tide-mend', 'Tide Mend', 'low-health', 'healOverTime', 18, 'HP',
    ['chest', 'neck', 'charm', 'waist'], 'water',
    'Trauma gel in the lining releases slowly when the host is badly hurt. It stabilises — it does not fix.', 45, 6, 6),
  ench('ember-heart', 'Ember Heart', 'on-hit', 'burnDamage', 3, 'dmg',
    ['hands', 'ring', 'bracelet'], 'fire',
    'A heated striking face leaves a brief ember burn. Fuel and host effort, not a gift of Fire.', 4, 2, 2),
  ench('lantern-glow', 'Lantern Glow', 'exploration', 'lightRadius', 3, 'm',
    ['head', 'neck', 'charm', 'back'], 'fire',
    'A caged festival lantern cell throws a warm working light.', 0, 1, 0),
  ench('filter-lining', 'Filter Lining', 'exploration', 'weatherResist', 0.25, 'resist',
    ['head', 'chest', 'back'], 'water',
    'Filter cloth against acid rain and ashfall. Weather still wins eventually.'),
  ench('insulated-weave', 'Insulated Weave', 'exploration', 'coldResist', 0.25, 'resist',
    ['chest', 'legs', 'hands', 'feet'], null,
    'Layered insulation for snowfields and high, cold roads.'),
  ench('heat-shed', 'Heat Shed', 'exploration', 'heatResist', 0.25, 'resist',
    ['head', 'shoulders', 'chest', 'back'], 'fire',
    'Reflective shed-layer for lava rain and ember storms.'),
  ench('quiet-soles', 'Quiet Soles', 'exploration', 'noiseReduction', 0.3, 'noise',
    ['feet', 'legs'], null,
    'Soft, scent-masked soles. Creatures notice you a moment later.'),
  ench('counterweight', 'Counterweight', 'on-dodge', 'counterAttack', 5, 'dmg',
    ['waist', 'hands', 'ring'], null,
    'A swinging counterweight turns a dodge into a parting strike.', 8, 0, 4),
  ench('parry-spring', 'Parry Spring', 'on-block', 'parryWindow', 0.08, 's',
    ['hands', 'bracelet', 'shoulders'], null,
    'A spring brace widens the parry window by a fraction.', 0, 0, 1),
  ench('courteous-binding', 'Courteous Binding', 'on-cast', 'fatigueRelief', 0.1, 'fatigue',
    ['neck', 'charm', 'bracelet', 'ring'], null,
    'Knotwork that paces the host, easing fatigue per cast. It never speaks for the spirit: consent is still asked, every time.', 0, 0, 0),
  ench('scavenger-pockets', 'Scavenger Pockets', 'exploration', 'salvageBonus', 0.15, 'salvage',
    ['waist', 'back', 'legs'], null,
    'Sorted salvage pockets: a little more scrap from every find.'),
  ench('tide-anchor', 'Tide Anchor', 'passive', 'defense', 3, 'DEF',
    ['feet', 'legs', 'waist'], 'water',
    'Weighted hems that keep footing in floodwater and mud.'),
  ench('ember-ward', 'Ember Ward', 'on-hit', 'attack', 1, 'ATK',
    ['shoulders', 'chest', 'charm'], 'fire',
    'Heat-treated trim that stays eager in a long fight.', 5, 0, 1),
  ench('wind-shear', 'Wind Shear', 'on-dodge', 'speedBurst', 0.12, 'speed',
    ['back', 'shoulders', 'feet'], 'wind',
    'A vented capelet catches the dodge and throws you clear.', 10, 3, 3),
  ench('deep-pockets', 'Deep Pockets', 'passive', 'maxStamina', 6, 'STA',
    ['waist', 'chest', 'legs'], null,
    'Field rations where the hand expects them. Hunger waits a little longer.'),
]);

export const ENCHANTMENT_BY_ID: Readonly<Record<string, EnchantmentDef>> = Object.freeze(
  Object.fromEntries(ENCHANTMENTS.map((e) => [e.id, e])),
);

export function enchantmentById(id: unknown): EnchantmentDef | null {
  return typeof id === 'string' ? ENCHANTMENT_BY_ID[id] || null : null;
}

export function enchantmentFitsSlot(def: EnchantmentDef, slot: ArmourSlot): boolean {
  return def.slots === 'all' || def.slots.includes(slot);
}

/** Magnitude of an enchantment carried by a piece of the given rarity. */
export function scaledEnchantmentMagnitude(def: EnchantmentDef, rarity: RarityId): number {
  const order = RARITIES[rarity]?.order ?? 0;
  const scaled = def.magnitude * (1 + order * 0.22);
  return Math.abs(scaled) < 1 ? Math.round(scaled * 1000) / 1000 : Math.round(scaled * 10) / 10;
}

// Inherent enchantments and player-applied sockets, by rarity order.
export const INHERENT_ENCHANTMENTS_BY_RARITY: Readonly<Record<RarityId, number>> = Object.freeze({
  common: 0, uncommon: 1, rare: 1, epic: 2, legendary: 2, mythic: 3,
});
export const ENCHANT_SOCKETS_BY_RARITY: Readonly<Record<RarityId, number>> = Object.freeze({
  common: 0, uncommon: 0, rare: 1, epic: 1, legendary: 2, mythic: 2,
});

// ---- Catalogue ----------------------------------------------------------
// Ten pieces per slot, ascending prestige. Rarity pattern per slot:
// 3 common, 2 uncommon, 2 rare, 1 epic, 1 legendary, 1 mythic (loot-only).
const VARIANT_RARITIES: readonly RarityId[] = Object.freeze([
  'common', 'common', 'common', 'uncommon', 'uncommon',
  'rare', 'rare', 'epic', 'legendary', 'mythic',
]);
const VARIANT_POWER = [1, 1.3, 1.6, 2.1, 2.7, 3.6, 4.5, 6, 8, 10.5];
const VARIANT_LEVEL_REQ = [1, 1, 2, 2, 3, 4, 5, 6, 8, 10];

interface SlotProfile {
  baseValue: number;
  weights: ArmourStats;
  note: string;
  names: readonly string[];
}

const SLOT_PROFILES: Record<ArmourSlot, SlotProfile> = {
  head: {
    baseValue: 45, note: 'Keeps weather and glancing blows off the head.',
    weights: { defense: 1.1, maxHp: 2, critChance: 0.004, energyRegen: 0.06 },
    names: ['Patched Hood', 'Roadworn Cap', 'Filter Mask Hood', 'Scout Cowl', 'Lantern Circlet',
      'Gale Visor', 'Tideglass Helm', 'Warden Crown Guard', 'First Vigil Diadem', 'Roadwarden Halo Helm'],
  },
  shoulders: {
    baseValue: 55, note: 'Shoulder guards that turn a blow outward.',
    weights: { defense: 1.6, maxHp: 3, attack: 0.4 },
    names: ['Cloth Shoulder Pads', 'Strapped Pauldrons', 'Salvage Shoulder Plates', 'Roadguard Pauldrons',
      'Ember Pauldrons', 'Stonewall Pauldrons', 'Wind Shear Mantle', 'Tideguard Pauldrons',
      'Vigil Pauldrons', 'Towersteel Pauldrons'],
  },
  chest: {
    baseValue: 90, note: 'The main body piece; the heaviest protection worn.',
    weights: { defense: 2.6, maxHp: 5, maxStamina: 1.5, speed: -0.004 },
    names: ['Patched Vest', 'Layered Road Coat', 'Filter Coat', 'Scout Harness Coat', 'Basalt Jacket',
      'Windrunner Coat', 'Tideguard Vest', 'Guardian Plate', 'Emberplate Harness', 'Roadwarden Cuirass'],
  },
  back: {
    baseValue: 60, note: 'Cape, cloak or packframe worn on the back.',
    weights: { defense: 1, maxStamina: 3, speed: 0.006, lootLuck: 0.01 },
    names: ['Travel Cloak', 'Canvas Packframe', 'Weather Cape', 'Scavenger Rig', 'Gale Capelet',
      'Lantern Cloak', 'Tide Sail Cloak', 'Warden Banner Cloak', 'Vigil Mantle', 'Darkness Spirit Mantle'],
  },
  hands: {
    baseValue: 40, note: 'Fingerless gloves and braces; the left forearm and its Sleeve stay uncovered.',
    weights: { attack: 0.9, defense: 0.6, critChance: 0.004 },
    names: ['Work Gloves', 'Grip Wraps', 'Road Gloves', 'Precision Grip Gloves', 'Ember Knuckle Wraps',
      'Gale Grip Gloves', 'Stonefist Braces', 'Master Grip Gauntlets', 'Vigil Gauntlets', 'Roadwarden Gauntlets'],
  },
  waist: {
    baseValue: 45, note: 'Belt and pouches; rations and tools within reach.',
    weights: { defense: 0.8, maxStamina: 2.5, maxHp: 2 },
    names: ['Cord Belt', 'Tool Belt', 'Scavenger Belt', 'Roadwarden Sash', 'Gale Sash',
      'Tide Rope Belt', 'Ember Cord Belt', 'Warden War Sash', 'Vigil Girdle', 'First Tower Girdle'],
  },
  legs: {
    baseValue: 65, note: 'Leg guards and trousers built for long roads.',
    weights: { defense: 1.8, maxHp: 3.5, speed: 0.004, maxStamina: 1.5 },
    names: ['Patched Trousers', 'Road Leggings', 'Canvas Greaves', 'Scout Leg Guards', 'Basalt Greaves',
      'Windrunner Leggings', 'Tideguard Greaves', 'Stonewall Greaves', 'Ember Greaves', 'Roadwarden Greaves'],
  },
  feet: {
    baseValue: 50, note: 'Boots and striders; grip first, comfort second.',
    weights: { speed: 0.012, dodgeChance: 0.005, maxStamina: 2, defense: 0.5 },
    names: ['Worn Boots', 'Road Boots', 'Scout Boots', 'Grip Striders', 'Road-Runner Boots',
      'Gale Striders', 'Tidewalk Boots', 'Kinetic Striders', 'Vigil Sabatons', 'Roadwarden Sabatons'],
  },
  neck: {
    baseValue: 55, note: 'Pendant or gorget worn at the throat.',
    weights: { maxEnergy: 1.6, energyRegen: 0.09, maxHp: 2, critChance: 0.003 },
    names: ['Cord Pendant', 'Salvage Locket', 'Filter Gorget', 'Lantern Pendant', 'Tide Pearl Pendant',
      'Gale Feather Torc', 'Ember Heart Pendant', 'Stoneheart Gorget', 'Vigil Amulet', 'Darkness Spirit Amulet'],
  },
  ring: {
    baseValue: 60, note: 'A single ring, worn on the right hand.',
    weights: { attack: 0.7, critChance: 0.006, lootLuck: 0.012, maxEnergy: 1 },
    names: ['Wire Ring', 'Copper Band', 'Road Ring', 'Grip Ring', 'Lantern Ring',
      'Gale Band', 'Tide Band', 'Ember Signet', 'Warden Signet', 'First Tower Signet'],
  },
  bracelet: {
    baseValue: 50, note: 'Worn on the right wrist, clear of the left-forearm Sleeve.',
    weights: { defense: 0.7, maxEnergy: 1.4, attack: 0.5, dodgeChance: 0.003 },
    names: ['Cord Bracelet', 'Salvage Bangle', 'Road Bracelet', 'Gale-Weave Bracer', 'Capacitor Bangle',
      'Tide Bangle', 'Ember Bangle', 'Stonewall Bracer', 'Vigil Bracer', 'Darkness Spirit Bracer'],
  },
  charm: {
    baseValue: 55, note: 'A carried charm: knotwork, token or keepsake.',
    weights: { lootLuck: 0.02, maxHp: 2.5, energyRegen: 0.07, dodgeChance: 0.003 },
    names: ['Knotted Charm', 'Road Token', 'Lantern Charm', 'Scavenger Charm', 'Stoneheart Charm',
      'Gale Charm', 'Tide Charm', 'Ember Charm', 'Vigil Charm', 'Roadwarden Toolkit Charm'],
  },
};

const DOMAIN_ROTATION: readonly (ArmourDomain | null)[] = Object.freeze(
  [null, 'wind', 'water', 'earth', 'fire'],
);

export interface ArmourItem {
  id: string;
  name: string;
  slot: ArmourSlot;
  category: ArmourCategory;
  rarity: RarityId;
  value: number;
  levelReq: number;
  stats: Readonly<ArmourStats>;
  enchantments: readonly string[];
  sockets: number;
  domain: ArmourDomain | null;
  identity: 'darkness-spirit' | null;
  lootOnly: boolean;
  description: string;
}

const slugify = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function buildCatalogue(): ArmourItem[] {
  const items: ArmourItem[] = [];
  ARMOUR_SLOTS.forEach((slot, slotIndex) => {
    const profile = SLOT_PROFILES[slot];
    profile.names.forEach((name, variant) => {
      const rarity = VARIANT_RARITIES[variant];
      const power = VARIANT_POWER[variant];
      const stats: ArmourStats = {};
      for (const key of ARMOUR_STAT_KEYS) {
        const weight = profile.weights[key];
        if (!weight) continue;
        // Stat power is gentler than price power so a full set supports
        // the existing combat scale instead of replacing it.
        const raw = weight * power * 0.4;
        const value = FRACTION_STATS.has(key) || key === 'energyRegen' || key === 'lootLuck'
          ? Math.round(raw * 1000) / 1000
          : Math.max(raw < 0 ? -Math.round(-raw) : 1, Math.round(raw));
        if (value !== 0) stats[key] = value;
      }
      const identity = /darkness spirit/i.test(name) ? 'darkness-spirit' as const : null;
      const domain = identity
        ? null
        : DOMAIN_ROTATION[(slotIndex + variant) % DOMAIN_ROTATION.length];
      const compatible = ENCHANTMENTS.filter((e) => enchantmentFitsSlot(e, slot));
      const inherent: string[] = [];
      const wanted = INHERENT_ENCHANTMENTS_BY_RARITY[rarity];
      for (let i = 0; inherent.length < wanted && i < compatible.length * 6; i += 1) {
        const pick = compatible[(slotIndex * 3 + variant * 5 + i * 7 + Math.floor(i / compatible.length)) % compatible.length];
        if (!inherent.includes(pick.id)) inherent.push(pick.id);
      }
      items.push(Object.freeze({
        id: slugify(name),
        name,
        slot,
        category: ARMOUR_SLOT_CATEGORY[slot],
        rarity,
        value: Math.round(profile.baseValue * power * (1 + RARITIES[rarity].order * 0.35)),
        levelReq: VARIANT_LEVEL_REQ[variant],
        stats: Object.freeze(stats),
        enchantments: Object.freeze(inherent),
        sockets: ENCHANT_SOCKETS_BY_RARITY[rarity],
        domain,
        identity,
        lootOnly: rarity === 'mythic',
        description: `${profile.note}${identity
          ? ' Deep violet work for the Darkness-spirit identity — not a fifth domain, and it grants no Sleeve.'
          : domain
            ? ` ${domain[0].toUpperCase()}${domain.slice(1)}-flavoured field craft; flavour and fit only, no Sleeve power.`
            : ' Plain, honest field gear.'}`,
      }));
    });
  });
  return items;
}

export const ARMOUR_ITEMS: readonly ArmourItem[] = Object.freeze(buildCatalogue());

export const ARMOUR_BY_ID: Readonly<Record<string, ArmourItem>> = Object.freeze(
  Object.fromEntries(ARMOUR_ITEMS.map((item) => [item.id, item])),
);

export function armourById(id: unknown): ArmourItem | null {
  return typeof id === 'string' ? ARMOUR_BY_ID[id] || null : null;
}

export function armourForSlot(slot: ArmourSlot): ArmourItem[] {
  return ARMOUR_ITEMS.filter((item) => item.slot === slot);
}

// ---- Pricing ------------------------------------------------------------
// Scrap price book (shared multipliers) and a separate Shard tier table.
// The two currencies never convert; each game charges in its own.
export function armourBuyPrice(itemOrId: ArmourItem | string): number {
  const item = typeof itemOrId === 'string' ? armourById(itemOrId) : itemOrId;
  return Math.max(1, Math.round((item?.value || 0) * ECONOMY.buyMultiplier));
}
export function armourSellPrice(itemOrId: ArmourItem | string): number {
  const item = typeof itemOrId === 'string' ? armourById(itemOrId) : itemOrId;
  return Math.max(1, Math.round((item?.value || 0) * ECONOMY.sellMultiplier));
}
const SHARD_PRICE_BY_RARITY: Record<RarityId, number> = Object.freeze({
  common: 1, uncommon: 2, rare: 3, epic: 5, legendary: 8, mythic: 0,
});
export function armourShardPrice(itemOrId: ArmourItem | string): number {
  const item = typeof itemOrId === 'string' ? armourById(itemOrId) : itemOrId;
  return item ? SHARD_PRICE_BY_RARITY[item.rarity] : 0;
}
export function armourShardSellPrice(itemOrId: ArmourItem | string): number {
  return Math.max(0, Math.floor(armourShardPrice(itemOrId) / 2));
}

// ---- State --------------------------------------------------------------
export interface ArmourState {
  owned: string[];
  equipped: Record<ArmourSlot, string>;
  customEnchants: Record<string, string[]>;
}

const emptyEquipped = (): Record<ArmourSlot, string> =>
  Object.fromEntries(ARMOUR_SLOTS.map((slot) => [slot, ''])) as Record<ArmourSlot, string>;

export function emptyArmourState(): ArmourState {
  return { owned: [], equipped: emptyEquipped(), customEnchants: {} };
}

/** Sanitise any snapshot/save fragment into a valid armour state. */
export function normalizeArmourState(snapshot: unknown): ArmourState {
  const state = emptyArmourState();
  if (!snapshot || typeof snapshot !== 'object') return state;
  const raw = snapshot as Partial<ArmourState>;
  const seen = new Set<string>();
  for (const id of Array.isArray(raw.owned) ? raw.owned : []) {
    if (typeof id !== 'string' || !armourById(id) || seen.has(id)) continue;
    seen.add(id);
    state.owned.push(id);
  }
  for (const slot of ARMOUR_SLOTS) {
    const id = raw.equipped?.[slot];
    const item = armourById(id);
    if (item && item.slot === slot && seen.has(item.id)) state.equipped[slot] = item.id;
  }
  const rawEnchants = raw.customEnchants && typeof raw.customEnchants === 'object'
    ? raw.customEnchants : {};
  for (const id of state.owned) {
    const item = armourById(id) as ArmourItem;
    const list = Array.isArray(rawEnchants[id]) ? rawEnchants[id] : [];
    const kept: string[] = [];
    for (const enchId of list) {
      const def = enchantmentById(enchId);
      if (!def || kept.length >= item.sockets) continue;
      if (!enchantmentFitsSlot(def, item.slot)) continue;
      if (item.enchantments.includes(def.id) || kept.includes(def.id)) continue;
      kept.push(def.id);
    }
    if (kept.length) state.customEnchants[id] = kept;
  }
  return state;
}

export interface ArmourResult {
  ok: boolean;
  reason: string;
  state: ArmourState;
  previous?: string;
  balance?: number;
}

const cloneState = (state: ArmourState): ArmourState => normalizeArmourState(state);
const fail = (state: ArmourState, reason: string): ArmourResult =>
  ({ ok: false, reason, state: cloneState(state) });

export function addArmour(state: ArmourState, id: string): ArmourResult {
  const item = armourById(id);
  if (!item) return fail(state, 'unknown-item');
  if (state.owned.includes(id)) return fail(state, 'already-owned');
  const next = cloneState(state);
  next.owned.push(id);
  return { ok: true, reason: 'added', state: next };
}

export function removeArmour(state: ArmourState, id: string): ArmourResult {
  if (!state.owned.includes(id)) return fail(state, 'not-owned');
  const next = cloneState(state);
  next.owned = next.owned.filter((owned) => owned !== id);
  for (const slot of ARMOUR_SLOTS) {
    if (next.equipped[slot] === id) next.equipped[slot] = '';
  }
  delete next.customEnchants[id];
  return { ok: true, reason: 'removed', state: next };
}

export function equipArmour(state: ArmourState, id: string, level = 1): ArmourResult {
  const item = armourById(id);
  if (!item) return fail(state, 'unknown-item');
  if (!state.owned.includes(id)) return fail(state, 'not-owned');
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  if (safeLevel < item.levelReq) return fail(state, 'level-required');
  const next = cloneState(state);
  const previous = next.equipped[item.slot];
  next.equipped[item.slot] = id;
  return { ok: true, reason: 'equipped', state: next, previous };
}

export function unequipArmour(state: ArmourState, slot: ArmourSlot): ArmourResult {
  if (!ARMOUR_SLOTS.includes(slot)) return fail(state, 'unknown-slot');
  if (!state.equipped[slot]) return fail(state, 'slot-empty');
  const next = cloneState(state);
  const previous = next.equipped[slot];
  next.equipped[slot] = '';
  return { ok: true, reason: 'unequipped', state: next, previous };
}

export function isEquipped(state: ArmourState, id: string): boolean {
  return ARMOUR_SLOTS.some((slot) => state.equipped[slot] === id);
}

/** Apply a player-chosen enchantment into a free socket (rare+ pieces). */
export function applyEnchantment(
  state: ArmourState, itemId: string, enchantmentId: string,
): ArmourResult {
  const item = armourById(itemId);
  const def = enchantmentById(enchantmentId);
  if (!item) return fail(state, 'unknown-item');
  if (!def) return fail(state, 'unknown-enchantment');
  if (!state.owned.includes(itemId)) return fail(state, 'not-owned');
  if (!enchantmentFitsSlot(def, item.slot)) return fail(state, 'wrong-slot');
  if (item.enchantments.includes(def.id)) return fail(state, 'already-inherent');
  const current = state.customEnchants[itemId] || [];
  if (current.includes(def.id)) return fail(state, 'already-applied');
  if (current.length >= item.sockets) return fail(state, 'no-free-socket');
  const next = cloneState(state);
  next.customEnchants[itemId] = [...(next.customEnchants[itemId] || []), def.id];
  return { ok: true, reason: 'enchanted', state: next };
}

export function removeEnchantment(
  state: ArmourState, itemId: string, enchantmentId: string,
): ArmourResult {
  const current = state.customEnchants[itemId] || [];
  if (!current.includes(enchantmentId)) return fail(state, 'not-applied');
  const next = cloneState(state);
  next.customEnchants[itemId] = (next.customEnchants[itemId] || [])
    .filter((id) => id !== enchantmentId);
  if (!next.customEnchants[itemId].length) delete next.customEnchants[itemId];
  return { ok: true, reason: 'enchantment-removed', state: next };
}

/** All enchantments on a piece: inherent plus player-applied. */
export function enchantmentsOn(
  state: ArmourState, itemId: string,
): { def: EnchantmentDef; magnitude: number; source: 'inherent' | 'socket' }[] {
  const item = armourById(itemId);
  if (!item) return [];
  const rows: { def: EnchantmentDef; magnitude: number; source: 'inherent' | 'socket' }[] = [];
  const push = (id: string, source: 'inherent' | 'socket') => {
    const def = enchantmentById(id);
    if (def) rows.push({ def, magnitude: scaledEnchantmentMagnitude(def, item.rarity), source });
  };
  item.enchantments.forEach((id) => push(id, 'inherent'));
  (state.customEnchants[itemId] || []).forEach((id) => push(id, 'socket'));
  return rows;
}

// ---- Aggregate bonuses & abilities --------------------------------------
export interface ArmourBonuses {
  stats: Record<ArmourStatKey, number>;
  /** Domain/identity field-kit synergy actually applied (flavour fit). */
  synergy: { key: string; pieces: number; defense: number; maxStamina: number }[];
  equippedCount: number;
}

/**
 * Total passive stats from equipped pieces: base stats, passive
 * enchantments, and field-kit synergy (3+ pieces sharing a domain flavour
 * or the Darkness-spirit identity: +2 DEF/+4 STA; 5+: +4 DEF/+8 STA).
 * Synergy is fit and familiarity, never Sleeve power.
 */
export function armourBonuses(state: ArmourState): ArmourBonuses {
  const clean = normalizeArmourState(state);
  const stats = Object.fromEntries(ARMOUR_STAT_KEYS.map((key) => [key, 0])) as
    Record<ArmourStatKey, number>;
  const flavourCounts = new Map<string, number>();
  let equippedCount = 0;
  for (const slot of ARMOUR_SLOTS) {
    const item = armourById(clean.equipped[slot]);
    if (!item) continue;
    equippedCount += 1;
    for (const key of ARMOUR_STAT_KEYS) {
      const value = item.stats[key];
      if (Number.isFinite(value)) stats[key] += value as number;
    }
    for (const row of enchantmentsOn(clean, item.id)) {
      if (row.def.trigger === 'passive'
        && (ARMOUR_STAT_KEYS as readonly string[]).includes(row.def.effect)) {
        stats[row.def.effect as ArmourStatKey] += row.magnitude;
      }
    }
    const flavour = item.identity || item.domain;
    if (flavour) flavourCounts.set(flavour, (flavourCounts.get(flavour) || 0) + 1);
  }
  const synergy: ArmourBonuses['synergy'] = [];
  for (const [key, pieces] of flavourCounts) {
    if (pieces < 3) continue;
    const defense = pieces >= 5 ? 4 : 2;
    const maxStamina = pieces >= 5 ? 8 : 4;
    stats.defense += defense;
    stats.maxStamina += maxStamina;
    synergy.push({ key, pieces, defense, maxStamina });
  }
  for (const key of ARMOUR_STAT_KEYS) {
    stats[key] = Math.round(stats[key] * 1000) / 1000;
  }
  return { stats, synergy, equippedCount };
}

export interface ActiveAbility {
  itemId: string;
  enchantmentId: string;
  name: string;
  trigger: EnchantmentTrigger;
  effect: string;
  magnitude: number;
  unit: string;
  cooldownSec: number;
  energyCost: number;
  staminaCost: number;
}

/** Non-passive enchantment abilities on equipped pieces, for combat/UI. */
export function armourAbilities(state: ArmourState): ActiveAbility[] {
  const clean = normalizeArmourState(state);
  const abilities: ActiveAbility[] = [];
  for (const slot of ARMOUR_SLOTS) {
    const item = armourById(clean.equipped[slot]);
    if (!item) continue;
    for (const row of enchantmentsOn(clean, item.id)) {
      if (row.def.trigger === 'passive') continue;
      abilities.push({
        itemId: item.id, enchantmentId: row.def.id, name: row.def.name,
        trigger: row.def.trigger, effect: row.def.effect,
        magnitude: row.magnitude, unit: row.def.unit,
        cooldownSec: row.def.cooldownSec, energyCost: row.def.energyCost,
        staminaCost: row.def.staminaCost,
      });
    }
  }
  return abilities;
}

/** Stat delta if `candidateId` replaced the piece in its slot. */
export function compareArmour(state: ArmourState, candidateId: string): ArmourStats | null {
  const candidate = armourById(candidateId);
  if (!candidate) return null;
  const current = armourById(state.equipped[candidate.slot]);
  const delta: ArmourStats = {};
  for (const key of ARMOUR_STAT_KEYS) {
    const diff = (candidate.stats[key] || 0) - (current?.stats[key] || 0);
    if (diff !== 0) delta[key] = Math.round(diff * 1000) / 1000;
  }
  return delta;
}

// ---- Shops & loot ---------------------------------------------------------
const SHOP_RARITY_CAP_BY_LEVEL = (level: number): RarityId =>
  level >= 8 ? 'legendary' : level >= 6 ? 'epic' : level >= 4 ? 'rare'
    : level >= 2 ? 'uncommon' : 'common';

/**
 * Deterministic shop stock: one rotating piece per slot (mythic is
 * loot-only and never stocked), gated by level. `rotation` advances the
 * stock (e.g. by day or settlement visit) without any RNG state.
 */
export function armourShopStock(
  { level = 1, rotation = 0, slot = null, count = 12 }:
  { level?: number; rotation?: number; slot?: ArmourSlot | null; count?: number } = {},
): ArmourItem[] {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  const cap = RARITIES[SHOP_RARITY_CAP_BY_LEVEL(safeLevel)].order;
  const slots = slot && ARMOUR_SLOTS.includes(slot) ? [slot] : [...ARMOUR_SLOTS];
  const stock: ArmourItem[] = [];
  slots.forEach((slotId, slotIndex) => {
    const eligible = armourForSlot(slotId).filter((item) => !item.lootOnly
      && item.levelReq <= safeLevel + 2
      && RARITIES[item.rarity].order <= cap);
    if (!eligible.length) return;
    const offset = Math.abs(Math.floor(rotation) || 0) * 3 + slotIndex * 5;
    stock.push(eligible[offset % eligible.length]);
  });
  return stock.slice(0, Math.max(0, Math.floor(count) || 0));
}

export function buyArmour(
  state: ArmourState, id: string, { balance = 0, price }:
  { balance?: number; price?: number } = {},
): ArmourResult {
  const item = armourById(id);
  if (!item) return fail(state, 'unknown-item');
  if (item.lootOnly) return fail(state, 'loot-only');
  if (state.owned.includes(id)) return fail(state, 'already-owned');
  const cost = Number.isFinite(price) ? Math.max(0, Math.floor(price as number))
    : armourBuyPrice(item);
  const safeBalance = Number.isFinite(balance) ? Math.floor(balance) : 0;
  if (safeBalance < cost) return { ...fail(state, 'insufficient-funds'), balance: safeBalance };
  const added = addArmour(state, id);
  if (!added.ok) return { ...added, balance: safeBalance };
  return { ok: true, reason: 'bought', state: added.state, balance: safeBalance - cost };
}

export function sellArmour(
  state: ArmourState, id: string, { balance = 0, price }:
  { balance?: number; price?: number } = {},
): ArmourResult {
  const item = armourById(id);
  if (!item) return fail(state, 'unknown-item');
  if (!state.owned.includes(id)) return fail(state, 'not-owned');
  const gain = Number.isFinite(price) ? Math.max(0, Math.floor(price as number))
    : armourSellPrice(item);
  const safeBalance = Number.isFinite(balance) ? Math.floor(balance) : 0;
  const removed = removeArmour(state, id);
  return { ok: true, reason: 'sold', state: removed.state, balance: safeBalance + gain };
}

export type ArmourLootSource = 'field' | 'elite' | 'boss' | 'tower';
const LOOT_CAP_BY_SOURCE: Record<ArmourLootSource, RarityId> = Object.freeze({
  field: 'rare', elite: 'epic', boss: 'legendary', tower: 'mythic',
});

/**
 * Weighted armour/accessory drop: roll a tier by the shared loot weights
 * (capped by source), then a uniform eligible piece in that tier, falling
 * to the nearest lower tier with one. Mythic only from tower-tier sources.
 */
export function rollArmourLoot(
  rng: () => number = Math.random,
  { ownedIds = [], level = 1, slot = null, category = null, luck = 0, source = 'field' }:
  {
    ownedIds?: readonly string[]; level?: number; slot?: ArmourSlot | null;
    category?: ArmourCategory | null; luck?: number; source?: ArmourLootSource;
  } = {},
): ArmourItem | null {
  const owned = new Set(Array.isArray(ownedIds) ? ownedIds : []);
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  const eligible = ARMOUR_ITEMS.filter((item) => !owned.has(item.id)
    && item.levelReq <= safeLevel + 3
    && (!slot || item.slot === slot)
    && (!category || item.category === category));
  if (!eligible.length) return null;
  const maxRarity = LOOT_CAP_BY_SOURCE[source] || 'rare';
  const rolled = RARITIES[rollRarity(rng, { maxRarity, luck })];
  for (let order = rolled.order; order >= 0; order -= 1) {
    const pool = eligible.filter((item) => RARITIES[item.rarity].order === order);
    if (!pool.length) continue;
    const roll = typeof rng === 'function' ? rng() : NaN;
    const clamped = Number.isFinite(roll) ? Math.min(Math.max(roll, 0), 0.999999999) : 0;
    return pool[Math.floor(clamped * pool.length)];
  }
  return null;
}

// ---- Browsing / display ---------------------------------------------------
export type ArmourSort = 'catalogue' | 'rarity-desc' | 'value-desc' | 'level-asc' | 'name';

export function filterArmourItems(
  items: readonly ArmourItem[] = ARMOUR_ITEMS,
  { slot = 'all', category = 'all', rarity = 'all', domain = 'all', query = '',
    sort = 'catalogue', ownedIds = null, equippedIds = null }:
  {
    slot?: ArmourSlot | 'all'; category?: ArmourCategory | 'all';
    rarity?: RarityId | 'all'; domain?: ArmourDomain | 'darkness-spirit' | 'all';
    query?: string; sort?: ArmourSort;
    ownedIds?: readonly string[] | null; equippedIds?: readonly string[] | null;
  } = {},
): ArmourItem[] {
  const owned = ownedIds ? new Set(ownedIds) : null;
  const equipped = equippedIds ? new Set(equippedIds) : null;
  const needle = typeof query === 'string' ? query.trim().toLowerCase().slice(0, 60) : '';
  const list: ArmourItem[] = (Array.isArray(items) ? [...items] : []).filter((item) => {
    if (!item) return false;
    if (slot !== 'all' && item.slot !== slot) return false;
    if (category !== 'all' && item.category !== category) return false;
    if (rarity !== 'all' && isRarity(rarity) && item.rarity !== rarity) return false;
    if (domain === 'darkness-spirit') { if (item.identity !== 'darkness-spirit') return false; }
    else if (domain !== 'all' && item.domain !== domain) return false;
    if (owned && !owned.has(item.id)) return false;
    if (equipped && !equipped.has(item.id)) return false;
    if (needle && !`${item.name} ${item.slot} ${item.category} ${item.rarity} ${item.domain || ''}`
      .toLowerCase().includes(needle)) return false;
    return true;
  });
  const byName = (a: ArmourItem, b: ArmourItem) => a.name.localeCompare(b.name);
  if (sort === 'rarity-desc') {
    list.sort((a, b) => RARITIES[b.rarity].order - RARITIES[a.rarity].order
      || b.value - a.value || byName(a, b));
  } else if (sort === 'value-desc') list.sort((a, b) => b.value - a.value || byName(a, b));
  else if (sort === 'level-asc') list.sort((a, b) => a.levelReq - b.levelReq || byName(a, b));
  else if (sort === 'name') list.sort(byName);
  return list;
}

export function armourStatLine(stats: ArmourStats): string {
  return ARMOUR_STAT_KEYS
    .filter((key) => Number(stats?.[key]))
    .map((key) => {
      const value = stats[key] as number;
      const shown = FRACTION_STATS.has(key)
        ? `${value > 0 ? '+' : ''}${Math.round(value * 100)}%`
        : `${value > 0 ? '+' : ''}${value}`;
      return `${ARMOUR_STAT_LABELS[key]} ${shown}`;
    })
    .join(' · ');
}

export interface ArmourCard {
  id: string; name: string; slot: ArmourSlot; slotLabel: string;
  category: ArmourCategory; rarity: RarityId; rarityLabel: string;
  rarityColor: string; rarityTag: string; levelReq: number; value: number;
  buyPrice: number; sellPrice: number; shardPrice: number;
  statLine: string; description: string; domain: ArmourDomain | null;
  identity: 'darkness-spirit' | null; lootOnly: boolean;
  owned: boolean; equipped: boolean; sockets: number; socketsUsed: number;
  enchantments: { id: string; name: string; line: string; source: 'inherent' | 'socket' }[];
}

/** Display-ready card for one piece (rarity as colour AND label). */
export function armourCard(state: ArmourState, itemId: string): ArmourCard | null {
  const item = armourById(itemId);
  if (!item) return null;
  const tier = rarityOf(item);
  return {
    id: item.id, name: item.name, slot: item.slot,
    slotLabel: ARMOUR_SLOT_LABELS[item.slot], category: item.category,
    rarity: item.rarity, rarityLabel: tier.label, rarityColor: tier.color,
    rarityTag: rarityTag(item), levelReq: item.levelReq, value: item.value,
    buyPrice: armourBuyPrice(item), sellPrice: armourSellPrice(item),
    shardPrice: armourShardPrice(item), statLine: armourStatLine(item.stats),
    description: item.description, domain: item.domain, identity: item.identity,
    lootOnly: item.lootOnly, owned: state.owned.includes(item.id),
    equipped: isEquipped(state, item.id), sockets: item.sockets,
    socketsUsed: (state.customEnchants[item.id] || []).length,
    enchantments: enchantmentsOn(state, item.id).map((row) => ({
      id: row.def.id, name: row.def.name, source: row.source,
      line: `${row.def.name} (${row.def.trigger}): ${row.magnitude} ${row.def.unit}`
        + `${row.def.cooldownSec ? ` · ${row.def.cooldownSec}s cooldown` : ''}`
        + `${row.def.energyCost ? ` · ${row.def.energyCost} EN` : ''}`
        + `${row.def.staminaCost ? ` · ${row.def.staminaCost} STA` : ''}`
        + ` — ${row.def.description}`,
    })),
  };
}

export function armourSummary(state: ArmourState): {
  owned: number; equipped: number; catalogueSize: number;
  byRarity: Record<RarityId, number>; bonuses: ArmourBonuses;
} {
  const clean = normalizeArmourState(state);
  const byRarity = Object.fromEntries(
    (Object.keys(RARITIES) as RarityId[]).map((id) => [id, 0]),
  ) as Record<RarityId, number>;
  for (const id of clean.owned) {
    const item = armourById(id);
    if (item) byRarity[item.rarity] += 1;
  }
  return {
    owned: clean.owned.length,
    equipped: ARMOUR_SLOTS.filter((slot) => clean.equipped[slot]).length,
    catalogueSize: ARMOUR_ITEMS.length,
    byRarity,
    bonuses: armourBonuses(clean),
  };
}

// ---- Persistence (host slot) --------------------------------------------
// Armour lives in its own localStorage slot, like wardrobe/mounts: a story
// reset does not clear owned/worn pieces, and the slot rides save
// export/import (saveTransfer.ts). Bonuses are NEVER baked into the story
// save — the engine re-derives them from this state and subtracts the
// applied delta when checkpointing, so loading can never double-count.
export const ARMOURY_KEY = 'sleeves-threejs.armoury.v1';

export interface ArmourStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isArmourySave(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const raw = value as Partial<ArmourState>;
  return Array.isArray(raw.owned)
    && !!raw.equipped && typeof raw.equipped === 'object'
    && (raw.customEnchants === undefined
      || (!!raw.customEnchants && typeof raw.customEnchants === 'object'));
}

export function loadArmoury(storage: ArmourStorage = localStorage): ArmourState {
  try {
    const raw = storage.getItem(ARMOURY_KEY);
    return normalizeArmourState(raw === null ? null : JSON.parse(raw));
  } catch {
    return emptyArmourState();
  }
}

/** Returns false when storage is unavailable (quota/private mode) or the
 *  write does not read back — a silent no-op write must never look saved. */
export function saveArmoury(state: ArmourState, storage: ArmourStorage = localStorage): boolean {
  try {
    const text = JSON.stringify(normalizeArmourState(state));
    storage.setItem(ARMOURY_KEY, text);
    return storage.getItem(ARMOURY_KEY) === text;
  } catch {
    return false;
  }
}

/** Value equality over the sanitised shape (owned order is meaningful:
 *  it is the order pieces were acquired in). */
export function armourStatesEqual(a: ArmourState, b: ArmourState): boolean {
  return JSON.stringify(normalizeArmourState(a))
    === JSON.stringify(normalizeArmourState(b));
}

export type ArmouryCommitStatus = 'saved' | 'stale' | 'write-failed' | 'charge-failed';

/**
 * One Armoury action as a transaction. The panel computes `next` from
 * this tab's `base`; if the stored slot no longer matches `base`,
 * another tab/window changed it (a union merge would resurrect a piece
 * sold there and let its Shards be spent twice), so refuse and hand
 * back the stored state to adopt. Otherwise charge first, then save;
 * a failed save refunds the charge, so a buy/sell/equip can never
 * report success while the piece (or its price) silently vanishes on
 * reload. `state` is what the host should adopt in every outcome.
 */
export function commitArmouryChange({ base, next, storage = localStorage, charge, refund }: {
  base: ArmourState;
  next: ArmourState;
  storage?: ArmourStorage;
  charge?: () => boolean;
  refund?: () => boolean;
}): { status: ArmouryCommitStatus; state: ArmourState } {
  const stored = loadArmoury(storage);
  if (!armourStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (charge && !charge()) return { status: 'charge-failed', state: normalizeArmourState(base) };
  if (!saveArmoury(next, storage)) {
    refund?.();
    return { status: 'write-failed', state: normalizeArmourState(base) };
  }
  return { status: 'saved', state: normalizeArmourState(next) };
}

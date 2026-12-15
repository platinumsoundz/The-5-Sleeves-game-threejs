#!/usr/bin/env node
// Rarity tiers + weighted loot checks (local): six tiers common grey →
// mythic crimson with strictly decreasing loot weights (mirroring the 3D
// game's src/items.js), every weapon/tool/shop item/material/recipe
// tiered, weighted rolls honour caps/luck, crate bonus table covers all
// tiers, marketplace filter/sort by rarity, UI surfaces print the tier
// label via RarityTag.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-rarity-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/rarity.ts';`,
  `export * from '${root}/src/game/canon.ts';`,
  `export * from '${root}/src/game/crafting.ts';`,
  `export * from '${root}/src/game/marketplace.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const seeded = (seed = 42) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

// Six tiers, colours, weights
check(m.RARITY_LIST.map((t) => t.id).join() === 'common,uncommon,rare,epic,legendary,mythic',
  'tiers are common/uncommon/rare/epic/legendary/mythic in order');
check(new Set(m.RARITY_LIST.map((t) => t.color)).size === 6, 'every tier colour distinct');
check(m.RARITY_LIST.every((t, i, a) => i === 0 || t.lootWeight < a[i - 1].lootWeight),
  'loot weights strictly decrease with tier');
check(m.rarityTag('epic') === '[EPIC]' && m.lootName({ name: 'X', rarity: 'mythic' }) === '[MYTHIC] X',
  'plain-text loot tags carry the tier word');
check(m.rarityOf({ rarity: 'bogus' }).id === 'common', 'unknown rarity falls back to common');

// Every weapon/tool/shop/material/recipe tiered; all tiers represented
const tiered = [
  ...m.WEAPON_LIST, ...m.MODULE_LIST, ...m.SHOP_ITEMS, ...m.MATERIALS, ...m.CRAFT_RECIPES,
];
check(tiered.every((item) => m.isRarity(item.rarity)), 'every weapon/module/shop/material/recipe has a rarity');
for (const tier of m.RARITY_LIST) {
  check(tiered.some((item) => item.rarity === tier.id), `tier ${tier.id} represented in catalogues`);
}
check(m.MODULES_CATALOG['warden-toolkit'].rarity === 'mythic', 'mythic tool module exists');
check(m.WEAPONS_CATALOG['cipher-rail'].rarity === 'legendary', 'top weapon is legendary');

// Weighted rolls: caps, luck, distribution
check(m.rollRarity(() => 0) === 'common', 'roll 0 is common');
check(m.rollRarity(() => 0.999999) === 'mythic', 'roll ~1 is mythic uncapped');
check(m.rollRarity(() => 0.999999, { maxRarity: 'rare' }) === 'rare', 'maxRarity caps the roll');
check(m.rollRarity(() => 0, { minRarity: 'epic' }) === 'epic', 'minRarity floors the roll');
check(m.rollRarity(() => NaN) === 'common', 'corrupt rng clamps to common');
const highCount = (luck) => {
  const rng = seeded(7);
  let high = 0;
  for (let i = 0; i < 4000; i += 1) if (m.RARITIES[m.rollRarity(rng, { luck })].order >= 3) high += 1;
  return high;
};
check(highCount(1) > highCount(0), 'luck shifts rolls toward higher tiers');
const rng = seeded(99);
const tally = Object.fromEntries(m.RARITY_LIST.map((t) => [t.id, 0]));
for (let i = 0; i < 20000; i += 1) tally[m.rollRarity(rng)] += 1;
const counts = m.RARITY_LIST.map((t) => tally[t.id]);
check(counts.every((c, i) => i === 0 || c < counts[i - 1]),
  `distribution decreases by tier (${JSON.stringify(tally)})`);
check(tally.mythic / 20000 < 0.01, 'mythic under 1% of uncapped rolls');

// Crate bonus + bonus material tables
check(m.CRATE_BONUS_LOOT.every((e) => m.isRarity(e.rarity)), 'crate bonus entries tiered');
for (const tier of m.RARITY_LIST) {
  check(m.CRATE_BONUS_LOOT.some((e) => e.rarity === tier.id), `crate bonus covers ${tier.id}`);
}
check(m.rollCrateBonusLoot(() => 0.999999).rarity === 'mythic', 'crate bonus can roll mythic');
check(m.rollCrateBonusLoot(() => 0).rarity === 'common', 'crate bonus low roll is common');
check(m.rollBonusMaterial(() => 0.999999).rarity === 'rare', 'bonus material capped at rare');
check(m.MATERIALS.every((mat) => m.rollBonusMaterial(seeded(mat.id.length)).id),
  'bonus material always returns a material');

// Marketplace rarity filter/sort/search
const stats = {
  medPacks: 1, energyCells: 0, antidotes: 0, traumaKits: 0, staminaBoosts: 0,
  ownedUpgrades: [], materials: { salvage: 1, fibre: 0, 'cell-scrap': 0, herb: 0 },
  unlockedWeapons: ['pulse-blaster'], activeWeapon: 'pulse-blaster',
  unlockedModules: [], equippedModules: [],
};
const view = m.inventoryView(stats);
check(view.every((e) => m.isRarity(e.rarity)), 'inventory rows carry rarity');
check(m.filterInventory(view, { rarity: 'mythic' }).map((e) => e.id).join() === 'module:warden-toolkit',
  'rarity filter finds the mythic tool');
check(m.filterInventory(view, { sort: 'rarity-desc' })[0].rarity === 'mythic',
  'rarity sort puts mythic first');
check(m.filterInventory(view, { query: 'legendary' }).length >= 2,
  'search matches rarity label');

// UI + engine wiring (label + colour, never colour alone)
for (const [file, needle] of [
  ['src/components/ShopInventoryModal.tsx', 'RarityTag'],
  ['src/components/SkillTreeModal.tsx', 'RarityTag'],
  ['src/components/Marketplace.tsx', 'RarityTag'],
  ['src/components/StoryHUD.tsx', 'RarityTag'],
  ['src/components/RarityTag.tsx', 'tier.label'],
  ['src/game/FiveSleevesEngine.ts', 'rollCrateBonusLoot(this.lootRng)'],
  ['src/game/FiveSleevesEngine.ts', 'rollBonusMaterial(this.lootRng'],
  ['src/game/FiveSleevesEngine.ts', 'lootName(bonus)'],
]) {
  check(src(file).includes(needle), `${file} wires ${needle}`);
}

console.log(`\n${n} rarity checks passed`);

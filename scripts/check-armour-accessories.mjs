#!/usr/bin/env node
// Armour & accessories checks (local): 120 items / 12 slots shared with
// The-5-Sleeves-3D (src/armour-accessories.js), six rarity tiers colour +
// label, 28 enchantments + sockets, deterministic shop stock, weighted
// loot with source caps, equip/unequip, bonuses/synergy, canon guards,
// and the ArmouryPanel UI surface.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-armour-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/armourAccessories.ts';`,
  `export * from '${root}/src/game/rarity.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const seeded = (seed = 42) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

// Catalogue shape
check(m.ARMOUR_ITEMS.length === 120, '120 armour/accessory items');
check(m.ARMOUR_SLOTS.length === 12, '12 equip slots');
check(m.ARMOUR_SLOTS.every((s) => m.armourForSlot(s).length === 10), '10 pieces per slot');
check(new Set(m.ARMOUR_ITEMS.map((i) => i.id)).size === 120, 'unique item ids');
const counts = {};
for (const item of m.ARMOUR_ITEMS) counts[item.rarity] = (counts[item.rarity] || 0) + 1;
check(JSON.stringify(counts) === JSON.stringify({
  common: 36, uncommon: 24, rare: 24, epic: 12, legendary: 12, mythic: 12,
}), `rarity counts ${JSON.stringify(counts)}`);
check(m.ARMOUR_ITEMS.every((i) => i.lootOnly === (i.rarity === 'mythic')),
  'mythic is loot-only, everything else is not');
check(m.ARMOUR_ITEMS.filter((i) => i.category === 'accessory').length === 40,
  '40 accessories (neck/ring/bracelet/charm)');
check(m.ARMOUR_ITEMS[0].id === 'patched-hood'
  && m.ARMOUR_ITEMS[119].id === 'roadwarden-toolkit-charm',
'catalogue endpoints match the 3D game mirror');

// Canon
check(m.ARMOUR_ITEMS.every((i) => [null, 'wind', 'water', 'earth', 'fire'].includes(i.domain)),
  'domains are Wind/Water/Earth/Fire or none');
check(m.ARMOUR_ITEMS.filter((i) => i.identity === 'darkness-spirit')
  .every((i) => i.domain === null), 'Dark pieces are Darkness-spirit identity, no domain');
check(m.ARMOUR_ITEMS.some((i) => i.identity === 'darkness-spirit'), 'darkness-spirit pieces exist');
check(!m.ARMOUR_ITEMS.some((i) => /cipher/i.test(`${i.id} ${i.name}`)), 'Cipher is never an item');
check(/left forearm/.test(m.armourById('work-gloves').description)
  && /right wrist/.test(m.armourById('cord-bracelet').description),
'hands/bracelet leave the left-forearm Sleeve uncovered');

// Enchantments + sockets
check(m.ENCHANTMENTS.length === 28, '28 enchantments');
check(m.ARMOUR_ITEMS.every((i) => i.enchantments.length
  === m.INHERENT_ENCHANTMENTS_BY_RARITY[i.rarity]), 'inherent enchantments scale with rarity');
check(m.ARMOUR_ITEMS.every((i) => i.sockets === m.ENCHANT_SOCKETS_BY_RARITY[i.rarity]),
  'sockets scale with rarity (rare+ only)');
check(m.ENCHANTMENTS.filter((e) => e.trigger !== 'passive').length >= 12,
  'at least 12 active enchantment abilities');
check(m.ENCHANTMENTS.filter((e) => e.trigger !== 'passive')
  .every((e) => e.cooldownSec > 0 || e.energyCost > 0 || e.staminaCost > 0
    || e.trigger === 'exploration' || e.id === 'courteous-binding'),
'actives cost finite energy/stamina or carry cooldowns');

// Equip / unequip / sockets / normalize
let state = m.emptyArmourState();
state = m.addArmour(state, 'patched-vest').state;
state = m.addArmour(state, 'guardian-plate').state;
check(m.equipArmour(state, 'guardian-plate', 1).reason === 'level-required', 'level gate on equip');
const worn = m.equipArmour(state, 'patched-vest', 1);
check(worn.ok && m.isEquipped(worn.state, 'patched-vest'), 'equip works');
check(state.equipped.chest === '', 'equip does not mutate input state');
const swap = m.equipArmour(worn.state, 'guardian-plate', 9);
check(swap.previous === 'patched-vest', 'swap reports previous piece');
check(m.unequipArmour(swap.state, 'chest').ok, 'unequip works');
let socketState = m.addArmour(m.emptyArmourState(), 'gale-visor').state;
check(m.applyEnchantment(socketState, 'gale-visor', 'sprint-weave').reason === 'wrong-slot',
  'enchantment slot compatibility enforced');
socketState = m.applyEnchantment(socketState, 'gale-visor', 'focus-lens').state;
check(m.enchantmentsOn(socketState, 'gale-visor').length === 2, 'socketed enchantment listed');
check(m.removeEnchantment(socketState, 'gale-visor', 'focus-lens').ok, 'socket removal works');
const corrupt = m.normalizeArmourState({
  owned: ['patched-hood', 'patched-hood', 'nope'],
  equipped: { head: 'wire-ring', ring: 'wire-ring' },
});
check(corrupt.owned.length === 1 && corrupt.equipped.head === '' && corrupt.equipped.ring === '',
  'corrupt snapshots sanitised');

// Bonuses / synergy / abilities
let epic = m.emptyArmourState();
for (const item of m.ARMOUR_ITEMS.filter((i) => i.rarity === 'epic')) {
  epic = m.addArmour(epic, item.id).state;
}
for (const id of [...epic.owned]) epic = m.equipArmour(epic, id, 20).state;
const bonuses = m.armourBonuses(epic);
check(bonuses.equippedCount === 12 && bonuses.stats.defense > 30 && bonuses.stats.maxHp > 40,
  `full epic set bonuses DEF +${bonuses.stats.defense} HP +${bonuses.stats.maxHp}`);
check(bonuses.synergy.length >= 1, 'field-kit synergy applies at 3+ matching pieces');
check(m.armourAbilities(epic).length >= 4, 'active abilities surfaced for combat/UI');
check(m.compareArmour(epic, 'roadwarden-cuirass').defense > 0, 'compare delta vs worn piece');

// Shop / buy / sell
const stock = m.armourShopStock({ level: 1 });
check(stock.length === 12 && stock.every((i) => i.rarity === 'common'),
  'level-1 shop stock is 12 common pieces, one per slot');
check(m.armourShopStock({ level: 8, rotation: 2 }).every((i) => i.rarity !== 'mythic'),
  'mythic never stocked');
check(JSON.stringify(m.armourShopStock({ level: 5 }).map((i) => i.id))
  === JSON.stringify(m.armourShopStock({ level: 5 }).map((i) => i.id)),
'shop stock deterministic');
check(m.armourShardPrice('patched-hood') === 1 && m.armourShardPrice('guardian-plate') === 5
  && m.armourShardPrice('roadwarden-cuirass') === 0, 'Shard tier price table, mythic unpriced');
check(m.buyArmour(m.emptyArmourState(), 'roadwarden-cuirass', { balance: 99 }).reason === 'loot-only',
  'mythic cannot be bought');
const bought = m.buyArmour(m.emptyArmourState(), 'patched-hood', { balance: 10, price: 1 });
check(bought.ok && bought.balance === 9, 'buy deducts balance');
const sold = m.sellArmour(bought.state, 'patched-hood', { balance: bought.balance, price: 0 });
check(sold.ok && sold.state.owned.length === 0, 'sell removes piece');

// Loot
check(m.rollArmourLoot(() => 0.999999, { level: 20, source: 'field' }).rarity === 'rare',
  'field loot caps at rare');
check(m.rollArmourLoot(() => 0.999999, { level: 20, source: 'boss' }).rarity === 'legendary',
  'boss loot caps at legendary');
check(m.rollArmourLoot(() => 0.999999, { level: 20, source: 'tower' }).rarity === 'mythic',
  'tower loot can roll mythic');
check(m.rollArmourLoot(seeded(3), { level: 20, slot: 'ring', source: 'tower' }).slot === 'ring',
  'slot-filtered loot');
const rng = seeded(99);
const tally = {};
for (let i = 0; i < 6000; i += 1) {
  const drop = m.rollArmourLoot(rng, { level: 20, source: 'tower' });
  tally[drop.rarity] = (tally[drop.rarity] || 0) + 1;
}
check(tally.common > tally.uncommon && tally.uncommon > tally.rare && tally.rare > tally.epic,
  `loot distribution decreases by tier ${JSON.stringify(tally)}`);

// Browse / card / UI
check(m.filterArmourItems(m.ARMOUR_ITEMS, { rarity: 'mythic' }).length === 12,
  'filter by rarity');
const card = m.armourCard(m.emptyArmourState(), 'guardian-plate');
check(card.rarityLabel === 'Epic' && card.rarityColor === m.RARITIES.epic.color
  && /DEF \+/.test(card.statLine), 'card carries rarity label + colour + stat line');
const panel = readFileSync(join(root, 'src/components/ArmouryPanel.tsx'), 'utf8');
check(/armourAccessories/.test(panel) && /RarityTag/.test(panel),
  'ArmouryPanel wired to shared module with rarity tags');
check(/Darkness-spirit identity/.test(panel) && /Cipher is never an item/.test(panel),
  'ArmouryPanel prints the canon note');
check(/Equip/.test(panel) && /Unequip/.test(panel) && /Buy/.test(panel) && /Sell/.test(panel),
  'ArmouryPanel exposes equip/unequip/buy/sell');


// Transactional commit: stale tab, charge, verified save, refund
const fakeStorage = (seed = {}) => {
  const map = new Map(Object.entries(seed));
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
};
const base = m.addArmour(m.emptyArmourState(), 'patched-hood').state;
const nextBuy = m.buyArmour(base, 'patched-vest', { balance: 10, price: 1 });
{
  const store = fakeStorage();
  m.saveArmoury(base, store);
  let charged = 0;
  const done = m.commitArmouryChange({
    base, next: nextBuy.state, storage: store,
    charge: () => { charged -= 1; return true; },
    refund: () => { charged += 1; return true; },
  });
  check(done.status === 'saved' && charged === -1
    && m.loadArmoury(store).owned.includes('patched-vest'),
  'commit charges once and persists the bought piece');
}
{
  // Another tab sold the hood; this stale tab must not resurrect it.
  const store = fakeStorage();
  m.saveArmoury(m.emptyArmourState(), store);
  let charged = false;
  const done = m.commitArmouryChange({
    base, next: nextBuy.state, storage: store,
    charge: () => { charged = true; return true; },
  });
  check(done.status === 'stale' && !charged && done.state.owned.length === 0
    && m.loadArmoury(store).owned.length === 0,
  'stale tab refused, sold piece not resurrected, nothing charged');
}
{
  const store = fakeStorage();
  m.saveArmoury(base, store);
  const quota = { getItem: store.getItem, setItem: () => { throw new Error('quota'); } };
  let balance = 10;
  const done = m.commitArmouryChange({
    base, next: nextBuy.state, storage: quota,
    charge: () => { balance -= 1; return true; },
    refund: () => { balance += 1; return true; },
  });
  check(done.status === 'write-failed' && balance === 10
    && m.armourStatesEqual(done.state, base),
  'failed save refunds the Shards and keeps the old state');
}
{
  const store = fakeStorage();
  m.saveArmoury(base, store);
  const done = m.commitArmouryChange({
    base, next: nextBuy.state, storage: store, charge: () => false,
  });
  check(done.status === 'charge-failed'
    && !m.loadArmoury(store).owned.includes('patched-vest'),
  'failed charge writes nothing');
  const silent = { getItem: () => null, setItem: () => {} };
  check(m.saveArmoury(base, silent) === false,
    'silent no-op write does not read back as saved');
}
{
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8');
  check(/commitArmouryChange/.test(app) && /adjustShards\(-delta\)/.test(app),
    'App commits armoury transactionally with refund');
  check(/nothing was charged, granted or sold/.test(panel),
    'ArmouryPanel reports stale/write/charge refusal plainly');
  const sw = readFileSync(join(root, 'public/sw.js'), 'utf8');
  check(sw.includes("const VERSION = 'v24'"), 'service worker cache bumped to v15');
}

console.log(`\nAll ${n} armour/accessories checks passed.`);

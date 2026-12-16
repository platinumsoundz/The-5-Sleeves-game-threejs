#!/usr/bin/env node
// Digging/gardening/gathering checks (local): shared design with the 3D
// game — same catalogue, prices, nodes and state shape. Pinned node
// values below match 3d/test/gathering.test.js so the games cannot drift.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-gathering-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/gathering.ts';`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const nodeOfKind = (kind, region = 'centre') =>
  m.GATHER_NODES.find((node) => node.kind === kind && node.region === region);

// Catalogue parity: 6 tool kinds x 4 rarities with durability.
check(m.GATHER_TOOLS.length === 24, '24 harvest tools (6 kinds x 4 rarities)');
for (const kind of ['shovel', 'hoe', 'axe', 'pickaxe', 'sickle', 'shears']) {
  const rows = m.GATHER_TOOLS.filter((tool) => tool.kind === kind);
  check(rows.map((row) => row.rarity).join() === 'common,uncommon,rare,epic',
    `${kind} rarity ladder`);
  check(rows.every((row, i) => i === 0 || row.maxDurability > rows[i - 1].maxDurability),
    `${kind} durability rises with rarity`);
}
check(m.CROPS.length === 4 && m.GATHER_FOODS.every((food) => food.hunger > 0),
  '4 crops, garden foods feed hunger');
check(!/cipher/i.test(JSON.stringify([m.GATHER_TOOLS, m.CROPS, m.GATHER_RECIPES])),
  'Cipher is never a tool, crop or recipe');

// Map safety: every designated node clear of roads/settlements/towers,
// pinned first/last identical to the 3D game.
check(m.GATHER_NODES.length === 48, '48 designated nodes');
check(m.GATHER_NODES.every((node) => m.gatheringSafetyAt(node).safe),
  'every node map-safe (roads/settlements/towers clear)');
const first = m.GATHER_NODES[0];
check(first.id === 'centre-dig-spot-1' && first.x === 561 && first.z === -542,
  'first node pinned (centre-dig-spot-1)');
const last = m.GATHER_NODES.at(-1);
check(last.id === 'dark-shed-hide-8' && last.x === -1593 && last.z === -1290,
  'last node pinned (dark-shed-hide-8)');
check(m.GATHER_NODES.filter((node) => node.region === 'dark')
  .every((node) => node.domain === null), 'Dark nodes carry no domain');

const state = m.emptyGathering();
check(state.tools.shovel === 40 && state.tools.hoe === 40 && state.tools.sickle === 40,
  'starter shovel/hoe/sickle kit');
check(m.attemptDigAt(state, { x: 0, z: -1500 }).reason === 'road', 'roads never dug');
check(m.attemptDigAt(state, { x: 0, z: -2300 }).reason === 'settlement',
  'settlements never dug');
check(m.attemptDigAt(state, { x: 0, z: -3700 }).reason === 'tower', 'towers never dug');
check(m.attemptDigAt(state, { x: 1200, z: 1200 }).reason === 'not-designated',
  'open ground never dug');
const dig = nodeOfKind('dig-spot');
const dug = m.attemptDigAt(state, { x: dig.x, z: dig.z }, { rng: () => 0.1 });
check(dug.ok && dug.yields.stone >= 2 && state.tools.shovel === 39,
  'designated dig yields stone and wears the shovel');
check(m.useGatherNode(state, dig.id).reason === 'hole-refilling', 'hole refills');
check(m.tickGathering(state, 241).refilled.includes(dig.id), 'hole refilled by time');

// Gardening: seed -> in-game time -> harvest -> hunger.
const plot = nodeOfKind('garden-plot');
check(m.useGatherNode(state, plot.id, { cropId: 'road-grain' }).ok, 'plant grain');
check(m.useGatherNode(state, plot.id).reason === 'still-growing', 'crop grows over time');
m.tickGathering(state, 720);
check(m.plotView(state, plot.id).stage === 'ready', 'ripe after one in-game day');
check(m.useGatherNode(state, plot.id).ok && state.foods['grain-cake'] === 3,
  'harvest yields grain cakes');
check(m.eatGatheredFood(state, 'grain-cake', 20).hungerGain === 34,
  'garden food feeds hunger');

// Gather + craft chains.
check(m.useGatherNode(state, nodeOfKind('deadfall-timber').id).reason === 'missing-tool',
  'timber needs an axe');
check(m.craftGathering(state, 'craft-axe').ok, 'craft first axe from starter materials');
check(m.useGatherNode(state, nodeOfKind('deadfall-timber').id).ok, 'gather timber');
state.tools.pickaxe = 40;
check(m.useGatherNode(state, nodeOfKind('ore-vein', 'earth').id).ok, 'mine iron ore');
check(m.useGatherNode(state, nodeOfKind('ore-vein', 'fire').id).reason === 'tool-too-weak',
  'ember ore needs Towersteel pickaxe');
state.tools['pickaxe-towersteel'] = 180;
check(m.useGatherNode(state, nodeOfKind('ore-vein', 'fire').id).ok, 'mine ember ore');
state.tools.shears = 40;
check(m.useGatherNode(state, nodeOfKind('cotton-patch').id).ok
  && state.materials.cotton >= 3, 'clip cotton');
check(m.useGatherNode(state, nodeOfKind('shed-hide').id).ok
  && state.materials['animal-skin'] >= 3, 'gather shed hide (no hunting)');
state.materials = { 'animal-skin': 4, cotton: 6, 'iron-ore': 5, timber: 2, leather: 2 };
check(m.craftGathering(state, 'tan-leather').ok && state.materials.leather === 3,
  'skin -> leather');
check(m.craftGathering(state, 'weave-cloth').ok && state.materials.cloth === 1,
  'cotton -> cloth');
const coat = m.craftGathering(state, 'craft-leather-coat', { ownedGear: [] });
check(coat.ok && coat.output.id === 'filter-coat' && coat.output.defense === 5,
  'leather+cloth -> armour');
check(m.craftGathering(state, 'craft-leather-coat', { ownedGear: ['filter-coat'] })
  .reason === 'already-owned', 'duplicate armour refused before spending');
const katana = m.craftGathering(state, 'craft-katana', { ownedGear: [] });
check(katana.ok && katana.output.id === 'field-katana' && katana.output.attack === 7,
  'ore -> weapon');

// Shop: buy/repair/seed/sell in Shards.
const shop = m.emptyGathering();
shop.tools.shovel = 0;
const repairQuote = m.gatherToolQuote(shop, 'shovel',
  { currency: 'shards', priceMultiplier: 1.12 });
check(repairQuote.isRepair && repairQuote.basePrice === 2
  && repairQuote.price === Math.round(2 * 1.12)
  && /◆ Repair/.test(repairQuote.label) && repairQuote.minTargetPx === 44,
'repair quote: display = debit, till rounding');
const repair = m.purchaseGatherTool(shop, 'shovel',
  { currency: 'shards', balance: 10, priceMultiplier: 1.12 });
check(repair.ok && repair.reason === 'repaired' && repair.cost === repairQuote.price
  && shop.tools.shovel === 40, 'broken tool repairs at till price');
check(m.purchaseSeed(shop, 'root-veg', { currency: 'shards', balance: 5 }).ok
  && shop.materials['root-seed'] === 3, 'seed pack bought');
check(m.sellGatheringItem(shop, 'root-seed').sellShards === 1, 'material sells');

// Sanitise forged saves.
const forged = m.sanitizeGathering({
  tools: { shovel: 9999, bogus: 3 }, materials: { timber: 500 },
  plots: { bogus: { cropId: 'road-grain', ageSeconds: 1 } },
});
check(forged.tools.shovel === 40 && forged.materials.timber === 99
  && Object.keys(forged.plots).length === 0, 'forged gathering save sanitised');
check(m.sanitizeGathering(undefined).tools.sickle === 40, 'old saves gain starter kit');

// Host wiring.
const engine = src('src/game/FiveSleevesEngine.ts');
check(engine.includes('tickGathering(this.stats.gathering, dt)')
  && engine.includes('nearestGatherNode(')
  && engine.includes('useGatherNode(this.stats.gathering')
  && engine.includes('gatheringSnapshot(this.stats.gathering)')
  && engine.includes('sanitizeGathering(save.gathering)')
  && engine.includes('gatheringAction('),
  'engine ticks, interacts, prompts and persists gathering');
const modal = src('src/components/ShopInventoryModal.tsx');
check(modal.includes('GATHER_TOOLS') && modal.includes('GATHER_RECIPES')
  && modal.includes('onGatheringAction') && modal.includes('RarityTag'),
  'shop sells tools/seeds and crafts with rarity tags');
const types = src('src/types/game.ts');
check(types.includes('gathering:') && types.includes("'gathering'"),
  'stats/save/prompt types carry gathering');

console.log(`\n${n} gathering checks passed.`);

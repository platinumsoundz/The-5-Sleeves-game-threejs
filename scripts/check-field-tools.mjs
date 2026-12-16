#!/usr/bin/env node
// Field tools & fishing checks (local): shared design with the 3D game —
// same catalogue, prices, odds and state shape. Pinned values match
// 3d/test/field-tools.test.js so the two games cannot drift.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-field-tools-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/fieldTools.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

check(m.FIELD_TOOLS.length === 5 && m.FIELD_TOOLS.filter((t) => t.kind === 'rod').length === 4,
  '4 rods + cook kit catalogue');
check(m.BAIT_ITEMS.length === 3 && m.FISH_SPECIES.length === 5, '3 bait, 5 fish species');
check(m.FISH_SPECIES.map((f) => f.id).join() ===
  'mistglass-minnow,lantern-perch,stoneback-eel,gale-trout,stillwater-king',
  'same five stillwater fish as the minigame/3D');
check(m.FIELD_TOOLS[0].priceScrap === 45 && m.FIELD_TOOLS[3].priceShards === 14
  && m.COOKED_FISH.hunger === 55, 'pinned prices/hunger match 3D');

const fresh = m.emptyFieldTools();
check(m.bestRod(fresh).id === 'reed-fishing-rod' && fresh.bait['crumb-bait'] === 3,
  'starter reed rod + bait (no hard lock)');
check(JSON.stringify(m.sanitizeFieldTools(undefined)) === JSON.stringify(fresh),
  'migrated saves gain starter kit');
const forged = m.sanitizeFieldTools({
  ownedTools: ['cipher-rod'], fish: { dragon: 5 }, caughtSpecies: ['cipher'],
});
check(forged.ownedTools.length === 0 && !forged.fish.dragon
  && forged.caughtSpecies.length === 0, 'forged tools/fish/species dropped');

const state = m.emptyFieldTools();
check(m.purchaseFieldTool(state, 'reed-fishing-rod', { balance: 99 }).reason === 'already-owned',
  'starter rod already owned');
const rodQuote = m.fieldToolQuote(state, 'stillwater-fishing-rod',
  { currency: 'shards', priceMultiplier: 1 });
check(rodQuote.tradeIn?.id === 'reed-fishing-rod' && rodQuote.tradeInCredit === 0
  && rodQuote.netBasePrice === 5 && rodQuote.price === 5
  && /trade-in Reed Fishing Rod −0/.test(rodQuote.label)
  && rodQuote.minTargetPx === 44 && rodQuote.paidBalance === false,
'rod quote: display = debit, honest 0 Shard trade-in credit');
const upgrade = m.purchaseFieldTool(state, 'stillwater-fishing-rod',
  { currency: 'shards', balance: 99 });
check(upgrade.ok && upgrade.cost === rodQuote.price
  && upgrade.tradeInId === 'reed-fishing-rod'
  && !state.ownedTools.includes('reed-fishing-rod')
  && m.bestRod(state).id === 'stillwater-fishing-rod',
'rod upgrade: trade-in rod really removed');
check(m.purchaseBait(state, 'crumb-bait', { currency: 'shards', balance: 9 }).added === 5,
  'bait pack grants 5');

check(m.fishingGate(state, 'well').ok === false
  && /Wells are for drinking/.test(m.fishingGate(state, 'well').message),
  'wells gated with clear message');
const caught = m.castFishing(state, { sourceKind: 'pond', sourceId: 'water-pond', rng: () => 0 });
check(caught.caught && caught.fish.id === 'mistglass-minnow' && caught.newSpecies,
  'cast catches + records species');
check(m.castFishing(state, { sourceKind: 'pond', sourceId: 'water-pond', rng: () => 0 }).reason
  === 'spot-resting', 'spot rests after a cast');
for (let i = 0; i < 20; i += 1) m.tickFieldTools(state, 5);
state.bait = {};
check(m.castFishing(state, { sourceKind: 'spring', sourceId: 'fire-spring', rng: () => 0.99 }).reason
  === 'no-bite', 'bait optional; no-bite is a clean miss');

state.fish['lantern-perch'] = 1;
check(m.cookFish(state, 'lantern-perch').reason === 'no-cook-kit',
  'cooking gated on cook kit');
m.purchaseFieldTool(state, 'field-cook-kit', { currency: 'shards', balance: 99 });
check(m.cookFish(state, 'lantern-perch').ok && state.cookedFish === 1, 'cook fish with kit');
check(m.eatFish(state, 'cooked-fish', 10).hungerGain === 55, 'cooked fish feeds hunger');
state.fish['stoneback-eel'] = 1;
const sold = m.sellFish(state, 'stoneback-eel');
check(sold.ok && sold.sellShards === 2 && sold.sellScrap === 80, 'sell fish sink');
check(m.fishCodexView(state).length === 5, 'fish codex view lists all species');

// Host wiring: engine cast/action/save, shop section, prompt.
const engine = src('src/game/FiveSleevesEngine.ts');
check(engine.includes('castFishingHere') && engine.includes('fieldToolAction')
  && engine.includes("code === 'Digit0'"), 'engine cast [0] + shop actions wired');
check(engine.includes('fieldTools: fieldToolsSnapshot(this.stats.fieldTools)')
  && engine.includes('sanitizeFieldTools(save.fieldTools)'), 'field tools persist in story save');
const shop = src('src/components/ShopInventoryModal.tsx');
check(shop.includes('Field Tools &amp; Fishing') && shop.includes('onFieldToolAction'),
  'shop field-tools section rendered');
console.log(`\n${n} field-tools checks passed`);

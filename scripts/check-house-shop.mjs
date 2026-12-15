#!/usr/bin/env node
// Second-house ledger + shop-counter checks: the proximity
// prompt/[E] front ends (houseLedger.ts over the existing
// home-base/base-building state, for wind-house-0; shopCounter.ts
// over the existing canon catalogue). Both report existing state
// and point at the existing panels; they claim/build/store/buy/
// sell/grant nothing and only fire inside their building near the
// station (never through a wall).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-house-shop-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/shopCounter.ts';`,
  `export * from '${root}/src/game/houseLedger.ts';`,
  `export * from '${root}/src/game/hearthCooking.ts';`,
  `export * from '${root}/src/game/canon.ts';`,
  `export * from '${root}/src/game/homeBase.ts';`,
  `export * from '${root}/src/game/terrainWaterLava.ts';`,
  '',
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => {
  if (!c) throw new Error(`FAIL: ${msg}`);
  console.log(`ok ${++n} - ${msg}`);
};

const world = m.buildBlueprintWorld({ groundHeightAt: m.terrainHeightAt });
const house0 = world.enterableBuildings
  .find((b) => b.placementId === 'wind-house-0');
const house9 = world.enterableBuildings
  .find((b) => b.placementId === 'wind-house-9');
const shop = world.enterableBuildings
  .find((b) => b.placementId === 'wind-shop-1');
const inn = world.enterableBuildings.find((b) => b.placementId === 'wind-inn-7');
check(!!house0 && house0.kind === 'house' && !!house9 && !!shop
  && shop.kind === 'shop' && !!inn,
  'second Wind House + Wind Shop + first House + Inn built');
check(house0.id !== house9.id && house0.label !== house9.label
  && house0.householdStation.id !== house9.householdStation.id,
  'two Wind houses carry distinct id/label/station (no marker/prompt collision)');
check(shop.counterStation.grants === false
  && shop.counterStation.promptWired === true
  && shop.counterStation.reuses === 'canon.SHOP_ITEMS'
  && shop.householdStation === null && house0.counterStation === null
  && house0.householdStation.grants === false
  && house0.householdStation.promptWired === true
  && inn.counterStation === null && inn.householdStation === null,
  'counter + ledger grant nothing, reuse existing systems; stations kind-exclusive');
check(m.validateBlueprintWorld(world).length === 0,
  'validateBlueprintWorld clean incl. house/shop doorway/shelter/marker');
check(m.SHOP_ITEMS.length > 0
  && world.shops.every((row) => row.purchasesWired === true),
  'existing canon catalogue present; keeper stalls purchases wired via liveStations');
check(shop.domain === 'wind' && house0.domain === 'wind'
  && world.enterableBuildings.find((b) => b.placementId === 'dark-inn-7')
    .domain === null,
  'canon: Wind buildings domain wind, Dark inn domain null (not a domain)');

// Second-house prompt gating: inside only, never through a wall.
check(m.usableHouseholdStation(world.enterableBuildings,
  house0.interiorSpawn.x, house0.interiorSpawn.z) === house0,
  'second house interior spawn is within ledger prompt range');
check(m.usableHouseholdStation(world.enterableBuildings,
  house0.householdStation.position.x,
  house0.householdStation.position.z) === house0,
  'at the second household ledger the station is usable');
check(m.usableHouseholdStation(world.enterableBuildings,
  house0.entry.x, house0.entry.z) === null,
  'outside the second house door: no ledger prompt');
const house0BehindWall = {
  x: house0.centre.x - Math.sin(house0.rotationY) * 3.2,
  z: house0.centre.z - Math.cos(house0.rotationY) * 3.2,
};
check(m.usableHouseholdStation(world.enterableBuildings,
  house0BehindWall.x, house0BehindWall.z) === null,
  'behind the second house back wall: no prompt through the wall');
check(m.usableCounterStation(world.enterableBuildings,
  house0.interiorSpawn.x, house0.interiorSpawn.z) === null
  && m.usableHouseholdStation(world.enterableBuildings,
    shop.interiorSpawn.x, shop.interiorSpawn.z) === null
  && m.usableCookingStation(world.enterableBuildings,
    shop.interiorSpawn.x, shop.interiorSpawn.z) === null,
  'no cross-kind counter/ledger/hearth prompts inside house/shop');

// Second-house ledger over real home-base state (same as first house).
const empty = m.sanitizeHomeBase(null);
const ledgerResult = m.useHouseholdLedger(house0, empty);
check(ledgerResult.ok === true && ledgerResult.grants === false
  && ledgerResult.message.startsWith(house0.label)
  && /claims and grants nothing/.test(ledgerResult.message)
  && empty.placements.length === 0,
  'second-house ledger guides to existing claim route, claims/grants nothing');

// Shop prompt gating: inside only, never through a wall.
check(m.usableCounterStation(world.enterableBuildings,
  shop.interiorSpawn.x, shop.interiorSpawn.z) === shop,
  'shop interior spawn is within counter prompt range');
check(m.usableCounterStation(world.enterableBuildings,
  shop.counterStation.position.x, shop.counterStation.position.z) === shop,
  'at the shop counter the station is usable');
check(m.usableCounterStation(world.enterableBuildings,
  shop.entry.x, shop.entry.z) === null,
  'outside the shop door (by the keeper stall): no counter prompt');
const shopBehindWall = {
  x: shop.centre.x - Math.sin(shop.rotationY) * 3.2,
  z: shop.centre.z - Math.cos(shop.rotationY) * 3.2,
};
check(m.usableCounterStation(world.enterableBuildings,
  shopBehindWall.x, shopBehindWall.z) === null,
  'behind the shop back wall: no prompt through the wall');

// Counter view/use over the real catalogue: broke, flush, owned-out.
const cheapest = m.SHOP_ITEMS.slice()
  .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id))[0];
const broke = { shards: 0, ownedUpgradeIds: [] };
const brokeView = m.shopCounterView(shop, broke);
check(brokeView.shards === 0 && brokeView.affordable === 0
  && brokeView.grants === false && /Shop Counter/.test(brokeView.label)
  && /shop \[B\]/.test(brokeView.label),
  'broke view: 0 Shards, nothing affordable, points at shop [B]');
const brokeResult = m.useShopCounter(shop, broke);
check(brokeResult.ok === true && brokeResult.grants === false
  && brokeResult.message.includes(cheapest.name)
  && /buys, sells and grants nothing/.test(brokeResult.message)
  && /never convert to credits/.test(brokeResult.message),
  'broke use names cheapest existing catalogue item, grants nothing');
const flush = { shards: 999, ownedUpgradeIds: [] };
const flushView = m.shopCounterView(shop, flush);
check(flushView.affordable === m.SHOP_ITEMS.length
  && flushView.catalogueSize === m.SHOP_ITEMS.length,
  'flush view: whole existing catalogue affordable, single-sourced');
const allUpgrades = m.SHOP_ITEMS
  .filter((item) => item.kind === 'upgrade').map((item) => item.id);
const ownedOut = { shards: 999, ownedUpgradeIds: allUpgrades };
check(m.shopCounterView(shop, ownedOut).affordable
  === m.SHOP_ITEMS.filter((item) => item.kind === 'consumable').length,
  'owned upgrades leave the buyable count; consumables stay buyable');
const forged = m.useShopCounter(shop, {
  shards: Number.NaN, ownedUpgradeIds: ['forged-upgrade'],
});
check(forged.shards === 0 && forged.affordable === 0
  && forged.grants === false,
  'forged balance/ids sanitise to 0 Shards, grant nothing');
check(broke.shards === 0 && flush.shards === 999
  && ownedOut.ownedUpgradeIds.length === allUpgrades.length,
  'counter reads never mutate the snapshot (no buy/sell/grant)');

const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(engine.includes('usableCounterStation(')
  && engine.includes('useShopCounter(shopBuilding, {'),
  'engine interact wires counter via existing Shard/catalogue state');
check(engine.includes("type: 'shop'")
  && engine.includes('shopCounterView(shopBuilding, {'),
  'engine nearby prompt wires the counter label');
check(engine.includes('isInsideEnterableBuilding(b, pos.x, pos.z)'),
  'engine counts indoors in an enterable building as disaster shelter');
const types = readFileSync(join(root, 'src/types/game.ts'), 'utf8');
check(types.includes("'shop'"), 'NearbyPrompt type includes shop');

console.log(`\n${n}/${n} house-shop checks passed`);

#!/usr/bin/env node
// Token catalogue checks (Slice C games 2026-12-16): own + shared items,
// 20-50 tokens, cosmetic-only, fail-closed server entitlement.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-token-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/tokenCatalogue.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let passed = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); passed++; console.log(`ok ${passed} - ${msg}`); };
check(m.validateTokenCatalogue().ok, 'catalogue validates (own+shared, 20-50, cosmetic-only)');
check(m.listTokenCatalogue({ scope: 'project' }).length >= 5, 'own project items present');
check(m.TOKEN_ENTITLEMENT_ENDPOINT === null && !m.TOKEN_CATALOGUE_FLAG.purchaseAllowed, 'endpoint null, purchases flag-off');
const paid = m.TOKEN_CATALOGUE.find((i) => i.routes.length === 1 && i.routes[0] === 'tokens');
check(!m.requestTokenPurchase(paid.id).granted, 'purchase grants nothing while flag-off');
check(!m.resolveTokenEntitlement(paid.id, { serverEntitlements: { source: 'local', verified: true, ownedItemIds: [paid.id] } }).allowed, 'local claim ignored (fail-closed)');
check(m.resolveTokenEntitlement(paid.id, { serverEntitlements: { source: 'server', verified: true, ownedItemIds: [paid.id] } }).allowed, 'verified server entitlement unlocks');
check(!m.creditsToTokens(100).ok && !m.tokensToCredits(50).ok, 'credits never convert to/from tokens');
check(!m.TOKEN_CATALOGUE.some((i) => /(^|-)(dark|cipher|vehicle|gun)(-|$)/i.test(i.id.split('.').slice(1).join('.'))), 'no Dark/Cipher/vehicle/gun items');
const free = m.TOKEN_CATALOGUE.find((i) => i.routes.includes('free'));
check(m.equipTokenCosmetic(null, free.id).ok && !m.equipTokenCosmetic(null, paid.id).ok, 'equip only while entitled');
console.log(`token-catalogue: ${passed}/${passed} checks passed`);

// --- Token shop screen model (overnight slice C 2026-12-17) ---
import { readFileSync } from 'node:fs';
writeFileSync(join(dir, 'shop-entry.ts'),
  `export * from '${process.cwd()}/src/game/tokenShop.ts';\n`);
const shopOutfile = join(dir, 'shop-bundle.mjs');
await build({ entryPoints: [join(dir, 'shop-entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile: shopOutfile, logLevel: 'silent' });
const shop = await import(pathToFileURL(shopOutfile).href);
check(shop.tokenShopRows({ tab: 'own' }).length === 5, 'shop own tab = 5 project items');
check(shop.tokenShopRows({ tab: 'shared' }).length === 12, 'shop shared tab = 12 shared items');
check(shop.tokenShopRows({ tab: 'all' }).length === 17, 'shop all tab = 17 items');
check(shop.tokenShopRows({ tab: 'all', route: 'vip' }).every((r) => r.routes.includes('vip')), 'shop route filter (vip)');
check(shop.tokenShopRows({ tab: 'nope', route: 'nope' }).length === 5, 'shop bad tab/route falls back to own/all-routes');
check(shop.tokenShopRows({ tab: 'all' }).every((r) => r.canPurchase === false
  && r.purchaseLabel === 'Checkout not open yet' && r.priceTokens >= 20 && r.priceTokens <= 50),
  'shop purchase disabled everywhere (canPurchase never true)');
const shopSummary = shop.tokenShopSummary(shop.tokenShopRows({ tab: 'all' }));
check(shopSummary.own === 5 && shopSummary.shared === 12 && shopSummary.purchasableNow === 0
  && shopSummary.checkoutOpen === false, 'shop summary: 5 own + 12 shared, checkout closed');
const shopFree = m.TOKEN_CATALOGUE.find((i) => i.routes.includes('free')); // shared free route (no own free item)
const shopPaid = m.TOKEN_CATALOGUE.find((i) => i.routes.length === 1 && i.routes[0] === 'tokens');
check(shop.toggleTokenShopEquip(null, shopPaid.id).ok === false, 'shop forged equip of locked item blocked');
const shopForgedRow = shop.tokenShopRows({ tab: 'all', tokenSave: { equippedCosmeticIds: [shopPaid.id] } })
  .find((r) => r.id === shopPaid.id);
check(shopForgedRow.owned === false && shopForgedRow.equipped === false
  && shopForgedRow.selectedButLocked === true, 'shop forged selection shows locked, never equipped');
const shopEquipped = shop.toggleTokenShopEquip(null, shopFree.id);
check(shopEquipped.ok && shop.tokenShopRows({ tab: 'all', tokenSave: shopEquipped.save })
  .find((r) => r.id === shopFree.id).equipped === true, 'shop free item equips and shows equipped');
check(shop.toggleTokenShopEquip(shopEquipped.save, shopFree.id).action === 'unequip', 'shop unequip works');
const shopStore = new Map();
const shopStorage = { getItem: (k) => shopStore.get(k) ?? null, setItem: (k, v) => shopStore.set(k, v) };
shop.saveTokenShopSave(shopStorage, { equippedCosmeticIds: [shopFree.id, 'junk'] });
check(JSON.stringify(shop.loadTokenShopSave(shopStorage).equippedCosmeticIds) === JSON.stringify([shopFree.id]),
  'shop equipped slot round-trips sanitized');
const panelSrc = readFileSync('src/components/TokenShopPanel.tsx', 'utf8');
const mainMenuSrc = readFileSync('src/components/MainMenu.tsx', 'utf8');
const appSrc = readFileSync('src/App.tsx', 'utf8');
const shopSrc = readFileSync('src/game/tokenShop.ts', 'utf8');
check(panelSrc.includes('Checkout not open yet') && panelSrc.includes('disabled'),
  'shop panel renders disabled checkout button');
check(mainMenuSrc.includes('onOpenTokenShop') && appSrc.includes('<TokenShopPanel'),
  'shop wired into main menu + App');
check(!/fetch\(|XMLHttpRequest/.test(shopSrc), 'shop model makes no endpoint calls');
check(readFileSync('public/sw.js', 'utf8').includes("const VERSION = 'v24'"),
  'service worker cache bumped to v17 (token shop screen)');
console.log(`token-shop: ${passed}/${passed} checks passed (cumulative)`);

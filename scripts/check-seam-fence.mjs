#!/usr/bin/env node
// Seam Fence checks (2026-12-16): the live black-market NPC caller.
// Pure rules headlessly + source assertions that engine/UI consume
// them (no label-only wiring). Test-checked, not playtested.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-fence-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/seamFence.ts';`,
  `export * as morality from '${root}/src/game/morality.ts';`,
  `export { shopKeeperOffer } from '${root}/src/game/liveStations.ts';`,
  `export { SHOP_ITEMS } from '${root}/src/game/canon.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

const fence = {
  id: 'shop-dark', label: 'Dark Settlement Shop',
  keeperName: 'Nocturne the Mist Trader', region: 'dark', domain: null,
  position: { x: 0, z: 0 }, stockItemIds: m.SHOP_ITEMS.map((i) => i.id),
  hours: { opens: 7, closes: 21 },
};
const settlement = { ...fence, id: 'shop-wind', region: 'wind', domain: 'wind',
  keeperName: 'Wren the Wind Trader' };
const deeds = (actionId, count, prefix) => {
  let state = m.morality.emptyMoralityState();
  for (let i = 0; i < count; i += 1) {
    state = m.morality.applyMoralityAction(state, actionId, { instanceId: `${prefix}:${i}` }).state;
  }
  return state;
};
const ctx = (morality, extra = {}) => ({
  hour: 12, shards: 9999, ownedUpgradeIds: [], morality,
  claim: { element: 'wind', holderId: 'operative' }, ...extra,
});

// --- Derivation: kind/region from the handle alone, forged refused -------
check(m.isSeamFenceShop(fence) && m.shopNpcKind(fence) === 'black-market',
  'canonical Dark-region shop (domain null) is the fence');
check(!m.isSeamFenceShop(settlement) && m.shopNpcKind(settlement) === 'settlement',
  'settlement keeper stays settlement-priced');
for (const forged of [
  { ...fence, region: 'wind', domain: 'wind' },
  { ...fence, domain: 'dark' },
  { ...settlement, id: 'shop-dark' },
  { ...fence, id: 'shop-wind' },
  null, undefined, {},
]) {
  check(!m.isSeamFenceShop(forged) && m.shopNpcKind(forged) === 'settlement',
    `forged handle refused: ${JSON.stringify(forged)?.slice(0, 60)}`);
}
check(!m.seamFenceOffer(settlement, m.SHOP_ITEMS, ctx(m.morality.emptyMoralityState())).ok,
  'fence offer refused at a settlement shop');
check(m.seamFenceSellQuote(settlement, 100, ctx(m.morality.emptyMoralityState())) === null,
  'fence sell quote null at a settlement shop');
check(m.seamFenceView(settlement, m.SHOP_ITEMS, ctx(m.morality.emptyMoralityState()), []) === null,
  'fence view null at a settlement shop');

// --- Quote = till, every band, willTrade always ---------------------------
// Dreaded (-100): band buy 0.85 x dark-region 0.95 = round3 0.808.
// Radiant (+100): band buy 1.15 x dark-region 1.05 = round3 1.208.
const dreaded = deeds('sell-out-ally', 20, 'dr');
const radiant = deeds('protect-settlement', 20, 'ra');
for (const [name, state] of [['dreaded', dreaded], ['radiant', radiant],
  ['neutral', m.morality.emptyMoralityState()]]) {
  const offer = m.seamFenceOffer(fence, m.SHOP_ITEMS, ctx(state));
  const till = m.morality.moralityTillPrice(offer.item.cost, state, {
    region: 'dark-region', npcKind: 'black-market', side: 'buy',
    claim: { element: 'wind', holderId: 'operative' },
  });
  check(offer.ok && offer.price === till.price && offer.till.willTrade === true
    && offer.label.includes(`${offer.price} Shards`) && offer.label.startsWith('◆'),
  `${name}: fence quote = black-market till, glyph+label, willTrade`);
}
const dreadedOffer = m.seamFenceOffer(fence, m.SHOP_ITEMS, ctx(dreaded));
const radiantOffer = m.seamFenceOffer(fence, m.SHOP_ITEMS, ctx(radiant));
check(dreadedOffer.till.multiplier === 0.808 && radiantOffer.till.multiplier === 1.208,
  'band x dark-region stacking exact (0.808 dreaded / 1.208 radiant)');
check(m.morality.moralityPrice(100, dreaded, { region: 'dark-region', npcKind: 'black-market' })
  < m.morality.moralityPrice(100, radiant, { region: 'dark-region', npcKind: 'black-market' }),
  'fence welcomes the dreaded, charges the radiant (inverse of settlement)');

// Forged ctx fields are never consulted: kind/region/price smuggled in
// change nothing; forged Dark/Cipher claim rejected, trade proceeds.
const clean = m.seamFenceOffer(fence, m.SHOP_ITEMS, ctx(dreaded));
const smuggled = m.seamFenceOffer(fence, m.SHOP_ITEMS, {
  ...ctx(dreaded), npcKind: 'settlement', region: 'wind', price: 1,
});
check(smuggled.price === clean.price, 'forged npcKind/region/price in ctx ignored');
for (const claim of [{ element: 'dark', holderId: 'operative' },
  { element: 'cipher', holderId: 'operative' }]) {
  const offer = m.seamFenceOffer(fence, m.SHOP_ITEMS, ctx(dreaded, { claim }));
  check(offer.ok && offer.till.claimRejected === true && offer.till.willTrade === true
    && offer.till.darkHolder === 'kael' && offer.till.cipherHolder === 'ajaye'
    && offer.till.domain === null && offer.till.paidBalance === false,
  `forged ${claim.element} claim rejected, fence still trades, holders canon`);
}

// Hours / affordability / sold-out judge at the till price.
check(m.seamFenceOffer(fence, m.SHOP_ITEMS, ctx(dreaded, { hour: 3 })).reason === 'closed',
  'fence shut outside keeper hours');
const broke = m.seamFenceOffer(fence, m.SHOP_ITEMS, ctx(dreaded, { shards: 0 }));
check(!broke.ok && broke.reason === 'nothing-affordable'
  && broke.label.includes('never a paid balance'),
  'unaffordable judged at till price, Shards never paid balance');
const ownedAll = m.SHOP_ITEMS.filter((i) => i.kind === 'upgrade').map((i) => i.id);
check(m.seamFenceOffer({ ...fence, stockItemIds: ownedAll }, m.SHOP_ITEMS,
  ctx(dreaded, { ownedUpgradeIds: ownedAll })).reason === 'sold-out',
  'owned upgrades not re-sold by the fence');

// --- Sell side -------------------------------------------------------------
for (const [name, state, mult] of [['dreaded', dreaded, 1.208], ['radiant', radiant, 0.808]]) {
  const quote = m.seamFenceSellQuote(fence, 100, ctx(state));
  check(quote.price === Math.round(100 * mult) && quote.till.multiplier === mult
    && quote.willTrade === true && quote.paidBalance === false
    && quote.domain === null && quote.minTargetPx === 44
    && quote.label.startsWith('◆'),
  `${name}: fence sell quote exact x${mult}, 44px glyph+label`);
}

// --- View: 44px glyph+label rows, canon note ------------------------------
const view = m.seamFenceView(fence, m.SHOP_ITEMS, ctx(dreaded), [
  { id: 'ember-ore', name: 'Ember Ore', count: 2, baseSellPrice: 3 },
  { id: 'timber', name: 'Timber', count: 0, baseSellPrice: 1 },
]);
check(view.kind === 'seam-fence' && view.minTargetPx === 44 && view.open
  && view.buy.itemId && view.buy.label.startsWith('◆ Buy')
  && view.sellRows.length === 1 && view.sellRows[0].label.startsWith('◆ Sell Ember Ore')
  && view.domain === null && view.darkHolder === 'kael'
  && view.cipherHolder === 'ajaye' && view.paidBalance === false
  && /Kael-only/.test(view.note) && /Ajaye-only/.test(view.note),
  'view: buy+sell rows glyph+label, empty rows dropped, canon holders');

// Settlement keeper quote = charge too (priceFor till quote).
const settled = m.shopKeeperOffer(settlement, m.SHOP_ITEMS, {
  hour: 12, shards: 9999, ownedUpgradeIds: [],
  priceFor: (item) => item.cost + 5,
});
check(settled.ok && settled.label.includes(`${settled.item.cost + 5} Shards`),
  'settlement keeper label uses till quote, not catalogue price');

// --- Source wiring: engine + UI consume it, no payload kind ---------------
const engine = src('src/game/FiveSleevesEngine.ts');
for (const needle of ['isSeamFenceShop(action.shop)', 'buyFromSeamFence()',
  'sellToSeamFence(', 'seamFencePanelView()', 'canonicalSeamFence()',
  'STATION_INTERACT_RADIUS', 'shopNpcKind(shop)',
  "buyShopItemAtTill(offer.item.id, shopNpcKind(shop))"]) {
  check(engine.includes(needle), `engine wires ${needle}`);
}
check(!/public buyShopItem\([^)]*npcKind/.test(engine),
  'public buyShopItem cannot select the fence till');
const modal = src('src/components/ShopInventoryModal.tsx');
check(modal.includes('data-seam-fence') && modal.includes('min-h-11 min-w-11')
  && modal.includes('onFenceBuy') && modal.includes('onFenceSell'),
  'modal renders fence panel with 44px glyph+label buttons');
check(src('src/App.tsx').includes('seamFencePanelView()')
  && src('src/components/StoryHUD.tsx').includes('seamFence={seamFence}'),
  'App -> StoryHUD -> modal fence props wired');
check(!src('src/game/morality.ts').includes('no live fence NPC caller here yet'),
  'morality stale no-caller comment retired');

console.log(`\nseam-fence: ${n}/${n} checks passed`);

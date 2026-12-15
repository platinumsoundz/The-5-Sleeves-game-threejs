#!/usr/bin/env node
// Settlement service directory: derivation from shared placements,
// parity with blueprintWorld (enterable ids, marker glyphs, shop
// hours/keepers), canon, nearest/filter behaviour, World Map wiring.
// Guidance only — grants/unlocks/buys/heals nothing. Not playtested.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-service-directory-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/serviceDirectory.ts';\n`
  + `export { BLUEPRINT_MARKER_LEGEND, BUILDING_ENTERABILITY_AUDIT,`
  + ` ENTERABLE_BUILDING_PLACEMENT_IDS, WORLD_POLISH }`
  + ` from '${root}/src/game/blueprintWorld.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// --- Coverage: exactly the 50 enterable buildings, nothing invented -------
check(m.SERVICE_ENTRIES.length === 50
  && m.BUILDING_ENTERABILITY_AUDIT.enterableInPlace === 50,
  'directory lists 50 services = enterable-in-place audit');
const entryIds = new Set(m.SERVICE_ENTRIES.map((e) => e.placementId));
check(entryIds.size === 50
  && m.ENTERABLE_BUILDING_PLACEMENT_IDS.every((id) => entryIds.has(id)),
  'every enterable placement id is listed exactly once');
check(m.SERVICE_ENTRIES.every((e) => e.region !== 'centre'),
  'centre-ring placements not claimed as enterable services');
for (const region of ['wind', 'water', 'earth', 'fire', 'dark']) {
  const rows = m.SERVICE_ENTRIES.filter((e) => e.region === region);
  check(rows.length === 10, `${region}: 10 services`);
}
check(m.SERVICE_KIND_ORDER.every((kind) =>
  m.SERVICE_ENTRIES.filter((e) => e.kind === kind).length
    === (kind === 'house' ? 10 : 5)),
  'each kind in every settlement (houses x2)');
check(m.SERVICE_ENTRIES.every((e) => e.enterable === true && e.grants === false),
  'all enterable, all grant-free');

// --- Canon -------------------------------------------------------------------
const dark = m.SERVICE_ENTRIES.filter((e) => e.region === 'dark');
check(dark.length === 10 && dark.every((e) => e.domain === null)
  && /Darkness-spirit/.test(dark[0].settlementLabel),
  'Dark services domain null (Darkness-spirit identity, not a domain)');
check(m.SERVICE_ENTRIES.filter((e) => e.region === 'wind')
  .every((e) => e.domain === 'wind'), 'Wind services carry wind domain');
check(!JSON.stringify(m.SERVICE_ENTRIES).toLowerCase().includes('cipher'),
  'Cipher never appears in the directory');
check(m.SERVICE_ENTRIES.filter((e) => e.kind === 'shop')
  .every((e) => /never credits/.test(e.detail)),
  'shop copy: Shards, never credits/paid balance');
check(m.SERVICE_ENTRIES.every((e) => Math.hypot(e.position.x, e.position.z) <= 4600),
  'all placements inside Blueprint A disc r4600');

// --- Parity with blueprintWorld markers/hours/keepers -------------------------
check(m.SERVICE_KIND_ORDER.every((kind) =>
  m.SERVICE_KIND_META[kind].glyph === m.BLUEPRINT_MARKER_LEGEND[kind].glyph),
  'glyphs match BLUEPRINT_MARKER_LEGEND for every kind');
check(m.SERVICE_SHOP_HOURS.opens === m.WORLD_POLISH.shopHours.opens
  && m.SERVICE_SHOP_HOURS.closes === m.WORLD_POLISH.shopHours.closes,
  'shop hours match WORLD_POLISH.shopHours');
const blueprintSrc = src('src/game/blueprintWorld.ts');
check(Object.values(m.SERVICE_SHOP_KEEPERS)
  .every((name) => blueprintSrc.includes(name)),
  'keeper names match blueprintWorld SHOP_KEEPERS');
check(m.SERVICE_ENTRIES.filter((e) => e.kind === 'shop')
  .every((e) => e.keeperName && e.hours.opens === 7 && e.hours.closes === 21)
  && m.SERVICE_ENTRIES.filter((e) => e.kind !== 'shop')
    .every((e) => e.keeperName === null && e.hours === null),
  'only shops carry keeper + trading hours');
check(m.SERVICE_DIRECTORY_LEGEND.includes('£ Shop')
  && m.SERVICE_DIRECTORY_LEGEND.includes('✚ Infirmary'),
  'legend is glyph + word, never colour alone');

// --- Directory grouping / nearest / filter -----------------------------------
const atCentre = m.settlementServiceDirectory({ x: 0, z: 0 });
check(atCentre.length === 5
  && atCentre.every((g) => g.services.length === 10
    && Math.abs(g.distance - 2300) <= 1),
  'five settlements x10, all ~r2300 from centre (rounded atlas coords)');
const atWind = m.settlementServiceDirectory({ x: 0, z: -2300 });
check(atWind[0].settlementId === 'settlement-wind' && atWind[0].distance === 0
  && atWind[atWind.length - 1].distance > 2300,
  'nearest settlement first from Wind');
check(m.settlementServiceDirectory(null).every((g) => g.distance === null),
  'no player position = no invented distance');

const forge = m.nearestService('forge', { x: 0, z: 0 });
check(forge?.entry.kind === 'forge' && forge.distance > 2000
  && forge.route?.legs.length >= 1 && forge.openNow === true,
  'nearest forge from centre with spoke-road route legs');
const shopAtWind = m.nearestService('shop', { x: 0, z: -2300 }, { hour: 12 });
check(shopAtWind?.entry.placementId === 'wind-shop-1'
  && shopAtWind.openNow === true
  && shopAtWind.entry.keeperName === 'Wren the Wind Trader',
  'nearest shop at Wind, open at noon, named keeper');
const shopNight = m.nearestService('shop', { x: 0, z: -2300 }, { hour: 3 });
check(shopNight?.openNow === false, 'shop shut at 03:00 reported, not hidden');
check(m.nearestService('shop', { x: 0, z: -2300 }, { hour: 3, openOnly: true }) === null,
  'openOnly at night: no keeper trading anywhere = null');
check(m.nearestService('shop', { x: 0, z: 0 })?.openNow === null,
  'no hour supplied = no open/closed claim');
check(m.nearestService('cipher', { x: 0, z: 0 }) === null
  && m.nearestService('__proto__', { x: 0, z: 0 }) === null
  && m.nearestService('forge', { x: NaN, z: 0 }) === null
  && m.nearestService('forge', null) === null,
  'forged kind / non-finite position fail closed');
const darkInfirmary = m.nearestService('infirmary', { x: -2188, z: -711 });
check(darkInfirmary?.entry.region === 'dark'
  && darkInfirmary.entry.domain === null && darkInfirmary.distance < 300,
  'nearest infirmary at Dark settlement, domain null');

check(m.filterServiceEntries('').length === 50
  && m.filterServiceEntries('', 'all').length === 50
  && m.filterServiceEntries('', 'forge').length === 5
  && m.filterServiceEntries('', 'house').length === 10,
  'filter: all / by kind counts');
check(m.filterServiceEntries('wren').length === 1
  && m.filterServiceEntries('wren')[0].placementId === 'wind-shop-1',
  'search finds keeper by name');
check(m.filterServiceEntries('dark infirmary').length === 1
  && m.filterServiceEntries('cipher').length === 0
  && m.filterServiceEntries('', 'cipher').length === 0
  && m.filterServiceEntries(42).length === 50,
  'multi-word search; forged kind/text fail closed or empty');
const shop = m.SERVICE_ENTRIES.find((e) => e.kind === 'shop');
const inn = m.SERVICE_ENTRIES.find((e) => e.kind === 'inn');
check(m.serviceOpenAt(shop, 7) && m.serviceOpenAt(shop, 20.9)
  && !m.serviceOpenAt(shop, 21) && !m.serviceOpenAt(shop, NaN)
  && m.serviceOpenAt(inn, 3),
  'open-at boundaries: 07:00 open, 21:00 shut, inn shelter always');

// --- Open state at the real engine hour (no invented clock) ------------------
const openNoon = m.serviceOpenState(shop, 12);
check(openNoon.status === 'open' && openNoon.openNow === true
  && openNoon.label === '● Open now · closes 21:00'
  && openNoon.minutesUntilClose === 540 && openNoon.minutesUntilOpen === null,
  'open state: noon open, closes 21:00, 540m left');
const openingSoon = m.serviceOpenState(shop, 6.5);
check(openingSoon.status === 'opening-soon' && openingSoon.openNow === false
  && openingSoon.label === '◐ Opening soon · opens 07:00 (in 30m)'
  && openingSoon.minutesUntilOpen === 30,
  'open state: 06:30 opening soon in 30m');
check(m.SERVICE_OPENING_SOON_MINUTES === 60
  && m.serviceOpenState(shop, 6).status === 'opening-soon'
  && m.serviceOpenState(shop, 5.99).status === 'closed',
  'opening-soon window is exactly 60m (06:00 in, 05:59 out)');
const closedNight = m.serviceOpenState(shop, 3);
check(closedNight.status === 'closed' && closedNight.openNow === false
  && closedNight.label === '○ Closed · opens 07:00'
  && closedNight.minutesUntilOpen === 240,
  'open state: 03:00 closed, opens 07:00, 240m away');
check(m.serviceOpenState(shop, 21).status === 'closed'
  && m.serviceOpenState(shop, 7).status === 'open'
  && m.serviceOpenState(shop, 20.5).minutesUntilClose === 30,
  'open state boundaries match serviceOpenAt (07:00 open, 21:00 shut)');
check([null, undefined, NaN, Infinity, '12', {}].every((bad) => {
  const s = m.serviceOpenState(shop, bad);
  return s.status === 'unknown' && s.openNow === null
    && s.minutesUntilOpen === null && s.minutesUntilClose === null;
}), 'no finite hour = unknown, no open-now claim, no invented clock');
const shelter = m.serviceOpenState(inn, null);
check(shelter.status === 'shelter' && shelter.openNow === true
  && shelter.label === '⌂ Enterable shelter'
  && m.serviceOpenState(inn, 3).status === 'shelter',
  'non-shop is enterable shelter with or without a clock');
check(m.nearestService('shop', { x: 0, z: -2300 }, { hour: 6.5 })
    ?.openState.status === 'opening-soon'
  && m.nearestService('shop', { x: 0, z: -2300 }, { hour: 12 })
    ?.openState.status === 'open'
  && m.nearestService('shop', { x: 0, z: -2300 }, { hour: null })
    ?.openState.status === 'unknown'
  && m.nearestService('shop', { x: 0, z: -2300 })
    ?.openState.openNow === null,
  'nearest shop carries openState from the supplied hour only');

// --- Wiring --------------------------------------------------------------------
const worldMap = src('src/components/WorldMapModal.tsx');
check(worldMap.includes('settlementServiceDirectory(playerAtlas)')
  && worldMap.includes('nearestService(serviceKind, playerAtlas, { hour: worldHour })')
  && worldMap.includes('filterServiceEntries(serviceQuery, serviceKind)'),
  'World Map atlas tab derives directory/nearest/filter');
check(worldMap.includes('Settlement services — nearest first')
  && worldMap.includes('SERVICE_DIRECTORY_LEGEND')
  && worldMap.includes('pinSettlement(nearest.entry.settlementId)'),
  'directory UI + legend + pin-to-settlement wired');
check(!worldMap.includes('min-h-9'),
  'no sub-44px (min-h-9) controls left in World Map');
check((worldMap.match(/min-h-11/g) ?? []).length >= 10,
  'directory chips/search/pin buttons use 44px floor (min-h-11)');
check(src('package.json').includes('"check:service-directory"'),
  'check wired into package.json');

// --- Engine hour wiring: FiveSleevesEngine -> stats -> StoryHUD -> map -------
const engine = src('src/game/FiveSleevesEngine.ts');
const storyHud = src('src/components/StoryHUD.tsx');
check(engine.includes('this.stats.worldHour = this.atmospherePlan.hour;')
  && src('src/types/game.ts').includes('worldHour?: number | null;'),
  'engine publishes atmospherePlan.hour as stats.worldHour (keeper hour)');
check(storyHud.includes('worldHour={stats.worldHour ?? null}'),
  'StoryHUD passes real worldHour into WorldMapModal');
check(worldMap.includes('worldHour?: number | null;')
  && worldMap.includes('serviceOpenState(entry, worldHour).label')
  && worldMap.includes('nearest.openState.label')
  && worldMap.includes('hourLabel(worldHour)'),
  'directory rows + nearest banner render live open state + clock');
check(worldMap.includes('World clock unavailable — trading hours shown ')
  && worldMap.includes('without an open-now claim.'),
  'unavailable clock: hours shown, open-now claim withheld');
check(!worldMap.includes('?? 12') && !src('src/game/serviceDirectory.ts').includes('?? 12'),
  'no invented noon fallback in directory or map');

console.log(`\nservice-directory: ${n}/${n} checks passed`);

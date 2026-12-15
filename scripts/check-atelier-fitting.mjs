#!/usr/bin/env node
// Atelier fitting-stand checks: the proximity prompt/[E] front end
// (atelierFitting.ts) over the existing armour/accessories system
// (armourAccessories.armourSummary). It reports the owned/worn
// summary and points at the Armoury panel; it grants/equips/buys/
// sells nothing and only fires inside the atelier near the stand
// (never through a wall).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-atelier-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/atelierFitting.ts';`,
  `export * from '${root}/src/game/lodgeNotices.ts';`,
  `export * from '${root}/src/game/archiveReading.ts';`,
  `export * from '${root}/src/game/hearthCooking.ts';`,
  `export * from '${root}/src/game/armourAccessories.ts';`,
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
const atelier = world.enterableBuildings
  .find((b) => b.placementId === 'wind-atelier-6');
const lodge = world.enterableBuildings
  .find((b) => b.placementId === 'wind-lodge-5');
const archive = world.enterableBuildings
  .find((b) => b.placementId === 'wind-archive-4');
const inn = world.enterableBuildings.find((b) => b.placementId === 'wind-inn-7');
const waterAtelier = world.enterableBuildings
  .find((b) => b.placementId === 'water-atelier-6');
check(!!atelier && atelier.kind === 'atelier' && !!lodge && !!archive && !!inn,
  'Wind Sleeve Atelier + Lodge + Archive + Inn built');
const station = atelier.fittingStation;
check(station.grants === false && station.promptWired === true
  && station.reuses === 'armourAccessories.armourSummary'
  && atelier.cookingStation === null && atelier.workbenchStation === null
  && atelier.treatmentStation === null && atelier.readingStation === null
  && atelier.noticeStation === null
  && inn.fittingStation === null && archive.fittingStation === null
  && lodge.fittingStation === null,
  'fitting stand grants nothing, reuses armour summary; stations kind-exclusive');
check(m.validateBlueprintWorld(world).length === 0,
  'validateBlueprintWorld clean incl. atelier doorway/shelter/marker');
check(!!waterAtelier && waterAtelier.id === 'water-atelier'
  && waterAtelier.kind === 'atelier' && waterAtelier.region === 'water'
  && waterAtelier.fittingStation.id === 'water-atelier-fitting-stand'
  && waterAtelier.fittingStation.grants === false
  && waterAtelier.fittingStation.promptWired === true
  && waterAtelier.fittingStation.reuses === 'armourAccessories.armourSummary',
  'Water Sleeve Atelier built, fitting stand grant-free');
check(m.usableFittingStation(world.enterableBuildings,
  waterAtelier.interiorSpawn.x, waterAtelier.interiorSpawn.z) === waterAtelier
  && m.usableFittingStation(world.enterableBuildings,
    waterAtelier.entry.x, waterAtelier.entry.z) === null,
  'water atelier fitting prompt inside only, not outside the door');
check(m.ARMOUR_ITEMS.length > 0 && m.ARMOUR_SLOTS.length === 12,
  'existing armour catalogue + 12 slots present');

check(m.usableFittingStation(world.enterableBuildings,
  atelier.interiorSpawn.x, atelier.interiorSpawn.z) === atelier,
  'interior spawn is within fitting prompt range');
check(m.usableFittingStation(world.enterableBuildings,
  station.position.x, station.position.z) === atelier,
  'at the fitting stand the station is usable');
check(m.usableFittingStation(world.enterableBuildings,
  atelier.entry.x, atelier.entry.z) === null,
  'outside the door: no fitting prompt');
const behindWall = {
  x: atelier.centre.x - Math.sin(atelier.rotationY) * 3.2,
  z: atelier.centre.z - Math.cos(atelier.rotationY) * 3.2,
};
check(m.usableFittingStation(world.enterableBuildings,
  behindWall.x, behindWall.z) === null,
  'behind the back wall: no prompt through the wall');
check(m.usableFittingStation(world.enterableBuildings,
  inn.interiorSpawn.x, inn.interiorSpawn.z) === null
  && m.usableFittingStation(world.enterableBuildings,
    archive.interiorSpawn.x, archive.interiorSpawn.z) === null
  && m.usableFittingStation(world.enterableBuildings,
    lodge.interiorSpawn.x, lodge.interiorSpawn.z) === null,
  'no fitting prompt inside an inn, archive or lodge');
check(m.usableCookingStation(world.enterableBuildings,
  atelier.interiorSpawn.x, atelier.interiorSpawn.z) === null
  && m.usableReadingStation(world.enterableBuildings,
    atelier.interiorSpawn.x, atelier.interiorSpawn.z) === null
  && m.usableNoticeStation(world.enterableBuildings,
    atelier.interiorSpawn.x, atelier.interiorSpawn.z) === null,
  'no hearth/reading/notice prompt inside the atelier');

// View/use over real armour state: empty, owned-unworn, worn.
const empty = m.emptyArmourState();
const emptyView = m.atelierFittingView(atelier, empty);
check(emptyView.owned === 0 && emptyView.equipped === 0
  && emptyView.slots === 12 && emptyView.grants === false
  && /Fitting Stand/.test(emptyView.label)
  && /Armoury/.test(emptyView.label),
  'empty fit view: 0 worn/owned, points at Armoury, grants false');
const emptyResult = m.useFittingStand(atelier, empty);
check(emptyResult.ok === true && emptyResult.grants === false
  && /sells and grants nothing/.test(emptyResult.message)
  && empty.owned.length === 0,
  'empty use guides to existing routes, grants/sells nothing, no mutation');
let state = m.addArmour(empty, m.ARMOUR_ITEMS[0].id).state;
const ownedResult = m.useFittingStand(atelier, state);
check(ownedResult.owned === 1 && ownedResult.equipped === 0
  && /none worn/.test(ownedResult.message)
  && /equips nothing/.test(ownedResult.message),
  'owned-unworn use guides to Armoury, equips nothing');
state = m.equipArmour(state, m.ARMOUR_ITEMS[0].id).state;
const wornView = m.atelierFittingView(atelier, state);
const wornResult = m.useFittingStand(atelier, state);
check(wornView.owned === 1 && wornView.equipped === 1
  && wornResult.equipped === 1
  && /1\/12 slots worn/.test(wornResult.message)
  && wornResult.grants === false,
  'worn fit reports existing summary verbatim counts');
check(m.armourSummary(state).owned === wornView.owned
  && m.armourSummary(state).equipped === wornView.equipped,
  'fitting counts single-sourced from armourSummary');

const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(engine.includes('usableFittingStation(')
  && engine.includes('useFittingStand(atelierBuilding, this.armourState)'),
  'engine interact wires fitting stand via existing armour state');
check(engine.includes("type: 'atelier'")
  && engine.includes('atelierFittingView(atelierBuilding, this.armourState)'),
  'engine nearby prompt wires the fitting label');
check(engine.includes('isInsideEnterableBuilding(b, pos.x, pos.z)'),
  'engine counts indoors in an enterable building as disaster shelter');
const types = readFileSync(join(root, 'src/types/game.ts'), 'utf8');
check(types.includes("'atelier'"), 'NearbyPrompt type includes atelier');

console.log(`\n${n}/${n} atelier-fitting checks passed`);

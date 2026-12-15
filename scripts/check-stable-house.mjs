#!/usr/bin/env node
// Stable tack-rack + house household-ledger checks: the proximity
// prompt/[E] front ends (stableMounts.ts over the existing mounts
// system; houseLedger.ts over the existing home-base/base-building
// state). Both report existing state and point at the existing
// panels; they grant/unlock/select/summon/claim/build/store nothing
// and only fire inside their building near the station (never
// through a wall).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-stable-house-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/stableMounts.ts';`,
  `export * from '${root}/src/game/houseLedger.ts';`,
  `export * from '${root}/src/game/atelierFitting.ts';`,
  `export * from '${root}/src/game/hearthCooking.ts';`,
  `export * from '${root}/src/game/mounts.ts';`,
  `export * from '${root}/src/game/homeBase.ts';`,
  `export * from '${root}/src/game/baseBuilding.ts';`,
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
const stable = world.enterableBuildings
  .find((b) => b.placementId === 'wind-stable-8');
const house = world.enterableBuildings
  .find((b) => b.placementId === 'wind-house-9');
const atelier = world.enterableBuildings
  .find((b) => b.placementId === 'wind-atelier-6');
const inn = world.enterableBuildings.find((b) => b.placementId === 'wind-inn-7');
const waterStable = world.enterableBuildings
  .find((b) => b.placementId === 'water-stable-8');
check(!!stable && stable.kind === 'stable' && !!house && house.kind === 'house'
  && !!atelier && !!inn,
  'Wind Stable + House + Atelier + Inn built');
check(stable.mountStation.grants === false
  && stable.mountStation.promptWired === true
  && stable.mountStation.reuses === 'mounts.MOUNTS'
  && stable.householdStation === null && house.mountStation === null
  && house.householdStation.grants === false
  && house.householdStation.promptWired === true
  && house.householdStation.reuses
    === 'homeBase.sanitizeHomeBase+baseBuilding.baseSummary'
  && inn.mountStation === null && inn.householdStation === null
  && atelier.mountStation === null && atelier.householdStation === null,
  'tack rack + ledger grant nothing, reuse existing systems; stations kind-exclusive');
check(m.validateBlueprintWorld(world).length === 0,
  'validateBlueprintWorld clean incl. stable/house doorway/shelter/marker');
check(!!waterStable && waterStable.id === 'water-stable'
  && waterStable.kind === 'stable' && waterStable.region === 'water'
  && waterStable.mountStation.id === 'water-stable-tack-rack'
  && waterStable.mountStation.grants === false
  && waterStable.mountStation.promptWired === true
  && waterStable.mountStation.reuses === 'mounts.MOUNTS',
  'Water Stable built, tack rack grant-free');
check(m.usableMountStation(world.enterableBuildings,
  waterStable.interiorSpawn.x, waterStable.interiorSpawn.z) === waterStable
  && m.usableMountStation(world.enterableBuildings,
    waterStable.entry.x, waterStable.entry.z) === null,
  'water stable tack-rack prompt inside only, not outside the door');
check(m.MOUNTS.length > 0 && m.HOME_BASE_ITEMS.length > 0,
  'existing mount + home-base catalogues present');

// Stable prompt gating: inside only, never through a wall.
check(m.usableMountStation(world.enterableBuildings,
  stable.interiorSpawn.x, stable.interiorSpawn.z) === stable,
  'stable interior spawn is within tack-rack prompt range');
check(m.usableMountStation(world.enterableBuildings,
  stable.mountStation.position.x, stable.mountStation.position.z) === stable,
  'at the tack rack the station is usable');
check(m.usableMountStation(world.enterableBuildings,
  stable.entry.x, stable.entry.z) === null,
  'outside the stable door: no mount prompt');
const stableBehindWall = {
  x: stable.centre.x - Math.sin(stable.rotationY) * 3.2,
  z: stable.centre.z - Math.cos(stable.rotationY) * 3.2,
};
check(m.usableMountStation(world.enterableBuildings,
  stableBehindWall.x, stableBehindWall.z) === null,
  'behind the stable back wall: no prompt through the wall');
check(m.usableMountStation(world.enterableBuildings,
  house.interiorSpawn.x, house.interiorSpawn.z) === null
  && m.usableHouseholdStation(world.enterableBuildings,
    stable.interiorSpawn.x, stable.interiorSpawn.z) === null
  && m.usableHouseholdStation(world.enterableBuildings,
    inn.interiorSpawn.x, inn.interiorSpawn.z) === null,
  'no cross-kind mount/household prompts inside house/stable/inn');

// Stable view/use over real mount state: none selected, selected.
const none = { selectedId: null, mountedId: null, stamina: 0, staminaMax: 0 };
const noneView = m.stableMountView(stable, none);
check(noneView.selectedName === null && noneView.mounted === false
  && noneView.grants === false && /Tack Rack/.test(noneView.label)
  && noneView.label.includes(m.MOUNTS[0].name),
  'no-mount view names the first existing mount, grants false');
const noneResult = m.useTackRack(stable, none);
check(noneResult.ok === true && noneResult.grants === false
  && /grants and unlocks nothing/.test(noneResult.message)
  && noneResult.message.includes(m.mountUnlockLabel(m.MOUNTS[0].source)),
  'no-mount use guides to the existing unlock requirement, grants nothing');
const first = m.MOUNTS[0];
const selected = {
  selectedId: first.id, mountedId: null, stamina: 42, staminaMax: first.stamina,
};
const selectedView = m.stableMountView(stable, selected);
const selectedResult = m.useTackRack(stable, selected);
check(selectedView.selectedName === first.name
  && selectedResult.selectedName === first.name
  && selectedResult.message.includes(`stamina 42/${first.stamina}`)
  && /summons nothing indoors/.test(selectedResult.message)
  && selectedResult.grants === false,
  'selected-mount use reports existing name/stamina, summons nothing');
const forged = m.useTackRack(stable, {
  selectedId: 'forged-mount', mountedId: 'forged-mount',
  stamina: -5, staminaMax: -1,
});
check(forged.selectedName === null && forged.grants === false,
  'forged mount ids sanitise to no selection, grant nothing');

// House prompt gating: inside only, never through a wall.
check(m.usableHouseholdStation(world.enterableBuildings,
  house.interiorSpawn.x, house.interiorSpawn.z) === house,
  'house interior spawn is within ledger prompt range');
check(m.usableHouseholdStation(world.enterableBuildings,
  house.householdStation.position.x,
  house.householdStation.position.z) === house,
  'at the household ledger the station is usable');
check(m.usableHouseholdStation(world.enterableBuildings,
  house.entry.x, house.entry.z) === null,
  'outside the house door: no ledger prompt');
const houseBehindWall = {
  x: house.centre.x - Math.sin(house.rotationY) * 3.2,
  z: house.centre.z - Math.cos(house.rotationY) * 3.2,
};
check(m.usableHouseholdStation(world.enterableBuildings,
  houseBehindWall.x, houseBehindWall.z) === null,
  'behind the house back wall: no prompt through the wall');
check(m.usableCookingStation(world.enterableBuildings,
  house.interiorSpawn.x, house.interiorSpawn.z) === null
  && m.usableFittingStation(world.enterableBuildings,
    stable.interiorSpawn.x, stable.interiorSpawn.z) === null,
  'no hearth/fitting prompt inside the house/stable');

// House view/use over real home-base state: empty, placed, claimed.
const empty = m.sanitizeHomeBase(null);
const emptyView = m.houseLedgerView(house, empty);
check(emptyView.placed === 0 && emptyView.claimed === false
  && emptyView.grants === false && /Household Ledger/.test(emptyView.label)
  && /Home Base/.test(emptyView.label),
  'empty ledger view: 0 placed, unclaimed, points at Home Base');
const emptyResult = m.useHouseholdLedger(house, empty);
check(emptyResult.ok === true && emptyResult.grants === false
  && /claims and grants nothing/.test(emptyResult.message)
  && empty.placements.length === 0,
  'empty use guides to existing claim route, claims/grants nothing, no mutation');
const milestones = {
  achievementIds: [], arenaHighestCleared: 0, bossRushBestBossesCleared: 0,
  bossRushClears: 0, prestigeHighestTier: 0, seasonalBadges: [],
};
const placed = m.placeHomeBaseItem(
  empty, milestones, m.HOME_BASE_ITEMS[0].id, 0, 0).state;
const placedView = m.houseLedgerView(house, placed);
check(placedView.placed === 1 && placedView.claimed === false,
  'placed-piece count single-sourced from home-base state');
const claimed = {
  ...placed,
  base: {
    ...m.emptyBase(),
    claim: { plotId: 'plot-wind', ownerId: 'local-player', claimedAt: 0 },
  },
};
const claimedResult = m.useHouseholdLedger(house, claimed);
check(claimedResult.claimed === true && claimedResult.placed === 1
  && claimedResult.message.includes(m.baseSummary(claimed.base))
  && /not your claimed plot/.test(claimedResult.message)
  && claimedResult.grants === false,
  'claimed use reports existing baseSummary verbatim, grants nothing');

const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(engine.includes('usableMountStation(')
  && engine.includes('useTackRack(stableBuilding, this.stableMountSnapshot())'),
  'engine interact wires tack rack via existing mount state');
check(engine.includes("type: 'stable'")
  && engine.includes('stableMountView(stableBuilding, this.stableMountSnapshot())'),
  'engine nearby prompt wires the tack-rack label');
check(engine.includes('usableHouseholdStation(')
  && engine.includes('useHouseholdLedger(houseBuilding, loadHomeBase())'),
  'engine interact wires ledger via existing home-base save slot');
check(engine.includes("type: 'house'")
  && engine.includes('[E] Household Ledger'),
  'engine nearby prompt wires the ledger label');
check(engine.includes('isInsideEnterableBuilding(b, pos.x, pos.z)'),
  'engine counts indoors in an enterable building as disaster shelter');
const types = readFileSync(join(root, 'src/types/game.ts'), 'utf8');
check(types.includes("'stable'") && types.includes("'house'"),
  'NearbyPrompt type includes stable + house');

console.log(`\n${n}/${n} stable-house checks passed`);

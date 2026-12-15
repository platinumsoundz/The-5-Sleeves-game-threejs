#!/usr/bin/env node
// Inn-hearth cooking checks: the proximity prompt/[E] front end
// (hearthCooking.ts) over the existing field-tools chain. End to end:
// obtain raw fish (cast) -> cook at the hearth (kit required, fish
// consumed, nothing granted) -> eat for hunger / sell for Shards.
// Also: prompt only inside the building near the fire (never through
// a wall), guidance states, and engine prompt/interact wiring.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-hearth-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/hearthCooking.ts';`,
  `export * from '${root}/src/game/fieldTools.ts';`,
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
const inn = world.enterableBuildings.find((b) => b.placementId === 'wind-inn-7');
const waterInn = world.enterableBuildings.find((b) => b.placementId === 'water-inn-7');
const earthInn = world.enterableBuildings.find((b) => b.placementId === 'earth-inn-7');
const fireInn = world.enterableBuildings.find((b) => b.placementId === 'fire-inn-7');
const darkInn = world.enterableBuildings.find((b) => b.placementId === 'dark-inn-7');
check(!!inn && !!waterInn && !!earthInn && !!fireInn && !!darkInn,
  'all five settlement Inns built with hearth stations');
const station = inn.cookingStation;
check(station.grants === false && station.promptWired === true
  && station.reuses === 'fieldTools.cookFish',
  'hearth grants nothing, prompt wired, reuses cookFish');

// Proximity: inside near the fire only.
check(m.usableCookingStation(world.enterableBuildings,
  inn.interiorSpawn.x, inn.interiorSpawn.z) === inn,
  'interior spawn is within hearth prompt range');
check(m.usableCookingStation(world.enterableBuildings,
  station.position.x, station.position.z) === inn,
  'at the fire the station is usable');
check(m.usableCookingStation(world.enterableBuildings,
  inn.entry.x, inn.entry.z) === null,
  'outside the door: no hearth prompt');
const behindWall = {
  x: inn.centre.x - Math.sin(inn.rotationY) * 3.2,
  z: inn.centre.z - Math.cos(inn.rotationY) * 3.2,
};
check(Math.hypot(behindWall.x - station.position.x,
  behindWall.z - station.position.z) <= station.interactRadius
  && m.usableCookingStation(world.enterableBuildings,
    behindWall.x, behindWall.z) === null,
  'behind the back wall (in radius): no prompt through the wall');
check(m.isInsideEnterableBuilding(inn, inn.interiorSpawn.x, inn.interiorSpawn.z)
  && !m.isInsideEnterableBuilding(inn, inn.entry.x, inn.entry.z),
  'inside-footprint test separates interior from entry');
check(m.usableCookingStation(world.enterableBuildings,
  waterInn.interiorSpawn.x, waterInn.interiorSpawn.z) === waterInn,
  'water inn hearth prompt resolves to its own station');
check(earthInn.cookingStation.id === 'earth-inn-hearth'
  && earthInn.cookingStation.grants === false
  && earthInn.cookingStation.promptWired === true
  && m.usableCookingStation(world.enterableBuildings,
    earthInn.interiorSpawn.x, earthInn.interiorSpawn.z) === earthInn
  && m.usableCookingStation(world.enterableBuildings,
    earthInn.entry.x, earthInn.entry.z) === null,
  'earth inn hearth prompt resolves inside only, grants nothing');

check(fireInn.cookingStation.id === 'fire-inn-hearth'
  && fireInn.cookingStation.grants === false
  && fireInn.cookingStation.promptWired === true
  && m.usableCookingStation(world.enterableBuildings,
    fireInn.interiorSpawn.x, fireInn.interiorSpawn.z) === fireInn
  && m.usableCookingStation(world.enterableBuildings,
    fireInn.entry.x, fireInn.entry.z) === null
  && m.isInsideEnterableBuilding(fireInn,
    fireInn.interiorSpawn.x, fireInn.interiorSpawn.z)
  && !m.isInsideEnterableBuilding(fireInn, fireInn.entry.x, fireInn.entry.z),
  'fire inn hearth prompt + shelter footprint resolve inside only, grants nothing');

check(darkInn.domain === null
  && darkInn.cookingStation.id === 'dark-inn-hearth'
  && darkInn.cookingStation.grants === false
  && darkInn.cookingStation.promptWired === true
  && m.usableCookingStation(world.enterableBuildings,
    darkInn.interiorSpawn.x, darkInn.interiorSpawn.z) === darkInn
  && m.usableCookingStation(world.enterableBuildings,
    darkInn.entry.x, darkInn.entry.z) === null
  && m.isInsideEnterableBuilding(darkInn,
    darkInn.interiorSpawn.x, darkInn.interiorSpawn.z)
  && !m.isInsideEnterableBuilding(darkInn, darkInn.entry.x, darkInn.entry.z),
  'dark inn hearth prompt + shelter footprint resolve inside only, domain null, grants nothing');

// Guidance: nothing carried -> obtain path, nothing changes.
const state = m.emptyFieldTools();
let view = m.hearthView(inn, state);
check(view.action === 'guidance' && /pond\/spring \[0\]/.test(view.label)
  && /Field Cook Kit/.test(view.label),
  'empty-handed prompt says how to obtain fish + kit');
let result = m.useHearth(inn, state, 50);
check(!result.ok && result.hungerGain === 0 && state.cookedFish === 0
  && Object.keys(state.fish).length === 0,
  'guidance use grants nothing');

// Obtain ingredients through the existing chain: cast at a pond.
const caught = m.castFishing(state, {
  sourceKind: 'pond', sourceId: 'hearth-check-pond', rng: () => 0,
});
check(caught.caught && (state.fish[caught.fish.id] || 0) === 1,
  'raw fish obtained by casting (existing fishing)');
view = m.hearthView(inn, state);
check(view.action === 'guidance' && /needs a Field Cook Kit/.test(view.label),
  'raw fish without kit: prompt gates on the kit, no waiver');
result = m.useHearth(inn, state, 50);
check(!result.ok && result.reason === 'no-cook-kit'
  && (state.fish[caught.fish.id] || 0) === 1 && state.cookedFish === 0,
  'hearth does not cook or consume without the kit');

// Buy the kit (existing shop purchase), then cook at the hearth.
const bought = m.purchaseFieldTool(state, 'field-cook-kit', {
  currency: 'shards', balance: 99,
});
check(bought.ok && m.hasCookKit(state), 'cook kit bought via existing shop path');
state.fish['stillwater-king'] = 1; // rare catch must not be spent first
view = m.hearthView(inn, state);
check(view.action === 'cook' && view.rawFish.id === caught.fish.id
  && /\[E\] Cook/.test(view.label) && /\+55 hunger/.test(view.label),
  'prompt offers cooking the common fish first, hunger stated');
result = m.useHearth(inn, state, 50);
check(result.ok && result.action === 'cook' && state.cookedFish === 1
  && !(state.fish[caught.fish.id] > 0) && state.fish['stillwater-king'] === 1
  && state.totalCooked === 1,
  'hearth cook consumes one raw fish, yields one Cooked Fish');
check(/Eat it here with \[E\]/.test(result.message)
  && /sell it in the shop \[B\] for 1 Shards/.test(result.message),
  'cook result points at eat-here and sell paths');

// Consume at the hearth: hunger via eatFish, full-hunger refusal.
view = m.hearthView(inn, state);
check(view.action === 'cook',
  'raw fish remaining: cook stays the offered action');
result = m.useHearth(inn, state, 50); // cooks the king
check(result.ok && state.cookedFish === 2, 'second hearth cook works');
view = m.hearthView(inn, state);
check(view.action === 'eat' && /\[E\] Eat Cooked Fish/.test(view.label),
  'no raw fish: prompt offers eating the Cooked Fish');
result = m.useHearth(inn, state, 100);
check(!result.ok && result.reason === 'already-full' && state.cookedFish === 2,
  'eating at full hunger refused, nothing wasted');
result = m.useHearth(inn, state, 40);
check(result.ok && result.action === 'eat' && result.hungerGain === 55
  && state.cookedFish === 1,
  'hearth eat applies +55 hunger through eatFish');

// Sell path stays the existing shop sink (Shards, never paid balance).
const sold = m.sellFish(state, 'cooked-fish');
check(sold.ok && sold.sellShards === 1 && state.cookedFish === 0,
  'cooked fish sells for 1 Shard via existing sellFish');

// Engine wiring: prompt + interact share usableCookingStation/useHearth.
const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(engine.includes("from './hearthCooking'")
  && engine.includes('usableCookingStation(')
  && engine.includes('useHearth(') && engine.includes('hearthView('),
  'engine imports hearth prompt/interact helpers');
check(engine.includes("type: 'cooking'")
  && engine.includes('targetId: hearthBuilding.cookingStation!.id'),
  'nearby prompt emits cooking type + station id');
check(engine.includes('isInsideEnterableBuilding(b, pos.x, pos.z)'),
  'engine counts indoors in an enterable inn as disaster shelter');
check(engine.includes('result.hungerGain')
  && engine.includes('this.stats.fieldTools = { ...this.stats.fieldTools }'),
  'interact applies hunger + syncs field-tools stats');
const types = readFileSync(join(root, 'src/types/game.ts'), 'utf8');
check(types.includes("'cooking'"), 'NearbyPrompt type includes cooking');

console.log(`\n${n}/${n} hearth-cooking checks passed`);

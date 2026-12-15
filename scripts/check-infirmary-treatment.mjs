#!/usr/bin/env node
// Infirmary-treatment checks: the proximity prompt/[E] front end
// (infirmaryTreatment.ts) over the existing carried-treatment
// systems (med pack [H] / trauma kit [6] / antidote [N] via the
// engine's useConsumable). It uses one carried med pack when hurt
// (engine executes useConsumable('med'), item consumed), otherwise
// guides; it grants no free heal and only fires inside the
// infirmary near the treatment bed (never through a wall).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-infirmary-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/infirmaryTreatment.ts';`,
  `export * from '${root}/src/game/hearthCooking.ts';`,
  `export * from '${root}/src/game/forgeWorkbench.ts';`,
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
const infirmary = world.enterableBuildings
  .find((b) => b.placementId === 'wind-infirmary-3');
const inn = world.enterableBuildings.find((b) => b.placementId === 'wind-inn-7');
const forge = world.enterableBuildings.find((b) => b.placementId === 'wind-forge-2');
check(!!infirmary && infirmary.kind === 'infirmary' && !!inn && !!forge,
  'Wind Infirmary + Wind Inn + Wind Forge built');
const station = infirmary.treatmentStation;
check(station.grants === false && station.promptWired === true
  && station.reuses === 'engine.useConsumable'
  && infirmary.cookingStation === null && infirmary.workbenchStation === null
  && inn.treatmentStation === null && forge.treatmentStation === null,
  'treatment grants nothing, reuses useConsumable; stations kind-exclusive');
check(m.validateBlueprintWorld(world).length === 0,
  'validateBlueprintWorld clean incl. infirmary doorway/shelter/marker');

// Proximity: inside near the treatment bed only.
check(m.usableTreatmentStation(world.enterableBuildings,
  infirmary.interiorSpawn.x, infirmary.interiorSpawn.z) === infirmary,
  'interior spawn is within treatment prompt range');
check(m.usableTreatmentStation(world.enterableBuildings,
  station.position.x, station.position.z) === infirmary,
  'at the treatment bed the station is usable');
check(m.usableTreatmentStation(world.enterableBuildings,
  infirmary.entry.x, infirmary.entry.z) === null,
  'outside the door: no treatment prompt');
const behindWall = {
  x: infirmary.centre.x - Math.sin(infirmary.rotationY) * 3.2,
  z: infirmary.centre.z - Math.cos(infirmary.rotationY) * 3.2,
};
check(m.usableTreatmentStation(world.enterableBuildings,
  behindWall.x, behindWall.z) === null,
  'behind the back wall: no prompt through the wall');
check(m.usableTreatmentStation(world.enterableBuildings,
  inn.interiorSpawn.x, inn.interiorSpawn.z) === null
  && m.usableTreatmentStation(world.enterableBuildings,
    forge.interiorSpawn.x, forge.interiorSpawn.z) === null,
  'no treatment prompt inside an inn or the forge');
check(m.usableCookingStation(world.enterableBuildings,
  infirmary.interiorSpawn.x, infirmary.interiorSpawn.z) === null
  && m.usableWorkbenchStation(world.enterableBuildings,
    infirmary.interiorSpawn.x, infirmary.interiorSpawn.z) === null,
  'no hearth/workbench prompt inside the infirmary');

// View/use: carried med pack when hurt; guidance otherwise; no mutation.
const hurt = {
  hp: 40, maxHp: 100, medPacks: 2, traumaKits: 1, antidotes: 1,
  contamination: 0, disease: 'none',
};
const hurtView = m.treatmentView(infirmary, hurt);
check(hurtView.action === 'use-med-pack' && hurtView.grants === false
  && /med pack/.test(hurtView.label) && /\[H\]/.test(hurtView.label),
  'hurt + med pack carried: use-med-pack label, grants false');
const hurtBefore = { ...hurt };
const hurtResult = m.useTreatment(infirmary, hurt);
check(hurtResult.ok === true && hurtResult.grants === false
  && /item consumed/.test(hurtResult.message)
  && JSON.stringify(hurt) === JSON.stringify(hurtBefore),
  'use delegates consumption to engine useConsumable, mutates nothing itself');

const noMed = { ...hurt, medPacks: 0 };
const noMedView = m.treatmentView(infirmary, noMed);
check(noMedView.action === 'guidance' && /trauma kit \[6\]/.test(noMedView.label),
  'hurt, no med pack: guides to carried trauma kit [6]');
check(m.useTreatment(infirmary, noMed).ok === false,
  'guidance use heals/consumes nothing');
const empty = { ...hurt, medPacks: 0, traumaKits: 0, antidotes: 0 };
check(/shop\/workbench \[B\]/.test(m.treatmentView(infirmary, empty).label),
  'hurt, nothing carried: guides to shop/workbench [B]');
const full = { ...hurt, hp: 100 };
const fullView = m.treatmentView(infirmary, full);
check(fullView.action === 'guidance' && /full health/.test(fullView.label)
  && /antidote/.test(fullView.label),
  'full health: guidance lists carried treatment, no waste');
const forged = {
  hp: NaN, maxHp: -5, medPacks: -3, traumaKits: Infinity,
  antidotes: 1.9, contamination: NaN, disease: 'none',
};
const forgedView = m.treatmentView(infirmary, forged);
check(forgedView.action === 'guidance' && forgedView.medPacks === 0
  && forgedView.traumaKits === 0 && forgedView.antidotes === 1,
  'forged vitals sanitise (no negative/Infinity treatment)');

// Engine wiring (source-level, like the hearth/forge checks).
const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(engine.includes('usableTreatmentStation(')
  && engine.includes('useTreatment(infirmaryBuilding, this.stats)')
  && engine.includes("if (result.ok) this.useConsumable('med')"),
  'engine interact wires treatment via existing useConsumable');
check(engine.includes("type: 'treatment'")
  && engine.includes('treatmentView(infirmaryBuilding, this.stats)'),
  'engine nearby prompt wires the treatment label');
check(engine.includes('isInsideEnterableBuilding(b, pos.x, pos.z)'),
  'engine counts indoors in an enterable building as disaster shelter');
// Water Infirmary: same station/prompt, distinct id, no cross-talk.
const waterInfirmary = world.enterableBuildings
  .find((b) => b.placementId === 'water-infirmary-3');
check(!!waterInfirmary && waterInfirmary.id === 'water-infirmary'
  && waterInfirmary.region === 'water' && waterInfirmary.domain === 'water'
  && waterInfirmary.treatmentStation.id === 'water-infirmary-treatment'
  && waterInfirmary.treatmentStation.grants === false
  && waterInfirmary.treatmentStation.reuses === 'engine.useConsumable',
  'Water Infirmary treatment built, grant-free, reuses useConsumable');
check(m.usableTreatmentStation(world.enterableBuildings,
  waterInfirmary.interiorSpawn.x, waterInfirmary.interiorSpawn.z) === waterInfirmary
  && m.usableTreatmentStation(world.enterableBuildings,
    waterInfirmary.entry.x, waterInfirmary.entry.z) === null,
  'water infirmary prompt fires inside only, resolves to the Water Infirmary');
check(m.useTreatment(waterInfirmary, hurt).ok === true
  && m.useTreatment(waterInfirmary, hurt).grants === false
  && /Water Settlement Infirmary/.test(m.useTreatment(waterInfirmary, hurt).message),
  'water infirmary use delegates to carried med pack, no free heal');

const types = readFileSync(join(root, 'src/types/game.ts'), 'utf8');
check(types.includes("'treatment'"), 'NearbyPrompt type includes treatment');

console.log(`\n${n}/${n} infirmary-treatment checks passed`);

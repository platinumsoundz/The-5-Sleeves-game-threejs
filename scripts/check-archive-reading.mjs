#!/usr/bin/env node
// Archive-reading checks: the proximity prompt/[E] front end
// (archiveReading.ts) over the existing Codex (presentation.CODEX).
// It reads entries in place, in order, wrapping; it grants/unlocks
// nothing and only fires inside the archive near the reading desk
// (never through a wall).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-archive-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/archiveReading.ts';`,
  `export * from '${root}/src/game/hearthCooking.ts';`,
  `export * from '${root}/src/game/forgeWorkbench.ts';`,
  `export * from '${root}/src/game/infirmaryTreatment.ts';`,
  `export * from '${root}/src/game/presentation.ts';`,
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
const archive = world.enterableBuildings
  .find((b) => b.placementId === 'wind-archive-4');
const inn = world.enterableBuildings.find((b) => b.placementId === 'wind-inn-7');
const forge = world.enterableBuildings.find((b) => b.placementId === 'wind-forge-2');
const infirmary = world.enterableBuildings
  .find((b) => b.placementId === 'wind-infirmary-3');
check(!!archive && archive.kind === 'archive' && !!inn && !!forge && !!infirmary,
  'Wind Archive + Inn + Forge + Infirmary built');
const station = archive.readingStation;
check(station.grants === false && station.promptWired === true
  && station.reuses === 'presentation.CODEX'
  && archive.cookingStation === null && archive.workbenchStation === null
  && archive.treatmentStation === null
  && inn.readingStation === null && forge.readingStation === null
  && infirmary.readingStation === null,
  'reading grants nothing, reuses CODEX; stations kind-exclusive');
check(m.validateBlueprintWorld(world).length === 0,
  'validateBlueprintWorld clean incl. archive doorway/shelter/marker');
check(m.CODEX.length === 9
  && m.CODEX.every((e) => e.id && e.title && e.body),
  'existing Codex has 9 complete entries');

// Proximity: inside near the reading desk only.
check(m.usableReadingStation(world.enterableBuildings,
  archive.interiorSpawn.x, archive.interiorSpawn.z) === archive,
  'interior spawn is within reading prompt range');
check(m.usableReadingStation(world.enterableBuildings,
  station.position.x, station.position.z) === archive,
  'at the reading desk the station is usable');
check(m.usableReadingStation(world.enterableBuildings,
  archive.entry.x, archive.entry.z) === null,
  'outside the door: no reading prompt');
const behindWall = {
  x: archive.centre.x - Math.sin(archive.rotationY) * 3.2,
  z: archive.centre.z - Math.cos(archive.rotationY) * 3.2,
};
check(m.usableReadingStation(world.enterableBuildings,
  behindWall.x, behindWall.z) === null,
  'behind the back wall: no prompt through the wall');
check(m.usableReadingStation(world.enterableBuildings,
  inn.interiorSpawn.x, inn.interiorSpawn.z) === null
  && m.usableReadingStation(world.enterableBuildings,
    forge.interiorSpawn.x, forge.interiorSpawn.z) === null
  && m.usableReadingStation(world.enterableBuildings,
    infirmary.interiorSpawn.x, infirmary.interiorSpawn.z) === null,
  'no reading prompt inside an inn, forge or infirmary');
check(m.usableCookingStation(world.enterableBuildings,
  archive.interiorSpawn.x, archive.interiorSpawn.z) === null
  && m.usableWorkbenchStation(world.enterableBuildings,
    archive.interiorSpawn.x, archive.interiorSpawn.z) === null
  && m.usableTreatmentStation(world.enterableBuildings,
    archive.interiorSpawn.x, archive.interiorSpawn.z) === null,
  'no hearth/workbench/treatment prompt inside the archive');

// View/use: in-order Codex copy, wraps, grants nothing, no mutation.
const view0 = m.archiveView(archive, 0);
check(view0.entry === m.CODEX[0] && view0.index === 0 && view0.total === 9
  && view0.grants === false && /Codex/.test(view0.label)
  && view0.label.includes(m.CODEX[0].title),
  'first view reads Codex entry 1, grants false');
const result0 = m.useArchive(archive, 0);
check(result0.ok === true && result0.grants === false
  && result0.nextIndex === 1
  && result0.message.includes(m.CODEX[0].title)
  && result0.message.includes(m.CODEX[0].body),
  'use returns existing Codex copy verbatim, advances index');
const last = m.useArchive(archive, m.CODEX.length - 1);
check(last.entry === m.CODEX[m.CODEX.length - 1] && last.nextIndex === 0,
  'last entry wraps back to the first');
check(m.archiveCodexIndex(NaN) === 0 && m.archiveCodexIndex(Infinity) === 0
  && m.archiveCodexIndex(-1) === m.CODEX.length - 1
  && m.archiveCodexIndex(2.9) === 2
  && m.archiveCodexIndex(m.CODEX.length) === 0,
  'forged indices sanitise into the Codex range');
// Canon in the copy the desk surfaces: four domains, Dark not a domain.
const domains = m.CODEX.find((e) => e.id === 'domains');
const dark = m.CODEX.find((e) => e.id === 'dark');
const mark = m.CODEX.find((e) => e.id === 'consent-mark');
check(/asked, never ordered/.test(mark.body) && !/Mediator|severed|enforcement/.test(mark.body),
  'consent-mark rumour early, Mediator truth not spoiled');
check(/Wind, Water, Earth and Fire/.test(domains.body)
  && /no fifth domain/.test(domains.body)
  && /Not a domain/.test(dark.body),
  'Codex canon held: four domains, Dark not a domain');

// Engine wiring (source-level, like the hearth/forge/infirmary checks).
const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(engine.includes('usableReadingStation(')
  && engine.includes('useArchive(archiveBuilding, this.archiveCodexIndex)')
  && engine.includes('this.archiveCodexIndex = result.nextIndex'),
  'engine interact wires archive reading via existing CODEX');
check(engine.includes("type: 'archive'")
  && engine.includes('archiveView(archiveBuilding, this.archiveCodexIndex)'),
  'engine nearby prompt wires the reading label');
check(engine.includes('isInsideEnterableBuilding(b, pos.x, pos.z)'),
  'engine counts indoors in an enterable building as disaster shelter');
// Water Archive: same station/prompt, distinct id, no cross-talk.
const waterArchive = world.enterableBuildings
  .find((b) => b.placementId === 'water-archive-4');
check(!!waterArchive && waterArchive.id === 'water-archive'
  && waterArchive.region === 'water' && waterArchive.domain === 'water'
  && waterArchive.readingStation.id === 'water-archive-reading-desk'
  && waterArchive.readingStation.grants === false
  && waterArchive.readingStation.reuses === 'presentation.CODEX',
  'Water Archive desk built, grant-free, reuses CODEX');
check(m.usableReadingStation(world.enterableBuildings,
  waterArchive.interiorSpawn.x, waterArchive.interiorSpawn.z) === waterArchive
  && m.usableReadingStation(world.enterableBuildings,
    waterArchive.entry.x, waterArchive.entry.z) === null,
  'water archive prompt fires inside only, resolves to the Water Archive');
check(m.useArchive(waterArchive, 0).grants === false
  && /Water Settlement Archive/.test(m.useArchive(waterArchive, 0).message),
  'water archive use reads existing Codex copy, grants nothing');

const types = readFileSync(join(root, 'src/types/game.ts'), 'utf8');
check(types.includes("'archive'"), 'NearbyPrompt type includes archive');

console.log(`\n${n}/${n} archive-reading checks passed`);

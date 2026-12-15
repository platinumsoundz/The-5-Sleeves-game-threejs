#!/usr/bin/env node
// Lodge notice-board checks: the proximity prompt/[E] front end
// (lodgeNotices.ts) over the existing bundled developer notices
// (socialDaily.DEVELOPER_NOTICES, live: false). It reads notices
// in place, in order, wrapping; it grants/sends nothing, marks
// nothing read, and only fires inside the lodge near the board
// (never through a wall).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-lodge-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/lodgeNotices.ts';`,
  `export * from '${root}/src/game/atelierFitting.ts';`,
  `export * from '${root}/src/game/archiveReading.ts';`,
  `export * from '${root}/src/game/hearthCooking.ts';`,
  `export * from '${root}/src/game/socialDaily.ts';`,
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
const lodge = world.enterableBuildings
  .find((b) => b.placementId === 'wind-lodge-5');
const atelier = world.enterableBuildings
  .find((b) => b.placementId === 'wind-atelier-6');
const archive = world.enterableBuildings
  .find((b) => b.placementId === 'wind-archive-4');
const inn = world.enterableBuildings.find((b) => b.placementId === 'wind-inn-7');
check(!!lodge && lodge.kind === 'lodge' && !!atelier && !!archive && !!inn,
  'Wind Guild Lodge + Atelier + Archive + Inn built');
const station = lodge.noticeStation;
check(station.grants === false && station.promptWired === true
  && station.reuses === 'socialDaily.DEVELOPER_NOTICES'
  && lodge.cookingStation === null && lodge.workbenchStation === null
  && lodge.treatmentStation === null && lodge.readingStation === null
  && lodge.fittingStation === null
  && inn.noticeStation === null && archive.noticeStation === null
  && atelier.noticeStation === null,
  'notice board grants nothing, reuses bundled notices; stations kind-exclusive');
check(m.validateBlueprintWorld(world).length === 0,
  'validateBlueprintWorld clean incl. lodge doorway/shelter/marker');
check(m.DEVELOPER_NOTICES.length === 3
  && m.DEVELOPER_NOTICES.every((x) => x.id && x.title && x.body
    && x.live === false && x.displayOnly === true
    && x.source === 'bundled-with-build'),
  'existing bundled notices: 3, live false, display-only');

check(m.usableNoticeStation(world.enterableBuildings,
  lodge.interiorSpawn.x, lodge.interiorSpawn.z) === lodge,
  'interior spawn is within notice prompt range');
check(m.usableNoticeStation(world.enterableBuildings,
  station.position.x, station.position.z) === lodge,
  'at the notice board the station is usable');
check(m.usableNoticeStation(world.enterableBuildings,
  lodge.entry.x, lodge.entry.z) === null,
  'outside the door: no notice prompt');
const behindWall = {
  x: lodge.centre.x - Math.sin(lodge.rotationY) * 3.2,
  z: lodge.centre.z - Math.cos(lodge.rotationY) * 3.2,
};
check(m.usableNoticeStation(world.enterableBuildings,
  behindWall.x, behindWall.z) === null,
  'behind the back wall: no prompt through the wall');
check(m.usableNoticeStation(world.enterableBuildings,
  inn.interiorSpawn.x, inn.interiorSpawn.z) === null
  && m.usableNoticeStation(world.enterableBuildings,
    archive.interiorSpawn.x, archive.interiorSpawn.z) === null
  && m.usableNoticeStation(world.enterableBuildings,
    atelier.interiorSpawn.x, atelier.interiorSpawn.z) === null,
  'no notice prompt inside an inn, archive or atelier');
check(m.usableCookingStation(world.enterableBuildings,
  lodge.interiorSpawn.x, lodge.interiorSpawn.z) === null
  && m.usableReadingStation(world.enterableBuildings,
    lodge.interiorSpawn.x, lodge.interiorSpawn.z) === null
  && m.usableFittingStation(world.enterableBuildings,
    lodge.interiorSpawn.x, lodge.interiorSpawn.z) === null,
  'no hearth/reading/fitting prompt inside the lodge');

const view0 = m.lodgeNoticeView(lodge, 0);
check(view0.notice === m.DEVELOPER_NOTICES[0] && view0.index === 0
  && view0.total === 3 && view0.grants === false
  && /bundled notice/.test(view0.label)
  && /not a live feed/.test(view0.label)
  && view0.label.includes(m.DEVELOPER_NOTICES[0].title),
  'first view reads bundled notice 1, labelled not live, grants false');
const result0 = m.useLodgeNoticeBoard(lodge, 0);
check(result0.ok === true && result0.grants === false
  && result0.nextIndex === 1
  && result0.message.includes(m.DEVELOPER_NOTICES[0].title)
  && result0.message.includes(m.DEVELOPER_NOTICES[0].body)
  && /not live/.test(result0.message),
  'use returns existing bundled notice verbatim, advances index');
const last = m.useLodgeNoticeBoard(lodge, m.DEVELOPER_NOTICES.length - 1);
check(last.notice === m.DEVELOPER_NOTICES[m.DEVELOPER_NOTICES.length - 1]
  && last.nextIndex === 0,
  'last notice wraps back to the first');
check(m.lodgeNoticeIndex(NaN) === 0 && m.lodgeNoticeIndex(Infinity) === 0
  && m.lodgeNoticeIndex(-1) === m.DEVELOPER_NOTICES.length - 1
  && m.lodgeNoticeIndex(1.9) === 1
  && m.lodgeNoticeIndex(m.DEVELOPER_NOTICES.length) === 0,
  'forged indices sanitise into the notice range');
const canon = m.DEVELOPER_NOTICES.find((x) => x.id === 'notice-canon');
check(/four domains are Wind, Water, Earth and Fire/.test(canon.body)
  && /not a fifth domain/.test(canon.body)
  && /left forearm/.test(canon.body),
  'notice canon held: four domains, Dark not a domain, left forearm');

const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(engine.includes('usableNoticeStation(')
  && engine.includes('useLodgeNoticeBoard(lodgeBuilding, this.lodgeNoticeIndex)')
  && engine.includes('this.lodgeNoticeIndex = result.nextIndex'),
  'engine interact wires lodge notices via existing bundled notices');
check(engine.includes("type: 'lodge'")
  && engine.includes('lodgeNoticeView(lodgeBuilding, this.lodgeNoticeIndex)'),
  'engine nearby prompt wires the notice label');
check(engine.includes('isInsideEnterableBuilding(b, pos.x, pos.z)'),
  'engine counts indoors in an enterable building as disaster shelter');
// Water Guild Lodge: same station/prompt, distinct id, no cross-talk.
const waterLodge = world.enterableBuildings
  .find((b) => b.placementId === 'water-lodge-5');
check(!!waterLodge && waterLodge.id === 'water-lodge'
  && waterLodge.region === 'water' && waterLodge.domain === 'water'
  && waterLodge.noticeStation.id === 'water-lodge-notice-board'
  && waterLodge.noticeStation.grants === false
  && waterLodge.noticeStation.reuses === 'socialDaily.DEVELOPER_NOTICES',
  'Water Guild Lodge board built, grant-free, reuses bundled notices');
check(m.usableNoticeStation(world.enterableBuildings,
  waterLodge.interiorSpawn.x, waterLodge.interiorSpawn.z) === waterLodge
  && m.usableNoticeStation(world.enterableBuildings,
    waterLodge.entry.x, waterLodge.entry.z) === null,
  'water lodge prompt fires inside only, resolves to the Water Guild Lodge');
check(m.useLodgeNoticeBoard(waterLodge, 0).grants === false
  && /Water Settlement Guild Lodge/.test(
    m.useLodgeNoticeBoard(waterLodge, 0).message),
  'water lodge use reads existing bundled notice, grants nothing');

const types = readFileSync(join(root, 'src/types/game.ts'), 'utf8');
check(types.includes("'lodge'"), 'NearbyPrompt type includes lodge');

console.log(`\n${n}/${n} lodge-notices checks passed`);

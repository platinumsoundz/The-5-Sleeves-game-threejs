// Visual overhaul checks: shared character/building/material/lighting/
// LOD/weather-spread/post-governor patterns + wiring into the rig,
// blueprint world, post pipeline and engine. Original code only.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
let n = 0;
const check = (ok, label) => {
  n += 1;
  if (!ok) { console.error(`FAIL ${label}`); process.exit(1); }
  console.log(`ok ${label}`);
};

const src = read('src/game/visualOverhaul.ts');
check(!/https?:\/\//.test(src), 'no external URLs/assets in overhaul module');
check(!/from 'three'/.test(src), 'overhaul module is pure (no THREE/DOM)');
check(src.includes('Dark is a'), 'canon: Dark region guardrail stated');
check(read('src/game/characterBuilder.ts').includes('FACE_LAYOUT'),
  'rig face derives from shared FACE_LAYOUT');
check(read('src/game/characterBuilder.ts').includes('socket-'),
  'rig builds named weapon sockets');
check(read('src/game/blueprintWorld.ts').includes('flushBuildingKit'),
  'blueprint world instances building-kit trim');
check(read('src/game/blueprintWorld.ts').includes('sharedWallPbrMaps'),
  'walls use procedural normal+roughness maps');
check(read('src/game/proceduralTextures.ts').includes('heightCanvasToNormal'),
  'procedural height-to-normal conversion present');
check(read('src/game/graphicsPost.ts').includes('POST_TIERS'),
  'post profiles source from shared POST_TIERS');
check(read('src/game/FiveSleevesEngine.ts').includes('regionWeatherAt'),
  'engine spreads weather fronts by region');
check(read('public/sw.js').includes("const VERSION = 'v24'"), 'SW cache bumped');

const dir = mkdtempSync(join(tmpdir(), 'sleeves-visual-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/visualOverhaul.ts';\n`
  + `export * as post from '${root}/src/game/graphicsPost.ts';\n`
  + `export * as rig from '${root}/src/game/characterBuilder.ts';\n`
  + `export * as blueprint from '${root}/src/game/blueprintWorld.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true,
  platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);

check(m.validateVisualOverhaul().length === 0, 'validateVisualOverhaul clean');
check(m.CHARACTER_PROPORTIONS.heightM === 1.7, 'character scale 1.70 m');
check(m.CHARACTER_PROPORTIONS.sleeve.side === 'left', 'Sleeve left forearm only');
check(Object.keys(m.WEAPON_SOCKETS).length === 6, 'six named weapon sockets');
check(m.socketForWeapon('katana').id === 'hip-left', 'katana rests hip-left');
check(m.socketForWeapon('staff').id === 'back', 'staff rests on back');
check(m.socketForWeapon('gun').id === 'hip-right', 'gun rests hip-right');
check(m.CLOTHING_LAYERS[0].recolourable === true
  && m.CLOTHING_LAYERS.slice(1).every((l) => !l.recolourable),
  'only jacket layer recolours');
check(Object.keys(m.MATERIAL_PRESETS).length >= 14, 'material preset registry');
check(m.materialParams('metal').metalness > 0.8, 'metal preset is metallic');
check(m.materialParams('cloth').roughness > 0.8, 'cloth preset is rough');

const kit = m.buildingKitPlan({
  width: 4.2, depth: 3.8, wallHeight: 2.9, doorWidth: 1.4, doorHeight: 2.2,
  windowXs: [-1.4, 1.4], windowY: 1.8, windowW: 0.7, windowH: 0.8,
});
check(kit.length >= 75, `building kit dense (${kit.length} pieces)`);
for (const id of ['corner-1-1', 'fascia-front', 'gutter-1', 'downpipe--1',
  'door-jamb-1', 'door-header', 'lantern', 'window-side-west-pane',
  'window-side-east-pane', 'window-back-pane', 'window-front-0-shutter-1',
  'window-front-1-mullion-v', 'prop-crate', 'sign-board']) {
  check(kit.some((piece) => piece.id === id), `kit has ${id}`);
}
const westPane = kit.find((piece) => piece.id === 'window-side-west-pane');
check(westPane.lx < -2.1, 'west pane sits outside the west wall face');
const eastPane = kit.find((piece) => piece.id === 'window-side-east-pane');
check(eastPane.lx > 2.1, 'east pane sits outside the east wall face');
check(kit.every((piece) => piece.sx > 0 && piece.sy > 0 && piece.sz > 0),
  'kit pieces all positive size');
check(new Set(kit.map((piece) => piece.lod)).size === 3, 'kit spans far/mid/near LOD');

check(m.shadowTierFor('balanced').mapSize === 1024, 'balanced shadow 1024');
check(m.shadowTierFor('cinematic', { mobile: true }).extentM
  < m.shadowTierFor('cinematic').extentM, 'mobile shadow steps down');
check(m.shadowTierFor('sharp', { softwareGl: true }).mapSize === 0,
  'software GL sheds shadow map');
check(m.densityBudgetFor('cinematic', { mobile: true }).scatterPerChunk
  < m.densityBudgetFor('cinematic').scatterPerChunk, 'mobile density reduced');
check(m.lodVisibleAt('far', 100, 'balanced') && !m.lodVisibleAt('near', 100, 'balanced'),
  'far LOD outlives near LOD');
check(m.instanceChunkPlan(2500, 'balanced').join(',') === '1024,1024,452',
  'instance chunks respect per-draw cap');

const spread = m.weatherSpreadPlan('water', 0.3);
check(spread.find((r) => r.region === 'water').arrived, 'front origin arrived');
check(!spread.find((r) => r.region === 'fire').arrived, 'opposite spoke not yet reached');
check(m.regionWeatherAt({
  previousKind: 'clear', nextKind: 'rain', origin: 'water', region: 'fire', progress: 0.2,
}).kind === 'clear', 'unreached region keeps previous weather');
const waterRain = m.regionWeatherAt({
  previousKind: 'clear', nextKind: 'rain', origin: 'water', region: 'water', progress: 1,
});
const fireRain = m.regionWeatherAt({
  previousKind: 'clear', nextKind: 'rain', origin: 'water', region: 'fire', progress: 1,
});
check(waterRain.channels.rain > fireRain.channels.rain, 'rain stronger over Water than Fire');
check(m.normalizeWeatherRegion('dark-region') === 'dark', 'dark region normalises');

check(m.POST_TIERS.cinematic.samples === 4, 'cinematic post tier MSAA');
check(m.post.GRAPHICS_PROFILES.balanced.bloomStrength
  === m.POST_TIERS.balanced.bloomStrength, 'graphics profiles match post tiers');
const mobile = m.mobileGovernorPlan({ quality: 'cinematic', mobile: true });
check(mobile.samples === 0 && mobile.pixelRatioCap <= 1.5, 'mobile governor caps samples/ratio');
const hot = m.mobileGovernorPlan({
  quality: 'sharp', mobile: true, thermal: 'hot', batterySaver: true, governorScale: 0.5,
});
check(!hot.bloom && hot.grain === 0 && hot.shed.includes('bloom'),
  'thermal/battery pressure sheds bloom+grain');
check(m.mobileGovernorPlan({ quality: 'performance' }).post === false,
  'performance tier direct render');

// Rig wiring: sockets + face/clothing detail actually built.
const rig = m.rig.createAjayeRig('water');
check(Object.keys(rig.sockets).length === 6, 'rig exposes six sockets');
check(rig.sockets['right-hand'] === rig.weaponAnchor, 'weapon anchor is right-hand socket');
check(rig.root.getObjectByName('socket-back') != null, 'back sheath in scene graph');
let meshCount = 0;
rig.root.traverse((obj) => { if (obj.isMesh) meshCount += 1; });
check(meshCount >= 70, `rig detail meshes (${meshCount})`);

// Blueprint wiring: kit instanced, colliders/enterability unchanged.
const world = m.blueprint.buildBlueprintWorld({ groundHeightAt: () => 0 });
check(m.blueprint.validateBlueprintWorld(world).length === 0,
  'blueprint world still validates');
let kitMeshes = 0;
let kitInstances = 0;
world.group.traverse((obj) => {
  if (obj.isInstancedMesh && obj.name.startsWith('building-kit-')) {
    kitMeshes += 1;
    kitInstances += obj.count;
  }
});
check(kitMeshes > 0 && kitMeshes <= 120, `kit instanced draw calls (${kitMeshes})`);
check(kitInstances >= 3000, `kit instances placed (${kitInstances})`);
check(world.enterableBuildings.length === 50, 'all 50 buildings still enterable');

console.log(`\n${n}/${n} visual-overhaul checks passed`);

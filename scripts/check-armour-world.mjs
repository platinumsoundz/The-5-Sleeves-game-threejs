#!/usr/bin/env node
// Armour world hooks + caravan entity prep checks: lantern lightRadius,
// quiet-soles noiseReduction, parry-spring parryWindow (armourWorldHooks.ts)
// and disc->scene caravan entity descriptors (caravanWorld.ts).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-armour-world-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/armourWorldHooks.ts';`,
  `export * from '${root}/src/game/caravanWorld.ts';`,
  `export * from '${root}/src/game/spokeCaravans.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// Parry window: base, widened by enchantments, capped; timing is the skill.
check(near(m.parryWindowSeconds([]), m.BASE_PARRY_WINDOW_SECONDS), 'base parry window with no enchantments');
check(m.parryWindowSeconds([{ effect: 'parryWindow', magnitude: 0.08 }])
  > m.BASE_PARRY_WINDOW_SECONDS, 'Parry Spring widens the window');
check(m.parryWindowSeconds([{ effect: 'parryWindow', magnitude: 99 }])
  === m.MAX_PARRY_WINDOW_SECONDS, 'parry window capped');
check(m.isParryTiming(0.05, []) === true, 'early guard parries');
check(m.isParryTiming(2, []) === false, 'long-held guard is a block, not a parry');
check(m.isParryTiming(0.24, [{ effect: 'parryWindow', magnitude: 0.08 }]) === true,
  'enchanted window parries a blow the base window would miss');
check(m.isParryTiming(-1, []) === false && m.isParryTiming(NaN, []) === false,
  'invalid guard timing never parries');

// Quiet soles: scent reduced fractionally, never erased.
check(near(m.scentStrengthAfterNoise(10, []), 10), 'no soles, full scent');
check(near(m.scentStrengthAfterNoise(10, [{ effect: 'noiseReduction', magnitude: 0.3 }]), 7),
  'Quiet Soles cut scent strength by their magnitude');
check(m.scentStrengthAfterNoise(10, [{ effect: 'noiseReduction', magnitude: 5 }]) > 0,
  'scent is never erased entirely');
check(m.scentStrengthAfterNoise(-4, []) === 0, 'negative scent clamps to zero');

// Lantern glow: unlit without the enchantment, warm light with it.
check(m.lanternLight([]).lit === false && m.lanternLight([]).intensity === 0,
  'no lantern piece, no light');
const lantern = m.lanternLight([{ effect: 'lightRadius', magnitude: 3 }]);
check(lantern.lit && lantern.distance > 3 && lantern.intensity > 0,
  'Lantern Glow produces a working light');
check(m.lanternLight([{ effect: 'lightRadius', magnitude: 999 }]).radiusMetres <= 12,
  'lantern radius capped');

// Caravan entities: five spokes, Dark domain null, disc mapped to bounds.
const bounds = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
const entities = m.caravanEntities(20000, 23, bounds);
check(entities.length === 5, 'five caravan entities');
check(entities.every((e) => e.x >= -100 && e.x <= 100 && e.z >= -100 && e.z <= 100),
  'entities mapped inside host bounds');
const dark = entities.find((e) => e.spoke === 'dark');
check(dark.domain === null, 'Dark caravan is a region route, domain null');
check(entities.filter((e) => e.domain !== null).every(
  (e) => ['wind', 'water', 'earth', 'fire'].includes(e.domain)),
  'only the four domains appear');
check(entities.every((e) => e.state === 'arrived' && e.visibleOnRoad),
  'late-evening caravans have arrived and are visible');
const early = m.caravanEntities(20000, 0, bounds);
check(early.every((e) => !e.visibleOnRoad), 'before departure none are on the road');
const wind = entities.find((e) => e.spoke === 'wind');
check(near(wind.x, 0) && wind.z < -90, 'Wind caravan arrives at the north settlement edge');
const nearWind = m.nearestCaravanEntity(entities, { x: wind.x, z: wind.z });
check(nearWind?.spoke === 'wind' && nearWind.distance === 0, 'aid proximity finds the caravan');
check(m.nearestCaravanEntity(entities, { x: 0, z: 0 }) === null,
  'no aid prompt far from every caravan');
check(m.nearestCaravanEntity(early, { x: 0, z: 0 }) === null,
  'scheduled caravans give no aid prompt at the Centre');
check(entities.every((e) => !/cipher/i.test(`${e.id} ${e.prompt} ${e.cargoLabel}`)),
  'Cipher is never caravan cargo or copy');

// Engine wiring is real, not just helpers.
const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(engine.includes('scentStrengthAfterNoise('), 'engine scent reads noise reduction');
check(engine.includes('isParryTiming(') && engine.includes("'PARRIED!'"),
  'engine guard resolves timed parries');
check(engine.includes('new THREE.PointLight(0xffb45e'), 'engine spawns the lantern light');
check(engine.includes('noteGuardInput()'), 'guard start tracked on input transitions');

console.log(`\n${n} checks passed`);

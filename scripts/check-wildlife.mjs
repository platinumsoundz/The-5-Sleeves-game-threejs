#!/usr/bin/env node
// Shared wildlife checks: identical core to the 3D game
// (3d/src/wildlife.js, asserted in 3d/test/wildlife.test.js).
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-wildlife-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${process.cwd()}/src/game/wildlife.ts';\n`
  + `export * from '${process.cwd()}/src/game/wildlifeModels.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const step = (agent, ctx, seconds = 1) => {
  for (let t = 0; t < seconds; t += 1 / 30) m.stepWildlife(agent, { dt: 1 / 30, elapsed: t, ...ctx });
};

check(m.WILDLIFE_VARIANTS.length === 24
  && m.WILDLIFE_REGIONS.join() === 'centre,wind,water,earth,fire,dark'
  && m.WILDLIFE_KINDS.join() === 'deer,wolf,falcon,ash-rat',
  '24 region variants (6 regions x deer/wolf/falcon/ash-rat)');
check(m.wildlifeVariant('deer', 'dark').domain === null
  && m.wildlifeVariant('wolf', 'centre').domain === null
  && [...new Set(m.WILDLIFE_VARIANTS.map((v) => v.domain).filter(Boolean))].sort().join() === 'earth,fire,water,wind',
  'Dark + centre are regions (domain null); four domains only');
check(!JSON.stringify(m.WILDLIFE_VARIANTS).toLowerCase().includes('cipher'),
  'Cipher is not a creature/region/domain');
check(m.wildlifeVariant('wolf', 'dark').features.includes('glow-eyes')
  && m.wildlifeVariant('deer', 'water').features.includes('fin')
  && m.wildlifeVariant('deer', 'earth').features.includes('shell-plates')
  && m.wildlifeVariant('ash-rat', 'fire').features.includes('ember-mane'),
  'region features: glow-eyes/fin/shell-plates/ember-mane');

check(m.wildlifeActivityAt(m.wildlifeVariant('deer', 'centre'), 12) > .9
  && m.wildlifeActivityAt(m.wildlifeVariant('deer', 'centre'), 23) < .15
  && m.wildlifeActivityAt(m.wildlifeVariant('deer', 'dark'), 23) > .9
  && m.wildlifeActivityAt(m.wildlifeVariant('wolf', 'centre'), 19.2)
    > m.wildlifeActivityAt(m.wildlifeVariant('wolf', 'centre'), 12),
  'day/night activity: diurnal/nocturnal/crepuscular');
const nightDeer = m.createWildlifeAgent({ kind: 'deer', region: 'centre', seed: 3 });
step(nightDeer, { hour: 23, weather: 'clear', player: { x: 999, z: 999 } }, .2);
const nightFalcon = m.createWildlifeAgent({ kind: 'falcon', region: 'centre', seed: 3 });
step(nightFalcon, { hour: 23, weather: 'clear' }, .2);
check(nightDeer.state === 'rest' && nightFalcon.state === 'perch',
  'diurnal deer rests + falcon perches at night');

check(m.normalizeWildlifeWeather('ash-storm') === 'ashfall'
  && m.wildlifeWeatherStress(m.wildlifeVariant('deer', 'centre'), 'ashfall') > .7
  && m.wildlifeWeatherStress(m.wildlifeVariant('deer', 'fire'), 'ashfall') < .15,
  'weather stress by variant tolerance (legacy ash-storm maps)');
const stormDeer = m.createWildlifeAgent({ kind: 'deer', region: 'centre', x: 30, z: 0, seed: 5 });
step(stormDeer, { hour: 12, weather: 'storm', shelter: { x: 0, z: 0 }, player: { x: 999, z: 999 } }, 1);
check(stormDeer.state === 'shelter' && stormDeer.x < 30, 'harsh weather: head for shelter');
step(stormDeer, { hour: 12, weather: 'storm', shelter: { x: 0, z: 0 }, player: { x: 999, z: 999 } }, 30);
check(stormDeer.state === 'rest', 'hunkers at shelter');

const deer = m.createWildlifeAgent({ kind: 'deer', region: 'centre', seed: 9 });
const seen = new Set();
for (let t = 0; t < 40; t += 1 / 30) {
  m.stepWildlife(deer, { dt: 1 / 30, elapsed: t, hour: 12, weather: 'clear', player: { x: 999, z: 999 } });
  seen.add(deer.state);
}
check(seen.has('wander') && seen.has('graze'), 'wander/graze cycle');
const startled = m.createWildlifeAgent({ kind: 'deer', region: 'centre', x: 0, z: 0, seed: 9 });
step(startled, { hour: 12, weather: 'clear', player: { x: 12, z: 0 }, playerNoise: 1 }, .2);
check(startled.state === 'flee' && startled.x < 0, 'flees gunfire noise away from player');

const wolf = m.createWildlifeAgent({ kind: 'wolf', region: 'centre', x: 0, z: 0, seed: 4 });
step(wolf, { hour: 19.2, weather: 'clear', prey: { x: 18, z: 0 } }, .2);
const stalkSpeed = wolf.speed;
step(wolf, { hour: 19.2, weather: 'clear', prey: { x: wolf.x + 6, z: 0 } }, .2);
check(wolf.state === 'chase' && wolf.speed > stalkSpeed * 2, 'predator stalk -> chase');
step(wolf, { hour: 19.2, weather: 'clear', prey: { x: wolf.x + 80, z: 0 } }, .2);
check(wolf.state === 'wander' && !m.WILDLIFE_STATES.includes('attack'),
  'predator breaks off; no attack/damage state');

const falcon = m.createWildlifeAgent({ kind: 'falcon', region: 'wind', x: 13, z: 0, seed: 6 });
step(falcon, { hour: 12, weather: 'clear' }, 2);
check(falcon.state === 'circle' && falcon.y > 6, 'falcon circles on a thermal by day');

// Cross-pollination parity pin (same values asserted in the 3D test).
const pop = m.createWildlifePopulation('dark', { anchor: { x: 100, z: -50 }, radius: 26, seed: 7 });
for (let t = 0; t < 600; t++) {
  m.stepWildlifePopulation(pop, { dt: 1 / 30, elapsed: t / 30, hour: 23, weather: 'fog',
    player: { x: 1000, z: 1000 }, shelter: { x: 100, z: -50 }, boundsRadius: 4600, leashRadius: 30 });
}
check(pop[0].state === 'graze' && +pop[0].x.toFixed(3) === 120.743 && +pop[0].z.toFixed(3) === -19.482
  && pop[5].state === 'chase' && +pop[5].x.toFixed(3) === 94.404 && +pop[5].z.toFixed(3) === -50.139,
  'deterministic population parity pin vs 3D game');
check(m.wildlifeSpawnPlan('wind', { seed: 7 }).length === 13
  && m.wildlifeSpawnPlan('wind', { seed: 7, quality: 'performance' }).length === 7
  && m.wildlifeSpawnPlan('wind', { seed: 7, quality: 'sharp' }).length === 19,
  'spawn plan counts by quality tier');

check(m.WILDLIFE_REGIONS.map((r) =>
  m.WILDLIFE_KINDS.map((k) => m.wildlifeModelSpec(k, r).parts.length).join('/')).join(' ')
  === '22/18/14/18 23/19/14/18 23/19/15/19 25/21/14/21 23/19/15/19 22/18/14/18',
  'primitive model spec part counts parity pin');
const spec = m.wildlifeModelSpec('falcon', 'dark');
check(spec.parts.some((p) => p.anim === 'wing-l') && spec.parts.some((p) => p.anim === 'head')
  && m.wildlifeModelSpec('deer', 'earth').parts.some((p) => p.anim === 'leg-3'),
  'model specs carry leg/wing/head anim pivots');

const grazer = m.createWildlifeAgent({ kind: 'deer', region: 'centre', seed: 1 });
grazer.state = 'graze'; grazer.speed = 0;
const perched = m.createWildlifeAgent({ kind: 'falcon', region: 'wind', seed: 1 });
perched.state = 'perch';
check(m.wildlifePose(grazer, { elapsed: 1 }).headPitch > .6
  && m.wildlifePose(perched, { elapsed: 1 }).wingFold > .5,
  'pose: graze head-down, perch wing-fold');
check(Object.values(m.WILDLIFE_CALL_HOOKS).every((h) => h.runtimeEligible === false && h.fallback === 'synth'),
  'personal-media call hooks ineligible -> synth, zero requests');
check(m.wildlifeCodex().length === 24, 'codex entries for all variants');
const builtDeer = m.buildWildlifeModel('deer', 'dark');
const builtFalcon = m.buildWildlifeModel('falcon', 'fire');
check(builtDeer.legs.length === 4 && builtDeer.head && builtDeer.tail
  && builtFalcon.wings.length === 2 && builtDeer.root.name === 'wildlife-dark-deer',
  'builder: real THREE pivots for legs/wings/head/tail');
builtDeer.dispose(); builtFalcon.dispose();
console.log(`wildlife checks: ${n} ok`);

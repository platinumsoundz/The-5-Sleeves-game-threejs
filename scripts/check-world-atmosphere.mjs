#!/usr/bin/env node
// Shared world-atmosphere checks: identical core to the 3D game
// (3d/src/world-atmosphere.js, asserted in 3d/test/world-atmosphere.test.js).
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-atmosphere-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/worldAtmosphere.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0; const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

check(m.DAY_LENGTH_SECONDS === 720 && m.hourAt(0) === 8 && m.hourAt(360) === 20,
  '12-minute shared day clock');
check(m.REGION_ATMOSPHERE.dark.domain === null
  && Object.values(m.REGION_ATMOSPHERE).map(r => r.domain).filter(Boolean).sort().join() === 'earth,fire,water,wind',
  'Dark is a region (domain null); four domains only');
check(!JSON.stringify(m.REGION_ATMOSPHERE).toLowerCase().includes('cipher'),
  'Cipher is not a region/domain in atmosphere design');
check(m.atmosphereAt({ region: 'fire' }).particles.embers.visible
  && m.atmosphereAt({ weather: 'snow' }).particles.snow.visible
  && m.atmosphereAt({ weather: 'petal', region: 'wind' }).particles.leaves.visible
  && m.atmosphereAt({ weather: 'fog', region: 'dark' }).particles.mist.visible
  && m.atmosphereAt({ weather: 'rain' }).particles.rain.visible,
  'all five particle kinds: rain/snow/leaves/embers/mist');
check(m.normalizeWeatherKind('ash-storm') === 'ashfall', 'legacy ash-storm maps to ashfall');
const night = m.atmosphereAt({ hour: 23, weather: 'clear' });
check(night.stars > .8 && night.moon.intensity > night.sun.intensity, 'night stars + moonlight');
check(m.atmosphereAt({ weather: 'rain', quality: 'sharp' }).shadow.mapSize === 2048
  && m.atmosphereAt({ weather: 'rain', quality: 'performance' }).shadow.enabled === false,
  'shadow budget by quality tier');
check(m.atmosphereAt({ weather: 'storm', reducedMotion: true }).lightning.flash === 0
  && m.atmosphereAt({ weather: 'storm', weatherEffects: 'off' }).particles.rain.visible === false,
  'reduced-motion + weather-off guards');
check(Object.values(m.PERSONAL_AMBIENCE_HOOKS).every(h => h.runtimeEligible === false && h.fallback === 'synth'),
  'personal ambience hooks ineligible -> synth, zero requests');

// Disasters
check(m.DISASTER_KINDS.join() === 'hurricane,acid-rain,asteroid-rain,blizzard,lava-rain',
  'five disaster kinds');
check(m.disasterAllowed('lava-rain', 'fire') && !m.disasterAllowed('lava-rain', 'dark'),
  'lava rain Fire-region only');
const state = m.createDisasterState();
const events = [...m.advanceDisaster(state, 0, { trigger: 'hurricane', auto: false })];
let harmExposed = false; let harmSheltered = true;
for (let t = 0; t < 500 && state.phase !== 'none'; t += .25) {
  events.push(...m.advanceDisaster(state, .25, { auto: false }));
  if (state.phase === 'active' && state.intensity > .9) {
    harmExposed = m.disasterSnapshot(state).contaminationPerSecond > 0
      && m.disasterSnapshot(state).push > 0;
    harmSheltered = m.disasterSnapshot(state, { sheltered: true }).push === 0;
  }
}
check(events.map(e => e.type).join() ===
  'disaster-watch,disaster-warning,disaster-active,disaster-clearing,disaster-ended',
  'watch -> warning -> active -> clearing -> ended');
check(harmExposed && harmSheltered, 'hurricane push/contamination only when exposed');
const at = kind => m.atmosphereAt({ hour: 12, region: kind === 'lava-rain' ? 'fire' : 'centre',
  disaster: { kind, phase: 'active', intensity: 1 } });
check(at('acid-rain').particles.rain.color[1] > .9, 'acid rain green particles');
check(at('lava-rain').particles.embers.fallSpeed > 5
  && at('asteroid-rain').particles.embers.fallSpeed > at('lava-rain').particles.embers.fallSpeed,
  'lava/asteroid embers fall fast');
check(at('blizzard').fog.farFactor < .4 && at('hurricane').intensities.wind > .95,
  'blizzard whiteout fog / hurricane wind');
check(m.isSheltered({ x: 1, z: 1 }, { shelters: [{ x: 0, z: 0, radius: 6 }] })
  && !m.isSheltered({ x: 50, z: 50 }, { shelters: [{ x: 0, z: 0, radius: 6 }] }),
  'shelter radius helper');
check(m.scheduledDisasterAt(100, 'centre') === null, 'no disaster ambush in first slot');

// Cross-pollination parity pin (same values asserted in the 3D test).
const plan = m.atmosphereAt({ hour: 18.7, weather: 'storm', region: 'dark',
  elapsedSeconds: 1234, disaster: { kind: 'hurricane', phase: 'active', intensity: .8 } });
check(JSON.stringify({
  phase: plan.phase, daylight: +plan.daylight.toFixed(6),
  fog: +plan.fog.density.toFixed(6), sun: +plan.sun.intensity.toFixed(6),
  rain: plan.particles.rain.count, leaves: plan.particles.leaves.count,
  mist: plan.particles.mist.count, amb: +plan.ambience.disaster.level.toFixed(6),
}) === JSON.stringify({ phase: 'dusk', daylight: 0.6272, fog: 0.022906, sun: 0.75264,
  rain: 585, leaves: 126, mist: 85, amb: 0.68 }), 'parity pin matches 3D game exactly');

// Deterministic particle stepping stays in box.
const field = m.seedParticleField(60, { seed: 9 });
const snow = m.atmosphereAt({ weather: 'snow' }).particles.snow;
for (let i = 0; i < 400; i++) m.stepParticleField(field, snow, .05, i * .05);
let inBox = true;
for (let i = 0; i < field.length; i += 3) {
  if (Math.abs(field[i]) > snow.box || field[i + 1] < 0 || field[i + 1] > snow.top) inBox = false;
}
check(inBox, 'particle field wraps inside its box');

console.log(`\n${n}/${n} world atmosphere checks passed`);

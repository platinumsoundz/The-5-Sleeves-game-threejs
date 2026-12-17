#!/usr/bin/env node
// Round 28: Spirit convergence atmosphere spoke + PBR registry expansion.
// Local only; test-checked, not playtested. No external assets: CC0 slots
// stay fail-closed empty, procedural descriptors are original data only.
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

const dir = mkdtempSync(join(tmpdir(), 'sleeves-round28-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * as atmo from '${root}/src/game/worldAtmosphere.ts';\n`
  + `export * as gfx from '${root}/src/game/graphicsReferencePatterns.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true,
  platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const { atmo, gfx } = await import(pathToFileURL(outfile).href);

// --- Spirit spoke: region detection -> atmosphere selection ---------------
check(atmo.spiritConvergenceAt(0, 0) && atmo.spiritConvergenceAt(12, 0)
  && !atmo.spiritConvergenceAt(12.01, 0) && !atmo.spiritConvergenceAt(0, -75)
  && !atmo.spiritConvergenceAt(Number.NaN, 0),
  'convergence disc r12 at centre only, NaN-safe');
const spirit = atmo.atmosphereAt({ hour: 12, region: 'spirit' });
check(spirit.region === 'spirit' && spirit.regionId === 'region-spirit'
  && spirit.domain === null && spirit.regionLabel === 'Spirit Convergence',
  'spirit region resolves, domain null (never selectable)');
check(Object.values(atmo.REGION_ATMOSPHERE).map((r) => r.domain).filter(Boolean)
  .sort().join() === 'earth,fire,water,wind'
  && atmo.REGION_ATMOSPHERE.dark.domain === null
  && !JSON.stringify(atmo.REGION_ATMOSPHERE).toLowerCase().includes('cipher'),
  'four domains only; Dark region + Cipher unchanged');
check(atmo.regionAtmosphere('region-spirit').spoke === 'spirit'
  && atmo.regionAtmosphere('forged').spoke === 'centre',
  'region-spirit id resolves, forged falls back to centre');

// Distinct behaviour, not a recolour: motes, fog veil, horizon lift.
check(spirit.particles.motes.visible && spirit.particles.motes.count > 0
  && spirit.particles.motes.fallSpeed < 0
  && Math.abs(spirit.particles.motes.fallSpeed)
    < Math.abs(atmo.atmosphereAt({ region: 'fire' }).particles.embers.fallSpeed),
  'motes rise slowly in Spirit convergence');
for (const region of ['centre', 'wind', 'water', 'earth', 'fire', 'dark']) {
  check(!atmo.atmosphereAt({ hour: 12, region }).particles.motes.visible,
    `no motes in ${region}`);
}
const fogSpirit = atmo.atmosphereAt({ hour: 12, weather: 'fog', region: 'spirit' });
const fogDark = atmo.atmosphereAt({ hour: 12, weather: 'fog', region: 'dark' });
check(fogSpirit.fog.density < fogDark.fog.density
  && fogSpirit.fog.density <= 0.045,
  'spirit fog is a thin veil, never Dark-thick');
check(spirit.sky.horizon[2] > atmo.atmosphereAt({ hour: 12, region: 'centre' }).sky.horizon[2],
  'spirit horizon lifts violet at midday');
check(atmo.atmosphereAt({ hour: 12, weather: 'storm', region: 'spirit' })
    .particles.motes.count < spirit.particles.motes.count,
  'rain washes motes out');
check(!atmo.atmosphereAt({ region: 'spirit', weatherEffects: 'off' })
    .particles.motes.visible,
  'weather-off kills motes');
const reduced = atmo.atmosphereAt({ region: 'spirit', reducedMotion: true });
check(reduced.particles.motes.animate === false
  && reduced.particles.motes.sway === 0
  && reduced.particles.motes.count < spirit.particles.motes.count,
  'reduced motion: motes static and shed');
check(atmo.atmosphereAt({ region: 'spirit', quality: 'performance' })
    .particles.motes.count < spirit.particles.motes.count,
  'performance tier sheds motes');
check(spirit.ambience.birds.level > 0 && spirit.ambience.crickets.level >= 0,
  'spirit ambience layers present');
// Blend across the boundary stays bounded (no pop/strobe channel).
const blended = atmo.blendAtmosphere(
  atmo.atmosphereAt({ region: 'wind' }), spirit, 0.016);
check(blended.particles.motes.count >= 0
  && blended.fog.density <= 0.045 && blended.exposure < 1.3,
  'boundary blend bounded');
// Motes stepping wraps in box while rising.
const field = atmo.seedParticleField(80, { seed: 7, box: 20, top: 9 });
for (let i = 0; i < 600; i += 1) atmo.stepParticleField(field, spirit.particles.motes, 0.05, i * 0.05);
let inBox = true;
for (let i = 0; i < field.length; i += 3) {
  if (Math.abs(field[i]) > 20 || field[i + 1] < 0 || field[i + 1] > 9) inBox = false;
}
check(inBox, 'motes field wraps inside its box while rising');

// --- Render-path wiring (source pins) --------------------------------------
const engine = read('src/game/FiveSleevesEngine.ts');
check(engine.includes('spiritConvergenceAt(this.controller.position.x')
  && engine.includes("this.atmosphereRegion = 'spirit'"),
  'engine region detection reports spirit at convergence');
check(engine.indexOf('spiritConvergenceAt') < engine.indexOf('playerDist > 42'),
  'spirit detection runs before spoke/zone mapping (host lock still wins)');
const builder = read('src/game/worldBuilder.ts');
check(builder.includes('motes: 220') && builder.includes('motes: 67'),
  'worldBuilder builds a motes particle field (cap+seed)');
check(engine.includes('for (const kind of PARTICLE_KINDS)'),
  'engine particle render loop is kind-generic (motes render)');
check(gfx.lightingRegionForPlace('spirit') === 'spirit'
  && gfx.lightingRigFor('spirit', 'day').rim.color === 0xe9d5ff,
  'spirit place drives the pale violet-white lighting rig');

// --- PBR registry expansion -------------------------------------------------
const ids = Object.keys(gfx.PBR_PRESETS);
check(ids.length === 25, `25 PBR presets (got ${ids.length})`);
check(ids.every((id) => gfx.validatePbrPreset(gfx.PBR_PRESETS[id]).valid),
  'every preset descriptor validates');
check(ids.every((id) => Object.values(gfx.PBR_PRESETS[id].slots)
  .every((s) => s.state === 'cc0-slot-empty' && s.maxSize <= 1024)),
  'all CC0 slots still fail-closed empty, <=1K');
check(ids.every((id) => gfx.PBR_PROCEDURAL_PATTERNS
  .includes(gfx.PBR_PRESETS[id].procedural.pattern)),
  'every preset carries an allowlisted procedural descriptor');
for (const id of ['world-generic', 'tower-stone', 'tower-crystal',
  'foliage-canopy', 'lit-window', 'safe-ring', 'shore-foam',
  'interior-wall', 'interior-floor', 'interior-trim', 'roof-beam',
  'banner-cloth', 'training-pad-wood', 'spire-metal',
  'spirit-convergence-stone']) {
  check(gfx.resolvePbrPreset(id).valid
    && gfx.resolvePbrPreset(id).preset.id === id, `preset ${id} resolves valid`);
}
// Literal-preservation pins for wired sites.
check(gfx.resolvePbrPreset('world-generic').materialParams.roughness === 0.85
  && gfx.resolvePbrPreset('world-generic').materialParams.metalness === 0.05
  && gfx.resolvePbrPreset('world-generic').materialParams.envMapIntensity === 1,
  'world-generic matches previous mat() defaults exactly');
check(gfx.resolvePbrPreset('tower-stone').materialParams.color === 0x374151
  && gfx.resolvePbrPreset('training-pad-wood').materialParams.color === 0x78350f
  && gfx.resolvePbrPreset('spire-metal').materialParams.metalness === 0.65,
  'wired presets preserve site colour/metalness literals');
// Fail-closed: unknown + invalid descriptors fall back, never render.
const forged = gfx.resolvePbrPreset('forged');
check(!forged.valid && forged.preset.id === 'centre-stone'
  && forged.reasons.length > 0, 'unknown preset fails closed to centre-stone');
const broken = { ...gfx.PBR_PRESETS['tower-stone'], roughness: 7 };
check(!gfx.validatePbrPreset(broken).valid, 'out-of-range roughness invalid');
check(!gfx.validatePbrPreset({ ...gfx.PBR_PRESETS['tower-stone'],
  procedural: { pattern: 'downloaded-photo', scale: 4, contrast: 0.2 } }).valid,
  'non-allowlisted procedural pattern invalid');
check(!gfx.validatePbrPreset({ ...gfx.PBR_PRESETS['tower-stone'],
  slots: { ...gfx.PBR_PRESETS['tower-stone'].slots,
    albedo: { state: 'filled', maxSize: 1024, colorSpace: 'srgb', repeat: 1 } } }).valid,
  'filled texture slot without intake gate invalid');
check(!gfx.validatePbrPreset(null).valid
  && !gfx.validatePbrPreset({ ...gfx.PBR_PRESETS['tower-stone'],
    color: Number.NaN }).valid,
  'null / NaN descriptors invalid');
check(gfx.pbrTextureSlotPlan('spirit-convergence-stone', 'balanced')
  .every((d) => d.state === 'empty'),
  'spirit stone CC0 slots empty by default (zero requests)');
// Wiring pins at creation sites.
const blueprint = read('src/game/blueprintWorld.ts');
for (const id of ['world-generic', 'foliage-canopy', 'tower-stone',
  'tower-crystal', 'lit-window', 'safe-ring', 'shore-foam']) {
  check(blueprint.includes(`resolvePbrPreset('${id}')`),
    `blueprintWorld wires ${id}`);
}
const interiors = read('src/game/interiors.ts');
for (const id of ['interior-wall', 'interior-floor', 'interior-trim',
  'roof-beam', 'banner-cloth']) {
  check(interiors.includes(`resolvePbrPreset('${id}')`),
    `interiors wires ${id}`);
}
for (const id of ['safe-ring', 'training-pad-wood', 'spire-metal']) {
  check(builder.includes(`resolvePbrPreset('${id}')`),
    `worldBuilder wires ${id}`);
}
check(read('public/sw.js').includes("const VERSION = 'v20'"),
  'service worker bumped to v20');

console.log(`\n${n}/${n} round28 spirit+PBR checks passed`);

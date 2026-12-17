// Lighting-rig engine wiring checks: rig selection (region/time/weather),
// accent bounds + mobile shed, rate-capped crossfade (no strobe), canon
// colours, fail-closed CC0 slot plan, and engine source wiring.
// Test-checked only — not playtested.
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
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// Engine source wiring (the rig table must have a render-loop consumer)
const engine = read('src/game/FiveSleevesEngine.ts');
check(engine.includes("from './graphicsReferencePatterns'"),
  'engine imports lighting rig module');
check(engine.includes('advanceLightingRig(plan, dt)'),
  'applyAtmospherePlan advances the lighting rig every frame');
check(engine.includes('this.rimLight.intensity = accent.rimIntensity')
  && engine.includes('this.fillLight.intensity = accent.fillIntensity')
  && engine.includes('this.scene.environmentIntensity = accent.envIntensity'),
  'rim/fill/env lights applied from rig accent');
check(engine.includes('plan.fog.density * accent.fogDensityScale')
  && engine.includes('plan.exposure * accent.exposureScale'),
  'bounded rig fog/exposure scales applied over atmosphere plan');
check(!/new THREE\.DirectionalLight\(0xa855f7/.test(engine),
  'static purple rim literal gone (rig-sourced now)');
check(engine.includes('getLightingAccent()'), 'lighting accent snapshot exposed');

const dir = mkdtempSync(join(tmpdir(), 'sleeves-lighting-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/graphicsReferencePatterns.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true,
  platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);

// Canon colours + 28 rigs (7 regions incl. Spirit fifth tower x 4 times)
const rim = (r) => m.lightingRigFor(r, 'day').rim.color;
check(rim('wind') === 0x4ade80 && rim('water') === 0x38bdf8
  && rim('earth') === 0xd97706 && rim('fire') === 0xf97316,
  'canon rim colours: Wind green/Water blue/Earth amber-brown/Fire red');
check(rim('spirit') === 0xe9d5ff && rim('dark-region') === 0xef4444,
  'Spirit pale violet-white, Dark-region black-red dressing rim');
let rigCount = 0;
for (const region of ['centre', 'wind', 'water', 'earth', 'fire', 'spirit', 'dark-region']) {
  for (const time of ['dawn', 'day', 'dusk', 'night']) {
    const rig = m.lightingRigFor(region, time, 'balanced');
    rigCount += 1;
    if (!(rig.key.intensity > 0 && rig.rim.intensity > 0
      && rig.exposure > 0.7 && rig.exposure < 1.2)) check(false, `rig ${region}/${time}`);
  }
}
check(rigCount === 28, '28 region/time rigs sane (incl. Spirit)');
check(m.lightingRigFor('dark', 'day').region === 'centre',
  'bare "dark" still refused as selectable domain (Kael-only)');

// Place/phase mapping (engine inputs)
check(m.lightingRegionForPlace('dark') === 'dark-region'
  && m.lightingRegionForPlace('region-dark') === 'dark-region'
  && m.lightingRegionForPlace('wind') === 'wind'
  && m.lightingRegionForPlace('spirit') === 'spirit'
  && m.lightingRegionForPlace('forged') === 'centre'
  && m.lightingRegionForPlace(null) === 'centre',
  'place region maps to rig region, unknown falls back to centre');
check(m.lightingTimeForPhase('dusk') === 'dusk'
  && m.lightingTimeForPhase('bogus', 6) === 'dawn'
  && m.lightingTimeForPhase(null, 23) === 'night'
  && m.lightingTimeForPhase(null, Number.NaN) === 'day',
  'phase/hour maps to rig time, NaN safe');

// Accent: weather modulation + bounds + mobile shed + flash cap
const fireDay = m.lightingRigFor('fire', 'day');
const clear = m.lightingAccentFor(fireDay, {});
const storm = m.lightingAccentFor(fireDay, { cloud: 1, rain: 1, fog: 1 });
check(storm.rimIntensity < clear.rimIntensity
  && storm.fillIntensity > clear.fillIntensity
  && storm.envIntensity < clear.envIntensity
  && storm.fogDensityScale > clear.fogDensityScale,
  'storm: rim/env down, fill/fog up');
const shed = m.lightingAccentFor(fireDay, { shedAccentLights: true });
check(shed.fillIntensity === 0 && shed.rimIntensity < clear.rimIntensity,
  'mobile/software budget sheds fill, halves rim');
const flash = m.lightingAccentFor(fireDay, { flash: 1 });
const flashRm = m.lightingAccentFor(fireDay, { flash: 1, reducedMotion: true });
check(flash.rimIntensity - clear.rimIntensity <= 0.12 + 1e-9
  && flash.exposureScale === clear.exposureScale,
  'lightning flash capped +0.12 rim, never exposure strobe');
check(flashRm.rimIntensity === clear.rimIntensity,
  'reduced motion: zero flash contribution');
const ash = m.lightingAccentFor(fireDay, { ash: 1 });
check(ash.rimIntensity > clear.rimIntensity && ash.rimIntensity <= 1.2,
  'ashfall ember boost bounded');
const extreme = m.lightingAccentFor(m.lightingRigFor('dark-region', 'night'),
  { cloud: 9, rain: -3, fog: Number.NaN, flash: 99 });
check(extreme.rimIntensity <= 1.2 && extreme.fillIntensity <= 0.8
  && extreme.fogDensityScale >= 0.7 && extreme.fogDensityScale <= 1.5
  && extreme.exposureScale >= 0.92 && extreme.exposureScale <= 1.06
  && Number.isFinite(extreme.envIntensity),
  'accent channels bounded under extreme/NaN weather');

// Driver: crossfade lands, rate cap prevents strobe, NaN dt safe
const driver = m.createLightingRigDriver(clear);
const target = m.lightingAccentFor(m.lightingRigFor('water', 'night'), {});
let cur = driver.advance(target, 1 / 60);
check(cur.rimIntensity < clear.rimIntensity || cur.region === 'water',
  'driver moves toward target');
for (let i = 0; i < 600; i += 1) cur = driver.advance(target, 1 / 60);
check(near(cur.rimIntensity, target.rimIntensity, 1e-6)
  && near(cur.exposureScale, target.exposureScale, 1e-6)
  && cur.rimColor === target.rimColor,
  'driver settles exactly on target (incl. colour)');
const strobe = m.createLightingRigDriver(clear);
const hi = { ...clear, rimIntensity: 1.2, exposureScale: 1.06 };
const lo = { ...clear, rimIntensity: 0, exposureScale: 0.92 };
let maxRimStep = 0; let maxExpStep = 0; let prev = { ...strobe.current };
for (let i = 0; i < 240; i += 1) {
  const c = strobe.advance(i % 2 ? hi : lo, 1 / 60);
  maxRimStep = Math.max(maxRimStep, Math.abs(c.rimIntensity - prev.rimIntensity));
  maxExpStep = Math.max(maxExpStep, Math.abs(c.exposureScale - prev.exposureScale));
  prev = { ...c };
}
check(maxRimStep <= 0.9 / 60 + 1e-9 && maxExpStep <= 0.08 / 60 + 1e-9,
  'oscillating target cannot strobe (per-second caps hold)');
const nanDriver = m.createLightingRigDriver(clear);
check(nanDriver.advance(target, Number.NaN).rimIntensity === clear.rimIntensity
  && nanDriver.advance(target, -5).rimIntensity === clear.rimIntensity,
  'NaN/negative dt is a no-op');
check(driver.current === cur, 'driver reuses one snapshot (no per-frame alloc)');

// CC0 slots: fail-closed, provenance + budget gated, nothing invented
const emptyPlan = m.pbrTextureSlotPlan('terrain-grass', 'balanced');
check(emptyPlan.length === 4 && emptyPlan.every((d) => d.state === 'empty'),
  'all CC0 slots empty by default (fallback renders)');
const noProv = m.pbrTextureSlotPlan('terrain-grass', 'balanced',
  { albedo: { sourceId: 'poly-haven', licence: 'CC0-1.0', size: 1024 } });
check(noProv[0].state === 'empty' && noProv[0].reasons.join().includes('provenance'),
  'CC0 fill without provenance refused, slot stays empty');
const gpl = m.pbrTextureSlotPlan('terrain-grass', 'balanced',
  { albedo: { sourceId: 'poly-haven', licence: 'GPL-3.0', size: 512, provenanceRecorded: true } });
check(gpl[0].state === 'empty', 'GPL fill refused');
const oversize = m.pbrTextureSlotPlan('terrain-grass', 'performance',
  { albedo: { sourceId: 'ambientcg', licence: 'CC0-1.0', size: 1024, provenanceRecorded: true } });
check(oversize[0].state === 'empty' && oversize[0].maxSize === 512,
  'oversize fill refused on phone tier budget');
const aoShed = m.pbrTextureSlotPlan('terrain-grass', 'performance',
  { ao: { sourceId: 'ambientcg', licence: 'CC0-1.0', size: 512, provenanceRecorded: true } });
check(aoShed[3].state === 'empty', 'AO slot shed on performance tier');
const accepted = m.pbrTextureSlotPlan('terrain-grass', 'balanced',
  { albedo: { sourceId: 'poly-haven', licence: 'CC0-1.0', size: 1024, provenanceRecorded: true } });
check(accepted[0].state === 'accepted' && accepted[0].colorSpace === 'srgb'
  && accepted.slice(1).every((d) => d.state === 'empty'),
  'provenance-recorded CC0 fill within budget accepted (decision only)');

console.log(`\n${n} lighting-rig-wiring checks passed`);

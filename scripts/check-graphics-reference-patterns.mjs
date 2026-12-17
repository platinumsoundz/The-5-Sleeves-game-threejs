// Graphics reference-pattern checks: PBR registry + CC0 slots, lighting
// rigs, post-chain mobile budget, animation blend helper, intake gate.
// Original code only; no reference code/assets, no downloaded binaries.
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
const near = (a, b) => Math.abs(a - b) < 1e-9;

const src = read('src/game/graphicsReferencePatterns.ts');
check(!/https?:\/\//.test(src), 'no external URLs/assets in pattern module');
check(src.includes('Dark is Kael-only'), 'canon: Dark Kael-only stated');
check(!/from 'three'/.test(src), 'pattern module is pure (no THREE/DOM)');
const notices = read('THIRD_PARTY_NOTICES.md');
for (const name of ['Babylon.js', 'Godot', 'O3DE', 'Unsung Vale', 'Meridian',
  'Bunker', 'Siege', 'Kenney', 'KayKit', 'Poly Haven', 'ambientCG', 'Quaternius']) {
  check(notices.includes(name), `notices record ${name}`);
}
check(read('src/game/graphicsPost.ts').includes('postChainPlan'),
  'post pipeline sheds bloom via the budget plan');
check(read('src/game/worldBuilder.ts').includes("resolvePbrPreset('terrain-grass')"),
  'terrain material resolves through PBR registry');

const dir = mkdtempSync(join(tmpdir(), 'sleeves-gfx-ref-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/graphicsReferencePatterns.ts';\n`
  + `export * as post from '${root}/src/game/graphicsPost.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true,
  platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);

// References + intake gate
check(m.GRAPHICS_REFERENCES.length === 12, '12 references recorded');
check(m.GRAPHICS_REFERENCES.every((r) => r.pattern && r.boundary),
  'every reference has pattern + boundary');
check(m.evaluateReferenceAsset({ sourceId: 'godot', licence: 'MIT',
  kind: 'code-pattern' }).allowed, 'MIT pattern allowed');
check(!m.evaluateReferenceAsset({ sourceId: 'godot', licence: 'MIT',
  kind: 'model', addsBinary: true, provenanceRecorded: true }).allowed,
  'non-CC0 binary refused');
check(!m.evaluateReferenceAsset({ sourceId: 'quaternius', licence: 'CC0-1.0',
  kind: 'animation', addsBinary: true, rawAnimationLibrary: true,
  provenanceRecorded: true }).allowed, 'raw QAL refused unconditionally');
check(m.evaluateReferenceAsset({ sourceId: 'quaternius', licence: 'CC0-1.0',
  kind: 'animation', addsBinary: true, bakedIntoModel: true,
  provenanceRecorded: true }).allowed, 'baked Quaternius clip allowed with provenance');
check(!m.evaluateReferenceAsset({ sourceId: 'poly-haven', licence: 'CC0-1.0',
  kind: 'texture', addsBinary: true }).allowed,
  'CC0 binary without provenance refused');
check(!m.evaluateReferenceAsset({ sourceId: 'nope', licence: 'GPL-3.0',
  kind: 'code-pattern' }).allowed, 'unknown/GPL source refused');

// PBR registry
const ids = Object.keys(m.PBR_PRESETS);
check(ids.length === 25, '25 PBR presets (round 28 expansion)');
check(ids.every((id) => {
  const p = m.PBR_PRESETS[id];
  return p.roughness >= 0 && p.roughness <= 1 && p.metalness >= 0
    && p.metalness <= 1 && Object.values(p.slots).every((s) =>
      s.state === 'cc0-slot-empty' && s.maxSize <= 1024);
}), 'presets in PBR range, CC0 slots empty and <=1K');
check(m.PBR_PRESETS['terrain-grass'].slots.albedo.colorSpace === 'srgb'
  && m.PBR_PRESETS['terrain-grass'].slots.normal.colorSpace === 'linear',
  'albedo sRGB, data slots linear');
const phone = m.resolvePbrPreset('water-rock', 'performance');
const pc = m.resolvePbrPreset('water-rock', 'cinematic');
check(phone.slotBudget.ao.enabled === false && pc.slotBudget.ao.enabled === true
  && phone.slotBudget.albedo.maxSize === 512
  && pc.slotBudget.albedo.anisotropy === 16,
  'slot budget sheds AO/size on phone tier');
check(m.resolvePbrPreset('forged').preset.id === 'centre-stone',
  'unknown preset falls back safely');
check(m.resolvePbrPreset('road-asphalt').materialParams.roughness === 0.93,
  'road preset preserves existing material values');

// Lighting rigs
for (const region of ['centre', 'wind', 'water', 'earth', 'fire', 'spirit', 'dark-region']) {
  for (const time of ['dawn', 'day', 'dusk', 'night']) {
    const rig = m.lightingRigFor(region, time, 'balanced');
    if (!(rig.key.intensity > 0 && rig.exposure > 0.7 && rig.exposure < 1.2)) {
      check(false, `rig ${region}/${time} sane`);
    }
  }
}
check(true, '28 region/time rigs sane (incl. Spirit)');
check(m.lightingRigFor('fire', 'day').rim.color === 0xf97316
  && m.lightingRigFor('water', 'day').rim.color === 0x38bdf8,
  'domain rim tints distinct');
check(m.lightingRigFor('centre', 'night').key.intensity
  < m.lightingRigFor('centre', 'day').key.intensity, 'night key dimmer than day');
check(m.lightingRigFor('centre', 'day', 'performance').shadow.enabled === false
  && m.lightingRigFor('centre', 'day', 'sharp').shadow.mapSize === 2048,
  'shadow budget follows tier');
check(m.lightingRigFor('dark', 'day').region === 'centre',
  'bare "dark" is not a lighting domain (Dark is Kael-only)');
const blended = m.blendLightingRigs(
  m.lightingRigFor('wind', 'day', 'sharp'),
  m.lightingRigFor('fire', 'dusk', 'performance'), 0.5);
check(blended.shadow.mapSize === 512
  && near(blended.exposure,
    (m.lightingRigFor('wind', 'day').exposure
      + m.lightingRigFor('fire', 'dusk').exposure) / 2),
  'rig blend lerps exposure, takes cheaper shadow target');

// Post chain budget
const perfPlan = m.postChainPlan('performance', { width: 844, height: 390 });
check(perfPlan.passes.every((p) => p.id === 'render' || !p.enabled)
  && perfPlan.estimatedTargetPixels === 0, 'performance tier direct render');
const mobileSharp = m.postChainPlan('sharp',
  { width: 844, height: 390, pixelRatio: 2, mobile: true });
check(mobileSharp.samples === 0 && mobileSharp.bloomEnabled,
  'mobile never pays MSAA targets');
check(m.postChainPlan('balanced', { governorScale: 0.8 }).bloomEnabled === false
  && m.postChainPlan('cinematic', { governorScale: 0.8 }).bloomEnabled === true,
  'governor bloom floors per tier');
check(m.postChainPlan('balanced', { reducedMotion: true }).grainEnabled === false
  && m.postChainPlan('balanced', {}).grainEnabled === true,
  'grain off for reduced motion');
check(m.postChainPlan('cinematic', { softwareGl: true }).bloomEnabled === false,
  'software GL gets no post chain');
check(m.postChainPlan('balanced', {}).shedOrder.join()
  === 'grain,bloom,render-scale,shadow-map,detail-distance', 'fixed shed order');
check(m.post.bloomEnabledFor('balanced', 0.9) === true
  && m.post.bloomEnabledFor('balanced', 0.8) === false
  && m.post.bloomEnabledFor('performance', 1) === false,
  'existing bloomEnabledFor behaviour preserved via plan');

// Animation blend
const sum = (w) => Object.values(w).reduce((a, b) => a + b, 0);
check(near(sum(m.locomotionWeights(0)), 1)
  && m.locomotionWeights(0).idle === 1, 'locomotion idle at rest');
check(m.locomotionWeights(3).walk > 0.9, 'walk dominates mid speed');
check(m.locomotionWeights(8).run > 0.99, 'run dominates fast speed');
check(near(sum(m.locomotionWeights(Number.NaN)), 1), 'NaN speed safe');
const blend = m.createAnimationBlend('idle');
blend.request('run', 0.2);
let w = blend.advance(0.1);
check(near(sum(w), 1) && w.run > 0 && w.run < 1 && w.idle > 0,
  'mid-fade weights split and sum to 1');
w = blend.advance(0.2);
check(w.run === 1 && blend.dominant === 'run', 'fade completes on target');
blend.request('hurt', 0.1);
check(blend.request('walk', 0.1) === 'hurt',
  'locomotion cannot cancel hurt interrupt');
w = blend.advance(0.1);
check(w.hurt === 1, 'hurt interrupt lands');
check(near(m.blendPoseValue(m.locomotionWeights(8), { idle: 0, walk: 0.4, run: 0.75 }), 0.75),
  'pose value blends by weight');

console.log(`\n${n} graphics-reference-pattern checks passed`);

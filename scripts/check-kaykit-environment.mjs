// KayKit CC0 environment density: pinned packs, tier budgets (potato/
// software skip downloads), seeded scatter, instanced build wiring.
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

const dir = mkdtempSync(join(tmpdir(), 'sleeves-kaykit-env-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/kaykitEnvironment.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true,
  platform: 'node', format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);

// Pinned packs: exact commits, CC0 set from the asset manifest.
const expectedCommits = {
  medieval: '84fa4e91af6a88989be7c99e0891cede11f2ca38',
  city: '63976910ca04d16f0fc531b9c614244be8128713',
  furniture: '96d5930a8dbdb363409bbc2d3341718b00e17c9c',
  halloween: '6dc69bf6b2fa766a985754f35ec6a0324090e6c6',
  prototype: 'bb159596f4f5106b663741d002c8eb45c80c0f41',
  dungeon: 'b0ca9bd96a8072ab36a3a5464f00ed1e06a16d07',
};
check(m.KAYKIT_ENV_PACKS.length === 6, 'six environment packs');
for (const pack of m.KAYKIT_ENV_PACKS) {
  check(pack.commit === expectedCommits[pack.id], `pinned commit ${pack.id}`);
}
check(m.KAYKIT_ENV_MODELS.length >= 50, 'model catalogue populated');
for (const model of m.KAYKIT_ENV_MODELS) {
  const urls = m.kaykitEnvModelUrls(model.id);
  if (model.source === 'polyhaven') {
    check(urls.length === 1
      && urls[0] === `https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/${model.file}/${model.file}_1k.gltf`
      && model.fallbackId && m.kaykitEnvModel(model.fallbackId)
      && model.approxBytes > 0,
    `polyhaven CC0 URL + fallback ${model.id}`);
  } else {
    check(urls.length === 2
      && urls[0].startsWith('https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/')
      && urls[1].startsWith('https://raw.githubusercontent.com/KayKit-Game-Assets/')
      && urls[0].includes('@') && urls[0].endsWith(model.file),
    `pinned URLs ${model.id}`);
  }
  check(model.height > 0 && model.rank >= 0 && model.rank <= 3,
    `sane height/rank ${model.id}`);
}
check(m.kaykitEnvModelUrls('nope').length === 0, 'unknown model has no URL');
// No character/skeleton bodies in the environment catalogue.
check(!m.KAYKIT_ENV_MODELS.some((model) => /skeleton|knight|rogue|mage|barbarian/i.test(model.file)),
  'environment only, no character bodies');

// Tier gate: potato/performance/software/save-data/2G skip downloads.
check(m.envTierForHints({ qualityTier: 'potato' }) === 'off', 'potato skips downloads');
check(m.envTierForHints({ qualityTier: 'performance' }) === 'off', 'performance skips downloads');
check(m.envTierForHints({ softwareGl: true, qualityTier: 'cinematic' }) === 'off', 'software GL skips downloads');
check(m.envTierForHints({ saveData: true }) === 'off', 'save-data skips downloads');
check(m.envTierForHints({ effectiveType: '2g' }) === 'off', '2G skips downloads');
check(m.envTierForHints({ qualityTier: 'balanced' }) === 'medium', 'balanced -> medium');
check(m.envTierForHints({ qualityTier: 'sharp' }) === 'high', 'sharp -> high');
check(m.envTierForHints({ qualityTier: 'cinematic' }) === 'ultra', 'cinematic -> ultra');
check(m.ENV_BUDGETS.off.density === 0, 'off budget is zero');
check(m.ENV_BUDGETS.low.density < m.ENV_BUDGETS.medium.density
  && m.ENV_BUDGETS.medium.density < m.ENV_BUDGETS.high.density
  && m.ENV_BUDGETS.high.density < m.ENV_BUDGETS.ultra.density,
'density scales with tier');

// Seeded scatter: deterministic, respects avoids/lanes/spacing.
const zones = [{
  cx: 0, cz: 0, rMin: 8, rMax: 30, count: 60,
  modelIds: ['tree-a', 'bush', 'rock-a', 'nope'],
  avoid: [{ x: 12, z: 0, r: 5 }],
  lane: { angleRad: 0, halfWidth: 4 },
  minSpacing: 2.5,
}];
const a = m.planEnvScatter(42, zones);
const b = m.planEnvScatter(42, zones);
check(JSON.stringify(a) === JSON.stringify(b), 'scatter is deterministic');
check(a.length > 30, 'scatter fills the zone');
check(a.every((p) => Math.hypot(p.x, p.z) >= 7.9 && Math.hypot(p.x, p.z) <= 30.1),
  'scatter stays in annulus');
check(a.every((p) => Math.hypot(p.x - 12, p.z) >= 5), 'avoid circle respected');
check(a.every((p) => Math.abs(p.z) >= 4), 'road lane kept clear');
check(a.every((p) => p.modelId !== 'nope'), 'unknown models dropped');
for (let i = 0; i < a.length; i += 1) {
  for (let j = i + 1; j < a.length; j += 1) {
    if (Math.hypot(a[i].x - a[j].x, a[i].z - a[j].z) < 2.49) {
      check(false, 'min spacing respected');
    }
  }
}
check(true, 'min spacing respected');

// Ring: gaps at lane angles.
const ring = m.planEnvRing({
  modelId: 'fence-wood', cx: 0, cz: 0, radius: 43.5, count: 64,
  gaps: [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2], gapHalfWidth: 0.11,
});
check(ring.length > 50 && ring.length < 64, 'ring skips lane gaps');
check(ring.every((p) => Math.abs(Math.hypot(p.x, p.z) - 43.5) < 0.02),
  'ring radius exact');

// Tier filtering thins one shared layout.
const off = m.placementsForTier(a, 'off');
const low = m.placementsForTier(a, 'low');
const ultra = m.placementsForTier(a, 'ultra');
check(off.length === 0, 'off tier instances nothing');
check(low.length < ultra.length && ultra.length === a.length,
  'tier thinning is monotonic over one layout');
const rank2 = [{ modelId: 'trees-a-large', x: 0, z: 0, yaw: 0, scale: 1, rank: 0 }];
check(m.placementsForTier(rank2, 'low').length === 0
  && m.placementsForTier(rank2, 'high').length === 1,
'model variety gated by tier rank');

// Wiring: yard + engine + service worker + credits.
const yard = read('src/components/TraverseYard.tsx');
check(yard.includes('buildKaykitEnvironment') && yard.includes('envTierForHints'),
  'Traverse Yard builds environment density');
const engine = read('src/game/FiveSleevesEngine.ts');
check(engine.includes('buildKaykitEnvironmentDensity')
  && engine.includes('blueprint.settlements'),
'engine dresses blueprint settlements');
const sw = read('public/sw.js');
for (const pack of m.KAYKIT_ENV_PACKS) {
  check(sw.includes(pack.commit), `service worker caches pinned ${pack.id}`);
}
const notices = read('THIRD_PARTY_NOTICES.md');
check(/Kay Lousberg/.test(notices) && /CC0/.test(notices)
  && notices.includes('84fa4e91af6a88989be7c99e0891cede11f2ca38'),
'credits name Kay Lousberg CC0 + pinned commits');

// Realistic Poly Haven layer: catalogue, tier fallback, URL rewrites, HDRI.
const ph = m.KAYKIT_ENV_MODELS.filter((x) => x.source === 'polyhaven');
check(ph.length === 49, '49 realistic polyhaven models (props/weapons/tools/world)');
check(m.REALISTIC_CATALOGUES[0].models === 522
  && m.REALISTIC_CATALOGUES[1].assets === 2502,
'big CC0 catalogues recorded (polyhaven + ambientcg)');
check(m.effectiveEnvModelId('ph-barrel', 'low') === 'barrel'
  && m.effectiveEnvModelId('ph-barrel', 'medium') === 'ph-barrel'
  && m.effectiveEnvModelId('ph-bench', 'medium') === 'bench-city'
  && m.effectiveEnvModelId('ph-bench', 'high') === 'ph-bench',
'realistic models replace at rank, kaykit fallback below');
check(m.polyhavenAssetUrlRewrite(
  'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/barrel_03/textures/barrel_03_diff_1k.jpg',
) === 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/barrel_03/barrel_03_diff_1k.jpg',
'polyhaven texture path rewritten');
check(m.polyhavenAssetUrlRewrite(
  'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/barrel_03/barrel_03.bin',
) === 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/4k/barrel_03/barrel_03.bin',
'polyhaven bin path rewritten to binRes folder');
check(m.REALISTIC_HDRI.url.includes('dl.polyhaven.org')
  && m.REALISTIC_HDRI.licence === 'CC0-1.0',
'realistic HDRI is polyhaven CC0');
check(read('THIRD_PARTY_NOTICES.md').includes('Poly Haven realistic'),
'credits name polyhaven realistic models');

check(m.KAYKIT_ENV_MODELS.filter((x) => x.kind === 'weapon').length === 5
  && m.KAYKIT_ENV_MODELS.filter((x) => x.kind === 'tool').length >= 10,
'photorealistic weapons + tools catalogued');
check(!m.KAYKIT_ENV_MODELS.some((x) => /rifle|pistol|grenade/.test(x.file)),
'no firearms in realistic catalogue (canon)');
check(m.effectiveEnvModelId('ph-dagger', 'high') === 'target-stand'
  && m.effectiveEnvModelId('ph-dagger', 'ultra') === 'ph-dagger',
'weapons ultra-only, fallback below');
check(m.REALISTIC_TEXTURE_SETS.length === 10
  && m.realisticTextureUrls('grass_ground').diffuse.endsWith('grass_ground_diff_1k.jpg'),
'ten scanned PBR texture sets');
check(typeof m.loadRealisticProp === 'function'
  && typeof m.applyRealisticTextureSet === 'function',
'on-demand prop loader + texture applier exported');

console.log(`\n${n}/${n} kaykit-environment checks passed`);

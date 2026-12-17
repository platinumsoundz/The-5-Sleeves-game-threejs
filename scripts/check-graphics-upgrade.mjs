// Graphics upgrade checks: quality profiles, governor bloom shedding,
// post pipeline wiring, procedural textures, sky clouds, vegetation.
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

// Pure profile logic, evaluated from source constants.
const post = read('src/game/graphicsPost.ts');
for (const tier of ['performance', 'balanced', 'sharp', 'cinematic']) {
  check(post.includes(`${tier}: Object.freeze({`), `${tier} graphics profile exists`);
}
check(post.includes('POST_TIERS')
  && read('src/game/visualOverhaul.ts').includes('post: false'),
  'performance tier is direct-render, no post cost on phones');
check(post.includes('UnrealBloomPass') && post.includes('OutputPass')
  && post.includes('HalfFloatType'), 'bloom + output pass on half-float target');
check(post.includes('builtSamples') && post.includes('ensureComposer')
  && post.includes('disposeComposer'),
  'quality switch rebuilds MSAA target; Performance holds no post targets');
check(post.includes('bloomEnabledFor') && post.includes('postChainPlan(quality, { governorScale })'),
  'governor sheds bloom before crushing resolution (via post budget plan)');
check(post.includes('uVignette') && post.includes('uGrain')
  && post.includes('reducedMotion ? 0'), 'grade vignette/grain, grain off for reduced motion');

const perf = read('src/game/performanceProfiles.ts');
check(perf.includes("'cinematic'") && perf.includes('maxPixels: 5_200_000'),
  'cinematic quality tier with pixel budget');
const panel = read('src/components/PresentationPanel.tsx');
check(panel.includes('Cinematic (PC)'), 'cinematic selectable in settings');

const engine = read('src/game/FiveSleevesEngine.ts');
check(engine.includes('GraphicsPostPipeline') && engine.includes('renderFrame(elapsed)'),
  'engine renders through post pipeline');
check(engine.includes('environmentIntensity = accent.envIntensity')
  && engine.includes('lightingDriver.current.envIntensity'),
  'IBL rig-driven (centre/day 0.5) so sun/sky read');
check(engine.includes('u.cloudiness.value = plan.intensities.cloud'),
  'sky cloudiness driven by atmosphere plan');
check(engine.includes('postPipeline?.dispose()'), 'pipeline disposed with engine');
check(engine.includes('setGovernorScale(this.frameGovernor.scale)'),
  'governor scale reaches bloom shedding');

const textures = read('src/game/proceduralTextures.ts');
for (const fn of ['createGroundDetailTextures', 'createAsphaltTexture',
  'createWallTexture', 'createRoofTexture']) {
  check(textures.includes(`export function ${fn}`), `${fn} procedural texture`);
}
check(!/https?:\/\//.test(textures), 'textures are original/local, no external assets');

const world = read('src/game/worldBuilder.ts');
check(world.includes('cloudiness') && world.includes('Procedural cloud deck'),
  'sky shader cloud deck');
check(world.includes('bumpMap: groundTextures.bumpMap'), 'terrain bump detail');
const blueprint = read('src/game/blueprintWorld.ts');
check(blueprint.includes('sharedAsphaltTexture()'), 'blueprint roads asphalt-textured');
check(blueprint.includes('sharedWallTexture()') && blueprint.includes('sharedRoofTexture()'),
  'building walls/roofs textured');
check(blueprint.includes('forest-canopies-top'), 'layered tree canopies');

// detailDistance is consumed by the render/LOD path, not just declared:
// graphics profile radius -> engine updateBlueprint -> blueprint culling.
check(engine.includes('detailDistance: graphicsProfile(')
  && blueprint.includes('cullDistancesForDetailDistance(env.detailDistance)'),
  'detailDistance wired engine -> blueprint culling');
{
  const dir = mkdtempSync(join(tmpdir(), 'sleeves-gfx-'));
  writeFileSync(join(dir, 'entry.ts'), [
    `export * from '${root}/src/game/blueprintWorld.ts';`,
    `export * as gfx from '${root}/src/game/graphicsPost.ts';`,
  ].join('\n'));
  const outfile = join(dir, 'bundle.mjs');
  await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
  const m = await import(pathToFileURL(outfile).href);
  const tiers = ['performance', 'balanced', 'sharp', 'cinematic']
    .map((t) => m.gfx.graphicsProfile(t).detailDistance);
  check(tiers.join() === '72,96,124,156', 'detailDistance tiers 72/96/124/156');
  const cull = tiers.map((d) => m.cullDistancesForDetailDistance(d));
  check(cull.every((c, i) => c.detail === tiers[i] && c.scatter < c.detail)
    && cull[0].detail < cull[1].detail && cull[1].detail < cull[2].detail
    && cull[2].detail < cull[3].detail,
    'cull limits follow detailDistance, scatter sheds before detail');
  check(Math.abs(cull[1].scatter - 96 * 55 / 85) < 1e-9, 'scatter keeps WORLD_POLISH 55/85 ratio');
  check(m.cullDistancesForDetailDistance(undefined) === null
    && m.cullDistancesForDetailDistance(Number.NaN) === null
    && m.cullDistancesForDetailDistance(99999).detail === 220
    && m.cullDistancesForDetailDistance(1).detail === 36,
    'invalid detailDistance falls back; forged values clamped');
}

console.log(`\n${n} graphics-upgrade checks passed`);

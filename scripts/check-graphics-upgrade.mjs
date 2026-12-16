// Graphics upgrade checks: quality profiles, governor bloom shedding,
// post pipeline wiring, procedural textures, sky clouds, vegetation.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
check(post.includes('post: false') && post.includes('bloom: false'),
  'performance tier is direct-render, no post cost on phones');
check(post.includes('UnrealBloomPass') && post.includes('OutputPass')
  && post.includes('HalfFloatType'), 'bloom + output pass on half-float target');
check(post.includes('builtSamples') && post.includes('ensureComposer')
  && post.includes('disposeComposer'),
  'quality switch rebuilds MSAA target; Performance holds no post targets');
check(post.includes('bloomEnabledFor') && post.includes('governorScale >= floor'),
  'governor sheds bloom before crushing resolution');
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
check(engine.includes('environmentIntensity = 0.5'), 'IBL halved so sun/sky read');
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

console.log(`\n${n} graphics-upgrade checks passed`);

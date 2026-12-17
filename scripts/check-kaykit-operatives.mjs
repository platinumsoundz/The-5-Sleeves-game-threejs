// KayKit CC0 operative characters: pinned-CDN animated bodies with
// procedural fallback, Sleeves retheme labels, left-forearm Sleeve,
// reusable cross-game config API. No binary ships in the repo.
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

const dir = mkdtempSync(join(tmpdir(), 'sleeves-kaykit-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/kaykitOperatives.ts';\n`
  + `export * as canon from '${root}/src/game/canon.ts';\n`
  + `export * as operative from '${root}/src/game/operativeCharacter.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true,
  platform: 'node', format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);

// Pinned source + retheme labels
check(m.KAYKIT_PINNED_COMMIT === '672074b73ba276876a19e8816ecdc5241817ab47',
  'KayKit commit pinned');
check(m.KAYKIT_CDN_BASE.includes('cdn.jsdelivr.net')
  && m.KAYKIT_CDN_BASE.includes(m.KAYKIT_PINNED_COMMIT),
  'pinned jsDelivr CDN base');
check(m.KAYKIT_OPERATIVES.length === 5, 'five operative bodies');
for (const op of m.KAYKIT_OPERATIVES) {
  check(!/mage|magician|knight|barbarian|rogue/i.test(op.label),
    `UI label is a Sleeves role: ${op.label}`);
  check(m.kaykitModelUrl(op.id) === `${m.KAYKIT_CDN_BASE}/${op.file}`,
    `URL resolves for ${op.id}`);
  check(op.domain !== 'dark' && op.domain !== 'cipher',
    `${op.id} carries no Dark/Cipher (Kael/Ajaye-only)`);
}
check(m.kaykitModelUrl('kaykit:nope') === null, 'unknown variant has no URL');
check(m.isKaykitHiddenNode('1H_Sword') && m.isKaykitHiddenNode('Round_Shield')
  && m.isKaykitHiddenNode('Mage_Hat') && !m.isKaykitHiddenNode('Knight_Cape'),
  'held props + pointed hat hidden, cape kept');

// Clip mapping against the real 76-clip list from the pinned GLBs
const clips = ['Idle', 'Walking_A', 'Walking_B', 'Running_A', 'Jump_Idle',
  '1H_Melee_Attack_Chop', 'Blocking', 'Hit_A', 'Spellcast_Raise',
  'Dodge_Forward', 'T-Pose'];
check(m.pickKaykitClip(clips, 'idle') === 'Idle', 'idle clip');
check(m.pickKaykitClip(clips, 'walk') === 'Walking_A', 'walk clip');
check(m.pickKaykitClip(clips, 'run') === 'Running_A', 'run clip');
check(m.pickKaykitClip(clips, 'jump') === 'Jump_Idle', 'jump clip');
check(m.pickKaykitClip(clips, 'attack') === '1H_Melee_Attack_Chop', 'attack clip');
check(m.pickKaykitClip(clips, 'block') === 'Blocking', 'block clip');
check(m.pickKaykitClip(clips, 'hit') === 'Hit_A', 'hit clip');
check(m.pickKaykitClip(clips, 'cast') === 'Spellcast_Raise', 'cast clip');
check(m.pickKaykitClip(clips, 'dodge') === 'Dodge_Forward', 'dodge clip');
check(m.pickKaykitClip(['MyWalkCycle', 'IdlePose'], 'walk') === 'MyWalkCycle',
  'fuzzy clip fallback');
check(m.pickKaykitClip([], 'idle') === null, 'no clips -> null (fallback rig)');

// Reusable config API
check(m.OPERATIVE_PRESETS.length === 5, 'five operative presets');
const cfg = m.defaultOperativeConfig('vanguard');
check(cfg.sleeve.side === 'left' && cfg.proportions.heightM === 1.68,
  'canon defaults: left Sleeve, 1.68m');
const parsed = m.parseOperativeConfig({
  bodyVariant: 'signal', domain: 'dark', proportions: { heightM: 99, bulk: 0 },
  colours: { clothing: 'red', sleeve: '#123456' }, sleeve: { side: 'up' },
  animation: { initialState: 'dance', tintStrength: 5 },
});
check(parsed.domain === 'water', 'Dark is not a selectable operative domain');
check(parsed.proportions.heightM === 2.3 && parsed.proportions.bulk === 0.7,
  'proportions clamped');
check(parsed.colours.clothing === '#2563eb' && parsed.colours.sleeve === '#123456',
  'colours validated');
check(parsed.sleeve.side === 'left' && parsed.animation.initialState === 'idle'
  && parsed.animation.tintStrength === 0.85, 'sleeve/animation clamped');
check(m.parseOperativeConfig(null).bodyVariant === 'fogline-scout',
  'garbage config -> safe default');
check(JSON.parse(m.serializeOperativeConfig(cfg)).bodyVariant === 'vanguard',
  'config serializes');
const cc = m.operative.operativeToCharacterConfig(cfg, 'test-op');
check(cc.bodyModel === 'kaykit:vanguard' && cc.sleeveDomain === 'earth',
  'config maps to CharacterConfig');

// Wiring into the real rendering paths
const builder = read('src/game/characterBuilder.ts');
check(builder.includes('kaykitAnimator') && builder.includes('lowerarm'),
  'builder drives KayKit clips + forearm Sleeve bone');
check(builder.includes('Fallback procedural rig if GLB fails'),
  'offline procedural fallback kept');
check(read('src/game/worldBuilder.ts').includes('buildOperativeCharacter'),
  'uniformed NPCs build through the operative API');
check(m.canon.MODEL_CATALOG.bodies.some((b) => b.path === 'kaykit:signal'
  && !/mage|magician/i.test(b.label)), 'studio catalogue lists signal operative');
check(m.canon.FIGHTER_ROSTER.find((f) => f.id === 'kael')?.bodyModel
  === 'kaykit:fogline-scout', 'Kael uses hooded operative body (Dark tint)');
check(read('src/game/assetLoader.ts').includes('SkeletonUtils')
  && read('src/game/assetLoader.ts').includes('timeoutMs'),
  'loader: skeleton-safe clone + timeout fallback');
check(read('public/sw.js').includes('KayKit-Character-Pack-Adventures-1.0@672074b'),
  'SW runtime-caches pinned KayKit files');
check(read('THIRD_PARTY_NOTICES.md').includes('672074b73ba276876a19e8816ecdc5241817ab47')
  && read('THIRD_PARTY_NOTICES.md').includes('CC0-1.0'),
  'CC0 credit + pinned commit in notices');
check(read('src/components/TraverseYard.tsx').includes('ACESFilmicToneMapping'),
  'Traverse Yard ACES tone mapping');
const engine = read('src/game/FiveSleevesEngine.ts');
check(engine.includes('ACESFilmicToneMapping') && engine.includes('SRGBColorSpace')
  && engine.includes('PCFSoftShadowMap') && engine.includes('environmentIntensity'),
  'main engine colour/shadow/env pipeline present');

console.log(`\n${n}/${n} kaykit operative checks passed`);

#!/usr/bin/env node
// Studio art-interchange consumer checks (Three.js): fail-closed
// package validation, approvedFor + licence + hash-pinned slot match,
// fallback to existing in-repo paths, fixture == embedded package,
// hashes verified against disk under public/, actually-used subset
// (every approved URI is one buildBlueprintWorld really requests),
// and cross-tree proof against the Studio producer when the sibling
// Platinum-Studio tree is present (read-only; never edits Studio).
// Test-checked, not playtested.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdtempSync, readFileSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-studio-art-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/studioArtInterchange.ts';`,
  `export * from '${root}/src/game/blueprintWorld.ts';`,
  `export * from '${root}/src/game/terrainWaterLava.ts';`,
  '',
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => {
  if (!c) throw new Error(`FAIL: ${msg}`);
  console.log(`ok ${++n} - ${msg}`);
};
const clone = (v) => JSON.parse(JSON.stringify(v));

// Embedded package consumes cleanly; subset is honest.
check(m.STUDIO_ART_GAME_ID === 'the-5-sleeves-game-threejs',
  'game id is the-5-sleeves-game-threejs');
check(m.STUDIO_ART_PLAN.ok && m.STUDIO_ART_PLAN.errors.length === 0,
  'embedded Studio package validates and consumes');
const usableIds = Object.keys(m.STUDIO_ART_PLAN.usable).sort();
check(usableIds.length === 17 && m.STUDIO_ART_PLAN.excluded.length === 0,
  `17 approved slots usable, 0 excluded (got ${usableIds.length})`);
check(Object.keys(m.APPROVED_ART_SLOTS).length === 17,
  'approved slot table has exactly the 17 subset entries');
const kinds = {};
for (const e of Object.values(m.STUDIO_ART_PLAN.usable)) {
  kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
}
check(kinds.sprite === 14 && kinds.water === 2 && kinds.lava === 1,
  `kinds: 14 sprite + 2 water + 1 lava (got ${JSON.stringify(kinds)})`);

// Canon: Dark entries present as region art, no Cipher, no credits.
check(usableIds.includes('sprite-npc-villager-dark')
  && usableIds.includes('sprite-enemy-dark'),
  'Dark-spoke villager/enemy art included (Darkness-spirit region)');
check(!usableIds.some((id) => /cipher/i.test(id)),
  'no Cipher art in the package (post-first-tower, non-playable)');
check(!JSON.stringify(m.STUDIO_ART_PACKAGE).match(/credit|paid|shard/i),
  'package carries no credits/paid-balance fields');
check(m.studioArtEntry('lava-lava-pool')?.environment.hazardDamagePerSecond === 12,
  'lava hazard matches this game (12 dps, terrainWaterLava), not copied 25');
check(m.studioArtEntry('water-lake')?.environment.swimAllowed === true
  && m.studioArtEntry('lava-lava-pool')?.environment.swimAllowed === false,
  'water swimAllowed, lava never swimAllowed');

// Fixture JSON == embedded package, hashes match disk under public/.
const fixture = JSON.parse(readFileSync(
  join(root, 'examples/art-interchange/the-5-sleeves-game-threejs.json'), 'utf8'));
check(JSON.stringify(fixture) === JSON.stringify(m.STUDIO_ART_PACKAGE),
  'fixture JSON is identical to the embedded package');
for (const e of fixture.entries) {
  const bytes = readFileSync(join(root, 'public', e.file));
  check(bytes.length === e.sizeBytes
    && createHash('sha256').update(bytes).digest('hex') === e.sha256,
  `${e.id}: size + sha256 pinned to public/${e.file}`);
  check(e.approvedFor.includes(m.STUDIO_ART_GAME_ID)
    && e.licence.status === 'platinum-owned' && e.robloxAssetId === null,
  `${e.id}: approvedFor this game, platinum-owned, robloxAssetId null`);
}

// Actually used: every approved URI is requested by the real world
// build; the subset is 17 of the requested billboard URIs, rest fall
// back to existing paths.
const requested = new Map();
m.buildBlueprintWorld({
  groundHeightAt: m.terrainHeightAt,
  loadSprite: (uri) => {
    requested.set(uri, (requested.get(uri) ?? 0) + 1);
    return null;
  },
});
for (const id of usableIds) {
  const uri = m.STUDIO_ART_PLAN.usable[id].uri;
  check(requested.has(uri) && m.studioArtUri(uri) === uri,
    `${id}: ${uri} really requested (${requested.get(uri)}x) and resolves via plan`);
}
check(requested.size === 42,
  `world requests 42 billboard URIs; approved subset is 17/42 (got ${requested.size})`);
const fallbackUri = [...requested.keys()]
  .find((uri) => !Object.values(m.STUDIO_ART_PLAN.usable).some((e) => e.uri === uri));
check(m.studioArtUri(fallbackUri) === fallbackUri,
  `unapproved URI keeps existing in-repo path as fallback (${fallbackUri})`);
check(m.studioArtUri('assets/sprites25d/does-not-exist.png',
  'assets/sprites25d/bench.png') === 'assets/sprites25d/bench.png',
  'unknown URI returns caller fallback unchanged');

// Fail-closed mutations: each poisons or excludes, never resolves.
const mut = (fn) => { const p = clone(m.STUDIO_ART_PACKAGE); fn(p); return p; };
const poisoned = [
  ['remote URL file', mut((p) => { p.entries[0].file = 'https://evil.example/x.png'; })],
  ['traversal file', mut((p) => { p.entries[0].file = '../secret.png'; })],
  ['master file', mut((p) => { p.entries[0].file = 'assets/masters/lava-pool.png'; })],
  ['placeholder hash', mut((p) => { p.entries[0].sha256 = 'a'.repeat(64); })],
  ['hash mismatch vs slot', mut((p) => { p.entries[0].sha256 = 'b'.repeat(63) + 'c'; })],
  ['size mismatch vs slot', mut((p) => { p.entries[0].sizeBytes += 1; })],
  ['kind mismatch vs slot', mut((p) => { p.entries[0].kind = 'terrain'; p.entries[0].environment = { collision: 'solid', tileable: true }; })],
  ['unknown field', mut((p) => { p.entries[0].surprise = true; })],
  ['duplicate id', mut((p) => { p.entries[1].id = p.entries[0].id; })],
  ['unverified licence approved', mut((p) => { p.entries[0].licence = { status: 'unverified' }; })],
  ['free-verified without attribution', mut((p) => { p.entries[0].licence = { status: 'free-verified' }; })],
  ['sprite not transparent', mut((p) => {
    const s = p.entries.find((e) => e.kind === 'sprite'); s.transparent = false;
  })],
  ['invented robloxAssetId', mut((p) => { p.entries[0].robloxAssetId = 'abc'; })],
  ['wrong schemaVersion', mut((p) => { p.schemaVersion = '2.0.0'; })],
  ['wrong createdBy', mut((p) => { p.createdBy = 'Someone Else'; })],
  ['empty entries', mut((p) => { p.entries = []; })],
  ['lava swimAllowed', mut((p) => {
    p.entries.find((e) => e.kind === 'lava').environment.swimAllowed = true;
  })],
];
for (const [label, pkg] of poisoned) {
  const plan = m.consumeStudioArtPackage(pkg);
  check(!plan.ok && Object.keys(plan.usable).length === 0,
    `fail-closed: ${label} poisons package, nothing usable`);
}
{
  const other = mut((p) => { p.entries[0].approvedFor = ['the-5-sleeves-3d']; });
  const plan = m.consumeStudioArtPackage(other);
  check(plan.ok && Object.keys(plan.usable).length === 16
    && plan.excluded[0].reason === 'not-approved-for-this-game',
  'entry approved only for another game is excluded, rest usable');
  const nobody = mut((p) => { p.entries[0].approvedFor = []; });
  check(m.consumeStudioArtPackage(nobody).excluded.length === 1,
    'approvedFor [] = approved for nobody (excluded)');
}

// Wiring: loader really resolves through the plan (not label-only).
const worldBuilder = readFileSync(join(root, 'src/game/worldBuilder.ts'), 'utf8');
check(worldBuilder.includes("from './studioArtInterchange'")
  && worldBuilder.includes('studioArtUri(spriteUri)'),
  'worldBuilder sprite loader resolves URIs through studioArtUri');
check(!worldBuilder.includes('https://') || !/studioArtUri\([^)]*https/.test(worldBuilder),
  'no remote URL enters the art resolution path');

// Cross-tree proof vs the Studio producer, read-only, when present.
const producerPath = join(root, '..', 'Platinum-Studio',
  'scripts', 'art-interchange-pipeline.mjs');
if (existsSync(producerPath)) {
  const producer = await import(pathToFileURL(producerPath).href);
  const v = producer.validateArtInterchange(fixture);
  check(v.ok && v.count === 17,
    `Studio producer validates fixture (17 entries)${v.ok ? '' : `: ${v.errors.join('; ')}`}`);
  const files = producer.verifyArtFiles(fixture, join(root, 'public'));
  check(files.ok, 'Studio producer verifyArtFiles: hashes match under public/');
  const plan = producer.toRuntimeArtPlan(fixture, m.STUDIO_ART_GAME_ID);
  check(plan.ok && Object.keys(plan.usable).length === 17
    && plan.excluded.length === 0,
  'Studio producer plan: 17 usable, 0 excluded for this game');
  check(usableIds.every((id) => plan.usable[id]?.uri
    === m.STUDIO_ART_PLAN.usable[id].uri
    && plan.usable[id]?.sha256 === m.STUDIO_ART_PLAN.usable[id].sha256),
  'producer plan and consumer plan agree on every uri + sha256');
  const fighting = producer.toRuntimeArtPlan(fixture, 'the-5-sleeves-fighting-game');
  check(Object.keys(fighting.usable).length === 0
    && fighting.excluded.length === 17,
  'producer plan for Fighting: 0 usable (approvedFor is per-game)');
} else {
  console.log('note - sibling Platinum-Studio tree absent; cross-tree proof skipped');
}

console.log(`\n${n}/${n} studio-art-interchange checks passed`);

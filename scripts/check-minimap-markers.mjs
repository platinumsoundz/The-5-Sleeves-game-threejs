#!/usr/bin/env node
// Objective + companion map markers: derivation, canon, fail-closed
// locations, and radar/disc/World Map/engine wiring. Not playtested.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-minimap-markers-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/minimapMarkers.ts';\n`
  + `export { buildQuestChain } from '${root}/src/game/questChain.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const mission = (over) => ({
  id: 'x', title: 'X', description: '', current: 0, target: 1,
  completed: false, ...over,
});

// --- Objective selection + projection --------------------------------------
const active = m.objectiveMarker([
  mission({ id: 'done', status: 'complete', completed: true, atlasId: 'training-yard' }),
  mission({ id: 'boss', title: 'Defeat the Tower Warden', status: 'active', atlasId: 'tower-wind' }),
  mission({ id: 'later', status: 'upcoming', atlasId: 'settlement-water' }),
]);
check(active?.missionId === 'boss' && active.atlasId === 'tower-wind',
  'active mission wins over complete/upcoming');
check(active.atlasPosition.x === 0 && active.atlasPosition.z === -3700,
  'Wind Tower exact atlas coords (0,-3700)');
check(Math.abs(active.dioramaPosition.z - -3700 * 150 / 4600) < 1e-9
  && active.dioramaPosition.x === 0, 'diorama projection uses shared 150/4600 scale');
check(active.xPercent === 50 && active.yPercent < 10, 'disc percent: north tower near top centre');
check(active.glyph === '✦' && active.label.includes('Defeat the Tower Warden')
  && active.label.includes(active.placeLabel), 'shape + text label, never colour alone');
check(active.grants === false && active.unlocksTravel === false,
  'marker grants nothing and unlocks no travel');
const firstIncomplete = m.objectiveMarker([
  mission({ id: 'a', completed: true, atlasId: 'training-yard' }),
  mission({ id: 'b', atlasId: 'settlement-earth' }),
]);
check(firstIncomplete?.missionId === 'b', 'no status fields: first incomplete (old saves)');
const dark = m.objectiveMarker([mission({ atlasId: 'settlement-dark', status: 'active' })]);
check(dark.domain === null && /Dark/.test(dark.placeLabel),
  'Dark objective domain null (Darkness-spirit region, not a domain)');

// --- Fail-closed: never invent a location ----------------------------------
check(m.objectiveMarker([]) === null && m.objectiveMarker(null) === null
  && m.objectiveMarker(undefined) === null, 'no missions = no marker');
check(m.objectiveMarker([mission({ status: 'active' })]) === null,
  'active mission without atlasId (old save) = no marker, none invented');
check(m.objectiveMarker([mission({ status: 'active', atlasId: 'cipher' })]) === null,
  'Cipher can never be an objective marker');
check(m.objectiveMarker([mission({ status: 'active', atlasId: 'dark' })]) === null,
  'bare dark id refused');
check(m.objectiveMarker([mission({ status: 'active', atlasId: '__proto__' })]) === null,
  'forged atlasId refused');
check(m.objectiveMarker([mission({ status: 'complete', completed: true, atlasId: 'tower-wind' })]) === null,
  'all complete = no marker');

// --- Real quest chain: every chapter objective resolves ---------------------
const chain = m.buildQuestChain({ wallRunDistance: 0, pylonsActivated: [], defeatedCount: 0, bossDefeated: false, towerStabilized: false });
check(chain.length >= 20, `real chain has ${chain.length} quests`);
const first = m.objectiveMarker(chain);
check(first !== null && first.missionId === chain.find((q) => q.status === 'active')?.id,
  'real chain active quest yields a marker');
check(chain.every((q) => !q.atlasId
  || m.objectiveMarker([{ ...q, status: 'active', completed: false }]) !== null),
  'every atlasId in the real chain resolves to a marker');

// --- Companions --------------------------------------------------------------
const npcs = [
  { x: 1, z: 2, role: 'scout', id: 'korb', name: 'Korb', activity: 'companion', downed: false },
  { x: 3, z: 4, role: 'scout', id: 'oscar', name: 'Oscar (down)', activity: 'companion', downed: true },
  { x: 5, z: 6, role: 'scout', id: 'reegan', name: 'Reegan (down)', activity: 'companion' },
  { x: 7, z: 8, role: 'medic', id: 'sera', name: 'Dr. Sera', activity: 'treating' },
  { x: 1, z: 2, role: 'scout', id: 'korb', name: 'Korb', activity: 'companion' },
  { x: NaN, z: 0, role: 'scout', id: 'ghost', name: 'Ghost', activity: 'companion' },
];
const companions = m.companionMarkers(npcs);
check(companions.length === 3, 'companions only, deduped by id, non-finite dropped');
check(companions[0].initial === 'K' && companions[0].glyph === '◎' && !companions[0].downed,
  'standing companion: ring + initial');
check(companions[1].downed && companions[1].glyph === '✚'
  && companions[1].name === 'Oscar' && /revive/.test(companions[1].label),
  'downed companion: cross glyph + revive label (explicit flag)');
check(companions[2].downed && companions[2].name === 'Reegan',
  'downed name-suffix fallback for older snapshots');
check(m.companionMarkers([]).length === 0 && m.companionMarkers(null).length === 0,
  'no companions before they join (Lex never plotted)');
check(m.friendlyNpcRows(npcs).length === 1
  && m.friendlyNpcRows(npcs)[0].id === 'sera',
  'generic NPC dots exclude companions (no double plot)');
check(m.MINIMAP_MARKER_LEGEND.includes('✦ objective')
  && m.MINIMAP_MARKER_LEGEND.includes('✚ companion down'), 'shared legend text');

// --- Wiring ------------------------------------------------------------------
const minimap = src('src/components/Minimap.tsx');
check(minimap.includes('objectiveMarker(missions)') && minimap.includes('companionMarkers(snapshot.npcs)')
  && minimap.includes('friendlyNpcRows(snapshot.npcs)'),
  'Minimap derives objective + companion markers, no double NPC plot');
check(minimap.includes('objectiveGuidance') && minimap.includes('MINIMAP_MARKER_LEGEND'),
  'Minimap shows objective guidance + legend');
check((minimap.match(/objective\.glyph/g) ?? []).length >= 2,
  'objective star on both radar and disc inset');
const worldMap = src('src/components/WorldMapModal.tsx');
check(worldMap.includes('objectiveMarker(missions)') && worldMap.includes('companionMarkers(minimap.npcs)')
  && worldMap.includes('MINIMAP_MARKER_LEGEND'), 'World Map tactical markers + legend wired');
const hud = src('src/components/StoryHUD.tsx');
check(hud.includes('<Minimap snapshot={minimap} homeMarker={homeMarker} missions={missions} />')
  && hud.includes('<WorldMapModal stats={stats} minimap={minimap} missions={missions}'),
  'StoryHUD passes missions to minimap + World Map');
const engine = src('src/game/FiveSleevesEngine.ts');
check(engine.includes("activity: 'companion', clockLabel: '', downed: this.korbSnapshot()!.downed")
  && engine.includes("activity: 'companion', clockLabel: '', downed: snap.downed"),
  'engine emits explicit downed flag for Korb + sector actors');
check(src('src/types/game.ts').includes('downed?: boolean'),
  'snapshot type carries companion downed flag');

console.log(`\nminimap-markers: ${n}/${n} checks passed`);

#!/usr/bin/env node
// Canon audit checks (local): c.2036, towers/Rebind stabilise not fix,
// 4 domains, Dark not a domain, Cipher distinct/non-playable/after first
// tower, Ajaye left forearm only, Sensei first-to-3 nonlethal, spirit
// consent, power cost, Blueprint A. Source: 2d/lore README + bible/outline.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-canon-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/canon.ts';`,
  `export * from '${root}/src/game/storyScenes.ts';`,
  `export * from '${root}/src/game/tutorial.ts';`,
  `export * from '${root}/src/game/arenaLadder.ts';`,
  `export * from '${root}/src/game/atlasMirror.ts';`,
  `export * from '${root}/src/game/replay.ts';`,
  `export * from '${root}/src/game/handoverSystems.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// 4 domains; Dark/Cipher never selectable domains
check(m.DOMAIN_LIST.map((d) => d.id).join() === 'wind,water,earth,fire', 'DOMAIN_LIST is exactly Wind/Water/Earth/Fire');
check(m.CANON.domains.length === 4 && m.CANON.darkIsDomain === false, 'Dark is not a domain');
check(!src('src/App.tsx').includes("unlockedDomains: ['wind', 'water', 'earth', 'fire', 'cipher']")
  && !src('src/game/FiveSleevesEngine.ts').includes("unlockedDomains: ['wind', 'water', 'earth', 'fire', 'cipher']"),
  'unlockedDomains never includes Cipher');

// Cipher: distinct, non-playable, after first tower
check(m.cipherAvailable(false) === false && m.cipherAvailable(true) === true, 'Cipher available only after first tower');
check(m.validateStoryScenes().length === 0, `story scenes validate (${m.validateStoryScenes().join('; ') || 'clean'})`);
const cipherScenes = m.STORY_SCENES.filter((s) => s.lines.some((l) => l.speakerId === 'cipher'
  || (l.choices ?? []).some((c) => c.responseSpeakerId === 'cipher')));
check(cipherScenes.length === 1 && cipherScenes[0].id === 'scene-holding', 'Cipher speaks only in post-tower scene-holding');
const engine = src('src/game/FiveSleevesEngine.ts');
check(engine.includes("vsMode === 'local-2p' && opponentId === 'cipher'"), 'engine refuses Cipher as human Player 2');
check(src('src/components/FightingHUD.tsx').includes("vsMode !== 'local-2p' || opp.id !== 'cipher'"),
  'FightingHUD hides Cipher from Player 2 picker');
check(!engine.includes("onCipherComms('CIPHER'"), 'no pre-tower CIPHER comms voice in engine (REBIND system lines)');
check(engine.includes('cipherCompanionOrb.visible = this.mode === \'story\' && this.stats.towerStabilized'),
  'Cipher companion orb gated on first tower stabilised');

// Ajaye left forearm only; c.2036; stabilise not fix
check(m.CANON.ajayeSleeveSide === 'left' && m.AJAYE_CANON_CONFIG.sleeveDomain === 'wind', 'Ajaye Sleeve left forearm');
const tutorial = m.TUTORIAL_STEPS.map((s) => `${s.kicker} ${s.title} ${s.body}`).join('\n');
check(tutorial.includes('2036') && tutorial.includes('left forearm'), 'tutorial: c.2036, left forearm');
check(tutorial.includes('stabilises the world; it does not fix it'), 'tutorial: Rebind stabilises, does not fix');
check(!/fix(es)? the (world|planet)|restore the (world|planet)|planetary reset/i.test(
  src('src/game/storyScenes.ts') + src('src/game/questChain.ts') + tutorial),
  'no fix/restore-the-world copy in story/quest/tutorial');

// Sensei first-to-3 nonlethal
check(src('src/game/fighterMode.ts').includes('winsNeeded: sensei ? 3 : 2')
  && engine.includes('duelRulesFor(this.fightState.p2Id, this.fightState.vsMode, this.fightState.p1Id)'),
  'Sensei bout is first to 3 (shared duel rules)');
check(engine.includes('duelRulesFor(this.fightState.p2Id, this.fightState.vsMode, this.fightState.p1Id).hpFloor')
  && src('src/game/fighterMode.ts').includes('hpFloor: 1'),
  'every bout HP floor is the yield (Ajaye never kills)');
check(m.ARENA_RUNGS.filter((r) => r.opponentId === 'sensei')
  .every((r) => /first to 3 clean touches, nonlethal/.test(r.modifierLabel)), 'arena Sensei rungs labelled first-to-3 nonlethal');
const ghost = m.sampleGhostAt([[0, 0, 0, 0, 0, 100, 100, 0, 0, 4 << 9]], 0);
check(ghost.round === 5, 'replay ghost round packing reaches round 5 (Sensei first-to-3)');

// Spirit consent + power cost
check(tutorial.includes('willing cooperation') && tutorial.includes('never a button'), 'tutorial: spirit consent, never a button');
check(tutorial.includes('charging a Sleeve does not rest the host'), 'tutorial: charging does not rest host');
const overdrive = m.SKILL_TREE.find((s) => s.id === 'five-sleeves-overdrive');
check(/willing spirit cooperation/.test(overdrive.description) && !/Cipher orbs/.test(overdrive.description),
  'Overdrive: willing cooperation, Cipher never wielded');
check(engine.includes("const domains: ElementDomain[] = ['wind', 'water', 'earth', 'fire'];"),
  'Overdrive fires the four domains only');
check(engine.includes('canCastSignature(this.stats.activeDomain')
  && engine.includes('this.stats.stamina - sig.staminaCost')
  && engine.includes('this.stats.energy - sig.energyCost'),
  'signature cast costs Sleeve energy and host stamina (both pools)');

// Blueprint A
check(m.ATLAS_DISC.radius === 4600 && m.ATLAS_DISC.settlementRingRadius === 2300
  && m.ATLAS_DISC.towerRingRadius === 3700, 'Blueprint A disc r4600, settlements r2300, towers r3700');
check(m.ATLAS_TOWERS.every((t) => Math.round(Math.hypot(t.position.x, t.position.z)) === 3700),
  'all five Blueprint A towers on r3700 ring');
check(m.ATLAS_REGIONS.find((r) => r.affiliation === 'dark')?.domain === null, 'Dark region domain is null');

// Ecosystem canon (platinum 2026-12-16): Unity and Three.js equal, other
// games live siblings, 3D prototype legacy donor only; Dark Kael-only,
// Cipher Ajaye-only. Doc pins so the old "one final game / siblings on
// hold" drift cannot silently return.
{
  const docs = {
    'README.md': src('README.md'),
    'docs/GAME_PLAN.md': src('docs/GAME_PLAN.md'),
    'docs/UNIVERSAL-UI-SPEC.md': src('docs/UNIVERSAL-UI-SPEC.md'),
    'docs/FEATURE-PARITY-3D-TO-THREEJS.md': src('docs/FEATURE-PARITY-3D-TO-THREEJS.md'),
    'docs/ASSET_LIBRARY.md': src('docs/ASSET_LIBRARY.md'),
  };
  for (const [path, text] of Object.entries(docs)) {
    check(text.includes('Unity and Three.js are equal'),
      `${path}: Unity and Three.js are equal`);
    check(!/supersedes all previous|are on hold|one final game|final 5 Sleeves game/i.test(text),
      `${path}: no supersede-all / on-hold / final-game drift`);
  }
  const readme = docs['README.md'];
  const plan = docs['docs/GAME_PLAN.md'];
  check(/live siblings/.test(readme) && /legacy donor/.test(readme)
    && /live siblings/.test(plan) && /legacy donor/.test(plan),
    'README + GAME_PLAN: siblings live, 3D prototype legacy donor only');
  check(/Dark is reserved for Kael only/.test(readme)
    && /Cipher is reserved for Ajaye only/.test(readme)
    && /Dark is reserved for Kael only/.test(plan)
    && /Cipher for Ajaye only/.test(plan),
    'README + GAME_PLAN: Dark Kael-only, Cipher Ajaye-only');
  check(/Water \(blue\), Earth \(amber-brown\), Fire \(red\)/.test(readme)
    && /Wind green/.test(plan) && /Spirit tower/.test(plan),
    'element colours + fifth Spirit tower pinned in docs');
}

// UNITY_SYNC reference docs carry current canon, not the stale copy
{
  const syncReadme = src('docs/UNITY_SYNC/README_UNITY_INSTALL.md');
  const syncTypes = src('docs/UNITY_SYNC/FiveSleevesTypes.cs');
  const syncLayout = src('docs/UNITY_SYNC/Sector01WorldLayout.cs');
  check(/Cipher is reserved for Ajaye only/.test(syncReadme)
    && /Dark is reserved for Kael only/.test(syncReadme)
    && /Spirit/.test(syncReadme) && /cheat-only/.test(syncReadme),
    'UNITY_SYNC README: Cipher Ajaye-only, Dark Kael-only, Spirit fifth, cheat-only');
  check(!/3-Tower|3-tower|Normal Ballistic Gunfire|drivable vehicles/.test(syncReadme + syncLayout),
    'UNITY_SYNC: no 3-tower / normal-guns / drivable-vehicles drift');
  check(/Spirit/.test(syncTypes) && /cheat-only/i.test(syncTypes),
    'UNITY_SYNC types: Spirit tower + cheat-only guns/vehicles noted');
}

console.log(`\ncanon checks: ${n}/${n} passed`);

#!/usr/bin/env node
// Book 1 depth checks: Chapter 2 flow/quests/NPCs, rig/animation
// descriptors, CC0 asset-slot provenance gate. Test-checked, not
// playtested. Run: node scripts/check-book1-depth.mjs
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-book1-depth-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/book1Depth.ts';`);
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
const play = (events, from = m.emptyChapter2State()) => {
  let state = from;
  for (const event of events) {
    const r = m.applyChapter2Event(state, event, { now: 1000 });
    if (!r.ok) throw new Error(`${event.type}: ${r.notice}`);
    state = r.state;
  }
  return state;
};

// Canon
check(m.BOOK1_DEPTH_CANON.ajaye.sleeveColour === 'blue'
  && /left forearm/.test(m.BOOK1_DEPTH_CANON.ajaye.sleeveSide)
  && m.BOOK1_DEPTH_CANON.ajaye.neverKills === true,
'Ajaye blue Sleeve left forearm, never kills');
check(m.BOOK1_DEPTH_CANON.cipher.inChapter2 === false
  && m.BOOK1_DEPTH_CANON.cipher.playable === false
  && m.BOOK1_DEPTH_CANON.dark.holder === 'Kael only'
  && m.BOOK1_DEPTH_CANON.dark.selectable === false
  && m.BOOK1_DEPTH_CANON.elements.join() === 'wind,water,earth,fire',
'Cipher absent Ch2, Dark Kael-only, Wind/Water/Earth/Fire only');
check(m.BOOK1_CHAPTERS.length === 3
  && m.BOOK1_CHAPTERS[1].titleStatus === 'working-title-not-canon'
  && m.BOOK1_CHAPTERS.every((c) => c.cipherPresent === false),
'chapter flow Ch1 -> Ch2 (working title) -> first tower, no Cipher yet');
check(m.CHAPTER2_PLACES.every(
  (p) => Math.round(Math.hypot(p.x, p.z)) === p.ring),
'Blueprint A: Ch2 places on settlement r2300 / tower r3700 rings');
check(m.CHAPTER2_NPCS.length === 4
  && m.CHAPTER2_NPCS.every((x) => x.nameStatus.includes('role')),
'NPCs are role titles only (no invented names)');
check(m.CHAPTER2_QUESTS.map((q) => q.id).join()
  === 'pack-for-the-road,mend-the-road-beacon,choose-the-approach,report-to-the-warden',
'four-quest Ch2 chain');

// Flow gates + failure paths
check(m.applyChapter2Event(m.emptyChapter2State(),
  { type: 'begin-chapter2' }).error === 'chapter1-incomplete',
'Ch2 locked until Chapter 1 claim complete');
check(m.applyChapter2Event(m.emptyChapter2State(), { type: 'kill' }).ok === false
  && m.applyChapter2Event(m.emptyChapter2State(),
    { type: 'summon-cipher' }).error === 'cipher-not-yet'
  && m.applyChapter2Event(m.emptyChapter2State(),
    { type: 'select-element', element: 'dark' }).error === 'dark-kael-only'
  && m.applyChapter2Event(m.emptyChapter2State(),
    { type: 'select-element', element: 'spirit' }).ok === false,
'kill/Cipher/Dark/Spirit events refused');
const packing = play([
  { type: 'begin-chapter2', chapter1Complete: true },
  { type: 'talk-sensei', choice: 'nervous' },
]);
const missing = m.applyChapter2Event(packing,
  { type: 'morality-choice', choice: 'share-spare' });
check(missing.ok === false && /travel-ration/.test(missing.hint)
  && missing.state.stage === 'packing',
'missing items named with source, no state change, recoverable');
const beacon = play([
  { type: 'gather', item: 'travel-ration' },
  { type: 'gather', item: 'water-flask' },
  { type: 'morality-choice', choice: 'share-spare' },
], packing);
check(beacon.stage === 'beacon' && beacon.moralityDelta === 2
  && beacon.met.join() === 'npc-sensei,npc-mother',
'packing + share morality (+2, games-only)');
const noParts = m.applyChapter2Event(beacon, { type: 'repair-beacon' });
check(noParts.ok === false && /beacon-cell/.test(noParts.hint)
  && /Nothing was consumed/.test(noParts.hint),
'beacon repair without parts consumes nothing');
const done = play([
  { type: 'gather', item: 'beacon-cell' },
  { type: 'gather', item: 'lens-cloth' },
  { type: 'repair-beacon' },
  { type: 'choose-route', route: 'valley' },
  { type: 'talk-warden', choice: 'honest' },
  { type: 'claim-reward' },
], beacon);
check(done.stage === 'complete' && done.claim.creditsAwarded === 40
  && done.route === 'valley' && done.beaconRepaired === true
  && done.met.join() === 'npc-sensei,npc-mother,npc-scout,npc-edge-rock-warden',
'full Ch2 chain briefing->pack->beacon->route->warden->claim');
check(m.applyChapter2Event(done, { type: 'claim-reward' }).error
  === 'already-claimed', 'claim exactly once');
check(/first tower/.test(m.chapter2Tracker(done)), 'tracker points to first tower');

// Save integrity
const forged = m.sanitizeChapter2State({
  stage: 'complete', claim: { claimed: true, creditsAwarded: 99999 },
  met: ['npc-sensei', 'npc-cipher', 'npc-kael'], items: { 'travel-ration': 99 },
  route: 'dark-domain',
});
check(forged.claim.creditsAwarded === 40 && forged.route === null
  && forged.met.join() === 'npc-sensei' && forged.items['travel-ration'] === 1,
'forged save clamped: credits capped, NPC allowlist, route/items clamped');
const unclaimed = m.sanitizeChapter2State({ stage: 'complete', claim: {} });
check(unclaimed.stage === 'claim' && unclaimed.claim.claimed === false,
'complete-without-claim repaired to claim stage');
check(m.parseChapter2Save(m.serializeChapter2Save(done)).stage === 'complete'
  && m.parseChapter2Save('{"format":"nope"}').stage === 'locked'
  && m.parseChapter2Save('not json').stage === 'locked',
'save round-trip + tamper refusal');
check(m.mergeChapter2States(packing, done).stage === 'complete',
'cross-tab merge: claim sticks, monotonic');

// Rig + animation
check(m.RIG_SOCKETS.length === 14
  && m.RIG_RULES.sleeveLightSocket === 'sleeve-left'
  && m.RIG_RULES.cipherSocket === null
  && m.RIG_RULES.darkGrantsSocket === false
  && m.RIG_RULES.faceSource === 'approved-master-only',
'14 rig sockets, sleeve-left only, Dark/Cipher no socket, face master-only');
check(m.ANIMATION_CLIPS.length === 10
  && m.ANIMATION_CLIPS.every((c) => c.durationMs > 0 && c.reducedMotionPose)
  && m.ANIMATION_CLIPS.find((c) => c.id === 'yield') !== undefined,
'10 original procedural clips with reduced-motion poses');
check(m.validateRigAssignment({
  'sleeve-left': { kind: 'sleeve-light' },
  face: { kind: 'face', source: 'approved-master' },
}).ok === true, 'valid rig assignment passes');
check(m.validateRigAssignment({ 'sleeve-right': { kind: 'sleeve-light' } }).ok === false
  && m.validateRigAssignment({ aura: { kind: 'dark' } }).ok === false
  && m.validateRigAssignment({ aura: { kind: 'cipher' } }).ok === false
  && m.validateRigAssignment({ face: { kind: 'face', source: 'generated' } }).ok === false
  && m.validateRigAssignment({
    headwear: { kind: 'headwear-full' }, hair: { kind: 'hair' },
  }).ok === false,
'rig refusals: sleeve-right light, Dark/Cipher socket, invented face, hair+full headwear');

// CC0 asset slots
check(m.CC0_ASSET_SLOTS.length === 10
  && m.CC0_ASSET_SLOTS.every((s) => s.status === 'empty-held'
    && s.download === false && s.rawQalShips === false
    && s.allowedLicences.join() === 'CC0-1.0'
    && s.provenanceRequired.length === 7),
'10 CC0 slots empty-held, no downloads, QAL raw never ships, provenance required');
const goodEntry = {
  source: 'Kenney', sourceUrl: 'https://kenney.nl/assets',
  licence: 'CC0-1.0', sha256: 'a'.repeat(64), credit: 'Kenney (recorded)',
  retrievedAt: '2026-12-17', verifiedBy: 'owner',
};
check(m.validateAssetSlotFill('ui-icons', goodEntry).ok === true,
'fully-provenanced CC0 entry passes the gate (nothing downloaded)');
check(m.validateAssetSlotFill('ui-icons', null).ok === false
  && m.validateAssetSlotFill('ui-icons',
    { ...goodEntry, licence: 'CC-BY-4.0' }).ok === false
  && m.validateAssetSlotFill('animation-pack',
    { ...goodEntry, source: 'Quaternius QAL raw' }).ok === false
  && m.validateAssetSlotFill('ui-icons',
    { ...goodEntry, sha256: 'xyz' }).ok === false
  && m.validateAssetSlotFill('nope', goodEntry).ok === false,
'slot gate refusals: no provenance, CC-BY in CC0 slot, QAL raw, bad hash, unknown slot');

console.log(`book1-depth: ${n}/${n} checks passed (test-checked, not playtested)`);

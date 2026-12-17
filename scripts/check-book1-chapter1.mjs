#!/usr/bin/env node
// Book 1 Chapter 1 vertical slice checks (local): creation -> Sensei
// tutorial -> Scout repair quest -> Mother NPC -> exactly-once save
// claim, canon guards and failure paths. Test-checked, not playtested.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-book1-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${root}/src/game/book1Chapter1.ts';`);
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
const src = (p) => readFileSync(join(root, p), 'utf8');
const play = (events, from = m.emptyChapter1State()) => {
  let state = from;
  for (const event of events) {
    const r = m.applyChapter1Event(state, event, { now: 1000 });
    if (!r.ok) throw new Error(`${event.type}: ${r.notice}`);
    state = r.state;
  }
  return state;
};

// Canon
check(m.CHAPTER1_CANON.ajaye.pronunciation === 'A-J'
  && m.CHAPTER1_CANON.ajaye.age === 16
  && m.CHAPTER1_CANON.ajaye.sleeveColour === 'blue'
  && /left forearm/.test(m.CHAPTER1_CANON.ajaye.sleeveSide),
'Ajaye A-J, 16, blue Sleeve left forearm');
check(m.CHAPTER1_CANON.cipher.inChapter1 === false
  && m.CHAPTER1_CANON.cipher.playable === false
  && m.CHAPTER1_CANON.dark.holder === 'Kael only'
  && m.CHAPTER1_CANON.spirit.fifth === true,
'Cipher absent/non-playable in Ch1, Dark Kael-only, Spirit fifth');
check(m.CHAPTER1_ELEMENTS.map((e) => `${e.id}:${e.colour}`).join()
  === 'wind:green,water:blue,earth:amber-brown,fire:red',
'four elements with locked colours');
check(m.CHAPTER1_PLACES.every((p) => Math.round(Math.hypot(p.x, p.z)) === 2300),
'Blueprint A: chapter places on settlement ring r2300');

// Full chain
const toQuest = () => play([
  { type: 'create-character', mode: 'ajaye' },
  { type: 'tutorial-step', step: 'move' },
  { type: 'tutorial-step', step: 'block' },
  { type: 'tutorial-step', step: 'strike' },
  { type: 'tutorial-step', step: 'strike' },
  { type: 'tutorial-step', step: 'strike' },
  { type: 'tutorial-step', step: 'yield' },
]);
const toClaim = () => play([
  { type: 'accept-quest' },
  { type: 'gather', item: 'repair-wire' },
  { type: 'gather', item: 'filter-seal' },
  { type: 'repair-filter' },
  { type: 'morality-choice', choice: 'share-spare' },
  { type: 'talk-mother', choice: 'honest' },
], toQuest());
const claimed = play([{ type: 'claim-reward' }], toClaim());
check(claimed.stage === 'complete' && claimed.claim.creditsAwarded === 25
  && claimed.character.element === null,
'full chain creation->tutorial->quest->NPC->claim (Ajaye element null, blue Sleeve)');
check(claimed.npc.met.join() === 'npc-sensei,npc-scout,npc-mother',
'NPC chain Sensei -> Scout -> Mother');
check(m.applyChapter1Event(claimed, { type: 'claim-reward' }).ok === false,
'claim exactly once');

// Creation guards
for (const bad of ['dark', 'cipher', 'spirit']) {
  check(m.applyChapter1Event(m.emptyChapter1State(),
    { type: 'create-character', mode: 'operative', name: 'Rin', element: bad }).ok === false,
  `operative element '${bad}' refused`);
}
check(play([{ type: 'create-character', mode: 'operative', name: 'Rin', element: 'fire' }])
  .character.sleeveColour === 'red', 'operative Fire = red Sleeve');

// Tutorial / quest failure paths
const created = play([{ type: 'create-character', mode: 'ajaye' }]);
check(m.applyChapter1Event(created, { type: 'accept-quest' }).ok === false,
'quest gated behind tutorial');
check(/never kills/.test(m.applyChapter1Event(created, { type: 'kill' }).hint),
'kill event refused (nonlethal training, Ajaye never kills)');
const accepted = play([{ type: 'accept-quest' }], toQuest());
const fail = m.applyChapter1Event(accepted, { type: 'repair-filter' });
check(fail.ok === false && /repair wire/.test(fail.hint) && /filter seal/.test(fail.hint),
'missing-parts failure names parts + places, consumes nothing');
check(play([{ type: 'tutorial-skip' }], created).quest.tool === 'repair-kit',
'skip still grants repair kit (no soft-lock)');

// Claim packet + persistence + forged saves
const packet = m.exportChapter1ClaimPacket(claimed);
const imported = m.importChapter1ClaimPacket(toClaim(), packet);
check(imported.ok && imported.state.stage === 'complete', 'claim packet imports once');
check(m.importChapter1ClaimPacket(imported.state, packet).ok === false,
'claim packet re-import refused');
check(m.importChapter1ClaimPacket(toClaim(), packet.replace('ajaye', 'rinxx')).ok === false,
'tampered packet refused');
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
check(m.saveChapter1State(toClaim(), storage).status === 'saved'
  && m.loadChapter1State(storage).state.stage === 'claim',
'local-first verified save round-trips');
check(m.saveChapter1State(toClaim(),
  { getItem: () => null, setItem: () => { throw new Error('quota'); } }).status === 'write-failed',
'storage failure reports write-failed, never saved');
const forged = m.sanitizeChapter1State({
  stage: 'complete', character: { mode: 'operative', name: 'Eve', element: 'cipher' },
  claim: { claimed: true, creditsAwarded: 99999 },
});
check(forged.character === null && forged.stage === 'creation'
  && forged.claim.creditsAwarded === 0,
'forged Cipher/claim save clamped to creation, no credits');
check(m.mergeChapter1States(toQuest(), claimed).stage === 'complete',
'cross-tab merge monotonic');

// Wiring
check(src('src/App.tsx').includes('Book1Chapter1Panel')
  && src('src/App.tsx').includes('onOpenBook1'),
'App wires Chapter 1 panel + menu entry');
check(src('src/components/MainMenu.tsx').includes('Book 1 · Chapter 1'),
'MainMenu has Chapter 1 entry');
check(src('src/game/saveTransfer.ts').includes('CHAPTER1_STORAGE_KEY'),
'save-transfer allowlist includes Chapter 1 slot');
check(src('src/components/Book1Chapter1Panel.tsx').includes('aria-live'),
'panel announces notices (aria-live)');

console.log(`\nbook1-chapter1 checks: ${n}/${n} passed`);

#!/usr/bin/env node
// Slice B checks: unified versioned store (morality/save/settings,
// legacy migration, older-never-overwrites-newer, fail-closed),
// morality deed auto-recording from world events, and the ending
// resolver + final scenes. Canon: Dark Kael-only, Cipher Ajaye-only
// (spirits turned AI), four elements Wind/Water/Earth/Fire.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-unified-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/unifiedStore.ts';`,
  `export * as morality from '${root}/src/game/morality.ts';`,
  `export * as worldDeeds from '${root}/src/game/moralityWorldEvents.ts';`,
  `export * as endings from '${root}/src/game/endingScenes.ts';`,
  `export * as scenes from '${root}/src/game/storyScenes.ts';`,
  `export * as presentation from '${root}/src/game/presentation.ts';`,
  `export * as bindings from '${root}/src/game/bindings.ts';`,
  `export * as fps from '${root}/src/game/fpsSettings.ts';`,
  `export * as transfer from '${root}/src/game/saveTransfer.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const fakeStorage = (seed = {}) => {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};
const docOf = (storage) => JSON.parse(storage.map.get(m.UNIFIED_STORE_KEY));

// --- Unified envelope + section preservation -------------------------------
{
  const s = fakeStorage();
  check(m.unifiedStoreStatus(s).status === 'empty', 'empty store reports empty');
  const w1 = m.writeUnifiedSection(s, 'morality', { score: 6 }, { updatedAt: 1000 });
  check(w1.ok && w1.revision === 1, 'first section write revision 1');
  const w2 = m.writeUnifiedSection(s, 'settings.bindings', { keyboard: {} }, { updatedAt: 2000 });
  check(w2.ok && w2.revision === 1, 'bindings section revision independent');
  const doc = docOf(s);
  check(doc.kind === 'five-sleeves-unified-store' && doc.version === 1 && doc.revision === 2,
    'single versioned document, document revision bumps');
  check(doc.sections.morality.data.score === 6
    && doc.sections.settings.bindings.data.keyboard !== undefined,
  'other sections preserved across writes');
  check(m.readUnifiedSection(s, 'morality').data.score === 6, 'section read back');
  check(m.UNIFIED_SECTION_IDS.join() === 'morality,save,settings.presentation,settings.bindings,settings.fps',
    'section catalogue exact');
}

// --- Older never overwrites newer (revision + timestamp) -------------------
{
  const s = fakeStorage();
  m.writeUnifiedSection(s, 'settings.presentation', { musicVolume: 0.5 }, { updatedAt: 5000 });
  const stale = m.writeUnifiedSection(s, 'settings.presentation', { musicVolume: 0.1 },
    { baseRevision: 0, updatedAt: 6000 });
  check(!stale.ok && stale.reason === 'stale-revision' && stale.data.musicVolume === 0.5,
    'stale-revision write refused, newer data returned');
  const older = m.writeUnifiedSection(s, 'settings.presentation', { musicVolume: 0.2 },
    { baseRevision: 1, updatedAt: 4000 });
  check(!older.ok && older.reason === 'older-timestamp', 'older-timestamp write refused');
  check(docOf(s).sections.settings.presentation.data.musicVolume === 0.5,
    'stored newer settings untouched by older writes');
  const forced = m.writeUnifiedSection(s, 'settings.presentation', { musicVolume: 0.2 },
    { baseRevision: 0, updatedAt: 4000, force: true });
  check(forced.ok && forced.revision === 2 && forced.updatedAt === 5000,
    'explicit restore forces but revision bumps and updatedAt never regresses');
}

// --- Fail-closed: corrupt / future-version documents -----------------------
for (const [label, raw] of [
  ['corrupt', '{broken'],
  ['wrong-kind', JSON.stringify({ kind: 'other', version: 1, sections: {} })],
  ['future-version', JSON.stringify({ kind: 'five-sleeves-unified-store', version: 99, revision: 7, updatedAt: 1, sections: {} })],
  ['malformed-section', JSON.stringify({ kind: 'five-sleeves-unified-store', version: 1, revision: 1, updatedAt: 1, sections: { morality: { revision: 'x' } } })],
]) {
  const s = fakeStorage({ [m.UNIFIED_STORE_KEY]: raw, 'five-sleeves.morality.v1': '{"score":50}' });
  const read = m.readUnifiedSection(s, 'morality');
  check(read.data === null && read.source === 'none', `${label}: read fail-closed, legacy not consulted`);
  const write = m.writeUnifiedSection(s, 'morality', { score: 1 });
  check(!write.ok, `${label}: write refused`);
  check(s.map.get(m.UNIFIED_STORE_KEY) === raw, `${label}: stored document byte-identical`);
  check(m.morality.loadMoralityState(s).score === 0, `${label}: morality defaults in memory`);
  m.morality.saveMoralityState(s, m.morality.applyMoralityAction(
    m.morality.emptyMoralityState(), 'help-stranger', { instanceId: 'x:1' }).state);
  check(s.map.get(m.UNIFIED_STORE_KEY) === raw, `${label}: morality save cannot overwrite`);
}

// --- Legacy migration: morality --------------------------------------------
{
  const legacyState = m.morality.applyMoralityAction(
    m.morality.emptyMoralityState(), 'protect-settlement', { instanceId: 'legacy:1', at: 10 }).state;
  const s = fakeStorage({ 'five-sleeves.morality.v1': JSON.stringify(legacyState) });
  const loaded = m.morality.loadMoralityState(s);
  check(loaded.score === 10, 'legacy morality migrates with score intact');
  check(!s.map.has('five-sleeves.morality.v1') && s.map.has(m.UNIFIED_STORE_KEY),
    'legacy morality key removed after migration');
  check(docOf(s).sections.morality.data.score === 10, 'morality now in unified section');
  // A stale legacy key reappearing never overrides the unified section.
  s.map.set('five-sleeves.morality.v1', JSON.stringify(m.morality.emptyMoralityState()));
  check(m.morality.loadMoralityState(s).score === 10, 'stale legacy never overrides unified');
}

// --- Morality merge: older copy never erases newer deeds -------------------
{
  const s = fakeStorage();
  const a = m.morality.applyMoralityAction(m.morality.emptyMoralityState(),
    'help-stranger', { instanceId: 'a:1', at: 1 }).state;
  m.morality.saveMoralityState(s, a);
  const staleCopy = m.morality.emptyMoralityState();
  const b = m.morality.applyMoralityAction(staleCopy,
    'donate-supplies', { instanceId: 'b:1', at: 2 }).state;
  const merged = m.morality.saveMoralityState(s, b);
  check(merged.score === 11 && merged.log.length === 2,
    'stale morality save merges deeds instead of erasing (6+5=11)');
  check(m.morality.loadMoralityState(s).score === 11, 'merged morality persisted');
  const mergedConsent = m.morality.mergeMoralityStates(
    { ...a, spiritConsent: { wind: { status: 'granted', holderId: null, purpose: null, at: 5 } } },
    { ...b, spiritConsent: { wind: { status: 'withdrawn', holderId: null, purpose: null, at: 5 } } });
  check(mergedConsent.spiritConsent.wind.status === 'withdrawn',
    'consent merge: withdrawn wins ties (fail-safe)');
  const endingKept = m.morality.mergeMoralityStates(
    { ...a, endingId: 'rebind-together' }, { ...b, endingId: 'kaels-bargain' });
  check(endingKept.endingId === 'rebind-together', 'recorded ending never rewritten by merge');
  // Future morality schema inside a readable document: fail-closed.
  const s2 = fakeStorage();
  m.writeUnifiedSection(s2, 'morality', { version: 99, score: 100, log: [] });
  const before = s2.map.get(m.UNIFIED_STORE_KEY);
  check(m.morality.loadMoralityState(s2).score === 0, 'future morality schema defaults in memory');
  m.morality.saveMoralityState(s2, a);
  check(s2.map.get(m.UNIFIED_STORE_KEY) === before, 'future morality schema never overwritten');
}

// --- Legacy migration: story save + older/tombstone/future guards ----------
{
  const s = fakeStorage({
    five_sleeves_story_save_v2: JSON.stringify({ level: 4, coins: 30, savedAt: 1000 }),
  });
  const loaded = m.loadStorySave(s);
  check(loaded.level === 4 && !s.map.has('five_sleeves_story_save_v2'),
    'legacy story save migrates, legacy key removed');
  const older = m.writeStorySave(s, { level: 2, savedAt: 500 });
  check(!older.ok && m.loadStorySave(s).level === 4,
    'older checkpoint never overwrites newer save');
  const newer = m.writeStorySave(s, { level: 5, savedAt: 2000, version: 3 });
  check(newer.ok && m.loadStorySave(s).level === 5, 'newer checkpoint writes');
  const restored = m.writeStorySave(s, { level: 2, savedAt: 500 }, { force: true });
  check(restored.ok && m.loadStorySave(s).level === 2,
    'explicit slot restore forces older checkpoint');
  m.clearStorySave(s);
  check(m.loadStorySave(s) === null && !m.hasStorySave(s), 'reset tombstones the save');
  const resurrect = m.writeStorySave(s, { level: 9, savedAt: 100 });
  check(!resurrect.ok && m.loadStorySave(s) === null,
    'older copy cannot resurrect a tombstoned save');
  const s2 = fakeStorage();
  m.writeStorySave(s2, { level: 7, savedAt: 1000, version: 99 }, { force: true });
  const refused = m.writeStorySave(s2, { level: 1, savedAt: 2000, version: 3 });
  check(!refused.ok && refused.futureSave && m.loadStorySave(s2).level === 7,
    'future-schema story save fail-closed');
}

// --- Legacy migration: settings (presentation/bindings/fps) ----------------
{
  const s = fakeStorage({
    'sleeves-threejs.presentation.v1': JSON.stringify({ musicVolume: 0.3, locale: 'en', fpsCap: 30, quality: 'sharp', renderScale: 0.7 }),
    'sleeves-threejs.bindings.v1': JSON.stringify({ keyboard: { attack: ['KeyF'] }, gamepad: {} }),
    'sleeves-threejs.fps.v1': JSON.stringify({ fpsCap: 120, showFpsCounter: true, quality: 'sharp', renderScale: 0.85 }),
  });
  const settings = m.presentation.loadSettings(s);
  check(settings.musicVolume === 0.3 && settings.fpsCap === 30, 'legacy presentation settings migrate');
  check(!s.map.has('sleeves-threejs.presentation.v1'), 'legacy presentation key removed');
  const bindings = m.bindings.loadBindings(s);
  check(bindings.keyboard.attack.join() === 'KeyF' && !s.map.has('sleeves-threejs.bindings.v1'),
    'legacy bindings migrate, key removed');
  const fps = m.fps.loadFpsSettings(s);
  check(fps.fpsCap === 120 && !s.map.has('sleeves-threejs.fps.v1'), 'legacy FPS settings migrate, key removed');
  const sections = m.unifiedStoreStatus(s).sections;
  check(sections.join() === 'settings.presentation,settings.bindings,settings.fps',
    'all three settings sections in the one document');
  // Stale settings copy refused, newer returned.
  const loaded = m.presentation.loadSettingsWithRevision(s);
  const saved = m.presentation.saveSettingsWithRevision(
    { ...loaded.settings, musicVolume: 0.9 }, { storage: s, baseRevision: loaded.revision });
  check(saved.persisted && saved.revision === loaded.revision + 1, 'settings save bumps revision');
  const staleSave = m.presentation.saveSettingsWithRevision(
    { ...loaded.settings, musicVolume: 0.1 }, { storage: s, baseRevision: loaded.revision });
  check(staleSave.stale && staleSave.settings.musicVolume === 0.9,
    'stale settings copy refused, newer settings returned');
  const staleBindings = m.bindings.saveBindings(s, m.bindings.defaultBindings(), { baseRevision: 0 });
  check(staleBindings.keyboard.attack.join() === 'KeyF',
    'stale bindings copy refused, newer bindings returned');
}

// --- World deed auto-recording ---------------------------------------------
{
  const ids = m.worldDeeds.WORLD_DEED_EVENTS.map((e) => e.id).join();
  check(ids === 'tower-stabilised,settlement-threats-cleared,holding-patrol-complete,'
    + 'four-pylons-aligned,caravan-delivery,companion-revived,sensei-yield-honoured,'
    + 'peer-gift-given,peer-gift-received,spirit-coerced-cast',
  'world deed catalogue exact');
  check(m.worldDeeds.WORLD_DEED_EVENTS.every((e) => m.morality.moralityAction(e.actionId)),
    'every world deed maps to a catalogue action (identical 3D catalogue)');
  let state = m.morality.emptyMoralityState();
  let r = m.worldDeeds.recordWorldDeed(state, 'tower-stabilised', 'tower-01', { at: 1 });
  check(r.ok && r.delta === 10 && r.state.score === 10 && /Deed recorded/.test(r.notice),
    'tower stabilised auto-records protect-settlement +10');
  state = r.state;
  r = m.worldDeeds.recordWorldDeed(state, 'tower-stabilised', 'tower-01', { at: 2 });
  check(!r.ok && r.reason === 'duplicate' && r.state.score === 10,
    'world deed idempotent on replay');
  r = m.worldDeeds.recordWorldDeed(state, 'no-such-event', 'x');
  check(!r.ok && r.reason === 'unknown-event' && r.state.score === 10,
    'unknown world event records nothing, state preserved');
  r = m.worldDeeds.recordWorldDeed(state, 'caravan-delivery',
    m.worldDeeds.caravanDeedScope('dark', 10), { at: 3 });
  check(r.ok && r.delta === 5, 'Dark-spoke caravan delivery is a deed (region route, no domain)');
  const sameWeek = m.worldDeeds.recordWorldDeed(r.state, 'caravan-delivery',
    m.worldDeeds.caravanDeedScope('dark', 13), { at: 4 });
  check(!sameWeek.ok, 'caravan deed capped once per spoke per week (anti-farm)');
  const nextWeek = m.worldDeeds.recordWorldDeed(r.state, 'caravan-delivery',
    m.worldDeeds.caravanDeedScope('dark', 17), { at: 5 });
  check(nextWeek.ok, 'caravan deed records again next week');
  const coerced = m.worldDeeds.recordWorldDeed(state, 'spirit-coerced-cast',
    m.worldDeeds.worldDeedDayScope('wind', 86_400_000), { at: 6 });
  check(coerced.ok && coerced.delta === -12
    && m.morality.spiritConsentStatus(coerced.state, 'wind') === 'withdrawn',
  'coerced cast records dark deed and withdraws consent');
  const s = fakeStorage();
  const stored = m.worldDeeds.recordWorldDeedToStorage(s, 'companion-revived', 'korb:day-1');
  check(stored.ok && m.morality.loadMoralityState(s).score === 6,
    'world deed persists through unified store');
  const giftScope = m.worldDeeds.peerGiftDeedScope('peer-gift-abc123');
  check(giftScope === 'peer-gift-abc123'
    && m.worldDeeds.peerGiftDeedScope('bad id!') === null
    && m.worldDeeds.peerGiftDeedScope('x'.repeat(80)) === null
    && m.worldDeeds.peerGiftDeedScope(42) === null,
  'peer gift deed scope is entry id only, malformed fails closed');
  let giftState = m.morality.emptyMoralityState();
  let gr = m.worldDeeds.recordWorldDeed(giftState, 'peer-gift-given', giftScope, { at: 1 });
  check(gr.ok && gr.delta === 3 && gr.state.score === 3,
    'host-confirmed peer gift given auto-records +3');
  gr = m.worldDeeds.recordWorldDeed(gr.state, 'peer-gift-given', giftScope, { at: 2 });
  check(!gr.ok && gr.state.score === 3, 'same gift entry never double-records');
  gr = m.worldDeeds.recordWorldDeed(gr.state, 'peer-gift-received', giftScope, { at: 3 });
  check(gr.ok && gr.delta === 1 && gr.state.score === 4,
    'newly received peer gift auto-records +1');
  check(src('src/components/GuildSocial.tsx').includes("recordGiftDeed('peer-gift-given'")
    && src('src/components/GuildSocial.tsx').includes("recordGiftDeed('peer-gift-received'")
    && src('src/game/peerCoop.ts').includes('entryId: entry.id'),
  'peer gift deeds wired to host receipt / new entry, not the click');
  check(src('src/game/FiveSleevesEngine.ts').includes("autoRecordDeed('tower-stabilised'")
    && src('src/game/FiveSleevesEngine.ts').includes("autoRecordDeed('caravan-delivery'")
    && src('src/game/FiveSleevesEngine.ts').includes("autoRecordDeed('spirit-coerced-cast'")
    && src('src/game/FiveSleevesEngine.ts').includes("autoRecordDeed('companion-revived'")
    && src('src/game/FiveSleevesEngine.ts').includes("autoRecordDeed('sensei-yield-honoured'"),
  'engine auto-records deeds at real world occurrences');
}

// --- Ending resolver + final scenes -----------------------------------------
{
  const deeds = (actionId, count, prefix) => {
    let st = m.morality.emptyMoralityState();
    for (let i = 0; i < count; i += 1) {
      st = m.morality.applyMoralityAction(st, actionId, { instanceId: `${prefix}:${i}` }).state;
    }
    return st;
  };
  const gated = m.endings.resolveFinalEnding(deeds('protect-settlement', 3, 'g'),
    { towerStabilized: false });
  check(!gated.ok && gated.reason === 'tower-not-stabilised' && gated.scene === null,
    'finale fail-closed before Tower 01 stabilised');
  const light = m.endings.resolveFinalEnding(deeds('protect-settlement', 3, 'l'),
    { towerStabilized: true, finalChoice: 'refuse-kael' });
  check(light.ok && light.ending.id === 'rebind-together'
    && light.scene.id === 'scene-ending-rebind-together',
  'light deeds + refuse -> Rebind Together scene');
  const neutral = m.endings.resolveFinalEnding(m.morality.emptyMoralityState(),
    { towerStabilized: true });
  check(neutral.ending.id === 'uneasy-rebind' && neutral.scene, 'neutral -> Uneasy Rebind scene');
  const feared = m.endings.resolveFinalEnding(deeds('extort-traveller', 3, 'f'),
    { towerStabilized: true });
  check(feared.ending.id === 'rebind-by-fear' && feared.scene, 'feared -> Rebind by Fear scene');
  const bargain = m.endings.resolveFinalEnding(deeds('protect-settlement', 3, 'b'),
    { towerStabilized: true, finalChoice: 'accept-kael', at: 9 });
  check(bargain.ending.id === 'kaels-bargain' && bargain.state.score === 15
    && bargain.state.kaelTemptation.accepted === 1,
  'accept final offer applies -15 deed once and resolves bargain ending');
  const redemption = m.endings.resolveFinalEnding(deeds('steal-supplies', 2, 'r'),
    { towerStabilized: true, finalChoice: 'refuse-kael', at: 9 });
  check(redemption.ending.id === 'redemption' && redemption.state.score === -5,
    'refuse final offer applies +7 and resolves redemption');
  const again = m.endings.resolveFinalEnding(bargain.state,
    { towerStabilized: true, finalChoice: 'refuse-kael' });
  check(again.alreadyRecorded && again.ending.id === 'kaels-bargain',
    'first recorded ending wins, never rewritten');
  check(m.endings.ENDING_SCENES.length === 5
    && m.endings.ENDING_SCENES.every((scene) => scene.skippable && scene.lines.length >= 3),
  'five final scenes, skippable, staged lines');
  const allScenes = [...m.scenes.STORY_SCENES, m.endings.FINAL_OFFER_SCENE, ...m.endings.ENDING_SCENES];
  check(m.scenes.validateStoryScenes(allScenes).length === 0,
    'story + finale + ending scenes validate (Cipher/Kael post-tower only)');
  check(m.scenes.SPEAKERS.kael.roleLabel.includes('Kael only')
    && m.scenes.SPEAKERS.cipher.roleLabel.includes('Ajaye only')
    && !m.scenes.SPEAKERS.kael.selectable && !m.scenes.SPEAKERS.cipher.selectable,
  'Dark Kael-only, Cipher Ajaye-only, neither selectable');
  const finaleText = JSON.stringify([m.endings.FINAL_OFFER_SCENE, ...m.endings.ENDING_SCENES]);
  check(/Dark stays mine/.test(finaleText) && /bonded to you alone/.test(finaleText)
    && !/dark domain|cipher domain/i.test(finaleText),
  'final scenes keep canon: no Dark/Cipher grant, no fifth domain');
  check(light.ending.grantsDark === false && light.ending.grantsCipher === false
    && bargain.ending.grantsDark === false && bargain.ending.grantsCipher === false,
  'no ending grants Dark or Cipher');
  check(src('src/components/MoralityPanel.tsx').includes('resolveFinalEnding')
    && src('src/App.tsx').includes('onPlayScene')
    && src('src/game/FiveSleevesEngine.ts').includes('resolveFinalEnding'),
  'finale wired: panel resolver, App scene playback, engine ending');
}

// --- Save bundle: unified slot + legacy conversion + fail-closed ------------
{
  const s = fakeStorage();
  m.morality.saveMoralityState(s, m.morality.applyMoralityAction(
    m.morality.emptyMoralityState(), 'help-stranger', { instanceId: 'bundle:1' }).state);
  m.writeStorySave(s, { level: 6, savedAt: 3000, version: 3 });
  const { bundle, included } = m.transfer.collectSaveBundle(s);
  check(included.some((label) => label.includes('unified'))
    && bundle.entries[m.UNIFIED_STORE_KEY],
  'export bundle carries the unified document');
  const target = fakeStorage();
  const applied = m.transfer.applySaveBundle(target, bundle);
  check(applied.ok && m.morality.loadMoralityState(target).score === 6
    && m.loadStorySave(target).level === 6,
  'import applies morality + save sections');
  // Legacy bundle (pre-unified) converts story/settings into sections.
  const legacyEntries = {
    five_sleeves_story_save_v2: JSON.stringify({ level: 3, savedAt: 100 }),
    'sleeves-threejs.presentation.v1': JSON.stringify({ musicVolume: 0.4, locale: 'en' }),
  };
  const legacyBundle = {
    format: m.transfer.SAVE_BUNDLE_FORMAT, version: m.transfer.SAVE_BUNDLE_VERSION,
    exportedAt: '', entries: legacyEntries,
    checksum: m.transfer.saveChecksum(legacyEntries),
  };
  const parsed = m.transfer.parseSaveBundle(JSON.stringify(legacyBundle));
  check(parsed.ok, 'legacy bundle still parses');
  const legacyTarget = fakeStorage();
  const legacyApplied = m.transfer.applySaveBundle(legacyTarget, parsed.bundle);
  check(legacyApplied.ok && m.loadStorySave(legacyTarget).level === 3
    && m.presentation.loadSettings(legacyTarget).musicVolume === 0.4
    && !legacyTarget.map.has('five_sleeves_story_save_v2'),
  'legacy bundle entries convert into unified sections');
  // Fail-closed: corrupt existing unified document refuses import.
  const corruptTarget = fakeStorage({ [m.UNIFIED_STORE_KEY]: '{broken' });
  const refused = m.transfer.applySaveBundle(corruptTarget, bundle);
  check(!refused.ok && corruptTarget.map.get(m.UNIFIED_STORE_KEY) === '{broken',
    'import refuses over corrupt unified document, untouched');
}

console.log(`check-unified-store: ${n} checks passed`);

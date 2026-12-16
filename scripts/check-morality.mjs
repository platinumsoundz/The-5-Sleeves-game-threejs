#!/usr/bin/env node
// Morality slice checks — exact parity with The-5-Sleeves-3D
// test/morality.test.js: same ids, deltas, bands, NPC prices, spirit
// consent, Kael temptation, endings, universal UI rows, Ajaye-granted
// scanner, four-element creation and legacy Dark migration.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-morality-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/morality.ts';`,
  `export * as profiles from '${root}/src/game/operativeProfiles.ts';`,
  `export * as scan from '${root}/src/game/scanReadout.ts';`,
  `export * as cipher from '${root}/src/game/cipherPresence.ts';`,
  `export * as armour from '${root}/src/game/armourAccessories.ts';`,
  `export * as field from '${root}/src/game/fieldTools.ts';`,
  `export * as gather from '${root}/src/game/gathering.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const throws = (fn, msg) => { let t = false; try { fn(); } catch { t = true; } check(t, msg); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const fakeStorage = () => {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};
const deeds = (actionId, count, prefix) => {
  let state = m.emptyMoralityState();
  for (let i = 0; i < count; i += 1) {
    state = m.applyMoralityAction(state, actionId, { instanceId: `${prefix}:${i}` }).state;
  }
  return state;
};

// Canon
check(m.SELECTABLE_ELEMENTS.join() === 'wind,water,earth,fire', 'four selectable elements');
check(m.profiles.PLAYABLE_SLEEVE_DOMAINS.join() === 'wind,water,earth,fire', 'profile domains four only');
check(!m.isSelectableElement('dark') && !m.isSelectableElement('cipher'), 'Dark/Cipher not selectable');
check(m.SPIRIT_AI_HOLDERS.dark.holderId === 'kael' && m.SPIRIT_AI_HOLDERS.cipher.holderId === 'ajaye'
  && !m.SPIRIT_AI_HOLDERS.dark.selectable && !m.SPIRIT_AI_HOLDERS.cipher.selectable,
'Dark Kael only, Cipher Ajaye only, spirit-AI');
for (const bad of ['dark', 'cipher']) {
  throws(() => m.profiles.createOperativeProfile({
    id: 'op-x', displayName: 'Test Op', sleeveDomain: bad, createdAt: 1,
  }), `creating ${bad} operative throws`);
}
throws(() => m.profiles.unlockRareDarkness(), 'Rare Darkness unlock refuses operatives');

// Deeds / choices
check(m.MORALITY_ACTIONS.find((r) => r.id === 'protect-settlement').delta === 10, 'protect +10');
check(m.MORALITY_ACTIONS.find((r) => r.id === 'accept-kael-bargain').delta === -15, 'bargain -15');
check(m.MORALITY_ACTIONS.find((r) => r.id === 'gift-given').delta === 3
  && m.MORALITY_ACTIONS.find((r) => r.id === 'gift-received').delta === 1
  && m.MORALITY_ACTIONS.find((r) => r.id === 'steal-supplies').delta === -6,
'gift +3/+1, steal -6 (choice-only, no theft system)');
let r = m.applyMoralityAction(m.emptyMoralityState(), 'help-stranger', { instanceId: 'a:1' });
check(r.ok && r.state.score === 6, 'light deed +6');
r = m.applyMoralityAction(r.state, 'help-stranger', { instanceId: 'a:1' });
check(!r.ok && r.reason === 'duplicate' && r.state.score === 6, 'deed idempotent');
check(deeds('protect-settlement', 20, 'l').score === 100, 'score clamps +100');
check(deeds('sell-out-ally', 20, 'd').score === -100, 'score clamps -100');
const forged = m.sanitizeMoralityState({
  score: 100, cipherBond: true,
  log: [{ instanceId: 'x:1', actionId: 'steal-supplies', delta: 999 }],
});
check(forged.score === 0 && !('cipherBond' in forged), 'forged score/bond dropped');
check(m.MORALITY_CHOICES.map((c) => c.id).join()
  === 'roadside-cache,defeated-raider,settlement-tithe,spirit-plea,kael-offer', 'choice catalogue exact');
r = m.applyMoralityChoice(m.emptyMoralityState(), 'roadside-cache', 'share', { instanceId: 'choice:roadside-cache' });
check(r.state.score === 6 && /honesty/.test(r.consequence), 'choice light option');
check(!m.applyMoralityChoice(r.state, 'roadside-cache', 'empty-it', { instanceId: 'choice:roadside-cache' }).ok,
  'choice resolves once');
check(m.applyMoralityChoice(m.emptyMoralityState(), 'settlement-tithe', 'trade-fair',
  { instanceId: 'choice:tithe' }).state.score === 0, 'neutral option real');

// Anime beats
check(m.MORALITY_BEATS.map((b) => b.id).join()
  === 'beat-roadside-cache,beat-defeated-raider,beat-settlement-tithe,beat-spirit-plea,beat-kael-offer',
'anime beat catalogue exact');
check(m.MORALITY_BEATS.every((b) => b.panels.length === 3 && b.questAnchor && b.setting
  && b.panels.every((panel) => panel.shot && panel.speaker && panel.line)),
'every beat staged: 3 panels, quest anchor, setting');
check(/Dark stays mine/.test(m.MORALITY_BEATS.find((b) => b.id === 'beat-kael-offer').panels[0].line),
  'Kael beat never offers Dark');
let nextBeat = m.nextMoralityBeat(m.emptyMoralityState());
check(nextBeat.beat.id === 'beat-roadside-cache', 'first beat is roadside cache');
const played = m.resolveMoralityBeat(m.emptyMoralityState(), nextBeat.beat.id, 'share');
check(played.ok && played.state.score === 6, 'beat plays choice +6');
nextBeat = m.nextMoralityBeat(played.state);
check(nextBeat.beat.id === 'beat-defeated-raider', 'next beat advances');
check(!m.resolveMoralityBeat(played.state, 'beat-roadside-cache', 'empty-it').ok, 'beat exactly once');
check(m.resolveMoralityBeat(played.state, 'beat-nope', 'share').reason === 'unknown-beat', 'unknown beat refused');
check(src('src/components/MoralityPanel.tsx').includes('nextMoralityBeat')
  && src('src/components/MoralityPanel.tsx').includes('Anime beat dialogue'),
'panel plays anime beat dialogue');

// Bands / NPC prices
check(m.moralityBand(60).id === 'radiant' && m.moralityBand(25).id === 'trusted'
  && m.moralityBand(0).id === 'neutral' && m.moralityBand(-25).id === 'feared'
  && m.moralityBand(-60).id === 'dreaded', 'bands exact');
const radiant = deeds('protect-settlement', 6, 'r');
const dreaded = deeds('sell-out-ally', 5, 'dr');
// Settlement = 2D server formula exactly (continuous): +60 x0.91/x1.06, -60 x1.12.
check(m.moralityPrice(100, radiant, { npcKind: 'settlement', side: 'buy' }) === 91, 'radiant buy 91 (2D)');
check(m.moralityPrice(100, radiant, { npcKind: 'settlement', side: 'sell' }) === 106, 'radiant sell 106 (2D)');
check(m.moralityPrice(100, dreaded, { npcKind: 'settlement', side: 'buy' }) === 112, 'dreaded buy 112 (2D)');
check([[100, 0.85, 1.1], [60, 0.91, 1.06], [25, 0.9625, 1.025], [0, 1, 1],
  [-25, 1.05, 0.9625], [-60, 1.12, 0.91], [-100, 1.2, 0.85]]
  .every(([score, buy, sell]) => m.moralityReputationMultiplier(score, 'buy') === buy
    && m.moralityReputationMultiplier(score, 'sell') === sell),
'exact 2D reputation table');
check(m.moralityPrice(100, dreaded, { npcKind: 'black-market', side: 'buy' }) === 85, 'fence buy 85');
check(m.moralityPrice(100, m.emptyMoralityState()) === 100, 'neutral price standard');

// Spirit consent
check(m.requestSpiritConsent(m.emptyMoralityState(), { spiritId: 'dark', holderId: 'operative-1' }).reason
  === 'reserved-holder', 'Dark consent reserved for Kael');
check(m.requestSpiritConsent(m.emptyMoralityState(), { spiritId: 'dark', holderId: 'kael' }).granted,
  'Kael Dark consent');
check(!m.requestSpiritConsent(m.emptyMoralityState(), { spiritId: 'cipher', holderId: 'operative-1' }).granted,
  'Cipher consent reserved for Ajaye');
check(m.requestSpiritConsent(m.emptyMoralityState(), { spiritId: 'cipher', holderId: 'ajaye' }).granted,
  'Ajaye Cipher consent');
const feared = deeds('extort-traveller', 3, 'f');
check(m.requestSpiritConsent(feared, { spiritId: 'wind' }).reason === 'spirit-wary', 'feared wary');
check(m.requestSpiritConsent(feared, { spiritId: 'wind', purpose: 'essential' }).granted, 'essential allowed feared');
check(m.requestSpiritConsent(dreaded, { spiritId: 'fire', purpose: 'essential' }).reason === 'spirit-refuses',
  'dreaded refused');
const coerced = m.applyMoralityAction(m.emptyMoralityState(), 'coerce-spirit', { instanceId: 'coerce:1' }).state;
check(m.spiritConsentStatus(coerced, 'wind') === 'withdrawn', 'coercion withdraws consent');
check(m.requestSpiritConsent(coerced, { spiritId: 'wind' }).reason === 'consent-withdrawn',
  'withdrawn consent held until trust rebuilt');
// Spirit-consent reader parity (3D test/morality.test.js): withheld
// closes only optional surfaces; essentials always open, no soft-lock.
check(m.CONSENT_GATED_SURFACES.join() === 'ability-advanced,shop-premium,quest-bonus'
  && m.CONSENT_OPEN_SURFACES.join() === 'ability-basic,shop-essential,quest-core',
'consent surfaces exact');
check(m.CONSENT_GATED_SURFACES.every((surface) => {
  const gate = m.spiritConsentGate(coerced, surface, { element: 'wind' });
  return !gate.allowed && gate.consent === 'withheld' && !gate.softLocksProgress
    && gate.willTrade && gate.creditsMoved === 0 && !gate.paidBalance;
}), 'withheld closes optional surfaces only');
check([...m.CONSENT_OPEN_SURFACES, 'typo-surface'].every((surface) =>
  m.spiritConsentGate(coerced, surface, { element: 'wind' }).allowed
  && m.spiritConsentGate(dreaded, surface).allowed),
'essentials always open, even dreaded');
check(!m.spiritConsentGate(feared, 'ability-advanced', { element: 'wind' }).allowed
  && m.spiritConsentGate(m.emptyMoralityState(), 'ability-advanced',
    { element: 'wind' }).allowed,
'feared score withholds non-essential consent');
const waterOut = m.withdrawSpiritConsent(m.emptyMoralityState(), 'water').state;
check(m.spiritConsentGate(waterOut, 'ability-advanced', { element: 'wind' }).allowed
  && !m.spiritConsentGate(waterOut, 'ability-advanced', { element: 'water' }).allowed
  && m.spiritConsentGate(waterOut, 'ability-advanced').allowed,
'one spirit withdrawal gates only its operative');
check(m.spiritConsentGate(coerced, 'ability-advanced', { element: 'dark' }).element === null
  && !m.spiritConsentGate(coerced, 'ability-advanced', { element: 'dark' }).allowed,
'Dark never an operative element, unanimous withdrawal withholds');
// Atonement + Kael-accept withdrawal + no re-ask bypass.
const askedAgain = m.requestSpiritConsent(coerced, { spiritId: 'wind' });
check(m.spiritConsentStatus(askedAgain.state, 'wind') === 'withdrawn'
  && m.requestSpiritConsent(askedAgain.state, { spiritId: 'wind' }).reason
    === 'consent-withdrawn',
're-asking never launders withdrawn into denied');
const atoned = m.applyMoralityAction(coerced, 'help-stranger',
  { instanceId: 'atone-light:1' }).state;
check(m.spiritConsentStatus(atoned, 'wind') === 'granted'
  && m.spiritConsentGate(atoned, 'ability-advanced', { element: 'wind' }).allowed,
'light deed restores withheld consent');
const kaelAccepted = m.resolveKaelTemptation(
  deeds('steal-supplies', 2, 'gate-t'), 'gate-beat', true).state;
check(m.spiritConsentStatus(kaelAccepted, 'fire') === 'withdrawn'
  && !m.spiritConsentGate(kaelAccepted, 'quest-bonus', { element: 'fire' }).allowed
  && m.spiritConsentGate(kaelAccepted, 'quest-core', { element: 'fire' }).allowed,
'Kael accept withdraws consent, core quest stays open');

// Kael temptation / endings
check(m.kaelTemptationOffer(m.emptyMoralityState(), 'beat-1') === null, 'no temptation when clean');
const tempted = deeds('steal-supplies', 2, 't');
const offer = m.kaelTemptationOffer(tempted, 'beat-1');
check(offer.grantsDark === false && offer.acceptDelta === -15 && offer.refuseDelta === 7, 'offer exact, no Dark grant');
const refused = m.resolveKaelTemptation(tempted, 'beat-1', false);
check(refused.state.score === -5 && refused.state.kaelTemptation.refused === 1, 'refuse +7');
check(m.kaelTemptationOffer(refused.state, 'beat-1') === null, 'offer once per beat');
const accepted = m.resolveKaelTemptation(tempted, 'beat-1', true);
check(accepted.state.score === -27 && accepted.state.kaelTemptation.accepted === 1, 'accept -15');
check(m.MORALITY_ENDINGS.map((e) => e.id).join()
  === 'rebind-together,uneasy-rebind,rebind-by-fear,kaels-bargain,redemption', 'endings exact');
check(m.resolveEnding(deeds('protect-settlement', 3, 'e1')).id === 'rebind-together', 'light ending');
check(m.resolveEnding(m.emptyMoralityState()).id === 'uneasy-rebind', 'neutral ending');
check(m.resolveEnding(deeds('extort-traveller', 3, 'e2')).id === 'rebind-by-fear', 'feared ending');
const bargain = m.resolveEnding(m.emptyMoralityState(), { finalChoice: 'accept-kael' });
check(bargain.id === 'kaels-bargain' && !bargain.grantsDark && !bargain.grantsCipher, 'bargain ending grants neither');
check(m.resolveEnding(deeds('steal-supplies', 2, 'e3'), { finalChoice: 'refuse-kael' }).id === 'redemption',
  'redemption ending');

// Universal UI
const view = m.moralityUiView(deeds('help-stranger', 1, 'ui'));
check(view.title === 'Morality' && view.score === 6 && view.meterPercent === 53
  && view.minTargetPx === 44, 'UI view meter/target exact');
check(view.rows.map((row) => row.id).join()
  === 'band,path,next-band,deeds,npc-prices,npc-line,spirit-consent,kael-temptation,ending', 'UI rows exact order');
check(/Dark is Kael/.test(view.canonLine) && view.inputHints.length === 4, 'UI canon + input hints');
check(src('src/components/PauseMenu.tsx').includes('MoralityPanel'), 'pause wires MoralityPanel');
check(src('src/components/MoralityPanel.tsx').includes('moralityUiView'), 'panel renders universal view');
check(!src('src/components/CharacterStudio.tsx').includes("value: 'dark'")
  && src('src/components/CharacterStudio.tsx').includes('Reselect'), 'studio four-element + reselect UI');

// Scanner Ajaye-granted only
const grant = m.createAjayeScannerGrant({ grantedToId: 'operative-1' });
check(m.validateAjayeScannerGrant(grant, 'operative-1'), 'Ajaye grant validates for holder');
check(!m.validateAjayeScannerGrant(grant, 'operative-2'), 'grant holder-bound');
check(!m.validateAjayeScannerGrant({ ...grant, grantedBy: 'operative-1' }, 'operative-1'), 'forged grantor refused');
check(!m.validateAjayeScannerGrant({ ...grant, cipherBond: true }, 'operative-1'), 'bond-claiming grant refused');
check(m.cipher.canUseCipherScan({ scannerGrant: grant, holderId: 'operative-1', aiming: true, target: {} }),
  'scan gate opens with Ajaye grant');
check(!m.cipher.canUseCipherScan({ aiming: true, target: {} }), 'scan gate closed without grant');
const enemy = {
  id: 'raider', name: 'RAIDER', state: { hp: 5, maxHp: 10 }, ai: {},
};
check(m.scan.evaluateScan(enemy, { distanceMetres: 5 }).reason === 'ajaye-grant-required',
  'evaluateScan refuses without grant');
check(m.scan.evaluateScan(enemy, {
  scannerGrant: grant, holderId: 'operative-1', distanceMetres: 5, nowMs: 1000,
}).ok, 'evaluateScan succeeds with Ajaye grant');
check(JSON.stringify(m.stripPlayerCipherBond({ cipherBond: true, keep: 1 })) === '{"keep":1}',
  'player bond stripped');

// Legacy Dark migration preserves save, reselect four
const base = m.profiles.createOperativeProfile({
  id: 'op-legacy', displayName: 'Legacy Op', sleeveDomain: 'wind', createdAt: 100,
});
const legacy = {
  ...base, sleeveDomain: 'dark', rareDarknessUnlocked: true, cipherBond: true,
  progression: { level: 5, xp: 10, credits: 777 }, sleeveAwarded: true, updatedAt: 200,
};
const migrated = m.profiles.migrateLegacyDarkProfile(legacy);
check(migrated.sleeveDomain === null && m.profiles.operativeNeedsElementReselect(migrated)
  && !m.profiles.isOperativePlayable(migrated) && m.profiles.validateOperativeProfile(migrated),
'migration parks legacy Dark valid-but-unplayable');
check(migrated.progression.credits === 777 && migrated.sleeveAwarded === true
  && migrated.rareDarknessUnlocked === false && !('cipherBond' in migrated),
'migration preserves save, strips flags');
for (const element of m.profiles.PLAYABLE_SLEEVE_DOMAINS) {
  const reselected = m.profiles.reselectOperativeElement(migrated, element, 300);
  check(reselected.sleeveDomain === element && m.profiles.isOperativePlayable(reselected)
    && reselected.progression.credits === 777, `reselect ${element} preserves save`);
}
throws(() => m.profiles.reselectOperativeElement(migrated, 'dark', 300), 'reselect Dark throws');
throws(() => m.profiles.reselectOperativeElement(migrated, 'cipher', 300), 'reselect Cipher throws');
const storage = fakeStorage();
storage.setItem(m.profiles.OPERATIVE_PROFILE_INDEX_KEY, JSON.stringify([legacy]));
storage.setItem(m.profiles.ACTIVE_OPERATIVE_PROFILE_KEY, 'op-legacy');
const loaded = m.profiles.loadOperativeProfiles(storage);
check(loaded.length === 1 && m.profiles.operativeNeedsElementReselect(loaded[0]),
  'store loads legacy Dark parked, not dropped');
m.profiles.saveOperativeProfile(storage, m.profiles.reselectOperativeElement(loaded[0], 'water', 400));
const after = m.profiles.loadOperativeProfiles(storage);
check(after[0].sleeveDomain === 'water' && after[0].progression.credits === 777,
  'reselect persists, credits preserved');

// Persistence (unified store section; legacy key migrates once)
const store2 = fakeStorage();
m.saveMoralityState(store2, deeds('spare-defeated', 2, 'p'));
check(m.loadMoralityState(store2).score === 16
  && store2.map.has('five-sleeves.unified-store.v1')
  && !store2.map.has(m.MORALITY_STORAGE_KEY),
'morality persistence round-trip via unified store');
store2.setItem('five-sleeves.unified-store.v1', '{broken');
check(m.loadMoralityState(store2).score === 0
  && store2.map.get('five-sleeves.unified-store.v1') === '{broken',
'corrupt unified storage fail-closed, untouched');

const hostLinks = readFileSync(join(root, 'src/game/hostLinks.ts'), 'utf8');
check(/guild-world\.vercel\.app/.test(hostLinks)
  && /playfield-home\.vercel\.app/.test(hostLinks)
  && /smarthub-home\.vercel\.app/.test(hostLinks)
  && !/smarthub\.eu\.org/.test(hostLinks), 'canonical ecosystem links');
const panel = readFileSync(join(root, 'src/components/HostLinksPanel.tsx'), 'utf8');
check(/ECOSYSTEM_LINKS\.map/.test(panel) && /data-ecosystem-link/.test(panel),
  'ecosystem links rendered in Host Links panel');

const title = readFileSync(join(root, 'src/components/TitleScreen.tsx'), 'utf8');
check(title.includes('loadMoralityState') && title.includes('moralityUiView')
  && title.includes('Morality:') && title.includes('Pause → Morality'),
  'title shows read-only morality standing linked to Pause tab');
check(!/recordMorality|resolveMoralityBeat|resolveKaelTemptation/.test(title),
  'title morality summary records no deed/choice');
check(!title.includes('preview otherwise') && !src('src/components/PauseMenu.tsx').includes('preview otherwise'),
  'no stale Guild preview wording on title/pause');

// Exactly-once beyond log pruning: seen ledger + archived totals
let flooded = m.resolveMoralityBeat(m.emptyMoralityState(), 'beat-roadside-cache', 'share').state;
for (let i = 0; i < 220; i += 1) {
  flooded = m.applyMoralityAction(flooded, 'gift-received', { instanceId: `flood:${i}` }).state;
}
check(flooded.log.length === 200 && flooded.seenInstanceIds.length > 200
  && flooded.seenInstanceIds.length <= m.MORALITY_SEEN_LIMIT
  && flooded.archived.deeds >= 21, 'seen ledger + archived survive log pruning');
check(flooded.score === 100 && m.moralityUiView(flooded).lightDeeds === 221,
  'score/counts include pruned deeds');
check(!m.applyMoralityAction(flooded, 'gift-received', { instanceId: 'flood:0' }).ok
  && !m.resolveMoralityBeat(flooded, 'beat-roadside-cache', 'empty-it').ok
  && m.nextMoralityBeat(flooded)?.beat.id !== 'beat-roadside-cache',
  'pruned deed/beat replay records nothing, beat not re-offered');
const forgedArchived = m.sanitizeMoralityState({
  score: 100, log: [],
  archived: { score: 100, lightDeeds: 9, darkDeeds: 0, deeds: 9, kaelAccepted: 0, kaelRefused: 0, finalKael: 'refused' },
});
check(forgedArchived.score === 0 && forgedArchived.archived.deeds === 0,
  'bare forged archived/score with no ledger dropped');
// Merge keeps ledger/archived (stored lineage wins, no double count)
const mergedFlood = m.mergeMoralityStates(flooded, deeds('help-stranger', 1, 'other'));
check(mergedFlood.seenInstanceIds.includes('flood:0')
  && !m.applyMoralityAction(mergedFlood, 'gift-received', { instanceId: 'flood:0' }).ok,
  'merge preserves seen ledger exactly-once');
// Standing parity descriptor
const fearedStanding = m.moralityStanding(deeds('steal-supplies', 6, 'st'), { region: 'dark' });
check(fearedStanding.branchId === 'feared-path' && fearedStanding.alignment === 'dark-leaning'
  && fearedStanding.region === 'dark-region' && fearedStanding.willTrade === true
  && fearedStanding.grantsPower === false && fearedStanding.darkIdentity === false
  && fearedStanding.darkHolder === 'kael' && fearedStanding.cipherHolder === 'ajaye'
  && fearedStanding.nextBandUp.pointsNeeded === 12
  && fearedStanding.endingId === 'rebind-by-fear' && fearedStanding.darkDeeds === 6,
  'standing parity: branch/alignment/next-band/ending/Dark region');
check(/region here, never a domain/.test(fearedStanding.worldReaction),
  'Dark region reaction states region-not-domain');
const standingView = m.moralityUiView(deeds('help-stranger', 1, 'stv'));
check(standingView.standing.branchId === 'neutral-path'
  && standingView.projectedEnding.id === 'uneasy-rebind'
  && /Projected:/.test(standingView.rows.find((row) => row.id === 'ending').value),
  'UI view carries standing + projected ending');


// Deed journal parity with Fighting/Playfield (identical in 3D)
let journalState = m.emptyMoralityState();
journalState = m.applyMoralityChoice(journalState, 'roadside-cache', 'share',
  { instanceId: 'choice:roadside-cache', at: 1700000000000 }).state;
journalState = m.applyMoralityAction(journalState, 'steal-supplies',
  { instanceId: 'world:secret-scope-9', at: 1700000001000 }).state;
journalState = m.applyMoralityChoice(journalState, 'settlement-tithe', 'trade-fair',
  { instanceId: 'choice:settlement-tithe' }).state;
const journal = m.moralityJournal(journalState);
check(journal.totalDeeds === 3 && journal.lightDeeds === 1 && journal.darkDeeds === 1
  && journal.neutralDeeds === 1 && journal.lastActionLabel === 'Trade at a fair price',
'journal counts light/dark/neutral + last deed');
check(journal.entries.map(e => e.signedDelta).join() === '0,-6,+6'
  && journal.entries.map(e => e.source).join('|')
    === 'The settlement tithe|World event|The roadside cache'
  && journal.entries.map(e => e.lean).join() === 'neutral,dark,light',
'journal latest label/delta/source/lean newest first');
check(journal.timestampsShown === false && journal.creditsMoved === 0
  && journal.grantsPower === false && journal.darkHolder === 'kael'
  && journal.cipherHolder === 'ajaye'
  && !/secret-scope-9|1700000000000/.test(JSON.stringify(journal)),
'journal shows no raw ids/timestamps, moves no credits, no holder state');
check(m.moralityUiView(journalState).journal.totalDeeds === 3
  && m.moralityJournal(null).isEmpty === true,
'UI view carries journal; empty journal honest');
const floodedJournal = m.moralityJournal(flooded);
check(floodedJournal.totalDeeds === 221 && floodedJournal.shown === 8
  && floodedJournal.olderNotShown === 213 && floodedJournal.historyRetained === 200
  && floodedJournal.historyCap === 200 && floodedJournal.seenCap === 1000
  && floodedJournal.archivedDeeds >= 21 && floodedJournal.breakdownRetainedOnly === true
  && floodedJournal.breakdown.reduce((sum, row) => sum + row.count, 0) === 200,
'journal cap honesty beyond log; archived breakdown not invented');
check(m.moralityJournal(flooded, { limit: 999 }).shown === 200
  && m.moralityJournal(flooded, { limit: 'junk' }).shown === 8,
'journal limit clamped to log cap, junk falls back to 8');
const panelSrc = src('src/components/MoralityPanel.tsx');
check(/data-morality-journal-summary/.test(panelSrc) && /aria-expanded/.test(panelSrc)
  && /buttonPrompt\(detectControllerFamily\(padId\), 0\)/.test(panelSrc)
  && /confirmed receipt, counted once/.test(panelSrc)
  && /never\s+credits or a paid balance/.test(panelSrc)
  && /Dark is Kael-only, Cipher is Ajaye-only/.test(panelSrc)
  && /minHeight: view\.minTargetPx/.test(panelSrc),
'journal wiring: 44px toggle, controller glyph+label, cap/credit copy');


// Blueprint A region reactions (identical contract in 3D)
const regionRows = m.moralityRegionReactions(deeds('steal-supplies', 6, 'region'));
check(regionRows.map((row) => row.region).join()
  === 'centre,wind,water,earth,fire,dark-region'
  && regionRows.map((row) => `${row.anchor.x},${row.anchor.z}`).join('|')
    === '0,0|0,-2300|2188,-711|1352,1861|-1352,1861|-2188,-711'
  && regionRows.every((row) => row.blueprint === 'A' && row.willTrade === true
    && row.grantsPower === false && row.darkIdentity === false
    && row.darkHolder === 'kael' && row.cipherHolder === 'ajaye'),
'region reactions: six Blueprint A anchored branches, honest flags');
check(/Dark is a region here, never a domain/.test(regionRows.at(-1).worldReaction)
  && m.moralityStanding(deeds('steal-supplies', 6, 'region2'), { region: 'cipher' }).region === 'centre',
'Dark-region reaction canon; forged cipher region falls back to centre');
const regionView = m.moralityUiView(deeds('steal-supplies', 6, 'region3'), { region: 'fire' });
check(regionView.standing.region === 'fire' && regionView.regionReactions.length === 6
  && /Fire domain/.test(regionView.rows.find((row) => row.id === 'path').value),
'UI view region option carries selected standing + all reactions');
check(/data-morality-region/.test(panelSrc) && /aria-pressed/.test(panelSrc)
  && /Preview only: no deed is recorded/.test(panelSrc),
'region selector wiring: 44px native buttons, preview-only copy');


// Region till parity (identical contract in 3D): home/Dark-region till
// prices actually charged, willTrade always, forged claims rejected.
const tillNeutral = m.emptyMoralityState();
// 2D region factors: -24..24 catalogue everywhere; home amplifies
// at |score|>=25, Dark region inverts. +60 home round3(.91*.95)=.864.
check(m.moralityTillPrice(100, tillNeutral, { region: 'wind', homeElement: 'wind' }).price === 100
  && m.moralityTillPrice(100, tillNeutral, { region: 'wind', homeElement: 'wind', side: 'sell' }).price === 100
  && m.moralityTillPrice(100, tillNeutral, { region: 'water', homeElement: 'wind' }).price === 100
  && m.moralityTillPrice(100, tillNeutral, { region: 'centre', homeElement: 'wind' }).price === 100,
'neutral catalogue everywhere (2D)');
check(m.moralityTillPrice(100, radiant, { region: 'wind', homeElement: 'wind' }).price === 86
  && m.moralityTillPrice(100, radiant, { region: 'wind', homeElement: 'wind' }).multiplier === 0.864
  && m.moralityTillPrice(100, tillNeutral, { region: 'dark-region' }).price === 100
  && m.moralityTillPrice(100, tillNeutral, { region: 'dark', side: 'sell' }).price === 100
  && m.moralityTillPrice(100, radiant, { region: 'dark-region' }).price === 96
  && m.moralityTillPrice(100, dreaded, { region: 'dark-region' }).price === 106
  && m.moralityTillPrice(100, dreaded, { region: 'dark-region', side: 'sell' }).price === 96,
'home/Dark-region till = 2D factors');
check([radiant, dreaded].every((state) => m.moralityRegionReactions(state, { homeElement: 'fire' })
  .every((row) => row.willTrade === true && row.paidBalance === false
    && row.serverAuthoritative === false)),
'all six branches willTrade, in-game only, not server-authoritative');
const darkTill = m.moralityTillPrice(100, dreaded, { region: 'dark-region' });
check(darkTill.currency === 'in-game-credits' && darkTill.minTargetPx === 44
  && /◆ Buy · 106 in-game credits · Dark region · will trade/.test(darkTill.label)
  && darkTill.domain === null && darkTill.selectable === false && darkTill.twoDEqual === true,
'till label glyph+text, 44px, in-game credits');
const fearedTill = m.moralityStanding(deeds('steal-supplies', 6, 'till-f'),
  { region: 'dark-region', homeElement: 'wind' });
check(fearedTill.priceMultiplier === 1.018 && fearedTill.sellPriceMultiplier === 0.993
  && fearedTill.isDarkRegion === true && fearedTill.homeRegion === 'wind'
  && fearedTill.domain === null && fearedTill.selectable === false,
'standing carries region till multipliers');
check(m.validateSpiritClaim({ element: 'dark', holderId: 'operative-1' }).reason === 'forged-dark-element'
  && m.validateSpiritClaim({ element: 'cipher', holderId: 'operative-1' }).reason === 'forged-cipher-holder'
  && m.validateSpiritClaim({ cipherBond: true, holderId: 'operative-1' }).rejected === true
  && m.validateSpiritClaim({ element: 'dark', holderId: 'kael' }).ok === true
  && m.validateSpiritClaim({ element: 'cipher', holderId: 'ajaye' }).ok === true
  && m.SELECTABLE_ELEMENTS.every((element) =>
    m.validateSpiritClaim({ element, holderId: 'operative-1' }).homeRegion === element),
'forged Dark/Cipher rejected; Kael/Ajaye + four elements valid');
const forgedTill = m.moralityTillPrice(100, tillNeutral, {
  region: 'wind', claim: { element: 'dark', holderId: 'operative-1' },
});
check(forgedTill.claimRejected === true && forgedTill.homeRegion === null
  && forgedTill.price === 100 && forgedTill.willTrade === true,
'forged claim: no discount, trade proceeds');
check(m.normalizeMoralityRegion('cipher') === 'centre'
  && m.moralityRegionForPosition(0, 0) === 'centre'
  && m.moralityRegionForPosition(0, -2300) === 'wind'
  && m.moralityRegionForPosition(2188, -711) === 'water'
  && m.moralityRegionForPosition(1352, 1861) === 'earth'
  && m.moralityRegionForPosition(-1352, 1861) === 'fire'
  && m.moralityRegionForPosition(-2188, -711) === 'dark-region'
  && m.moralityRegionForPosition('junk', null) === 'centre'
  && m.moralityRegionForPosition(0, -1149) === 'centre'
  && m.moralityRegionForPosition(0, -1151) === 'wind'
  && m.moralityRegionForPosition(0, -75, { units: 'diorama' }) === 'wind'
  && m.moralityRegionForPosition(0, -37, { units: 'diorama' }) === 'centre'
  && m.moralityRegionForPosition(0, -38, { units: 'diorama' }) === 'wind'
  && m.moralitySectorForPosition(-2188, -711).domain === null
  && m.moralitySectorForPosition(-2188, -711).selectable === false
  && m.moralitySectorForPosition(0, -6000).offDisc === true,
'sector: nearest anchor, diorama units, Dark domain null');
const engineSrc = src('src/game/FiveSleevesEngine.ts');
check(/units: 'diorama'/.test(engineSrc)
  && /shopTill\(item\.cost, 'buy'\)/.test(engineSrc)
  && /priceMultiplier: this\.shopTill\(100, 'buy'\)\.multiplier/.test(engineSrc)
  && /npcSellPrice\(result\.sellShards\)/.test(engineSrc)
  && /Atomic till/.test(engineSrc),
'engine catalogue/sub-shop/sell debit+credit via region till, atomic');
const modalSrc = src('src/components/ShopInventoryModal.tsx');
check(/fieldToolQuote/.test(modalSrc) && /trade-in/.test(modalSrc)
  && /materials only/.test(modalSrc)
  && /data-shop-till/.test(modalSrc) && /priceFor/.test(modalSrc)
  && /◆ Buy/.test(modalSrc) && /min-h-11 shrink-0/.test(modalSrc)
  && /till\(item\.cost\)/.test(modalSrc),
'shop modal displays till price, 44px glyph+label');
check(/priceFor=\{\(basePrice, side\)/.test(src('src/App.tsx'))
  && /tillLabel=/.test(src('src/App.tsx')),
'App wires engine till quote into shop display');

// Engine consent-gate wiring (Slice C): classifiers + live callers.
check(m.consentSurfaceForSkill({ requires: 'hurricane-kick' }) === 'ability-advanced'
  && m.consentSurfaceForSkill({}) === 'ability-basic'
  && m.consentSurfaceForSkill(null) === 'ability-basic',
'skill surface: prerequisite advanced, root basic (3D parity)');
check(['rare', 'epic', 'legendary', 'mythic'].every((rarity) =>
  m.consentSurfaceForShopItem({ rarity }) === 'shop-premium')
  && ['common', 'uncommon'].every((rarity) =>
    m.consentSurfaceForShopItem({ rarity }) === 'shop-essential')
  && m.consentSurfaceForShopItem(null) === 'shop-essential',
'shop surface: rare+ premium, common/uncommon essential');
check(!m.spiritConsentGate(coerced,
  m.consentSurfaceForShopItem({ rarity: 'legendary' }), { element: 'wind' }).allowed
  && m.spiritConsentGate(coerced,
    m.consentSurfaceForShopItem({ rarity: 'common' }), { element: 'wind' }).allowed
  && !m.spiritConsentGate(coerced,
    m.consentSurfaceForSkill({ requires: 'x' }), { element: 'wind' }).allowed
  && m.spiritConsentGate(coerced,
    m.consentSurfaceForSkill({}), { element: 'wind' }).allowed,
'withheld: premium/advanced wait, essential/basic trade+unlock');
check(/public spiritConsentGate\(surface = 'ability-advanced'\)/.test(engineSrc)
  && /element: this\.stats\.activeDomain/.test(engineSrc)
  && /consentSurfaceForSkill\(node\)/.test(engineSrc)
  && /consentSurfaceForShopItem\(item\)/.test(engineSrc)
  && /npcKind === 'settlement'/.test(engineSrc)
  && /Seam Fence[\s\S]{0,200}exempt/.test(engineSrc),
'engine calls consent gate: unlockSkill + settlement till, fence exempt');

// Armoury till + consent (Slice B overnight 2026-12-16): the Armoury
// shop stock was the one live Shard shop bypassing the morality till
// and the shop-premium consent gate (flat tier price, rare+ included).
// Tier base prices now pass through engine.shopTill (display = debit)
// and rare+ stock waits while consent is withheld; essential stock
// and selling always trade (willTrade, no soft-lock).
const armourySrc = src('src/components/ArmouryPanel.tsx');
const appSrc = src('src/App.tsx');
check(/priceFor/.test(armourySrc) && /buyPrice\(item\)/.test(armourySrc)
  && /sellPrice\(item\)/.test(armourySrc)
  && /consentSurfaceForShopItem\(item\)/.test(armourySrc)
  && /premiumGate/.test(armourySrc) && /data-armoury-till/.test(armourySrc)
  && /◆ Buy/.test(armourySrc) && /min-h-11/.test(armourySrc)
  && !/price: armourShardPrice\(item\)/.test(armourySrc)
  && !/price: armourShardSellPrice\(item\)/.test(armourySrc),
'armoury display+charge share till quote, premium consent gate wired');
check(/<ArmouryPanel[\s\S]{0,600}shopTill\(basePrice, side\)/.test(appSrc)
  && /<ArmouryPanel[\s\S]{0,700}spiritConsentGate\('shop-premium'\)/.test(appSrc),
'App wires engine till + shop-premium gate into Armoury');
// Till arithmetic on the real tier table: neutral unchanged, radiant
// discount and dreaded surcharge round exactly as the settlement till.
const tierOf = (rarity) => m.armour.ARMOUR_ITEMS.find((i) => i.rarity === rarity
  && !i.lootOnly);
const tillAt = (score, base, side = 'buy') => m.moralityTillPrice(base,
  deeds(score >= 0 ? 'protect-settlement' : 'coerce-spirit',
    Math.ceil(Math.abs(score) / (score >= 0 ? 10 : 12)), `armoury:${score}`),
  { side, region: 'centre', claim: { element: 'wind', holderId: 'operative' } });
check([['common', 1], ['uncommon', 2], ['rare', 3], ['epic', 5], ['legendary', 8]]
  .every(([rarity, base]) => m.armour.armourShardPrice(tierOf(rarity)) === base
    && tillAt(0, base).price === base),
'armoury tier bases 1/2/3/5/8, neutral till unchanged');
check(tillAt(100, 8).price === 7 && tillAt(-96, 8).price === 10
  && tillAt(100, 4, 'sell').price === 4 && tillAt(-96, 4, 'sell').price === 3
  && tillAt(-96, 8).willTrade && !tillAt(-96, 8).paidBalance,
'armoury till: radiant buy 8->7, dreaded 8->10, sell follows standing, willTrade');
// Charge equals the quote exactly once: buyArmour debits the quoted
// price and refuses a replay (already-owned) with no second debit.
const legendary = tierOf('legendary');
const quote = tillAt(-96, m.armour.armourShardPrice(legendary)).price;
const boughtArmour = m.armour.buyArmour(m.armour.emptyArmourState(),
  legendary.id, { balance: 20, price: quote });
const replayArmour = m.armour.buyArmour(boughtArmour.state,
  legendary.id, { balance: boughtArmour.balance, price: quote });
check(boughtArmour.ok && boughtArmour.balance === 20 - quote
  && !replayArmour.ok && replayArmour.reason === 'already-owned',
'armoury debit = till quote, replay refused (exactly-once)');
// Consent classification on real stock: rare+ premium waits when
// withheld, common/uncommon essential trades; mythic stays loot-only.
check(m.armour.armourShopStock({ level: 20, rotation: 0 })
  .every((item) => m.consentSurfaceForShopItem(item)
    === (['rare', 'epic', 'legendary'].includes(item.rarity)
      ? 'shop-premium' : 'shop-essential'))
  && m.armour.ARMOUR_ITEMS.filter((i) => i.rarity === 'mythic')
    .every((i) => i.lootOnly),
'armoury stock: rare+ premium, common/uncommon essential, mythic loot-only');


// Premium sub-shop consent (Slice B overnight 2026-12-16): field
// tools, bait and gathering tools were till-priced but never read the
// shop-premium consent gate, so rare+ rods/lures/tools sold while
// consent was withheld (Supply Shop + Armoury already waited).
const premiumIds = (rows) => rows
  .filter((row) => m.consentSurfaceForShopItem(row) === 'shop-premium')
  .map((row) => row.id);
check(premiumIds(m.field.FIELD_TOOLS).join() === 'lantern-fishing-rod,tideglass-fishing-rod'
  && premiumIds(m.field.BAIT_ITEMS).join() === 'lantern-lure'
  && premiumIds(m.gather.GATHER_TOOLS).length === 12
  && m.gather.GATHER_TOOLS.filter((t) => ['rare', 'epic'].includes(t.rarity)).length === 12
  && premiumIds(m.gather.CROPS).length === 0,
'sub-shop stock: rare+ rods/lure/tools premium, seeds essential');
check(!m.spiritConsentGate(coerced,
    m.consentSurfaceForShopItem(m.field.fieldToolById('tideglass-fishing-rod')),
    { element: 'wind' }).allowed
  && m.spiritConsentGate(coerced,
    m.consentSurfaceForShopItem(m.field.fieldToolById('stillwater-fishing-rod')),
    { element: 'wind' }).allowed
  && m.spiritConsentGate(coerced, 'shop-essential', { element: 'wind' }).allowed,
'withheld: premium sub-shop waits, essential trades (no soft-lock)');
check(/private premiumSubShopRefusal\(/.test(engineSrc)
  && /premiumSubShopRefusal\(fieldToolById\(id\)\)/.test(engineSrc)
  && /premiumSubShopRefusal\(baitById\(id\)\)/.test(engineSrc)
  && /premiumSubShopRefusal\(gatherToolById\(id\)\)/.test(engineSrc)
  && /!state\.ownedTools\.includes\(id\)/.test(engineSrc)
  && /state\.tools\[id\] === undefined/.test(engineSrc),
'engine gates new premium field/bait/gather buys, owned+repair exempt');
check(/premiumGate/.test(modalSrc) && /premiumWithheld/.test(modalSrc)
  && /Premium waits — consent withheld/.test(modalSrc)
  && /consentSurfaceForShopItem/.test(modalSrc)
  && /premiumGate=\{premiumGate\}/.test(src('src/components/StoryHUD.tsx'))
  && /premiumGate=\{engineRef\.current\?\.spiritConsentGate\('shop-premium'\)\}/.test(appSrc),
'shop UI shows premium waits, App wires gate via StoryHUD');
// Quote = charge, exactly-once on the premium rows themselves: the
// till-multiplied quote is the debit, and a replayed tool buy refuses
// already-owned with no second charge (bait is a repeatable consumable).
const rodState = m.field.emptyFieldTools();
const rodQuote = m.field.fieldToolQuote(rodState, 'lantern-fishing-rod',
  { currency: 'shards', priceMultiplier: 1.2 });
const rodBuy = m.field.purchaseFieldTool(rodState, 'lantern-fishing-rod',
  { currency: 'shards', balance: 50, priceMultiplier: 1.2 });
const rodReplay = m.field.purchaseFieldTool(rodState, 'lantern-fishing-rod',
  { currency: 'shards', balance: 50, priceMultiplier: 1.2 });
check(rodBuy.ok && rodBuy.cost === rodQuote.price
  && !rodReplay.ok && rodReplay.reason === 'already-owned',
'premium rod debit = till quote, replay refused (exactly-once)');
const gatherState = m.gather.emptyGathering();
const pickQuote = m.gather.gatherToolQuote(gatherState, 'pickaxe-towersteel',
  { currency: 'shards', priceMultiplier: 0.9 });
const pickBuy = m.gather.purchaseGatherTool(gatherState, 'pickaxe-towersteel',
  { currency: 'shards', balance: 50, priceMultiplier: 0.9 });
const pickReplay = m.gather.purchaseGatherTool(gatherState, 'pickaxe-towersteel',
  { currency: 'shards', balance: 50, priceMultiplier: 0.9 });
check(pickBuy.ok && pickBuy.cost === pickQuote.price && !pickQuote.isRepair
  && !pickReplay.ok && pickReplay.reason === 'already-owned',
'premium gather tool debit = till quote, replay refused (exactly-once)');

// Platinum decisions 2026-12-16 element colours (source pins).
{
  const bp = readFileSync(join(root, 'src/game/blueprintWorld.ts'), 'utf8');
  const eng = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
  const hov = readFileSync(join(root, 'src/game/handoverSystems.ts'), 'utf8');
  check(/wind: 0x22c55e, water: 0x2563eb, earth: 0xb45309, fire: 0xdc2626, dark: 0x450a0a/.test(bp)
    && /water: 0x2563eb/.test(eng) && /dark: 0x450a0a/.test(eng)
    && /cipher: '#f8f7ff'/.test(hov), 'decision colours wired (green/blue/amber-brown/red, Dark black-red, Cipher white)');
}
console.log(`check-morality: ${n} checks passed`);

#!/usr/bin/env node
// Port slice 6 checks: campaign quests / Cipher presence+loadout /
// companion tactics-vitals-revive-progression-modules / clan layer /
// persistent achievements / manual save slots+campaign envelopes /
// weapon combos+poses / world hazards-climate-event director / arcade
// catalogue / optional hosted room core. Pure logic only — nothing here
// is browser/phone playtested, and the server is not deployed.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'sleeves-campaign-companions-'));
const root = process.cwd();
writeFileSync(join(dir, 'entry.ts'), [
  `export * as campaign from '${root}/src/game/campaignQuests.ts';`,
  `export * as cipher from '${root}/src/game/cipherPresence.ts';`,
  `export * as companion from '${root}/src/game/companionRuntime.ts';`,
  `export * as clan from '${root}/src/game/clanSocial.ts';`,
  `export * as achievements from '${root}/src/game/achievementsTracker.ts';`,
  `export * as saves from '${root}/src/game/saveSlots.ts';`,
  `export * as weapons from '${root}/src/game/weaponCombos.ts';`,
  `export * as hazards from '${root}/src/game/worldHazards.ts';`,
  `export * as arcade from '${root}/src/game/arcadeCatalog.ts';`,
  `export * as room from '${root}/server/room-core.ts';`,
  `export * as worker from '${root}/server/cloudflare-worker.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const memStorage = () => {
  const map = new Map();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};

// --- Campaign quests + Next Era -------------------------------------------
{
  const c = m.campaign;
  check(c.CAMPAIGN_QUESTS.length === 3 && c.emptyCampaignQuestProgress().active === 'create-operative',
    'campaign chain starts at create-operative');
  let r = c.applyCampaignQuestEvent(null, 'field-test-complete');
  check(r.reason === 'locked' && r.completedQuest === null, 'out-of-order campaign event locked');
  r = c.applyCampaignQuestEvent(null, 'operative-created');
  check(r.reason === 'completed' && r.completedQuest.rewardXp === 40
    && r.progress.active === 'first-sleeve', 'operative-created completes with reward once');
  check(c.applyCampaignQuestEvent(r.progress, 'operative-created').reason === 'already-completed',
    'repeat campaign event is a no-op (no double reward)');
  const forged = c.sanitizeCampaignQuestProgress({ completed: ['field-test'] });
  check(forged.completed.length === 0 && forged.active === 'create-operative',
    'forged non-prefix campaign progress trimmed');
  const migrated = c.deriveCampaignQuestProgress({ sleeveAwarded: true }, null);
  check(migrated.completed.join() === 'create-operative,first-sleeve'
    && migrated.active === 'field-test', 'v1 operative facts migrate quest progress');
  check(c.campaignQuestTracker(migrated).progressLabel.includes('3 / 3')
    && c.campaignQuestEntries(migrated)[2].status === 'active', 'campaign tracker/entries');
  check(c.NEXT_ERA_OPENING_PAGES.length === 3, 'next-era opening pages ported');
  const issued = c.issueFirstSleeve({ createdAt: 10 }, () => { throw new Error('quota'); }, 20);
  check(issued.persisted === false && issued.profile.sleeveAwarded === true,
    'first Sleeve award survives storage failure');
  check(c.COMMON_NEXT_ERA_SLEEVE_DOMAINS.join() === 'wind,water,earth,fire'
    && c.RARE_DARKNESS_ABILITY.domain === null
    && c.RARE_DARKNESS_ABILITY.holderId === 'kael'
    && c.rareDarknessAbility('kael') !== null
    && c.rareDarknessAbility('dark') === null && c.nextEraSleeveAbility('dark') === null,
    'canon: four elements, Void Siphon Kael only');
  check(c.canUseCommonNextEraSleeve({ identityDomain: 'dark', sleeveAwarded: true }) === false
    && c.canUseRareDarknessAbility({ identityDomain: 'dark', rareDarknessUnlocked: true }) === false
    && c.canUseRareDarknessAbility({ holderId: 'kael' }) === true
    && c.resolveNextEraAbilityAccess({ sleeveDomain: 'wind', sleeveAwarded: true }).commonSleeveAvailable
    && c.resolveNextEraAbilityAccess({ sleeveDomain: null }).rareDarknessAvailable === false,
    'sleeve eligibility: four elements for operatives, Dark Kael only');
}

// --- Cipher ----------------------------------------------------------------
{
  const c = m.cipher;
  check(c.CIPHER_CANON.playable === false && c.CIPHER_CANON.domain === null
    && c.CIPHER_CANON.holderId === 'ajaye' && c.CIPHER_CANON.playerBond === false,
    'canon: Cipher Ajaye only, non-playable, no player bond');
  const menu = c.cipherPresenceState({ context: 'menu', elapsed: 1 });
  check(menu.visible && !menu.labelled && menu.label === '',
    'menu Cipher is unlabelled foreshadow only');
  const preTower = c.cipherPresenceState({ context: 'idle', acquired: true, firstTowerLinked: false });
  check(preTower.visible && !preTower.labelled, 'acquired pre-tower Cipher still unlabelled');
  const postTower = c.cipherPresenceState({ context: 'tower', acquired: true, firstTowerLinked: true, reducedMotion: true });
  check(postTower.labelled && postTower.label === 'CIPHER' && postTower.flicker === 1,
    'labelled only after first tower link; reduced motion steady');
  check(c.cipherPresenceState({ context: 'idle' }).visible === false,
    'unacquired Cipher hidden outside menu');
  const calls = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
    arc() { calls.push('arc'); }, moveTo() {}, lineTo() {},
    fillText(t) { calls.push(t); },
    strokeStyle: '', fillStyle: '', globalAlpha: 1, lineWidth: 1, textAlign: '', font: '',
  };
  check(c.drawCipherPresence(ctx, postTower, { width: 100, height: 100 })
    && calls.includes('CIPHER'), 'presence draws rings + label post-tower');
  check(c.drawCipherPresence(ctx, preTower, { width: 0, height: 0 }) === false,
    'presence draw refuses unusable box');
  let loadout = c.addCipherModule(null, 'mod-a', 'gun');
  loadout = c.addCipherModule(loadout, 'mod-b', 'element');
  loadout = c.setActiveCipherModules(loadout, ['mod-a', 'mod-b']);
  check(c.isTypicalCipherModulePair(loadout), 'cipher loadout gun+element pair');
  check(throws(() => c.setActiveCipherModules(loadout, ['mod-a', 'mod-b', 'mod-c'])),
    'cipher active module limit enforced');
  check(c.sanitizeCipherLoadout({ ownedModules: ['legacy'], activeModules: ['legacy', 'ghost'] })
    .ownedModules[0].kind === 'unassigned', 'legacy cipher module stays unassigned');
  loadout = c.addCipherAmmunition(loadout, 'cells', 3);
  check(c.consumeCipherAmmunition(loadout, 'cells', 3).ammunition.cells === undefined
    && c.consumeCipherAmmunition(loadout, 'cells', 9) === null, 'cipher ammunition custody');
  check(c.CIPHER_ACQUISITION_PAGES.length === 3
    && !JSON.stringify(c.CIPHER_ACQUISITION_PAGES).includes('"CIPHER"'),
    'cipher acquisition pages nonverbal');
  check(c.cipherTowerResponsePulse(0) === 0 && c.cipherTowerResponsePulse(99) === 0
    && c.canUseCipherScan({ scannerGrant: { kind: 'ajaye-scanner-grant', grantedBy: 'ajaye', grantedToId: 'ajaye', storyBeat: 'first-tower', at: 0, cipherBond: false }, holderId: 'ajaye', aiming: true, target: {} })
    && !c.canUseCipherScan({ aiming: true, target: {} }),
    'tower pulse bounds + scan gate');
}

// --- Companions -------------------------------------------------------------
{
  const p = m.companion;
  let party = p.createPartyTactics({ leaderId: 'ajaye', companionIds: ['korb', 'lex'] });
  party = p.issuePartyCommand(party, { memberIds: ['korb'], order: 'defend' });
  check(p.partyCommandFor(party, 'korb').order === 'defend'
    && p.companionOrderModel(p.partyCommandFor(party, 'korb'), { downed: true }).label === 'DOWN · DEFEND',
    'tactics order + downed chip reads DOWN first');
  check(throws(() => p.issuePartyCommand(party, { memberIds: ['korb'], order: 'focus-target' })),
    'focus-target requires a target id');
  check(p.partyOrderForHotkey('Digit3') === 'focus-target'
    && p.partyOrderSummary(party).includes('DEFEND'), 'order hotkeys/summary');
  party = p.shareCipherIntelligence(party, { targetId: 'raider-1', weaknesses: ['slow turn'] });
  check(p.partyIntelligenceFor(party, 'raider-1').weaknesses[0] === 'slow turn',
    'cipher intelligence sharing (observed facts only)');
  check(p.decideCompanionAction({ underImmediateThreat: true }).action === 'evade-threat'
    && p.decideCompanionAction({ command: { order: 'regroup', targetId: null } }).action === 'follow-leader',
    'decision policy evade/regroup');

  const vitals = p.createCompanionVitalState(['korb', 'lex']);
  const hit = p.damageCompanion(vitals, 'korb', 999);
  check(hit.downed && vitals.get('korb').hp === 0, 'companion downed at 0 HP, stays in field');
  check(p.reviveCompanion(vitals, 'korb').hp === p.COMPANION_REVIVE_HP, 'revive at revive HP');
  check(p.sanitizeCompanionVitals({ korb: { hp: 999, damageTaken: 5 }, ghost: { hp: 1, damageTaken: 0 } })
    .korb.hp === p.COMPANION_MAX_HP, 'vitals sanitised/clamped, unknown ids dropped');

  const prog = {};
  const award = p.awardCompanionXp(prog, 'korb', 250);
  check(award.levelsGained === 1 && prog.korb.level === 2 && prog.korb.xp === 150,
    'companion XP levels with carry-over');
  check(p.awardCompanionXp(prog, 'cipher', 100).awarded === 0,
    'Cipher never gains companion progression');

  let channel = p.beginCompanionReviveChannel({
    memberId: 'korb', playerPosition: { x: 0, z: 0 }, playerHp: 50,
  });
  let step = p.advanceCompanionReviveChannel(channel, {
    deltaSeconds: 0.1, playerPosition: { x: 0, z: 0 },
    companionPosition: { x: 1, z: 0 }, playerHp: 50, companionDowned: true,
  });
  check(step.status === 'progress' && step.progress > 0, 'revive channel progresses in range');
  channel = step.channel;
  step = p.advanceCompanionReviveChannel(channel, {
    deltaSeconds: 0.1, playerPosition: { x: 5, z: 0 },
    companionPosition: { x: 1, z: 0 }, playerHp: 50, companionDowned: true,
  });
  check(step.status === 'cancelled' && step.reason === 'out-of-range',
    'revive channel cancels out of range');

  let modules = p.emptyPartyModuleState(['ajaye', 'korb']);
  modules = p.collectPartyModule(modules, { id: 'mod-a', kind: 'gun' });
  modules = p.transferPartyModule(modules, 'mod-a', 'ajaye', 'korb');
  check(p.partyModulesFor(modules, 'korb')[0].id === 'mod-a'
    && throws(() => p.transferPartyModule(modules, 'mod-a', 'korb', 'lex')),
    'module custody transfer requires joined members');

  const strike = p.resolveCompanionStrike({
    origin: { x: 0, z: 0 }, facing: 0, target: { x: 0, z: 1.5 },
    weapon: 'staff', cooldownReady: true,
  });
  check(strike.ok && strike.damage === Math.round(12 * 0.62), 'companion strike scaled damage');
  check(p.resolveCompanionStrike({
    origin: { x: 0, z: 0 }, facing: 0, target: { x: 0, z: 1 },
    weapon: 'cipher', cooldownReady: true,
  }).ok === false, 'test-only Cipher weapon refused for companions');

  const target = p.selectCompanionTarget({
    enemies: [
      { id: 'near', position: { x: 2, z: 0 }, hpFraction: 1 },
      { id: 'threat', position: { x: 5, z: 0 }, hpFraction: 1, windingUp: true },
    ],
    companionPosition: { x: 0, z: 0 }, leaderPosition: { x: 4, z: 0 },
  });
  check(target.id === 'threat' && target.reason === 'leader-threat',
    'target scoring prioritises leader threat');
  const intent = p.companionRuntimeIntent({
    party, memberId: 'lex', memberIndex: 1,
    companionPosition: { x: 30, z: 0 }, leaderPosition: { x: 0, z: 0 },
  });
  check(intent.action === 'follow-leader' && intent.catchingUp
    && Math.hypot(intent.move.x, intent.move.z) > 3.2,
    'runtime intent catch-up without teleporting');
  check(p.companionStanceModel('downed').label === 'DOWN', 'stance labels');
}

// --- Clan layer -------------------------------------------------------------
{
  const c = m.clan;
  check(c.CLAN_BANNERS.some((b) => b.id === 'darkness-spirit-banner' && b.domain === null)
    && c.CLAN_DOMAINS.join() === 'wind,water,earth,fire',
    'canon: darkness banner display-only, four domains');
  check(c.clanFriendNameRefusal('Cipher') === 'reserved-cipher'
    && c.clanFriendNameRefusal('Rin') === null, 'Cipher reserved from friends list');
  const contribution = c.deriveClanContribution(
    { achievements: ['first-down', 'fake'], questsCompleted: ['wall-run', 'fake'],
      bossRush: { clears: 1, bestChain: 0 } },
    { knownQuestIds: ['wall-run'], bossRushChainLength: 5 });
  check(contribution.points === 10 + 15 + 50 + 25 && contribution.displayOnly,
    'clan contribution derived, forged ids dropped, clear implies full chain');
  const view = c.clanSocialView(
    { version: 1, scope: 'local-device',
      guild: { name: 'Road Wardens', tag: 'ROAD', bannerId: 'wind-gale',
        role: 'founder', origin: 'created', joinedAt: '2026-12-15' },
      friends: [{ id: 'f1', name: 'Rin', addedAt: '2026-12-15' },
        { id: 'f2', name: 'Cipher', addedAt: '2026-12-15' }] },
    {}, { bannerId: 'darkness-spirit-banner' });
  check(view.online === false && view.roster.length === 1
    && view.friends.length === 1 && view.friends[0].name === 'Rin'
    && view.guild.banner.id === 'darkness-spirit-banner',
    'clan view honest roster, Cipher friend never surfaces');
}

// --- Achievements tracker ---------------------------------------------------
{
  const a = m.achievements;
  const tracker = a.createAchievementTracker(null);
  let unlocked = tracker.record('enemy-down', {}, 1000);
  check(unlocked.map((u) => u.id).join() === 'first-down', 'first enemy-down unlocks First Down');
  for (let i = 0; i < 9; i += 1) unlocked = tracker.record('enemy-down', {}, 2000 + i);
  check(unlocked.map((u) => u.id).join() === 'raider-bane'
    && tracker.unlockedCount === 2, 'counter thresholds unlock once, in order');
  check(tracker.record('enemy-down', { trial: true }, 3000).length === 0
    && tracker.list().find((r) => r.id === 'road-held').progress === 10,
    'trial events do not count');
  tracker.record('quest-complete', { id: 'wall-run' }, 4000);
  tracker.record('quest-complete', { id: 'wall-run' }, 4001);
  check(tracker.list().find((r) => r.id === 'questing').progress === 1,
    'unique quest ids counted once');
  const storage = memStorage();
  a.saveAchievements(storage, tracker);
  const restored = a.loadAchievements(storage);
  check(restored.unlockedCount === tracker.unlockedCount
    && restored.list().find((r) => r.id === 'first-down').unlockedAt === 1000,
    'achievements persist with unlock timestamps');
  check(a.normalizeAchievementState({ unlocked: { fake: 1, 'first-down': 5 } })
    .unlocked.fake === undefined, 'forged achievement ids dropped');
  const queue = a.createToastQueue();
  queue.enqueue([{ title: 'A' }, { title: 'B' }]);
  check(queue.tick(0).title === 'A' && queue.tick(100).title === 'A'
    && queue.tick(a.TOAST_MS).title === 'B' && queue.pendingCount === 1,
    'toast queue shows unlocks one at a time');
}

// --- Save slots + campaign envelopes ----------------------------------------
{
  const s = m.saves;
  const storage = memStorage();
  check(s.listManualSaveSlots(storage).every((row) => !row.occupied),
    'manual slots start empty');
  const written = s.writeManualSaveSlot(storage, 'slot-1',
    { version: 2, level: 7, cash: 120, quests: { active: 'tower', completed: ['a'] } },
    { label: 'Road save', now: 10000 });
  check(written.persisted && written.slot.summary.level === 7
    && written.slot.tier === 'local-primary' && written.slot.revision === 1,
    'manual slot write with metadata + local-primary tier');
  s.writeManualSaveSlot(storage, 'slot-2', { version: 2, level: 3 }, { now: 20000 });
  const bundle = s.serializeSlotExportBundle(storage, { exportedAt: 30000 });
  const other = memStorage();
  const imported = s.importSlotExportBundle(other, bundle, { now: 31000 });
  check(imported.imported === 2 && s.readManualSaveSlot(other, 'slot-1').label === 'Road save',
    'slot bundle export/import round-trip');
  const tampered = bundle.replace('Road save', 'Forged!!!');
  check(throws(() => s.importSlotExportBundle(memStorage(), tampered)),
    'tampered slot bundle rejected by checksum');
  // Older cloud copy must not overwrite newer local (tier rule).
  s.writeManualSaveSlot(other, 'slot-1', { version: 2, level: 9 },
    { now: 40000, tier: 'local-primary' });
  const reimport = s.importSlotExportBundle(other, bundle, { now: 41000 });
  check(reimport.skipped >= 1 && s.readManualSaveSlot(other, 'slot-1').summary.level === 9,
    'merge-newer: older bundle never overwrites newer local slot');
  const deleted = s.deleteManualSaveSlot(storage, 'slot-2', { now: 50000 });
  check(deleted.slot.state === null && deleted.slot.deletedAt === 50000,
    'slot deletion leaves a tombstone');
  check(throws(() => s.writeManualSaveSlot(storage, 'slot-9', { version: 1 })),
    'unknown slot id rejected');

  const envStorage = memStorage();
  envStorage.setItem('five_sleeves_story_save_v2',
    JSON.stringify({ level: 4, savedAt: 123 }));
  const migrated = s.loadAjayeCampaignState(envStorage);
  check(migrated.level === 4
    && envStorage.getItem('five_sleeves_story_save_v2') === null
    && envStorage.getItem('five-sleeves.unified-store.v1') !== null
    && s.loadCampaignSave(envStorage, 'ajaye-saga').schemaVersion === 3,
    'legacy Ajaye save migrates once via unified store, legacy key removed');
  s.writeAjayeCampaignState(envStorage, { level: 5 });
  envStorage.setItem(s.campaignSaveKey('ajaye-saga'), '{corrupt');
  const recovered = s.loadCampaignSaveResult(envStorage, 'ajaye-saga');
  check(recovered.recovered && recovered.source === 'backup',
    'corrupt campaign primary recovers from backup');
  const nextEra = s.writeCampaignSave(memStorage(), 'next-era', 'op-1', {
    operative: { id: 'op-1', identityType: 'player-operative', sleeveAwarded: true, progression: {} },
  });
  check(nextEra.state.campaignQuests.active === 'field-test',
    'next-era envelope derives campaign quests from operative facts');
}

// --- Weapons ----------------------------------------------------------------
{
  const w = m.weapons;
  check(w.listWeapons().every((x) => x.id !== 'cipher')
    && w.weaponById('cipher').testOnly === true,
    'canon: Cipher weapon test-only, never listed');
  check(w.weaponById('staff').damage === 12 && w.cycleWeapon('unarmed') === 'staff',
    'melee catalogue + cycling');
  const first = w.weaponComboMove('katana');
  const second = w.weaponComboMove('katana', first.step, 0.5);
  const reset = w.weaponComboMove('katana', second.step, 0);
  check(first.move === 'katana-slash' && second.move === 'katana-crosscut'
    && reset.step === 0, 'combo chain advances in window, resets after pause');
  check(w.comboStrikeStats('katana', second).damage === Math.round(17 * 1.1),
    'combo strike scaling');
  check(w.weaponComboMove('cipher') === null && w.weaponComboMove('unarmed') === null,
    'no combo chain for test/unarmed profiles');
  const pose = w.weaponAttackPose('staff', 0.5, 1, 'staff-finisher');
  check(Number.isFinite(pose.rightShoulder) && pose.torsoTwist === -0.24,
    'weapon attack pose values');
  check(w.idleMotion({ time: 0, walk: 1 }).lift === 0, 'idle motion fades while walking');
}

// --- Hazards / climate / director -------------------------------------------
{
  const h = m.hazards;
  const telegraphs = h.allDisasterTelegraphs();
  check(telegraphs.length === 5
    && telegraphs.every((t) => t.telegraphSeconds >= 60 && t.shelterNegatesDamage
      && t.survivableFromFullHealth),
    'all five disasters telegraphed + survivable, shelter negates');
  check(h.disasterTelegraph('lava-rain').label === 'Lava Rain', 'lava rain present (Fire region)');
  const calm = h.travelConditionsAt({ x: 0, z: 0 }, { weather: 'clear' });
  const storm = h.travelConditionsAt({ x: 0, z: -63 },
    { weather: 'storm', rain: 1, fog: 0.5, wind: 1 });
  check(calm.travelSpeedMultiplier === 1 && storm.travelSpeedMultiplier < 0.8
    && storm.radiation > 0 && storm.hazardZoneId === 'relay-contamination-test-zone',
    'travel conditions penalties + hazard zone radiation');
  const sheltered = h.travelConditionsAt({ x: 0, z: 0 }, {},
    { disaster: { phase: 'active', kind: 'acid-rain', sheltered: true, damagePerSecond: 0 } });
  check(sheltered.disasterDamagePerSecond === 0 && sheltered.disasterSheltered,
    'sheltered disaster travel takes no damage');
  const rad = h.createRadiationExposureTracker();
  let snap = rad.update(1, 30);
  check(snap.warning && snap.exposure === 30, 'radiation warning threshold');
  for (let i = 0; i < 4; i += 1) snap = rad.update(1, 1);
  check(snap.damage === true, 'critical radiation damage ticks after 5s exposed');
  check(h.RADIATED_ENEMY_ARCHETYPES.length === 2, 'radiated archetypes ported');

  const climate = h.worldClimateAt(0);
  check(climate.hourLabel === '08:00' && climate.weather === 'clear',
    'climate cycle deterministic start');
  check(h.worldClimateAt(360).hour === 20, 'climate 12-minute day advances');
  const reduced = h.climatePresentation(h.worldClimateAt(1700),
    { reducedMotion: true, weatherEffects: 'off' });
  check(reduced.weather === 'clear' && reduced.animateParticles === false
    && reduced.stormFlash === false, 'climate presentation guards (off/reduced motion)');

  const director = h.createWorldEventDirector({ warningMs: 1000, cooldownMs: 5000 });
  let update = director.update({ now: 0, zone: 'wilds', playing: true, dayKey: '2026-12-15', defeatedCount: 0 });
  check(update.transition === 'warning' && h.worldEventBannerModel(update).kind === 'warning',
    'director warns before any ambush');
  update = director.update({ now: 1000, zone: 'wilds', playing: true, defeatedCount: 0 });
  check(update.transition === 'active', 'director activates after warning');
  const needed = update.event.requiredKnockdowns;
  update = director.update({ now: 2000, zone: 'wilds', playing: true, defeatedCount: needed });
  check(update.transition === 'completed' && update.event.rewardXp > 0
    && update.completedCount === 1, 'director completes from knockdown evidence, reward surfaced once');
  check(director.update({ now: 3000, zone: 'wilds', playing: true, defeatedCount: needed }).transition === null,
    'director cooldown prevents instant re-trigger');
}

// --- Arcade -----------------------------------------------------------------
{
  const a = m.arcade;
  check(a.arcadeTitleById('five-sleeves-2d') !== null
    && a.isArcadeTitleLaunchable(a.arcadeTitleById('five-sleeves-2d')) === false,
    'arcade title not launchable until verified release');
  check(a.isArcadeTitleLaunchable({
    id: 'x', title: 'X', releaseStatus: 'ready', version: '1.0.0',
    url: 'https://example.com/game', contentHash: `sha256-${'a'.repeat(64)}`,
    allowedParentOrigins: ['https://example.com'], protocolVersion: 1,
    inputProfile: 'keyboard-controller', viewport: 'landscape',
    pauseResumeExit: true, redistributionRights: 'approved',
  }) === true, 'arcade launch gates all satisfied');
  check(a.isArcadeTitleLaunchable({
    id: 'x', title: 'X', releaseStatus: 'ready', version: '1.0.0',
    url: 'https://example.com/game', contentHash: `sha256-${'a'.repeat(64)}`,
    allowedParentOrigins: ['*'], protocolVersion: 1,
    inputProfile: 'keyboard-controller', viewport: 'landscape',
    pauseResumeExit: true, redistributionRights: 'approved',
  }) === false, 'arcade wildcard parent origin refused');
}

// --- Optional hosted room core ----------------------------------------------
{
  const r = m.room;
  check(r.isSafeRoomId('room-1') && !r.isSafeRoomId('bad room!'), 'room id validation');
  check(r.isCanonForbiddenId('cipher-domain') && r.isCanonForbiddenId('select-cipher')
    && !r.isCanonForbiddenId('cipher-night'), 'canon-forbidden ids rejected, legit ids pass');
  check(r.validateMultiplayerIntent({ type: 'hello', protocolVersion: 1, from: 'p1', name: 'Rin', at: 1 })
    && !r.validateMultiplayerIntent({ type: 'hello', protocolVersion: 1, from: 'p1', name: 'Rin', admin: true })
    && !r.validateMultiplayerIntent({ type: 'weapon-modules-configure', from: 'p1', moduleIds: ['cipher-domain', 'mod-b'] }),
    'intent validation: allowlisted fields + canon modules');
  const player = r.createPlayer('p1', '  Rin\u0001 ', 1000);
  check(player.name === 'Rin', 'display name cleaned');
  check(r.applyMoveIntent(player, { dx: 1, dz: 0 }, 1050) && player.x > 0
    && player.animation === 'run', 'server-authoritative move intent');
  check(r.applyMoveIntent(player, { dx: 5, dz: 0 }, 1100) === false,
    'overspeed move intent rejected');
  const players = new Map([[player.id, player]]);
  const snapshot = r.createGameplaySnapshot('room-1', 1, players, 2000);
  check(r.verifyGameplayStateHash(snapshot)
    && !r.verifyGameplayStateHash({ ...snapshot, revision: 2 }),
    'gameplay snapshot hash verifies / detects divergence');
  const limiter = r.createMultiplayerIntentRateLimiter({ capacity: 2, refillPerSecond: 0.001, now: () => 0 });
  check(limiter.allow() && limiter.allow() && !limiter.allow(), 'intent rate limiter');
  check(typeof m.worker.MultiplayerRoom === 'function'
    && typeof m.worker.default.fetch === 'function',
    'cloudflare worker exports room + fetch (not deployed)');
}

console.log(`\n${n} checks passed — campaign/companions slice 6 (test-checked, not playtested)`);

#!/usr/bin/env node
// Wiring checks (2026-12-15): ported modules are actually connected —
// engine events feed achievements/daily, campaign advances persist in the
// operative envelope with rewards exactly once, companion orders/vitals
// and Cipher loadout round-trip, and the UI surfaces import the modules
// (source guards). Test-checked, not playtested.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-ported-wiring-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * as wiring from '${root}/src/game/portedWiring.ts';`,
  `export * as profiles from '${root}/src/game/operativeProfiles.ts';`,
  `export * as achievements from '${root}/src/game/achievementsTracker.ts';`,
  `export * as daily from '${root}/src/game/dailyTracker.ts';`,
  `export * as companion from '${root}/src/game/companionRuntime.ts';`,
  `export * as cipher from '${root}/src/game/cipherPresence.ts';`,
  `export * as morality from '${root}/src/game/morality.ts';`,
  `export * as campaign from '${root}/src/game/campaignQuests.ts';`,
  `export * as worldDeeds from '${root}/src/game/moralityWorldEvents.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const mem = () => {
  const map = new Map();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};
const src = (p) => readFileSync(join(root, p), 'utf8');

// --- Events feed both trackers, persisted -----------------------------------
{
  const s = mem();
  const r1 = m.wiring.recordPortedEvent(s, 'enemy-down', {});
  check(r1.unlocked.some((u) => u.id === 'first-down'),
    'enemy-down unlocks First Down via wiring');
  check(m.achievements.loadAchievements(s).unlockedCount >= 1,
    'achievement unlock persists in storage');
  const dailyState = m.daily.loadDailyTrackerState(s);
  check(dailyState.dateKey !== null, 'daily tracker state persisted by event feed');
  const before = m.achievements.loadAchievements(s).list()
    .find((r) => r.id === 'raider-bane').progress;
  m.wiring.reconcilePortedFromStats(s, {
    level: 6, pylonsActivated: ['a', 'b'], towerStabilized: true, zoneId: 'wilds',
  });
  m.wiring.reconcilePortedFromStats(s, {
    level: 6, pylonsActivated: ['a', 'b'], towerStabilized: true, zoneId: 'wilds',
  });
  const rows = m.achievements.loadAchievements(s).list();
  check(rows.find((r) => r.id === 'rising').unlocked,
    'reconcile unlocks level-5 achievement from stats');
  check(rows.find((r) => r.id === 'first-link').unlocked,
    'reconcile unlocks first-link from towerStabilized');
  check(rows.find((r) => r.id === 'raider-bane').progress === before,
    'reconcile is idempotent — count rows never inflate');
}

// --- Campaign advances persist, rewards exactly once -------------------------
{
  const s = mem();
  check(m.wiring.campaignView(s).profile === null,
    'campaign view is honest with no operative');
  const profile = m.profiles.createOperativeProfile({
    id: 'op-test', displayName: 'Test Operative', sleeveDomain: 'wind',
    preferredWeapon: 'staff', createdAt: 1000,
  });
  m.profiles.saveOperativeProfile(s, profile);
  m.profiles.selectOperativeProfile(s, profile.id);
  let view = m.wiring.campaignView(s);
  check(view.entries[0].status === 'completed'
    && view.entries[1].status === 'active',
    'creating an operative completes quest 1, activates first-sleeve');
  const early = m.wiring.advanceCampaign(s, 'field-test-complete', 2000);
  check(early.completedTitle === null && early.reason === 'locked',
    'out-of-order field test stays locked');
  const issued = m.wiring.advanceCampaign(s, 'first-sleeve-issued', 3000);
  check(issued.completedTitle === 'Your First Sleeve' && issued.persisted,
    'first Sleeve issued and persisted');
  check(issued.view.profile.sleeveAwarded === true
    && issued.view.profile.progression.credits === 25
    && issued.spiritBonusCredits === 5 && !issued.spiritBonusWaiting,
    'Sleeve issued flag + 20 core + 5 spirit bonus local credits banked');
  check(issued.view.abilityAvailable === true && issued.view.abilityName === 'Gale Push',
    'Wind ability available after issue');
  const repeat = m.wiring.advanceCampaign(s, 'first-sleeve-issued', 4000);
  check(repeat.completedTitle === null
    && repeat.view.profile.progression.credits === 25
    && repeat.spiritBonusCredits === 0,
    'repeat issue is a no-op — core + bonus exactly once');
  const done = m.wiring.advanceCampaign(s, 'field-test-complete', 5000);
  check(done.completedTitle === 'Field Test'
    && done.view.entries.every((e) => e.status === 'completed'),
    'field test completes the opening chain');
  view = m.wiring.campaignView(s);
  check(view.profile.progression.credits === 70
    && done.spiritBonusCredits === 5
    && view.entries.every((e) => e.spiritBonusCredits === 0
      || e.spiritBonus === 'paid'),
    'campaign credits persist across reload (20+5 + 40+5, receipts paid)');
}

// --- Quest spirit bonus: withheld waits, light deed restores once ----------
{
  const s = mem();
  const profile = m.profiles.createOperativeProfile({
    id: 'op-bonus', displayName: 'Bonus Operative', sleeveDomain: 'wind',
    preferredWeapon: 'staff', createdAt: 1000,
  });
  m.profiles.saveOperativeProfile(s, profile);
  m.profiles.selectOperativeProfile(s, profile.id);
  // Wind spirit consent withdrawn (coercion) before any claim.
  const coerced = m.morality.applyMoralityAction(
    m.morality.emptyMoralityState(), 'coerce-spirit',
    { instanceId: 'coerce:bonus', at: 1000 }).state;
  m.morality.saveMoralityState(s, coerced);
  check(!m.morality.spiritConsentGate(coerced, 'quest-bonus',
    { element: 'wind' }).allowed, 'quest-bonus withheld after coercion');
  const issued = m.wiring.advanceCampaign(s, 'first-sleeve-issued', 3000);
  check(issued.completedTitle === 'Your First Sleeve'
    && issued.view.profile.progression.credits === 20
    && issued.spiritBonusCredits === 0 && issued.spiritBonusWaiting,
    'withheld: core 20 claims, spirit bonus waits (no soft-lock)');
  check(issued.view.entries[1].spiritBonus === 'waiting'
    && issued.view.entries[0].spiritBonusCredits === 0,
    'waiting receipt shown; XP-only quest has no bonus surface');
  const earlyClaim = m.wiring.claimWaitingQuestSpiritBonuses(s, 3500);
  check(earlyClaim.creditsPaid === 0
    && earlyClaim.waitingQuestIds.join() === 'first-sleeve'
    && earlyClaim.view.profile.progression.credits === 20,
    'claim while withheld pays nothing, receipt stays waiting');
  const done = m.wiring.advanceCampaign(s, 'field-test-complete', 4000);
  check(done.view.profile.progression.credits === 60
    && done.spiritBonusWaiting
    && done.view.progress.spiritBonusWaiting.join() === 'first-sleeve,field-test',
    'second core 40 claims while withheld, both bonuses wait');
  // Light deed restores consent; waiting bonuses claim exactly once.
  const atoned = m.morality.applyMoralityAction(coerced, 'help-stranger',
    { instanceId: 'atone:bonus', at: 2000 }).state;
  m.morality.saveMoralityState(s, atoned);
  const claim = m.wiring.claimWaitingQuestSpiritBonuses(s, 5000);
  check(claim.creditsPaid === 10
    && claim.paidQuestIds.join() === 'first-sleeve,field-test'
    && claim.view.profile.progression.credits === 70
    && claim.view.entries.every((e) => e.spiritBonusCredits === 0
      || e.spiritBonus === 'paid'),
    'light deed restores: both waiting bonuses pay +5 each, receipts paid');
  const reclaim = m.wiring.claimWaitingQuestSpiritBonuses(s, 6000);
  const repeat = m.wiring.advanceCampaign(s, 'field-test-complete', 7000);
  check(reclaim.creditsPaid === 0 && repeat.spiritBonusCredits === 0
    && repeat.restoredBonusCredits === 0
    && repeat.view.profile.progression.credits === 70,
    're-claim and repeat advance never double-pay the bonus');
  // Forged receipts: paid wins over waiting, uncompleted/XP-only drop,
  // legacy progress with no receipt fields pays nothing retroactively.
  const forged = m.campaign.sanitizeCampaignQuestProgress({
    completed: ['create-operative', 'first-sleeve'],
    spiritBonusPaid: ['first-sleeve', 'field-test', 'create-operative'],
    spiritBonusWaiting: ['first-sleeve', 'field-test', 'dark', 'cipher'],
  });
  check(forged.spiritBonusPaid.join() === 'first-sleeve'
    && forged.spiritBonusWaiting.length === 0,
    'forged receipts sanitised (paid wins, uncompleted/XP-only/Dark/Cipher drop)');
  const legacy = m.campaign.sanitizeCampaignQuestProgress({
    completed: ['create-operative', 'first-sleeve', 'field-test'],
  });
  check(legacy.spiritBonusPaid.length === 0
    && legacy.spiritBonusWaiting.length === 0,
    'legacy completions carry no receipt — nothing retroactive');
  const panel = src('src/components/FieldSystemsPanel.tsx');
  check(panel.includes('◆ Spirit bonus') && panel.includes('claimWaitingQuestSpiritBonuses'),
    'panel shows ◆ glyph+label bonus state and claims waiting bonuses');
}

// --- Instant restore on the deed itself (no panel visit needed) -------------
{
  const s = mem();
  const profile = m.profiles.createOperativeProfile({
    id: 'op-instant', displayName: 'Instant Operative', sleeveDomain: 'water',
    preferredWeapon: 'staff', createdAt: 1000,
  });
  m.profiles.saveOperativeProfile(s, profile);
  m.profiles.selectOperativeProfile(s, profile.id);
  const coerced = m.morality.applyMoralityAction(
    m.morality.emptyMoralityState(), 'coerce-spirit',
    { instanceId: 'coerce:instant', at: 1000 }).state;
  m.morality.saveMoralityState(s, coerced);
  m.wiring.advanceCampaign(s, 'first-sleeve-issued', 3000);
  m.wiring.advanceCampaign(s, 'field-test-complete', 4000);
  check(m.wiring.campaignView(s).profile.progression.credits === 60,
    'instant setup: cores banked 60, both bonuses waiting');
  // A dark deed through the storage writer pays nothing instantly.
  const dark = m.worldDeeds.recordWorldDeedToStorage(
    s, 'spirit-coerced-cast', 'water:day-1', { at: 5000 });
  check(dark.ok && dark.restoredBonusCredits === 0
    && m.wiring.campaignView(s).profile.progression.credits === 60
    && m.wiring.campaignView(s).progress.spiritBonusWaiting.length === 2,
    'dark deed: instant hook pays 0, receipts stay waiting');
  // A light world deed pays both waiting bonuses in the same call —
  // no Field Systems panel open, no next advance.
  const light = m.worldDeeds.recordWorldDeedToStorage(
    s, 'companion-revived', 'korb:day-1', { at: 6000 });
  check(light.ok && light.restoredBonusCredits === 10
    && light.notice.includes('◆ Spirit bonus restored: +10')
    && m.wiring.campaignView(s).profile.progression.credits === 70
    && m.wiring.campaignView(s).progress.spiritBonusWaiting.length === 0,
    'light deed: waiting bonuses pay instantly on the deed (+5+5)');
  // Replay of the same deed + a fresh restore call never double-pay.
  const replay = m.worldDeeds.recordWorldDeedToStorage(
    s, 'companion-revived', 'korb:day-1', { at: 7000 });
  const again = m.wiring.restoreWaitingQuestBonusesAfterDeed(s, 8000);
  check(replay.restoredBonusCredits === 0 && again.creditsPaid === 0
    && again.notice === null
    && m.wiring.campaignView(s).profile.progression.credits === 70,
    'deed replay + repeat restore never double-pay');
  // Every deed-persistence path calls the instant hook (source guards).
  const engine = src('src/game/FiveSleevesEngine.ts');
  check((engine.match(/restoreQuestBonusesAfterDeed\(\)/g) ?? []).length >= 6,
    'engine deed paths (action/choice/Kael/world/ending) restore instantly');
  check(src('src/components/MoralityPanel.tsx')
    .includes("import('../game/portedWiring')")
    && src('src/components/MoralityPanel.tsx')
      .includes('restoreWaitingQuestBonusesAfterDeed(storage)'),
    'MoralityPanel commit restores instantly');
  check(src('src/game/moralityWorldEvents.ts')
    .includes('restoreWaitingQuestBonusesAfterDeed('),
    'world-deed storage writer (caravan/gift) restores instantly');
}

// --- Companion + Cipher stores round-trip --------------------------------------
{
  const s = mem();
  let store = m.wiring.loadCompanionStore(s);
  store.tactics = m.companion.issuePartyCommand(store.tactics, {
    memberIds: ['korb', 'lex'], order: 'defend', targetId: null,
  });
  store.vitals = m.companion.sanitizeCompanionVitals({
    oscar: { hp: 0, downed: true, damageTaken: 72 },
  });
  check(m.wiring.saveCompanionStore(s, store), 'companion store saves');
  store = m.wiring.loadCompanionStore(s);
  check(store.tactics.commands.korb.order === 'defend'
    && store.vitals.oscar.downed === true,
    'companion orders + downed vital round-trip');
  const vitals = m.companion.restoreCompanionVitalState(
    [...m.companion.STORY_COMPANION_IDS], store.vitals);
  check(Boolean(m.companion.reviveCompanion(vitals, 'oscar')),
    'downed companion revives from persisted vitals');

  let loadout = m.cipher.addCipherModule(
    m.cipher.emptyCipherLoadout(), 'mod-a', 'element');
  loadout = m.cipher.setActiveCipherModules(loadout, ['mod-a']);
  check(m.wiring.saveCipherLoadout(s, loadout), 'cipher loadout saves');
  check(m.wiring.loadCipherLoadout(s).activeModules[0] === 'mod-a',
    'cipher active module round-trips');
}

// --- UI / engine source guards ---------------------------------------------------
{
  const engine = src('src/game/FiveSleevesEngine.ts');
  check(engine.includes("recordPortedEvent(browserStorage(), 'enemy-down'"),
    'engine feeds enemy-down at the defeat source');
  check(engine.includes("recordPortedEvent(browserStorage(), 'level-up'"),
    'engine feeds level-up at the award source');
  check(engine.includes('weaponComboMove(') && engine.includes('travelConditionsAt(')
    && engine.includes('cappedDisasterDamagePerSecond('),
    'engine consumes weaponCombos + worldHazards');
  const panel = src('src/components/FieldSystemsPanel.tsx');
  for (const mod of ['campaignQuests', 'cipherPresence', 'companionRuntime',
    'weaponCombos', 'worldHazards', 'saveSlots', 'arcadeCatalog']) {
    check(panel.includes(`from '../game/${mod}'`), `FieldSystemsPanel wires ${mod}`);
  }
  const presentation = src('src/components/PresentationPanel.tsx');
  for (const mod of ['codexTracker', 'fieldJournal', 'dailyTracker', 'achievementsTracker']) {
    check(presentation.includes(`from '../game/${mod}'`), `PresentationPanel wires ${mod}`);
  }
  const studio = src('src/components/CharacterStudio.tsx');
  check(studio.includes("from '../game/operativeProfiles'")
    && studio.includes("from '../game/customizationCatalog'"),
    'CharacterStudio wires operativeProfiles + customizationCatalog');
  check(src('src/components/Tutorial.tsx').includes("from '../game/onboardingCards'"),
    'Tutorial wires onboardingCards');
  const app = src('src/App.tsx');
  check(app.includes('FieldSystemsPanel') && app.includes('onOpenFieldSystems'),
    'App lazy-loads and opens Field Systems');
  check(src('src/components/PauseMenu.tsx').includes('onFieldSystems')
    && src('src/components/MainMenu.tsx').includes('onOpenFieldSystems'),
    'pause + main menu both reach Field Systems');
}
console.log(`check-ported-wiring: ${n} checks passed`);

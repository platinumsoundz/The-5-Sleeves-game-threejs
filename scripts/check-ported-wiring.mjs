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
    && issued.view.profile.progression.credits === 20,
    'Sleeve issued flag + 20 local credits banked');
  check(issued.view.abilityAvailable === true && issued.view.abilityName === 'Gale Push',
    'Wind ability available after issue');
  const repeat = m.wiring.advanceCampaign(s, 'first-sleeve-issued', 4000);
  check(repeat.completedTitle === null
    && repeat.view.profile.progression.credits === 20,
    'repeat issue is a no-op — reward exactly once');
  const done = m.wiring.advanceCampaign(s, 'field-test-complete', 5000);
  check(done.completedTitle === 'Field Test'
    && done.view.entries.every((e) => e.status === 'completed'),
    'field test completes the opening chain');
  view = m.wiring.campaignView(s);
  check(view.profile.progression.credits === 60,
    'campaign credits persist across reload (20 + 40)');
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

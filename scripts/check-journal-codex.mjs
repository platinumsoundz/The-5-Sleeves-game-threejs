#!/usr/bin/env node
// Slice 3 port checks: field journal / codex tracker / dev codes /
// scan readout (Ajaye-granted only) / daily tracker / onboarding cards.
// Donor parity where the donor defines behaviour, redeem-once +
// cheat-assisted latch, scan bond/range/cooldown gates, daily
// reconciliation (DailyLogin + socialDaily own their rewards — no
// doubles), display-only rewards, credits never paid balance.
import { build } from 'esbuild';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-journal-codex-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/fieldJournal.ts';`,
  `export * from '${root}/src/game/codexTracker.ts';`,
  `export * from '${root}/src/game/devcodes.ts';`,
  `export * from '${root}/src/game/scanReadout.ts';`,
  `export * from '${root}/src/game/dailyTracker.ts';`,
  `export * from '${root}/src/game/onboardingCards.ts';`,
  `export * as presentation from '${root}/src/game/presentation.ts';`,
  `export * as dailyLogin from '${root}/src/game/dailyLogin.ts';`,
  `export * as socialDaily from '${root}/src/game/socialDaily.ts';`,
  `export * as photo from '${root}/src/game/style-bests-photo.ts';`,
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
const fakeStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    map,
  };
};
const DAY = Date.UTC(2026, 11, 15, 12); // 2026-12-15 UTC
const DATE = new Date(DAY);

// ---- Field journal ---------------------------------------------------
check(m.FIELD_JOURNAL_ENTRY_IDS.length === 18,
  'journal entries: help + 11 stamps + ledger + 5 caravans');
check(/Dark is a region, not a domain/.test(m.FIELD_JOURNAL_HELP)
  && /Cipher is never a stamp or a route/.test(m.FIELD_JOURNAL_HELP)
  && /credits never convert to a paid balance/.test(m.FIELD_JOURNAL_HELP),
'journal help: canon + credits-never-paid copy');
let view = m.fieldJournalView({
  stampedIds: ['centre', 'wind-settlement', 'bogus-stamp', 42],
  ledger: { deliveries: 3, bestScore: 520, bestBySpoke: { wind: 520 }, lastDayBySpoke: {} },
  date: DATE,
});
check(view.stamps.count === 2 && view.stamps.total === 11
  && view.stamps.rows.filter((r) => r.stamped).length === 2,
'journal stamps sanitised against catalogue (bogus ids dropped)');
check(view.stamps.rows.find((r) => r.id === 'dark-tower').domain === null
  && view.caravans.rows.find((r) => r.spoke === 'dark').domain === null,
'Dark stamp + caravan domain null, never a fifth domain');
check(view.caravans.rows.length === 5 && view.caravans.deliveries === 3
  && view.caravans.bestGrade.grade === 'S',
'journal caravan schedule (5 spokes) + ledger grade from stored ledger');
check(view.entries.length === 18 && view.grants === false && view.displayOnly
  && view.hostWired === false && /cannot stamp/.test(view.hostNote),
'journal view display-only, honest preview note by default');
check(view.stamps.featured && typeof view.stamps.featured.alreadyStamped === 'boolean',
'journal featured stamp of the day present');
let journalState = m.sanitizeFieldJournalState({
  read: { 'help:field-journal': DAY, 'stamp:nope': DAY, 'stamp:centre': 'soon' },
  lastOpenedEntryId: 'stamp:nope',
});
check(Object.keys(journalState.read).length === 1
  && journalState.lastOpenedEntryId === null,
'journal read-state sanitise drops unknown ids and bad timestamps');
let marked = m.markFieldJournalEntryRead(journalState, 'stamp:centre', DAY + 1);
check(marked.newlyRead && m.fieldJournalProgress(marked.state).read === 2
  && m.fieldJournalProgress(marked.state).unread === 16,
'journal mark-read + progress/unread');
check(!m.markFieldJournalEntryRead(marked.state, 'stamp:centre', DAY + 2).newlyRead
  && !m.markFieldJournalEntryRead(marked.state, 'bogus', DAY).newlyRead,
'journal re-open / unknown entry is not newly read');
const journalStore = fakeStorage();
check(m.saveFieldJournalState(marked.state, journalStore)
  && m.loadFieldJournalState(journalStore).read['stamp:centre'] === DAY + 1,
'journal read-state persists through storage');
check(m.loadFieldJournal(journalStore, { date: DATE }).entries.length === 18,
'loadFieldJournal builds view from stored card/ledger/read-state');

// ---- Codex tracker ---------------------------------------------------
const codex = m.presentation.CODEX;
check(codex.length === 9, 'existing CODEX catalogue is the single source (9 entries)');
const categories = m.codexCategories();
check(JSON.stringify(categories.map((c) => [c.id, c.total]))
  === JSON.stringify([['People', 3], ['Domains', 2], ['World', 4]]),
'codex categories derived from catalogue with counts');
check(m.filterCodexEntries({ query: 'cipher' }).some((e) => e.id === 'cipher')
  && m.filterCodexEntries({ category: 'Domains' }).length === 2
  && m.filterCodexEntries({ category: 'Nope' }).length === 0
  && m.filterCodexEntries({ query: 'left forearm' }).length === 1,
'codex search + category filter; unknown category matches nothing');
const tracker = m.createCodexTracker(null);
check(tracker.progress().unread === 9 && tracker.markRead('cipher', DAY)
  && !tracker.markRead('cipher', DAY + 1) && !tracker.markRead('bogus', DAY),
'codex markRead true only first time, unknown id rejected');
check(tracker.progress().read === 1 && tracker.categoryProgress('People').read === 1
  && tracker.filter({ unreadOnly: true }).length === 8
  && tracker.unreadIds().length === 8,
'codex progress / category progress / unread filter');
check(Object.keys(m.sanitizeCodexState({
  read: { cipher: DAY, forged: DAY, ajaye: 'x' },
}).read).join() === 'cipher',
'codex sanitise drops forged ids so progress cannot be faked');
const custom = [{ id: 'x1', category: 'Test', title: 'X One', body: 'Body.' }];
check(m.filterCodexEntries({}, custom).length === 1
  && m.codexProgress({ read: { x1: DAY, cipher: DAY } }, custom).read === 1,
'codex accepts an entries param instead of the catalogue');
check(m.cleanCanonText('Ajaye is sixteen. Never invent a fifth domain. He wears green.')
  === 'Ajaye is sixteen. He wears green.',
'cleanCanonText strips authoring-note sentences (donor parity)');
const codexStore = fakeStorage();
check(m.saveCodexState(tracker.state, codexStore)
  && m.loadCodexTracker(codexStore).isRead('cipher'),
'codex read-state persists through storage');

// ---- Dev codes -------------------------------------------------------
check(JSON.stringify(m.DEV_CODE_LIST) === JSON.stringify([
  'DEV-XP-500', 'DEV-CASH-1000', 'DEV-GEAR-SLEEVE', 'DEV-GEAR-FIELD']),
'donor dev codes ported exactly');
let dev = m.emptyDevCodeState();
let redeem = m.redeemDevCode(dev, ' dev-xp-500 ', DAY);
check(redeem.ok && redeem.effect.xp === 500 && redeem.cheatAssisted
  && redeem.achievementsPaused && redeem.leaderboardsPaused,
'DEV-XP-500 redeems (case/space-insensitive) and latches cheatAssisted');
dev = redeem.state;
redeem = m.redeemDevCode(dev, 'DEV-XP-500', DAY + 1);
check(!redeem.ok && redeem.outcome === 'already-redeemed' && redeem.effect === null,
'redeem-once: second redemption grants nothing');
dev = redeem.state;
redeem = m.redeemDevCode(dev, 'DEV-CASH-1000', DAY + 2);
check(redeem.ok && redeem.effect.cash === 1000
  && redeem.effect.currency === 'scrap-credits-in-game-only'
  && redeem.effect.paidBalance === false && redeem.effect.convertsCredits === false
  && redeem.effect.canon === false,
'DEV-CASH-1000 is in-game scrap credits only, never paid balance');
dev = redeem.state;
redeem = m.redeemDevCode(dev, 'NOPE-123', DAY + 3);
check(!redeem.ok && redeem.outcome === 'unknown-code' && redeem.effect === null,
'unknown code grants nothing');
dev = redeem.state;
check(dev.audit.length === 4
  && dev.audit.map((a) => a.outcome).join()
    === 'redeemed,already-redeemed,redeemed,unknown-code',
'every attempt audit-logged, denied ones included');
check(m.sanitizeDevCodeState({ ...dev, cheatAssisted: false }).cheatAssisted === true,
'cheatAssisted latch re-derived from redemption record (hand-edit cannot clear)');
check(m.sanitizeDevCodeState({ redeemed: { 'DEV-FAKE': DAY } }).cheatAssisted === false,
'forged redemption record dropped, no fake latch');
const gear = m.redeemDevCode(dev, 'DEV-GEAR-FIELD', DAY + 4);
check(gear.ok && gear.effect.items.join()
  === 'reinforced-staff,scout-boots,filter-coat',
'DEV-GEAR-FIELD items returned for host inventory');
const sleeve = m.redeemDevCodeIntoSave(
  { xp: 10, cash: 5, permissions: [] }, gear.state, 'DEV-GEAR-SLEEVE', DAY + 5);
check(sleeve.ok && sleeve.save.permissions.includes('sleeve-prototype')
  && sleeve.save.xp === 10 && sleeve.save.cash === 5,
'legacy save helper applies permission only for DEV-GEAR-SLEEVE');
check(m.devCodeStatus(sleeve.state).remainingCodes.length === 0,
'all four codes redeemed exactly once in status');
const devStore = fakeStorage();
check(m.saveDevCodeState(sleeve.state, devStore)
  && m.loadDevCodeState(devStore).cheatAssisted === true,
'dev code state persists with latch');
let capped = m.emptyDevCodeState();
for (let i = 0; i < 130; i += 1) capped = m.redeemDevCode(capped, `BAD-${i}`, DAY + i).state;
check(capped.audit.length === m.DEV_CODE_AUDIT_LIMIT, 'dev audit log capped');

// ---- Scan readout ----------------------------------------------------
const enemy = {
  id: 'raider-1', name: 'RAIDER', level: 4, weapon: 'katana',
  state: { hp: 30, maxHp: 60, isDown: false }, ai: { alert: 'spotted' },
};
const readout = m.scanEnemyReadout(enemy, 12);
check(readout.hp === 30 && readout.maxHp === 60 && readout.healthPercent === 50
  && readout.state === 'HOSTILE' && readout.confidence === 'LIVE'
  && readout.abilities.includes('QUICK SLASH') && readout.weaknesses.length === 2
  && readout.revealsIntent === false && readout.grants === false,
'scanEnemy readout donor fields + canon-safe flags');
check(m.scanEnemyReadout(null) === null
  && m.scanEnemyReadout({ state: { hp: 0, maxHp: 10 }, ai: {} }).state === 'DOWN',
'scan readout null target / DOWN state');
const bonded = { scannerGrant: { kind: 'ajaye-scanner-grant', grantedBy: 'ajaye', grantedToId: 'ajaye', storyBeat: 'first-tower', at: 0, cipherBond: false }, holderId: 'ajaye', distanceMetres: 10, nowMs: DAY };
check(m.evaluateScan(enemy, { ...bonded, scannerGrant: null }).reason
  === 'ajaye-grant-required', 'scan refused without Ajaye grant (no player bond)');
check(m.evaluateScan(enemy, { ...bonded, holderId: 'operative-1' }).reason
  === 'ajaye-grant-required', 'scan refused for a holder Ajaye did not grant');
check(m.evaluateScan(enemy, { ...bonded, distanceMetres: m.SCAN_RANGE_METRES + 1 }).reason
  === 'out-of-range', 'scan refused beyond range');
check(m.evaluateScan(enemy, { ...bonded, distanceMetres: undefined, nowMs: DAY }).reason
  === 'out-of-range', 'scan refused when distance unknown (fail closed)');
const scanned = m.evaluateScan(enemy, bonded);
check(scanned.ok && scanned.readout.confidence === 'LIVE'
  && scanned.cooldownUntilMs === DAY + m.SCAN_COOLDOWN_MS,
'Ajaye-granted in-range scan succeeds with cooldown window');
const cooling = m.evaluateScan(enemy, {
  ...bonded, nowMs: DAY + 1000, scanState: scanned.state,
});
check(!cooling.ok && cooling.reason === 'cooldown'
  && cooling.cooldownRemainingMs === m.SCAN_COOLDOWN_MS - 1000
  && cooling.state.lastScanAtMs === DAY,
'cooldown refusal reports remaining and does not restart cooldown');
const rescanned = m.evaluateScan(enemy, {
  ...bonded, nowMs: DAY + m.SCAN_COOLDOWN_MS, scanState: scanned.state,
});
check(rescanned.ok && rescanned.readout.confidence === 'CACHED',
're-scan after cooldown is CACHED');
check(m.scanCooldownView(scanned.state, DAY + 1000).ready === false
  && m.scanCooldownView(scanned.state, DAY + m.SCAN_COOLDOWN_MS).ready === true,
'scan cooldown HUD view');
const dirty = m.scanEnemyReadout({
  id: '<script>', name: '  A   B ', level: 999,
  abilities: ['<b>X</b>', 'Y'.repeat(80)], weaknesses: [],
  state: { hp: 9999, maxHp: 10 }, ai: { alert: 'suspicious' },
});
check(dirty.level === 99 && dirty.hp === 10 && dirty.state === 'ALERT'
  && !JSON.stringify(dirty).includes('<'),
'scan readout sanitises/clamps hostile snapshot fields');

// ---- Daily tracker ---------------------------------------------------
const pick = m.dailyFor('2026-12-15');
check(pick && pick.dateKey === '2026-12-15'
  && m.dailyFor(DATE).challenge.id === pick.challenge.id
  && m.dailyFor('2026-02-31') === null,
'seeded daily pick deterministic per UTC day, impossible date rejected');
check(pick.photoPrompt === m.photo.photoPrompt(new Date('2026-12-15T12:00:00Z')),
'photo prompt is the existing photo-mode prompt (linked, not duplicated)');
check(m.DAILY_CHALLENGES.length === 8
  && m.DAILY_CHALLENGES.every((c) => c.displayOnly && c.convertsCredits === false),
'donor 8 daily challenges, display-only, credits never convert');
// Donor parity: same seed -> same challenge id as 3D daily-photo.js.
const donorPath = ['The-5-Sleeves-3D', '3d']
  .map((d) => join(root, '..', d, 'src', 'daily-photo.js'))
  .find((candidate) => existsSync(candidate));
if (donorPath) {
  const donor = await import(pathToFileURL(donorPath).href);
  for (const key of ['2026-12-15', '2026-01-01', '2027-06-30']) {
    check(donor.dailyFor(key).seed === m.dailyFor(key).seed
      && donor.dailyFor(key).challenge.id === m.dailyFor(key).challenge.id,
    `daily seed/challenge matches donor for ${key}`);
  }
} else {
  console.log('skip - donor daily-photo.js not beside target');
}
// Generic completer for whatever challenge a day seeds.
const completeDay = (state, nowMs) => {
  const row = m.dailyFor(new Date(nowMs)).challenge;
  if (row.kind === 'unique') {
    let s = state; let r;
    for (let i = 0; i < row.target; i += 1) {
      r = m.recordDailyEvent(s, row.event, { id: `id-${i}` }, nowMs); s = r.state;
    }
    return r;
  }
  if (row.kind === 'max') {
    return m.recordDailyEvent(state, row.event, { activated: row.target }, nowMs);
  }
  return m.recordDailyEvent(state, row.event, { amount: row.target }, nowMs);
};
let daily = completeDay(m.emptyDailyTrackerState('2026-12-15'), DAY);
check(daily.completed && daily.newlyCompleted && daily.streak === 1
  && daily.grants === false && /display only/.test(daily.rewardTitle),
'daily completion: streak 1, display-only title, grants nothing');
const again = completeDay(daily.state, DAY + 1000);
check(again.completed && !again.newlyCompleted && again.state.totalCompleted === 1,
'same-day repeat events never double-count completion');
const nextDay = completeDay(daily.state, DAY + 86400000);
check(nextDay.newlyCompleted && nextDay.streak === 2
  && nextDay.state.totalCompleted === 2,
'consecutive-day completion continues challenge streak');
const gapState = {
  ...m.emptyDailyTrackerState('2026-12-15'),
  streak: 5, bestStreak: 5, lastCompletedDateKey: '2026-12-10', totalCompleted: 5,
};
check(completeDay(gapState, DAY).streak === 1,
'gap in completions restarts challenge streak at 1');
const stale = m.sanitizeDailyTrackerState(
  { dateKey: '2026-12-01', progress: 99, seen: ['a'], streak: 2,
    lastCompletedDateKey: '2026-12-01', totalCompleted: 2 },
  '2026-12-15');
check(stale.dateKey === '2026-12-15' && stale.progress === 0 && stale.totalCompleted === 2,
'stale day resets progress, keeps history');
check(m.recordDailyEvent(daily.state, 'enemy-down', { amount: 5 }, DAY - 86400000)
  .state.dateKey === '2026-12-15',
'wound-back clock never rolls the daily save backwards');
// Trial / grade predicates from the donor still gate progress.
const parryDay = (() => {
  for (let i = 0; i < 365; i += 1) {
    const key = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    if (m.dailyFor(key).challenge.id === 'last-moment') return key;
  }
  return null;
})();
check(!!parryDay, 'a last-moment day exists in 2026');
const parryMs = Date.parse(`${parryDay}T12:00:00Z`);
check(!m.recordDailyEvent(null, 'parry', { grade: 'good' }, parryMs).completed
  && m.recordDailyEvent(null, 'parry', { grade: 'perfect' }, parryMs).completed
  && !m.recordDailyEvent(null, 'parry', { grade: 'perfect', by: 'enemy' }, parryMs).completed,
'parry predicate: only the player perfect parry counts');
// Photo prompt tick: once per day, display only.
let photo = m.markDailyPhotoDone(m.emptyDailyTrackerState('2026-12-15'), DAY);
check(photo.newlyDone && photo.photoPrompt === pick.photoPrompt
  && !m.markDailyPhotoDone(photo.state, DAY + 1000).newlyDone
  && photo.state.totalPhotoPrompts === 1,
'photo prompt ticked once per UTC day');
// Reconciliation: login + social quests are read/delegated, not duplicated.
const loginState = { ...m.dailyLogin.EMPTY_DAILY_LOGIN };
const claim1 = m.claimDailyLoginViaTracker(loginState, DAY);
const claim2 = m.claimDailyLoginViaTracker(claim1.state, DAY + 1000);
check(claim1.claimed && !claim2.claimed && claim2.reason === 'already-claimed',
'login plaque claimed once via DailyLogin delegation, never twice');
const dailyView = m.dailyTrackerView(daily.state, { nowMs: DAY, loginState: claim1.state });
check(dailyView.login.claimedToday === true && dailyView.login.activeStreak === 1
  && dailyView.streak === 1,
'view shows DailyLogin streak separately from challenge streak');
check(JSON.stringify(dailyView.socialQuestIds)
  === JSON.stringify(m.socialDaily.dailyQuestsFor('2026-12-15').map((q) => q.id))
  && dailyView.socialQuestIds.length === 3,
'view lists socialDaily quest ids without re-tracking them');
check(dailyView.grants === false && /nothing is paid twice/.test(dailyView.note),
'daily view honesty note: no double rewards');
const dailyStore = fakeStorage();
check(m.saveDailyTrackerState(daily.state, dailyStore)
  && m.loadDailyTrackerState(dailyStore, '2026-12-15').totalCompleted === 1,
'daily tracker state persists through storage');

// ---- Onboarding cards ------------------------------------------------
check(m.ONBOARDING_CARDS.length === 8
  && m.onboardingDevice('keyboard') === 'pc'
  && m.onboardingDevice('gamepad') === 'pad'
  && m.onboardingDevice('touch') === 'touch'
  && m.onboardingDevice('???') === 'pc',
'8 cards; host device spellings normalised pc/pad/touch');
const movePc = m.onboardingCardView(1, 'keyboard');
const movePad = m.onboardingCardView(1, 'gamepad');
const moveTouch = m.onboardingCardView(1, 'touch');
check(/WASD/.test(movePc.body) && /left stick/.test(movePad.body)
  && /on-screen stick/.test(moveTouch.body)
  && movePc.progressLabel === 'Card 2 of 8',
'device-specific card bodies + progress label');
check(/left forearm/.test(m.onboardingCardView(0, 'pc').body)
  && /not a fifth domain/.test(m.onboardingCardView(2, 'pc').body)
  && /first to 3/.test(m.onboardingCardView(3, 'pad').body),
'onboarding canon copy: left forearm, Dark, Sensei first-to-3');
const progress = m.onboardingProgressModel({ index: 3 });
check(progress.done === 3 && progress.percent === 38
  && progress.pips.filter((p) => p.state === 'done').length === 3
  && progress.pips[3].state === 'current'
  && m.onboardingProgressModel({ completed: true }).percent === 100,
'onboarding progress model pips/percent');
const deck = m.createOnboardingDeck({ device: 'gamepad' });
check(deck.show().device === 'pad' && deck.next().index === 1
  && deck.back().index === 0 && deck.setDevice('touch').device === 'touch',
'deck show/next/back/setDevice');
const skipped = deck.skip();
check(skipped.seen === true && skipped.completed === false && deck.open === false
  && deck.next() === null,
'deck skip marks seen, closes, grants nothing');
const deck2 = m.createOnboardingDeck({ device: 'pc', state: skipped });
deck2.show();
let last = null;
for (let i = 0; i < 8; i += 1) last = deck2.next();
check(last.completed === true && last.seen === true && last.furthestIndex === 7,
'deck next on last card finishes; reopening restarts at card 1');
check(m.shouldAutoOpenOnboardingCards(null, 'title') === true
  && m.shouldAutoOpenOnboardingCards(skipped, 'title') === false
  && m.shouldAutoOpenOnboardingCards(null, 'story') === false,
'auto-open only first run on title screen');
check(m.sanitizeOnboardingCardsState({ seen: 'yes', device: 'vr', furthestIndex: 99 })
  .furthestIndex === 7,
'onboarding state sanitise clamps and drops bad device');
const onboardStore = fakeStorage();
check(m.saveOnboardingCardsState(last, onboardStore)
  && m.loadOnboardingCardsState(onboardStore).completed === true,
'onboarding state persists through storage');

// ---- Source guards ---------------------------------------------------
for (const file of ['fieldJournal', 'codexTracker', 'devcodes',
  'scanReadout', 'dailyTracker', 'onboardingCards']) {
  const src = readFileSync(join(root, 'src', 'game', `${file}.ts`), 'utf8');
  check(!/from '\.\.\/(App|components\/)/.test(src)
    && !src.includes('FiveSleevesEngine') && !src.includes('PresentationPanel'),
  `${file}.ts does not import App/engine/panel (coordinator wires)`);
}

console.log(`\nPASS check-journal-codex (${n} checks)`);

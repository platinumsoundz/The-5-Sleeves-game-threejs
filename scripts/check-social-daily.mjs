#!/usr/bin/env node
// Social + daily shell checks: identical seeded design with the 3D game
// (3d/src/social-daily.js), honest empty/disabled online states, no fake
// players, display-only rewards, credits never convert.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-social-daily-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/socialDaily.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const DAY = Date.UTC(2026, 11, 15, 12);
const FRIENDS = ['Rin', 'Moss', 'Vale', 'Ivy'];

check(m.SOCIAL_ENDPOINT === null && m.ONLINE_SOCIAL_ENABLED === false,
  'endpoint null, online social disabled');
check(JSON.stringify(m.SOCIAL_FEATURES.map((f) => f.id)) === JSON.stringify([
  'friend-list', 'friend-party', 'messages', 'notice-board',
  'send-gifts', 'daily-rewards', 'daily-quests', 'login-streak']),
'all 8 features modelled');
check(m.SOCIAL_FEATURES.filter((f) => f.mode === 'account-gated-disabled').length === 3,
  'party/messages/gifts account-gated disabled');
check(JSON.stringify([...m.SOCIAL_DOMAINS]) === JSON.stringify(['wind', 'water', 'earth', 'fire']),
  'four domains only');
check(m.GIFT_CATALOGUE.every((g) => g.creditCost === null && g.convertsCredits === false
  && g.displayOnly && (g.domain === null || m.SOCIAL_DOMAINS.includes(g.domain))),
'gift plaques display-only, no credit cost, credits never convert');
check(!/cipher|darkness/i.test(JSON.stringify(m.GIFT_CATALOGUE)),
  'no Cipher/Darkness gift or domain');
const notices = JSON.stringify(m.DEVELOPER_NOTICES);
check(/Dark is the Darkness-spirit identity, not a fifth domain/.test(notices)
  && /Cipher joins Ajaye only after the first tower/.test(notices)
  && /left forearm/.test(notices)
  && /first to 3 clean touches, nonlethal/.test(notices),
'canon notices: Dark, Cipher after first tower, left forearm, Sensei first-to-3 nonlethal');
check(m.DEVELOPER_NOTICES.every((x) => x.source === 'bundled-with-build' && x.live === false),
  'notices bundled, not live');

// Cross-game pin: identical to 3d/test/social-daily.test.js.
check(JSON.stringify(m.dailyQuestsFor('2026-12-15').map((q) => q.id))
  === JSON.stringify(['saddle-up', 'thread-of-the-day', 'one-channel']),
'2026-12-15 daily quests match the 3D game exactly');
for (const key of ['2026-01-01', '2026-06-30', '2027-02-28']) {
  const quests = m.dailyQuestsFor(key);
  check(quests.length === 3 && new Set(quests.map((q) => q.id)).size === 3,
    `${key}: 3 distinct seeded quests`);
}
check(m.dailyQuestsFor('2026-02-31').length === 0, 'impossible date rejected');
let yearOk = true;
for (let day = 0; day < 365; day += 1) {
  const key = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
  yearOk = yearOk && new Set(m.dailyQuestsFor(key).map((q) => q.id)).size === 3;
}
check(yearOk, 'all 365 dates in 2026 yield 3 distinct quests promptly');
// Donor checkout may be sibling '3d' (big-build) or 'The-5-Sleeves-3D' (pulled).
import { existsSync } from 'node:fs';
const donorPath = ['3d', 'The-5-Sleeves-3D']
  .map((d) => join(process.cwd(), '..', d, 'src', 'social-daily.js'))
  .find((candidate) => existsSync(candidate));
const js = donorPath ? readFileSync(donorPath, 'utf8') : '';
for (const id of ['road-held', 'two-places', 'sensei-nods', 'dawn-claim', 'step-up',
  'tide-lantern', 'notice-canon']) {
  check(js.includes(`'${id}'`), `3D catalogue has ${id}`);
}

let state = m.emptySocialDaily();
let view = m.socialDailyView(state, { friendNames: FRIENDS, nowMs: DAY });
check(view.party.slots.length === 4 && view.party.slots[0].isLocalPlayer
  && view.party.slots.slice(1).every((s) => s.empty && s.name === null),
'party: you + honest empty slots, no fake players');
check(m.togglePartyPlan(state, FRIENDS, 'Stranger', DAY).ok === false,
  'party plan rejects non-friends');
check(m.togglePartyPlan(state, [...FRIENDS, 'Cipher'], 'Cipher', DAY).ok === false,
  'Cipher can never be a party entry');
for (const name of FRIENDS.slice(0, 3)) {
  const result = m.togglePartyPlan(state, FRIENDS, name, DAY);
  check(result.ok && /no invite was sent/.test(result.message), `plan with ${name}`);
  state = result.state;
}
check(m.togglePartyPlan(state, FRIENDS, 'Ivy', DAY).reason === 'party-full',
  'party plan caps at 3 companions');
const invite = m.inviteParty(state);
check(!invite.ok && invite.reason === 'account-required' && invite.endpoint === null
  && invite.sent === false, 'invite disabled, account-gated, endpoint null');

view = m.socialDailyView(state, { friendNames: FRIENDS, nowMs: DAY });
check(view.messages.inbox.length === 0 && view.messages.sendEnabled === false,
  'inbox honestly empty, send disabled');
const draft = m.saveMessageDraft(state, FRIENDS, { to: 'Rin', body: 'Road at dawn?' }, DAY);
check(draft.ok && /has not been sent/.test(draft.message), 'draft saved unsent locally');
state = draft.state;
check(m.sendMessage(state).sent === false, 'sendMessage sends nothing');
state = m.deleteMessageDraft(state, 'Rin', DAY).state;
check(state.drafts.length === 0, 'draft deleted');
const forged = m.sanitizeSocialDaily(
  { drafts: [{ to: 'Rin', body: 'x', sent: true, delivered: true }] }, DAY);
check(JSON.stringify(Object.keys(forged.drafts[0]).sort())
  === JSON.stringify(['body', 'to', 'updatedAt']), 'forged sent flags dropped');

check(view.unreadNoticeCount === m.DEVELOPER_NOTICES.length, 'notices start unread');
state = m.markNoticeRead(state, m.DEVELOPER_NOTICES[0].id, DAY).state;
check(m.socialDailyView(state, { friendNames: FRIENDS, nowMs: DAY }).unreadNoticeCount
  === m.DEVELOPER_NOTICES.length - 1, 'mark read persists locally');
check(m.markNoticeRead(state, 'notice-invented', DAY).ok === false,
  'invented notices rejected');

const queued = m.queueGiftIntent(state, FRIENDS, { to: 'Rin', giftId: 'gale-kite' }, DAY);
check(queued.ok && /Nothing was sent or deducted; credits never convert/.test(queued.message),
  'gift queued unsent, nothing deducted');
state = queued.state;
check(state.giftIntents[0].status === 'unsent-local'
  && m.socialDailyView(state, { friendNames: FRIENDS, nowMs: DAY }).gifts.queue[0].sent === false,
'queued gift is unsent');
check(m.sendGift(state).reason === 'account-required', 'send gift disabled');
state = m.removeGiftIntent(state, 0, DAY).state;
check(state.giftIntents.length === 0, 'queued gift removed');

let daily = m.emptySocialDaily();
daily = m.recordDailyQuestEvent(daily, 'enemy-down', {}, DAY).state;
check(m.dailyQuestView(daily, DAY).completedCount === 0,
  'non-seeded event gives no progress');
daily = m.recordDailyQuestEvent(daily, 'mount-summon', {}, DAY).state;
daily = m.recordDailyQuestEvent(daily, 'quest-complete', { id: 'first-link' }, DAY).state;
daily = m.recordDailyQuestEvent(daily, 'quest-complete', { id: 'first-link' }, DAY).state;
daily = m.recordDailyQuestEvent(daily, 'tower-channel', {}, DAY).state;
const done = m.dailyQuestView(daily, DAY);
check(done.completedCount === 3 && done.totalCompleted === 3,
  'seeded quests complete from fed events only');
const claimed = m.claimDailyQuest(daily, 'saddle-up', DAY);
check(claimed.ok && /Display only/.test(claimed.message), 'claim display plaque');
daily = claimed.state;
check(m.claimDailyQuest(daily, 'saddle-up', DAY).reason === 'already-claimed',
  'claim once per UTC day');
const tomorrow = m.dailyQuestView(daily, DAY + 86_400_000);
check(tomorrow.completedCount === 0 && tomorrow.totalCompleted === 3
  && tomorrow.totalClaimed === 1, 'UTC rollover resets progress, keeps totals');
const forgedDaily = m.sanitizeSocialDaily({ daily: {
  dateKey: '2026-12-15', progress: { 'road-held': 5, 'saddle-up': 1 },
  claimedQuestIds: ['road-held', 'saddle-up'], totalCompleted: 9 } }, DAY);
check(JSON.stringify(forgedDaily.daily.progress) === JSON.stringify({ 'saddle-up': 1 })
  && JSON.stringify(forgedDaily.daily.claimedQuestIds) === JSON.stringify(['saddle-up']),
'forged unseeded progress/claims dropped');

const map = new Map();
const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
check(m.saveSocialDaily(state, storage, DAY) === true, 'save persists');
check(JSON.stringify(m.loadSocialDaily(storage, DAY).partyPlan)
  === JSON.stringify(state.partyPlan), 'load round-trips party plan');
check(m.isSocialDailySave(JSON.parse(map.get(m.SOCIAL_DAILY_KEY))) === true,
  'save-bundle shape valid');
check(/account-gated and disabled; nothing is sent/
  .test(m.socialDailySummary(m.emptySocialDaily(), FRIENDS, DAY)), 'summary is honest');

// Wiring pins.
const app = readFileSync(join(process.cwd(), 'src', 'App.tsx'), 'utf8');
const panel = readFileSync(join(process.cwd(), 'src', 'components', 'GuildSocial.tsx'), 'utf8');
const transfer = readFileSync(join(process.cwd(), 'src', 'game', 'saveTransfer.ts'), 'utf8');
for (const event of ['enemy-down', 'quest-complete', 'place-visited', 'tower-channel',
  'sensei-spar-win', 'daily-login-claim', 'level-up', 'mount-summon']) {
  check(app.includes(`feedDailyQuest('${event}'`), `App feeds ${event} from real play`);
}
for (const tab of ['party', 'messages', 'notices', 'gifts', 'daily']) {
  check(panel.includes(`id: '${tab}'`), `GuildSocial has ${tab} tab`);
}
check((panel.match(/account required — disabled/g) || []).length >= 3,
  'invite/send/gift buttons disabled and account-gated');
check(panel.includes('DailyLoginPanel'), 'daily tab reuses login streak/rewards panel');
check(transfer.includes('SOCIAL_DAILY_KEY'), 'slot travels in save export/import');
console.log(`social-daily checks: ${n} passed`);

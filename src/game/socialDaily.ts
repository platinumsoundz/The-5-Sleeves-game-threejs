// Friend party plan + messages + developer notices + gifts + daily quests.
//
// Shared design with 3d/src/social-daily.js: identical catalogue,
// identical UTC seed, identical state shape and honesty rules; only the
// storage key and host wiring differ. Reuses the existing friends list
// (guildSocial.ts) and daily-login streak (dailyLogin.ts) — this module
// owns neither and duplicates neither.
//
// NO FAKE PLAYERS, NO FAKE ONLINE: there is no account system and no
// backend, so SOCIAL_ENDPOINT is null and every send/invite action is
// disabled and account-gated. What works locally, honestly labelled:
//   * party PLAN — pick up to 3 existing friend labels as "who I would
//     invite"; nobody is invited, joined or shown online, empty slots
//     stay empty;
//   * message DRAFTS — saved on this device, never sent; inbox is an
//     honest empty state;
//   * developer notice board — notices bundled with this build (labelled
//     bundled, not a live feed), read/unread kept locally;
//   * gift INTENTS — display-only plaques queued locally, never sent,
//     nothing deducted; credits never convert into gifts or vice versa;
//   * daily quests — 3 seeded from the UTC date (same for everyone, no
//     server), progress fed only by events the game already emits,
//     claiming grants a display plaque only.
// Canon: four domains Wind/Water/Earth/Fire; Dark is the Darkness-spirit
// identity, not a domain; Cipher is Ajaye’s bonded ally, available only
// after the first tower, never a friend/party/gift recipient; Ajaye's
// Sleeve is on the left forearm; Sensei spars are first-to-3, nonlethal.
import { isUtcDateKey, utcDateKey } from './dailyLogin';

const dateKeyUTC = (date: Date): string => utcDateKey(date);
const isDateKey = isUtcDateKey;
// Same FNV-1a seed as 3D's dailySeed (daily-photo.js) so the UTC pick matches.
function dailySeed(key: string): number {
  let hash = 0x811c9dc5;
  for (const ch of String(key || '')) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

export interface SocialFeature { id: string; label: string; mode: string; note: string; endpoint: null; displayOnly: true }
export interface GiftPlaque { id: string; name: string; glyph: string; domain: string | null; desc: string; displayOnly: true; creditCost: null; convertsCredits: false }
export interface DeveloperNotice { id: string; date: string; title: string; body: string; source: string; live: false; displayOnly: true }
export interface DailyQuest { id: string; title: string; desc: string; glyph: string; event: string; kind: string; target: number; reward: string; displayOnly: true; convertsCredits: false }
export interface MessageDraft { to: string; body: string; updatedAt: number | null }
export interface GiftIntent { to: string; giftId: string; note: string; createdAt: number | null; status: 'unsent-local' }
export interface SocialDailyState {
  version: number; partyPlan: string[]; drafts: MessageDraft[];
  giftIntents: GiftIntent[]; readNoticeIds: string[];
  daily: { dateKey: string | null; progress: Record<string, number>;
    seen: Record<string, string[]>; claimedQuestIds: string[];
    totalCompleted: number; totalClaimed: number };
}
export interface SocialDailyResult {
  ok: boolean; state: SocialDailyState; reason?: string; message: string;
  sent: false; endpoint: null; displayOnly: true;
}
type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);


export const SOCIAL_DAILY_KEY = 'sleeves-threejs.social-daily.v1';
export const SOCIAL_DAILY_VERSION = 1;
/** No backend exists: online social actions have nowhere to go. */
export const SOCIAL_ENDPOINT = null;
export const ONLINE_SOCIAL_ENABLED = false;
export const MAX_PARTY_COMPANIONS = 3; // + you = party of 4, when accounts exist
export const MAX_DRAFTS = 20;
export const MAX_GIFT_INTENTS = 20;
export const MAX_MESSAGE_CHARS = 280;
export const SOCIAL_DOMAINS = Object.freeze(['wind', 'water', 'earth', 'fire']);

export const SOCIAL_FEATURES: readonly SocialFeature[] = Object.freeze([
  { id: 'friend-list', label: 'Friend list', mode: 'local-labels',
    note: 'Names you typed, on this device. Presence unknown.' },
  { id: 'friend-party', label: 'Friend party', mode: 'account-gated-disabled',
    note: 'Plan who you would invite locally; inviting needs an account service that does not exist yet.' },
  { id: 'messages', label: 'Messages', mode: 'account-gated-disabled',
    note: 'Drafts save locally and are never sent; the inbox is empty because nothing can arrive.' },
  { id: 'notice-board', label: 'Developer notice board', mode: 'bundled-local',
    note: 'Notices bundled with this build, not a live feed.' },
  { id: 'send-gifts', label: 'Send gifts', mode: 'account-gated-disabled',
    note: 'Queue a display-only plaque locally; sending needs an account service. Credits never convert.' },
  { id: 'daily-rewards', label: 'Daily rewards', mode: 'local',
    note: 'Seven-day display plaques from the daily-login track, claimed locally per UTC day.' },
  { id: 'daily-quests', label: 'Daily quests', mode: 'local',
    note: 'Three quests seeded by UTC date; progress from real play events on this device.' },
  { id: 'login-streak', label: 'Login streak', mode: 'local',
    note: 'Consecutive UTC claim days, stored on this device only.' }
].map(row => Object.freeze({ ...row, endpoint: null as null, displayOnly: true as const })));

// Display-only gift plaques. No price field exists by design: credits
// never convert into gifts, gifts never convert back, nothing is spent.
export const GIFT_CATALOGUE: readonly GiftPlaque[] = Object.freeze([
  { id: 'circuit-card', name: 'Circuit Card', glyph: '✦', domain: null,
    desc: 'A cyan circuit greeting card, as on the title screen.' },
  { id: 'gale-kite', name: 'Gale Kite', glyph: '≋', domain: 'wind',
    desc: 'A spring kite for the first warm Wind.' },
  { id: 'tide-lantern', name: 'Tide Lantern', glyph: '≈', domain: 'water',
    desc: 'A lantern over dark Water. It stabilises — it does not fix.' },
  { id: 'basalt-token', name: 'Basalt Token', glyph: '⬢', domain: 'earth',
    desc: 'Counted stores, patched walls: an Earth token, held together.' },
  { id: 'ember-charm', name: 'Ember Charm', glyph: '☀', domain: 'fire',
    desc: 'Long-light ember, for the Fire vigil through bright nights.' },
  { id: 'golden-mist-note', name: 'Golden Mist Note', glyph: '☁', domain: null,
    desc: 'A note carried in golden mist. Display only; it grants no Sleeve and no power.' }
].map(row => Object.freeze({
  ...row, displayOnly: true as const, creditCost: null as null, convertsCredits: false as const
})));
const GIFT_BY_ID = new Map<string, GiftPlaque>(GIFT_CATALOGUE.map(row => [row.id, row]));
export function giftById(id: unknown): GiftPlaque | null { return typeof id === 'string' ? GIFT_BY_ID.get(id) || null : null; }

// Bundled with the build — deliberately NOT presented as live developer
// posts. A real board needs the same missing account/notice service.
export const DEVELOPER_NOTICES: readonly DeveloperNotice[] = Object.freeze([
  { id: 'notice-local-shell', date: '2026-12-14', title: 'Social is a local shell for now',
    body: 'Friends, party plans, message drafts and gift queues live on this device only. There is no account service yet, so nobody can be invited, messaged or sent a gift — and no fake players are shown to pretend otherwise.' },
  { id: 'notice-daily-utc', date: '2026-12-14', title: 'Daily quests and login plaques run on UTC',
    body: 'Three daily quests are seeded from the UTC date, so every build shows the same three. Login rewards are display plaques on a seven-day cycle; claiming grants no credits, items or power, and credits never convert.' },
  { id: 'notice-canon', date: '2026-12-14', title: 'Canon reminders',
    body: 'The four domains are Wind, Water, Earth and Fire; Dark is the Darkness-spirit identity, not a fifth domain. Cipher joins Ajaye only after the first tower. Ajaye wears the Sleeve on the left forearm, and Sensei spars are first to 3 clean touches, nonlethal.' }
].map(row => Object.freeze({ ...row, source: 'bundled-with-build', live: false as const, displayOnly: true as const })));
const NOTICE_IDS = new Set(DEVELOPER_NOTICES.map(row => row.id));

// Daily quest pool. `event` is the shared vocabulary both games feed from
// real play (3D game events; Three.js stat/mission deltas). kind mirrors
// daily-photo: count per event, unique distinct payload ids, once.
export const DAILY_QUEST_POOL: readonly DailyQuest[] = Object.freeze([
  { id: 'road-held', title: 'Hold the Road', desc: 'Down 5 raiders today.', glyph: '✦',
    event: 'enemy-down', kind: 'count', target: 5, reward: 'Road Held plaque' },
  { id: 'thread-of-the-day', title: 'Thread of the Day', desc: 'Complete a quest today.', glyph: '❖',
    event: 'quest-complete', kind: 'unique', target: 1, reward: 'Thread plaque' },
  { id: 'two-places', title: 'Two Places', desc: 'Reach 2 distinct places today.', glyph: '✧',
    event: 'place-visited', kind: 'unique', target: 2, reward: 'Cartographer plaque' },
  { id: 'one-channel', title: 'One Channel', desc: 'Align a tower channel or pylon today. The link stabilises — it does not fix.', glyph: '♜',
    event: 'tower-channel', kind: 'count', target: 1, reward: 'Channel plaque' },
  { id: 'sensei-nods', title: 'Sensei Nods', desc: 'Win a spar against Sensei today (first to 3, nonlethal).', glyph: '◈',
    event: 'sensei-spar-win', kind: 'once', target: 1, reward: 'Sensei Nods plaque' },
  { id: 'dawn-claim', title: 'Dawn Claim', desc: 'Claim today’s daily login plaque.', glyph: '◐',
    event: 'daily-login-claim', kind: 'once', target: 1, reward: 'Dawn plaque' },
  { id: 'step-up', title: 'Step Up', desc: 'Gain a level today.', glyph: '⬢',
    event: 'level-up', kind: 'count', target: 1, reward: 'Step Up plaque' },
  { id: 'saddle-up', title: 'Saddle Up', desc: 'Summon a mount or vehicle today.', glyph: '≋',
    event: 'mount-summon', kind: 'once', target: 1, reward: 'Saddle plaque' }
].map(row => Object.freeze({ ...row, displayOnly: true as const, convertsCredits: false as const })));
const QUEST_BY_ID = new Map<string, DailyQuest>(DAILY_QUEST_POOL.map(row => [row.id, row]));
export const DAILY_QUEST_EVENTS = Object.freeze(
  [...new Set(DAILY_QUEST_POOL.map(row => row.event))]);
export const DAILY_QUEST_COUNT = 3;

/** The 3 quests for a UTC date key — identical in both games. */
export function dailyQuestsFor(dateKey: string): readonly DailyQuest[] {
  if (!isDateKey(dateKey)) return Object.freeze([]);
  const seed = dailySeed(`social-daily:${dateKey}`);
  const picks: DailyQuest[] = [];
  const start = seed % DAILY_QUEST_POOL.length;
  const stride = 1 + (Math.floor(seed / DAILY_QUEST_POOL.length)
    % (DAILY_QUEST_POOL.length - 1));
  for (let i = 0; picks.length < DAILY_QUEST_COUNT; i += 1) {
    let index = (start + i * stride) % DAILY_QUEST_POOL.length;
    while (picks.includes(DAILY_QUEST_POOL[index])) {
      index = (index + 1) % DAILY_QUEST_POOL.length;
    }
    picks.push(DAILY_QUEST_POOL[index]);
  }
  return Object.freeze(picks);
}

const RESERVED = new Set(['cipher', 'ajaye']);
export function cleanRecipient(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 28) return null;
  if ([...name].some(ch => {
    const code = ch.codePointAt(0) ?? 0;
    return ch === '<' || ch === '>' || code <= 0x1f
      || (code >= 0x7f && code <= 0x9f) || (code >= 0x200b && code <= 0x200f)
      || (code >= 0x202a && code <= 0x202e) || (code >= 0x2060 && code <= 0x2064)
      || code === 0xfeff;
  })) return null;
  if (RESERVED.has(name.toLowerCase())) return null;
  return name;
}
function cleanText(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return [...raw].filter(ch => {
    const code = ch.codePointAt(0) ?? 0;
    return (code > 0x1f || ch === '\n') && !(code >= 0x7f && code <= 0x9f)
      && !(code >= 0x200b && code <= 0x200f) && !(code >= 0x202a && code <= 0x202e)
      && code !== 0xfeff && ch !== '<' && ch !== '>';
  }).join('').trim().slice(0, max).trim();
}
function cleanCount(value: unknown, cap: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(cap, Math.floor(n)) : 0;
}
function cleanAt(value: unknown, nowMs: number): number | null {
  const at = Number(value);
  return Number.isFinite(at) && at > 0 ? Math.min(Math.floor(at), nowMs) : null;
}

export function emptySocialDaily(): SocialDailyState {
  return {
    version: SOCIAL_DAILY_VERSION,
    partyPlan: [], drafts: [], giftIntents: [], readNoticeIds: [],
    daily: { dateKey: null, progress: {}, seen: {}, claimedQuestIds: [],
      totalCompleted: 0, totalClaimed: 0 }
  };
}

export function sanitizeSocialDaily(raw: unknown, nowMs: number = Date.now()): SocialDailyState {
  const state = emptySocialDaily();
  if (!isRaw(raw)) return state;
  const now = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  const seenNames = new Set<string>();
  if (Array.isArray(raw.partyPlan)) {
    for (const entry of raw.partyPlan) {
      const name = cleanRecipient(typeof entry === 'string' ? entry : isRaw(entry) ? entry.name : null);
      if (!name || seenNames.has(name.toLowerCase())) continue;
      seenNames.add(name.toLowerCase());
      state.partyPlan.push(name);
      if (state.partyPlan.length >= MAX_PARTY_COMPANIONS) break;
    }
  }
  if (Array.isArray(raw.drafts)) {
    for (const entry of raw.drafts) {
      if (!isRaw(entry)) continue;
      const to = cleanRecipient(entry.to);
      const body = cleanText(entry.body, MAX_MESSAGE_CHARS);
      if (!to || !body) continue;
      // A forged "sent"/"delivered" flag is dropped: drafts are unsent.
      state.drafts.push({ to, body, updatedAt: cleanAt(entry.updatedAt, now) });
      if (state.drafts.length >= MAX_DRAFTS) break;
    }
  }
  if (Array.isArray(raw.giftIntents)) {
    for (const entry of raw.giftIntents) {
      if (!isRaw(entry)) continue;
      const to = cleanRecipient(entry.to);
      const gift = giftById(entry.giftId);
      if (!to || !gift) continue;
      state.giftIntents.push({ to, giftId: gift.id,
        note: cleanText(entry.note, 120), createdAt: cleanAt(entry.createdAt, now),
        status: 'unsent-local' });
      if (state.giftIntents.length >= MAX_GIFT_INTENTS) break;
    }
  }
  if (Array.isArray(raw.readNoticeIds)) {
    state.readNoticeIds = [...new Set(raw.readNoticeIds.filter((id): id is string => typeof id === 'string' && NOTICE_IDS.has(id)))];
  }
  const daily: Raw = isRaw(raw.daily) ? raw.daily : {};
  state.daily.totalCompleted = cleanCount(daily.totalCompleted, 36500);
  state.daily.totalClaimed = cleanCount(daily.totalClaimed, 36500);
  if (typeof daily.dateKey === 'string' && isDateKey(daily.dateKey)) {
    state.daily.dateKey = daily.dateKey;
    const todays = new Set(dailyQuestsFor(daily.dateKey).map(row => row.id));
    if (isRaw(daily.progress)) {
      for (const [id, value] of Object.entries(daily.progress)) {
        const quest = QUEST_BY_ID.get(id);
        if (todays.has(id) && quest) {
          state.daily.progress[id] = Math.min(quest.target, cleanCount(value, 999));
        }
      }
    }
    if (isRaw(daily.seen)) {
      for (const [id, ids] of Object.entries(daily.seen)) {
        if (!todays.has(id) || !Array.isArray(ids)) continue;
        const clean = [...new Set(ids.filter((v): v is string => typeof v === 'string' && !!v)
          .map(v => v.slice(0, 80)))].slice(0, 50);
        state.daily.seen[id] = clean;
        const quest = QUEST_BY_ID.get(id);
        if (quest?.kind === 'unique') {
          state.daily.progress[id] = Math.min(quest.target, clean.length);
        }
      }
    }
    if (Array.isArray(daily.claimedQuestIds)) {
      // A claim only survives if progress actually completes the quest.
      state.daily.claimedQuestIds = [...new Set(daily.claimedQuestIds)]
        .filter((id): id is string => typeof id === 'string' && todays.has(id)
          && (state.daily.progress[id] || 0) >= (QUEST_BY_ID.get(id)?.target ?? Infinity));
    }
  }
  return state;
}

export function isSocialDailySave(value: unknown): boolean {
  return isRaw(value)
    && Array.isArray(value.partyPlan) && value.partyPlan.length <= MAX_PARTY_COMPANIONS
    && Array.isArray(value.drafts) && value.drafts.length <= MAX_DRAFTS
    && Array.isArray(value.giftIntents) && value.giftIntents.length <= MAX_GIFT_INTENTS;
}

export interface SocialDailyStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadSocialDaily(storage: Pick<Storage, 'getItem'> = localStorage, nowMs: number = Date.now()): SocialDailyState {
  try {
    return sanitizeSocialDaily(
      JSON.parse(storage.getItem(SOCIAL_DAILY_KEY) ?? 'null'), nowMs);
  } catch { return emptySocialDaily(); }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveSocialDaily(state: SocialDailyState, storage: SocialDailyStorage = localStorage, nowMs: number = Date.now()): boolean {
  try {
    const text = JSON.stringify(sanitizeSocialDaily(state, nowMs));
    storage.setItem(SOCIAL_DAILY_KEY, text);
    return storage.getItem(SOCIAL_DAILY_KEY) === text;
  } catch { return false; }
}

export function socialDailyStatesEqual(
  a: SocialDailyState, b: SocialDailyState, nowMs: number = Date.now(),
): boolean {
  return JSON.stringify(sanitizeSocialDaily(a, nowMs))
    === JSON.stringify(sanitizeSocialDaily(b, nowMs));
}

export type SocialDailyCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One party/drafts/notices/gift-queue/daily-quest change as a
 *  transaction: a stale tab refuses and hands back the stored slot
 *  instead of erasing another tab's drafts, queue or quest progress;
 *  a failed write hands back `base`, so nothing is announced as saved
 *  when a reload would lose it. Host adopts `state` in every outcome. */
export function commitSocialDailyChange({ base, next, storage = localStorage, nowMs = Date.now() }: {
  base: SocialDailyState;
  next: SocialDailyState;
  storage?: SocialDailyStorage;
  nowMs?: number;
}): { status: SocialDailyCommitStatus; state: SocialDailyState } {
  const stored = loadSocialDaily(storage, nowMs);
  if (!socialDailyStatesEqual(stored, base, nowMs)) return { status: 'stale', state: stored };
  if (!saveSocialDaily(next, storage, nowMs)) {
    return { status: 'write-failed', state: sanitizeSocialDaily(base, nowMs) };
  }
  return { status: 'saved', state: sanitizeSocialDaily(next, nowMs) };
}

const fail = (state: SocialDailyState, reason: string, message: string): SocialDailyResult => Object.freeze({
  ok: false, state, reason, message, sent: false,
  endpoint: null, displayOnly: true
});
const succeed = (state: SocialDailyState, message: string): SocialDailyResult => Object.freeze({
  ok: true, state, message, sent: false, endpoint: null, displayOnly: true
});
const ACCOUNT_GATE = 'This needs an account service, which does not exist yet — '
  + 'nothing was sent and nobody was contacted.';

function friendKeySet(friendNames: readonly string[] | undefined): Map<string, string> {
  return new Map((Array.isArray(friendNames) ? friendNames : [])
    .map(name => cleanRecipient(name))
    .filter((name): name is string => !!name)
    .map(name => [name.toLowerCase(), name] as const));
}

/** Toggle a friend label in the local party plan. Not an invite. */
export function togglePartyPlan(state: SocialDailyState, friendNames: readonly string[], rawName: string, nowMs: number = Date.now()): SocialDailyResult {
  const current = sanitizeSocialDaily(state, nowMs);
  const friends = friendKeySet(friendNames);
  const wanted = typeof rawName === 'string' ? rawName.trim().toLowerCase() : '';
  const existing = current.partyPlan.find(name => name.toLowerCase() === wanted);
  if (existing) {
    return succeed(
      { ...current, partyPlan: current.partyPlan.filter(n => n !== existing) },
      `Removed ${existing} from your local party plan. Nobody was notified.`);
  }
  const name = friends.get(wanted);
  if (!name) {
    return fail(current, 'not-a-friend',
      'Party plans can only list names already on your local friends list.');
  }
  if (current.partyPlan.length >= MAX_PARTY_COMPANIONS) {
    return fail(current, 'party-full',
      `Party plan is full (${MAX_PARTY_COMPANIONS} companions + you).`);
  }
  return succeed({ ...current, partyPlan: [...current.partyPlan, name] },
    `Added ${name} to your local party plan. This is a plan only — no invite was sent and their presence is unknown.`);
}

export function inviteParty(state: SocialDailyState): SocialDailyResult {
  return fail(sanitizeSocialDaily(state), 'account-required',
    `Inviting a party is disabled. ${ACCOUNT_GATE}`);
}

export function saveMessageDraft(state: SocialDailyState, friendNames: readonly string[], input: { to: string; body: string }, nowMs: number = Date.now()): SocialDailyResult {
  const current = sanitizeSocialDaily(state, nowMs);
  const friends = friendKeySet(friendNames);
  const to = friends.get(
    typeof input?.to === 'string' ? input.to.trim().toLowerCase() : '');
  if (!to) return fail(current, 'not-a-friend',
    'Drafts can only be addressed to names on your local friends list.');
  const body = cleanText(input?.body, MAX_MESSAGE_CHARS);
  if (!body) return fail(current, 'empty-message', 'Write something first.');
  const drafts = current.drafts.filter(d => d.to.toLowerCase() !== to.toLowerCase());
  if (drafts.length >= MAX_DRAFTS) {
    return fail(current, 'drafts-full', `Draft box is full (${MAX_DRAFTS}).`);
  }
  drafts.push({ to, body, updatedAt: cleanAt(nowMs, nowMs) });
  return succeed({ ...current, drafts },
    `Draft to ${to} saved on this device. It has not been sent — sending needs an account service.`);
}

export function deleteMessageDraft(state: SocialDailyState, rawTo: string, nowMs: number = Date.now()): SocialDailyResult {
  const current = sanitizeSocialDaily(state, nowMs);
  const key = typeof rawTo === 'string' ? rawTo.trim().toLowerCase() : '';
  const drafts = current.drafts.filter(d => d.to.toLowerCase() !== key);
  if (drafts.length === current.drafts.length) {
    return fail(current, 'not-found', 'No draft for that name.');
  }
  return succeed({ ...current, drafts }, 'Draft deleted from this device.');
}

export function sendMessage(state: SocialDailyState): SocialDailyResult {
  return fail(sanitizeSocialDaily(state), 'account-required',
    `Sending messages is disabled. ${ACCOUNT_GATE} Your draft stays on this device.`);
}

export function queueGiftIntent(state: SocialDailyState, friendNames: readonly string[], input: { to: string; giftId: string; note?: string }, nowMs: number = Date.now()): SocialDailyResult {
  const current = sanitizeSocialDaily(state, nowMs);
  const friends = friendKeySet(friendNames);
  const to = friends.get(
    typeof input?.to === 'string' ? input.to.trim().toLowerCase() : '');
  if (!to) return fail(current, 'not-a-friend',
    'Gift queues can only name friends on your local list.');
  const gift = giftById(input?.giftId);
  if (!gift) return fail(current, 'unknown-gift', 'Choose one of the listed gift plaques.');
  if (current.giftIntents.length >= MAX_GIFT_INTENTS) {
    return fail(current, 'queue-full', `Gift queue is full (${MAX_GIFT_INTENTS}).`);
  }
  const giftIntents = [...current.giftIntents, {
    to, giftId: gift.id, note: cleanText(input?.note, 120),
    createdAt: cleanAt(nowMs, nowMs), status: 'unsent-local' as const
  }];
  return succeed({ ...current, giftIntents },
    `Queued ${gift.name} for ${to} on this device. Nothing was sent or deducted; credits never convert into gifts.`);
}

export function removeGiftIntent(state: SocialDailyState, index: number, nowMs: number = Date.now()): SocialDailyResult {
  const current = sanitizeSocialDaily(state, nowMs);
  if (!Number.isInteger(index) || index < 0 || index >= current.giftIntents.length) {
    return fail(current, 'not-found', 'That queued gift is not there.');
  }
  return succeed(
    { ...current, giftIntents: current.giftIntents.filter((_, i) => i !== index) },
    'Removed the queued gift. Nothing had been sent or deducted.');
}

export function sendGift(state: SocialDailyState): SocialDailyResult {
  return fail(sanitizeSocialDaily(state), 'account-required',
    `Sending gifts is disabled. ${ACCOUNT_GATE} Queued gifts stay unsent and no credits move.`);
}

export function markNoticeRead(state: SocialDailyState, noticeId: string, nowMs: number = Date.now()): SocialDailyResult {
  const current = sanitizeSocialDaily(state, nowMs);
  if (!NOTICE_IDS.has(noticeId)) {
    return fail(current, 'unknown-notice', 'That notice is not on the bundled board.');
  }
  if (current.readNoticeIds.includes(noticeId)) {
    return succeed(current, 'Already read.');
  }
  return succeed(
    { ...current, readNoticeIds: [...current.readNoticeIds, noticeId] },
    'Marked read on this device.');
}

function rollDaily(state: SocialDailyState, todayKey: string): SocialDailyState {
  if (state.daily.dateKey === todayKey) return state;
  return { ...state, daily: { ...state.daily, dateKey: todayKey,
    progress: {}, seen: {}, claimedQuestIds: [] } };
}

/** Feed one real play event. Returns { state, completedQuestIds }. */
export function recordDailyQuestEvent(state: SocialDailyState, event: string, payload: { id?: string; amount?: number } = {}, nowMs: number = Date.now()) {
  const todayKey = dateKeyUTC(new Date(nowMs));
  let current = rollDaily(sanitizeSocialDaily(state, nowMs), todayKey);
  const completedQuestIds: string[] = [];
  if (!(DAILY_QUEST_EVENTS as readonly string[]).includes(event)) {
    return Object.freeze({ state: current, completedQuestIds, displayOnly: true });
  }
  const progress = { ...current.daily.progress };
  const seen = { ...current.daily.seen };
  let totalCompleted = current.daily.totalCompleted;
  for (const quest of dailyQuestsFor(todayKey)) {
    if (quest.event !== event) continue;
    const before = progress[quest.id] || 0;
    if (before >= quest.target) continue;
    const amount = Math.max(1, Math.min(999, Math.floor(Number(payload?.amount)) || 1));
    if (quest.kind === 'unique') {
      const id = typeof payload?.id === 'string' && payload.id
        ? payload.id.slice(0, 80) : null;
      if (!id) continue;
      const ids = [...new Set([...(seen[quest.id] || []), id])].slice(0, 50);
      seen[quest.id] = ids;
      progress[quest.id] = Math.min(quest.target, ids.length);
    } else if (quest.kind === 'once') {
      progress[quest.id] = quest.target;
    } else {
      progress[quest.id] = Math.min(quest.target, before + amount);
    }
    if (progress[quest.id] >= quest.target && before < quest.target) {
      completedQuestIds.push(quest.id);
      totalCompleted += 1;
    }
  }
  current = { ...current, daily: { ...current.daily, progress, seen, totalCompleted } };
  return Object.freeze({ state: current, completedQuestIds, displayOnly: true });
}

/** Claim a completed quest's display plaque, once per UTC day. */
export function claimDailyQuest(state: SocialDailyState, questId: string, nowMs: number = Date.now()): SocialDailyResult {
  const todayKey = dateKeyUTC(new Date(nowMs));
  const current = rollDaily(sanitizeSocialDaily(state, nowMs), todayKey);
  const quest = dailyQuestsFor(todayKey).find(row => row.id === questId);
  if (!quest) return fail(current, 'not-today', 'That quest is not one of today’s three.');
  if ((current.daily.progress[questId] || 0) < quest.target) {
    return fail(current, 'incomplete', `“${quest.title}” is not complete yet.`);
  }
  if (current.daily.claimedQuestIds.includes(questId)) {
    return fail(current, 'already-claimed', 'That plaque is already claimed today.');
  }
  const next = { ...current, daily: { ...current.daily,
    claimedQuestIds: [...current.daily.claimedQuestIds, questId],
    totalClaimed: current.daily.totalClaimed + 1 } };
  return succeed(next,
    `Claimed the ${quest.reward}. Display only — no credits, items or power, and credits never convert.`);
}

export function dailyQuestView(state: SocialDailyState, nowMs: number = Date.now()) {
  const todayKey = dateKeyUTC(new Date(nowMs));
  const current = rollDaily(sanitizeSocialDaily(state, nowMs), todayKey);
  const quests = dailyQuestsFor(todayKey).map(quest => {
    const progress = Math.min(quest.target, current.daily.progress[quest.id] || 0);
    return Object.freeze({ ...quest, progress,
      complete: progress >= quest.target,
      claimed: current.daily.claimedQuestIds.includes(quest.id) });
  });
  return Object.freeze({
    dateKey: todayKey, quests: Object.freeze(quests),
    completedCount: quests.filter(q => q.complete).length,
    claimedCount: quests.filter(q => q.claimed).length,
    totalCompleted: current.daily.totalCompleted,
    totalClaimed: current.daily.totalClaimed,
    note: 'Seeded by UTC date — the same three in both games. Progress comes from real play on this device; plaques are display only.',
    displayOnly: true
  });
}

/** Full menu model. Every online surface is an honest empty/disabled state. */
export function socialDailyView(state: SocialDailyState, { friendNames = [], playerName = 'Ajaye', nowMs = Date.now() }: { friendNames?: readonly string[]; playerName?: string; nowMs?: number } = {}) {
  const current = sanitizeSocialDaily(state, nowMs);
  const friends = friendKeySet(friendNames);
  const partyPlan = current.partyPlan.filter(name => friends.has(name.toLowerCase()));
  const slots: { name: string | null; role: string; status: string; isLocalPlayer: boolean; empty: boolean; displayOnly: true }[] = [
    Object.freeze({ name: cleanRecipient(playerName) || 'Ajaye', role: 'You (this device)',
      status: 'This device', isLocalPlayer: true, empty: false, displayOnly: true }),
    ...partyPlan.map(name => Object.freeze({ name, role: 'Planned companion (local label)',
      status: 'Unknown — not invited, presence unknown', isLocalPlayer: false,
      empty: false, displayOnly: true }))
  ];
  while (slots.length < MAX_PARTY_COMPANIONS + 1) {
    slots.push(Object.freeze({ name: null, role: 'Empty slot',
      status: 'Empty — no player is shown here', isLocalPlayer: false,
      empty: true, displayOnly: true }));
  }
  return Object.freeze({
    shell: true, online: false, endpoint: null, displayOnly: true,
    features: SOCIAL_FEATURES,
    party: Object.freeze({
      slots: Object.freeze(slots), plannedCount: partyPlan.length,
      maxCompanions: MAX_PARTY_COMPANIONS, inviteEnabled: false,
      note: partyPlan.length
        ? 'Local plan only. Nobody has been invited or joined, and presence is unknown for everyone.'
        : 'No party planned. Add friend labels to plan who you would invite once accounts exist — empty slots are empty, not fake players.'
    }),
    messages: Object.freeze({
      inbox: Object.freeze([] as const), drafts: Object.freeze(current.drafts.map(d =>
        Object.freeze({ ...d, sent: false, displayOnly: true }))),
      sendEnabled: false,
      inboxNote: 'Inbox is empty. With no account service, no message can arrive — nothing here is invented.',
      note: 'Drafts are saved on this device only and are never sent.'
    }),
    notices: Object.freeze(DEVELOPER_NOTICES.map(notice => Object.freeze({
      ...notice, read: current.readNoticeIds.includes(notice.id)
    }))),
    unreadNoticeCount: DEVELOPER_NOTICES
      .filter(n => !current.readNoticeIds.includes(n.id)).length,
    noticeNote: 'Bundled with this build — not a live developer feed.',
    gifts: Object.freeze({
      catalogue: GIFT_CATALOGUE,
      queue: Object.freeze(current.giftIntents.map(intent => Object.freeze({
        ...intent, giftName: giftById(intent.giftId)?.name || intent.giftId,
        sent: false, displayOnly: true }))),
      sendEnabled: false,
      note: current.giftIntents.length
        ? 'Queued on this device, unsent. Nothing was deducted and credits never convert into gifts.'
        : 'No gifts queued. Queue a display plaque for a friend label; sending stays disabled until accounts exist.'
    }),
    dailyQuests: dailyQuestView(current, nowMs)
  });
}

export function socialDailySummary(state: SocialDailyState, friendNames: readonly string[] = [], nowMs: number = Date.now()): string {
  const view = socialDailyView(state, { friendNames, nowMs });
  return `Party plan ${view.party.plannedCount}/${MAX_PARTY_COMPANIONS} · `
    + `${view.messages.drafts.length} unsent draft${view.messages.drafts.length === 1 ? '' : 's'} · `
    + `${view.gifts.queue.length} queued gift${view.gifts.queue.length === 1 ? '' : 's'} · `
    + `${view.unreadNoticeCount} unread bundled notice${view.unreadNoticeCount === 1 ? '' : 's'} · `
    + `daily quests ${view.dailyQuests.completedCount}/${DAILY_QUEST_COUNT} (UTC). `
    + 'Online social is account-gated and disabled; nothing is sent.';
}

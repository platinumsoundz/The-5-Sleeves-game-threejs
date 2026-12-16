// Port slice 6 (3D -> Three.js): Next Era campaign quest chain, opening
// pages, first-Sleeve award and Sleeve ability eligibility.
// Donor: The-5-Sleeves-3D src/campaign-quests.js, src/next-era-story.js,
// src/next-era-sleeve-rules.js, src/next-era-sleeve-abilities.js.
//
// Already present in Three.js and NOT duplicated here: Ajaye's Book One
// quest chain (questChain.ts), story scenes (storyScenes.ts / npcStory.ts)
// and operative profiles/envelopes (operativeProfiles.ts). This module is
// the separate player-operative opening: Ajaye's authored story and a
// Next Era operative never share quest state.
//
// Canon held: Wind/Water/Earth/Fire are the four domains; Dark is the
// Darkness-spirit identity (Dark reserved for Kael only; Cipher for Ajaye only) (domain: null), never a fifth
// domain. Cipher is non-playable, holographic and nonverbal here — never a
// quest giver. A Rebind stabilises; it does not fix. Rewards are local
// operative XP/credits only and never convert to any unified paid balance.

import type { ElementalDomainId, SleeveIdentityId } from './operativeProfiles';

export interface CampaignQuestDef {
  id: string;
  event: string;
  title: string;
  summary: string;
  objective: string;
  rewardXp: number;
  /** In-game credits only — never the unified paid balance. */
  rewardCredits: number;
}

export const CAMPAIGN_QUESTS: readonly CampaignQuestDef[] = Object.freeze([
  Object.freeze({
    id: 'create-operative',
    event: 'operative-created',
    title: 'A New Beginning',
    summary: 'Create your operative. Your identity, Sleeve identity and kit are saved locally, per character.',
    objective: 'Create your operative',
    rewardXp: 40,
    rewardCredits: 0,
  }),
  Object.freeze({
    id: 'first-sleeve',
    event: 'first-sleeve-issued',
    title: 'Your First Sleeve',
    summary: 'You have made it through selection and training. Today you are trusted with a Sleeve of your own — issued, not mastered.',
    objective: 'Receive your first Sleeve',
    rewardXp: 80,
    rewardCredits: 20,
  }),
  Object.freeze({
    id: 'field-test',
    event: 'field-test-complete',
    title: 'Field Test',
    summary: 'Take your issued Sleeve into the field and complete any tracked objective. If a Rebind is needed, remember: a Rebind stabilises, it does not fix. Any Cipher signal you see is a holographic presence only.',
    objective: 'Complete any tracked field objective',
    rewardXp: 120,
    rewardCredits: 40,
  }),
]);

const QUEST_BY_EVENT = new Map(CAMPAIGN_QUESTS.map((quest) => [quest.event, quest]));

/**
 * Spirit-consent quest bonus (3D/Fighting parity): +5 in-game operative
 * credits on credit-paying campaign quests only, paid through the real
 * core reward claim (portedWiring.advanceCampaign) when the operative's
 * spirit consents. Core XP/credits always claim; while consent is
 * withheld the bonus waits on a receipt (below) and a light deed that
 * restores consent lets it claim exactly once. Never a paid balance.
 * XP-only quests have no bonus surface (nothing invented for them).
 */
export const QUEST_SPIRIT_BONUS_CREDITS = 5;

export interface CampaignQuestProgress {
  completed: string[];
  /** Active quest id, or '' when the chain is finished. */
  active: string;
  /** Exactly-once receipts: quest ids whose spirit bonus already paid. */
  spiritBonusPaid: string[];
  /** Quest ids whose core claimed while consent withheld; bonus waits. */
  spiritBonusWaiting: string[];
}

export function emptyCampaignQuestProgress(): CampaignQuestProgress {
  return {
    completed: [], active: CAMPAIGN_QUESTS[0].id,
    spiritBonusPaid: [], spiritBonusWaiting: [],
  };
}

export interface CampaignQuestFacts {
  operativeCreated?: boolean;
  sleeveAwarded?: boolean;
}

// Completed quests must form a contiguous prefix of the chain: a forged or
// corrupt snapshot claiming a later quest without its prerequisites is
// trimmed back to the longest valid prefix. Known operative facts (profile
// exists, Sleeve already issued) are folded in so v1 saves migrate forward.
export function sanitizeCampaignQuestProgress(
  raw: unknown,
  facts: CampaignQuestFacts = {},
): CampaignQuestProgress {
  const rawCompleted = (raw as { completed?: unknown } | null)?.completed;
  const claimed = new Set(
    (Array.isArray(rawCompleted) ? rawCompleted : []).filter(
      (id): id is string => typeof id === 'string',
    ),
  );
  if (facts.operativeCreated === true) claimed.add('create-operative');
  if (facts.sleeveAwarded === true) {
    claimed.add('create-operative');
    claimed.add('first-sleeve');
  }
  const completed: string[] = [];
  for (const quest of CAMPAIGN_QUESTS) {
    if (!claimed.has(quest.id)) break;
    completed.push(quest.id);
  }
  const next = CAMPAIGN_QUESTS[completed.length] ?? null;
  // Bonus receipts survive only for completed credit-paying quests; a
  // paid receipt wins over a waiting one, forged/uncompleted ids drop.
  // Legacy saves (no receipt fields) get neither list: their core already
  // claimed before the bonus existed, so nothing pays retroactively and
  // nothing can double-pay.
  const rawProgress = raw as {
    spiritBonusPaid?: unknown; spiritBonusWaiting?: unknown;
  } | null;
  const receiptIds = (value: unknown) => new Set(
    (Array.isArray(value) ? value : []).filter(
      (id): id is string => typeof id === 'string',
    ));
  const paidClaimed = receiptIds(rawProgress?.spiritBonusPaid);
  const waitingClaimed = receiptIds(rawProgress?.spiritBonusWaiting);
  const spiritBonusPaid: string[] = [];
  const spiritBonusWaiting: string[] = [];
  for (const quest of CAMPAIGN_QUESTS) {
    if (quest.rewardCredits <= 0 || !completed.includes(quest.id)) continue;
    if (paidClaimed.has(quest.id)) spiritBonusPaid.push(quest.id);
    else if (waitingClaimed.has(quest.id)) spiritBonusWaiting.push(quest.id);
  }
  return {
    completed, active: next ? next.id : '',
    spiritBonusPaid, spiritBonusWaiting,
  };
}

export function deriveCampaignQuestProgress(
  operative: { sleeveAwarded?: unknown } | null | undefined,
  raw: unknown,
): CampaignQuestProgress {
  return sanitizeCampaignQuestProgress(raw, {
    operativeCreated: Boolean(operative),
    sleeveAwarded: operative?.sleeveAwarded === true,
  });
}

export type CampaignQuestEventReason =
  | 'completed' | 'already-completed' | 'locked' | 'unknown-event';

export interface CampaignQuestEventResult {
  progress: CampaignQuestProgress;
  completedQuest: CampaignQuestDef | null;
  reason: CampaignQuestEventReason;
}

// Applies one story event. Out-of-order events (prerequisite not complete)
// and unknown events change nothing; repeating a completed event is a
// no-op, so rewards can only ever be granted on the first completion.
export function applyCampaignQuestEvent(
  progress: unknown,
  event: string,
): CampaignQuestEventResult {
  const current = sanitizeCampaignQuestProgress(progress);
  const quest = QUEST_BY_EVENT.get(event) ?? null;
  if (!quest) return { progress: current, completedQuest: null, reason: 'unknown-event' };
  if (current.completed.includes(quest.id)) {
    return { progress: current, completedQuest: null, reason: 'already-completed' };
  }
  if (current.active !== quest.id) {
    return { progress: current, completedQuest: null, reason: 'locked' };
  }
  const completed = [...current.completed, quest.id];
  const next = CAMPAIGN_QUESTS[completed.length] ?? null;
  return {
    progress: {
      completed, active: next ? next.id : '',
      spiritBonusPaid: [...current.spiritBonusPaid],
      spiritBonusWaiting: [...current.spiritBonusWaiting],
    },
    completedQuest: quest,
    reason: 'completed',
  };
}

export interface CampaignQuestEntry extends CampaignQuestDef {
  status: 'completed' | 'active' | 'locked';
  /** Spirit bonus state: 'none' = no bonus surface (XP-only quest, or a
   * legacy completion with no receipt); 'waiting' = core claimed while
   * consent withheld; 'paid' = bonus receipt spent, never pays again. */
  spiritBonus: 'none' | 'waiting' | 'paid';
  spiritBonusCredits: number;
}

export function campaignQuestEntries(progress: unknown): CampaignQuestEntry[] {
  const current = sanitizeCampaignQuestProgress(progress);
  return CAMPAIGN_QUESTS.map((quest) => ({
    ...quest,
    status: current.completed.includes(quest.id)
      ? 'completed'
      : current.active === quest.id ? 'active' : 'locked',
    spiritBonus: quest.rewardCredits <= 0 ? 'none'
      : current.spiritBonusPaid.includes(quest.id) ? 'paid'
        : current.spiritBonusWaiting.includes(quest.id) ? 'waiting' : 'none',
    spiritBonusCredits: quest.rewardCredits > 0 ? QUEST_SPIRIT_BONUS_CREDITS : 0,
  }));
}

// HUD tracker view model. No world target: the opening chain points at
// story beats, not map positions, so the HUD shows title/objective/step.
export function campaignQuestTracker(progress: unknown): {
  id: string; title: string; objective: string; progressLabel: string;
  target: null; distance: number;
} | null {
  const current = sanitizeCampaignQuestProgress(progress);
  const quest = CAMPAIGN_QUESTS.find((entry) => entry.id === current.active) ?? null;
  if (!quest) return null;
  const step = current.completed.length + 1;
  return {
    id: quest.id,
    title: quest.title,
    objective: quest.objective,
    progressLabel: `Opening chain ${step} / ${CAMPAIGN_QUESTS.length} — ${quest.objective}`,
    target: null,
    distance: NaN,
  };
}

// --- Next Era opening pages (donor next-era-story.js) ---------------------
// Deliberately separate from Ajaye's comic-era opening. Establishes a
// common, issued Sleeve without inventing an institution or module roster.
export interface StoryPage { id: string; title: string; body: readonly string[] }

export const NEXT_ERA_OPENING_PAGES: readonly StoryPage[] = Object.freeze([
  Object.freeze({
    id: 'next-era-arrival',
    title: 'A NEW BEGINNING',
    body: Object.freeze([
      'The world is changing, slowly. Roads are opening again, old systems are being repaired, and people are learning how to live with technology their grandparents once took for granted.',
      'You have made it through the selection and training. Today, you are being trusted with a Sleeve of your own.',
    ]),
  }),
  Object.freeze({
    id: 'next-era-award',
    title: 'YOUR FIRST SLEEVE',
    body: Object.freeze([
      'The Sleeve is placed into your hands. It is not a relic from a forgotten age or a promise that you are invincible. Sleeves are part of everyday life now — useful, capable, and only as dependable as the person who learns to use one.',
      'Its first functions are waiting to be learned. New capabilities and compatible modules will take practice, power, and understanding. Nothing here is mastered just because it has been issued to you.',
    ]),
  }),
  Object.freeze({
    id: 'next-era-first-steps',
    title: 'MAKE IT YOURS',
    body: Object.freeze([
      'Your Sleeve is yours to understand, maintain and develop. Its systems will not do the work for you, and the choices you make will shape the operative you become.',
      'This is where your story begins.',
    ]),
  }),
]);

/**
 * Prepares the first common Sleeve award and attempts to persist it.
 * A storage failure must not revoke an award just earned in the story.
 */
export function issueFirstSleeve<T extends { createdAt: number }>(
  profile: T,
  persist: (awarded: T & { sleeveAwarded: true; updatedAt: number }) => void,
  now: number = Date.now(),
): Readonly<{ profile: T & { sleeveAwarded: true; updatedAt: number }; persisted: boolean }> {
  if (!profile || typeof profile !== 'object' || typeof persist !== 'function'
    || !Number.isSafeInteger(profile.createdAt) || profile.createdAt < 0
    || !Number.isSafeInteger(now) || now < 0) {
    throw new TypeError('A valid operative and persistence callback are required for the first Sleeve award.');
  }
  const awarded = { ...profile, sleeveAwarded: true as const, updatedAt: Math.max(now, profile.createdAt) };
  try {
    persist(awarded);
    return Object.freeze({ profile: awarded, persisted: true });
  } catch {
    return Object.freeze({ profile: awarded, persisted: false });
  }
}

// --- Sleeve ability eligibility + data (donor next-era-sleeve-*.js) -------
// Eligibility only in the rules half: no balance is invented there. The
// ability data below is carried from the donor prototype (2D-derived
// references, provisional — no matching canon set in the Unity reference).
export const COMMON_NEXT_ERA_SLEEVE_DOMAINS: readonly ElementalDomainId[] =
  Object.freeze(['wind', 'water', 'earth', 'fire']);
/** Dark identity id — a Darkness-spirit identity, never a domain. */
export const RARE_DARKNESS_IDENTITY = null;
export const KAEL_DARK_HOLDER = 'kael' as const;

const isReady = ({ cooldownRemaining = 0, isDown = false }: {
  cooldownRemaining?: number; isDown?: boolean;
} = {}): boolean =>
  Number.isFinite(cooldownRemaining) && cooldownRemaining <= 0 && isDown !== true;

export function canUseCommonNextEraSleeve({
  identityDomain, sleeveAwarded = false, cooldownRemaining = 0, isDown = false,
}: {
  identityDomain?: string | null; sleeveAwarded?: boolean;
  cooldownRemaining?: number; isDown?: boolean;
} = {}): boolean {
  return (COMMON_NEXT_ERA_SLEEVE_DOMAINS as readonly string[]).includes(identityDomain ?? '')
    && sleeveAwarded === true
    && isReady({ cooldownRemaining, isDown });
}

export function canUseRareDarknessAbility({
  holderId = null, cooldownRemaining = 0, isDown = false,
}: {
  holderId?: string | null; identityDomain?: string | null;
  rareDarknessUnlocked?: boolean; cooldownRemaining?: number; isDown?: boolean;
} = {}): boolean {
  // Kael only. Operative identity/unlock fields are deliberately ignored.
  return holderId === KAEL_DARK_HOLDER
    && isReady({ cooldownRemaining, isDown });
}

export function resolveNextEraAbilityAccess(profile: {
  sleeveDomain?: unknown; sleeveAwarded?: unknown; rareDarknessUnlocked?: unknown;
} = {}): Readonly<{
  identityDomain: SleeveIdentityId | null;
  commonSleeveAvailable: boolean;
  rareDarknessAvailable: boolean;
}> {
  const identityDomain = typeof profile?.sleeveDomain === 'string'
    ? profile.sleeveDomain as SleeveIdentityId : null;
  return Object.freeze({
    identityDomain,
    commonSleeveAvailable: canUseCommonNextEraSleeve({
      identityDomain, sleeveAwarded: profile?.sleeveAwarded === true,
    }),
    rareDarknessAvailable: false, // Kael's alone; never an operative
  });
}

export interface NextEraSleeveAbility {
  id: string; name: string; cooldown: number; range?: number; damage?: number;
  delivery: string; duration?: number; tickRate?: number;
  hasteDuration?: number; hasteMultiplier?: number;
  burnDamage?: number; burnDuration?: number;
}

export const NEXT_ERA_SLEEVE_ABILITIES: Readonly<Record<ElementalDomainId, NextEraSleeveAbility>> =
  Object.freeze({
    wind: Object.freeze({
      id: 'gale-push', name: 'Gale Push', cooldown: 4.5, range: 5.5, damage: 8,
      delivery: 'burst', hasteDuration: 2.5, hasteMultiplier: 1.35,
    }),
    water: Object.freeze({
      id: 'tide-snare', name: 'Tide Snare', cooldown: 6, range: 6, damage: 5,
      delivery: 'field', duration: 3.2, tickRate: 0.8,
    }),
    earth: Object.freeze({
      id: 'bulwark', name: 'Bulwark', cooldown: 8, delivery: 'barrier', duration: 4,
    }),
    fire: Object.freeze({
      id: 'ember-lance', name: 'Ember Lance', cooldown: 5, range: 22, damage: 16,
      delivery: 'projectile', burnDamage: 3, burnDuration: 3,
    }),
  });

// Void Siphon is Kael's alone (Dark reserved for Kael only) — not a player
// unlock and not borrowable. `domain` stays null on purpose.
export const RARE_DARKNESS_ABILITY = Object.freeze({
  holderId: 'kael' as const, spiritId: 'dark' as const, domain: null, selectable: false,
  id: 'void-siphon', name: 'Void Siphon',
  cooldown: 7, range: 7, damage: 12, heal: 9,
  delivery: 'drain', rarity: 'unique',
});

export function nextEraSleeveAbility(domain: unknown): NextEraSleeveAbility | null {
  return typeof domain === 'string'
    ? (NEXT_ERA_SLEEVE_ABILITIES as Record<string, NextEraSleeveAbility>)[domain] ?? null
    : null;
}

export function rareDarknessAbility(holderId: unknown): typeof RARE_DARKNESS_ABILITY | null {
  return holderId === 'kael' ? RARE_DARKNESS_ABILITY : null;
}
export function kaelDarkAbility(holderId: unknown): typeof RARE_DARKNESS_ABILITY | null {
  return rareDarknessAbility(holderId);
}

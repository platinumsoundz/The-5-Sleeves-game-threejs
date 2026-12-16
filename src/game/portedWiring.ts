// Wiring bridge for the ported 3D modules (2026-12-15 fine-tuning):
// one place where live game events feed the persistent achievements +
// daily trackers, and where campaign / companion / Cipher-loadout state
// is loaded and saved, so engine + panels share exactly one path.
// Storage is injected (localStorage in the browser, a fake in checks);
// every function is corrupt/quota-safe and grants nothing by itself —
// campaign rewards are the quest defs' local operative XP/credits only,
// never a paid balance. Cipher stays non-playable; Dark is an identity.

import {
  loadAchievements, saveAchievements, type UnlockedAchievement,
} from './achievementsTracker';
import {
  loadDailyTrackerState, recordDailyEvent, saveDailyTrackerState,
  type DailyRecordResult,
} from './dailyTracker';
import {
  QUEST_SPIRIT_BONUS_CREDITS,
  applyCampaignQuestEvent, campaignQuestEntries, deriveCampaignQuestProgress,
  issueFirstSleeve, nextEraSleeveAbility,
  resolveNextEraAbilityAccess,
  type CampaignQuestEntry, type CampaignQuestProgress,
} from './campaignQuests';
import {
  CAMPAIGN_IDS, awardOperativeProgress, loadActiveOperativeProfile,
  loadOperativeCampaignState, saveOperativeProfile,
  type OperativeProfile,
} from './operativeProfiles';
import { writeCampaignSave } from './saveSlots';
import {
  STORY_COMPANION_IDS, createPartyTactics, issuePartyCommand,
  sanitizeCompanionProgression, sanitizeCompanionVitals,
  type CompanionProgression, type CompanionVital, type PartyTacticsState,
} from './companionRuntime';
import {
  sanitizeCipherLoadout, type CipherLoadout,
} from './cipherPresence';
import { loadMoralityState, spiritConsentGate } from './morality';

export interface WiringStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function browserStorage(): WiringStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

// --- Live events -> achievements + daily -----------------------------------

export interface PortedEventResult {
  unlocked: UnlockedAchievement[];
  daily: DailyRecordResult;
}

/**
 * Feed one real game event (enemy-down, level-up, …) into both persistent
 * trackers and save them. Callers must only pass events that actually
 * happened — count-kind rows increment per call by design.
 */
export function recordPortedEvent(
  storage: WiringStorage | null | undefined,
  event: string,
  payload: Record<string, unknown> = {},
  nowMs: number = Date.now(),
): PortedEventResult {
  const tracker = loadAchievements(storage ?? null);
  const unlocked = tracker.record(event, payload, nowMs);
  saveAchievements(storage ?? null, tracker);
  const daily = recordDailyEvent(
    loadDailyTrackerState(storage ?? null), event, payload, nowMs);
  saveDailyTrackerState(daily.state, storage ?? null);
  return { unlocked, daily };
}

/**
 * Idempotent reconciliation from a stats snapshot (panel open): only
 * max/unique/once rows, so re-running can never inflate a counter.
 * Count-kind facts (defeats, catches) are fed at their engine source
 * via recordPortedEvent instead — never derived here.
 */
export function reconcilePortedFromStats(
  storage: WiringStorage | null | undefined,
  facts: {
    level?: number;
    pylonsActivated?: readonly string[];
    towerStabilized?: boolean;
    zoneId?: string;
  },
  nowMs: number = Date.now(),
): UnlockedAchievement[] {
  const unlocked: UnlockedAchievement[] = [];
  if (typeof facts.level === 'number' && facts.level > 1) {
    unlocked.push(...recordPortedEvent(
      storage, 'level-up', { level: facts.level }, nowMs).unlocked);
  }
  const channels = facts.pylonsActivated?.length ?? 0;
  if (channels > 0) {
    unlocked.push(...recordPortedEvent(
      storage, 'tower-channel', { activated: channels }, nowMs).unlocked);
  }
  if (facts.towerStabilized) {
    unlocked.push(...recordPortedEvent(storage, 'tower-link', {}, nowMs).unlocked);
  }
  if (facts.zoneId) {
    // Daily "document landmarks" is unique-kind: revisits never double-count.
    recordPortedEvent(storage, 'place-visited', { id: facts.zoneId }, nowMs);
  }
  return unlocked;
}

// --- Next Era campaign (active operative) -----------------------------------

export interface CampaignView {
  profile: OperativeProfile | null;
  progress: CampaignQuestProgress | null;
  entries: CampaignQuestEntry[];
  trackerLabel: string;
  abilityName: string | null;
  abilityAvailable: boolean;
}

export function campaignView(
  storage: WiringStorage | null | undefined,
): CampaignView {
  const profile = loadActiveOperativeProfile(storage ?? null);
  if (!profile) {
    return {
      profile: null, progress: null, entries: [],
      trackerLabel: 'No Next Era operative yet — create one in Character Studio.',
      abilityName: null, abilityAvailable: false,
    };
  }
  const envelope = loadOperativeCampaignState(storage ?? null, profile.id);
  const progress = deriveCampaignQuestProgress(
    profile, envelope?.state.campaignQuests ?? null);
  const access = resolveNextEraAbilityAccess(profile);
  const ability = profile.sleeveDomain
    ? nextEraSleeveAbility(profile.sleeveDomain) : null;
  if (!profile.sleeveDomain) {
    return {
      profile, progress, entries: campaignQuestEntries(progress),
      trackerLabel: 'Legacy Dark operative — Dark is Kael’s alone. Reselect Wind, Water, Earth or Fire in Character Studio; your save is preserved.',
      abilityName: null, abilityAvailable: false,
    };
  }
  const active = campaignQuestEntries(progress).find((e) => e.status === 'active');
  return {
    profile,
    progress,
    entries: campaignQuestEntries(progress),
    trackerLabel: active
      ? `Opening chain ${progress.completed.length + 1} / ${progress.completed.length + campaignQuestEntries(progress).filter((e) => e.status !== 'completed').length} — ${active.objective}`
      : 'Opening chain complete.',
    abilityName: ability?.name ?? null,
    abilityAvailable: access.commonSleeveAvailable,
  };
}

function persistCampaign(
  storage: WiringStorage | null | undefined,
  profile: OperativeProfile,
  progress: CampaignQuestProgress,
): boolean {
  // saveOperativeProfile refreshes the index + envelope (preserving the
  // quest payload); writeCampaignSave then stores the new quest progress
  // in the same per-operative envelope key, game payload preserved.
  const game = loadOperativeCampaignState(storage ?? null, profile.id)?.state.game ?? null;
  try {
    saveOperativeProfile(storage ?? null, profile);
  } catch {
    return false;
  }
  const written = writeCampaignSave(
    storage ?? null, CAMPAIGN_IDS.NEXT_ERA, profile.id,
    { operative: profile, campaignQuests: progress, game } as unknown as Record<string, unknown>);
  return written.persisted;
}

export interface CampaignAdvanceResult {
  view: CampaignView;
  completedTitle: string | null;
  reason: string;
  persisted: boolean;
  /** Spirit bonus paid with this completion (0 or QUEST_SPIRIT_BONUS_CREDITS). */
  spiritBonusCredits: number;
  /** True when the core claimed but the spirit bonus waits on consent. */
  spiritBonusWaiting: boolean;
  /** Earlier waiting bonuses restored by this call (light deed landed). */
  restoredBonusCredits: number;
}

export interface QuestSpiritBonusClaimResult {
  view: CampaignView;
  paidQuestIds: string[];
  creditsPaid: number;
  waitingQuestIds: string[];
  persisted: boolean;
}

/**
 * Claim spirit bonuses that waited while consent was withheld. Pays
 * +QUEST_SPIRIT_BONUS_CREDITS in-game operative credits per waiting
 * receipt, exactly once (receipt moves waiting -> paid in the same
 * persisted progress), only when the operative's spirit consents again
 * (a light deed restores it). While withheld nothing moves and the
 * receipts stay waiting — core rewards already claimed, no soft-lock,
 * never a paid balance. Dark/Cipher are never the operative element
 * (Kael/Ajaye only); a legacy no-element operative uses the gate's
 * unanimous-withdrawal rule.
 */
export function claimWaitingQuestSpiritBonuses(
  storage: WiringStorage | null | undefined,
  nowMs: number = Date.now(),
): QuestSpiritBonusClaimResult {
  const view = campaignView(storage);
  if (!view.profile || !view.progress
    || view.progress.spiritBonusWaiting.length === 0) {
    return {
      view, paidQuestIds: [], creditsPaid: 0,
      waitingQuestIds: view.progress?.spiritBonusWaiting ?? [],
      persisted: false,
    };
  }
  const gate = spiritConsentGate(
    loadMoralityState(storage ?? null), 'quest-bonus',
    { element: view.profile.sleeveDomain });
  if (!gate.allowed) {
    return {
      view, paidQuestIds: [], creditsPaid: 0,
      waitingQuestIds: [...view.progress.spiritBonusWaiting],
      persisted: false,
    };
  }
  const paidQuestIds = [...view.progress.spiritBonusWaiting];
  const creditsPaid = paidQuestIds.length * QUEST_SPIRIT_BONUS_CREDITS;
  const profile = awardOperativeProgress(view.profile, {
    credits: creditsPaid,
    updatedAt: Math.max(nowMs, view.profile.createdAt),
  });
  const progress: CampaignQuestProgress = {
    ...view.progress,
    spiritBonusPaid: [...view.progress.spiritBonusPaid, ...paidQuestIds],
    spiritBonusWaiting: [],
  };
  const persisted = persistCampaign(storage, profile, progress);
  return {
    view: campaignView(storage), paidQuestIds, creditsPaid,
    waitingQuestIds: [], persisted,
  };
}

export interface QuestSpiritBonusRestoreResult
  extends QuestSpiritBonusClaimResult {
  /** Player-facing ◆ notice when a waiting bonus paid, else null. */
  notice: string | null;
}

/**
 * Instant restore hook: call immediately AFTER a morality deed has been
 * persisted (engine deed paths, MoralityPanel commit, world-deed storage
 * writer). The consent gate inside the claim decides — a light deed that
 * restores consent pays every waiting receipt in the same moment, a dark
 * deed (or one that does not restore consent) pays nothing and receipts
 * stay waiting. Exactly-once is the claim's receipt move, so calling this
 * after every deed can never double-pay; panel-open / next-advance claims
 * remain as backstops for saves written before this hook existed.
 * In-game operative credits only, never a paid balance.
 */
export function restoreWaitingQuestBonusesAfterDeed(
  storage: WiringStorage | null | undefined,
  nowMs: number = Date.now(),
): QuestSpiritBonusRestoreResult {
  const claim = claimWaitingQuestSpiritBonuses(storage, nowMs);
  return {
    ...claim,
    notice: claim.creditsPaid > 0
      ? `◆ Spirit bonus restored: +${claim.creditsPaid} local credits — your spirit consents again (in-game only, never a paid balance).`
      : null,
  };
}

/**
 * Advance the active operative's opening chain by one real story event.
 * 'first-sleeve-issued' also issues the Sleeve; core rewards land exactly
 * once (applyCampaignQuestEvent no-ops repeats) as local XP/credits and
 * ALWAYS claim. On credit-paying quests the spirit bonus
 * (+QUEST_SPIRIT_BONUS_CREDITS in-game credits, 3D/Fighting parity)
 * rides the same claim when the operative's spirit consents; while
 * consent is withheld it waits on an exactly-once receipt instead of
 * blocking the core. Earlier waiting bonuses restore first, so a light
 * deed since the last claim pays them here without double-paying.
 */
export function advanceCampaign(
  storage: WiringStorage | null | undefined,
  event: string,
  nowMs: number = Date.now(),
): CampaignAdvanceResult {
  const restored = claimWaitingQuestSpiritBonuses(storage, nowMs);
  const before = restored.view;
  const base = {
    restoredBonusCredits: restored.creditsPaid,
    spiritBonusCredits: 0, spiritBonusWaiting: false,
  };
  if (!before.profile || !before.progress) {
    return {
      view: before, completedTitle: null, reason: 'no-operative',
      persisted: restored.persisted, ...base,
    };
  }
  const result = applyCampaignQuestEvent(before.progress, event);
  if (!result.completedQuest) {
    return {
      view: before, completedTitle: null, reason: result.reason,
      persisted: restored.persisted, ...base,
    };
  }
  const quest = result.completedQuest;
  let spiritBonusCredits = 0;
  let spiritBonusWaiting = false;
  const progress: CampaignQuestProgress = {
    ...result.progress,
    spiritBonusPaid: [...result.progress.spiritBonusPaid],
    spiritBonusWaiting: [...result.progress.spiritBonusWaiting],
  };
  if (quest.rewardCredits > 0) {
    const gate = spiritConsentGate(
      loadMoralityState(storage ?? null), 'quest-bonus',
      { element: before.profile.sleeveDomain });
    if (gate.allowed) {
      spiritBonusCredits = QUEST_SPIRIT_BONUS_CREDITS;
      progress.spiritBonusPaid.push(quest.id);
    } else {
      spiritBonusWaiting = true;
      progress.spiritBonusWaiting.push(quest.id);
    }
  }
  let profile = awardOperativeProgress(before.profile, {
    xp: quest.rewardXp,
    credits: quest.rewardCredits + spiritBonusCredits,
    updatedAt: Math.max(nowMs, before.profile.createdAt),
  });
  if (event === 'first-sleeve-issued' && !profile.sleeveAwarded) {
    profile = issueFirstSleeve(profile, () => undefined, nowMs).profile;
  }
  const persisted = persistCampaign(storage, profile, progress);
  return {
    view: campaignView(storage),
    completedTitle: quest.title,
    reason: result.reason,
    persisted,
    spiritBonusCredits,
    spiritBonusWaiting,
    restoredBonusCredits: restored.creditsPaid,
  };
}

// --- Story companions (tactics / vitals / progression) -----------------------

export const COMPANIONS_KEY = 'sleeves-threejs.companions.v1';

export interface CompanionStore {
  tactics: PartyTacticsState;
  vitals: Record<string, CompanionVital>;
  progression: Record<string, CompanionProgression>;
}

export function emptyCompanionStore(): CompanionStore {
  return {
    tactics: createPartyTactics({
      leaderId: 'ajaye', companionIds: [...STORY_COMPANION_IDS],
    }),
    vitals: {},
    progression: {},
  };
}

export function loadCompanionStore(
  storage: WiringStorage | null | undefined,
): CompanionStore {
  const store = emptyCompanionStore();
  try {
    const raw = JSON.parse(storage?.getItem(COMPANIONS_KEY) ?? 'null') as
      Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') return store;
    const commands = (raw.tactics as { commands?: Record<string, unknown> } | undefined)
      ?.commands ?? {};
    for (const id of STORY_COMPANION_IDS) {
      const cmd = commands[id] as { order?: string; targetId?: string | null } | undefined;
      if (!cmd?.order) continue;
      try {
        store.tactics = issuePartyCommand(store.tactics, {
          memberIds: [id],
          order: cmd.order as Parameters<typeof issuePartyCommand>[1]['order'],
          targetId: cmd.order === 'focus-target' ? (cmd.targetId ?? 'nearest-hostile') : null,
        });
      } catch { /* forged order dropped */ }
    }
    store.vitals = sanitizeCompanionVitals(raw.vitals);
    store.progression = sanitizeCompanionProgression(raw.progression);
    return store;
  } catch {
    return store;
  }
}

export function saveCompanionStore(
  storage: WiringStorage | null | undefined,
  store: CompanionStore,
): boolean {
  try {
    if (!storage) return false;
    storage.setItem(COMPANIONS_KEY, JSON.stringify({
      tactics: { commands: store.tactics.commands },
      vitals: store.vitals,
      progression: store.progression,
    }));
    return true;
  } catch {
    return false;
  }
}

// --- Cipher module custody ----------------------------------------------------

export const CIPHER_LOADOUT_KEY = 'sleeves-threejs.cipher-loadout.v1';

export function loadCipherLoadout(
  storage: WiringStorage | null | undefined,
): CipherLoadout {
  try {
    return sanitizeCipherLoadout(
      JSON.parse(storage?.getItem(CIPHER_LOADOUT_KEY) ?? 'null'));
  } catch {
    return sanitizeCipherLoadout(null);
  }
}

export function saveCipherLoadout(
  storage: WiringStorage | null | undefined,
  loadout: CipherLoadout,
): boolean {
  try {
    if (!storage) return false;
    storage.setItem(CIPHER_LOADOUT_KEY, JSON.stringify(sanitizeCipherLoadout(loadout)));
    return true;
  } catch {
    return false;
  }
}

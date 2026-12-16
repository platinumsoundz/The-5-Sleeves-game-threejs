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
}

/**
 * Advance the active operative's opening chain by one real story event.
 * 'first-sleeve-issued' also issues the Sleeve; rewards land exactly once
 * (applyCampaignQuestEvent no-ops repeats) as local XP/credits.
 */
export function advanceCampaign(
  storage: WiringStorage | null | undefined,
  event: string,
  nowMs: number = Date.now(),
): CampaignAdvanceResult {
  const before = campaignView(storage);
  if (!before.profile || !before.progress) {
    return { view: before, completedTitle: null, reason: 'no-operative', persisted: false };
  }
  const result = applyCampaignQuestEvent(before.progress, event);
  if (!result.completedQuest) {
    return {
      view: before, completedTitle: null, reason: result.reason, persisted: false,
    };
  }
  let profile = awardOperativeProgress(before.profile, {
    xp: result.completedQuest.rewardXp,
    credits: result.completedQuest.rewardCredits,
    updatedAt: Math.max(nowMs, before.profile.createdAt),
  });
  if (event === 'first-sleeve-issued' && !profile.sleeveAwarded) {
    profile = issueFirstSleeve(profile, () => undefined, nowMs).profile;
  }
  const persisted = persistCampaign(storage, profile, result.progress);
  return {
    view: campaignView(storage),
    completedTitle: result.completedQuest.title,
    reason: result.reason,
    persisted,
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

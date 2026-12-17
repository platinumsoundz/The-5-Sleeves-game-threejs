// Port slice 6 (3D -> Three.js): persistent, event-fed achievement tracker.
// Donor: The-5-Sleeves-3D src/achievements.js.
//
// Already present and NOT duplicated: presentation.ts ACHIEVEMENTS
// (display-only, derived from live stats, grant nothing) and
// fieldAchievements.ts (derived field-chain commendations). The genuine
// gap was persistence: unlocks with timestamps, counters/seen/max fed by
// real game events, progress toward locked rows, and a toast queue —
// none of which the derived display lists can provide (e.g. an unlock
// earned in a mode whose counters later reset stays earned here).
//
// Display-only still: grants nothing, sends nothing back, never touches
// saves/progression/currency. Credits never convert to a paid balance.
// Canon: copy keeps "stabilise, not fix"; Cipher is a holographic ally,
// never a domain, and there is no scanner achievement because no honest
// bond/scanner event drives one yet.

export const ACHIEVEMENTS_TRACKER_KEY = 'sleeves-threejs.achievements.v1';

export type AchievementTier = 'bronze' | 'silver' | 'gold';
export type AchievementKind = 'count' | 'unique' | 'max' | 'once';

export interface TrackedAchievementDef {
  id: string; title: string; desc: string; tier: AchievementTier; glyph: string;
  event: string; kind: AchievementKind; key: string; target: number;
  field?: string;
  accept?: (payload: Record<string, unknown>) => boolean;
}

const notTrial = (payload: Record<string, unknown>): boolean => payload?.trial !== true;

// Each row: counter/max/seen key + threshold, or a one-shot event.
// kind: 'count' increments per event, 'unique' counts distinct payload
// ids, 'max' tracks the highest payload value, 'once' unlocks first time.
const TRACKED_DEFS: TrackedAchievementDef[] = [
  { id: 'first-down', title: 'First Down', desc: 'Put a raider out of the fight.', tier: 'bronze', glyph: '✦', event: 'enemy-down', kind: 'count', key: 'enemyDown', target: 1, accept: notTrial },
  { id: 'raider-bane', title: 'Raider Bane', desc: 'Down 10 raiders.', tier: 'silver', glyph: '✦', event: 'enemy-down', kind: 'count', key: 'enemyDown', target: 10, accept: notTrial },
  { id: 'road-held', title: 'The Road Held', desc: 'Down 25 raiders. The road stays open because you hold it.', tier: 'gold', glyph: '✦', event: 'enemy-down', kind: 'count', key: 'enemyDown', target: 25, accept: notTrial },
  { id: 'first-quest', title: 'First Thread', desc: 'Complete a quest.', tier: 'bronze', glyph: '❖', event: 'quest-complete', kind: 'unique', key: 'quests', target: 1 },
  { id: 'questing', title: 'Threadweaver', desc: 'Complete 5 different quests.', tier: 'silver', glyph: '❖', event: 'quest-complete', kind: 'unique', key: 'quests', target: 5 },
  { id: 'rising', title: 'Rising Sleeve', desc: 'Reach level 5.', tier: 'silver', glyph: '⬢', event: 'level-up', kind: 'max', key: 'level', field: 'level', target: 5 },
  { id: 'seasoned', title: 'Seasoned', desc: 'Reach level 10.', tier: 'gold', glyph: '⬢', event: 'level-up', kind: 'max', key: 'level', field: 'level', target: 10 },
  { id: 'tower-entered', title: 'Into the First Tower', desc: 'Enter the First Tower.', tier: 'bronze', glyph: '♜', event: 'tower-entered', kind: 'once', key: 'towerEntered', target: 1 },
  { id: 'five-channels', title: 'Five Channels Awake', desc: 'Activate all five tower channels.', tier: 'silver', glyph: '♜', event: 'tower-channel', kind: 'max', key: 'channels', field: 'activated', target: 5 },
  { id: 'first-link', title: 'The First Link', desc: 'Open the tower link. It stabilises — it does not fix.', tier: 'gold', glyph: '♜', event: 'tower-link', kind: 'once', key: 'towerLink', target: 1 },
  { id: 'perfect-parry', title: 'Perfect Parry', desc: 'Parry at the last possible moment.', tier: 'silver', glyph: '◈', event: 'parry', kind: 'once', key: 'perfectParry', target: 1, accept: (p) => p?.by !== 'enemy' && p?.grade === 'perfect' },
  { id: 'spar-won', title: 'Sensei Nods', desc: 'Win a spar against Sensei.', tier: 'bronze', glyph: '◈', event: 'match-end', kind: 'once', key: 'sparWon', target: 1, accept: (p) => p?.winner === 'player' },
  { id: 'landmarks', title: 'Cartographer', desc: 'Document 3 landmarks.', tier: 'silver', glyph: '✧', event: 'world-landmark-discovered', kind: 'unique', key: 'landmarks', target: 3 },
  { id: 'caches', title: 'Cache Runner', desc: 'Open 3 field caches.', tier: 'bronze', glyph: '✧', event: 'world-cache-opened', kind: 'unique', key: 'caches', target: 3 },
  { id: 'held-together', title: 'Held Together', desc: 'Revive a downed companion.', tier: 'silver', glyph: '♥', event: 'companion-revived', kind: 'once', key: 'revived', target: 1, accept: notTrial },
  { id: 'new-region', title: 'Beyond the Perimeter', desc: 'Unlock a new region.', tier: 'silver', glyph: '✧', event: 'region-unlocked', kind: 'unique', key: 'regions', field: 'regionId', target: 1 },
  { id: 'boss-rush-clear', title: 'The Whole Chain', desc: 'Complete the boss-rush chain: Sensei, Glow-Stalker, Rad-Brute, Gatekeeper, Sensei Unheld.', tier: 'gold', glyph: '❖', event: 'boss-rush-end', kind: 'once', key: 'bossRushClear', target: 1, accept: (p) => p?.cleared === true && p?.encountersCleared === 5 },
  { id: 'boss-rush-swift', title: 'Swift Chain', desc: 'Complete the boss-rush chain in 5:00 of fight time or less.', tier: 'gold', glyph: '✦', event: 'boss-rush-end', kind: 'once', key: 'bossRushSwift', target: 1, accept: (p) => p?.cleared === true && p?.encountersCleared === 5 && Number.isFinite(p?.elapsedMs) && (p.elapsedMs as number) <= 300000 },
  { id: 'world-boss-raid-clear', title: 'Warden Breaker', desc: 'Break all three phases of the Hollow Warden raid, companions beside you.', tier: 'gold', glyph: '⬢', event: 'world-boss-raid-end', kind: 'once', key: 'raidClear', target: 1, accept: (p) => p?.cleared === true && p?.phasesCleared === 3 },
  { id: 'world-boss-raid-swift', title: 'Swift Holding', desc: 'Break the Hollow Warden in 6:00 of fight time or less.', tier: 'gold', glyph: '✦', event: 'world-boss-raid-end', kind: 'once', key: 'raidSwift', target: 1, accept: (p) => p?.cleared === true && p?.phasesCleared === 3 && Number.isFinite(p?.elapsedMs) && (p.elapsedMs as number) <= 360000 },
  { id: 'first-catch', title: 'First Cast', desc: 'Catch a fish at a pond or spring.', tier: 'bronze', glyph: '≈', event: 'fish-caught', kind: 'count', key: 'fishCaught', target: 1 },
  { id: 'stillwater-hand', title: 'Stillwater Hand', desc: 'Catch 10 fish.', tier: 'silver', glyph: '≈', event: 'fish-caught', kind: 'count', key: 'fishCaught', target: 10 },
  { id: 'traverse-first', title: 'Yard Walker', desc: 'Visit a Traverse Yard slice.', tier: 'bronze', glyph: '✧', event: 'traverse-yard', kind: 'unique', key: 'traverseSlices', field: 'slice', target: 1 },
  { id: 'traverse-all', title: 'Roost, Ride, Build', desc: 'Complete all three Traverse Yard slices.', tier: 'silver', glyph: '✧', event: 'traverse-yard-complete', kind: 'unique', key: 'traverseComplete', field: 'slice', target: 3 },
  { id: 'traverse-bmx', title: 'Pelican Scouted', desc: 'Finish the Traverse Yard BMX course.', tier: 'bronze', glyph: '✧', event: 'traverse-yard-complete', kind: 'once', key: 'traverseBmx', target: 1, accept: (p) => p?.slice === 'bmx' },
  { id: 'traverse-voxel', title: 'Blueprint Held', desc: 'Complete a Traverse Yard voxel blueprint.', tier: 'bronze', glyph: '✧', event: 'traverse-yard-complete', kind: 'once', key: 'traverseVoxel', target: 1, accept: (p) => p?.slice === 'voxel' },
  { id: 'fish-codex', title: 'Stillwater Codex', desc: 'Catch all five stillwater species.', tier: 'gold', glyph: '❖', event: 'fish-caught', kind: 'unique', key: 'fishSpecies', field: 'speciesId', target: 5 },
];
export const TRACKED_ACHIEVEMENTS: readonly TrackedAchievementDef[] =
  Object.freeze(TRACKED_DEFS.map((row) => Object.freeze(row)));

export const TRACKED_ACHIEVEMENT_EVENTS: readonly string[] =
  Object.freeze([...new Set(TRACKED_ACHIEVEMENTS.map((row) => row.event))]);
export const TRACKED_ACHIEVEMENT_IDS: readonly string[] =
  Object.freeze(TRACKED_ACHIEVEMENTS.map((row) => row.id));

const KNOWN = new Set(TRACKED_ACHIEVEMENT_IDS);

export interface AchievementTrackerState {
  unlocked: Record<string, number>;
  counters: Record<string, number>;
  seen: Record<string, string[]>;
  max: Record<string, number>;
}

export function emptyAchievementState(): AchievementTrackerState {
  return { unlocked: {}, counters: {}, seen: {}, max: {} };
}

// Corrupt/foreign state normalises safely; unknown ids are dropped so a
// hand-edited store can never surface a fake achievement.
export function normalizeAchievementState(raw: unknown): AchievementTrackerState {
  const state = emptyAchievementState();
  if (!raw || typeof raw !== 'object') return state;
  const source = raw as Partial<Record<keyof AchievementTrackerState, unknown>>;
  const record = (v: unknown): Record<string, unknown> =>
    (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
  for (const [id, at] of Object.entries(record(source.unlocked))) {
    if (KNOWN.has(id) && Number.isFinite(at)) state.unlocked[id] = at as number;
  }
  for (const [key, value] of Object.entries(record(source.counters))) {
    if (Number.isFinite(value) && (value as number) > 0) {
      state.counters[key] = Math.floor(value as number);
    }
  }
  for (const [key, value] of Object.entries(record(source.max))) {
    if (Number.isFinite(value) && (value as number) > 0) state.max[key] = value as number;
  }
  for (const [key, ids] of Object.entries(record(source.seen))) {
    if (Array.isArray(ids)) {
      state.seen[key] = [...new Set(ids.filter((id): id is string => typeof id === 'string'))]
        .slice(0, 500);
    }
  }
  return state;
}

function progressOf(state: AchievementTrackerState, row: TrackedAchievementDef): number {
  if (row.kind === 'unique') return state.seen[row.key]?.length ?? 0;
  if (row.kind === 'max') return state.max[row.key] ?? 0;
  return state.counters[row.key] ?? 0;
}

export interface UnlockedAchievement {
  id: string; title: string; desc: string; tier: AchievementTier; glyph: string;
}
export interface AchievementListRow extends UnlockedAchievement {
  unlocked: boolean; unlockedAt: number | null; progress: number; target: number;
}
export interface AchievementTracker {
  record(event: string, payload?: Record<string, unknown>, nowMs?: number): UnlockedAchievement[];
  snapshot(): AchievementTrackerState;
  list(): AchievementListRow[];
  readonly unlockedCount: number;
}

export function createAchievementTracker(initial?: unknown): AchievementTracker {
  const state = normalizeAchievementState(initial);
  return {
    // Feed one existing game event; returns newly unlocked descriptors
    // (possibly several when one event crosses multiple thresholds).
    record(event, payload = {}, nowMs = Date.now()) {
      const rows = TRACKED_ACHIEVEMENTS.filter(
        (row) => row.event === event && (!row.accept || row.accept(payload)));
      if (!rows.length) return [];
      // Apply the state change once per key, however many rows share it.
      const applied = new Set<string>();
      for (const row of rows) {
        if (applied.has(row.key)) continue;
        applied.add(row.key);
        if (row.kind === 'unique') {
          const id = payload?.[row.field ?? 'id'];
          if (typeof id !== 'string' || !id) continue;
          const seen = state.seen[row.key] ??= [];
          if (!seen.includes(id)) seen.push(id);
        } else if (row.kind === 'max') {
          const value = Number(payload?.[row.field as string]);
          if (Number.isFinite(value)) {
            state.max[row.key] = Math.max(state.max[row.key] ?? 0, value);
          }
        } else {
          state.counters[row.key] = (state.counters[row.key] ?? 0) + 1;
        }
      }
      const unlocked: UnlockedAchievement[] = [];
      for (const row of rows) {
        if (state.unlocked[row.id] !== undefined) continue;
        if (progressOf(state, row) >= row.target) {
          state.unlocked[row.id] = nowMs;
          unlocked.push({
            id: row.id, title: row.title, desc: row.desc, tier: row.tier, glyph: row.glyph,
          });
        }
      }
      return unlocked;
    },
    snapshot() {
      return JSON.parse(JSON.stringify(state)) as AchievementTrackerState;
    },
    list() {
      return TRACKED_ACHIEVEMENTS.map((row) => ({
        id: row.id, title: row.title, desc: row.desc, tier: row.tier, glyph: row.glyph,
        unlocked: state.unlocked[row.id] !== undefined,
        unlockedAt: state.unlocked[row.id] ?? null,
        progress: Math.min(progressOf(state, row), row.target),
        target: row.target,
      }));
    },
    get unlockedCount() { return Object.keys(state.unlocked).length; },
  };
}

export interface AchievementStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadAchievements(storage?: AchievementStorage | null): AchievementTracker {
  try {
    return createAchievementTracker(
      JSON.parse(storage?.getItem(ACHIEVEMENTS_TRACKER_KEY) ?? 'null'));
  } catch {
    return createAchievementTracker(null);
  }
}

export function saveAchievements(
  storage: AchievementStorage | null | undefined, tracker: AchievementTracker,
): void {
  try {
    storage?.setItem(ACHIEVEMENTS_TRACKER_KEY, JSON.stringify(tracker.snapshot()));
  } catch {
    // Private mode or a full quota should never block play.
  }
}

// Pure one-at-a-time toast queue: simultaneous unlocks show in order,
// never overlap, never drop. Time is injected for testability.
export const TOAST_MS = 4200;
export interface ToastQueue<T extends { title: string }> {
  enqueue(items: readonly T[] | null | undefined): void;
  tick(nowMs: number): T | null;
  hold(durationMs: number): void;
  readonly pendingCount: number;
}

export function createToastQueue<T extends { title: string }>(): ToastQueue<T> {
  const pending: T[] = [];
  let current: T | null = null;
  let shownAt = 0;
  return {
    enqueue(items) {
      for (const item of items ?? []) {
        if (item && typeof item.title === 'string') pending.push(item);
      }
    },
    tick(nowMs) {
      if (current && nowMs - shownAt >= TOAST_MS) current = null;
      if (!current && pending.length) {
        current = pending.shift() ?? null;
        shownAt = nowMs;
      }
      return current;
    },
    // Shift the current toast's start so menu/paused time does not eat it.
    hold(durationMs) { if (current && durationMs > 0) shownAt += durationMs; },
    get pendingCount() { return pending.length + (current ? 1 : 0); },
  };
}

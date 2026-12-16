// Morality deed auto-recording from world events (Slice B).
//
// Morality is what the player *does* in the world, not only what they
// pick in the pause panel. This catalogue maps real, already-existing
// world occurrences to catalogue deeds (morality.ts MORALITY_ACTIONS,
// identical catalogue in 3D) with
// deterministic, idempotent instance ids:
//
//   world:<event-id>:<scope>
//
// Anti-farm scoping is part of the contract: story milestones record
// once ever, caravan aid once per spoke per week, companion revives
// once per companion per day, and coercing a spirit once per element
// per day. Peer gifts record once per host-minted gift entry id (the
// host caps sends at PEER_GIFTS_PER_DAY; display plaques only, no
// credits move) and only from the host-confirmed receipt / newly
// received entry — never from the gift click or a queued intent.
// Ordinary combat (defeating corrupted threats, boss kills) is NOT a
// moral deed and records nothing — neither light nor dark. There is
// no theft system, no attackable NPC and no PvP harm in this game, so
// steal/threaten deeds stay choice-only; Dark deeds still come from
// choices, Kael's bargain and forcing a Sleeve whose spirit withdrew
// consent.
//
// Canon: four elements only (Wind/Water/Earth/Fire). No event here
// grants Dark (Kael's alone) or Cipher (Ajaye's alone), both spirits
// turned AI; the Dark caravan spoke is a region route, domain null.

import {
  applyMoralityAction, loadMoralityState, moralityAction, sanitizeMoralityState,
  saveMoralityState, type MoralityState,
} from './morality';
import { restoreWaitingQuestBonusesAfterDeed } from './portedWiring';

export interface WorldDeedEvent {
  id: string;
  actionId: string;
  label: string;
  /** How the instance scope caps repetition. */
  scopeRule: string;
}

export const WORLD_DEED_EVENTS: readonly WorldDeedEvent[] = Object.freeze([
  {
    id: 'tower-stabilised', actionId: 'protect-settlement',
    label: 'Stabilised Tower 01 for the settlement',
    scopeRule: 'once ever (scope: tower-01)',
  },
  {
    id: 'settlement-threats-cleared', actionId: 'protect-settlement',
    label: 'Cleared the corrupted threats probing the settlement',
    scopeRule: 'once ever (scope: first-three)',
  },
  {
    id: 'holding-patrol-complete', actionId: 'keep-promise',
    label: 'Held the patrol line after the tower stabilised',
    scopeRule: 'once ever (scope: holding-patrol)',
  },
  {
    id: 'four-pylons-aligned', actionId: 'keep-promise',
    label: 'Aligned Wind, Water, Earth and Fire pylons',
    scopeRule: 'once ever (scope: four-pylons)',
  },
  {
    id: 'caravan-delivery', actionId: 'donate-supplies',
    label: 'Delivered relief supplies with a spoke caravan',
    scopeRule: 'once per spoke per week (scope: <spoke>:week-<n>)',
  },
  {
    id: 'companion-revived', actionId: 'help-stranger',
    label: 'Brought a downed companion back to their feet',
    scopeRule: 'once per companion per day (scope: <companion>:day-<n>)',
  },
  {
    id: 'sensei-yield-honoured', actionId: 'spare-defeated',
    label: 'Won Sensei\u2019s bout nonlethally and stopped at the yield',
    scopeRule: 'once ever (scope: sensei-first)',
  },
  {
    id: 'peer-gift-given', actionId: 'gift-given',
    label: 'Gave a gift to a peer operative',
    scopeRule: 'once per host-confirmed gift entry (scope: <entry-id>)',
  },
  {
    id: 'peer-gift-received', actionId: 'gift-received',
    label: 'Received a gift from a peer operative',
    scopeRule: 'once per newly received gift entry (scope: <entry-id>)',
  },
  {
    id: 'spirit-coerced-cast', actionId: 'coerce-spirit',
    label: 'Forced a Sleeve cast after its spirit withdrew consent',
    scopeRule: 'once per element per day (scope: <element>:day-<n>)',
  },
].map((row) => Object.freeze({ ...row })));

const EVENT_BY_ID = new Map(WORLD_DEED_EVENTS.map((row) => [row.id, row]));

export function worldDeedEvent(id: string): WorldDeedEvent | null {
  return EVENT_BY_ID.get(id) ?? null;
}

const SCOPE_PATTERN = /^[a-zA-Z0-9:_-]{1,48}$/;

/** Deterministic idempotent instance id, or null for unknown/bad input. */
export function worldDeedInstanceId(eventId: string, scope: string): string | null {
  if (!EVENT_BY_ID.has(eventId)) return null;
  if (typeof scope !== 'string' || !SCOPE_PATTERN.test(scope)) return null;
  return `world:${eventId}:${scope}`;
}

export interface WorldDeedResult {
  ok: boolean;
  reason: string | null;
  state: MoralityState;
  delta: number;
  event: WorldDeedEvent | null;
  instanceId: string | null;
  /** Player-facing notice when a deed was newly recorded. */
  notice: string | null;
  /** Waiting quest spirit bonus paid instantly by this deed (storage
   *  writer only; 0 when consent stays withheld or nothing waited). */
  restoredBonusCredits?: number;
}

/** Record one world deed into a morality state (pure; caller persists). */
export function recordWorldDeed(
  state: unknown,
  eventId: string,
  scope: string,
  { at = 0 }: { at?: number } = {},
): WorldDeedResult {
  const event = worldDeedEvent(eventId);
  const instanceId = worldDeedInstanceId(eventId, scope);
  if (!event || !instanceId) {
    return {
      ok: false, reason: 'unknown-event',
      state: sanitizeMoralityState(state), delta: 0, event, instanceId: null, notice: null,
    };
  }
  const result = applyMoralityAction(state, event.actionId, { instanceId, at });
  const action = moralityAction(event.actionId);
  return {
    ok: result.ok,
    reason: result.reason,
    state: result.state,
    delta: result.delta,
    event,
    instanceId,
    notice: result.ok
      ? `Deed recorded — ${event.label} (${action && action.delta > 0 ? '+' : ''}${result.delta} ${action?.alignment ?? ''}).`
      : null,
  };
}

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?: (key: string) => void;
} | null | undefined;

/**
 * Load → record → persist in one step (unified store; save merges, so
 * concurrent panel/engine writes never lose deeds). For callers that
 * do not hold morality state, e.g. the caravan panel.
 */
export function recordWorldDeedToStorage(
  storage: StorageLike,
  eventId: string,
  scope: string,
  { at = Date.now() }: { at?: number } = {},
): WorldDeedResult {
  const current = loadMoralityState(storage);
  const result = recordWorldDeed(current, eventId, scope, { at });
  if (!result.ok) return { ...result, state: current, restoredBonusCredits: 0 };
  const state = saveMoralityState(storage, result.state);
  // Instant restore: the deed is persisted, so if it restored spirit
  // consent any waiting quest bonus pays now (exactly once; a dark deed
  // pays nothing). Covers caravan aid + peer-gift deeds.
  const restored = restoreWaitingQuestBonusesAfterDeed(
    storage ? {
      getItem: (key: string) => storage.getItem(key),
      setItem: (key: string, value: string) => storage.setItem(key, value),
      removeItem: (key: string) => storage.removeItem?.(key),
    } : null, at);
  return {
    ...result,
    state,
    restoredBonusCredits: restored.creditsPaid,
    notice: restored.notice
      ? `${result.notice ?? ''} ${restored.notice}`.trim()
      : result.notice,
  };
}

/** UTC day index scope helper (matches caravanDayIndex semantics). */
export function worldDeedDayScope(prefix: string, nowMs: number = Date.now()): string {
  return `${prefix}:day-${Math.floor(Math.max(0, nowMs) / 86_400_000)}`;
}

/** Caravan scope: once per spoke per week, however often aid is recorded. */
export function caravanDeedScope(spoke: string, dayIndex: number): string {
  const day = Number.isSafeInteger(dayIndex) && dayIndex >= 0 ? dayIndex : 0;
  return `${spoke}:week-${Math.floor(day / 7)}`;
}

/**
 * Scope for a peer-gift deed: the host-minted entry id, or null for
 * anything malformed (fail closed — a forged/oversized entry id from
 * a peer records no deed, though the display gift itself is kept).
 */
export function peerGiftDeedScope(entryId: unknown): string | null {
  return typeof entryId === 'string' && SCOPE_PATTERN.test(entryId)
    ? entryId : null;
}

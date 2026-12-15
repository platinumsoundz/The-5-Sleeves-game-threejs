// Port slice 6 (3D -> Three.js): story-companion pure logic — tactics
// orders, vitals/downed, progression, revive channel, module custody,
// melee strike resolution and steering/target policy.
// Donor: The-5-Sleeves-3D src/party-tactics.js,
// src/party-companion-vitals.js, src/party-companion-progression.js,
// src/party-revive-channel.js, src/party-module-bridge.js,
// src/party-companion-combat.js, src/party-companion-runtime.js
// (strike arc from src/combat-geometry.js).
//
// Already present and NOT duplicated: party.ts (free/follow/hold/attack/
// support/regroup commands, role profiles, catch-up speed, formation) for
// the settlement NPC party. This module is the authored story party
// (Ajaye + Korb/Lex/Oscar/Reegan) the donor models separately: explicit
// orders, downed/revive, personal levels and transferable modules.
// party-companion-world.js (actor/collision adapter) is engine-side and
// deliberately not ported as pure logic; the intent shape below is what
// such an adapter consumes.
//
// Canon held: companions grant no rewards by themselves (knockdown rewards
// stay with the game), damage is nonlethal, Cipher intelligence sharing
// carries only observed facts — never hidden lore. Credits never paid.

import { weaponById } from './weaponCombos';

export const STORY_PARTY_SIZE = 5;
export const STORY_COMPANION_COUNT = STORY_PARTY_SIZE - 1;
export const STORY_COMPANION_IDS = Object.freeze(['korb', 'lex', 'oscar', 'reegan'] as const);
export const STORY_PARTY_MEMBERS = Object.freeze(['ajaye', ...STORY_COMPANION_IDS] as const);

const SAFE_ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/;
function validId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID.test(value)
    && !['__proto__', 'prototype', 'constructor'].includes(value);
}
function uniqueIds(values: unknown, label: string): string[] {
  if (!Array.isArray(values) || values.some((v) => !validId(v))) {
    throw new TypeError(`${label} must contain safe member IDs`);
  }
  if (new Set(values).size !== values.length) {
    throw new TypeError(`${label} must contain unique member IDs`);
  }
  return [...values] as string[];
}
const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

// --- Tactics orders (donor party-tactics.js) ------------------------------
export type PartyOrder = 'follow' | 'defend' | 'focus-target' | 'regroup';
export const PARTY_ORDERS: readonly PartyOrder[] =
  Object.freeze(['follow', 'defend', 'focus-target', 'regroup']);

export interface PartyOrderMeta {
  order: PartyOrder; label: string; short: string;
  hotkey: string; keyLabel: string; description: string;
}

// Single source of truth for order presentation: HUD buttons, chips,
// status line and hotkeys all read from here so they cannot drift apart.
export const PARTY_ORDER_META: Readonly<Record<PartyOrder, PartyOrderMeta>> = Object.freeze({
  follow: Object.freeze({ order: 'follow', label: 'Follow', short: 'FOLLOW', hotkey: 'Digit1', keyLabel: '1', description: 'Stay in formation with Ajaye' }),
  defend: Object.freeze({ order: 'defend', label: 'Defend', short: 'DEFEND', hotkey: 'Digit2', keyLabel: '2', description: 'Hold position; engage threats to Ajaye' }),
  'focus-target': Object.freeze({ order: 'focus-target', label: 'Focus target', short: 'FOCUS', hotkey: 'Digit3', keyLabel: '3', description: 'Attack the nearest living enemy' }),
  regroup: Object.freeze({ order: 'regroup', label: 'Regroup', short: 'REGROUP', hotkey: 'Digit4', keyLabel: '4', description: 'Hurry back to Ajaye and close ranks' }),
});

export function partyOrderMeta(order: unknown): PartyOrderMeta | null {
  return typeof order === 'string'
    ? (PARTY_ORDER_META as Record<string, PartyOrderMeta>)[order] ?? null : null;
}

export function partyOrderForHotkey(code: string): PartyOrder | null {
  const meta = Object.values(PARTY_ORDER_META).find((entry) => entry.hotkey === code);
  return meta ? meta.order : null;
}

export interface PartyCommandRecord { order: PartyOrder; targetId: string | null }
export interface CipherIntelligence {
  observedAt: number;
  confidence: 'observed' | 'partial' | 'cached';
  weaknesses: string[];
  abilities: string[];
  status: string;
}
export interface PartyTacticsState {
  leaderId: string;
  companionIds: string[];
  commands: Record<string, PartyCommandRecord>;
  intelligence: Record<string, CipherIntelligence>;
}

/** Display model for one companion's order; downed reads DOWN first. */
export function companionOrderModel(
  command: PartyCommandRecord | null | undefined,
  { downed = false }: { downed?: boolean } = {},
): { order: PartyOrder | null; targetId: string | null; downed: boolean; label: string; statusLabel: string } {
  const meta = partyOrderMeta(command?.order);
  if (!meta) {
    return {
      order: null, targetId: null, downed: downed === true,
      label: downed ? 'DOWN' : 'AUTONOMOUS',
      statusLabel: downed ? 'Down — revive to resume' : 'Autonomous · guard the leader',
    };
  }
  const targetId = meta.order === 'focus-target' && validId(command?.targetId)
    ? command.targetId : null;
  return {
    order: meta.order, targetId, downed: downed === true,
    label: downed ? `DOWN · ${meta.short}` : meta.short,
    statusLabel: downed
      ? `Down — ${meta.label.toLowerCase()} resumes on revive`
      : meta.description,
  };
}

export function partyOrderSummary(party: Partial<PartyTacticsState> | null | undefined): string {
  const ids = Array.isArray(party?.companionIds) ? party.companionIds : [];
  const models = ids.map((id) => companionOrderModel(party?.commands?.[id]));
  const ordered = models.filter((model) => model.order);
  if (!ordered.length) return 'AUTONOMOUS · GUARD THE LEADER';
  const shorts = [...new Set(ordered.map((model) => partyOrderMeta(model.order)!.short))];
  const scope = ordered.length === ids.length ? 'ALL' : `${ordered.length}/${ids.length}`;
  return `ORDERS · ${scope} · ${shorts.join(' / ')}`;
}

export const COMPANION_ACTIONS = Object.freeze([
  'follow-leader', 'hold-position', 'engage-target', 'evade-threat', 'guard-leader',
] as const);
export type CompanionAction = typeof COMPANION_ACTIONS[number];

export function createPartyTactics({ leaderId, companionIds }: {
  leaderId: string; companionIds: string[];
}): PartyTacticsState {
  if (!validId(leaderId)) throw new TypeError('leaderId must be a safe member ID');
  const companions = uniqueIds(companionIds, 'companionIds');
  if (companions.length < 1 || companions.length > STORY_COMPANION_COUNT) {
    throw new RangeError(`story party requires between 1 and ${STORY_COMPANION_COUNT} companions`);
  }
  if (companions.includes(leaderId)) throw new TypeError('leader cannot also be a companion');
  return { leaderId, companionIds: companions, commands: {}, intelligence: {} };
}

export function addPartyCompanion(state: PartyTacticsState, memberId: string): PartyTacticsState {
  if (!state || !validId(state.leaderId)) throw new TypeError('invalid party state');
  const companions = uniqueIds(state.companionIds, 'companionIds');
  if (!validId(memberId) || memberId === state.leaderId || companions.includes(memberId)) {
    throw new TypeError('new companion must have a unique member ID');
  }
  if (companions.length >= STORY_COMPANION_COUNT) {
    throw new RangeError('story party already has four companions');
  }
  return { ...state, companionIds: [...companions, memberId] };
}

export function issuePartyCommand(state: PartyTacticsState, { memberIds, order, targetId = null }: {
  memberIds: string[]; order: PartyOrder; targetId?: string | null;
}): PartyTacticsState {
  if (!state || !validId(state.leaderId)) throw new TypeError('invalid party state');
  const companions = uniqueIds(state.companionIds, 'companionIds');
  const selected = uniqueIds(memberIds, 'memberIds');
  if (!selected.length || selected.some((id) => !companions.includes(id))) {
    throw new TypeError('commands must target one or more party companions');
  }
  if (!PARTY_ORDERS.includes(order)) throw new TypeError('unsupported party order');
  if (order === 'focus-target') {
    if (!validId(targetId)) throw new TypeError('focus-target requires a safe target ID');
  } else if (targetId !== null) {
    throw new TypeError('targetId is only valid for focus-target');
  }
  const commands = { ...(state.commands ?? {}) };
  for (const id of selected) {
    commands[id] = { order, targetId: order === 'focus-target' ? targetId : null };
  }
  return { ...state, companionIds: companions, commands };
}

export function clearPartyCommand(state: PartyTacticsState, memberIds: string[]): PartyTacticsState {
  if (!state || !validId(state.leaderId)) throw new TypeError('invalid party state');
  const companions = uniqueIds(state.companionIds, 'companionIds');
  const selected = uniqueIds(memberIds, 'memberIds');
  if (!selected.length || selected.some((id) => !companions.includes(id))) {
    throw new TypeError('commands must target one or more party companions');
  }
  const commands = { ...(state.commands ?? {}) };
  for (const id of selected) delete commands[id];
  return { ...state, companionIds: companions, commands };
}

export function partyCommandFor(
  state: PartyTacticsState | null | undefined, memberId: string,
): PartyCommandRecord | null {
  if (!state || !state.companionIds?.includes(memberId)) return null;
  const command = state.commands?.[memberId];
  return command ? { ...command } : null;
}

/** Store only observed, non-sensitive tactical facts from a Cipher scan. */
export function shareCipherIntelligence(state: PartyTacticsState, {
  targetId, observedAt = 0, confidence = 'observed',
  weaknesses = [], abilities = [], status = 'unknown',
}: {
  targetId: string; observedAt?: number;
  confidence?: CipherIntelligence['confidence'];
  weaknesses?: string[]; abilities?: string[]; status?: string;
}): PartyTacticsState {
  if (!state || !validId(state.leaderId)) throw new TypeError('invalid party state');
  if (!validId(targetId)) throw new TypeError('targetId must be a safe target ID');
  if (!Number.isFinite(observedAt) || observedAt < 0) throw new TypeError('invalid observation time');
  if (!['observed', 'partial', 'cached'].includes(confidence)) {
    throw new TypeError('invalid intelligence confidence');
  }
  const cleanTerms = (values: string[], label: string): string[] => {
    if (!Array.isArray(values)
      || values.some((v) => typeof v !== 'string' || !v.trim() || v.length > 64)) {
      throw new TypeError(`${label} must be short observed labels`);
    }
    return [...new Set(values.map((v) => v.trim()))];
  };
  if (typeof status !== 'string' || status.length > 32) throw new TypeError('invalid status');
  const intelligence = { ...(state.intelligence ?? {}) };
  intelligence[targetId] = {
    observedAt, confidence,
    weaknesses: cleanTerms(weaknesses, 'weaknesses'),
    abilities: cleanTerms(abilities, 'abilities'),
    status,
  };
  return { ...state, intelligence };
}

export function partyIntelligenceFor(
  state: PartyTacticsState | null | undefined, targetId: string,
): CipherIntelligence | null {
  const intel = state?.intelligence?.[targetId];
  return intel ? { ...intel, weaknesses: [...intel.weaknesses], abilities: [...intel.abilities] } : null;
}

/** Pure decision policy: selects intent only, never moves/damages actors. */
export function decideCompanionAction({
  command = null, distanceToLeader = Infinity, distanceToTarget = Infinity,
  leaderThreatened = false, underImmediateThreat = false, targetId = null,
}: {
  command?: PartyCommandRecord | null;
  distanceToLeader?: number; distanceToTarget?: number;
  leaderThreatened?: boolean; underImmediateThreat?: boolean;
  targetId?: string | null;
} = {}): { action: CompanionAction; targetId: string | null } {
  if (underImmediateThreat) return { action: 'evade-threat', targetId: null };
  if (command?.order === 'defend') {
    return leaderThreatened && validId(targetId)
      ? { action: 'engage-target', targetId }
      : { action: 'hold-position', targetId: null };
  }
  if (command?.order === 'regroup') return { action: 'follow-leader', targetId: null };
  if (command?.order === 'follow') return { action: 'follow-leader', targetId: null };
  if (command?.order === 'focus-target' && validId(command.targetId)) {
    return { action: 'engage-target', targetId: command.targetId };
  }
  if (leaderThreatened && validId(targetId)) return { action: 'engage-target', targetId };
  if (leaderThreatened) return { action: 'guard-leader', targetId: null };
  if (validId(targetId) && distanceToTarget <= 18) {
    return { action: 'engage-target', targetId };
  }
  if (distanceToLeader > 4.5) return { action: 'follow-leader', targetId: null };
  return { action: 'hold-position', targetId: null };
}

// --- Vitals (donor party-companion-vitals.js) -----------------------------
// Downed companions remain in the field until revived.
export const COMPANION_MAX_HP = 72;
export const COMPANION_REVIVE_HP = 36;

export interface CompanionVital {
  memberId: string; hp: number; maxHp: number; downed: boolean; damageTaken: number;
}

export function sanitizeCompanionVitals(raw: unknown): Record<string, CompanionVital> {
  const result: Record<string, CompanionVital> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const id of STORY_COMPANION_IDS) {
    const entry = (raw as Record<string, unknown>)[id] as
      { hp?: unknown; damageTaken?: unknown; downed?: unknown } | undefined;
    if (!entry || typeof entry !== 'object') continue;
    const hp = Number(entry.hp);
    const damageTaken = Number(entry.damageTaken);
    if (!Number.isFinite(hp) || !Number.isFinite(damageTaken)) continue;
    const safeHp = Math.max(0, Math.min(COMPANION_MAX_HP, hp));
    result[id] = {
      memberId: id, hp: safeHp, maxHp: COMPANION_MAX_HP,
      downed: safeHp <= 0 || entry.downed === true,
      damageTaken: Math.max(0, Math.min(1_000_000, damageTaken)),
    };
    if (result[id].downed) result[id].hp = 0;
  }
  return result;
}

export function createCompanionVitalState(
  memberIds: string[] = [],
): Map<string, CompanionVital> {
  if (!Array.isArray(memberIds) || memberIds.length > 4
    || memberIds.some((id) => typeof id !== 'string' || !id.trim())
    || new Set(memberIds).size !== memberIds.length) {
    throw new TypeError('one to four unique story companion IDs are required');
  }
  return new Map(memberIds.map((id) => [id, {
    memberId: id, hp: COMPANION_MAX_HP, maxHp: COMPANION_MAX_HP,
    downed: false, damageTaken: 0,
  }]));
}

export function restoreCompanionVitalState(
  memberIds: string[] = [], saved: unknown = {},
): Map<string, CompanionVital> {
  const state = createCompanionVitalState(memberIds);
  const safe = sanitizeCompanionVitals(saved);
  for (const id of memberIds) {
    if (safe[id]) state.set(id, { ...safe[id] });
  }
  return state;
}

export function damageCompanion(
  state: Map<string, CompanionVital>, memberId: string, amount: number,
): { applied: boolean; downed: boolean; state: CompanionVital | null } {
  const current = state instanceof Map ? state.get(memberId) : undefined;
  if (!current || current.downed || !Number.isFinite(amount) || amount <= 0) {
    return { applied: false, downed: current?.downed === true, state: current ?? null };
  }
  const hp = Math.max(0, current.hp - amount);
  const next = { ...current, hp, downed: hp <= 0, damageTaken: current.damageTaken + amount };
  state.set(memberId, next);
  return { applied: true, downed: next.downed, state: { ...next } };
}

export function reviveCompanion(
  state: Map<string, CompanionVital>, memberId: string,
  { hp = COMPANION_REVIVE_HP }: { hp?: number } = {},
): CompanionVital | false {
  const current = state instanceof Map ? state.get(memberId) : undefined;
  if (!current || !current.downed || !Number.isFinite(hp) || hp <= 0) return false;
  const next = { ...current, hp: Math.min(current.maxHp, hp), downed: false };
  state.set(memberId, next);
  return { ...next };
}

export function companionVitalSnapshot(
  state: Map<string, CompanionVital>,
): Record<string, CompanionVital> {
  return Object.fromEntries([...state.entries()].map(([id, value]) => [id, { ...value }]));
}

// --- Progression (donor party-companion-progression.js) -------------------
export const COMPANION_LEVEL_CAP = 10;
export const COMPANION_STARTING_LEVEL = 1;
export const COMPANION_XP_PER_LEVEL = 100;

export interface CompanionProgression { memberId: string; level: number; xp: number }

export function companionXpToNextLevel(level: number): number {
  if (!Number.isInteger(level) || level < 1 || level >= COMPANION_LEVEL_CAP) return 0;
  return COMPANION_XP_PER_LEVEL * level;
}

export function sanitizeCompanionProgression(
  raw: unknown,
): Record<string, CompanionProgression> {
  const result: Record<string, CompanionProgression> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const id of STORY_COMPANION_IDS) {
    const entry = (raw as Record<string, unknown>)[id] as
      { level?: unknown; xp?: unknown } | undefined;
    if (!entry || typeof entry !== 'object') continue;
    const levelValue = Number(entry.level);
    const xpValue = Number(entry.xp);
    if (!Number.isFinite(levelValue) || !Number.isFinite(xpValue)) continue;
    const level = Math.max(1, Math.min(COMPANION_LEVEL_CAP, Math.floor(levelValue)));
    const xp = level >= COMPANION_LEVEL_CAP
      ? 0 : Math.max(0, Math.min(companionXpToNextLevel(level) - 1, Math.floor(xpValue)));
    result[id] = { memberId: id, level, xp };
  }
  return result;
}

export function awardCompanionXp(
  state: Record<string, CompanionProgression>, memberId: string, amount: number,
): { awarded: number; levelsGained: number; progression: CompanionProgression | null } {
  if (!(STORY_COMPANION_IDS as readonly string[]).includes(memberId)
    || !Number.isFinite(amount) || amount <= 0) {
    return { awarded: 0, levelsGained: 0, progression: null };
  }
  const current = sanitizeCompanionProgression(state)[memberId]
    ?? { memberId, level: COMPANION_STARTING_LEVEL, xp: 0 };
  if (current.level >= COMPANION_LEVEL_CAP) {
    return { awarded: 0, levelsGained: 0, progression: { ...current } };
  }
  const awarded = Math.min(1000, Math.floor(amount));
  let level = current.level;
  let xp = current.xp + awarded;
  let levelsGained = 0;
  while (level < COMPANION_LEVEL_CAP && xp >= companionXpToNextLevel(level)) {
    xp -= companionXpToNextLevel(level);
    level += 1;
    levelsGained += 1;
  }
  if (level >= COMPANION_LEVEL_CAP) xp = 0;
  const progression = { memberId, level, xp };
  state[memberId] = progression;
  return { awarded, levelsGained, progression: { ...progression } };
}

// --- Revive channel (donor party-revive-channel.js) -----------------------
export const COMPANION_REVIVE_CHANNEL_SECONDS = 2.25;
export const COMPANION_REVIVE_RANGE = 2.4;
export const COMPANION_REVIVE_MOVEMENT_TOLERANCE = 0.3;

export interface Point2 { x: number; z: number }
const distance = (a: Point2, b: Point2): number => Math.hypot(a.x - b.x, a.z - b.z);
const validPoint = (p: unknown): p is Point2 =>
  !!p && Number.isFinite((p as Point2).x) && Number.isFinite((p as Point2).z);

export interface ReviveChannel {
  memberId: string; origin: Point2; startingHp: number;
  elapsed: number; duration: number;
}

export function beginCompanionReviveChannel({ memberId, playerPosition, playerHp }: {
  memberId: string; playerPosition: Point2; playerHp: number;
}): ReviveChannel | null {
  if (typeof memberId !== 'string' || !memberId
    || !validPoint(playerPosition) || !Number.isFinite(playerHp)) return null;
  return {
    memberId,
    origin: { x: playerPosition.x, z: playerPosition.z },
    startingHp: playerHp,
    elapsed: 0,
    duration: COMPANION_REVIVE_CHANNEL_SECONDS,
  };
}

export type ReviveChannelResult =
  | { status: 'idle'; channel: null }
  | { status: 'cancelled'; reason: string; channel: null }
  | { status: 'progress' | 'complete'; progress: number; channel: ReviveChannel };

export function advanceCompanionReviveChannel(channel: ReviveChannel | null, {
  deltaSeconds, playerPosition, companionPosition, playerHp,
  companionDowned, threatened = false,
}: {
  deltaSeconds: number; playerPosition: Point2; companionPosition: Point2;
  playerHp: number; companionDowned: boolean; threatened?: boolean;
}): ReviveChannelResult {
  if (!channel) return { status: 'idle', channel: null };
  if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0 || deltaSeconds > 0.1
    || !validPoint(playerPosition) || !validPoint(companionPosition)) {
    return { status: 'cancelled', reason: 'invalid-state', channel: null };
  }
  if (!companionDowned) return { status: 'cancelled', reason: 'companion-recovered', channel: null };
  if (distance(playerPosition, companionPosition) > COMPANION_REVIVE_RANGE) {
    return { status: 'cancelled', reason: 'out-of-range', channel: null };
  }
  if (distance(playerPosition, channel.origin) > COMPANION_REVIVE_MOVEMENT_TOLERANCE) {
    return { status: 'cancelled', reason: 'movement', channel: null };
  }
  if (!Number.isFinite(playerHp) || playerHp < channel.startingHp) {
    return { status: 'cancelled', reason: 'damage', channel: null };
  }
  if (threatened) return { status: 'cancelled', reason: 'under-attack', channel: null };
  const next = { ...channel, elapsed: Math.min(channel.duration, channel.elapsed + deltaSeconds) };
  if (next.elapsed >= next.duration) return { status: 'complete', progress: 1, channel: next };
  return { status: 'progress', progress: next.elapsed / next.duration, channel: next };
}

// --- Module custody (donor party-module-bridge.js) ------------------------
// Campaign custody for transferable party modules; no catalogue,
// compatibility or combat effects are defined here.
export interface PartyModule { id: string; kind: 'gun' | 'element' }
export interface PartyModuleState {
  activeMembers: string[];
  ownership: { memberId: string; modules: PartyModule[] }[];
}

function cleanRoster(memberIds: unknown): string[] {
  if (!Array.isArray(memberIds) || memberIds.length < 1 || memberIds.length > 5
    || memberIds.some((id) => !(STORY_PARTY_MEMBERS as readonly string[]).includes(id as string))
    || new Set(memberIds).size !== memberIds.length || !memberIds.includes('ajaye')) {
    throw new TypeError('party roster must contain Ajaye and up to four unique canon companions');
  }
  return ['ajaye', ...(memberIds as string[]).filter((id) => id !== 'ajaye')];
}

function cleanModule(mod: unknown): PartyModule {
  const m = mod as { id?: unknown; kind?: unknown } | null;
  if (!m || !validId(m.id) || (m.kind !== 'gun' && m.kind !== 'element')) {
    throw new TypeError('invalid party module');
  }
  return { id: m.id, kind: m.kind };
}

export function emptyPartyModuleState(activeMembers: string[] = ['ajaye']): PartyModuleState {
  return {
    activeMembers: cleanRoster(activeMembers),
    ownership: STORY_PARTY_MEMBERS.map((memberId) => ({ memberId, modules: [] })),
  };
}

export function sanitizePartyModuleState(raw: unknown): PartyModuleState {
  const source = Array.isArray((raw as { ownership?: unknown } | null)?.ownership)
    ? (raw as { ownership: unknown[] }).ownership : [];
  let activeMembers: string[];
  try {
    activeMembers = cleanRoster(
      (raw as { activeMembers?: unknown } | null)?.activeMembers ?? ['ajaye']);
  } catch { activeMembers = ['ajaye']; }
  const seen = new Set<string>();
  const ownership = STORY_PARTY_MEMBERS.map((memberId) => {
    const entry = source.find(
      (item) => (item as { memberId?: unknown } | null)?.memberId === memberId) as
      { modules?: unknown } | undefined;
    const modules: PartyModule[] = [];
    for (const item of Array.isArray(entry?.modules) ? entry.modules : []) {
      const m = item as { id?: unknown; kind?: unknown } | null;
      if (!validId(m?.id) || (m?.kind !== 'gun' && m?.kind !== 'element')
        || seen.has(m.id)) continue;
      seen.add(m.id);
      modules.push({ id: m.id, kind: m.kind });
    }
    return { memberId, modules };
  });
  return { activeMembers, ownership };
}

export function setPartyModuleRoster(
  state: unknown, memberIds: string[],
): PartyModuleState {
  const current = sanitizePartyModuleState(state);
  return { ...current, activeMembers: cleanRoster(memberIds) };
}

export function collectPartyModule(state: unknown, mod: PartyModule): PartyModuleState {
  const current = sanitizePartyModuleState(state);
  const item = cleanModule(mod);
  const holder = current.ownership.find(
    (entry) => entry.modules.some((existing) => existing.id === item.id));
  if (holder) {
    const existing = holder.modules.find((entry) => entry.id === item.id)!;
    if (existing.kind !== item.kind) throw new TypeError('module category conflict');
    return current;
  }
  current.ownership.find((entry) => entry.memberId === 'ajaye')!.modules.push(item);
  return current;
}

export function transferPartyModule(
  state: unknown, moduleId: string, fromMemberId: string, toMemberId: string,
): PartyModuleState {
  const current = sanitizePartyModuleState(state);
  if (!validId(moduleId) || fromMemberId === toMemberId) {
    throw new TypeError('invalid party transfer');
  }
  if (!current.activeMembers.includes(fromMemberId)
    || !current.activeMembers.includes(toMemberId)) {
    throw new Error('both members must have joined the active party');
  }
  const from = current.ownership.find((entry) => entry.memberId === fromMemberId)!;
  const to = current.ownership.find((entry) => entry.memberId === toMemberId)!;
  const index = from.modules.findIndex((item) => item.id === moduleId);
  if (index < 0) throw new Error('sender does not own this module');
  const [moved] = from.modules.splice(index, 1);
  to.modules.push(moved);
  return current;
}

export function partyModulesFor(state: unknown, memberId: string): PartyModule[] {
  const current = sanitizePartyModuleState(state);
  return current.ownership.find((entry) => entry.memberId === memberId)
    ?.modules.map((item) => ({ ...item })) ?? [];
}

// --- Melee strike (donor party-companion-combat.js) -----------------------
// Damage remains nonlethal: enemy state owns knockdown/reward resolution.
export function isWithinStrikeArc(
  origin: Point2, facing: number, target: Point2, halfAngle = Math.PI * 0.38,
): boolean {
  if (!validPoint(origin) || !validPoint(target)
    || !Number.isFinite(facing) || !Number.isFinite(halfAngle)) return false;
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  if (Math.hypot(dx, dz) < 1e-8) return true;
  const targetAngle = Math.atan2(dx, dz);
  const difference = Math.atan2(
    Math.sin(targetAngle - facing), Math.cos(targetAngle - facing));
  return Math.abs(difference) <= Math.min(Math.PI, Math.max(0, halfAngle));
}

export type CompanionStrikeResult =
  | { ok: false; reason: string; distance?: number }
  | { ok: true; weapon: string; distance: number; damage: number; cooldown: number; duration: number };

export function resolveCompanionStrike({
  origin, facing, target, weapon = 'staff', cooldownReady = false, damageScale = 0.62,
}: {
  origin: Point2; facing: number; target: Point2;
  weapon?: string; cooldownReady?: boolean; damageScale?: number;
}): CompanionStrikeResult {
  if (!validPoint(origin) || !validPoint(target)
    || ![facing, damageScale].every(Number.isFinite)) {
    return { ok: false, reason: 'invalid-geometry' };
  }
  if (!cooldownReady) return { ok: false, reason: 'cooldown' };
  if (damageScale <= 0 || damageScale > 1) return { ok: false, reason: 'invalid-damage-scale' };
  const profile = weaponById(weapon);
  if (profile.testOnly || !['staff', 'katana', 'bokken', 'nunchucks'].includes(profile.id)) {
    return { ok: false, reason: 'unsupported-weapon' };
  }
  const dist = Math.hypot(target.x - origin.x, target.z - origin.z);
  if (dist > profile.range) return { ok: false, reason: 'out-of-range', distance: dist };
  if (!isWithinStrikeArc(origin, facing, target)) {
    return { ok: false, reason: 'outside-strike-arc', distance: dist };
  }
  return {
    ok: true, weapon: profile.id, distance: dist,
    damage: Math.max(1, Math.round(profile.damage * damageScale)),
    cooldown: profile.cooldown * 1.35,
    duration: Math.max(profile.anim, 0.24),
  };
}

// --- Steering / target policy (donor party-companion-runtime.js) ----------
export const PARTY_FORMATION: readonly Point2[] = Object.freeze([
  Object.freeze({ x: -2.1, z: 2.2 }),
  Object.freeze({ x: 2.1, z: 2.2 }),
  Object.freeze({ x: -3.1, z: 4.3 }),
  Object.freeze({ x: 3.1, z: 4.3 }),
]);

/** Beyond this, autonomous/defend engagement breaks off (focus is exempt). */
export const COMPANION_LEASH_DISTANCE = 26;
/** At/below this HP fraction a companion falls back (focus is exempt). */
export const COMPANION_RETREAT_HP_FRACTION = 0.25;

/** Catch-up is earned by running, never teleporting. */
export function companionCatchUpMultiplier(distanceToLeader: number): number {
  if (!Number.isFinite(distanceToLeader)) return 1;
  if (distanceToLeader > 32) return 2;
  if (distanceToLeader > 22) return 1.7;
  if (distanceToLeader > 14) return 1.35;
  return 1;
}

export type CompanionStance =
  | 'engaging' | 'following' | 'catching-up' | 'regrouping' | 'retreating'
  | 'guarding' | 'defending' | 'holding' | 'evading' | 'downed';

const STANCE_LABELS: Record<CompanionStance, string> = {
  engaging: 'ENGAGING', following: 'FOLLOWING', 'catching-up': 'CATCHING UP',
  regrouping: 'REGROUPING', retreating: 'FALLING BACK', guarding: 'GUARDING',
  defending: 'DEFENDING', holding: 'HOLDING', evading: 'EVADING', downed: 'DOWN',
};

export function companionStanceModel(stance: string): { stance: CompanionStance; label: string } {
  const label = (STANCE_LABELS as Record<string, string>)[stance];
  return label
    ? { stance: stance as CompanionStance, label }
    : { stance: 'holding', label: STANCE_LABELS.holding };
}

export interface CompanionEnemyView {
  id: string;
  alive?: boolean;
  position: Point2;
  windingUp?: boolean;
  hpFraction?: number;
  scanned?: boolean;
}

export interface CompanionTargetChoice {
  id: string; score: number;
  reason: 'leader-threat' | 'finishing' | 'scanned' | 'nearest';
  distanceToCompanion: number; distanceToLeader: number;
}

/**
 * Scored, deterministic target choice. An enemy winding up on Ajaye first,
 * then finishing a weakened enemy, then Cipher-scanned intelligence, then
 * nearest. Claimed targets are penalised so the party spreads out.
 */
export function selectCompanionTarget({
  enemies = [], companionPosition, leaderPosition, order = null,
  claimedTargetIds = [],
}: {
  enemies?: CompanionEnemyView[];
  companionPosition: Point2; leaderPosition: Point2;
  order?: PartyOrder | null; claimedTargetIds?: string[];
}): CompanionTargetChoice | null {
  if (!validPoint(companionPosition) || !validPoint(leaderPosition)) return null;
  if (order === 'focus-target' || order === 'regroup') return null;
  const claimed = new Set(Array.isArray(claimedTargetIds) ? claimedTargetIds : []);
  let best: CompanionTargetChoice | null = null;
  for (const enemy of Array.isArray(enemies) ? enemies : []) {
    if (!enemy?.id || enemy.alive === false || !validPoint(enemy.position)) continue;
    const toCompanion = distance(enemy.position, companionPosition);
    const toLeader = distance(enemy.position, leaderPosition);
    const leaderThreat = enemy.windingUp === true && toLeader <= 6;
    if (order === 'defend' && !(toLeader <= 6 || leaderThreat)) continue;
    if (order === 'follow' && !(toLeader <= 4.5 || toCompanion <= 3)) continue;
    if (!order && !(toCompanion <= 18 || toLeader <= 14)) continue;
    const hpFraction = Number.isFinite(enemy.hpFraction)
      ? clamp(enemy.hpFraction as number, 0, 1) : 1;
    let score = toCompanion + toLeader * 0.35;
    if (leaderThreat) score -= 8;
    if (enemy.scanned === true) score -= 1.5;
    score -= (1 - hpFraction) * 4;
    if (claimed.has(enemy.id) && !leaderThreat) score += 6;
    const reason: CompanionTargetChoice['reason'] = leaderThreat ? 'leader-threat'
      : hpFraction <= 0.35 ? 'finishing'
      : enemy.scanned === true ? 'scanned' : 'nearest';
    if (!best || score < best.score - 1e-9
      || (Math.abs(score - best.score) <= 1e-9 && enemy.id < best.id)) {
      best = {
        id: enemy.id, score, reason,
        distanceToCompanion: toCompanion, distanceToLeader: toLeader,
      };
    }
  }
  return best;
}

export interface CompanionIntent {
  action: CompanionAction;
  order: PartyOrder | null;
  targetId: string | null;
  stance: CompanionStance;
  move: Point2;
  canAttemptAttack: boolean;
  intelligence: CipherIntelligence | null;
  regrouping?: boolean;
  catchingUp?: boolean;
  support?: string | null;
  staleTargetId?: string | null;
}

/**
 * Bounded movement/engagement intent for one companion. No renderer
 * dependency: world code owns collision, navigation, animation, attack
 * validation and damage.
 */
export function companionRuntimeIntent({
  party, memberId, memberIndex = 0, companionPosition, leaderPosition,
  target = null, enemies = [], leaderThreatened = false,
  underImmediateThreat = false, threatPosition = null,
  maxSpeed = 3.2, deltaSeconds = 1 / 60, healthFraction = 1,
}: {
  party: PartyTacticsState; memberId: string; memberIndex?: number;
  companionPosition: Point2; leaderPosition: Point2;
  target?: CompanionEnemyView | null; enemies?: CompanionEnemyView[];
  leaderThreatened?: boolean; underImmediateThreat?: boolean;
  threatPosition?: Point2 | null;
  maxSpeed?: number; deltaSeconds?: number; healthFraction?: number;
}): CompanionIntent {
  if (!party || !party.companionIds?.includes(memberId)) {
    throw new TypeError('member must belong to the story party');
  }
  if (!validPoint(companionPosition) || !validPoint(leaderPosition)) {
    throw new TypeError('companion and leader positions are required');
  }
  if (!Number.isFinite(maxSpeed) || maxSpeed <= 0
    || !Number.isFinite(deltaSeconds) || deltaSeconds < 0 || deltaSeconds > 0.1) {
    throw new TypeError('invalid movement limits');
  }

  const command = partyCommandFor(party, memberId);
  const targetId = target?.id ?? null;
  const distanceToLeader = distance(leaderPosition, companionPosition);
  const distanceToTarget = validPoint(target?.position)
    ? distance(target.position, companionPosition) : Infinity;
  const decision = decideCompanionAction({
    command, distanceToLeader, distanceToTarget, targetId,
    leaderThreatened, underImmediateThreat,
  });
  let action = decision.action;
  const hp = Number.isFinite(healthFraction) ? clamp(healthFraction, 0, 1) : 1;
  // Support overrides autonomous engagement only: explicit focus orders
  // and evasion still win, so the player stays in control.
  let support: string | null = null;
  if (action === 'engage-target' && command?.order !== 'focus-target') {
    if (hp <= COMPANION_RETREAT_HP_FRACTION) support = 'retreating';
    else if (validPoint(target?.position)
      && distance(target.position, leaderPosition) > COMPANION_LEASH_DISTANCE) {
      support = 'leashed';
    }
    if (support) action = 'follow-leader';
  }

  if (action === 'evade-threat') {
    let dx = validPoint(threatPosition) ? companionPosition.x - threatPosition.x : 0;
    let dz = validPoint(threatPosition) ? companionPosition.z - threatPosition.z : 1;
    let length = Math.hypot(dx, dz);
    if (length < 0.001) { dx = 1; dz = 0; length = 1; }
    return {
      action, order: command?.order ?? null, targetId: null, stance: 'evading',
      move: { x: dx / length * maxSpeed, z: dz / length * maxSpeed },
      canAttemptAttack: false, intelligence: null,
    };
  }

  if (action === 'engage-target') {
    const found = enemies.find((enemy) => enemy?.id === decision.targetId
      && enemy.alive !== false);
    if (!found || !validPoint(found.position)) {
      // Stale focus: fall back to the autonomous policy, never freeze.
      const fallback: CompanionAction = distanceToLeader > 4.5
        ? 'follow-leader' : 'hold-position';
      if (fallback === 'hold-position') {
        return {
          action: fallback, order: command?.order ?? null, targetId: null,
          stance: command?.order === 'defend' ? 'defending' : 'holding',
          move: { x: 0, z: 0 }, canAttemptAttack: false, intelligence: null,
          staleTargetId: decision.targetId ?? null,
        };
      }
      action = fallback;
    } else {
      const dist = distance(found.position, companionPosition);
      const stopDistance = 1.7;
      const closingCap = dist > 8 ? maxSpeed * 1.3 : maxSpeed;
      const scale = dist > stopDistance && dist > 0.001
        ? Math.min(closingCap, (dist - stopDistance) / Math.max(deltaSeconds, 0.001)) / dist
        : 0;
      return {
        action, order: command?.order ?? null, targetId: found.id, stance: 'engaging',
        move: {
          x: (found.position.x - companionPosition.x) * scale,
          z: (found.position.z - companionPosition.z) * scale,
        },
        canAttemptAttack: dist <= 2.1,
        intelligence: partyIntelligenceFor(party, found.id),
      };
    }
  }

  if (action === 'guard-leader') {
    const offset = PARTY_FORMATION[memberIndex] ?? PARTY_FORMATION[0];
    let destination = {
      x: leaderPosition.x + offset.x * 0.6,
      z: leaderPosition.z + offset.z * 0.6,
    };
    if (validPoint(threatPosition)) {
      const dx = threatPosition.x - leaderPosition.x;
      const dz = threatPosition.z - leaderPosition.z;
      const length = Math.hypot(dx, dz);
      if (length > 0.001) {
        destination = {
          x: leaderPosition.x + dx / length * 1.6,
          z: leaderPosition.z + dz / length * 1.6,
        };
      }
    }
    const dx = destination.x - companionPosition.x;
    const dz = destination.z - companionPosition.z;
    const dist = Math.hypot(dx, dz);
    const speed = dist > 0.3
      ? Math.min(maxSpeed * 1.15, dist / Math.max(deltaSeconds, 0.001)) : 0;
    return {
      action, order: command?.order ?? null, targetId: null, stance: 'guarding',
      move: dist > 0.001 ? { x: dx / dist * speed, z: dz / dist * speed } : { x: 0, z: 0 },
      canAttemptAttack: false, intelligence: null,
    };
  }

  if (action === 'follow-leader') {
    const regrouping = command?.order === 'regroup';
    const offset = PARTY_FORMATION[memberIndex] ?? PARTY_FORMATION[0];
    const slotScale = regrouping ? 0.45 : 1;
    const destination = {
      x: leaderPosition.x + offset.x * slotScale,
      z: leaderPosition.z + offset.z * slotScale,
    };
    const dx = destination.x - companionPosition.x;
    const dz = destination.z - companionPosition.z;
    const dist = Math.hypot(dx, dz);
    const catchUp = companionCatchUpMultiplier(distanceToLeader);
    const speedCap = (regrouping ? maxSpeed * 1.35 : maxSpeed) * catchUp;
    const arriveRadius = regrouping ? 0.25 : 0.35;
    const speed = dist > arriveRadius
      ? Math.min(speedCap, dist / Math.max(deltaSeconds, 0.001)) : 0;
    const stance: CompanionStance = support === 'retreating' ? 'retreating'
      : regrouping ? 'regrouping'
      : catchUp > 1 ? 'catching-up' : 'following';
    return {
      action, order: command?.order ?? null, targetId: null,
      regrouping, catchingUp: catchUp > 1, support, stance,
      move: dist > 0.001 ? { x: dx / dist * speed, z: dz / dist * speed } : { x: 0, z: 0 },
      canAttemptAttack: false, intelligence: null,
    };
  }

  return {
    action, order: command?.order ?? null, targetId: null,
    stance: command?.order === 'defend' ? 'defending' : 'holding',
    move: { x: 0, z: 0 }, canAttemptAttack: false, intelligence: null,
  };
}

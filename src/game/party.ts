// Party / companion commands — pure model, no Three/React imports.
// Cipher is an ally, never a domain; commands never grant currency or XP.
// Companion help scales with the player's difficulty setting (difficulty.ts);
// payouts never do — party play is co-op flavour, not an economy.
import { difficultyProfile, type DifficultyId } from './difficulty';
export type PartyCommand = 'free' | 'follow' | 'hold' | 'attack' | 'support' | 'regroup';
export interface PartyMember { id: string; name: string; role: string; command: PartyCommand; slot: number }
export interface PartyState { members: PartyMember[]; selectedId: string | null; lastCommand: PartyCommand | null }
export const PARTY_COMMANDS: { id: PartyCommand; label: string; keyHint: string; blurb: string }[] = [
  { id: 'follow', label: 'Follow', keyHint: 'Alt+1', blurb: 'Trail Ajaye in formation, sprinting to catch up' },
  { id: 'hold', label: 'Hold', keyHint: 'Alt+2', blurb: 'Hold position; covering fire on threats in range' },
  { id: 'attack', label: 'Attack', keyHint: 'Alt+3', blurb: 'Engage the hostile threatening Ajaye most' },
  { id: 'support', label: 'Support', keyHint: 'Alt+4', blurb: 'Stay close; medic patches Ajaye, others cover' },
  { id: 'regroup', label: 'Regroup', keyHint: 'Alt+5', blurb: 'Sprint back to Ajaye into a tight formation' },
  { id: 'free', label: 'Free', keyHint: 'Alt+0', blurb: 'Resume normal duties' },
];

export function partyCommandLabel(command: PartyCommand): string {
  return PARTY_COMMANDS.find((c) => c.id === command)?.label ?? command;
}

/** Player-facing role names for the party bar (raw role ids stay internal). */
export const PARTY_ROLE_LABELS: Record<string, string> = {
  scout: 'Scout',
  medic: 'Medic',
  quartermaster: 'Armorer',
  sentry: 'Sentry',
};

export function partyRoleLabel(role: string): string {
  return PARTY_ROLE_LABELS[role] ?? role;
}

export interface CompanionProfile {
  /** How close this companion tries to stay to its target while engaging. */
  preferredRange: number;
  /** Furthest a hostile can be (from the companion) to be engaged. */
  engageRange: number;
  /** Seconds between covering-fire bolts before difficulty scaling. */
  fireCooldownSeconds: number;
  /** Bolt damage before difficulty scaling. */
  boltDamage: number;
}

/**
 * Per-role combat behaviour. The medic hangs back and patches; sentries
 * hit hardest; the scout is quick and light. Unknown roles fall back to
 * a middle-of-the-road profile rather than breaking.
 */
export function companionProfile(role: string): CompanionProfile {
  switch (role) {
    case 'medic':
      return { preferredRange: 9.5, engageRange: 26, fireCooldownSeconds: 2.4, boltDamage: 8 };
    case 'scout':
      return { preferredRange: 8, engageRange: 32, fireCooldownSeconds: 1.8, boltDamage: 12 };
    case 'quartermaster':
      return { preferredRange: 7, engageRange: 28, fireCooldownSeconds: 2.0, boltDamage: 14 };
    case 'sentry':
      return { preferredRange: 8.5, engageRange: 34, fireCooldownSeconds: 1.45, boltDamage: 16 };
    default:
      return { preferredRange: 8, engageRange: 28, fireCooldownSeconds: 2.0, boltDamage: 12 };
  }
}

/** Difficulty-scaled bolt damage for a companion role (integer, min 1). */
export function companionBoltDamage(role: string, difficulty: DifficultyId): number {
  return Math.max(1, Math.round(companionProfile(role).boltDamage * difficultyProfile(difficulty).companionDamageMult));
}

/** Difficulty-scaled seconds between a companion's covering-fire bolts. */
export function companionFireCooldown(role: string, difficulty: DifficultyId): number {
  return Math.round(companionProfile(role).fireCooldownSeconds * difficultyProfile(difficulty).companionFireCooldownMult * 100) / 100;
}

/**
 * Catch-up speed for a companion trailing its formation slot. Companions
 * walk at their own pace nearby, match Ajaye's pace when he moves, and
 * sprint when left behind — but they never teleport, so a vehicle ride
 * still means a long run home. Regroup is the fastest order.
 */
export function companionCatchUpSpeed(
  baseSpeed: number,
  distanceToSlot: number,
  playerSpeed: number,
  command: PartyCommand,
  difficulty: DifficultyId,
): number {
  const safeBase = Number.isFinite(baseSpeed) && baseSpeed > 0 ? baseSpeed : 1.8;
  const dist = Number.isFinite(distanceToSlot) ? Math.max(0, distanceToSlot) : 0;
  const pace = Number.isFinite(playerSpeed) ? Math.max(0, playerSpeed) : 0;
  const urgency = command === 'regroup' ? 1.25 : command === 'support' ? 1.1 : 1;
  let speed: number;
  if (dist <= 2.5) speed = Math.max(safeBase * 1.6, pace * 0.9);
  else if (dist <= 8) speed = Math.max(safeBase * 2.6, pace + 1.2);
  else if (dist <= 20) speed = Math.max(safeBase * 3.6, pace + 2.6);
  else speed = Math.max(safeBase * 4.6, pace + 4);
  return Math.min(16, speed * urgency * difficultyProfile(difficulty).companionCatchUpMult);
}
const VALID = new Set(PARTY_COMMANDS.map((c) => c.id));
export function isPartyCommand(v: unknown): v is PartyCommand { return typeof v === 'string' && VALID.has(v as PartyCommand); }
export function commandForKey(code: string, altKey: boolean): PartyCommand | null {
  if (!altKey) return null;
  const map: Record<string, PartyCommand> = { Digit1: 'follow', Digit2: 'hold', Digit3: 'attack', Digit4: 'support', Digit5: 'regroup', Digit0: 'free' };
  return map[code] ?? null;
}
export function createParty(roster: { id: string; name: string; role: string }[]): PartyState {
  const members = roster.slice(0, 6).map((r, i) => ({ ...r, command: 'free' as PartyCommand, slot: i }));
  return { members, selectedId: members[0]?.id ?? null, lastCommand: null };
}
/** Issue to selected member, or all when scope='all'. Returns new state + ack line. */
export function issueCommand(state: PartyState, command: PartyCommand, scope: 'selected' | 'all' = 'all'): { state: PartyState; ack: string } {
  if (!isPartyCommand(command) || state.members.length === 0) return { state, ack: 'No party to command.' };
  const members = state.members.map((m) => (scope === 'all' || m.id === state.selectedId ? { ...m, command } : m));
  const who = scope === 'all' ? 'Party' : (state.members.find((m) => m.id === state.selectedId)?.name ?? 'Party');
  return { state: { ...state, members, lastCommand: command }, ack: `${who}: ${command}.` };
}
export function cycleSelection(state: PartyState, dir: 1 | -1 = 1): PartyState {
  if (state.members.length === 0) return state;
  const i = Math.max(0, state.members.findIndex((m) => m.id === state.selectedId));
  const next = state.members[(i + dir + state.members.length) % state.members.length];
  return { ...state, selectedId: next.id };
}

/** Select one member by id (party-bar click/tap); unknown ids are a no-op. */
export function selectMember(state: PartyState, id: string): PartyState {
  return state.members.some((m) => m.id === id) ? { ...state, selectedId: id } : state;
}
/**
 * Formation offset (x,z) relative to player facing yaw; slots fan out
 * behind Ajaye. Support pulls in close (medic in patching range),
 * regroup is tight, follow is a relaxed trail. `partySize` centres the
 * fan for smaller parties; it defaults to the full five-NPC roster.
 */
export function formationOffset(
  slot: number,
  yaw: number,
  command: PartyCommand,
  partySize = 5,
): { x: number; z: number } {
  const back = command === 'support' ? 1.8 : command === 'regroup' ? 2.2 : 3.2;
  const spacing = command === 'support' ? 1.25 : command === 'regroup' ? 1.4 : 1.6;
  const centre = (Math.max(1, partySize) - 1) / 2;
  const side = (slot - centre) * spacing;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  return { x: -fx * back + fz * side, z: -fz * back - fx * side };
}
export function summariseParty(state: PartyState): string {
  if (!state.members.length) return 'No party';
  const counts = new Map<PartyCommand, number>();
  for (const m of state.members) counts.set(m.command, (counts.get(m.command) ?? 0) + 1);
  return [...counts.entries()].map(([c, n]) => `${c} ×${n}`).join(' · ');
}
export function serializeParty(state: PartyState): string {
  return JSON.stringify({ v: 2, selectedId: state.selectedId, commands: Object.fromEntries(state.members.map((m) => [m.id, m.command])) });
}
export function deserializeParty(raw: string | null, roster: { id: string; name: string; role: string }[]): PartyState {
  const base = createParty(roster);
  if (!raw) return base;
  try {
    const data = JSON.parse(raw) as { v?: unknown; selectedId?: unknown; commands?: Record<string, unknown> };
    if (data.v !== 2) return base;
    const members = base.members.map((m) => ({ ...m, command: isPartyCommand(data.commands?.[m.id]) ? (data.commands![m.id] as PartyCommand) : m.command }));
    const selectedId = members.some((m) => m.id === data.selectedId) ? (data.selectedId as string) : base.selectedId;
    return { members, selectedId, lastCommand: null };
  } catch { return base; }
}

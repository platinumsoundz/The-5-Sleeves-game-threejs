// NPC branching dialogue, deterministic AI schedules and story chapters
// per Blueprint A region.
//
// This extends the incumbents rather than replacing them:
//   - the five friendly NPCs built in worldBuilder.ts (Scout, Dr. Sera,
//     Armorer Kael, two Sentries) keep their ids, roles and meshes;
//   - questChain.ts still owns the playable sector chain (Chapters
//     I–X) and its one-line quest guidance (questDialogueLine), which
//     aiHandler.getStoryDialogue still uses for ambient comms;
//   - atlasMirror.ts still owns Blueprint A geometry. Chapters here only
//     reference its ids (training-yard, sector-*, settlement-*, tower-*).
//
// What is new: (1) branching dialogue trees per NPC role plus Sensei at
// the Training Yard, (2) a deterministic daily schedule per NPC that
// aiHandler follows for free-duty movement (no Math.random), and
// (3) one story chapter per region — the Training Yard centre and the
// Wind/Water/Earth/Fire/Dark sectors. Wind (I–VI), Water (VII), Earth
// (VIII), Fire (IX) and the Dark region (X) are playable quest chapters
// deriving from liveStations counters; this panel only reads their
// completion. Nothing here moves the player,
// unlocks travel or grants currency/items/XP/stats: every reward is a
// display-only commendation label.
//
// Canon guards: the domains are Wind, Water, Earth and Fire only. Dark
// is a region and a Darkness-spirit identity, never a domain; Cipher is
// a distinct ally, never a domain and never selectable (she is not in
// DOMAIN_LIST and has no dialogue tree as a "domain" — her terminal
// keeps its existing comms). Ajaye's blue Sleeve is on his LEFT
// forearm. Sensei's bouts are first-to-3 clean touches and nonlethal.
// Rebind stabilises the world; it does not fix it. Setting ~2036.
//
// Persistence: one optional localStorage slot (seen dialogue nodes,
// choices taken, chapters read, commendations shown). It travels in
// save export/import (saveTransfer.ts); bundles exported before this
// slot existed simply omit it and still import unchanged, and a forged
// slot sanitises down to known ids only.
import type { NpcRole, WeatherKind } from '../types/game';
import type { AtlasDomainId, AtlasId } from './atlasMirror';

export const NPC_STORY_STORAGE_KEY = 'sleeves-threejs.npc-story.v1';

/** Dialogue speakers: the four incumbent NPC roles plus Sensei. */
export type DialogueSpeakerId = NpcRole | 'sensei';

export interface NpcProfile {
  /** Matches the worldBuilder NPC id; Sensei has no world mesh yet. */
  id: string;
  name: string;
  role: DialogueSpeakerId;
  homeLabel: string;
}

export const NPC_PROFILES: readonly NpcProfile[] = [
  { id: 'npc-scout', name: 'Settlement Scout', role: 'scout', homeLabel: 'Settlement plaza, east' },
  { id: 'npc-medic', name: 'Dr. Sera (Bio-Medic)', role: 'medic', homeLabel: 'Med-Pod, west plaza' },
  { id: 'npc-armorer', name: 'Armorer Kael', role: 'quartermaster', homeLabel: 'Supply Shop frontage' },
  { id: 'npc-sentry-w', name: 'Sanctuary West Sentry', role: 'sentry', homeLabel: 'West perimeter' },
  { id: 'npc-sentry-e', name: 'Sanctuary East Sentry', role: 'sentry', homeLabel: 'East perimeter' },
  { id: 'npc-sensei', name: 'Sensei', role: 'sensei', homeLabel: 'Training Yard (centre)' },
];

export function npcProfile(id: string): NpcProfile | null {
  return NPC_PROFILES.find((p) => p.id === id) ?? null;
}

// ---------------------------------------------------------------------
// Deterministic schedules
// ---------------------------------------------------------------------

/** One in-game day of schedule time, in real seconds of story play. */
export const NPC_DAY_SECONDS = 300;

export type SchedulePhase = 'dawn' | 'morning' | 'midday' | 'dusk' | 'night';

export interface ScheduleSlot {
  phase: SchedulePhase;
  /** In-game hour range [fromHour, toHour), 0–24. */
  fromHour: number;
  toHour: number;
  activity: string;
  /** Anchor offsets (metres) from the NPC's home position; the NPC
   *  walks between them deterministically within the slot. */
  anchors: readonly { x: number; z: number }[];
  state: 'patrol' | 'idle' | 'shelter';
  speedScale: number;
}

export interface NpcScheduleNow {
  npcId: string;
  phase: SchedulePhase;
  /** In-game clock, e.g. "14:30". */
  clockLabel: string;
  activity: string;
  anchor: { x: number; z: number };
  state: 'patrol' | 'idle' | 'shelter';
  speedScale: number;
}

const slot = (
  phase: SchedulePhase, fromHour: number, toHour: number, activity: string,
  anchors: readonly { x: number; z: number }[], state: ScheduleSlot['state'], speedScale = 1,
): ScheduleSlot => ({ phase, fromHour, toHour, activity, anchors, state, speedScale });

/** Daily timetable per role. Sentry slots stay on the perimeter. */
export const NPC_SCHEDULES: Record<DialogueSpeakerId, readonly ScheduleSlot[]> = {
  scout: [
    slot('night', 0, 5, 'Resting at the scout post', [{ x: 0, z: 0 }], 'idle', 0.5),
    slot('dawn', 5, 8, 'Checking the corridor markers', [{ x: 2.5, z: -2 }, { x: -1, z: -4 }, { x: 3, z: 1 }], 'patrol'),
    slot('morning', 8, 12, 'Briefing new arrivals in the plaza', [{ x: -2, z: 2 }, { x: 1.5, z: 3 }], 'patrol', 0.8),
    slot('midday', 12, 17, 'Watching the pylon approaches', [{ x: 4, z: -3 }, { x: -3.5, z: -1 }, { x: 0, z: 4 }], 'patrol'),
    slot('dusk', 17, 21, 'Logging the day at the Cipher terminal', [{ x: -4, z: 0.5 }, { x: -2, z: 2.5 }], 'patrol', 0.7),
    slot('night', 21, 24, 'Resting at the scout post', [{ x: 0, z: 0 }], 'idle', 0.5),
  ],
  medic: [
    slot('night', 0, 6, 'On call at the Med-Pod', [{ x: 0, z: 0 }], 'idle', 0.5),
    slot('dawn', 6, 9, 'Sanctuary ring contamination checks', [{ x: 3, z: 1 }, { x: 1, z: -3 }], 'patrol', 0.8),
    slot('morning', 9, 13, 'Clinic hours at the Med-Pod', [{ x: -1.5, z: 1.5 }, { x: 1.5, z: 0.5 }], 'patrol', 0.6),
    slot('midday', 13, 17, 'Restocking Trauma Kits and antidotes', [{ x: 4.5, z: 2 }, { x: 2, z: 4 }], 'patrol', 0.8),
    slot('dusk', 17, 21, 'Evening rounds — vitals and hydration', [{ x: 3.5, z: -2 }, { x: -1, z: 3 }], 'patrol', 0.7),
    slot('night', 21, 24, 'On call at the Med-Pod', [{ x: 0, z: 0 }], 'idle', 0.5),
  ],
  quartermaster: [
    slot('night', 0, 6, 'Shop shuttered; sleeping behind the counter', [{ x: 0, z: 0 }], 'idle', 0.5),
    slot('dawn', 6, 9, 'Opening the Supply Shop, counting Shards', [{ x: -2, z: 1 }, { x: 1, z: 2 }], 'patrol', 0.7),
    slot('morning', 9, 13, 'Serving the morning queue', [{ x: -3, z: -1 }, { x: 0.5, z: 2.5 }], 'patrol', 0.6),
    slot('midday', 13, 18, 'Sorting crate salvage and modules', [{ x: 3, z: 3 }, { x: -2.5, z: 3.5 }, { x: 1, z: -2 }], 'patrol', 0.8),
    slot('dusk', 18, 21, 'Calibrating batteries for the night patrol', [{ x: -1.5, z: -2 }, { x: 2, z: 0 }], 'patrol', 0.7),
    slot('night', 21, 24, 'Shop shuttered; sleeping behind the counter', [{ x: 0, z: 0 }], 'idle', 0.5),
  ],
  sentry: [
    slot('night', 0, 5, 'Night watch on the perimeter', [{ x: 0, z: -3 }, { x: 0, z: 3 }], 'patrol', 0.9),
    slot('dawn', 5, 8, 'Dawn perimeter sweep', [{ x: 2, z: -4 }, { x: -2, z: 0 }, { x: 2, z: 4 }], 'patrol'),
    slot('morning', 8, 12, 'Gate duty — checking arrivals', [{ x: 0, z: 2.5 }, { x: 1.5, z: -1 }], 'patrol', 0.8),
    slot('midday', 12, 17, 'Plaza overwatch', [{ x: -2.5, z: -2.5 }, { x: 2.5, z: 2.5 }], 'patrol', 0.9),
    slot('dusk', 17, 21, 'Dusk perimeter sweep', [{ x: 2, z: 4 }, { x: -2, z: 0 }, { x: 2, z: -4 }], 'patrol'),
    slot('night', 21, 24, 'Night watch on the perimeter', [{ x: 0, z: 3 }, { x: 0, z: -3 }], 'patrol', 0.9),
  ],
  sensei: [
    slot('night', 0, 5, 'Meditating at the Training Yard', [{ x: 0, z: 0 }], 'idle', 0.4),
    slot('dawn', 5, 8, 'Dawn forms — slow, exact, nonlethal', [{ x: 1.5, z: 0 }, { x: -1.5, z: 0 }], 'patrol', 0.6),
    slot('morning', 8, 12, 'First-to-3 touch bouts with students', [{ x: 2.5, z: 2.5 }, { x: -2.5, z: -2.5 }], 'patrol', 0.9),
    slot('midday', 12, 17, 'Watching the yard; correcting stances', [{ x: 0, z: 3 }, { x: 3, z: 0 }, { x: 0, z: -3 }], 'patrol', 0.7),
    slot('dusk', 17, 21, 'Evening lesson: holding, not fixing', [{ x: -2, z: 2 }, { x: 2, z: -2 }], 'patrol', 0.6),
    slot('night', 21, 24, 'Meditating at the Training Yard', [{ x: 0, z: 0 }], 'idle', 0.4),
  ],
};

/** Small stable string hash (FNV-1a) — schedule picks never use random. */
function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** In-game hour (0–24) for a story-elapsed second count. Pure. */
export function scheduleHour(elapsedSeconds: number): number {
  const day = NPC_DAY_SECONDS;
  const within = ((elapsedSeconds % day) + day) % day;
  return (within / day) * 24;
}

export function scheduleClockLabel(elapsedSeconds: number): string {
  const hour = scheduleHour(elapsedSeconds);
  const hh = Math.floor(hour);
  const mm = Math.floor((hour - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * What an NPC is doing at a given story-elapsed time. Deterministic:
 * the same (npcId, elapsed) always yields the same activity and anchor,
 * on every device and after save import. Anchors rotate every 20 real
 * seconds within a slot, picked by hashing npc+slot+segment.
 */
export function scheduleAt(npcId: string, elapsedSeconds: number): NpcScheduleNow {
  const profile = npcProfile(npcId);
  const role: DialogueSpeakerId = profile?.role ?? 'scout';
  const hour = scheduleHour(Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0);
  const slots = NPC_SCHEDULES[role];
  const current = slots.find((s) => hour >= s.fromHour && hour < s.toHour) ?? slots[0];
  const segment = Math.floor(Math.max(0, elapsedSeconds) / 20);
  const anchor = current.anchors[hashSeed(`${npcId}:${current.phase}:${current.fromHour}:${segment}`) % current.anchors.length];
  return {
    npcId,
    phase: current.phase,
    clockLabel: scheduleClockLabel(elapsedSeconds),
    activity: current.activity,
    anchor: { ...anchor },
    state: current.state,
    speedScale: current.speedScale,
  };
}

// ---------------------------------------------------------------------
// Branching dialogue
// ---------------------------------------------------------------------

export interface DialogueContext {
  activeQuestId?: string | null;
  towerStabilized?: boolean;
  /** 0–1; medic urgency branches read this. */
  hpRatio?: number;
  disease?: string;
  weather?: WeatherKind;
  wantedLevel?: number;
}

export type DialogueCondition =
  | 'tower-stabilized'
  | 'tower-unstable'
  | 'low-hp'
  | 'diseased'
  | 'ash-storm'
  | 'wanted'
  | 'quest-active';

export interface DialogueChoice {
  id: string;
  label: string;
  /** Next node id, or null to end the conversation. */
  next: string | null;
  /** Choice only offered when the condition holds. */
  when?: DialogueCondition;
  /** Display-only commendation shown when this choice is taken. */
  commendationId?: string;
}

export interface DialogueNode {
  id: string;
  speaker: DialogueSpeakerId;
  text: string;
  choices: readonly DialogueChoice[];
}

export interface Commendation {
  id: string;
  label: string;
}

/** Display-only plaques. Showing one grants nothing, ever. */
export const COMMENDATIONS: readonly Commendation[] = [
  { id: 'corridor-briefed', label: 'Commendation: Corridor Briefed (display only)' },
  { id: 'clinic-checked', label: 'Commendation: Clinic Checked (display only)' },
  { id: 'shop-briefed', label: 'Commendation: Supply Briefed (display only)' },
  { id: 'perimeter-briefed', label: 'Commendation: Perimeter Briefed (display only)' },
  { id: 'sensei-lesson', label: 'Commendation: Sensei’s Lesson — First to 3, Nonlethal (display only)' },
  { id: 'holding-understood', label: 'Commendation: Holding, Not Fixed (display only)' },
];

export function commendationLabel(id: string): string | null {
  return COMMENDATIONS.find((c) => c.id === id)?.label ?? null;
}

const node = (
  id: string, speaker: DialogueSpeakerId, text: string, choices: readonly DialogueChoice[],
): DialogueNode => ({ id, speaker, text, choices });
const choice = (
  id: string, label: string, next: string | null,
  extra: Partial<Pick<DialogueChoice, 'when' | 'commendationId'>> = {},
): DialogueChoice => ({ id, label, next, ...extra });

export const DIALOGUE_NODES: readonly DialogueNode[] = [
  // --- Settlement Scout -------------------------------------------------
  node('scout-root', 'scout',
    'Ajaye. Blue Sleeve on your left forearm, eyes on the corridor — good. What do you need: the route, the domains, or the tower?',
    [
      choice('scout-ask-route', 'The route north', 'scout-route'),
      choice('scout-ask-domains', 'Remind me about the domains', 'scout-domains'),
      choice('scout-ask-tower', 'Tower 01', 'scout-tower'),
      choice('scout-leave', 'Just passing through', null),
    ]),
  node('scout-route', 'scout',
    'Sprint and jump alongside the glowing green Rebind walls — the Sleeve carries your momentum if you keep moving. The corridor runs plaza to tower, and every settlement road on the disc passes through the Training Yard at the centre.',
    [
      choice('scout-route-more', 'And if I fall?', 'scout-route-fall'),
      choice('scout-route-done', 'Got it — corridor first', null, { commendationId: 'corridor-briefed' }),
    ]),
  node('scout-route-fall', 'scout',
    'Then you land, breathe, and run it again. Sixteen and stubborn beats perfect. Watch the wildlife, too — deer scatter when gunfire breaks out or an ash-storm rolls in.',
    [choice('scout-fall-done', 'Fair enough', null, { commendationId: 'corridor-briefed' })]),
  node('scout-domains', 'scout',
    'Wind, Water, Earth, Fire — four domains, four pylons. Cipher is not a fifth domain and she is not selectable; she appears only after the first tower is stabilised. Dark is a Darkness-spirit identity and a region on the disc with its own settlement — also not a domain you can pick.',
    [
      choice('scout-domains-cipher', 'Why does Cipher stay locked?', 'scout-cipher'),
      choice('scout-domains-done', 'Four domains. Understood', null),
    ]),
  node('scout-cipher', 'scout',
    'Her scanner stays locked until the story bond and Sleeve ownership are both earned. Not Valerie, not a copy — Cipher. When it opens, it opens because you earned it, not because a menu said so.',
    [choice('scout-cipher-done', 'Earned, not given. OK', null)]),
  node('scout-tower', 'scout',
    'The Warden owns the tower approach. Bait the heavy attack, punish the recovery, keep a dash in reserve — then stabilise the beacon.',
    [
      choice('scout-tower-fix', 'Stabilise — not fix?', 'scout-holding'),
      choice('scout-tower-holding', 'It is holding. What now?', 'scout-holding', { when: 'tower-stabilized' }),
      choice('scout-tower-done', 'North, then', null),
    ]),
  node('scout-holding', 'scout',
    'Rebind stabilises the world; it does not fix it. Holding is the work, Ajaye — patrols, corridor runs, training for the long hold. That is Chapter VI, and after it, the other sectors.',
    [choice('scout-holding-done', 'Holding, not fixed', null, { commendationId: 'holding-understood' })]),

  // --- Dr. Sera (Bio-Medic) ---------------------------------------------
  node('medic-urgent-disease', 'medic',
    'Stop. That contamination is active — stay inside the green Sanctuary ring or press [N] for an Antidote Vial, then come back and talk to me properly.',
    [
      choice('medic-disease-where', 'Where do I get antidotes?', 'medic-supplies'),
      choice('medic-disease-done', 'Sanctuary ring, antidote, understood', null, { commendationId: 'clinic-checked' }),
    ]),
  node('medic-urgent-hp', 'medic',
    'Heart rate spiked and you are still walking around. Trauma Med-Kit [6], Med-Pack [H], or the Med-Pod west of the plaza — pick one before the Warden picks for you.',
    [
      choice('medic-hp-supplies', 'What should I carry?', 'medic-supplies'),
      choice('medic-hp-done', 'Healing first. Promise', null, { commendationId: 'clinic-checked' }),
    ]),
  node('medic-root', 'medic',
    'Vitals steady, Ajaye. You are sixteen with a Sleeve on your left forearm and a tower to stabilise — my job is keeping the first part true. What is on your mind?',
    [
      choice('medic-ask-supplies', 'What should I carry?', 'medic-supplies'),
      choice('medic-ask-weather', 'The weather out there', 'medic-weather'),
      choice('medic-ask-tower', 'Tower harmonics and my health', 'medic-tower'),
      choice('medic-leave', 'Just checking in', null),
    ]),
  node('medic-supplies', 'medic',
    'Trauma Kits and Stamina Boosts from the Supply Shop [B], an antidote always, and a Bio-Filter before ash-storms. I would rather patch a plan than a casualty.',
    [choice('medic-supplies-done', 'Stocking up before I push north', null, { commendationId: 'clinic-checked' })]),
  node('medic-weather', 'medic',
    'Ash-storm spores trigger Ash-Rot outside the walls; snow brings Storm Chill. When the sky turns, shelter near home — the whole settlement does, and so should you.',
    [
      choice('medic-weather-ash', 'An ash-storm is coming', 'medic-supplies', { when: 'ash-storm' }),
      choice('medic-weather-done', 'Shelter when it turns. OK', null),
    ]),
  node('medic-tower', 'medic',
    'Tower harmonics can spike contamination. Stabilise it — stabilises, not fixes — then come straight back for a check. Patrol in shifts afterwards; rest is medicine too.',
    [choice('medic-tower-done', 'Stabilise, then report back', null)]),

  // --- Armorer Kael (Quartermaster) --------------------------------------
  node('kael-root', 'quartermaster',
    'Ajaye. Shards in, survivability out — that is the shop. Ask me about weapons, modules, or where the good salvage hides.',
    [
      choice('kael-ask-weapons', 'Weapons', 'kael-weapons'),
      choice('kael-ask-modules', 'Skills and modules', 'kael-modules'),
      choice('kael-ask-salvage', 'Salvage and crates', 'kael-salvage'),
      choice('kael-leave', 'Browsing only', null),
    ]),
  node('kael-weapons', 'quartermaster',
    'Swap unlocked firearms with [Tab]; press [I] to discharge your Rechargeable Battery Pack when Sleeve Energy runs dry. Running dry in front of the Warden gets people hurt.',
    [choice('kael-weapons-done', 'Tab to swap, I for battery', null, { commendationId: 'shop-briefed' })]),
  node('kael-modules', 'quartermaster',
    'Wind, Water, Earth, Fire — spend Skill Points in [T] on those four domains. Cipher is none of them; her scanner stays locked until the bond is earned, and no module changes that.',
    [
      choice('kael-modules-points', 'Where do Skill Points come from?', 'kael-salvage'),
      choice('kael-modules-done', 'Four domains, spent in [T]', null),
    ]),
  node('kael-salvage', 'quartermaster',
    'Pylons pay out, threats drop Shards, and outer districts hide Supply Crates. Each pylon aligned is a Skill Point — spend them before you push north, not after.',
    [choice('kael-salvage-done', 'Crates, pylons, then north', null, { commendationId: 'shop-briefed' })]),

  // --- Sanctuary Sentry ---------------------------------------------------
  node('sentry-wanted', 'sentry',
    'Threat Heat is up and hostile scanners are watching. Stay inside Sanctuary until they cool down — we cover the plaza, you stay unshot.',
    [choice('sentry-wanted-done', 'Staying inside until it cools', null, { commendationId: 'perimeter-briefed' })]),
  node('sentry-root', 'sentry',
    'Perimeter report, Ajaye. Ask about the plaza, the tower approach, or what holding the line actually takes.',
    [
      choice('sentry-ask-plaza', 'The plaza', 'sentry-plaza'),
      choice('sentry-ask-tower', 'The tower approach', 'sentry-tower'),
      choice('sentry-ask-holding', 'Holding the line', 'sentry-holding', { when: 'tower-stabilized' }),
      choice('sentry-leave', 'Carry on', null),
    ]),
  node('sentry-plaza', 'sentry',
    'If corrupted creatures wander close, our bolts lay down covering fire. Clear three threats and the north route opens; clear eight in total and our patrols can hold without you.',
    [choice('sentry-plaza-done', 'Three, then eight. Noted', null, { commendationId: 'perimeter-briefed' })]),
  node('sentry-tower', 'sentry',
    'Warden movement confirmed north. We cover the settlement; the tower approach is yours. Once Tower 01 is stabilised our patrols can push the corridor again — holding, not fixed. Understood?',
    [
      choice('sentry-tower-yes', 'Holding, not fixed', 'sentry-holding'),
      choice('sentry-tower-done', 'The approach is mine', null),
    ]),
  node('sentry-holding', 'sentry',
    'Corridor cameras love a wall-run — forty metres and we mark the route patrol-ready. Three skills unlocked and Sensei signs your commendation himself. Display only, but around here that counts.',
    [choice('sentry-holding-done', 'Patrol-ready, then', null, { commendationId: 'holding-understood' })]),

  // --- Sensei (Training Yard) ---------------------------------------------
  node('sensei-root', 'sensei',
    'Ajaye. Left forearm up — blue Sleeve where I can see it, right arm quiet. In my yard we spar first-to-3 clean touches, and every bout is nonlethal: we stop at the yield, always. What are you here to learn?',
    [
      choice('sensei-ask-rules', 'The rules of the bout', 'sensei-rules'),
      choice('sensei-ask-domains', 'The four domains', 'sensei-domains'),
      choice('sensei-ask-holding', 'Holding, not fixing', 'sensei-holding'),
      choice('sensei-leave', 'Just watching today', null),
    ]),
  node('sensei-rules', 'sensei',
    'First to 3 clean touches. No finishing blows, no Sleeve discharge at a yielding partner, no exceptions for pride. You learn control here so the tower never has to teach it to you.',
    [
      choice('sensei-rules-why', 'Why nonlethal?', 'sensei-why'),
      choice('sensei-rules-done', 'First to 3. Stop at the yield', null, { commendationId: 'sensei-lesson' }),
    ]),
  node('sensei-why', 'sensei',
    'Because Rebind stabilises the world; it does not fix it — and neither do you. A fighter who can only break things cannot hold a settlement. Control first, power second.',
    [choice('sensei-why-done', 'Control first', null, { commendationId: 'sensei-lesson' })]),
  node('sensei-domains', 'sensei',
    'Wind, Water, Earth, Fire. Four domains, four roads from this yard. Cipher is an ally, not a domain; Dark is a spirit and a region, not a domain. Anyone who offers you a fifth is selling something.',
    [choice('sensei-domains-done', 'Four. No fifth', null)]),
  node('sensei-holding', 'sensei',
    'Holding is a stance you keep after the exciting part ends: patrols walked, corridor run, skills trained. When Tower 01 holds, your training is what holds next.',
    [choice('sensei-holding-done', 'Then I train for the long hold', null, { commendationId: 'holding-understood' })]),
];

const NODE_BY_ID = new Map(DIALOGUE_NODES.map((n) => [n.id, n]));

export function dialogueNode(id: string | null | undefined): DialogueNode | null {
  return id ? NODE_BY_ID.get(id) ?? null : null;
}

function conditionHolds(when: DialogueCondition | undefined, ctx: DialogueContext): boolean {
  switch (when) {
    case undefined: return true;
    case 'tower-stabilized': return ctx.towerStabilized === true;
    case 'tower-unstable': return ctx.towerStabilized !== true;
    case 'low-hp': return (ctx.hpRatio ?? 1) < 0.65;
    case 'diseased': return !!ctx.disease && ctx.disease !== 'none';
    case 'ash-storm': return ctx.weather === 'ash-storm';
    case 'wanted': return (ctx.wantedLevel ?? 0) >= 3;
    case 'quest-active': return !!ctx.activeQuestId;
    default: return false;
  }
}

/** Choices actually offered at a node under the current context. */
export function availableChoices(n: DialogueNode, ctx: DialogueContext): DialogueChoice[] {
  return n.choices.filter((c) => conditionHolds(c.when, ctx));
}

/** Entry node for a speaker: urgency branches win, like the ambient lines. */
export function dialogueStartNode(speaker: DialogueSpeakerId, ctx: DialogueContext): DialogueNode {
  let id: string;
  switch (speaker) {
    case 'medic':
      id = conditionHolds('diseased', ctx) ? 'medic-urgent-disease'
        : conditionHolds('low-hp', ctx) ? 'medic-urgent-hp' : 'medic-root';
      break;
    case 'sentry':
      id = conditionHolds('wanted', ctx) ? 'sentry-wanted' : 'sentry-root';
      break;
    case 'quartermaster': id = 'kael-root'; break;
    case 'sensei': id = 'sensei-root'; break;
    default: id = 'scout-root';
  }
  // Every id above is defined in DIALOGUE_NODES; the fallback only
  // satisfies the type checker if the table is ever edited badly.
  return NODE_BY_ID.get(id) ?? DIALOGUE_NODES[0];
}

/** Graph sanity: dangling next ids, duplicate ids, unreachable nodes. */
export function dialogueGraphIssues(): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();
  for (const n of DIALOGUE_NODES) {
    if (seen.has(n.id)) issues.push(`duplicate node ${n.id}`);
    seen.add(n.id);
    for (const c of n.choices) {
      if (c.next !== null && !NODE_BY_ID.has(c.next)) issues.push(`${n.id} -> missing ${c.next}`);
      if (c.commendationId && !commendationLabel(c.commendationId)) {
        issues.push(`${n.id} choice ${c.id} -> unknown commendation ${c.commendationId}`);
      }
    }
  }
  const reachable = new Set<string>();
  const queue = (['scout', 'medic', 'quartermaster', 'sentry', 'sensei'] as DialogueSpeakerId[])
    .flatMap((s) => [
      dialogueStartNode(s, {}).id,
      dialogueStartNode(s, { disease: 'ash-rot', hpRatio: 0.2, wantedLevel: 5 }).id,
      dialogueStartNode(s, { hpRatio: 0.2 }).id,
    ]);
  while (queue.length) {
    const id = queue.pop() as string;
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const c of NODE_BY_ID.get(id)?.choices ?? []) if (c.next) queue.push(c.next);
  }
  for (const n of DIALOGUE_NODES) if (!reachable.has(n.id)) issues.push(`unreachable node ${n.id}`);
  return issues;
}

// ---------------------------------------------------------------------
// Story chapters per region (Blueprint A)
// ---------------------------------------------------------------------

export interface RegionChapter {
  id: string;
  /** Blueprint A region id, or the Training Yard centre. */
  regionId: AtlasId;
  settlementId: AtlasId;
  towerId: AtlasId | null;
  /** Elemental domain of the sector; null for centre and Dark. */
  domain: AtlasDomainId | null;
  title: string;
  summary: string;
  beats: readonly string[];
  /** Playable quest ids from questChain.ts; empty for preview chapters. */
  questIds: readonly string[];
  /** Display-only reward label; never a payout. */
  rewardLabel: string;
}

export const REGION_CHAPTERS: readonly RegionChapter[] = [
  {
    id: 'chapter-training-yard',
    regionId: 'training-yard',
    settlementId: 'training-yard',
    towerId: null,
    domain: null,
    title: 'Prologue · The Training Yard',
    summary: 'The centre of the disc, where every road begins. Sensei teaches control before power: first-to-3 clean touches, nonlethal, stop at the yield.',
    beats: [
      'Ajaye, 16, blue Sleeve on his LEFT forearm, learns the yard rules.',
      'Sensei: first-to-3, nonlethal — control first, power second.',
      'Four roads leave the centre: Wind, Water, Earth, Fire — and the Dark road, which is a region, not a domain.',
    ],
    questIds: [],
    rewardLabel: 'Commendation: Sensei’s Lesson (display only)',
  },
  {
    id: 'chapter-wind',
    regionId: 'sector-wind',
    settlementId: 'settlement-wind',
    towerId: 'tower-wind',
    domain: 'wind',
    title: 'Book One · The Wind Sector',
    summary: 'The playable chapter: learn the corridor, align the four domain pylons, hold the settlement, face the Warden and stabilise Tower 01 — then learn what holding means.',
    beats: [
      'I–II: wall-run the green corridor; align Wind, Water, Earth and Fire pylons (Cipher is not a fifth domain).',
      'III–V: clear corrupted threats, defeat the Tower Warden, stabilise Rebind Tower 01.',
      'VI: patrol the holding line, run the corridor, train for the long hold. Rebind stabilises; it does not fix.',
    ],
    questIds: ['wall-run', 'pylons', 'enemies', 'boss', 'tower', 'holding-patrol', 'holding-corridor', 'holding-skills'],
    rewardLabel: 'Commendation: Holding the Line (display only)',
  },
  {
    id: 'chapter-water',
    regionId: 'sector-water',
    settlementId: 'settlement-water',
    towerId: 'tower-water',
    domain: 'water',
    title: 'VII · The Tide Road (Water Sector)',
    summary: 'East along the 72° spoke: reach the Water Settlement, solve the Tideworn Grotto, recover station caches and ride the Rebind line home. Playable once Tower 01 is stabilised.',
    beats: [
      'The Water pylon already hums in the settlement; its home sector is another matter.',
      'Cipher reads the harmonics but stays an ally, never a selectable domain.',
      'Stabilise, do not fix: a held tide, not a drained sea.',
    ],
    questIds: ['water-arrive', 'water-grotto', 'water-caches', 'water-return'],
    rewardLabel: 'Commendation: Tide Road Complete (display only)',
  },
  {
    id: 'chapter-earth',
    regionId: 'sector-earth',
    settlementId: 'settlement-earth',
    towerId: 'tower-earth',
    domain: 'earth',
    title: 'VIII · The Basalt Road (Earth Sector)',
    summary: 'South-east along the 144° spoke: reach the Earth Settlement where Oscar, the Earth ally, debuts in-world; solve the Basalt Deep Cave, recover Earth caches and ride the line onward. Playable after the Tide Road.',
    beats: [
      'Oscar debuts at the Earth Settlement — orders in Field Systems, damage nonlethal.',
      'Sensei’s rule travels: first-to-3, nonlethal, even far from the yard.',
      'Stabilise, do not fix: shored walls, not a rebuilt world.',
    ],
    questIds: ['earth-arrive', 'earth-cave', 'earth-caches', 'earth-return'],
    rewardLabel: 'Commendation: Basalt Road Complete (display only)',
  },
  {
    id: 'chapter-fire',
    regionId: 'sector-fire',
    settlementId: 'settlement-fire',
    towerId: 'tower-fire',
    domain: 'fire',
    title: 'IX · The Ember Road (Fire Sector)',
    summary: 'South-west along the 216° spoke: reach the Fire Settlement where Reegan, the Fire ally, debuts in-world; solve the Embervein Dungeon, recover Fire caches and ride the line onward. Playable after the Basalt Road.',
    beats: [
      'Reegan debuts at the Fire Settlement — trust earned on the road, damage nonlethal.',
      'Ajaye’s blue Sleeve stays on his left forearm in every sector.',
      'Stabilise, do not fix: a banked fire, not a burned-out one.',
    ],
    questIds: ['fire-arrive', 'fire-dungeon', 'fire-caches', 'fire-return'],
    rewardLabel: 'Commendation: Ember Road Complete (display only)',
  },
  {
    id: 'chapter-dark',
    regionId: 'sector-dark',
    settlementId: 'settlement-dark',
    towerId: 'tower-dark',
    domain: null,
    title: 'X · The Mist Road (Dark Region)',
    summary: 'North-west along the 288° spoke: reach the Dark Settlement, solve the Mistbound Hollow, recover Dark-region caches and ride the line home. Dark is a Darkness-spirit identity and a region — never a domain, never selectable. Lex guides by comms/panel only. Playable after the Ember Road.',
    beats: [
      'Dark has a region, settlement, road and tower — and domain: null on every one.',
      'Lex is panel/voice only here; Cipher stays non-playable, present only after the first tower.',
      'Stabilise, do not fix: some shadows are held, not banished.',
    ],
    questIds: ['dark-arrive', 'dark-hollow', 'dark-caches', 'dark-return'],
    rewardLabel: 'Commendation: Mist Road Complete (display only)',
  },
];

export interface ChapterProgress {
  completedQuestIds: readonly string[];
  towerStabilized: boolean;
}

export type ChapterStatus = 'complete' | 'active' | 'preview' | 'locked-preview';

/**
 * Derived chapter status — no new save fields. Playable sector
 * chapters track questChain completion; roads beyond Wind read as
 * locked until Tower 01 is stabilised.
 */
export function chapterStatus(chapter: RegionChapter, progress: ChapterProgress): ChapterStatus {
  if (chapter.questIds.length > 0) {
    const done = chapter.questIds.filter((id) => progress.completedQuestIds.includes(id)).length;
    if (done >= chapter.questIds.length) return 'complete';
    // Sector roads beyond Wind open after Tower 01; before that they
    // read as locked (banked progress still counts later).
    if (chapter.id !== 'chapter-wind' && !progress.towerStabilized) {
      return 'locked-preview';
    }
    return 'active';
  }
  if (chapter.id === 'chapter-training-yard') return 'active';
  return progress.towerStabilized ? 'preview' : 'locked-preview';
}

export function chapterStatusLabel(status: ChapterStatus): string {
  switch (status) {
    case 'complete': return 'Complete';
    case 'active': return 'Active';
    case 'preview': return 'Preview';
    case 'locked-preview': return 'Locked — stabilise Tower 01 first';
  }
}

// ---------------------------------------------------------------------
// Persisted dialogue/story state (display-only)
// ---------------------------------------------------------------------

export interface NpcStoryState {
  version: 1;
  seenNodeIds: string[];
  choiceIds: string[];
  readChapterIds: string[];
  commendationIds: string[];
}

export const EMPTY_NPC_STORY: NpcStoryState = {
  version: 1, seenNodeIds: [], choiceIds: [], readChapterIds: [], commendationIds: [],
};

const KNOWN_NODE_IDS = new Set(DIALOGUE_NODES.map((n) => n.id));
const KNOWN_CHOICE_IDS = new Set(DIALOGUE_NODES.flatMap((n) => n.choices.map((c) => c.id)));
const KNOWN_CHAPTER_IDS = new Set(REGION_CHAPTERS.map((c) => c.id));
const KNOWN_COMMENDATION_IDS = new Set(COMMENDATIONS.map((c) => c.id));

function cleanIds(value: unknown, known: ReadonlySet<string>): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry === 'string' && known.has(entry) && !out.includes(entry)) out.push(entry);
  }
  return out.slice(0, known.size);
}

/** Forged/corrupt slots sanitise to known ids only; nothing is granted. */
export function sanitizeNpcStory(raw: unknown): NpcStoryState {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Partial<NpcStoryState>;
  return {
    version: 1,
    seenNodeIds: cleanIds(r.seenNodeIds, KNOWN_NODE_IDS),
    choiceIds: cleanIds(r.choiceIds, KNOWN_CHOICE_IDS),
    readChapterIds: cleanIds(r.readChapterIds, KNOWN_CHAPTER_IDS),
    commendationIds: cleanIds(r.commendationIds, KNOWN_COMMENDATION_IDS),
  };
}

export function isNpcStorySave(value: unknown): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Array.isArray((value as Partial<NpcStoryState>).seenNodeIds)
    && Array.isArray((value as Partial<NpcStoryState>).choiceIds);
}

function withId(list: readonly string[], id: string): string[] {
  return list.includes(id) ? [...list] : [...list, id];
}

/** Record arriving at a node (pure; returns a new state). */
export function recordNodeSeen(state: NpcStoryState, nodeId: string): NpcStoryState {
  if (!KNOWN_NODE_IDS.has(nodeId) || state.seenNodeIds.includes(nodeId)) return state;
  return { ...state, seenNodeIds: withId(state.seenNodeIds, nodeId) };
}

/** Record taking a choice, including its display-only commendation. */
export function recordChoice(state: NpcStoryState, choiceId: string): NpcStoryState {
  if (!KNOWN_CHOICE_IDS.has(choiceId)) return state;
  const taken = DIALOGUE_NODES.flatMap((n) => n.choices).find((c) => c.id === choiceId);
  let next: NpcStoryState = { ...state, choiceIds: withId(state.choiceIds, choiceId) };
  if (taken?.next) next = recordNodeSeen(next, taken.next);
  if (taken?.commendationId && KNOWN_COMMENDATION_IDS.has(taken.commendationId)) {
    next = { ...next, commendationIds: withId(next.commendationIds, taken.commendationId) };
  }
  return next;
}

export function recordChapterRead(state: NpcStoryState, chapterId: string): NpcStoryState {
  if (!KNOWN_CHAPTER_IDS.has(chapterId) || state.readChapterIds.includes(chapterId)) return state;
  return { ...state, readChapterIds: withId(state.readChapterIds, chapterId) };
}

export function npcStorySummary(state: NpcStoryState): string {
  return `${state.seenNodeIds.length}/${DIALOGUE_NODES.length} dialogue beats · `
    + `${state.readChapterIds.length}/${REGION_CHAPTERS.length} chapters read · `
    + `${state.commendationIds.length} commendations (display only)`;
}

export interface NpcStoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadNpcStory(storage: Pick<Storage, 'getItem'> = localStorage): NpcStoryState {
  try {
    const raw = storage.getItem(NPC_STORY_STORAGE_KEY);
    return raw ? sanitizeNpcStory(JSON.parse(raw)) : { ...EMPTY_NPC_STORY };
  } catch {
    return { ...EMPTY_NPC_STORY };
  }
}

export function saveNpcStory(
  state: NpcStoryState,
  storage: NpcStoryStorage = localStorage,
): boolean {
  try {
    const text = JSON.stringify(sanitizeNpcStory(state));
    storage.setItem(NPC_STORY_STORAGE_KEY, text);
    return storage.getItem(NPC_STORY_STORAGE_KEY) === text;
  } catch {
    return false; // quota/private mode/silent write
  }
}

export function npcStoryStatesEqual(a: NpcStoryState, b: NpcStoryState): boolean {
  return JSON.stringify(sanitizeNpcStory(a)) === JSON.stringify(sanitizeNpcStory(b));
}

/** Union of two progress states (all four id sets are monotonic), so a
 *  stale tab's new beats merge onto another tab's instead of erasing. */
export function mergeNpcStoryStates(a: NpcStoryState, b: NpcStoryState): NpcStoryState {
  const left = sanitizeNpcStory(a);
  const right = sanitizeNpcStory(b);
  const union = (x: string[], y: string[]) => [...new Set([...x, ...y])];
  return sanitizeNpcStory({
    version: 1,
    seenNodeIds: union(left.seenNodeIds, right.seenNodeIds),
    choiceIds: union(left.choiceIds, right.choiceIds),
    readChapterIds: union(left.readChapterIds, right.readChapterIds),
    commendationIds: union(left.commendationIds, right.commendationIds),
  });
}

export type NpcStoryCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One change as a transaction: a stale tab refuses and hands back the
 *  stored slot instead of erasing another tab's progress; a failed or
 *  silent write hands back `base`, so nothing is announced as banked
 *  when a reload would lose it. Host adopts `state` in every outcome
 *  (and may replay its one real event onto a stale slot once). */
export function commitNpcStoryChange({ base, next, storage }: {
  base: NpcStoryState;
  next: NpcStoryState;
  storage?: NpcStoryStorage;
}): { status: NpcStoryCommitStatus; state: NpcStoryState } {
  const stored = loadNpcStory(storage);
  if (!npcStoryStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveNpcStory(next, storage)) {
    return { status: 'write-failed', state: sanitizeNpcStory(base) };
  }
  return { status: 'saved', state: sanitizeNpcStory(next) };
}


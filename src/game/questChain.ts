import type { MissionObjective, NpcRole } from '../types/game';
import { resolveAtlasId } from './atlasMirror';

/**
 * Book One quest chain, Chapters I–VI.
 *
 * The chain is guidance, not a hard lock: objectives completed out of order
 * still count, and the first incomplete objective is simply the one the HUD
 * and NPC dialogue point the player towards next.
 *
 * Chapter VI ("What Holding Means") is the post-tower chapter. It is derived
 * entirely from counters that already exist in the story save
 * (defeatedCount, wallRunDistance, unlockedSkills, towerStabilized), so it
 * needs no new save fields: old saves, exports and imports load unchanged,
 * and progress banked before the tower was stabilised is credited once
 * Chapter V completes. Its rewards are display-only commendations — this
 * module never grants Shards, items, XP or stats.
 *
 * Each quest also carries an optional atlasId locating it on the locked
 * Blueprint A disc atlas (game/atlasMirror.ts: Training Yard centre,
 * Wind road/tower spoke for this sector) for display/planning only; it
 * unlocks no travel and old bundles without it import unchanged.
 *
 * Canon guards for the new chapter copy: Ajaye is 16 with the green Sleeve
 * on his left forearm only; the domains are Wind, Water, Earth and Fire;
 * Cipher is not a domain and her scanner stays locked until the story bond
 * and Sleeve ownership are both earned; Dark is a Darkness-spirit identity
 * adjacent to Cipher (copy only — not a domain, not selectable, no faction
 * or save change); Rebind stabilises the world, it does not fix it; the
 * setting is ~2036.
 */
export interface QuestProgressInput {
  wallRunDistance: number;
  pylonsActivated: readonly unknown[];
  defeatedCount: number;
  bossDefeated: boolean;
  towerStabilized: boolean;
  /** Optional so pre-Chapter-VI callers/saves need no new fields. */
  unlockedSkills?: readonly unknown[];
  skillPoints?: number;
}

export interface QuestSummary {
  completed: number;
  total: number;
  percent: number;
  active: MissionObjective | null;
  headline: string;
}

const clampCount = (value: number, target: number): number =>
  Math.max(0, Math.min(target, Math.floor(Number.isFinite(value) ? value : 0)));

export function buildQuestChain(progress: QuestProgressInput): MissionObjective[] {
  const wallRun = clampCount(progress.wallRunDistance, 8);
  const pylons = clampCount(progress.pylonsActivated.length, 4);
  const defeated = clampCount(progress.defeatedCount, 3);
  // Chapter VI re-reads the same saved counters at higher thresholds.
  const patrolDefeated = clampCount(progress.defeatedCount, 8);
  const corridorRun = clampCount(progress.wallRunDistance, 40);
  const skillsUnlocked = clampCount(progress.unlockedSkills?.length ?? 0, 3);
  const skillPoints = clampCount(progress.skillPoints ?? 0, 99);
  // Chapter VI only completes once Tower 01 is stabilised, so its quests
  // cannot finish before Chapter V however much progress was banked early.
  const holding = progress.towerStabilized;

  const objectives: Omit<MissionObjective, 'status'>[] = [
    {
      id: 'wall-run',
      atlasId: 'road-wind',
      chapter: 'I · Learn the Corridor',
      title: 'Wall-Run the Corridor',
      description: 'Sprint and jump alongside the glowing green Rebind walls.',
      hint:
        wallRun >= 8
          ? 'Movement route learned. The settlement pylons are next.'
          : `Hold Sprint, jump toward a green wall, and keep moving — ${8 - wallRun}m to go.`,
      current: wallRun,
      target: 8,
      completed: wallRun >= 8,
    },
    {
      id: 'pylons',
      atlasId: 'training-yard',
      chapter: 'II · Four Domains',
      title: 'Align Elemental Pylons',
      description: 'Activate the Wind, Water, Earth and Fire pylons around the settlement.',
      hint:
        pylons >= 4
          ? 'All four domains are aligned. Cipher is not a fifth domain.'
          : `${4 - pylons} pylon${4 - pylons === 1 ? '' : 's'} remaining — follow the coloured markers and press [E].`,
      current: pylons,
      target: 4,
      completed: pylons >= 4,
    },
    {
      id: 'enemies',
      atlasId: 'training-yard',
      chapter: 'III · Hold the Settlement',
      title: 'Clear Corrupted Threats',
      description: 'Defeat corrupted threats and gather Shards for the Supply Shop [B].',
      hint:
        defeated >= 3
          ? 'The approach is clear enough to face the Warden.'
          : `${3 - defeated} more threat${3 - defeated === 1 ? '' : 's'} to clear before the tower push.`,
      current: defeated,
      target: 3,
      completed: defeated >= 3,
    },
    {
      id: 'boss',
      atlasId: 'tower-wind',
      chapter: 'IV · Tower Warden',
      title: 'Defeat the Tower Warden',
      description: 'Eliminate the Corrupted Warden guarding North Tower 01.',
      hint: progress.bossDefeated
        ? 'The Warden is down. Reach the beacon while the route is open.'
        : 'Stock up first, watch its telegraphs, and keep a dash in reserve.',
      current: progress.bossDefeated ? 1 : 0,
      target: 1,
      completed: progress.bossDefeated,
    },
    {
      id: 'tower',
      atlasId: 'tower-wind',
      chapter: 'V · Stabilise, Do Not Fix',
      title: 'Stabilise Rebind Tower 01',
      description: 'Reach the north tower beacon and press [E] to stabilise it.',
      hint: progress.towerStabilized
        ? 'Tower 01 is holding. Rebind stabilises the world; it does not fix it.'
        : 'The beacon is north of the settlement. Press [E] when the prompt appears.',
      current: progress.towerStabilized ? 1 : 0,
      target: 1,
      completed: progress.towerStabilized,
    },
    {
      id: 'holding-patrol',
      atlasId: 'road-wind',
      chapter: 'VI · What Holding Means',
      title: 'Patrol the Holding Line',
      description:
        '2036, with Tower 01 holding: corrupted threats are testing the stabilised sector. Clear 8 in total so the settlement patrols can hold their ground.',
      hint: !holding
        ? 'Chapter VI opens once Tower 01 is stabilised. Threats already cleared still count.'
        : patrolDefeated >= 8
          ? 'The holding line is quiet — for now. The green corridor is next.'
          : `${8 - patrolDefeated} more corrupted threat${8 - patrolDefeated === 1 ? '' : 's'} to clear. They respawn around the outer districts.`,
      current: patrolDefeated,
      target: 8,
      completed: holding && patrolDefeated >= 8,
      rewardLabel: 'Commendation: Holding Line Patrol (display only)',
    },
    {
      id: 'holding-corridor',
      atlasId: 'road-wind',
      chapter: 'VI · What Holding Means',
      title: 'Run the Green Corridor',
      description:
        'Prove the corridor route still holds: wall-run 40m in total, green Sleeve on your left forearm carrying the momentum.',
      hint: !holding
        ? 'Chapter VI opens once Tower 01 is stabilised. Distance already run still counts.'
        : corridorRun >= 40
          ? 'Route proven. One last choice: how Ajaye trains for the long hold.'
          : `${40 - corridorRun}m of wall-running to go — sprint and jump alongside the glowing green Rebind walls.`,
      current: corridorRun,
      target: 40,
      completed: holding && corridorRun >= 40,
      rewardLabel: 'Commendation: Corridor Runner (display only)',
    },
    {
      id: 'holding-skills',
      atlasId: 'training-yard',
      chapter: 'VI · What Holding Means',
      title: 'Train for the Long Hold',
      description:
        'Unlock 3 skills in Skills & Modules [T]. Wind, Water, Earth and Fire are the four domains — Cipher and Dark are not selectable domains, and the Cipher scanner stays locked until the story bond is earned.',
      hint: !holding
        ? 'Chapter VI opens once Tower 01 is stabilised. Skills already unlocked still count.'
        : skillsUnlocked >= 3
          ? 'Trained for the long hold. Rebind stabilises the world; it does not fix it.'
          : skillPoints > 0
            ? `${3 - skillsUnlocked} more skill${3 - skillsUnlocked === 1 ? '' : 's'} to unlock — you have ${skillPoints} Skill Point${skillPoints === 1 ? '' : 's'} to spend in [T].`
            : `${3 - skillsUnlocked} more skill${3 - skillsUnlocked === 1 ? '' : 's'} to unlock — earn Skill Points by levelling up, then spend them in [T].`,
      current: skillsUnlocked,
      target: 3,
      completed: holding && skillsUnlocked >= 3,
      rewardLabel: 'Commendation: Holding the Line (display only — grants no Shards, items or stats)',
    },
  ];

  const activeIndex = objectives.findIndex((objective) => !objective.completed);
  return objectives.map((objective, index) => ({
    ...objective,
    status: objective.completed ? 'complete' : index === activeIndex ? 'active' : 'upcoming',
  }));
}

export function summariseQuestChain(missions: readonly MissionObjective[]): QuestSummary {
  const completed = missions.filter((mission) => mission.completed).length;
  const total = missions.length;
  const active =
    missions.find((mission) => mission.status === 'active') ??
    missions.find((mission) => !mission.completed) ??
    null;
  return {
    completed,
    total,
    percent: total === 0 ? 100 : Math.round((completed / total) * 100),
    active,
    headline: active ? `${active.chapter ?? 'Book One'} — ${active.title}` : 'Book One chain complete',
  };
}

/**
 * Quest ids whose optional atlasId does not resolve on the shared atlas.
 * Quests without an atlasId (old saves/bundles) are valid; an empty
 * result means every atlas reference is a real atlas entry. Display-only:
 * validation never rewrites quests, unlocks travel or touches saves.
 */
export function invalidQuestAtlasIds(
  missions: readonly Pick<MissionObjective, 'id' | 'atlasId'>[],
): string[] {
  return missions
    .filter((mission) => mission.atlasId !== undefined && resolveAtlasId(mission.atlasId) === null)
    .map((mission) => mission.id);
}

const ROLE_PREFIX: Record<NpcRole, string> = {
  scout: 'Settlement Scout',
  medic: 'Dr. Sera (Bio-Medic)',
  quartermaster: 'Armorer Kael',
  sentry: 'Sanctuary Sentry',
};

const ROLE_QUEST_LINES: Record<NpcRole, Partial<Record<string, string>>> = {
  scout: {
    'wall-run': 'Start with the green corridor walls — sprint, jump, and let the Sleeve carry your momentum.',
    pylons: 'Wind, Water, Earth, Fire. Four pylons, four domains. Cipher is not a fifth — she appears only after the first tower is stabilised.',
    enemies: 'Corrupted threats are probing the settlement again. Clear three and the north route opens up.',
    boss: 'The Warden owns the tower approach. Do not trade blows — bait the heavy attack, then punish it.',
    tower: 'Beacon is north. Stabilise it, Ajaye. Remember what Rebind can and cannot do.',
    'holding-patrol': 'Tower 01 is holding, so the corrupted are testing us instead. Clear eight in total and our patrols can hold the line without you.',
    'holding-corridor': 'Run the green corridor until it is muscle memory — forty metres of wall-running, Sleeve on your left forearm, nothing on the right.',
    'holding-skills': 'Dark has been sighted at the corridor edge — a Darkness-spirit beside Cipher, not a domain you can pick. Train for the long hold instead: three skills in [T].',
  },
  medic: {
    enemies: 'If you are clearing threats, carry a Trauma Kit [6]. I would rather patch a plan than a casualty.',
    boss: 'Before the Warden: full health, antidote ready, and no heroics at low HP.',
    tower: 'Tower harmonics can spike contamination. Stabilise it, then come straight back for a check.',
    'holding-patrol': 'You are sixteen, Ajaye — patrol in shifts and rest between them. Eight threats cleared, then you report back to me.',
    'holding-corridor': 'Wall-running strains the Sleeve arm. Forty metres total, then ice that left forearm and hydrate.',
    'holding-skills': 'Training is medicine too. Unlock three skills in [T] and I will stop worrying quite so loudly.',
  },
  quartermaster: {
    pylons: 'Each pylon pays out. Spend the Shards in the Supply Shop [B] before you push north.',
    enemies: 'Shards from those threats buy real survivability. Check the shop before the Warden.',
    boss: 'For the Warden, keep [Tab] weapon swaps and your battery [I] ready. Running dry gets people hurt.',
    'holding-patrol': 'Patrol salvage keeps the shop stocked. Eight threats cleared and the settlement eats — no pressure.',
    'holding-corridor': 'Corridor route proven means supply runs get faster. Forty metres of wall-running, Ajaye.',
    'holding-skills': 'Wind, Water, Earth, Fire — four domains, and Cipher is none of them. Spend Skill Points in [T]; her scanner stays locked until the bond is earned.',
  },
  sentry: {
    enemies: 'Perimeter sensors agree: clear the corrupted threats and we can hold the plaza.',
    boss: 'Warden movement confirmed north. We will cover the settlement; the tower approach is yours.',
    tower: 'Once Tower 01 is stabilised, our patrols can push the corridor again. Holding, not fixed — understood.',
    'holding-patrol': 'Holding line roster is yours until eight threats are cleared. We cover the plaza; the districts are yours.',
    'holding-corridor': 'Corridor cameras love a wall-run. Forty metres and we will mark the route patrol-ready.',
    'holding-skills': 'Three skills unlocked and Sensei signs your commendation himself. Display only — but around here, that counts.',
  },
};

/** Contextual NPC line for the active quest, or null to use ambient dialogue. */
export function questDialogueLine(role: NpcRole, activeQuestId?: string | null): string | null {
  if (!activeQuestId) {
    return role === 'scout'
      ? 'Settlement Scout: Chapter VI done — Tower 01 is holding and so are we. Dark is still out there, and the scanner stays locked until the bond is earned. Rebind stabilises the world; it does not fix it.'
      : null;
  }
  const line = ROLE_QUEST_LINES[role][activeQuestId];
  return line ? `${ROLE_PREFIX[role]}: ${line}` : null;
}

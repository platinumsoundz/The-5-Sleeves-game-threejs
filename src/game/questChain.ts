import type { MissionObjective, NpcRole } from '../types/game';
import { resolveAtlasId } from './atlasMirror';

/**
 * Sector quest chain, Chapters I–X (Wind I–VI, Water VII, Earth VIII,
 * Fire IX, Dark region X).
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
  /** Chapter VII–X sector counters from liveStations.ts; optional so
   *  older callers/saves read as "not started", never as complete. */
  waterDiscovered?: boolean;
  waterDungeonSolved?: boolean;
  stationCachesClaimed?: number;
  earthDiscovered?: boolean;
  earthDungeonSolved?: boolean;
  earthCachesClaimed?: number;
  fireDiscovered?: boolean;
  fireDungeonSolved?: boolean;
  fireCachesClaimed?: number;
  darkDiscovered?: boolean;
  darkDungeonSolved?: boolean;
  darkCachesClaimed?: number;
  fastTravelCount?: number;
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
  // Sector chapters complete in road order: banked physical progress
  // (discovery/dungeon/caches/travel done early) is credited once the
  // previous chapter completes, exactly like Chapter VI banking.
  const caches = clampCount(progress.stationCachesClaimed ?? 0, 99);
  const travel = clampCount(progress.fastTravelCount ?? 0, 99);
  const waterDone = holding && progress.waterDiscovered === true
    && progress.waterDungeonSolved === true && caches >= 2 && travel >= 1;
  const earthCaches = clampCount(progress.earthCachesClaimed ?? 0, 2);
  const earthDone = waterDone && progress.earthDiscovered === true
    && progress.earthDungeonSolved === true && earthCaches >= 2 && travel >= 2;
  const fireCaches = clampCount(progress.fireCachesClaimed ?? 0, 2);
  const fireDone = earthDone && progress.fireDiscovered === true
    && progress.fireDungeonSolved === true && fireCaches >= 2 && travel >= 3;
  const darkCaches = clampCount(progress.darkCachesClaimed ?? 0, 2);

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
    // Chapters VII–X — the sector roads beyond Wind. Every objective
    // reads a real liveStations counter (physical discovery, solved
    // dungeon crystal order, claimed region caches, executed fast
    // travel); nothing completes from a menu click, chapters complete
    // in road order, and rewards stay display-only commendations.
    // Oscar (Earth ally) debuts in-world at the Earth Settlement and
    // Reegan (Fire ally) at the Fire Settlement (companionActors.ts);
    // Lex stays panel/voice only. Dark (X) is a Darkness-spirit
    // identity/region — domain: null, never selectable, no Dark Sleeve
    // unlock — and Cipher stays non-playable, present only after the
    // first tower. Fares/caches are Shards/items, never credits.
    {
      id: 'water-arrive',
      atlasId: 'settlement-water',
      chapter: 'VII · The Tide Road',
      title: 'Reach the Water Settlement',
      description:
        'Follow the Water spoke road east to the Water Settlement safe zone. Discovery is physical: stepping inside its ring records the settlement for fast travel.',
      hint: !holding
        ? 'Chapter VII opens once Tower 01 is stabilised. The Water road is east of the Training Yard.'
        : progress.waterDiscovered
          ? 'Water Settlement discovered — its safe zone heals slowly and blocks enemy aggro.'
          : 'Head east along the Water road until the settlement safe-zone ring records your arrival.',
      current: progress.waterDiscovered ? 1 : 0,
      target: 1,
      completed: holding && progress.waterDiscovered === true,
      rewardLabel: 'Commendation: Tide Road Walker (display only)',
    },
    {
      id: 'water-grotto',
      atlasId: 'settlement-water',
      chapter: 'VII · The Tide Road',
      title: 'Solve the Tideworn Grotto',
      description:
        'In the Tideworn Grotto off the Water wilds, press the crystals in banner order — blue, green, gold — to unseal the hoard.',
      hint: !holding
        ? 'Chapter VII opens once Tower 01 is stabilised.'
        : progress.waterDungeonSolved
          ? 'Crystal order solved — the grotto hoard seal is open.'
          : 'Find the grotto mouth off the Water road; a wrong crystal resets the sequence.',
      current: progress.waterDungeonSolved ? 1 : 0,
      target: 1,
      completed: holding && progress.waterDungeonSolved === true,
      rewardLabel: 'Commendation: Grotto Keeper (display only)',
    },
    {
      id: 'water-caches',
      atlasId: 'road-water',
      chapter: 'VII · The Tide Road',
      title: 'Recover Station Caches',
      description:
        'Open 2 live station caches — dungeon hoards, side caches or camp spoils. Each opens exactly once; camp spoils stay locked while hostiles hold the ring.',
      hint: !holding
        ? 'Chapter VII opens once Tower 01 is stabilised. Caches already opened still count.'
        : clampCount(progress.stationCachesClaimed ?? 0, 2) >= 2
          ? 'Caches recovered. The stations are live now — keepers trade, safe zones hold.'
          : `${2 - clampCount(progress.stationCachesClaimed ?? 0, 2)} more cache${2 - clampCount(progress.stationCachesClaimed ?? 0, 2) === 1 ? '' : 's'} to open — try the grotto side cache and a raider camp.`,
      current: clampCount(progress.stationCachesClaimed ?? 0, 2),
      target: 2,
      completed: holding && clampCount(progress.stationCachesClaimed ?? 0, 2) >= 2,
      rewardLabel: 'Commendation: Station Runner (display only)',
    },
    {
      id: 'water-return',
      atlasId: 'training-yard',
      chapter: 'VII · The Tide Road',
      title: 'Ride the Rebind Line Home',
      description:
        'Fast-travel once between discovered settlements from the World Map [M]. Travel needs the first tower stabilised, a discovered destination, a settlement origin, no combat, and Shards for the fare — Shards never convert to credits.',
      hint: !holding
        ? 'Fast travel unlocks once Tower 01 is stabilised and a settlement is discovered.'
        : clampCount(progress.fastTravelCount ?? 0, 1) >= 1
          ? 'The Rebind line holds. The Basalt Road south-east is next — Oscar holds the Earth Settlement.'
          : 'Stand in a settlement safe zone, open the map [M], and travel to a discovered settlement.',
      current: clampCount(progress.fastTravelCount ?? 0, 1),
      target: 1,
      completed: holding && clampCount(progress.fastTravelCount ?? 0, 1) >= 1,
      rewardLabel: 'Commendation: Tide Road Complete (display only — grants no Shards, items or stats)',
    },
    // Chapter VIII — Earth sector. Oscar, the Earth ally, debuts
    // in-world when the Earth Settlement ring is physically entered
    // (companionActors.ts); his orders/vitals are the shared party store.
    {
      id: 'earth-arrive',
      atlasId: 'settlement-earth',
      chapter: 'VIII · The Basalt Road',
      title: 'Reach the Earth Settlement',
      description:
        'Follow the Earth spoke road south-east to the Earth Settlement safe zone. Oscar, its Earth ally, falls in beside you there — orders in Field Systems, damage nonlethal.',
      hint: !waterDone
        ? 'Chapter VIII opens once the Tide Road (VII) is complete. Progress walked early still counts.'
        : progress.earthDiscovered
          ? 'Earth Settlement discovered — Oscar is with you. The Basalt Deep Cave is next.'
          : 'Head south-east along the Earth road until the settlement safe-zone ring records your arrival.',
      current: progress.earthDiscovered ? 1 : 0,
      target: 1,
      completed: waterDone && progress.earthDiscovered === true,
      rewardLabel: 'Commendation: Basalt Road Walker (display only)',
    },
    {
      id: 'earth-cave',
      atlasId: 'settlement-earth',
      chapter: 'VIII · The Basalt Road',
      title: 'Solve the Basalt Deep Cave',
      description:
        'In the Basalt Deep Cave off the Earth wilds, press the crystals in banner order — blue, green, gold — to unseal the hoard.',
      hint: !waterDone
        ? 'Chapter VIII opens once the Tide Road (VII) is complete.'
        : progress.earthDungeonSolved
          ? 'Crystal order solved — the cave hoard seal is open.'
          : 'Find the cave mouth off the Earth road; a wrong crystal resets the sequence.',
      current: progress.earthDungeonSolved ? 1 : 0,
      target: 1,
      completed: waterDone && progress.earthDungeonSolved === true,
      rewardLabel: 'Commendation: Basalt Keeper (display only)',
    },
    {
      id: 'earth-caches',
      atlasId: 'road-earth',
      chapter: 'VIII · The Basalt Road',
      title: 'Recover Earth Caches',
      description:
        'Open 2 Earth caches — the Basalt Deep hoard/side cache or the Stone Raider Camp spoils. Each opens exactly once; camp spoils stay locked while hostiles hold the ring.',
      hint: !waterDone
        ? 'Chapter VIII opens once the Tide Road (VII) is complete. Caches already opened still count.'
        : earthCaches >= 2
          ? 'Earth caches recovered. Oscar approves of a stocked settlement.'
          : `${2 - earthCaches} more Earth cache${2 - earthCaches === 1 ? '' : 's'} to open — try the cave side cache and the Stone Raider Camp.`,
      current: earthCaches,
      target: 2,
      completed: waterDone && earthCaches >= 2,
      rewardLabel: 'Commendation: Stone Runner (display only)',
    },
    {
      id: 'earth-return',
      atlasId: 'training-yard',
      chapter: 'VIII · The Basalt Road',
      title: 'Ride the Rebind Line Onward',
      description:
        'Fast-travel again between discovered settlements from the World Map [M] (2 journeys in total). The fare is Shards — Shards never convert to credits or any paid balance.',
      hint: !waterDone
        ? 'Chapter VIII opens once the Tide Road (VII) is complete.'
        : travel >= 2
          ? 'The line holds south-east too. The Ember Road south-west is next — Reegan holds the Fire Settlement.'
          : 'Stand in a settlement safe zone, open the map [M], and ride the line once more.',
      current: clampCount(travel, 2),
      target: 2,
      completed: waterDone && travel >= 2,
      rewardLabel: 'Commendation: Basalt Road Complete (display only — grants no Shards, items or stats)',
    },
    // Chapter IX — Fire sector. Reegan, the Fire ally, debuts in-world
    // at the Fire Settlement; trust is earned on the road, not granted.
    {
      id: 'fire-arrive',
      atlasId: 'settlement-fire',
      chapter: 'IX · The Ember Road',
      title: 'Reach the Fire Settlement',
      description:
        'Follow the Fire spoke road south-west to the Fire Settlement safe zone. Reegan, its Fire ally, falls in beside you there — orders in Field Systems, damage nonlethal.',
      hint: !earthDone
        ? 'Chapter IX opens once the Basalt Road (VIII) is complete. Progress walked early still counts.'
        : progress.fireDiscovered
          ? 'Fire Settlement discovered — Reegan is with you. The Embervein Dungeon is next.'
          : 'Head south-west along the Fire road until the settlement safe-zone ring records your arrival.',
      current: progress.fireDiscovered ? 1 : 0,
      target: 1,
      completed: earthDone && progress.fireDiscovered === true,
      rewardLabel: 'Commendation: Ember Road Walker (display only)',
    },
    {
      id: 'fire-dungeon',
      atlasId: 'settlement-fire',
      chapter: 'IX · The Ember Road',
      title: 'Solve the Embervein Dungeon',
      description:
        'In the Embervein Dungeon off the Fire wilds, press the crystals in banner order — blue, green, gold — to unseal the hoard. Banked fire, not a burned-out one.',
      hint: !earthDone
        ? 'Chapter IX opens once the Basalt Road (VIII) is complete.'
        : progress.fireDungeonSolved
          ? 'Crystal order solved — the dungeon hoard seal is open.'
          : 'Find the dungeon mouth off the Fire road; a wrong crystal resets the sequence.',
      current: progress.fireDungeonSolved ? 1 : 0,
      target: 1,
      completed: earthDone && progress.fireDungeonSolved === true,
      rewardLabel: 'Commendation: Ember Keeper (display only)',
    },
    {
      id: 'fire-caches',
      atlasId: 'road-fire',
      chapter: 'IX · The Ember Road',
      title: 'Recover Fire Caches',
      description:
        'Open 2 Fire caches — the Embervein hoard/side cache or the Ember Raider Camp spoils. Each opens exactly once; camp spoils stay locked while hostiles hold the ring.',
      hint: !earthDone
        ? 'Chapter IX opens once the Basalt Road (VIII) is complete. Caches already opened still count.'
        : fireCaches >= 2
          ? 'Fire caches recovered. What the Fire Settlement lost, some of it comes home.'
          : `${2 - fireCaches} more Fire cache${2 - fireCaches === 1 ? '' : 's'} to open — try the dungeon side cache and the Ember Raider Camp.`,
      current: fireCaches,
      target: 2,
      completed: earthDone && fireCaches >= 2,
      rewardLabel: 'Commendation: Ember Runner (display only)',
    },
    {
      id: 'fire-return',
      atlasId: 'training-yard',
      chapter: 'IX · The Ember Road',
      title: 'Ride the Rebind Line Onward',
      description:
        'Fast-travel again between discovered settlements from the World Map [M] (3 journeys in total). The fare is Shards — never credits, never any paid balance.',
      hint: !earthDone
        ? 'Chapter IX opens once the Basalt Road (VIII) is complete.'
        : travel >= 3
          ? 'The line holds south-west too. One road remains: the Dark road north-west — a region, not a domain.'
          : 'Stand in a settlement safe zone, open the map [M], and ride the line once more.',
      current: clampCount(travel, 3),
      target: 3,
      completed: earthDone && travel >= 3,
      rewardLabel: 'Commendation: Ember Road Complete (display only — grants no Shards, items or stats)',
    },
    // Chapter X — the Dark region. Dark is a Darkness-spirit identity
    // and a region on the disc (domain: null): never a fifth domain,
    // never selectable, no Dark Sleeve/faction unlock. Lex guides by
    // Wayfinder comms/panel only; Cipher stays non-playable.
    {
      id: 'dark-arrive',
      atlasId: 'settlement-dark',
      chapter: 'X · The Mist Road',
      title: 'Reach the Dark Settlement',
      description:
        'Follow the Dark spoke road north-west to the Dark Settlement safe zone. Dark is a Darkness-spirit region, not a domain — there is nothing here to select, and Lex guides you by comms only.',
      hint: !fireDone
        ? 'Chapter X opens once the Ember Road (IX) is complete. Progress walked early still counts.'
        : progress.darkDiscovered
          ? 'Dark Settlement discovered — held, not banished. The Mistbound Hollow is next.'
          : 'Head north-west along the Dark road until the settlement safe-zone ring records your arrival.',
      current: progress.darkDiscovered ? 1 : 0,
      target: 1,
      completed: fireDone && progress.darkDiscovered === true,
      rewardLabel: 'Commendation: Mist Road Walker (display only)',
    },
    {
      id: 'dark-hollow',
      atlasId: 'settlement-dark',
      chapter: 'X · The Mist Road',
      title: 'Solve the Mistbound Hollow',
      description:
        'In the Mistbound Hollow off the Dark wilds, press the crystals in banner order — blue, green, gold — to unseal the hoard. The cipher-obelisk stays inert scenery; Cipher is an ally, never a place or a domain.',
      hint: !fireDone
        ? 'Chapter X opens once the Ember Road (IX) is complete.'
        : progress.darkDungeonSolved
          ? 'Crystal order solved — the hollow hoard seal is open.'
          : 'Find the hollow mouth off the Dark road; a wrong crystal resets the sequence.',
      current: progress.darkDungeonSolved ? 1 : 0,
      target: 1,
      completed: fireDone && progress.darkDungeonSolved === true,
      rewardLabel: 'Commendation: Mist Keeper (display only)',
    },
    {
      id: 'dark-caches',
      atlasId: 'road-dark',
      chapter: 'X · The Mist Road',
      title: 'Recover Dark-Region Caches',
      description:
        'Open 2 caches in the Dark region — the Mistbound hoard/side cache or the Mist Raider Camp spoils. Each opens exactly once and grants items only; no Dark identity, faction or Sleeve is unlocked.',
      hint: !fireDone
        ? 'Chapter X opens once the Ember Road (IX) is complete. Caches already opened still count.'
        : darkCaches >= 2
          ? 'Dark-region caches recovered. Some shadows are held, not banished.'
          : `${2 - darkCaches} more Dark-region cache${2 - darkCaches === 1 ? '' : 's'} to open — try the hollow side cache and the Mist Raider Camp.`,
      current: darkCaches,
      target: 2,
      completed: fireDone && darkCaches >= 2,
      rewardLabel: 'Commendation: Mist Runner (display only)',
    },
    {
      id: 'dark-return',
      atlasId: 'training-yard',
      chapter: 'X · The Mist Road',
      title: 'Ride the Rebind Line Home',
      description:
        'Fast-travel once more between discovered settlements from the World Map [M] (4 journeys in total) and close the sector roads. Wind, Water, Earth and Fire are the four domains; Dark never was one. Fares are Shards, never credits.',
      hint: !fireDone
        ? 'Chapter X opens once the Ember Road (IX) is complete.'
        : travel >= 4
          ? 'Every road held. Rebind stabilises the world; it does not fix it.'
          : 'Stand in a settlement safe zone, open the map [M], and ride the line home.',
      current: clampCount(travel, 4),
      target: 4,
      completed: fireDone && travel >= 4,
      rewardLabel: 'Commendation: Mist Road Complete (display only — grants no Shards, items or stats)',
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
    headline: active ? `${active.chapter ?? 'Sector chain'} — ${active.title}` : 'Sector chain complete — every road held',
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
    'water-arrive': 'Water road runs east. Walk it once and the settlement ring will know you — after that, the Rebind line can carry you.',
    'water-grotto': 'Tideworn Grotto crystals: blue, green, gold, in banner order. Wrong press resets the lot.',
    'water-caches': 'Camp spoils stay sealed while hostiles hold the ring. Clear them or slip in quiet — either way, each cache opens once.',
    'water-return': 'Stand in a safe zone, open the map, ride the line home. Fare is Shards, never credits.',
    'earth-arrive': 'Basalt Road runs south-east. Oscar holds the Earth Settlement — disciplined, duty-driven, and he will fall in beside you once you walk in.',
    'earth-cave': 'Basalt Deep crystals: blue, green, gold, in banner order. Same as the grotto, heavier air.',
    'earth-caches': 'Stone Raider Camp spoils stay sealed while hostiles hold the ring. Oscar counts every cache twice.',
    'earth-return': 'Ride the line onward from a safe zone. Fare is Shards, never credits.',
    'fire-arrive': 'Ember Road runs south-west. Reegan holds the Fire Settlement — his anger has reasons; earn the trust on the road.',
    'fire-dungeon': 'Embervein crystals: blue, green, gold. Banked fire, Ajaye, not a burned-out one.',
    'fire-caches': 'Ember Raider Camp spoils stay sealed while hostiles hold the ring. Bring some of it home.',
    'fire-return': 'Ride the line onward. One road after this: Dark, north-west — a region, not a domain.',
    'dark-arrive': 'Mist Road runs north-west. Dark is a Darkness-spirit region, never a domain you can pick. Lex will guide you by comms — panel and voice only, for now.',
    'dark-hollow': 'Mistbound crystals: blue, green, gold. The obelisk is inert scenery; Cipher is an ally, never a place.',
    'dark-caches': 'Mist Raider Camp spoils stay sealed while hostiles hold the ring. Items only — no Dark Sleeve waits in a box.',
    'dark-return': 'Ride the line home and every road is held. Stabilised, Ajaye. Not fixed.',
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
      ? 'Settlement Scout: Every road held — Wind, Water, Earth, Fire, and the Dark region besides. Dark never was a domain, and the scanner stays locked until the bond is earned. Rebind stabilises the world; it does not fix it.'
      : null;
  }
  const line = ROLE_QUEST_LINES[role][activeQuestId];
  return line ? `${ROLE_PREFIX[role]}: ${line}` : null;
}

// Field-chain achievements — derived, display-only progression for the
// fishing / digging / gardening / gathering / crafting chains.
//
// The chains themselves already exist end to end (fieldTools.ts:
// rod -> bait -> catch -> cook/eat/sell -> hunger/Shards/codex;
// gathering.ts: tool -> node -> material/food -> craft/eat/sell ->
// armour/weapon/hunger). What was missing was the progression link:
// Three.js recorded the totals but showed no achievement tracker (the
// 3D game has First Cast / Stillwater Hand / Stillwater Codex), and the
// daily-quest pool is pinned identical to the 3D game, so field events
// cannot be added there without forking that shared design.
//
// Like questChain Chapter VI, these derive entirely from counters that
// already exist in the story save (fieldTools.totalCaught /
// totalCooked / caughtSpecies, gathering.totals), so they need no new
// save fields: old saves, exports and imports load unchanged, and
// progress banked before this module existed is credited immediately.
// Display-only commendations — this module never grants Shards, items,
// XP or stats, and credits never convert to anything.
//
// Canon guards: field craft grants no Sleeve or domain; the four
// domains stay Wind/Water/Earth/Fire, Dark is a region /
// Darkness-spirit identity (never a domain), and Cipher is never an
// achievement, tool, crop or fish.

import type { FieldToolsState } from './fieldTools';
import { FISH_SPECIES } from './fieldTools';
import type { GatheringState } from './gathering';

export interface FieldAchievement {
  id: string;
  title: string;
  description: string;
  glyph: string;
  chain: 'fishing' | 'gathering';
  current: number;
  target: number;
  unlocked: boolean;
}

export interface FieldAchievementSummary {
  achievements: FieldAchievement[];
  unlocked: number;
  total: number;
  percent: number;
  /** First locked achievement, or null when all are unlocked. */
  next: FieldAchievement | null;
}

const cleanCount = (value: unknown): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

interface AchievementDef {
  id: string;
  title: string;
  description: string;
  glyph: string;
  chain: 'fishing' | 'gathering';
  target: number;
  read: (input: FieldAchievementInput) => number;
}

export interface FieldAchievementInput {
  fieldTools?: Partial<FieldToolsState> | null;
  gathering?: Partial<GatheringState> | null;
}

// Fish names mirror the 3D game's achievements; gathering titles are
// local to this game (its totals are the shared gathering design).
const DEFS: readonly AchievementDef[] = Object.freeze([
  {
    id: 'first-cast', title: 'First Cast', glyph: '≈', chain: 'fishing', target: 1,
    description: 'Land your first fish with a rod at a pond or spring.',
    read: (i) => cleanCount(i.fieldTools?.totalCaught),
  },
  {
    id: 'stillwater-hand', title: 'Stillwater Hand', glyph: '≋', chain: 'fishing', target: 10,
    description: 'Land 10 fish. Bait helps; better rods land rarer fish.',
    read: (i) => cleanCount(i.fieldTools?.totalCaught),
  },
  {
    id: 'stillwater-codex', title: 'Stillwater Codex', glyph: '❖', chain: 'fishing',
    target: FISH_SPECIES.length,
    description: 'Record every stillwater species in the fish codex.',
    read: (i) => {
      const known = new Set(FISH_SPECIES.map((fish) => fish.id));
      const caught = Array.isArray(i.fieldTools?.caughtSpecies)
        ? i.fieldTools.caughtSpecies : [];
      return new Set(caught.filter((id) => known.has(id))).size;
    },
  },
  {
    id: 'field-cook', title: 'Field Cook', glyph: '◍', chain: 'fishing', target: 5,
    description: 'Cook 5 fish with the Field Cook Kit.',
    read: (i) => cleanCount(i.fieldTools?.totalCooked),
  },
  {
    id: 'first-dig', title: 'Marked Ground', glyph: '⛏', chain: 'gathering', target: 1,
    description: 'Dig a marked dig spot. The hole refills itself; the map is never broken.',
    read: (i) => cleanCount(i.gathering?.totals?.dug),
  },
  {
    id: 'first-harvest', title: 'First Harvest', glyph: '❧', chain: 'gathering', target: 1,
    description: 'Plant a garden plot and harvest what grows.',
    read: (i) => cleanCount(i.gathering?.totals?.harvested),
  },
  {
    id: 'road-gardener', title: 'Road Gardener', glyph: '♆', chain: 'gathering', target: 10,
    description: 'Harvest 10 garden plots. Garden food feeds hunger like cooked fish.',
    read: (i) => cleanCount(i.gathering?.totals?.harvested),
  },
  {
    id: 'field-gatherer', title: 'Field Gatherer', glyph: '▤', chain: 'gathering', target: 10,
    description: 'Gather timber, stone, ore, cotton or shed hide at 10 marked nodes.',
    read: (i) => cleanCount(i.gathering?.totals?.gathered),
  },
  {
    id: 'first-craft', title: 'Made, Not Bought', glyph: '⚒', chain: 'gathering', target: 1,
    description: 'Craft something from gathered materials — leather, cloth, a tool, armour or a weapon.',
    read: (i) => cleanCount(i.gathering?.totals?.crafted),
  },
  {
    id: 'road-smith', title: 'Road Smith', glyph: '✦', chain: 'gathering', target: 10,
    description: 'Craft 10 things from what the road gives you.',
    read: (i) => cleanCount(i.gathering?.totals?.crafted),
  },
]);

export const FIELD_ACHIEVEMENT_IDS: readonly string[] = Object.freeze(
  DEFS.map((def) => def.id));

/** Pure derivation from existing save counters; never mutates input. */
export function fieldAchievements(
  input: FieldAchievementInput = {},
): FieldAchievementSummary {
  const achievements = DEFS.map((def) => {
    const current = Math.min(def.target, def.read(input ?? {}));
    return {
      id: def.id, title: def.title, description: def.description,
      glyph: def.glyph, chain: def.chain,
      current, target: def.target, unlocked: current >= def.target,
    };
  });
  const unlocked = achievements.filter((row) => row.unlocked).length;
  return {
    achievements,
    unlocked,
    total: achievements.length,
    percent: achievements.length
      ? Math.round((unlocked / achievements.length) * 100) : 0,
    next: achievements.find((row) => !row.unlocked) ?? null,
  };
}

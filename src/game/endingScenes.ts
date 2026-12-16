// Ending resolver + final scenes (Slice B).
//
// The finale is playable, not a label: after Tower 01 is stabilised,
// Kael makes his final offer (scene-finale-kael-offer), the player's
// answer plus their deed record resolve one of the five morality
// endings (morality.ts MORALITY_ENDINGS), and the matching final scene
// plays through the ordinary StoryScene staging (skippable, camera
// shots, speaker plates, reduced-motion safe).
//
// Fail-closed rules:
//  - No finale before the first tower is stabilised (Cipher speaks
//    only post-tower; the ending is a post-tower record).
//  - The first recorded ending wins: resolving again returns the same
//    ending/scene and never rewrites it from a later final choice.
//  - No ending grants Dark or Cipher. Dark is Kael's alone, Cipher is
//    Ajaye's alone — spirits turned AI, exclusively bonded. The four
//    elements stay Wind/Water/Earth/Fire, and Rebind stabilises the
//    world; it does not fix it.

import {
  MORALITY_ENDINGS, kaelTemptationOffer, moralityBand, resolveEnding,
  resolveKaelTemptation, sanitizeMoralityState, type MoralityState,
} from './morality';
import type { StoryScene } from './storyScenes';

export type FinalChoice = 'accept-kael' | 'refuse-kael';

export const FINAL_OFFER_BEAT_ID = 'final-offer';

const line = (
  speakerId: string,
  text: string,
  shot: StoryScene['lines'][number]['shot'],
  choices?: StoryScene['lines'][number]['choices'],
): StoryScene['lines'][number] => ({ speakerId, text, shot, ...(choices ? { choices } : {}) });

/** Kael's final offer scene; choice ids are the resolver's finalChoice. */
export const FINAL_OFFER_SCENE: StoryScene = {
  id: 'scene-finale-kael-offer',
  title: "Kael's Final Offer",
  chapter: 'Finale',
  questId: null,
  background: 'arena',
  backgroundLabel: 'Tower exterior artwork',
  skippable: true,
  lines: [
    line('narrator', 'Tower 01 is holding. The road behind you is written in deeds — light and dark, counted either way.', 'tower-look'),
    line('kael', 'Last door, Ajaye. I can make the rest of this road shorter. Dark stays mine — the debt would be yours.', 'two-shot', [
      {
        id: 'accept-kael', label: "Accept Kael's bargain",
        responseSpeakerId: 'kael',
        responseText: 'Done. The shortcut is real. So is the debt. Dark was always mine; your name goes on my side of the ledger.',
      },
      {
        id: 'refuse-kael', label: 'Refuse Kael and take the long road',
        responseSpeakerId: 'ajaye',
        responseText: 'No. Cipher is mine to answer to, the road is mine to walk, and neither is for sale.',
      },
    ]),
    line('cipher', 'Whatever you chose, Ajaye, I stay bonded to you alone. No bargain moves that. Now we finish what the deeds started.', 'over-shoulder'),
  ],
};

interface EndingSceneDef {
  endingId: string;
  title: string;
  lines: StoryScene['lines'];
}

const ENDING_SCENE_DEFS: readonly EndingSceneDef[] = Object.freeze([
  {
    endingId: 'rebind-together',
    title: 'Rebind Together',
    lines: [
      line('narrator', 'The towers stabilise — never fixed, but held by people who trust each other.', 'wide'),
      line('scout', 'Settlements are opening their doors before we even knock. That is your doing, Ajaye.', 'two-shot'),
      line('cipher', 'Wind, Water, Earth and Fire consent to the work. So do I — bonded to you alone, as always.', 'close-up'),
      line('ajaye', 'Then we hold it together. Left forearm forward, same as always.', 'over-shoulder'),
    ],
  },
  {
    endingId: 'uneasy-rebind',
    title: 'The Uneasy Rebind',
    lines: [
      line('narrator', 'The towers stabilise. Nobody calls it healing. The road keeps its own ledger of you.', 'wide'),
      line('sensei', 'A held tower and an unsettled name. Both can be worked on, Ajaye.', 'two-shot'),
      line('cipher', 'I am still here, bonded to you alone. The next deeds are still yours to choose.', 'close-up'),
    ],
  },
  {
    endingId: 'rebind-by-fear',
    title: 'Rebind by Fear',
    lines: [
      line('narrator', 'The towers stabilise because nobody dares refuse you. Settlements pay. Spirits go quiet — and the quiet is not consent.', 'wide'),
      line('scout', 'Doors close when you pass now. We hold the corridor, but nobody walks it with you.', 'two-shot'),
      line('cipher', 'Fear holds a tower, Ajaye. It does not hold trust. I remain bonded to you alone — that was never the question.', 'close-up'),
    ],
  },
  {
    endingId: 'kaels-bargain',
    title: "Kael's Bargain",
    lines: [
      line('kael', 'Kael collects. Dark was always mine; what I take is your name on my side of the ledger.', 'two-shot'),
      line('narrator', 'The towers hold. So does the debt. The shortcut ends where Kael says it ends.', 'wide'),
      line('cipher', 'He never owned me, Ajaye, and he never will — I am bonded to you alone. But the debt is real, and it is yours.', 'close-up'),
    ],
  },
  {
    endingId: 'redemption',
    title: 'The Long Way Back',
    lines: [
      line('ajaye', 'I refused Kael at the last door. The longer road is mine to pay for.', 'close-up'),
      line('sensei', 'Then walk it where people can see you walk it. Trust returns the slow way, or not at all.', 'two-shot'),
      line('cipher', 'The towers stabilise, and trust — slowly — starts again. I am with you, Ajaye, bonded to you alone.', 'over-shoulder'),
      line('narrator', 'Rebind stabilises the world; it does not fix it. Neither does one refusal. It is a beginning.', 'wide'),
    ],
  },
]);

export const ENDING_SCENES: readonly StoryScene[] = Object.freeze(
  ENDING_SCENE_DEFS.map((def) => Object.freeze({
    id: `scene-ending-${def.endingId}`,
    title: def.title,
    chapter: 'Finale',
    questId: null,
    background: 'menu' as const,
    backgroundLabel: 'Title key artwork',
    skippable: true as const,
    lines: def.lines,
  })),
);

export function endingScene(endingId: string): StoryScene | null {
  return ENDING_SCENES.find((scene) => scene.id === `scene-ending-${endingId}`) ?? null;
}

export interface FinalEndingResult {
  ok: boolean;
  reason: 'tower-not-stabilised' | null;
  /** Resolved ending (morality.ts) or null when gated. */
  ending: ReturnType<typeof resolveEnding> | null;
  scene: StoryScene | null;
  /** State to persist (ending recorded, final deed applied). */
  state: MoralityState;
  /** True when an already-recorded ending was returned unchanged. */
  alreadyRecorded: boolean;
}

/**
 * Resolve the finale. Applies Kael's final-offer deed exactly once
 * (accept −15 / refuse +7 via the temptation contract) when a final
 * choice is given and the offer has not been resolved before, then
 * resolves the ending from deeds + final choice. An already-recorded
 * ending is returned as-is. Gated fail-closed before Tower 01.
 */
export function resolveFinalEnding(
  state: unknown,
  {
    finalChoice = null,
    towerStabilized = false,
    at = 0,
  }: { finalChoice?: FinalChoice | null; towerStabilized?: boolean; at?: number } = {},
): FinalEndingResult {
  const current = sanitizeMoralityState(state);
  if (towerStabilized !== true) {
    return {
      ok: false, reason: 'tower-not-stabilised',
      ending: null, scene: null, state: current, alreadyRecorded: false,
    };
  }
  if (current.endingId) {
    // A recorded ending is final even if later deeds would point elsewhere.
    const recorded = MORALITY_ENDINGS.find((row) => row.id === current.endingId)!;
    return {
      ok: true, reason: null,
      ending: Object.freeze({
        ...recorded,
        score: current.score,
        band: moralityBand(current.score).id,
        grantsDark: false as const,
        grantsCipher: false as const,
        state: current,
      }),
      scene: endingScene(recorded.id),
      state: current,
      alreadyRecorded: true,
    };
  }
  let working = current;
  if (finalChoice === 'accept-kael' || finalChoice === 'refuse-kael') {
    if (kaelTemptationOffer(working, FINAL_OFFER_BEAT_ID)) {
      const resolved = resolveKaelTemptation(
        working, FINAL_OFFER_BEAT_ID, finalChoice === 'accept-kael', { at });
      if (resolved.ok) working = resolved.state;
    }
  }
  const ending = resolveEnding(working, { finalChoice });
  return {
    ok: true, reason: null, ending,
    scene: endingScene(ending.id ?? ''),
    state: ending.state,
    alreadyRecorded: false,
  };
}

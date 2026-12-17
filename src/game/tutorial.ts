// First-run onboarding content + persistence. Pure/DOM-free so the step
// catalogue and storage rules can be reasoned about (and tested) without React.
// Canon guards: four elemental domains only — Cipher is a distinct identity,
// never a fifth domain; Rebind stabilises, it does not fix; Ajaye's Sleeve
// sits on his left forearm only. Controls below mirror FiveSleevesEngine /
// StoryHUD bindings; keep them in sync if those change.

export interface TutorialStep {
  id: string;
  kicker: string;
  title: string;
  body: string;
  /** Optional key/control chips shown under the body. */
  controls?: string[];
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    kicker: '2036 · Rebind Sector 01',
    title: 'Welcome, Ajaye',
    body: 'Five years after the collapse, you carry the blue Sleeve on your left forearm. Rebind stabilises the world; it does not fix it. This short briefing covers the modes, controls and your first objective — skip it any time and replay it from the main menu.',
  },
  {
    id: 'modes',
    kicker: 'Four modes, one game',
    title: 'Choose how to play',
    body: 'Story Mode explores the settlement and towers. Fighting Mode is 1P vs AI or local 2P arena duels. The Arena Ladder is an 8-rung ranked climb with modifiers on every rung. Character Studio builds a custom operative you can deploy into any mode. Settings, Achievements, Daily and Codex live on the menu chips.',
  },
  {
    id: 'move',
    kicker: 'Story · Movement',
    title: 'Move through the sector',
    body: 'Run, sprint and wall-run the parkour corridor between the Plaza and Tower 01. Space jumps, climbs and mantles ledges; in mid-air it deploys the Rebind Glider. On touch devices, use the on-screen controls instead.',
    controls: ['WASD / Arrows — Move', 'Shift — Sprint', 'Space — Jump / Climb / Glide', 'Ctrl — Slide / Drop', 'Q / C — Turn camera', 'V — Camera view'],
  },
  {
    id: 'sleeves',
    kicker: 'Story · The Sleeves',
    title: 'Four domains, one Cipher',
    body: 'Wind, Water, Earth and Fire are the four elemental domains — Gale Push, Tide Snare, Bulwark and Ember Lance. Dark is a Darkness-spirit identity/region, not a fifth domain. Cipher is a distinct, non-playable holographic ally who appears only after the first tower is stabilised. A spirit is an intelligent agent, never a button: power needs willing cooperation, finite Sleeve energy and host stamina — charging a Sleeve does not rest the host.',
    controls: ['1–4 — Switch domain', 'J — Melee', 'K — Cast', 'L / F — Blaster', 'Tab — Swap weapon'],
  },
  {
    id: 'objective',
    kicker: 'Story · First objective',
    title: 'Align the pylons',
    body: 'Align the four Elemental Pylons, gather Shards for the Supply Shop, then confront the Tower Warden north and press E at the tower to stabilise it. Watch your health, energy and contamination — the Sanctuary cleanses disease and is always safe.',
    controls: ['E — Interact / Loot / Talk', 'H — Med-pack', 'G — Energy cell', 'N — Antidote'],
  },
  {
    id: 'menus',
    kicker: 'Story · Menus',
    title: 'Shop, map and skills',
    body: 'Spend Shards in the Supply Shop, check the sector on the map, and grow through the skill tree — dash, double jump, hardlight cover and the Overdrive ultimate unlock there. Photo mode pauses the action for a clean shot.',
    controls: ['B — Shop', 'M — Map', 'T — Skills', 'P — Photo mode', 'Esc — Close'],
  },
  {
    id: 'fighting',
    kicker: 'Fighting Mode',
    title: 'Arena basics',
    body: 'Move with A/D, hold S (or Down) to block, and jump with W or Space. Chain light and heavy strikes into throws, launchers and Sleeve specials; build meter for your super. Cipher is a sparring-hologram opponent only, never a playable fighter. Bouts with Sensei are first to 3 clean touches and nonlethal — stop at the yield. In local 2P, player two uses the arrow keys and numpad.',
    controls: ['A / D — Move', 'S — Block', 'J — Light', 'K — Heavy', 'U — Throw', 'X — Launcher', 'L — Special'],
  },
  {
    id: 'party',
    kicker: 'Story · Party',
    title: 'Your party has your back',
    body: 'The settlement crew can fight beside you: order them to Follow, Hold, Attack, Support or Regroup from the party bar (Shift+click orders just the selected companion). Dr. Sera patches you up on Support; sentries and the scout lay down covering fire. Difficulty — Easy, Normal, Hard or Sleevebound — lives in Settings and changes enemy strength and party help, never your rewards.',
    controls: ['Alt+1 — Follow', 'Alt+2 — Hold', 'Alt+3 — Attack', 'Alt+4 — Support', 'Alt+5 — Regroup', 'Alt+0 — Free', 'Alt+Tab — Select companion'],
  },
  {
    id: 'accessibility',
    kicker: 'Make it yours',
    title: 'Settings & accessibility',
    body: 'The Settings panel covers difficulty, music and effects volume, camera sensitivity, text size, high contrast, reduced motion and screen shake. Your progress, custom character and bests save on this device — export a save file from the menu to back them up.',
  },
];

export const TUTORIAL_STORAGE_KEY = 'five_sleeves_tutorial_v1';

export interface TutorialState {
  /** Tutorial has been shown at least once (finished or skipped). */
  seen: boolean;
  /** Tutorial was read through to the final step. */
  completed: boolean;
  /** Furthest step index reached, for resume. */
  step: number;
}

export const DEFAULT_TUTORIAL_STATE: TutorialState = { seen: false, completed: false, step: 0 };

export function normaliseTutorialState(raw: unknown): TutorialState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_TUTORIAL_STATE };
  const value = raw as Partial<TutorialState>;
  const step = typeof value.step === 'number' && Number.isFinite(value.step)
    ? Math.min(Math.max(Math.floor(value.step), 0), TUTORIAL_STEPS.length - 1)
    : 0;
  return {
    seen: value.seen === true,
    completed: value.completed === true,
    step,
  };
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function loadTutorialState(storage?: StorageLike): TutorialState {
  try {
    const store = storage ?? localStorage;
    const raw = store.getItem(TUTORIAL_STORAGE_KEY);
    return raw ? normaliseTutorialState(JSON.parse(raw)) : { ...DEFAULT_TUTORIAL_STATE };
  } catch {
    return { ...DEFAULT_TUTORIAL_STATE };
  }
}

export function saveTutorialState(state: TutorialState, storage?: StorageLike): boolean {
  try {
    const store = storage ?? localStorage;
    const text = JSON.stringify(normaliseTutorialState(state));
    store.setItem(TUTORIAL_STORAGE_KEY, text);
    return store.getItem(TUTORIAL_STORAGE_KEY) === text;
  } catch {
    // Quota/private-mode: onboarding simply re-offers next visit.
    return false;
  }
}

/** Seen/completed/step are monotonic: union merge across tabs. */
export function mergeTutorialStates(a: TutorialState, b: TutorialState): TutorialState {
  const left = normaliseTutorialState(a);
  const right = normaliseTutorialState(b);
  return normaliseTutorialState({
    seen: left.seen || right.seen,
    completed: left.completed || right.completed,
    step: Math.max(left.step, right.step),
  });
}

export function commitTutorialChange({ base, next, storage }: {
  base: TutorialState;
  next: TutorialState;
  storage?: StorageLike;
}): { status: 'saved' | 'write-failed'; state: TutorialState } {
  const stored = loadTutorialState(storage);
  const final = JSON.stringify(stored) === JSON.stringify(normaliseTutorialState(base))
    ? normaliseTutorialState(next)
    : mergeTutorialStates(stored, next);
  return saveTutorialState(final, storage)
    ? { status: 'saved', state: final }
    : { status: 'write-failed', state: final };
}

/** First visit (never seen) auto-opens; afterwards it is replay-only. */
export function shouldAutoOpenTutorial(state: TutorialState): boolean {
  return !state.seen;
}

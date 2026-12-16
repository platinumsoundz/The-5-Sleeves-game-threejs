import type { NpcRole } from '../types/game';
import type { BackgroundSlot } from './presentation';

/**
 * Story / NPC dialogue staging (Three.js).
 *
 * A scene is presentation only: it never grants rewards, completes a
 * quest, unlocks the Cipher scanner, or changes a save. Lines reuse the
 * established quest/NPC copy anchors; nothing here invents new lore.
 *
 * Canon guards (validated by validateStoryScenes):
 *  - Four elemental domains only: Wind, Water, Earth, Fire.
 *  - Cipher is reserved for Ajaye only and Dark for Kael only: the two
 *    spirits turned artificial intelligence, exclusively bonded to
 *    their holder. Neither is a domain, identity or class anyone else
 *    can select or hold, and no scene grants either bond.
 *  - Cipher speaks/appears only after the first tower is stabilised
 *    (Chapter VI 'scene-holding' and the post-tower finale/ending
 *    scenes in endingScenes.ts; enforced by the validator). Kael
 *    speaks as Dark's holder in the finale/ending scenes only.
 *  - Ajaye's blue Sleeve is on his LEFT forearm; staging never mirrors
 *    a speaker plate (plates are monograms, so there is nothing to flip).
 *  - Rebind stabilises the world; it does not fix it. Setting ~2036.
 */

export type StageSide = 'left' | 'right' | 'center';
export type CameraShotId = 'wide' | 'two-shot' | 'close-up' | 'over-shoulder' | 'tower-look';

export interface StoryCameraShot {
  id: CameraShotId;
  label: string;
  /** Offset from the player, in player-facing space (x right, y up, z behind). */
  offset: { x: number; y: number; z: number };
  lookHeight: number;
  fov: number;
  /** Seconds for the camera move; 0 under reduced motion (engine-enforced). */
  moveSeconds: number;
}

export const CAMERA_SHOTS: Record<CameraShotId, StoryCameraShot> = {
  wide: { id: 'wide', label: 'Wide establishing shot', offset: { x: 4.5, y: 3.2, z: 9 }, lookHeight: 1.2, fov: 58, moveSeconds: 1.4 },
  'two-shot': { id: 'two-shot', label: 'Two-shot', offset: { x: 2.6, y: 1.9, z: 5.2 }, lookHeight: 1.35, fov: 50, moveSeconds: 1.0 },
  'close-up': { id: 'close-up', label: 'Close-up', offset: { x: 1.1, y: 1.65, z: 2.6 }, lookHeight: 1.45, fov: 42, moveSeconds: 0.8 },
  'over-shoulder': { id: 'over-shoulder', label: 'Over-shoulder', offset: { x: -1.4, y: 1.8, z: 3.4 }, lookHeight: 1.35, fov: 48, moveSeconds: 0.9 },
  'tower-look': { id: 'tower-look', label: 'Tower look-up', offset: { x: 0, y: 1.1, z: 7.5 }, lookHeight: 4.5, fov: 55, moveSeconds: 1.6 },
};

export interface SpeakerDef {
  id: string;
  name: string;
  roleLabel: string;
  side: StageSide;
  accent: string;
  glyph: string;
  /** Canon identity flags; selectable is always false in dialogue staging. */
  isDomain: boolean;
  selectable: false;
}

export const SPEAKERS: Record<string, SpeakerDef> = {
  ajaye: { id: 'ajaye', name: 'Ajaye', roleLabel: 'Blue Sleeve, left forearm', side: 'left', accent: '#2563eb', glyph: 'A', isDomain: false, selectable: false },
  cipher: { id: 'cipher', name: 'Cipher', roleLabel: 'Spirit-AI bonded to Ajaye only', side: 'right', accent: '#38bdf8', glyph: 'C', isDomain: false, selectable: false },
  kael: { id: 'kael', name: 'Kael', roleLabel: 'Dark\u2019s holder — spirit-AI bonded to Kael only', side: 'right', accent: '#ef4444', glyph: 'K', isDomain: false, selectable: false },
  sensei: { id: 'sensei', name: 'Sensei', roleLabel: 'Master of All Arts', side: 'right', accent: '#eab308', glyph: 'S', isDomain: false, selectable: false },
  scout: { id: 'scout', name: 'Settlement Scout', roleLabel: 'Settlement patrol', side: 'right', accent: '#38bdf8', glyph: '◆', isDomain: false, selectable: false },
  medic: { id: 'medic', name: 'Dr. Sera', roleLabel: 'Bio-Medic', side: 'right', accent: '#34d399', glyph: '+', isDomain: false, selectable: false },
  quartermaster: { id: 'quartermaster', name: 'Armorer Kael', roleLabel: 'Quartermaster', side: 'right', accent: '#f59e0b', glyph: 'K', isDomain: false, selectable: false },
  sentry: { id: 'sentry', name: 'Sanctuary Sentry', roleLabel: 'Perimeter guard', side: 'right', accent: '#a3e635', glyph: '▣', isDomain: false, selectable: false },
  narrator: { id: 'narrator', name: 'Rebind', roleLabel: 'Sector record', side: 'center', accent: '#e8c66f', glyph: '◎', isDomain: false, selectable: false },
};

export interface SceneChoice {
  id: string;
  label: string;
  responseSpeakerId: string;
  responseText: string;
}

export interface SceneLine {
  speakerId: string;
  text: string;
  shot: CameraShotId;
  /** Optional branch: choosing shows the response, then the scene continues. */
  choices?: SceneChoice[];
}

export interface StoryScene {
  id: string;
  title: string;
  chapter: string;
  questId: string | null;
  /** Unity background rendition context (presentation.ts BACKGROUND_SLOTS). */
  background: BackgroundSlot['context'];
  backgroundLabel: string;
  skippable: true;
  lines: SceneLine[];
}

const line = (speakerId: string, text: string, shot: CameraShotId, choices?: SceneChoice[]): SceneLine =>
  ({ speakerId, text, shot, ...(choices ? { choices } : {}) });

export const STORY_SCENES: StoryScene[] = [
  {
    id: 'scene-corridor', title: 'Learn the Corridor', chapter: 'Chapter I', questId: 'wall-run',
    background: 'pause', backgroundLabel: 'Settlement pause artwork', skippable: true,
    lines: [
      line('narrator', '2036, roughly five years after the collapse. Rebind stabilises the world; it does not fix it.', 'wide'),
      line('scout', 'Start with the green corridor walls — sprint, jump, and let the Sleeve carry your momentum.', 'two-shot'),
      line('ajaye', 'Left forearm forward, then. Same as always.', 'close-up'),
      line('narrator', 'The corridor harmonics hold — for now. Cipher appears only after the first tower is stabilised.', 'over-shoulder'),
    ],
  },
  {
    id: 'scene-four-domains', title: 'Four Domains', chapter: 'Chapter II', questId: 'pylons',
    background: 'loading', backgroundLabel: 'Settlement gate artwork', skippable: true,
    lines: [
      line('scout', 'Wind, Water, Earth, Fire. Four pylons, four domains. Cipher is not a fifth.', 'wide', [
        { id: 'ask-cipher', label: 'Ask about Cipher', responseSpeakerId: 'scout', responseText: 'Cipher is Ajaye\u2019s alone — a spirit turned AI, bonded to him only. Not a domain you select, and not here yet: she appears only after the first tower is stabilised.' },
        { id: 'ask-dark', label: 'Ask about Dark', responseSpeakerId: 'scout', responseText: 'Dark is Kael\u2019s alone — a spirit turned AI, bonded to him only. Not a domain, not something you can pick or be given. Watch, do not chase.' },
      ]),
      line('quartermaster', 'Each pylon pays out. Spend the Shards in the Supply Shop before you push north.', 'two-shot'),
      line('ajaye', 'Four domains. Understood. Align them one at a time.', 'close-up'),
    ],
  },
  {
    id: 'scene-hold-settlement', title: 'Hold the Settlement', chapter: 'Chapter III', questId: 'enemies',
    background: 'pause', backgroundLabel: 'Settlement pause artwork', skippable: true,
    lines: [
      line('sentry', 'Perimeter sensors agree: clear the corrupted threats and we can hold the plaza.', 'two-shot'),
      line('medic', 'If you are clearing threats, carry a Trauma Kit. I would rather patch a plan than a casualty.', 'close-up'),
      line('ajaye', 'Three threats, then the north route. Stay behind the line.', 'over-shoulder'),
    ],
  },
  {
    id: 'scene-tower-warden', title: 'Tower Warden', chapter: 'Chapter IV', questId: 'boss',
    background: 'arena', backgroundLabel: 'Tower exterior artwork', skippable: true,
    lines: [
      line('scout', 'The Warden owns the tower approach. Do not trade blows — bait the heavy attack, then punish it.', 'tower-look'),
      line('sensei', 'Steady, Ajaye. A Sleeve answers a calm hand, not a hurried one.', 'two-shot'),
      line('scout', 'Its telegraphs are readable. Dodge the marked strike, then answer.', 'close-up'),
    ],
  },
  {
    id: 'scene-stabilise', title: 'Stabilise, Do Not Fix', chapter: 'Chapter V', questId: 'tower',
    background: 'arena', backgroundLabel: 'Tower exterior artwork', skippable: true,
    lines: [
      line('narrator', 'Beacon harmonics are peaking. Stabilise Tower 01 — holding is enough.', 'tower-look'),
      line('ajaye', 'Rebind stabilises the world. It does not fix it. I remember.', 'close-up'),
      line('narrator', 'Tower 01 is holding. The settlement breathes again — for now.', 'wide'),
    ],
  },
  {
    id: 'scene-holding', title: 'What Holding Means', chapter: 'Chapter VI', questId: 'holding-patrol',
    background: 'menu', backgroundLabel: 'Title key artwork', skippable: true,
    lines: [
      line('scout', 'Tower 01 is holding, so the corrupted are testing us instead. Our patrols hold the line with you.', 'wide'),
      line('medic', 'You are sixteen, Ajaye — patrol in shifts and rest between them.', 'two-shot'),
      line('sensei', 'Wind, Water, Earth and Fire are the four domains. Train for the long hold; the scanner stays locked until the bond is earned.', 'close-up'),
      line('cipher', 'Not Valerie. Not a copy. Cipher. Tower 01 is holding, so now I can speak with you, Ajaye — I am bonded to you alone, never a domain anyone selects.', 'over-shoulder'),
    ],
  },
];

export function sceneForQuest(questId: string | null | undefined): StoryScene {
  return STORY_SCENES.find((s) => s.questId === questId) ?? STORY_SCENES[0];
}

const ROLE_SPEAKER: Record<NpcRole, string> = {
  scout: 'scout', medic: 'medic', quartermaster: 'quartermaster', sentry: 'sentry',
};

/** Build a staged two-hander from the live NPC quest/ambient line. */
export function npcScene(role: NpcRole, questId: string | null, rawLine: string): StoryScene {
  const base = sceneForQuest(questId);
  const text = rawLine.replace(/^[^:]{2,40}:\s*/, '').trim() || rawLine;
  return {
    id: `scene-npc-${role}-${questId ?? 'ambient'}`,
    title: SPEAKERS[ROLE_SPEAKER[role]].name,
    chapter: base.chapter,
    questId,
    background: base.background,
    backgroundLabel: base.backgroundLabel,
    skippable: true,
    lines: [
      line(ROLE_SPEAKER[role], text, 'two-shot'),
      line('ajaye', 'Understood. I will keep the settlement line in sight.', 'close-up'),
    ],
  };
}

/** Accessible control contract, rendered as hints and used by validators. */
export const SCENE_CONTROLS = [
  { action: 'Advance / complete line', keyboard: 'Space, Enter or E', touch: 'Continue button (48px+)', gamepad: 'A / Cross' },
  { action: 'Back one line', keyboard: 'Arrow Left', touch: 'Back button', gamepad: 'LB / L1' },
  { action: 'Skip scene', keyboard: 'Esc, then confirm', touch: 'Skip scene, then confirm', gamepad: 'B / Circle, then confirm' },
  { action: 'Dialogue log', keyboard: 'L', touch: 'Log button', gamepad: 'Y / Triangle' },
  { action: 'Choose a reply', keyboard: '1 or 2, or Tab + Enter', touch: 'Reply buttons', gamepad: 'D-pad + A / Cross' },
] as const;

export type SceneResult = 'completed' | 'skipped';

export interface SceneState { index: number; finished: SceneResult | null }

/** Pure advance: first press completes typing, second moves on. */
export function advanceScene(scene: StoryScene, state: SceneState, typing: boolean): SceneState & { completeTyping: boolean } {
  if (state.finished) return { ...state, completeTyping: false };
  if (typing) return { ...state, completeTyping: true };
  if (state.index >= scene.lines.length - 1) return { index: state.index, finished: 'completed', completeTyping: false };
  return { index: state.index + 1, finished: null, completeTyping: false };
}

export function validateStoryScenes(scenes: readonly StoryScene[] = STORY_SCENES): string[] {
  const errors: string[] = [];
  const domains = ['wind', 'water', 'earth', 'fire'];
  for (const speaker of Object.values(SPEAKERS)) {
    if (speaker.selectable !== false) errors.push(`speaker ${speaker.id} must not be selectable`);
    if ((speaker.id === 'cipher' || speaker.id === 'dark') && speaker.isDomain) {
      errors.push(`${speaker.id} must never be a domain`);
    }
  }
  const ids = new Set<string>();
  for (const scene of scenes) {
    if (ids.has(scene.id)) errors.push(`duplicate scene ${scene.id}`);
    ids.add(scene.id);
    if (!scene.skippable) errors.push(`${scene.id} must be skippable`);
    if (scene.lines.length === 0) errors.push(`${scene.id} has no lines`);
    // Post-tower scenes: Chapter VI holding, plus the finale/ending
    // scenes (endingScenes.ts), which resolve only after Tower 01.
    const postTower = scene.id === 'scene-holding'
      || scene.id.startsWith('scene-finale-')
      || scene.id.startsWith('scene-ending-');
    for (const l of scene.lines) {
      if (!SPEAKERS[l.speakerId]) errors.push(`${scene.id}: unknown speaker ${l.speakerId}`);
      if (l.speakerId === 'cipher' && !postTower) {
        errors.push(`${scene.id}: Cipher appears only after the first tower (scene-holding/finale/ending)`);
      }
      if (l.speakerId === 'kael' && !postTower) {
        errors.push(`${scene.id}: Kael speaks as Dark\u2019s holder only in finale/ending scenes`);
      }
      if (!CAMERA_SHOTS[l.shot]) errors.push(`${scene.id}: unknown shot ${l.shot}`);
      if (!l.text.trim()) errors.push(`${scene.id}: empty line`);
      const lower = l.text.toLowerCase();
      if (lower.includes('dark domain') || lower.includes('cipher domain') || lower.includes('fifth domain, cipher')) {
        errors.push(`${scene.id}: canon breach in line "${l.text}"`);
      }
      for (const choice of l.choices ?? []) {
        if (!SPEAKERS[choice.responseSpeakerId]) errors.push(`${scene.id}: choice ${choice.id} unknown speaker`);
        if (choice.responseSpeakerId === 'cipher' && !postTower) {
          errors.push(`${scene.id}: Cipher appears only after the first tower (scene-holding/finale/ending)`);
        }
        if (choice.responseSpeakerId === 'kael' && !postTower) {
          errors.push(`${scene.id}: Kael speaks as Dark\u2019s holder only in finale/ending scenes`);
        }
        if (domains.includes(choice.id)) errors.push(`${scene.id}: choice must not select a domain`);
      }
    }
  }
  return errors;
}

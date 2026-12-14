// Shared Unity-style presentation layer (same language as the other Sleeves games):
// deep purple/blue glass, cyan circuit frame, golden mist, Noto Serif display type.
// BGM cues map to Platinum Assets slots. Sakura Haze PA-0397, Darkness
// Awaits PA-0395 and the Ajaye jingle PA-0384 are live MP3 renditions in
// public/audio/, hash-pinned below and SHA-256-verified before playback;
// synth fallback plays until verification succeeds (and permanently for
// KungFu PA-0454, which has no rendition yet — masters never ship).
import type { GameMode, MusicTrackId, PlayerStats, FightingState } from '../types/game';
import { DEFAULT_DIFFICULTY, sanitizeDifficulty, type DifficultyId } from './difficulty';
import { DEFAULT_LOCALE, isLocaleCode, resolveLocale, type LocaleCode } from '../i18n/locales';

export type { LocaleCode };

export type { DifficultyId };

export interface BgmCue {
  context: string;
  title: string;
  assetId: string;
  runtimeEligible: boolean;
  fallbackTrack: MusicTrackId;
  /** Public-dir rendition path; null while no rendition exists. */
  uri: string | null;
  /** SHA-256 pin the fetched bytes must match before playback. */
  sha256: string | null;
  loop: boolean;
}

export const BGM_CUES: BgmCue[] = [
  { context: 'menu', title: 'Sakura Haze', assetId: 'PA-0397', runtimeEligible: true, fallbackTrack: 'settlement', uri: 'audio/sakura-haze.mp3', sha256: '7d4c220637fe9d78349f55cb6779c502fa60735e7371ba9b32b9bda526991304', loop: true },
  { context: 'story', title: 'Darkness Awaits', assetId: 'PA-0395', runtimeEligible: true, fallbackTrack: 'tower', uri: 'audio/darkness-awaits.mp3', sha256: '6f33028dae6315cda5d1f1474d1bbf4a7e03dd46fd19768df88853ab22ec90a3', loop: true },
  { context: 'fighting', title: 'KungFu', assetId: 'PA-0454', runtimeEligible: false, fallbackTrack: 'arena', uri: null, sha256: null, loop: true },
  { context: 'arena', title: 'KungFu', assetId: 'PA-0454', runtimeEligible: false, fallbackTrack: 'arena', uri: null, sha256: null, loop: true },
  { context: 'boss-rush', title: 'KungFu', assetId: 'PA-0454', runtimeEligible: false, fallbackTrack: 'arena', uri: null, sha256: null, loop: true },
  { context: 'raid', title: 'KungFu', assetId: 'PA-0454', runtimeEligible: false, fallbackTrack: 'arena', uri: null, sha256: null, loop: true },
  { context: 'cipher', title: 'Ajaye Jingle', assetId: 'PA-0384', runtimeEligible: true, fallbackTrack: 'cipher', uri: 'audio/ajaye-jingle.mp3', sha256: 'd5a29cca45345e43540c8aaa34f8641a6e0a87929948f1e04c025d82a0a9e027', loop: false },
];

export interface BackgroundSlot {
  context: 'menu' | 'splash' | 'pause' | 'loading' | 'arena' | 'skill-tree';
  assetId: string;
  runtimeEligible: boolean;
  /** Public-dir Unity background rendition; null while none exists. */
  uri: string | null;
  /** SHA-256 pin of the shipped rendition bytes. */
  sha256: string | null;
}

// Unity menu backgrounds, live JPEG renditions in public/backgrounds/
// (hash-pinned; gradient shell fallback if an image fails to load).
export const BACKGROUND_SLOTS: BackgroundSlot[] = [
  { context: 'menu', assetId: 'UNITY-TITLE-MENU-BG', runtimeEligible: true, uri: 'backgrounds/title-menu-bg.jpg', sha256: 'ac8b4dd3d4ec491d1f42104aac47a12ecf3404a3fc954a0ef40bf5d8e4d69e9f' },
  { context: 'splash', assetId: 'UNITY-SPLASH-BG', runtimeEligible: true, uri: 'backgrounds/splash-screen.jpg', sha256: '49e66b0c76e24c64ff6f68766e1d4af37f42070ab05f7eea4dc976a40c17f87c' },
  { context: 'pause', assetId: 'UNITY-PAUSE-BG', runtimeEligible: true, uri: 'backgrounds/pause-screen-bg.jpg', sha256: '3c206cfdd23a6022c0c21aa063805cab8ad274de8eaf09b6ac28d0ab77279e70' },
  { context: 'loading', assetId: 'UNITY-LOADING-GATE-BG', runtimeEligible: true, uri: 'backgrounds/loading-screen-gate.jpg', sha256: '34b661e0e49387c6d57de52f2cb05e2e8e3556c4de362f320d5868e301a19557' },
  { context: 'arena', assetId: 'UNITY-LOADING-TOWER-BG', runtimeEligible: true, uri: 'backgrounds/loading-screen-tower.jpg', sha256: '76bfcd97eb07e9947811665545bc30e6a4afe4df3f96caffc92db54d06cb2f07' },
  // Skill-tree panel sits over the loading-tower artwork; menus use the
  // title art ('menu') and pause/in-game overlays the pause art ('pause').
  { context: 'skill-tree', assetId: 'UNITY-LOADING-TOWER-BG', runtimeEligible: true, uri: 'backgrounds/loading-screen-tower.jpg', sha256: '76bfcd97eb07e9947811665545bc30e6a4afe4df3f96caffc92db54d06cb2f07' },
];

export function backgroundFor(context: BackgroundSlot['context']): BackgroundSlot {
  return BACKGROUND_SLOTS.find((b) => b.context === context) ?? BACKGROUND_SLOTS[0];
}

// --- Platinum Studioz startup/transition ident slot ---
// Real 10s 720p rendition live 2026-12-14 (owner-uploaded) at
// public/video/platinum-studioz-startup.mp4, hash-pinned below; the
// overlay plays it skippably and falls back to the logo on failure.
export interface StartupSlot {
  slot: string;
  kind: 'video';
  assetId: string | null;
  runtimeEligible: boolean;
  /** Public-dir rendition path (served at /video/... by Vite). */
  uri: string;
  sha256: string | null;
}

export const STARTUP_SLOT: StartupSlot = {
  slot: 'video.platinum-studioz-startup',
  kind: 'video',
  assetId: null,
  runtimeEligible: true,
  uri: 'video/platinum-studioz-startup.mp4',
  sha256: 'da9bfbd01aa54e9aa712e3857bd36aca3d89c4948d17e75f3016d36d88600956',
};

export const STARTUP_SESSION_KEY = 'sleeves-threejs.platinum-studioz-startup.v1';
export const STARTUP_FALLBACK_MS = 2600;
export const STARTUP_VIDEO_MAX_MS = 11500; // 10.03s rendition; `ended` dismisses, cap is safety
export const TRANSITION_FADE_MS = 450;

const SHA256_PATTERN = /^[a-f0-9]{64}$/i;

/** Rendition URI only when the slot is eligible AND hash-pinned. */
export function startupVideoUri(slot: StartupSlot = STARTUP_SLOT): string | null {
  if (!slot.runtimeEligible) return null;
  if (!slot.sha256 || !SHA256_PATTERN.test(slot.sha256)) return null;
  if (!/^video\/[a-z0-9][a-z0-9._/-]*\.mp4$/i.test(slot.uri) || slot.uri.split('/').includes('..')) return null;
  return slot.uri;
}

export interface StartupOverlayModel {
  show: boolean;
  mode: 'video' | 'fallback' | null;
  reason: 'already-seen' | 'reduced-motion' | 'data-saver' | 'rendition-eligible' | 'no-eligible-rendition';
}

// Pure launch-overlay decision: once per session, skipped outright for
// reduced motion or data-saver (saveData / 2g); video only for an
// eligible, hash-pinned rendition, otherwise the logo/text fallback.
export function startupOverlayModel({
  videoUri = startupVideoUri(),
  reducedMotion = false,
  saveData = false,
  effectiveType = '',
  alreadySeen = false,
}: {
  videoUri?: string | null;
  reducedMotion?: boolean;
  saveData?: boolean;
  effectiveType?: string;
  alreadySeen?: boolean;
} = {}): StartupOverlayModel {
  if (alreadySeen) return { show: false, mode: null, reason: 'already-seen' };
  if (reducedMotion) return { show: false, mode: null, reason: 'reduced-motion' };
  if (saveData || /(^|-)2g$/.test(effectiveType)) return { show: false, mode: null, reason: 'data-saver' };
  return videoUri
    ? { show: true, mode: 'video', reason: 'rendition-eligible' }
    : { show: true, mode: 'fallback', reason: 'no-eligible-rendition' };
}

// Pure menu<->game transition detection for the fade veil.
export function modeTransitionKind(
  prevMode: GameMode | null,
  nextMode: GameMode,
): 'menu-to-game' | 'game-to-menu' | null {
  if (!prevMode || prevMode === nextMode) return null;
  if (prevMode === 'menu' && nextMode !== 'menu') return 'menu-to-game';
  if (prevMode !== 'menu' && nextMode === 'menu') return 'game-to-menu';
  return null;
}

export function bgmCueForMode(mode: GameMode): BgmCue {
  return BGM_CUES.find((c) => c.context === mode) ?? BGM_CUES[0];
}

export interface PresentationSettings {
  textSize: 'normal' | 'large' | 'extra-large';
  highContrast: boolean;
  reducedMotion: 'auto' | 'on' | 'off';
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  autoBgm: boolean;
  cameraSensitivity: number; // 0.4..2.2
  screenShake: boolean;
  /** Player-facing difficulty (difficulty.ts). Default/migrated: Normal. */
  difficulty: DifficultyId;
  /** UI language (i18n/locales.ts). Persisted with the rest of settings. */
  locale: LocaleCode;
}

export const DEFAULT_SETTINGS: PresentationSettings = {
  textSize: 'normal',
  highContrast: false,
  reducedMotion: 'auto',
  musicVolume: 0.8,
  sfxVolume: 0.9,
  muted: false,
  autoBgm: true,
  cameraSensitivity: 1,
  screenShake: true,
  difficulty: DEFAULT_DIFFICULTY,
  locale: DEFAULT_LOCALE,
};

function clampFinite(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

const SETTINGS_KEY = 'sleeves-threejs.presentation.v1';

export function sanitizeSettings(raw: unknown): PresentationSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PresentationSettings>;
  return {
    textSize: r.textSize === 'large' || r.textSize === 'extra-large' ? r.textSize : 'normal',
    highContrast: r.highContrast === true,
    reducedMotion: r.reducedMotion === 'on' || r.reducedMotion === 'off' ? r.reducedMotion : 'auto',
    musicVolume: clampFinite(r.musicVolume, DEFAULT_SETTINGS.musicVolume, 0, 1),
    sfxVolume: clampFinite(r.sfxVolume, DEFAULT_SETTINGS.sfxVolume, 0, 1),
    muted: r.muted === true,
    autoBgm: r.autoBgm !== false,
    cameraSensitivity: clampFinite(r.cameraSensitivity, DEFAULT_SETTINGS.cameraSensitivity, 0.4, 2.2),
    screenShake: r.screenShake !== false,
    // Migration: settings saved before difficulty existed have no field
    // and land on Normal; unknown/corrupt values do the same.
    difficulty: sanitizeDifficulty(r.difficulty),
    // Unknown/corrupt locale values land on the source locale; a missing
    // field (pre-i18n save) is handled by loadSettings' first-run detect.
    locale: isLocaleCode(r.locale) ? r.locale : DEFAULT_LOCALE,
  };
}

export function loadSettings(): PresentationSettings {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null');
    const settings = sanitizeSettings(raw);
    // First run / pre-i18n save: no stored locale, so start from the
    // browser's preferred languages. Once saved (any settings change
    // persists the whole object) the player's choice wins forever.
    const stored = (raw && typeof raw === 'object' ? raw : {}) as Partial<PresentationSettings>;
    if (!isLocaleCode(stored.locale) && typeof navigator !== 'undefined') {
      settings.locale = resolveLocale(navigator.languages?.length ? navigator.languages : navigator.language);
    }
    return settings;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: PresentationSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(sanitizeSettings(s)));
  } catch {
    /* quota/private mode: settings simply don't persist */
  }
}

export function effectiveScreenShake(s: PresentationSettings): boolean {
  return s.screenShake && !effectiveReducedMotion(s);
}

export function effectiveReducedMotion(s: PresentationSettings): boolean {
  if (s.reducedMotion === 'on') return true;
  if (s.reducedMotion === 'off') return false;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

// --- Achievements: display-only, derived from real game state, grant nothing. ---
export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  tier: 'bronze' | 'silver' | 'gold';
  check: (stats: PlayerStats, fight: FightingState) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-steps', name: 'First Steps', description: 'Reach level 2.', tier: 'bronze', check: (s) => s.level >= 2 },
  { id: 'sleeve-adept', name: 'Sleeve Adept', description: 'Reach level 5.', tier: 'silver', check: (s) => s.level >= 5 },
  { id: 'hostiles-down', name: 'Sector Sweeper', description: 'Defeat 10 hostiles.', tier: 'bronze', check: (s) => s.defeatedCount >= 10 },
  { id: 'hostiles-25', name: 'Tower Warden\'s Bane', description: 'Defeat 25 hostiles.', tier: 'silver', check: (s) => s.defeatedCount >= 25 },
  { id: 'pylons', name: 'Four Domains Aligned', description: 'Activate all 4 elemental pylons.', tier: 'silver', check: (s) => s.pylonsActivated.length >= 4 },
  { id: 'stabilised', name: 'Held Together', description: 'Stabilise the tower — it holds, it is not fixed.', tier: 'gold', check: (s) => s.towerStabilized },
  { id: 'boss', name: 'Warden Down', description: 'Defeat the Tower Warden.', tier: 'gold', check: (s) => s.bossDefeated },
  { id: 'combo-5', name: 'Five Hit String', description: 'Land a 5-hit combo in the arena.', tier: 'bronze', check: (_s, f) => f.p1Combo >= 5 },
  { id: 'arena-win', name: 'Arena Victor', description: 'Win an arena match.', tier: 'silver', check: (_s, f) => f.winner === 'p1' },
  { id: 'wall-runner', name: 'Wall Runner', description: 'Wall-run 100m in total.', tier: 'bronze', check: (s) => s.wallRunDistance >= 100 },
];

export function unlockedAchievements(stats: PlayerStats, fight: FightingState): string[] {
  return ACHIEVEMENTS.filter((a) => {
    try { return a.check(stats, fight); } catch { return false; }
  }).map((a) => a.id);
}

// --- Daily challenge: deterministic UTC rotation, same for everyone that day. ---
const DAILY_POOL = [
  { id: 'defeat-5', title: 'Clear the Sector', description: 'Defeat 5 hostiles today.' },
  { id: 'pylon', title: 'Align a Pylon', description: 'Activate an elemental pylon today.' },
  { id: 'arena', title: 'Arena Call', description: 'Win an arena match today.' },
  { id: 'combo', title: 'String Theory', description: 'Land a 5-hit combo today.' },
  { id: 'wall', title: 'High Road', description: 'Wall-run 50m today.' },
  { id: 'level', title: 'Grow Stronger', description: 'Gain a level today.' },
];

export function dailyChallenge(date = new Date()): { date: string; id: string; title: string; description: string } {
  const key = date.toISOString().slice(0, 10);
  let hash = 0x811c9dc5;
  for (const ch of key) { hash ^= ch.charCodeAt(0); hash = Math.imul(hash, 0x01000193) >>> 0; }
  const pick = DAILY_POOL[hash % DAILY_POOL.length];
  return { date: key, ...pick };
}

// --- Codex: established canon only. ---
export interface CodexEntry { id: string; category: string; title: string; body: string }

export const CODEX: CodexEntry[] = [
  { id: 'ajaye', category: 'People', title: 'Ajaye', body: 'Sixteen, charcoal layers, the green Sleeve on his left forearm only.' },
  { id: 'cipher', category: 'People', title: 'Cipher', body: 'Holographic blue ally with long braids and gold hoops. Not a domain, and not a copy.' },
  { id: 'sensei', category: 'People', title: 'Sensei', body: 'Mentor of the settlement; keeper of the old forms.' },
  { id: 'domains', category: 'Domains', title: 'Four Domains', body: 'Wind, Water, Earth and Fire — Gale Push, Tide Snare, Bulwark, Ember Lance. There is no fifth domain.' },
  { id: 'rebind', category: 'World', title: 'Rebind', body: 'Rebind stabilises the world; it does not fix it.' },
  { id: 'collapse', category: 'World', title: 'After the Collapse', body: '2036, five years after the collapse. The towers hold the sector together.' },
  { id: 'scanner', category: 'World', title: 'Cipher Scanner', body: 'Locked until the story bond with Cipher and Sleeve ownership — both, always.' },
  { id: 'dark', category: 'Domains', title: 'Dark', body: 'A Darkness-spirit identity adjacent to Cipher. Not a domain.' },
];

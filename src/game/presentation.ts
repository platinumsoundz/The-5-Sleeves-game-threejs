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
import {
  DEFAULT_PORTED_SETTINGS, sanitizePortedSettings,
  type DayNightMode, type QualityProfileName, type WeatherEffectsMode,
} from './performanceProfiles';
import {
  autoDetectFpsSettings, collectDeviceSpecHints, DEFAULT_FPS_SETTINGS,
  sanitizeFpsSettings, type FpsCap,
} from './fpsSettings';

export type { DayNightMode, QualityProfileName, WeatherEffectsMode, FpsCap };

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


// --- Handover decoded media 2026-12-14 (hash-pinned from handover
// MANIFEST.json): exact Blueprint A navigation maps (drawn fallback on
// error), AI region art for loading/concept surfaces only (never a
// navigation/map background; Dark is a region, not a domain), handover
// title-menu background (Unity title fallback on error), and the
// items/icons sheet labelled concept (existing icons fallback). The
// empty blueprint-topdown-concept.webp and title-screen-static.png
// are NOT wired; title falls back to title-menu-background/Unity art.
export type HandoverMediaRole = 'navigation' | 'exact-map' | 'loading-concept' | 'title' | 'concept-items';
export interface HandoverMediaSlot {
  slot: string; kind: 'image'; assetId: string; role: HandoverMediaRole;
  region: string | null; runtimeEligible: boolean; uri: string; sha256: string;
}
export const HANDOVER_MEDIA_SLOTS: HandoverMediaSlot[] = [
  { slot: 'map.blueprint-a-whole', kind: 'image', assetId: 'HANDOVER-NAV-WHOLE', role: 'navigation', region: 'whole', runtimeEligible: true, uri: 'assets/maps/blueprint-a-navigation-whole.png', sha256: '4d415473b87621567bd5610dcf0a7f31d3137319906abef362a70fa047e4e5c0' },
  { slot: 'map.blueprint-a-wind', kind: 'image', assetId: 'HANDOVER-NAV-WIND', role: 'navigation', region: 'wind', runtimeEligible: true, uri: 'assets/maps/blueprint-a-navigation-wind.png', sha256: 'c6de175feecb347c6736a729c96575175f82af2dbe86e8894a6a7230995eced2' },
  { slot: 'map.blueprint-a-water', kind: 'image', assetId: 'HANDOVER-NAV-WATER', role: 'navigation', region: 'water', runtimeEligible: true, uri: 'assets/maps/blueprint-a-navigation-water.png', sha256: 'ef69a70d2b52b348c2772398d7307351e35a5b79e91f77acbfba775031158df7' },
  { slot: 'map.blueprint-a-earth', kind: 'image', assetId: 'HANDOVER-NAV-EARTH', role: 'navigation', region: 'earth', runtimeEligible: true, uri: 'assets/maps/blueprint-a-navigation-earth.png', sha256: '3bccbaf8ed731dcdb93431e9a018c3e67126454b6c3d987f0a88d660fd8f9a59' },
  { slot: 'map.blueprint-a-fire', kind: 'image', assetId: 'HANDOVER-NAV-FIRE', role: 'navigation', region: 'fire', runtimeEligible: true, uri: 'assets/maps/blueprint-a-navigation-fire.png', sha256: '750b19bd14084e5d375fb3818ce66f49e9bf6f51409a87ded9de6d0dd73efb6d' },
  { slot: 'map.blueprint-a-dark', kind: 'image', assetId: 'HANDOVER-NAV-DARK', role: 'navigation', region: 'dark', runtimeEligible: true, uri: 'assets/maps/blueprint-a-navigation-dark.png', sha256: '5d529ea4182f9cf7a1cdcd61ae87f65c92a747c1b3cfa4231c3d3585fc0d1e28' },
  { slot: 'map.blueprint-a-exact', kind: 'image', assetId: 'HANDOVER-MAP-EXACT', role: 'exact-map', region: 'whole', runtimeEligible: true, uri: 'assets/maps/blueprint-a-exact-map.png', sha256: 'e5ff5911ec4d01b18383acc78104be001c5296ae10e40bfee6cd9246e1453639' },
  { slot: 'background.loading-region-wind', kind: 'image', assetId: 'HANDOVER-LOADING-WIND', role: 'loading-concept', region: 'wind', runtimeEligible: true, uri: 'backgrounds/region-wind-loading.webp', sha256: '653a30c413e7c334c7d3f8d247613b5d59ae600d577384b38a6d8f35b32d9035' },
  { slot: 'background.loading-region-water', kind: 'image', assetId: 'HANDOVER-LOADING-WATER', role: 'loading-concept', region: 'water', runtimeEligible: true, uri: 'backgrounds/region-water-loading.webp', sha256: 'fa55f003dc6f972aae4754d19578afd76e8ea4a9e91e58eeccc4897d957339b5' },
  { slot: 'background.loading-region-earth', kind: 'image', assetId: 'HANDOVER-LOADING-EARTH', role: 'loading-concept', region: 'earth', runtimeEligible: true, uri: 'backgrounds/region-earth-loading.webp', sha256: '6f16ad23d2a71303da10d6e48d2f1f4e99de7cd15c48ecc7dffe77f792a3b78e' },
  { slot: 'background.loading-region-fire', kind: 'image', assetId: 'HANDOVER-LOADING-FIRE', role: 'loading-concept', region: 'fire', runtimeEligible: true, uri: 'backgrounds/region-fire-loading.webp', sha256: '72436a757ee539d240aa1aa1a3ba9e45c3433d57e6614a23a9eeb2918dd8bfba' },
  { slot: 'background.loading-region-dark', kind: 'image', assetId: 'HANDOVER-LOADING-DARK', role: 'loading-concept', region: 'dark', runtimeEligible: true, uri: 'backgrounds/region-dark-loading.webp', sha256: '002ae1924b5d0f01f4dddb45293f577f7920345fe173577b0fcc19e513ce0cdc' },
  { slot: 'background.loading-wind-artwork', kind: 'image', assetId: 'HANDOVER-LOADING-WIND-ARTWORK', role: 'loading-concept', region: 'wind', runtimeEligible: true, uri: 'backgrounds/loading-wind-artwork.webp', sha256: '8c706a700a6b7b528be98b6b6827b32ef1c42eef9c51488fd475aee0263f60c0' },
  { slot: 'background.training-yard-concept', kind: 'image', assetId: 'HANDOVER-TRAINING-YARD', role: 'loading-concept', region: 'training', runtimeEligible: true, uri: 'backgrounds/training-yard.webp', sha256: '541c67ffcd0d83197cafa84b5a56cceb7cc61bdd64d1177c6bb59b5e18e66a09' },
  { slot: 'background.five-regions-concept', kind: 'image', assetId: 'HANDOVER-FIVE-REGIONS', role: 'loading-concept', region: 'whole', runtimeEligible: true, uri: 'backgrounds/five-regions-artwork.webp', sha256: '0e175434155ed8b14ab7ec35d6781351df333ad48de746da1aaafddb44380869' },
  { slot: 'background.title-menu-handover', kind: 'image', assetId: 'HANDOVER-TITLE-MENU-BG', role: 'title', region: 'whole', runtimeEligible: true, uri: 'backgrounds/title-menu-background.webp', sha256: 'b12ae331c4d2facb940deb915af2c525bc456465bb59bdd724dc6fef32e9d1f9' },
  { slot: 'concept.items-icons-sheet', kind: 'image', assetId: 'HANDOVER-ITEMS-ICONS', role: 'concept-items', region: null, runtimeEligible: true, uri: 'assets/items-icons-sheet.webp', sha256: '785196ffbe8fb3074ab2f005683911688a211b451d2c7fda11eab21caaff7eb0' },
];

/** Handover rendition URI only when eligible AND hash-pinned. */
export function handoverMediaUri(slot: string): string | null {
  const entry = HANDOVER_MEDIA_SLOTS.find((s) => s.slot === slot);
  if (!entry || !entry.runtimeEligible || !SHA256_PATTERN.test(entry.sha256)) return null;
  if (!/^(?:backgrounds|assets)\/[a-z0-9][a-z0-9._/-]*\.(?:png|webp|jpe?g)$/i.test(entry.uri) || entry.uri.split('/').includes('..')) return null;
  return entry.uri;
}
export const NAV_MAP_REGIONS = ['whole', 'wind', 'water', 'earth', 'fire', 'dark', 'exact'] as const;
export type NavMapRegion = typeof NAV_MAP_REGIONS[number];
/** Exact Blueprint A navigation slot per region (Dark = region, not domain). */
export function navMapSlot(region: string): string {
  return NAV_MAP_REGIONS.includes(region as NavMapRegion) ? `map.blueprint-a-${region}` : 'map.blueprint-a-whole';
}
export const REGION_LOADING_REGIONS = ['wind', 'water', 'earth', 'fire', 'dark'] as const;
/** AI region loading-concept slot; unknown regions use five-regions art. */
export function regionLoadingSlot(region: string): string {
  return (REGION_LOADING_REGIONS as readonly string[]).includes(region)
    ? `background.loading-region-${region}` : 'background.five-regions-concept';
}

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
  mode: 'video' | 'fallback' | 'static' | null;
  reason: 'already-seen' | 'reduced-motion' | 'data-saver' | 'low-power' | 'rendition-eligible' | 'no-eligible-rendition';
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
  lowPower = false,
}: {
  videoUri?: string | null;
  reducedMotion?: boolean;
  saveData?: boolean;
  effectiveType?: string;
  alreadySeen?: boolean;
  lowPower?: boolean;
} = {}): StartupOverlayModel {
  if (alreadySeen) return { show: false, mode: null, reason: 'already-seen' };
  // Reduced-motion / data-saver / low-power: brief static logo, no video.
  if (reducedMotion) return { show: true, mode: 'static', reason: 'reduced-motion' };
  if (saveData || /(^|-)2g$/.test(effectiveType)) return { show: true, mode: 'static', reason: 'data-saver' };
  if (lowPower) return { show: true, mode: 'static', reason: 'low-power' };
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

export type TouchControlMode = 'auto' | 'on' | 'off';

/**
 * Transient offline-mod overlay (hostLinks.applyModToSettings): the
 * settings object in memory carries mod values plus the pre-mod base
 * snapshot of every touched key. saveSettings persists ONLY the base
 * values (persistableSettings), so a mod patch is never written to
 * storage and a reload always starts from the player's own settings.
 */
export interface ModSettingsOverlay {
  base: Partial<Omit<PresentationSettings, 'modOverlay'>>;
  appliedTweaks: string[];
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
  /** Touch controls layout (TouchControls.tsx), like the 3D game. */
  touchControls: TouchControlMode;
  touchScale: number; // 0.8..1.3
  touchOpacity: number; // 0.4..1
  touchLeftHanded: boolean;
  /** Ported from 3D settings.js (parity 2026-12-15). */
  invertY: boolean;
  quality: QualityProfileName;
  dayNight: DayNightMode;
  weatherEffects: WeatherEffectsMode;
  /** FPS options (platinum 2026-12-15): cap, counter, render scale. */
  fpsCap: FpsCap;
  showFpsCounter: boolean;
  renderScale: number;
  /** Third-person camera distance/FOV (Studio mod camera.* tweaks land here). */
  cameraDistance: number; // 3.5..11
  cameraFov: number; // 45..80
  /** In-memory only; stripped by sanitize/persistableSettings. */
  modOverlay?: ModSettingsOverlay;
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
  touchControls: 'auto',
  touchScale: 1,
  touchOpacity: 1,
  touchLeftHanded: false,
  invertY: DEFAULT_PORTED_SETTINGS.invertY,
  quality: DEFAULT_PORTED_SETTINGS.quality,
  dayNight: DEFAULT_PORTED_SETTINGS.dayNight,
  weatherEffects: DEFAULT_PORTED_SETTINGS.weatherEffects,
  fpsCap: DEFAULT_FPS_SETTINGS.fpsCap,
  showFpsCounter: DEFAULT_FPS_SETTINGS.showFpsCounter,
  renderScale: DEFAULT_FPS_SETTINGS.renderScale,
  cameraDistance: 6.2,
  cameraFov: 60,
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
    touchControls: r.touchControls === 'on' || r.touchControls === 'off' ? r.touchControls : 'auto',
    touchScale: clampFinite(r.touchScale, DEFAULT_SETTINGS.touchScale, 0.8, 1.3),
    touchOpacity: clampFinite(r.touchOpacity, DEFAULT_SETTINGS.touchOpacity, 0.4, 1),
    touchLeftHanded: r.touchLeftHanded === true,
    ...sanitizePortedSettings(r),
    ...(() => { const f = sanitizeFpsSettings(r); return { fpsCap: f.fpsCap, showFpsCounter: f.showFpsCounter, renderScale: f.renderScale }; })(),
    cameraDistance: clampFinite(r.cameraDistance, DEFAULT_SETTINGS.cameraDistance, 3.5, 11),
    cameraFov: clampFinite(r.cameraFov, DEFAULT_SETTINGS.cameraFov, 45, 80),
  };
}

export function effectiveTouchUi(s: PresentationSettings, deviceHasTouch: boolean): boolean {
  if (s.touchControls === 'on') return true;
  if (s.touchControls === 'off') return false;
  return deviceHasTouch;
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
    // First run / pre-FPS-settings save: fields the player has never
    // chosen come from device auto-detect (fastest stable cap/quality/
    // render scale for this hardware), per-field so a saved quality is
    // never overridden by a missing cap. Without this the engine's own
    // auto-detect was immediately overwritten by plain defaults from App.
    if (stored.fpsCap === undefined || stored.renderScale === undefined
      || stored.quality === undefined) {
      const detected = autoDetectFpsSettings(collectDeviceSpecHints());
      if (stored.fpsCap === undefined) settings.fpsCap = detected.fpsCap;
      if (stored.renderScale === undefined) settings.renderScale = detected.renderScale;
      if (stored.quality === undefined) settings.quality = detected.quality;
    }
    return settings;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Settings as they may be persisted: overlay keys revert to base. */
export function persistableSettings(s: PresentationSettings): PresentationSettings {
  if (!s.modOverlay) return sanitizeSettings(s);
  return sanitizeSettings({ ...s, ...s.modOverlay.base, modOverlay: undefined });
}

export function saveSettings(s: PresentationSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(persistableSettings(s)));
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

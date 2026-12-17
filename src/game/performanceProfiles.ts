// Quality profiles, frame governor and device detection, ported from the
// 3D game's src/performance.js + src/device.js, plus the donor settings
// fields this game was missing (invertY / quality / dayNight /
// weatherEffects from src/settings.js). Pure and DOM-free so it is
// unit-testable; the coordinator wires it into presentation.ts settings,
// the renderer pixel ratio, and the render loop (see port report).
//
// Two jobs, as in the donor:
//  1. Cap the renderer's pixel ratio by a total-pixel budget, not just a
//     ratio cap — a 4K display at ratio 1.5 is ~12M pixels/frame, far more
//     than a phone at the same ratio.
//  2. Adaptive dynamic resolution: if frames consistently miss the target,
//     step the render scale down (and back up with headroom), with
//     hysteresis and a cooldown so it never oscillates visibly.

export type QualityProfileName = 'performance' | 'balanced' | 'sharp' | 'cinematic';

export interface QualityProfile {
  maxRatio: number;
  maxPixels: number;
  minScale: number;
}

export const QUALITY_PROFILES: Readonly<Record<QualityProfileName, Readonly<QualityProfile>>> =
  Object.freeze({
    performance: Object.freeze({ maxRatio: 1, maxPixels: 1_150_000, minScale: 0.6 }),
    balanced: Object.freeze({ maxRatio: 1.5, maxPixels: 2_600_000, minScale: 0.65 }),
    sharp: Object.freeze({ maxRatio: 2, maxPixels: 4_200_000, minScale: 0.7 }),
    cinematic: Object.freeze({ maxRatio: 2, maxPixels: 5_200_000, minScale: 0.55 }),
  });

export const QUALITY_PROFILE_NAMES = Object.freeze(
  Object.keys(QUALITY_PROFILES) as QualityProfileName[],
);

export function isQualityProfileName(value: unknown): value is QualityProfileName {
  return value === 'performance' || value === 'balanced' || value === 'sharp' || value === 'cinematic';
}

export function qualityProfile(name: unknown): Readonly<QualityProfile> {
  return isQualityProfileName(name) ? QUALITY_PROFILES[name] : QUALITY_PROFILES.balanced;
}

/**
 * Effective pixel ratio for a quality tier on a given viewport.
 * Never below 0.5 (readability floor) and never above the tier cap.
 * Note the floor can exceed the pixel budget on huge viewports — that is
 * the donor behaviour and keeps text legible.
 */
export function pixelRatioForQuality(
  name: unknown,
  devicePixelRatio = 1,
  width = 0,
  height = 0,
): number {
  const profile = qualityProfile(name);
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  let ratio = Math.min(dpr, profile.maxRatio);
  const cssPixels = Math.max(0, width) * Math.max(0, height);
  if (cssPixels > 0) {
    const budgetRatio = Math.sqrt(profile.maxPixels / cssPixels);
    ratio = Math.min(ratio, budgetRatio);
  }
  return Math.max(0.5, Math.round(ratio * 100) / 100);
}

/** Tier ratio after the frame governor's dynamic scale (0.4..1). */
export function governedPixelRatio(
  name: unknown,
  devicePixelRatio: number,
  width: number,
  height: number,
  governorScale: number,
): number {
  const scale = Number.isFinite(governorScale)
    ? Math.min(1, Math.max(0.4, governorScale))
    : 1;
  const base = pixelRatioForQuality(name, devicePixelRatio, width, height);
  return Math.max(0.5, Math.round(base * scale * 100) / 100);
}

export interface FrameGovernorOptions {
  targetMs?: number;
  minScale?: number;
  step?: number;
  cooldownMs?: number;
  slowFramesToDrop?: number;
  fastFramesToRaise?: number;
}

export interface FrameGovernor {
  readonly scale: number;
  readonly emaMs: number;
  reset(nextMinScale?: number): number;
  sample(frameMs: number, nowMs?: number): number;
}

/**
 * Adaptive render-scale governor. sample(frameMs, nowMs) returns the scale
 * to use (1 = full tier ratio). It only changes scale after sustained
 * evidence, at most once per cooldown window, and ignores pauses (tab
 * switch, GC hitch, breakpoint) so a single long frame never drops
 * resolution. Pass a monotonic clock (performance.now()) as nowMs.
 */
export function createFrameGovernor({
  targetMs = 1000 / 60,
  minScale = 0.65,
  step = 0.1,
  cooldownMs = 1500,
  slowFramesToDrop = 45,
  fastFramesToRaise = 240,
}: FrameGovernorOptions = {}): FrameGovernor {
  let scale = 1;
  let slowStreak = 0;
  let fastStreak = 0;
  let probeStreak = 0;
  let lastChangeAt = -Infinity;
  let emaMs = targetMs;

  return {
    get scale() { return scale; },
    get emaMs() { return emaMs; },
    reset(nextMinScale?: number) {
      if (typeof nextMinScale === 'number' && Number.isFinite(nextMinScale)) {
        minScale = Math.min(1, Math.max(0.4, nextMinScale));
      }
      scale = 1;
      slowStreak = 0;
      fastStreak = 0;
      probeStreak = 0;
      lastChangeAt = -Infinity;
      emaMs = targetMs;
      return scale;
    },
    sample(frameMs: number, nowMs = 0) {
      if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) return scale;
      emaMs = emaMs * 0.92 + frameMs * 0.08;
      // Display-bound guard: a 90/120 cap on a 60Hz panel (or any cap
      // above refresh) presents at the vsync interval, not the cap
      // interval. Judging that as "slow" crushed resolution + bloom
      // for a display limit quality shedding cannot beat. A stable
      // vsync interval above the target becomes the budget.
      let budgetMs = targetMs;
      for (const interval of [1000 / 120, 1000 / 90, 1000 / 60]) {
        if (interval > budgetMs && emaMs <= interval * 1.08) budgetMs = interval;
      }
      if (emaMs > budgetMs * 1.18) { slowStreak += 1; fastStreak = 0; probeStreak = 0; }
      else if (emaMs < budgetMs * 0.82) { fastStreak += 1; slowStreak = 0; probeStreak = 0; }
      // Vsync-bound recovery probe: at exactly the budget (60 cap on a
      // 60Hz panel) frames can never read "fast" (<0.82x budget), so a
      // shed scale was previously stuck until reload. Sustained
      // on-budget frames probe one step back up, much slower than the
      // fast path so quality cannot oscillate visibly.
      else if (emaMs <= budgetMs * 1.02) { probeStreak += 1; slowStreak = 0; fastStreak = 0; }
      else { slowStreak = 0; fastStreak = 0; probeStreak = 0; }

      const cooled = nowMs - lastChangeAt >= cooldownMs;
      if (cooled && slowStreak >= slowFramesToDrop && scale > minScale) {
        scale = Math.max(minScale, Math.round((scale - step) * 100) / 100);
        slowStreak = 0;
        probeStreak = 0;
        lastChangeAt = nowMs;
      } else if (cooled && scale < 1
        && (fastStreak >= fastFramesToRaise || probeStreak >= fastFramesToRaise * 3)) {
        scale = Math.min(1, Math.round((scale + step) * 100) / 100);
        fastStreak = 0;
        probeStreak = 0;
        lastChangeAt = nowMs;
      }
      return scale;
    },
  };
}

// --- Device detection (donor src/device.js) --------------------------------
// Pure device hints so the input layer and tests do not depend on a browser.
// Modern iPadOS reports a Macintosh user agent, so touch points + coarse
// pointer are the reliable signals.

export interface TouchCapabilityHints {
  maxTouchPoints?: number;
  hasTouchStart?: boolean;
  coarsePointer?: boolean;
  anyCoarsePointer?: boolean;
  userAgent?: string;
  platform?: string;
}

export function detectTouchCapability({
  maxTouchPoints = 0,
  hasTouchStart = false,
  coarsePointer = false,
  anyCoarsePointer = false,
  userAgent = '',
  platform = '',
}: TouchCapabilityHints = {}): boolean {
  const points = Math.max(0, Number(maxTouchPoints) || 0);
  const ua = String(userAgent || '');
  const plat = String(platform || '');
  const ipadOS = /Macintosh|MacIntel/i.test(`${ua} ${plat}`) && points > 1;
  const handheld = /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle/i.test(ua);
  const coarse = coarsePointer === true || anyCoarsePointer === true;
  const touchSignal = points > 0 || hasTouchStart === true;
  return touchSignal && (handheld || ipadOS || coarse);
}

export function isStandaloneDisplay({
  standalone = false,
  displayModeStandalone = false,
}: { standalone?: boolean; displayModeStandalone?: boolean } = {}): boolean {
  return standalone === true || displayModeStandalone === true;
}

export interface DeviceQualityHints {
  touch?: boolean;
  hardwareConcurrency?: number;
  /** navigator.deviceMemory (GiB, Chromium only). */
  deviceMemory?: number;
  saveData?: boolean;
  effectiveType?: string;
  softwareGl?: boolean;
}

/**
 * First-run quality suggestion only — never override a saved player choice.
 * Conservative: anything constrained lands on performance, only a clearly
 * capable non-touch device starts on sharp, everything else balanced.
 */
export function suggestedQualityForDevice(hints: DeviceQualityHints = {}): QualityProfileName {
  const cores = Number(hints.hardwareConcurrency) || 0;
  const memory = Number(hints.deviceMemory) || 0;
  if (
    hints.softwareGl === true
    || hints.saveData === true
    || /(^|-)2g$/.test(String(hints.effectiveType || ''))
    || (memory > 0 && memory <= 2)
    || (cores > 0 && cores <= 2)
  ) {
    return 'performance';
  }
  if (hints.touch !== true && cores >= 8 && (memory === 0 || memory >= 8)) return 'sharp';
  return 'balanced';
}

// --- Ported settings fields (donor src/settings.js) -------------------------
// presentation.ts PresentationSettings lacks these four; the coordinator
// adds them using these types/defaults/sanitiser so old saves migrate to
// the defaults below (donor defaults, unchanged).

export type DayNightMode = 'cycle' | 'day' | 'dusk' | 'night';
export type WeatherEffectsMode = 'auto' | 'full' | 'reduced' | 'off';

export const DAY_NIGHT_MODES: readonly DayNightMode[] = Object.freeze(
  ['cycle', 'day', 'dusk', 'night'],
);
export const WEATHER_EFFECT_MODES: readonly WeatherEffectsMode[] = Object.freeze(
  ['auto', 'full', 'reduced', 'off'],
);

export interface PortedSettingsFields {
  /** Invert vertical look (mouse + right stick). */
  invertY: boolean;
  quality: QualityProfileName;
  dayNight: DayNightMode;
  weatherEffects: WeatherEffectsMode;
}

export const DEFAULT_PORTED_SETTINGS: Readonly<PortedSettingsFields> = Object.freeze({
  invertY: false,
  quality: 'balanced',
  dayNight: 'cycle',
  weatherEffects: 'auto',
});

export function sanitizePortedSettings(raw: unknown): PortedSettingsFields {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    invertY: r.invertY === true || r.invertY === 'true',
    quality: isQualityProfileName(r.quality) ? r.quality : DEFAULT_PORTED_SETTINGS.quality,
    dayNight: (DAY_NIGHT_MODES as readonly unknown[]).includes(r.dayNight)
      ? (r.dayNight as DayNightMode)
      : DEFAULT_PORTED_SETTINGS.dayNight,
    weatherEffects: (WEATHER_EFFECT_MODES as readonly unknown[]).includes(r.weatherEffects)
      ? (r.weatherEffects as WeatherEffectsMode)
      : DEFAULT_PORTED_SETTINGS.weatherEffects,
  };
}

// Visual-overhaul governor plans (shared with legacy 3D): post tiers,
// shadow tiers, density budgets and the mobile shed decision live in
// visualOverhaul.ts so both games shed in the same order.
export {
  POST_TIERS, GOVERNOR_SHED_ORDER, densityBudgetFor, instanceChunkPlan,
  lodVisibleAt, mobileGovernorPlan, postTierFor, shadowTierFor,
} from './visualOverhaul';

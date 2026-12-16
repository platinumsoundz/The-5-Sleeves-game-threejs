// FPS cap / counter / quality / render-scale settings, built on
// performanceProfiles.ts (quality tiers, pixel-budget ratios, frame
// governor, device hints — ported from the 3D donor). This module adds the
// player-facing options layer platinum asked for 2026-12-15: cap
// 30/60/90/120/unlimited, FPS counter toggle, quality preset, render scale
// 0.5–1.0, and a device-spec auto-detect default that favours the fastest
// *stable* frame rate over a hot, throttling unlimited one.
//
// Pure + storage-injected (same pattern as bindings.ts) so it is
// unit-testable without a browser. Wired 2026-12-15: PresentationPanel
// rows + auto-detect button, App pushes settings into the engine, and
// FiveSleevesEngine paces its loop, applies effectivePixelRatio with the
// frame governor, and renders the measured counter overlay. Contract:
//   - each rAF tick: if (!shouldRenderFrame(settings.fpsCap, last, now))
//     { request next frame; return; }  (still poll input if desired)
//   - renderer.setPixelRatio(effectivePixelRatio(settings, dpr, w, h,
//     governor.scale)) on resize / settings change / governor change
//   - counter overlay: feed rendered-frame timestamps to createFpsCounter

import {
  governedPixelRatio,
  isQualityProfileName,
  suggestedQualityForDevice,
  type DeviceQualityHints,
  type QualityProfileName,
} from './performanceProfiles';

import { readUnifiedSection, writeUnifiedSection } from './unifiedStore';

/** Legacy key; FPS settings now live in the unified store
 *  (sections.settings.fps) and migrate from this key once. The
 *  presentation settings section also carries fpsCap/showFpsCounter/
 *  renderScale for the settings UI; this section is the standalone
 *  FPS record the engine-side loader reads. */
export const FPS_SETTINGS_KEY = 'sleeves-threejs.fps.v1';

export const FPS_CAPS = [30, 60, 90, 120, 'unlimited'] as const;
export type FpsCap = (typeof FPS_CAPS)[number];

export const FPS_CAP_OPTIONS: readonly { value: FpsCap; label: string }[] = Object.freeze([
  { value: 30, label: '30 FPS (battery saver)' },
  { value: 60, label: '60 FPS (smooth)' },
  { value: 90, label: '90 FPS (high refresh)' },
  { value: 120, label: '120 FPS (high refresh)' },
  { value: 'unlimited', label: 'Unlimited (display max)' },
]);

export const QUALITY_OPTIONS: readonly { value: QualityProfileName; label: string }[] =
  Object.freeze([
    { value: 'performance', label: 'Performance (fastest)' },
    { value: 'balanced', label: 'Balanced' },
    { value: 'sharp', label: 'Sharp (best picture)' },
  ]);

export const RENDER_SCALE_MIN = 0.5;
export const RENDER_SCALE_MAX = 1;

export interface FpsSettings {
  fpsCap: FpsCap;
  showFpsCounter: boolean;
  quality: QualityProfileName;
  /** Multiplier on the quality tier's pixel ratio, 0.5–1.0. */
  renderScale: number;
}

export const DEFAULT_FPS_SETTINGS: Readonly<FpsSettings> = Object.freeze({
  fpsCap: 60,
  showFpsCounter: false,
  quality: 'balanced',
  renderScale: 1,
});

export interface FpsSettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?: (key: string) => void;
}

export function isFpsCap(value: unknown): value is FpsCap {
  return value === 'unlimited' || value === 30 || value === 60 || value === 90 || value === 120;
}

function sanitizeCap(value: unknown): FpsCap {
  if (isFpsCap(value)) return value;
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'unlimited' || value.toLowerCase() === 'off') return 'unlimited';
    const n = Number(value);
    if (isFpsCap(n)) return n;
  }
  return DEFAULT_FPS_SETTINGS.fpsCap;
}

export function sanitizeRenderScale(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return DEFAULT_FPS_SETTINGS.renderScale;
  return Math.round(Math.min(RENDER_SCALE_MAX, Math.max(RENDER_SCALE_MIN, n)) * 100) / 100;
}

/** Coerce any persisted/corrupt value into complete, in-range settings. */
export function sanitizeFpsSettings(raw: unknown): FpsSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    fpsCap: sanitizeCap(r.fpsCap),
    showFpsCounter: r.showFpsCounter === true || r.showFpsCounter === 'true',
    quality: isQualityProfileName(r.quality) ? r.quality : DEFAULT_FPS_SETTINGS.quality,
    renderScale: sanitizeRenderScale(r.renderScale),
  };
}

// Last section revision seen per storage (see presentation.ts).
const fpsRevisionSeen = new WeakMap<object, number>();

export function loadFpsSettings(
  storage: FpsSettingsStorage | null | undefined,
  hints?: DeviceSpecHints,
): FpsSettings {
  const read = readUnifiedSection(storage, 'settings.fps');
  if (read.data !== null && read.data !== undefined
    && read.status !== 'corrupt' && read.status !== 'future-version') {
    const settings = sanitizeFpsSettings(read.data);
    let revision = read.revision;
    if (read.source === 'legacy') {
      const migrated = writeUnifiedSection(
        storage, 'settings.fps', settings, { baseRevision: 0 });
      if (migrated.ok) revision = migrated.revision;
    }
    if (storage) fpsRevisionSeen.set(storage, revision);
    return settings;
  }
  // First run (nothing saved) or fail-closed corrupt/future document:
  // device-spec auto-detect when hints are supplied, plain defaults
  // otherwise. A saved player choice always wins over auto-detect.
  return hints ? autoDetectFpsSettings(hints) : { ...DEFAULT_FPS_SETTINGS };
}

/**
 * Persist FPS settings into the unified store; an older-revision copy
 * never overwrites a newer write (stored settings returned instead).
 * Blocked/full storage must never block play.
 */
export function saveFpsSettings(
  storage: FpsSettingsStorage | null | undefined,
  settings: unknown,
  options: { baseRevision?: number } = {},
): FpsSettings {
  const safe = sanitizeFpsSettings(settings);
  const baseRevision = options.baseRevision
    ?? (storage ? fpsRevisionSeen.get(storage) : undefined);
  const result = writeUnifiedSection(storage, 'settings.fps', safe, {
    baseRevision,
  });
  if (result.ok) {
    if (storage) fpsRevisionSeen.set(storage, result.revision);
    return safe;
  }
  if (result.reason === 'stale-revision' || result.reason === 'older-timestamp') {
    if (storage) fpsRevisionSeen.set(storage, result.revision);
    return sanitizeFpsSettings(result.data);
  }
  return safe;
}

// --- Device-spec auto-detect -------------------------------------------------
// Extends the sibling slice's DeviceQualityHints with the signals that
// decide a frame cap: mobile/touch (thermal + battery), display refresh,
// and software GL (SwiftShader/llvmpipe — the engine already detects this).

export interface DeviceSpecHints extends DeviceQualityHints {
  /** navigator.userAgentData?.mobile, or a handheld UA. */
  mobile?: boolean;
  /** Measured/known display refresh in Hz, if the caller probed it. */
  refreshRateHz?: number;
}

/** Highest cap that is stable on this display: never cap above refresh. */
export function capForRefreshRate(refreshRateHz: unknown): FpsCap {
  const hz = typeof refreshRateHz === 'number' && Number.isFinite(refreshRateHz)
    ? refreshRateHz
    : 0;
  if (hz >= 110) return 120;
  if (hz >= 80) return 90;
  return 60; // unknown / 60 Hz / below: 60 is the stable default
}

/**
 * First-run default only — never override a saved player choice.
 * Constrained devices (software GL, ≤2 cores, ≤2 GiB, data-saver, 2G) get
 * 30 FPS + performance quality + 0.6 render scale so frames are even
 * instead of juddering at an unreachable 60. Phones/tablets cap at 60
 * (thermal/battery) with balanced quality unless clearly high-end.
 * Desktops follow the display refresh (unknown refresh on a strong
 * desktop defaults to 120; rAF still paces to the real display, so a
 * 60 Hz screen simply renders at 60).
 */
export function autoDetectFpsSettings(hints: DeviceSpecHints = {}): FpsSettings {
  const quality = suggestedQualityForDevice(hints);
  const cores = Number(hints.hardwareConcurrency) || 0;
  const memory = Number(hints.deviceMemory) || 0;
  const constrained = quality === 'performance';
  const handheld = hints.mobile === true || hints.touch === true;

  if (constrained) {
    return { fpsCap: 30, showFpsCounter: false, quality, renderScale: 0.6 };
  }
  if (handheld) {
    const highEnd = cores >= 8 && (memory === 0 || memory >= 6);
    return {
      fpsCap: 60,
      showFpsCounter: false,
      quality: highEnd ? 'balanced' : quality,
      renderScale: highEnd ? 0.9 : 0.8,
    };
  }
  const strongDesktop = cores >= 8 && (memory === 0 || memory >= 8);
  return {
    fpsCap: hints.refreshRateHz ? capForRefreshRate(hints.refreshRateHz)
      : strongDesktop ? 120 : 60,
    showFpsCounter: false,
    quality,
    renderScale: 1,
  };
}

// --- Frame pacing (pure) -----------------------------------------------------

/** Minimum ms between rendered frames; 0 = unlimited. */
export function frameIntervalMs(cap: FpsCap): number {
  return cap === 'unlimited' ? 0 : 1000 / cap;
}

/**
 * Should this rAF tick render? 0.5 ms tolerance absorbs rAF timestamp
 * jitter so e.g. a 60 cap on a 120 Hz display renders every other tick
 * (16.66 ms apart vs a 16.667 ms interval) instead of every third.
 * A non-positive lastRenderMs means "nothing rendered yet" → render.
 * Clock going backwards (tab restore) also renders rather than freezing.
 */
export function shouldRenderFrame(cap: FpsCap, lastRenderMs: number, nowMs: number): boolean {
  if (cap === 'unlimited') return true;
  if (!Number.isFinite(nowMs)) return false;
  if (!Number.isFinite(lastRenderMs) || lastRenderMs <= 0 || nowMs < lastRenderMs) return true;
  return nowMs - lastRenderMs >= frameIntervalMs(cap) - 0.5;
}

/** Ms to wait before the next frame is due (0 = render now). */
export function nextFrameDelayMs(cap: FpsCap, lastRenderMs: number, nowMs: number): number {
  if (shouldRenderFrame(cap, lastRenderMs, nowMs)) return 0;
  return Math.max(0, Math.round((frameIntervalMs(cap) - (nowMs - lastRenderMs)) * 100) / 100);
}

// --- FPS counter (pure) ------------------------------------------------------

export interface FpsCounter {
  /** Feed each *rendered* frame's timestamp; returns current FPS. */
  sample(nowMs: number): number;
  readonly fps: number;
  reset(): void;
}

/** Rolling FPS over a trailing window (default 500 ms), pause-safe. */
export function createFpsCounter(windowMs = 500): FpsCounter {
  const window = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 500;
  let stamps: number[] = [];
  let current = 0;
  return {
    get fps() { return current; },
    reset() { stamps = []; current = 0; },
    sample(nowMs: number) {
      if (!Number.isFinite(nowMs)) return current;
      // Long gap = pause/tab switch: start a fresh window, don't report ~0.
      if (stamps.length && nowMs - stamps[stamps.length - 1] > 1000) stamps = [];
      stamps.push(nowMs);
      while (stamps.length > 2 && nowMs - stamps[0] > window) stamps.shift();
      if (stamps.length >= 2) {
        const span = nowMs - stamps[0];
        current = span > 0 ? Math.round(((stamps.length - 1) / span) * 1000) : 0;
      }
      return current;
    },
  };
}

// --- Render scale application ------------------------------------------------

/**
 * Final renderer pixel ratio: quality-tier budget ratio × governor scale
 * × the player's render scale, floored at 0.5 for legibility (same floor
 * as performanceProfiles). On a phone (DPR 3, balanced) renderScale 0.5
 * gives 0.75; the floor only binds on already-low ratios.
 */
export function effectivePixelRatio(
  settings: Pick<FpsSettings, 'quality' | 'renderScale'>,
  devicePixelRatio: number,
  width: number,
  height: number,
  governorScale = 1,
): number {
  const base = governedPixelRatio(settings.quality, devicePixelRatio, width, height, governorScale);
  return Math.max(0.5, Math.round(base * sanitizeRenderScale(settings.renderScale) * 100) / 100);
}

// --- Governor target + measured frame stats ----------------------------------

/**
 * Frame-time target (ms) the adaptive governor should sustain for a cap.
 * An explicit 90/120 cap is a promise: the governor works (down to the
 * quality tier's minScale) to hold that interval, not just 60 FPS. A
 * deliberate 30 cap must not read as "slow" and crush resolution.
 * Unlimited aims at a stable 60 — chasing an unbounded rate by dropping
 * resolution would trade picture quality for frames past the display.
 */
export function governorTargetMs(cap: FpsCap): number {
  return cap === 'unlimited' ? 1000 / 60 : 1000 / cap;
}

export interface FrameStats {
  /** Frames in the current window. */
  samples: number;
  avgMs: number;
  p95Ms: number;
  worstMs: number;
  /** FPS implied by the slowest 1% of frames (stutter visibility). */
  onePercentLowFps: number;
}

export interface FrameStatsTracker {
  /** Feed each rendered frame's interval; pauses/corrupt values ignored. */
  sample(frameMs: number): FrameStats;
  readonly stats: FrameStats;
  reset(): void;
}

/**
 * Rolling measured frame-time stats over the last `capacity` rendered
 * frames (default 240 ≈ 4 s at 60 FPS). Pure; the engine feeds it the
 * same frameMs it gives the governor and shows avg/p95 in the counter
 * overlay, so "fastest stable" is measured, not asserted.
 */
export function createFrameStats(capacity = 240): FrameStatsTracker {
  const cap = Number.isFinite(capacity) && capacity >= 10
    ? Math.floor(capacity) : 240;
  let frames: number[] = [];
  const compute = (): FrameStats => {
    if (!frames.length) {
      return { samples: 0, avgMs: 0, p95Ms: 0, worstMs: 0, onePercentLowFps: 0 };
    }
    const sorted = [...frames].sort((a, b) => a - b);
    const avg = frames.reduce((s, v) => s + v, 0) / frames.length;
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    const worstCount = Math.max(1, Math.ceil(sorted.length * 0.01));
    const worstAvg = sorted.slice(-worstCount).reduce((s, v) => s + v, 0) / worstCount;
    const round1 = (v: number) => Math.round(v * 10) / 10;
    return {
      samples: frames.length,
      avgMs: round1(avg),
      p95Ms: round1(p95),
      worstMs: round1(sorted[sorted.length - 1]),
      onePercentLowFps: worstAvg > 0 ? Math.round(1000 / worstAvg) : 0,
    };
  };
  return {
    get stats() { return compute(); },
    reset() { frames = []; },
    sample(frameMs: number) {
      // >250 ms is a pause/tab switch, not a frame (governor agrees).
      if (Number.isFinite(frameMs) && frameMs > 0 && frameMs <= 250) {
        frames.push(frameMs);
        if (frames.length > cap) frames.splice(0, frames.length - cap);
      }
      return compute();
    },
  };
}

/** Best-effort device hints from the live browser (auto-detect button +
 * first-run defaults). Every field is optional; unknown stays unknown. */
export function collectDeviceSpecHints(softwareGl = false): DeviceSpecHints {
  const nav = typeof navigator !== 'undefined' ? navigator as Navigator & {
    deviceMemory?: number;
    userAgentData?: { mobile?: boolean };
    connection?: { saveData?: boolean; effectiveType?: string };
  } : null;
  const touch = typeof window !== 'undefined'
    && (('ontouchstart' in window) || (nav?.maxTouchPoints ?? 0) > 0);
  return {
    touch,
    mobile: nav?.userAgentData?.mobile
      ?? /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent ?? ''),
    hardwareConcurrency: nav?.hardwareConcurrency,
    deviceMemory: nav?.deviceMemory,
    saveData: nav?.connection?.saveData,
    effectiveType: nav?.connection?.effectiveType,
    softwareGl,
  };
}

// Boot preflight + failure-report formatting, ported from the 3D game's
// src/boot.js. The donor interleaved this with its loading-overlay DOM and
// a per-module import preflight (meaningless under Vite's hashed bundle);
// here the checks are pure logic over an injected environment snapshot, so
// they are unit-testable and the coordinator decides how to surface them
// (LoadingScreen / console / copyable report). collectBootSnapshot() is the
// one browser-touching helper and is fully guarded for non-DOM runtimes.

export type BootCheckStatus = 'pass' | 'warn' | 'fail';

export interface BootCheckResult {
  id: string;
  label: string;
  status: BootCheckStatus;
  /** True only for checks the game cannot start without (WebGL). */
  required: boolean;
  detail: string;
}

/** Plain snapshot of the environment; every field optional = unknown. */
export interface BootEnvironmentSnapshot {
  secureContext?: boolean;
  /** Highest WebGL version available: 2, 1, or 0 for none. */
  webglVersion?: 0 | 1 | 2;
  serviceWorkerSupported?: boolean;
  serviceWorkerControlled?: boolean;
  storageWritable?: boolean;
  indexedDbSupported?: boolean;
  audioContextSupported?: boolean;
  gamepadSupported?: boolean;
  online?: boolean;
  standalone?: boolean;
  touch?: boolean;
  devicePixelRatio?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  userAgent?: string;
  language?: string;
  pageUrl?: string;
  connectionEffectiveType?: string;
  connectionSaveData?: boolean;
}

function check(
  id: string,
  label: string,
  status: BootCheckStatus,
  required: boolean,
  detail: string,
): BootCheckResult {
  return { id, label, status, required, detail };
}

/**
 * Preflight checks in display order. Only a confirmed-missing WebGL fails
 * (required); everything else degrades to a warning so a quirky browser
 * still gets to try to play, matching the donor's "never gate startup on
 * the shell cache" stance.
 */
export function runBootPreflight(snapshot: BootEnvironmentSnapshot = {}): BootCheckResult[] {
  const checks: BootCheckResult[] = [];

  if (snapshot.webglVersion === 2) {
    checks.push(check('webgl', 'WebGL', 'pass', true, 'WebGL2 available.'));
  } else if (snapshot.webglVersion === 1) {
    checks.push(check('webgl', 'WebGL', 'warn', true,
      'Only WebGL1 available; the renderer may fall back or fail.'));
  } else if (snapshot.webglVersion === 0) {
    checks.push(check('webgl', 'WebGL', 'fail', true,
      'No WebGL context could be created; the 3D world cannot render.'));
  } else {
    checks.push(check('webgl', 'WebGL', 'warn', true, 'WebGL support not probed.'));
  }

  if (snapshot.secureContext === true) {
    checks.push(check('secure-context', 'Secure context', 'pass', false,
      'HTTPS or localhost; service worker and storage are available.'));
  } else if (snapshot.secureContext === false) {
    checks.push(check('secure-context', 'Secure context', 'warn', false,
      'Not a secure context; offline install and some storage will be unavailable.'));
  } else {
    checks.push(check('secure-context', 'Secure context', 'warn', false, 'Unknown.'));
  }

  if (snapshot.storageWritable === true) {
    checks.push(check('storage', 'Local storage', 'pass', false, 'Saves can persist on this device.'));
  } else if (snapshot.storageWritable === false) {
    checks.push(check('storage', 'Local storage', 'warn', false,
      'Local storage is blocked or full; progress will not persist between visits.'));
  } else {
    checks.push(check('storage', 'Local storage', 'warn', false, 'Not probed.'));
  }

  if (snapshot.serviceWorkerSupported === true) {
    checks.push(check('service-worker', 'Offline shell', 'pass', false,
      snapshot.serviceWorkerControlled
        ? 'Service worker is controlling this page; offline play is ready.'
        : 'Service worker supported; offline shell installs for the next visit.'));
  } else if (snapshot.serviceWorkerSupported === false) {
    checks.push(check('service-worker', 'Offline shell', 'warn', false,
      'Service workers unsupported; the game needs a connection every visit.'));
  } else {
    checks.push(check('service-worker', 'Offline shell', 'warn', false, 'Not probed.'));
  }

  if (snapshot.audioContextSupported === true) {
    checks.push(check('audio', 'Audio', 'pass', false, 'Web Audio available.'));
  } else if (snapshot.audioContextSupported === false) {
    checks.push(check('audio', 'Audio', 'warn', false, 'Web Audio unavailable; the game will be silent.'));
  } else {
    checks.push(check('audio', 'Audio', 'warn', false, 'Not probed.'));
  }

  if (snapshot.online === false) {
    checks.push(check('network', 'Network', 'warn', false,
      'Device reports offline; online modes and first-time downloads will fail.'));
  } else if (snapshot.online === true) {
    const type = snapshot.connectionEffectiveType;
    checks.push(check('network', 'Network', 'pass', false,
      type ? `Online (${type}${snapshot.connectionSaveData ? ', data saver on' : ''}).` : 'Online.'));
  } else {
    checks.push(check('network', 'Network', 'warn', false, 'Unknown.'));
  }

  return checks;
}

export interface BootPreflightSummary {
  /** False only when a required check failed. */
  ok: boolean;
  passed: number;
  warnings: BootCheckResult[];
  failures: BootCheckResult[];
}

export function summarizeBootChecks(checks: readonly BootCheckResult[]): BootPreflightSummary {
  const failures = checks.filter((c) => c.status === 'fail' && c.required);
  return {
    ok: failures.length === 0,
    passed: checks.filter((c) => c.status === 'pass').length,
    warnings: checks.filter((c) => c.status === 'warn'),
    failures,
  };
}

// --- Event log (donor: bootEvents capped at MAX_EVENTS = 100) ---------------

export interface BootEvent {
  time: string;
  type: string;
  message: string;
}

export interface BootEventLog {
  record(type: string, message: string): BootEvent;
  list(): readonly BootEvent[];
}

export const MAX_BOOT_EVENTS = 100;

export function createBootEventLog(
  maxEvents = MAX_BOOT_EVENTS,
  now: () => Date = () => new Date(),
): BootEventLog {
  const cap = Math.max(1, Math.floor(maxEvents) || MAX_BOOT_EVENTS);
  const events: BootEvent[] = [];
  return {
    record(type, message) {
      const event: BootEvent = {
        time: now().toISOString(),
        type: String(type || 'event'),
        message: String(message || 'Unknown error').slice(0, 500),
      };
      events.push(event);
      if (events.length > cap) events.splice(0, events.length - cap);
      return event;
    },
    list() {
      return [...events];
    },
  };
}

// --- Failure report (donor: buildReport / showFailure) ----------------------

export interface BootErrorInfo {
  name: string;
  message: string;
  stack: string;
}

export function bootErrorInfo(error: unknown): BootErrorInfo {
  if (error instanceof Error) {
    return {
      name: error.name || 'Error',
      message: (error.message || 'Startup failed.').slice(0, 1000),
      stack: (error.stack || '').slice(0, 4000),
    };
  }
  if (error && typeof error === 'object') {
    const e = error as { name?: unknown; message?: unknown; stack?: unknown };
    return {
      name: typeof e.name === 'string' && e.name ? e.name : 'Error',
      message: String(e.message || error).slice(0, 1000),
      stack: typeof e.stack === 'string' ? e.stack.slice(0, 4000) : '',
    };
  }
  return { name: 'Error', message: String(error || 'Startup failed.').slice(0, 1000), stack: '' };
}

/** One-line headline for the failure panel, as in the donor's showFailure. */
export function formatBootFailureHeadline(error: unknown, source = 'startup'): string {
  const info = bootErrorInfo(error);
  const failedModule = source.startsWith('module-preflight:')
    ? ` · MODULE ${source.slice('module-preflight:'.length)}`
    : '';
  return `${info.name}: ${info.message.split('\n')[0].slice(0, 220)}${failedModule}`;
}

/** Strip query/hash so a shared report never leaks guild/session params. */
export function sanitisePageUrl(url: string | undefined): string {
  if (!url) return 'unknown';
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return 'unknown';
  }
}

export interface BootFailureReportInput {
  product?: string;
  build?: string;
  snapshot?: BootEnvironmentSnapshot;
  checks?: readonly BootCheckResult[];
  events?: readonly BootEvent[];
  error?: unknown;
  source?: string;
  timestamp?: string;
}

/**
 * Copyable JSON diagnostic report (donor buildReport shape, adapted):
 * product/build, environment, preflight checks, capped event log, and the
 * triggering error when there is one.
 */
export function formatBootFailureReport(input: BootFailureReportInput = {}): string {
  const snapshot = input.snapshot ?? {};
  const report = {
    product: input.product || 'The 5 Sleeves Game (Three.js)',
    build: input.build || 'unknown',
    timestamp: input.timestamp || new Date().toISOString(),
    source: input.source || 'startup',
    error: input.error === undefined ? null : bootErrorInfo(input.error),
    environment: {
      page: sanitisePageUrl(snapshot.pageUrl),
      userAgent: snapshot.userAgent || 'unknown',
      language: snapshot.language || 'unknown',
      online: snapshot.online ?? null,
      connection: snapshot.connectionEffectiveType
        ? {
          effectiveType: snapshot.connectionEffectiveType,
          saveData: snapshot.connectionSaveData ?? null,
        }
        : 'unavailable',
      viewport: snapshot.viewportWidth && snapshot.viewportHeight
        ? `${snapshot.viewportWidth}x${snapshot.viewportHeight}`
        : 'unknown',
      devicePixelRatio: snapshot.devicePixelRatio || 1,
      secureContext: snapshot.secureContext ?? null,
      webglVersion: snapshot.webglVersion ?? null,
      serviceWorker: snapshot.serviceWorkerSupported === undefined
        ? 'unknown'
        : snapshot.serviceWorkerSupported
          ? (snapshot.serviceWorkerControlled ? 'controlled' : 'not-controlled')
          : 'unsupported',
      standalone: snapshot.standalone ?? null,
      touch: snapshot.touch ?? null,
    },
    checks: (input.checks ?? []).map((c) => ({
      id: c.id, status: c.status, required: c.required, detail: c.detail,
    })),
    events: (input.events ?? []).slice(-MAX_BOOT_EVENTS),
  };
  return JSON.stringify(report, null, 2);
}

// --- Browser probe (guarded; returns unknowns outside a DOM) ----------------

interface NavigatorLike {
  userAgent?: string;
  language?: string;
  onLine?: boolean;
  maxTouchPoints?: number;
  serviceWorker?: { controller?: unknown };
  connection?: { effectiveType?: string; saveData?: boolean };
  standalone?: boolean;
}

/**
 * Collect a snapshot from the live browser. WebGL probing creates and
 * immediately releases a throwaway context; pass { probeWebgl: false } if
 * the renderer already knows (then set webglVersion yourself).
 */
export function collectBootSnapshot(options: { probeWebgl?: boolean } = {}): BootEnvironmentSnapshot {
  const snapshot: BootEnvironmentSnapshot = {};
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return snapshot;
  const nav = navigator as NavigatorLike;
  try {
    snapshot.secureContext = window.isSecureContext === true;
    snapshot.userAgent = nav.userAgent;
    snapshot.language = nav.language;
    snapshot.online = nav.onLine;
    snapshot.devicePixelRatio = window.devicePixelRatio || 1;
    snapshot.viewportWidth = window.innerWidth;
    snapshot.viewportHeight = window.innerHeight;
    snapshot.pageUrl = window.location?.href;
    snapshot.touch = (nav.maxTouchPoints ?? 0) > 0;
    snapshot.standalone = nav.standalone === true
      || window.matchMedia?.('(display-mode: standalone)').matches === true;
    snapshot.serviceWorkerSupported = 'serviceWorker' in navigator;
    snapshot.serviceWorkerControlled = Boolean(nav.serviceWorker?.controller);
    snapshot.indexedDbSupported = typeof indexedDB !== 'undefined';
    snapshot.gamepadSupported = typeof navigator.getGamepads === 'function';
    snapshot.audioContextSupported = typeof window.AudioContext !== 'undefined'
      || typeof (window as { webkitAudioContext?: unknown }).webkitAudioContext !== 'undefined';
    if (nav.connection) {
      snapshot.connectionEffectiveType = nav.connection.effectiveType;
      snapshot.connectionSaveData = nav.connection.saveData;
    }
    try {
      const probeKey = '__sleeves_boot_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      snapshot.storageWritable = true;
    } catch {
      snapshot.storageWritable = false;
    }
    if (options.probeWebgl !== false && typeof document !== 'undefined') {
      snapshot.webglVersion = 0;
      const canvas = document.createElement('canvas');
      const gl2 = canvas.getContext('webgl2');
      const gl = gl2 ?? canvas.getContext('webgl');
      if (gl) {
        snapshot.webglVersion = gl2 ? 2 : 1;
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    }
  } catch {
    // A probe failure must never become the boot failure.
  }
  return snapshot;
}

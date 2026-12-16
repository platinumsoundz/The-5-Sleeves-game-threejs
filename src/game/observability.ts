/**
 * Flag-off observability (Sentry errors + PostHog product events) for sleeves-threejs.
 *
 * No SDK dependency and no network traffic by default: both integrations
 * stay completely inert unless their *_ENABLED flag is exactly "true",
 * the public config validates, AND the caller passes consent === true
 * (wire this to the app's privacy/consent state before enabling).
 * Free-tier guardrails: hard per-session cap, scrubbed text, allowlisted
 * scalar properties only, no email/user-id/IP properties, PostHog
 * $geoip_disable, no autocapture/session-replay (not implemented here).
 * Public values only: a Sentry DSN and a PostHog project key (phc_...)
 * are write-only public identifiers. Never put a Sentry auth token or a
 * PostHog personal API key (phx_...) in a VITE_ variable.
 * See docs/OBSERVABILITY-TURN-EMAIL.md for dashboard steps.
 */
export interface ObservabilityConfig {
  app: string;
  sentry: { enabled: boolean; dsn: string | null; envelopeUrl: string | null; environment: string };
  posthog: { enabled: boolean; key: string | null; host: string };
}
type Env = Record<string, string | undefined>;
const POSTHOG_HOSTS = ['https://eu.i.posthog.com', 'https://us.i.posthog.com'];
export const MAX_EVENTS_PER_SESSION = 20;
let sentThisSession = 0;
export function resetObservabilitySessionForTests(): void { sentThisSession = 0; }

/** Parse a Sentry DSN: https://<publicKey>@<host>/<projectId> (EU: *.ingest.de.sentry.io). */
export function parseSentryDsn(dsn: string | undefined): { envelopeUrl: string } | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn.trim());
    if (u.protocol !== 'https:' || !u.username || u.password) return null;
    if (!/(^|\.)ingest(\.[a-z]{2})?\.sentry\.io$/.test(u.hostname)) return null;
    const projectId = u.pathname.replace(/^\//, '');
    if (!/^\d+$/.test(projectId)) return null;
    return { envelopeUrl: `https://${u.hostname}/api/${projectId}/envelope/?sentry_key=${encodeURIComponent(u.username)}&sentry_version=7` };
  } catch { return null; }
}

export function resolveObservability(env: Env, app = 'sleeves-threejs'): ObservabilityConfig {
  const dsn = env.VITE_SENTRY_DSN?.trim() || null;
  const parsed = parseSentryDsn(dsn ?? undefined);
  const key = env.VITE_POSTHOG_KEY?.trim() || null;
  const host = (env.VITE_POSTHOG_HOST?.trim() || 'https://eu.i.posthog.com').replace(/\/$/, '');
  return {
    app,
    sentry: {
      enabled: env.VITE_SENTRY_ENABLED === 'true' && parsed !== null,
      dsn: parsed ? dsn : null,
      envelopeUrl: parsed?.envelopeUrl ?? null,
      environment: (env.VITE_SENTRY_ENVIRONMENT?.trim() || 'production').slice(0, 32),
    },
    posthog: {
      // Project keys are phc_...; a phx_ personal key must never ship.
      enabled: env.VITE_POSTHOG_ENABLED === 'true' && !!key && /^phc_[A-Za-z0-9_-]{10,}$/.test(key) && POSTHOG_HOSTS.includes(host),
      key: key && /^phc_/.test(key) ? key : null,
      host: POSTHOG_HOSTS.includes(host) ? host : 'https://eu.i.posthog.com',
    },
  };
}

/** Strip emails, bearer/JWT-like tokens, URL query strings and long hex. */
export function scrubText(value: unknown, max = 300): string {
  return String(value ?? '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\b(?:Bearer\s+)?[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[token]')
    .replace(/\b(?:sk|re|phx|whsec)_[A-Za-z0-9_-]{8,}\b/g, '[secret]')
    .replace(/([?&][^=\s&]+)=[^\s&]+/g, '$1=[redacted]')
    .replace(/\b[0-9a-f]{32,}\b/gi, '[hex]')
    .slice(0, max);
}

const SAFE_KEY = /^[a-z][a-z0-9_]{0,40}$/;
export function safeProperties(props: Record<string, unknown> = {}): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(props)) {
    if (!SAFE_KEY.test(k) || /email|user|token|password|secret|ip|name|phone/.test(k)) continue;
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[k] = v;
    else if (typeof v === 'string') out[k] = scrubText(v, 120);
  }
  return out;
}

type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body: string; keepalive?: boolean }) => Promise<unknown>;
const defaultFetch: FetchFn = (url, init) => fetch(url, init);
function budget(): boolean { if (sentThisSession >= MAX_EVENTS_PER_SESSION) return false; sentThisSession += 1; return true; }

export function buildSentryEnvelope(cfg: ObservabilityConfig, error: unknown, now = new Date()): string | null {
  if (!cfg.sentry.enabled || !cfg.sentry.dsn) return null;
  const e = error instanceof Error ? error : new Error(scrubText(error));
  const eventId = (globalThis.crypto?.randomUUID?.() ?? `${now.getTime()}`).replace(/-/g, '').padEnd(32, '0').slice(0, 32);
  const event = {
    event_id: eventId, timestamp: now.toISOString(), platform: 'javascript', level: 'error',
    environment: cfg.sentry.environment, logger: cfg.app,
    tags: { app: cfg.app },
    exception: { values: [{ type: scrubText(e.name || 'Error', 80), value: scrubText(e.message) }] },
    // Deliberately no user, request URL/query, breadcrumbs or stack locals.
  };
  return [JSON.stringify({ event_id: eventId, sent_at: now.toISOString(), dsn: cfg.sentry.dsn }),
          JSON.stringify({ type: 'event', length: JSON.stringify(event).length }),
          JSON.stringify(event)].join('\n');
}

export async function captureError(cfg: ObservabilityConfig, error: unknown, opts: { consent: boolean; fetchFn?: FetchFn }): Promise<boolean> {
  const body = opts.consent ? buildSentryEnvelope(cfg, error) : null;
  if (!body || !cfg.sentry.envelopeUrl || !budget()) return false;
  try { await (opts.fetchFn ?? defaultFetch)(cfg.sentry.envelopeUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-sentry-envelope' }, body, keepalive: true }); return true; }
  catch { return false; }
}

export function buildPostHogCapture(cfg: ObservabilityConfig, event: string, props: Record<string, unknown> = {}, distinctId = 'anonymous'): Record<string, unknown> | null {
  if (!cfg.posthog.enabled || !cfg.posthog.key || !/^[a-z][a-z0-9_]{1,60}$/.test(event)) return null;
  return { api_key: cfg.posthog.key, event, distinct_id: scrubText(distinctId, 64) || 'anonymous',
    properties: { ...safeProperties(props), app: cfg.app, $geoip_disable: true, $lib: 'platinum-flag-off' } };
}

export async function captureEvent(cfg: ObservabilityConfig, event: string, props: Record<string, unknown>, opts: { consent: boolean; fetchFn?: FetchFn; distinctId?: string }): Promise<boolean> {
  const payload = opts.consent ? buildPostHogCapture(cfg, event, props, opts.distinctId) : null;
  if (!payload || !budget()) return false;
  try { await (opts.fetchFn ?? defaultFetch)(`${cfg.posthog.host}/capture/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive: true }); return true; }
  catch { return false; }
}

/** Install a window error listener. No-op (returns false) when flag-off. */
export function installObservability(cfg: ObservabilityConfig, consent: () => boolean): boolean {
  if (typeof window === 'undefined' || (!cfg.sentry.enabled && !cfg.posthog.enabled)) return false;
  window.addEventListener('error', (ev) => { void captureError(cfg, ev.error ?? ev.message, { consent: consent() }); });
  window.addEventListener('unhandledrejection', (ev) => { void captureError(cfg, ev.reason, { consent: consent() }); });
  return true;
}

/** ICE servers for peer co-op: STUN-only unless an authenticated
 * Guild/Sanctuary /api/ice-servers endpoint is supplied (ephemeral TURN
 * minted server-side). Null (default) never fetches, never embeds a
 * TURN credential in the static build. */
export async function fetchIceServers(endpoint: string | null, fetchFn: typeof fetch = fetch): Promise<unknown[]> {
  const stun = [{ urls: 'stun:stun.l.google.com:19302' }];
  if (!endpoint || !/^https:\/\//.test(endpoint)) return stun;
  try {
    const res = await fetchFn(endpoint, { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return stun;
    const data = (await res.json()) as { iceServers?: unknown[] };
    return Array.isArray(data.iceServers) && data.iceServers.length ? data.iceServers : stun;
  } catch { return stun; }
}

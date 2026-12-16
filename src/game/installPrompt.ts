// PWA install prompt (the last open row of the PWA/service-worker parity
// line): the manifest + service worker shipped earlier, but nothing ever
// captured `beforeinstallprompt`, so the browser's own mini-infobar was
// the only install path and iOS Safari (which never fires the event) had
// none at all.
//
// Chain: main.tsx calls captureInstallPrompt() before React renders, so
// an early-fired event is not lost; the deferred event is single-use and
// is only ever shown from the player's own tap on the title-screen
// Install button (never an auto-popup/nag). Dismissing the native prompt
// or tapping "Not now" snoozes the offer for 14 days (persisted), an
// `appinstalled` event or standalone display mode hides it for good, and
// iOS Safari gets honest manual Share -> Add to Home Screen steps
// instead of a dead button. Framed (Guild host) play never offers
// install: the host owns that surface.

export const INSTALL_DISMISS_KEY = 'sleeves.installPrompt.dismissedAt';
export const INSTALL_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export interface BeforeInstallPromptEventLike {
  preventDefault(): void;
  prompt(): Promise<void> | void;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

export type InstallOffer = 'prompt' | 'ios-manual' | 'hidden';

export interface InstallOfferInput {
  hasPrompt: boolean;
  standalone: boolean;
  embedded: boolean;
  installed: boolean;
  iosSafari: boolean;
  dismissedAt: number | null;
  nowMs: number;
}

/** Pure offer decision: exactly one surface, fail-closed to hidden. */
export function installOfferView(input: InstallOfferInput): { offer: InstallOffer; reason: string } {
  if (input.installed) return { offer: 'hidden', reason: 'already-installed' };
  if (input.standalone) return { offer: 'hidden', reason: 'standalone-display' };
  if (input.embedded) return { offer: 'hidden', reason: 'guild-host-owns-surface' };
  if (input.dismissedAt !== null
    && Number.isFinite(input.dismissedAt)
    && input.nowMs - input.dismissedAt < INSTALL_SNOOZE_MS
    && input.nowMs >= input.dismissedAt) {
    return { offer: 'hidden', reason: 'snoozed' };
  }
  if (input.hasPrompt) return { offer: 'prompt', reason: 'deferred-prompt-ready' };
  if (input.iosSafari) return { offer: 'ios-manual', reason: 'ios-no-beforeinstallprompt' };
  return { offer: 'hidden', reason: 'browser-has-not-offered-install' };
}

/** iOS/iPadOS Safari only: other iOS browsers cannot Add to Home Screen
 *  the same way, and desktop Safari has no such flow either. */
export function isIosSafari(userAgent: string, maxTouchPoints = 0): boolean {
  const ua = typeof userAgent === 'string' ? userAgent : '';
  const iosDevice = /iPhone|iPad|iPod/.test(ua)
    || (/Macintosh/.test(ua) && maxTouchPoints > 1); // iPadOS desktop UA
  if (!iosDevice) return false;
  if (/CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser/.test(ua)) return false;
  return /Safari/.test(ua);
}

export function parseDismissedAt(raw: string | null): number | null {
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export interface InstallSnapshot {
  hasPrompt: boolean;
  installed: boolean;
  dismissedAt: number | null;
}

let deferred: BeforeInstallPromptEventLike | null = null;
let snapshot: InstallSnapshot = { hasPrompt: false, installed: false, dismissedAt: null };
let captureInstalled = false;
const listeners = new Set<() => void>();

function publish(next: Partial<InstallSnapshot>): void {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

export function subscribeInstallPrompt(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function installSnapshot(): InstallSnapshot {
  return snapshot;
}

interface InstallEventTarget {
  addEventListener(type: string, handler: (event: unknown) => void): void;
}

/** Idempotent early capture; safe to call before React mounts. */
export function captureInstallPrompt(
  target: InstallEventTarget | null = typeof window !== 'undefined' ? window : null,
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): boolean {
  if (!target || captureInstalled) return captureInstalled;
  captureInstalled = true;
  try {
    snapshot = { ...snapshot, dismissedAt: parseDismissedAt(storage?.getItem(INSTALL_DISMISS_KEY) ?? null) };
  } catch { /* storage unavailable: offer simply is not snoozed */ }
  target.addEventListener('beforeinstallprompt', (rawEvent: unknown) => {
    const event = rawEvent as BeforeInstallPromptEventLike;
    // Suppress the browser mini-infobar; the title button is the surface.
    event.preventDefault();
    deferred = event;
    publish({ hasPrompt: true });
  });
  target.addEventListener('appinstalled', () => {
    deferred = null;
    publish({ hasPrompt: false, installed: true });
  });
  return true;
}

export function snoozeInstallOffer(
  nowMs: number,
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): void {
  try { storage?.setItem(INSTALL_DISMISS_KEY, String(nowMs)); } catch { /* non-fatal */ }
  publish({ dismissedAt: nowMs });
}

export type InstallPromptOutcome = 'accepted' | 'dismissed' | 'unavailable';

/** Show the deferred native prompt from the player's tap. The event is
 *  single-use: it is cleared whatever the outcome, so a second tap can
 *  never re-prompt with a spent event. */
export async function promptInstall(
  nowMs: number = Date.now(),
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): Promise<InstallPromptOutcome> {
  const event = deferred;
  if (!event) return 'unavailable';
  deferred = null;
  publish({ hasPrompt: false });
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') {
      publish({ installed: true });
      return 'accepted';
    }
  } catch {
    // A prompt that throws is treated as dismissed, never retried blind.
  }
  snoozeInstallOffer(nowMs, storage);
  return 'dismissed';
}

/** Test seam: inject a fake deferred event without a browser. */
export function __setDeferredForTest(event: BeforeInstallPromptEventLike | null): void {
  deferred = event;
  publish({ hasPrompt: event !== null });
}

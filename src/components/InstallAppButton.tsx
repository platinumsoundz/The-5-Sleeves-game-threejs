import React, { useState, useSyncExternalStore } from 'react';
import { Download, Share, X } from 'lucide-react';
import {
  installOfferView, installSnapshot, isIosSafari, promptInstall,
  snoozeInstallOffer, subscribeInstallPrompt,
} from '../game/installPrompt';
import { isGuildBridgeActive } from '../game/guildBridge';

// Title-screen install offer. Renders nothing unless the browser has
// actually offered install (deferred beforeinstallprompt) or this is
// iOS Safari, where the honest path is manual Share -> Add to Home
// Screen. Never an auto-popup: the native prompt only shows from this
// button's tap, "Not now" snoozes for 14 days, and standalone/installed/
// Guild-framed play hides it entirely (see installPrompt.ts).
export const InstallAppButton: React.FC = () => {
  const snap = useSyncExternalStore(subscribeInstallPrompt, installSnapshot, installSnapshot);
  const [showIosSteps, setShowIosSteps] = useState(false);
  const [busy, setBusy] = useState(false);
  const standalone = typeof window !== 'undefined'
    && (window.matchMedia?.('(display-mode: standalone)').matches === true
      || (window.navigator as { standalone?: boolean }).standalone === true);
  const embedded = typeof window !== 'undefined'
    && (window.self !== window.top || isGuildBridgeActive());
  const { offer } = installOfferView({
    hasPrompt: snap.hasPrompt,
    standalone,
    embedded,
    installed: snap.installed,
    iosSafari: typeof navigator !== 'undefined'
      && isIosSafari(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    dismissedAt: snap.dismissedAt,
    nowMs: Date.now(),
  });
  if (offer === 'hidden') return null;

  const onInstall = async () => {
    if (offer === 'ios-manual') {
      setShowIosSteps((open) => !open);
      return;
    }
    setBusy(true);
    try { await promptInstall(); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-stretch gap-1.5">
        <button
          type="button"
          onClick={onInstall}
          disabled={busy}
          aria-expanded={offer === 'ios-manual' ? showIosSteps : undefined}
          className="sleeves-title-btn sleeves-title-btn-ghost flex-1"
        >
          <Download aria-hidden="true" className="h-5 w-5 shrink-0" />
          {busy ? 'Opening install…' : 'Install app'}
        </button>
        <button
          type="button"
          onClick={() => snoozeInstallOffer(Date.now())}
          aria-label="Not now — hide the install offer for two weeks"
          className="sleeves-title-btn sleeves-title-btn-ghost px-3"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      {offer === 'ios-manual' && showIosSteps && (
        <p className="rounded-lg sleeves-hud-inset-soft px-3 py-2 text-left text-xs leading-relaxed sleeves-hud-text">
          <Share aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
          On iPhone/iPad: tap <strong>Share</strong>, then{' '}
          <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
          The game then opens full-screen from its own icon, offline shell
          included.
        </p>
      )}
    </div>
  );
};

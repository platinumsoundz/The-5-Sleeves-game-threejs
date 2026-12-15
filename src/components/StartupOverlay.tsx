import { useCallback, useEffect, useRef, useState } from 'react';
import {
  STARTUP_FALLBACK_MS,
  STARTUP_SLOT,
  STARTUP_VIDEO_MAX_MS,
  TRANSITION_FADE_MS,
} from '../game/presentation';
import { useFocusTrap } from './accessibility';

// Skippable Platinum Studioz launch overlay (once per session; the
// session/reduced-motion/data-saver decision lives in App via
// startupOverlayModel). Plays the startup rendition only when App passes
// a non-null videoUri — i.e. the slot is runtimeEligible and hash-pinned
// and public/video/platinum-studioz-startup.mp4 is the target. Otherwise
// (and if the file is missing/unplayable) it shows the animated
// logo/text fallback; no placeholder/fake video element is rendered.
export function StartupOverlay({
  mode,
  videoUri,
  onDone,
}: {
  mode: 'video' | 'fallback' | 'static';
  videoUri: string | null;
  onDone: () => void;
}) {
  const [effectiveMode, setEffectiveMode] = useState<'video' | 'fallback' | 'static'>(
    mode === 'video' && videoUri ? 'video' : 'fallback',
  );
  const [leaving, setLeaving] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const skipRef = useRef<HTMLButtonElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const doneRef = useRef(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(rootRef, { initialFocusRef: skipRef });

  const dismiss = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    // Stop fetching the ~2.6 MB rendition the moment the ident is
    // skipped/finished instead of letting it download behind the menu.
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    setLeaving(true);
    window.setTimeout(onDone, TRANSITION_FADE_MS + 60);
  }, [onDone]);

  // Auto-dismiss: fallback ident length, or a hard cap over the video
  // (the video's own `ended` normally dismisses first).
  useEffect(() => {
    const ms = effectiveMode === 'video' ? STARTUP_VIDEO_MAX_MS : effectiveMode === 'static' ? 1200 : STARTUP_FALLBACK_MS;
    const timer = window.setTimeout(dismiss, ms);
    return () => window.clearTimeout(timer);
  }, [effectiveMode, dismiss]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKey, true);
    const padTimer = window.setInterval(() => {
      try {
        const pads = navigator.getGamepads?.() || [];
        if ([...pads].some((pad) => pad?.buttons?.some((b) => b?.pressed))) dismiss();
      } catch { /* other skips still work */ }
    }, 100);
    return () => { window.removeEventListener('keydown', onKey, true); window.clearInterval(padTimer); };
  }, [dismiss]);

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={`sleeves-startup${leaving ? ' sleeves-startup-leaving' : ''}${videoReady ? ' sleeves-startup-has-video' : ''}`}
      data-mode={effectiveMode}
      data-rendition={STARTUP_SLOT.uri}
      role="dialog"
      aria-modal="true"
      aria-label="Platinum Studioz startup. Press Escape or activate Skip to continue."
      onPointerDown={(e) => {
        if (e.target !== skipRef.current) dismiss();
      }}
    >
      {effectiveMode === 'video' && videoUri && (
        <video
          ref={videoRef}
          className="sleeves-startup-video"
          src={videoUri}
          muted
          autoPlay
          playsInline
          preload="auto"
          aria-hidden="true"
          onCanPlay={(e) => {
            setVideoReady(true);
            void e.currentTarget.play().catch(() => setEffectiveMode('fallback'));
          }}
          onEnded={dismiss}
          onError={() => { if (!doneRef.current) setEffectiveMode('fallback'); }}
        />
      )}
      <div className="sleeves-startup-fallback" aria-hidden="true">
        <div className="sleeves-startup-monogram">PS</div>
        <div className="sleeves-startup-wordmark">PLATINUM STUDIOZ</div>
        <div className="sleeves-startup-sub">THE 5 SLEEVES</div>
      </div>
      <button
        ref={skipRef}
        type="button"
        className="sleeves-startup-skip"
        aria-label="Skip Platinum Studioz startup"
        onClick={dismiss}
      >
        SKIP
      </button>
      <div className="sleeves-startup-hint" aria-hidden="true">Ⓐ / ✕ · TAP OR PRESS ANY KEY TO SKIP</div>
    </div>
  );
}

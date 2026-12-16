import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, X } from 'lucide-react';
import {
  formatMediaBytes, LOGO_SLOTS, showcaseModel, SHOWCASE_CUTS, titleLogoModel, titleMediaUri,
  type TitleLogoKind,
} from '../game/titleMedia';
import { useFocusTrap } from './accessibility';
import { useI18n } from '../i18n/i18n';

// Logo 1 on the title screen + the showcase player it opens. Replaces the
// old fixed <img> in index.html, which sat over gameplay/HUD forever,
// ignored reduced-motion/data-saver, used the 2.7 MB APNG for everyone
// and broke under a non-root base path. Decisions live in
// game/titleMedia.ts; this file only renders them.

interface ConnectionHints { saveData: boolean; effectiveType: string }

function connectionHints(): ConnectionHints {
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  return { saveData: conn?.saveData === true, effectiveType: conn?.effectiveType ?? '' };
}

function webmSupported(): boolean {
  try {
    return document.createElement('video').canPlayType('video/webm; codecs="vp9"') !== '';
  } catch {
    return false;
  }
}

const mediaSrc = (uri: string): string => `${import.meta.env.BASE_URL}${uri}`;

/**
 * Animated Logo 1 (WebM alpha loop; APNG only without WebM; static PNG
 * under reduced-motion/data-saver). Decorative: the real <h1> stays in
 * the accessibility tree and reappears visually if every rendition fails
 * (onStatus(false)). Pauses while the tab is hidden.
 */
export const TitleLogo: React.FC<{
  reducedMotion: boolean;
  onStatus: (showing: boolean) => void;
}> = ({ reducedMotion, onStatus }) => {
  const [failed, setFailed] = useState<TitleLogoKind[]>([]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const model = useMemo(
    () => titleLogoModel({ reducedMotion, ...connectionHints(), webmSupported: webmSupported(), failed }),
    [reducedMotion, failed],
  );

  useEffect(() => { onStatus(model.kind !== 'text'); }, [model.kind, onStatus]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onVisibility = () => {
      if (document.hidden) video.pause();
      else void video.play().catch(() => { /* autoplay refusal: poster/static stays */ });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [model.kind, model.uri]);

  if (model.kind === 'text' || !model.uri) return null;
  const fail = () => setFailed((prev) => (prev.includes(model.kind) ? prev : [...prev, model.kind]));
  const className = 'mx-auto w-full max-w-xs max-h-[16dvh] sm:max-w-sm sm:max-h-[22dvh] select-none';
  if (model.kind === 'animated-webm') {
    return (
      <video
        ref={videoRef}
        key={model.uri}
        src={mediaSrc(model.uri)}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
        className={`${className} aspect-video object-contain`}
        onError={fail}
      />
    );
  }
  return (
    <img
      key={model.uri}
      src={mediaSrc(model.uri)}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} object-contain`}
      onError={fail}
    />
  );
};

/**
 * Showcase player: all five cuts, defaulting to the 30s Logo 1 cut.
 * User-initiated only (nothing preloads on the title); data-saver/2g
 * shows the byte cost before any fetch, reduced motion never autoplays.
 * Native controls + focus trap give touch/mouse/keyboard/D-pad; Escape
 * or controller B (synthetic Escape) closes back to the title.
 */
export const ShowcasePlayer: React.FC<{
  reducedMotion: boolean;
  onClose: () => void;
}> = ({ reducedMotion, onClose }) => {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const [cutId, setCutId] = useState<string | null>(null);
  const [dataConfirmed, setDataConfirmed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  useFocusTrap(rootRef, { onEscape: onClose, initialFocusRef: closeRef });

  const model = showcaseModel({ reducedMotion, ...connectionHints(), cutId, dataConfirmed });

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('title.showcase')}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 overflow-y-auto sleeves-hud-inset px-3 py-4"
    >
      <div className="flex w-full max-w-3xl items-center justify-between gap-3">
        <h2 className="text-base font-bold tracking-wide sleeves-hud-text sm:text-lg">
          {t('title.showcase')} · {model.cut.label}
        </h2>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="sleeves-title-btn sleeves-title-btn-ghost !min-h-11 !px-4 !py-2"
        >
          <X aria-hidden="true" className="h-5 w-5" /> {t('common.close')}
        </button>
      </div>

      {model.requiresDataConfirm ? (
        <div className="sleeves-glass mx-auto grid w-full max-w-md gap-3 rounded-xl px-4 py-4 text-center text-sm sleeves-hud-text">
          <p>{t('title.showcaseDataSaver', { size: formatMediaBytes(model.cut.bytes) })}</p>
          <button
            type="button"
            onClick={() => setDataConfirmed(true)}
            className="sleeves-title-btn sleeves-title-btn-primary"
          >
            <Play aria-hidden="true" className="h-5 w-5" /> {t('title.showcasePlayAnyway')}
          </button>
        </div>
      ) : loadFailed || !model.uri ? (
        <p role="alert" className="max-w-md text-center text-sm sleeves-hud-text">
          {t('title.showcaseFailed')}
        </p>
      ) : (
        <video
          key={model.cut.id}
          src={mediaSrc(model.uri)}
          poster={model.posterUri ? mediaSrc(model.posterUri) : undefined}
          controls
          autoPlay={model.autoplay}
          muted
          playsInline
          preload={model.preload}
          aria-label={`${t('title.showcase')}: ${model.cut.label}`}
          className="aspect-video w-full max-w-3xl rounded-xl sleeves-hud-letterbox object-contain"
          onError={() => setLoadFailed(true)}
        />
      )}

      <nav aria-label={t('title.showcaseCuts')} className="flex w-full max-w-3xl flex-wrap justify-center gap-2">
        {SHOWCASE_CUTS.map((cut) => (
          <button
            key={cut.id}
            type="button"
            aria-pressed={cut.id === model.cut.id}
            onClick={() => { setCutId(cut.id); setLoadFailed(false); }}
            className={`sleeves-chip ${cut.id === model.cut.id ? 'sleeves-chip-active' : ''}`}
          >
            {cut.label} · {formatMediaBytes(cut.bytes)}
          </button>
        ))}
      </nav>
      <p className="text-[11px] sleeves-hud-muted">{t('title.showcaseHint')}</p>
    </div>
  );
};

/** Static Logo 1 for the main menu (title owns the animated loop; a
 * second moving logo here would just compete with the mode grid). */
export const MenuLogo: React.FC = () => {
  const [failed, setFailed] = useState(false);
  const uri = titleMediaUri(LOGO_SLOTS.static);
  if (failed || !uri) return null;
  return (
    <img
      src={mediaSrc(uri)}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="pointer-events-none relative z-10 mx-auto max-h-[8dvh] w-auto max-w-[55vw] select-none object-contain sm:max-h-[12dvh]"
      onError={() => setFailed(true)}
    />
  );
};

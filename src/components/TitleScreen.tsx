import React, { useRef } from 'react';
import { Compass, GraduationCap, Play, Settings } from 'lucide-react';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';
import { useI18n } from '../i18n/i18n';
import { ReturnToGuildButton } from './ReturnToGuildButton';

// Title screen (ported from the 3D game's #title): the flow is now
// startup ident -> title -> main menu (mode select), instead of dropping
// straight into the mode grid. CHOOSE MODE opens the existing MainMenu,
// RESUME jumps into Story when a story save exists on this device
// (disabled with a note otherwise, like 3D), HOW TO PLAY reuses the
// existing Tutorial and SETTINGS reuses PresentationPanel — no duplicate
// systems. Daily/seasonal lines are summaries only; claiming still lives
// in the existing Daily/Seasonal panels. Native buttons + the shared
// menu navigation give touch, mouse, WASD/arrows and D-pad + A/B.
interface TitleScreenProps {
  assetsReady: boolean;
  canResume: boolean;
  dailySummary: string;
  seasonalSummary: string;
  onChooseMode: () => void;
  onResume: () => void;
  onHowToPlay: () => void;
  onSettings: () => void;
  /** Save-first Return to Guild (exact-origin bridge; preview otherwise). */
  onReturnToGuild?: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  assetsReady, canResume, dailySummary, seasonalSummary,
  onChooseMode, onResume, onHowToPlay, onSettings, onReturnToGuild,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const chooseRef = useRef<HTMLButtonElement | null>(null);
  // No onEscape: Escape/B on the title does nothing (it is the root screen).
  useFocusTrap(rootRef, { initialFocusRef: chooseRef });
  const { t } = useI18n();
  return (
    <div
      ref={rootRef}
      id="sleeves-title"
      data-menu-root="title"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sleeves-title-heading"
      className="sleeves-shell sleeves-scroll-screen pointer-events-auto fixed inset-0 z-20 flex flex-col overflow-y-auto px-3 py-4 sm:p-6 md:p-10"
    >
      <UnityBackground context="menu" />
      <div className="relative z-10 mx-auto my-auto w-full max-w-xl text-center">
        <div className="sleeves-title-mark" aria-hidden="true">
          <span /><span /><span /><span /><span />
        </div>
        <p className="sleeves-kicker mt-3">{t('title.kicker')}</p>
        <h1 id="sleeves-title-heading" className="sleeves-title mt-1.5 text-3xl font-black text-white sm:text-5xl md:text-6xl">
          THE <span className="text-cyan-300">5</span> SLEEVES
        </h1>
        <p className="mt-2.5 text-xs tracking-wide text-zinc-200 sm:text-sm">{t('title.subtitle')}</p>
        <div className="sleeves-title-divider" aria-hidden="true"><span /></div>

        <nav className="mx-auto mt-5 flex w-full max-w-sm flex-col gap-2.5" aria-label={t('title.actions')}>
          <button ref={chooseRef} type="button" onClick={onChooseMode} className="sleeves-title-btn sleeves-title-btn-primary">
            <Compass aria-hidden="true" className="h-5 w-5 shrink-0" /> {t('title.chooseMode')}
          </button>
          <button
            type="button"
            onClick={onResume}
            disabled={!canResume}
            aria-describedby={canResume ? undefined : 'sleeves-title-resume-note'}
            className="sleeves-title-btn"
          >
            <Play aria-hidden="true" className="h-5 w-5" /> {t('title.resume')}
          </button>
          {!canResume && (
            <p id="sleeves-title-resume-note" className="-mt-1 text-xs text-zinc-300">{t('title.resumeNone')}</p>
          )}
          <button type="button" onClick={onHowToPlay} className="sleeves-title-btn sleeves-title-btn-ghost">
            <GraduationCap aria-hidden="true" className="h-5 w-5" /> {t('title.howToPlay')}
          </button>
          <ReturnToGuildButton onReturn={onReturnToGuild} />
          <button type="button" onClick={onSettings} className="sleeves-title-btn sleeves-title-btn-ghost">
            <Settings aria-hidden="true" className="h-5 w-5" /> {t('common.settings')}
          </button>
        </nav>

        {(dailySummary || seasonalSummary) && (
          <div className="sleeves-glass sleeves-circuit mx-auto mt-6 grid w-full max-w-sm gap-1 rounded-xl px-4 py-3 text-left text-xs text-zinc-200">
            {dailySummary && <p><span aria-hidden="true">☀ </span>{t('common.daily')}: {dailySummary}</p>}
            {seasonalSummary && <p>{seasonalSummary}</p>}
          </div>
        )}

        <p className="mt-6 text-xs text-zinc-300" role="status">
          {assetsReady ? t('menu.assetsReady') : t('menu.assetsLoading')}
        </p>
        <p className="mt-2 text-[11px] text-zinc-400">{t('title.hint')}</p>
      </div>
    </div>
  );
};

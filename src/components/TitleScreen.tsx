import React, { useCallback, useRef, useState } from 'react';
import { Clapperboard, Compass, GraduationCap, Play, Settings, ChevronDown, ChevronUp } from 'lucide-react';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';
import { useI18n } from '../i18n/i18n';
import { ReturnToGuildButton } from './ReturnToGuildButton';
import { ShowcasePlayer, TitleLogo } from './TitleMedia';
import { loadMoralityState, moralityUiView } from '../game/morality';
import { InstallAppButton } from './InstallAppButton';

interface TitleScreenProps {
  assetsReady: boolean;
  canResume: boolean;
  dailySummary: string;
  seasonalSummary: string;
  onChooseMode: () => void;
  onResume: () => void;
  onHowToPlay: () => void;
  onSettings: () => void;
  /** Save-first Return to Guild (exact-origin bridge; standalone opens canonical guild-world.vercel.app). */
  onReturnToGuild?: () => void;
  onOpenTraverse?: () => void;
  /** Effective reduced-motion setting: static Logo 1, no showcase autoplay. */
  reducedMotion?: boolean;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  assetsReady, canResume, dailySummary, seasonalSummary,
  onChooseMode, onResume, onHowToPlay, onSettings, onReturnToGuild, onOpenTraverse, reducedMotion = false,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const chooseRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(rootRef, { initialFocusRef: chooseRef });
  const { t } = useI18n();
  const [logoShowing, setLogoShowing] = useState(true);
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const onLogoStatus = useCallback((showing: boolean) => setLogoShowing(showing), []);
  const [morality] = useState(() => moralityUiView(
    loadMoralityState(typeof localStorage !== 'undefined' ? localStorage : null)));
  const moralityEnding = morality.rows.find((row) => row.id === 'ending')?.value;
  const showMorality = morality.lightDeeds + morality.darkDeeds > 0;
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <div
      ref={rootRef}
      id="sleeves-title"
      data-menu-root="title"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sleeves-title-heading"
      className="sleeves-shell sleeves-no-scroll-shell pointer-events-auto fixed inset-0 z-20 flex flex-col justify-between px-3 py-3 sm:p-6 md:p-8"
    >
      <UnityBackground context="menu" />
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-md flex-col items-center text-center">
        <TitleLogo reducedMotion={reducedMotion} onStatus={onLogoStatus} />
        <p className="sleeves-kicker mt-1.5">{t('title.kicker')}</p>
        <h1
          id="sleeves-title-heading"
          className={logoShowing
            ? 'sr-only'
            : 'sleeves-title mt-1 text-2xl font-black sleeves-hud-text sm:text-4xl md:text-5xl'}
        >
          THE <span className="text-cyan-300">5</span> SLEEVES
        </h1>
        <p className="mt-1 text-[11px] tracking-wide sleeves-hud-muted sm:text-xs">{t('title.subtitle')}</p>
        <div className="sleeves-title-divider !mt-2.5" aria-hidden="true"><span /></div>

        <nav className="mx-auto mt-3 flex w-full max-w-sm flex-col gap-2" aria-label={t('title.actions')}>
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
            <Play aria-hidden="true" className="h-5 w-5 shrink-0" /> {t('title.resume')}
          </button>
          {!canResume && (
            <p id="sleeves-title-resume-note" className="-mt-1 text-[11px] sleeves-hud-muted">{t('title.resumeNone')}</p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setShowcaseOpen(true)} className="sleeves-title-btn sleeves-title-btn-compact sleeves-title-btn-ghost">
              <Clapperboard aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-300" /> <span className="truncate">{t('title.watchShowcase')}</span>
            </button>
            <button type="button" onClick={onHowToPlay} className="sleeves-title-btn sleeves-title-btn-compact sleeves-title-btn-ghost">
              <GraduationCap aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-300" /> <span className="truncate">{t('title.howToPlay')}</span>
            </button>
            {onOpenTraverse && (
              <button type="button" onClick={onOpenTraverse} className="sleeves-title-btn sleeves-title-btn-compact sleeves-title-btn-ghost">
                <Compass aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> <span className="truncate">Traverse Yard</span>
              </button>
            )}
            <ReturnToGuildButton onReturn={onReturnToGuild} className="sleeves-title-btn sleeves-title-btn-compact" />
            <button type="button" onClick={onSettings} className="sleeves-title-btn sleeves-title-btn-compact sleeves-title-btn-ghost">
              <Settings aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> <span className="truncate">{t('common.settings')}</span>
            </button>
          </div>
        </nav>

        {(dailySummary || seasonalSummary || showMorality) && (
          <div className="mx-auto mt-2.5 w-full max-w-sm">
            <button
              type="button"
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen((o) => !o)}
              className="sleeves-setting-row min-h-11 w-full justify-between !py-2 text-left text-[11px] sleeves-hud-soft transition hover:border-cyan-300"
            >
              <span className="truncate">
                ☀ {dailySummary ? `${t('common.daily')}: ${dailySummary}` : seasonalSummary || `Morality: ${morality.bandLabel}`}
              </span>
              <span className="ml-2 inline-flex shrink-0 items-center gap-1 font-bold text-cyan-300">
                {detailsOpen ? <>Hide <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /></> : <>More <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /></>}
              </span>
            </button>
            {detailsOpen && (
              <div className="sleeves-gta-glass mt-1.5 grid gap-1 rounded-xl px-3 py-2 text-left text-[11px] sleeves-hud-muted">
                {dailySummary && <p><span aria-hidden="true">☀ </span>{t('common.daily')}: {dailySummary}</p>}
                {seasonalSummary && <p>{seasonalSummary}</p>}
                {showMorality && (
                  <p>
                    <span aria-hidden="true">◐ </span>
                    Morality: {morality.bandLabel} ({morality.score > 0 ? '+' : ''}{morality.score})
                    {' · '}{morality.lightDeeds} light / {morality.darkDeeds} dark
                    {moralityEnding ? <> · {moralityEnding}</> : null} · Pause → Morality
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] sleeves-hud-muted">
          <span role="status">{assetsReady ? t('menu.assetsReady') : t('menu.assetsLoading')}</span>
          <span className="hidden opacity-60 sm:inline">· {t('title.hint')}</span>
          <InstallAppButton />
        </div>
      </div>
      {showcaseOpen && (
        <ShowcasePlayer reducedMotion={reducedMotion} onClose={() => setShowcaseOpen(false)} />
      )}
    </div>
  );
};

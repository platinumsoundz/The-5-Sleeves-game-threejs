import React, { useRef, useState } from 'react';
import { Camera, GraduationCap, Home, Play, Settings, Shield, Tablet, Clapperboard } from 'lucide-react';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';
import { useI18n } from '../i18n/i18n';
import type { GameMode } from '../types/game';

// Pause menu (ported from the 3D game's FIELD MENU pause): opened with
// Esc, the controller Start/Menu button, B/Circle backing out of a panel
// above it, or the on-screen ☰ button. The engine is frozen by App while
// this is open. SETTINGS / HOW TO PLAY reuse the existing
// PresentationPanel / Tutorial (they stack above and back returns here);
// story extras reuse the Sleeve Screen, story scene and photo mode that
// already exist. Quit asks first, like a real pause menu, and can go to
// the main menu or all the way to the title screen.
interface PauseMenuProps {
  mode: GameMode;
  onResume: () => void;
  onSettings: () => void;
  onHowToPlay: () => void;
  onQuitToMenu: () => void;
  onQuitToTitle: () => void;
  /** Story-only extras; omit outside story. */
  onSleeveScreen?: () => void;
  onArmoury?: () => void;
  onStoryScene?: () => void;
  onPhoto?: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  mode, onResume, onSettings, onHowToPlay, onQuitToMenu, onQuitToTitle,
  onSleeveScreen, onArmoury, onStoryScene, onPhoto,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const resumeRef = useRef<HTMLButtonElement | null>(null);
  const [confirmQuit, setConfirmQuit] = useState<'menu' | 'title' | null>(null);
  useFocusTrap(rootRef, { onEscape: onResume, initialFocusRef: resumeRef });
  const { t } = useI18n();
  const modeLabel = mode === 'boss-rush' ? t('mode.bossRush')
    : mode === 'raid' ? t('mode.raid')
    : t(`mode.${mode}` as 'mode.story');

  return (
    <div className="sleeves-panel-backdrop" style={{ zIndex: 45 }}>
      <UnityBackground context="pause" />
      <div
        ref={rootRef}
        data-menu-root="pause"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sleeves-pause-title"
        className="sleeves-panel relative z-10"
        style={{ width: 'min(440px, 100%)' }}
      >
        <p className="sleeves-kicker">{t('pause.kicker')}</p>
        <h2 id="sleeves-pause-title" className="sleeves-title mt-1 text-3xl font-black text-white">
          {t('pause.title')}
        </h2>
        <p className="mt-1 text-xs text-zinc-300">
          <span aria-hidden="true">● </span>{t('pause.sessionPaused')} · {modeLabel}
        </p>

        {confirmQuit ? (
          <div className="mt-5" role="alertdialog" aria-labelledby="sleeves-pause-quit-q">
            <p id="sleeves-pause-quit-q" className="text-sm text-zinc-100">
              {confirmQuit === 'title' ? t('pause.quitTitleConfirm') : t('pause.quitMenuConfirm')}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                autoFocus
                className="sleeves-title-btn sleeves-title-btn-danger"
                onClick={confirmQuit === 'title' ? onQuitToTitle : onQuitToMenu}
              >
                {confirmQuit === 'title' ? t('pause.quitToTitle') : t('pause.quitToMenu')}
              </button>
              <button type="button" className="sleeves-title-btn sleeves-title-btn-ghost" onClick={() => setConfirmQuit(null)}>
                {t('pause.keepPlaying')}
              </button>
            </div>
          </div>
        ) : (
          <nav className="mt-5 flex flex-col gap-2" aria-label={t('pause.title')}>
            <button ref={resumeRef} type="button" onClick={onResume} className="sleeves-title-btn sleeves-title-btn-primary">
              <Play aria-hidden="true" className="h-5 w-5" /> {t('pause.resume')}
            </button>
            {onSleeveScreen && (
              <button type="button" onClick={onSleeveScreen} className="sleeves-title-btn">
                <Tablet aria-hidden="true" className="h-5 w-5" /> Sleeve Screen
              </button>
            )}
            {onArmoury && (
              <button type="button" onClick={onArmoury} className="sleeves-title-btn">
                <Shield aria-hidden="true" className="h-5 w-5" /> Armoury
              </button>
            )}
            {onStoryScene && (
              <button type="button" onClick={onStoryScene} className="sleeves-title-btn">
                <Clapperboard aria-hidden="true" className="h-5 w-5" /> {t('pause.storyScene')}
              </button>
            )}
            {onPhoto && (
              <button type="button" onClick={onPhoto} className="sleeves-title-btn">
                <Camera aria-hidden="true" className="h-5 w-5" /> {t('app.photoLabel')}
              </button>
            )}
            <button type="button" onClick={onSettings} className="sleeves-title-btn">
              <Settings aria-hidden="true" className="h-5 w-5" /> {t('common.settings')}
            </button>
            <button type="button" onClick={onHowToPlay} className="sleeves-title-btn">
              <GraduationCap aria-hidden="true" className="h-5 w-5" /> {t('title.howToPlay')}
            </button>
            <button type="button" onClick={() => setConfirmQuit('menu')} className="sleeves-title-btn sleeves-title-btn-ghost">
              <Home aria-hidden="true" className="h-5 w-5" /> {t('pause.quitToMenu')}
            </button>
            <button type="button" onClick={() => setConfirmQuit('title')} className="sleeves-title-btn sleeves-title-btn-ghost">
              <Home aria-hidden="true" className="h-5 w-5" /> {t('pause.quitToTitle')}
            </button>
          </nav>
        )}
        <p className="mt-4 text-[11px] text-zinc-400">{t('pause.hint')}</p>
      </div>
    </div>
  );
};

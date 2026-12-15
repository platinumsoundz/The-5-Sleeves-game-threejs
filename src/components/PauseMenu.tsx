import React, { useRef, useState } from 'react';
import {
  Camera, Compass, GraduationCap, Home, Play, Settings, Shield, Tablet, Clapperboard, Gamepad2, Keyboard, Smartphone,
} from 'lucide-react';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';
import { useI18n } from '../i18n/i18n';
import type { GameMode } from '../types/game';
import type { TouchControlMode } from '../game/presentation';
import type { ActiveInputKind } from '../game/inputManager';
import { ReturnToGuildButton } from './ReturnToGuildButton';

type PauseTab = 'actions' | 'controls';

interface PauseMenuProps {
  mode: GameMode;
  onResume: () => void;
  onSettings: () => void;
  onHowToPlay: () => void;
  onQuitToMenu: () => void;
  onQuitToTitle: () => void;
  /** Save-first Return to Guild (exact-origin bridge; preview otherwise). */
  onReturnToGuild?: () => void;
  /** Unsaved live match/run at risk (exitGuard.ts): exits confirm first.
   *  Defaults to fighting mode; App passes the full run-aware value. */
  exitAtRisk?: boolean;
  /** Story-only extras; omit outside story. */
  onSleeveScreen?: () => void;
  onArmoury?: () => void;
  onFieldSystems?: () => void;
  onStoryScene?: () => void;
  onPhoto?: () => void;
  touchControls?: TouchControlMode;
  onTouchControlsChange?: (next: TouchControlMode) => void;
  activeInput?: ActiveInputKind;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  mode, onResume, onSettings, onHowToPlay, onQuitToMenu, onQuitToTitle, onReturnToGuild,
  onSleeveScreen, onArmoury, onFieldSystems, onStoryScene, onPhoto,
  touchControls = 'auto', onTouchControlsChange, activeInput = 'keyboard', exitAtRisk,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const resumeRef = useRef<HTMLButtonElement | null>(null);
  const [confirmQuit, setConfirmQuit] = useState<'menu' | 'title' | 'guild' | null>(null);
  const atRisk = exitAtRisk ?? mode === 'fighting';
  const [tab, setTab] = useState<PauseTab>('actions');
  useFocusTrap(rootRef, { onEscape: onResume, initialFocusRef: resumeRef });
  const { t } = useI18n();
  const modeLabel = mode === 'boss-rush' ? t('mode.bossRush')
    : mode === 'raid' ? t('mode.raid')
    : t(`mode.${mode}` as 'mode.story');

  const inputBadge = activeInput === 'gamepad'
    ? 'Controller Active'
    : activeInput === 'touch'
      ? 'Touch Screen Active'
      : 'Keyboard & Mouse Active';

  return (
    <div className="sleeves-panel-backdrop" style={{ zIndex: 45 }}>
      <UnityBackground context="pause" />
      <div
        ref={rootRef}
        data-menu-root="pause"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sleeves-pause-title"
        className="sleeves-panel relative z-10 max-h-[92dvh] overflow-y-auto"
        style={{ width: 'min(480px, 100%)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="sleeves-kicker">{t('pause.kicker')}</p>
            <h2 id="sleeves-pause-title" className="sleeves-title mt-1 text-2xl font-black text-white sm:text-3xl">
              {t('pause.title')}
            </h2>
            <p className="mt-1 text-xs text-zinc-300">
              <span aria-hidden="true">● </span>{t('pause.sessionPaused')} · {modeLabel}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-950/50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
            {activeInput === 'gamepad' ? <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
              : activeInput === 'touch' ? <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              : <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />}
            {inputBadge}
          </span>
        </div>

        {!confirmQuit && (
          <div role="tablist" aria-label="Pause sections" className="mt-4 flex flex-wrap gap-1.5 border-b border-cyan-400/20 pb-2.5">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'actions'}
              onClick={() => setTab('actions')}
              className={`sleeves-chip text-xs font-bold ${tab === 'actions' ? 'sleeves-chip-active' : ''}`}
            >
              Field Menu
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'controls'}
              onClick={() => setTab('controls')}
              className={`sleeves-chip text-xs font-bold ${tab === 'controls' ? 'sleeves-chip-active' : ''}`}
            >
              Controls &amp; Tools
            </button>
          </div>
        )}

        {confirmQuit ? (
          <div className="mt-5" role="alertdialog" aria-labelledby="sleeves-pause-quit-q">
            <p id="sleeves-pause-quit-q" className="text-sm text-zinc-100">
              {confirmQuit === 'title' ? t('pause.quitTitleConfirm')
                : confirmQuit === 'guild'
                  ? 'Return to The Guild? This live match/run ends unrecorded; story progress is saved first.'
                  : t('pause.quitMenuConfirm')}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                autoFocus
                className="sleeves-title-btn sleeves-title-btn-danger"
                onClick={confirmQuit === 'title' ? onQuitToTitle : confirmQuit === 'guild' ? onReturnToGuild : onQuitToMenu}
              >
                {confirmQuit === 'title' ? t('pause.quitToTitle') : confirmQuit === 'guild' ? 'Return to Guild' : t('pause.quitToMenu')}
              </button>
              <button type="button" className="sleeves-title-btn sleeves-title-btn-ghost" onClick={() => setConfirmQuit(null)}>
                {t('pause.keepPlaying')}
              </button>
            </div>
          </div>
        ) : tab === 'actions' ? (
          <nav className="mt-4 flex flex-col gap-2" aria-label={t('pause.title')}>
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
            {onFieldSystems && (
              <button type="button" onClick={onFieldSystems} className="sleeves-title-btn">
                <Compass aria-hidden="true" className="h-5 w-5" /> Field Systems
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
            <button type="button" onClick={onSettings} className="sleeves-title-btn" aria-label="Quick Settings: FPS, audio and controls">
              <Settings aria-hidden="true" className="h-5 w-5" /> Quick Settings (FPS / Audio / Controls)
            </button>
            <button type="button" onClick={onHowToPlay} className="sleeves-title-btn">
              <GraduationCap aria-hidden="true" className="h-5 w-5" /> {t('title.howToPlay')}
            </button>
            <ReturnToGuildButton
              onReturn={atRisk ? () => setConfirmQuit('guild') : onReturnToGuild}
              className="sleeves-title-btn"
            />
            {/* Exit actions last, full-width 52px. Confirm only where
                unsaved progress is at risk (exitGuard: live match or
                unbanked arena/boss/raid run); story/customizer save
                first in App, so they exit directly. */}
            <button
              type="button"
              onClick={() => (atRisk ? setConfirmQuit('menu') : onQuitToMenu())}
              className="sleeves-title-btn sleeves-title-btn-ghost"
            >
              <Home aria-hidden="true" className="h-5 w-5" /> {t('pause.quitToMenu')}
            </button>
            <button
              type="button"
              onClick={() => (atRisk ? setConfirmQuit('title') : onQuitToTitle())}
              className="sleeves-title-btn sleeves-title-btn-ghost"
            >
              <Home aria-hidden="true" className="h-5 w-5" /> {t('pause.quitToTitle')}
            </button>
          </nav>
        ) : (
          <div className="mt-4 space-y-3 text-xs text-zinc-200">
            {onTouchControlsChange && (
              <div className="rounded-xl border border-cyan-400/30 bg-zinc-900/70 p-3">
                <div className="font-bold text-cyan-200">On-Screen Touch Pad</div>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Auto hides touch buttons when Keyboard+Mouse or a Controller is detected.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Touch pad visibility">
                  {([
                    { id: 'auto', label: 'Auto' },
                    { id: 'on', label: 'Always On' },
                    { id: 'off', label: 'Off' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={touchControls === opt.id}
                      onClick={() => onTouchControlsChange(opt.id)}
                      className={`sleeves-chip text-xs ${touchControls === opt.id ? 'sleeves-chip-active' : ''}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-1.5">
              <div className="font-bold text-amber-200">Controller &amp; Keyboard Quick Map</div>
              <p><strong className="text-white">Story:</strong> Left Stick / WASD Move · A / Space Jump · X / J Strike · Y / K Sleeve · RB / L Blaster · B / E Interact · Select / M Map · Start / Esc Pause</p>
              <p><strong className="text-white">Fighting (6-Button):</strong> X/Y/RB (LP/MP/HP) · A/B/RT (LK/MK/HK) · LB / S Guard · D-Left / U Throw · D-Right / L EX · R3 / H Super</p>
            </div>
          </div>
        )}
        <p className="mt-4 text-[11px] text-zinc-400">{t('pause.hint')}</p>
      </div>
    </div>
  );
};

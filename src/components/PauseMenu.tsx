import React, { useEffect, useRef, useState } from 'react';
import {
  Camera, Compass, GraduationCap, Home, Play, Settings, Shield, Tablet, Clapperboard, Gamepad2, Keyboard,
  Mouse, Smartphone, Maximize2, Minimize2,
} from 'lucide-react';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';
import { useI18n } from '../i18n/i18n';
import type { GameMode } from '../types/game';
import type { TouchControlMode } from '../game/presentation';
import type { ActiveInputKind } from '../game/inputManager';
import { ReturnToGuildButton } from './ReturnToGuildButton';
import { MoralityPanel } from './MoralityPanel';
import { fullscreenActionEnabled, fullscreenActionLabel } from '../game/universalUi';
import { buttonPrompt, detectControllerFamily, CONTROLLER_FAMILY_LABELS } from '../game/controllerGlyphs';
import type { StoryScene as StorySceneDef } from '../game/storyScenes';

type PauseTab = 'actions' | 'morality' | 'controls';

interface PauseMenuProps {
  mode: GameMode;
  onResume: () => void;
  onSettings: () => void;
  onHowToPlay: () => void;
  onQuitToMenu: () => void;
  onQuitToTitle: () => void;
  /** Save-first Return to Guild (exact-origin bridge; standalone opens canonical guild-world.vercel.app). */
  onReturnToGuild?: () => void;
  onOpenTraverse?: () => void;
  /** Unsaved live match/run at risk (exitGuard.ts): exits confirm first. */
  exitAtRisk?: boolean;
  /** Story-only extras; omit outside story. */
  onSleeveScreen?: () => void;
  onArmoury?: () => void;
  onFieldSystems?: () => void;
  onStoryScene?: () => void;
  onPhoto?: () => void;
  /** Finale gating + scene playback (Morality tab). */
  towerStabilized?: boolean;
  onPlayScene?: (scene: StorySceneDef) => void;
  touchControls?: TouchControlMode;
  onTouchControlsChange?: (next: TouchControlMode) => void;
  activeInput?: ActiveInputKind;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  mode, onResume, onSettings, onHowToPlay, onQuitToMenu, onQuitToTitle, onReturnToGuild, onOpenTraverse,
  onSleeveScreen, onArmoury, onFieldSystems, onStoryScene, onPhoto,
  towerStabilized, onPlayScene,
  touchControls = 'auto', onTouchControlsChange, activeInput = 'keyboard', exitAtRisk,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const resumeRef = useRef<HTMLButtonElement | null>(null);
  const [confirmQuit, setConfirmQuit] = useState<'menu' | 'title' | 'guild' | null>(null);
  const atRisk = exitAtRisk ?? mode === 'fighting';
  const [tab, setTab] = useState<PauseTab>('actions');
  const [fullscreen, setFullscreen] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { /* APK/system owns fullscreen */ }
    setFullscreen(Boolean(document.fullscreenElement));
  };
  const detectedPad = activeInput === 'gamepad' && typeof navigator !== 'undefined'
    ? Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected) : undefined;
  const glyphFamily = detectedPad ? detectControllerFamily(detectedPad.id) : null;
  const glyph = (button: number) => (glyphFamily
    ? `${buttonPrompt(glyphFamily, button).glyph} (${buttonPrompt(glyphFamily, button).name})` : '');
  useFocusTrap(rootRef, { onEscape: onResume, initialFocusRef: resumeRef });
  const { t } = useI18n();
  const modeLabel = mode === 'boss-rush' ? t('mode.bossRush')
    : mode === 'raid' ? t('mode.raid')
    : t(`mode.${mode}` as 'mode.story');
  const isMinigame = mode === 'fighting' || mode === 'arena' || mode === 'boss-rush' || mode === 'raid';

  const inputBadge = activeInput === 'gamepad'
    ? 'Controller Active'
    : activeInput === 'touch'
      ? 'Touch Active'
      : activeInput === 'mouse'
        ? 'Mouse Active'
        : 'Keyboard Active';

  const pauseTabs = ['actions', 'morality', 'controls'] as const;
  const onPauseTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = pauseTabs[(pauseTabs.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : pauseTabs.length - 1)) % pauseTabs.length];
    setTab(next);
    requestAnimationFrame(() => document.getElementById(`pause-tab-${next}`)?.focus());
  };
  const hasStoryTools = Boolean(onSleeveScreen || onArmoury || onFieldSystems || onStoryScene || onPhoto);

  return (
    <div className="sleeves-panel-backdrop" style={{ zIndex: 45 }}>
      <UnityBackground context="pause" />
      <div
        ref={rootRef}
        data-menu-root="pause"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sleeves-pause-title"
        className="sleeves-panel relative z-10 flex max-h-[92dvh] flex-col overflow-hidden"
        style={{ width: 'min(640px, 100%)' }}
      >
        {/* Crisp Header */}
        <header className="flex shrink-0 flex-wrap items-end justify-between gap-2 pb-2">
          <div>
            <p className="sleeves-kicker">{t('pause.kicker')}</p>
            <h2 id="sleeves-pause-title" className="sleeves-title mt-0.5 text-2xl font-black sleeves-hud-text sm:text-3xl">
              {t('pause.title')}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold sleeves-hud-soft">
            <span className="text-amber-300">{t('pause.sessionPaused')}</span>
            <span className="opacity-45" aria-hidden="true">·</span>
            <span>{modeLabel}{isMinigame ? ' (Minigame)' : ''}</span>
            <span className="opacity-45" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-cyan-200">
              {activeInput === 'gamepad' ? <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                : activeInput === 'touch' ? <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                : activeInput === 'mouse' ? <Mouse className="h-3.5 w-3.5" aria-hidden="true" />
                : <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />}
              {inputBadge}
            </span>
          </div>
        </header>

        {/* Underline Pause Tabs */}
        {!confirmQuit && (
          <div role="tablist" aria-label="Pause sections" className="sleeves-tabbar shrink-0 overflow-x-auto">
            <button
              type="button"
              role="tab"
              id="pause-tab-actions"
              aria-controls="pause-tabpanel"
              tabIndex={tab === 'actions' ? 0 : -1}
              onKeyDown={onPauseTabKey}
              aria-selected={tab === 'actions'}
              onClick={() => setTab('actions')}
              className={`sleeves-tab flex-1 sm:flex-none ${tab === 'actions' ? 'sleeves-tab-active' : ''}`}
            >
              Field Menu
            </button>
            <button
              type="button"
              role="tab"
              id="pause-tab-morality"
              aria-controls="pause-tabpanel"
              tabIndex={tab === 'morality' ? 0 : -1}
              onKeyDown={onPauseTabKey}
              aria-selected={tab === 'morality'}
              onClick={() => setTab('morality')}
              className={`sleeves-tab flex-1 sm:flex-none ${tab === 'morality' ? 'sleeves-tab-active' : ''}`}
            >
              Morality
            </button>
            <button
              type="button"
              role="tab"
              id="pause-tab-controls"
              aria-controls="pause-tabpanel"
              tabIndex={tab === 'controls' ? 0 : -1}
              onKeyDown={onPauseTabKey}
              aria-selected={tab === 'controls'}
              onClick={() => setTab('controls')}
              className={`sleeves-tab flex-1 sm:flex-none ${tab === 'controls' ? 'sleeves-tab-active' : ''}`}
            >
              Controls &amp; Tools
            </button>
          </div>
        )}

        <div id="pause-tabpanel" role="tabpanel" aria-labelledby={`pause-tab-${tab}`} className="mt-3 min-h-0 flex-1 overflow-y-auto pr-0.5">
          {confirmQuit ? (
            <div className="sleeves-setting-row block space-y-4 !p-5" role="alertdialog" aria-labelledby="sleeves-pause-quit-q">
              <p id="sleeves-pause-quit-q" className="text-sm font-medium leading-relaxed sleeves-hud-text">
                {confirmQuit === 'title' ? t('pause.quitTitleConfirm')
                  : confirmQuit === 'guild'
                    ? 'Return to The Guild? This live match/run ends unrecorded; story progress is saved first.'
                    : t('pause.quitMenuConfirm')}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {/* Danger is never the default focus (universal UI rule):
                    Keep Playing first + focused, destructive second. */}
                <button type="button" autoFocus className="sleeves-title-btn sleeves-title-btn-primary" onClick={() => setConfirmQuit(null)}>
                  {t('pause.keepPlaying')}
                </button>
                <button
                  type="button"
                  className="sleeves-title-btn sleeves-title-btn-danger"
                  onClick={confirmQuit === 'title' ? onQuitToTitle : confirmQuit === 'guild' ? onReturnToGuild : onQuitToMenu}
                >
                  {confirmQuit === 'title' ? t('pause.quitToTitle') : confirmQuit === 'guild' ? 'Return to Guild' : t('pause.quitToMenu')}
                </button>
              </div>
            </div>
          ) : tab === 'morality' ? (
            <MoralityPanel towerStabilized={towerStabilized} onPlayScene={onPlayScene} />
          ) : tab === 'actions' ? (
            <nav className="flex flex-col gap-3" aria-label={t('pause.title')}>
              {/* Primary Hero Action: Resume */}
              <button ref={resumeRef} type="button" onClick={onResume} className="sleeves-title-btn sleeves-title-btn-primary w-full">
                <Play aria-hidden="true" className="h-5 w-5" /> {t('pause.resume')}
              </button>

              {/* Story Field Shortcuts */}
              {hasStoryTools && (
                <div>
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-300/85">
                    Operative Field Shortcuts
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {onSleeveScreen && (
                      <button type="button" onClick={onSleeveScreen} className="sleeves-pause-tile">
                        <Tablet aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-300" />
                        <span className="truncate">Sleeve Screen</span>
                      </button>
                    )}
                    {onArmoury && (
                      <button type="button" onClick={onArmoury} className="sleeves-pause-tile">
                        <Shield aria-hidden="true" className="h-4 w-4 shrink-0 text-sky-300" />
                        <span className="truncate">Armoury</span>
                      </button>
                    )}
                    {onFieldSystems && (
                      <button type="button" onClick={onFieldSystems} className="sleeves-pause-tile">
                        <Compass aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-300" />
                        <span className="truncate">Field Systems</span>
                      </button>
                    )}
                    {onStoryScene && (
                      <button type="button" onClick={onStoryScene} className="sleeves-pause-tile">
                        <Clapperboard aria-hidden="true" className="h-4 w-4 shrink-0 text-purple-300" />
                        <span className="truncate">{t('pause.storyScene')}</span>
                      </button>
                    )}
                    {onPhoto && (
                      <button type="button" onClick={onPhoto} className="sleeves-pause-tile col-span-2 sm:col-span-1">
                        <Camera aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" />
                        <span className="truncate">{t('app.photoLabel')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* System & Support */}
              <div>
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] sleeves-hud-muted">
                  System &amp; Support
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onSettings}
                    className="sleeves-pause-tile col-span-2 border-cyan-300/45"
                    aria-label="Quick Settings: FPS, audio and controls"
                  >
                    <Settings aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-300" />
                    <span className="truncate">Quick Settings (FPS / Audio / Controls)</span>
                  </button>
                  {onOpenTraverse && (
                    <button type="button" onClick={onOpenTraverse} className="sleeves-pause-tile">
                      <Compass aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" />
                      <span className="truncate">Traverse Yard (save-first)</span>
                    </button>
                  )}
                  <button type="button" onClick={onHowToPlay} className="sleeves-pause-tile">
                    <GraduationCap aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-300" />
                    <span className="truncate">{t('title.howToPlay')}</span>
                  </button>
                  <ReturnToGuildButton
                    onReturn={atRisk ? () => setConfirmQuit('guild') : onReturnToGuild}
                    className="sleeves-pause-tile justify-start"
                  />
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    disabled={!fullscreenActionEnabled(fullscreen, document.fullscreenEnabled !== false)}
                    className="sleeves-pause-tile col-span-2 justify-center"
                  >
                    {fullscreen ? <Minimize2 className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" /> : <Maximize2 className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />}
                    <span>{fullscreenActionLabel(fullscreen, document.fullscreenEnabled !== false)}</span>
                  </button>
                </div>
              </div>

              {/* Separated Session Exits */}
              <div className="grid grid-cols-2 gap-2 border-t border-cyan-400/20 pt-2.5">
                <button
                  type="button"
                  onClick={() => (atRisk ? setConfirmQuit('menu') : onQuitToMenu())}
                  className="sleeves-pause-tile justify-center border-rose-400/25 hover:border-amber-300"
                >
                  <Home aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" />
                  <span className="truncate">{t('pause.quitToMenu')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => (atRisk ? setConfirmQuit('title') : onQuitToTitle())}
                  className="sleeves-pause-tile justify-center border-rose-400/25 hover:border-rose-300"
                >
                  <Home aria-hidden="true" className="h-4 w-4 shrink-0 text-rose-300" />
                  <span className="truncate">{t('pause.quitToTitle')}</span>
                </button>
              </div>
            </nav>
          ) : (
            <div className="space-y-3 text-xs sleeves-hud-text">
              {onTouchControlsChange && (
                <div className="sleeves-setting-row">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-cyan-200">On-Screen Touch Controls</div>
                    <p className="mt-0.5 text-[11px] sleeves-hud-muted">
                      Auto hides touch buttons when Keyboard+Mouse or a Controller is detected.
                    </p>
                  </div>
                  <div className="sleeves-segbar" role="group" aria-label="Touch pad visibility">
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
                        className={`sleeves-seg ${touchControls === opt.id ? 'sleeves-seg-active' : ''}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="sleeves-setting-row block space-y-2">
                <div className="font-bold text-amber-200">
                  {glyphFamily ? `${CONTROLLER_FAMILY_LABELS[glyphFamily]} & Keyboard Quick Map` : 'Keyboard & Touch Quick Map'}
                </div>
                {glyphFamily ? (
                  <div className="space-y-1 text-[11.5px] leading-relaxed sleeves-hud-muted">
                    <p><strong className="sleeves-hud-text">Story:</strong> Left Stick / WASD Move · {glyph(0)} / Space Jump · {glyph(2)} / J Strike · {glyph(3)} / K Sleeve · {glyph(5)} / L Blaster · {glyph(1)} / E Interact · {glyph(8)} / M Map · {glyph(9)} / Esc Pause · {glyph(16)} Quick Settings</p>
                    <p><strong className="sleeves-hud-text">Menus:</strong> {glyph(0)} Confirm · {glyph(1)} Back · D-pad Navigate (spatial focus)</p>
                  </div>
                ) : (
                  <p className="text-[11.5px] leading-relaxed sleeves-hud-muted">
                    <strong className="sleeves-hud-text">Story:</strong> WASD Move · Space Jump · J Strike · K Sleeve · L Blaster · E Interact · M Map · Esc Pause · Home Quick Settings · Tap/click buttons. Controller glyphs appear when a controller is detected.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <p className="mt-2.5 shrink-0 border-t border-cyan-400/15 pt-2 text-[11px] sleeves-hud-muted">
          {activeInput === 'touch'
            ? 'Tap Resume to keep playing. Quick Settings holds FPS, audio and controls.'
            : activeInput === 'mouse'
              ? 'Click Resume to keep playing, or press Escape. Home / Guide opens Quick Settings.'
              : t('pause.hint')}
        </p>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { Home, X } from 'lucide-react';
import { ReturnToGuildButton } from './ReturnToGuildButton';
import { exitConfirmStep, type ExitAction } from '../game/exitGuard';
import type { FightingState, PlayerStats } from '../types/game';
import {
  ACHIEVEMENTS,
  BGM_CUES,
  CODEX,
  dailyChallenge,
  DEFAULT_SETTINGS,
  unlockedAchievements,
  type PresentationSettings,
} from '../game/presentation';
import { UnityBackground } from './UnityBackground';
import { useI18n } from '../i18n/i18n';
import { LOCALES, LOCALE_REGISTRY, translate, type LocaleCode, type MessageKey } from '../i18n/locales';
import { useAnnounce, useFocusTrap } from './accessibility';
import {
  DIFFICULTIES, difficultyEffectsLine, difficultyProfile, type DifficultyId,
} from '../game/difficulty';
import { DailyLoginPanel } from './DailyLogin';
import { RanksCheatsPanel } from './RanksCheatsPanel';
import type { DailyLoginState } from '../game/dailyLogin';
import { HostLinksPanel } from './HostLinksPanel';
import type { GameMode } from '../types/game';
import {
  codexCategories, codexProgress, filterCodexEntries, loadCodexState,
  markCodexRead, saveCodexState,
} from '../game/codexTracker';
import {
  loadFieldJournal, loadFieldJournalState, markFieldJournalEntryRead,
  saveFieldJournalState,
} from '../game/fieldJournal';
import {
  dailyTrackerView, loadDailyTrackerState, markDailyPhotoDone,
  saveDailyTrackerState,
} from '../game/dailyTracker';
import { loadAchievements } from '../game/achievementsTracker';
import { browserStorage, reconcilePortedFromStats } from '../game/portedWiring';
import {
  ACTION_LABELS, BINDING_ACTIONS, BINDINGS_CHANGED_EVENT, defaultBindings,
  formatBindingValue, loadBindingsWithRevision, rebind, saveBindings,
  type BindingAction, type BindingDevice, type Bindings,
} from '../game/bindings';
import {
  CONTROLLER_FAMILY_LABELS, detectControllerFamily, promptForAction,
} from '../game/controllerGlyphs';
import { autoDetectFpsSettings, collectDeviceSpecHints } from '../game/fpsSettings';

/** Keyboard & controller rebind rows (bindings.ts): tap a chip, press the
 * new key/button. Conflicts swap instead of stealing. Every prompt shows
 * glyph + button name + action label, never glyph-only. */
const BindingsSection: React.FC = () => {
  const [initialBindings] = useState(() => loadBindingsWithRevision(
    typeof localStorage !== 'undefined' ? localStorage : null));
  const [bindings, setBindings] = useState<Bindings>(initialBindings.bindings);
  const bindingsRevisionRef = useRef(initialBindings.revision);
  const [listening, setListening] = useState<
    { device: BindingDevice; action: BindingAction } | null>(null);
  const [padId, setPadId] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const refreshPad = () => {
      const pad = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
      setPadId(pad?.id ?? '');
    };
    refreshPad();
    window.addEventListener('gamepadconnected', refreshPad);
    window.addEventListener('gamepaddisconnected', refreshPad);
    return () => {
      window.removeEventListener('gamepadconnected', refreshPad);
      window.removeEventListener('gamepaddisconnected', refreshPad);
    };
  }, []);

  const apply = (next: Bindings, message: string) => {
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    const saved = saveBindings(storage, next, {
      baseRevision: bindingsRevisionRef.current,
    });
    bindingsRevisionRef.current = loadBindingsWithRevision(storage).revision;
    setBindings(saved);
    setListening(null);
    setNotice(message);
    window.dispatchEvent(new Event(BINDINGS_CHANGED_EVENT));
  };

  useEffect(() => {
    if (!listening) return undefined;
    if (listening.device === 'keyboard') {
      const onKey = (e: KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === 'Escape') { setListening(null); setNotice('Rebind cancelled.'); return; }
        apply(rebind(bindings, 'keyboard', listening.action, e.code),
          `${ACTION_LABELS[listening.action]} is now ${formatBindingValue('keyboard', e.code)}.`);
      };
      window.addEventListener('keydown', onKey, true);
      return () => window.removeEventListener('keydown', onKey, true);
    }
    let raf = 0;
    const wasDown = new Set<number>();
    const poll = () => {
      const pad = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
      if (pad) {
        pad.buttons.forEach((btn, i) => {
          if (btn.pressed && !wasDown.has(i)) {
            apply(rebind(bindings, 'gamepad', listening.action, i),
              `${ACTION_LABELS[listening.action]} is now button ${i}.`);
          }
          if (btn.pressed) wasDown.add(i); else wasDown.delete(i);
        });
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [listening, bindings]);

  const family = detectControllerFamily(padId);
  return (
    <section aria-label="Keyboard and controller bindings">
      <h2 className="sleeves-heading">Controls — keyboard &amp; controller bindings</h2>
      <p className="sleeves-note mt-2">
        Tap a key or controller chip, then press the new input. If it was
        already used, the two actions swap. Movement sticks stay fixed
        (left move, right look). Controller prompts: {CONTROLLER_FAMILY_LABELS[family]}
        {padId ? '' : ' (connect a controller to detect its glyphs)'}.
      </p>
      {notice && <p className="sleeves-note mt-2" role="status" aria-live="polite">{notice}</p>}
      <ul className="mt-3 space-y-2">
        {BINDING_ACTIONS.map((action) => {
          const prompt = promptForAction(bindings, action, family);
          const keyLabel = bindings.keyboard[action].length
            ? bindings.keyboard[action].map((c) => formatBindingValue('keyboard', c)).join(' / ')
            : 'Not bound';
          const listeningKey = listening?.device === 'keyboard' && listening.action === action;
          const listeningPad = listening?.device === 'gamepad' && listening.action === action;
          return (
            <li key={action} className="sleeves-row flex-wrap">
              <span className="min-w-40 flex-1">
                <strong>{ACTION_LABELS[action]}</strong>
                <span className="block text-xs opacity-80">{prompt.display}</span>
              </span>
              <button
                type="button" className={`sleeves-chip ${listeningKey ? 'sleeves-chip-active' : ''}`}
                style={{ minHeight: 44, minWidth: 44 }}
                aria-label={`Rebind keyboard for ${ACTION_LABELS[action]}, currently ${keyLabel}`}
                onClick={() => setListening(listeningKey ? null : { device: 'keyboard', action })}
              >
                {listeningKey ? 'Press a key… (Esc cancels)' : `Key: ${keyLabel}`}
              </button>
              <button
                type="button" className={`sleeves-chip ${listeningPad ? 'sleeves-chip-active' : ''}`}
                style={{ minHeight: 44, minWidth: 44 }}
                aria-label={`Rebind controller for ${ACTION_LABELS[action]}, currently ${prompt.ariaLabel}`}
                onClick={() => setListening(listeningPad ? null : { device: 'gamepad', action })}
              >
                {listeningPad ? 'Press a button…' : `${prompt.glyph} ${prompt.buttonName}`}
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button" className="sleeves-chip mt-3" style={{ minHeight: 44 }}
        onClick={() => apply(defaultBindings(), 'Bindings reset to defaults.')}
      >
        Reset bindings to defaults
      </button>
    </section>
  );
};

export type PanelTab = 'settings' | 'achievements' | 'daily' | 'codex' | 'links';

interface Props {
  tab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  onClose: () => void;
  settings: PresentationSettings;
  onSettingsChange: (s: PresentationSettings) => void;
  onReplayIntro?: () => void;
  stats: PlayerStats;
  fightState: FightingState;
  /** Achievement ids carried across New Game+ resets (display-only). */
  carriedAchievementIds?: readonly string[];
  /** Daily login streak state (display-only plaques, UTC, on-device). */
  dailyLogin: DailyLoginState;
  onClaimDailyLogin: () => void;
  dailyLoginNotice: string;
  /** Achievement-unlocked cheats (ranksCheats.ts); App owns the session. */
  activeCheatIds?: readonly string[];
  cheatAssisted?: boolean;
  onToggleCheat?: (cheatId: string) => void;
  /** Achievement ids frozen at first cheat use (achievements paused). */
  frozenAchievementIds?: readonly string[] | null;
  /** Current mode, for host-link gates (caravan aid is Story-only). */
  mode?: GameMode;
  /** Quick Settings exit actions (save-first, App-owned). */
  onExitGame?: () => void;
  onReturnToGuild?: () => void;
  /** Unsaved live match/run at risk (exitGuard.ts): Quick Settings
   *  exits arm a per-action second tap; otherwise one tap, save-first. */
  exitAtRisk?: boolean;
}

const TABS: { id: PanelTab; labelKey: MessageKey }[] = [
  { id: 'settings', labelKey: 'common.settings' },
  { id: 'achievements', labelKey: 'common.achievements' },
  { id: 'daily', labelKey: 'common.daily' },
  { id: 'codex', labelKey: 'common.codex' },
  // Label is not localised yet; 'common.codex' is only a type placeholder
  // and the links tab renders its literal label below.
  { id: 'links', labelKey: 'common.codex' },
];

export const PresentationPanel: React.FC<Props> = ({
  tab, onTabChange, onClose, settings, onSettingsChange, onReplayIntro, stats, fightState,
  carriedAchievementIds = [], dailyLogin, onClaimDailyLogin, dailyLoginNotice,
  activeCheatIds = [], cheatAssisted = false, onToggleCheat, frozenAchievementIds = null, mode = 'menu',
  onExitGame, onReturnToGuild, exitAtRisk = false,
}) => {
  const [codexId, setCodexId] = useState(CODEX[0].id);
  const [armedExit, setArmedExit] = useState<ExitAction | null>(null);
  // Leaving the settings tab disarms any pending exit confirm.
  useEffect(() => { if (tab !== 'settings') setArmedExit(null); }, [tab]);
  const guardedExit = (action: ExitAction, run?: () => void) => () => {
    const step = exitConfirmStep({ armedAction: armedExit, action, atRisk: exitAtRisk });
    setArmedExit(step.armedAction);
    if (step.proceed) run?.();
  };
  // Ported trackers (codex/journal/daily/achievements): persisted read
  // state + progress, reconciled idempotently from live stats on open.
  const [codexState, setCodexState] = useState(() => loadCodexState());
  const [codexCategory, setCodexCategory] = useState('all');
  const [codexQuery, setCodexQuery] = useState('');
  const [journalState, setJournalState] = useState(() => loadFieldJournalState());
  const [journalId, setJournalId] = useState<string | null>(null);
  const [dailyState, setDailyState] = useState(() => {
    reconcilePortedFromStats(browserStorage(), {
      level: stats.level, pylonsActivated: stats.pylonsActivated,
      towerStabilized: stats.towerStabilized, zoneId: stats.zoneId,
    });
    return loadDailyTrackerState();
  });
  const [trackedRows] = useState(() => loadAchievements(browserStorage()).list());
  const codexCats = codexCategories(undefined, codexState);
  const codexProg = codexProgress(codexState);
  const codexRows = filterCodexEntries(
    { category: codexCategory, query: codexQuery }, undefined, codexState);
  const journal = loadFieldJournal(undefined, { hostWired: true });
  const dailyView = dailyTrackerView(dailyState, { loginState: dailyLogin });
  const openCodex = (id: string) => {
    setCodexId(id);
    const next = markCodexRead(codexState, id).state;
    setCodexState(next);
    saveCodexState(next);
  };
  const openJournal = (id: string) => {
    setJournalId(id);
    const next = markFieldJournalEntryRead(journalState, id).state;
    setJournalState(next);
    saveFieldJournalState(next);
  };
  // Carried (NG+) achievements stay unlocked even though the story stats
  // they were derived from reset with each prestige.
  const unlocked = new Set(frozenAchievementIds
    ? frozenAchievementIds.filter((id) => ACHIEVEMENTS.some((a) => a.id === id))
    : [
      ...carriedAchievementIds.filter((id) => ACHIEVEMENTS.some((a) => a.id === id)),
      ...unlockedAchievements(stats, fightState),
    ]);
  const daily = dailyChallenge();
  const entry = CODEX.find((e) => e.id === codexId) ?? CODEX[0];
  const set = (patch: Partial<PresentationSettings>) => onSettingsChange({ ...settings, ...patch });
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const { t, formatPercent, formatDate } = useI18n();
  const announce = useAnnounce();
  useFocusTrap(panelRef, { onEscape: onClose, initialFocusRef: closeRef });

  const onTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    onTabChange(TABS[nextIndex].id);
    panelRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[nextIndex]?.focus();
  };

  return (
    <div
      className="sleeves-panel-backdrop"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <UnityBackground context="pause" />
      <div ref={panelRef} className="sleeves-panel relative z-10" role="dialog" aria-modal="true" aria-labelledby="sleeves-panel-title">
        <h2 id="sleeves-panel-title" className="sr-only">{t('settings.panelTitle')}</h2>
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('settings.sections')}>
            {TABS.map((tabDef, index) => (
              <button
                key={tabDef.id}
                id={`sleeves-tab-${tabDef.id}`}
                type="button"
                role="tab"
                aria-selected={tab === tabDef.id}
                aria-controls={`sleeves-tabpanel-${tabDef.id}`}
                tabIndex={tab === tabDef.id ? 0 : -1}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                onClick={() => onTabChange(tabDef.id)}
                className={`sleeves-chip ${tab === tabDef.id ? 'sleeves-chip-active' : ''}`}
              >
                {tabDef.id === 'links' ? 'Host Links' : t(tabDef.labelKey)}
              </button>
            ))}
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={t('settings.closePanel')} className="sleeves-chip">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {tab === 'settings' && (
          <div id="sleeves-tabpanel-settings" role="tabpanel" aria-labelledby="sleeves-tab-settings" className="mt-5 space-y-4 text-sm">
            <h2 className="sleeves-heading">Quick Settings — FPS, audio &amp; controls</h2>
            <p className="sleeves-note">Home / Guide opens this panel. Exit actions save story progress first.</p>
            <h2 className="sleeves-heading">{t('settings.gameplay')}</h2>
            <label htmlFor="sleeves-difficulty" className="flex items-center justify-between gap-3">
              <span>{t('settings.difficulty')}</span>
              <select id="sleeves-difficulty"
                value={settings.difficulty}
                onChange={(e) => set({ difficulty: e.target.value as DifficultyId })}
                className="sleeves-select"
                aria-label={t('settings.difficulty')}
                aria-describedby="sleeves-difficulty-help"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d.id} value={d.id}>{d.label}{d.id === 'normal' ? ` ${t('settings.difficultyDefault')}` : ''}</option>
                ))}
              </select>
            </label>
            <p id="sleeves-difficulty-help" className="sleeves-note" aria-live="polite">
              <strong>{difficultyProfile(settings.difficulty).label}.</strong>{' '}
              {difficultyProfile(settings.difficulty).blurb}{' '}
              {difficultyEffectsLine(settings.difficulty)}{' '}
              Applies immediately to story enemies, party companions and the fighting CPU,
              stacks with New Game+ prestige, and saves with your settings.
              The difficulty badge is display-only — it grants nothing.
            </p>
            <h2 className="sleeves-heading">{t('settings.accessibilityAudio')}</h2>
            <label htmlFor="sleeves-language" className="flex items-center justify-between gap-3">
              <span>{t('settings.language')}</span>
              <select id="sleeves-language"
                value={settings.locale}
                onChange={(e) => {
                  const locale = e.target.value as LocaleCode;
                  set({ locale });
                  announce(translate(locale, 'app.languageChanged', { language: LOCALE_REGISTRY[locale].nativeName }));
                }}
                className="sleeves-select"
                aria-describedby="sleeves-language-help"
              >
                {LOCALES.map((l) => (
                  <option key={l.code} value={l.code} lang={l.code}>
                    {l.nativeName}{l.complete ? '' : ' · core UI'}
                  </option>
                ))}
              </select>
            </label>
            <p id="sleeves-language-help" className="sleeves-note">{t('settings.languageHelp')}</p>
            <label htmlFor="sleeves-text-size" className="flex items-center justify-between gap-3">
              <span>{t('settings.textSize')}</span>
              <select id="sleeves-text-size"
                value={settings.textSize}
                onChange={(e) => set({ textSize: e.target.value as PresentationSettings['textSize'] })}
                className="sleeves-select"
                aria-label={t('settings.textSize')}
              >
                <option value="normal">{t('settings.textNormal')}</option>
                <option value="large">{t('settings.textLarge')}</option>
                <option value="extra-large">{t('settings.textExtraLarge')}</option>
              </select>
            </label>
            <label htmlFor="sleeves-high-contrast" className="flex items-center justify-between gap-3">
              <span>{t('settings.highContrast')}</span>
              <input id="sleeves-high-contrast" type="checkbox" checked={settings.highContrast} onChange={(e) => set({ highContrast: e.target.checked })} aria-label={t('settings.highContrast')} />
            </label>
            <label htmlFor="sleeves-reduced-motion" className="flex items-center justify-between gap-3">
              <span>{t('settings.reducedMotion')}</span>
              <select id="sleeves-reduced-motion"
                value={settings.reducedMotion}
                onChange={(e) => set({ reducedMotion: e.target.value as PresentationSettings['reducedMotion'] })}
                className="sleeves-select"
                aria-label={t('settings.reducedMotion')}
              >
                <option value="auto">{t('settings.autoSystem')}</option>
                <option value="on">{t('common.on')}</option>
                <option value="off">{t('common.off')}</option>
              </select>
            </label>
            <h2 className="sleeves-heading">Launch intro</h2>
            <label htmlFor="sleeves-launch-intro" className="flex items-center justify-between gap-3">
              <span>Play Platinum Studioz startup on launch</span>
              <input id="sleeves-launch-intro" type="checkbox" checked={settings.launchIntro} onChange={(e) => set({ launchIntro: e.target.checked })} aria-label="Play Platinum Studioz startup on launch" />
            </label>
            <label htmlFor="sleeves-launch-showcase" className="flex items-center justify-between gap-3">
              <span>Play 30s showcase after startup</span>
              <input id="sleeves-launch-showcase" type="checkbox" checked={settings.launchShowcase} onChange={(e) => set({ launchShowcase: e.target.checked })} aria-label="Play 30s showcase after startup" />
            </label>
            <label htmlFor="sleeves-launch-preview-music" className="flex items-center justify-between gap-3">
              <span>Darkness Awaits under the 30s showcase (tap for sound)</span>
              <input id="sleeves-launch-preview-music" type="checkbox" checked={settings.launchPreviewMusic} onChange={(e) => set({ launchPreviewMusic: e.target.checked })} aria-label="Play Darkness Awaits under the 30s showcase" />
            </label>
            {onReplayIntro && (
              <button type="button" className="sleeves-chip" onClick={onReplayIntro}>Replay intro</button>
            )}
            <label htmlFor="sleeves-music-volume" className="flex items-center justify-between gap-3">
              <span>{t('settings.musicVolume')} <output htmlFor="sleeves-music-volume">{formatPercent(settings.musicVolume)}</output></span>
              <input id="sleeves-music-volume"
                type="range" min={0} max={1} step={0.05} value={settings.musicVolume}
                onChange={(e) => set({ musicVolume: Number(e.target.value) })}
                aria-label={t('settings.musicVolume')}
              />
            </label>
            <label htmlFor="sleeves-auto-bgm" className="flex items-center justify-between gap-3">
              <span>{t('settings.contextBgm')}</span>
              <input id="sleeves-auto-bgm" type="checkbox" checked={settings.autoBgm} onChange={(e) => set({ autoBgm: e.target.checked })} aria-label={t('settings.contextBgm')} />
            </label>
            <label htmlFor="sleeves-sfx-volume" className="flex items-center justify-between gap-3">
              <span>{t('settings.sfxVolume')} <output htmlFor="sleeves-sfx-volume">{formatPercent(settings.sfxVolume)}</output></span>
              <input
                id="sleeves-sfx-volume"
                type="range" min={0} max={1} step={0.05} value={settings.sfxVolume}
                onChange={(e) => set({ sfxVolume: Number(e.target.value) })}
                aria-label={t('settings.sfxVolume')}
              />
            </label>
            <label htmlFor="sleeves-muted" className="flex items-center justify-between gap-3">
              <span>{t('settings.muteAll')}</span>
              <input id="sleeves-muted" type="checkbox" checked={settings.muted} onChange={(e) => set({ muted: e.target.checked })} aria-label={t('settings.muteAll')} />
            </label>
            <label htmlFor="sleeves-camera-sensitivity" className="flex items-center justify-between gap-3">
              <span>{t('settings.cameraSensitivity')} <output htmlFor="sleeves-camera-sensitivity">{settings.cameraSensitivity.toFixed(1)}x</output></span>
              <input
                id="sleeves-camera-sensitivity"
                type="range" min={0.4} max={2.2} step={0.1} value={settings.cameraSensitivity}
                onChange={(e) => set({ cameraSensitivity: Number(e.target.value) })}
                aria-label={t('settings.cameraSensitivity')}
              />
            </label>
            <label htmlFor="sleeves-screen-shake" className="flex items-center justify-between gap-3">
              <span>{t('settings.screenShake')}</span>
              <input id="sleeves-screen-shake" type="checkbox" checked={settings.screenShake} onChange={(e) => set({ screenShake: e.target.checked })} aria-label={t('settings.screenShake')} />
            </label>
            <h2 className="sleeves-heading">{t('settings.touchLayout')}</h2>
            <label htmlFor="sleeves-touch-mode" className="flex flex-wrap items-center justify-between gap-2">
              <span>On-Screen Touch Pad</span>
              <select
                id="sleeves-touch-mode"
                value={settings.touchControls}
                onChange={(e) => set({ touchControls: e.target.value as PresentationSettings['touchControls'] })}
                className="sleeves-select"
                aria-label="On-screen touch controls mode"
              >
                <option value="auto">Auto (Touch Devices)</option>
                <option value="on">Always On</option>
                <option value="off">Off</option>
              </select>
            </label>
            <label htmlFor="sleeves-touch-scale" className="flex flex-wrap items-center justify-between gap-2">
              <span>{t('settings.touchScale')} <output htmlFor="sleeves-touch-scale">{formatPercent(settings.touchScale)}</output></span>
              <input id="sleeves-touch-scale" type="range" min={0.8} max={1.3} step={0.05} value={settings.touchScale}
                onChange={(e) => set({ touchScale: Number(e.target.value) })} aria-label={t('settings.touchScale')} />
            </label>
            <label htmlFor="sleeves-touch-opacity" className="flex flex-wrap items-center justify-between gap-2">
              <span>{t('settings.touchOpacity')} <output htmlFor="sleeves-touch-opacity">{formatPercent(settings.touchOpacity)}</output></span>
              <input id="sleeves-touch-opacity" type="range" min={0.4} max={1} step={0.05} value={settings.touchOpacity}
                onChange={(e) => set({ touchOpacity: Number(e.target.value) })} aria-label={t('settings.touchOpacity')} />
            </label>
            <label htmlFor="sleeves-touch-left" className="flex items-center justify-between gap-3">
              <span>{t('settings.touchLeftHanded')}</span>
              <input id="sleeves-touch-left" type="checkbox" checked={settings.touchLeftHanded}
                onChange={(e) => set({ touchLeftHanded: e.target.checked })} aria-label={t('settings.touchLeftHanded')} />
            </label>
            {/* Performance / FPS (universal settings layout, platinum 2026-12-15) */}
            <label htmlFor="sleeves-fps-cap" className="flex items-center justify-between gap-3">
              <span>FPS cap</span>
              <select id="sleeves-fps-cap" value={String(settings.fpsCap)}
                onChange={(e) => set({ fpsCap: (e.target.value === 'unlimited' ? 'unlimited' : Number(e.target.value)) as PresentationSettings['fpsCap'] })}
                aria-label="FPS cap">
                <option value="30">30 FPS</option><option value="60">60 FPS</option>
                <option value="90">90 FPS</option><option value="120">120 FPS</option>
                <option value="unlimited">Unlimited</option>
              </select>
            </label>
            <label htmlFor="sleeves-fps-counter" className="flex items-center justify-between gap-3">
              <span>Show FPS counter</span>
              <input id="sleeves-fps-counter" type="checkbox" checked={settings.showFpsCounter}
                onChange={(e) => set({ showFpsCounter: e.target.checked })} aria-label="Show FPS counter" />
            </label>
            <label htmlFor="sleeves-quality" className="flex items-center justify-between gap-3">
              <span>Graphics quality</span>
              <select id="sleeves-quality" value={settings.quality}
                onChange={(e) => set({ quality: e.target.value as PresentationSettings['quality'] })} aria-label="Graphics quality">
                <option value="performance">Performance</option><option value="balanced">Balanced</option><option value="sharp">Sharp</option>
              </select>
            </label>
            <label htmlFor="sleeves-render-scale" className="flex flex-wrap items-center justify-between gap-2">
              <span>Render scale <output htmlFor="sleeves-render-scale">{formatPercent(settings.renderScale)}</output></span>
              <input id="sleeves-render-scale" type="range" min={0.5} max={1} step={0.05} value={settings.renderScale}
                onChange={(e) => set({ renderScale: Number(e.target.value) })} aria-label="Render scale" />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Auto-detect for this device (fastest stable FPS)</span>
              <button
                type="button" className="sleeves-chip" style={{ minHeight: 44 }}
                aria-label="Auto-detect FPS settings for this device"
                onClick={() => {
                  const detected = autoDetectFpsSettings(collectDeviceSpecHints());
                  set({
                    fpsCap: detected.fpsCap, quality: detected.quality,
                    renderScale: detected.renderScale,
                  });
                }}
              >
                Auto-detect FPS
              </button>
            </div>
            <BindingsSection />
            <label htmlFor="sleeves-invert-y" className="flex items-center justify-between gap-3">
              <span>Invert camera Y</span>
              <input id="sleeves-invert-y" type="checkbox" checked={settings.invertY}
                onChange={(e) => set({ invertY: e.target.checked })} aria-label="Invert camera Y" />
            </label>
            <label htmlFor="sleeves-day-night" className="flex items-center justify-between gap-3">
              <span>Day / night</span>
              <select id="sleeves-day-night" value={settings.dayNight}
                onChange={(e) => set({ dayNight: e.target.value as PresentationSettings['dayNight'] })} aria-label="Day night mode">
                <option value="cycle">Cycle</option><option value="day">Day</option><option value="dusk">Dusk</option><option value="night">Night</option>
              </select>
            </label>
            <label htmlFor="sleeves-weather-effects" className="flex items-center justify-between gap-3">
              <span>Weather effects</span>
              <select id="sleeves-weather-effects" value={settings.weatherEffects}
                onChange={(e) => set({ weatherEffects: e.target.value as PresentationSettings['weatherEffects'] })} aria-label="Weather effects">
                <option value="auto">Auto</option><option value="full">Full</option><option value="reduced">Reduced</option><option value="off">Off</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="sleeves-note">{t('settings.savedNote')}</p>
              <button type="button" className="sleeves-chip" onClick={() => onSettingsChange({ ...DEFAULT_SETTINGS, locale: settings.locale, touchControls: settings.touchControls, touchScale: settings.touchScale, touchOpacity: settings.touchOpacity, touchLeftHanded: settings.touchLeftHanded })}>{t('settings.reset')}</button>
            </div>
            {(onExitGame || onReturnToGuild) && (
              <div className="flex flex-col gap-2 border-t border-cyan-400/20 pt-4" aria-label="Quick Settings exit actions">
                {armedExit && (
                  <p className="sleeves-note" role="alert">
                    Unsaved live match/run progress will be lost. Tap the same
                    exit again to confirm — story progress is saved first.
                  </p>
                )}
                <ReturnToGuildButton
                  onReturn={guardedExit('return-guild', onReturnToGuild)}
                  className="sleeves-title-btn"
                />
                {onExitGame && (
                  <button type="button" onClick={guardedExit('exit-game', onExitGame)} className="sleeves-title-btn sleeves-title-btn-ghost" aria-label={armedExit === 'exit-game' ? 'Tap again to exit game: unsaved match progress will be lost' : 'Exit Game: save story progress and go to the title screen'}>
                    <Home aria-hidden="true" className="h-5 w-5" />
                    {armedExit === 'exit-game'
                      ? 'Tap again to Exit Game — unsaved match/run lost'
                      : 'Exit Game (save & title screen)'}
                  </button>
                )}
              </div>
            )}
            <div className="sleeves-note">
              BGM cues: {BGM_CUES.map((c) => `${c.context} — ${c.title} (${c.assetId})`).join(' · ')}.
              Sakura Haze, Darkness Awaits and KungFu (fighting/arena/boss-rush/raid) are live hash-pinned renditions; the synth bed plays only until verified load or if loading fails.
            </div>
          </div>
        )}

        {tab === 'achievements' && (
          <div id="sleeves-tabpanel-achievements" role="tabpanel" aria-labelledby="sleeves-tab-achievements" className="mt-5">
            <h2 className="sleeves-heading">{t('settings.achievementsCount', { unlocked: unlocked.size, total: ACHIEVEMENTS.length })}</h2>
            {carriedAchievementIds.length > 0 && (
              <p className="sleeves-note mt-2">Achievements earned in earlier runs carry across New Game+ — they are display-only and grant nothing.</p>
            )}
            <ul className="mt-3 space-y-2">
              {ACHIEVEMENTS.map((a) => (
                <li key={a.id} className={`sleeves-row ${unlocked.has(a.id) ? 'sleeves-row-done' : ''}`}>
                  <span className="sleeves-tier">{a.tier}</span>
                  <span>
                    <strong>{a.name}</strong>
                    <span className="block text-xs opacity-80">{a.description}</span>
                  </span>
                  <span><span aria-hidden="true">{unlocked.has(a.id) ? '✓' : '—'}</span><span className="sr-only">{unlocked.has(a.id) ? t('common.unlocked') : t('common.locked')}</span></span>
                </li>
              ))}
            </ul>
            <h3 className="sleeves-heading mt-5">
              Tracked achievements ({trackedRows.filter((r) => r.unlocked).length} / {trackedRows.length})
            </h3>
            <p className="sleeves-note mt-2">
              Persistent, event-fed unlocks with progress — earned in any mode,
              kept across resets. Display-only; they grant nothing.
            </p>
            <ul className="mt-3 space-y-2">
              {trackedRows.map((row) => (
                <li key={row.id} className={`sleeves-row ${row.unlocked ? 'sleeves-row-done' : ''}`}>
                  <span aria-hidden="true">{row.glyph}</span>
                  <span>
                    <strong>{row.title}</strong>
                    <span className="block text-xs opacity-80">
                      {row.desc} · {row.tier} · {row.progress} / {row.target}
                      {row.unlocked && row.unlockedAt
                        ? ` · unlocked ${new Date(row.unlockedAt).toLocaleDateString()}` : ''}
                    </span>
                  </span>
                  <span>{row.unlocked ? '✓ Unlocked' : 'Locked'}</span>
                </li>
              ))}
            </ul>
            {onToggleCheat && (
              <RanksCheatsPanel
                unlockedAchievementIds={[...unlocked]}
                activeCheatIds={activeCheatIds}
                cheatAssisted={cheatAssisted}
                onToggleCheat={onToggleCheat}
              />
            )}
          </div>
        )}

        {tab === 'daily' && (
          <div id="sleeves-tabpanel-daily" role="tabpanel" aria-labelledby="sleeves-tab-daily" className="mt-5">
            <h2 className="sleeves-heading">{t('settings.dailyTitle', { date: formatDate(new Date(`${daily.date}T00:00:00Z`), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) })}</h2>
            <div className="sleeves-row sleeves-row-done mt-3">
              <span>
                <strong>{daily.title}</strong>
                <span className="block text-xs opacity-80">{daily.description}</span>
              </span>
            </div>
            <p className="sleeves-note mt-3">Same challenge for every player today; resets at UTC midnight. Display-only — no payout.</p>
            <DailyLoginPanel
              state={dailyLogin}
              onClaim={onClaimDailyLogin}
              notice={dailyLoginNotice}
            />
            {dailyView.challenge && (
              <div className="mt-4 space-y-2">
                <h3 className="sleeves-heading">
                  {dailyView.challenge.glyph} {dailyView.challenge.title}
                </h3>
                <p className="sleeves-note">
                  {dailyView.challenge.desc} Progress {dailyView.progress} / {dailyView.target}
                  {dailyView.completed
                    ? ` · Complete — ${dailyView.rewardTitle}`
                    : ' · Fed by real play (defeats, towers, landmarks), resets at UTC midnight.'}
                  {' '}Challenge streak {dailyView.streak} (best {dailyView.bestStreak},
                  {' '}{dailyView.totalCompleted} completed in total). {dailyView.note}
                </p>
                {dailyView.photoPrompt && (
                  <div className="sleeves-row">
                    <span>
                      <strong>Photo prompt</strong>
                      <span className="block text-xs opacity-80">{dailyView.photoPrompt}</span>
                    </span>
                    <button
                      type="button" className="sleeves-chip"
                      disabled={dailyView.photoDoneToday}
                      title={dailyView.photoDoneToday ? 'Already ticked done today' : undefined}
                      onClick={() => {
                        const result = markDailyPhotoDone(dailyState);
                        setDailyState(result.state);
                        saveDailyTrackerState(result.state);
                      }}
                    >
                      {dailyView.photoDoneToday ? '✓ Done today' : 'Mark photo done'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'links' && (
          <div id="sleeves-tabpanel-links" role="tabpanel" aria-labelledby="sleeves-tab-links" className="mt-5 max-h-[70vh] overflow-y-auto pr-1">
            <HostLinksPanel
              mode={mode}
              settings={settings}
              onSettingsChange={onSettingsChange}
              stats={stats}
              achievementIds={[...unlocked]}
            />
          </div>
        )}

        {tab === 'codex' && (
          <div id="sleeves-tabpanel-codex" role="tabpanel" aria-labelledby="sleeves-tab-codex" className="mt-5 max-h-[70vh] overflow-y-auto pr-1">
            <h2 className="sleeves-heading">
              {t('common.codex')} — {codexProg.read} / {codexProg.total} read ({codexProg.percent}%)
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button" aria-pressed={codexCategory === 'all'}
                className={`sleeves-chip ${codexCategory === 'all' ? 'sleeves-chip-active' : ''}`}
                onClick={() => setCodexCategory('all')}
              >
                All ({codexProg.total})
              </button>
              {codexCats.map((cat) => (
                <button
                  key={cat.id} type="button" aria-pressed={codexCategory === cat.id}
                  className={`sleeves-chip ${codexCategory === cat.id ? 'sleeves-chip-active' : ''}`}
                  onClick={() => setCodexCategory(cat.id)}
                >
                  {cat.glyph} {cat.label} {cat.read}/{cat.total}{cat.unread ? ` · ${cat.unread} unread` : ''}
                </button>
              ))}
              <label className="flex items-center gap-2 text-xs">
                Search codex
                <input
                  type="search" value={codexQuery}
                  onChange={(e) => setCodexQuery(e.target.value)}
                  className="sleeves-select" aria-label="Search codex entries"
                  placeholder="Title or text…"
                />
              </label>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_1.4fr]">
              <ul className="space-y-1">
                {codexRows.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      aria-pressed={e.id === codexId}
                      onClick={() => openCodex(e.id)}
                      className={`sleeves-chip w-full text-left ${e.id === codexId ? 'sleeves-chip-active' : ''}`}
                    >
                      {e.read ? '✓ ' : '● '}{e.title} <span className="opacity-60">· {e.kicker}{e.read ? '' : ' · unread'}</span>
                    </button>
                  </li>
                ))}
                {codexRows.length === 0 && (
                  <li className="sleeves-note">No codex entries match — clear the search or pick another category.</li>
                )}
              </ul>
              <article aria-live="polite" className="sleeves-note">
                <h3 className="sleeves-heading">{entry.title}</h3>
                <p className="mt-2 text-sm">{entry.body}</p>
              </article>
            </div>
            <h3 className="sleeves-heading mt-5">
              Field Journal — stamps {journal.stamps.count} / {journal.stamps.total}
              {' '}· {journal.stamps.label}
            </h3>
            <p className="sleeves-note mt-2">
              {journal.hostNote} Caravans: {journal.caravans.deliveries} deliveries recorded
              {journal.caravans.bestGrade ? ` · best ${journal.caravans.bestGrade.label}` : ''}.
              {' '}Read {Object.keys(journalState.read).length} / {journal.progress.total} entries.
            </p>
            <ul className="mt-3 space-y-2">
              {journal.entries.map((e) => {
                const read = e.read || journalState.read[e.id] !== undefined;
                return (
                  <li key={e.id} className={`sleeves-row ${e.stamped ? 'sleeves-row-done' : ''}`}>
                    <span aria-hidden="true">{e.glyph}</span>
                    <span>
                      <strong>{e.title}</strong>
                      <span className="block text-xs opacity-80">
                        {e.section}{e.stamped ? ' · stamped' : ''}{e.featured ? ' · featured today' : ''}
                        {e.status ? ` · ${e.status}` : ''}{read ? ' · read' : ' · unread'}
                      </span>
                      {journalId === e.id && <span className="block text-xs mt-1">{e.body}</span>}
                    </span>
                    <button
                      type="button" className="sleeves-chip" aria-expanded={journalId === e.id}
                      onClick={() => openJournal(e.id)}
                    >
                      {journalId === e.id ? 'Open' : 'Read'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

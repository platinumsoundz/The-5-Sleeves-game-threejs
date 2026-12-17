import React, { useEffect, useRef, useState } from 'react';
import {
  Eye, Gamepad2, Home, Keyboard, Monitor, RotateCcw, Smartphone, Volume2, X,
} from 'lucide-react';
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
    <section aria-label="Keyboard and controller bindings" className="pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-extrabold uppercase tracking-[0.16em] text-cyan-300">
          Key &amp; Controller Bindings
        </h4>
        <button
          type="button"
          className="sleeves-seg border border-cyan-400/30 text-xs"
          onClick={() => apply(defaultBindings(), 'Bindings reset to defaults.')}
        >
          Reset defaults
        </button>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed sleeves-hud-muted">
        Tap a binding, then press a key or button. Conflicts swap automatically.
        Controller prompts: <strong className="sleeves-hud-text">{CONTROLLER_FAMILY_LABELS[family]}</strong>
        {padId ? '' : ' (connect a controller to detect its glyphs)'}.
      </p>
      {notice && <p className="sleeves-note mt-2" role="status" aria-live="polite">{notice}</p>}
      <ul className="mt-2.5 grid grid-cols-1 gap-2 lg:grid-cols-2">
        {BINDING_ACTIONS.map((action) => {
          const prompt = promptForAction(bindings, action, family);
          const keyLabel = bindings.keyboard[action].length
            ? bindings.keyboard[action].map((c) => formatBindingValue('keyboard', c)).join(' / ')
            : 'Not bound';
          const listeningKey = listening?.device === 'keyboard' && listening.action === action;
          const listeningPad = listening?.device === 'gamepad' && listening.action === action;
          return (
            <li key={action} className="sleeves-setting-row !min-h-0 !flex-col !items-stretch !gap-2 !p-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <strong className="text-xs font-bold sleeves-hud-text">{ACTION_LABELS[action]}</strong>
                <span className="truncate text-[11px] sleeves-hud-muted">{prompt.display}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  className={`sleeves-seg truncate border px-2 text-[11px] ${listeningKey ? 'sleeves-seg-active' : 'sleeves-hud-border sleeves-hud-inset'}`}
                  aria-label={`Rebind keyboard for ${ACTION_LABELS[action]}, currently ${keyLabel}`}
                  onClick={() => setListening(listeningKey ? null : { device: 'keyboard', action })}
                >
                  {listeningKey ? 'Press a key… (Esc)' : `Key: ${keyLabel}`}
                </button>
                <button
                  type="button"
                  className={`sleeves-seg truncate border px-2 text-[11px] ${listeningPad ? 'sleeves-seg-active' : 'sleeves-hud-border sleeves-hud-inset'}`}
                  aria-label={`Rebind controller for ${ACTION_LABELS[action]}, currently ${prompt.ariaLabel}`}
                  onClick={() => setListening(listeningPad ? null : { device: 'gamepad', action })}
                >
                  {listeningPad ? 'Press button…' : `${prompt.glyph} ${prompt.buttonName}`}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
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
  onOpenTraverse?: () => void;
  stats: PlayerStats;
  fightState: FightingState;
  carriedAchievementIds?: readonly string[];
  dailyLogin: DailyLoginState;
  onClaimDailyLogin: () => void;
  dailyLoginNotice: string;
  activeCheatIds?: readonly string[];
  cheatAssisted?: boolean;
  onToggleCheat?: (cheatId: string) => void;
  frozenAchievementIds?: readonly string[] | null;
  mode?: GameMode;
  onExitGame?: () => void;
  onReturnToGuild?: () => void;
  exitAtRisk?: boolean;
}

const TABS: { id: PanelTab; labelKey: MessageKey }[] = [
  { id: 'settings', labelKey: 'common.settings' },
  { id: 'achievements', labelKey: 'common.achievements' },
  { id: 'daily', labelKey: 'common.daily' },
  { id: 'codex', labelKey: 'common.codex' },
  { id: 'links', labelKey: 'common.codex' },
];

type SettingsSectionId =
  | 'gameplay'
  | 'display-performance'
  | 'audio'
  | 'controls'
  | 'touch'
  | 'accessibility-language'
  | 'reset';

const SETTINGS_SECTION_ITEMS: { id: SettingsSectionId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'gameplay', label: 'Gameplay', icon: Gamepad2 },
  { id: 'display-performance', label: 'FPS & Display', icon: Monitor },
  { id: 'audio', label: 'Audio & BGM', icon: Volume2 },
  { id: 'controls', label: 'Controls', icon: Keyboard },
  { id: 'touch', label: 'Touch Pad', icon: Smartphone },
  { id: 'accessibility-language', label: 'Access & Lang', icon: Eye },
  { id: 'reset', label: 'Intro & Reset', icon: RotateCcw },
];

export const PresentationPanel: React.FC<Props> = ({
  tab, onTabChange, onClose, settings, onSettingsChange, onReplayIntro, onOpenTraverse, stats, fightState,
  carriedAchievementIds = [], dailyLogin, onClaimDailyLogin, dailyLoginNotice,
  activeCheatIds = [], cheatAssisted = false, onToggleCheat, frozenAchievementIds = null, mode = 'menu',
  onExitGame, onReturnToGuild, exitAtRisk = false,
}) => {
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('gameplay');
  // Perf HUD (perf-hud.js) lives in Settings, top-corner readout only —
  // bottom corners stay free for touch controls (platinum 2026-12-17).
  const [perfHudMode, setPerfHudMode] = useState<string>(() =>
    (window as unknown as { SleevesPerfHud?: { get?: () => { mode?: string } } })
      .SleevesPerfHud?.get?.()?.mode ?? 'off');
  const [achievementsSubTab, setAchievementsSubTab] = useState<'core' | 'tracked' | 'cheats'>('core');
  const [dailySubTab, setDailySubTab] = useState<'streak' | 'challenge'>('streak');
  const [codexSubTab, setCodexSubTab] = useState<'codex' | 'journal'>('codex');
  const [codexId, setCodexId] = useState(CODEX[0].id);
  const [armedExit, setArmedExit] = useState<ExitAction | null>(null);
  useEffect(() => { if (tab !== 'settings') setArmedExit(null); }, [tab]);
  const guardedExit = (action: ExitAction, run?: () => void) => () => {
    const step = exitConfirmStep({ armedAction: armedExit, action, atRisk: exitAtRisk });
    setArmedExit(step.armedAction);
    if (step.proceed) run?.();
  };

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
      <div
        ref={panelRef}
        className="sleeves-panel relative z-10 flex max-h-[92dvh] flex-col overflow-hidden"
        style={{ width: 'min(860px, 100%)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sleeves-panel-title"
      >
        <h2 id="sleeves-panel-title" className="sr-only">{t('settings.panelTitle')}</h2>

        {/* Top Console Tab Bar + Close */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-cyan-400/20">
          <div className="flex min-w-0 flex-1 overflow-x-auto" role="tablist" aria-label={t('settings.sections')}>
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
                className={`sleeves-tab whitespace-nowrap ${tab === tabDef.id ? 'sleeves-tab-active' : ''}`}
              >
                {tabDef.id === 'links' ? 'Host Links' : t(tabDef.labelKey)}
              </button>
            ))}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t('settings.closePanel')}
            className="sleeves-pause-tile !min-h-11 shrink-0 !rounded-xl !p-2.5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {tab === 'settings' && (
          <div id="sleeves-tabpanel-settings" role="tabpanel" aria-labelledby="sleeves-tab-settings" className="mt-3 flex min-h-0 flex-1 flex-col gap-3 text-sm">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="sleeves-heading text-base sm:text-lg">Quick Settings — FPS, audio &amp; controls</h2>
                <p className="text-[11px] sleeves-hud-muted">Home / Guide opens this panel. Exit actions save story progress first.</p>
              </div>
              <label className="flex items-center gap-1.5 text-xs md:hidden">
                <span className="sr-only">Settings section</span>
                <select
                  aria-label="Settings section"
                  value={settingsSection}
                  onChange={(e) => setSettingsSection(e.target.value as SettingsSectionId)}
                  className="sleeves-select text-xs font-bold"
                >
                  {SETTINGS_SECTION_ITEMS.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Split Console Settings Body: Left Rail on Desktop + Structured Rows */}
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-[196px_1fr]">
              <nav aria-label="Settings categories" className="hidden space-y-1 border-r border-cyan-400/15 pr-3 md:block">
                {SETTINGS_SECTION_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={settingsSection === item.id}
                      onClick={() => setSettingsSection(item.id)}
                      className={`sleeves-rail-btn ${settingsSection === item.id ? 'sleeves-rail-btn-active' : ''}`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="min-h-0 space-y-2.5 overflow-y-auto pr-0.5">
                {settingsSection === 'gameplay' && (
                  <>
                    <h3 className="sleeves-heading text-base">{t('settings.gameplay')}</h3>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-difficulty" className="font-semibold sleeves-hud-text">{t('settings.difficulty')}</label>
                      <select id="sleeves-difficulty"
                        value={settings.difficulty}
                        onChange={(e) => set({ difficulty: e.target.value as DifficultyId })}
                        className="sleeves-select text-xs font-semibold"
                        aria-label={t('settings.difficulty')}
                        aria-describedby="sleeves-difficulty-help"
                      >
                        {DIFFICULTIES.map((d) => (
                          <option key={d.id} value={d.id}>{d.label}{d.id === 'normal' ? ` ${t('settings.difficultyDefault')}` : ''}</option>
                        ))}
                      </select>
                    </div>
                    <p id="sleeves-difficulty-help" className="sleeves-note" aria-live="polite">
                      <strong>{difficultyProfile(settings.difficulty).label}.</strong>{' '}
                      {difficultyProfile(settings.difficulty).blurb}{' '}
                      {difficultyEffectsLine(settings.difficulty)}{' '}
                      Applies immediately and stacks with New Game+ prestige.
                    </p>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-day-night" className="font-semibold sleeves-hud-text">Day / night</label>
                      <select id="sleeves-day-night" value={settings.dayNight}
                        onChange={(e) => set({ dayNight: e.target.value as PresentationSettings['dayNight'] })}
                        className="sleeves-select text-xs font-semibold" aria-label="Day night mode">
                        <option value="cycle">Cycle</option><option value="day">Day</option><option value="dusk">Dusk</option><option value="night">Night</option>
                      </select>
                    </div>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-weather-effects" className="font-semibold sleeves-hud-text">Weather effects</label>
                      <select id="sleeves-weather-effects" value={settings.weatherEffects}
                        onChange={(e) => set({ weatherEffects: e.target.value as PresentationSettings['weatherEffects'] })}
                        className="sleeves-select text-xs font-semibold" aria-label="Weather effects">
                        <option value="auto">Auto</option><option value="full">Full</option><option value="reduced">Reduced</option><option value="off">Off</option>
                      </select>
                    </div>
                  </>
                )}

                {settingsSection === 'display-performance' && (
                  <>
                    <h3 className="sleeves-heading text-base">Display &amp; Performance (FPS)</h3>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-fps-cap" className="font-semibold sleeves-hud-text">FPS cap</label>
                      <select id="sleeves-fps-cap" value={String(settings.fpsCap)}
                        onChange={(e) => set({ fpsCap: (e.target.value === 'unlimited' ? 'unlimited' : Number(e.target.value)) as PresentationSettings['fpsCap'] })}
                        className="sleeves-select text-xs font-semibold" aria-label="FPS cap">
                        <option value="30">30 FPS</option><option value="60">60 FPS</option>
                        <option value="90">90 FPS</option><option value="120">120 FPS</option>
                        <option value="unlimited">Unlimited</option>
                      </select>
                    </div>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-quality" className="font-semibold sleeves-hud-text">Graphics quality</label>
                      <select id="sleeves-quality" value={settings.quality}
                        onChange={(e) => set({ quality: e.target.value as PresentationSettings['quality'] })}
                        className="sleeves-select text-xs font-semibold" aria-label="Graphics quality">
                        <option value="performance">Performance</option><option value="balanced">Balanced</option><option value="sharp">Sharp</option><option value="cinematic">Cinematic (PC)</option>
                      </select>
                    </div>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-render-scale" className="font-semibold sleeves-hud-text">
                        Render scale{' '}
                        <output htmlFor="sleeves-render-scale" className="ml-1.5 font-bold tabular-nums text-cyan-300">
                          {formatPercent(settings.renderScale)}
                        </output>
                      </label>
                      <input id="sleeves-render-scale" type="range" min={0.5} max={1} step={0.05} value={settings.renderScale}
                        onChange={(e) => set({ renderScale: Number(e.target.value) })} className="sleeves-range w-44" aria-label="Render scale" />
                    </div>
                    <label htmlFor="sleeves-fps-counter" className="sleeves-setting-row cursor-pointer">
                      <span className="font-semibold sleeves-hud-text">Show FPS counter</span>
                      <input id="sleeves-fps-counter" type="checkbox" checked={settings.showFpsCounter}
                        onChange={(e) => set({ showFpsCounter: e.target.checked })} aria-label="Show FPS counter" />
                    </label>
                    <div className="sleeves-setting-row">
                      <span className="font-semibold sleeves-hud-text">Perf HUD readout (F3)</span>
                      <button
                        type="button" className="sleeves-seg border border-cyan-400/40 text-xs font-bold text-cyan-200"
                        aria-pressed={perfHudMode !== 'off'}
                        aria-label={`Perf HUD readout, currently ${perfHudMode}. Activate to change.`}
                        onClick={() => {
                          const hud = (window as unknown as { SleevesPerfHud?: { cycleMode?: () => string } }).SleevesPerfHud;
                          setPerfHudMode(hud?.cycleMode?.() ?? 'off');
                        }}
                      >
                        {perfHudMode.toUpperCase()}
                      </button>
                    </div>
                    <div className="sleeves-setting-row">
                      <span className="text-xs sleeves-hud-muted">Auto-detect fastest stable FPS for this device</span>
                      <button
                        type="button" className="sleeves-seg border border-cyan-400/40 text-xs font-bold text-cyan-200"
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
                  </>
                )}

                {settingsSection === 'audio' && (
                  <>
                    <h3 className="sleeves-heading text-base">Audio &amp; Music</h3>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-music-volume" className="font-semibold sleeves-hud-text">
                        {t('settings.musicVolume')}{' '}
                        <output htmlFor="sleeves-music-volume" className="ml-1.5 font-bold tabular-nums text-cyan-300">
                          {formatPercent(settings.musicVolume)}
                        </output>
                      </label>
                      <input id="sleeves-music-volume"
                        type="range" min={0} max={1} step={0.05} value={settings.musicVolume}
                        onChange={(e) => set({ musicVolume: Number(e.target.value) })}
                        className="sleeves-range w-44"
                        aria-label={t('settings.musicVolume')}
                      />
                    </div>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-sfx-volume" className="font-semibold sleeves-hud-text">
                        {t('settings.sfxVolume')}{' '}
                        <output htmlFor="sleeves-sfx-volume" className="ml-1.5 font-bold tabular-nums text-cyan-300">
                          {formatPercent(settings.sfxVolume)}
                        </output>
                      </label>
                      <input
                        id="sleeves-sfx-volume"
                        type="range" min={0} max={1} step={0.05} value={settings.sfxVolume}
                        onChange={(e) => set({ sfxVolume: Number(e.target.value) })}
                        className="sleeves-range w-44"
                        aria-label={t('settings.sfxVolume')}
                      />
                    </div>
                    <label htmlFor="sleeves-auto-bgm" className="sleeves-setting-row cursor-pointer">
                      <span className="font-semibold sleeves-hud-text">{t('settings.contextBgm')}</span>
                      <input id="sleeves-auto-bgm" type="checkbox" checked={settings.autoBgm} onChange={(e) => set({ autoBgm: e.target.checked })} aria-label={t('settings.contextBgm')} />
                    </label>
                    <label htmlFor="sleeves-muted" className="sleeves-setting-row cursor-pointer">
                      <span className="font-semibold sleeves-hud-text">{t('settings.muteAll')}</span>
                      <input id="sleeves-muted" type="checkbox" checked={settings.muted} onChange={(e) => set({ muted: e.target.checked })} aria-label={t('settings.muteAll')} />
                    </label>
                    {/* Voice barks settings live here (no corner Voice
                        button): voice-barks.js moves its panel in. */}
                    <div data-voice-barks-settings />
                    <div className="sleeves-note">
                      BGM cues: {BGM_CUES.map((c) => `${c.context} — ${c.title} (${c.assetId})`).join(' · ')}.
                    </div>
                  </>
                )}

                {settingsSection === 'controls' && (
                  <>
                    <h3 className="sleeves-heading text-base">Controls &amp; Camera</h3>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-camera-sensitivity" className="font-semibold sleeves-hud-text">
                        {t('settings.cameraSensitivity')}{' '}
                        <output htmlFor="sleeves-camera-sensitivity" className="ml-1.5 font-bold tabular-nums text-cyan-300">
                          {settings.cameraSensitivity.toFixed(1)}x
                        </output>
                      </label>
                      <input
                        id="sleeves-camera-sensitivity"
                        type="range" min={0.4} max={2.2} step={0.1} value={settings.cameraSensitivity}
                        onChange={(e) => set({ cameraSensitivity: Number(e.target.value) })}
                        className="sleeves-range w-44"
                        aria-label={t('settings.cameraSensitivity')}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <label htmlFor="sleeves-invert-y" className="sleeves-setting-row cursor-pointer">
                        <span className="font-semibold sleeves-hud-text">Invert camera Y</span>
                        <input id="sleeves-invert-y" type="checkbox" checked={settings.invertY}
                          onChange={(e) => set({ invertY: e.target.checked })} aria-label="Invert camera Y" />
                      </label>
                      <label htmlFor="sleeves-screen-shake" className="sleeves-setting-row cursor-pointer">
                        <span className="font-semibold sleeves-hud-text">{t('settings.screenShake')}</span>
                        <input id="sleeves-screen-shake" type="checkbox" checked={settings.screenShake} onChange={(e) => set({ screenShake: e.target.checked })} aria-label={t('settings.screenShake')} />
                      </label>
                    </div>
                    <BindingsSection />
                  </>
                )}

                {settingsSection === 'touch' && (
                  <>
                    <h3 className="sleeves-heading text-base">{t('settings.touchLayout')}</h3>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-touch-mode" className="font-semibold sleeves-hud-text">On-Screen Touch Pad</label>
                      <select
                        id="sleeves-touch-mode"
                        value={settings.touchControls}
                        onChange={(e) => set({ touchControls: e.target.value as PresentationSettings['touchControls'] })}
                        className="sleeves-select text-xs font-semibold"
                        aria-label="On-screen touch controls mode"
                      >
                        <option value="auto">Auto (Touch Devices)</option>
                        <option value="on">Always On</option>
                        <option value="off">Off</option>
                      </select>
                    </div>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-touch-scale" className="font-semibold sleeves-hud-text">
                        {t('settings.touchScale')}{' '}
                        <output htmlFor="sleeves-touch-scale" className="ml-1.5 font-bold tabular-nums text-cyan-300">
                          {formatPercent(settings.touchScale)}
                        </output>
                      </label>
                      <input id="sleeves-touch-scale" type="range" min={0.8} max={1.3} step={0.05} value={settings.touchScale}
                        onChange={(e) => set({ touchScale: Number(e.target.value) })} className="sleeves-range w-44" aria-label={t('settings.touchScale')} />
                    </div>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-touch-opacity" className="font-semibold sleeves-hud-text">
                        {t('settings.touchOpacity')}{' '}
                        <output htmlFor="sleeves-touch-opacity" className="ml-1.5 font-bold tabular-nums text-cyan-300">
                          {formatPercent(settings.touchOpacity)}
                        </output>
                      </label>
                      <input id="sleeves-touch-opacity" type="range" min={0.4} max={1} step={0.05} value={settings.touchOpacity}
                        onChange={(e) => set({ touchOpacity: Number(e.target.value) })} className="sleeves-range w-44" aria-label={t('settings.touchOpacity')} />
                    </div>
                    <label htmlFor="sleeves-touch-left" className="sleeves-setting-row cursor-pointer">
                      <span className="font-semibold sleeves-hud-text">{t('settings.touchLeftHanded')}</span>
                      <input id="sleeves-touch-left" type="checkbox" checked={settings.touchLeftHanded}
                        onChange={(e) => set({ touchLeftHanded: e.target.checked })} aria-label={t('settings.touchLeftHanded')} />
                    </label>
                  </>
                )}

                {settingsSection === 'accessibility-language' && (
                  <>
                    <h3 className="sleeves-heading text-base">{t('settings.accessibilityAudio')}</h3>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-language" className="font-semibold sleeves-hud-text">{t('settings.language')}</label>
                      <select id="sleeves-language"
                        value={settings.locale}
                        onChange={(e) => {
                          const locale = e.target.value as LocaleCode;
                          set({ locale });
                          announce(translate(locale, 'app.languageChanged', { language: LOCALE_REGISTRY[locale].nativeName }));
                        }}
                        className="sleeves-select text-xs font-semibold"
                        aria-describedby="sleeves-language-help"
                      >
                        {LOCALES.map((l) => (
                          <option key={l.code} value={l.code} lang={l.code}>
                            {l.nativeName}{l.complete ? '' : ' · core UI'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p id="sleeves-language-help" className="sleeves-note">{t('settings.languageHelp')}</p>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-text-size" className="font-semibold sleeves-hud-text">{t('settings.textSize')}</label>
                      <select id="sleeves-text-size"
                        value={settings.textSize}
                        onChange={(e) => set({ textSize: e.target.value as PresentationSettings['textSize'] })}
                        className="sleeves-select text-xs font-semibold"
                        aria-label={t('settings.textSize')}
                      >
                        <option value="normal">{t('settings.textNormal')}</option>
                        <option value="large">{t('settings.textLarge')}</option>
                        <option value="extra-large">{t('settings.textExtraLarge')}</option>
                      </select>
                    </div>
                    <label htmlFor="sleeves-high-contrast" className="sleeves-setting-row cursor-pointer">
                      <span className="font-semibold sleeves-hud-text">{t('settings.highContrast')}</span>
                      <input id="sleeves-high-contrast" type="checkbox" checked={settings.highContrast} onChange={(e) => set({ highContrast: e.target.checked })} aria-label={t('settings.highContrast')} />
                    </label>
                    <div className="sleeves-setting-row">
                      <label htmlFor="sleeves-reduced-motion" className="font-semibold sleeves-hud-text">{t('settings.reducedMotion')}</label>
                      <select id="sleeves-reduced-motion"
                        value={settings.reducedMotion}
                        onChange={(e) => set({ reducedMotion: e.target.value as PresentationSettings['reducedMotion'] })}
                        className="sleeves-select text-xs font-semibold"
                        aria-label={t('settings.reducedMotion')}
                      >
                        <option value="auto">{t('settings.autoSystem')}</option>
                        <option value="on">{t('common.on')}</option>
                        <option value="off">{t('common.off')}</option>
                      </select>
                    </div>
                  </>
                )}

                {settingsSection === 'accessibility-language' && (
                  <>
                    <div className="sleeves-setting-row">
                      <span className="font-semibold sleeves-hud-text">Privacy choices</span>
                      <button
                        type="button" className="sleeves-seg border border-cyan-400/40 text-xs font-bold text-cyan-200"
                        aria-haspopup="dialog"
                        onClick={() => (window as unknown as { PlatinumAds?: { openPrivacyChoices?: () => void } })
                          .PlatinumAds?.openPrivacyChoices?.()}
                      >
                        Change / revoke
                      </button>
                    </div>
                    <div className="sleeves-setting-row">
                      <span className="font-semibold sleeves-hud-text">Privacy policy</span>
                      <a href="/privacy.html" className="sleeves-seg border border-cyan-400/40 text-xs font-bold text-cyan-200" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>
                        Open
                      </a>
                    </div>
                  </>
                )}

                {settingsSection === 'reset' && (
                  <>
                    <h3 className="sleeves-heading text-base">Launch intro &amp; Reset</h3>
                    <label htmlFor="sleeves-launch-intro" className="sleeves-setting-row cursor-pointer">
                      <span className="font-semibold sleeves-hud-text">Play Platinum Studioz startup on launch</span>
                      <input id="sleeves-launch-intro" type="checkbox" checked={settings.launchIntro} onChange={(e) => set({ launchIntro: e.target.checked })} aria-label="Play Platinum Studioz startup on launch" />
                    </label>
                    <label htmlFor="sleeves-launch-showcase" className="sleeves-setting-row cursor-pointer">
                      <span className="font-semibold sleeves-hud-text">Play 30s showcase after startup</span>
                      <input id="sleeves-launch-showcase" type="checkbox" checked={settings.launchShowcase} onChange={(e) => set({ launchShowcase: e.target.checked })} aria-label="Play 30s showcase after startup" />
                    </label>
                    <label htmlFor="sleeves-launch-preview-music" className="sleeves-setting-row cursor-pointer">
                      <span className="font-semibold sleeves-hud-text">Darkness Awaits under the 30s showcase (tap for sound)</span>
                      <input id="sleeves-launch-preview-music" type="checkbox" checked={settings.launchPreviewMusic} onChange={(e) => set({ launchPreviewMusic: e.target.checked })} aria-label="Play Darkness Awaits under the 30s showcase" />
                    </label>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {onReplayIntro && (
                        <button type="button" className="sleeves-pause-tile" onClick={onReplayIntro}>Replay intro</button>
                      )}
                      {onOpenTraverse && (
                        <button type="button" className="sleeves-pause-tile" onClick={onOpenTraverse}>Traverse Yard</button>
                      )}
                      <button
                        type="button"
                        className="sleeves-pause-tile border-rose-400/35"
                        onClick={() => onSettingsChange({
                          ...DEFAULT_SETTINGS,
                          locale: settings.locale,
                          touchControls: settings.touchControls,
                          touchScale: settings.touchScale,
                          touchOpacity: settings.touchOpacity,
                          touchLeftHanded: settings.touchLeftHanded,
                        })}
                      >
                        {t('settings.reset')}
                      </button>
                    </div>
                    <p className="sleeves-note">{t('settings.savedNote')}</p>
                  </>
                )}
              </div>
            </div>

            {(onExitGame || onReturnToGuild) && (
              <div className="sleeves-qs-exit flex flex-col shrink-0 border-t border-cyan-400/20 pt-2.5" aria-label="Quick Settings exit actions">
                {armedExit && (
                  <p className="sleeves-note mb-2" role="alert">
                    Unsaved live match/run progress will be lost. Tap again to confirm.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <ReturnToGuildButton
                    onReturn={guardedExit('return-guild', onReturnToGuild)}
                    className="sleeves-pause-tile justify-center"
                  />
                  {onExitGame && (
                    <button
                      type="button"
                      onClick={guardedExit('exit-game', onExitGame)}
                      className="sleeves-pause-tile justify-center"
                      aria-label={armedExit === 'exit-game' ? 'Tap again to exit game: unsaved match progress will be lost' : 'Exit Game: save story progress and go to the title screen'}
                    >
                      <Home aria-hidden="true" className="h-4 w-4 text-amber-300" />
                      {armedExit === 'exit-game'
                        ? 'Confirm Exit Game'
                        : 'Exit Game (save & title)'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'achievements' && (
          <div id="sleeves-tabpanel-achievements" role="tabpanel" aria-labelledby="sleeves-tab-achievements" className="mt-3 flex min-h-0 flex-1 flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="sleeves-heading text-base">{t('settings.achievementsCount', { unlocked: unlocked.size, total: ACHIEVEMENTS.length })}</h2>
              <div className="sleeves-segbar">
                <button type="button" aria-pressed={achievementsSubTab === 'core'} onClick={() => setAchievementsSubTab('core')} className={`sleeves-seg ${achievementsSubTab === 'core' ? 'sleeves-seg-active' : ''}`}>Milestones</button>
                <button type="button" aria-pressed={achievementsSubTab === 'tracked'} onClick={() => setAchievementsSubTab('tracked')} className={`sleeves-seg ${achievementsSubTab === 'tracked' ? 'sleeves-seg-active' : ''}`}>Tracked ({trackedRows.filter((r) => r.unlocked).length}/{trackedRows.length})</button>
                {onToggleCheat && (
                  <button type="button" aria-pressed={achievementsSubTab === 'cheats'} onClick={() => setAchievementsSubTab('cheats')} className={`sleeves-seg ${achievementsSubTab === 'cheats' ? 'sleeves-seg-active' : ''}`}>Ranks &amp; Cheats</button>
                )}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              {achievementsSubTab === 'core' && (
                <>
                  {carriedAchievementIds.length > 0 && (
                    <p className="sleeves-note mb-2">Achievements carry across New Game+ (display-only).</p>
                  )}
                  <ul className="space-y-2">
                    {ACHIEVEMENTS.map((a) => (
                      <li key={a.id} className={`sleeves-row ${unlocked.has(a.id) ? 'sleeves-row-done' : ''}`}>
                        <span className="sleeves-tier">{a.tier}</span>
                        <span className="flex-1">
                          <strong>{a.name}</strong>
                          <span className="block text-xs opacity-80">{a.description}</span>
                        </span>
                        <span><span aria-hidden="true">{unlocked.has(a.id) ? '✓' : '—'}</span><span className="sr-only">{unlocked.has(a.id) ? t('common.unlocked') : t('common.locked')}</span></span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {achievementsSubTab === 'tracked' && (
                <ul className="space-y-2">
                  {trackedRows.map((row) => (
                    <li key={row.id} className={`sleeves-row ${row.unlocked ? 'sleeves-row-done' : ''}`}>
                      <span aria-hidden="true">{row.glyph}</span>
                      <span className="flex-1">
                        <strong>{row.title}</strong>
                        <span className="block text-xs opacity-80">
                          {row.desc} · {row.tier} · {row.progress} / {row.target}
                          {row.unlocked && row.unlockedAt
                            ? ` · unlocked ${new Date(row.unlockedAt).toLocaleDateString()}` : ''}
                        </span>
                      </span>
                      <span>{row.unlocked ? '✓' : 'Locked'}</span>
                    </li>
                  ))}
                </ul>
              )}
              {achievementsSubTab === 'cheats' && onToggleCheat && (
                <RanksCheatsPanel
                  unlockedAchievementIds={[...unlocked]}
                  activeCheatIds={activeCheatIds}
                  cheatAssisted={cheatAssisted}
                  onToggleCheat={onToggleCheat}
                />
              )}
            </div>
          </div>
        )}

        {tab === 'daily' && (
          <div id="sleeves-tabpanel-daily" role="tabpanel" aria-labelledby="sleeves-tab-daily" className="mt-3 flex min-h-0 flex-1 flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="sleeves-heading text-base">{t('settings.dailyTitle', { date: formatDate(new Date(`${daily.date}T00:00:00Z`), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) })}</h2>
              <div className="sleeves-segbar">
                <button type="button" aria-pressed={dailySubTab === 'streak'} onClick={() => setDailySubTab('streak')} className={`sleeves-seg ${dailySubTab === 'streak' ? 'sleeves-seg-active' : ''}`}>Login Streak</button>
                <button type="button" aria-pressed={dailySubTab === 'challenge'} onClick={() => setDailySubTab('challenge')} className={`sleeves-seg ${dailySubTab === 'challenge' ? 'sleeves-seg-active' : ''}`}>Daily Ops</button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              {dailySubTab === 'streak' ? (
                <DailyLoginPanel
                  state={dailyLogin}
                  onClaim={onClaimDailyLogin}
                  notice={dailyLoginNotice}
                />
              ) : (
                <div className="space-y-3">
                  <div className="sleeves-row sleeves-row-done">
                    <span>
                      <strong>{daily.title}</strong>
                      <span className="block text-xs opacity-80">{daily.description}</span>
                    </span>
                  </div>
                  {dailyView.challenge && (
                    <div className="space-y-2">
                      <h3 className="sleeves-heading text-base">
                        {dailyView.challenge.glyph} {dailyView.challenge.title}
                      </h3>
                      <p className="sleeves-note">
                        {dailyView.challenge.desc} Progress {dailyView.progress} / {dailyView.target}
                        {dailyView.completed ? ` · Complete — ${dailyView.rewardTitle}` : ' · Resets UTC midnight.'}
                        {' '}Streak {dailyView.streak} (best {dailyView.bestStreak}, {dailyView.totalCompleted} total).
                      </p>
                      {dailyView.photoPrompt && (
                        <div className="sleeves-row">
                          <span className="flex-1">
                            <strong>Photo prompt</strong>
                            <span className="block text-xs opacity-80">{dailyView.photoPrompt}</span>
                          </span>
                          <button
                            type="button" className="sleeves-seg border border-cyan-400/35"
                            disabled={dailyView.photoDoneToday}
                            onClick={() => {
                              const result = markDailyPhotoDone(dailyState);
                              setDailyState(result.state);
                              saveDailyTrackerState(result.state);
                            }}
                          >
                            {dailyView.photoDoneToday ? '✓ Done' : 'Mark done'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'links' && (
          <div id="sleeves-tabpanel-links" role="tabpanel" aria-labelledby="sleeves-tab-links" className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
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
          <div id="sleeves-tabpanel-codex" role="tabpanel" aria-labelledby="sleeves-tab-codex" className="mt-3 flex min-h-0 flex-1 flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="sleeves-heading text-base">
                {t('common.codex')} · {codexProg.read}/{codexProg.total} ({codexProg.percent}%)
              </h2>
              <div className="sleeves-segbar">
                <button type="button" aria-pressed={codexSubTab === 'codex'} onClick={() => setCodexSubTab('codex')} className={`sleeves-seg ${codexSubTab === 'codex' ? 'sleeves-seg-active' : ''}`}>Codex</button>
                <button type="button" aria-pressed={codexSubTab === 'journal'} onClick={() => setCodexSubTab('journal')} className={`sleeves-seg ${codexSubTab === 'journal' ? 'sleeves-seg-active' : ''}`}>Journal ({journal.stamps.count}/{journal.stamps.total})</button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              {codexSubTab === 'codex' ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Codex category"
                      value={codexCategory}
                      onChange={(e) => setCodexCategory(e.target.value)}
                      className="sleeves-select text-xs"
                    >
                      <option value="all">All ({codexProg.total})</option>
                      {codexCats.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.glyph} {cat.label} ({cat.read}/{cat.total})
                        </option>
                      ))}
                    </select>
                    <input
                      type="search" value={codexQuery}
                      onChange={(e) => setCodexQuery(e.target.value)}
                      className="sleeves-select flex-1 text-xs" aria-label="Search codex entries"
                      placeholder="Search codex…"
                    />
                  </div>
                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-[1fr_1.4fr]">
                    <ul className="max-h-[30dvh] space-y-1 overflow-y-auto md:max-h-none">
                      {codexRows.map((e) => (
                        <li key={e.id}>
                          <button
                            type="button"
                            aria-pressed={e.id === codexId}
                            onClick={() => openCodex(e.id)}
                            className={`sleeves-rail-btn ${e.id === codexId ? 'sleeves-rail-btn-active' : ''}`}
                          >
                            <span className="truncate">{e.read ? '✓ ' : '● '}{e.title}</span>
                            <span className="ml-auto shrink-0 text-[11px] opacity-60">{e.kicker}</span>
                          </button>
                        </li>
                      ))}
                      {codexRows.length === 0 && (
                        <li className="sleeves-note">No codex entries match.</li>
                      )}
                    </ul>
                    <article aria-live="polite" className="sleeves-note">
                      <h3 className="sleeves-heading text-base">{entry.title}</h3>
                      <p className="mt-1.5 text-xs sm:text-sm">{entry.body}</p>
                    </article>
                  </div>
                </>
              ) : (
                <>
                  <p className="sleeves-note">
                    {journal.hostNote} Caravans: {journal.caravans.deliveries} deliveries
                    {journal.caravans.bestGrade ? ` · best ${journal.caravans.bestGrade.label}` : ''}.
                    {' '}Read {Object.keys(journalState.read).length} / {journal.progress.total}.
                  </p>
                  <ul className="mt-2.5 space-y-2">
                    {journal.entries.map((e) => {
                      const read = e.read || journalState.read[e.id] !== undefined;
                      return (
                        <li key={e.id} className={`sleeves-row ${e.stamped ? 'sleeves-row-done' : ''}`}>
                          <span aria-hidden="true">{e.glyph}</span>
                          <span className="flex-1">
                            <strong>{e.title}</strong>
                            <span className="block text-xs opacity-80">
                              {e.section}{e.stamped ? ' · stamped' : ''}{read ? ' · read' : ' · unread'}
                            </span>
                            {journalId === e.id && <span className="mt-1 block text-xs">{e.body}</span>}
                          </span>
                          <button
                            type="button" className="sleeves-seg border border-cyan-400/35 text-xs" aria-expanded={journalId === e.id}
                            onClick={() => openJournal(e.id)}
                          >
                            {journalId === e.id ? 'Open' : 'Read'}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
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

export type PanelTab = 'settings' | 'achievements' | 'daily' | 'codex' | 'links';

interface Props {
  tab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  onClose: () => void;
  settings: PresentationSettings;
  onSettingsChange: (s: PresentationSettings) => void;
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
  tab, onTabChange, onClose, settings, onSettingsChange, stats, fightState,
  carriedAchievementIds = [], dailyLogin, onClaimDailyLogin, dailyLoginNotice,
  activeCheatIds = [], cheatAssisted = false, onToggleCheat, frozenAchievementIds = null, mode = 'menu',
}) => {
  const [codexId, setCodexId] = useState(CODEX[0].id);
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="sleeves-note">{t('settings.savedNote')}</p>
              <button type="button" className="sleeves-chip" onClick={() => onSettingsChange({ ...DEFAULT_SETTINGS, locale: settings.locale, touchControls: settings.touchControls, touchScale: settings.touchScale, touchOpacity: settings.touchOpacity, touchLeftHanded: settings.touchLeftHanded })}>{t('settings.reset')}</button>
            </div>
            <div className="sleeves-note">
              BGM cues: {BGM_CUES.map((c) => `${c.context} — ${c.title} (${c.assetId})`).join(' · ')}.
              Sakura Haze, Darkness Awaits and the Ajaye jingle are live hash-pinned renditions; KungFu keeps the synth fallback until its rendition exists.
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
          <div id="sleeves-tabpanel-codex" role="tabpanel" aria-labelledby="sleeves-tab-codex" className="mt-5">
            <h2 className="sleeves-heading">{t('common.codex')}</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1fr_1.4fr]">
              <ul className="space-y-1">
                {CODEX.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      aria-pressed={e.id === codexId}
                      onClick={() => setCodexId(e.id)}
                      className={`sleeves-chip w-full text-left ${e.id === codexId ? 'sleeves-chip-active' : ''}`}
                    >
                      {e.title} <span className="opacity-60">· {e.category}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <article aria-live="polite" className="sleeves-note">
                <h3 className="sleeves-heading">{entry.title}</h3>
                <p className="mt-2 text-sm">{entry.body}</p>
              </article>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

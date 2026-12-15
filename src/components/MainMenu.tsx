import React, { useState } from 'react';
import {
  Swords, Compass, UserCog, Volume2, VolumeX, Music, Download, Upload,
  GraduationCap, Trophy, Skull, Crown, Ghost, Shirt, Users, Shield,
  Store, Home, Car, Fish, Ticket, Gamepad2, Keyboard, Smartphone,
} from 'lucide-react';
import { GameMode, MusicTrackId } from '../types/game';
import { MUSIC_TRACKS } from '../game/canon';
import type { PanelTab } from './PresentationPanel';
import { UnityBackground } from './UnityBackground';
import { MenuLogo } from './TitleMedia';
import { useI18n } from '../i18n/i18n';
import { LOCALES, type LocaleCode } from '../i18n/locales';
import type { ActiveInputKind } from '../game/inputManager';

type MenuSectionTab = 'play' | 'gear' | 'world' | 'system';

interface MainMenuProps {
  onSelectMode: (mode: GameMode) => void;
  assetsReady: boolean;
  muted: boolean;
  onToggleMute: () => void;
  musicTrack: MusicTrackId;
  onMusicTrackChange: (track: MusicTrackId) => void;
  onOpenPanel: (tab: PanelTab) => void;
  onOpenTutorial: () => void;
  arenaSummary: string;
  bossRushSummary: string;
  raidSummary: string;
  prestigeSummary: string;
  onOpenPrestige: () => void;
  recordsSummary: string;
  onOpenRecords: () => void;
  wardrobeSummary: string;
  onOpenWardrobe: () => void;
  guildSummary: string;
  onOpenGuild: () => void;
  marketplaceSummary: string;
  onOpenMarketplace: () => void;
  homeBaseSummary: string;
  onOpenHomeBase: () => void;
  armourySummary: string;
  onOpenArmoury: () => void;
  mountSummary: string;
  onOpenMounts: () => void;
  minigamesSummary: string;
  onOpenMinigames: () => void;
  battlePassSummary: string;
  onOpenBattlePass: () => void;
  onOpenFieldSystems?: () => void;
  dailySummary: string;
  seasonalSummary?: string;
  heroSummary?: string;
  onExportSave: () => void;
  onImportSave: (file: File) => void;
  saveNotice: string;
  locale: LocaleCode;
  onLocaleChange: (locale: LocaleCode) => void;
  onBackToTitle?: () => void;
  activeInput?: ActiveInputKind;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  onSelectMode,
  assetsReady,
  muted,
  onToggleMute,
  musicTrack,
  onMusicTrackChange,
  onOpenPanel,
  onOpenTutorial,
  arenaSummary,
  bossRushSummary,
  raidSummary,
  prestigeSummary,
  onOpenPrestige,
  recordsSummary,
  onOpenRecords,
  wardrobeSummary,
  onOpenWardrobe,
  guildSummary,
  onOpenGuild,
  marketplaceSummary,
  onOpenMarketplace,
  homeBaseSummary,
  onOpenHomeBase,
  armourySummary,
  onOpenArmoury,
  mountSummary,
  onOpenMounts,
  minigamesSummary,
  onOpenMinigames,
  battlePassSummary,
  onOpenBattlePass,
  onOpenFieldSystems,
  dailySummary,
  seasonalSummary,
  heroSummary,
  onExportSave,
  onImportSave,
  saveNotice,
  locale,
  onLocaleChange,
  onBackToTitle,
  activeInput = 'keyboard',
}) => {
  const importInputRef = React.useRef<HTMLInputElement | null>(null);
  const [section, setSection] = useState<MenuSectionTab>('play');
  const { t } = useI18n();

  const inputLabel =
    activeInput === 'gamepad' ? 'Controller' : activeInput === 'touch' ? 'Touch' : 'Keyboard';

  return (
    <div data-menu-root="main-menu" className="sleeves-shell sleeves-scroll-screen pointer-events-auto fixed inset-0 z-20 flex flex-col gap-3 overflow-y-auto px-3 py-3 sm:p-5 md:p-8">
      <UnityBackground context="menu" />
      <MenuLogo />

      {/* Clean Single-Row Top Bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-cyan-400/35 bg-zinc-950/90 px-3 py-2 text-xs text-zinc-200 shadow-lg">
          <span className="font-bold tracking-wider text-amber-300 uppercase">{t('menu.kicker')}</span>
          <span className="text-zinc-500" aria-hidden="true">·</span>
          <span className="text-zinc-300">{assetsReady ? t('menu.assetsReady') : t('menu.assetsLoading')}</span>
          <span className="hidden items-center gap-1 text-cyan-200 sm:inline-flex">
            <span className="text-zinc-500" aria-hidden="true">·</span>
            {activeInput === 'gamepad' ? <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
              : activeInput === 'touch' ? <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              : <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />}
            {inputLabel}
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sleeves-glass sleeves-circuit rounded-xl px-2.5 py-1.5 shadow-xl">
            <Music aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-purple-400" />
            <select
              value={musicTrack}
              onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
              className="max-w-[130px] bg-transparent text-xs font-medium text-zinc-200 outline-none sm:max-w-none"
              aria-label={t('common.musicPlayer')}
            >
              {MUSIC_TRACKS.map((tr) => (
                <option key={tr.id} value={tr.id} className="bg-zinc-950 text-zinc-100">
                  {tr.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 sleeves-glass sleeves-circuit rounded-xl px-2.5 py-1.5 shadow-xl">
            <label htmlFor="sleeves-menu-language" className="sr-only sm:not-sr-only text-xs font-medium text-zinc-300">
              {t('settings.language')}
            </label>
            <select
              id="sleeves-menu-language"
              value={locale}
              onChange={(e) => onLocaleChange(e.target.value as LocaleCode)}
              className="min-h-11 bg-transparent text-xs font-medium text-zinc-200 outline-none"
              aria-label={t('settings.language')}
            >
              {LOCALES.map((l) => (
                <option key={l.code} value={l.code} lang={l.code} className="bg-zinc-950 text-zinc-100">
                  {l.nativeName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            aria-pressed={muted}
            onClick={onToggleMute}
            className="flex min-h-11 items-center gap-1.5 sleeves-glass sleeves-circuit rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/60 hover:text-white"
          >
            {muted ? <VolumeX aria-hidden="true" className="h-4 w-4 text-zinc-400" /> : <Volume2 aria-hidden="true" className="h-4 w-4 text-emerald-400" />}
            <span className="hidden xs:inline">{muted ? t('common.audioMuted') : t('common.audioOn')}</span>
          </button>
        </div>
      </div>

      {/* Tabbed Hero & Mode Hub */}
      <div className="relative z-10 mx-auto my-auto w-full max-w-5xl">
        <div className="pointer-events-auto sleeves-glass sleeves-circuit rounded-2xl p-4 shadow-2xl sm:p-6 md:p-7">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
                {t('menu.badge')}
              </div>
              <h1 className="sleeves-title mt-1 text-2xl font-bold text-white sm:text-3xl md:text-5xl">
                {t('menu.title')}
              </h1>
              <p className="mt-1 max-w-2xl text-xs text-zinc-300 sm:text-sm">{t('menu.intro')}</p>
            </div>
            {(heroSummary || seasonalSummary) && (
              <div className="rounded-xl border border-cyan-400/20 bg-zinc-950/60 px-3 py-2 text-[11px] text-zinc-200 md:max-w-xs md:text-right">
                {heroSummary && <div className="font-semibold text-amber-200">{heroSummary}</div>}
                {seasonalSummary && <div className="mt-0.5 text-cyan-200/90">{seasonalSummary}</div>}
              </div>
            )}
          </div>

          {/* Section Tabs */}
          <div role="tablist" aria-label="Menu sections" className="mt-4 flex flex-wrap gap-1.5 border-b border-cyan-400/20 pb-3">
            {([
              { id: 'play', label: 'Play Modes' },
              { id: 'gear', label: 'Gear & Progress' },
              { id: 'world', label: 'Guild & Features' },
              { id: 'system', label: 'System & Saves' },
            ] as const).map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                role="tab"
                aria-selected={section === tabItem.id}
                onClick={() => setSection(tabItem.id)}
                className={`sleeves-chip text-xs font-bold ${section === tabItem.id ? 'sleeves-chip-active' : ''}`}
              >
                {tabItem.label}
              </button>
            ))}
            {onBackToTitle && (
              <button type="button" onClick={onBackToTitle} className="sleeves-chip ml-auto text-xs" title="Back to title screen">
                Title Screen
              </button>
            )}
          </div>

          {section === 'play' && (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label={t('mode.menu')}>
              <button
                type="button"
                onClick={() => onSelectMode('story')}
                className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-3.5 text-left sm:p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-emerald-500/20 p-2 text-emerald-400">
                    <Compass aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    {t('menu.storyTag')}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-base font-bold text-white sm:text-lg">{t('menu.story')}</div>
                  <div className="mt-1 text-xs text-zinc-300">{t('menu.storyDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectMode('fighting')}
                className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-3.5 text-left sm:p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-purple-500/20 p-2 text-purple-400">
                    <Swords aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
                    {t('menu.fightingTag')}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-base font-bold text-white sm:text-lg">{t('menu.fighting')}</div>
                  <div className="mt-1 text-xs text-zinc-300">{t('menu.fightingDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectMode('arena')}
                className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-3.5 text-left sm:p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-amber-500/20 p-2 text-amber-400">
                    <Trophy aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                    {t('menu.arenaTag')}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-base font-bold text-white sm:text-lg">{t('menu.arena')}</div>
                  <div className="mt-1 text-xs text-zinc-300">{t('menu.arenaDesc')} {arenaSummary}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectMode('boss-rush')}
                className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-3.5 text-left sm:p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-rose-500/20 p-2 text-rose-400">
                    <Skull aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-400">
                    {t('menu.bossRushTag')}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-base font-bold text-white sm:text-lg">{t('menu.bossRush')}</div>
                  <div className="mt-1 text-xs text-zinc-300">{t('menu.bossRushDesc')} {bossRushSummary}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectMode('raid')}
                className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-3.5 text-left sm:p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-cyan-500/20 p-2 text-cyan-300">
                    <Shield aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                    {t('menu.raidTag')}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-base font-bold text-white sm:text-lg">{t('menu.raid')}</div>
                  <div className="mt-1 text-xs text-zinc-300">{t('menu.raidDesc')} {raidSummary}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectMode('customizer')}
                className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-3.5 text-left sm:p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-sky-500/20 p-2 text-sky-400">
                    <UserCog aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                    {t('menu.studioTag')}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-base font-bold text-white sm:text-lg">{t('menu.studio')}</div>
                  <div className="mt-1 text-xs text-zinc-300">{t('menu.studioDesc')}</div>
                </div>
              </button>
            </div>
          )}

          {section === 'gear' && (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <button type="button" onClick={onOpenArmoury} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Shield aria-hidden="true" className="h-4 w-4 text-sky-400" /> Armoury
                </div>
                <p className="mt-1 text-xs text-sky-200/90">{armourySummary}</p>
              </button>
              <button type="button" onClick={onOpenMounts} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Car aria-hidden="true" className="h-4 w-4 text-emerald-400" /> Mounts &amp; Vehicles
                </div>
                <p className="mt-1 text-xs text-emerald-200/90">{mountSummary}</p>
              </button>
              <button type="button" onClick={onOpenWardrobe} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Shirt aria-hidden="true" className="h-4 w-4 text-fuchsia-400" /> {t('common.wardrobe')}
                </div>
                <p className="mt-1 text-xs text-fuchsia-200/90">{wardrobeSummary}</p>
              </button>
              <button type="button" onClick={onOpenPrestige} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Crown aria-hidden="true" className="h-4 w-4 text-amber-300" /> {t('common.newGamePlus')}
                </div>
                <p className="mt-1 text-xs text-amber-200/90">{prestigeSummary}</p>
              </button>
              <button type="button" onClick={onOpenRecords} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Ghost aria-hidden="true" className="h-4 w-4 text-cyan-300" /> {t('common.records')}
                </div>
                <p className="mt-1 text-xs text-cyan-200/90">{recordsSummary}</p>
              </button>
              {onOpenFieldSystems && (
                <button type="button" onClick={onOpenFieldSystems} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Compass aria-hidden="true" className="h-4 w-4 text-cyan-300" /> Field Systems
                  </div>
                  <p className="mt-1 text-xs text-cyan-200/90">Campaign, party &amp; Cipher, combo drill, save slots</p>
                </button>
              )}
              <button type="button" onClick={() => onOpenPanel('achievements')} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Trophy aria-hidden="true" className="h-4 w-4 text-amber-400" /> {t('common.achievements')}
                </div>
                <p className="mt-1 text-xs text-zinc-300">Milestones, ranks &amp; codex entries</p>
              </button>
            </div>
          )}

          {section === 'world' && (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <button type="button" onClick={() => onOpenPanel('daily')} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="text-sm font-bold text-white">{t('common.daily')}</div>
                <p className="mt-1 text-xs text-emerald-200/90">{dailySummary}</p>
              </button>
              <button type="button" onClick={onOpenBattlePass} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Ticket aria-hidden="true" className="h-4 w-4 text-amber-300" /> Season Pass
                </div>
                <p className="mt-1 text-xs text-amber-200/90">{battlePassSummary}</p>
              </button>
              <button type="button" onClick={onOpenGuild} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Users aria-hidden="true" className="h-4 w-4 text-amber-400" /> {t('common.guildFriends')}
                </div>
                <p className="mt-1 text-xs text-amber-200/90">{guildSummary}</p>
              </button>
              <button type="button" onClick={onOpenMarketplace} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Store aria-hidden="true" className="h-4 w-4 text-amber-300" /> {t('common.marketplace')}
                </div>
                <p className="mt-1 text-xs text-amber-200/90">{marketplaceSummary}</p>
              </button>
              <button type="button" onClick={onOpenHomeBase} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Home aria-hidden="true" className="h-4 w-4 text-cyan-300" /> {t('common.homeBase')}
                </div>
                <p className="mt-1 text-xs text-cyan-200/90">{homeBaseSummary}</p>
              </button>
              <button type="button" onClick={onOpenMinigames} className="sleeves-mode-btn rounded-xl p-3.5 text-left">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Fish aria-hidden="true" className="h-4 w-4 text-sky-400" /> Minigames
                </div>
                <p className="mt-1 text-xs text-sky-200/90">{minigamesSummary}</p>
              </button>
            </div>
          )}

          {section === 'system' && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => onOpenPanel('settings')} className="sleeves-chip">
                {t('common.settings')}
              </button>
              <button type="button" onClick={() => onOpenPanel('codex')} className="sleeves-chip">
                {t('common.codex')}
              </button>
              <button type="button" onClick={onOpenTutorial} className="sleeves-chip inline-flex items-center gap-1.5">
                <GraduationCap aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.tutorial')}
              </button>
              <button type="button" onClick={onExportSave} className="sleeves-chip inline-flex items-center gap-1.5">
                <Download aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.exportSave')}
              </button>
              <button type="button" onClick={() => importInputRef.current?.click()} className="sleeves-chip inline-flex items-center gap-1.5">
                <Upload aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.importSave')}
              </button>
            </div>
          )}

          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label={t('common.importSaveLabel')}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onImportSave(file);
            }}
          />
          {saveNotice && (
            <p className="mt-3 text-xs text-cyan-200" role="status" aria-live="polite">
              {saveNotice}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

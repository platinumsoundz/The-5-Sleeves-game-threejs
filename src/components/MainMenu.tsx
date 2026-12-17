import React, { useState } from 'react';
import {
  Swords, Compass, UserCog, Volume2, VolumeX, Music, Download, Upload,
  GraduationCap, Trophy, Skull, Crown, Ghost, Shirt, Users, Shield,
  Store, Home, Car, Fish, Ticket, Gamepad2, Keyboard, Sparkles,
  Mouse, Smartphone,
  Settings, BookOpen, Calendar, ArrowLeft, ChevronRight,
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
  onOpenBook1?: () => void;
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
  tokenShopSummary: string;
  onOpenTokenShop: () => void;
  homeBaseSummary: string;
  onOpenHomeBase: () => void;
  armourySummary: string;
  onOpenArmoury: () => void;
  mountSummary: string;
  onOpenMounts: () => void;
  minigamesSummary: string;
  onOpenMinigames: () => void;
  onOpenTraverse?: () => void;
  traverseSummary?: string;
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
  onReturnToGuild?: () => void;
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
  onOpenBook1,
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
  tokenShopSummary,
  onOpenTokenShop,
  homeBaseSummary,
  onOpenHomeBase,
  armourySummary,
  onOpenArmoury,
  mountSummary,
  onOpenMounts,
  minigamesSummary,
  onOpenMinigames,
  onOpenTraverse,
  traverseSummary,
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
  onReturnToGuild,
  activeInput = 'keyboard',
}) => {
  const importInputRef = React.useRef<HTMLInputElement | null>(null);
  const [section, setSection] = useState<MenuSectionTab>('play');
  const { t } = useI18n();

  const inputLabel =
    activeInput === 'gamepad' ? 'Controller' : activeInput === 'touch' ? 'Touch' : activeInput === 'mouse' ? 'Mouse' : 'Keyboard';

  return (
    <div
      data-menu-root="main-menu"
      className="sleeves-shell sleeves-no-scroll-shell pointer-events-auto fixed inset-0 z-20 flex flex-col gap-2 px-2.5 py-2 sm:gap-3 sm:p-5 md:p-6"
    >
      <UnityBackground context="menu" />
      <MenuLogo />

      {/* Top Utility Header Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {onBackToTitle && (
            <button
              type="button"
              onClick={onBackToTitle}
              title="Back to title screen"
              className="sleeves-gta-glass flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold sleeves-hud-text transition hover:border-amber-300"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              <span className="hidden sm:inline">Title</span>
            </button>
          )}
          <div className="min-w-0 text-[11px] sleeves-hud-muted">
            <span className="font-extrabold tracking-widest text-amber-300 uppercase">{t('menu.kicker')}</span>
            <span className="hidden opacity-50 sm:inline" aria-hidden="true"> · </span>
            <span className="hidden sleeves-hud-soft sm:inline">{assetsReady ? t('menu.assetsReady') : t('menu.assetsLoading')}</span>
            <span className="hidden items-center gap-1 text-cyan-200 md:inline-flex">
              <span className="opacity-50" aria-hidden="true"> · </span>
              {activeInput === 'gamepad' ? <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                : activeInput === 'touch' ? <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                : activeInput === 'mouse' ? <Mouse className="h-3.5 w-3.5" aria-hidden="true" />
                : <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />}
              {inputLabel}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="sleeves-gta-glass flex items-center gap-1.5 rounded-xl px-2">
            <Music aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-purple-300" />
            <select
              value={musicTrack}
              onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
              className="min-h-11 max-w-[92px] bg-transparent text-[11px] font-semibold sleeves-hud-text outline-none sm:max-w-[148px] sm:text-xs"
              aria-label={t('common.musicPlayer')}
            >
              {MUSIC_TRACKS.map((tr) => (
                <option key={tr.id} value={tr.id} className="sleeves-hud-deep sleeves-hud-text">
                  {tr.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sleeves-gta-glass hidden items-center rounded-xl px-2 sm:flex">
            <label htmlFor="sleeves-menu-language" className="sr-only">
              {t('settings.language')}
            </label>
            <select
              id="sleeves-menu-language"
              value={locale}
              onChange={(e) => onLocaleChange(e.target.value as LocaleCode)}
              className="min-h-11 bg-transparent text-xs font-semibold sleeves-hud-text outline-none"
              aria-label={t('settings.language')}
            >
              {LOCALES.map((l) => (
                <option key={l.code} value={l.code} lang={l.code} className="sleeves-hud-deep sleeves-hud-text">
                  {l.nativeName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onOpenPanel('settings')}
            aria-label="Quick Settings: FPS, audio and controls"
            className="sleeves-gta-glass flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold sleeves-hud-text transition hover:border-cyan-300"
          >
            <Settings aria-hidden="true" className="h-4 w-4 text-cyan-300" />
            <span className="hidden md:inline">Quick Settings</span>
          </button>
          {onReturnToGuild && (
            <button
              type="button"
              onClick={onReturnToGuild}
              className="sleeves-gta-glass flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold sleeves-hud-text transition hover:border-amber-300"
            >
              <Home aria-hidden="true" className="h-4 w-4 text-amber-300" />
              <span className="hidden sm:inline">Return to Guild</span>
            </button>
          )}
          <button
            type="button"
            aria-pressed={muted}
            aria-label={muted ? t('common.audioMuted') : t('common.audioOn')}
            onClick={onToggleMute}
            className="sleeves-gta-glass flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold sleeves-hud-text transition hover:border-cyan-300"
          >
            {muted ? <VolumeX aria-hidden="true" className="h-4 w-4 text-rose-300" /> : <Volume2 aria-hidden="true" className="h-4 w-4 text-emerald-300" />}
            <span className="hidden md:inline">{muted ? t('common.audioMuted') : t('common.audioOn')}</span>
          </button>
        </div>
      </header>

      {/* Main Command Console */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col">
        <div className="sleeves-glass sleeves-circuit flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl p-3 shadow-2xl sm:p-5">
          {/* Console Title & Operative Telemetry Line */}
          <div className="flex shrink-0 flex-wrap items-end justify-between gap-2 pb-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300">
                {t('menu.badge')}
              </div>
              <h1 className="sleeves-title mt-0.5 text-xl font-black sleeves-hud-text sm:text-3xl">
                {t('menu.title')}
              </h1>
              <p className="hidden text-xs sleeves-hud-muted sm:block">{t('menu.intro')}</p>
            </div>
            {(heroSummary || seasonalSummary) && (
              <div className="min-w-0 text-left text-[11px] md:max-w-sm md:text-right">
                {heroSummary && <div className="truncate font-bold text-amber-200">{heroSummary}</div>}
                {seasonalSummary && <div className="hidden truncate text-cyan-200/90 sm:block">{seasonalSummary}</div>}
              </div>
            )}
          </div>

          {/* Crisp Underline Navigation Tabs */}
          <div role="tablist" aria-label="Menu sections" className="sleeves-tabbar shrink-0">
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
                id={`menu-tab-${tabItem.id}`}
                aria-controls="menu-tabpanel"
                aria-selected={section === tabItem.id}
                tabIndex={section === tabItem.id ? 0 : -1}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                  e.preventDefault();
                  const tabs = ['play', 'gear', 'world', 'system'] as const;
                  const next = tabs[(tabs.indexOf(section) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
                  setSection(next);
                  requestAnimationFrame(() => document.getElementById(`menu-tab-${next}`)?.focus());
                }}
                onClick={() => setSection(tabItem.id)}
                className={`sleeves-tab min-w-0 flex-1 ${section === tabItem.id ? 'sleeves-tab-active' : ''}`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          {/* Active Section Viewport */}
          <div id="menu-tabpanel" role="tabpanel" aria-labelledby={`menu-tab-${section}`} className="mt-3 min-h-0 flex-1 overflow-y-auto pr-0.5">
            {section === 'play' && (
              <div
                className="grid h-full grid-cols-1 gap-2.5 lg:grid-cols-[1.08fr_1.42fr]"
                role="group"
                aria-label={t('mode.menu')}
              >
                {/* Hero Spotlight: Story Mode */}
                <button
                  type="button"
                  onClick={() => onSelectMode('story')}
                  className="sleeves-hero-card group flex flex-col justify-between rounded-2xl p-3.5 text-left sm:p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
                        <Compass aria-hidden="true" className="h-4 w-4 text-emerald-300" />
                        {t('menu.storyTag')}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-200/90">3rd / 1st Person</span>
                    </div>
                    <h2 className="sleeves-title mt-2 text-lg font-black sleeves-hud-text sm:mt-3 sm:text-2xl">
                      {t('menu.story')}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed sleeves-hud-muted sm:line-clamp-4 sm:text-sm">
                      {t('menu.storyDesc')}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-amber-300/25 pt-2.5 sm:mt-5 sm:pt-3.5">
                    <span className="text-xs font-semibold text-cyan-200/90">
                      Main Game · Sector 01
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-300 px-3.5 py-2 text-xs font-black uppercase tracking-wider sleeves-hud-on-accent transition group-hover:bg-amber-200">
                      Play Open World <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                </button>

                {/* Side Minigames (3D Fighting Arena) & Studio Grid */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between rounded-lg border border-purple-400/25 bg-purple-950/25 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-purple-200">
                    <span>Arena Duel · 3D Fighter &amp; Side Minigames</span>
                    <span className="hidden font-semibold text-cyan-200/75 sm:inline">Separate from Open World</span>
                  </div>
                  <div className="grid flex-1 grid-cols-2 gap-2 sm:gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectMode('fighting')}
                    className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-2.5 text-left sm:p-3.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <Swords aria-hidden="true" className="h-4 w-4 shrink-0 text-purple-300 sm:h-5 sm:w-5" />
                      <span className="truncate text-[10px] font-bold uppercase tracking-wider text-purple-300">
                        {t('menu.fightingTag')}
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="text-sm font-extrabold sleeves-hud-text sm:text-base">{t('menu.fighting')}</div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] sleeves-hud-muted sm:line-clamp-2 sm:text-xs">
                        {t('menu.fightingDesc')}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectMode('arena')}
                    className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-2.5 text-left sm:p-3.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <Trophy aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300 sm:h-5 sm:w-5" />
                      <span className="truncate text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        {t('menu.arenaTag')}
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="text-sm font-extrabold sleeves-hud-text sm:text-base">{t('menu.arena')}</div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] sleeves-hud-muted sm:line-clamp-2 sm:text-xs">
                        {arenaSummary || t('menu.arenaDesc')}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectMode('boss-rush')}
                    className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-2.5 text-left sm:p-3.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <Skull aria-hidden="true" className="h-4 w-4 shrink-0 text-rose-300 sm:h-5 sm:w-5" />
                      <span className="truncate text-[10px] font-bold uppercase tracking-wider text-rose-300">
                        {t('menu.bossRushTag')}
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="text-sm font-extrabold sleeves-hud-text sm:text-base">{t('menu.bossRush')}</div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] sleeves-hud-muted sm:line-clamp-2 sm:text-xs">
                        {bossRushSummary || t('menu.bossRushDesc')}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectMode('raid')}
                    className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-2.5 text-left sm:p-3.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <Shield aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-300 sm:h-5 sm:w-5" />
                      <span className="truncate text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        {t('menu.raidTag')}
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="text-sm font-extrabold sleeves-hud-text sm:text-base">{t('menu.raid')}</div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] sleeves-hud-muted sm:line-clamp-2 sm:text-xs">
                        {raidSummary || t('menu.raidDesc')}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectMode('customizer')}
                    className="sleeves-mode-btn group col-span-2 flex items-center justify-between gap-3 rounded-xl p-2.5 text-left sm:p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <UserCog aria-hidden="true" className="h-5 w-5 shrink-0 text-sky-300" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold sleeves-hud-text sm:text-base">{t('menu.studio')}</span>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                            · {t('menu.studioTag')}
                          </span>
                        </div>
                        <div className="truncate text-[11px] sleeves-hud-muted sm:text-xs">{t('menu.studioDesc')}</div>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                  </button>
                  </div>
                </div>
              </div>
            )}

            {section === 'gear' && (
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                <button type="button" onClick={onOpenArmoury} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Shield aria-hidden="true" className="h-4 w-4 shrink-0 text-sky-300" /> Armoury
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-sky-200/90 sm:text-xs">{armourySummary}</p>
                </button>
                <button type="button" onClick={onOpenMounts} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Car aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-300" /> Mounts &amp; Vehicles
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-emerald-200/90 sm:text-xs">{mountSummary}</p>
                </button>
                <button type="button" onClick={onOpenWardrobe} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Shirt aria-hidden="true" className="h-4 w-4 shrink-0 text-fuchsia-300" /> {t('common.wardrobe')}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-fuchsia-200/90 sm:text-xs">{wardrobeSummary}</p>
                </button>
                <button type="button" onClick={onOpenPrestige} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Crown aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> {t('common.newGamePlus')}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-amber-200/90 sm:text-xs">{prestigeSummary}</p>
                </button>
                <button type="button" onClick={onOpenRecords} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Ghost aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-300" /> {t('common.records')}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-cyan-200/90 sm:text-xs">{recordsSummary}</p>
                </button>
                {onOpenFieldSystems && (
                  <button type="button" onClick={onOpenFieldSystems} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                    <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                      <Compass aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-300" /> Field Systems
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] text-cyan-200/90 sm:text-xs">Party, Cipher &amp; save slots</p>
                  </button>
                )}
                <button type="button" onClick={() => onOpenPanel('achievements')} className="sleeves-mode-btn col-span-2 flex flex-col justify-between rounded-xl p-3 text-left sm:p-4 lg:col-span-1">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Trophy aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> {t('common.achievements')}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] sleeves-hud-muted sm:text-xs">Milestones, ranks &amp; codex</p>
                </button>
              </div>
            )}

            {section === 'world' && (
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                <button type="button" onClick={() => onOpenPanel('daily')} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Calendar aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-300" /> {t('common.daily')}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-emerald-200/90 sm:text-xs">{dailySummary}</p>
                </button>
                <button type="button" onClick={onOpenBattlePass} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Ticket aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> Season Pass
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-amber-200/90 sm:text-xs">{battlePassSummary}</p>
                </button>
                <button type="button" onClick={onOpenGuild} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Users aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> {t('common.guildFriends')}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-amber-200/90 sm:text-xs">{guildSummary}</p>
                </button>
                <button type="button" onClick={onOpenMarketplace} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Store aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> {t('common.marketplace')}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-amber-200/90 sm:text-xs">{marketplaceSummary}</p>
                </button>
                <button type="button" onClick={onOpenTokenShop} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Sparkles aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> Token Shop
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-amber-200/90 sm:text-xs">{tokenShopSummary}</p>
                </button>
                <button type="button" onClick={onOpenHomeBase} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Home aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-300" /> {t('common.homeBase')}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-cyan-200/90 sm:text-xs">{homeBaseSummary}</p>
                </button>
                <button type="button" onClick={onOpenMinigames} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                    <Fish aria-hidden="true" className="h-4 w-4 shrink-0 text-sky-300" /> Minigames
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-sky-200/90 sm:text-xs">{minigamesSummary}</p>
                </button>
                {onOpenTraverse && (
                  <button type="button" onClick={onOpenTraverse} className="sleeves-mode-btn flex flex-col justify-between rounded-xl p-3 text-left sm:p-4">
                    <div className="flex items-center gap-2 text-xs font-extrabold sleeves-hud-text sm:text-sm">
                      <Sparkles aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" /> Traverse Yard
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] text-amber-200/90 sm:text-xs">
                      {traverseSummary ?? 'Settlement · BMX & Pelican · Voxel Yard — touch, controller, P2 splitscreen.'}
                    </p>
                  </button>
                )}
              </div>
            )}

            {section === 'system' && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <button type="button" onClick={() => onOpenPanel('settings')} className="sleeves-mode-btn flex items-center gap-3 rounded-xl p-3.5 text-left">
                  <Settings aria-hidden="true" className="h-5 w-5 shrink-0 text-cyan-300" />
                  <div>
                    <div className="text-sm font-extrabold sleeves-hud-text">{t('common.settings')}</div>
                    <div className="text-[11px] sleeves-hud-muted">FPS, audio, keybinds &amp; accessibility</div>
                  </div>
                </button>
                <button type="button" onClick={() => onOpenPanel('codex')} className="sleeves-mode-btn flex items-center gap-3 rounded-xl p-3.5 text-left">
                  <BookOpen aria-hidden="true" className="h-5 w-5 shrink-0 text-amber-300" />
                  <div>
                    <div className="text-sm font-extrabold sleeves-hud-text">{t('common.codex')}</div>
                    <div className="text-[11px] sleeves-hud-muted">Sector lore, field journal &amp; entries</div>
                  </div>
                </button>
                {onOpenBook1 && (
                <button type="button" onClick={onOpenBook1} className="sleeves-mode-btn flex items-center gap-3 rounded-xl p-3.5 text-left">
                  <BookOpen aria-hidden="true" className="h-5 w-5 shrink-0 text-amber-300" />
                  <div>
                    <div className="text-sm font-extrabold sleeves-hud-text">Book 1 · Chapter 1</div>
                    <div className="text-[11px] sleeves-hud-muted">Before the Fogline — creation to first claim</div>
                  </div>
                </button>
                )}
                <button type="button" onClick={onOpenTutorial} className="sleeves-mode-btn flex items-center gap-3 rounded-xl p-3.5 text-left">
                  <GraduationCap aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-300" />
                  <div>
                    <div className="text-sm font-extrabold sleeves-hud-text">{t('common.tutorial')}</div>
                    <div className="text-[11px] sleeves-hud-muted">Movement, sleeves &amp; arena primer</div>
                  </div>
                </button>
                <button type="button" onClick={onExportSave} className="sleeves-mode-btn flex items-center gap-3 rounded-xl p-3.5 text-left">
                  <Download aria-hidden="true" className="h-5 w-5 shrink-0 text-sky-300" />
                  <div>
                    <div className="text-sm font-extrabold sleeves-hud-text">{t('common.exportSave')}</div>
                    <div className="text-[11px] sleeves-hud-muted">Download JSON device backup</div>
                  </div>
                </button>
                <button type="button" onClick={() => importInputRef.current?.click()} className="sleeves-mode-btn flex items-center gap-3 rounded-xl p-3.5 text-left">
                  <Upload aria-hidden="true" className="h-5 w-5 shrink-0 text-purple-300" />
                  <div>
                    <div className="text-sm font-extrabold sleeves-hud-text">{t('common.importSave')}</div>
                    <div className="text-[11px] sleeves-hud-muted">Restore from backup file</div>
                  </div>
                </button>
                <div className="sleeves-setting-row flex items-center justify-between gap-2 sm:hidden">
                  <label htmlFor="sleeves-menu-language-mobile" className="text-xs font-bold sleeves-hud-soft">
                    {t('settings.language')}
                  </label>
                  <select
                    id="sleeves-menu-language-mobile"
                    value={locale}
                    onChange={(e) => onLocaleChange(e.target.value as LocaleCode)}
                    className="sleeves-select text-xs"
                  >
                    {LOCALES.map((l) => (
                      <option key={l.code} value={l.code} lang={l.code}>
                        {l.nativeName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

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
            <p className="mt-2 shrink-0 text-xs font-semibold text-cyan-200" role="status" aria-live="polite">
              {saveNotice}
            </p>
          )}
        </div>
      </main>
    </div>
  );
};

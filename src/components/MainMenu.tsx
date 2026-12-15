import React from 'react';
import { Swords, Compass, UserCog, Volume2, VolumeX, Music, Download, Upload, GraduationCap, Trophy, Skull, Crown, Ghost, Shirt, Users, Shield, Store, Home, Car, Fish, Ticket } from 'lucide-react';
import { GameMode, MusicTrackId } from '../types/game';
import { MUSIC_TRACKS } from '../game/canon';
import type { PanelTab } from './PresentationPanel';
import { UnityBackground } from './UnityBackground';
import { useI18n } from '../i18n/i18n';
import { LOCALES, type LocaleCode } from '../i18n/locales';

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
  dailySummary: string;
  onExportSave: () => void;
  onImportSave: (file: File) => void;
  saveNotice: string;
  locale: LocaleCode;
  onLocaleChange: (locale: LocaleCode) => void;
  onBackToTitle?: () => void;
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
  dailySummary,
  onExportSave,
  onImportSave,
  saveNotice,
  locale,
  onLocaleChange,
  onBackToTitle,
}) => {
  const importInputRef = React.useRef<HTMLInputElement | null>(null);
  const { t } = useI18n();
  return (
    <div data-menu-root="main-menu" className="sleeves-shell sleeves-scroll-screen pointer-events-auto fixed inset-0 z-20 flex flex-col gap-4 overflow-y-auto p-4 sm:p-6 md:p-10">
      <UnityBackground context="menu" />
      {/* Top Bar */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto sleeves-glass sleeves-circuit rounded-xl px-4 py-2.5 shadow-xl">
          <div className="sleeves-kicker">
            {t('menu.kicker')}
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">
            {assetsReady ? t('menu.assetsReady') : t('menu.assetsLoading')}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div className="flex items-center gap-2 sleeves-glass sleeves-circuit rounded-xl px-3 py-2 shadow-xl">
            <Music aria-hidden="true" className="h-3.5 w-3.5 text-purple-400" />
            <select
              value={musicTrack}
              onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
              className="bg-transparent text-xs font-medium text-zinc-200 outline-none"
              aria-label={t('common.musicPlayer')}
            >
              {MUSIC_TRACKS.map((t) => (
                <option key={t.id} value={t.id} className="bg-zinc-950 text-zinc-100">
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 sleeves-glass sleeves-circuit rounded-xl px-3 py-2 shadow-xl">
            <label htmlFor="sleeves-menu-language" className="text-xs font-medium text-zinc-300">
              {t('settings.language')}
            </label>
            <select
              id="sleeves-menu-language"
              value={locale}
              onChange={(e) => onLocaleChange(e.target.value as LocaleCode)}
              className="min-h-11 bg-transparent text-xs font-medium text-zinc-200 outline-none"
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
            className="flex min-h-11 items-center gap-2 sleeves-glass sleeves-circuit rounded-xl px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/60 hover:text-white"
          >
            {muted ? <VolumeX aria-hidden="true" className="h-4 w-4 text-zinc-400" /> : <Volume2 aria-hidden="true" className="h-4 w-4 text-emerald-400" />}
            <span>{muted ? t('common.audioMuted') : t('common.audioOn')}</span>
          </button>
        </div>
      </div>

      {/* Bottom-Anchored Hero & Mode Selector */}
      <div className="relative z-10 mx-auto mt-auto w-full max-w-5xl">
        <div className="pointer-events-auto sleeves-glass sleeves-circuit rounded-2xl p-6 shadow-2xl md:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                {t('menu.badge')}
              </div>
              <h1 className="sleeves-title mt-3 text-3xl font-bold text-white md:text-5xl">
                {t('menu.title')}
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-zinc-300">{t('menu.intro')}</p>
            </div>
            <div className="text-xs font-mono text-emerald-400/90 md:text-right">
              <div>&quot;Rebind stabilises the world; it does not fix it.&quot;</div>
              <div className="mt-1 text-purple-400">&quot;Not Valerie. Not a copy. Cipher.&quot;</div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label={t('mode.menu')}>
            <button
              type="button"
              onClick={() => onSelectMode('story')}
              className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-emerald-500/20 p-2 text-emerald-400">
                  <Compass aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  {t('menu.storyTag')}
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold text-white">{t('menu.story')}</div>
                <div className="mt-1 text-xs text-zinc-300">
                  {t('menu.storyDesc')}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelectMode('fighting')}
              className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-purple-500/20 p-2 text-purple-400">
                  <Swords aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
                  {t('menu.fightingTag')}
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold text-white">{t('menu.fighting')}</div>
                <div className="mt-1 text-xs text-zinc-300">
                  {t('menu.fightingDesc')}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelectMode('arena')}
              className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-amber-500/20 p-2 text-amber-400">
                  <Trophy aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  {t('menu.arenaTag')}
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold text-white">{t('menu.arena')}</div>
                <div className="mt-1 text-xs text-zinc-300">
                  {t('menu.arenaDesc')} {arenaSummary}
                </div>
              </div>
            </button>


            <button
              type="button"
              onClick={() => onSelectMode('boss-rush')}
              className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-rose-500/20 p-2 text-rose-400">
                  <Skull aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-400">
                  {t('menu.bossRushTag')}
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold text-white">{t('menu.bossRush')}</div>
                <div className="mt-1 text-xs text-zinc-300">
                  {t('menu.bossRushDesc')} {bossRushSummary}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelectMode('raid')}
              className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-cyan-500/20 p-2 text-cyan-300">
                  <Shield aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  {t('menu.raidTag')}
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold text-white">{t('menu.raid')}</div>
                <div className="mt-1 text-xs text-zinc-300">
                  {t('menu.raidDesc')} {raidSummary}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelectMode('customizer')}
              className="sleeves-mode-btn group flex flex-col justify-between rounded-xl p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-sky-500/20 p-2 text-sky-400">
                  <UserCog aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  {t('menu.studioTag')}
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold text-white">{t('menu.studio')}</div>
                <div className="mt-1 text-xs text-zinc-300">
                  {t('menu.studioDesc')}
                </div>
              </div>
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {(['settings', 'achievements', 'daily', 'codex'] as PanelTab[]).map((tab) => (
              <button key={tab} type="button" onClick={() => onOpenPanel(tab)} className="sleeves-chip" title={tab === 'daily' ? dailySummary : undefined}>
                {t(tab === 'settings' ? 'common.settings' : tab === 'achievements' ? 'common.achievements' : tab === 'daily' ? 'common.daily' : 'common.codex')}
              </button>
            ))}
            <span className="text-[11px] text-emerald-200/90">{dailySummary}</span>
            <button type="button" onClick={onOpenTutorial} className="sleeves-chip inline-flex items-center gap-1.5" title="Replay the first-run briefing: modes, controls and your first objective">
              <GraduationCap aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.tutorial')}
            </button>
            <button type="button" onClick={onOpenPrestige} className="sleeves-chip inline-flex items-center gap-1.5" title={`${t('common.newGamePlus')} / Prestige — ${prestigeSummary}`}>
              <Crown aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.newGamePlus')}
            </button>
            <span className="text-[11px] text-amber-200/90">{prestigeSummary}</span>
            <button type="button" onClick={onOpenRecords} className="sleeves-chip inline-flex items-center gap-1.5" title={`Records & Replays — local leaderboards, personal bests and match ghosts. ${recordsSummary}`}>
              <Ghost aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.records')}
            </button>
            <span className="text-[11px] text-cyan-200/90">{recordsSummary}</span>
            <button type="button" onClick={onOpenWardrobe} className="sleeves-chip inline-flex items-center gap-1.5" title={`Wardrobe — display-only cosmetics, zero gameplay stats. ${wardrobeSummary}`}>
              <Shirt aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.wardrobe')}
            </button>
            <span className="text-[11px] text-fuchsia-200/90">{wardrobeSummary}</span>
            <button type="button" onClick={onOpenGuild} className="sleeves-chip inline-flex items-center gap-1.5" title={`Guild & Friends — local display shell on this device only, no online roster yet. ${guildSummary}`}>
              <Users aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.guildFriends')}
            </button>
            <span className="text-[11px] text-amber-200/90">{guildSummary}</span>
            <button type="button" onClick={onOpenMarketplace} className="sleeves-chip inline-flex items-center gap-1.5" title={`Marketplace & Inventory — local display shell: unpublished barter drafts and a watchlist on this device only, no prices or trading yet. ${marketplaceSummary}`}>
              <Store aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.marketplace')}
            </button>
            <span className="text-[11px] text-amber-200/90">{marketplaceSummary}</span>
            <button type="button" onClick={onOpenHomeBase} className="sleeves-chip inline-flex items-center gap-1.5" title={`Home Base — display-only housing plot on this device only, zero gameplay stats. ${homeBaseSummary}`}>
              <Home aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.homeBase')}
            </button>
            <span className="text-[11px] text-cyan-200/90">{homeBaseSummary}</span>
            <button type="button" onClick={onOpenArmoury} className="sleeves-chip inline-flex items-center gap-1.5" title={`Armoury — 12-slot armour & accessories with rarity, stats and enchantments. Worn bonuses apply in Story; hold [;] or touch BLOCK to guard. ${armourySummary}`}>
              <Shield aria-hidden="true" className="h-3.5 w-3.5" /> Armoury
            </button>
            <span className="text-[11px] text-sky-200/90">{armourySummary}</span>
            <button type="button" onClick={onOpenMounts} className="sleeves-chip inline-flex items-center gap-1.5" title={`Mounts & Vehicles — story traversal earned from achievements, Arena, Boss Rush and New Game+. Summon with [,] in Story Mode. ${mountSummary}`}>
              <Car aria-hidden="true" className="h-3.5 w-3.5" /> Mounts
            </button>
            <span className="text-[11px] text-emerald-200/90">{mountSummary}</span>
            <button type="button" onClick={onOpenMinigames} className="sleeves-chip inline-flex items-center gap-1.5" title={`Guild Minigames — Sleeve Fishing playable now, locked trial slots beside it. Display-only records on this device. ${minigamesSummary}`}>
              <Fish aria-hidden="true" className="h-3.5 w-3.5" /> Minigames
            </button>
            <span className="text-[11px] text-sky-200/90">{minigamesSummary}</span>
            <button type="button" onClick={onOpenBattlePass} className="sleeves-chip inline-flex items-center gap-1.5" title={`Season Pass — free display-only preview tied to the seasonal festival; no payment, purchases or gameplay stats. ${battlePassSummary}`}>
              <Ticket aria-hidden="true" className="h-3.5 w-3.5" /> Season Pass
            </button>
            <span className="text-[11px] text-amber-200/90">{battlePassSummary}</span>
            {onBackToTitle && (
              <button type="button" onClick={onBackToTitle} className="sleeves-chip" title="Back to the title screen (Esc)">
                Title Screen
              </button>
            )}
            <span className="mx-1 hidden h-5 w-px bg-cyan-300/20 sm:block" aria-hidden="true" />
            <button type="button" onClick={onExportSave} className="sleeves-chip inline-flex items-center gap-1.5" title="Download story progress, custom character, settings and bests as one JSON file">
              <Download aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.exportSave')}
            </button>
            <button type="button" onClick={() => importInputRef.current?.click()} className="sleeves-chip inline-flex items-center gap-1.5" title="Replace this device's save from an exported JSON file">
              <Upload aria-hidden="true" className="h-3.5 w-3.5" /> {t('common.importSave')}
            </button>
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
          </div>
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

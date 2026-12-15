import React, { useEffect, useRef, useState } from 'react';
import {
  Home,
  RotateCcw,
  Swords,
  Shield,
  Zap,
  Users,
  Cpu,
  CloudRain,
  Volume2,
  VolumeX,
  Trophy,
  Dumbbell,
  BookOpen,
  Flame,
  X,
  Gamepad2,
  Keyboard,
} from 'lucide-react';
import {
  AtmospherePreset,
  CharacterConfig,
  FightVsMode,
  FightingStageId,
  FightingState,
  MusicTrackId,
} from '../types/game';
import {
  ATMOSPHERE_PRESETS,
  DOMAINS,
  FIGHTER_ROSTER,
  FIGHTING_STAGES,
  MUSIC_TRACKS,
} from '../game/canon';
import { useI18n } from '../i18n/i18n';
import { useAnnounce, useFocusTrap } from './accessibility';
import { UnityBackground } from './UnityBackground';
import type { ActiveInputKind } from '../game/inputManager';

type FightActionTrigger =
  | 'melee' | 'cast' | 'blaster' | 'throw' | 'super' | 'launcher' | 'jump'
  | 'lp' | 'mp' | 'hp' | 'lk' | 'mk' | 'hk' | 'dash';

type SelectTab = 'match' | 'stage' | 'controls';

interface FightingHUDProps {
  fightState: FightingState;
  customConfig: CharacterConfig;
  ajayeConfig: CharacterConfig;
  atmosphere: AtmospherePreset;
  onAtmosphereChange: (preset: AtmospherePreset) => void;
  rainEnabled: boolean;
  onToggleRain: () => void;
  musicTrack: MusicTrackId;
  onMusicTrackChange: (track: MusicTrackId) => void;
  muted: boolean;
  onToggleMute: () => void;
  onStageChange: (stageId: FightingStageId) => void;
  onStartMatch: (
    p1: CharacterConfig,
    opponentId: string,
    vsMode: FightVsMode,
    stageId: FightingStageId,
  ) => void;
  onTriggerAction: (a: FightActionTrigger) => void;
  onBackToMenu: () => void;
  arenaResult?: { pointsEarned: number; newlyCleared: boolean; champion: boolean; rankTitle: string } | null;
  onArenaNext?: () => void;
  onArenaLadder?: () => void;
  bossRushHud?: { boss: number; total: number; elapsedLabel: string } | null;
  raidHud?: { phase: number; total: number; elapsedLabel: string; raidTitle: string } | null;
  touchUi?: boolean;
  activeInput?: ActiveInputKind;
  onOpenPause?: () => void;
  onOpenPhoto?: () => void;
}

export const FightingHUD: React.FC<FightingHUDProps> = ({
  fightState,
  customConfig,
  ajayeConfig,
  atmosphere,
  onAtmosphereChange,
  rainEnabled,
  onToggleRain,
  musicTrack,
  onMusicTrackChange,
  muted,
  onToggleMute,
  onStageChange,
  onStartMatch,
  onTriggerAction,
  onBackToMenu,
  arenaResult = null,
  onArenaNext,
  onArenaLadder,
  bossRushHud = null,
  raidHud = null,
  touchUi = false,
  activeInput = 'keyboard',
  onOpenPause,
  onOpenPhoto,
}) => {
  const [useCustomP1, setUseCustomP1] = useState(false);
  const [selectedOpponent, setSelectedOpponent] = useState('sensei');
  const [vsMode, setVsMode] = useState<FightVsMode>('arcade');
  const [stageId, setStageId] = useState<FightingStageId>(fightState.stageId);
  const [selectTab, setSelectTab] = useState<SelectTab>('match');
  const [movesOpen, setMovesOpen] = useState(false);
  const { t, formatNumber, formatPercent } = useI18n();
  const announce = useAnnounce();
  const movesRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(movesRef, { active: movesOpen, onEscape: () => setMovesOpen(false) });

  const announcedBannerRef = useRef<string | null>(null);
  useEffect(() => {
    if (fightState.phase === 'match-over' && fightState.bannerText
      && announcedBannerRef.current !== fightState.bannerText) {
      announcedBannerRef.current = fightState.bannerText;
      announce(fightState.bannerText);
    }
    if (fightState.phase !== 'match-over') announcedBannerRef.current = null;
  }, [fightState.phase, fightState.bannerText, announce]);

  const activeP1 = useCustomP1 ? customConfig : ajayeConfig;

  const handleStagePick = (id: FightingStageId) => {
    setStageId(id);
    onStageChange(id);
  };

  if (fightState.phase === 'select') {
    return (
      <div className="sleeves-scroll-screen pointer-events-auto fixed inset-0 z-20 flex items-center justify-center overflow-y-auto p-3 sm:p-5">
        <div className="sleeves-glass sleeves-circuit my-auto max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-2xl p-4 shadow-2xl sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="rounded-lg bg-purple-500/20 p-2 text-purple-400">
                <Swords className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-white sm:text-xl">3D Arcade Fighting Arena</h2>
                <p className="text-xs text-zinc-400">
                  6-Button 3D duels — LP/MP/HP, LK/MK/HK, Throws, EX Specials &amp; 5-Sleeves Super Arts
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToMenu}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white"
            >
              <Home className="h-3.5 w-3.5" />
              {t('common.menu')}
            </button>
          </div>

          <div role="tablist" aria-label="Arena setup tabs" className="mt-3 flex flex-wrap gap-1.5 border-b border-zinc-800 pb-2.5">
            {([
              { id: 'match', label: 'Fighters & Mode' },
              { id: 'stage', label: 'Stage & Atmosphere' },
              { id: 'controls', label: '6-Button Move List' },
            ] as const).map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                role="tab"
                aria-selected={selectTab === tabItem.id}
                onClick={() => setSelectTab(tabItem.id)}
                className={`sleeves-chip text-xs font-bold ${selectTab === tabItem.id ? 'sleeves-chip-active' : ''}`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          {selectTab === 'match' && (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setVsMode('arcade')}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    vsMode === 'arcade'
                      ? 'border-amber-400 bg-amber-950/40 text-amber-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5" />
                  Arcade Ladder
                </button>
                <button
                  type="button"
                  onClick={() => setVsMode('ai')}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    vsMode === 'ai'
                      ? 'border-emerald-400 bg-emerald-950/40 text-emerald-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Cpu className="h-3.5 w-3.5" />
                  1P vs AI
                </button>
                <button
                  type="button"
                  onClick={() => { setVsMode('local-2p'); if (selectedOpponent === 'cipher') setSelectedOpponent('sensei'); }}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    vsMode === 'local-2p'
                      ? 'border-purple-400 bg-purple-950/40 text-purple-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Local 2P
                </button>
                <button
                  type="button"
                  onClick={() => setVsMode('training')}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    vsMode === 'training'
                      ? 'border-sky-400 bg-sky-950/40 text-sky-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Dumbbell className="h-3.5 w-3.5" />
                  Training Dojo
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Player 1 Fighter
                  </div>
                  <div className="mt-2 space-y-2">
                    <button
                      type="button"
                      onClick={() => setUseCustomP1(false)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        !useCustomP1
                          ? 'border-emerald-400 bg-emerald-950/40'
                          : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                      }`}
                    >
                      <div className="text-sm font-bold text-white">Ajaye (Canon)</div>
                      <div className="text-xs text-zinc-400">
                        Left-Forearm Green Sleeve • Wind Domain
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseCustomP1(true)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        useCustomP1
                          ? 'border-sky-400 bg-sky-950/40'
                          : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                      }`}
                    >
                      <div className="text-sm font-bold text-white">{customConfig.name} (Custom)</div>
                      <div className="text-xs text-zinc-400">
                        Custom Studio Build • {DOMAINS[customConfig.sleeveDomain].name} Sleeve
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-purple-400">
                    {vsMode === 'arcade'
                      ? 'Arcade Gauntlet (4 Stages -> Sensei)'
                      : vsMode === 'local-2p'
                        ? 'Player 2 Fighter'
                        : vsMode === 'training'
                          ? 'Training Partner'
                          : 'Select Opponent'}
                  </div>
                  {vsMode === 'arcade' ? (
                    <div className="mt-2 rounded-xl border border-amber-500/40 bg-amber-950/25 p-4">
                      <div className="text-xs font-bold text-amber-300">4-STAGE TOURNAMENT LADDER</div>
                      <ol className="mt-2 space-y-1.5 text-xs text-zinc-300">
                        <li>1. Tower Sentinel (Fire Carbine)</li>
                        <li>2. MK-V Rebind Unit (Hydro Surge)</li>
                        <li>3. Cipher (sparring hologram only — non-playable, not a domain)</li>
                        <li className="font-bold text-amber-300">4. FINAL BOUT: Sensei — first to 3 clean touches, nonlethal</li>
                      </ol>
                    </div>
                  ) : (
                    <div className="mt-2 max-h-52 space-y-2 overflow-y-auto pr-1">
                      {/* Canon: Cipher is non-playable — AI hologram opponent only, never Player 2. */}
                      {FIGHTER_ROSTER.filter((opp) => vsMode !== 'local-2p' || opp.id !== 'cipher').map((opp) => (
                        <button
                          key={opp.id}
                          type="button"
                          onClick={() => setSelectedOpponent(opp.id)}
                          className={`w-full rounded-xl border p-3 text-left transition ${
                            selectedOpponent === opp.id
                              ? 'border-purple-400 bg-purple-950/40'
                              : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-white">{opp.name}</span>
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: opp.accentColor }} />
                          </div>
                          <div className="text-xs text-zinc-400">{opp.subtitle}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {selectTab === 'stage' && (
            <div className="mt-4 space-y-4">
              <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
                  3D Arena Stage
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {FIGHTING_STAGES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleStagePick(st.id)}
                      className={`rounded-xl border p-3 text-left text-xs font-semibold transition ${
                        stageId === st.id
                          ? 'border-emerald-400 bg-emerald-950/50 text-emerald-300'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {st.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {ATMOSPHERE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onAtmosphereChange(preset.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      atmosphere === preset.id
                        ? 'border-sky-400 bg-sky-950/40 text-sky-300'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onToggleRain}
                  className={`flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    rainEnabled
                      ? 'border-sky-400 bg-sky-950/40 text-sky-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <CloudRain className="h-3.5 w-3.5" />
                  Rain
                </button>
                <select
                  value={musicTrack}
                  onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 outline-none"
                  aria-label="Arena Music Track"
                >
                  {MUSIC_TRACKS.map((tr) => (
                    <option key={tr.id} value={tr.id}>{tr.label}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {selectTab === 'controls' && (
            <div className="mt-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-1">
                <div className="font-bold text-cyan-300">Keyboard 6-Button</div>
                <p>Punches: [J] Light · [I] Medium · [K] Heavy</p>
                <p>Kicks: [N] Light · [M] Medium · [,] Heavy</p>
                <p>Throw [U] · Slam [X] · EX [L] · Super [H/O] · Dash [Shift]</p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-1">
                <div className="font-bold text-amber-300">Controller &amp; Touch</div>
                <p>Punches: [X] LP · [Y] MP · [RB] HP</p>
                <p>Kicks: [A] LK · [B] MK · [RT] HK</p>
                <p>Guard [LB] · Dash [LT] · Throw [D-Left] · EX [D-Right] · Super [R3]</p>
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
            <div className="text-xs text-zinc-400">
              {vsMode === 'local-2p'
                ? 'P1: WASD + J/I/K / N/M/, + U/X/L/H • P2: Arrows + O/P/[/]'
                : 'Target-Chain Combos: LP -> MP -> HP or LK -> MK -> HK -> Special / Super'}
            </div>
            <button
              type="button"
              onClick={() => onStartMatch(activeP1, selectedOpponent, vsMode, stageId)}
              className="w-full rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 sm:w-auto"
            >
              {vsMode === 'arcade' ? 'Start Arcade Ladder' : vsMode === 'training' ? 'Enter Dojo' : 'Start 3D Match'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const p1SuperReady = fightState.p1Energy >= 100;
  const p2SuperReady = fightState.p2Energy >= 100;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-4 md:p-6">
      {/* Top Arcade HUD — fits cleanly inside 360px+ phones */}
      <div className="mx-auto w-full max-w-5xl space-y-1.5">
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-2 shadow-xl sm:gap-3 sm:p-3">
          {/* P1 Health & Super Gauge */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1 text-[11px] font-bold sm:text-xs">
              <span className="truncate text-emerald-400">{fightState.p1Name}</span>
              <span className="shrink-0 text-zinc-400">{t('hud.wins', { wins: fightState.p1Wins, count: fightState.p1Wins })}</span>
            </div>
            <div className="mt-1 h-3 w-full overflow-hidden rounded bg-zinc-800 sm:h-4" role="progressbar" aria-label={t('hud.healthOf', { name: fightState.p1Name })} aria-valuemin={0} aria-valuemax={fightState.p1MaxHp} aria-valuenow={Math.round(fightState.p1Hp)} aria-valuetext={`${formatNumber(Math.round(fightState.p1Hp))} / ${formatNumber(fightState.p1MaxHp)}${fightState.p1Hp / fightState.p1MaxHp <= 0.25 && fightState.p1Hp > 0 ? ` — ${t('hud.lowHealth')}` : ''}`}>
              <div
                className={`h-full transition-all duration-100 ${fightState.p1Hp / fightState.p1MaxHp <= 0.25 ? 'bg-rose-500 sleeves-bar-striped' : 'bg-emerald-500'}`}
                style={{ width: `${Math.max(0, (fightState.p1Hp / fightState.p1MaxHp) * 100)}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <div className="h-1.5 flex-1 max-w-[130px] overflow-hidden rounded bg-zinc-800 sm:h-2" role="progressbar" aria-label={t('hud.energyOf', { name: fightState.p1Name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fightState.p1Energy)}>
                  <div
                    className={`h-full transition-all ${p1SuperReady ? 'bg-amber-400' : 'bg-sky-400'}`}
                    style={{ width: `${fightState.p1Energy}%` }}
                  />
                </div>
                <span className={`shrink-0 text-[9px] font-extrabold sm:text-[10px] ${p1SuperReady ? 'text-amber-300' : 'text-zinc-400'}`}>
                  {p1SuperReady ? t('hud.superReady') : formatPercent(fightState.p1Energy / 100)}
                </span>
              </div>
              {fightState.p1Combo > 1 && (
                <span className="shrink-0 text-[10px] font-extrabold text-amber-400 sm:text-[11px]">
                  {t('hud.combo', { count: fightState.p1Combo })}
                </span>
              )}
            </div>
          </div>

          {/* Center Timer & Stage/Mode */}
          <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 py-1 sm:w-24 sm:py-1.5">
            <span className="text-[9px] font-bold uppercase text-zinc-400 sm:text-[10px]">
              {fightState.vsMode === 'arcade'
                ? t('hud.stage', { stage: fightState.arcadeStage, total: fightState.arcadeTotalStages })
                : fightState.vsMode === 'arena-ladder'
                  ? t('hud.rung', { stage: fightState.arcadeStage, total: fightState.arcadeTotalStages })
                  : fightState.vsMode === 'boss-rush'
                    ? t('hud.boss', { stage: fightState.arcadeStage, total: fightState.arcadeTotalStages })
                    : fightState.vsMode === 'raid'
                      ? t('hud.phase', { stage: raidHud?.phase ?? fightState.arcadeStage, total: raidHud?.total ?? fightState.arcadeTotalStages })
                      : fightState.vsMode === 'training'
                        ? t('hud.dojo')
                        : t('hud.round', { round: fightState.round })}
            </span>
            <span className="text-lg font-black tabular-nums text-white sm:text-2xl" role="timer" aria-label={fightState.vsMode === 'training' ? undefined : t('hud.timer', { seconds: Math.max(0, Math.ceil(fightState.timer)) })}>
              {fightState.vsMode === 'training' ? '∞' : formatNumber(Math.ceil(fightState.timer))}
            </span>
            {bossRushHud && (
              <span className="sleeves-bossrush-clock text-[9px] font-bold uppercase text-rose-300 sm:text-[10px]" role="timer">
                {t('hud.run', { time: bossRushHud.elapsedLabel })}
              </span>
            )}
            {raidHud && (
              <span className="sleeves-bossrush-clock text-[9px] font-bold uppercase text-cyan-300 sm:text-[10px]" role="timer">
                {t('hud.run', { time: raidHud.elapsedLabel })}
              </span>
            )}
          </div>

          {/* P2 Health & Super Gauge */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1 text-[11px] font-bold sm:text-xs">
              <span className="shrink-0 text-zinc-400">{t('hud.wins', { wins: fightState.p2Wins, count: fightState.p2Wins })}</span>
              <span className="truncate text-purple-400">{fightState.p2Name}</span>
            </div>
            <div className="mt-1 h-3 w-full overflow-hidden rounded bg-zinc-800 sm:h-4" role="progressbar" aria-label={t('hud.healthOf', { name: fightState.p2Name })} aria-valuemin={0} aria-valuemax={fightState.p2MaxHp} aria-valuenow={Math.round(fightState.p2Hp)} aria-valuetext={`${formatNumber(Math.round(fightState.p2Hp))} / ${formatNumber(fightState.p2MaxHp)}${fightState.p2Hp / fightState.p2MaxHp <= 0.25 && fightState.p2Hp > 0 ? ` — ${t('hud.lowHealth')}` : ''}`}>
              <div
                className={`ml-auto h-full transition-all duration-100 ${fightState.p2Hp / fightState.p2MaxHp <= 0.25 ? 'bg-rose-500 sleeves-bar-striped' : 'bg-purple-500'}`}
                style={{ width: `${Math.max(0, (fightState.p2Hp / fightState.p2MaxHp) * 100)}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between gap-1.5">
              {fightState.p2Combo > 1 ? (
                <span className="shrink-0 text-[10px] font-extrabold text-rose-400 sm:text-[11px]">
                  {t('hud.combo', { count: fightState.p2Combo })}
                </span>
              ) : <span />}
              <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
                <span className={`shrink-0 text-[9px] font-extrabold sm:text-[10px] ${p2SuperReady ? 'text-amber-300' : 'text-zinc-400'}`}>
                  {p2SuperReady ? t('hud.superReady') : formatPercent(fightState.p2Energy / 100)}
                </span>
                <div className="h-1.5 flex-1 max-w-[130px] overflow-hidden rounded bg-zinc-800 sm:h-2" role="progressbar" aria-label={t('hud.energyOf', { name: fightState.p2Name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fightState.p2Energy)}>
                  <div
                    className={`ml-auto h-full transition-all ${p2SuperReady ? 'bg-amber-400' : 'bg-purple-400'}`}
                    style={{ width: `${fightState.p2Energy}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Top Utility Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            {onOpenPause && (
              <button
                type="button"
                onClick={onOpenPause}
                aria-label="Pause (Escape)"
                className="flex min-h-9 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/92 px-2.5 py-1 text-[11px] font-bold text-white hover:border-cyan-400"
              >
                ☰ Pause
              </button>
            )}
            {touchUi && (
              <>
                <button
                  type="button"
                  onClick={() => setMovesOpen(true)}
                  className="flex min-h-9 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/92 px-2.5 py-1 text-[11px] font-semibold text-zinc-200"
                >
                  <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                  Moves
                </button>
                <button
                  type="button"
                  aria-pressed={muted}
                  onClick={onToggleMute}
                  className="flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950/92 p-1.5 text-zinc-300"
                  aria-label={muted ? t('common.unmute') : t('common.mute')}
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
                </button>
              </>
            )}
          </div>

          {fightState.calloutText && !fightState.bannerText && (
            <div role="status" className="mx-auto rounded-lg border border-amber-400/60 bg-zinc-950/92 px-3 py-1 text-[11px] font-black tracking-widest text-amber-300 shadow-lg sm:text-xs">
              {fightState.calloutText}
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-1.5">
            {onOpenPhoto && (
              <button
                type="button"
                onClick={onOpenPhoto}
                aria-label={t('app.photoLabel')}
                className="flex min-h-9 items-center rounded-lg border border-zinc-800 bg-zinc-950/92 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:border-cyan-400"
              >
                {t('app.photo')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Command Card / Moveset Modal */}
      {movesOpen && (
        <div className="sleeves-shell pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4">
          <UnityBackground context="pause" />
          <div ref={movesRef} role="dialog" aria-modal="true" aria-labelledby="fighting-moves-title" tabIndex={-1} className="sleeves-glass sleeves-circuit relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl p-4 shadow-2xl sm:p-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-400" />
                <h3 id="fighting-moves-title" className="sleeves-heading">6-Button Command List</h3>
              </div>
              <button
                type="button"
                onClick={() => setMovesOpen(false)}
                aria-label={t('common.close')}
                className="flex min-h-11 min-w-11 items-center justify-center rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">Light / Med / Heavy Punch</span>
                <span className="font-mono text-emerald-400">[J/I/K] · Pad X/Y/RB</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">Light / Med / Heavy Kick</span>
                <span className="font-mono text-amber-400">[N/M/,] · Pad A/B/RT</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">Close Throw (Breaks Block)</span>
                <span className="font-mono text-rose-400">[U] · Pad D-Left</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">Breaker Slam (Launcher)</span>
                <span className="font-mono text-orange-400">[X] · Pad D-Down</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">EX Sleeve Special</span>
                <span className="font-mono text-sky-400">[L] · 35% Meter</span>
              </div>
              <div className="flex justify-between rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2">
                <span className="font-bold text-amber-300">5-Sleeves Super Art</span>
                <span className="font-mono text-amber-300">[H/O] · Pad R3 · 100%</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">Move / Dash / Jump / Block</span>
                <span className="font-mono text-zinc-400">A-D / Shift / W / Hold S</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {fightState.bannerText && (
        <div className="pointer-events-none flex justify-center">
          <div className="rounded-2xl border border-emerald-400/50 bg-zinc-950/92 px-5 py-4 text-center shadow-2xl sm:px-8">
            <div className="text-2xl font-black tracking-wider text-white sm:text-4xl md:text-5xl">
              {fightState.bannerText}
            </div>
            {fightState.phase === 'match-over' && arenaResult && (
              <p className="mt-2 text-sm font-bold text-amber-300" role="status">
                {arenaResult.champion
                  ? t('results.champion')
                  : arenaResult.newlyCleared
                    ? t('results.rungCleared', { rank: arenaResult.rankTitle.toUpperCase() })
                    : t('results.pointsBanked')}
                {` • ${t('results.points', { points: arenaResult.pointsEarned })}`}
              </p>
            )}
            {fightState.phase === 'match-over' && fightState.vsMode === 'raid' && raidHud && (
              <p className="mt-2 text-sm font-bold text-cyan-200" role="status">
                {fightState.winner === 'p1'
                  ? raidHud.phase >= raidHud.total
                    ? t('results.raidCleared', { time: raidHud.elapsedLabel })
                    : t('results.phaseDown', { boss: raidHud.phase, time: raidHud.elapsedLabel })
                  : t('results.raidWipe', { boss: raidHud.phase, total: raidHud.total, time: raidHud.elapsedLabel })}
              </p>
            )}
            {fightState.phase === 'match-over' && fightState.vsMode === 'boss-rush' && bossRushHud && (
              <p className="mt-2 text-sm font-bold text-rose-300" role="status">
                {fightState.winner === 'p1'
                  ? bossRushHud.boss >= bossRushHud.total
                    ? t('results.rushCleared', { time: bossRushHud.elapsedLabel })
                    : t('results.bossDown', { boss: bossRushHud.boss, time: bossRushHud.elapsedLabel })
                  : t('results.runOver', { boss: bossRushHud.boss, total: bossRushHud.total, time: bossRushHud.elapsedLabel })}
              </p>
            )}
            {fightState.phase === 'match-over' && (
              <div className="pointer-events-auto mt-4 flex flex-wrap justify-center gap-2 sm:gap-3">
                {arenaResult && onArenaNext && (
                  <button
                    type="button"
                    onClick={onArenaNext}
                    className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-zinc-950 hover:bg-amber-300"
                  >
                    <Trophy className="h-4 w-4" />
                    {t('results.nextRung')}
                  </button>
                )}
                {arenaResult && onArenaLadder && (
                  <button
                    type="button"
                    onClick={onArenaLadder}
                    className="flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-zinc-900 px-4 py-2 text-xs font-bold text-amber-200 hover:text-white"
                  >
                    {t('results.ladder')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onStartMatch(activeP1, fightState.p2Id, fightState.vsMode, fightState.stageId)}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  {fightState.vsMode === 'boss-rush' ? t('results.restartRun') : fightState.vsMode === 'raid' ? t('results.restartRaid') : t('results.rematch')}
                </button>
                <button
                  type="button"
                  onClick={onBackToMenu}
                  className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:text-white"
                >
                  <Home className="h-4 w-4" />
                  {t('common.mainMenu')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expanded Bottom 6-Button Arcade Bar — visible when touch controls are hidden (Controller / KB+Mouse) */}
      {!touchUi && (
        <div className="mx-auto flex w-full max-w-5xl items-center justify-center">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/92 px-3 py-2 shadow-xl">
            <span className="hidden items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-950/40 px-2 py-1 text-[10px] font-bold uppercase text-cyan-200 sm:inline-flex">
              {activeInput === 'gamepad' ? <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />}
              {activeInput === 'gamepad' ? 'Pad' : '6-Btn'}
            </span>
            <button type="button" onClick={() => onTriggerAction('lp')} className="rounded-lg border border-sky-500/40 bg-zinc-900 px-2 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400">
              LP {activeInput === 'gamepad' ? '[X]' : '[J]'}
            </button>
            <button type="button" onClick={() => onTriggerAction('mp')} className="rounded-lg border border-amber-500/40 bg-zinc-900 px-2 py-1.5 text-xs font-bold text-amber-200 hover:border-amber-400">
              MP {activeInput === 'gamepad' ? '[Y]' : '[I]'}
            </button>
            <button type="button" onClick={() => onTriggerAction('hp')} className="rounded-lg border border-rose-500/40 bg-zinc-900 px-2 py-1.5 text-xs font-bold text-rose-200 hover:border-rose-400">
              HP {activeInput === 'gamepad' ? '[RB]' : '[K]'}
            </button>
            <button type="button" onClick={() => onTriggerAction('lk')} className="rounded-lg border border-sky-500/40 bg-zinc-900 px-2 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400">
              LK {activeInput === 'gamepad' ? '[A]' : '[N]'}
            </button>
            <button type="button" onClick={() => onTriggerAction('mk')} className="rounded-lg border border-amber-500/40 bg-zinc-900 px-2 py-1.5 text-xs font-bold text-amber-200 hover:border-amber-400">
              MK {activeInput === 'gamepad' ? '[B]' : '[M]'}
            </button>
            <button type="button" onClick={() => onTriggerAction('hk')} className="rounded-lg border border-rose-500/40 bg-zinc-900 px-2 py-1.5 text-xs font-bold text-rose-200 hover:border-rose-400">
              HK {activeInput === 'gamepad' ? '[RT]' : '[,]'}
            </button>
            <button type="button" onClick={() => onTriggerAction('throw')} className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:border-rose-400">
              Throw [U]
            </button>
            <button type="button" onClick={() => onTriggerAction('launcher')} className="rounded-lg border border-orange-500/40 bg-orange-950/40 px-2.5 py-1.5 text-xs font-semibold text-orange-300 hover:border-orange-400">
              Slam [X]
            </button>
            <button
              type="button"
              onClick={() => onTriggerAction('blaster')}
              disabled={fightState.p1Energy < 35}
              className="flex items-center gap-1 rounded-lg border border-sky-500/50 bg-sky-950/50 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:border-sky-400 disabled:opacity-40"
            >
              <Zap className="h-3.5 w-3.5" /> EX [L]
            </button>
            <button
              type="button"
              onClick={() => onTriggerAction('super')}
              disabled={!p1SuperReady}
              className={`flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-black transition ${
                p1SuperReady
                  ? 'border-amber-400 bg-amber-500 text-zinc-950 hover:bg-amber-400'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-500'
              }`}
            >
              <Flame className="h-3.5 w-3.5" /> SUPER
            </button>
            <button type="button" onClick={() => onTriggerAction('dash')} className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs font-semibold text-zinc-200 hover:border-cyan-400">
              Dash
            </button>
            <button type="button" onClick={() => onTriggerAction('jump')} className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs font-semibold text-zinc-200 hover:border-sky-400">
              Jump
            </button>
            <div className="hidden items-center gap-1 px-1.5 text-[11px] text-zinc-400 lg:flex">
              <Shield className="h-3.5 w-3.5" /> {activeInput === 'gamepad' ? 'LB Block' : 'Hold S Block'}
            </div>
            <button
              type="button"
              onClick={() => setMovesOpen(true)}
              className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:border-emerald-500/50"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-400" /> Moves
            </button>
            <button
              type="button"
              aria-pressed={muted}
              onClick={onToggleMute}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:text-white"
              aria-label={muted ? t('common.unmute') : t('common.mute')}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            </button>
            <button
              type="button"
              onClick={onBackToMenu}
              className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white"
            >
              <Home className="h-3.5 w-3.5" /> {t('common.menu')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

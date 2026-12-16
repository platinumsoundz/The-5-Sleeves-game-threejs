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
  Mouse,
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
  /** Hold-to-block for pointer users (mouse bar had no block control). */
  onHeldBlock?: (down: boolean) => void;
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
  onHeldBlock,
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
  const [deckOpen, setDeckOpen] = useState(false);
  const [blockHeld, setBlockHeld] = useState(false);
  const setBlock = (down: boolean) => { setBlockHeld(down); onHeldBlock?.(down); };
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
      <div className="sleeves-no-scroll-shell pointer-events-auto fixed inset-0 z-20 flex items-center justify-center p-2 sm:p-4">
        <div className="sleeves-glass sleeves-circuit flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl p-3 shadow-2xl sm:p-5">
          <div className="flex shrink-0 items-center justify-between gap-2 pb-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Swords className="h-5 w-5 shrink-0 text-purple-300" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="sleeves-title truncate text-base font-black sleeves-hud-text sm:text-xl">
                  3D Fighting Minigame · Side Arena
                </h2>
                <p className="hidden truncate text-xs sleeves-hud-muted sm:block">
                  Optional arcade duel minigame · LP/MP/HP · LK/MK/HK · Throws &amp; 5-Sleeves Supers
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToMenu}
              className="sleeves-pause-tile !min-h-11 shrink-0"
            >
              <Home className="h-3.5 w-3.5 text-cyan-300" />
              {t('common.mainMenu')}
            </button>
          </div>

          <div role="tablist" aria-label="Arena setup tabs" className="sleeves-tabbar shrink-0">
            {([
              { id: 'match', label: 'Fighters' },
              { id: 'stage', label: 'Stage & FX' },
              { id: 'controls', label: 'Move List' },
            ] as const).map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                role="tab"
                aria-selected={selectTab === tabItem.id}
                onClick={() => setSelectTab(tabItem.id)}
                className={`sleeves-tab flex-1 ${selectTab === tabItem.id ? 'sleeves-tab-active' : ''}`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto py-3 pr-0.5">
            {selectTab === 'match' && (
              <>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => setVsMode('arcade')}
                    className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                      vsMode === 'arcade'
                        ? 'border-amber-300 bg-amber-950/45 text-amber-200'
                        : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5 shrink-0" />
                    Arcade
                  </button>
                  <button
                    type="button"
                    onClick={() => setVsMode('ai')}
                    className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                      vsMode === 'ai'
                        ? 'border-emerald-300 bg-emerald-950/45 text-emerald-200'
                        : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
                    }`}
                  >
                    <Cpu className="h-3.5 w-3.5 shrink-0" />
                    1P vs AI
                  </button>
                  <button
                    type="button"
                    onClick={() => { setVsMode('local-2p'); if (selectedOpponent === 'cipher') setSelectedOpponent('sensei'); }}
                    className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                      vsMode === 'local-2p'
                        ? 'border-purple-300 bg-purple-950/45 text-purple-200'
                        : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    Local 2P
                  </button>
                  <button
                    type="button"
                    onClick={() => setVsMode('training')}
                    className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                      vsMode === 'training'
                        ? 'border-sky-300 bg-sky-950/45 text-sky-200'
                        : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
                    }`}
                  >
                    <Dumbbell className="h-3.5 w-3.5 shrink-0" />
                    Dojo
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      Player 1 Fighter
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5 md:grid-cols-1">
                      <button
                        type="button"
                        onClick={() => setUseCustomP1(false)}
                        className={`min-h-11 rounded-xl border p-2.5 text-left transition ${
                          !useCustomP1
                            ? 'border-emerald-300 bg-emerald-950/45'
                            : 'sleeves-hud-border sleeves-hud-inset hover:border-cyan-400/50'
                        }`}
                      >
                        <div className="truncate text-xs font-extrabold sleeves-hud-text sm:text-sm">Ajaye (Canon)</div>
                        <div className="truncate text-[11px] sleeves-hud-muted">
                          Blue Sleeve · Wind
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseCustomP1(true)}
                        className={`min-h-11 rounded-xl border p-2.5 text-left transition ${
                          useCustomP1
                            ? 'border-sky-300 bg-sky-950/45'
                            : 'sleeves-hud-border sleeves-hud-inset hover:border-cyan-400/50'
                        }`}
                      >
                        <div className="truncate text-xs font-extrabold sleeves-hud-text sm:text-sm">{customConfig.name}</div>
                        <div className="truncate text-[11px] sleeves-hud-muted">
                          Custom · {DOMAINS[customConfig.sleeveDomain].name}
                        </div>
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                      {vsMode === 'arcade'
                        ? 'Arcade Gauntlet (4 Stages -> Sensei)'
                        : vsMode === 'local-2p'
                          ? 'Player 2 Fighter'
                          : vsMode === 'training'
                            ? 'Training Partner'
                            : 'Select Opponent'}
                    </div>
                    {vsMode === 'arcade' ? (
                      <div className="mt-1.5 rounded-xl border border-amber-400/40 bg-amber-950/25 p-3">
                        <div className="text-xs font-extrabold text-amber-300">4-STAGE TOURNAMENT LADDER</div>
                        <ol className="mt-1.5 space-y-1 text-[11px] sleeves-hud-muted">
                          <li>1. Tower Sentinel (Fire Carbine)</li>
                          <li>2. MK-V Rebind Unit (Hydro Surge)</li>
                          <li>3. Cipher (sparring hologram only — non-playable, not a domain)</li>
                          <li className="font-bold text-amber-300">4. FINAL BOUT: Sensei — first to 3 clean touches</li>
                        </ol>
                      </div>
                    ) : (
                      <div className="mt-1.5 max-h-[28dvh] space-y-1.5 overflow-y-auto pr-1 sm:max-h-52">
                        {/* Canon: Cipher is non-playable — AI hologram opponent only, never Player 2. */}
                        {FIGHTER_ROSTER.filter((opp) => vsMode !== 'local-2p' || opp.id !== 'cipher').map((opp) => (
                          <button
                            key={opp.id}
                            type="button"
                            onClick={() => setSelectedOpponent(opp.id)}
                            className={`min-h-11 w-full rounded-xl border px-3 py-2 text-left transition ${
                              selectedOpponent === opp.id
                                ? 'border-purple-300 bg-purple-950/45'
                                : 'sleeves-hud-border sleeves-hud-inset hover:border-cyan-400/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-extrabold sleeves-hud-text sm:text-sm">{opp.name}</span>
                              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: opp.accentColor }} />
                            </div>
                            <div className="truncate text-[11px] sleeves-hud-muted">{opp.subtitle}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {selectTab === 'stage' && (
              <div className="space-y-3">
                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider sleeves-hud-soft">
                    3D Arena Stage
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {FIGHTING_STAGES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleStagePick(st.id)}
                        className={`min-h-11 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                          stageId === st.id
                            ? 'border-emerald-300 bg-emerald-950/50 text-emerald-200'
                            : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
                        }`}
                      >
                        {st.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider sleeves-hud-muted">
                      Atmosphere
                    </span>
                    <select
                      value={atmosphere}
                      onChange={(e) => onAtmosphereChange(e.target.value as AtmospherePreset)}
                      aria-label="Arena Atmosphere"
                      className="sleeves-select min-h-11 w-full text-xs"
                    >
                      {ATMOSPHERE_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>{preset.label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider sleeves-hud-muted">
                      Music Track
                    </span>
                    <select
                      value={musicTrack}
                      onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
                      className="sleeves-select min-h-11 w-full text-xs"
                      aria-label="Arena Music Track"
                    >
                      {MUSIC_TRACKS.map((tr) => (
                        <option key={tr.id} value={tr.id}>{tr.label}</option>
                      ))}
                    </select>
                  </label>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={onToggleRain}
                      aria-pressed={rainEnabled}
                      className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                        rainEnabled
                          ? 'border-sky-300 bg-sky-950/45 text-sky-200'
                          : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
                      }`}
                    >
                      <CloudRain className="h-4 w-4" />
                      Rain FX: {rainEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {selectTab === 'controls' && (
              <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                <div className="sleeves-setting-row block space-y-1">
                  <div className="font-bold text-cyan-300">Keyboard 6-Button</div>
                  <p className="sleeves-hud-muted">Punches: [J] Light · [I] Medium · [K] Heavy</p>
                  <p className="sleeves-hud-muted">Kicks: [N] Light · [M] Medium · [,] Heavy</p>
                  <p className="sleeves-hud-muted">Throw{activeInput === 'mouse' ? '' : ' [U]'} · Slam{activeInput === 'mouse' ? '' : ' [X]'} · EX{activeInput === 'mouse' ? '' : ' [L]'} · Super{activeInput === 'mouse' ? '' : ' [H/O]'} · Dash{activeInput === 'mouse' ? '' : ' [Shift]'}</p>
                </div>
                <div className="sleeves-setting-row block space-y-1">
                  <div className="font-bold text-amber-300">Controller &amp; Touch</div>
                  <p className="sleeves-hud-muted">Punches: [X] LP · [Y] MP · [RB] HP</p>
                  <p className="sleeves-hud-muted">Kicks: [A] LK · [B] MK · [RT] HK</p>
                  <p className="sleeves-hud-muted">Guard [LB] · Dash [LT] · Throw [D-Left] · EX [D-Right] · Super [R3]</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-cyan-400/20 pt-2.5">
            <div className="hidden text-xs sleeves-hud-muted sm:block">
              {vsMode === 'local-2p'
                ? 'P1: WASD + J/I/K / N/M/, + U/X/L/H · P2: Arrows + O/P/[/]'
                : 'Target-Chain Combos: LP -> MP -> HP or LK -> MK -> HK -> Special / Super'}
            </div>
            <button
              type="button"
              onClick={() => onStartMatch(activeP1, selectedOpponent, vsMode, stageId)}
              className="min-h-11 w-full rounded-xl bg-amber-300 px-6 py-2 text-sm font-black uppercase tracking-wider sleeves-hud-on-accent transition hover:bg-amber-200 sm:w-auto"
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
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-1.5 sm:p-3">
      {/* GTA Perimeter Top Edge: Slim Arcade Health Bars + Corner Shortcuts */}
      <div className="mx-auto w-full max-w-6xl space-y-1">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl sleeves-gta-glass px-2 py-1.5 sm:gap-3 sm:px-3 sm:py-2">
          {/* P1 Health & Super Gauge */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1 text-[10px] font-bold sm:text-xs">
              <span className="truncate text-emerald-300">{fightState.p1Name}</span>
              <span className="shrink-0 tabular-nums sleeves-hud-muted">{t('hud.wins', { wins: fightState.p1Wins, count: fightState.p1Wins })}</span>
            </div>
            <div className="mt-0.5 h-2.5 w-full overflow-hidden rounded sleeves-hud-track sm:h-3" role="progressbar" aria-label={t('hud.healthOf', { name: fightState.p1Name })} aria-valuemin={0} aria-valuemax={fightState.p1MaxHp} aria-valuenow={Math.round(fightState.p1Hp)} aria-valuetext={`${formatNumber(Math.round(fightState.p1Hp))} / ${formatNumber(fightState.p1MaxHp)}${fightState.p1Hp / fightState.p1MaxHp <= 0.25 && fightState.p1Hp > 0 ? ` — ${t('hud.lowHealth')}` : ''}`}>
              <div
                className={`h-full transition-all duration-100 ${fightState.p1Hp / fightState.p1MaxHp <= 0.25 ? 'bg-rose-500 sleeves-bar-striped' : 'bg-emerald-500'}`}
                style={{ width: `${Math.max(0, (fightState.p1Hp / fightState.p1MaxHp) * 100)}%` }}
              />
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <div className="h-1 flex-1 max-w-[110px] overflow-hidden rounded sleeves-hud-track sm:h-1.5" role="progressbar" aria-label={t('hud.energyOf', { name: fightState.p1Name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fightState.p1Energy)}>
                  <div
                    className={`h-full transition-all ${p1SuperReady ? 'bg-amber-400' : 'bg-sky-400'}`}
                    style={{ width: `${fightState.p1Energy}%` }}
                  />
                </div>
                <span className={`shrink-0 text-[9px] font-extrabold tabular-nums sm:text-[10px] ${p1SuperReady ? 'text-amber-300' : 'sleeves-hud-muted'}`}>
                  {p1SuperReady ? t('hud.superReady') : formatPercent(fightState.p1Energy / 100)}
                </span>
              </div>
              {fightState.p1Combo > 1 && (
                <span className="sleeves-condensed shrink-0 text-[11px] font-extrabold text-amber-300">
                  {t('hud.combo', { count: fightState.p1Combo })}
                </span>
              )}
            </div>
          </div>

          {/* Center Timer & Stage/Mode */}
          <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-lg border sleeves-hud-border sleeves-hud-inset py-0.5 sm:w-20 sm:py-1">
            <span className="text-[8px] font-bold uppercase sleeves-hud-muted sm:text-[9px]">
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
            <span className="sleeves-condensed text-lg font-black tabular-nums leading-none sleeves-hud-text sm:text-2xl" role="timer" aria-label={fightState.vsMode === 'training' ? undefined : t('hud.timer', { seconds: Math.max(0, Math.ceil(fightState.timer)) })}>
              {fightState.vsMode === 'training' ? '∞' : formatNumber(Math.ceil(fightState.timer))}
            </span>
            {bossRushHud && (
              <span className="sleeves-bossrush-clock text-[8px] font-bold uppercase text-rose-300 sm:text-[9px]" role="timer">
                {t('hud.run', { time: bossRushHud.elapsedLabel })}
              </span>
            )}
            {raidHud && (
              <span className="sleeves-bossrush-clock text-[8px] font-bold uppercase text-cyan-300 sm:text-[9px]" role="timer">
                {t('hud.run', { time: raidHud.elapsedLabel })}
              </span>
            )}
          </div>

          {/* P2 Health & Super Gauge */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1 text-[10px] font-bold sm:text-xs">
              <span className="shrink-0 tabular-nums sleeves-hud-muted">{t('hud.wins', { wins: fightState.p2Wins, count: fightState.p2Wins })}</span>
              <span className="truncate text-purple-300">{fightState.p2Name}</span>
            </div>
            <div className="mt-0.5 h-2.5 w-full overflow-hidden rounded sleeves-hud-track sm:h-3" role="progressbar" aria-label={t('hud.healthOf', { name: fightState.p2Name })} aria-valuemin={0} aria-valuemax={fightState.p2MaxHp} aria-valuenow={Math.round(fightState.p2Hp)} aria-valuetext={`${formatNumber(Math.round(fightState.p2Hp))} / ${formatNumber(fightState.p2MaxHp)}${fightState.p2Hp / fightState.p2MaxHp <= 0.25 && fightState.p2Hp > 0 ? ` — ${t('hud.lowHealth')}` : ''}`}>
              <div
                className={`ml-auto h-full transition-all duration-100 ${fightState.p2Hp / fightState.p2MaxHp <= 0.25 ? 'bg-rose-500 sleeves-bar-striped' : 'bg-purple-500'}`}
                style={{ width: `${Math.max(0, (fightState.p2Hp / fightState.p2MaxHp) * 100)}%` }}
              />
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-1.5">
              {fightState.p2Combo > 1 ? (
                <span className="sleeves-condensed shrink-0 text-[11px] font-extrabold text-rose-300">
                  {t('hud.combo', { count: fightState.p2Combo })}
                </span>
              ) : <span />}
              <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
                <span className={`shrink-0 text-[9px] font-extrabold tabular-nums sm:text-[10px] ${p2SuperReady ? 'text-amber-300' : 'sleeves-hud-muted'}`}>
                  {p2SuperReady ? t('hud.superReady') : formatPercent(fightState.p2Energy / 100)}
                </span>
                <div className="h-1 flex-1 max-w-[110px] overflow-hidden rounded sleeves-hud-track sm:h-1.5" role="progressbar" aria-label={t('hud.energyOf', { name: fightState.p2Name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fightState.p2Energy)}>
                  <div
                    className={`ml-auto h-full transition-all ${p2SuperReady ? 'bg-amber-400' : 'bg-purple-400'}`}
                    style={{ width: `${fightState.p2Energy}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Corner Perimeter Shortcuts */}
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1">
            {onOpenPause && (
              <button
                type="button"
                onClick={onOpenPause}
                aria-label="Pause (Escape)"
                className="flex min-h-11 items-center gap-1 rounded-xl sleeves-gta-glass px-3 py-1 text-[11px] font-bold sleeves-hud-text hover:border-cyan-400"
              >
                ☰ Pause
              </button>
            )}
            <button
              type="button"
              onClick={() => setMovesOpen(true)}
              className="flex min-h-11 items-center gap-1 rounded-xl sleeves-gta-glass px-3 py-1 text-[11px] font-semibold sleeves-hud-soft hover:border-emerald-400/60"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
              Moves
            </button>
            <button
              type="button"
              aria-pressed={muted}
              onClick={onToggleMute}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl sleeves-gta-glass p-1.5 sleeves-hud-soft hover:border-cyan-400"
              aria-label={muted ? t('common.unmute') : t('common.mute')}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            </button>
          </div>

          {fightState.calloutText && !fightState.bannerText && (
            <div role="status" className="mx-auto rounded-xl border border-amber-400/60 sleeves-gta-glass px-3 py-1 text-[10px] font-black tracking-widest text-amber-300 shadow-lg sm:text-xs">
              {fightState.calloutText}
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-1">
            {onOpenPhoto && (
              <button
                type="button"
                onClick={onOpenPhoto}
                aria-label={t('app.photoLabel')}
                className="flex min-h-11 items-center rounded-xl sleeves-gta-glass px-3 py-1 text-[11px] font-semibold sleeves-hud-soft hover:border-cyan-400"
              >
                {t('app.photo')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Command Card / Moveset Modal */}
      {movesOpen && (
        <div className="sleeves-panel-backdrop" style={{ zIndex: 42 }}>
          <UnityBackground context="pause" />
          <div ref={movesRef} role="dialog" aria-modal="true" aria-labelledby="fighting-moves-title" tabIndex={-1} className="sleeves-panel relative z-10 max-h-[90dvh] overflow-y-auto" style={{ width: 'min(480px, 100%)' }}>
            <div className="flex items-center justify-between border-b border-cyan-400/20 pb-2.5">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-400" />
                <h3 id="fighting-moves-title" className="sleeves-heading">6-Button Command List</h3>
              </div>
              <button
                type="button"
                onClick={() => setMovesOpen(false)}
                aria-label={t('common.close')}
                className="sleeves-pause-tile !min-h-11 !p-2.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="sleeves-setting-row !min-h-0 !py-2">
                <span className="font-semibold sleeves-hud-text">Light / Med / Heavy Punch</span>
                <span className="font-mono text-emerald-300">[J/I/K] · Pad X/Y/RB</span>
              </div>
              <div className="sleeves-setting-row !min-h-0 !py-2">
                <span className="font-semibold sleeves-hud-text">Light / Med / Heavy Kick</span>
                <span className="font-mono text-amber-300">[N/M/,] · Pad A/B/RT</span>
              </div>
              <div className="sleeves-setting-row !min-h-0 !py-2">
                <span className="font-semibold sleeves-hud-text">Close Throw (Breaks Block)</span>
                <span className="font-mono text-rose-300">[U] · Pad D-Left</span>
              </div>
              <div className="sleeves-setting-row !min-h-0 !py-2">
                <span className="font-semibold sleeves-hud-text">Breaker Slam (Launcher)</span>
                <span className="font-mono text-orange-300">[X] · Pad D-Down</span>
              </div>
              <div className="sleeves-setting-row !min-h-0 !py-2">
                <span className="font-semibold sleeves-hud-text">EX Sleeve Special</span>
                <span className="font-mono text-sky-300">[L] · 35% Meter</span>
              </div>
              <div className="sleeves-setting-row !min-h-0 border-amber-400/50 !py-2">
                <span className="font-bold text-amber-300">5-Sleeves Super Art</span>
                <span className="font-mono text-amber-300">[H/O] · Pad R3 · 100%</span>
              </div>
              <div className="sleeves-setting-row !min-h-0 !py-2">
                <span className="font-semibold sleeves-hud-text">Move / Dash / Jump / Block</span>
                <span className="font-mono sleeves-hud-muted">A-D / Shift / W / Hold S</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {fightState.bannerText && (
        <div className="pointer-events-none flex justify-center">
          <div className="rounded-2xl border border-emerald-400/50 sleeves-gta-glass px-5 py-4 text-center shadow-2xl sm:px-8">
            <div className="sleeves-title text-2xl font-black tracking-wider sleeves-hud-text sm:text-4xl md:text-5xl">
              {fightState.bannerText}
            </div>
            {fightState.phase === 'match-over' && arenaResult && (
              <p className="mt-2 text-sm font-bold text-amber-300" role="status">
                {arenaResult.champion
                  ? t('results.champion')
                  : arenaResult.newlyCleared
                    ? t('results.rungCleared', { rank: arenaResult.rankTitle.toUpperCase() })
                    : t('results.pointsBanked')}
                {` · ${t('results.points', { points: arenaResult.pointsEarned })}`}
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
                    className="flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-300 px-4 py-2 text-xs font-black sleeves-hud-on-accent hover:bg-amber-200"
                  >
                    <Trophy className="h-4 w-4" />
                    {t('results.nextRung')}
                  </button>
                )}
                {arenaResult && onArenaLadder && (
                  <button
                    type="button"
                    onClick={onArenaLadder}
                    className="sleeves-pause-tile border-amber-400/50 text-amber-200"
                  >
                    {t('results.ladder')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onStartMatch(activeP1, fightState.p2Id, fightState.vsMode, fightState.stageId)}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black sleeves-hud-on-accent hover:bg-emerald-300"
                >
                  <RotateCcw className="h-4 w-4" />
                  {fightState.vsMode === 'boss-rush' ? t('results.restartRun') : fightState.vsMode === 'raid' ? t('results.restartRaid') : t('results.rematch')}
                </button>
                <button
                  type="button"
                  onClick={onBackToMenu}
                  className="sleeves-pause-tile"
                >
                  <Home className="h-4 w-4 text-cyan-300" />
                  {t('common.mainMenu')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* GTA Perimeter Bottom Edge (Controller / KB+Mouse) */}
      {!touchUi && (
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-1.5">
          {deckOpen && (
            <div className="sleeves-hud-panel pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl sleeves-gta-glass p-2 shadow-xl">
              <button type="button" onClick={() => onTriggerAction('lp')} className="min-h-11 rounded-lg border border-sky-500/40 sleeves-hud-inset px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400">
                LP {activeInput === 'gamepad' ? '[X]' : activeInput === 'mouse' ? '' : '[J]'}
              </button>
              <button type="button" onClick={() => onTriggerAction('mp')} className="min-h-11 rounded-lg border border-amber-500/40 sleeves-hud-inset px-2.5 py-1.5 text-xs font-bold text-amber-200 hover:border-amber-400">
                MP {activeInput === 'gamepad' ? '[Y]' : activeInput === 'mouse' ? '' : '[I]'}
              </button>
              <button type="button" onClick={() => onTriggerAction('hp')} className="min-h-11 rounded-lg border border-rose-500/40 sleeves-hud-inset px-2.5 py-1.5 text-xs font-bold text-rose-200 hover:border-rose-400">
                HP {activeInput === 'gamepad' ? '[RB]' : activeInput === 'mouse' ? '' : '[K]'}
              </button>
              <button type="button" onClick={() => onTriggerAction('lk')} className="min-h-11 rounded-lg border border-sky-500/40 sleeves-hud-inset px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400">
                LK {activeInput === 'gamepad' ? '[A]' : activeInput === 'mouse' ? '' : '[N]'}
              </button>
              <button type="button" onClick={() => onTriggerAction('mk')} className="min-h-11 rounded-lg border border-amber-500/40 sleeves-hud-inset px-2.5 py-1.5 text-xs font-bold text-amber-200 hover:border-amber-400">
                MK {activeInput === 'gamepad' ? '[B]' : activeInput === 'mouse' ? '' : '[M]'}
              </button>
              <button type="button" onClick={() => onTriggerAction('hk')} className="min-h-11 rounded-lg border border-rose-500/40 sleeves-hud-inset px-2.5 py-1.5 text-xs font-bold text-rose-200 hover:border-rose-400">
                HK {activeInput === 'gamepad' ? '[RT]' : activeInput === 'mouse' ? '' : '[,]'}
              </button>
              <button type="button" onClick={() => onTriggerAction('throw')} className="min-h-11 rounded-lg border border-rose-500/40 bg-rose-950/40 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:border-rose-400">
                Throw{activeInput === 'mouse' ? '' : ' [U]'}
              </button>
              <button type="button" onClick={() => onTriggerAction('launcher')} className="min-h-11 rounded-lg border border-orange-500/40 bg-orange-950/40 px-2.5 py-1.5 text-xs font-semibold text-orange-200 hover:border-orange-400">
                Slam{activeInput === 'mouse' ? '' : ' [X]'}
              </button>
              <button
                type="button"
                onClick={() => onTriggerAction('blaster')}
                disabled={fightState.p1Energy < 35}
                className="flex min-h-11 items-center gap-1 rounded-lg border border-sky-500/50 bg-sky-950/50 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:border-sky-400 disabled:opacity-40"
              >
                <Zap className="h-3.5 w-3.5" /> EX{activeInput === 'mouse' ? '' : ' [L]'}
              </button>
              <button
                type="button"
                onClick={() => onTriggerAction('super')}
                disabled={!p1SuperReady}
                className={`flex min-h-11 items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-black transition ${
                  p1SuperReady
                    ? 'border-amber-300 bg-amber-300 sleeves-hud-on-accent hover:bg-amber-200'
                    : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                }`}
              >
                <Flame className="h-3.5 w-3.5" /> SUPER{activeInput === 'gamepad' ? ' [R3]' : activeInput === 'mouse' ? '' : ' [H]'}
              </button>
              <button type="button" onClick={() => onTriggerAction('dash')} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2.5 py-1.5 text-xs font-semibold sleeves-hud-soft hover:border-cyan-400">
                Dash{activeInput === 'gamepad' ? ' [LT]' : activeInput === 'mouse' ? '' : ' [Shift]'}
              </button>
              <button type="button" onClick={() => onTriggerAction('jump')} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2.5 py-1.5 text-xs font-semibold sleeves-hud-soft hover:border-sky-400">
                Jump{activeInput === 'gamepad' ? ' [D-Up]' : activeInput === 'mouse' ? '' : ' [W]'}
              </button>
              <button
                type="button"
                aria-pressed={blockHeld}
                aria-label="Hold to block"
                onPointerDown={() => setBlock(true)}
                onPointerUp={() => setBlock(false)}
                onPointerLeave={() => blockHeld && setBlock(false)}
                onPointerCancel={() => blockHeld && setBlock(false)}
                onBlur={() => blockHeld && setBlock(false)}
                className={`flex min-h-11 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${blockHeld ? 'border-cyan-400 sleeves-hud-inset text-cyan-200' : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-text hover:border-cyan-500/50'}`}
              >
                <Shield className="h-3.5 w-3.5" /> {activeInput === 'gamepad' ? 'LB Block' : activeInput === 'mouse' ? 'Hold Block' : 'Hold S Block'}
              </button>
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl sleeves-gta-glass px-2.5 py-1">
            <span className="inline-flex items-center gap-1 px-1 text-[10px] font-bold uppercase text-cyan-200">
              {activeInput === 'gamepad' ? <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" /> : activeInput === 'mouse' ? <Mouse className="h-3.5 w-3.5" aria-hidden="true" /> : <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />}
              {activeInput === 'gamepad' ? 'Pad' : activeInput === 'mouse' ? 'Mouse' : '6-Btn'}
            </span>
            <button
              type="button"
              aria-expanded={deckOpen}
              onClick={() => setDeckOpen((v) => !v)}
              className="min-h-11 rounded-xl border border-cyan-400/40 bg-cyan-950/50 px-3 py-1 text-[11px] font-bold text-cyan-200 hover:border-cyan-300"
            >
              {deckOpen ? 'Hide Buttons' : '6-Btn Deck'}
            </button>
            <button
              type="button"
              onClick={() => onTriggerAction('blaster')}
              disabled={fightState.p1Energy < 35}
              className="min-h-11 rounded-xl border border-sky-400/50 bg-sky-950/50 px-2.5 py-1 text-[11px] font-bold text-sky-200 disabled:opacity-40"
            >
              EX
            </button>
            <button
              type="button"
              onClick={() => onTriggerAction('super')}
              disabled={!p1SuperReady}
              className={`min-h-11 rounded-xl border px-3 py-1 text-[11px] font-black ${
                p1SuperReady
                  ? 'border-amber-300 bg-amber-300 sleeves-hud-on-accent'
                  : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
              }`}
            >
              SUPER
            </button>
            <button
              type="button"
              onClick={onBackToMenu}
              className="flex min-h-11 items-center gap-1 rounded-xl border sleeves-hud-border sleeves-hud-inset px-2.5 py-1 text-[11px] font-semibold sleeves-hud-soft sleeves-hud-hover-text"
            >
              <Home className="h-3.5 w-3.5" /> {t('common.menu')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

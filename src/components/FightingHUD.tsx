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
  onTriggerAction: (a: 'melee' | 'cast' | 'blaster' | 'throw' | 'super' | 'launcher' | 'jump') => void;
  onBackToMenu: () => void;
  /** Arena Ladder result, present only after a ladder match is banked. */
  arenaResult?: { pointsEarned: number; newlyCleared: boolean; champion: boolean; rankTitle: string } | null;
  onArenaNext?: () => void;
  onArenaLadder?: () => void;
  /** Boss Rush run clock, present only during a boss-rush run. Plain text,
   *  so it is unchanged under reduced-motion settings. */
  bossRushHud?: { boss: number; total: number; elapsedLabel: string } | null;
  /** Raid phase/clock, present only during a raid attempt. Plain text. */
  raidHud?: { phase: number; total: number; elapsedLabel: string; raidTitle: string } | null;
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
}) => {
  const [useCustomP1, setUseCustomP1] = useState(false);
  const [selectedOpponent, setSelectedOpponent] = useState('sensei');
  const [vsMode, setVsMode] = useState<FightVsMode>('arcade');
  const [stageId, setStageId] = useState<FightingStageId>(fightState.stageId);
  const [movesOpen, setMovesOpen] = useState(false);
  const { t, formatNumber, formatPercent } = useI18n();
  const announce = useAnnounce();
  const movesRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(movesRef, { active: movesOpen, onEscape: () => setMovesOpen(false) });
  // Announce the result once when a match ends (banner is visual + role=status
  // for arena/boss lines, but the headline itself was never spoken).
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
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
        <div className="pointer-events-auto w-full max-w-4xl rounded-2xl border border-zinc-800 bg-zinc-950/95 p-6 shadow-2xl">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-purple-500/20 p-2 text-purple-400">
                <Swords className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-xl font-bold text-white">3D Arcade Fighting Arena</h2>
                <p className="text-xs text-zinc-400">
                  Guild Sanctuary style 3D duels — Throws, EX Specials, 5-Sleeves Super Arts &amp; Arcade Ladder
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

          {/* Match Modes + Stage / Atmosphere Row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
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

            <div className="flex flex-wrap items-center gap-1.5">
              {ATMOSPHERE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onAtmosphereChange(preset.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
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
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  rainEnabled
                    ? 'border-sky-400 bg-sky-950/40 text-sky-300'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <CloudRain className="h-3 w-3" />
                Rain
              </button>
              <select
                value={musicTrack}
                onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 outline-none"
                aria-label="Arena Music Track"
              >
                {MUSIC_TRACKS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 3D Arena Stage Picker */}
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Arena Stage:
            </span>
            {FIGHTING_STAGES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => handleStagePick(st.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  stageId === st.id
                    ? 'border-emerald-400 bg-emerald-950/50 text-emerald-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {st.name}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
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
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: opp.accentColor }}
                        />
                      </div>
                      <div className="text-xs text-zinc-400">{opp.subtitle}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
            <div className="text-xs text-zinc-400">
              {vsMode === 'local-2p'
                ? 'P1: WASD + J/K/U/X/L/H • P2: Arrows + I/O/[/P/]'
                : 'A/D Move • W Jump • S Block • J Light • K Heavy • U Throw • X Slam • L EX • H/O Super'}
            </div>
            <button
              type="button"
              onClick={() => onStartMatch(activeP1, selectedOpponent, vsMode, stageId)}
              className="rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400"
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
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 md:p-6">
      {/* Top Arcade HUD */}
      <div className="mx-auto w-full max-w-5xl space-y-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-3 shadow-xl">
          {/* P1 Health & Segmented EX/Super Gauge */}
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-400">{fightState.p1Name}</span>
              <span className="text-zinc-400">{t('hud.wins', { wins: fightState.p1Wins, count: fightState.p1Wins })}</span>
            </div>
            <div className="mt-1 h-4 w-full overflow-hidden rounded bg-zinc-800" role="progressbar" aria-label={t('hud.healthOf', { name: fightState.p1Name })} aria-valuemin={0} aria-valuemax={fightState.p1MaxHp} aria-valuenow={Math.round(fightState.p1Hp)} aria-valuetext={`${formatNumber(Math.round(fightState.p1Hp))} / ${formatNumber(fightState.p1MaxHp)}${fightState.p1Hp / fightState.p1MaxHp <= 0.25 && fightState.p1Hp > 0 ? ` — ${t('hud.lowHealth')}` : ''}`}>
              <div
                className={`h-full transition-all duration-100 ${fightState.p1Hp / fightState.p1MaxHp <= 0.25 ? 'bg-rose-500 sleeves-bar-striped' : 'bg-emerald-500'}`}
                style={{ width: `${Math.max(0, (fightState.p1Hp / fightState.p1MaxHp) * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div className="h-2 w-36 overflow-hidden rounded bg-zinc-800" role="progressbar" aria-label={t('hud.energyOf', { name: fightState.p1Name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fightState.p1Energy)}>
                  <div
                    className={`h-full transition-all ${p1SuperReady ? 'bg-amber-400' : 'bg-sky-400'}`}
                    style={{ width: `${fightState.p1Energy}%` }}
                  />
                </div>
                <span className={`text-[10px] font-extrabold ${p1SuperReady ? 'text-amber-300' : 'text-zinc-400'}`}>
                  {p1SuperReady ? `${t('hud.superReady')} [H]` : formatPercent(fightState.p1Energy / 100)}
                </span>
              </div>
              {fightState.p1Combo > 1 && (
                <span className="text-[11px] font-extrabold text-amber-400">
                  {t('hud.combo', { count: fightState.p1Combo })}
                </span>
              )}
            </div>
          </div>

          {/* Center Timer & Stage/Mode */}
          <div className="flex w-24 flex-col items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 py-1.5">
            <span className="text-[10px] font-bold uppercase text-zinc-400">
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
            <span className="text-2xl font-black tabular-nums text-white" role="timer" aria-label={fightState.vsMode === 'training' ? undefined : t('hud.timer', { seconds: Math.max(0, Math.ceil(fightState.timer)) })}>
              {fightState.vsMode === 'training' ? '∞' : formatNumber(Math.ceil(fightState.timer))}
            </span>
            {bossRushHud && (
              <span
                className="sleeves-bossrush-clock text-[10px] font-bold uppercase text-rose-300"
                role="timer"
                aria-label={t('hud.runTime', { time: bossRushHud.elapsedLabel, boss: bossRushHud.boss, total: bossRushHud.total })}
              >
                {t('hud.run', { time: bossRushHud.elapsedLabel })}
              </span>
            )}
            {raidHud && (
              <span
                className="sleeves-bossrush-clock text-[10px] font-bold uppercase text-cyan-300"
                role="timer"
                aria-label={`${raidHud.raidTitle}. ${t('hud.raidTime', { time: raidHud.elapsedLabel, boss: raidHud.phase, total: raidHud.total })}`}
              >
                {t('hud.run', { time: raidHud.elapsedLabel })}
              </span>
            )}
          </div>

          {/* P2 Health & Segmented EX/Super Gauge */}
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-zinc-400">{t('hud.wins', { wins: fightState.p2Wins, count: fightState.p2Wins })}</span>
              <span className="text-purple-400">{fightState.p2Name}</span>
            </div>
            <div className="mt-1 h-4 w-full overflow-hidden rounded bg-zinc-800" role="progressbar" aria-label={t('hud.healthOf', { name: fightState.p2Name })} aria-valuemin={0} aria-valuemax={fightState.p2MaxHp} aria-valuenow={Math.round(fightState.p2Hp)} aria-valuetext={`${formatNumber(Math.round(fightState.p2Hp))} / ${formatNumber(fightState.p2MaxHp)}${fightState.p2Hp / fightState.p2MaxHp <= 0.25 && fightState.p2Hp > 0 ? ` — ${t('hud.lowHealth')}` : ''}`}>
              <div
                className={`ml-auto h-full transition-all duration-100 ${fightState.p2Hp / fightState.p2MaxHp <= 0.25 ? 'bg-rose-500 sleeves-bar-striped' : 'bg-purple-500'}`}
                style={{ width: `${Math.max(0, (fightState.p2Hp / fightState.p2MaxHp) * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              {fightState.p2Combo > 1 ? (
                <span className="text-[11px] font-extrabold text-rose-400">
                  {t('hud.combo', { count: fightState.p2Combo })}
                </span>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-1.5">
                <span className={`text-[10px] font-extrabold ${p2SuperReady ? 'text-amber-300' : 'text-zinc-400'}`}>
                  {p2SuperReady ? t('hud.superReady') : formatPercent(fightState.p2Energy / 100)}
                </span>
                <div className="h-2 w-36 overflow-hidden rounded bg-zinc-800" role="progressbar" aria-label={t('hud.energyOf', { name: fightState.p2Name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fightState.p2Energy)}>
                  <div
                    className={`ml-auto h-full transition-all ${p2SuperReady ? 'bg-amber-400' : 'bg-purple-400'}`}
                    style={{ width: `${fightState.p2Energy}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Arcade Callout Toast */}
        {fightState.calloutText && !fightState.bannerText && (
          <div className="flex justify-center">
            <div role="status" className="rounded-lg border border-amber-400/60 bg-zinc-950/90 px-4 py-1 text-xs font-black tracking-widest text-amber-300 shadow-lg">
              {fightState.calloutText}
            </div>
          </div>
        )}
      </div>

      {/* Command Card / Moveset Modal */}
      {movesOpen && (
        <div className="sleeves-shell pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-4">
          <UnityBackground context="pause" />
          <div ref={movesRef} role="dialog" aria-modal="true" aria-labelledby="fighting-moves-title" tabIndex={-1} className="sleeves-glass sleeves-circuit relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-400" />
                <h3 id="fighting-moves-title" className="sleeves-heading">
                  Arcade Command List
                </h3>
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
                <span className="font-semibold text-zinc-200">Light Strike (LP/LK)</span>
                <span className="font-mono text-emerald-400">[J] • +14% Meter</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">Heavy Strike (HP/HK)</span>
                <span className="font-mono text-amber-400">[K] • Guard Pressure</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">Close Throw (Breaks Block)</span>
                <span className="font-mono text-rose-400">[U] • Unblockable</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">Breaker Slam (Launcher)</span>
                <span className="font-mono text-orange-400">[X] • Anti-Guard Pop-Up</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">EX Sleeve Special</span>
                <span className="font-mono text-sky-400">[L] • Costs 35%</span>
              </div>
              <div className="flex justify-between rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2">
                <span className="font-bold text-amber-300">5-Sleeves Super Art (3-Hit Barrage)</span>
                <span className="font-mono text-amber-300">[H / O] • 100%</span>
              </div>
              <div className="flex justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <span className="font-semibold text-zinc-200">Move / Dash / Jump / Block</span>
                <span className="font-mono text-zinc-400">A-D / Shift / W / Hold S</span>
              </div>
              {fightState.vsMode === 'local-2p' && (
                <div className="rounded-lg border border-purple-500/40 bg-purple-950/30 px-3 py-2 text-[11px] text-purple-200">
                  P2 Controls: Arrows Move/Jump/Block • [I] Light • [O] Heavy • [[] Throw • [P] EX • []] Super
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {fightState.bannerText && (
        <div className="pointer-events-none flex justify-center">
          <div className="rounded-2xl border border-emerald-400/50 bg-zinc-950/92 px-8 py-4 text-center shadow-2xl">
            <div className="text-3xl font-black tracking-wider text-white md:text-5xl">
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
              <div className="pointer-events-auto mt-4 flex flex-wrap justify-center gap-3">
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

      {/* Bottom Arcade Action Dock */}
      <div className="mx-auto flex items-center justify-center">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/92 px-3 py-2 shadow-xl">
          <button
            type="button"
            onClick={() => onTriggerAction('melee')}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-emerald-400"
          >
            Light [J]
          </button>
          <button
            type="button"
            onClick={() => onTriggerAction('cast')}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-amber-400"
          >
            Heavy [K]
          </button>
          <button
            type="button"
            onClick={() => onTriggerAction('throw')}
            className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:border-rose-400"
          >
            Throw [U]
          </button>
          <button
            type="button"
            onClick={() => onTriggerAction('launcher')}
            className="rounded-lg border border-orange-500/40 bg-orange-950/40 px-2.5 py-1.5 text-xs font-semibold text-orange-300 hover:border-orange-400"
          >
            Slam [X]
          </button>
          <button
            type="button"
            onClick={() => onTriggerAction('blaster')}
            disabled={fightState.p1Energy < 35}
            className="flex items-center gap-1 rounded-lg border border-sky-500/50 bg-sky-950/50 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:border-sky-400 disabled:opacity-40"
          >
            <Zap className="h-3.5 w-3.5" />
            EX [L]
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
            <Flame className="h-3.5 w-3.5" />
            SUPER [H]
          </button>
          <button
            type="button"
            onClick={() => onTriggerAction('jump')}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-sky-400"
          >
            Jump [W]
          </button>
          <div className="hidden items-center gap-1 px-1.5 text-[11px] text-zinc-400 md:flex">
            <Shield className="h-3.5 w-3.5" />
            Hold [S] Block
          </div>
          <button
            type="button"
            onClick={() => setMovesOpen(true)}
            className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:border-emerald-500/50"
          >
            <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
            Moves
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
            <Home className="h-3.5 w-3.5" />
            {t('common.menu')}
          </button>
        </div>
      </div>
    </div>
  );
};

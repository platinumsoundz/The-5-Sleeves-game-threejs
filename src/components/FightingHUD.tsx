import React, { useState } from 'react';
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
}) => {
  const [useCustomP1, setUseCustomP1] = useState(false);
  const [selectedOpponent, setSelectedOpponent] = useState('sensei');
  const [vsMode, setVsMode] = useState<FightVsMode>('arcade');
  const [stageId, setStageId] = useState<FightingStageId>(fightState.stageId);
  const [movesOpen, setMovesOpen] = useState(false);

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
              Menu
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
                onClick={() => setVsMode('local-2p')}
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
                    <li>3. Cipher (Holographic Pulse)</li>
                    <li className="font-bold text-amber-300">4. FINAL BOSS: Sensei (Guild Sanctuary Master)</li>
                  </ol>
                </div>
              ) : (
                <div className="mt-2 max-h-52 space-y-2 overflow-y-auto pr-1">
                  {FIGHTER_ROSTER.map((opp) => (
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
              <span className="text-zinc-400">Wins: {fightState.p1Wins}/2</span>
            </div>
            <div className="mt-1 h-4 w-full overflow-hidden rounded bg-zinc-800">
              <div
                className="h-full bg-emerald-500 transition-all duration-100"
                style={{ width: `${Math.max(0, (fightState.p1Hp / fightState.p1MaxHp) * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div className="h-2 w-36 overflow-hidden rounded bg-zinc-800">
                  <div
                    className={`h-full transition-all ${p1SuperReady ? 'bg-amber-400' : 'bg-sky-400'}`}
                    style={{ width: `${fightState.p1Energy}%` }}
                  />
                </div>
                <span className={`text-[10px] font-extrabold ${p1SuperReady ? 'text-amber-300' : 'text-zinc-400'}`}>
                  {p1SuperReady ? 'SUPER READY [H]' : `${Math.floor(fightState.p1Energy)}%`}
                </span>
              </div>
              {fightState.p1Combo > 1 && (
                <span className="text-[11px] font-extrabold text-amber-400">
                  {fightState.p1Combo} HIT COMBO!
                </span>
              )}
            </div>
          </div>

          {/* Center Timer & Stage/Mode */}
          <div className="flex w-24 flex-col items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 py-1.5">
            <span className="text-[10px] font-bold uppercase text-zinc-400">
              {fightState.vsMode === 'arcade'
                ? `STG ${fightState.arcadeStage}/${fightState.arcadeTotalStages}`
                : fightState.vsMode === 'training'
                  ? 'DOJO'
                  : `ROUND ${fightState.round}`}
            </span>
            <span className="text-2xl font-black tabular-nums text-white">
              {fightState.vsMode === 'training' ? '∞' : Math.ceil(fightState.timer)}
            </span>
          </div>

          {/* P2 Health & Segmented EX/Super Gauge */}
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-zinc-400">Wins: {fightState.p2Wins}/2</span>
              <span className="text-purple-400">{fightState.p2Name}</span>
            </div>
            <div className="mt-1 h-4 w-full overflow-hidden rounded bg-zinc-800">
              <div
                className="ml-auto h-full bg-purple-500 transition-all duration-100"
                style={{ width: `${Math.max(0, (fightState.p2Hp / fightState.p2MaxHp) * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              {fightState.p2Combo > 1 ? (
                <span className="text-[11px] font-extrabold text-rose-400">
                  {fightState.p2Combo} HIT COMBO!
                </span>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-1.5">
                <span className={`text-[10px] font-extrabold ${p2SuperReady ? 'text-amber-300' : 'text-zinc-400'}`}>
                  {p2SuperReady ? 'SUPER READY' : `${Math.floor(fightState.p2Energy)}%`}
                </span>
                <div className="h-2 w-36 overflow-hidden rounded bg-zinc-800">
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
            <div className="rounded-lg border border-amber-400/60 bg-zinc-950/90 px-4 py-1 text-xs font-black tracking-widest text-amber-300 shadow-lg">
              {fightState.calloutText}
            </div>
          </div>
        )}
      </div>

      {/* Command Card / Moveset Modal */}
      {movesOpen && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                  Arcade Command List
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMovesOpen(false)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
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
            {fightState.phase === 'match-over' && (
              <div className="pointer-events-auto mt-4 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onStartMatch(activeP1, fightState.p2Id, fightState.vsMode, fightState.stageId)}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  Rematch
                </button>
                <button
                  type="button"
                  onClick={onBackToMenu}
                  className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:text-white"
                >
                  <Home className="h-4 w-4" />
                  Main Menu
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
            onClick={onToggleMute}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:text-white"
            aria-label="Toggle Audio"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
          </button>
          <button
            type="button"
            onClick={onBackToMenu}
            className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white"
          >
            <Home className="h-3.5 w-3.5" />
            Menu
          </button>
        </div>
      </div>
    </div>
  );
};

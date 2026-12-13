import React from 'react';
import { Swords, Compass, UserCog, Volume2, VolumeX, Music } from 'lucide-react';
import { GameMode, MusicTrackId } from '../types/game';
import { MUSIC_TRACKS } from '../game/canon';

interface MainMenuProps {
  onSelectMode: (mode: GameMode) => void;
  assetsReady: boolean;
  muted: boolean;
  onToggleMute: () => void;
  musicTrack: MusicTrackId;
  onMusicTrackChange: (track: MusicTrackId) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  onSelectMode,
  assetsReady,
  muted,
  onToggleMute,
  musicTrack,
  onMusicTrackChange,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-xl border border-zinc-800 bg-zinc-950/90 px-4 py-2.5 shadow-xl">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-400">
            2036 Post-Collapse • Rebind Sector 01
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">
            {assetsReady ? '3D Asset Library Ready' : 'Loading 3D Settlement & Towers...'}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3 py-2 shadow-xl">
            <Music className="h-3.5 w-3.5 text-purple-400" />
            <select
              value={musicTrack}
              onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
              className="bg-transparent text-xs font-medium text-zinc-200 outline-none"
              aria-label="Guild Music Player"
            >
              {MUSIC_TRACKS.map((t) => (
                <option key={t.id} value={t.id} className="bg-zinc-950 text-zinc-100">
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/60 hover:text-white"
          >
            {muted ? <VolumeX className="h-4 w-4 text-zinc-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-Anchored Hero & Mode Selector */}
      <div className="mx-auto w-full max-w-5xl">
        <div className="pointer-events-auto rounded-2xl border border-zinc-800 bg-zinc-950/90 p-6 shadow-2xl md:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                One 3D Game • Three Modes
              </div>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-white md:text-5xl">
                THE 5 SLEEVES GAME
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-zinc-300">
                Play as <span className="font-semibold text-emerald-400">Ajaye</span> across the 2036 settlement, master
                wall-running and the elemental Sleeves, enter the 3D fighting arena, or forge a custom operative from the
                3D asset library.
              </p>
            </div>
            <div className="text-xs font-mono text-emerald-400/90 md:text-right">
              <div>&quot;Rebind stabilises the world; it does not fix it.&quot;</div>
              <div className="mt-1 text-purple-400">&quot;Not Valerie. Not a copy. Cipher.&quot;</div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
            <button
              type="button"
              onClick={() => onSelectMode('story')}
              className="group flex flex-col justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/35 p-4 text-left transition hover:border-emerald-400 hover:bg-emerald-900/40"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-emerald-500/20 p-2 text-emerald-400">
                  <Compass className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  Single-Player
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold text-white">Story Mode</div>
                <div className="mt-1 text-xs text-zinc-300">
                  3rd/1st/2.5D exploration, wall-running, 4 elemental pylons, Supply Shop, and the Tower Warden boss.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelectMode('fighting')}
              className="group flex flex-col justify-between rounded-xl border border-purple-500/40 bg-purple-950/30 p-4 text-left transition hover:border-purple-400 hover:bg-purple-900/35"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-purple-500/20 p-2 text-purple-400">
                  <Swords className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
                  3D Arena
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold text-white">Fighting Mode</div>
                <div className="mt-1 text-xs text-zinc-300">
                  1P vs AI or Local 2P 3D duels with hit-stop, screen shake, combos, and Sleeve specials.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelectMode('customizer')}
              className="group flex flex-col justify-between rounded-xl border border-sky-500/40 bg-sky-950/30 p-4 text-left transition hover:border-sky-400 hover:bg-sky-900/35"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-sky-500/20 p-2 text-sky-400">
                  <UserCog className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Custom Build
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold text-white">Character Studio</div>
                <div className="mt-1 text-xs text-zinc-300">
                  Mix bodies, hairstyles, weapons, and Sleeve domains from the 3D library and deploy directly.
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

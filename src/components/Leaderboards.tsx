import React, { useRef, useState } from 'react';
import {
  Download, Ghost, Home, Pause, Play, RotateCcw, Skull, Swords,
  Trash2, Trophy, Upload,
} from 'lucide-react';
import { formatRunTime, type BossRushBest } from '../game/bossRush';
import type { ArenaLadderState } from '../game/arenaLadder';
import type { PersonalBests } from '../game/style-bests-photo';
import {
  ARENA_SORTS, BOSS_RUSH_SORTS, RAID_SORTS, personalBestRows, sortArenaEntries,
  sortBossRushEntries, sortRaidEntries, type ArenaSort, type BossRushSort,
  type LeaderboardStore, type RaidSort,
} from '../game/leaderboards';
import { totalRaidClears, type RaidRecords } from '../game/raid';
import { difficultyProfile } from '../game/difficulty';
import {
  downloadReplay, replayLabel, type MatchReplay,
} from '../game/replay';
import { UnityBackground } from './UnityBackground';
import { useI18n } from '../i18n/i18n';
import { useFocusTrap } from './accessibility';

type RecordsTab = 'bests' | 'boss-rush' | 'arena' | 'raid' | 'replays';

const TABS: { id: RecordsTab; label: string }[] = [
  { id: 'bests', label: 'Personal Bests' },
  { id: 'boss-rush', label: 'Boss Rush' },
  { id: 'arena', label: 'Arena' },
  { id: 'raid', label: 'Raid' },
  { id: 'replays', label: 'Replays & Ghosts' },
];

function formatRecordDate(iso: string, format: (d: Date) => string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return 'Date unknown';
  return format(d);
}

interface LeaderboardsProps {
  bests: PersonalBests;
  bossBest: BossRushBest;
  ladder: ArenaLadderState;
  raidRecords: RaidRecords;
  store: LeaderboardStore;
  replays: MatchReplay[];
  ghostEnabled: boolean;
  importNotice: string;
  onToggleGhost: (enabled: boolean) => void;
  onWatchReplay: (replay: MatchReplay) => void;
  onDeleteReplay: (id: string) => void;
  onImportReplay: (file: File) => void;
  onClearHistory: () => void;
  onClose: () => void;
}

/**
 * Records & Replays: local leaderboards (personal bests, Boss Rush runs,
 * Arena matches) and the replay/ghost library, in the Unity presentation
 * style shared with the Arena Ladder and Boss Rush screens. Everything here
 * is a record on this device only — no global board, no fake rivals, and
 * display points grant nothing.
 */
export const Leaderboards: React.FC<LeaderboardsProps> = ({
  bests, bossBest, ladder, raidRecords, store, replays, ghostEnabled, importNotice,
  onToggleGhost, onWatchReplay, onDeleteReplay, onImportReplay,
  onClearHistory, onClose,
}) => {
  const [tab, setTab] = useState<RecordsTab>('bests');
  const [bossSort, setBossSort] = useState<BossRushSort>('best-run');
  const [arenaSort, setArenaSort] = useState<ArenaSort>('most-points');
  const [raidSort, setRaidSort] = useState<RaidSort>('best-attempt');
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const { t, formatDate, formatNumber } = useI18n();
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose });

  const bestRows = personalBestRows(bests, bossBest, ladder, formatRunTime, raidRecords);
  const bossEntries = sortBossRushEntries(store.bossRush, bossSort);
  const arenaEntries = sortArenaEntries(store.arena, arenaSort);
  const raidEntries = sortRaidEntries(store.raid ?? [], raidSort);
  const replayById = new Map(replays.map((r) => [r.id, r]));

  const watchButton = (replayId: string | null, label: string) => {
    const replay = replayId ? replayById.get(replayId) : undefined;
    if (!replay) return null;
    return (
      <button
        type="button"
        className="sleeves-chip inline-flex items-center gap-1.5"
        onClick={() => onWatchReplay(replay)}
        aria-label={`Watch replay: ${label}`}
      >
        <Play className="h-3.5 w-3.5" aria-hidden="true" /> Watch
      </button>
    );
  };

  const handleClear = () => {
    if (window.confirm('Clear leaderboard history? Boss Rush, Arena and Raid history on this device will be removed. Personal-best aggregates and replays are kept.')) {
      onClearHistory();
    }
  };

  return (
    <div className="sleeves-panel-backdrop sleeves-arena-backdrop">
      <UnityBackground context="arena" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sleeves-panel sleeves-arena relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="records-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Guild Records • This Device Only</div>
            <h2 id="records-title" className="sleeves-heading mt-1">{t('common.records')}</h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              Your personal bests, Boss Rush runs, Arena matches and Raid attempts, with a
              replay and ghost for every finished fight. There is no global leaderboard yet — these boards are
              yours alone, and display points grant nothing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-autofocus
            className="sleeves-chip inline-flex items-center gap-1.5"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> {t('common.menu')}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Record boards">
          {TABS.map((tabDef, index) => (
            <button
              key={tabDef.id}
              type="button"
              role="tab"
              id={`records-tab-${tabDef.id}`}
              aria-selected={tab === tabDef.id}
              aria-controls={`records-panel-${tabDef.id}`}
              tabIndex={tab === tabDef.id ? 0 : -1}
              onKeyDown={(event) => {
                let next: number | null = null;
                if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
                else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
                else if (event.key === 'Home') next = 0;
                else if (event.key === 'End') next = TABS.length - 1;
                if (next === null) return;
                event.preventDefault();
                setTab(TABS[next].id);
                panelRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
              }}
              onClick={() => setTab(tabDef.id)}
              className={`sleeves-chip ${tab === tabDef.id ? 'sleeves-chip-active' : ''}`}
            >
              {tabDef.label}
            </button>
          ))}
        </div>

        {tab === 'bests' && (
          <section
            role="tabpanel"
            id="records-panel-bests"
            aria-labelledby="records-tab-bests"
            className="mt-4"
          >
            <ul className="sleeves-records-list">
              {bestRows.map((row) => (
                <li key={row.id} className={`sleeves-row ${row.empty ? 'sleeves-records-empty-row' : 'sleeves-row-done'}`}>
                  <Trophy className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold sleeves-hud-text">{row.label}</span>
                    <span className="block text-xs sleeves-hud-soft">{row.detail}</span>
                  </span>
                  <span className="sleeves-arena-points">{row.value}</span>
                </li>
              ))}
            </ul>
            {bestRows.every((r) => r.empty) && (
              <p className="sleeves-records-empty" role="status">
                No records yet. Play Story Mode, the Arena Ladder, Boss Rush or a Raid and your bests
                will appear here.
              </p>
            )}
          </section>
        )}

        {tab === 'boss-rush' && (
          <section
            role="tabpanel"
            id="records-panel-boss-rush"
            aria-labelledby="records-tab-boss-rush"
            className="mt-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="boss-sort" className="text-xs sleeves-hud-muted">Sort runs</label>
              <select
                id="boss-sort"
                value={bossSort}
                onChange={(e) => setBossSort(e.target.value as BossRushSort)}
                className="sleeves-select"
              >
                {BOSS_RUSH_SORTS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
              <span className="text-xs sleeves-hud-muted" role="status">
                {bossBest.runs} runs · {bossBest.clears} clears
                {bossBest.bestTimeMs !== null ? ` · best clear ${formatRunTime(bossBest.bestTimeMs)}` : ''}
              </span>
            </div>
            {bossEntries.length === 0 ? (
              <p className="sleeves-records-empty" role="status">
                <Skull className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
                No Boss Rush runs recorded yet. Finish a run — clear or knocked out — and it
                will be ranked here with its final-boss replay.
              </p>
            ) : (
              <ol className="sleeves-records-list">
                {bossEntries.map((entry, i) => (
                  <li key={entry.id} className={`sleeves-row ${entry.completed ? 'sleeves-row-done' : ''}`}>
                    <span className="sleeves-arena-rung-no" aria-hidden="true">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold sleeves-hud-text">
                        Rank {entry.rank} · {entry.bossesCleared}/{entry.totalBosses} bosses
                        {entry.completed ? ' · Cleared' : ''}
                      </span>
                      <span className="block text-xs sleeves-hud-soft">
                        {formatRecordDate(entry.at, formatDate)} · {formatNumber(entry.displayPoints)} display pts
                      </span>
                    </span>
                    <span className="sleeves-arena-points sleeves-bossrush-clock">
                      {formatRunTime(entry.elapsedMs)}
                    </span>
                    {watchButton(entry.replayId, `Boss Rush run, rank ${entry.rank}, ${formatRunTime(entry.elapsedMs)}`)}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {tab === 'arena' && (
          <section
            role="tabpanel"
            id="records-panel-arena"
            aria-labelledby="records-tab-arena"
            className="mt-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="arena-sort" className="text-xs sleeves-hud-muted">Sort matches</label>
              <select
                id="arena-sort"
                value={arenaSort}
                onChange={(e) => setArenaSort(e.target.value as ArenaSort)}
                className="sleeves-select"
              >
                {ARENA_SORTS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
              <span className="text-xs sleeves-hud-muted" role="status">
                {formatNumber(ladder.points)} pts · {ladder.wins}W–{ladder.losses}L
              </span>
            </div>
            {arenaEntries.length === 0 ? (
              <p className="sleeves-records-empty" role="status">
                <Swords className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
                No Arena matches recorded yet. Challenge a ladder rung and the result will be
                ranked here with its replay.
              </p>
            ) : (
              <ol className="sleeves-records-list">
                {arenaEntries.map((entry, i) => (
                  <li key={entry.id} className={`sleeves-row ${entry.won ? 'sleeves-row-done' : ''}`}>
                    <span className="sleeves-arena-rung-no" aria-hidden="true">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold sleeves-hud-text">
                        Rung {entry.rung} · {entry.rungTitle} — {entry.won ? 'Won' : 'Lost'}
                        {entry.newlyCleared ? ' · First clear' : ''}
                      </span>
                      <span className="block text-xs sleeves-hud-soft">
                        {formatRecordDate(entry.at, formatDate)} · HP {entry.p1Hp} left · best combo ×{entry.bestCombo}
                        {' '}· {entry.timerLeft}s on the clock
                      </span>
                    </span>
                    <span className="sleeves-arena-points">+{entry.pointsEarned} pts</span>
                    {watchButton(entry.replayId, `Arena rung ${entry.rung}, ${entry.rungTitle}`)}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {tab === 'raid' && (
          <section
            role="tabpanel"
            id="records-panel-raid"
            aria-labelledby="records-tab-raid"
            className="mt-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="raid-sort" className="text-xs sleeves-hud-muted">Sort attempts</label>
              <select
                id="raid-sort"
                value={raidSort}
                onChange={(e) => setRaidSort(e.target.value as RaidSort)}
                className="sleeves-select"
              >
                {RAID_SORTS.map((sortDef) => (
                  <option key={sortDef.id} value={sortDef.id}>{sortDef.label}</option>
                ))}
              </select>
              <span className="text-xs sleeves-hud-muted" role="status">
                {totalRaidClears(raidRecords)} raid clears on this device
              </span>
            </div>
            {raidEntries.length === 0 ? (
              <p className="sleeves-records-empty" role="status">
                <Skull className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
                No Raid attempts recorded yet. Finish an attempt — clear or wipe — and it
                will be ranked here with its final-phase replay.
              </p>
            ) : (
              <ol className="sleeves-records-list">
                {raidEntries.map((entry, i) => (
                  <li key={entry.id} className={`sleeves-row ${entry.completed ? 'sleeves-row-done' : ''}`}>
                    <span className="sleeves-arena-rung-no" aria-hidden="true">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold sleeves-hud-text">
                        {entry.raidTitle} · Rank {entry.rank} · {entry.phasesCleared}/{entry.totalPhases} phases
                        {entry.completed ? ' · Cleared' : ''}
                      </span>
                      <span className="block text-xs sleeves-hud-soft">
                        {formatRecordDate(entry.at, formatDate)} · {difficultyProfile(entry.difficulty).label}
                        {entry.ngTier > 0 ? ` · NG+${entry.ngTier}` : ''}
                        {' '}· {formatNumber(entry.displayPoints)} display pts
                      </span>
                    </span>
                    <span className="sleeves-arena-points sleeves-bossrush-clock">
                      {formatRunTime(entry.elapsedMs)}
                    </span>
                    {watchButton(entry.replayId, `Raid attempt, ${entry.raidTitle}, rank ${entry.rank}, ${formatRunTime(entry.elapsedMs)}`)}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {tab === 'replays' && (
          <section
            role="tabpanel"
            id="records-panel-replays"
            aria-labelledby="records-tab-replays"
            className="mt-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={ghostEnabled}
                onClick={() => onToggleGhost(!ghostEnabled)}
                className={`sleeves-chip inline-flex items-center gap-1.5 ${ghostEnabled ? 'sleeves-chip-active' : ''}`}
              >
                <Ghost className="h-3.5 w-3.5" aria-hidden="true" />
                Ghost racer {ghostEnabled ? 'on' : 'off'}
              </button>
              <span className="max-w-md text-[11px] leading-relaxed sleeves-hud-muted">
                When on, your best recorded run of the same Arena rung, Boss Rush boss or
                Raid phase races
                beside you as a hologram. Display only — it cannot hit or block you.
              </span>
              <span className="flex-1" />
              <button
                type="button"
                className="sleeves-chip inline-flex items-center gap-1.5"
                onClick={() => importInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" /> Import replay
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                aria-label="Choose a 5 Sleeves replay file to import"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onImportReplay(file);
                }}
              />
            </div>
            {importNotice && (
              <p className="mt-2 text-xs text-cyan-200" role="status" aria-live="polite">
                {importNotice}
              </p>
            )}
            {replays.length === 0 ? (
              <p className="sleeves-records-empty" role="status">
                <Ghost className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
                No replays yet. Every finished Arena, Boss Rush, Raid phase, Arcade or duel match is
                recorded here automatically — seed, inputs and ghost frames — ready to watch,
                race against, or export.
              </p>
            ) : (
              <ul className="sleeves-records-list">
                {replays.map((replay) => (
                  <li key={replay.id} className="sleeves-row">
                    <Ghost className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold sleeves-hud-text">
                        {replayLabel(replay)}
                      </span>
                      <span className="block text-xs sleeves-hud-soft">
                        {replay.result.winner === 'p1' ? 'Victory' : replay.result.winner === 'draw' ? 'Draw' : 'Defeat'}
                        {' '}· {replay.result.p1Wins}–{replay.result.p2Wins} rounds
                        {' '}· {formatRunTime(replay.durationMs)}
                        {' '}· {formatRecordDate(replay.createdAt, formatDate)}
                        {' '}· seed {replay.seed.toString(16)}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="sleeves-chip inline-flex items-center gap-1.5"
                      onClick={() => onWatchReplay(replay)}
                      aria-label={`Watch replay: ${replayLabel(replay)}`}
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" /> Watch
                    </button>
                    <button
                      type="button"
                      className="sleeves-chip inline-flex items-center gap-1.5"
                      onClick={() => downloadReplay(replay)}
                      aria-label={`Export replay: ${replayLabel(replay)}`}
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export
                    </button>
                    <button
                      type="button"
                      className="sleeves-chip inline-flex items-center gap-1.5"
                      onClick={() => onDeleteReplay(replay.id)}
                      aria-label={`Delete replay: ${replayLabel(replay)}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[11px] leading-relaxed sleeves-hud-muted">
              Replays keep the match seed, your 60 Hz input log and 10 Hz ghost frames.
              Playback follows the recorded ghost frames, so it shows the match exactly as it
              happened. Imported replays are validated and checksum-checked; a replay can
              never select Cipher as a Sleeve domain — the four domains are Wind, Water,
              Earth and Fire.
            </p>
          </section>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleClear} className="sleeves-chip inline-flex items-center gap-1.5">
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Clear history
          </button>
          <span className="text-[11px] sleeves-hud-muted">
            Clears run/match history only. Personal-best totals and replays stay.
            Records also travel with Export save from the main menu.
          </span>
        </div>
      </div>
    </div>
  );
};

interface ReplayControlsProps {
  replay: MatchReplay;
  progressMs: number;
  playing: boolean;
  speed: number;
  onPlayPause: () => void;
  onSpeed: (speed: number) => void;
  onSeek: (ms: number) => void;
  onRestart: () => void;
  onExit: () => void;
}

const SPEEDS = [0.5, 1, 2];

/** Playback chrome shown over the arena while watching a replay. */
export const ReplayControls: React.FC<ReplayControlsProps> = ({
  replay, progressMs, playing, speed, onPlayPause, onSpeed, onSeek, onRestart, onExit,
}) => (
  <div
    className="sleeves-replay-controls sleeves-glass sleeves-circuit"
    role="group"
    aria-label={`Replay controls: ${replayLabel(replay)}`}
  >
    <div className="sleeves-kicker">Replay · {replayLabel(replay)}</div>
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onPlayPause}
        className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5"
        aria-label={playing ? 'Pause replay' : 'Play replay'}
      >
        {playing
          ? <><Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pause</>
          : <><Play className="h-3.5 w-3.5" aria-hidden="true" /> Play</>}
      </button>
      <button
        type="button"
        onClick={onRestart}
        className="sleeves-chip inline-flex items-center gap-1.5"
        aria-label="Restart replay from the beginning"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart
      </button>
      <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={speed === s}
            onClick={() => onSpeed(s)}
            className={`sleeves-chip ${speed === s ? 'sleeves-chip-active' : ''}`}
          >
            {s}×
          </button>
        ))}
      </div>
      <span className="sleeves-bossrush-clock text-xs text-cyan-100" aria-hidden="true">
        {formatRunTime(progressMs)} / {formatRunTime(replay.durationMs)}
      </span>
      <span className="flex-1" />
      <button
        type="button"
        onClick={onExit}
        className="sleeves-chip inline-flex items-center gap-1.5"
      >
        <Home className="h-3.5 w-3.5" aria-hidden="true" /> Exit replay
      </button>
    </div>
    <input
      type="range"
      min={0}
      max={Math.max(1, replay.durationMs)}
      step={100}
      value={Math.min(progressMs, replay.durationMs)}
      onChange={(e) => onSeek(Number(e.target.value))}
      className="sleeves-replay-seek"
      aria-label="Seek within replay"
      aria-valuetext={`${formatRunTime(progressMs)} of ${formatRunTime(replay.durationMs)}`}
    />
  </div>
);

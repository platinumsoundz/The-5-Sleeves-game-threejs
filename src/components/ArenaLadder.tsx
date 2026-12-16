import React, { useRef, useState } from 'react';
import { Trophy, Lock, Check, Home, RotateCcw, Swords, Ghost } from 'lucide-react';
import { FIGHTER_ROSTER, FIGHTING_STAGES } from '../game/canon';
import {
  ARENA_RUNGS, canChallenge, isChampion, rankTitle, unlockedRung,
  type ArenaLadderState, type ArenaRung,
} from '../game/arenaLadder';
import { UnityBackground } from './UnityBackground';
import { useI18n } from '../i18n/i18n';
import { useFocusTrap } from './accessibility';

interface ArenaLadderProps {
  ladder: ArenaLadderState;
  customName: string;
  onChallenge: (rung: ArenaRung, useCustom: boolean) => void;
  onReset: () => void;
  onBackToMenu: () => void;
  onOpenRecords?: () => void;
}

/**
 * Guild Arena Ladder screen: 8 ranked rungs with real engine modifiers.
 * Cleared rungs stay replayable for half base points; the next rung unlocks
 * on a first clear. Points/rank are a local record only.
 */
export const ArenaLadder: React.FC<ArenaLadderProps> = ({
  ladder, customName, onChallenge, onReset, onBackToMenu, onOpenRecords,
}) => {
  const [useCustom, setUseCustom] = useState(false);
  const { t } = useI18n();
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onBackToMenu });
  const unlocked = unlockedRung(ladder);
  const champion = isChampion(ladder);

  const handleReset = () => {
    if (window.confirm('Reset the Arena Ladder? Rank, points and streak on this device will be cleared.')) {
      onReset();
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
        aria-labelledby="arena-ladder-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Fighting Minigame · Ranked Arena Ladder</div>
            <h2 id="arena-ladder-title" className="sleeves-heading mt-1">
              {champion ? 'Sleevebound Champion' : 'Climb the Ladder'}
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              Eight rungs, each with a real modifier — heavier opponents, sharper AI, shorter
              clocks. Clear a rung to unlock the next; replays pay half base points. Rank and
              points are a record on this device only.
            </p>
          </div>
          <button type="button" onClick={onBackToMenu} className="sleeves-chip inline-flex items-center gap-1.5">
            <Home className="h-3.5 w-3.5" /> {t('common.menu')}
          </button>
        </div>

        <div className="sleeves-arena-summary" role="status" aria-label="Your ladder record">
          <span><Trophy className="h-4 w-4" aria-hidden="true" /> {rankTitle(ladder)}</span>
          <span>{t('results.points', { points: ladder.points }).replace('+', '')}</span>
          <span>{ladder.wins}W – {ladder.losses}L</span>
          <span>Streak {ladder.streak} (best {ladder.bestStreak})</span>
          <span>Rung {Math.min(unlocked, ARENA_RUNGS.length)}/{ARENA_RUNGS.length} unlocked</span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Choose your fighter">
          <span className="text-xs sleeves-hud-muted">Fighter:</span>
          <button
            type="button"
            aria-pressed={!useCustom}
            onClick={() => setUseCustom(false)}
            className={`sleeves-chip ${!useCustom ? 'sleeves-chip-active' : ''}`}
          >
            Ajaye
          </button>
          <button
            type="button"
            aria-pressed={useCustom}
            onClick={() => setUseCustom(true)}
            className={`sleeves-chip ${useCustom ? 'sleeves-chip-active' : ''}`}
          >
            {customName || 'Custom operative'}
          </button>
          <span className="flex-1" />
          {onOpenRecords && (
            <button type="button" onClick={onOpenRecords} className="sleeves-chip inline-flex items-center gap-1.5">
              <Ghost className="h-3.5 w-3.5" /> Records &amp; ghosts
            </button>
          )}
          <button type="button" onClick={handleReset} className="sleeves-chip inline-flex items-center gap-1.5">
            <RotateCcw className="h-3.5 w-3.5" /> Reset ladder
          </button>
        </div>

        <ol className="sleeves-arena-rungs">
          {ARENA_RUNGS.map((rung) => {
            const opponent = FIGHTER_ROSTER.find((f) => f.id === rung.opponentId);
            const stage = FIGHTING_STAGES.find((s) => s.id === rung.stageId);
            const cleared = rung.rung <= ladder.highestCleared;
            const open = canChallenge(ladder, rung.rung);
            const current = rung.rung === unlocked && !champion;
            return (
              <li
                key={rung.id}
                className={`sleeves-row sleeves-arena-rung ${cleared ? 'sleeves-row-done' : ''} ${current ? 'sleeves-arena-current' : ''} ${open ? '' : 'sleeves-arena-locked'}`}
              >
                <span className="sleeves-arena-rung-no" aria-hidden="true">{rung.rung}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold sleeves-hud-text">
                    {rung.title}
                    {cleared && <><Check className="ml-2 inline h-4 w-4 text-emerald-400" aria-hidden="true" /><span className="sr-only">{t('common.cleared')}</span></>}
                    {!open && <><Lock className="ml-2 inline h-4 w-4 sleeves-hud-muted" aria-hidden="true" /><span className="sr-only">{t('common.locked')}</span></>}
                  </span>
                  <span className="block text-xs sleeves-hud-soft">
                    vs {opponent?.name ?? rung.opponentId} • {stage?.name ?? rung.stageId} • {rung.timerSeconds}s rounds
                  </span>
                  <span className="block text-xs text-cyan-200">{rung.modifierLabel}</span>
                </span>
                <span className="sleeves-arena-points">
                  {cleared ? Math.floor(rung.basePoints / 2) : rung.basePoints} pts
                </span>
                <button
                  type="button"
                  disabled={!open}
                  onClick={() => onChallenge(rung, useCustom)}
                  className="sleeves-chip sleeves-arena-challenge inline-flex items-center gap-1.5"
                  aria-label={open
                    ? `Challenge rung ${rung.rung}, ${rung.title}, against ${opponent?.name ?? rung.opponentId}`
                    : `Rung ${rung.rung}, ${rung.title}, locked — clear rung ${rung.rung - 1} first`}
                >
                  <Swords className="h-3.5 w-3.5" />
                  {cleared ? 'Replay' : current ? 'Challenge' : 'Locked'}
                </button>
              </li>
            );
          })}
        </ol>

        <p className="mt-3 text-[11px] leading-relaxed sleeves-hud-muted">
          Cipher rungs are sparring-hologram trials — Cipher is a distinct ally, not a domain,
          and the scanner stays locked until the story bond. Ladder points grant nothing and
          never convert to credits or any paid balance.
        </p>
      </div>
    </div>
  );
};

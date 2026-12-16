import React, { useRef, useState } from 'react';
import { Crown, Ghost, Home, RotateCcw, Skull, Timer, Trophy } from 'lucide-react';
import { FIGHTER_ROSTER, FIGHTING_STAGES } from '../game/canon';
import type { ElementDomain } from '../types/game';
import {
  BOSS_RUSH_BOSSES, BOSS_RUSH_TOTAL, formatRunTime,
  type BossRushBest, type BossRushRunResult,
} from '../game/bossRush';
import { UnityBackground } from './UnityBackground';
import { useI18n } from '../i18n/i18n';
import { useFocusTrap } from './accessibility';

export interface BossRushResultsView {
  result: BossRushRunResult;
  /** Elapsed run-clock time at each boss clear, in order. */
  splitsMs: number[];
  useCustom: boolean;
}

interface BossRushProps {
  best: BossRushBest;
  customName: string;
  customDomain: ElementDomain;
  /** Present when a run has just finished: shows the results screen. */
  results: BossRushResultsView | null;
  onStart: (useCustom: boolean) => void;
  onReset: () => void;
  onBackToMenu: () => void;
  onOpenRecords?: () => void;
}

/**
 * Guild Boss Rush screen, in the Unity presentation style shared with the
 * Arena Ladder: lobby (boss sequence, personal best, fighter choice) and,
 * after a run, the results screen (time, splits, rank, display-only
 * rewards). No animation of its own, so reduced-motion settings apply
 * unchanged — the run clock is plain text.
 */
export const BossRush: React.FC<BossRushProps> = ({
  best, customName, customDomain, results, onStart, onReset, onBackToMenu, onOpenRecords,
}) => {
  const [useCustom, setUseCustom] = useState(results?.useCustom ?? false);
  const { t, formatNumber } = useI18n();
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onBackToMenu });

  const handleReset = () => {
    if (window.confirm('Reset Boss Rush records? Personal best time, rank and run count on this device will be cleared.')) {
      onReset();
    }
  };

  const bestSummary = (
    <div className="sleeves-arena-summary" role="status" aria-label="Your Boss Rush personal best">
      <span><Trophy className="h-4 w-4" aria-hidden="true" /> {t('results.bestRank', { rank: best.bestRank ?? '—' })}</span>
      <span>
        <Timer className="h-4 w-4" aria-hidden="true" />{' '}
        {best.bestTimeMs !== null ? `Best clear ${formatRunTime(best.bestTimeMs)}` : 'No full clear yet'}
      </span>
      <span>Best run {best.bestBossesCleared}/{BOSS_RUSH_TOTAL} bosses</span>
      <span>{best.clears} clears • {best.runs} runs</span>
    </div>
  );

  if (results) {
    const { result, splitsMs } = results;
    return (
      <div className="sleeves-panel-backdrop sleeves-arena-backdrop">
        <UnityBackground context="arena" />
        <div
          ref={panelRef}
          tabIndex={-1}
          className="sleeves-panel sleeves-arena relative z-10"
          role="dialog"
          aria-modal="true"
          aria-labelledby="boss-rush-results-title"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="sleeves-kicker">{t('results.bossRushKicker')}</div>
              <h2 id="boss-rush-results-title" className="sleeves-heading mt-1">
                {result.completed ? 'Rush Cleared — All Eight Bosses Down' : 'Run Over'}
              </h2>
              <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
                {result.completed
                  ? 'Every boss in the sequence fell in one run. The clock above is your record to beat.'
                  : `You cleared ${result.bossesCleared} of ${result.totalBosses} bosses before the run ended. The next boss is waiting.`}
              </p>
            </div>
            <button type="button" onClick={onBackToMenu} className="sleeves-chip inline-flex items-center gap-1.5">
              <Home className="h-3.5 w-3.5" aria-hidden="true" /> {t('common.menu')}
            </button>
          </div>

          <div className="sleeves-bossrush-results" role="status" aria-label={t('results.runResults')}>
            <span className="sleeves-bossrush-rank" aria-label={t('results.rank', { rank: result.rank })}>{result.rank}</span>
            <span>
              <Timer className="h-4 w-4" aria-hidden="true" /> {formatRunTime(result.elapsedMs)}
              {result.isNewBestTime && <strong className="sleeves-bossrush-pb">New personal best!</strong>}
            </span>
            <span>
              Bosses {result.bossesCleared}/{result.totalBosses}
              {result.isNewBestProgress && !result.completed && (
                <strong className="sleeves-bossrush-pb">Furthest run yet!</strong>
              )}
            </span>
            <span>{formatNumber(result.displayPoints)} display pts</span>
            {result.isNewBestRank && <span><strong className="sleeves-bossrush-pb">Best rank yet!</strong></span>}
          </div>

          <ol className="sleeves-arena-rungs">
            {BOSS_RUSH_BOSSES.map((boss, i) => {
              const cleared = i < result.bossesCleared;
              const stoppedHere = i === result.bossesCleared && !result.completed;
              return (
                <li
                  key={boss.id}
                  className={`sleeves-row sleeves-arena-rung ${cleared ? 'sleeves-row-done' : ''} ${stoppedHere ? 'sleeves-arena-current' : ''} ${cleared || stoppedHere ? '' : 'sleeves-arena-locked'}`}
                >
                  <span className="sleeves-arena-rung-no" aria-hidden="true">{boss.boss}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold sleeves-hud-text">{boss.title}</span>
                    <span className="block text-xs sleeves-hud-soft">
                      {cleared
                        ? `✓ Cleared at ${formatRunTime(splitsMs[i] ?? result.elapsedMs)} • display title: ${boss.rewardTitle}`
                        : stoppedHere
                          ? '✕ The run ended here'
                          : 'Not reached'}
                    </span>
                  </span>
                  <span className="sleeves-arena-points">{cleared ? t('results.points', { points: boss.displayPoints }) : '—'}</span>
                </li>
              );
            })}
          </ol>

          {bestSummary}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onStart(results.useCustom)}
              className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5"
            >
              <Skull className="h-3.5 w-3.5" aria-hidden="true" /> Run it again
            </button>
            {onOpenRecords && (
              <button type="button" onClick={onOpenRecords} className="sleeves-chip inline-flex items-center gap-1.5">
                <Ghost className="h-3.5 w-3.5" aria-hidden="true" /> Records &amp; replay
              </button>
            )}
            <button type="button" onClick={onBackToMenu} className="sleeves-chip inline-flex items-center gap-1.5">
              <Home className="h-3.5 w-3.5" aria-hidden="true" /> {t('common.mainMenu')}
            </button>
          </div>

          <p className="mt-3 text-[11px] leading-relaxed sleeves-hud-muted">
            Display points and titles are a record on this device only — they grant nothing and
            never convert to credits or any paid balance.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="sleeves-panel-backdrop sleeves-arena-backdrop">
      <UnityBackground context="arena" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sleeves-panel sleeves-arena relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="boss-rush-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Fighting Minigame · Boss Rush · Timed Run</div>
            <h2 id="boss-rush-title" className="sleeves-heading mt-1">
              Eight Bosses. One Run. One Clock.
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              Face every boss back to back with escalating modifiers — heavier opponents,
              sharper AI, shorter clocks. Win and the next boss steps in at once; lose and the
              run ends. Leaving mid-run abandons it. Your best clear time and rank are kept on
              this device.
            </p>
          </div>
          <button type="button" onClick={onBackToMenu} className="sleeves-chip inline-flex items-center gap-1.5">
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> {t('common.menu')}
          </button>
        </div>

        {bestSummary}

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
              <Ghost className="h-3.5 w-3.5" aria-hidden="true" /> Records &amp; ghosts
            </button>
          )}
          <button type="button" onClick={handleReset} className="sleeves-chip inline-flex items-center gap-1.5">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset records
          </button>
        </div>
        {useCustom && customDomain === 'cipher' && (
          <p className="mt-2 text-[11px] leading-relaxed text-cyan-200" role="note">
            Cipher is a distinct ally, not a Sleeve domain, so your operative enters the rush
            attuned to Wind. Your saved character is unchanged.
          </p>
        )}

        <ol className="sleeves-arena-rungs">
          {BOSS_RUSH_BOSSES.map((boss) => {
            const opponent = FIGHTER_ROSTER.find((f) => f.id === boss.opponentId);
            const stage = FIGHTING_STAGES.find((s) => s.id === boss.stageId);
            const final = boss.boss === BOSS_RUSH_TOTAL;
            return (
              <li
                key={boss.id}
                className={`sleeves-row sleeves-arena-rung ${final ? 'sleeves-arena-current' : ''}`}
              >
                <span className="sleeves-arena-rung-no" aria-hidden="true">{boss.boss}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold sleeves-hud-text">
                    {boss.title}
                    {final && <Crown className="ml-2 inline h-4 w-4 text-amber-300" aria-label="Final boss" />}
                  </span>
                  <span className="block text-xs sleeves-hud-soft">
                    vs {opponent?.name ?? boss.opponentId} • {stage?.name ?? boss.stageId} • {boss.timerSeconds}s rounds
                  </span>
                  <span className="block text-xs text-cyan-200">{boss.modifierLabel}</span>
                </span>
                <span className="sleeves-arena-points">
                  {boss.displayPoints} pts • {boss.rewardTitle}
                </span>
              </li>
            );
          })}
        </ol>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onStart(useCustom)}
            className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5"
          >
            <Skull className="h-3.5 w-3.5" aria-hidden="true" /> Start Boss Rush
          </button>
          <span className="text-[11px] sleeves-hud-muted">
            Rank S needs a full clear inside 10:00. Rewards are display-only.
          </span>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed sleeves-hud-muted">
          Cipher bosses are sparring-hologram trials — Cipher is a distinct ally, not a domain.
          The four Sleeve domains are Wind, Water, Earth and Fire. Display points and titles
          grant nothing and never convert to credits or any paid balance.
        </p>
      </div>
    </div>
  );
};

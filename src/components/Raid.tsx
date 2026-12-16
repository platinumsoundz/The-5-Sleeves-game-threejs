import React, { useRef, useState } from 'react';
import { Crown, Ghost, Home, Lock, RotateCcw, Shield, Skull, Timer, Trophy, Users } from 'lucide-react';
import { FIGHTER_ROSTER, FIGHTING_STAGES } from '../game/canon';
import type { ElementDomain } from '../types/game';
import { DIFFICULTIES, difficultyProfile, type DifficultyId } from '../game/difficulty';
import { PARTY_COMMANDS, partyRoleLabel, type PartyState } from '../game/party';
import {
  RAIDS, formatRunTime, raidBest, raidPartyEffect, raidPhaseModifiers,
  raidUnlocked, type RaidDef, type RaidRecords, type RaidRunResult,
} from '../game/raid';
import { UnityBackground } from './UnityBackground';
import { useI18n } from '../i18n/i18n';
import { useFocusTrap } from './accessibility';

export interface RaidResultsView {
  result: RaidRunResult;
  /** Elapsed run-clock time at each phase clear, in order. */
  splitsMs: number[];
  useCustom: boolean;
}

export interface RaidStartChoice {
  raidId: string;
  useCustom: boolean;
  difficulty: DifficultyId;
  ngTier: number;
}

interface RaidProps {
  records: RaidRecords;
  customName: string;
  customDomain: ElementDomain;
  /** Current difficulty setting (raid difficulty is this same setting). */
  difficulty: DifficultyId;
  onDifficultyChange: (difficulty: DifficultyId) => void;
  /** NG+ tier actually earned; raid scaling may select up to this. */
  earnedNgTier: number;
  party: PartyState;
  /** Present when an attempt has just finished: shows the results screen. */
  results: RaidResultsView | null;
  onStart: (choice: RaidStartChoice) => void;
  onReset: () => void;
  /** Leave results for the raid lobby (attempt stays banked). */
  onBackToLobby: () => void;
  onBackToMenu: () => void;
  onOpenRecords?: () => void;
}

const domainLabel = (d: ElementDomain) => d.charAt(0).toUpperCase() + d.slice(1);

/**
 * Endgame Raid / World Boss screen in the Unity presentation style shared
 * with Arena Ladder and Boss Rush: lobby (raid select, phase breakdown
 * with effective difficulty/NG+ scaling, fighter, party tactics, personal
 * best) and, after an attempt, the results screen (time, phase splits,
 * rank, display-only rewards). No animation of its own, so reduced-motion
 * settings apply unchanged — the run clock is plain text.
 */
export const Raid: React.FC<RaidProps> = ({
  records, customName, customDomain, difficulty, onDifficultyChange,
  earnedNgTier, party, results, onStart, onReset, onBackToLobby, onBackToMenu, onOpenRecords,
}) => {
  const firstUnlocked = RAIDS.find((r) => raidUnlocked(records, r)) ?? RAIDS[0];
  const [raidId, setRaidId] = useState(results?.result.raid.id ?? firstUnlocked.id);
  const [useCustom, setUseCustom] = useState(results?.useCustom ?? false);
  const [ngTier, setNgTier] = useState(
    Math.min(results?.result.ngTier ?? earnedNgTier, earnedNgTier),
  );
  const { t, formatNumber } = useI18n();
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onBackToMenu });

  const raid: RaidDef = RAIDS.find((r) => r.id === raidId) ?? RAIDS[0];
  const unlocked = raidUnlocked(records, raid);
  const best = raidBest(records, raid);
  const playerDomain: ElementDomain = useCustom ? customDomain : 'wind';
  const profile = difficultyProfile(difficulty);

  const handleReset = () => {
    if (window.confirm('Reset Raid records? Attempts, clears, best times and raid unlocks on this device will be cleared.')) {
      onReset();
    }
  };

  const bestSummary = (
    <div className="sleeves-arena-summary" role="status" aria-label={`Your ${raid.title} personal best`}>
      <span><Trophy className="h-4 w-4" aria-hidden="true" /> {t('results.bestRank', { rank: best.bestRank ?? '—' })}</span>
      <span>
        <Timer className="h-4 w-4" aria-hidden="true" />{' '}
        {best.bestTimeMs !== null ? `Best clear ${formatRunTime(best.bestTimeMs)}` : 'No full clear yet'}
      </span>
      <span>Best attempt {best.bestPhasesCleared}/{raid.phases.length} phases</span>
      <span>{best.clears} clears • {best.attempts} attempts</span>
      {best.highestDifficultyCleared && (
        <span>
          Hardest clear: {difficultyProfile(best.highestDifficultyCleared).label}
          {best.highestNgTierCleared > 0 ? ` · NG+${best.highestNgTierCleared}` : ''}
        </span>
      )}
    </div>
  );

  if (results) {
    const { result, splitsMs } = results;
    const resultRaid = result.raid;
    return (
      <div className="sleeves-panel-backdrop sleeves-arena-backdrop">
        <UnityBackground context="arena" />
        <div
          ref={panelRef}
          tabIndex={-1}
          className="sleeves-panel sleeves-arena relative z-10"
          role="dialog"
          aria-modal="true"
          aria-labelledby="raid-results-title"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="sleeves-kicker">Guild Raid • Results</div>
              <h2 id="raid-results-title" className="sleeves-heading mt-1">
                {result.completed ? `${resultRaid.title} — Raid Cleared` : `${resultRaid.title} — Raid Wipe`}
              </h2>
              <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
                {result.completed
                  ? `Every phase fell in one attempt on ${difficultyProfile(result.difficulty).label}${result.ngTier > 0 ? ` · NG+${result.ngTier}` : ''}. Display title: ${result.rewardTitle}.`
                  : `You cleared ${result.phasesCleared} of ${result.totalPhases} phases before the wipe. Party tactics recharge together — time the volley and the patch.`}
                {result.unlockedRaid && (
                  <strong className="text-amber-200"> {result.unlockedRaid.title} is now unlocked.</strong>
                )}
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
              Phases {result.phasesCleared}/{result.totalPhases}
              {result.isNewBestProgress && !result.completed && (
                <strong className="sleeves-bossrush-pb">Furthest attempt yet!</strong>
              )}
            </span>
            <span>{formatNumber(result.displayPoints)} display pts</span>
            <span>{difficultyProfile(result.difficulty).label}{result.ngTier > 0 ? ` · NG+${result.ngTier}` : ''}</span>
            {result.isNewBestRank && <span><strong className="sleeves-bossrush-pb">Best rank yet!</strong></span>}
          </div>

          <ol className="sleeves-arena-rungs">
            {resultRaid.phases.map((phase, i) => {
              const cleared = i < result.phasesCleared;
              const stoppedHere = i === result.phasesCleared && !result.completed;
              return (
                <li
                  key={phase.id}
                  className={`sleeves-row sleeves-arena-rung ${cleared ? 'sleeves-row-done' : ''} ${stoppedHere ? 'sleeves-arena-current' : ''} ${cleared || stoppedHere ? '' : 'sleeves-arena-locked'}`}
                >
                  <span className="sleeves-arena-rung-no" aria-hidden="true">{phase.phase}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold sleeves-hud-text">{phase.title}</span>
                    <span className="block text-xs sleeves-hud-soft">
                      {cleared
                        ? `✓ Cleared at ${formatRunTime(splitsMs[i] ?? result.elapsedMs)} • ${domainLabel(phase.attunement)} attunement`
                        : stoppedHere
                          ? '✕ The raid wiped here'
                          : 'Not reached'}
                    </span>
                  </span>
                  <span className="sleeves-arena-points">{cleared ? t('results.points', { points: phase.displayPoints }) : '—'}</span>
                </li>
              );
            })}
          </ol>

          {bestSummary}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onStart({
                raidId: resultRaid.id,
                useCustom: results.useCustom,
                difficulty: result.difficulty,
                ngTier: result.ngTier,
              })}
              className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5"
            >
              <Skull className="h-3.5 w-3.5" aria-hidden="true" /> Run it again
            </button>
            {result.unlockedRaid && (
              <button
                type="button"
                onClick={() => { setRaidId(result.unlockedRaid!.id); onBackToLobby(); }}
                className="sleeves-chip inline-flex items-center gap-1.5"
              >
                <Crown className="h-3.5 w-3.5" aria-hidden="true" /> View {result.unlockedRaid.title}
              </button>
            )}
            <button type="button" onClick={onBackToLobby} className="sleeves-chip inline-flex items-center gap-1.5">
              <Skull className="h-3.5 w-3.5" aria-hidden="true" /> Raid lobby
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
            Display points, titles and ranks are a record on this device only — they grant
            nothing and never convert to credits or any paid balance. The final phase replay
            is in Records &amp; Replays.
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
        aria-labelledby="raid-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Fighting Minigame · Boss Raid · Endgame</div>
            <h2 id="raid-title" className="sleeves-heading mt-1">
              3D Arena Boss Gauntlet · Three Phases
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              {raid.description} Runs inside the 3D Fighting Minigame stage with temporary Raid squad
              buffs (they never carry into Open World). {raid.recommended}
            </p>
          </div>
          <button type="button" onClick={onBackToMenu} className="sleeves-chip inline-flex items-center gap-1.5">
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> {t('common.menu')}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Choose a raid">
          {RAIDS.map((def) => {
            const defUnlocked = raidUnlocked(records, def);
            const defBest = raidBest(records, def);
            return (
              <button
                key={def.id}
                type="button"
                aria-pressed={raid.id === def.id}
                onClick={() => setRaidId(def.id)}
                className={`sleeves-chip inline-flex items-center gap-1.5 ${raid.id === def.id ? 'sleeves-chip-active' : ''}`}
              >
                {defUnlocked
                  ? <Skull className="h-3.5 w-3.5" aria-hidden="true" />
                  : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                Raid {def.raid}: {def.title}
                {defBest.clears > 0 ? ` • cleared ×${defBest.clears}` : defUnlocked ? '' : ' • locked'}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-cyan-200" role="note">
          {raid.subtitle} — clear title (display-only): {raid.rewardTitle}. Rank S needs a
          full clear inside {formatRunTime(raid.rankThresholdsMs.S)}.
          {!unlocked && ' Locked: clear the previous raid first.'}
        </p>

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
            Cipher is a distinct ally, not a Sleeve domain, so your operative enters the raid
            attuned to Wind. Your saved character is unchanged.
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor="raid-difficulty" className="text-xs sleeves-hud-muted">Difficulty:</label>
          <select
            id="raid-difficulty"
            value={difficulty}
            onChange={(e) => onDifficultyChange(e.target.value as DifficultyId)}
            className="sleeves-select"
          >
            {DIFFICULTIES.map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
          <label htmlFor="raid-ng" className="text-xs sleeves-hud-muted">NG+ scaling:</label>
          <select
            id="raid-ng"
            value={Math.min(ngTier, earnedNgTier)}
            onChange={(e) => setNgTier(Number(e.target.value))}
            className="sleeves-select"
            aria-describedby="raid-ng-note"
          >
            {Array.from({ length: earnedNgTier + 1 }, (_, tier) => (
              <option key={tier} value={tier}>{tier === 0 ? 'Base game' : `NG+${tier}`}</option>
            ))}
          </select>
          <span id="raid-ng-note" className="text-[11px] sleeves-hud-muted">
            {earnedNgTier > 0
              ? `Up to your earned NG+${earnedNgTier}; selecting a tier never changes your prestige record.`
              : 'Finish Book One and prestige to unlock NG+ raid scaling.'}
            {' '}{profile.badge}.
          </span>
        </div>

        <ol className="sleeves-arena-rungs">
          {raid.phases.map((phase) => {
            const opponent = FIGHTER_ROSTER.find((f) => f.id === phase.opponentId);
            const stage = FIGHTING_STAGES.find((s) => s.id === phase.stageId);
            const mods = raidPhaseModifiers(raid, phase, difficulty, ngTier, earnedNgTier, playerDomain);
            const final = phase.phase === raid.phases.length;
            return (
              <li
                key={phase.id}
                className={`sleeves-row sleeves-arena-rung ${final ? 'sleeves-arena-current' : ''} ${unlocked ? '' : 'sleeves-arena-locked'}`}
              >
                <span className="sleeves-arena-rung-no" aria-hidden="true">{phase.phase}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold sleeves-hud-text">
                    {phase.title}
                    {final && <Crown className="ml-2 inline h-4 w-4 text-amber-300" aria-label="Final phase" />}
                  </span>
                  <span className="block text-xs sleeves-hud-soft">
                    vs {opponent?.name ?? phase.opponentId} • {stage?.name ?? phase.stageId}
                    {' '}• {domainLabel(phase.attunement)} attunement
                  </span>
                  <span className="block text-xs text-cyan-200">{phase.modifierLabel}</span>
                  <span className="block text-xs text-amber-200">{mods.label}</span>
                </span>
                <span className="sleeves-arena-points">{phase.displayPoints} display pts</span>
              </li>
            );
          })}
        </ol>

        <div className="mt-4 rounded-xl border border-cyan-300/25 bg-cyan-950/30 p-3">
          <p className="flex items-center gap-1.5 text-xs font-bold text-cyan-100">
            <Users className="h-4 w-4" aria-hidden="true" /> Temporary Raid Squad Tactics
            <Shield className="ml-2 h-4 w-4" aria-hidden="true" />
            <span className="font-normal sleeves-hud-soft">
              {party.members.length
                ? party.members.map((m) => `${m.name} (${partyRoleLabel(m.role)})`).join(' · ')
                : 'Temporary Raid squad loads for the fight only and resets when you return to Open World.'}
            </span>
          </p>
          <ul className="mt-2 grid gap-1 text-[11px] leading-relaxed sleeves-hud-soft sm:grid-cols-2">
            {PARTY_COMMANDS.map((c) => (
              <li key={c.id}>
                <strong className="text-cyan-200">{c.label}</strong> ({c.keyHint}) —{' '}
                {raidPartyEffect(c.id, party.members.map((m) => m.role), difficulty).label}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] sleeves-hud-muted">
            Raid-only tactical buffs share one cooldown ({profile.supportCooldownSeconds + 6}s on{' '}
            {profile.label}); Free never consumes it. Commands here stay isolated from Open World.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!unlocked}
            onClick={() => onStart({
              raidId: raid.id,
              useCustom,
              difficulty,
              ngTier: Math.min(ngTier, earnedNgTier),
            })}
            className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5"
            aria-describedby={unlocked ? undefined : 'raid-locked-note'}
          >
            {unlocked
              ? <Skull className="h-3.5 w-3.5" aria-hidden="true" />
              : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
            Start Raid {raid.raid}
          </button>
          {!unlocked && (
            <span id="raid-locked-note" className="text-[11px] sleeves-hud-muted">
              Clear Raid {raid.raid - 1} to unlock this world boss.
            </span>
          )}
          <span className="text-[11px] sleeves-hud-muted">
            Rewards are display-only and unscaled by difficulty/NG+.
          </span>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed sleeves-hud-muted">
          Cipher phases are sparring-hologram trials — Cipher is a distinct ally, not a
          domain. The four Sleeve domains are Wind, Water, Earth and Fire, and phase
          attunements cycle only those four. Display points and titles grant nothing and
          never convert to credits or any paid balance.
        </p>
      </div>
    </div>
  );
};

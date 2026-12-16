import React, { useRef, useState } from 'react';
import { Check, Crown, Lock, X } from 'lucide-react';
import type { ElementDomain, PlayerStats } from '../types/game';
import {
  MAX_PRESTIGE_TIER,
  PRESTIGE_REWARDS,
  mergeBests,
  nextPrestigeReward,
  prestigeEligibility,
  prestigeScaling,
  prestigeTitle,
  type PrestigeState,
} from '../game/prestige';
import type { PersonalBests } from '../game/style-bests-photo';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface PrestigePanelProps {
  prestige: PrestigeState;
  stats: PlayerStats;
  bests: PersonalBests;
  /** Carried + currently unlocked achievement count. */
  unlockedAchievementCount: number;
  customName: string;
  customDomain: ElementDomain;
  assetsReady: boolean;
  /** Returns false when the engine refused (nothing was changed). */
  onStart: (useCustom: boolean) => boolean;
  onClose: () => void;
}

/**
 * New Game+ / Prestige entry: finish Book One, then replay it against
 * harder story enemies. Build, cosmetics, achievements and bests carry;
 * chapter progress resets. Tier titles are display-only rewards.
 */
export const PrestigePanel: React.FC<PrestigePanelProps> = ({
  prestige, stats, bests, unlockedAchievementCount, customName, customDomain,
  assetsReady, onStart, onClose,
}) => {
  const [useCustom, setUseCustom] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose, initialFocusRef: closeRef });

  const eligibility = prestigeEligibility(stats, prestige.tier);
  const atCap = prestige.tier >= MAX_PRESTIGE_TIER;
  const nextTier = Math.min(MAX_PRESTIGE_TIER, prestige.tier + 1);
  const nextScaling = prestigeScaling(nextTier);
  const nextReward = nextPrestigeReward(prestige.tier);
  const carriedBests = mergeBests(prestige.bestsSnapshot, bests);
  const cosmeticsName = prestige.carriedCosmetics?.characterName ?? (customName || 'Custom operative');
  const canStart = eligibility.eligible && assetsReady;

  const checklist: { label: string; done: boolean }[] = [
    { label: 'Defeat the Corrupted Tower Warden', done: stats.bossDefeated },
    { label: 'Stabilise Rebind Tower 01', done: stats.towerStabilized },
    ...(atCap ? [{ label: `Maximum prestige tier reached (NG+${MAX_PRESTIGE_TIER})`, done: true }] : []),
  ];

  const handleConfirm = () => {
    if (onStart(useCustom)) return; // App closes the panel and enters story
    setConfirming(false);
    setError('New Game+ could not start — your current run is unchanged. Finish Book One, then try again.');
  };

  return (
    <div
      className="sleeves-panel-backdrop sleeves-arena-backdrop"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <UnityBackground context="pause" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sleeves-panel sleeves-arena relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prestige-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">New Game+ • Prestige</div>
            <h2 id="prestige-title" className="sleeves-heading mt-1">
              {prestige.tier === 0
                ? 'Replay Book One, Harder'
                : `NG+${prestige.tier} — ${prestigeTitle(prestige.tier)}`}
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              Finish Book One, then start it again against harder story enemies.
              Your level, skills, modules, weapons, upgrades, cosmetics,
              achievements and personal bests carry over — pylons, the Warden,
              the tower and your position reset. Tier titles are display-only
              rewards: they grant nothing and never convert to credits or any
              paid balance. Enemy XP and Shard payouts do not increase.
            </p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close New Game+ panel" className="sleeves-chip">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="sleeves-arena-summary" role="status" aria-label="Your prestige record">
          <span><Crown className="h-4 w-4" aria-hidden="true" /> {prestige.tier === 0 ? 'No prestige yet' : `NG+${prestige.tier} • ${prestigeTitle(prestige.tier)}`}</span>
          <span>{prestigeScaling(prestige.tier).label}</span>
          <span>{prestige.prestiges} prestige{prestige.prestiges === 1 ? '' : 's'} banked</span>
        </div>

        <h3 className="sleeves-heading mt-4">Unlock checklist</h3>
        <ul className="mt-2 space-y-2">
          {checklist.map((item) => (
            <li key={item.label} className={`sleeves-row ${item.done ? 'sleeves-row-done' : ''}`}>
              <span aria-hidden="true">{item.done ? <Check className="h-4 w-4 text-emerald-400" /> : <Lock className="h-4 w-4 sleeves-hud-muted" />}</span>
              <span className="text-sm sleeves-hud-text">{item.label}</span>
              <span className="sr-only">{item.done ? 'Done' : 'Not done yet'}</span>
            </li>
          ))}
        </ul>
        {!assetsReady && (
          <p className="sleeves-note mt-3" role="status">Loading your checkpoint… New Game+ unlocks once your story save is read.</p>
        )}

        <h3 className="sleeves-heading mt-4">What carries into NG+{nextTier}</h3>
        <ul className="mt-2 space-y-2 text-sm sleeves-hud-text">
          <li className="sleeves-row"><span><strong>Cosmetics</strong><span className="block text-xs opacity-80">{cosmeticsName}&rsquo;s saved look (body, hair, outfit, Sleeve) is kept — the Character Studio save is never wiped.</span></span></li>
          <li className="sleeves-row"><span><strong>Achievements</strong><span className="block text-xs opacity-80">{unlockedAchievementCount} unlocked so far stay unlocked, even though story stats reset.</span></span></li>
          <li className="sleeves-row"><span><strong>Personal bests</strong><span className="block text-xs opacity-80">Best combo ×{carriedBests.bestCombo}, highest level {carriedBests.highestLevel || '—'}, {carriedBests.mostDefeated} hostiles defeated — kept on this device.</span></span></li>
          <li className="sleeves-row"><span><strong>Build</strong><span className="block text-xs opacity-80">Level {stats.level}, skills, modules, weapons, upgrades, Shards and supplies carry. Chapter progress resets.</span></span></li>
        </ul>

        <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Choose who enters New Game+">
          <span className="text-xs sleeves-hud-muted">Enter as:</span>
          <button type="button" aria-pressed={!useCustom} onClick={() => setUseCustom(false)} className={`sleeves-chip ${!useCustom ? 'sleeves-chip-active' : ''}`}>
            Ajaye
          </button>
          <button type="button" aria-pressed={useCustom} onClick={() => setUseCustom(true)} className={`sleeves-chip ${useCustom ? 'sleeves-chip-active' : ''}`}>
            {customName || 'Custom operative'}
          </button>
        </div>
        {useCustom && customDomain === 'cipher' && (
          <p className="mt-2 text-[11px] leading-relaxed text-cyan-200" role="note">
            Cipher is a distinct ally, not a Sleeve domain, so your operative enters
            New Game+ attuned to Wind. Your saved character is unchanged.
          </p>
        )}

        {error && <p className="sleeves-note mt-3" role="alert">{error}</p>}

        {!confirming ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canStart}
              onClick={() => { setError(''); setConfirming(true); }}
              className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
              aria-describedby="prestige-start-note"
            >
              <Crown className="h-3.5 w-3.5" />
              {atCap ? `NG+${MAX_PRESTIGE_TIER} — maximum tier` : `Start New Game+${nextTier}`}
            </button>
            <span id="prestige-start-note" className="text-[11px] sleeves-hud-muted">
              {eligibility.eligible
                ? `${nextScaling.label}${nextReward ? ` Display title: ${nextReward.title}.` : ''}`
                : `Locked — ${eligibility.missing.join('; ')}.`}
            </span>
          </div>
        ) : (
          <div className="sleeves-note mt-4" role="alertdialog" aria-labelledby="prestige-confirm-title" aria-describedby="prestige-confirm-body">
            <strong id="prestige-confirm-title">Begin NG+{nextTier}?</strong>
            <p id="prestige-confirm-body" className="mt-1">
              {nextScaling.label} Pylons, the Warden, the tower and your position
              reset to Book One entry. Your build, cosmetics, achievements and
              bests carry over. This checkpoints immediately and cannot be undone
              (a story reset does not clear prestige).
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={handleConfirm} className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5">
                <Crown className="h-3.5 w-3.5" /> Yes — begin NG+{nextTier}
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="sleeves-chip">
                Keep current run
              </button>
            </div>
          </div>
        )}

        <h3 className="sleeves-heading mt-5">Prestige titles (display-only)</h3>
        <ol className="sleeves-arena-rungs">
          {PRESTIGE_REWARDS.map((reward) => {
            const earned = reward.tier <= prestige.highestTier;
            const isNext = reward.tier === nextTier && !atCap;
            return (
              <li
                key={reward.tier}
                className={`sleeves-row sleeves-arena-rung ${earned ? 'sleeves-row-done' : ''} ${isNext ? 'sleeves-arena-current' : ''} ${earned || isNext ? '' : 'sleeves-arena-locked'}`}
              >
                <span className="sleeves-arena-rung-no" aria-hidden="true">{reward.tier}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold sleeves-hud-text">
                    NG+{reward.tier} — {reward.title}
                    {earned && <Check className="ml-2 inline h-4 w-4 text-emerald-400" aria-label="Earned" />}
                  </span>
                  <span className="block text-xs sleeves-hud-soft">{reward.blurb}</span>
                  <span className="block text-xs text-cyan-200">{prestigeScaling(reward.tier).label}</span>
                </span>
                <span className="sleeves-arena-points">{earned ? 'Earned' : isNext ? 'Next' : 'Locked'}</span>
              </li>
            );
          })}
        </ol>

        <p className="mt-3 text-[11px] leading-relaxed sleeves-hud-muted">
          Prestige is stored on this device and included in save exports. Old
          saves load at tier 0; a story reset, Arena Ladder reset or Boss Rush
          reset never clears prestige, cosmetics, achievements or bests.
        </p>
      </div>
    </div>
  );
};

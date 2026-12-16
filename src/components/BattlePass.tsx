import React, { useMemo, useRef, useState } from 'react';
import { Check, Lock, Ticket, X } from 'lucide-react';
import {
  BATTLE_PASS_PREVIEW_TIERS,
  BATTLE_PASS_TIERS,
  battlePassProgress,
  battlePassTierViews,
  effectiveClaimedTierIds,
  type BattlePassRecords,
  type BattlePassState,
  type BattlePassTier,
} from '../game/battlePass';
import { seasonalDateLabel, type SeasonalWindow } from '../game/seasonal';
import { cosmeticById, unlockSourceLabel } from '../game/wardrobe';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface BattlePassPanelProps {
  state: BattlePassState;
  records: BattlePassRecords;
  win: SeasonalWindow;
  reducedMotion: boolean;
  /** 'claimed-session-only' = recorded for this session but storage
   *  refused the write, so it may not survive a reload. */
  onClaim: (tierId: string) => 'claimed' | 'claimed-session-only' | 'refused';
  /** How many tiers were claimed, and whether the write persisted. */
  onClaimAll: () => { claimedCount: number; persisted: boolean };
  onClose: () => void;
}

type PassTab = 'free' | 'preview';

const TABS: { id: PassTab; label: string }[] = [
  { id: 'free', label: 'Free track' },
  { id: 'preview', label: 'Preview track (locked)' },
];

/** Unity-style domain accents; the four domains only, never Cipher. */
const DOMAIN_GRADIENT: Record<SeasonalWindow['event']['domain'], string> = {
  wind: 'linear-gradient(120deg, #052e16, #14532d)',
  water: 'linear-gradient(120deg, #082f49, #0e7490)',
  earth: 'linear-gradient(120deg, #2b1a0e, #92400e)',
  fire: 'linear-gradient(120deg, #431407, #9a3412)',
};

const STATUS_LABEL: Record<string, string> = {
  claimed: 'Claimed — display plaque recorded',
  claimable: 'Reached — ready to claim',
  'earned-preview': 'Reached — claim opens when the festival starts',
  locked: 'Locked — keep earning season points',
};

/**
 * Battle pass / season pass display-only shell, tied to the seasonal
 * festival calendar. One free track; the preview track is locked with
 * no purchase, price or claim path. Claiming records a display plaque
 * only — no stats, currency or unlocks (cosmetics still unlock and
 * equip through the Wardrobe by their own milestones).
 */
export const BattlePassPanel: React.FC<BattlePassPanelProps> = ({
  state, records, win, reducedMotion, onClaim, onClaimAll, onClose,
}) => {
  const [tab, setTab] = useState<PassTab>('free');
  const [notice, setNotice] = useState('');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose, initialFocusRef: closeRef });

  const progress = useMemo(() => battlePassProgress(records), [records]);
  const views = useMemo(
    () => battlePassTierViews(state, win, records),
    [state, win, records],
  );
  const claimedCount = effectiveClaimedTierIds(state, win, records).length;
  const claimableCount = views.filter((v) => v.status === 'claimable').length;
  const percent = progress.maxPoints > 0
    ? Math.round((progress.points / progress.maxPoints) * 100)
    : 0;

  const onTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    setTab(TABS[nextIndex].id);
    panelRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[nextIndex]?.focus();
  };

  const handleClaim = (tier: BattlePassTier) => {
    const outcome = onClaim(tier.id);
    setNotice(outcome === 'refused'
      ? `Tier ${tier.tier} could not be claimed yet.`
      : `Tier ${tier.tier} plaque claimed for the ${win.event.title}. Display only — no stats, currency or unlock granted.`
        + (outcome === 'claimed-session-only'
          ? ' Storage unavailable, so this claim may not persist on this device.'
          : ''));
  };

  const handleClaimAll = () => {
    const { claimedCount: count, persisted } = onClaimAll();
    setNotice(count > 0
      ? `${count} tier plaque${count === 1 ? '' : 's'} claimed for the ${win.event.title}. Display only.`
        + (persisted ? '' : ' Storage unavailable, so these claims may not persist on this device.')
      : 'No tiers are ready to claim yet.');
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
        className="sleeves-panel sleeves-arena sleeves-battle-pass-panel relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="battle-pass-title"
        aria-describedby="battle-pass-display-only"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Season Pass • Display-only preview</div>
            <h2 id="battle-pass-title" className="sleeves-heading mt-1">
              {win.event.title} Season Pass
            </h2>
            <p id="battle-pass-display-only" className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              A free, display-only shell tied to the seasonal festival. There is
              no payment, no purchase, no premium currency and no pay-to-win:
              season points are derived from records you already earned and
              cannot be spent, and claiming a tier only records a cosmetic
              display plaque on this device. It grants zero gameplay stats.
              The four domains stay Wind, Water, Earth and Fire — Cipher is
              not a domain, and Dark is a Darkness-spirit identity, never a
              fifth domain.
            </p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close season pass" className="sleeves-chip">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className="sleeves-battle-pass-banner"
          style={{ background: DOMAIN_GRADIENT[win.event.domain] }}
          aria-label={`${win.event.title}, ${seasonalDateLabel(win)}, ${win.active ? `${win.daysLeft} days left` : `starts in ${win.daysLeft} days`}`}
        >
          <span className="sleeves-wardrobe-glyph" aria-hidden="true">{win.event.glyph}</span>
          <span className="min-w-0 flex-1">
            <strong className="sleeves-serif block text-lg sleeves-hud-text">
              {win.event.title} {win.active ? '— live now' : '— preview'}
            </strong>
            <span className="block text-xs text-cyan-100">
              {seasonalDateLabel(win)} • {win.active ? `${win.daysLeft}d left` : `starts in ${win.daysLeft}d`}
              {' • '}Tier {progress.currentTier}/{BATTLE_PASS_TIERS.length}
              {' • '}{claimedCount} claimed
            </span>
          </span>
          <span className="sleeves-battle-pass-points">
            <Ticket className="h-4 w-4" aria-hidden="true" />
            {progress.points}/{progress.maxPoints} season pts
          </span>
        </div>

        <div
          className="sleeves-guild-progress sleeves-battle-pass-progress"
          role="progressbar"
          aria-label="Season points progress"
          aria-valuemin={0}
          aria-valuemax={progress.maxPoints}
          aria-valuenow={progress.points}
          aria-valuetext={`${progress.points} of ${progress.maxPoints} season points, tier ${progress.currentTier} of ${BATTLE_PASS_TIERS.length}${progress.nextTier ? `, ${progress.pointsToNextTier} points to tier ${progress.nextTier.tier}` : ', top tier reached'}`}
        >
          <span
            style={{
              width: `${percent}%`,
              transition: reducedMotion ? 'none' : 'width .3s ease',
            }}
          />
        </div>
        <p className="mt-2 text-xs sleeves-hud-soft" role="status">
          {progress.nextTier
            ? `${progress.pointsToNextTier} more season points to reach tier ${progress.nextTier.tier} (${progress.nextTier.plaque}).`
            : 'Top tier reached — every free-track plaque is within reach.'}
          {!win.active && ' Claims open when the festival starts; progress below is a preview from your existing records.'}
        </p>

        <details className="sleeves-note mt-3">
          <summary className="sleeves-battle-pass-summary">
            How season points are derived (existing records only)
          </summary>
          <ul className="sleeves-battle-pass-breakdown">
            {progress.breakdown.map((line) => (
              <li key={line.id}>
                <span>{line.label} — {line.detail}</span>
                <strong>{line.points}/{line.maxPoints} pts</strong>
              </li>
            ))}
          </ul>
          <p className="mt-2">
            Points are recomputed from achievements, Arena, Boss Rush, New
            Game+, festival badges, daily plaques and live festival
            objectives. They are never stored as a balance and cannot be
            bought, spent or converted to credits or any paid balance.
          </p>
        </details>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Season pass tracks">
            {TABS.map((tabDef, index) => (
              <button
                key={tabDef.id}
                id={`battle-pass-tab-${tabDef.id}`}
                type="button"
                role="tab"
                aria-selected={tab === tabDef.id}
                aria-controls={`battle-pass-tabpanel-${tabDef.id}`}
                tabIndex={tab === tabDef.id ? 0 : -1}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                onClick={() => setTab(tabDef.id)}
                className={`sleeves-chip ${tab === tabDef.id ? 'sleeves-chip-active' : ''}`}
              >
                {tabDef.label}
              </button>
            ))}
          </div>
          {tab === 'free' && (
            <button
              type="button"
              disabled={claimableCount === 0}
              onClick={handleClaimAll}
              className="sleeves-chip sleeves-battle-pass-claim-all"
              aria-label={claimableCount > 0
                ? `Claim all ${claimableCount} ready tier plaques`
                : 'Claim all ready tier plaques (none ready)'}
            >
              Claim all ready{claimableCount > 0 ? ` (${claimableCount})` : ''}
            </button>
          )}
        </div>

        {notice && (
          <p className="sleeves-note mt-3" role="status" aria-live="polite">{notice}</p>
        )}

        {tab === 'free' && (
          <div
            id="battle-pass-tabpanel-free"
            role="tabpanel"
            aria-labelledby="battle-pass-tab-free"
            className="mt-4"
          >
            <ul className="sleeves-wardrobe-grid sleeves-battle-pass-grid">
              {views.map(({ tier, cosmetic, status }) => (
                <li
                  key={tier.id}
                  className={`sleeves-wardrobe-item sleeves-battle-pass-item ${status === 'claimed' ? 'sleeves-wardrobe-equipped' : ''} ${status === 'locked' ? 'sleeves-wardrobe-locked' : ''}`}
                >
                  <span
                    className="sleeves-wardrobe-item-swatch"
                    aria-hidden="true"
                    style={cosmetic
                      ? { background: `linear-gradient(135deg, ${cosmetic.primary}, ${cosmetic.secondary})` }
                      : undefined}
                  >
                    {cosmetic?.glyph ?? '◆'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm sleeves-hud-text">
                      Tier {tier.tier} • {tier.plaque}
                    </strong>
                    <span className="block text-xs leading-relaxed sleeves-hud-soft">
                      {cosmetic
                        ? `${cosmetic.name} (${cosmetic.category}) — ${cosmetic.description}`
                        : 'Cosmetic display reward.'}
                    </span>
                    <span className="mt-1 block text-[11px] text-amber-200/90">
                      {tier.pointsRequired} season pts • {STATUS_LABEL[status]}
                      {cosmetic && ` • Wardrobe unlock: ${unlockSourceLabel(cosmetic.source)}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={status !== 'claimable'}
                    aria-label={status === 'claimed'
                      ? `Tier ${tier.tier} plaque claimed`
                      : status === 'claimable'
                        ? `Claim tier ${tier.tier} display plaque`
                        : `Tier ${tier.tier} plaque not claimable yet`}
                    onClick={() => handleClaim(tier)}
                    className="sleeves-chip sleeves-wardrobe-equip"
                  >
                    {status === 'claimed'
                      ? <><Check className="h-3.5 w-3.5" aria-hidden="true" /> Claimed</>
                      : status === 'claimable'
                        ? 'Claim plaque'
                        : <><Lock className="h-3.5 w-3.5" aria-hidden="true" /> {status === 'earned-preview' ? 'Opens soon' : 'Locked'}</>}
                  </button>
                </li>
              ))}
            </ul>
            <p className="sleeves-note mt-4">
              Claiming records the plaque for this festival on this device and
              travels with save export/import. The cosmetic itself still
              unlocks and equips in the Wardrobe by its own milestone above —
              the pass never grants, sells or shortcuts it.
            </p>
          </div>
        )}

        {tab === 'preview' && (
          <div
            id="battle-pass-tabpanel-preview"
            role="tabpanel"
            aria-labelledby="battle-pass-tab-preview"
            className="mt-4"
          >
            <p className="sleeves-note" role="note">
              Locked preview only. This track is not available in this build:
              there is no purchase, no price, no checkout and no way to claim
              it. It is shown so the layout can be reviewed; every reward
              below is an existing cosmetic that remains earnable through the
              Wardrobe milestones.
            </p>
            <ul className="sleeves-wardrobe-grid sleeves-battle-pass-grid">
              {BATTLE_PASS_PREVIEW_TIERS.map((tier) => {
                const cosmetic = cosmeticById(tier.cosmeticId);
                return (
                  <li
                    key={tier.id}
                    className="sleeves-wardrobe-item sleeves-battle-pass-item sleeves-wardrobe-locked"
                    aria-label={`Preview tier ${tier.tier}, locked preview, ${cosmetic?.name ?? tier.plaque}`}
                  >
                    <span
                      className="sleeves-wardrobe-item-swatch"
                      aria-hidden="true"
                      style={cosmetic
                        ? { background: `linear-gradient(135deg, ${cosmetic.primary}, ${cosmetic.secondary})` }
                        : undefined}
                    >
                      {cosmetic?.glyph ?? '◆'}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block text-sm sleeves-hud-text">
                        Preview tier {tier.tier} • {tier.plaque}
                      </strong>
                      <span className="block text-xs leading-relaxed sleeves-hud-soft">
                        {cosmetic
                          ? `${cosmetic.name} (${cosmetic.category}) — ${cosmetic.description}`
                          : 'Cosmetic display reward.'}
                      </span>
                      <span className="mt-1 block text-[11px] text-amber-200/90">
                        Locked preview — not claimable, nothing to buy
                        {cosmetic && ` • Wardrobe unlock: ${unlockSourceLabel(cosmetic.source)}`}
                      </span>
                    </span>
                    <span className="sleeves-chip sleeves-wardrobe-equip" aria-hidden="true">
                      <Lock className="h-3.5 w-3.5" /> Preview
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

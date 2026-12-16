import React, { useEffect, useMemo, useState } from 'react';
import type { PlayerStats } from '../types/game';
import {
  claimSeasonal, commitSeasonalChange, ensureBaseline, loadSeasonal,
  seasonalComplete, seasonalDateLabel, seasonalProgress, seasonalWindow,
  type SeasonalState,
} from '../game/seasonal';

/**
 * Seasonal limited-time event card: menu + story. Active window shows
 * objectives measured from real stats; off-season shows the next window
 * honestly as upcoming (nothing playable/claimable early).
 */
export const SeasonalEventCard: React.FC<{
  stats: PlayerStats;
  compact?: boolean;
  inline?: boolean;
  /** Reports earned badges up (wardrobe unlock source). */
  onBadgesChange?: (badges: string[]) => void;
}> = ({ stats, compact, inline = false, onBadgesChange }) => {
  const [open, setOpen] = useState(inline);
  const [state, setState] = useState<SeasonalState>(() => loadSeasonal());
  const [saveNotice, setSaveNotice] = useState('');
  const [now, setNow] = useState(() => new Date());
  const win = useMemo(() => seasonalWindow(now), [now]);

  // Re-check the calendar at UTC midnight so windows flip without reload.
  useEffect(() => {
    const next = new Date(now);
    next.setUTCHours(24, 0, 5, 0);
    const id = window.setTimeout(() => setNow(new Date()), Math.max(1000, next.getTime() - now.getTime()));
    return () => window.clearTimeout(id);
  }, [now]);

  // Capture the baseline the first time an active window is seen.
  useEffect(() => {
    setState((prev) => {
      const next = ensureBaseline(prev, win, stats);
      if (next === prev) return prev;
      // Transactional: never erase another tab's claim/badge with a
      // stale baseline; replay the baseline onto the stored slot once.
      let commit = commitSeasonalChange({ base: prev, next });
      if (commit.status === 'stale') {
        const replayed = ensureBaseline(commit.state, win, stats);
        commit = replayed === commit.state
          ? { status: 'saved', state: commit.state }
          : commitSeasonalChange({ base: commit.state, next: replayed });
      }
      if (commit.status !== 'saved') {
        setSaveNotice('Seasonal progress could not be kept on this device (storage unavailable).');
      }
      return commit.state;
    });
    // Baseline only depends on the window instance, not live stats.
  }, [win.instance, win.active]);

  useEffect(() => { onBadgesChange?.(state.badges); }, [state.badges, onBadgesChange]);

  const progress = seasonalProgress(win, state, stats);
  const complete = win.active && seasonalComplete(progress);
  const claimed = state.instance === win.instance && state.claimed;

  const claim = () => {
    setState((prev) => {
      const next = claimSeasonal(prev, win, stats);
      if (next === prev) return prev;
      let commit = commitSeasonalChange({ base: prev, next });
      if (commit.status === 'stale') {
        const replayed = claimSeasonal(commit.state, win, stats);
        commit = replayed === commit.state
          ? { status: 'saved', state: commit.state }
          : commitSeasonalChange({ base: commit.state, next: replayed });
      }
      setSaveNotice(commit.status === 'saved' ? ''
        : 'Badge claim could not be kept on this device (storage unavailable) — try again.');
      return commit.state;
    });
  };

  return (
    <section
      className={`${inline ? 'sleeves-seasonal-inline' : 'sleeves-seasonal'} sleeves-glass sleeves-circuit${compact && !inline ? ' sleeves-seasonal-compact' : ''}`}
      aria-label={`${win.event.title} seasonal event`}
    >
      <div className="sleeves-seasonal-head">
        <div>
          <div className="sleeves-kicker">{win.event.glyph} {win.event.kicker} · {win.active ? 'Live now' : 'Upcoming'}</div>
          <h2 className="sleeves-seasonal-title">{win.event.title}</h2>
          <div className="sleeves-seasonal-dates">
            {seasonalDateLabel(win)} · {win.active ? `${win.daysLeft}d left` : `starts in ${win.daysLeft}d`}
          </div>
        </div>
        <button
          type="button"
          className="sleeves-world-event-btn"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Hide' : 'Objectives'}
        </button>
      </div>

      {open && (
        <div>
          <p className="sleeves-world-event-detail">{win.event.detail}</p>
          <ul className="sleeves-seasonal-list">
            {progress.map((o) => (
              <li key={o.id}>
                <span>{o.complete && win.active ? '✓' : '○'} {o.label}</span>
                <span className="sleeves-seasonal-count">{win.active ? `${o.done}/${o.target}` : `0/${o.target}`}</span>
                <span className="sleeves-world-event-progress" role="progressbar" aria-valuemin={0} aria-valuemax={o.target} aria-valuenow={win.active ? o.done : 0} aria-label={o.label}>
                  <span style={{ width: `${win.active ? (o.done / o.target) * 100 : 0}%` }} />
                </span>
              </li>
            ))}
          </ul>
          <div className="sleeves-seasonal-foot" role="status" aria-live="polite">
            {claimed
              ? `Badge earned: ${win.event.badge} ✦`
              : complete
                ? 'All objectives complete.'
                : win.active
                  ? `Finish all objectives to earn the ${win.event.badge} badge.`
                  : 'Objectives unlock when the festival begins — no early progress.'}
            {saveNotice && <span> {saveNotice}</span>}
            {complete && !claimed && (
              <button type="button" className="sleeves-chip sleeves-chip-active" onClick={claim}>
                Claim {win.event.badge} badge
              </button>
            )}
          </div>
          {state.badges.length > 0 && (
            <div className="sleeves-seasonal-badges">Badges: {state.badges.join(' · ')}</div>
          )}
        </div>
      )}
    </section>
  );
};

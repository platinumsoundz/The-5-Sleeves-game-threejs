import { useEffect, useMemo, useState } from 'react';
import type { BossStatus, PlayerStats } from '../types/game';
import {
  activeWorldEvents, featuredWorldEvent, isDismissed, loadDismissed,
  msUntilNextSlot, saveDismissed, worldEventSlot, type DismissedEvent,
} from '../game/worldEvents';

const SEVERITY_COLOR: Record<string, string> = {
  calm: '#4ade80', notice: '#67e8f9', warning: '#e8c66f', critical: '#f87171',
};

export function WorldEventBanner({ stats, boss, inline = false }: { stats: PlayerStats; boss: BossStatus; inline?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  const [dismissed, setDismissed] = useState<DismissedEvent | null>(() => loadDismissed());
  const [expanded, setExpanded] = useState(false);

  // Re-feature on slot rollover without a busy timer.
  useEffect(() => {
    const t = window.setTimeout(() => setNow(Date.now()), msUntilNextSlot(now) + 50);
    return () => window.clearTimeout(t);
  }, [now]);

  const events = useMemo(() => activeWorldEvents({ stats, boss }), [stats, boss]);
  const featured = featuredWorldEvent(events, now);
  if (!featured || (!inline && isDismissed(dismissed, featured, now))) return null;

  const dismiss = () => {
    const d = { eventId: featured.id, slot: worldEventSlot(now) };
    setDismissed(d);
    saveDismissed(d);
  };

  return (
    <div
      className={`${inline ? 'sleeves-world-event-inline' : 'sleeves-world-event'} sleeves-glass sleeves-circuit`}
      role="status"
      aria-live="polite"
      aria-label={`World event: ${featured.title}`}
    >
      <div className="sleeves-world-event-head">
        <span className="sleeves-kicker" style={{ color: SEVERITY_COLOR[featured.severity] }}>
          {featured.severity === 'critical' ? '⚠ ' : featured.severity === 'warning' ? '! ' : ''}{featured.kicker} · {featured.severity}
        </span>
        {!inline && (
          <button type="button" className="sleeves-world-event-btn" onClick={dismiss} aria-label="Dismiss world event until next update">✕</button>
        )}
      </div>
      <div className="sleeves-serif sleeves-world-event-title">{featured.title}</div>
      <p className="sleeves-world-event-detail">{featured.detail}</p>
      {featured.progress !== null && (
        <div className="sleeves-world-event-progress" role="progressbar" aria-label={featured.progressLabel ?? 'World event progress'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(featured.progress * 100)}>
          <span style={{ width: `${Math.round(featured.progress * 100)}%` }} />
        </div>
      )}
      {featured.progressLabel && <div className="sleeves-world-event-label">{featured.progressLabel}</div>}
      <div className="sleeves-world-event-foot">
        <span>{featured.hint}</span>
        {events.length > 1 && (
          <button
            type="button"
            className="sleeves-world-event-btn"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Hide' : `+${events.length - 1} more`}
          </button>
        )}
      </div>
      {expanded && (
        <ul className="sleeves-world-event-list">
          {events.filter((e) => e.id !== featured.id).map((e) => (
            <li key={e.id}>
              <span style={{ color: SEVERITY_COLOR[e.severity] }} aria-hidden="true">●</span> {e.title} ({e.severity})
              {e.progressLabel ? ` — ${e.progressLabel}` : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

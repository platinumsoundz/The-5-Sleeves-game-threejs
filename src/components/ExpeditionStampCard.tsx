import React, { useMemo, useState } from 'react';
import { Compass, Stamp } from 'lucide-react';
import {
  EXPEDITION_STAMPS, expeditionFeaturedStamp, expeditionStatus,
  loadExpeditionStamps, nearestUnstampedStamp,
  type ExpeditionState,
} from '../game/expeditionStamps';

interface ExpeditionStampCardProps {
  /**
   * Current world position in Blueprint A units, when the host has one.
   * Optional: without it the card still shows progress and the daily
   * featured stamp, just no nearest-stamp guidance. Visits themselves are
   * recorded by the world host via recordExpeditionVisit (distance is
   * recomputed there, never trusted from the UI); this panel is display
   * only and grants nothing.
   */
  position?: { x: number; z: number } | null;
  /** Injectable for tests/storybook; defaults to the device store. */
  initialState?: ExpeditionState;
  /** YYYY-MM-DD for the featured stamp; defaults to today (local). */
  dateKey?: string;
}

const localDateKey = (date: Date): string => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

/**
 * Expedition Stamp Card panel (expeditionStamps.ts): the eleven-stamp
 * exploration card over the locked Blueprint A map — Centre, five
 * settlements, five towers; Dark is a region (domain null), Cipher is
 * not a stamp. Display-only titles; no XP, cash or items.
 */
export const ExpeditionStampCard: React.FC<ExpeditionStampCardProps> = ({
  position = null, initialState, dateKey,
}) => {
  const [state] = useState<ExpeditionState>(
    () => initialState ?? loadExpeditionStamps(window.localStorage),
  );
  const status = useMemo(() => expeditionStatus(state), [state]);
  const stamped = useMemo(() => new Set(status.stampedIds), [status]);
  const featured = expeditionFeaturedStamp(dateKey ?? localDateKey(new Date()));
  const nearest = position
    ? nearestUnstampedStamp(position, status.stampedIds)
    : null;

  return (
    <section aria-label="Expedition Stamp Card" className="mt-4">
      <div className="sleeves-row">
        <span className="sleeves-arena-rung-no" aria-hidden="true">
          <Stamp className="mx-auto h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold sleeves-hud-text">
            Expedition Stamp Card · {status.label}
          </span>
          <span className="block text-xs sleeves-hud-soft">
            {status.count} of {status.total} stamps · {status.points} of{' '}
            {status.maxPoints} display points · {status.totalVisits} visits.
            Walk to each place to stamp it — titles only, nothing to spend.
          </span>
          {featured && (
            <span className="block text-xs text-cyan-200">
              Today&apos;s featured walk: {featured.glyph} {featured.label}
              {stamped.has(featured.id) ? ' (already stamped)' : ''}.
            </span>
          )}
          {nearest && (
            <span className="block text-xs text-cyan-200">
              <Compass className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              Nearest stamp still needed: {nearest.glyph} {nearest.label},{' '}
              {nearest.distance} units {nearest.compass}.
            </span>
          )}
          {position && !nearest && status.complete && (
            <span className="block text-xs text-cyan-200">
              Full Circuit complete — every stamp collected.
            </span>
          )}
        </span>
      </div>
      <div
        className="sleeves-minigames-bar mt-2"
        role="progressbar"
        aria-label="Expedition stamps collected"
        aria-valuemin={0}
        aria-valuemax={status.total}
        aria-valuenow={status.count}
        aria-valuetext={`${status.count} of ${status.total} stamps, ${status.percent}%`}
      >
        <span
          className="sleeves-minigames-zone sleeves-minigames-zone-reel"
          style={{ left: 0, width: `${status.percent}%` }}
        />
      </div>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2" aria-label="Stamps">
        {EXPEDITION_STAMPS.map((stamp) => {
          const visits = status.visits[stamp.id] ?? 0;
          const done = stamped.has(stamp.id);
          return (
            <li
              key={stamp.id}
              className={`sleeves-row ${done ? 'sleeves-row-done' : ''}`}
              aria-label={`${stamp.label}: ${done ? `stamped, ${visits} visit${visits === 1 ? '' : 's'}` : 'not stamped yet'}`}
            >
              <span aria-hidden="true" className="text-lg">{stamp.glyph}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold sleeves-hud-text">
                  {stamp.label}
                </span>
                <span className="block text-xs sleeves-hud-soft">
                  {stamp.kind === 'centre'
                    ? 'Centre of the map'
                    : `${stamp.kind === 'tower' ? 'Tower' : 'Settlement'} ring`}
                  {' · '}{stamp.points} pts
                  {done ? ` · stamped ×${visits}` : ' · not stamped yet'}
                  {featured?.id === stamp.id ? ' · featured today' : ''}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

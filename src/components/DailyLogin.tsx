import {
  dailyLoginStatus, dailyRewardTiles, type DailyLoginState,
} from '../game/dailyLogin';

/**
 * Daily login streak + 7-day display-only reward plaques.
 * Claiming records the UTC streak on this device; it grants no coins,
 * items, XP, stats or unlocks, and there is no account or server payout.
 */
export function DailyLoginPanel({
  state,
  onClaim,
  notice,
}: {
  state: DailyLoginState;
  onClaim: () => void;
  notice: string;
}) {
  const status = dailyLoginStatus(state);
  const tiles = dailyRewardTiles(state);
  return (
    <section aria-label="Daily login rewards" className="mt-5">
      <h3 className="sleeves-heading">Daily login · UTC streak</h3>
      <p className="sleeves-note mt-3">
        {status.claimedToday ? (
          <>
            Today&apos;s plaque is claimed — <strong>{status.reward.name}</strong>.
            {' '}Current streak: <strong>{status.activeStreak} day{status.activeStreak === 1 ? '' : 's'}</strong>.
            {' '}Next claim opens {status.nextClaimUtcDate} (UTC).
          </>
        ) : status.futureClaim ? (
          <>
            A claim is stored for {state.lastClaimUtcDate} (UTC), which is ahead of
            today&apos;s UTC date, so claiming is locked until then.
          </>
        ) : (
          <>
            {status.activeStreak > 0
              ? <>Claim today to reach a <strong>{status.nextStreak}-day streak</strong> and today&apos;s plaque, <strong>{status.reward.name}</strong>.</>
              : <>Claim today to start your streak with <strong>{status.reward.name}</strong>.</>}
            {' '}One claim per UTC day; missing a day resets the streak to day 1.
          </>
        )}
      </p>

      <ul className="sleeves-daily-grid" aria-label="Seven day reward cycle, display only">
        {tiles.map(({ reward, state: tileState }) => (
          <li
            key={reward.id}
            className={`sleeves-daily-tile sleeves-daily-tile-${tileState}`}
            aria-label={`Day ${reward.cycleDay}: ${reward.name}, ${tileState}`}
          >
            <span className="sleeves-daily-glyph" aria-hidden="true">{reward.glyph}</span>
            <span className="sleeves-daily-day">Day {reward.cycleDay}</span>
            <strong>{reward.name}</strong>
            <span className="sleeves-daily-state">
              {tileState === 'claimed' ? '✓ Claimed' : tileState === 'available' ? '● Ready today' : '○ Upcoming'}
            </span>
            <span className="sr-only">{reward.label}</span>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!status.canClaim}
          onClick={onClaim}
          className="sleeves-chip sleeves-chip-active"
          aria-describedby="sleeves-daily-display-only"
        >
          {status.claimedToday
            ? 'CLAIMED TODAY ✓'
            : status.futureClaim
              ? 'LOCKED UNTIL STORED DATE'
              : `CLAIM DAY ${status.reward.cycleDay} PLAQUE`}
        </button>
        <span className="text-xs opacity-80">
          Longest streak {state.longestStreak} · total claims {state.totalClaims} · stored on this device
        </span>
      </div>
      {notice && (
        <p className="sleeves-note mt-3" role="status" aria-live="polite">{notice}</p>
      )}
      <p id="sleeves-daily-display-only" className="sleeves-note mt-3">
        Display-only rewards: plaques and streaks only — no coins, items, XP,
        stats or unlocks are granted, and nothing is sent to an account or server.
        Your streak travels with save export/import.
      </p>
    </section>
  );
}

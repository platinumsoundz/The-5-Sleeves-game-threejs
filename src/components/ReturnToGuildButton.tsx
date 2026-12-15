import React, { useId } from 'react';
import { Home } from 'lucide-react';
import { isGuildBridgeActive } from '../game/guildBridge';

/**
 * Universal "Return to Guild" action (title, pause, quick settings).
 * Always visible. Live only when framed by the exact Guild origin
 * (guildBridge installed): clicking saves first (caller's onReturn)
 * then posts the exact-origin exit. Standalone / unverified origin
 * it is a labelled preview — disabled, never navigates anywhere.
 */
export const ReturnToGuildButton: React.FC<{
  onReturn?: () => void;
  className?: string;
}> = ({ onReturn, className = 'sleeves-title-btn sleeves-title-btn-ghost' }) => {
  const noteId = useId();
  const active = isGuildBridgeActive();
  return (
    <>
      <button
        type="button"
        disabled={!active}
        aria-describedby={active ? undefined : noteId}
        aria-label={active
          ? 'Return to The Guild hub (saves first)'
          : 'Return to Guild (preview — open this game from The Guild to use it)'}
        onClick={active ? onReturn : undefined}
        className={className}
      >
        <Home aria-hidden="true" className="h-5 w-5 shrink-0" />
        {active ? 'Return to Guild' : 'Return to Guild (preview)'}
      </button>
      {!active && (
        <p id={noteId} className="-mt-1 text-center text-[11px] text-zinc-400">
          Preview only standalone — open this game from The Guild to return there.
        </p>
      )}
    </>
  );
};

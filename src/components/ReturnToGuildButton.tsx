import React, { useId } from 'react';
import { Home } from 'lucide-react';
import { isGuildBridgeActive } from '../game/guildBridge';

/**
 * Universal "Return to Guild" action (title, pause, quick settings).
 * Always visible. Live only when framed by the exact Guild origin
 * (guildBridge installed): clicking saves first (caller's onReturn)
 * then posts the exact-origin exit. Standalone it navigates to the
 * canonical Guild origin (guild-world.vercel.app, verified 2026-12-15).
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
        aria-describedby={active ? undefined : noteId}
        aria-label="Return to The Guild hub (saves first)"
        onClick={onReturn}
        className={className}
      >
        <Home aria-hidden="true" className="h-5 w-5 shrink-0" />
        Return to Guild
      </button>
      {!active && (
        <p id={noteId} className="-mt-1 text-center text-[11px] sleeves-hud-muted">
          Opens The Guild at guild-world.vercel.app.
        </p>
      )}
    </>
  );
};

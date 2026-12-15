import React from 'react';
import { DOMAIN_LIST } from '../game/canon';

interface LoadingScreenProps {
  progress: number;
  stage: string;
  visible: boolean;
  fadingOut: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  stage,
  visible,
  fadingOut,
}) => {
  if (!visible) return null;

  const clamped = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div
      className={`safe-pad fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-zinc-950 p-6 transition-opacity duration-400 sm:p-10 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle atmospheric backdrop radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 75% 22%, rgba(16, 185, 129, 0.14), transparent 46%), radial-gradient(circle at 20% 82%, rgba(56, 189, 248, 0.10), transparent 48%)',
        }}
      />

      {/* Top metadata */}
      <div className="relative flex items-center justify-between text-xs font-medium text-zinc-400">
        <span>Year 2036 · Sector 01</span>
        <span className="tabular-nums text-zinc-500">Rebind Protocol</span>
      </div>

      {/* Center Emblem & Title */}
      <div className="relative my-auto flex flex-col items-start">
        <div className="mb-3 flex items-center gap-1.5" aria-hidden="true">
          {DOMAIN_LIST.map((d) => (
            <span
              key={d.id}
              className="h-1 w-7 rounded-full transition-all duration-300"
              style={{
                backgroundColor: d.color,
                opacity: clamped >= 18 ? 1 : 0.35,
              }}
            />
          ))}
        </div>

        <h1 className="font-display text-[clamp(2.5rem,8vw,5.25rem)] font-extrabold leading-[0.92] tracking-tight text-white">
          FIVE SLEEVES
        </h1>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
          Rebind stabilises the world; it does not fix it. Preparing Sector 01 open world and arena combatants.
        </p>
      </div>

      {/* Bottom Progress Bar */}
      <div className="relative w-full max-w-xl">
        <div className="mb-2 flex items-center justify-between gap-4 text-xs">
          <span className="truncate font-medium text-zinc-300">{stage}</span>
          <span className="shrink-0 font-bold tabular-nums text-emerald-400">{clamped}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-emerald-400 transition-all duration-200 ease-out"
            style={{ width: `${clamped}%` }}
          />
        </div>
      </div>
    </div>
  );
};

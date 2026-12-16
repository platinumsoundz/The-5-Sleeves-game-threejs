import React from 'react';
import { DOMAIN_LIST } from '../game/canon';
import {
  collectBootSnapshot, runBootPreflight, summarizeBootChecks,
} from '../game/bootDiagnostics';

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
  // Boot preflight (bootDiagnostics): surface warn/fail only; never gates
  // startup — a quirky browser still gets to try to play.
  const bootChecks = runBootPreflight(collectBootSnapshot());
  const bootSummary = summarizeBootChecks(bootChecks);
  const bootIssues = bootChecks.filter((c) => c.status !== 'pass');

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading The 5 Sleeves: ${clamped} percent — ${stage}`}
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden sleeves-hud-deep p-6 transition-opacity duration-400 sm:p-10 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 75% 22%, rgba(34, 211, 238, 0.14), transparent 46%), radial-gradient(circle at 20% 82%, rgba(232, 198, 111, 0.10), transparent 48%)',
        }}
      />

      <div className="relative flex items-center justify-between text-xs font-medium sleeves-hud-muted">
        <span>Year 2036 · Sector 01</span>
        <span className="tabular-nums sleeves-hud-muted">Rebind Protocol</span>
      </div>

      <div className="relative my-auto flex flex-col items-start">
        <div className="mb-3 flex items-center gap-1.5" aria-hidden="true">
          {DOMAIN_LIST.map((d) => (
            <span
              key={d.id}
              className="h-1.5 w-8 rounded-full transition-opacity duration-300"
              style={{
                backgroundColor: d.color,
                opacity: clamped >= 20 ? 1 : 0.35,
              }}
            />
          ))}
        </div>

        <h1 className="sleeves-title text-[clamp(2.25rem,8vw,4.75rem)] font-black leading-[0.94] tracking-tight sleeves-hud-text">
          THE <span className="text-cyan-300">5</span> SLEEVES
        </h1>
        <p className="mt-3 max-w-md text-xs leading-relaxed sleeves-hud-soft sm:text-sm">
          Rebind stabilises the world; it does not fix it. Preparing Sector 01 terrain, fighters, and spoken dialogue.
        </p>
        {bootIssues.length > 0 && (
          <ul className="sleeves-hud-panel mt-4 max-w-md rounded-xl p-3 text-[11px] leading-relaxed" aria-label="Device checks">
            <li className="font-bold text-amber-200">
              Device checks: {bootSummary.passed} pass · {bootSummary.warnings.length} warn · {bootSummary.failures.length} fail
            </li>
            {bootIssues.map((c) => (
              <li key={c.id}>{c.status === 'fail' ? '✕' : '⚠'} {c.label}: {c.detail}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="relative w-full max-w-xl">
        <div className="mb-2 flex items-center justify-between gap-4 text-xs">
          <span className="truncate font-medium sleeves-hud-text">{stage}</span>
          <span className="shrink-0 font-bold tabular-nums text-cyan-300">{clamped}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full sleeves-hud-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={clamped}>
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-amber-300 transition-all duration-200 ease-out"
            style={{ width: `${clamped}%` }}
          />
        </div>
      </div>
    </div>
  );
};

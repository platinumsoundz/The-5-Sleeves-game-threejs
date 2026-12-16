import React from 'react';
import type { ElementDomain } from '../types/game';
import {
  P1_FIGHTER_CHOICES, P1_FIGHTER_PROFILES, resolveP1FighterChoice,
  sanitizePlayerSleeveDomain, type P1FighterChoice,
} from '../game/fighterMode';

/**
 * Shared Player-1 fighter pick for Arena Duel, Arena Ladder, Boss Rush
 * and Raid: Ajaye / Korb / Sensei / Custom operative. One persisted pick
 * (sanitised on load and save — Kael/Dark and Cipher are never stored or
 * fieldable) so the fighter chosen in one mode carries into the others.
 */
export const ARENA_P1_STORAGE_KEY = 'five_sleeves_arena_p1_v1';

export function loadArenaP1Choice(): P1FighterChoice {
  try {
    return resolveP1FighterChoice(localStorage.getItem(ARENA_P1_STORAGE_KEY));
  } catch {
    return 'ajaye';
  }
}

export function saveArenaP1Choice(choice: P1FighterChoice): P1FighterChoice {
  const safe = resolveP1FighterChoice(choice);
  try {
    localStorage.setItem(ARENA_P1_STORAGE_KEY, safe);
  } catch {
    // Storage unavailable: the pick still applies for this session.
  }
  return safe;
}

interface P1FighterPickerProps {
  value: P1FighterChoice;
  onChange: (choice: P1FighterChoice) => void;
  customName: string;
  customDomain?: ElementDomain;
}

/** Compact chip radiogroup + the fielded fighter's canon/stat line. */
export const P1FighterPicker: React.FC<P1FighterPickerProps> = ({
  value, onChange, customName, customDomain,
}) => {
  const profile = P1_FIGHTER_PROFILES[value];
  return (
    <div>
      <div
        className="flex flex-wrap items-center gap-2"
        role="radiogroup"
        aria-label="Choose your fighter"
      >
        <span className="text-xs sleeves-hud-muted">Fighter:</span>
        {P1_FIGHTER_CHOICES.map((choice) => {
          const selected = value === choice;
          return (
            <button
              key={choice}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(saveArenaP1Choice(choice))}
              className={`sleeves-chip min-h-11 ${selected ? 'sleeves-chip-active' : ''}`}
            >
              {choice === 'custom'
                ? (customName || 'Custom operative')
                : P1_FIGHTER_PROFILES[choice].name}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed sleeves-hud-muted" role="note">
        {value === 'custom' && customDomain
          ? `Custom operative · ${sanitizePlayerSleeveDomain(customDomain)} Sleeve (Wind/Water/Earth/Fire only)`
          : profile.label}
        {' '}· HP {profile.maxHp} · {profile.specialName} · {profile.superName}.
        {' '}Kael (Dark) and Cipher are never player-selectable.
      </p>
    </div>
  );
};

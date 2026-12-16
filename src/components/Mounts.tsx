import React, { useRef } from 'react';
import { Check, Lock, X } from 'lucide-react';
import {
  MOUNTS,
  effectiveSelectedMount,
  mountUnlockLabel,
  unlockedMountIds,
  type MountMilestones,
  type MountState,
} from '../game/mounts';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface MountsPanelProps {
  state: MountState;
  milestones: MountMilestones;
  /** True in story mode, where summon/dismount is available. */
  inStory: boolean;
  /** Mount currently ridden (from engine stats), if any. */
  mountedId: string | null;
  mountStamina: number;
  mountStaminaMax: number;
  onSelect: (mountId: string) => void;
  onToggleMount: () => void;
  /** Unlock/select outcome from the host (saved vs refused), aria-live. */
  notice?: string;
  onClose: () => void;
}

/**
 * Mounts & summonable vehicles: story-mode traversal earned from
 * achievements, the Arena Ladder, Boss Rush and New Game+ prestige.
 * Speed/handling/stamina are real traversal stats; a mount grants no
 * combat power and auto-dismounts for combat and arena/fighting modes.
 * Every mount reuses an existing in-world rig, tinted — no new models.
 */
export const MountsPanel: React.FC<MountsPanelProps> = ({
  state, milestones, inStory, mountedId, mountStamina, mountStaminaMax,
  onSelect, onToggleMount, notice, onClose,
}) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose, initialFocusRef: closeRef });

  const unlocked = new Set(unlockedMountIds(state, milestones));
  const selected = effectiveSelectedMount(state, milestones);
  const staminaPct = mountStaminaMax > 0
    ? Math.min(100, Math.max(0, (mountStamina / mountStaminaMax) * 100))
    : 0;

  return (
    <div
      className="sleeves-panel-backdrop sleeves-arena-backdrop"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <UnityBackground context="pause" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sleeves-panel sleeves-arena relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mounts-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Mounts • Vehicles • Traversal</div>
            <h2 id="mounts-title" className="sleeves-heading mt-1">
              Mounts &amp; Vehicles ({unlocked.size}/{MOUNTS.length} unlocked)
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              Earned from achievements, the Arena Ladder, Boss Rush and New
              Game+ prestige — nothing to buy, and unlock rewards stay
              display-only records. In Story Mode press <strong>[,]</strong> or
              use the HUD button to summon/dismount your selected mount;
              Shift boosts on mount stamina. Combat, arena and fighting
              modes dismiss it automatically, and it grants no HP, damage
              or armour. Selection saves on this device and travels with
              save export/import. The four domains stay Wind, Water, Earth
              and Fire — Cipher is not a domain, and Dark is a
              Darkness-spirit identity, never a fifth domain.
            </p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close mounts" className="sleeves-chip">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="sleeves-mount-selected" role="status" aria-live="polite">
          {selected ? (
            <>
              <span>
                <strong>{selected.name}</strong>
                {' '}selected{mountedId === selected.id ? ' — currently summoned' : ''}
                {state.summons > 0 ? ` • ${state.summons} summon${state.summons === 1 ? '' : 's'} on this device` : ''}
              </span>
              {mountStaminaMax > 0 && (
                <span className="sleeves-mount-stamina">
                  <span
                    className="sleeves-mount-bar"
                    role="progressbar"
                    aria-label={`${selected.name} stamina`}
                    aria-valuemin={0}
                    aria-valuemax={mountStaminaMax}
                    aria-valuenow={Math.round(mountStamina)}
                  >
                    <span style={{ width: `${staminaPct}%` }} />
                  </span>
                  <span>{Math.round(mountStamina)}/{mountStaminaMax} stamina</span>
                </span>
              )}
              {inStory ? (
                <button type="button" onClick={onToggleMount} className="sleeves-chip" aria-pressed={mountedId !== null}>
                  {mountedId ? `Dismount [,]` : `Summon ${selected.name} [,]`}
                </button>
              ) : (
                <span className="text-[11px] text-cyan-200/90">Enter Story Mode to summon [,]</span>
              )}
            </>
          ) : (
            <span>No mount unlocked yet — reach level 2 (First Steps) for the Sanctuary Stag.</span>
          )}
        </div>

        {notice && (
          <p className="mt-3 text-xs text-emerald-200" role="status" aria-live="polite">{notice}</p>
        )}
        <ul className="sleeves-wardrobe-grid">
          {MOUNTS.map((mount) => {
            const isUnlocked = unlocked.has(mount.id);
            const isSelected = selected?.id === mount.id;
            const isMounted = mountedId === mount.id;
            return (
              <li
                key={mount.id}
                className={`sleeves-wardrobe-item ${isSelected ? 'sleeves-wardrobe-equipped' : ''} ${isUnlocked ? '' : 'sleeves-wardrobe-locked'}`}
              >
                <span
                  className="sleeves-wardrobe-item-swatch"
                  aria-hidden="true"
                  style={{ background: `linear-gradient(135deg, ${mount.tint}, #1e1b4b)` }}
                >
                  {mount.kind === 'vehicle' ? '▣' : '◆'}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm sleeves-hud-text">
                    {mount.name}
                    <span className="ml-2 text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                      {mount.kind}
                    </span>
                    {isMounted && <span className="ml-2 text-[11px] text-emerald-300">Summoned</span>}
                  </strong>
                  <span className="block text-xs leading-relaxed sleeves-hud-soft">{mount.description}</span>
                  <span className="sleeves-mount-stats">
                    <span>Speed {mount.cruiseSpeed.toFixed(1)} → boost {mount.boostSpeed.toFixed(1)} m/s</span>
                    <span>Handling {mount.handling}/10</span>
                    <span>Stamina {mount.stamina} (−{mount.staminaDrainPerSec}/s boost, +{mount.staminaRegenPerSec}/s regen)</span>
                  </span>
                  <span className="sleeves-mount-bars" aria-hidden="true">
                    <span className="sleeves-mount-bar"><span style={{ width: `${(mount.boostSpeed / 17) * 100}%` }} /></span>
                    <span className="sleeves-mount-bar"><span style={{ width: `${mount.handling * 10}%` }} /></span>
                    <span className="sleeves-mount-bar"><span style={{ width: `${(mount.stamina / 150) * 100}%` }} /></span>
                  </span>
                  <span className="mt-1 block text-[11px] text-amber-200/90">
                    {isUnlocked ? mountUnlockLabel(mount.source) : `Locked — ${mountUnlockLabel(mount.source)}`}
                  </span>
                  <span className="block text-[11px] sleeves-hud-muted">{mount.rigLabel}. No new model file.</span>
                </span>
                <button
                  type="button"
                  disabled={!isUnlocked || isSelected}
                  aria-pressed={isSelected}
                  aria-label={isSelected ? `${mount.name} selected` : isUnlocked ? `Select ${mount.name}` : `${mount.name} locked`}
                  onClick={() => onSelect(mount.id)}
                  className="sleeves-chip sleeves-wardrobe-equip"
                >
                  {isSelected
                    ? <><Check className="h-3.5 w-3.5" /> Selected</>
                    : isUnlocked
                      ? 'Select'
                      : <><Lock className="h-3.5 w-3.5" /> Locked</>}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="sleeves-note mt-4">
          On foot you walk at 5.5 m/s and sprint at 8.8 m/s before bonuses.
          Mounted, cruise/boost speeds replace those, handling sets how
          sharply you turn and how quickly speed settles, and boost drains
          mount stamina instead of yours. You cannot jump, glide, climb,
          wall-run or attack while mounted — attacking or taking a hit
          dismounts you first. Reduced motion stills the gait animation
          and summon sparks; travel speed is unchanged.
        </p>
      </div>
    </div>
  );
};

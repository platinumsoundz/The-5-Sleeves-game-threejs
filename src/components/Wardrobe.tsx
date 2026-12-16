import React, { useEffect, useRef, useState } from 'react';
import { Check, Lock, Smile, X } from 'lucide-react';
import {
  COSMETICS,
  COSMETIC_CATEGORIES,
  EMOTES,
  effectiveEquipped,
  unlockSourceLabel,
  unlockedCosmeticIds,
  wardrobeVisual,
  type CosmeticCategory,
  type EmoteDef,
  type WardrobeMilestones,
  type WardrobeState,
} from '../game/wardrobe';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface WardrobePanelProps {
  state: WardrobeState;
  milestones: WardrobeMilestones;
  heroName: string;
  onEquip: (category: CosmeticCategory, cosmeticId: string) => void;
  /** Unlock/equip outcome from the host (saved vs refused), aria-live. */
  notice?: string;
  onClose: () => void;
}

/**
 * Wardrobe: display-only cosmetics (outfit / palette / aura / title /
 * banner) unlocked from achievements, Arena Ladder, Boss Rush, New Game+
 * prestige and seasonal festival badges. Zero gameplay stats — equipping
 * changes colours, trim, an aura ring and the title/banner plaque only.
 */
export const WardrobePanel: React.FC<WardrobePanelProps> = ({
  state, milestones, heroName, onEquip, notice, onClose,
}) => {
  const [category, setCategory] = useState<CosmeticCategory>('outfit');
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose, initialFocusRef: closeRef });

  const unlocked = new Set(unlockedCosmeticIds(state, milestones));
  const equipped = effectiveEquipped(state, milestones);
  const visual = wardrobeVisual(state, milestones);
  const items = COSMETICS.filter((c) => c.category === category);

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
        aria-labelledby="wardrobe-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Wardrobe • Cosmetics</div>
            <h2 id="wardrobe-title" className="sleeves-heading mt-1">
              Wardrobe ({unlocked.size}/{COSMETICS.length} unlocked)
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              Outfits, palettes, auras, titles and banners earned from achievements,
              the Arena Ladder, Boss Rush, New Game+ prestige and seasonal festivals.
              Display-only: zero gameplay stats, nothing to buy, and nothing that
              converts to credits or any paid balance. Your look saves on this
              device and travels with save export/import. The four domains stay
              Wind, Water, Earth and Fire — Cipher is not a domain, and Dark is a
              Darkness-spirit identity, never a fifth domain.
            </p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close wardrobe" className="sleeves-chip">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="sleeves-wardrobe-preview"
          style={{ background: `linear-gradient(120deg, ${visual.bannerFrom}, ${visual.bannerTo})` }}
          aria-label={`Current look: ${heroName}, ${visual.titleText}, ${visual.bannerName} banner`}
        >
          <span className="sleeves-wardrobe-glyph" aria-hidden="true">{visual.bannerGlyph}</span>
          <span>
            <strong className="sleeves-serif block text-lg sleeves-hud-text">{heroName}</strong>
            <span className="block text-xs text-cyan-100">{visual.titleText} • {visual.bannerName}</span>
          </span>
          <span className="sleeves-wardrobe-swatches" aria-hidden="true">
            <span style={{ background: visual.outfitColor ?? '#1e1b4b' }} title="Outfit" />
            <span style={{ background: visual.palettePrimary ? `linear-gradient(135deg, ${visual.palettePrimary} 50%, ${visual.paletteSecondary} 50%)` : 'transparent' }} title="Palette" />
            <span
              className="sleeves-wardrobe-aura-swatch"
              style={{ borderColor: visual.auraColor ?? 'rgba(103,232,249,.35)' }}
              title="Aura"
            />
          </span>
        </div>

        {notice && (
          <p className="mt-3 text-xs text-fuchsia-200" role="status" aria-live="polite">{notice}</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Wardrobe categories">
          {COSMETIC_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
              className={`sleeves-chip ${category === c.id ? 'sleeves-chip-active' : ''}`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <ul className="sleeves-wardrobe-grid">
          {items.map((item) => {
            const isUnlocked = unlocked.has(item.id);
            const isEquipped = equipped[item.category].id === item.id;
            return (
              <li
                key={item.id}
                className={`sleeves-wardrobe-item ${isEquipped ? 'sleeves-wardrobe-equipped' : ''} ${isUnlocked ? '' : 'sleeves-wardrobe-locked'}`}
              >
                <span
                  className="sleeves-wardrobe-item-swatch"
                  aria-hidden="true"
                  style={item.category === 'aura'
                    ? { borderColor: item.auraColor ?? 'rgba(103,232,249,.35)', background: 'transparent' }
                    : { background: `linear-gradient(135deg, ${item.primary}, ${item.secondary})` }}
                >
                  {item.category === 'banner' || item.category === 'title' ? item.glyph : ''}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm sleeves-hud-text">{item.name}</strong>
                  <span className="block text-xs leading-relaxed sleeves-hud-soft">{item.description}</span>
                  <span className="mt-1 block text-[11px] text-amber-200/90">
                    {isUnlocked ? unlockSourceLabel(item.source) : `Locked — ${unlockSourceLabel(item.source)}`}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={!isUnlocked || isEquipped}
                  aria-pressed={isEquipped}
                  aria-label={isEquipped ? `${item.name} equipped` : isUnlocked ? `Equip ${item.name}` : `${item.name} locked`}
                  onClick={() => onEquip(item.category, item.id)}
                  className="sleeves-chip sleeves-wardrobe-equip"
                >
                  {isEquipped
                    ? <><Check className="h-3.5 w-3.5" /> Equipped</>
                    : isUnlocked
                      ? 'Equip'
                      : <><Lock className="h-3.5 w-3.5" /> Locked</>}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="sleeves-note mt-4">
          Outfit and palette recolour your operative in the world, arena and
          Character Studio; the aura ring follows at your feet; title and banner
          show on your plaque. The Sleeve itself always keeps its domain colour.
        </p>
      </div>
    </div>
  );
};

/** Title/banner plaque shown over the menu and Character Studio. */
export const WardrobePlaque: React.FC<{ heroName: string; state: WardrobeState; milestones: WardrobeMilestones }> = ({
  heroName, state, milestones,
}) => {
  const visual = wardrobeVisual(state, milestones);
  return (
    <div
      className="sleeves-wardrobe-plaque"
      style={{ background: `linear-gradient(120deg, ${visual.bannerFrom}, ${visual.bannerTo})` }}
      role="status"
      aria-label={`${heroName}, ${visual.titleText}`}
    >
      <span aria-hidden="true">{visual.bannerGlyph}</span>
      <span>
        <strong>{heroName}</strong>
        <span className="block text-[11px] opacity-90">{visual.titleText}</span>
      </span>
    </div>
  );
};

interface EmoteWheelProps {
  open: boolean;
  onToggle: () => void;
  onEmote: (emoteId: string) => void;
  active: EmoteDef | null;
  cooldownRemainingMs: number;
  reducedMotion: boolean;
  inline?: boolean;
}

/**
 * Emote wheel + bubble. Display-only gestures with a shared cooldown;
 * under reduced motion the bubble is static (and the rig pose is held,
 * not animated — see characterBuilder.applyEmotePoseToRig).
 */
export const EmoteWheel: React.FC<EmoteWheelProps> = ({
  open, onToggle, onEmote, active, cooldownRemainingMs, reducedMotion, inline = false,
}) => {
  const cooling = cooldownRemainingMs > 0;
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onToggle(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onToggle]);
  return (
    <>
      {active && (
        <div
          className={`sleeves-emote-bubble sleeves-glass sleeves-circuit ${reducedMotion ? '' : 'sleeves-emote-bubble-animated'}`}
          role="status"
          aria-live="polite"
          aria-label={`Emote: ${active.name}`}
        >
          <span className="sleeves-emote-glyph" aria-hidden="true">{active.glyph}</span>
          <span>{active.name}</span>
        </div>
      )}
      {open && (
        <div
          id="sleeves-emote-wheel"
          className={`${inline ? 'sleeves-emote-wheel-inline' : 'sleeves-emote-wheel'} sleeves-glass sleeves-circuit`}
          role="group"
          aria-label="Emotes"
        >
          <div className="sleeves-emote-head">
            <span>Emotes</span>
            <span aria-live="polite">
              {cooling ? `Cooldown ${(cooldownRemainingMs / 1000).toFixed(1)}s` : 'Display-only • . to close'}
            </span>
          </div>
          <div className="sleeves-emote-grid">
            {EMOTES.map((emote) => (
              <button
                key={emote.id}
                type="button"
                disabled={cooling}
                onClick={() => onEmote(emote.id)}
                aria-label={`${emote.name} emote — ${emote.description}`}
                title={emote.description}
                className="sleeves-emote-btn"
              >
                <span className="sleeves-emote-glyph" aria-hidden="true">{emote.glyph}</span>
                <span>{emote.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {!inline && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls="sleeves-emote-wheel"
          aria-label={open ? 'Close emote wheel' : 'Open emote wheel (period key)'}
          className="sleeves-chip sleeves-emote-toggle"
        >
          <Smile className="h-4 w-4" /> Emote (.)
        </button>
      )}
    </>
  );
};

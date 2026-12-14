import React, { useMemo, useRef, useState } from 'react';
import { Check, Eraser, Home, Lock, RotateCw, Trash2, X } from 'lucide-react';
import {
  HOME_BASE_AFFINITIES,
  HOME_BASE_CATEGORIES,
  HOME_BASE_COLS,
  HOME_BASE_ITEMS,
  HOME_BASE_ROWS,
  canPlaceHomeBaseItem,
  clearHomeBase,
  homeBaseCells,
  homeBaseFootprint,
  homeBaseItem,
  homeBaseOccupancy,
  homeBaseUnlockLabel,
  placeHomeBaseItem,
  removeHomeBaseItem,
  rotateHomeBaseItem,
  unlockedHomeBaseIds,
  type HomeBaseAffinity,
  type HomeBaseCategory,
  type HomeBaseMilestones,
  type HomeBaseResult,
  type HomeBaseRotation,
  type HomeBaseState,
} from '../game/homeBase';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface HomeBasePanelProps {
  state: HomeBaseState;
  milestones: HomeBaseMilestones;
  /** Persist + apply a change; returns false if storage refused the write. */
  onChange: (next: HomeBaseState) => boolean;
  onClose: () => void;
}

/**
 * Home Base: display-only housing/base-building shell. Arrange unlocked
 * structures, furnishings and decor on a 6×4 plot; pieces unlock from
 * achievements, the Arena Ladder, Boss Rush and New Game+ prestige.
 * Zero gameplay stats, no build cost, no upkeep, nothing to buy, and
 * nothing that converts to credits or any paid balance. Local only —
 * no visiting or sharing. Affinity filters are the four canon domains
 * plus Neutral; Cipher is not a domain, and Dark is a Darkness-spirit
 * identity, never a fifth domain. All motion is static layout, so
 * reduced-motion needs no separate path.
 */
export const HomeBasePanel: React.FC<HomeBasePanelProps> = ({
  state, milestones, onChange, onClose,
}) => {
  const [category, setCategory] = useState<HomeBaseCategory | 'all'>('all');
  const [affinity, setAffinity] = useState<HomeBaseAffinity | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingRotation, setPendingRotation] = useState<HomeBaseRotation>(0);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState('');
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose, initialFocusRef: closeRef });

  const unlocked = useMemo(
    () => new Set(unlockedHomeBaseIds(state, milestones)),
    [state, milestones],
  );
  const occupancy = useMemo(() => homeBaseOccupancy(state), [state]);
  const placementById = useMemo(
    () => new Map(state.placements.map((p) => [p.itemId, p])),
    [state],
  );
  const selected = selectedId ? homeBaseItem(selectedId) : null;
  const selectedPlacement = selectedId ? placementById.get(selectedId) : undefined;
  const visible = HOME_BASE_ITEMS.filter(
    (item) => (category === 'all' || item.category === category)
      && (affinity === 'all' || item.affinity === affinity),
  );

  const apply = (result: HomeBaseResult, success: string): boolean => {
    if (result.error) {
      setNotice(result.error);
      return false;
    }
    const persisted = onChange(result.state);
    setNotice(persisted
      ? success
      : `${success} (Storage unavailable, so this may not persist on this device.)`);
    return true;
  };

  const selectItem = (itemId: string) => {
    const item = homeBaseItem(itemId);
    if (!item) return;
    setSelectedId(item.id);
    setPendingRotation(placementById.get(item.id)?.rotation ?? 0);
    setConfirmClear(false);
    setNotice(placementById.has(item.id)
      ? `${item.name} selected. Choose a clear plot space to move it, or rotate/remove it below.`
      : `${item.name} selected. Choose a clear plot space to place it.`);
  };

  const handleCell = (x: number, y: number) => {
    const occupant = occupancy.get(`${x},${y}`);
    if (!selected) {
      if (occupant) selectItem(occupant.item.id);
      else setNotice('Select an unlocked piece from the catalogue first, then choose a plot space.');
      return;
    }
    if (occupant && occupant.item.id !== selected.id) {
      // Occupied spaces select their piece instead of erroring: moving onto
      // another piece is never valid, and this keeps grid exploration cheap.
      selectItem(occupant.item.id);
      return;
    }
    const wasPlaced = Boolean(selectedPlacement);
    apply(
      placeHomeBaseItem(state, milestones, selected.id, x, y, pendingRotation),
      `${selected.name} ${wasPlaced ? 'moved to' : 'placed at'} column ${x + 1}, row ${y + 1}. Display-only — no stats, no cost.`,
    );
  };

  const handleRotate = () => {
    if (!selected) return;
    if (!selectedPlacement) {
      if (selected.width === selected.height) {
        setNotice(`${selected.name} is square — rotating it changes nothing.`);
        return;
      }
      const next: HomeBaseRotation = pendingRotation === 90 ? 0 : 90;
      setPendingRotation(next);
      const fp = homeBaseFootprint(selected, next);
      setNotice(`${selected.name} will take a ${fp.width}×${fp.height} space. Choose a plot space to place it.`);
      return;
    }
    const result = rotateHomeBaseItem(state, selected.id);
    if (apply(result, `${selected.name} rotated.`)) {
      setPendingRotation(pendingRotation === 90 ? 0 : 90);
    }
  };

  const handleRemove = () => {
    if (!selected) return;
    if (apply(removeHomeBaseItem(state, selected.id), `${selected.name} returned to the catalogue. Its unlock stays banked.`)) {
      setPendingRotation(0);
    }
  };

  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setNotice('Clear the whole plot? Pieces return to the catalogue and every unlock stays banked. Press “Confirm clear” to do it.');
      return;
    }
    const persisted = onChange(clearHomeBase(state));
    setConfirmClear(false);
    setSelectedId(null);
    setNotice(persisted
      ? 'Plot cleared. Every unlock stays banked — place pieces again any time.'
      : 'Plot cleared. (Storage unavailable, so this may not persist on this device.)');
  };

  // Footprint preview under the hovered/focused cell for the selected piece.
  const preview = useMemo(() => {
    if (!selected || !hoverCell) return null;
    const cells = homeBaseCells({
      itemId: selected.id, x: hoverCell.x, y: hoverCell.y, rotation: pendingRotation,
    });
    const check = canPlaceHomeBaseItem(
      state, milestones, selected.id, hoverCell.x, hoverCell.y, pendingRotation,
    );
    return {
      keys: new Set((cells ?? []).map((c) => `${c.x},${c.y}`)),
      ok: check.ok,
    };
  }, [selected, hoverCell, pendingRotation, state, milestones]);

  const affinityLabel = (id: HomeBaseAffinity) =>
    HOME_BASE_AFFINITIES.find((a) => a.id === id)?.label ?? 'Neutral';
  const categoryLabel = (id: HomeBaseCategory) =>
    HOME_BASE_CATEGORIES.find((c) => c.id === id)?.label ?? id;

  return (
    <div
      className="sleeves-panel-backdrop sleeves-arena-backdrop"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <UnityBackground context="pause" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sleeves-panel sleeves-arena sleeves-home-base-panel relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-base-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Home Base • Housing</div>
            <h2 id="home-base-title" className="sleeves-heading mt-1">
              Home Base ({state.placements.length} placed • {unlocked.size}/{HOME_BASE_ITEMS.length} unlocked)
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-300">
              Arrange structures, furnishings and decor on your settlement plot,
              unlocked from achievements, the Arena Ladder, Boss Rush and New
              Game+ prestige. Display-only: zero gameplay stats, no build cost,
              no upkeep, nothing to buy, and nothing that converts to credits
              or any paid balance. Your plot saves on this device and travels
              with save export/import. The four domains stay Wind, Water, Earth
              and Fire — Cipher is not a domain, and Dark is a Darkness-spirit
              identity, never a fifth domain.
            </p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close home base" className="sleeves-chip">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="sleeves-note mt-4">
          How to build: select an unlocked piece in the catalogue, then choose a
          plot space to place it. Choose a placed piece (on the plot or in the
          catalogue) to move, rotate or remove it. One copy of each piece;
          pieces may not overlap or leave the {HOME_BASE_COLS}×{HOME_BASE_ROWS} plot.
        </p>

        <div className="sleeves-home-base-toolbar" role="group" aria-label="Selected piece actions">
          <span aria-live="polite">
            {selected
              ? <><Home aria-hidden="true" className="h-4 w-4" /> {selected.name}
                {' '}({homeBaseFootprint(selected, pendingRotation).width}×{homeBaseFootprint(selected, pendingRotation).height}
                {selectedPlacement ? `, at column ${selectedPlacement.x + 1}, row ${selectedPlacement.y + 1}` : ', not placed'})</>
              : 'No piece selected'}
          </span>
          <button type="button" className="sleeves-chip" disabled={!selected} onClick={handleRotate}>
            <RotateCw aria-hidden="true" className="h-3.5 w-3.5" /> Rotate
          </button>
          <button type="button" className="sleeves-chip" disabled={!selectedPlacement} onClick={handleRemove}>
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" /> Remove
          </button>
          <button
            type="button"
            className={`sleeves-chip ${confirmClear ? 'sleeves-chip-active' : ''}`}
            disabled={state.placements.length === 0}
            onClick={handleClear}
          >
            <Eraser aria-hidden="true" className="h-3.5 w-3.5" /> {confirmClear ? 'Confirm clear' : 'Clear plot'}
          </button>
        </div>

        <div
          className="sleeves-home-base-plot"
          role="group"
          aria-label={`Home base plot, ${HOME_BASE_COLS} columns by ${HOME_BASE_ROWS} rows. ${state.placements.length} pieces placed.`}
          onMouseLeave={() => setHoverCell(null)}
        >
          {Array.from({ length: HOME_BASE_ROWS }, (_, y) => (
            Array.from({ length: HOME_BASE_COLS }, (_, x) => {
              const occupant = occupancy.get(`${x},${y}`);
              const isOrigin = occupant
                && occupant.placement.x === x && occupant.placement.y === y;
              const inPreview = preview?.keys.has(`${x},${y}`) ?? false;
              const label = occupant
                ? `Column ${x + 1}, row ${y + 1}: ${occupant.item.name}${isOrigin ? '' : ' (continued)'}${selectedId === occupant.item.id ? ', selected' : ''}. Activate to select it.`
                : `Column ${x + 1}, row ${y + 1}: empty${selected ? `. Activate to place ${selected.name} here.` : ''}`;
              return (
                <button
                  key={`${x},${y}`}
                  type="button"
                  className={[
                    'sleeves-home-base-cell',
                    occupant ? 'sleeves-home-base-occupied' : '',
                    occupant && selectedId === occupant.item.id ? 'sleeves-home-base-selected' : '',
                    inPreview ? (preview?.ok ? 'sleeves-home-base-preview-ok' : 'sleeves-home-base-preview-bad') : '',
                  ].join(' ')}
                  style={occupant ? {
                    background: `linear-gradient(135deg, ${occupant.item.primary}, ${occupant.item.secondary})`,
                  } : undefined}
                  aria-label={label}
                  aria-pressed={occupant ? selectedId === occupant.item.id : undefined}
                  onMouseEnter={() => setHoverCell({ x, y })}
                  onFocus={() => setHoverCell({ x, y })}
                  onClick={() => handleCell(x, y)}
                >
                  {isOrigin && (
                    <>
                      <span className="sleeves-home-base-glyph" aria-hidden="true">{occupant.item.glyph}</span>
                      <span className="sleeves-home-base-cell-name" aria-hidden="true">{occupant.item.name}</span>
                    </>
                  )}
                </button>
              );
            })
          ))}
        </div>

        {notice && (
          <p className="mt-3 text-xs text-cyan-200" role="status" aria-live="polite">{notice}</p>
        )}

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Home base categories">
          <button
            type="button"
            aria-pressed={category === 'all'}
            onClick={() => setCategory('all')}
            className={`sleeves-chip ${category === 'all' ? 'sleeves-chip-active' : ''}`}
          >
            All pieces
          </button>
          {HOME_BASE_CATEGORIES.map((c) => (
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
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Home base affinity filter">
          <button
            type="button"
            aria-pressed={affinity === 'all'}
            onClick={() => setAffinity('all')}
            className={`sleeves-chip ${affinity === 'all' ? 'sleeves-chip-active' : ''}`}
          >
            All affinities
          </button>
          {HOME_BASE_AFFINITIES.map((a) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={affinity === a.id}
              onClick={() => setAffinity(a.id)}
              className={`sleeves-chip ${affinity === a.id ? 'sleeves-chip-active' : ''}`}
            >
              <span
                aria-hidden="true"
                className="sleeves-home-base-affinity-dot"
                style={{ background: a.color }}
              />
              {a.label}
            </button>
          ))}
        </div>

        <ul className="sleeves-wardrobe-grid">
          {visible.map((item) => {
            const isUnlocked = unlocked.has(item.id);
            const placement = placementById.get(item.id);
            const isSelected = selectedId === item.id;
            return (
              <li
                key={item.id}
                className={`sleeves-wardrobe-item ${isSelected ? 'sleeves-wardrobe-equipped' : ''} ${isUnlocked ? '' : 'sleeves-wardrobe-locked'}`}
              >
                <span
                  className="sleeves-wardrobe-item-swatch"
                  aria-hidden="true"
                  style={{ background: `linear-gradient(135deg, ${item.primary}, ${item.secondary})` }}
                >
                  {item.glyph}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm text-white">{item.name}</strong>
                  <span className="block text-xs leading-relaxed text-zinc-300">{item.description}</span>
                  <span className="mt-1 block text-[11px] text-cyan-200/90">
                    {categoryLabel(item.category)} • {affinityLabel(item.affinity)} • {item.width}×{item.height} space
                    {placement ? ` • Placed at column ${placement.x + 1}, row ${placement.y + 1}` : ''}
                  </span>
                  <span className="mt-1 block text-[11px] text-amber-200/90">
                    {isUnlocked ? homeBaseUnlockLabel(item.source) : `Locked — ${homeBaseUnlockLabel(item.source)}`}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={!isUnlocked}
                  aria-pressed={isSelected}
                  aria-label={!isUnlocked
                    ? `${item.name} locked — ${homeBaseUnlockLabel(item.source)}`
                    : placement
                      ? `Select ${item.name} to move, rotate or remove it`
                      : `Select ${item.name} to place it`}
                  onClick={() => selectItem(item.id)}
                  className="sleeves-chip sleeves-wardrobe-equip"
                >
                  {!isUnlocked
                    ? <><Lock className="h-3.5 w-3.5" /> Locked</>
                    : isSelected
                      ? <><Check className="h-3.5 w-3.5" /> Selected</>
                      : placement ? 'Move' : 'Select'}
                </button>
              </li>
            );
          })}
        </ul>
        {visible.length === 0 && (
          <p className="sleeves-note mt-4">No pieces match those filters yet.</p>
        )}
        <p className="sleeves-note mt-4">
          The plot is a display shell on this device: pieces never grant rest,
          storage, crafting or combat bonuses, and there is no visiting,
          sharing or online housing yet. Unlocks are banked once earned, so a
          story reset or New Game+ loop never re-locks your base.
        </p>
      </div>
    </div>
  );
};

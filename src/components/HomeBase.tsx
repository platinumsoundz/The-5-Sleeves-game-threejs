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
  type HomeBaseCommitStatus,
  type HomeBaseCategory,
  type HomeBaseMilestones,
  type HomeBaseResult,
  type HomeBaseRotation,
  type HomeBaseState,
} from '../game/homeBase';
import {
  BASE_PIECES, BASE_PLOTS, applyBaseIntent, baseGridForTier, baseHomeMarker,
  basePieceById, basePieceCells, baseSummary, planFastTravelHome, sanitizeBase,
  type BaseIntent,
} from '../game/baseBuilding';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface HomeBasePanelProps {
  state: HomeBaseState;
  milestones: HomeBaseMilestones;
  /**
   * Commit a change transactionally (stale-tab guard, Shard charge,
   * verified save, refund on a failed write). `shardDelta` is the
   * judged charge (negative) or refund (positive) for base building;
   * it is only ever applied inside the commit, never before it.
   */
  onChange: (next: HomeBaseState, shardDelta?: number) => HomeBaseCommitStatus;
  onClose: () => void;
  /** Shard balance for base building (never converts to credits). */
  shards?: number;
  /** Morality/region till quoter: display = debit. */
  priceFor?: (base: number, side: 'buy' | 'sell', region: string) => number;
}

/** Plain-language refusal for a commit that did not save. */
export function homeBaseRefusal(status: HomeBaseCommitStatus): string {
  switch (status) {
    case 'stale':
      return 'Your home base changed in another tab or window, so this was not applied and nothing was charged. The latest plot is shown — try again.';
    case 'write-failed':
      return 'Storage unavailable, so this was not saved and nothing was charged or refunded. Free up space or leave private mode, then try again.';
    case 'charge-failed':
      return 'Shard balance could not be updated — nothing was built, changed or charged.';
    default:
      return '';
  }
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
  state, milestones, onChange, onClose, shards = 0, priceFor,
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
    const status = onChange(result.state);
    setNotice(status === 'saved' ? success : homeBaseRefusal(status));
    return status === 'saved';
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
    const status = onChange(clearHomeBase(state));
    setConfirmClear(false);
    if (status === 'saved') setSelectedId(null);
    setNotice(status === 'saved'
      ? 'Plot cleared. Every unlock stays banked — place pieces again any time.'
      : homeBaseRefusal(status));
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
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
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
                  <strong className="block text-sm sleeves-hud-text">{item.name}</strong>
                  <span className="block text-xs leading-relaxed sleeves-hud-soft">{item.description}</span>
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
        <BaseBuildingSection
          state={state}
          onChange={onChange}
          shards={shards}
          priceFor={priceFor}
        />
        <p className="sleeves-note mt-4">
          The display plot above is a shell on this device: pieces never grant rest,
          storage, crafting or combat bonuses, and there is no visiting,
          sharing or online housing yet. Unlocks are banked once earned, so a
          story reset or New Game+ loop never re-locks your base.
        </p>
      </div>
    </div>
  );
};

const BASE_ACTOR = { id: 'local-player', inParty: false } as const;

/**
 * Claim a house + base building (baseBuilding.ts, shared seeded design
 * with the 3D game). Costs Shards — in-game only, never credits. Local/
 * offline enforcement; online building will need server verification.
 * The home is marked ⌂ on the minimap disc; fast travel home is judged
 * by planFastTravelHome (live travel is not approved yet).
 */
const BaseBuildingSection: React.FC<{
  state: HomeBaseState;
  onChange: (next: HomeBaseState, shardDelta?: number) => HomeBaseCommitStatus;
  shards: number;
  priceFor?: (base: number, side: 'buy' | 'sell', region: string) => number;
}> = ({ state, onChange, shards, priceFor }) => {
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [memberId, setMemberId] = useState('');
  const [notice, setNotice] = useState('');
  const base = sanitizeBase(state.base);
  const marker = baseHomeMarker(base);

  const applyIntent = (intent: BaseIntent, success: string) => {
    const result = applyBaseIntent(base, { kind: 'shards', balance: shards },
      BASE_ACTOR, intent, { mode: 'offline', now: Date.now(), priceFor });
    if (!result.ok) { setNotice(result.message); return; }
    const delta = result.refunded - result.charged;
    const next: HomeBaseState = { ...state };
    if (result.state.claim) next.base = result.state;
    else delete next.base;
    // Shards move inside the commit only: a stale tab or a failed
    // write charges/refunds nothing, so a build can never eat Shards
    // for a piece that vanishes on reload (or resurrect a demolished
    // piece whose refund was already banked).
    const status = onChange(next, delta);
    setConfirmAbandon(false);
    setNotice(status === 'saved' ? success : homeBaseRefusal(status));
  };

  const grid = baseGridForTier(base.tier);
  const occupancy = new Map<string, (typeof base.pieces)[number]>();
  for (const placed of base.pieces) {
    for (const cell of basePieceCells(placed) ?? []) {
      const key = `${cell.x},${cell.y}`;
      if (basePieceById(placed.pieceId)?.layer === 'object' || !occupancy.has(key)) {
        occupancy.set(key, placed);
      }
    }
  }

  return (
    <section aria-label="Claim a house and base building" className="mt-6">
      <h3 className="text-base font-bold sleeves-hud-text">⌂ Claim a House · Base Building</h3>
      <p className="sleeves-note mt-1">
        Claim one house plot at a Blueprint A settlement, then build floors,
        walls, furniture and nonlethal defences with Shards (in-game only;
        never converts to credits or any paid balance). Set the lock, visitor
        access and party access, and name co-owners and guests. Dark is a
        region, not a domain; Cipher is never a building piece.
      </p>
      <p className="mt-2 text-sm text-amber-200" role="status">
        {baseSummary(base, BASE_ACTOR)} · {shards} Shards
        {marker ? ` · ⌂ ${marker.label} (${marker.x}, ${marker.z})` : ''}
      </p>
      {!base.claim && (
        <div className="mt-3 flex flex-wrap gap-2">
          {BASE_PLOTS.map((plot) => (
            <button
              key={plot.id}
              type="button"
              disabled={shards < plot.claimCost.shards}
              aria-label={`Claim ${plot.label} for ${plot.claimCost.shards} Shards`}
              onClick={() => applyIntent(
                { type: 'claim', plotId: plot.id },
                `${plot.label} claimed. Build floors first, then walls and furniture.`)}
              className="sleeves-chip"
            >
              Claim {plot.label} · {plot.claimCost.shards} Shards
            </button>
          ))}
        </div>
      )}
      {base.claim && (
        <>
          <div
            role="group"
            aria-label={`House plot grid, ${grid.cols} columns by ${grid.rows} rows. Each cell is a button.`}
            className="mt-3 grid gap-1"
            style={{ gridTemplateColumns: `repeat(${grid.cols}, minmax(44px, 1fr))` }}
          >
            {Array.from({ length: grid.rows }, (_, y) =>
              Array.from({ length: grid.cols }, (_, x) => {
                const placed = occupancy.get(`${x},${y}`);
                const def = placed ? basePieceById(placed.pieceId) : null;
                return (
                  <button
                    key={`${x},${y}`}
                    type="button"
                    aria-label={placed && def
                      ? `Row ${y + 1}, column ${x + 1}: ${def.name} tier ${placed.tier}. Activate to upgrade it.`
                      : `Row ${y + 1}, column ${x + 1}: empty. Activate to build the selected piece here.`}
                    onClick={() => {
                      if (placed && def) {
                        applyIntent({ type: 'upgrade-piece', uid: placed.uid },
                          `${def.name} upgraded to tier ${placed.tier + 1}.`);
                      } else if (selectedPieceId) {
                        applyIntent(
                          { type: 'place', pieceId: selectedPieceId, x, y, rotation: 0 },
                          `${basePieceById(selectedPieceId)?.name ?? 'Piece'} built.`);
                      } else {
                        setNotice('Choose a piece below, then choose a plot cell to build it.');
                      }
                    }}
                    className="min-h-[44px] rounded border border-cyan-300/30 sleeves-hud-inset text-lg text-cyan-100"
                  >
                    {def ? def.glyph : '·'}
                  </button>
                );
              }))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Building pieces">
            {BASE_PIECES.map((piece) => {
              const tierLocked = piece.minTier > base.tier;
              return (
                <button
                  key={piece.id}
                  type="button"
                  disabled={tierLocked || shards < piece.cost.shards}
                  aria-pressed={selectedPieceId === piece.id}
                  aria-label={tierLocked
                    ? `${piece.name} needs plot tier ${piece.minTier}`
                    : `Select ${piece.name} (${piece.category}) for ${piece.cost.shards} Shards. ${piece.desc}`}
                  onClick={() => {
                    setSelectedPieceId(piece.id);
                    setNotice(`${piece.name} selected — choose a plot cell to build it.`);
                  }}
                  className={`sleeves-chip ${selectedPieceId === piece.id ? 'sleeves-chip-active' : ''}`}
                >
                  {piece.glyph} {piece.name} · {piece.cost.shards}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="sleeves-chip"
              aria-label={base.locked
                ? 'Unlock the house door for guests and visitors'
                : 'Lock the house door so only owner and co-owners may enter'}
              onClick={() => applyIntent({ type: 'set-lock', locked: !base.locked },
                base.locked ? 'Door unlocked.' : 'Door locked.')}>
              {base.locked ? 'Unlock door' : 'Lock door'}
            </button>
            <button type="button" className="sleeves-chip"
              aria-label="Cycle visitor access: private, party, public"
              onClick={() => {
                const order = ['private', 'party', 'public'] as const;
                const next = order[(order.indexOf(base.access) + 1) % order.length];
                applyIntent({ type: 'set-access', access: next }, `Visitor access: ${next}.`);
              }}>
              Access: {base.access}
            </button>
            <button type="button" className="sleeves-chip"
              aria-label="Cycle party access: none, guest, co-owner"
              onClick={() => {
                const order = ['none', 'guest', 'co-owner'] as const;
                const next = order[(order.indexOf(base.partyAccess) + 1) % order.length];
                applyIntent({ type: 'set-party-access', partyAccess: next },
                  `Party members join as: ${next}.`);
              }}>
              Party: {base.partyAccess}
            </button>
            <button type="button" className="sleeves-chip" disabled={base.tier >= 3}
              aria-label="Upgrade the plot tier to expand the building grid"
              onClick={() => applyIntent({ type: 'upgrade-plot' },
                `Plot upgraded to tier ${base.tier + 1}.`)}>
              {base.tier >= 3 ? 'Plot tier 3 (max)' : `Upgrade plot to tier ${base.tier + 1}`}
            </button>
            <button type="button" className="sleeves-chip"
              disabled={base.pieces.length === 0}
              aria-label="Demolish the most recently built piece for a half refund"
              onClick={() => {
                const top = base.pieces[base.pieces.length - 1];
                if (top) {
                  applyIntent({ type: 'demolish', uid: top.uid },
                    `${basePieceById(top.pieceId)?.name ?? 'Piece'} demolished; half its cost refunded.`);
                }
              }}>
              Demolish last built
            </button>
            <button type="button" className="sleeves-chip"
              aria-label="Check fast travel to your claimed home"
              onClick={() => {
                const plan = planFastTravelHome(base, BASE_ACTOR, { mode: 'offline' });
                setNotice(plan.ok
                  ? `Home is ${plan.marker?.label} at (${plan.destination?.x}, ${plan.destination?.z}) — marked ⌂ on the minimap. Live fast travel is not approved yet, so walk the road home for now.`
                  : plan.message);
              }}>
              Travel home
            </button>
            <button type="button" className="sleeves-chip"
              aria-label="Abandon the claimed house plot and everything built on it, with no refund"
              onClick={() => {
                if (!confirmAbandon) {
                  setConfirmAbandon(true);
                  setNotice('Abandon this house? Everything built is lost with no refund. Activate Confirm abandon.');
                  return;
                }
                applyIntent({ type: 'abandon' },
                  'House abandoned. The plot is free to claim again.');
              }}>
              {confirmAbandon ? 'Confirm abandon house' : 'Abandon house'}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              placeholder="Player id for co-owner/guest"
              aria-label="Player id to add as co-owner or guest"
              className="min-h-[44px] rounded border sleeves-hud-border sleeves-hud-inset px-3 text-sm sleeves-hud-text"
            />
            <button type="button" className="sleeves-chip"
              aria-label="Add the named player as co-owner (can build and upgrade)"
              onClick={() => applyIntent(
                { type: 'set-member', memberId: memberId.trim(), role: 'co-owner' },
                `${memberId.trim()} is now a co-owner.`)}>
              Add co-owner
            </button>
            <button type="button" className="sleeves-chip"
              aria-label="Add the named player as guest (can enter when unlocked)"
              onClick={() => applyIntent(
                { type: 'set-member', memberId: memberId.trim(), role: 'guest' },
                `${memberId.trim()} is now a guest.`)}>
              Add guest
            </button>
            {Object.entries(base.members).map(([id, role]) => (
              <button key={id} type="button" className="sleeves-chip"
                aria-label={`Remove ${id} from the house permissions`}
                onClick={() => applyIntent({ type: 'remove-member', memberId: id },
                  `${id} removed.`)}>
                Remove {id} ({role})
              </button>
            ))}
          </div>
        </>
      )}
      <p className="sleeves-note mt-3" role="status" aria-live="polite">{notice}</p>
    </section>
  );
};

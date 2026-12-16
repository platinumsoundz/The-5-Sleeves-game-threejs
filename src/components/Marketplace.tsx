import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Eye, EyeOff, Home, Package, Plus, Store, Trash2 } from 'lucide-react';
import type { PlayerStats } from '../types/game';
import {
  LISTING_NOTE_MAX, MARKET_AFFINITIES, MARKET_CATEGORIES, MAX_LISTING_DRAFTS,
  MAX_TRADE_QTY, TRADABLE_ITEMS, addListingDraft, filterInventory,
  inventorySummary, inventoryView, listingReadiness, marketItem,
  removeListingDraft, toggleWatchlist,
  type InventorySort, type MarketAffinity, type MarketCategory,
  type MarketplaceCommitStatus, type MarketplaceResult, type MarketplaceState,
} from '../game/marketplace';
import { UnityBackground } from './UnityBackground';
import { RarityTag, rarityFrameStyle } from './RarityTag';
import { RARITY_LIST, type RarityId } from '../game/rarity';
import { useFocusTrap } from './accessibility';

type MarketTab = 'inventory' | 'board' | 'watchlist';

const TABS: { id: MarketTab; label: string }[] = [
  { id: 'inventory', label: 'Inventory' },
  { id: 'board', label: 'Trading Board' },
  { id: 'watchlist', label: 'Watchlist' },
];

interface MarketplaceProps {
  state: MarketplaceState;
  /** Live stats: owned counts are derived from these, never stored. */
  stats: PlayerStats;
  /** Transactional commit; 'stale'/'write-failed' apply nothing. */
  onChange: (next: MarketplaceState) => MarketplaceCommitStatus;
  onClose: () => void;
}

/**
 * Trading / marketplace shell + expanded inventory, in the Unity
 * presentation style (glass/circuit panel, Noto Serif headings).
 * Display-only and local: drafts are unpublished barter notes on this
 * device — no server, seller, buyer or trade execution exists, nothing
 * is deducted or granted, and there is no price in real money, credits
 * or Shards. Inventory counts derive from live stats at read time.
 * Affinity filters are the four canon domains plus Neutral; Cipher is
 * an ally, not a domain, and Dark is a Darkness-spirit identity.
 * All motion is static text/layout, so reduced-motion needs no path.
 */
export const Marketplace: React.FC<MarketplaceProps> = ({ state, stats, onChange, onClose }) => {
  const [tab, setTab] = useState<MarketTab>('inventory');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<MarketCategory | 'all'>('all');
  const [affinity, setAffinity] = useState<MarketAffinity | 'all'>('all');
  const [rarity, setRarity] = useState<RarityId | 'all'>('all');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [sort, setSort] = useState<InventorySort>('category');
  const [offerId, setOfferId] = useState(TRADABLE_ITEMS[0].id);
  const [wantId, setWantId] = useState(TRADABLE_ITEMS[1].id);
  const [offerQty, setOfferQty] = useState(1);
  const [wantQty, setWantQty] = useState(1);
  const [note, setNote] = useState('');
  const panelRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(panelRef, { onEscape: onClose });

  const view = useMemo(() => inventoryView(stats), [stats]);
  const summary = useMemo(() => inventorySummary(view), [view]);
  const visible = useMemo(
    () => filterInventory(view, { query, category, affinity, rarity, ownedOnly, sort }),
    [view, query, category, affinity, rarity, ownedOnly, sort],
  );
  const watched = state.watchlist
    .map((id) => view.find((entry) => entry.id === id))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

  const apply = (result: MarketplaceResult, success: string): boolean => {
    if (result.error) {
      setNotice(result.error);
      return false;
    }
    const status = onChange(result.state);
    if (status === 'saved') { setNotice(success); return true; }
    setNotice(status === 'stale'
      ? 'Another tab or window changed your drafts/watchlist, so this was not applied and nothing was overwritten. The board has been refreshed — please try again.'
      : 'Storage unavailable, so that change was not saved or applied. Free up space or leave private mode, then try again.');
    return false;
  };

  const affinityLabel = (id: MarketAffinity) =>
    MARKET_AFFINITIES.find((a) => a.id === id)?.label ?? 'Neutral';
  const affinityColor = (id: MarketAffinity) =>
    MARKET_AFFINITIES.find((a) => a.id === id)?.color ?? '#e8c66f';
  const categoryLabel = (id: MarketCategory) =>
    MARKET_CATEGORIES.find((c) => c.id === id)?.label ?? id;

  const itemRow = (entry: (typeof view)[number]) => {
    const isWatched = state.watchlist.includes(entry.id);
    return (
      <li key={entry.id} className={`sleeves-row sleeves-market-row ${entry.owned > 0 ? 'sleeves-row-done' : ''}`} style={rarityFrameStyle(entry.rarity)}>
        <span
          className="sleeves-market-dot"
          style={{ background: affinityColor(entry.affinity) }}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <strong className="text-sm sleeves-hud-text">{entry.name}</strong>
            <RarityTag rarity={entry.rarity} />
            <span className="sleeves-tier">{categoryLabel(entry.category)}</span>
            <span className="text-[11px]" style={{ color: affinityColor(entry.affinity) }}>
              {affinityLabel(entry.affinity)}
            </span>
            {entry.lowStock && <span className="text-[11px] text-amber-300">Low stock</span>}
            {!entry.tradable && <span className="text-[11px] sleeves-hud-muted">Bound</span>}
          </span>
          <span className="mt-0.5 block text-[11px] leading-relaxed sleeves-hud-soft">
            {entry.description} <span className="text-cyan-200">{entry.detail}</span>
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-xs font-bold sleeves-hud-text">{entry.statusLabel}</span>
          <button
            type="button"
            aria-pressed={isWatched}
            onClick={() => apply(
              toggleWatchlist(state, entry.id),
              isWatched ? `Stopped watching ${entry.name}.` : `Watching ${entry.name} (local list only).`,
            )}
            className="sleeves-chip mt-1 inline-flex items-center gap-1"
          >
            {isWatched
              ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
            {isWatched ? 'Unwatch' : 'Watch'}
          </button>
        </span>
      </li>
    );
  };

  const tradableSelect = (
    id: string,
    label: string,
    value: string,
    onSelect: (itemId: string) => void,
  ) => (
    <span className="sleeves-guild-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onSelect(e.target.value)} className="sleeves-select">
        {TRADABLE_ITEMS.map((item) => (
          <option key={item.id} value={item.id}>{item.name}</option>
        ))}
      </select>
    </span>
  );

  const qtyField = (
    id: string,
    label: string,
    value: number,
    onQty: (qty: number) => void,
  ) => (
    <span className="sleeves-guild-field sleeves-guild-field-tag">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        min={1}
        max={MAX_TRADE_QTY}
        step={1}
        value={value}
        onChange={(e) => onQty(Number(e.target.value))}
        className="sleeves-text-input"
      />
    </span>
  );

  return (
    <div className="sleeves-panel-backdrop sleeves-arena-backdrop">
      <UnityBackground context="arena" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sleeves-panel sleeves-arena relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="marketplace-title"
        aria-describedby="marketplace-shell-note"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Trading &amp; Marketplace • Local Shell — Display Only</div>
            <h2 id="marketplace-title" className="sleeves-heading mt-1">
              <Store className="mr-2 inline h-5 w-5 text-amber-300" aria-hidden="true" />
              Marketplace &amp; Inventory
            </h2>
            <p id="marketplace-shell-note" className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              A display-only shell: there is no server, seller, buyer or trade execution yet.
              Drafts are unpublished barter notes on this device — nothing is listed anywhere,
              nobody can accept one, and drafting deducts and grants nothing. There is no price
              in real money, credits or Shards, and no conversion between them; the Supply Shop
              [B] remains the only place Shards are spent. Affinities are Wind, Water, Earth and
              Fire plus Neutral — Cipher is an ally, not a domain, and Dark is a Darkness-spirit
              identity, never a selectable domain.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-autofocus
            className="sleeves-chip inline-flex items-center gap-1.5"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> Close
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Marketplace sections">
          {TABS.map((tabDef, index) => (
            <button
              key={tabDef.id}
              type="button"
              role="tab"
              id={`marketplace-tab-${tabDef.id}`}
              aria-selected={tab === tabDef.id}
              aria-controls={`marketplace-panel-${tabDef.id}`}
              tabIndex={tab === tabDef.id ? 0 : -1}
              onKeyDown={(event) => {
                let next: number | null = null;
                if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
                else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
                else if (event.key === 'Home') next = 0;
                else if (event.key === 'End') next = TABS.length - 1;
                if (next === null) return;
                event.preventDefault();
                setTab(TABS[next].id);
                panelRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
              }}
              onClick={() => setTab(tabDef.id)}
              className={`sleeves-chip ${tab === tabDef.id ? 'sleeves-chip-active' : ''}`}
            >
              {tabDef.label}
              {tabDef.id === 'board' && state.listings.length > 0 ? ` (${state.listings.length})` : ''}
              {tabDef.id === 'watchlist' && state.watchlist.length > 0 ? ` (${state.watchlist.length})` : ''}
            </button>
          ))}
        </div>

        {notice && (
          <p className="mt-3 text-xs text-cyan-200" role="status" aria-live="polite">{notice}</p>
        )}

        {tab === 'inventory' && (
          <div role="tabpanel" id="marketplace-panel-inventory" aria-labelledby="marketplace-tab-inventory">
            <div className="sleeves-market-summary" aria-label="Inventory summary">
              <span><Package className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                {summary.distinctOwned}/{summary.distinctTotal} distinct items owned</span>
              <span>{summary.tradableUnits} tradable units in stock</span>
              <span>{summary.lowStockCount} low-stock lines</span>
              <span>{stats.coins} Shards (Supply Shop only)</span>
            </div>
            <div className="sleeves-guild-fields">
              <span className="sleeves-guild-field">
                <label htmlFor="marketplace-search">Search inventory</label>
                <input
                  id="marketplace-search"
                  type="search"
                  value={query}
                  maxLength={60}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name, effect or description"
                  className="sleeves-text-input"
                />
              </span>
              <span className="sleeves-guild-field sleeves-guild-field-tag">
                <label htmlFor="marketplace-rarity">Rarity</label>
                <select
                  id="marketplace-rarity"
                  value={rarity}
                  onChange={(e) => setRarity(e.target.value as RarityId | 'all')}
                  className="sleeves-select"
                >
                  <option value="all">All rarities</option>
                  {RARITY_LIST.map((tier) => (
                    <option key={tier.id} value={tier.id}>{tier.label}</option>
                  ))}
                </select>
              </span>
              <span className="sleeves-guild-field sleeves-guild-field-tag">
                <label htmlFor="marketplace-sort">Sort</label>
                <select
                  id="marketplace-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as InventorySort)}
                  className="sleeves-select"
                >
                  <option value="category">Category</option>
                  <option value="name">Name</option>
                  <option value="owned-desc">Most owned</option>
                  <option value="rarity-desc">Rarity, highest first</option>
                </select>
              </span>
              <button
                type="button"
                aria-pressed={ownedOnly}
                onClick={() => setOwnedOnly((v) => !v)}
                className={`sleeves-chip ${ownedOnly ? 'sleeves-chip-active' : ''}`}
              >
                Owned only
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
              <button
                type="button"
                aria-pressed={category === 'all'}
                onClick={() => setCategory('all')}
                className={`sleeves-chip ${category === 'all' ? 'sleeves-chip-active' : ''}`}
              >
                All categories
              </button>
              {MARKET_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                  className={`sleeves-chip ${category === c.id ? 'sleeves-chip-active' : ''}`}
                >
                  {c.label} ({summary.byCategory[c.id].owned}/{summary.byCategory[c.id].total})
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Filter by domain affinity">
              <button
                type="button"
                aria-pressed={affinity === 'all'}
                onClick={() => setAffinity('all')}
                className={`sleeves-chip ${affinity === 'all' ? 'sleeves-chip-active' : ''}`}
              >
                All affinities
              </button>
              {MARKET_AFFINITIES.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={affinity === a.id}
                  onClick={() => setAffinity(a.id)}
                  className={`sleeves-chip ${affinity === a.id ? 'sleeves-chip-active' : ''}`}
                >
                  <span className="sleeves-market-dot" style={{ background: a.color }} aria-hidden="true" />
                  {a.label}
                </button>
              ))}
            </div>
            {visible.length === 0 ? (
              <p className="sleeves-note mt-4">No items match those filters. Clear the search or pick another category/affinity.</p>
            ) : (
              <ul className="sleeves-market-list">{visible.map(itemRow)}</ul>
            )}
          </div>
        )}

        {tab === 'board' && (
          <div role="tabpanel" id="marketplace-panel-board" aria-labelledby="marketplace-tab-board">
            <p className="sleeves-note mt-4">
              Your draft board ({state.listings.length}/{MAX_LISTING_DRAFTS}). Drafts stay on this
              device, unpublished — there are no other sellers here and nothing to buy. Only
              consumables and materials can be drafted; upgrades, weapons and modules are bound.
              A draft never reserves stock: “covers offer” is just a label against what you hold now.
            </p>
            <form
              className="sleeves-guild-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (apply(
                  addListingDraft(state, { offerId, offerQty, wantId, wantQty, note }),
                  'Barter draft saved on this device. It is not published and nothing was deducted.',
                )) setNote('');
              }}
            >
              <div className="sleeves-guild-fields">
                {tradableSelect('marketplace-offer', 'You offer', offerId, setOfferId)}
                {qtyField('marketplace-offer-qty', 'Offer qty', offerQty, setOfferQty)}
                <ArrowLeftRight className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                {tradableSelect('marketplace-want', 'You want', wantId, setWantId)}
                {qtyField('marketplace-want-qty', 'Want qty', wantQty, setWantQty)}
              </div>
              <div className="sleeves-guild-fields">
                <span className="sleeves-guild-field">
                  <label htmlFor="marketplace-note">Note (optional, stays on this device)</label>
                  <input
                    id="marketplace-note"
                    type="text"
                    value={note}
                    maxLength={LISTING_NOTE_MAX}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. For the tower run"
                    className="sleeves-text-input"
                  />
                </span>
                <button type="submit" className="sleeves-chip inline-flex items-center gap-1.5">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Save draft
                </button>
              </div>
            </form>
            {state.listings.length === 0 ? (
              <p className="sleeves-note mt-4">
                No drafts yet. Draft a barter above — it will only ever be a note on this device
                until a real marketplace exists.
              </p>
            ) : (
              <ul className="sleeves-market-list">
                {state.listings.map((listing) => {
                  const offer = marketItem(listing.offerId);
                  const want = marketItem(listing.wantId);
                  const readiness = listingReadiness(listing, stats);
                  return (
                    <li key={listing.id} className="sleeves-row sleeves-market-row">
                      <span className="min-w-0 flex-1">
                        <strong className="text-sm sleeves-hud-text">
                          {listing.offerQty} × {offer?.name ?? listing.offerId}
                          {' → '}
                          {listing.wantQty} × {want?.name ?? listing.wantId}
                        </strong>
                        <span className="mt-0.5 block text-[11px] leading-relaxed sleeves-hud-soft">
                          Unpublished draft · {readiness.coversOffer
                            ? `stock covers the offer (you hold ${readiness.offerOwned})`
                            : `stock does not cover the offer yet (you hold ${readiness.offerOwned})`}
                          {listing.note ? ` · “${listing.note}”` : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => apply(
                          removeListingDraft(state, listing.id),
                          'Draft removed. Nothing was traded.',
                        )}
                        className="sleeves-chip inline-flex shrink-0 items-center gap-1"
                        aria-label={`Remove draft offering ${listing.offerQty} ${offer?.name ?? listing.offerId}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {tab === 'watchlist' && (
          <div role="tabpanel" id="marketplace-panel-watchlist" aria-labelledby="marketplace-tab-watchlist">
            <p className="sleeves-note mt-4">
              Items you are keeping an eye on, on this device only. Watching sets no alert, price
              or reservation — it is a local shortlist for crafting and restocking.
            </p>
            {watched.length === 0 ? (
              <p className="sleeves-note mt-4">
                Nothing watched yet. Use “Watch” on any inventory row to pin it here.
              </p>
            ) : (
              <ul className="sleeves-market-list">{watched.map(itemRow)}</ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

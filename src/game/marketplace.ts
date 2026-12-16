// Trading / marketplace — local display shell only, plus an expanded
// read-only inventory catalogue.
//
// There is no server, account, counterparty, listing board or trade
// execution behind this: a "listing" is a barter draft recorded on this
// device (offer item × qty → want item × qty, plus an optional note).
// It is never published, nobody can accept it, and creating/removing one
// deducts nothing and grants nothing. There is deliberately NO price
// field of any kind — no real money, no paid credits, and not even an
// in-game Shard amount — so nothing here can be read as a conversion
// rate between currencies. The existing Supply Shop remains the only
// place Shards are spent, exactly as before.
//
// The inventory expansion is likewise derived, never minted: the
// catalogue aggregates what the game already tracks (shop consumables
// and upgrades, crafting materials, weapons, modules) and owned counts
// are computed from PlayerStats at read time, so a forged marketplace
// slot cannot create items, currency or stats. The slot travels in save
// export/import (see saveTransfer.ts); bundles exported before this
// slot existed simply omit it and still import.
//
// Canon: affinities use only the four elemental domains (Wind, Water,
// Earth, Fire — DOMAIN_LIST in canon.ts) plus 'neutral'. Cipher is a
// distinct ally/identity, not a domain, so Cipher-named gear is
// 'neutral' here; Dark is a Darkness-spirit identity (Dark reserved for Kael only), also
// never a domain or a selectable filter.
import { DOMAIN_LIST, MODULE_LIST, SHOP_ITEMS, WEAPON_LIST } from './canon';
import { MATERIALS } from './crafting';
import { RARITIES, isRarity, type RarityId } from './rarity';
import type { MaterialId, PlayerStats } from '../types/game';

export const MARKETPLACE_STORAGE_KEY = 'sleeves-threejs.marketplace.v1';
export const MAX_LISTING_DRAFTS = 12;
export const MAX_WATCHLIST = 32;
export const MAX_TRADE_QTY = 99;
export const LISTING_NOTE_MAX = 80;

export type MarketCategory = 'consumable' | 'material' | 'upgrade' | 'weapon' | 'module';
/** Four canon domains only, plus neutral. Never 'cipher' or 'dark'. */
export type MarketAffinity = 'wind' | 'water' | 'earth' | 'fire' | 'neutral';

export const MARKET_CATEGORIES: { id: MarketCategory; label: string }[] = [
  { id: 'consumable', label: 'Consumables' },
  { id: 'material', label: 'Materials' },
  { id: 'upgrade', label: 'Upgrades' },
  { id: 'weapon', label: 'Weapons' },
  { id: 'module', label: 'Modules' },
];

/** Filter chips: the four DOMAIN_LIST domains plus neutral — nothing else. */
export const MARKET_AFFINITIES: { id: MarketAffinity; label: string; color: string }[] = [
  ...DOMAIN_LIST.map((d) => ({ id: d.id as MarketAffinity, label: d.name, color: d.color })),
  { id: 'neutral', label: 'Neutral', color: '#e8c66f' },
];

export interface MarketItem {
  /** Namespaced catalogue id, e.g. 'shop:med-pack', 'material:salvage'. */
  id: string;
  name: string;
  description: string;
  category: MarketCategory;
  affinity: MarketAffinity;
  /** Display detail already true in-game (stat effect / module label). */
  detail: string;
  /** Rarity tier carried from the source catalogue (label + colour). */
  rarity: RarityId;
  /** Only stackable consumables/materials may appear in a barter draft;
   *  upgrades, weapons and modules are bound to the operative. */
  tradable: boolean;
}

const AFFINITY_BY_ID: Record<string, MarketAffinity> = {
  'shop:energy-cell': 'water',
  'shop:gale-bracer': 'wind',
  'shop:basalt-plate': 'earth',
  'shop:kinetic-boots': 'wind',
  'shop:antidote-vial': 'water',
  'shop:bio-filter': 'earth',
  'shop:stamina-boost': 'fire',
  'shop:battery-overhaul': 'fire',
  // 'shop:overclock-core' stays neutral: Cipher is an ally/identity,
  // not a fifth domain, so her namesake gear gets no domain affinity.
  'material:fibre': 'earth',
  'material:cell-scrap': 'fire',
  'material:herb': 'water',
  'weapon:pulse-blaster': 'water',
  'weapon:scatter-shotgun': 'earth',
  'weapon:thermal-carbine': 'fire',
  // 'weapon:cipher-rail' stays neutral for the same canon reason.
  'module:kinetic-recoil': 'wind',
  'module:dynamo-battery': 'fire',
  'module:aero-thruster': 'wind',
  'module:cryo-filter': 'water',
  // 'module:tactical-scanner' (Field Pulse Scanner, ordinary kit — not
  // Cipher's Ajaye-granted scanner) stays neutral.
};

function affinityOf(id: string): MarketAffinity {
  return AFFINITY_BY_ID[id] ?? 'neutral';
}

export const MARKET_CATALOGUE: MarketItem[] = [
  ...SHOP_ITEMS.map((item): MarketItem => ({
    id: `shop:${item.id}`,
    name: item.name,
    description: item.description,
    category: item.kind,
    affinity: affinityOf(`shop:${item.id}`),
    detail: item.statEffect,
    rarity: item.rarity,
    tradable: item.kind === 'consumable',
  })),
  ...MATERIALS.map((material): MarketItem => ({
    id: `material:${material.id}`,
    name: material.name,
    description: material.description,
    category: 'material',
    affinity: affinityOf(`material:${material.id}`),
    detail: 'Crafting material',
    rarity: material.rarity,
    tradable: true,
  })),
  ...WEAPON_LIST.map((weapon): MarketItem => ({
    id: `weapon:${weapon.id}`,
    name: weapon.name,
    description: weapon.description,
    category: 'weapon',
    affinity: affinityOf(`weapon:${weapon.id}`),
    detail: weapon.requiredSkill ? 'Skill-unlocked · bound' : 'Standard issue · bound',
    rarity: weapon.rarity,
    tradable: false,
  })),
  ...MODULE_LIST.map((mod): MarketItem => ({
    id: `module:${mod.id}`,
    name: mod.name,
    description: mod.summary,
    category: 'module',
    affinity: affinityOf(`module:${mod.id}`),
    detail: mod.statLabel,
    rarity: mod.rarity,
    tradable: false,
  })),
];

const ITEM_BY_ID = new Map(MARKET_CATALOGUE.map((item) => [item.id, item]));

export function marketItem(id: unknown): MarketItem | null {
  return typeof id === 'string' ? ITEM_BY_ID.get(id) ?? null : null;
}

export const TRADABLE_ITEMS: MarketItem[] = MARKET_CATALOGUE.filter((item) => item.tradable);

const CONSUMABLE_COUNT: Record<string, (stats: PlayerStats) => number> = {
  'med-pack': (s) => s.medPacks,
  'energy-cell': (s) => s.energyCells,
  'antidote-vial': (s) => s.antidotes,
  'trauma-kit': (s) => s.traumaKits,
  'stamina-boost': (s) => s.staminaBoosts,
};

const clampCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

/** Owned count derived from live stats — never read from the slot. */
export function ownedCount(item: MarketItem, stats: PlayerStats): number {
  const [kind, rawId] = [item.id.slice(0, item.id.indexOf(':')), item.id.slice(item.id.indexOf(':') + 1)];
  if (kind === 'shop') {
    const counter = CONSUMABLE_COUNT[rawId];
    if (counter) return clampCount(counter(stats));
    return Array.isArray(stats.ownedUpgrades) && stats.ownedUpgrades.includes(rawId) ? 1 : 0;
  }
  if (kind === 'material') return clampCount(stats.materials?.[rawId as MaterialId]);
  if (kind === 'weapon') {
    return Array.isArray(stats.unlockedWeapons)
      && stats.unlockedWeapons.includes(rawId as PlayerStats['activeWeapon']) ? 1 : 0;
  }
  if (kind === 'module') {
    return Array.isArray(stats.unlockedModules)
      && stats.unlockedModules.includes(rawId as PlayerStats['equippedModules'][number]) ? 1 : 0;
  }
  return 0;
}

export interface InventoryEntry extends MarketItem {
  owned: number;
  /** 'Equipped'/'Active' for bound gear in use, else owned/not-owned. */
  statusLabel: string;
  /** Stackable stock at 0–1: a display hint to craft/restock, nothing more. */
  lowStock: boolean;
}

export function inventoryView(stats: PlayerStats): InventoryEntry[] {
  return MARKET_CATALOGUE.map((item) => {
    const owned = ownedCount(item, stats);
    const rawId = item.id.slice(item.id.indexOf(':') + 1);
    let statusLabel = owned > 0 ? `Owned ×${owned}` : 'Not owned';
    if (item.category === 'weapon' && owned > 0 && stats.activeWeapon === rawId) {
      statusLabel = 'Active weapon';
    } else if (
      item.category === 'module' && owned > 0
      && Array.isArray(stats.equippedModules)
      && stats.equippedModules.includes(rawId as PlayerStats['equippedModules'][number])
    ) {
      statusLabel = 'Equipped';
    } else if (item.category === 'upgrade' && owned > 0) {
      statusLabel = 'Fitted';
    }
    return {
      ...item,
      owned,
      statusLabel,
      lowStock: item.tradable && owned <= 1,
    };
  });
}

export interface InventorySummary {
  distinctOwned: number;
  distinctTotal: number;
  tradableUnits: number;
  lowStockCount: number;
  byCategory: Record<MarketCategory, { owned: number; total: number }>;
}

export function inventorySummary(view: InventoryEntry[]): InventorySummary {
  const byCategory = Object.fromEntries(
    MARKET_CATEGORIES.map((c) => [c.id, { owned: 0, total: 0 }]),
  ) as InventorySummary['byCategory'];
  let distinctOwned = 0;
  let tradableUnits = 0;
  let lowStockCount = 0;
  for (const entry of view) {
    byCategory[entry.category].total += 1;
    if (entry.owned > 0) {
      distinctOwned += 1;
      byCategory[entry.category].owned += 1;
    }
    if (entry.tradable) tradableUnits += entry.owned;
    if (entry.lowStock) lowStockCount += 1;
  }
  return { distinctOwned, distinctTotal: view.length, tradableUnits, lowStockCount, byCategory };
}

export type InventorySort = 'category' | 'name' | 'owned-desc' | 'rarity-desc';

export interface InventoryFilter {
  query?: string;
  category?: MarketCategory | 'all';
  affinity?: MarketAffinity | 'all';
  rarity?: RarityId | 'all';
  ownedOnly?: boolean;
  sort?: InventorySort;
}

export function filterInventory(view: InventoryEntry[], filter: InventoryFilter = {}): InventoryEntry[] {
  const query = (filter.query ?? '').trim().toLowerCase();
  const categoryOrder = new Map(MARKET_CATEGORIES.map((c, i) => [c.id, i]));
  const out = view.filter((entry) => {
    if (filter.category && filter.category !== 'all' && entry.category !== filter.category) return false;
    if (filter.affinity && filter.affinity !== 'all' && entry.affinity !== filter.affinity) return false;
    if (isRarity(filter.rarity) && entry.rarity !== filter.rarity) return false;
    if (filter.ownedOnly && entry.owned <= 0) return false;
    if (query && !`${entry.name} ${entry.description} ${entry.detail} ${entry.rarity} ${RARITIES[entry.rarity].label}`.toLowerCase().includes(query)) {
      return false;
    }
    return true;
  });
  const sort = filter.sort ?? 'category';
  return out.sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name);
    if (sort === 'owned-desc') return b.owned - a.owned || a.name.localeCompare(b.name);
    if (sort === 'rarity-desc') {
      return RARITIES[b.rarity].order - RARITIES[a.rarity].order
        || a.name.localeCompare(b.name);
    }
    return (categoryOrder.get(a.category) ?? 0) - (categoryOrder.get(b.category) ?? 0)
      || a.name.localeCompare(b.name);
  });
}

// ---------------------------------------------------------------------------
// Local shell state: watchlist + barter listing drafts. No price/currency
// field exists in this shape, and sanitising strips any forged one.
// ---------------------------------------------------------------------------

export interface ListingDraft {
  id: string;
  offerId: string;
  offerQty: number;
  wantId: string;
  wantQty: number;
  note: string;
  createdAt: string;
  // Deliberately no price, currency, status, seller or counterparty field:
  // a draft is unpublished by construction, and forged fields are stripped.
}

export interface MarketplaceState {
  version: 1;
  scope: 'local-device';
  watchlist: string[];
  listings: ListingDraft[];
}

export const EMPTY_MARKETPLACE: MarketplaceState = {
  version: 1,
  scope: 'local-device',
  watchlist: [],
  listings: [],
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Strip control/format characters and markup, collapse whitespace. */
export function cleanListingNote(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return [...raw]
    .filter((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code > 0x1f && !(code >= 0x7f && code <= 0x9f)
        && !(code >= 0x200b && code <= 0x200f)
        && !(code >= 0x202a && code <= 0x202e)
        && !(code >= 0x2060 && code <= 0x2064)
        && code !== 0xfeff && ch !== '<' && ch !== '>';
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LISTING_NOTE_MAX)
    .trim();
}

function cleanQty(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  const qty = Math.floor(raw);
  return qty >= 1 && qty <= MAX_TRADE_QTY ? qty : null;
}

function cleanIsoDate(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) || parsed.getTime() === 0
    ? ''
    : parsed.toISOString();
}

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

function sanitizeListing(raw: unknown, index: number, seen: Set<string>): ListingDraft | null {
  if (!isRecord(raw)) return null;
  const offer = marketItem(raw.offerId);
  const want = marketItem(raw.wantId);
  const offerQty = cleanQty(raw.offerQty);
  const wantQty = cleanQty(raw.wantQty);
  if (!offer?.tradable || !want?.tradable || offer.id === want.id) return null;
  if (offerQty === null || wantQty === null) return null;
  let id = typeof raw.id === 'string' && SAFE_ID.test(raw.id) ? raw.id : `draft-restored-${index + 1}`;
  while (seen.has(id)) id = `${id}-x`;
  seen.add(id);
  return {
    id,
    offerId: offer.id,
    offerQty,
    wantId: want.id,
    wantQty,
    note: cleanListingNote(raw.note),
    createdAt: cleanIsoDate(raw.createdAt),
  };
}

export function sanitizeMarketplace(raw: unknown): MarketplaceState {
  const r = isRecord(raw) ? raw : {};
  const watchlist: string[] = [];
  if (Array.isArray(r.watchlist)) {
    for (const entry of r.watchlist) {
      if (watchlist.length >= MAX_WATCHLIST) break;
      const item = marketItem(entry);
      if (item && !watchlist.includes(item.id)) watchlist.push(item.id);
    }
  }
  const listings: ListingDraft[] = [];
  const seen = new Set<string>();
  if (Array.isArray(r.listings)) {
    for (const entry of r.listings) {
      if (listings.length >= MAX_LISTING_DRAFTS) break;
      const listing = sanitizeListing(entry, listings.length, seen);
      if (listing) listings.push(listing);
    }
  }
  return { version: 1, scope: 'local-device', watchlist, listings };
}

/** Shape check for the save-bundle allowlist; deep sanitising happens here.
 *  Rejects absurd forged payloads (oversized lists/notes) outright. */
export function isMarketplaceSave(value: unknown): boolean {
  if (!isRecord(value) || !Array.isArray(value.watchlist) || !Array.isArray(value.listings)) {
    return false;
  }
  if (value.watchlist.length > MAX_WATCHLIST || value.listings.length > MAX_LISTING_DRAFTS) {
    return false;
  }
  if (!value.watchlist.every((id) => typeof id === 'string' && id.length <= 64)) return false;
  return value.listings.every((l) => isRecord(l)
    && typeof l.offerId === 'string' && l.offerId.length <= 64
    && typeof l.wantId === 'string' && l.wantId.length <= 64
    && (l.note === undefined || (typeof l.note === 'string' && l.note.length <= LISTING_NOTE_MAX * 2)));
}

export interface MarketplaceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadMarketplace(
  storage: Pick<Storage, 'getItem'> = localStorage,
): MarketplaceState {
  try {
    return sanitizeMarketplace(JSON.parse(storage.getItem(MARKETPLACE_STORAGE_KEY) ?? 'null'));
  } catch {
    return { ...EMPTY_MARKETPLACE, watchlist: [], listings: [] };
  }
}

/** False on quota/private mode or a silent no-op write (read-back). */
export function saveMarketplace(
  state: MarketplaceState,
  storage: MarketplaceStorage = localStorage,
): boolean {
  try {
    const text = JSON.stringify(sanitizeMarketplace(state));
    storage.setItem(MARKETPLACE_STORAGE_KEY, text);
    return storage.getItem(MARKETPLACE_STORAGE_KEY) === text;
  } catch {
    return false;
  }
}

export function marketplaceStatesEqual(a: MarketplaceState, b: MarketplaceState): boolean {
  return JSON.stringify(sanitizeMarketplace(a)) === JSON.stringify(sanitizeMarketplace(b));
}

export type MarketplaceCommitStatus = 'saved' | 'stale' | 'write-failed';

/** One draft/watchlist change as a transaction: a stale tab refuses and
 *  hands back the stored board instead of erasing another tab's drafts;
 *  a failed write hands back `base`, so nothing is shown as saved when
 *  a reload would lose it. `state` is what the host adopts either way. */
export function commitMarketplaceChange({ base, next, storage = localStorage }: {
  base: MarketplaceState;
  next: MarketplaceState;
  storage?: MarketplaceStorage;
}): { status: MarketplaceCommitStatus; state: MarketplaceState } {
  const stored = loadMarketplace(storage);
  if (!marketplaceStatesEqual(stored, base)) return { status: 'stale', state: stored };
  if (!saveMarketplace(next, storage)) {
    return { status: 'write-failed', state: sanitizeMarketplace(base) };
  }
  return { status: 'saved', state: sanitizeMarketplace(next) };
}

export interface MarketplaceResult {
  state: MarketplaceState;
  /** Human-readable refusal, or null when the change was applied. */
  error: string | null;
}

export function toggleWatchlist(state: MarketplaceState, itemId: string): MarketplaceResult {
  const clean = sanitizeMarketplace(state);
  const item = marketItem(itemId);
  if (!item) return { state: clean, error: 'That item is not in the catalogue.' };
  if (clean.watchlist.includes(item.id)) {
    return { state: { ...clean, watchlist: clean.watchlist.filter((id) => id !== item.id) }, error: null };
  }
  if (clean.watchlist.length >= MAX_WATCHLIST) {
    return { state: clean, error: `Watchlist is full (${MAX_WATCHLIST} items).` };
  }
  return { state: { ...clean, watchlist: [...clean.watchlist, item.id] }, error: null };
}

export interface ListingInput {
  offerId: string;
  offerQty: number;
  wantId: string;
  wantQty: number;
  note?: string;
}

/** Record a barter draft on this device. Display-only: nothing is
 *  published, deducted, granted or priced, and no one can accept it. */
export function addListingDraft(
  state: MarketplaceState,
  input: ListingInput,
  now: Date = new Date(),
): MarketplaceResult {
  const clean = sanitizeMarketplace(state);
  const offer = marketItem(input.offerId);
  const want = marketItem(input.wantId);
  if (!offer?.tradable || !want?.tradable) {
    return { state: clean, error: 'Only consumables and materials can go in a barter draft — upgrades, weapons and modules are bound.' };
  }
  if (offer.id === want.id) {
    return { state: clean, error: 'Offer and want must be different items.' };
  }
  const offerQty = cleanQty(input.offerQty);
  const wantQty = cleanQty(input.wantQty);
  if (offerQty === null || wantQty === null) {
    return { state: clean, error: `Quantities must be whole numbers from 1 to ${MAX_TRADE_QTY}.` };
  }
  if (clean.listings.length >= MAX_LISTING_DRAFTS) {
    return { state: clean, error: `Draft board is full (${MAX_LISTING_DRAFTS} drafts) — remove one first.` };
  }
  const duplicate = clean.listings.some((l) => l.offerId === offer.id && l.offerQty === offerQty
    && l.wantId === want.id && l.wantQty === wantQty);
  if (duplicate) return { state: clean, error: 'That exact draft is already on your board.' };
  const baseId = `draft-${now.getTime().toString(36)}`;
  let id = baseId;
  let suffix = 2;
  while (clean.listings.some((l) => l.id === id)) {
    id = `${baseId}-${suffix}`;
    suffix += 1;
  }
  return {
    error: null,
    state: {
      ...clean,
      listings: [...clean.listings, {
        id,
        offerId: offer.id,
        offerQty,
        wantId: want.id,
        wantQty,
        note: cleanListingNote(input.note),
        createdAt: now.toISOString(),
      }],
    },
  };
}

export function removeListingDraft(state: MarketplaceState, listingId: string): MarketplaceResult {
  const clean = sanitizeMarketplace(state);
  if (!clean.listings.some((l) => l.id === listingId)) {
    return { state: clean, error: 'That draft is no longer on your board.' };
  }
  return { state: { ...clean, listings: clean.listings.filter((l) => l.id !== listingId) }, error: null };
}

/** Display-only readiness: does current stock cover the draft's offer?
 *  Purely a label — a draft never reserves or deducts stock. */
export function listingReadiness(
  listing: ListingDraft,
  stats: PlayerStats,
): { offerOwned: number; coversOffer: boolean } {
  const offer = marketItem(listing.offerId);
  const offerOwned = offer ? ownedCount(offer, stats) : 0;
  return { offerOwned, coversOffer: offerOwned >= listing.offerQty };
}

export function marketplaceSummary(state: MarketplaceState, stats: PlayerStats): string {
  const clean = sanitizeMarketplace(state);
  const summary = inventorySummary(inventoryView(stats));
  const drafts = clean.listings.length;
  const watching = clean.watchlist.length;
  if (drafts === 0 && watching === 0) {
    return `${summary.distinctOwned}/${summary.distinctTotal} items owned — draft a barter, watch an item.`;
  }
  return `${summary.distinctOwned}/${summary.distinctTotal} owned · ${drafts} draft${drafts === 1 ? '' : 's'} · watching ${watching}.`;
}

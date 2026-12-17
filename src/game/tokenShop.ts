// Token shop screen model — The 5 Sleeves (Three.js) (overnight slice C,
// 2026-12-17, local only). Pure view-model over the canonical token
// catalogue (own 5 + shared 12): the shop screen renders these rows and
// nothing else decides ownership.
// Hard rules carried through from tokenCatalogue:
//  * canPurchase is NEVER true here: checkout/redemption are flag-off,
//    endpoint null, no fetch/endpoint call is made by this module or the
//    screen, and the purchase button renders honestly disabled.
//  * Owned = resolveTokenEntitlement() allowed (free route, earned
//    achievement descriptor, or a verified server entitlement supplied
//    by a future approved endpoint). Local claims are ignored, so a
//    forged save selection shows as selected-but-locked, never equipped.
//  * Equip/unequip only toggles the sanitized equippedCosmeticIds in the
//    existing save shape; credits never convert to/from tokens and no
//    balance of any kind is read or written. Cosmetic/QoL only.
import {
  TOKEN_CATALOGUE, TOKEN_CATALOGUE_FLAG, TOKEN_CATALOGUE_PROJECT_ID,
  TOKEN_CATALOGUE_STORAGE_KEY, equipTokenCosmetic, resolveTokenEntitlement,
  sanitizeTokenCatalogueSave, tokenCatalogueItem,
} from './tokenCatalogue';

export interface TokenShopTab { id: string; label: string }
export interface TokenShopRow {
  id: string; name: string; kind: string; kindLabel: string;
  scope: string; scopeLabel: string; priceTokens: number;
  routes: readonly string[]; routeLabels: readonly string[];
  access: string; owned: boolean; equipped: boolean;
  selectedButLocked: boolean; entitlementReason: string;
  canPurchase: false; purchaseLabel: string; equipLabel: string;
  canToggleEquip: boolean; statusLabel: string;
}
export interface TokenShopSave {
  version: number; projectId: string; equippedCosmeticIds: string[];
}
export interface TokenShopContext {
  tokenSave?: unknown;
  earnedAchievementIds?: readonly string[];
  serverEntitlements?: unknown;
}
interface CatalogueItem {
  id: string; name: string; kind: string; tokenPrice: number;
  routes: readonly string[]; scope: string; access: string;
}
const CATALOGUE = TOKEN_CATALOGUE as readonly CatalogueItem[];
const sanitize = sanitizeTokenCatalogueSave as (raw: unknown) => TokenShopSave;
const resolveEntitlement = resolveTokenEntitlement as
  (itemId: string, ctx: TokenShopContext) => { allowed: boolean; reason: string };

export const TOKEN_SHOP_TABS: readonly TokenShopTab[] = Object.freeze([
  { id: 'own', label: 'This game (Three.js)' },
  { id: 'shared', label: 'Shared' },
  { id: 'all', label: 'All' },
]);
export const TOKEN_SHOP_ROUTE_FILTERS: readonly TokenShopTab[] = Object.freeze([
  { id: 'all', label: 'All routes' },
  { id: 'free', label: 'Free' },
  { id: 'achievement', label: 'Achievement' },
  { id: 'vip', label: 'VIP' },
  { id: 'tokens', label: 'Paid (tokens)' },
]);
const ROUTE_LABELS: Record<string, string> = Object.freeze({
  free: 'Free', achievement: 'Achievement', vip: 'VIP', tokens: 'Paid · tokens',
});
export const tokenShopRouteLabel = (route: string): string =>
  ROUTE_LABELS[route] || String(route || '');
export const tokenShopKindLabel = (kind: string): string =>
  String(kind || 'cosmetic').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const validTab = (tab: string): string =>
  (TOKEN_SHOP_TABS.some((t) => t.id === tab) ? tab : 'own');
const validRoute = (route: string): string =>
  (TOKEN_SHOP_ROUTE_FILTERS.some((r) => r.id === route) ? route : 'all');

/** Rows for one tab/route filter. serverEntitlements is only ever a
 * verified object from a future approved endpoint; callers pass null. */
export function tokenShopRows({ tab = 'own', route = 'all', tokenSave = null,
  earnedAchievementIds = [], serverEntitlements = null }:
  TokenShopContext & { tab?: string; route?: string } = {}): TokenShopRow[] {
  const activeTab = validTab(tab);
  const activeRoute = validRoute(route);
  const equippedIds = sanitize(tokenSave).equippedCosmeticIds;
  return CATALOGUE
    .filter((item) => activeTab === 'all'
      || (activeTab === 'own' ? item.scope === 'project' : item.scope === 'shared'))
    .filter((item) => activeRoute === 'all' || item.routes.includes(activeRoute))
    .map((item) => {
      const entitlement = resolveEntitlement(item.id,
        { earnedAchievementIds, serverEntitlements });
      const owned = entitlement.allowed === true;
      const selected = equippedIds.includes(item.id);
      const equipped = owned && selected;
      return Object.freeze({
        id: item.id,
        name: item.name,
        kind: item.kind,
        kindLabel: tokenShopKindLabel(item.kind),
        scope: item.scope,
        scopeLabel: item.scope === 'project' ? 'This game (Three.js)' : 'Shared',
        priceTokens: item.tokenPrice,
        routes: item.routes,
        routeLabels: Object.freeze(item.routes.map(tokenShopRouteLabel)),
        access: item.access,
        owned,
        equipped,
        selectedButLocked: selected && !owned,
        entitlementReason: entitlement.reason,
        // Checkout is flag-off fail-closed: never purchasable from here.
        canPurchase: false as const,
        purchaseLabel: 'Checkout not open yet',
        equipLabel: equipped ? 'Unequip' : owned ? 'Equip' : selected ? 'Clear selection' : 'Locked',
        canToggleEquip: owned || selected,
        statusLabel: equipped ? 'Equipped'
          : owned ? 'Owned'
            : selected ? 'Selected — locked until entitled' : 'Locked',
      });
    });
}

export function tokenShopSummary(rows: TokenShopRow[] = tokenShopRows()) {
  return Object.freeze({
    total: rows.length,
    own: rows.filter((r) => r.scope === 'project').length,
    shared: rows.filter((r) => r.scope === 'shared').length,
    owned: rows.filter((r) => r.owned).length,
    equipped: rows.filter((r) => r.equipped).length,
    purchasableNow: 0,
    checkoutOpen: (TOKEN_CATALOGUE_FLAG as { purchaseAllowed: boolean }).purchaseAllowed === true,
    projectId: TOKEN_CATALOGUE_PROJECT_ID as string,
  });
}

/** Equip an owned cosmetic / unequip (or clear a locked selection).
 * A forged equip of a locked item is blocked and changes nothing. */
export function toggleTokenShopEquip(tokenSave: unknown, itemId: string,
  ctx: TokenShopContext = {}) {
  const save = sanitize(tokenSave);
  const item = tokenCatalogueItem(itemId) as CatalogueItem | null;
  if (!item) return { ok: false, action: 'none', reason: 'unknown-item', save,
    message: 'That catalogue item does not exist.' };
  if (save.equippedCosmeticIds.includes(itemId)) {
    save.equippedCosmeticIds = save.equippedCosmeticIds.filter((id) => id !== itemId);
    return { ok: true, action: 'unequip', reason: 'unequipped', save,
      message: `${item.name} unequipped.` };
  }
  const result = equipTokenCosmetic(save, itemId, ctx) as
    { ok: boolean; reason: string; save: TokenShopSave };
  if (!result.ok) return { ok: false, action: 'none', reason: result.reason, save,
    message: `${item.name} is locked — checkout is not open yet and no entitlement is on file.` };
  return { ok: true, action: 'equip', reason: result.reason, save: result.save,
    message: `${item.name} equipped.` };
}

/** Equipped selection in the catalogue's own storage slot (the same
 * local-slot pattern the marketplace shell uses). Injected storage keeps
 * this testable; failures degrade to an empty sanitized save. */
export function loadTokenShopSave(
  storage: Pick<Storage, 'getItem'> | null | undefined): TokenShopSave {
  try {
    const raw = storage?.getItem?.(TOKEN_CATALOGUE_STORAGE_KEY as string);
    return sanitize(raw ? JSON.parse(raw) : null);
  } catch { return sanitize(null); }
}
export function saveTokenShopSave(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  tokenSave: unknown): TokenShopSave {
  const save = sanitize(tokenSave);
  try { storage?.setItem?.(TOKEN_CATALOGUE_STORAGE_KEY as string, JSON.stringify(save)); }
  catch { /* storage unavailable: selection simply does not persist */ }
  return save;
}

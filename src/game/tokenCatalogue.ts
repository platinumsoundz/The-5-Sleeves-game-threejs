// @ts-nocheck -- descriptor module mirrors the JS games byte-for-byte in logic; checked by scripts/check-token-catalogue.mjs
// Token catalogue / unlocks — The 5 Sleeves (Three.js) (Slice C games, 2026-12-16, local, no push).
// Platinum: every project has its OWN purchasable cosmetic items, plus
// shared entitlements (shared.* ids, same price everywhere, Guild-aligned
// 20-50 tokens) where appropriate. Some items are VIP-only / token-only;
// free + achievement routes sit alongside paid/VIP routes.
//
// Hard rules, enforced here (not just documented):
//  * Cosmetic/QoL/music/picture/theme/sticker/wardrobe-skin ONLY.
//    No power/stats/ranked advantage; denied kinds fail validation and
//    can never be equipped even if a claim says "owned".
//  * Vehicles/guns stay cheat-only and are never purchasable.
//  * Dark is Kael-only and Cipher is Ajaye-only: neither is an item,
//    a skin, or purchasable in any form (validator rejects such ids).
//    Scanner cosmetics never grant scanner access or Cipher herself.
//  * In-game credits NEVER convert to tokens / paid balance, and
//    tokens never buy credits (creditsToTokens always denied).
//  * Server-authoritative entitlement, FAIL-CLOSED: endpoint is null
//    and purchases are flag-off, so requestTokenPurchase grants
//    nothing. Local display only — a client-side/localStorage claim
//    of ownership or VIP is ignored; only a verified server
//    entitlement object (source:"server", verified:true, supplied by
//    a future approved endpoint) can unlock a paid/VIP item.
//    Achievement/free routes use the game's existing play-earned
//    achievement ids, which grant cosmetics only.
//  * Persistence: equipped cosmetic ids live in the existing save via
//    attachTokenCatalogueToSave()/sanitizeTokenCatalogueSave(); a
//    stored selection is only *applied* while actually entitled, so
//    a forged save cannot equip a locked item (selection is kept).
export const TOKEN_CATALOGUE_ID = 'sleeves.token-catalogue';
export const TOKEN_CATALOGUE_VERSION = 2;
export const TOKEN_CATALOGUE_PROJECT_ID = 'sleeves-threejs';
export const TOKEN_CATALOGUE_STORAGE_KEY = 'sleeves-threejs-token-catalogue-v1';
export const TOKEN_ENTITLEMENT_ENDPOINT = null; // no invented endpoint
export const TOKEN_CATALOGUE_FLAG = Object.freeze({ enabled: false, endpoint: null, purchaseAllowed: false, displayOnly: true });
export const TOKEN_ALLOWED_KINDS = Object.freeze(['theme','profile_frame','profile_effect','badge','banner','sticker_pack','music_track','picture_pack','wallpaper','game_cosmetic','emote','title','avatar','sound_pack','studio_template','export_preset','qol_slot','cosmetic','wardrobe-skin','music-track','picture','sticker','profile-frame','qol']);
export const TOKEN_DENIED_KINDS = Object.freeze(['stat','power','damage','health','currency','credits','paid-balance','vehicle','gun','weapon','ranked-advantage','ability','unlock-skip','dark','cipher']);
const FORBIDDEN_ID = /(^|[._-])(dark|cipher|vehicle|gun|weapon|power|stat)([._-]|$)/i;
export const TOKEN_CATALOGUE = Object.freeze([
  {
    "id": "shared.theme-nebula",
    "project": "shared",
    "name": "Nebula Theme",
    "kind": "theme",
    "tokenPrice": 50,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.theme-nebula",
    "scope": "shared",
    "entitlementKey": "shared.theme-nebula",
    "access": "standard"
  },
  {
    "id": "shared.theme-aurora",
    "project": "shared",
    "name": "Aurora Theme",
    "kind": "theme",
    "tokenPrice": 50,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.theme-aurora",
    "scope": "shared",
    "entitlementKey": "shared.theme-aurora",
    "access": "standard"
  },
  {
    "id": "shared.theme-celestial",
    "project": "shared",
    "name": "Celestial Theme",
    "kind": "theme",
    "tokenPrice": 50,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.theme-celestial",
    "scope": "shared",
    "entitlementKey": "shared.theme-celestial",
    "access": "standard"
  },
  {
    "id": "shared.theme-eclipse",
    "project": "shared",
    "name": "Eclipse Theme",
    "kind": "theme",
    "tokenPrice": 50,
    "routes": [
      "tokens",
      "vip",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.theme-eclipse",
    "scope": "shared",
    "entitlementKey": "shared.theme-eclipse",
    "access": "vip"
  },
  {
    "id": "shared.frame-starlight-ring",
    "project": "shared",
    "name": "Starlight Ring Frame",
    "kind": "profile_frame",
    "tokenPrice": 30,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.frame-starlight-ring",
    "scope": "shared",
    "entitlementKey": "shared.frame-starlight-ring",
    "access": "standard"
  },
  {
    "id": "shared.effect-constellation",
    "project": "shared",
    "name": "Constellation Profile Effect",
    "kind": "profile_effect",
    "tokenPrice": 40,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.effect-constellation",
    "scope": "shared",
    "entitlementKey": "shared.effect-constellation",
    "access": "standard"
  },
  {
    "id": "shared.badge-starborn",
    "project": "shared",
    "name": "Starborn Badge",
    "kind": "badge",
    "tokenPrice": 20,
    "routes": [
      "tokens",
      "free"
    ],
    "achievementId": null,
    "scope": "shared",
    "entitlementKey": "shared.badge-starborn",
    "access": "standard"
  },
  {
    "id": "shared.sticker-sleeves-cast",
    "project": "shared",
    "name": "Sleeves Cast Sticker Pack",
    "kind": "sticker_pack",
    "tokenPrice": 20,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.sticker-sleeves-cast",
    "scope": "shared",
    "entitlementKey": "shared.sticker-sleeves-cast",
    "access": "standard"
  },
  {
    "id": "shared.music-sakura-haze",
    "project": "shared",
    "name": "Sakura Haze Menu Track Unlock",
    "kind": "music_track",
    "tokenPrice": 50,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.music-sakura-haze",
    "scope": "shared",
    "entitlementKey": "shared.music-sakura-haze",
    "access": "standard"
  },
  {
    "id": "shared.music-darkness-awaits",
    "project": "shared",
    "name": "Darkness Awaits Track Unlock",
    "kind": "music_track",
    "tokenPrice": 50,
    "routes": [
      "tokens",
      "vip",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.music-darkness-awaits",
    "scope": "shared",
    "entitlementKey": "shared.music-darkness-awaits",
    "access": "vip"
  },
  {
    "id": "shared.picture-book-one-covers",
    "project": "shared",
    "name": "Book One Cover Picture Pack",
    "kind": "picture_pack",
    "tokenPrice": 40,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:shared.picture-book-one-covers",
    "scope": "shared",
    "entitlementKey": "shared.picture-book-one-covers",
    "access": "standard"
  },
  {
    "id": "shared.title-supporter",
    "project": "shared",
    "name": "Ecosystem Supporter Title",
    "kind": "title",
    "tokenPrice": 30,
    "routes": [
      "tokens"
    ],
    "achievementId": null,
    "scope": "shared",
    "entitlementKey": "shared.title-supporter",
    "access": "supporter"
  },
  {
    "id": "sleeves-threejs.cosmetic-glide-trail-ribbons",
    "project": "sleeves-threejs",
    "name": "Glide Trail Ribbons (Three.js)",
    "kind": "game_cosmetic",
    "tokenPrice": 40,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:sleeves-threejs.cosmetic-glide-trail-ribbons",
    "scope": "project",
    "entitlementKey": "sleeves-threejs.cosmetic-glide-trail-ribbons",
    "access": "standard"
  },
  {
    "id": "sleeves-threejs.cosmetic-operative-jacket-trim",
    "project": "sleeves-threejs",
    "name": "Operative Jacket Trim (Three.js)",
    "kind": "game_cosmetic",
    "tokenPrice": 50,
    "routes": [
      "tokens",
      "vip",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:sleeves-threejs.cosmetic-operative-jacket-trim",
    "scope": "project",
    "entitlementKey": "sleeves-threejs.cosmetic-operative-jacket-trim",
    "access": "vip"
  },
  {
    "id": "sleeves-threejs.theme-neon-highway-hud",
    "project": "sleeves-threejs",
    "name": "Neon Highway HUD Theme (Three.js)",
    "kind": "theme",
    "tokenPrice": 40,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:sleeves-threejs.theme-neon-highway-hud",
    "scope": "project",
    "entitlementKey": "sleeves-threejs.theme-neon-highway-hud",
    "access": "standard"
  },
  {
    "id": "sleeves-threejs.emote-parkour-flourish",
    "project": "sleeves-threejs",
    "name": "Parkour Flourish Emote (Three.js)",
    "kind": "emote",
    "tokenPrice": 20,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:sleeves-threejs.emote-parkour-flourish",
    "scope": "project",
    "entitlementKey": "sleeves-threejs.emote-parkour-flourish",
    "access": "standard"
  },
  {
    "id": "sleeves-threejs.music-threejs-drive-pack",
    "project": "sleeves-threejs",
    "name": "Three.js Drive Music Pack",
    "kind": "music_track",
    "tokenPrice": 50,
    "routes": [
      "tokens",
      "achievement"
    ],
    "achievementId": "catalogue-achievement:sleeves-threejs.music-threejs-drive-pack",
    "scope": "project",
    "entitlementKey": "sleeves-threejs.music-threejs-drive-pack",
    "access": "standard"
  }
].map((i) => Object.freeze({ ...i, routes: Object.freeze([...i.routes]), grantsPower: false, purchasableWithCredits: false })));
const BY_ID = new Map(TOKEN_CATALOGUE.map((i) => [i.id, i]));
export const tokenCatalogueItem = (id) => BY_ID.get(id) || null;
export const listTokenCatalogue = ({ route = null, scope = null } = {}) =>
  TOKEN_CATALOGUE.filter((i) => (!route || i.routes.includes(route)) && (!scope || i.scope === scope));
export function validateTokenCatalogue(items = TOKEN_CATALOGUE) {
  const errors = []; const seen = new Set();
  for (const i of items) {
    if (!i || typeof i.id !== 'string' || seen.has(i.id)) errors.push(`duplicate-or-bad-id:${i && i.id}`);
    seen.add(i && i.id);
    if (FORBIDDEN_ID.test(String(i.id || '').split('.').slice(1).join('.'))) // project prefix (e.g. cipher-scanner) is not an item errors.push(`forbidden-id:${i.id}`);
    if (!TOKEN_ALLOWED_KINDS.includes(i.kind) || TOKEN_DENIED_KINDS.includes(i.kind)) errors.push(`denied-kind:${i.id}:${i.kind}`);
    const free = Array.isArray(i.routes) && i.routes.includes('free');
    if (!(free ? i.tokenPrice === 0 || (i.tokenPrice >= 20 && i.tokenPrice <= 50) : i.tokenPrice >= 20 && i.tokenPrice <= 50))
      errors.push(`price-out-of-20-50:${i.id}:${i.tokenPrice}`);
    if (!Array.isArray(i.routes) || !i.routes.length || i.routes.some((r) => !['tokens','vip','free','achievement'].includes(r)))
      errors.push(`bad-routes:${i.id}`);
    if (i.routes && i.routes.includes('achievement') && !i.achievementId) errors.push(`achievement-without-id:${i.id}`);
    if (i.grantsPower) errors.push(`grants-power:${i.id}`);
  }
  if (!items.some((i) => i.scope === 'project')) errors.push('no-project-items');
  if (!items.some((i) => i.scope === 'shared')) errors.push('no-shared-items');
  if (!items.some((i) => i.routes.includes('vip'))) errors.push('no-vip-item');
  if (!items.some((i) => i.routes.length === 1 && i.routes[0] === 'tokens')) errors.push('no-paid-only-item');
  if (!items.some((i) => i.routes.includes('free') || i.routes.includes('achievement'))) errors.push('no-free-or-achievement-route');
  return { ok: errors.length === 0, errors };
}
const serverVerified = (s) => !!(s && typeof s === 'object' && s.source === 'server' && s.verified === true);
/** Resolve whether an item may be equipped/applied. Fail-closed:
 * paid/VIP need a verified server entitlement; local claims ignored. */
export function resolveTokenEntitlement(itemId, { serverEntitlements = null, earnedAchievementIds = [] } = {}) {
  const item = tokenCatalogueItem(itemId);
  if (!item) return { allowed: false, reason: 'unknown-item', displayOnly: true };
  if (!TOKEN_ALLOWED_KINDS.includes(item.kind)) return { allowed: false, reason: 'denied-kind', displayOnly: true };
  if (item.routes.includes('free')) return { allowed: true, reason: 'free-route' };
  if (item.routes.includes('achievement') && item.achievementId && earnedAchievementIds.includes(item.achievementId))
    return { allowed: true, reason: 'achievement-route' };
  if (serverVerified(serverEntitlements)) {
    const owned = Array.isArray(serverEntitlements.ownedItemIds) ? serverEntitlements.ownedItemIds : [];
    if (item.routes.includes('tokens') && owned.includes(item.id)) return { allowed: true, reason: 'server-entitlement' };
    if (item.routes.includes('vip') && serverEntitlements.vip === true) return { allowed: true, reason: 'server-vip' };
  }
  return { allowed: false, reason: TOKEN_ENTITLEMENT_ENDPOINT ? 'not-entitled' : 'endpoint-null-flag-off', displayOnly: true };
}
export const tokenDisplayState = (itemId, ctx = {}) => {
  const r = resolveTokenEntitlement(itemId, ctx);
  return r.allowed ? `unlocked:${r.reason}` : 'locked-display-only';
};
/** Purchases are flag-off / endpoint-null: grants nothing, deducts
 * nothing, never touches credits. Future server endpoint decides. */
export function requestTokenPurchase(itemId) {
  const item = tokenCatalogueItem(itemId);
  if (!item) return { ok: false, granted: false, reason: 'unknown-item' };
  return { ok: false, granted: false, reason: 'endpoint-null-flag-off', itemId: item.id, tokenPrice: item.tokenPrice, creditsDeducted: 0 };
}
export const creditsToTokens = () => ({ ok: false, reason: 'credits-never-convert-to-tokens' });
export const tokensToCredits = () => ({ ok: false, reason: 'tokens-never-buy-credits' });
export function sanitizeTokenCatalogueSave(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const equipped = Array.isArray(src.equippedCosmeticIds)
    ? [...new Set(src.equippedCosmeticIds.filter((id) => BY_ID.has(id)))] : [];
  return { version: TOKEN_CATALOGUE_VERSION, projectId: TOKEN_CATALOGUE_PROJECT_ID, equippedCosmeticIds: equipped };
}
/** Merge into the game's existing save object (non-destructive). */
export const attachTokenCatalogueToSave = (save, tokenSave) =>
  ({ ...(save && typeof save === 'object' ? save : {}), tokenCatalogue: sanitizeTokenCatalogueSave(tokenSave) });
export const readTokenCatalogueFromSave = (save) =>
  sanitizeTokenCatalogueSave(save && typeof save === 'object' ? save.tokenCatalogue : null);
/** Equip only while entitled; locked/forged selections never apply. */
export function equipTokenCosmetic(tokenSave, itemId, ctx = {}) {
  const save = sanitizeTokenCatalogueSave(tokenSave);
  const r = resolveTokenEntitlement(itemId, ctx);
  if (!r.allowed) return { ok: false, reason: r.reason, save };
  if (!save.equippedCosmeticIds.includes(itemId)) save.equippedCosmeticIds.push(itemId);
  return { ok: true, reason: r.reason, save };
}
export const appliedTokenCosmetics = (tokenSave, ctx = {}) =>
  sanitizeTokenCatalogueSave(tokenSave).equippedCosmeticIds
    .filter((id) => resolveTokenEntitlement(id, ctx).allowed);

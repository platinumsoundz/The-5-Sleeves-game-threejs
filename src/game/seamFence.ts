/**
 * Seam Fence — the live black-market NPC caller (2026-12-16).
 *
 * The black-market band table in morality.ts (2D-equal since the 2D
 * Seam Fence landed) finally has a live caller in this game: Nocturne,
 * keeper of the Dark-region shop, trades through the black-market
 * till instead of the settlement till. Every other keeper stays
 * settlement-priced.
 *
 * Forged-proof by construction: the NPC kind and region are DERIVED
 * from the world shop handle (id + region + domain must all agree),
 * never read from a caller payload — a forged `npcKind`, `region` or
 * `price` field in the context is simply never consulted. A forged
 * Dark/Cipher spirit claim is rejected inside moralityTillPrice
 * (claimRejected) and trade still proceeds: willTrade always, at
 * every morality band. Dark is a region here, never a domain
 * (domain: null); its spirit-AI stays Kael-only and Cipher stays
 * Ajaye-only — trading at the fence grants neither identity nor
 * power, records no deed, and moves Shards (in-game credits) only,
 * never a paid balance. Client-side, like every till in this game
 * (not server-authoritative, unlike 2D).
 *
 * Quote = charge: the offer/sell quotes below are the single price
 * source — the engine debits/credits exactly `price` from the same
 * moralityTillPrice call shape, re-derived at trade time.
 */
import { moralityTillPrice } from './morality';
import {
  shopOpenAtHour, type ShopOfferItem, type StationShop,
} from './liveStations';

export const SEAM_FENCE_SHOP_ID = 'shop-dark';
export const SEAM_FENCE_REGION = 'dark-region' as const;

/**
 * True only for the canonical Dark-region shop handle. All three
 * fields must agree, so a forged handle claiming the fence id in a
 * settlement region (or a Dark domain, which does not exist) is
 * refused and falls back to settlement pricing.
 */
export function isSeamFenceShop(
  shop: Pick<StationShop, 'id' | 'region' | 'domain'> | null | undefined,
): boolean {
  return Boolean(shop)
    && shop!.id === SEAM_FENCE_SHOP_ID
    && shop!.region === 'dark'
    && shop!.domain === null;
}

/** NPC kind derived from the shop handle alone — never the caller. */
export function shopNpcKind(
  shop: Pick<StationShop, 'id' | 'region' | 'domain'> | null | undefined,
): 'black-market' | 'settlement' {
  return isSeamFenceShop(shop) ? 'black-market' : 'settlement';
}

export interface SeamFenceContext {
  hour: number;
  shards: number;
  ownedUpgradeIds: readonly string[];
  /** Morality state (sanitised inside the till; forged scores drop). */
  morality: unknown;
  /** Active-domain claim; forged Dark/Cipher holders are rejected. */
  claim?: Record<string, unknown>;
}

const fenceTill = (
  basePrice: number, ctx: SeamFenceContext, side: 'buy' | 'sell',
) => moralityTillPrice(basePrice, ctx.morality, {
  // Region and kind are forced from the fence identity, not the ctx:
  // extra forged fields a caller smuggles in are never read.
  region: SEAM_FENCE_REGION,
  npcKind: 'black-market',
  side,
  claim: ctx.claim,
});

export type SeamFenceOffer =
  | {
      ok: true; item: ShopOfferItem; price: number; label: string;
      till: ReturnType<typeof moralityTillPrice>;
    }
  | {
      ok: false;
      reason: 'not-fence' | 'closed' | 'nothing-affordable' | 'sold-out';
      label: string;
    };

/**
 * The fence's current buy offer: first stock item the player can
 * afford at the black-market till price and does not already own as
 * an upgrade, inside shop hours. Affordability and the label both
 * use the till price, so the quoted price is the charged price.
 */
export function seamFenceOffer(
  shop: StationShop,
  catalogue: readonly ShopOfferItem[],
  ctx: SeamFenceContext,
): SeamFenceOffer {
  if (!isSeamFenceShop(shop)) {
    return { ok: false, reason: 'not-fence',
      label: `${shop.keeperName} is a settlement keeper, not the Seam Fence.` };
  }
  if (!shopOpenAtHour(ctx.hour, shop.hours)) {
    return { ok: false, reason: 'closed',
      label: `◆ Seam Fence shut — ${shop.keeperName} trades `
        + `${shop.hours.opens}:00–${shop.hours.closes}:00.` };
  }
  const stock = shop.stockItemIds
    .map((id) => catalogue.find((i) => i.id === id))
    .filter((i): i is ShopOfferItem => Boolean(i))
    .filter((i) => !(i.kind === 'upgrade' && ctx.ownedUpgradeIds.includes(i.id)));
  if (stock.length === 0) {
    return { ok: false, reason: 'sold-out',
      label: `◆ Seam Fence — ${shop.keeperName} has nothing left you do not already own.` };
  }
  const quoted = stock.map((item) => ({ item, till: fenceTill(item.cost, ctx, 'buy') }));
  const affordable = quoted.find((row) => ctx.shards >= row.till.price);
  if (!affordable) {
    const cheapest = Math.min(...quoted.map((row) => row.till.price));
    return { ok: false, reason: 'nothing-affordable',
      label: `◆ Seam Fence — cheapest stock is ${cheapest} Shards `
        + `(you carry ${ctx.shards}). Shards are in-game only, never a paid balance.` };
  }
  return {
    ok: true,
    item: affordable.item,
    price: affordable.till.price,
    till: affordable.till,
    label: `◆ [E] Seam Fence — Buy ${affordable.item.name} · `
      + `${affordable.till.price} Shards (${shop.keeperName}, Dark region · `
      + `no domain · will trade)`,
  };
}

/**
 * Fence sell quote for one carried item at its catalogue sell base.
 * Null for a non-fence shop. The credited amount is exactly
 * `till.price`; band + Dark-region factors stack round3, exactly as
 * 2D blackMarketSellPrice.
 */
export function seamFenceSellQuote(
  shop: StationShop,
  baseSellPrice: number,
  ctx: Pick<SeamFenceContext, 'morality' | 'claim'>,
) {
  if (!isSeamFenceShop(shop)) return null;
  const till = fenceTill(baseSellPrice, { ...ctx, hour: 12, shards: 0, ownedUpgradeIds: [] }, 'sell');
  return Object.freeze({
    price: till.price,
    till,
    label: `◆ Sell · ${till.price} Shards · Seam Fence · will trade`,
    willTrade: true as const,
    currency: 'in-game-credits' as const,
    paidBalance: false as const,
    domain: null,
    darkHolder: 'kael' as const,
    cipherHolder: 'ajaye' as const,
    minTargetPx: 44 as const,
  });
}

export interface SeamFenceSellRowInput {
  id: string; name: string; count: number; baseSellPrice: number;
}

/**
 * Shop-modal view of the fence (engine supplies proximity/hours
 * gating and carried rows; this judges prices/labels only). Null
 * for a non-fence shop. Every row carries a glyph + text label and
 * a 44px minimum target for the button that renders it.
 */
export function seamFenceView(
  shop: StationShop,
  catalogue: readonly ShopOfferItem[],
  ctx: SeamFenceContext,
  sellRows: readonly SeamFenceSellRowInput[],
) {
  if (!isSeamFenceShop(shop)) return null;
  const offer = seamFenceOffer(shop, catalogue, ctx);
  const open = shopOpenAtHour(ctx.hour, shop.hours);
  return Object.freeze({
    kind: 'seam-fence' as const,
    keeperName: shop.keeperName,
    open,
    hoursLabel: `${shop.hours.opens}:00–${shop.hours.closes}:00`,
    title: '◆ Seam Fence — black market · no questions',
    note: 'Dark-region till: your standing moves the price, never '
      + 'whether Nocturne trades. Shards are in-game only and never '
      + 'convert to a paid balance. Dark is a region, not a domain — '
      + 'its spirit-AI stays Kael-only; Cipher stays Ajaye-only.',
    buy: offer.ok
      ? Object.freeze({
          itemId: offer.item.id, name: offer.item.name,
          price: offer.price, canAfford: true,
          label: `◆ Buy ${offer.item.name} · ${offer.price} Shards`,
        })
      : Object.freeze({
          itemId: null, name: null, price: null, canAfford: false,
          label: offer.label,
        }),
    sellRows: Object.freeze(sellRows
      .filter((row) => row.count > 0)
      .map((row) => {
        const quote = seamFenceSellQuote(shop, row.baseSellPrice, ctx)!;
        return Object.freeze({
          id: row.id, name: row.name, count: row.count,
          price: quote.price,
          label: `◆ Sell ${row.name} ×${row.count} · ${quote.price} Shards`,
        });
      })),
    willTrade: true as const,
    currency: 'in-game-credits' as const,
    paidBalance: false as const,
    domain: null,
    darkHolder: 'kael' as const,
    cipherHolder: 'ajaye' as const,
    minTargetPx: 44 as const,
  });
}

export type SeamFenceView = ReturnType<typeof seamFenceView>;

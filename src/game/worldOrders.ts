// Settlement roadwork orders — ported from the legacy 3D donor
// (src/world-orders.js, 2026-12-16 parity audit). Each Blueprint A
// sector posts one deterministic order per in-game day: deliver N of a
// real gathered/crafted material for bounded in-game cash. Chain:
// tool -> node/garden -> material -> bench -> delivery -> cash.
// Canon: four selectable elements Wind/Water/Earth/Fire; Dark is
// Kael's spirit-AI only (the Dark region posts orders like any other
// region, granting no Dark identity); Cipher is Ajaye's only and is
// never an order, item or reward. Cash is in-game only, never paid.
import { GATHER_DAY_SECONDS, gatherMaterialById } from './gathering';

export interface WorldOrder {
  itemId: string; count: number; cash: number; how: string;
  itemName: string; sector: string; day: number; key: string;
}

export const ORDER_POOL = Object.freeze([
  { itemId: 'timber', count: 3, cash: 42, how: 'Cut deadfall timber at marked nodes with an axe.' },
  { itemId: 'stone', count: 3, cash: 34, how: 'Break stone outcrops with a pickaxe, or dig marked dig spots.' },
  { itemId: 'cotton', count: 3, cash: 58, how: 'Clip cotton bolls with shears, or grow a cotton plant on a garden plot.' },
  { itemId: 'animal-skin', count: 2, cash: 64, how: 'Gather shed hide with shears — no animal is harmed for it.' },
  { itemId: 'iron-ore', count: 2, cash: 84, how: 'Mine iron veins with a pickaxe.' },
  { itemId: 'leather', count: 1, cash: 72, how: 'Tan shed hide into leather at the workshop bench.' },
  { itemId: 'cloth', count: 1, cash: 56, how: 'Weave clipped cotton into cloth at the workshop bench.' },
  { itemId: 'ember-ore', count: 1, cash: 112, how: 'Break ember ore with a Towersteel pickaxe or better.' },
].map((order) => Object.freeze({
  ...order, itemName: gatherMaterialById(order.itemId)?.name || order.itemId,
})));

export const gameDayIndex = (elapsedSeconds = 0): number =>
  Math.floor(Math.max(0, Number(elapsedSeconds) || 0) / GATHER_DAY_SECONDS);

export function orderForSector(sector: string, elapsedSeconds = 0): WorldOrder {
  const region = typeof sector === 'string' && sector ? sector : 'centre';
  let hash = 0;
  for (const ch of region) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const day = gameDayIndex(elapsedSeconds);
  const order = ORDER_POOL[(hash + day) % ORDER_POOL.length];
  return Object.freeze({ ...order, sector: region, day, key: `${region}:${day}:${order.itemId}` });
}

export interface WorldOrdersState { delivered: string[] }
export function emptyWorldOrders(): WorldOrdersState { return { delivered: [] }; }
export function sanitizeWorldOrders(raw: unknown): WorldOrdersState {
  const delivered = Array.isArray((raw as WorldOrdersState)?.delivered)
    ? (raw as WorldOrdersState).delivered
      .filter((v) => typeof v === 'string' && v.length <= 80).slice(-120)
    : [];
  return { delivered };
}

// Pure verdict against held materials. Delivery is once per
// sector/day/order; reading without goods never charges anything.
export function orderVerdict(args: {
  sector: string; elapsedSeconds?: number;
  materials?: Record<string, number>; delivered?: string[];
}) {
  const order = orderForSector(args.sector, args.elapsedSeconds ?? 0);
  const held = Math.max(0, Math.floor(Number(args.materials?.[order.itemId])) || 0);
  const done = Array.isArray(args.delivered) && args.delivered.includes(order.key);
  if (done) return { ok: false, done: true, order, held,
    message: `Roadwork done in this sector today: ${order.count} ${order.itemName} delivered. A new order posts next in-game day.` };
  if (held < order.count) return { ok: false, done: false, order, held,
    message: `Roadwork order: deliver ${order.count} ${order.itemName} (you carry ${held}) for ${order.cash} cash. ${order.how}` };
  return { ok: true, done: false, order, held,
    message: `Delivered ${order.count} ${order.itemName}: +${order.cash} cash. The settlement road holds a little longer.` };
}

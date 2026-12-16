// Field tools & fishing — shared design, identical in the 3D game
// (src/game/fieldTools.ts) and the 3D game (src/field-tools.js):
// same catalogue, prices, odds and state shape. Keep the two modules in
// step; the pinned values in the tests/check script fail if they drift.
//
// Why this exists: Sleeve Fishing was a display-only minigame — no rod,
// bait, fish item or link into hunger/economy existed in either game.
// Now: a starter Reed Rod + crumb bait (new and migrated saves alike, so
// nobody is hard-locked), better rods and a cook kit in the shop with
// rarity colours, bait packs, casting at pond/spring survival sources,
// and fish that can be eaten raw, cooked with the kit, or sold. Caught
// species are recorded (the fish codex) and hosts emit achievement
// events. Prices are in-game scrap (3D) / Shards (Three.js) only; the
// currencies never convert to each other, credits or any paid balance.
//
// Canon guards: tools are ordinary field craft. No tool grants a Sleeve
// or a domain; the four domains stay Wind/Water/Earth/Fire, Dark is a
// region / Darkness-spirit identity (never a domain), Cipher is never a
// tool, bait or fish. Fishing spots reuse the seeded survival sources:
// ponds and springs are fishable, wells are for drinking.

import type { RarityId } from './rarity';

export interface FieldToolDef {
  id: string; name: string; kind: 'rod' | 'cook'; rarity: RarityId; glyph: string;
  priceScrap: number; priceShards: number; catchChance: number;
  maxFishRarity: RarityId | null; description: string;
}
export interface BaitDef {
  id: string; name: string; rarity: RarityId; glyph: string;
  priceScrap: number; priceShards: number; packCount: number;
  catchBonus: number; luck: number; description: string;
}
export interface FishDef {
  id: string; name: string; rarity: RarityId; glyph: string;
  hunger: number; sellScrap: number; sellShards: number; weight: number;
  description: string;
}
export interface FieldToolsState {
  ownedTools: string[];
  bait: Record<string, number>;
  fish: Record<string, number>;
  cookedFish: number;
  caughtSpecies: string[];
  totalCaught: number;
  totalCooked: number;
  spotCooldowns: Record<string, number>;
}
export type ToolCurrency = 'scrap' | 'shards';

export const FISHING_SPOT_KINDS: readonly string[] = Object.freeze(['pond', 'spring']);
export const FISHING_SPOT_COOLDOWN_SECONDS = 90;
export const MAX_TOOL_COUNT = 99;
export const COOKED_FISH_ID = 'cooked-fish';
export const COOKED_FISH = Object.freeze({
  id: COOKED_FISH_ID, name: 'Cooked Fish', rarity: 'common', glyph: '◍',
  hunger: 55, sellScrap: 40, sellShards: 1,
  description: 'Cooked through on the field kit. A proper road meal.'
});

const RARITY_ORDER: Record<string, number> = Object.freeze({
  common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5
});

export const FIELD_TOOLS: readonly FieldToolDef[] = Object.freeze([
  {
    id: 'reed-fishing-rod', name: 'Reed Fishing Rod', kind: 'rod', rarity: 'common',
    glyph: '≈', priceScrap: 45, priceShards: 2, catchChance: 0.62, maxFishRarity: 'uncommon',
    description: 'A cut reed, cord and a bent pin. Starter rod — every save begins with one.'
  },
  {
    id: 'stillwater-fishing-rod', name: 'Stillwater Fishing Rod', kind: 'rod', rarity: 'uncommon',
    glyph: '≋', priceScrap: 150, priceShards: 5, catchChance: 0.70, maxFishRarity: 'rare',
    description: 'A balanced stillwater rod. Better odds, and rarer fish will take it.'
  },
  {
    id: 'lantern-fishing-rod', name: 'Lantern Fishing Rod', kind: 'rod', rarity: 'rare',
    glyph: '✧', priceScrap: 360, priceShards: 9, catchChance: 0.78, maxFishRarity: 'epic',
    description: 'A festival rod with a lantern lure seat. Epic fish notice it.'
  },
  {
    id: 'tideglass-fishing-rod', name: 'Tideglass Fishing Rod', kind: 'rod', rarity: 'epic',
    glyph: '❖', priceScrap: 750, priceShards: 14, catchChance: 0.85, maxFishRarity: 'legendary',
    description: 'Tideglass guides and a true-running reel. Even the Stillwater King may rise.'
  },
  {
    id: 'field-cook-kit', name: 'Field Cook Kit', kind: 'cook', rarity: 'common',
    glyph: '◍', priceScrap: 60, priceShards: 2, catchChance: 0, maxFishRarity: null,
    description: 'Pan, tripod and sealed spice. Cooks raw fish into a filling meal anywhere.'
  }
]);

export const BAIT_ITEMS: readonly BaitDef[] = Object.freeze([
  {
    id: 'crumb-bait', name: 'Crumb Bait', rarity: 'common', glyph: '·',
    priceScrap: 5, priceShards: 1, packCount: 5, catchBonus: 0.08, luck: 0,
    description: 'Ration crumbs in a twist of cloth. Five casts a pack.'
  },
  {
    id: 'herb-bait', name: 'Herb Bait', rarity: 'uncommon', glyph: '❀',
    priceScrap: 18, priceShards: 1, packCount: 3, catchBonus: 0.14, luck: 0.5,
    description: 'Sanctuary herbs mashed into the crumb. Three casts; rarer fish lean in.'
  },
  {
    id: 'lantern-lure', name: 'Lantern Lure', rarity: 'rare', glyph: '✧',
    priceScrap: 60, priceShards: 3, packCount: 1, catchBonus: 0.20, luck: 1,
    description: 'A glowing festival lure. One cast, and the deep water pays attention.'
  }
]);

// Same five stillwater fish as the Sleeve Fishing minigame catalogue.
export const FISH_SPECIES: readonly FishDef[] = Object.freeze([
  {
    id: 'mistglass-minnow', name: 'Mistglass Minnow', rarity: 'common', glyph: '≈',
    hunger: 12, sellScrap: 18, sellShards: 1, weight: 1000,
    description: 'Small, clear and honest. Eaten raw it barely counts; cooked, it counts.'
  },
  {
    id: 'lantern-perch', name: 'Lantern Perch', rarity: 'uncommon', glyph: '✧',
    hunger: 18, sellScrap: 35, sellShards: 1, weight: 450,
    description: 'Its flank catches light like a festival lantern.'
  },
  {
    id: 'stoneback-eel', name: 'Stoneback Eel', rarity: 'rare', glyph: '⬢',
    hunger: 24, sellScrap: 80, sellShards: 2, weight: 180,
    description: 'Earth-toned and stubborn. Needs a Stillwater rod or better.'
  },
  {
    id: 'gale-trout', name: 'Gale Trout', rarity: 'epic', glyph: '≋',
    hunger: 30, sellScrap: 180, sellShards: 4, weight: 60,
    description: 'Fast as the first warm Wind. Needs a Lantern rod or better.'
  },
  {
    id: 'stillwater-king', name: 'Stillwater King', rarity: 'legendary', glyph: '❖',
    hunger: 40, sellScrap: 450, sellShards: 9, weight: 18,
    description: 'The deep-water legend. Only a Tideglass rod can land it.'
  }
]);

const TOOL_BY_ID = new Map(FIELD_TOOLS.map(tool => [tool.id, tool]));
const BAIT_BY_ID = new Map(BAIT_ITEMS.map(bait => [bait.id, bait]));
const FISH_BY_ID = new Map(FISH_SPECIES.map(fish => [fish.id, fish]));

export function fieldToolById(id: string) { return TOOL_BY_ID.get(id) || null; }
export function baitById(id: string) { return BAIT_BY_ID.get(id) || null; }
export function fishById(id: string) { return FISH_BY_ID.get(id) || null; }

// Starter access: new saves and pre-field-tools saves both begin with a
// reed rod and three crumb bait, so fishing is never hard-locked behind
// cash a fresh character does not have yet.
export function emptyFieldTools(): FieldToolsState {
  return {
    ownedTools: ['reed-fishing-rod'],
    bait: { 'crumb-bait': 3 },
    fish: {},
    cookedFish: 0,
    caughtSpecies: [],
    totalCaught: 0,
    totalCooked: 0,
    spotCooldowns: {}
  };
}

const cleanCount = (value: unknown): number => {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) && number > 0 ? Math.min(MAX_TOOL_COUNT, number) : 0;
};

export function sanitizeFieldTools(raw: unknown): FieldToolsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyFieldTools();
  const record = raw as Record<string, unknown>;
  const state: FieldToolsState = {
    ownedTools: [], bait: {}, fish: {}, cookedFish: cleanCount(record.cookedFish),
    caughtSpecies: [], totalCaught: 0, totalCooked: 0, spotCooldowns: {}
  };
  state.totalCaught = Math.max(0, Math.floor(Number(record.totalCaught)) || 0);
  state.totalCooked = Math.max(0, Math.floor(Number(record.totalCooked)) || 0);
  for (const id of Array.isArray(record.ownedTools) ? record.ownedTools as string[] : []) {
    if (TOOL_BY_ID.has(id) && !state.ownedTools.includes(id)) state.ownedTools.push(id);
  }
  if (record.bait && typeof record.bait === 'object' && !Array.isArray(record.bait)) {
    for (const bait of BAIT_ITEMS) {
      const count = cleanCount((record.bait as Record<string, unknown>)[bait.id]);
      if (count > 0) state.bait[bait.id] = count;
    }
  }
  if (record.fish && typeof record.fish === 'object' && !Array.isArray(record.fish)) {
    for (const fish of FISH_SPECIES) {
      const count = cleanCount((record.fish as Record<string, unknown>)[fish.id]);
      if (count > 0) state.fish[fish.id] = count;
    }
  }
  for (const id of Array.isArray(record.caughtSpecies) ? record.caughtSpecies as string[] : []) {
    if (FISH_BY_ID.has(id) && !state.caughtSpecies.includes(id)) state.caughtSpecies.push(id);
  }
  if (record.spotCooldowns && typeof record.spotCooldowns === 'object'
    && !Array.isArray(record.spotCooldowns)) {
    for (const [id, value] of Object.entries(record.spotCooldowns as Record<string, unknown>)) {
      const left = Number(value);
      if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && Number.isFinite(left) && left > 0) {
        state.spotCooldowns[id] = Math.min(FISHING_SPOT_COOLDOWN_SECONDS, left);
      }
    }
  }
  return state;
}

export function fieldToolsSnapshot(state: FieldToolsState): FieldToolsState {
  return sanitizeFieldTools(state);
}

export function bestRod(state: FieldToolsState): FieldToolDef | null {
  let best: FieldToolDef | null = null;
  for (const id of state.ownedTools || []) {
    const tool = TOOL_BY_ID.get(id);
    if (tool?.kind === 'rod'
      && (!best || RARITY_ORDER[tool.rarity] > RARITY_ORDER[best.rarity])) best = tool;
  }
  return best;
}

export function hasCookKit(state: FieldToolsState): boolean {
  return (state.ownedTools || []).includes('field-cook-kit');
}

const priceOf = (row: { priceScrap: number; priceShards: number }, currency: ToolCurrency): number => (currency === 'shards' ? row.priceShards : row.priceScrap);

const cleanMultiplier = (value: number) =>
  (Number.isFinite(value) && value > 0 ? value : 1);
// Till rounding identical to moralityTillPrice: round(net * multiplier).
const tillRound = (net: number, multiplier: number) =>
  Math.max(1, Math.round(net * cleanMultiplier(multiplier)));

// Single quote source for display AND charge. A better rod trades in
// the best rod already owned for 40% of its catalogue price (floored;
// in Shards a Reed Rod's credit floors to 0 and the label says so).
// The credit is taken off the base BEFORE the morality/region till
// multiplier, then till-rounded once — display price is the debit.
// In-game currency only, never a paid balance.
export function fieldToolQuote(state: FieldToolsState, id: string, { currency = 'scrap', priceMultiplier = 1 }: { currency?: ToolCurrency; priceMultiplier?: number } = {}) {
  const tool = fieldToolById(id);
  if (!tool) return null;
  const owned = state.ownedTools.includes(id);
  const basePrice = priceOf(tool, currency);
  const best = tool.kind === 'rod' && !owned ? bestRod(state) : null;
  const tradeIn = best && RARITY_ORDER[best.rarity] < RARITY_ORDER[tool.rarity]
    ? best : null;
  const tradeInCredit = tradeIn
    ? Math.floor(priceOf(tradeIn, currency) * 0.4) : 0;
  const netBasePrice = Math.max(1, basePrice - tradeInCredit);
  const price = owned ? 0 : tillRound(netBasePrice, priceMultiplier);
  const unit = currency === 'shards' ? 'Shards' : 'cash';
  return Object.freeze({
    tool, owned, currency, basePrice, tradeIn, tradeInCredit,
    netBasePrice, priceMultiplier: cleanMultiplier(priceMultiplier), price,
    paidBalance: false, minTargetPx: 44,
    label: owned ? `◆ Owned · ${tool.name}`
      : tradeIn ? `◆ Buy · ${price} ${unit} · trade-in ${tradeIn.name} −${tradeInCredit}`
        : `◆ Buy · ${price} ${unit}`
  });
}

// Cap-aware pack quote (3D parity): near the carry cap only part of
// a pack fits, so the quote sells (and prices) just that part —
// pro-rated, till-rounded once. At the cap nothing is for sale.
export function baitQuote(state: FieldToolsState, id: string, { currency = 'scrap', priceMultiplier = 1 }: { currency?: ToolCurrency; priceMultiplier?: number } = {}) {
  const bait = baitById(id);
  if (!bait) return null;
  const basePrice = priceOf(bait, currency);
  const carried = cleanCount(state?.bait?.[id]);
  const room = Math.max(0, MAX_TOOL_COUNT - carried);
  const added = Math.min(bait.packCount, room);
  const full = added <= 0;
  const partial = !full && added < bait.packCount;
  const price = full ? 0
    : tillRound(basePrice * added / bait.packCount, priceMultiplier);
  const unit = currency === 'shards' ? 'Shards' : 'cash';
  return Object.freeze({
    bait, currency, basePrice, price, carried, room, added, full, partial,
    packCount: bait.packCount, maxCount: MAX_TOOL_COUNT,
    priceMultiplier: cleanMultiplier(priceMultiplier),
    paidBalance: false, minTargetPx: 44,
    label: full ? `◆ Carry full · ${carried}/${MAX_TOOL_COUNT}`
      : partial ? `◆ Buy ${added} of pack ${bait.packCount} (carry nearly full) · ${price} ${unit}`
        : `◆ Buy pack · ${price} ${unit}`
  });
}

// Shop purchase via fieldToolQuote. On ok the traded-in rod is really
// removed (the workshop keeps it) and the new rod added, in the same
// step; host deducts `cost` (== quote.price) from its currency, and
// must roll both back if that debit somehow fails.
export function purchaseFieldTool(state: FieldToolsState, id: string, { currency = 'scrap', balance = 0, priceMultiplier = 1 }: { currency?: ToolCurrency; balance?: number; priceMultiplier?: number } = {}) {
  const quote = fieldToolQuote(state, id, { currency, priceMultiplier });
  if (!quote) return { ok: false, reason: 'unknown-tool', tool: null, cost: 0 };
  const { tool } = quote;
  if (quote.owned) {
    return { ok: false, reason: 'already-owned', tool, cost: 0, quote };
  }
  const cost = quote.price;
  if (!(Number(balance) >= cost)) {
    return { ok: false, reason: 'not-enough-currency', tool, cost, quote };
  }
  const tradeIn = quote.tradeIn;
  if (tradeIn) {
    state.ownedTools = state.ownedTools.filter(row => row !== tradeIn.id);
  }
  state.ownedTools.push(id);
  return {
    ok: true, reason: 'purchased', tool, cost, quote,
    tradeInId: quote.tradeIn?.id || null,
    tradeInCredit: quote.tradeInCredit,
    basePrice: quote.basePrice, netBasePrice: quote.netBasePrice
  };
}

export function purchaseBait(state: FieldToolsState, id: string, { currency = 'scrap', balance = 0, priceMultiplier = 1 }: { currency?: ToolCurrency; balance?: number; priceMultiplier?: number } = {}) {
  const quote = baitQuote(state, id, { currency, priceMultiplier });
  if (!quote) return { ok: false, reason: 'unknown-bait', bait: null, cost: 0, added: 0 };
  const { bait } = quote;
  const cost = quote.price;
  if (quote.full) {
    return { ok: false, reason: 'carry-full', bait, cost: 0, added: 0, quote };
  }
  if (!(Number(balance) >= cost)) {
    return { ok: false, reason: 'not-enough-currency', bait, cost, added: 0, quote };
  }
  // Grant exactly what the (possibly partial-pack) quote priced.
  state.bait[id] = quote.carried + quote.added;
  const added = quote.added;
  return { ok: true, reason: 'purchased', bait, cost, added, quote };
}

// Gate check with player-facing messaging, shared by prompts and casts.
export function fishingGate(state: FieldToolsState, sourceKind: string): { ok: boolean; reason: string; message: string; rod?: FieldToolDef } {
  if (!FISHING_SPOT_KINDS.includes(sourceKind)) {
    return {
      ok: false, reason: 'not-fishable',
      message: sourceKind === 'well'
        ? 'Wells are for drinking — fish at a pond or spring.'
        : 'No fishing here — find a pond or spring.'
    };
  }
  const rod = bestRod(state);
  if (!rod) {
    return {
      ok: false, reason: 'no-rod',
      message: 'You need a fishing rod — the shop sells a Reed Fishing Rod.'
    };
  }
  // No-waste rule (3D parity): if every species this rod can land is
  // at the carry cap, a cast could only spend bait and rest the spot
  // for zero gain — refuse before either is touched. One species
  // with room still casts (that gamble is the player's).
  const pool = FISH_SPECIES.filter(
    fish => RARITY_ORDER[fish.rarity] <= RARITY_ORDER[rod.maxFishRarity ?? 'common']);
  if (pool.every(fish => (state.fish?.[fish.id] || 0) >= MAX_TOOL_COUNT)) {
    return {
      ok: false, reason: 'bag-full', rod,
      message: `Your fish bag is full — every fish the ${rod.name} can catch `
        + `is at ${MAX_TOOL_COUNT}/${MAX_TOOL_COUNT}. Eat, cook or sell some first; `
        + 'no bait was spent.'
    };
  }
  return { ok: true, reason: 'ready', rod, message: `Fish with the ${rod.name}.` };
}

const clampRng = (value: number): number => (Number.isFinite(value)
  ? Math.min(Math.max(value, 0), 0.999999999) : 0);

// One cast at a pond/spring. Bait is optional (the lowest-tier bait
// carried is used first, so a lantern lure is never wasted on a minnow
// pond by accident); without bait the rod alone still catches. The spot
// then rests, so one pond cannot be farmed into an income.
export function castFishing(state: FieldToolsState, { sourceKind, sourceId, rng = Math.random }: { sourceKind: string; sourceId?: string; rng?: () => number }) {
  const gate = fishingGate(state, sourceKind);
  if (!gate.ok || !gate.rod) return { ...gate, ok: false, caught: false, fish: null, baitUsed: null };
  const spotId = typeof sourceId === 'string' && sourceId ? sourceId : sourceKind;
  const cooldown = state.spotCooldowns[spotId] || 0;
  if (cooldown > 0) {
    return {
      ok: false, caught: false, reason: 'spot-resting', fish: null, baitUsed: null,
      cooldownSeconds: cooldown,
      message: `This spot is resting — fish bite again in ${Math.ceil(cooldown)}s.`
    };
  }
  let baitUsed: BaitDef | null = null;
  for (const bait of BAIT_ITEMS) {
    if ((state.bait[bait.id] || 0) > 0) { baitUsed = bait; break; }
  }
  if (baitUsed) {
    state.bait[baitUsed.id] -= 1;
    if (state.bait[baitUsed.id] <= 0) delete state.bait[baitUsed.id];
  }
  state.spotCooldowns[spotId] = FISHING_SPOT_COOLDOWN_SECONDS;
  const rod = gate.rod;
  const chance = Math.min(0.95, rod.catchChance + (baitUsed?.catchBonus || 0));
  const roll = typeof rng === 'function' ? rng() : NaN;
  if (clampRng(roll) >= chance) {
    return {
      ok: true, caught: false, reason: 'no-bite', fish: null, baitUsed, rod,
      message: baitUsed
        ? `No bite — the ${baitUsed.name.toLowerCase()} drifts away.`
        : 'No bite. Bait from the shop would help.'
    };
  }
  const luck = baitUsed?.luck || 0;
  const pool = FISH_SPECIES.filter(
    fish => RARITY_ORDER[fish.rarity] <= RARITY_ORDER[rod.maxFishRarity ?? 'common']);
  const weights = pool.map(fish => fish.weight * (1 + luck) ** RARITY_ORDER[fish.rarity]);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let pick = clampRng(typeof rng === 'function' ? rng() : NaN) * total;
  let fish = pool[pool.length - 1];
  for (let index = 0; index < pool.length; index += 1) {
    pick -= weights[index];
    if (pick < 0) { fish = pool[index]; break; }
  }
  const newSpecies = !state.caughtSpecies.includes(fish.id);
  if (newSpecies) state.caughtSpecies.push(fish.id);
  state.fish[fish.id] = Math.min(MAX_TOOL_COUNT, (state.fish[fish.id] || 0) + 1);
  state.totalCaught += 1;
  return {
    ok: true, caught: true, reason: 'caught', fish, baitUsed, rod, newSpecies,
    message: `Caught a ${fish.name}!${newSpecies ? ' New species for the fish codex.' : ''}`
  };
}

export function tickFieldTools(state: FieldToolsState, dt: number): void {
  const step = Number.isFinite(dt) ? Math.max(0, Math.min(5, dt)) : 0;
  if (step <= 0) return;
  for (const id of Object.keys(state.spotCooldowns)) {
    state.spotCooldowns[id] -= step;
    if (state.spotCooldowns[id] <= 0) delete state.spotCooldowns[id];
  }
}

// Cooking is gated on the cook kit with clear messaging; raw fish stays
// edible without it, so the kit is an upgrade, never a hard lock.
export function cookFish(state: FieldToolsState, fishId: string) {
  const fish = fishById(fishId);
  if (!fish) return { ok: false, reason: 'unknown-fish', fish: null };
  if (!hasCookKit(state)) {
    return {
      ok: false, reason: 'no-cook-kit', fish,
      message: 'Cooking needs a Field Cook Kit — the shop sells one.'
    };
  }
  if (!(state.fish[fishId] > 0)) {
    return { ok: false, reason: 'none-carried', fish, message: `No ${fish.name} carried.` };
  }
  if (state.cookedFish >= MAX_TOOL_COUNT) {
    return { ok: false, reason: 'carry-full', fish, message: 'Cannot carry more Cooked Fish.' };
  }
  state.fish[fishId] -= 1;
  if (state.fish[fishId] <= 0) delete state.fish[fishId];
  state.cookedFish += 1;
  state.totalCooked += 1;
  return {
    ok: true, reason: 'cooked', fish,
    message: `Cooked the ${fish.name} (+${COOKED_FISH.hunger} hunger when eaten).`
  };
}

// Eat a raw fish (by species id) or 'cooked-fish'. Host applies
// hungerGain to its survival meter; eating at full hunger is refused
// so a fish is never wasted.
export function eatFish(state: FieldToolsState, id: string, hunger = 0) {
  const cooked = id === COOKED_FISH_ID;
  const row = cooked ? COOKED_FISH : fishById(id);
  if (!row) return { ok: false, reason: 'unknown-fish', fish: null, hungerGain: 0 };
  const carried = cooked ? state.cookedFish : (state.fish[id] || 0);
  if (!(carried > 0)) {
    return { ok: false, reason: 'none-carried', fish: row, hungerGain: 0, message: `No ${row.name} carried.` };
  }
  const current = Number.isFinite(hunger) ? Math.max(0, Math.min(100, hunger)) : 0;
  const hungerGain = Math.min(row.hunger, 100 - current);
  if (hungerGain <= 0) {
    return {
      ok: false, reason: 'already-full', fish: row, hungerGain: 0,
      message: `You are already full — save the ${row.name}.`
    };
  }
  if (cooked) state.cookedFish -= 1;
  else {
    state.fish[id] -= 1;
    if (state.fish[id] <= 0) delete state.fish[id];
  }
  return { ok: true, reason: 'eaten', fish: row, hungerGain, message: `Ate the ${row.name} (+${Math.round(hungerGain)} hunger).` };
}

// Sell one fish (raw species or cooked). Host credits the amount for
// its own currency; scrap and Shards never convert to each other.
export function sellFish(state: FieldToolsState, id: string) {
  const cooked = id === COOKED_FISH_ID;
  const row = cooked ? COOKED_FISH : fishById(id);
  if (!row) return { ok: false, reason: 'unknown-fish', fish: null, sellScrap: 0, sellShards: 0 };
  const carried = cooked ? state.cookedFish : (state.fish[id] || 0);
  if (!(carried > 0)) {
    return { ok: false, reason: 'none-carried', fish: row, sellScrap: 0, sellShards: 0, message: `No ${row.name} carried.` };
  }
  if (cooked) state.cookedFish -= 1;
  else {
    state.fish[id] -= 1;
    if (state.fish[id] <= 0) delete state.fish[id];
  }
  return {
    ok: true, reason: 'sold', fish: row,
    sellScrap: row.sellScrap, sellShards: row.sellShards,
    message: `Sold the ${row.name}.`
  };
}

// Fish codex view: every species, caught or still a silhouette.
export function fishCodexView(state: FieldToolsState) {
  return FISH_SPECIES.map(fish => ({
    ...fish,
    caught: state.caughtSpecies.includes(fish.id),
    carried: state.fish[fish.id] || 0
  }));
}

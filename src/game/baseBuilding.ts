// Base building: claim a house plot, build on it, control who may enter.
//
// Shared seeded design with the 3D game (src/base-building.js): identical
// plots, pieces, prices, grid tiers and permission matrix in both games;
// only the local currency column differs (Shards here, scrap credits
// there — the economy's ~30 scrap ≈ 1 Shard time-to-afford anchor). The
// currencies never convert to each other, to credits, or to any paid
// balance. This extends the display-only home base (homeBase.ts): the
// base state rides inside the existing home-base save slot, old saves
// load unclaimed, and the display pieces are untouched.
//
// Canon: plots sit at the six Blueprint A settlements on the 9200 disc
// (r4600; settlements r2300). Dark is a region/settlement, never a domain
// (its plot carries domain: null). No Cipher piece or domain, defences are
// nonlethal deterrents (Sensei's first-to-3 nonlethal rule), and nothing
// here grants stats, XP or Sleeve power — a home, not a power system.
//
// Permissions are enforced locally/offline by canBaseAction/applyBaseIntent.
// Online play is NOT live: mutating intents in online mode fail closed
// unless a server has verified them (server-validation prep hook), and
// baseIntentForServer builds the packet a future server must re-validate
// (it never trusts a client wallet or role claim).

export const BASE_VERSION = 1;
export const BASE_ROLES = ['owner', 'co-owner', 'guest', 'visitor'] as const;
export type BaseRole = (typeof BASE_ROLES)[number];
export const BASE_ACTIONS = [
  'claim', 'enter', 'build', 'demolish', 'upgrade', 'manage', 'abandon',
] as const;
export type BaseAction = (typeof BASE_ACTIONS)[number];
export const BASE_ACCESS = ['private', 'party', 'public'] as const;
export type BaseAccess = (typeof BASE_ACCESS)[number];
export const BASE_PARTY_ACCESS = ['none', 'guest', 'co-owner'] as const;
export type BasePartyAccess = (typeof BASE_PARTY_ACCESS)[number];
export const BASE_MAX_PIECES = 120;
export const BASE_MAX_MEMBERS = 12;
export const BASE_CURRENCIES = ['scrap', 'shards'] as const;
export type BaseCurrency = (typeof BASE_CURRENCIES)[number];

export interface BaseCost { scrap: number; shards: number }

// Plot grid grows with plot tier. Tier 1 matches the display plot's 6×5
// in the 3D game (this game's display plot is 6×4; the build grid is the
// shared seeded design).
export const BASE_PLOT_TIERS: readonly {
  tier: number; cols: number; rows: number; upgradeCost: BaseCost | null;
}[] = Object.freeze([
  Object.freeze({ tier: 1, cols: 6, rows: 5, upgradeCost: null }),
  Object.freeze({ tier: 2, cols: 8, rows: 6, upgradeCost: Object.freeze({ scrap: 900, shards: 30 }) }),
  Object.freeze({ tier: 3, cols: 10, rows: 8, upgradeCost: Object.freeze({ scrap: 1800, shards: 60 }) }),
]);

export interface BasePlotDef {
  id: string;
  settlementId: string;
  label: string;
  domain: 'wind' | 'water' | 'earth' | 'fire' | null;
  x: number;
  z: number;
  claimCost: BaseCost;
}

// One claimable house plot per Blueprint A settlement (exact locked
// coordinates). One claim per player: claiming elsewhere needs abandoning
// first. Dark's plot is in the Dark region — domain stays null.
const BASE_PLOT_ROWS: BasePlotDef[] = [
  { id: 'plot-centre', settlementId: 'centre', label: 'Training Yard Cottage Plot',
    domain: null, x: 0, z: 0, claimCost: { scrap: 600, shards: 20 } },
  { id: 'plot-wind', settlementId: 'wind-settlement', label: 'Wind Settlement House Plot',
    domain: 'wind', x: 0, z: -2300, claimCost: { scrap: 900, shards: 30 } },
  { id: 'plot-water', settlementId: 'water-settlement', label: 'Water Settlement House Plot',
    domain: 'water', x: 2188, z: -711, claimCost: { scrap: 900, shards: 30 } },
  { id: 'plot-earth', settlementId: 'earth-settlement', label: 'Earth Settlement House Plot',
    domain: 'earth', x: 1352, z: 1861, claimCost: { scrap: 900, shards: 30 } },
  { id: 'plot-fire', settlementId: 'fire-settlement', label: 'Fire Settlement House Plot',
    domain: 'fire', x: -1352, z: 1861, claimCost: { scrap: 900, shards: 30 } },
  { id: 'plot-dark', settlementId: 'dark-settlement', label: 'Dark Region House Plot',
    domain: null, x: -2188, z: -711, claimCost: { scrap: 1200, shards: 40 } },
];
export const BASE_PLOTS: readonly BasePlotDef[] = Object.freeze(
  BASE_PLOT_ROWS.map((row) => Object.freeze({ ...row, claimCost: Object.freeze({ ...row.claimCost }) })));

export type BasePieceCategory = 'floor' | 'wall' | 'furniture' | 'defence';
export interface BasePieceDef {
  id: string;
  name: string;
  category: BasePieceCategory;
  layer: 'floor' | 'object';
  glyph: string;
  width: number;
  height: number;
  solid: boolean;
  minTier: number;
  cost: BaseCost;
  desc: string;
}

// Build pieces. Layer 'floor' underlaps the 'object' layer; furniture
// needs floor beneath every cell. Solid pieces block movement in the
// collision model (baseCollisionCells); the door is passable. Defences
// deter and delay — none of them deals damage.
const BASE_PIECE_ROWS: BasePieceDef[] = [
  { id: 'rebind-floor', name: 'Rebind Floorboards', category: 'floor', layer: 'floor',
    glyph: '▦', width: 1, height: 1, solid: false, minTier: 1, cost: { scrap: 30, shards: 1 },
    desc: 'Salvaged boards held true by rebind struts. It holds; it is not fixed.' },
  { id: 'stone-floor', name: 'Settlement Stone Floor', category: 'floor', layer: 'floor',
    glyph: '▩', width: 1, height: 1, solid: false, minTier: 2, cost: { scrap: 60, shards: 2 },
    desc: 'Cut settlement stone, levelled and swept.' },
  { id: 'timber-wall', name: 'Timber Wall', category: 'wall', layer: 'object',
    glyph: '▬', width: 1, height: 1, solid: true, minTier: 1, cost: { scrap: 45, shards: 2 },
    desc: 'Charcoal-fibre-lashed timber, road-camp sturdy.' },
  { id: 'stone-wall', name: 'Stone Wall', category: 'wall', layer: 'object',
    glyph: '█', width: 1, height: 1, solid: true, minTier: 2, cost: { scrap: 90, shards: 3 },
    desc: 'Settlement stone stacked to last the weather.' },
  { id: 'circuit-wall', name: 'Circuit Wall', category: 'wall', layer: 'object',
    glyph: '▤', width: 1, height: 1, solid: true, minTier: 3, cost: { scrap: 180, shards: 6 },
    desc: 'Cyan circuit-light runs the seams. Beautiful, and hard to climb.' },
  { id: 'house-door', name: 'House Door', category: 'wall', layer: 'object',
    glyph: '▯', width: 1, height: 1, solid: false, minTier: 1, cost: { scrap: 60, shards: 2 },
    desc: 'A real door, with a latch the lock setting controls.' },
  { id: 'cot', name: 'Operative Cot', category: 'furniture', layer: 'object',
    glyph: '▭', width: 2, height: 1, solid: true, minTier: 1, cost: { scrap: 90, shards: 3 },
    desc: 'First proper rest since the collapse. No rest bonus — just home.' },
  { id: 'table', name: 'Road Table', category: 'furniture', layer: 'object',
    glyph: '⊞', width: 2, height: 1, solid: true, minTier: 1, cost: { scrap: 60, shards: 2 },
    desc: 'Maps, mugs and the day’s salvage, sorted.' },
  { id: 'shelf', name: 'Cache Shelf', category: 'furniture', layer: 'object',
    glyph: '❖', width: 2, height: 1, solid: true, minTier: 1, cost: { scrap: 75, shards: 3 },
    desc: 'Everything labelled; nothing hoarded for power.' },
  { id: 'hearth', name: 'Ember Hearth', category: 'furniture', layer: 'object',
    glyph: '♨', width: 1, height: 1, solid: true, minTier: 1, cost: { scrap: 150, shards: 5 },
    desc: 'Forge-ridge coals that never quite go out.' },
  { id: 'barricade', name: 'Spike Barricade', category: 'defence', layer: 'object',
    glyph: '✕', width: 1, height: 1, solid: true, minTier: 1, cost: { scrap: 75, shards: 3 },
    desc: 'Angled salvage that turns hostiles aside. It deters; it does not wound.' },
  { id: 'watch-post', name: 'Watch Post', category: 'defence', layer: 'object',
    glyph: '♜', width: 2, height: 2, solid: true, minTier: 2, cost: { scrap: 240, shards: 8 },
    desc: 'A raised lookout over the plot and the road home.' },
  { id: 'circuit-ward', name: 'Circuit Ward', category: 'defence', layer: 'object',
    glyph: '◎', width: 1, height: 1, solid: true, minTier: 3, cost: { scrap: 300, shards: 10 },
    desc: 'A rebind ward that stabilises the ground and rings a warning. Nonlethal, always.' },
];
export const BASE_PIECES: readonly BasePieceDef[] = Object.freeze(
  BASE_PIECE_ROWS.map((row) => Object.freeze({ ...row, cost: Object.freeze({ ...row.cost }) })));

const PLOT_BY_ID = new Map(BASE_PLOTS.map((row) => [row.id, row]));
const PIECE_BY_ID = new Map(BASE_PIECES.map((row) => [row.id, row]));
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function basePlotById(id: unknown): BasePlotDef | null {
  return typeof id === 'string' ? PLOT_BY_ID.get(id) ?? null : null;
}
export function basePieceById(id: unknown): BasePieceDef | null {
  return typeof id === 'string' ? PIECE_BY_ID.get(id) ?? null : null;
}
export function baseGridForTier(tier: number): { tier: number; cols: number; rows: number; upgradeCost: BaseCost | null } {
  return BASE_PLOT_TIERS.find((row) => row.tier === tier) ?? BASE_PLOT_TIERS[0];
}
const cleanId = (value: unknown): string | null =>
  (typeof value === 'string' && ID_PATTERN.test(value) ? value : null);
const cleanInt = (value: unknown, min: number, max: number): number | null =>
  (Number.isInteger(value) && (value as number) >= min && (value as number) <= max
    ? (value as number) : null);
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export interface BaseClaim { plotId: string; ownerId: string; claimedAt: number }
export interface BasePlacedPiece {
  uid: number; pieceId: string; x: number; y: number; rotation: 0 | 90; tier: number;
}
export interface BaseState {
  version: number;
  claim: BaseClaim | null;
  tier: number;
  locked: boolean;
  access: BaseAccess;
  partyAccess: BasePartyAccess;
  members: Record<string, 'co-owner' | 'guest'>;
  pieces: BasePlacedPiece[];
  nextUid: number;
}
export interface BaseActor { id?: unknown; inParty?: boolean }
export interface BaseWallet { kind: BaseCurrency; balance: number }
export interface BaseIntent {
  type: string;
  plotId?: string;
  pieceId?: string;
  uid?: number;
  x?: number;
  y?: number;
  rotation?: number;
  locked?: boolean;
  access?: string;
  partyAccess?: string;
  memberId?: string;
  role?: string;
}
export interface BaseContext {
  mode?: 'offline' | 'online';
  serverVerified?: boolean;
  now?: number;
  inCombat?: boolean;
  unlockedSettlementIds?: string[] | Set<string>;
  /** Morality/region till quoter (ported from 3D donor base-building
   *  till): quote = charge, display = debit. Absent = flat catalogue. */
  priceFor?: (base: number, side: 'buy' | 'sell', region: string) => number;
}

/** Settlement region a plot prices at (Dark plot = dark-region). */
export function basePlotRegion(plotId: string | null | undefined): string {
  const plot = BASE_PLOTS.find((row) => row.id === plotId);
  if (!plot) return 'centre';
  return plot.domain ?? (plot.id.includes('dark') ? 'dark-region' : 'centre');
}

export function emptyBase(): BaseState {
  return {
    version: BASE_VERSION, claim: null, tier: 1, locked: true,
    access: 'private', partyAccess: 'none', members: {}, pieces: [], nextUid: 1,
  };
}

export function basePieceCells(
  placed: Partial<BasePlacedPiece> | null | undefined,
): { x: number; y: number }[] | null {
  const def = basePieceById(placed?.pieceId);
  const x = cleanInt(placed?.x, -99, 99);
  const y = cleanInt(placed?.y, -99, 99);
  if (!def || x === null || y === null) return null;
  const rotated = placed?.rotation === 90;
  const width = rotated ? def.height : def.width;
  const height = rotated ? def.width : def.height;
  const cells: { x: number; y: number }[] = [];
  for (let cy = y; cy < y + height; cy += 1) {
    for (let cx = x; cx < x + width; cx += 1) cells.push({ x: cx, y: cy });
  }
  return cells;
}

// Corrupt/foreign state normalises fail-closed: an invalid claim voids the
// whole base; unknown/overlapping/out-of-grid pieces and forged fields
// (stats, balances, roles like 'admin') drop. Members never include the
// owner and are capped.
export function sanitizeBase(raw: unknown): BaseState {
  const state = emptyBase();
  if (!isRecord(raw)) return state;
  if (raw.claim === null || raw.claim === undefined) return state;
  if (!isRecord(raw.claim)) return state;
  const plot = basePlotById(raw.claim.plotId);
  const ownerId = cleanId(raw.claim.ownerId);
  if (!plot || !ownerId) return state;
  state.claim = {
    plotId: plot.id, ownerId,
    claimedAt: Number.isFinite(raw.claim.claimedAt) && (raw.claim.claimedAt as number) >= 0
      ? Math.floor(raw.claim.claimedAt as number) : 0,
  };
  state.tier = cleanInt(raw.tier, 1, 3) ?? 1;
  state.locked = raw.locked !== false;
  state.access = (BASE_ACCESS as readonly string[]).includes(raw.access as string)
    ? (raw.access as BaseAccess) : 'private';
  state.partyAccess = (BASE_PARTY_ACCESS as readonly string[]).includes(raw.partyAccess as string)
    ? (raw.partyAccess as BasePartyAccess) : 'none';
  if (isRecord(raw.members)) {
    for (const [id, role] of Object.entries(raw.members)) {
      if (Object.keys(state.members).length >= BASE_MAX_MEMBERS) break;
      if (!cleanId(id) || id === ownerId) continue;
      if (role !== 'co-owner' && role !== 'guest') continue;
      state.members[id] = role;
    }
  }
  const grid = baseGridForTier(state.tier);
  const taken = { floor: new Set<string>(), object: new Set<string>() };
  const uids = new Set<number>();
  let maxUid = 0;
  const list = Array.isArray(raw.pieces) ? raw.pieces.slice(0, BASE_MAX_PIECES) : [];
  const ordered = [...list].sort((a, b) => {
    const la = basePieceById(isRecord(a) ? a.pieceId : null)?.layer === 'floor' ? 0 : 1;
    const lb = basePieceById(isRecord(b) ? b.pieceId : null)?.layer === 'floor' ? 0 : 1;
    return la - lb;
  });
  for (const entry of ordered) {
    if (!isRecord(entry)) continue;
    const def = basePieceById(entry.pieceId);
    const uid = cleanInt(entry.uid, 1, 1000000);
    if (!def || uid === null || uids.has(uid)) continue;
    const tier = cleanInt(entry.tier, 1, 3) ?? 1;
    if (def.minTier > state.tier || tier > state.tier) continue;
    const placed: BasePlacedPiece = {
      uid, pieceId: def.id, x: entry.x as number, y: entry.y as number,
      rotation: entry.rotation === 90 ? 90 : 0, tier,
    };
    const cells = basePieceCells(placed);
    if (!cells || cells.some((c) => c.x < 0 || c.y < 0 || c.x >= grid.cols || c.y >= grid.rows)) continue;
    if (cells.some((c) => taken[def.layer].has(`${c.x},${c.y}`))) continue;
    if (def.category === 'furniture'
      && !cells.every((c) => taken.floor.has(`${c.x},${c.y}`))) continue;
    for (const c of cells) taken[def.layer].add(`${c.x},${c.y}`);
    uids.add(uid);
    maxUid = Math.max(maxUid, uid);
    state.pieces.push(placed);
  }
  state.pieces.sort((a, b) => a.uid - b.uid);
  const nextUid = cleanInt(raw.nextUid, 1, 1000001);
  state.nextUid = Math.max(nextUid ?? 1, maxUid + 1);
  return state;
}

export function isBaseClaimed(state: unknown): boolean {
  return sanitizeBase(state).claim !== null;
}

// Role resolution: owner > named member > party grant > visitor. An actor
// without a valid id is nobody (fail closed).
export function resolveBaseRole(state: unknown, actor: BaseActor | null | undefined): BaseRole | null {
  const safe = sanitizeBase(state);
  const id = cleanId(actor?.id);
  if (!safe.claim || !id) return null;
  if (id === safe.claim.ownerId) return 'owner';
  if (safe.members[id]) return safe.members[id];
  if (actor?.inParty === true && safe.partyAccess !== 'none') return safe.partyAccess;
  return 'visitor';
}

const ROLE_ACTIONS: Record<BaseRole, readonly BaseAction[]> = {
  owner: ['enter', 'build', 'demolish', 'upgrade', 'manage', 'abandon'],
  'co-owner': ['enter', 'build', 'demolish', 'upgrade'],
  guest: ['enter'],
  visitor: ['enter'],
};

export function canBaseAction(
  state: unknown, actor: BaseActor | null | undefined, action: string,
): boolean {
  const safe = sanitizeBase(state);
  if (!(BASE_ACTIONS as readonly string[]).includes(action)) return false;
  if (action === 'claim') return !safe.claim && cleanId(actor?.id) !== null;
  if (!safe.claim) return false;
  const role = resolveBaseRole(safe, actor);
  if (!role || !ROLE_ACTIONS[role].includes(action as BaseAction)) return false;
  if (action === 'enter') {
    if (role === 'owner' || role === 'co-owner') return true;
    if (safe.locked) return false;
    if (role === 'guest') return true;
    return safe.access === 'public'
      || (safe.access === 'party' && actor?.inParty === true);
  }
  return true;
}

// Placement validation/collision against the sanitised base. Returns a
// reason code or null. Furniture needs floor under every cell.
export function basePlacementError(
  state: unknown, pieceId: unknown, x: unknown, y: unknown, rotation: unknown = 0,
): string | null {
  const safe = sanitizeBase(state);
  if (!safe.claim) return 'unclaimed';
  const def = basePieceById(pieceId);
  if (!def) return 'unknown-piece';
  if (def.minTier > safe.tier) return 'tier-locked';
  if (safe.pieces.length >= BASE_MAX_PIECES) return 'plot-full';
  const cells = basePieceCells({
    pieceId: def.id, x: x as number, y: y as number,
    rotation: rotation === 90 ? 90 : 0,
  });
  if (!cells) return 'out-of-bounds';
  const grid = baseGridForTier(safe.tier);
  if (cells.some((c) => c.x < 0 || c.y < 0 || c.x >= grid.cols || c.y >= grid.rows)) {
    return 'out-of-bounds';
  }
  const taken = { floor: new Set<string>(), object: new Set<string>() };
  for (const placed of safe.pieces) {
    const layer = basePieceById(placed.pieceId)?.layer ?? 'object';
    for (const c of basePieceCells(placed) ?? []) taken[layer].add(`${c.x},${c.y}`);
  }
  if (cells.some((c) => taken[def.layer].has(`${c.x},${c.y}`))) return 'occupied';
  if (def.category === 'furniture'
    && !cells.every((c) => taken.floor.has(`${c.x},${c.y}`))) return 'needs-floor';
  return null;
}

// Solid object-layer cells, for movement collision in the world/panel.
export function baseCollisionCells(state: unknown): { x: number; y: number; uid: number }[] {
  const safe = sanitizeBase(state);
  const cells: { x: number; y: number; uid: number }[] = [];
  for (const placed of safe.pieces) {
    if (!basePieceById(placed.pieceId)?.solid) continue;
    for (const c of basePieceCells(placed) ?? []) cells.push({ ...c, uid: placed.uid });
  }
  return cells;
}

const priceOf = (cost: BaseCost | null, kind: BaseCurrency): number =>
  (cost ? cost[kind] : Number.POSITIVE_INFINITY);
const investedFactor = (tier: number): number => (tier === 3 ? 4 : tier === 2 ? 2 : 1);

function cleanWallet(wallet: unknown): BaseWallet | null {
  if (!isRecord(wallet)) return null;
  if (!(BASE_CURRENCIES as readonly string[]).includes(wallet.kind as string)) return null;
  if (!Number.isFinite(wallet.balance) || (wallet.balance as number) < 0) return null;
  return { kind: wallet.kind as BaseCurrency, balance: Math.floor(wallet.balance as number) };
}

const REASONS: Record<string, string> = {
  unclaimed: 'No house plot is claimed yet.',
  'already-claimed': 'A house plot is already claimed — abandon it before claiming another.',
  'unknown-plot': 'That plot does not exist.',
  'unknown-piece': 'That piece is not in the building catalogue.',
  'unknown-uid': 'That placed piece does not exist.',
  'tier-locked': 'That piece needs a higher plot tier.',
  'plot-full': 'The plot is full.',
  'out-of-bounds': 'It does not fit on the plot there.',
  occupied: 'Something already stands there.',
  'needs-floor': 'Furniture needs floorboards beneath every cell.',
  'floor-in-use': 'Something stands on that floor — demolish it first.',
  'max-tier': 'That is already at the highest tier.',
  'insufficient-funds': 'Not enough local currency for that.',
  'not-permitted': 'Your role on this plot does not allow that.',
  'invalid-actor': 'A valid player id is required.',
  'invalid-intent': 'That building request is not recognised.',
  'invalid-member': 'That member id or role is not valid.',
  'member-limit': 'The plot already has the maximum number of members.',
  'server-validation-required': 'Online building must be verified by the server first.',
  'settlement-locked': 'That settlement is not unlocked for travel yet.',
  'in-combat': 'You cannot travel home during combat.',
};

export interface BaseResult {
  ok: boolean;
  state: BaseState;
  wallet: BaseWallet | null;
  reason: string | null;
  charged: number;
  refunded: number;
  message: string;
}

function result(
  ok: boolean, state: BaseState, wallet: BaseWallet | null,
  reason: string | null = null, charged = 0, refunded = 0,
): BaseResult {
  return Object.freeze({
    ok, state, wallet, reason, charged, refunded,
    message: ok ? '' : (REASONS[reason ?? ''] ?? 'That cannot be done.'),
  });
}

// Packet a future server must re-validate from its own records. Carries no
// wallet, role or price claim — the server derives all three.
export function baseIntentForServer(state: unknown, intent: BaseIntent | null | undefined) {
  const safe = sanitizeBase(state);
  if (!intent || typeof intent.type !== 'string') return null;
  return Object.freeze({
    v: BASE_VERSION, type: intent.type,
    plotId: intent.plotId ?? safe.claim?.plotId ?? null,
    expectedOwnerId: safe.claim?.ownerId ?? null,
    pieceId: intent.pieceId ?? null, uid: intent.uid ?? null,
    x: intent.x ?? null, y: intent.y ?? null, rotation: intent.rotation ?? null,
    locked: intent.locked ?? null, access: intent.access ?? null,
    partyAccess: intent.partyAccess ?? null,
    memberId: intent.memberId ?? null, role: intent.role ?? null,
    requiresServerValidation: true as const,
  });
}

// Apply one building intent locally/offline. Pure: inputs never mutate, a
// refusal returns the sanitised state and wallet unchanged. Online mode
// fails closed unless context.serverVerified is true (the server, not the
// client, is the authority there). Wallet kind selects the price column.
export function applyBaseIntent(
  state: unknown, wallet: unknown, actor: BaseActor | null | undefined,
  intent: BaseIntent | null | undefined, context: BaseContext = {},
): BaseResult {
  const safe = sanitizeBase(state);
  const purse = cleanWallet(wallet);
  if (!purse) return result(false, safe, null, 'invalid-intent');
  if (!intent || typeof intent.type !== 'string') {
    return result(false, safe, purse, 'invalid-intent');
  }
  if (context?.mode === 'online' && context?.serverVerified !== true) {
    return result(false, safe, purse, 'server-validation-required');
  }
  const actorId = cleanId(actor?.id);
  if (!actorId) return result(false, safe, purse, 'invalid-actor');
  const charge = (amount: number): BaseWallet | null => (purse.balance >= amount
    ? { kind: purse.kind, balance: purse.balance - amount } : null);
  const till = (base: number, side: 'buy' | 'sell'): number => {
    if (!context?.priceFor) return base;
    const quoted = Math.floor(Number(context.priceFor(
      base, side, basePlotRegion(safe.claim?.plotId))));
    return Number.isFinite(quoted) && quoted >= 0 ? quoted : base;
  };
  const denied = (action: BaseAction): BaseResult | null => (canBaseAction(safe, actor, action)
    ? null
    : result(false, safe, purse, safe.claim ? 'not-permitted' : 'unclaimed'));

  switch (intent.type) {
    case 'claim': {
      const plot = basePlotById(intent.plotId);
      if (!plot) return result(false, safe, purse, 'unknown-plot');
      if (safe.claim) return result(false, safe, purse, 'already-claimed');
      const cost = context?.priceFor ? Math.floor(Number(context.priceFor(priceOf(plot.claimCost, purse.kind), 'buy', basePlotRegion(plot.id)))) || priceOf(plot.claimCost, purse.kind) : priceOf(plot.claimCost, purse.kind);
      const paid = charge(cost);
      if (!paid) return result(false, safe, purse, 'insufficient-funds');
      const next: BaseState = {
        ...emptyBase(),
        claim: {
          plotId: plot.id, ownerId: actorId,
          claimedAt: Number.isFinite(context?.now) && (context.now as number) >= 0
            ? Math.floor(context.now as number) : 0,
        },
      };
      return result(true, next, paid, null, cost, 0);
    }
    case 'abandon': {
      if (!safe.claim) return result(false, safe, purse, 'unclaimed');
      if (!canBaseAction(safe, actor, 'abandon')) {
        return result(false, safe, purse, 'not-permitted');
      }
      return result(true, emptyBase(), purse);
    }
    case 'place': {
      const refusal = denied('build');
      if (refusal) return refusal;
      const error = basePlacementError(safe, intent.pieceId, intent.x, intent.y, intent.rotation);
      if (error) return result(false, safe, purse, error);
      const def = basePieceById(intent.pieceId) as BasePieceDef;
      const cost = till(priceOf(def.cost, purse.kind), 'buy');
      const paid = charge(cost);
      if (!paid) return result(false, safe, purse, 'insufficient-funds');
      const placed: BasePlacedPiece = {
        uid: safe.nextUid, pieceId: def.id,
        x: intent.x as number, y: intent.y as number,
        rotation: intent.rotation === 90 ? 90 : 0, tier: 1,
      };
      return result(true, sanitizeBase({
        ...safe, pieces: [...safe.pieces, placed], nextUid: safe.nextUid + 1,
      }), paid, null, cost, 0);
    }
    case 'demolish': {
      const refusal = denied('demolish');
      if (refusal) return refusal;
      const placed = safe.pieces.find((p) => p.uid === intent.uid);
      if (!placed) return result(false, safe, purse, 'unknown-uid');
      const def = basePieceById(placed.pieceId) as BasePieceDef;
      if (def.layer === 'floor') {
        const cells = new Set((basePieceCells(placed) ?? []).map((c) => `${c.x},${c.y}`));
        const inUse = safe.pieces.some((other) => other.uid !== placed.uid
          && basePieceById(other.pieceId)?.category === 'furniture'
          && (basePieceCells(other) ?? []).some((c) => cells.has(`${c.x},${c.y}`)));
        if (inUse) return result(false, safe, purse, 'floor-in-use');
      }
      const refund = Math.floor(till(priceOf(def.cost, purse.kind), 'sell') * investedFactor(placed.tier) / 2);
      return result(true, sanitizeBase({
        ...safe, pieces: safe.pieces.filter((p) => p.uid !== placed.uid),
      }), { kind: purse.kind, balance: purse.balance + refund }, null, 0, refund);
    }
    case 'upgrade-piece': {
      const refusal = denied('upgrade');
      if (refusal) return refusal;
      const placed = safe.pieces.find((p) => p.uid === intent.uid);
      if (!placed) return result(false, safe, purse, 'unknown-uid');
      if (placed.tier >= 3) return result(false, safe, purse, 'max-tier');
      if (placed.tier + 1 > safe.tier) return result(false, safe, purse, 'tier-locked');
      const def = basePieceById(placed.pieceId) as BasePieceDef;
      const cost = till(priceOf(def.cost, purse.kind) * placed.tier, 'buy');
      const paid = charge(cost);
      if (!paid) return result(false, safe, purse, 'insufficient-funds');
      return result(true, sanitizeBase({
        ...safe,
        pieces: safe.pieces.map((p) => (p.uid === placed.uid ? { ...p, tier: p.tier + 1 } : p)),
      }), paid, null, cost, 0);
    }
    case 'upgrade-plot': {
      const refusal = denied('upgrade');
      if (refusal) return refusal;
      if (safe.tier >= 3) return result(false, safe, purse, 'max-tier');
      const cost = till(priceOf(baseGridForTier(safe.tier + 1).upgradeCost, purse.kind), 'buy');
      const paid = charge(cost);
      if (!paid) return result(false, safe, purse, 'insufficient-funds');
      return result(true, sanitizeBase({ ...safe, tier: safe.tier + 1 }), paid, null, cost, 0);
    }
    case 'set-lock':
    case 'set-access':
    case 'set-party-access':
    case 'set-member':
    case 'remove-member': {
      const refusal = denied('manage');
      if (refusal) return refusal;
      if (intent.type === 'set-lock') {
        if (typeof intent.locked !== 'boolean') return result(false, safe, purse, 'invalid-intent');
        return result(true, sanitizeBase({ ...safe, locked: intent.locked }), purse);
      }
      if (intent.type === 'set-access') {
        if (!(BASE_ACCESS as readonly string[]).includes(intent.access ?? '')) {
          return result(false, safe, purse, 'invalid-intent');
        }
        return result(true, sanitizeBase({ ...safe, access: intent.access as BaseAccess }), purse);
      }
      if (intent.type === 'set-party-access') {
        if (!(BASE_PARTY_ACCESS as readonly string[]).includes(intent.partyAccess ?? '')) {
          return result(false, safe, purse, 'invalid-intent');
        }
        return result(true, sanitizeBase({
          ...safe, partyAccess: intent.partyAccess as BasePartyAccess,
        }), purse);
      }
      const memberId = cleanId(intent.memberId);
      if (!memberId || memberId === safe.claim?.ownerId) {
        return result(false, safe, purse, 'invalid-member');
      }
      if (intent.type === 'remove-member') {
        const members = { ...safe.members };
        delete members[memberId];
        return result(true, sanitizeBase({ ...safe, members }), purse);
      }
      if (intent.role !== 'co-owner' && intent.role !== 'guest') {
        return result(false, safe, purse, 'invalid-member');
      }
      if (!safe.members[memberId]
        && Object.keys(safe.members).length >= BASE_MAX_MEMBERS) {
        return result(false, safe, purse, 'member-limit');
      }
      return result(true, sanitizeBase({
        ...safe, members: { ...safe.members, [memberId]: intent.role },
      }), purse);
    }
    default:
      return result(false, safe, purse, 'invalid-intent');
  }
}

export interface BaseHomeMarker {
  kind: 'home';
  glyph: '⌂';
  plotId: string;
  settlementId: string;
  label: string;
  domain: BasePlotDef['domain'];
  x: number;
  z: number;
}

// Minimap/world-map home marker for a claimed plot, else null. Coordinates
// are exact Blueprint A settlement anchors on the 9200 disc.
export function baseHomeMarker(state: unknown): BaseHomeMarker | null {
  const safe = sanitizeBase(state);
  if (!safe.claim) return null;
  const plot = basePlotById(safe.claim.plotId) as BasePlotDef;
  return Object.freeze({
    kind: 'home', glyph: '⌂', plotId: plot.id, settlementId: plot.settlementId,
    label: `Home — ${plot.label}`, domain: plot.domain, x: plot.x, z: plot.z,
  });
}

// Fast-travel-to-home plan. The incumbent minimap is display-only (no live
// fast travel), so this judges eligibility and names the destination; it
// never teleports. Fail-closed: unclaimed, no enter permission, locked
// settlement, combat, or unverified online mode all refuse. The centre
// settlement is always unlocked.
export function planFastTravelHome(
  state: unknown, actor: BaseActor | null | undefined, context: BaseContext = {},
) {
  const safe = sanitizeBase(state);
  const marker = baseHomeMarker(safe);
  const refuse = (reason: string) => Object.freeze({
    ok: false, reason, message: REASONS[reason] ?? 'Cannot travel home.',
    destination: null, marker, traversable: false as const,
    status: 'refused' as const,
  });
  if (!marker) return refuse('unclaimed');
  if (context?.mode === 'online' && context?.serverVerified !== true) {
    return refuse('server-validation-required');
  }
  if (context?.inCombat === true) return refuse('in-combat');
  if (!canBaseAction(safe, actor, 'enter')) return refuse('not-permitted');
  const unlocked = context?.unlockedSettlementIds instanceof Set
    ? context.unlockedSettlementIds
    : new Set(Array.isArray(context?.unlockedSettlementIds)
      ? context.unlockedSettlementIds : []);
  if (marker.settlementId !== 'centre' && !unlocked.has(marker.settlementId)) {
    return refuse('settlement-locked');
  }
  return Object.freeze({
    ok: true, reason: null as string | null, message: '',
    destination: Object.freeze({
      settlementId: marker.settlementId, plotId: marker.plotId,
      x: marker.x, z: marker.z,
    }),
    marker, traversable: false as const,
    status: 'eligible-runtime-not-approved' as const,
  });
}

export function baseSummary(state: unknown, actor: BaseActor | null = null): string {
  const safe = sanitizeBase(state);
  if (!safe.claim) return 'No house plot claimed';
  const plot = basePlotById(safe.claim.plotId) as BasePlotDef;
  const role = actor ? resolveBaseRole(safe, actor) : null;
  return `${plot.label} · tier ${safe.tier} · ${safe.pieces.length} built`
    + ` · ${safe.locked ? 'locked' : 'unlocked'} · ${safe.access}`
    + (role ? ` · you are ${role}` : '');
}

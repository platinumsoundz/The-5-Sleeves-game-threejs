#!/usr/bin/env node
// Base building checks (local): claim a house plot, build walls/floors/
// furniture/defences with Shard costs, placement validation/collision,
// upgrade tiers, owner/co-owner/guest/visitor permissions with lock and
// party access, fail-closed online intents, persistence inside the
// existing home-base save slot, minimap home marker + fast-travel plan,
// and the shared seeded design matching the 3D game when its checkout is
// beside this one. Credits never convert.
import { build } from 'esbuild';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-base-check-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/baseBuilding.ts';`,
  `export * from '${root}/src/game/homeBase.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

const OWNER = { id: 'ajaye' };
const shards = (balance) => ({ kind: 'shards', balance });

// Catalogue / canon
check(m.BASE_PLOTS.length === 6, 'six claimable settlement plots');
check(JSON.stringify(m.BASE_PLOTS.map((p) => [p.x, p.z]))
  === JSON.stringify([[0, 0], [0, -2300], [2188, -711], [1352, 1861], [-1352, 1861], [-2188, -711]]),
  'plots at exact Blueprint A settlement anchors (9200 disc)');
check(m.BASE_PLOTS.find((p) => p.id === 'plot-dark').domain === null,
  'Dark plot is a region, never a domain');
const categories = new Set(m.BASE_PIECES.map((p) => p.category));
check(['floor', 'wall', 'furniture', 'defence'].every((c) => categories.has(c)),
  'walls, floors, furniture and defences in the catalogue');
check(m.BASE_PIECES.every((p) => !/cipher/i.test(p.id + p.name)
  && !('damage' in p) && !('credits' in p.cost)),
  'no Cipher piece, defences nonlethal, credits never convert');

// Claim / abandon
let r = m.applyBaseIntent(m.emptyBase(), shards(100), OWNER,
  { type: 'claim', plotId: 'plot-centre' }, { mode: 'offline', now: 7 });
check(r.ok && r.charged === 20 && r.wallet.balance === 80, 'claim charges 20 Shards');
let state = r.state;
let wallet = r.wallet;
check(m.applyBaseIntent(state, wallet, OWNER,
  { type: 'claim', plotId: 'plot-wind' }, { mode: 'offline' }).reason === 'already-claimed',
  'one claim per player');
check(m.applyBaseIntent(m.emptyBase(), shards(1), OWNER,
  { type: 'claim', plotId: 'plot-centre' }, { mode: 'offline' }).reason === 'insufficient-funds',
  'claim refused when short of Shards');

// Build / collision / floor support
const intent = (actor, body) => {
  const out = m.applyBaseIntent(state, wallet, actor, body, { mode: 'offline' });
  if (out.ok) { state = out.state; wallet = out.wallet; }
  return out;
};
check(intent(OWNER, { type: 'place', pieceId: 'cot', x: 0, y: 0 }).reason === 'needs-floor',
  'furniture needs floor beneath');
check(intent(OWNER, { type: 'place', pieceId: 'rebind-floor', x: 0, y: 0 }).ok
  && intent(OWNER, { type: 'place', pieceId: 'rebind-floor', x: 1, y: 0 }).ok,
  'floors build for 1 Shard each');
check(intent(OWNER, { type: 'place', pieceId: 'cot', x: 0, y: 0 }).ok,
  'cot stands on the floor');
check(intent(OWNER, { type: 'place', pieceId: 'timber-wall', x: 0, y: 0 }).reason === 'occupied',
  'object-layer collision refuses overlap');
check(intent(OWNER, { type: 'place', pieceId: 'timber-wall', x: 6, y: 0 }).reason === 'out-of-bounds',
  'out-of-grid placement refuses');
check(intent(OWNER, { type: 'place', pieceId: 'stone-wall', x: 3, y: 3 }).reason === 'tier-locked',
  'tier-2 piece locked on a tier-1 plot');
check(m.baseCollisionCells(state).some((c) => c.x === 0 && c.y === 0),
  'solid furniture registers collision cells');
check(intent(OWNER, { type: 'demolish', uid: 1 }).reason === 'floor-in-use',
  'floor under furniture cannot be demolished');

// Upgrade tiers + demolish refund
check(intent(OWNER, { type: 'upgrade-piece', uid: 3 }).reason === 'tier-locked',
  'piece tier cannot pass plot tier');
const plotUp = intent(OWNER, { type: 'upgrade-plot' });
check(plotUp.ok && plotUp.charged === 30 && state.tier === 2, 'plot upgrade to tier 2 (30 Shards)');
check(intent(OWNER, { type: 'upgrade-piece', uid: 3 }).ok, 'piece upgrades within plot tier');
const demolished = intent(OWNER, { type: 'demolish', uid: 3 });
check(demolished.ok && demolished.refunded === 3, 'demolish refunds half the invested Shards');

// Permissions: roles, lock, access, party
intent(OWNER, { type: 'set-member', memberId: 'sensei', role: 'co-owner' });
intent(OWNER, { type: 'set-member', memberId: 'valerie', role: 'guest' });
check(m.resolveBaseRole(state, OWNER) === 'owner'
  && m.resolveBaseRole(state, { id: 'sensei' }) === 'co-owner'
  && m.resolveBaseRole(state, { id: 'valerie' }) === 'guest'
  && m.resolveBaseRole(state, { id: 'stranger' }) === 'visitor'
  && m.resolveBaseRole(state, {}) === null,
  'owner/co-owner/guest/visitor resolve, anonymous fails closed');
check(m.canBaseAction(state, { id: 'sensei' }, 'enter')
  && !m.canBaseAction(state, { id: 'valerie' }, 'enter')
  && !m.canBaseAction(state, { id: 'stranger' }, 'enter'),
  'locked door: owner/co-owner only');
check(intent({ id: 'sensei' }, { type: 'place', pieceId: 'barricade', x: 5, y: 4 }).ok,
  'co-owner can build defences');
check(intent({ id: 'sensei' }, { type: 'set-lock', locked: false }).reason === 'not-permitted',
  'co-owner cannot manage the lock');
check(intent({ id: 'valerie' }, { type: 'place', pieceId: 'timber-wall', x: 4, y: 4 }).reason
  === 'not-permitted', 'guest cannot build');
intent(OWNER, { type: 'set-lock', locked: false });
check(m.canBaseAction(state, { id: 'valerie' }, 'enter')
  && !m.canBaseAction(state, { id: 'stranger' }, 'enter'),
  'unlocked private: guest enters, visitor does not');
intent(OWNER, { type: 'set-access', access: 'public' });
check(m.canBaseAction(state, { id: 'stranger' }, 'enter'), 'public access admits visitors');
intent(OWNER, { type: 'set-party-access', partyAccess: 'guest' });
check(m.resolveBaseRole(state, { id: 'pal', inParty: true }) === 'guest'
  && m.resolveBaseRole(state, { id: 'pal' }) === 'visitor',
  'party access grants guest to party members only');

// Online fail-closed + server packet
check(m.applyBaseIntent(state, wallet, OWNER,
  { type: 'place', pieceId: 'timber-wall', x: 2, y: 2 }, { mode: 'online' }).reason
  === 'server-validation-required', 'online building fails closed unverified');
const packet = m.baseIntentForServer(state,
  { type: 'place', pieceId: 'timber-wall', x: 2, y: 2 });
check(packet.requiresServerValidation && packet.expectedOwnerId === 'ajaye'
  && !('balance' in packet), 'server packet carries no wallet/role trust');

// Sanitize forged state
const forged = m.sanitizeBase({
  ...state, credits: 999,
  members: { ajaye: 'co-owner', mallory: 'admin' },
  pieces: [{ uid: 1, pieceId: 'cipher-turret', x: 0, y: 0, rotation: 0, tier: 1 }],
});
check(!('credits' in forged) && Object.keys(forged.members).length === 0
  && forged.pieces.length === 0, 'forged credits/roles/pieces drop on sanitize');
check(m.sanitizeBase({ claim: { plotId: 'plot-moon', ownerId: 'x' } }).claim === null,
  'invalid claim voids the base');

// Persistence inside the existing home-base slot
const homeBase = { ...m.sanitizeHomeBase(null), base: state };
const roundTrip = m.sanitizeHomeBase(JSON.parse(JSON.stringify(homeBase)));
check(JSON.stringify(roundTrip.base) === JSON.stringify(m.sanitizeBase(state)),
  'base rides the home-base save slot and round-trips');
check(!('base' in m.sanitizeHomeBase(null)), 'legacy saves keep their old shape');
check(m.isHomeBaseSave(roundTrip), 'save-bundle validator accepts the base slot');
check(!m.isHomeBaseSave({ ...roundTrip, base: { pieces: new Array(500) } }),
  'save-bundle validator rejects oversized forged base');
const cleared = m.clearHomeBase(homeBase);
check(cleared.placements.length === 0 && cleared.base?.claim,
  'clearing the display plot never abandons the house');

// Marker + fast-travel plan
const marker = m.baseHomeMarker(state);
check(marker?.glyph === '⌂' && marker.x === 0 && marker.z === 0,
  'minimap home marker at the claimed settlement');
check(m.planFastTravelHome(state, OWNER, { mode: 'offline' }).ok,
  'centre home is travel-eligible (plan only)');
const wind = m.applyBaseIntent(m.emptyBase(), shards(100), OWNER,
  { type: 'claim', plotId: 'plot-wind' }, { mode: 'offline' }).state;
check(m.planFastTravelHome(wind, OWNER, {}).reason === 'settlement-locked',
  'fast travel home refuses a locked settlement');
check(m.planFastTravelHome(wind, OWNER,
  { unlockedSettlementIds: ['wind-settlement'], inCombat: true }).reason === 'in-combat',
  'fast travel home refuses in combat');
const plan = m.planFastTravelHome(wind, OWNER, { unlockedSettlementIds: ['wind-settlement'] });
check(plan.ok && plan.traversable === false, 'eligible plan still does not teleport');

// Wiring
const panel = readFileSync(join(root, 'src/components/HomeBase.tsx'), 'utf8');
const minimap = readFileSync(join(root, 'src/components/Minimap.tsx'), 'utf8');
const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
check(panel.includes('BaseBuildingSection') && panel.includes('applyBaseIntent'),
  'HomeBase panel wires claim/build/permissions');
check(minimap.includes('homeMarker') && minimap.includes('⌂'),
  'minimap disc shows the ⌂ home marker');
check(engine.includes('adjustShards'), 'engine Shard wallet bridge present');

// Shared seeded design identical to the 3D game, when beside this checkout.
const sibling = join(root, '..', '3d', 'src', 'base-building.js');
if (existsSync(sibling)) {
  const other = await import(pathToFileURL(sibling).href);
  check(JSON.stringify(other.BASE_PLOTS) === JSON.stringify(m.BASE_PLOTS),
    'plots identical to the 3D game');
  check(JSON.stringify(other.BASE_PIECES) === JSON.stringify(m.BASE_PIECES),
    'pieces/prices identical to the 3D game');
  check(JSON.stringify(other.BASE_PLOT_TIERS) === JSON.stringify(m.BASE_PLOT_TIERS),
    'plot tiers identical to the 3D game');
} else {
  console.log('skip - 3D checkout not beside this one; shared-design identity unchecked');
}

console.log(`\nbase building: ${n} checks passed`);

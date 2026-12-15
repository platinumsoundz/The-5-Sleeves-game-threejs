#!/usr/bin/env node
// Live-stations checks (2026-12-15): dungeon crystal order + exactly-once
// caches, camp hostile gate, shop-keeper hours/affordability, safe-zone
// heal + discovery, gated fast-travel judge, sector chapters VII-X
// (Water/Earth/Fire/Dark region) quest derivation, Korb/Oscar/Reegan
// companion actors + Lex panel/voice, 50/50 enterable buildings + tower ground floors.
// Pure rules headlessly + source assertions that engine/AI/UI consume
// them (no label-only wiring). Test-checked, not playtested.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-stations-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/liveStations.ts';`,
  `export { buildQuestChain, summariseQuestChain, invalidQuestAtlasIds } from '${root}/src/game/questChain.ts';`,
  `export { evaluateFastTravel } from '${root}/src/game/handoverSystems.ts';`,
  `export { SHOP_ITEMS } from '${root}/src/game/canon.ts';`,
  `export { BUILDING_ENTERABILITY_AUDIT, ENTERABLE_BUILDING_PLACEMENT_IDS } from '${root}/src/game/blueprintWorld.ts';`,
  `export * as actors from '${root}/src/game/companionActors.ts';`,
  `export * as npc from '${root}/src/game/npcStory.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// --- Fixtures mirroring blueprintWorld handle shapes -----------------------
const dungeon = {
  id: 'dungeon-water', label: 'Tideworn Grotto',
  loot: [
    { id: 'dungeon-water-loot-main', label: 'Tideworn Grotto Hoard', itemIds: ['med-pack'], position: { x: 10, z: 0 } },
    { id: 'dungeon-water-loot-side', label: 'Tideworn Grotto Cache', itemIds: ['energy-cell'], position: { x: -10, z: 0 } },
  ],
  puzzle: {
    id: 'dungeon-water-puzzle', label: 'Tideworn Grotto Crystal Order',
    hint: 'Press the crystals in banner order: blue, green, gold.',
    solution: ['dungeon-water-switch-b', 'dungeon-water-switch-a', 'dungeon-water-switch-c'],
    switchPositions: [{ x: 0, z: 5 }, { x: 5, z: 5 }, { x: 10, z: 5 }],
  },
};
const camp = {
  id: 'camp-water', label: 'Tide Raider Camp', centre: { x: 30, z: 30 }, radius: 8.6,
  loot: [{ id: 'camp-water-loot', label: 'Tide Raider Camp Spoils', itemIds: ['trauma-kit'], position: { x: 30, z: 30 } }],
};
const shop = {
  id: 'shop-water', label: 'Water Settlement Shop', keeperName: 'Rilldock Keeper',
  position: { x: 50, z: 50 }, stockItemIds: ['med-pack', 'gale-bracer'],
  hours: { opens: 7, closes: 21 },
};
const world = { dungeons: [dungeon], camps: [camp], shops: [shop] };
let state = m.emptyLiveStationsState();
check(state.discoveredSettlementIds.join() === 'training-yard'
  && state.fastTravelCount === 0, 'fresh state: only Training Yard discovered');

// --- Dungeon: main hoard sealed, side cache open, crystal order -----------
let action = m.nearestStation(state, world, { x: 10, z: 0 });
check(action?.kind === 'cache' && action.lockedReason?.includes('Sealed'),
  'main hoard prompt is sealed before the crystal order');
let claim = m.claimStationCache(state, dungeon.loot[0], action.lockedReason);
check(!claim.ok && claim.grantItemIds.length === 0 && claim.state === state,
  'sealed hoard claim grants nothing and does not consume the cache');
action = m.nearestStation(state, world, { x: -10, z: 0 });
check(action?.kind === 'cache' && action.lockedReason === null,
  'side cache is claimable on reaching it');
claim = m.claimStationCache(state, dungeon.loot[1], null);
check(claim.ok && claim.grantItemIds.join() === 'energy-cell',
  'side cache grants its canon item exactly once');
state = claim.state;
claim = m.claimStationCache(state, dungeon.loot[1], null);
check(!claim.ok && claim.grantItemIds.length === 0,
  'second claim of the same cache grants nothing (exactly-once)');
check(m.nearestStation(state, world, { x: -10, z: 0 }) === null,
  'claimed cache stops prompting');

let press = m.pressDungeonSwitch(state, dungeon, 'dungeon-water-switch-a');
check(!press.solved && press.reset, 'wrong first crystal (green before blue) resets');
state = press.state;
press = m.pressDungeonSwitch(state, dungeon, 'dungeon-water-switch-b');
check(!press.solved && !press.reset && press.message.includes('1 of 3'),
  'blue first holds');
state = press.state;
press = m.pressDungeonSwitch(state, dungeon, 'dungeon-water-switch-c');
check(press.reset, 'gold second resets the sequence');
state = press.state;
for (const id of dungeon.puzzle.solution) {
  press = m.pressDungeonSwitch(state, dungeon, id);
  state = press.state;
}
check(press.solved && m.dungeonHoardUnlocked(state, 'dungeon-water'),
  'blue-green-gold solves and unseals the hoard');
action = m.nearestStation(state, world, { x: 10, z: 0 });
check(action?.kind === 'cache' && action.lockedReason === null,
  'solved hoard prompt opens');
claim = m.claimStationCache(state, dungeon.loot[0], null);
check(claim.ok && claim.grantItemIds.join() === 'med-pack', 'hoard grants after solving');
state = claim.state;
press = m.pressDungeonSwitch(state, dungeon, 'dungeon-water-switch-b');
check(press.solved && press.message.includes('already solved'),
  're-pressing a solved puzzle is a no-op');
check(m.nearestStation(state, world, { x: 5, z: 5 }) === null,
  'solved crystals stop prompting');

// --- Camp gate --------------------------------------------------------------
action = m.nearestStation(state, world, { x: 30, z: 30 },
  { hostilesInCamp: () => true });
check(action?.kind === 'cache' && action.lockedReason?.includes('Hostiles hold'),
  'camp spoils locked while hostiles hold the ring');
action = m.nearestStation(state, world, { x: 30, z: 30 },
  { hostilesInCamp: () => false });
check(action?.kind === 'cache' && action.lockedReason === null,
  'camp spoils open once the ring is clear');

// --- Shop keeper --------------------------------------------------------------
let offer = m.shopKeeperOffer(shop, m.SHOP_ITEMS,
  { hour: 3, shards: 99, ownedUpgradeIds: [] });
check(!offer.ok && offer.reason === 'closed', 'keeper shut outside 7:00-21:00');
offer = m.shopKeeperOffer(shop, m.SHOP_ITEMS,
  { hour: 12, shards: 1, ownedUpgradeIds: [] });
check(!offer.ok && offer.reason === 'nothing-affordable'
  && offer.label.includes('never convert to credits'),
  'keeper refuses unaffordable stock, Shards never credits');
offer = m.shopKeeperOffer(shop, m.SHOP_ITEMS,
  { hour: 12, shards: 99, ownedUpgradeIds: [] });
check(offer.ok && offer.item.id === 'med-pack' && offer.item.cost === 2,
  'keeper offers first affordable stock at canon price');
offer = m.shopKeeperOffer({ ...shop, stockItemIds: ['gale-bracer'] }, m.SHOP_ITEMS,
  { hour: 12, shards: 99, ownedUpgradeIds: ['gale-bracer'] });
check(!offer.ok && offer.reason === 'sold-out',
  'owned upgrades are not re-sold');
check(m.shopOpenAtHour(7, shop.hours) && !m.shopOpenAtHour(21, shop.hours)
  && !m.shopOpenAtHour(Number.NaN, shop.hours),
  'shop hours boundary + forged hour shut');

// --- Safe zone + discovery ----------------------------------------------------
check(m.safeZoneHeal(50, 100, 1, true) === m.SAFE_ZONE_HEAL_PER_SECOND,
  'safe zone heals slowly inside the ring');
check(m.safeZoneHeal(50, 100, 1, false) === 0
  && m.safeZoneHeal(100, 100, 1, true) === 0
  && m.safeZoneHeal(99.5, 100, 10, true) === 0.5,
  'no heal outside / at full / past max');
let disc = m.discoverSettlement(state, 'settlement-water');
check(disc.discovered && disc.state.discoveredSettlementIds.includes('settlement-water'),
  'entering the Water ring records discovery');
state = disc.state;
disc = m.discoverSettlement(state, 'settlement-water');
check(!disc.discovered && disc.state === state, 'discovery is idempotent');

// --- Persistence round-trip + forged state ------------------------------------
const mem = new Map();
const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
check(m.saveLiveStations(storage, state), 'state saves');
const loaded = m.loadLiveStations(storage);
check(loaded.claimedCacheIds.length === 2 && loaded.solvedDungeonIds.length === 1
  && loaded.discoveredSettlementIds.includes('settlement-water'),
  'state round-trips through storage');
const forged = m.sanitizeLiveStationsState({
  claimedCacheIds: ['x', 'x', 42, ''], fastTravelCount: -5,
  discoveredSettlementIds: 'settlement-fire', puzzlePressed: { d: ['a', 'a'] },
});
check(forged.claimedCacheIds.join() === 'x' && forged.fastTravelCount === 0
  && forged.discoveredSettlementIds.join() === 'training-yard',
  'forged state sanitises fail-closed');

// --- Fast-travel judge (handoverSystems) --------------------------------------
const host = {
  firstTowerStabilised: false, discoveredIds: ['training-yard', 'settlement-water'],
  stabilisedTowerIds: [], originWaypointId: 'training-yard', cash: 99,
};
let decision = m.evaluateFastTravel(
  { destinationId: 'settlement-water', requestId: 't1' }, host);
check(!decision.ok && decision.reason.startsWith('locked'),
  'fast travel locked before the first tower');
decision = m.evaluateFastTravel(
  { destinationId: 'settlement-water', requestId: 't2' },
  { ...host, firstTowerStabilised: true });
check(decision.ok && decision.cost > 0, 'discovered settlement eligible after tower, fare charged');
decision = m.evaluateFastTravel(
  { destinationId: 'settlement-earth', requestId: 't3' },
  { ...host, firstTowerStabilised: true });
check(!decision.ok && decision.reason === 'settlement not discovered',
  'undiscovered settlement refused');
decision = m.evaluateFastTravel(
  { destinationId: 'settlement-water', requestId: 't4' },
  { ...host, firstTowerStabilised: true, inCombat: true });
check(!decision.ok && decision.reason.startsWith('channel interrupted'),
  'combat blocks travel');
decision = m.evaluateFastTravel(
  { destinationId: 'settlement-water', requestId: 't5' },
  { ...host, firstTowerStabilised: true, cash: 0 });
check(!decision.ok && decision.reason === 'insufficient cash',
  'fare must be covered in Shards');

// --- Water chapter VII ----------------------------------------------------------
const base = {
  wallRunDistance: 40, pylonsActivated: ['wind', 'water', 'earth', 'fire'],
  defeatedCount: 8, bossDefeated: true, towerStabilized: true,
  unlockedSkills: ['a', 'b', 'c'], skillPoints: 0,
};
let chain = m.buildQuestChain(base);
const water = chain.filter((q) => q.chapter?.startsWith('VII ·'));
check(water.length === 4 && water.every((q) => !q.completed),
  'Chapter VII exists (4 quests) and starts incomplete without counters');
check(m.invalidQuestAtlasIds(chain).length === 0,
  'every quest atlasId resolves (incl. Water chapter)');
chain = m.buildQuestChain({
  ...base, waterDiscovered: true, waterDungeonSolved: true,
  stationCachesClaimed: 2, fastTravelCount: 1,
});
check(chain.filter((q) => q.chapter?.startsWith('VII ·')).every((q) => q.completed),
  'Water chapter completes from real station counters');
check(m.summariseQuestChain(chain).active?.id === 'earth-arrive',
  'Chapter VII complete hands over to Chapter VIII (Earth)');
chain = m.buildQuestChain({
  ...base, towerStabilized: false, waterDiscovered: true,
  waterDungeonSolved: true, stationCachesClaimed: 9, fastTravelCount: 9,
});
check(chain.filter((q) => q.chapter?.startsWith('VII ·')).every((q) => !q.completed),
  'Water chapter cannot complete before the first tower (banked progress counts later)');
const progress = m.stationProgress(state);
check(progress.waterDiscovered && progress.waterDungeonSolved
  && progress.cachesClaimed === 2 && progress.stationCachesClaimed === 2,
  'stationProgress feeds the Water chapter counters (incl. stationCachesClaimed)');

// --- Chapters VIII-X: Earth / Fire / Dark region ------------------------------
const waterCounters = {
  waterDiscovered: true, waterDungeonSolved: true,
  stationCachesClaimed: 2, fastTravelCount: 1,
};
chain = m.buildQuestChain({ ...base, ...waterCounters });
for (const [prefix, label] of [['VIII', 'Earth'], ['IX', 'Fire'], ['X', 'Dark region']]) {
  const qs = chain.filter((q) => q.chapter?.startsWith(`${prefix} ·`));
  check(qs.length === 4 && qs.every((q) => !q.completed),
    `Chapter ${prefix} (${label}) exists (4 quests), incomplete without counters`);
}
check(m.invalidQuestAtlasIds(chain).length === 0,
  'every quest atlasId resolves (incl. Earth/Fire/Dark chapters)');
check(chain.length === 24, `sector chain is 24 quests I-X (got ${chain.length})`);
// Banked Earth progress does not complete VIII before VII.
chain = m.buildQuestChain({
  ...base, earthDiscovered: true, earthDungeonSolved: true,
  earthCachesClaimed: 2, fastTravelCount: 9,
});
check(chain.filter((q) => q.chapter?.startsWith('VIII ·')).every((q) => !q.completed),
  'Earth chapter cannot complete before the Tide Road (banked progress counts later)');
const earthCounters = {
  earthDiscovered: true, earthDungeonSolved: true,
  earthCachesClaimed: 2, fastTravelCount: 2,
};
chain = m.buildQuestChain({ ...base, ...waterCounters, ...earthCounters });
check(chain.filter((q) => q.chapter?.startsWith('VIII ·')).every((q) => q.completed)
  && m.summariseQuestChain(chain).active?.id === 'fire-arrive',
  'Earth chapter completes from real counters, hands over to Fire');
const fireCounters = {
  fireDiscovered: true, fireDungeonSolved: true,
  fireCachesClaimed: 2, fastTravelCount: 3,
};
chain = m.buildQuestChain({ ...base, ...waterCounters, ...earthCounters, ...fireCounters });
check(chain.filter((q) => q.chapter?.startsWith('IX ·')).every((q) => q.completed)
  && m.summariseQuestChain(chain).active?.id === 'dark-arrive',
  'Fire chapter completes from real counters, hands over to Dark region');
const darkCounters = {
  darkDiscovered: true, darkDungeonSolved: true,
  darkCachesClaimed: 2, fastTravelCount: 4,
};
chain = m.buildQuestChain({
  ...base, ...waterCounters, ...earthCounters, ...fireCounters, ...darkCounters,
});
check(chain.filter((q) => q.chapter?.startsWith('X ·')).every((q) => q.completed)
  && m.summariseQuestChain(chain).active === null
  && m.summariseQuestChain(chain).completed === 24,
  'Dark region chapter completes the 24-quest sector chain');
const darkCopy = chain.filter((q) => q.chapter?.startsWith('X ·'))
  .map((q) => `${q.title} ${q.description} ${q.hint}`).join(' ');
check(darkCopy.includes('not a domain') && darkCopy.includes('nothing here to select')
  && !/select (the )?Dark|Dark domain unlock|Dark Sleeve unlocked/i.test(darkCopy),
  'canon: Dark chapter never makes Dark a domain/selectable/unlock');
check(chain.every((q) => !q.rewardLabel || q.rewardLabel.includes('display only')),
  'all sector chapter rewards display-only commendations');
// Region cache counters derive from real cache ids.
const regionState = m.sanitizeLiveStationsState({
  claimedCacheIds: ['dungeon-earth-loot-main', 'camp-earth-loot',
    'dungeon-fire-loot-side', 'camp-dark-loot', 'dungeon-water-loot-main'],
  solvedDungeonIds: ['dungeon-earth', 'dungeon-fire', 'dungeon-dark'],
  discoveredSettlementIds: ['training-yard', 'settlement-earth',
    'settlement-fire', 'settlement-dark'],
  fastTravelCount: 4,
});
const rp = m.stationProgress(regionState);
check(rp.earthDiscovered && rp.fireDiscovered && rp.darkDiscovered
  && rp.earthDungeonSolved && rp.fireDungeonSolved && rp.darkDungeonSolved
  && rp.earthCachesClaimed === 2 && rp.fireCachesClaimed === 1
  && rp.darkCachesClaimed === 1,
  'stationProgress derives Earth/Fire/Dark counters from cache/dungeon/discovery ids');
// Companion actor gates + Lex panel/voice.
const oscar = m.actors.companionActorDef('oscar');
const reegan = m.actors.companionActorDef('reegan');
check(oscar.domain === 'earth' && oscar.debutSettlementId === 'settlement-earth'
  && reegan.domain === 'fire' && reegan.debutSettlementId === 'settlement-fire',
  'Oscar=Earth / Reegan=Fire actor debuts at their settlements');
check(!m.actors.companionActorActive(oscar,
    { towerStabilized: true, discoveredSettlementIds: ['training-yard'] })
  && m.actors.companionActorActive(oscar,
    { towerStabilized: true, discoveredSettlementIds: ['settlement-earth'] })
  && !m.actors.companionActorActive(reegan,
    { towerStabilized: false, discoveredSettlementIds: ['settlement-fire'] })
  && m.actors.companionActorActive(reegan,
    { towerStabilized: true, discoveredSettlementIds: ['settlement-fire'] }),
  'actors gated on Tower 01 + physical debut-settlement discovery');
check(m.actors.LEX_PRESENCE.actor === false && m.actors.LEX_PRESENCE.panelOnly === true
  && m.actors.companionActorDef('lex') === null
  && m.actors.LEX_PRESENCE.darkRegionVoice.includes('not a fifth domain'),
  'canon: Lex panel/voice only, no actor rig, Dark not a domain');
check(m.actors.COMPANION_ACTORS.every((a) => ['wind', 'earth', 'fire'].includes(a.domain)),
  'canon: actor domains are Wind/Earth/Fire only (no Dark/Cipher)');
// Story-panel region chapters are playable and wired to quest ids.
const regionChapters = Object.fromEntries(
  m.npc.REGION_CHAPTERS.map((c) => [c.id, c]));
check(regionChapters['chapter-earth'].questIds.join()
    === 'earth-arrive,earth-cave,earth-caches,earth-return'
  && regionChapters['chapter-fire'].questIds.length === 4
  && regionChapters['chapter-dark'].questIds.length === 4
  && regionChapters['chapter-dark'].domain === null
  && regionChapters['chapter-water'].questIds.length === 4,
  'npcStory region chapters playable VII-X, Dark domain null');
check(m.npc.chapterStatus(regionChapters['chapter-earth'],
    { completedQuestIds: [], towerStabilized: false }) === 'locked-preview'
  && m.npc.chapterStatus(regionChapters['chapter-earth'],
    { completedQuestIds: regionChapters['chapter-earth'].questIds, towerStabilized: true }) === 'complete',
  'chapter status locked pre-tower, complete from quest ids');

// --- Buildings ------------------------------------------------------------------
check(m.BUILDING_ENTERABILITY_AUDIT.enterableInPlace === 50
  && m.BUILDING_ENTERABILITY_AUDIT.solidSceneryBuildings === 0
  && m.BUILDING_ENTERABILITY_AUDIT.towerGroundFloorsEnterable === 5
  && m.BUILDING_ENTERABILITY_AUDIT.towerUpperFloorsEnterable === 15
  && m.BUILDING_ENTERABILITY_AUDIT.towerCrownHatchesSealed === 5,
  '50/50 buildings enterable, 0 scenery, 5 tower ground floors + 15 landings, hatches sealed');
check(m.ENTERABLE_BUILDING_PLACEMENT_IDS.includes('water-house-9')
  && m.ENTERABLE_BUILDING_PLACEMENT_IDS.includes('water-house-0')
  && m.ENTERABLE_BUILDING_PLACEMENT_IDS.includes('water-shop-1'),
  'Water ring completed (houses + shop enterable)');
check(['earth-forge-2', 'earth-infirmary-3', 'earth-archive-4',
  'earth-lodge-5', 'earth-atelier-6', 'earth-stable-8',
  'earth-house-9', 'earth-house-0', 'earth-shop-1']
  .every((id) => m.ENTERABLE_BUILDING_PLACEMENT_IDS.includes(id))
  && m.ENTERABLE_BUILDING_PLACEMENT_IDS.length === 50,
  'Earth ring completed (50 total after Fire/Dark rings)');
check(['fire-forge-2', 'fire-infirmary-3', 'fire-archive-4',
  'fire-lodge-5', 'fire-atelier-6', 'fire-stable-8',
  'fire-house-9', 'fire-house-0', 'fire-shop-1',
  'dark-forge-2', 'dark-infirmary-3', 'dark-archive-4',
  'dark-lodge-5', 'dark-atelier-6', 'dark-stable-8',
  'dark-house-9', 'dark-house-0', 'dark-shop-1']
  .every((id) => m.ENTERABLE_BUILDING_PLACEMENT_IDS.includes(id)),
  'Fire + Dark-region rings completed (18 more enterable, 50/50)');

// --- Source wiring assertions -----------------------------------------------------
const engine = src('src/game/FiveSleevesEngine.ts');
for (const needle of [
  'performStationInteract', 'nearestStation(', 'claimStationCache(',
  'pressDungeonSwitch(', 'shopKeeperOffer(', 'this.buyShopItem(offer.item.id)',
  'executeFastTravel', 'evaluateFastTravel(', 'updateSafeZone',
  'discoverSettlement(', 'safeZoneHeal(', 'playerInSafeZone',
  'updateKorb', 'updateSectorActors', 'companionActorActive(',
  'LEX_PRESENCE.darkRegionVoice', 'sectorActorSnapshots()',
  'companionRuntimeIntent(', 'reviveCompanion(',
  'awardCompanionXp(', 'stationProgress(this.liveStations)',
  'usableTowerStaging()', 'tower-staging', 'tower-landing', 'groundFloor.radius',
  'usableTowerStation(', 'towerStationMessage(',
]) {
  check(engine.includes(needle), `engine consumes ${needle}`);
}
check(engine.includes("this.stats.towerStabilized")
  && engine.includes("'korb-companion'"),
  'Korb actor gated on first tower, rig built in-world');
check(engine.includes('`${actor.def.id}-companion`')
  && !engine.includes("'lex-companion'"),
  'Oscar/Reegan rigs built in-world; no Lex actor rig');
const hud = src('src/components/StoryHUD.tsx');
check(hud.includes('interactPromptLabel(') && hud.includes('Sector Chapters'),
  'HUD universal prompt glyphs + sector chapter quest card');
const panel = src('src/components/FieldSystemsPanel.tsx');
check(panel.includes('companionPresenceLabel(id)'),
  'Field Systems party panel shows actor/panel-only presence');
const ai = src('src/game/aiHandler.ts');
check(ai.includes('playerInSafeZone') && ai.includes('!ctx.playerInSafeZone && distToPlayer < aggroRadius'),
  'AI blocks enemy aggro inside safe zones');
const map = src('src/components/WorldMapModal.tsx');
check(map.includes('onFastTravel') && map.includes('undiscovered — walk the road first')
  && !map.includes('travel itself is not enabled'),
  'World Map executes gated fast travel, stale locked copy gone');
const app = src('src/App.tsx');
check(app.includes('executeFastTravel') && app.includes('fastTravelView()'),
  'App threads fast travel engine <-> map');
check(!engine.includes('paidBalance') && src('src/game/liveStations.ts').includes('never convert to credits'),
  'no paid-balance path in stations/travel');

console.log(`\n${n}/${n} live-stations checks passed`);

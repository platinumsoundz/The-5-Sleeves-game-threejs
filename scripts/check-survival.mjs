#!/usr/bin/env node
// Hunger/thirst/scent checks (local): shared survival design with the 3D
// game — same seed, items, rates and source layout. Pinned seeded values
// below match 3d/test/survival.test.js so the two games cannot drift.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-survival-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/survival.ts';`,
  `export { SHOP_ITEMS } from '${root}/src/game/canon.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// Identically seeded shared design (pinned against the 3D game).
check(m.SURVIVAL_SEED === 20261214, 'shared survival seed');
check(m.SURVIVAL_SOURCES.length === 18, '18 seeded forage/water sources');
const first = m.SURVIVAL_SOURCES[0];
check(first.id === 'centre-well' && first.u.toFixed(4) === '-0.0105'
  && first.v.toFixed(4) === '0.6482', 'first seeded source pinned (centre-well)');
const last = m.SURVIVAL_SOURCES.at(-1);
check(last.id === 'dark-forage-2' && last.u.toFixed(4) === '-0.7060'
  && last.v.toFixed(4) === '-0.3605', 'last seeded source pinned (dark-forage-2)');
check(JSON.stringify(m.generateSurvivalSources()) === JSON.stringify(m.SURVIVAL_SOURCES),
  'source generation deterministic');
const kinds = [...new Set(m.SURVIVAL_SOURCES.map((s) => s.kind))].sort().join();
check(kinds === 'forage,pond,spring,well', 'forage + wells/ponds/spring sources');
check(m.SURVIVAL_SOURCES.every((s) => !('domain' in s)),
  'Dark source region carries no domain (Dark is not a domain)');

// Items in the shop, priced in in-game Shards only.
for (const item of m.SURVIVAL_ITEMS) {
  const shop = m.SHOP_ITEMS.find((row) => row.id === item.id);
  check(Boolean(shop) && shop.cost === item.priceShards && shop.kind === 'consumable',
    `shop sells ${item.id} for ${item.priceShards} Shards`);
}

// Depletion, debuffs, consume.
const state = m.emptySurvival();
check(state.hunger === 85 && state.thirst === 85
  && state.items['trail-rations'] === 2 && state.items['water-flask'] === 2,
  'starting meters and supplies');
m.tickSurvival(state, 60, { activity: 1 });
check(state.thirst < state.hunger && state.hunger < 85,
  'thirst depletes faster than hunger under exertion');
state.hunger = 0; state.thirst = 0;
const debuffs = m.survivalDebuffs(state);
check(debuffs.label === 'Starving' && debuffs.speedMultiplier < 1
  && debuffs.staminaRegenMultiplier < 1 && debuffs.hpDrainPerSecond > 0,
  'empty meters debuff speed/stamina and drain HP');
check(m.consumeSurvivalItem(state, 'trail-rations').used && state.hunger === 48,
  'eating restores hunger');
state.thirst = 100;
check(!m.consumeSurvivalItem(state, 'water-flask').used
  && state.items['water-flask'] === 2, 'drinking at full thirst keeps the flask');

// Sources harvest + cooldown.
const field = m.emptySurvival();
field.thirst = 20;
const well = m.harvestSurvivalSource(field, 'centre-well');
check(well.harvested && field.thirst === 75 && field.items['water-flask'] === 3,
  'well: drink + refill flask');
check(m.harvestSurvivalSource(field, 'centre-well').reason === 'regrowing',
  'source cooldown after harvest');

// Scent: wind direction, weather, mask, trail.
const wind = m.windAt(0, 'clear');
check(wind.compass === 'SE', 'deterministic wind at t=0 blows SE');
const strongWind = { ...wind, strength: 0.9 };
const downwind = m.scentDetection({
  enemy: { x: wind.x * 14, z: wind.z * 14 }, player: { x: 0, z: 0 },
  scentStrength: 0.9, wind: strongWind,
});
const upwind = m.scentDetection({
  enemy: { x: -wind.x * 14, z: -wind.z * 14 }, player: { x: 0, z: 0 },
  scentStrength: 0.9, wind: strongWind,
});
check(downwind.detected && downwind.via === 'direct' && !upwind.detected,
  'enemies catch scent downwind, not upwind');
check(m.weatherScentFactor('rain') < m.weatherScentFactor('clear')
  && m.weatherScentFactor('fog') >= 1,
  'rain washes scent away; fog does not');
const masked = m.emptySurvival();
const plain = m.playerScentStrength(masked, 1);
masked.scentMaskSeconds = 60;
check(m.playerScentStrength(masked, 1) < plain * 0.4
  && m.scentHudModel(masked, {}).level === 'masked', 'herb mask cuts scent');
m.emitScentTrail(masked, { x: 5, z: 5 }, 1);
const tracked = m.scentDetection({
  enemy: { x: 6, z: 5 }, player: { x: 80, z: 80 },
  trail: masked.trail, scentStrength: 0.5, wind,
});
check(tracked.detected && tracked.via === 'trail', 'fresh trail gives tracking target');

// Persistence sanitisation.
const forged = m.sanitizeSurvival({
  hunger: 9999, thirst: -5, items: { 'trail-rations': 500, bogus: 3 },
  cooldowns: { 'centre-well': 99999, bogus: 1 },
});
check(forged.hunger === 100 && forged.thirst === 0
  && forged.items['trail-rations'] === 99 && !('bogus' in forged.items)
  && forged.cooldowns['centre-well'] === 180,
  'forged survival save values sanitised');
check(!('trail' in m.survivalSnapshot(masked)), 'scent trail never persisted');

// Wiring present in engine, AI, HUD and shop.
const engine = src('src/game/FiveSleevesEngine.ts');
check(engine.includes('tickSurvival(this.survival') && engine.includes('emitScentTrail')
  && engine.includes('nearestSurvivalSource') && engine.includes('survivalSnapshot(this.survival)')
  && engine.includes('sanitizeSurvival(save.survival)'),
  'engine ticks, trails, harvests and persists survival');
check(src('src/game/aiHandler.ts').includes('scentDetection'),
  'enemy AI detection modified by scent/wind/weather');
const hud = src('src/components/StoryHUD.tsx');
check(hud.includes('stats.hunger') && hud.includes('stats.thirst')
  && hud.includes('stats.scentLabel'), 'HUD hunger/thirst meters + scent indicator');
check(src('src/components/ShopInventoryModal.tsx').includes('SURVIVAL_ITEMS'),
  'shop shows food/water/scent supplies');

console.log(`\n${n} survival checks passed.`);

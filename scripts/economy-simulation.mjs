#!/usr/bin/env node
// Economy simulation for the shared Sleeves balance (src/game/economy.ts,
// mirrored in The-5-Sleeves-3D). Prints the XP curve, one-time authored
// income, time-to-afford per price tier and the stamina budget.
// Run: node scripts/economy-simulation.mjs
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-economy-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/economy.ts';`,
  `export * from '${root}/src/game/canon.ts';`,
  `export * from '${root}/src/game/survival.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
const { ECONOMY } = m;

// Enemy XP and placed Shards live in the world builder; read, don't copy.
const world = readFileSync(join(root, 'src/game/worldBuilder.ts'), 'utf8');
const enemyXp = [...world.matchAll(/xp: (\d+), tint:/g)].map(match => Number(match[1]));
const placedShards = (world.match(/new THREE\.Vector3\([^)]*\),/g) || []).length
  && [...world.matchAll(/coinSpots = \[([\s\S]*?)\];/g)][0][1]
    .split('Vector3').length - 1;

// One-time authored income: placed Shards (1 + 10 XP each), 6 crates
// (2 Shards + 60 XP), 4 pylons (2 Shards + 60 XP + 1 SP), tower 150 XP,
// boss 240 XP + 5 Shards + 2 SP (inside enemyXp), enemy drops 1 Shard
// each, wall-run mastery 60 XP. Two crates also grant a skill point.
const oneTimeXp = placedShards * 10 + 6 * 60 + 4 * 60 + 150
  + enemyXp.reduce((a, b) => a + b, 0) + 60;
const oneTimeShards = placedShards + 6 * 2 + 4 * 2 + 5 + (enemyXp.length - 1);
const bonusSkillPoints = 4 + 2 + 2;

console.log('XP curve (shared): level -> next, cumulative, encounters@60XP');
for (let level = 1; level < ECONOMY.maxLevel; level += 1) {
  console.log(`  L${level}->${level + 1}: ${m.xpForNextLevel(level)} XP`
    + ` (cum ${m.cumulativeXpForLevel(level + 1)},`
    + ` ${(m.xpForNextLevel(level) / ECONOMY.payouts.encounterXp).toFixed(1)} encounters)`);
}
console.log(`One-time authored income: ${oneTimeXp} XP, ${oneTimeShards} Shards`
  + ` (placed ${placedShards}, crates 12, pylons 8, boss 5, enemy drops ${enemyXp.length - 1})`);

const upgrades = m.SHOP_ITEMS.filter(item => item.kind === 'upgrade');
const consumables = m.SHOP_ITEMS.filter(item => item.kind === 'consumable');
const skillSink = m.SKILL_TREE.reduce((n, node) => n + node.cost, 0);
const moduleSink = m.MODULE_LIST.reduce((n, mod) => n + mod.cost, 0);
const sim = m.simulateEconomy({
  oneTimeXp,
  oneTimeCurrency: oneTimeShards,
  encounterCurrency: ECONOMY.payouts.encounterShards,
  bonusSkillPoints,
  prices: upgrades.map(item => item.cost),
});
console.log(`Level reached on one-time income: ${sim.levelReached}`
  + ` (${sim.xpIntoLevel}/${sim.xpToNext} XP into next),`
  + ` skill points earned ${sim.skillPointsEarned}`
  + ` vs sink ${skillSink + moduleSink} (skills ${skillSink} + modules ${moduleSink})`);
upgrades.forEach((item, index) => {
  console.log(`  ${item.id} (${item.rarity}) ${item.cost} Shards`
    + ` = ${sim.timeToAfford[index].encounters.toFixed(1)} encounters`);
});
console.log(`Upgrade catalogue total: ${upgrades.reduce((n, i) => n + i.cost, 0)} Shards`
  + ` vs one-time income ${oneTimeShards}; consumables ${Math.min(...consumables.map(i => i.cost))}`
  + `-${Math.max(...consumables.map(i => i.cost))} Shards.`);
console.log(`Survival consumables: ${m.SURVIVAL_ITEMS
  .map(item => `${item.id} ${item.priceScrap} scrap/${item.priceShards} Shards`).join(', ')}`);
console.log(`Stamina at L${sim.levelReached}: sprint ${sim.stamina.sprintSeconds.toFixed(1)}s,`
  + ` ${sim.stamina.dodges.toFixed(1)} dashes, ${sim.stamina.jumps.toFixed(1)} light actions,`
  + ` ${sim.stamina.signatures.toFixed(1)} signatures, refill ${sim.stamina.refillSeconds.toFixed(1)}s`);
console.log('Currencies are in-game only and never convert to credits or any paid balance.');

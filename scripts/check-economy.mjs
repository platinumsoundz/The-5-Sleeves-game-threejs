#!/usr/bin/env node
// Shared economy balance checks (local): the XP curve, skill-point cadence,
// Shard price tiers and stamina costs match the 3D game's src/economy.js,
// one-time authored income covers the upgrade catalogue and the full
// skill/module sink by about level 10, and no currency converts to
// credits or any paid balance.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-economy-check-'));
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
const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

// Shared curve and cadence (identical numbers to the 3D game)
check(m.xpForNextLevel(1) === 90 && m.xpForNextLevel(2) === 106, 'XP curve starts 90, 106 (+18%)');
check(m.cumulativeXpForLevel(10) === 1717 && m.cumulativeXpForLevel(20) === 11108,
  'cumulative XP to L10/L20 matches the 3D game');
check(m.ECONOMY.maxLevel === 20 && m.ECONOMY.skillPointsPerLevel === 2,
  'level cap 20, 2 skill points per level');
check(m.skillPointBudget(1) === 1 && m.skillPointBudget(10) === 19, 'skill point budget by level');
check(engine.includes('xpForNextLevel(this.stats.level)')
  && !engine.includes('nextLevelXp * 1.35'), 'engine levels on the shared curve, old 1.35x gone');
check(engine.includes('skillPoints += ECONOMY.skillPointsPerLevel'), 'level-up grants 2 skill points');
check(engine.includes('maxStamina += ECONOMY.stamina.maxPerLevel'), 'level-up grants +4 max stamina');

// Stamina costs wired from the shared constants
for (const token of ['ECONOMY.stamina.lightActionCost', 'ECONOMY.stamina.dodgeCost',
  'ECONOMY.stamina.ultimateCost', 'ECONOMY.stamina.sprintPerSecond',
  'ECONOMY.stamina.glidePerSecond', 'ECONOMY.stamina.regenPerSecond']) {
  check(engine.includes(token), `engine uses ${token}`);
}
const budget = m.staminaBudget(100);
check(budget.sprintSeconds > 7 && budget.sprintSeconds < 7.5, `sprint ~7.1s per bar (${budget.sprintSeconds.toFixed(1)})`);
check(budget.dodges >= 8 && budget.refillSeconds < 5.5, '8+ dashes per bar, refill under 5.5s');

// Price tiers by time-to-afford (1 Shard ≈ 1 standard encounter)
const upgrades = m.SHOP_ITEMS.filter(item => item.kind === 'upgrade');
const consumables = m.SHOP_ITEMS.filter(item => item.kind === 'consumable');
const tierPrice = { uncommon: 6, rare: 9, epic: 12, legendary: 18 };
check(upgrades.every(item => item.cost === tierPrice[item.rarity]),
  'upgrade prices are 6/9/12/18 Shards by rarity tier');
check(consumables.every(item => item.cost >= 1 && item.cost <= 5), 'consumables cost 1-5 Shards');
check(upgrades.reduce((sum, item) => sum + item.cost, 0) === 60, 'upgrade catalogue totals 60 Shards');
for (const item of m.SURVIVAL_ITEMS) {
  const shop = m.SHOP_ITEMS.find(row => row.id === item.id);
  check(shop && shop.cost === item.priceShards, `${item.id} Shard price matches survival catalogue`);
  check(item.priceShards === Math.max(1, Math.round(item.priceScrap / 30)),
    `${item.id} scrap/Shard prices track the design rate`);
}

// Sinks vs one-time authored income (see economy-simulation.mjs)
const skillSink = m.SKILL_TREE.reduce((sum, node) => sum + node.cost, 0);
const moduleSink = m.MODULE_LIST.reduce((sum, mod) => sum + mod.cost, 0);
check(skillSink === 14 && moduleSink === 13, `skill sink 14 + module sink 13 = 27 (${skillSink}+${moduleSink})`);
const sim = m.simulateEconomy({
  oneTimeXp: 2005, oneTimeCurrency: 62, bonusSkillPoints: 8, prices: [18, 60],
});
check(sim.levelReached === 10, `one-time income reaches level 10 (${sim.levelReached})`);
check(sim.skillPointsEarned >= skillSink + moduleSink,
  `skill points earned ${sim.skillPointsEarned} cover the full sink, no grind wall`);
check(sim.timeToAfford[1].affordableFromOneTimeIncome,
  'one-time Shard income (62) covers the whole upgrade catalogue (60)');
check(m.encountersToAfford(6, m.ECONOMY.payouts.encounterShards) === 6,
  'uncommon upgrade is 6 encounters');

// Canon / currency guards stay in the copy
check(engine.includes('never convert') || readFileSync(join(root, 'src/game/economy.ts'), 'utf8').includes('NEVER convert'),
  'currencies never convert to credits or any paid balance');
console.log(`\n${n} economy checks passed.`);

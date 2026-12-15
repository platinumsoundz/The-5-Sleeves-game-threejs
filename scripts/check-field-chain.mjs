#!/usr/bin/env node
// Field-chain completion checks: derived field achievements (fishing +
// gathering progression link), bait in crate bonus loot (obtain route
// beyond the shop), and the touch FISH button. Display-only rewards;
// credits never convert; canon held.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-field-chain-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/fieldAchievements.ts';`,
  `export { CRATE_BONUS_LOOT, rollCrateBonusLoot } from '${root}/src/game/crafting.ts';`,
  `export { BAIT_ITEMS, FISH_SPECIES, emptyFieldTools } from '${root}/src/game/fieldTools.ts';`,
  `export { emptyGathering } from '${root}/src/game/gathering.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// Achievements: fresh save, nothing unlocked, next is First Cast.
const fresh = m.fieldAchievements({ fieldTools: m.emptyFieldTools(), gathering: m.emptyGathering() });
check(fresh.total === 10 && fresh.unlocked === 0 && fresh.percent === 0
  && fresh.next.id === 'first-cast', 'fresh save: 0/10, next First Cast');
check(m.fieldAchievements().total === 10 && m.fieldAchievements(null).unlocked === 0,
  'missing/null input is a clean 0/10, never a crash');
check(JSON.stringify(m.FIELD_ACHIEVEMENT_IDS) === JSON.stringify([
  'first-cast', 'stillwater-hand', 'stillwater-codex', 'field-cook',
  'first-dig', 'first-harvest', 'road-gardener', 'field-gatherer',
  'first-craft', 'road-smith']), 'achievement catalogue pinned (fish names mirror 3D)');

// Progress derives from existing counters only, clamped at target.
const mid = m.fieldAchievements({
  fieldTools: { totalCaught: 12, totalCooked: 5, caughtSpecies: ['mistglass-minnow', 'lantern-perch', 'cipher'] },
  gathering: { totals: { dug: 3, planted: 2, harvested: 1, gathered: 10, crafted: 0 } },
});
const byId = Object.fromEntries(mid.achievements.map((row) => [row.id, row]));
check(byId['first-cast'].unlocked && byId['stillwater-hand'].unlocked
  && byId['stillwater-hand'].current === 10, 'catch totals unlock + clamp at target');
check(byId['stillwater-codex'].current === 2 && !byId['stillwater-codex'].unlocked,
  'codex counts real species only (forged Cipher dropped)');
check(byId['field-cook'].unlocked && byId['first-dig'].unlocked
  && byId['first-harvest'].unlocked && byId['field-gatherer'].unlocked
  && !byId['road-gardener'].unlocked && !byId['first-craft'].unlocked,
  'cook/dig/harvest/gather counters drive their achievements');
check(mid.unlocked === 6 && mid.next.id === 'stillwater-codex',
  'summary counts unlocked and points at the next locked one');

// Forged/negative counters can never unlock anything.
const forged = m.fieldAchievements({
  fieldTools: { totalCaught: -5, totalCooked: 'lots', caughtSpecies: 'all' },
  gathering: { totals: { dug: NaN, harvested: -1, gathered: Infinity, crafted: null } },
});
check(forged.unlocked === 0, 'forged counters unlock nothing');

const full = m.fieldAchievements({
  fieldTools: { totalCaught: 99, totalCooked: 99, caughtSpecies: m.FISH_SPECIES.map((f) => f.id) },
  gathering: { totals: { dug: 99, planted: 99, harvested: 99, gathered: 99, crafted: 99 } },
});
check(full.unlocked === 10 && full.percent === 100 && full.next === null,
  'maxed counters: 10/10, no next');
check(!/cipher|darkness|domain/i.test(JSON.stringify(full.achievements.map((a) => a.id + a.title))),
  'no Cipher/Darkness/domain achievement');
check(full.achievements.every((a) => !('reward' in a) && !('shards' in a) && !('xp' in a)),
  'display-only: no reward/currency fields exist');

// Bait loot: crate bonus table carries real bait at shop pack sizes.
const baitLoot = m.CRATE_BONUS_LOOT.filter((row) => row.kind === 'bait');
check(baitLoot.length === 2, 'two bait entries in crate bonus loot');
check(baitLoot.every((row) => {
  const bait = m.BAIT_ITEMS.find((b) => b.id === row.baitId);
  return bait && row.amount === bait.packCount && row.rarity === bait.rarity;
}), 'bait loot ids/amounts/rarities match BAIT_ITEMS packs');
check(m.CRATE_BONUS_LOOT.some((row) => row.rarity === 'mythic')
  && m.rollCrateBonusLoot(() => 0.999999).rarity === 'mythic',
  'crate table still covers mythic after bait rows');
let baitRolled = false;
for (let i = 0; i < 200 && !baitRolled; i += 1) {
  baitRolled = m.rollCrateBonusLoot(() => i / 200).kind === 'bait';
}
check(baitRolled, 'bait is reachable from the weighted crate roll');

// Host wiring: engine grants bait (capped), shop renders achievements,
// touch FISH casts like [0].
const engine = src('src/game/FiveSleevesEngine.ts');
check(engine.includes("bonus.kind === 'bait'") && engine.includes('Math.min(99, carried + bonus.amount)'),
  'engine grants crate bait capped at 99');
const shop = src('src/components/ShopInventoryModal.tsx');
check(shop.includes('fieldAchievements({') && shop.includes('Field Achievements'),
  'shop renders field achievements from save counters');
const touch = src('src/components/TouchControls.tsx');
check(touch.includes("'fish'") && touch.includes("btn('fish', 'FISH'"),
  'touch FISH button present in story pad');
const app = src('src/App.tsx');
check(app.includes("action === 'fish'") && app.includes('castFishingHere()'),
  'App routes touch FISH to engine.castFishingHere (same as [0])');

console.log(`\n${n} field-chain checks passed`);

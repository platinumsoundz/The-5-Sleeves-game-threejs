#!/usr/bin/env node
// Cap-waste parity with the 3D game (local): gathering/fieldTools/
// survival must never eat resources for zero gain at the 99 cap —
// craft/plot/node/fishing/harvest/mask refusals before any mutation,
// cap-aware partial seed/bait pack quotes (display price is the
// debit), forged over-cap counts clamp instead of shrinking.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-cap-waste-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/gathering.ts';`,
  `export * from '${root}/src/game/fieldTools.ts';`,
  `export * from '${root}/src/game/survival.ts';`
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const MAX = m.MAX_GATHER_COUNT;

// Craft at cap refuses, cost untouched; one below crafts.
{
  const s = m.emptyGathering();
  s.materials = { 'animal-skin': 2, leather: MAX };
  const r = m.craftGathering(s, 'tan-leather');
  check(!r.ok && r.reason === 'bag-full' && /99\/99/.test(r.message), 'craft at cap refuses bag-full');
  check(s.materials['animal-skin'] === 2 && s.totals.crafted === 0, 'craft cost/totals untouched');
  s.materials.leather = MAX - 1;
  check(m.craftGathering(s, 'tan-leather').ok && s.materials.leather === MAX, 'craft below cap works');
}
// Ripe plot yield+seed full stays standing; room for yield harvests.
{
  const s = m.emptyGathering();
  s.tools = { sickle: 5 };
  s.materials = { 'root-seed': MAX };
  s.foods = { 'roasted-roots': MAX };
  const plot = m.GATHER_NODES.find((node) => node.kind === 'garden-plot');
  s.plots[plot.id] = { cropId: 'root-veg', ageSeconds: 999999 };
  const r = m.useGatherNode(s, plot.id);
  check(!r.ok && r.reason === 'bag-full' && /stays ripe/.test(r.message), 'ripe plot at cap refuses');
  check(s.tools.sickle === 5 && s.plots[plot.id] && s.totals.harvested === 0, 'plot/no wear/totals untouched');
  s.foods['roasted-roots'] = MAX - 2;
  check(m.useGatherNode(s, plot.id).ok, 'plot harvests with yield room');
}
// Node every-yield-full refuses; dig bonus room still digs.
{
  const s = m.emptyGathering();
  s.tools = { axe: 5 };
  s.materials = { timber: MAX };
  const node = m.GATHER_NODES.find((row) => row.yieldMaterial === 'timber');
  const r = m.useGatherNode(s, node.id);
  check(!r.ok && r.reason === 'bag-full' && s.tools.axe === 5
    && Object.keys(s.cooldowns).length === 0, 'node at cap refuses before wear/cooldown');
  const dig = m.emptyGathering();
  dig.tools = { shovel: 5 };
  dig.materials = { stone: MAX };
  const spot = m.GATHER_NODES.find((row) => row.kind === 'dig-spot');
  check(m.useGatherNode(dig, spot.id, { rng: () => 0 }).ok, 'dig with bonus room still digs');
  const full = m.emptyGathering();
  full.tools = { shovel: 5 };
  full.materials = Object.fromEntries(['stone', 'grain-seed', 'root-seed',
    'greens-seed', 'cotton-seed', 'iron-ore', 'ember-ore'].map((id) => [id, MAX]));
  const refused = m.useGatherNode(full, spot.id, { rng: () => 0 });
  check(!refused.ok && refused.reason === 'bag-full' && full.tools.shovel === 5
    && Object.keys(full.holes).length === 0, 'dig all-yields-full refuses, no hole');
}
// Forged counts clamp.
{
  const s = m.emptyGathering();
  s.materials = { timber: 150 };
  check(m.addGatherMaterial(s, 'timber', 1) === 0 && s.materials.timber === MAX,
    'forged gather count clamps, never shrinks');
  const v = m.emptySurvival();
  v.items['water-flask'] = 150;
  check(m.addSurvivalItem(v, 'water-flask', 1) === 0
    && v.items['water-flask'] === m.MAX_SURVIVAL_ITEMS,
    'forged survival count clamps, never shrinks');
}
// Partial seed/bait packs: quote prices only what fits; full = no sale.
{
  const s = m.emptyGathering();
  const crop = m.CROPS[0];
  s.materials[crop.seedId] = MAX - 1;
  const q = m.seedQuote(s, crop.id);
  check(q.partial && q.added === 1 && q.price < q.basePrice && /nearly full/.test(q.label),
    'seed quote partial-pack priced');
  const bought = m.purchaseSeed(s, crop.id, { balance: 9999 });
  check(bought.ok && bought.added === 1 && bought.cost === q.price
    && s.materials[crop.seedId] === MAX, 'seed purchase grants/prices exactly the partial pack');
  const fullQ = m.seedQuote(s, crop.id);
  check(fullQ.full && fullQ.price === 0, 'seed quote at cap sells nothing');
  check(!m.purchaseSeed(s, crop.id, { balance: 9999 }).ok, 'seed purchase at cap refused');

  const f = m.emptyFieldTools();
  f.bait['crumb-bait'] = m.MAX_TOOL_COUNT - 2;
  const bq = m.baitQuote(f, 'crumb-bait');
  check(bq.partial && bq.added === 2 && /nearly full/.test(bq.label), 'bait quote partial-pack priced');
  const bb = m.purchaseBait(f, 'crumb-bait', { balance: 9999 });
  check(bb.ok && bb.added === 2 && bb.cost === bq.price
    && f.bait['crumb-bait'] === m.MAX_TOOL_COUNT, 'bait purchase grants/prices exactly the partial pack');
  check(m.baitQuote(f, 'crumb-bait').full
    && !m.purchaseBait(f, 'crumb-bait', { balance: 9999 }).ok, 'bait at cap refused, no sale');
}
// Fishing pool at cap refuses; wider rod / partial room casts.
{
  const f = m.emptyFieldTools();
  f.fish = { 'mistglass-minnow': MAX, 'lantern-perch': MAX };
  const gate = m.fishingGate(f, 'pond');
  check(!gate.ok && gate.reason === 'bag-full' && /99\/99/.test(gate.message), 'fishing gate bag-full');
  const cast = m.castFishing(f, { sourceKind: 'pond', sourceId: 'water-pond', rng: () => 0 });
  check(!cast.ok && !cast.caught && f.bait['crumb-bait'] === 3
    && Object.keys(f.spotCooldowns).length === 0 && f.totalCaught === 0,
    'cast refused: no bait/cooldown/total spent');
  f.ownedTools.push('stillwater-fishing-rod');
  check(m.fishingGate(f, 'pond').ok, 'better rod widens pool past the cap');
}
// Survival harvest/mask no-waste.
{
  const v = m.emptySurvival();
  v.thirst = 100;
  v.items['water-flask'] = MAX;
  check(m.survivalHarvestPreview(v, 'centre-well').wouldGain === false, 'harvest preview wouldGain false at cap+full thirst');
  const r = m.harvestSurvivalSource(v, 'centre-well');
  check(!r.harvested && r.reason === 'bag-full' && /thirst is full/.test(r.message)
    && Object.keys(v.cooldowns).length === 0, 'harvest refuses, source left ready');
  v.thirst = 99;
  const drank = m.harvestSurvivalSource(v, 'centre-well');
  check(drank.harvested && drank.added === 0 && drank.thirstGain === 1, 'thirst-room-only harvest works');
  const mask = m.emptySurvival();
  mask.items['herb-scent-mask'] = 2;
  mask.scentMaskSeconds = 180;
  const refused = m.consumeSurvivalItem(mask, 'herb-scent-mask');
  check(!refused.used && refused.reason === 'already-masked'
    && mask.items['herb-scent-mask'] === 2, 'mask re-use at full duration refused, item kept');
  mask.scentMaskSeconds = 30;
  check(m.consumeSurvivalItem(mask, 'herb-scent-mask').used
    && mask.scentMaskSeconds === 180, 'shorter mask still refreshes');
}
// Engine wiring + SW.
check(src('src/game/FiveSleevesEngine.ts').includes("result.reason === 'bag-full'"),
  'engine surfaces harvest bag-full message');
check(src('src/game/FiveSleevesEngine.ts').includes("result.reason === 'already-masked'"),
  'engine surfaces already-masked message');
check(src('public/sw.js').includes("const VERSION = 'v26'"), 'service worker cache bumped to v15');
console.log(`cap-waste-parity checks=${n} pass`);

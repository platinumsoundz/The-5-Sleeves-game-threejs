#!/usr/bin/env node
// Unlock-banking checks (local): wardrobe / mounts / home-base banking,
// equip, select, summon record and the Shard-paid base building all
// commit transactionally — a stale tab never overwrites another tab's
// slot, a failed/silent write never looks saved, and a home-base
// charge is refunded when its save fails (demolish refunds included).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-banking-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/wardrobe.ts';`,
  `export * from '${root}/src/game/mounts.ts';`,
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
const src = (p) => readFileSync(join(root, p), 'utf8');

const memStorage = () => {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
};
const quotaStorage = (inner) => ({
  getItem: (k) => inner.getItem(k),
  setItem: () => { throw new Error('quota'); },
});
const silentStorage = (inner) => ({
  getItem: (k) => inner.getItem(k),
  setItem: () => {},
});
const milestones = {
  achievementIds: ['first-steps', 'wall-runner'],
  arenaHighestCleared: 0, bossRushBestBossesCleared: 0, bossRushClears: 0,
  prestigeHighestTier: 0, seasonalBadges: [],
};

// Wardrobe: banking saves, stale refuses without losing the other tab,
// write failure hands back the base (nothing announced as banked).
{
  const storage = memStorage();
  const base = m.loadWardrobe(storage);
  const { state: next, newlyUnlocked } = m.mergeWardrobeUnlocks(base, milestones);
  check(newlyUnlocked.some((c) => c.id === 'outfit-gale'), 'wardrobe merge derives the milestone unlock');
  const saved = m.commitWardrobeChange({ base, next, storage });
  check(saved.status === 'saved' && m.loadWardrobe(storage).unlockedIds.includes('outfit-gale'),
    'wardrobe banking commit persists the unlock');
  // Another tab equips; this tab's stale equip must not overwrite it.
  const otherTab = m.equipCosmetic(saved.state, milestones, 'outfit', 'outfit-gale').state;
  m.saveWardrobe(otherTab, storage);
  const stale = m.commitWardrobeChange({ base: saved.state, next: saved.state, storage });
  check(stale.status === 'stale' && stale.state.equipped.outfit === 'outfit-gale',
    'wardrobe stale commit refuses and hands back the stored look');
  const failed = m.commitWardrobeChange({ base: otherTab, next: base, storage: quotaStorage(storage) });
  check(failed.status === 'write-failed' && m.wardrobeStatesEqual(failed.state, otherTab),
    'wardrobe write failure reverts to base');
  check(m.saveWardrobe(base, silentStorage(storage)) === false,
    'wardrobe silent no-op write reads back as failure');
}

// Mounts: same transaction for banking/select/summon.
{
  const storage = memStorage();
  const base = m.loadMounts(storage);
  const { state: next, newlyUnlocked } = m.mergeMountUnlocks(base, milestones);
  check(newlyUnlocked.some((x) => x.id === 'sanctuary-stag'), 'mount merge derives the milestone unlock');
  const saved = m.commitMountChange({ base, next, storage });
  check(saved.status === 'saved' && saved.state.selectedId === 'sanctuary-stag',
    'mount banking commit persists unlock + default selection');
  const summoned = m.commitMountChange({ base: saved.state, next: m.recordSummon(saved.state), storage });
  check(summoned.status === 'saved' && m.loadMounts(storage).summons === 1,
    'summon record commits');
  const stale = m.commitMountChange({ base: saved.state, next: saved.state, storage });
  check(stale.status === 'stale' && stale.state.summons === 1,
    'mount stale commit cannot erase another tab summon record');
  const failed = m.commitMountChange({ base: summoned.state, next: base, storage: quotaStorage(storage) });
  check(failed.status === 'write-failed' && m.mountStatesEqual(failed.state, summoned.state),
    'mount write failure reverts to base');
  check(m.saveMounts(base, silentStorage(storage)) === false,
    'mount silent no-op write reads back as failure');
}

// Home base: currency-bearing — charge/refund ride inside the commit.
{
  const storage = memStorage();
  const base = m.loadHomeBase(storage);
  const { state: next, newlyUnlocked } = m.mergeHomeBaseUnlocks(base, milestones);
  check(newlyUnlocked.some((x) => x.id === 'camp-cot'), 'home-base merge derives the milestone unlock');
  const saved = m.commitHomeBaseChange({ base, next, storage });
  check(saved.status === 'saved' && m.loadHomeBase(storage).unlockedIds.includes('camp-cot'),
    'home-base banking commit persists the unlock');

  let balance = 100;
  const charge = (delta) => () => { balance += delta; return true; };
  const placed = m.placeHomeBaseItem(saved.state, milestones, 'camp-cot', 0, 0, 0).state;
  const bought = m.commitHomeBaseChange({
    base: saved.state, next: placed, storage, charge: charge(-20), refund: charge(20),
  });
  check(bought.status === 'saved' && balance === 80, 'base build charges once when saved');

  // Failed write refunds the charge and keeps the old plot.
  const failed = m.commitHomeBaseChange({
    base: bought.state, next: saved.state, storage: quotaStorage(storage),
    charge: charge(-20), refund: charge(20),
  });
  check(failed.status === 'write-failed' && balance === 80
    && m.homeBaseStatesEqual(failed.state, bought.state),
  'home-base write failure refunds Shards and reverts the plot');

  // Demolish-style refund credit on a failed write is clawed back, so the
  // piece cannot resurrect and be demolished for a second refund.
  const demolish = m.commitHomeBaseChange({
    base: bought.state, next: saved.state, storage: quotaStorage(storage),
    charge: charge(10), refund: charge(-10),
  });
  check(demolish.status === 'write-failed' && balance === 80,
    'demolish refund is reversed when its save fails');

  // Stale tab charges nothing and cannot overwrite the paid base.
  let charged = false;
  const stale = m.commitHomeBaseChange({
    base: saved.state, next: saved.state, storage,
    charge: () => { charged = true; return true; },
  });
  check(stale.status === 'stale' && !charged
    && stale.state.placements.some((p) => p.itemId === 'camp-cot'),
  'home-base stale commit charges nothing and keeps the stored plot');

  const chargeFailed = m.commitHomeBaseChange({
    base: bought.state, next: saved.state, storage, charge: () => false,
  });
  check(chargeFailed.status === 'charge-failed'
    && m.loadHomeBase(storage).placements.length === 1,
  'home-base charge failure changes nothing');
  check(m.saveHomeBase(base, silentStorage(storage)) === false,
    'home-base silent no-op write reads back as failure');
}

// Wiring: App commits (never bare save-and-announce), panels surface
// refusals, base building charges only inside the commit, SW bumped.
{
  const app = src('src/App.tsx');
  check(app.includes('commitWardrobeChange') && app.includes('commitMountChange')
    && app.includes('commitHomeBaseChange'),
  'App commits wardrobe/mounts/home-base transactionally');
  check(!/saveWardrobe\(next\)|saveMounts\(next\)|saveHomeBase\(next\)/.test(app),
    'App banking no longer bare-saves and announces');
  check(app.includes('could not be banked on this device yet'),
    'App announces failed banking honestly');
  check(app.includes('storedWardrobe') && app.includes('storedHomeBase')
    && app.includes('storedMounts'),
  'save export adopts newer stored slots instead of overwriting');
  const panel = src('src/components/HomeBase.tsx');
  check(panel.includes('homeBaseRefusal') && !panel.includes('onAdjustShards'),
    'HomeBase panel charges only inside the commit and explains refusals');
  check(src('src/components/Wardrobe.tsx').includes('notice')
    && src('src/components/Mounts.tsx').includes('notice'),
  'Wardrobe/Mounts panels surface equip/select outcomes');
  check(src('public/sw.js').includes("const VERSION = 'v13'"),
    'service worker cache bumped to v13');
}

console.log(`\n${n}/${n} unlock-banking checks passed`);

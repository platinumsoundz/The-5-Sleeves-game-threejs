#!/usr/bin/env node
// Local-shell commit checks: marketplace drafts/watchlist, guild/friends
// and minigames-best records commit transactionally — a stale tab never
// overwrites another tab's slot, a failed/silent write never looks saved
// (and is never announced as applied/banked), save export adopts newer
// stored slots instead of overwriting them.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-shell-commits-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/marketplace.ts';`,
  `export * from '${root}/src/game/guildSocial.ts';`,
  `export * from '${root}/src/game/minigames.ts';`,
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
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
};
const quotaStorage = (inner) => ({ getItem: (k) => inner.getItem(k), setItem: () => { throw new Error('quota'); } });
const silentStorage = (inner) => ({ getItem: (k) => inner.getItem(k), setItem: () => {} });

// Marketplace: draft/watch commit, stale keeps other tab, failure reverts.
{
  const storage = memStorage();
  const base = m.loadMarketplace(storage);
  const [a, b] = m.TRADABLE_ITEMS;
  const watched = m.toggleWatchlist(base, a.id).state;
  const saved = m.commitMarketplaceChange({ base, next: watched, storage });
  check(saved.status === 'saved' && m.loadMarketplace(storage).watchlist.includes(a.id),
    'marketplace watch commit persists');
  const drafted = m.addListingDraft(saved.state, { offerId: a.id, offerQty: 1, wantId: b.id, wantQty: 2 }).state;
  m.saveMarketplace(drafted, storage); // other tab
  const stale = m.commitMarketplaceChange({ base: saved.state, next: base, storage });
  check(stale.status === 'stale' && stale.state.listings.length === 1
    && m.loadMarketplace(storage).listings.length === 1,
  'marketplace stale commit cannot erase another tab draft');
  const failed = m.commitMarketplaceChange({ base: drafted, next: base, storage: quotaStorage(storage) });
  check(failed.status === 'write-failed' && m.marketplaceStatesEqual(failed.state, drafted),
    'marketplace write failure reverts to base');
  check(m.saveMarketplace(base, silentStorage(storage)) === false,
    'marketplace silent no-op write reads back as failure');
}

// Guild/friends: same transaction.
{
  const storage = memStorage();
  const base = m.loadGuildSocial(storage);
  const friended = m.addFriend(base, 'Lex').state;
  const saved = m.commitGuildSocialChange({ base, next: friended, storage });
  check(saved.status === 'saved' && m.loadGuildSocial(storage).friends.length === 1,
    'guild-social friend commit persists');
  const guilded = m.createGuild(saved.state, { name: 'Mist Wardens', tag: 'MIST', bannerId: 'unity-circuit' }).state;
  m.saveGuildSocial(guilded, storage); // other tab
  const stale = m.commitGuildSocialChange({ base: saved.state, next: base, storage });
  check(stale.status === 'stale' && stale.state.guild?.tag === 'MIST'
    && m.loadGuildSocial(storage).friends.length === 1,
  'guild-social stale commit cannot erase another tab guild/friends');
  const failed = m.commitGuildSocialChange({ base: guilded, next: base, storage: quotaStorage(storage) });
  check(failed.status === 'write-failed' && m.guildSocialStatesEqual(failed.state, guilded),
    'guild-social write failure reverts to base');
  check(m.saveGuildSocial(base, silentStorage(storage)) === false,
    'guild-social silent no-op write reads back as failure');
}

// Minigames-best: cast banking, reset cannot resurrect/erase cross-tab.
{
  const storage = memStorage();
  const base = m.loadMinigamesBest(storage);
  const cast = m.recordFishingOutcome(base, {
    caught: true, score: 50, fishId: 'sakura-koi', kg: 1.5, attunement: 'water',
  });
  check(cast.isNewBest, 'fishing outcome derives a new best');
  const saved = m.commitMinigamesBest({ base, next: cast.best, storage });
  check(saved.status === 'saved' && m.loadMinigamesBest(storage).casts === 1,
    'minigames cast commit persists');
  const more = m.recordFishingOutcome(saved.state, {
    caught: false, score: 0, fishId: null, kg: 0, attunement: 'wind',
  }).best;
  m.saveMinigamesBest(more, storage); // other tab
  const staleReset = m.commitMinigamesBest({ base: saved.state, next: m.resetMinigamesBest(), storage });
  check(staleReset.status === 'stale' && staleReset.state.casts === 2
    && m.loadMinigamesBest(storage).bestScore === 50,
  'minigames stale reset cannot erase another tab records');
  const failed = m.commitMinigamesBest({ base: more, next: base, storage: quotaStorage(storage) });
  check(failed.status === 'write-failed' && m.minigamesBestEqual(failed.state, more),
    'minigames write failure reverts to base (cast not banked)');
  check(m.saveMinigamesBest(base, silentStorage(storage)) === false,
    'minigames silent no-op write reads back as failure');
}

// Wiring: App commits + export adoption, panels refuse honestly, SW bumped.
{
  const app = src('src/App.tsx');
  check(app.includes('commitMarketplaceChange') && app.includes('commitGuildSocialChange')
    && app.includes('commitMinigamesBest'),
  'App commits marketplace/guild-social/minigames transactionally');
  check(!/setMarketplace\(next\)|setGuildSocial\(next\)|setMinigamesBest\(next\)/.test(app),
    'App no longer applies unsaved shell state');
  check(app.includes('storedGuildSocial') && app.includes('storedMarketplace')
    && app.includes('storedMinigames'),
  'save export adopts newer stored shell slots instead of overwriting');
  check(src('src/components/Marketplace.tsx').includes("status === 'stale'")
    && src('src/components/GuildSocial.tsx').includes("status === 'stale'"),
  'Marketplace/GuildSocial panels explain stale/write refusals');
  const hub = src('src/components/MinigamesHub.tsx');
  check(hub.includes('This cast was not banked') && hub.includes('hubNotice'),
    'Minigames hub never announces an unbanked cast/reset as saved');
  check(src('public/sw.js').includes("const VERSION = 'v13'"),
    'service worker cache bumped to v13');
}

console.log(`\n${n}/${n} local-shell commit checks passed`);

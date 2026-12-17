#!/usr/bin/env node
// Remaining bare-save slot commits: daily-login, npc-story, arena
// ladder, boss-rush best, raid records, leaderboards, seasonal,
// style bests and the peer-coop gift inbox commit transactionally —
// a stale tab never overwrites another tab's slot, a failed/silent
// write never looks banked, export adopts newer stored slots.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-record-slot-commits-'));
const mods = ['dailyLogin', 'npcStory', 'arenaLadder', 'bossRush', 'raid',
  'leaderboards', 'seasonal', 'style-bests-photo', 'peerCoop'];
writeFileSync(join(dir, 'entry.ts'),
  mods.map((m) => `export * from '${root}/src/game/${m}.ts';`).join('\n'));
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

const gift = m.GIFT_CATALOGUE[0];
const giftEntry = (id, fromName) => ({
  id, giftId: gift.id, giftName: gift.name, fromName, at: 1, claimed: false, displayOnly: true,
});
const raidId = m.RAIDS[0].id;
const arenaEntry = (id) => ({
  id, at: '2026-12-16T10:00:00.000Z', rung: 1, rungTitle: 'Gate Initiate',
  won: true, pointsEarned: 100, p1Hp: 50, bestCombo: 3, timerLeft: 10,
  newlyCleared: true, replayId: null,
});

// Each slot: base -> next (this tab), more (other tab, further along).
const slots = [
  {
    label: 'daily-login', load: m.loadDailyLogin, save: m.saveDailyLogin,
    commit: m.commitDailyLoginChange, equal: m.dailyLoginStatesEqual,
    base: () => ({ ...m.EMPTY_DAILY_LOGIN }),
    next: () => m.sanitizeDailyLogin({ lastClaimUtcDate: '2026-12-16', streak: 1, longestStreak: 1, totalClaims: 1 }),
    more: () => m.sanitizeDailyLogin({ lastClaimUtcDate: '2026-12-16', streak: 3, longestStreak: 3, totalClaims: 5 }),
    mark: (s) => s.totalClaims,
  },
  {
    label: 'npc-story', load: m.loadNpcStory, save: m.saveNpcStory,
    commit: m.commitNpcStoryChange, equal: m.npcStoryStatesEqual,
    base: () => ({ ...m.EMPTY_NPC_STORY }),
    next: () => m.sanitizeNpcStory({ seenNodeIds: [m.DIALOGUE_NODES[0].id] }),
    more: () => m.sanitizeNpcStory({
      seenNodeIds: [m.DIALOGUE_NODES[0].id, m.DIALOGUE_NODES[1].id],
      readChapterIds: [m.REGION_CHAPTERS[0].id],
    }),
    mark: (s) => s.seenNodeIds.length + s.readChapterIds.length,
  },
  {
    label: 'arena-ladder', load: m.loadLadder, save: m.saveLadder,
    commit: m.commitLadderChange, equal: m.ladderStatesEqual,
    base: () => ({ ...m.EMPTY_LADDER }),
    next: () => m.sanitizeLadder({ highestCleared: 1, wins: 1, points: 100, streak: 1, bestStreak: 1 }),
    more: () => m.sanitizeLadder({ highestCleared: 3, wins: 3, points: 900, streak: 3, bestStreak: 3 }),
    mark: (s) => s.highestCleared,
  },
  {
    label: 'boss-rush', load: m.loadBossRushBest, save: m.saveBossRushBest,
    commit: m.commitBossRushBestChange, equal: m.bossRushBestStatesEqual,
    base: () => ({ ...m.EMPTY_BOSS_RUSH_BEST }),
    next: () => m.sanitizeBossRushBest({ runs: 1, bestBossesCleared: 1 }),
    more: () => m.sanitizeBossRushBest({ runs: 5, clears: 1, bestBossesCleared: 99, bestTimeMs: 60000 }),
    mark: (s) => s.runs,
  },
  {
    label: 'raid-records', load: m.loadRaidRecords, save: m.saveRaidRecords,
    commit: m.commitRaidRecordsChange, equal: m.raidRecordsStatesEqual,
    base: () => m.resetRaidRecords(),
    next: () => m.sanitizeRaidRecords({ raids: { [raidId]: { attempts: 1, bestPhasesCleared: 1, bestRank: 'E' } } }),
    more: () => m.sanitizeRaidRecords({
      raids: { [raidId]: { attempts: 4, clears: 1, bestPhasesCleared: 99, bestTimeMs: 60000, bestRank: 'A', highestDifficultyCleared: 'normal' } },
    }),
    mark: (s) => s.raids[raidId]?.attempts ?? 0,
  },
  {
    label: 'leaderboards', load: m.loadLeaderboards, save: m.saveLeaderboards,
    commit: m.commitLeaderboardsChange, equal: m.leaderboardsStatesEqual,
    base: () => m.clearLeaderboards(),
    next: () => m.addArenaEntry(m.clearLeaderboards(), arenaEntry('a1')),
    more: () => m.addArenaEntry(m.addArenaEntry(m.clearLeaderboards(), arenaEntry('a1')), arenaEntry('a2')),
    mark: (s) => s.arena.length,
  },
  {
    label: 'seasonal', load: m.loadSeasonal, save: m.saveSeasonal,
    commit: m.commitSeasonalChange, equal: m.seasonalStatesEqual,
    base: () => m.sanitizeSeasonal(null),
    next: () => m.sanitizeSeasonal({ instance: 'stone-festival:2026', baseline: { 'defeat-15': 0 } }),
    more: () => m.sanitizeSeasonal({ instance: 'stone-festival:2026', claimed: true, badges: ['Stone Holder'] }),
    mark: (s) => s.badges.length + (s.claimed ? 1 : 0),
  },
  {
    label: 'style-bests', load: m.loadBests, save: m.saveBests,
    commit: m.commitBestsChange, equal: m.bestsStatesEqual,
    base: () => ({ ...m.EMPTY_BESTS }),
    next: () => m.sanitizeBests({ bestCombo: 5, highestLevel: 2 }),
    more: () => m.sanitizeBests({ bestCombo: 20, highestLevel: 9 }),
    mark: (s) => s.bestCombo,
  },
  {
    label: 'peer-gift-inbox', load: m.loadPeerGiftInbox, save: m.savePeerGiftInbox,
    commit: m.commitPeerGiftInboxChange, equal: m.peerGiftInboxStatesEqual,
    base: () => m.sanitizePeerGiftInbox(null),
    next: () => m.receivePeerGift(m.sanitizePeerGiftInbox(null), giftEntry('g1', 'Lex')).inbox,
    more: () => m.receivePeerGift(
      m.receivePeerGift(m.sanitizePeerGiftInbox(null), giftEntry('g1', 'Lex')).inbox,
      giftEntry('g2', 'Ella')).inbox,
    mark: (s) => s.entries.length,
  },
];

for (const slot of slots) {
  const storage = memStorage();
  const base = slot.base();
  const saved = slot.commit({ base, next: slot.next(), storage });
  check(saved.status === 'saved' && slot.mark(slot.load(storage)) === slot.mark(slot.next()),
    `${slot.label} commit persists`);
  slot.save(slot.more(), storage); // other tab moves further
  const stale = slot.commit({ base: saved.state, next: base, storage });
  check(stale.status === 'stale' && slot.mark(stale.state) === slot.mark(slot.more())
    && slot.mark(slot.load(storage)) === slot.mark(slot.more()),
  `${slot.label} stale commit cannot erase another tab's slot`);
  const failed = slot.commit({ base: slot.more(), next: base, storage: quotaStorage(storage) });
  check(failed.status === 'write-failed' && slot.equal(failed.state, slot.more()),
    `${slot.label} quota write failure reverts to base`);
  check(slot.save(base, silentStorage(storage)) === false,
    `${slot.label} silent no-op write reads back as failure`);
  const silentCommit = slot.commit({ base: slot.more(), next: base, storage: silentStorage(storage) });
  check(silentCommit.status === 'write-failed'
    && slot.mark(slot.load(storage)) === slot.mark(slot.more()),
  `${slot.label} silent-write commit refuses and keeps stored slot`);
}

// NPC union merge: neither tab's beats drop.
{
  const a = m.sanitizeNpcStory({ seenNodeIds: [m.DIALOGUE_NODES[0].id] });
  const b = m.sanitizeNpcStory({ seenNodeIds: [m.DIALOGUE_NODES[1].id] });
  check(m.mergeNpcStoryStates(a, b).seenNodeIds.length === 2,
    'npc-story union merge keeps both tabs beats');
}

// Wiring: hosts commit/adopt, never bare-save these slots.
const app = src('src/App.tsx');
for (const token of ['commitLadderChange', 'commitBossRushBestChange',
  'commitRaidRecordsChange', 'commitLeaderboardsChange', 'commitBestsChange',
  'commitDailyLoginChange', 'commitNpcStoryChange', 'mergeNpcStoryStates',
  'was not banked', 'adopted instead']) {
  check(app.includes(token), `App wires ${token}`);
}
check(!app.includes('setLeaderboards((prev) => saveLeaderboards'),
  'App no longer bare-saves leaderboards from stale state');
check(src('src/components/SeasonalEvent.tsx').includes('commitSeasonalChange'),
  'Seasonal card commits baseline/claim');
const guild = src('src/components/GuildSocial.tsx');
check(guild.includes('commitPeerGiftInboxChange') && !guild.includes('savePeerGiftInbox('),
  'GuildSocial commits gift inbox, no bare save');
check(src('src/game/peerCoop.ts').includes('commitPeerGiftInboxChange({'),
  'peer guest receipt commits inbox');
check(src('public/sw.js').includes("const VERSION = 'v26'"),
  'service worker cache bumped to v15');

console.log(`\nrecord-slot-commits: ${n}/${n} checks passed`);

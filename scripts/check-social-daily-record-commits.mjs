#!/usr/bin/env node
// Social-daily + MinigamesHub record-store commit checks: the
// party/drafts/notices/gift-queue/daily-quest slot and the lantern /
// pulse / stonepath / wayline / course-trials record stores commit
// transactionally — a stale tab never overwrites another tab's slot, a
// failed/silent write never looks saved (and is never announced as
// applied/banked/a new personal best), save export adopts a newer
// stored social-daily slot instead of overwriting it.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-social-record-commits-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/socialDaily.ts';`,
  `export * from '${root}/src/game/lanternDrift.ts';`,
  `export * from '${root}/src/game/pulseBell.ts';`,
  `export * from '${root}/src/game/stonepathSteps.ts';`,
  `export * from '${root}/src/game/waylineWeave.ts';`,
  `export * from '${root}/src/game/courseTrials.ts';`,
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

// Social-daily: draft commit, stale keeps other tab, failure reverts.
{
  const DAY = Date.UTC(2026, 11, 16, 12);
  const storage = memStorage();
  const base = m.loadSocialDaily(storage, DAY);
  const drafted = m.saveMessageDraft(base, ['Lex'], { to: 'Lex', body: 'hi' }, DAY).state;
  const saved = m.commitSocialDailyChange({ base, next: drafted, storage, nowMs: DAY });
  check(saved.status === 'saved' && m.loadSocialDaily(storage, DAY).drafts.length === 1,
    'social-daily draft commit persists');
  const planned = m.togglePartyPlan(saved.state, ['Lex'], 'Lex', DAY).state;
  m.saveSocialDaily(planned, storage, DAY); // other tab
  const stale = m.commitSocialDailyChange({ base: saved.state, next: base, storage, nowMs: DAY });
  check(stale.status === 'stale' && stale.state.drafts.length === 1
    && stale.state.partyPlan.length === 1
    && m.loadSocialDaily(storage, DAY).drafts.length === 1,
  'social-daily stale commit cannot erase another tab draft/party plan');
  const failed = m.commitSocialDailyChange({
    base: planned, next: base, storage: quotaStorage(storage), nowMs: DAY,
  });
  check(failed.status === 'write-failed' && m.socialDailyStatesEqual(failed.state, planned, DAY),
    'social-daily write failure reverts to base');
  check(m.saveSocialDaily(base, silentStorage(storage), DAY) === false,
    'social-daily silent no-op write reads back as failure');
  const silentCommit = m.commitSocialDailyChange({
    base: planned, next: base, storage: silentStorage(storage), nowMs: DAY,
  });
  check(silentCommit.status === 'write-failed'
    && m.loadSocialDaily(storage, DAY).drafts.length === 1,
  'social-daily silent-write commit refuses and keeps stored slot');
}

// MinigamesHub record stores: same transaction per slot.
const stores = [
  {
    label: 'lantern', load: m.loadLanternDrift, save: m.saveLanternDrift,
    commit: m.commitLanternDrift, equal: m.lanternDriftStatesEqual,
    normalize: m.normalizeLanternDriftState,
    next: () => m.normalizeLanternDriftState({ sessions: 1, bestScore: 600, fewestMismatches: 0 }),
    more: () => m.normalizeLanternDriftState({ sessions: 2, bestScore: 600, fewestMismatches: 0 }),
    sessions: (s) => s.sessions,
  },
  {
    label: 'pulse', load: m.loadPulseBell, save: m.savePulseBell,
    commit: m.commitPulseBell, equal: m.pulseBellStatesEqual,
    normalize: m.normalizePulseBellState,
    next: () => m.normalizePulseBellState({ sessions: 1, bestScore: 800, bestPerfects: 8, totalPerfects: 8 }),
    more: () => m.normalizePulseBellState({ sessions: 2, bestScore: 800, bestPerfects: 8, totalPerfects: 16 }),
    sessions: (s) => s.sessions,
  },
  {
    label: 'stonepath', load: m.loadStonepath, save: m.saveStonepath,
    commit: m.commitStonepath, equal: m.stonepathStatesEqual,
    normalize: m.normalizeStonepathState,
    next: () => m.normalizeStonepathState({ sessions: 1, bestScore: 900, flawlessSessions: 1 }),
    more: () => m.normalizeStonepathState({ sessions: 2, bestScore: 900, flawlessSessions: 2 }),
    sessions: (s) => s.sessions,
  },
  {
    label: 'wayline', load: m.loadWaylineWeave, save: m.saveWaylineWeave,
    commit: m.commitWaylineWeave, equal: m.waylineWeaveStatesEqual,
    normalize: m.normalizeWaylineWeaveState,
    next: () => m.normalizeWaylineWeaveState({ sessions: 1, bestScore: 600, fewestSteps: 7 }),
    more: () => m.normalizeWaylineWeaveState({ sessions: 2, bestScore: 600, fewestSteps: 7 }),
    sessions: (s) => s.sessions,
  },
  {
    label: 'course-trials', load: m.loadCourseTrials, save: m.saveCourseTrials,
    commit: m.commitCourseTrials, equal: m.courseTrialsStatesEqual,
    normalize: m.normalizeCourseTrialsState,
    next: () => m.normalizeCourseTrialsState({ parkour: { sessions: 1, bestScore: 100, lastScore: 100 } }),
    more: () => m.normalizeCourseTrialsState({ parkour: { sessions: 2, bestScore: 100, lastScore: 90 } }),
    sessions: (s) => s.parkour.sessions,
  },
];
for (const store of stores) {
  const storage = memStorage();
  const base = store.load(storage);
  const saved = store.commit({ base, next: store.next(), storage });
  check(saved.status === 'saved' && store.sessions(store.load(storage)) === 1,
    `${store.label} record commit persists`);
  const more = store.more();
  store.save(storage, more); // other tab
  const stale = store.commit({ base: saved.state, next: base, storage });
  check(stale.status === 'stale' && store.sessions(stale.state) === 2
    && store.sessions(store.load(storage)) === 2,
  `${store.label} stale commit cannot erase another tab records`);
  const failed = store.commit({ base: more, next: base, storage: quotaStorage(storage) });
  check(failed.status === 'write-failed' && store.equal(failed.state, more),
    `${store.label} write failure reverts to base (result not banked)`);
  check(store.save(silentStorage(storage), base) === false,
    `${store.label} silent no-op write reads back as failure`);
  check(store.save(null, base) === false,
    `${store.label} missing storage reads as failure, not saved`);
}

// Wiring: App/panels commit + refuse honestly, export adopts, SW bumped.
{
  const app = src('src/App.tsx');
  check(app.includes('commitSocialDailyChange({ base: socialDailyRef.current, next })'),
    'App commits social-daily panel changes transactionally');
  check(!app.includes('setSocialDaily(next)'),
    'App no longer applies unsaved social-daily state');
  check(app.includes("result.status === 'stale'") && app.includes('replay'),
    'daily-quest feed adopts stored slot and replays the event once');
  check(app.includes('if (!socialDailyStatesEqual(storedSocialDaily, socialDaily))'),
    'save export adopts newer stored social-daily slot instead of overwriting');
  const panel = src('src/components/GuildSocial.tsx');
  check(panel.includes("status === 'stale'") && panel.includes('was not saved or applied'),
    'GuildSocial panel explains stale/write refusals for social-daily');
  const hub = src('src/components/MinigamesHub.tsx');
  check(['commitLanternDrift', 'commitPulseBell', 'commitStonepath',
    'commitWaylineWeave', 'commitCourseTrials'].every((name) => hub.includes(name)),
  'MinigamesHub commits all five record stores transactionally');
  check(!/save(LanternDrift|PulseBell|Stonepath|WaylineWeave|CourseTrials)\(/.test(hub),
    'MinigamesHub no longer bare-saves record stores');
  check(hub.includes('This result was not banked')
    && (hub.match(/commit\.status === 'saved' && recorded\.result\.personalBest/g) || []).length === 5,
  'unbanked trial results drop the personal-best claim and say so');
  check(src('public/sw.js').includes("const VERSION = 'v17'"),
    'service worker cache bumped to v15');
}

console.log(`\n${n}/${n} social-daily/record commit checks passed`);

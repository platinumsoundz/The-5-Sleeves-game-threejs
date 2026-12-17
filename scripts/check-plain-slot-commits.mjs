#!/usr/bin/env node
// Remaining plain-state slots commit transactionally: battle-pass,
// prestige, onboarding cards, tutorial, caravan ledger, replay
// store and the custom character — a stale tab union/diff-merges
// instead of erasing another tab's slot, and a failed/silent write
// never looks banked. Canon: Dark Kael-only, Cipher Ajaye-only,
// four selectable domains, morality games-only (already merged in
// morality.ts, audited safe), credits in-game only.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-plain-slot-commits-'));
const mods = ['battlePass', 'prestige', 'onboardingCards', 'tutorial',
  'spokeCaravans', 'replay', 'canon'];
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
const mem = () => {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)) };
};
const silent = (inner) => ({ getItem: (k) => inner.getItem(k), setItem: () => {} });
const quota = (inner) => ({ getItem: (k) => inner.getItem(k),
  setItem: () => { throw new Error('quota'); } });

// Battle pass: stale claim union-merges; silent write is not saved.
{
  const s = mem();
  const base = m.loadBattlePass(s);
  const other = m.sanitizeBattlePass(
    { claimedBySeason: { 'stone-festival:2026': ['tier-1'] } });
  m.saveBattlePass(other, s);
  const mine = m.sanitizeBattlePass(
    { claimedBySeason: { 'stone-festival:2026': ['tier-2'] } });
  const commit = m.commitBattlePassChange({ base, next: mine, storage: s });
  check(commit.status === 'saved'
    && commit.state.claimedBySeason['stone-festival:2026'].join() === 'tier-1,tier-2',
  'battle-pass stale claim unions with other tab');
  check(m.saveBattlePass(mine, silent(s)) === false,
    'battle-pass silent write reports false');
  const failed = m.commitBattlePassChange({
    base: commit.state,
    next: m.sanitizeBattlePass(
      { claimedBySeason: { 'stone-festival:2026': ['tier-1', 'tier-2', 'tier-3'] } }),
    storage: quota(s),
  });
  check(failed.status === 'write-failed'
    && failed.state.claimedBySeason['stone-festival:2026'].length === 3,
  'battle-pass quota hands back merged session state');
}

// Prestige: tier/carried never regress from a stale tab.
{
  const s = mem();
  const base = m.loadPrestige(s);
  m.savePrestige(m.sanitizePrestige({
    tier: 2, highestTier: 2, prestiges: 2,
    carriedAchievementIds: [], lastPrestigedAt: '2026-12-16T00:00:00.000Z',
  }), s);
  const mine = m.sanitizePrestige({ tier: 1, highestTier: 1, prestiges: 1 });
  const commit = m.commitPrestigeChange({ base, next: mine, storage: s });
  check(commit.status === 'saved' && commit.state.tier === 2
    && commit.state.prestiges === 2,
  'prestige stale banking keeps other tab tier');
  check(m.savePrestige(mine, silent(s)) === false,
    'prestige silent write reports false');
}

// Onboarding + tutorial: monotonic seen/completed across tabs.
{
  const s = mem();
  const base = m.loadOnboardingCardsState(s);
  m.saveOnboardingCardsState(m.sanitizeOnboardingCardsState(
    { seen: true, completed: true, device: 'pad', furthestIndex: 3 }), s);
  const commit = m.commitOnboardingCardsChange({
    base,
    next: m.sanitizeOnboardingCardsState({ seen: true, completed: false, device: 'pc' }),
    storage: s,
  });
  check(commit.state.completed === true, 'onboarding stale skip keeps completed');

  const t = mem();
  const tBase = m.loadTutorialState(t);
  m.saveTutorialState({ seen: true, completed: true, step: 4 }, t);
  const tCommit = m.commitTutorialChange({
    base: tBase, next: { seen: true, completed: false, step: 1 }, storage: t,
  });
  check(tCommit.state.completed === true && tCommit.state.step === 4,
    'tutorial stale close keeps completed/step');
  check(m.saveTutorialState({ seen: true, completed: false, step: 0 }, silent(t)) === false,
    'tutorial silent write reports false');
}

// Caravan ledger: bests union, deliveries never summed.
{
  const s = mem();
  const base = m.loadCaravanLedger(s);
  m.saveCaravanLedger(s, m.normalizeCaravanLedger({
    deliveries: 3, bestBySpoke: { wind: 400 }, lastDayBySpoke: { wind: 10 },
  }));
  const commit = m.commitCaravanLedgerChange({
    base,
    next: m.normalizeCaravanLedger({
      deliveries: 1, bestBySpoke: { water: 200 }, lastDayBySpoke: { water: 11 },
    }),
    storage: s,
  });
  check(commit.status === 'saved' && commit.state.deliveries === 3
    && commit.state.bestBySpoke.wind === 400
    && commit.state.bestBySpoke.water === 200,
  'caravan stale ledger unions bests, deliveries max not sum');
  check(m.saveCaravanLedger(silent(s), m.normalizeCaravanLedger({ deliveries: 9 })) === false,
    'caravan silent write reports false');
}

// Replay store: stale import unions, explicit delete still deletes.
{
  const replay = (id) => m.sanitizeReplay({
    format: m.REPLAY_FORMAT, version: m.REPLAY_VERSION, id,
    createdAt: '2026-12-16T00:00:00.000Z',
    context: { vsMode: 'ai', stageId: 'rebind-rooftop', stageIndex: 1, opponentId: 'sensei' },
    inputs: [], ghostFrames: [[0, 0, 0, 1, 0, 100, 100, 0, 0, 0]],
    result: { winner: 'p1' },
  });
  const a = replay('replay-a');
  const b = replay('replay-b');
  check(!!a && !!b, 'replay fixtures sanitise');
  const s = mem();
  m.saveReplays([a], s);
  const commit = m.commitReplaysChange({ base: [], next: [b], storage: s });
  check(commit.status === 'saved' && commit.state.length === 2,
    'replay stale import keeps other tab replay');
  const afterDelete = m.commitReplaysChange({
    base: commit.state,
    next: commit.state.filter((r) => r.id !== a.id),
    storage: s,
  });
  check(afterDelete.state.length === 1 && afterDelete.state[0].id === b.id,
    'replay explicit delete deletes');
  const failed = m.commitReplaysChange(
    { base: afterDelete.state, next: [a], storage: quota(s) });
  check(failed.status === 'write-failed', 'replay quota reports write-failed');
}

// Custom character: canon domain guard + field diff-merge.
{
  const s = mem();
  const base = m.loadSavedCustomCharacter(s);
  const other = { ...base, name: 'Other Tab', sleeveDomain: 'fire' };
  s.setItem(m.CUSTOM_CHARACTER_STORAGE_KEY, JSON.stringify(other));
  const mine = { ...base, outfitColor: '#123456', sleeveDomain: 'dark' };
  check(m.saveCustomCharacter(mine, s) === true, 'custom character saves verified');
  const stored = m.loadSavedCustomCharacter(s);
  check(stored.name === 'Other Tab' && stored.outfitColor === '#123456',
    'custom character stale save diff-merges fields');
  check(stored.sleeveDomain === 'fire',
    'custom character Dark domain never saves (Kael-only, not selectable)');
  check(m.sanitizeCustomCharacter({ ...base, sleeveDomain: 'cipher' })
    .sleeveDomain === 'wind',
  'custom character Cipher domain coerced (Ajaye-only, not selectable)');
  check(m.saveCustomCharacter(mine, silent(s)) === false,
    'custom character silent write reports false');
}

// Host wiring guards.
const app = src('src/App.tsx');
check(app.includes('commitBattlePassChange') && app.includes('commitPrestigeChange')
  && app.includes('commitTutorialChange') && app.includes('commitReplaysChange'),
'App hosts commit battle-pass/prestige/tutorial/replays');
check(src('src/components/Tutorial.tsx').includes('commitOnboardingCardsChange'),
  'Tutorial host commits onboarding cards');
check(src('src/game/hostLinks.ts').includes('commitCaravanLedgerChange'),
  'hostLinks commits caravan ledger');

console.log(`plain-slot-commits ${n}/${n}`);

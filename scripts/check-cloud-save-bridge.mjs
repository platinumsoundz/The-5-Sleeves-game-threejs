#!/usr/bin/env node
// Checks for cloudSaveBridge: bundle export/import/checksum/merge and
// deep-link parse/build. Bundles the TS module with esbuild (Vite dep).
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'sleeves-cloud-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/cloudSaveBridge.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);

let passed = 0;
const check = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); passed++; console.log(`ok ${passed} - ${msg}`); };

check(m.CLOUD_SAVE_ENDPOINT === null && m.CLOUD_SAVE_ENABLED === false, 'cloud endpoint null / disabled (no invented backend)');
check(m.DEEP_LINK_ALLOWED_ORIGINS.length === 0, 'deep-link allowlist empty placeholder');

const prog = { level: 7, experience: 1200, achievements: { 'first-steps': 100, 'boss-sensei': 200 },
  completedQuests: ['story.intro'], unlockedAbilities: ['wind.dash'], codexUnlocked: [], counters: { 'boss-rush-clears': 3 } };
const text = m.exportCrossGameBundle(prog, 'threejs', '2026-12-14T00:00:00.000Z');
const imp = m.importCrossGameBundle(text);
check(imp.ok && imp.bundle.progression.level === 7, 'export/import round-trip');
check(imp.ok && imp.bundle.checksum === m.buildCrossGameBundle(prog, 'threejs', '2026-12-14T00:00:00.000Z').checksum, 'checksum deterministic');

const tampered = text.replace('"level": 7', '"level": 99');
const vector = m.buildCrossGameBundle({ level: 7, experience: 1200, achievements: { 'first-steps': 100 }, completedQuests: ['story.intro'], counters: { raids: 1 } }, 'roblox', '2026-12-14T00:00:00Z');
check(vector.checksum === 'e5bb2aac', 'checksum parity vector shared with Roblox Luau module');
check(!m.importCrossGameBundle(tampered).ok, 'tampered bundle rejected by checksum');
check(!m.importCrossGameBundle('{"format":"x"}').ok, 'wrong format rejected');
check(!m.importCrossGameBundle('not json').ok, 'non-JSON rejected');
const withToken = JSON.parse(text); withToken.progression.token = 'abc';
check(!m.importCrossGameBundle(JSON.stringify(withToken)).ok, 'token key rejected');
const future = JSON.parse(text); future.version = 99;
check(!m.importCrossGameBundle(JSON.stringify(future)).ok, 'future version rejected');
const dirty = m.sanitizeProgression({ level: -5, achievements: { 'Bad Id!': 1, ok_id: 5 }, completedQuests: ['a', 'a', 'NO WAY'] });
check(dirty.level === 1 && !('Bad Id!' in dirty.achievements) && dirty.completedQuests.length === 1, 'sanitise drops invalid ids, dedupes, floors level');

const merged = m.mergeProgression(prog, { level: 5, experience: 2000,
  achievements: { 'first-steps': 50, 'arena-clear': 300 }, completedQuests: ['story.dojo'],
  unlockedAbilities: [], codexUnlocked: ['sensei'], counters: { 'boss-rush-clears': 2, raids: 1 } });
check(merged.level === 7 && merged.experience === 2000, 'merge max level/xp');
check(Object.keys(merged.achievements).length === 3 && merged.achievements['first-steps'] === 50, 'merge union achievements, earliest unlock kept');
check(merged.completedQuests.join() === 'story.dojo,story.intro' && merged.counters['boss-rush-clears'] === 3 && merged.counters.raids === 1, 'merge union quests, counters max not sum');
const remerged = m.mergeProgression(merged, prog);
check(JSON.stringify(remerged) === JSON.stringify(merged), 're-import merge is idempotent (no inflation)');

// Deep links: inert by default, strict with a test-only allowlist.
check(!m.buildDeepLink('guild', { game: 'threejs' }).ok, 'build inert with empty allowlist');
check(!m.parseDeepLink('https://guild.example.invalid/guild?game=threejs').ok, 'parse rejects unlisted origin');
const allow = ['https://guild.example.invalid'];
const built = m.buildDeepLink('guild', { game: 'threejs', achievement: 'first-steps' }, allow);
check(built.ok && built.url === 'https://guild.example.invalid/guild?achievement=first-steps&game=threejs', 'build exact origin + sorted params');
const parsed = m.parseDeepLink(built.url, allow);
check(parsed.ok && parsed.target === 'guild' && parsed.params.game === 'threejs', 'parse round-trip');
check(!m.parseDeepLink('https://guild.example.invalid.evil.invalid/guild', allow).ok, 'suffix-domain origin rejected (exact match only)');
check(!m.parseDeepLink('https://sub.guild.example.invalid/guild', allow).ok, 'subdomain rejected');
check(!m.parseDeepLink('http://guild.example.invalid/guild', allow).ok, 'http rejected');
check(!m.parseDeepLink('https://guild.example.invalid/guild?token=abc', allow).ok, 'token param rejected');
check(!m.parseDeepLink('https://guild.example.invalid/guild?email=a@b.c', allow).ok, 'PII param rejected');
check(!m.parseDeepLink('https://guild.example.invalid/other', allow).ok, 'unknown path rejected');
check(!m.parseDeepLink('https://user:pass@guild.example.invalid/guild', allow).ok, 'credentials in URL rejected');
check(!m.buildDeepLink('smarthub', { panel: 'Bad Panel!' }, allow).ok, 'invalid param value rejected on build');
check(!m.buildDeepLink('guild', {}, ['https://guild.example.invalid/path']).ok, 'non-origin allowlist entry ignored');

// Anti-cheat / canon: forged reward fields refuse the bundle, Dark/Cipher
// domain ids are dropped, display counters are sanity-capped.
const withReward = JSON.parse(text); withReward.progression.counters = { balance: 999999 };
check(!m.importCrossGameBundle(JSON.stringify(withReward)).ok, 'nested balance/reward key rejected');
const canon = m.sanitizeProgression({ unlockedAbilities: ['dark-domain', 'cipher-selectable', 'cipher-night', 'wind.dash'],
  codexUnlocked: ['domain-cipher', 'sensei'], counters: { 'dark-domain-clears': 3, raids: 2 } });
check(canon.unlockedAbilities.join() === 'cipher-night,wind.dash', 'canon-forbidden ability ids dropped, legit Cipher id kept');
check(canon.codexUnlocked.join() === 'sensei' && !('dark-domain-clears' in canon.counters), 'canon-forbidden codex/counter ids dropped');
const forged = m.sanitizeProgression({ level: 999999999, experience: 1e15, counters: { raids: 1e15 } });
check(forged.level === m.MAX_PROGRESSION_LEVEL && forged.experience === m.MAX_PROGRESSION_COUNT
  && forged.counters.raids === m.MAX_PROGRESSION_COUNT, 'forged level/xp/counters sanity-capped (display-only)');

// Slice B: every sibling game is a valid source, identity/morality
// refuse, and the bundle cloud attempt fails closed with no fetch.
for (const g of ['3d', 'playfield']) {
  check(m.importCrossGameBundle(m.exportCrossGameBundle(prog, g, '2026-12-16T00:00:00.000Z')).ok,
    `source game ${g} bundle round-trips`);
}
for (const field of ['morality', 'element', 'identity', 'operative', 'alignment']) {
  const poisoned = JSON.parse(text); poisoned.progression[field] = 'x';
  check(!m.importCrossGameBundle(JSON.stringify(poisoned)).ok, `${field} key rejected`);
}
let fetchCalls = 0;
const fetchImpl = async () => { fetchCalls++; throw new Error('must not be called'); };
check((await m.attemptCloudSync(imp.bundle, { fetchImpl })).error === 'endpoint-not-configured',
  'attemptCloudSync endpoint null refuses');
check((await m.attemptCloudSync(imp.bundle,
  { endpoint: 'https://evil.example/sync', fetchImpl })).error === 'endpoint-not-allowed',
  'attemptCloudSync off-allowlist endpoint refuses');
check((await m.attemptCloudSync(imp.bundle, {
  endpoint: 'https://guild-world.vercel.app/sync',
  endpointAllowlist: ['https://guild-world.vercel.app'], fetchImpl,
})).error === 'sync-not-implemented', 'attemptCloudSync never sends (not implemented)');
check(fetchCalls === 0, 'attemptCloudSync made zero network calls');
check((await m.attemptCloudSync({ forged: true }, { fetchImpl })).synced === false,
  'attemptCloudSync invalid bundle refuses');

console.log(`\n${passed}/${passed} cloud-save-bridge checks passed`);

#!/usr/bin/env node
// Checks for the tiered save model in cloudSaveBridge (mirrors the 3D
// game's test/save-tiers.test.js — same ids, labels and rules).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'sleeves-tiers-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/cloudSaveBridge.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);

let passed = 0;
const check = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); passed++; console.log(`ok ${passed} - ${msg}`); };

const T = '2026-12-15T00:00:00.000Z';
const prog = { level: 7, experience: 100, achievements: { 'first-steps': 1 },
  completedQuests: [], unlockedAbilities: [], codexUnlocked: [], counters: { raids: 2 } };

check(m.SAVE_TIERS.join() === 'local-primary,email-cloud-secondary,host-online', 'tier ids mirrored');
check(m.SAVE_TIER_CONFIG.offline.primary === 'local-primary'
  && m.SAVE_TIER_CONFIG.offline.secondary === 'email-cloud-secondary'
  && m.SAVE_TIER_CONFIG.offline.accountRequired === false
  && m.SAVE_TIER_CONFIG.offline.emailSyncEnabled === false
  && m.SAVE_TIER_CONFIG.offline.endpoint === null, 'offline local-first, email secondary disabled');
check(m.SAVE_TIER_CONFIG.online.primary === 'host-online'
  && m.SAVE_TIER_CONFIG.online.persistentServerLive === false
  && m.SAVE_TIER_CONFIG.online.endpoint === null, 'online host-saved, no server invented');
check(m.SAVE_TIER_CONFIG.clientRankTrusted === false
  && m.SAVE_TIER_CONFIG.clientCreditsTrusted === false
  && m.SAVE_TIER_CONFIG.creditsConvertToPaidBalance === false,
'client rank/credits untrusted, credits never convert');

check(m.planSaveRoute({ mode: 'offline' }).route.join() === 'local-primary', 'offline routes local-only today');
check(m.planSaveRoute({ mode: 'offline', serverValidated: true }).emailSync === 'disabled-endpoint-null',
  'client claim alone never enables email sync');
const onlineRoute = m.planSaveRoute({ mode: 'online', serverValidated: true });
check(onlineRoute.route.join() === 'host-online' && onlineRoute.hostIsAuthority === true
  && onlineRoute.exportOnSessionEnd === true, 'online routes host-only with session-end export');
const future = structuredClone(m.SAVE_TIER_CONFIG);
future.offline.emailSyncEnabled = true; future.offline.endpoint = 'https://example.invalid';
future.online.persistentServerLive = true; future.online.endpoint = 'https://example.invalid';
check(m.planSaveRoute({ mode: 'offline', config: future }).route.join() === 'local-primary',
  'future email leg still needs server validation');
check(m.planSaveRoute({ mode: 'offline', config: future, serverValidated: true }).route.join()
  === 'local-primary,email-cloud-secondary', 'future offline route local then email');
check(m.planSaveRoute({ mode: 'online', config: future, serverValidated: true }).route.join()
  === 'email-cloud-secondary', 'future online route email after login');

const save = m.createTieredSave({ mode: 'offline', revision: 3, cheatAssisted: true,
  updatedAt: T, progression: { ...prog, rank: 'owner', credits: 9999, balance: 5,
    unlockedAbilities: ['wind.dash', 'dark-domain', 'cipher-selectable'] } });
check(!/"rank"|"credits"|"balance"/.test(JSON.stringify(save)), 'no rank/credits/balance emitted');
check(save.tier === 'local-primary' && save.cheatAssisted === true, 'tier + cheat flag carried');
check(save.progression.unlockedAbilities.join() === 'wind.dash', 'canon-forbidden ids dropped');
check(m.validateTieredSave(save).ok, 'envelope validates');
check(!m.validateTieredSave({ ...save, credits: 1 }).ok, 'forbidden field refuses');
check(m.validateTieredSave({ ...save, revision: 99 }).error === 'checksum-mismatch',
  'tampered revision caught by checksum');
const onlineSave = m.createTieredSave({ mode: 'online', progression: prog, updatedAt: T });
check(onlineSave.tier === 'host-online'
  && m.validateTieredSave({ ...onlineSave, tier: 'local-primary' }).error === 'tier-mode-mismatch',
'tier must match mode');

const local = m.createTieredSave({ mode: 'offline', progression: prog, revision: 5, updatedAt: T });
const cloud = m.createTieredSave({ mode: 'offline', origin: 'email-cloud', revision: 2,
  updatedAt: T, progression: { ...prog, achievements: { 'arena-clear': 2 }, counters: { raids: 9 } } });
const kept = m.resolveTieredConflict(local, cloud);
check(kept.ok && kept.source === 'local' && kept.action === 'keep-local-push-to-cloud'
  && kept.save.revision === 5, 'older cloud never overwrites newer local');
check(Object.keys(kept.save.progression.achievements).sort().join() === 'arena-clear,first-steps'
  && kept.save.progression.counters.raids === 9, 'monotonic merge unions/max, never sums');
check(m.resolveTieredConflict(local,
  m.createTieredSave({ mode: 'offline', origin: 'email-cloud', revision: 6, updatedAt: T, progression: prog }),
).action === 'accept-incoming', 'newer cloud revision accepted');
check(m.resolveTieredConflict(local, local).action === 'identical', 'identical save no conflict');

const cheatLocal = m.createTieredSave({ mode: 'offline', progression: prog, revision: 4,
  updatedAt: T, cheatAssisted: true });
const equalCloud = m.createTieredSave({ mode: 'offline', origin: 'email-cloud', revision: 4,
  updatedAt: T, progression: { ...prog, level: 8 } });
const equal = m.resolveTieredConflict(cheatLocal, equalCloud);
check(equal.conflict === true && equal.action === 'keep-local-equal-revision'
  && equal.save.cheatAssisted === true, 'equal revision keeps local, cheat flag sticky');
const guest = m.createTieredSave({ mode: 'online', origin: 'local', revision: 4, updatedAt: T, progression: prog });
const hostSave = m.createTieredSave({ mode: 'online', origin: 'host', revision: 4,
  updatedAt: T, progression: { ...prog, level: 8 } });
check(m.resolveTieredConflict(guest, hostSave).action === 'accept-host-equal-revision',
  'host wins equal revision online');
check(m.resolveTieredConflict(local, hostSave).error === 'mode-mismatch', 'mode mismatch refuses');

const host = m.createHostSaveStore({ sessionId: 'lobby-1' });
const mk = (revision, achievements = { 'first-steps': 1 }) => m.createTieredSave({
  mode: 'online', revision, updatedAt: T, sessionId: 'lobby-1',
  progression: { ...prog, achievements } });
check(host.record('guest-a', mk(1)).ok, 'host records guest snapshot');
check(host.record('guest-a', mk(1)).duplicate === true, 'identical re-record idempotent');
check(host.record('guest-a', mk(1, { other: 1 })).error === 'equal-revision-conflict',
  'equal-revision divergence refuses');
check(host.record('guest-a', mk(2)).ok && host.record('guest-a', mk(1)).error === 'stale-revision',
  'stale revision refuses');
check(host.record('guest-b',
  m.createTieredSave({ mode: 'offline', progression: prog, updatedAt: T })).error === 'not-online-save',
'offline save refused by host store');
const exported = host.exportFor('guest-a');
check(exported.ok && exported.save.origin === 'host' && exported.save.revision === 2,
  'guest export on session end');
check(!host.exportFor('nobody').ok, 'unknown slot has no export');
const newHost = m.createHostSaveStore({ sessionId: 'lobby-2' });
const migrated = newHost.importSnapshot(host.exportAll());
check(migrated.ok && migrated.imported === 1 && migrated.duplicates === 0, 'host migration imports store');
const remigrated = newHost.importSnapshot(newHost.exportAll());
check(remigrated.ok && remigrated.imported === 0 && remigrated.duplicates === 1,
  're-import duplicates nothing');
check(newHost.exportFor('guest-a').save.revision === 2, 'migrated save intact');

const claimHost = m.createHostSaveStore({ sessionId: 'lobby-1' });
claimHost.record('guest-a', m.createTieredSave({ mode: 'online', revision: 2, updatedAt: T,
  cheatAssisted: true, progression: prog }));
const claimSave = claimHost.exportFor('guest-a').save;
check(m.planHostSaveClaim(claimSave, { serverValidated: true }).error === 'persistent-server-not-live',
  'claim refuses until persistent server live');
check(m.planHostSaveClaim(claimSave, { config: future }).error === 'email-login-required',
  'claim needs email login');
const claim = m.planHostSaveClaim(claimSave, { config: future, serverValidated: true });
check(claim.ok && claim.action === 'import-to-email-account' && claim.cheatAssisted === true
  && claim.creditsExcluded === true && claim.creditsConvertToPaidBalance === false
  && claim.rankSource === 'server-only', 'claim imports once, flag travels, credits excluded');
check(m.planHostSaveClaim(claimSave, { config: future, serverValidated: true,
  claimedChecksums: [claimSave.checksum] }).error === 'already-claimed-no-duplication',
'already-claimed checksum refuses (no duplication)');

const sync = await m.attemptEmailCloudSync(local);
check(!sync.ok && !sync.synced && sync.error === 'endpoint-not-configured',
  'email sync prep refuses with endpoint null');
check(/Saved on this device first/.test(m.saveTierStatus({ mode: 'offline' }).label)
  && /not connected yet/.test(m.saveTierStatus({ mode: 'offline' }).label),
'offline status copy honest');
check(/saved by the session host/.test(m.saveTierStatus({ mode: 'online' }).label)
  && m.saveTierStatus({ mode: 'offline' }).accountRequired === false,
'online status copy honest, no account required');

const panel = readFileSync('src/components/RanksCheatsPanel.tsx', 'utf8');
check(panel.includes('saveTierStatus'), 'save-tier status wired into account panel');

console.log(`\n${passed}/${passed} save-tier checks passed`);

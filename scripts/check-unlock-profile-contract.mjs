#!/usr/bin/env node
// Unlock/profile contract v1 checks (2026-12-16): descriptor, fail-closed
// Guild SSO import, tiered exactly-once autosave, cosmetic-only
// entitlements, exactly-once unlocks; registry examples cross-checked
// against the live tracked-achievements catalogue.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'sleeves-upc-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${process.cwd()}/src/game/unlockProfileContract.ts';\n` +
  `export { TRACKED_ACHIEVEMENT_IDS } from '${process.cwd()}/src/game/achievementsTracker.ts';\n` +
  `export { writeCampaignSave, loadCampaignSaveResult } from '${process.cwd()}/src/game/saveSlots.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let passed = 0;
const check = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); passed++; console.log(`ok ${passed} - ${msg}`); };
const D = m.UNLOCK_PROFILE_DESCRIPTOR;

check(m.validateUnlockProfileDescriptor(D).ok, 'descriptor validates');
const bad = structuredClone(D); bad.entitlements.payToWin = true;
check(!m.validateUnlockProfileDescriptor(bad).ok, 'pay-to-win tamper fails validation');
const live = new Set(m.TRACKED_ACHIEVEMENT_IDS);
check(D.achievementRegistryExamples.every((a) => live.has(a.id) && a.grantsPower === false),
  'registry examples in live tracked catalogue, grant no power');
const off = m.importGuildSsoProfile({ accountId: 'a1', rank: 'owner' }, { gameId: D.gameId, online: false, verified: true });
check(!off.imported && off.reason === 'offline-guest' && !off.blocked && off.profile.offlinePlayable,
  'SSO offline fail-closed to guest, unblocked');
const unv = m.importGuildSsoProfile({ accountId: 'a1' }, { gameId: D.gameId, online: true, verified: false });
check(!unv.imported && unv.reason === 'unverified-claim', 'unverified claim imports nothing');
const ver = m.importGuildSsoProfile({ accountId: 'acct-1', displayName: 'Fan', element: 'dark', rank: 'owner',
  credits: 999, email: 'x@example.invalid' }, { gameId: D.gameId, online: true, verified: true,
  messageOrigin: m.GUILD_PROFILE_HANDOFF.issuerOrigin, codeDigest: 'a'.repeat(64) });
check(ver.imported && ver.profile.rank === 'player' && ver.profile.credits === 0 && ver.profile.element === null
  && !JSON.stringify(ver.profile).includes('example.invalid'), 'verified import allowlist-only, Dark not selectable');
const first = m.planAutosave({ gameId: D.gameId, revision: 2, checksum: 'abc', currentRevision: 1 });
check(first.tier === 'local-primary' && first.action === 'write', 'offline autosave local-primary');
check(m.planAutosave({ gameId: D.gameId, revision: 2, checksum: 'abc', appliedKeys: [first.idempotencyKey], currentRevision: 2 }).action === 'no-op-duplicate',
  'autosave exactly-once duplicate no-op');
check(m.planAutosave({ gameId: D.gameId, revision: 1, checksum: 'old', currentRevision: 2 }).action === 'refuse',
  'older autosave never overwrites newer');
check(m.planAutosave({ gameId: D.gameId, mode: 'online', revision: 3, checksum: 'h' }).action === 'keep-local-export',
  'online no-host keeps local export, unblocked');
check(m.checkEntitlement({ id: 'f-1', kind: 'profile-frame' }, ['f-1']).allowed, 'cosmetic entitlement allowed');
check(!m.checkEntitlement({ id: 'g-1', kind: 'gun' }, ['g-1']).allowed
  && !m.checkEntitlement({ id: 'c-1', kind: 'credits' }, ['c-1']).allowed
  && m.checkEntitlement({ id: 'x-1', kind: 'mystery' }, ['x-1']).reason === 'unknown-kind-fail-closed',
  'power/currency denied, unknown fail-closed');
const a = m.awardUnlock({ unlocked: [], credits: 0 }, 'first-down', { gameId: D.gameId, rewardCredits: 10 });
const b = m.awardUnlock(a.state, 'first-down', { gameId: D.gameId, rewardCredits: 10 });
check(a.action === 'unlocked' && b.action === 'no-op-duplicate' && b.state.credits === 10
  && a.creditsConvertibleToPaidBalance === false, 'unlock exactly-once, credits never paid');
const now = 1000000;
const handoff = { protocol: 'guild.sso', version: 1, type: 'handoff',
  issuerOrigin: m.GUILD_PROFILE_HANDOFF.issuerOrigin, audience: D.gameId,
  codeDigest: 'c'.repeat(64), issuedAt: now, expiresAt: now + 60000, returnPath: '/' };
const hv = m.validateGuildProfileHandoff(handoff,
  { messageOrigin: m.GUILD_PROFILE_HANDOFF.issuerOrigin, now, audience: D.gameId });
check(hv.ok && !hv.redeemAllowed && !hv.importAllowed && hv.endpoint === null
  && m.GUILD_PROFILE_HANDOFF.endpoint === null, 'Guild handoff exact-origin digest-only endpoint-null fail-closed');
check(!m.validateGuildProfileHandoff({ ...handoff, code: 'raw' },
  { messageOrigin: m.GUILD_PROFILE_HANDOFF.issuerOrigin, now, audience: D.gameId }).ok
  && !m.validateGuildProfileHandoff(handoff,
  { messageOrigin: 'https://example.invalid', now, audience: D.gameId }).ok,
  'raw code / wrong origin handoff rejected');
check(m.planAutosave({ gameId: D.gameId, accountLinked: true, cloudEnabled: true,
  revision: 3, checksum: 'c' }).secondary === null, 'cloud endpoint null: no sync scheduled');
const mem = new Map();
const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
const guard = m.createAutosaveGuard({ gameId: D.gameId, storage });
const gp = guard.plan(m.autosaveChecksum('a'));
check(gp.action === 'write' && guard.commit(gp).ok
  && m.createAutosaveGuard({ gameId: D.gameId, storage })
    .plan(m.autosaveChecksum('a')).action === 'no-op-duplicate',
  'autosave guard exactly-once across reload');
const campMem = new Map();
const campStorage = { getItem: (k) => campMem.get(k) ?? null,
  setItem: (k, v) => campMem.set(k, String(v)), removeItem: (k) => campMem.delete(k) };
const camp1 = m.writeCampaignSave(campStorage, 'ajaye-saga', 'local', { progression: { level: 2 } });
const campDup = m.writeCampaignSave(campStorage, 'ajaye-saga', 'local', { progression: { level: 2 } });
check(camp1.revision === 1 && campDup.duplicate === true && campDup.revision === 1,
  'campaign autosave exactly-once duplicate no-op');
const campKey = [...campMem.keys()].find((k) => !k.endsWith('.backup'));
const external = JSON.parse(campMem.get(campKey));
external.revision = 9; external.checksum = 'external-newer';
external.state = { progression: { level: 8 } };
campMem.set(campKey, JSON.stringify(external));
const campConflict = m.writeCampaignSave(campStorage, 'ajaye-saga', 'local', { progression: { level: 3 } });
check(campConflict.conflict === true && !campConflict.persisted
  && m.loadCampaignSaveResult(campStorage, 'ajaye-saga', 'local').save.state.progression.level === 8,
  'external newer campaign save conflict, never overwritten');
console.log(`unlock-profile-contract checks=${passed} pass`);

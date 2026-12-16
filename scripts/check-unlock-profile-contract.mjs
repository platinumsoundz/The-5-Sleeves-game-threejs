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
  `export { TRACKED_ACHIEVEMENT_IDS } from '${process.cwd()}/src/game/achievementsTracker.ts';\n`);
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
  credits: 999, email: 'x@example.invalid', token: 'nope' }, { gameId: D.gameId, online: true, verified: true });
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
console.log(`unlock-profile-contract checks=${passed} pass`);

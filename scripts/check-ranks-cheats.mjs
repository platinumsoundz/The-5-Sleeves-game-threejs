#!/usr/bin/env node
// Checks for ranksCheats: rank/permission model, achievement-unlocked
// cheats, owner panel/audit, account + multiplayer prep. Mirrors
// 3d/test/ranks-cheats.test.js (same shared design, same ids).
// Bundles the TS module with esbuild (Vite dep).
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'sleeves-ranks-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/ranksCheats.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);

let passed = 0;
const check = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); passed++; console.log(`ok ${passed} - ${msg}`); };

const ALL = ['rising', 'sleeve-adept', 'first-quest', 'first-steps', 'landmarks',
  'wall-runner', 'five-channels', 'pylons', 'perfect-parry', 'combo-5',
  'held-together', 'boss', 'caches', 'arena-win', 'road-held',
  'hostiles-25', 'boss-rush-clear', 'stabilised', 'questing', 'new-region',
  'hostiles-down', 'seasoned', 'raider-bane', 'tower-entered', 'spar-won', 'first-link'];

check(m.RANKS.join() === 'owner,admin,moderator,vip,player,guest', 'rank order owner>admin>moderator>vip>player>guest');
check(m.can('owner', 'owner.panel') && m.canGrantRank('owner', 'owner'), 'owner: all + owner panel + grant ranks');
check(m.can('admin', 'world.controls') && m.canGrantRank('admin', 'moderator')
  && m.canGrantRank('admin', 'vip') && !m.canGrantRank('admin', 'admin')
  && !m.can('admin', 'owner.panel'), 'admin: moderation/world controls, grants mod/vip only');
check(m.can('moderator', 'moderation.kick') && m.can('moderator', 'moderation.mute')
  && m.can('moderator', 'moderation.reports.review')
  && !m.can('moderator', 'world.controls'), 'moderator: kick/mute/reports only');
check(m.can('vip', 'cosmetic.vip') && m.can('vip', 'qol.vip')
  && !m.can('vip', 'moderation.kick') && !m.can('vip', 'world.controls'),
  'vip: cosmetic/QoL only, no power/moderation');
check(m.can('player', 'play.online') && m.can('guest', 'play.offline')
  && !m.can('guest', 'play.online') && !m.can('guest', 'cloud.save'),
  'player normal; guest offline/local');
check(m.resolveRank({ rank: 'owner' }).rank === 'guest', 'unvalidated client claim fails closed to guest');
check(m.resolveRank({ rank: 'admin', serverValidated: true }).rank === 'admin', 'server-validated rank honoured');
check(m.ACCOUNT_CONFIG.endpoint === null && m.ACCOUNT_CONFIG.enabled === false
  && m.ACCOUNT_CONFIG.offlineStoryRequiresAccount === false,
  'account endpoint null/disabled; offline story needs no account');
const session = await m.validateSession({ rank: 'owner', serverValidated: true });
check(!session.ok && session.error === 'auth-endpoint-disabled' && session.rank === 'guest',
  'validateSession refuses while endpoint disabled');
const sync = await m.attemptAccountCloudSync({ rank: 'owner', serverValidated: true });
check(!sync.synced && sync.error === 'auth-endpoint-disabled', 'cloud sync prep refuses while disabled');
check(/no account needed for story/.test(m.accountPrepDescriptor().label),
  'account descriptor honest: guest, account optional');

const ids = m.CHEATS.map((c) => c.id);
check(['moon-gravity', 'big-head', 'rainbow-trail', 'weather-time-control',
  'infinite-glide-stamina', 'companion-spawn', 'photo-filters',
  'cheat-vehicle', 'cheat-gun'].every((id) => ids.includes(id)),
  'cheat registry has fun cheats + cheat vehicle + cheat gun');
check(m.CHEATS.every((c) => c.label.startsWith('CHEAT — ') && c.unlockAnyOf.length >= 1),
  'every cheat labelled CHEAT and achievement-gated');
check(m.CHEAT_VEHICLES.every((v) => v.label.startsWith('CHEAT vehicle'))
  && m.CHEAT_GUNS.every((g) => g.label.startsWith('CHEAT gun')),
  'cheat vehicles/guns labelled cheat, not canon rewards');
check(m.isCheatUnlocked('moon-gravity', ['sleeve-adept'])
  && m.isCheatUnlocked('moon-gravity', ['rising'])
  && !m.isCheatUnlocked('cheat-gun', ['first-steps'])
  && m.unlockedCheats(ALL).length === m.CHEATS.length,
  'cheats unlock via achievements from either 3D catalogue');
const base = { unlockedAchievementIds: ALL };
check(m.evaluateCheatUse('cheat-vehicle', { ...base, mode: 'free-roam' }).allowed
  && m.evaluateCheatUse('cheat-gun', { ...base, mode: 'free-roam' }).allowed,
  'vehicle/gun cheats allowed in free-roam');
check(['ranked', 'pvp', 'story-critical', 'story'].every((mode) =>
  !m.evaluateCheatUse('cheat-vehicle', { ...base, mode }).allowed
  && !m.evaluateCheatUse('cheat-gun', { ...base, mode }).allowed),
  'vehicle/gun cheats disabled ranked/PvP/story-critical/story');
check(m.evaluateCheatUse('big-head', { ...base, mode: 'story' }).allowed
  && !m.evaluateCheatUse('big-head', { ...base, mode: 'pvp' }).allowed,
  'cosmetic cheats in story, never PvP');
const mp = { mode: 'multiplayer', multiplayer: true, unlockedAchievementIds: ALL };
check(!m.evaluateCheatUse('cheat-gun', mp).allowed
  && !m.evaluateCheatUse('cheat-gun', { ...mp, cheatSessionFlag: true, cheatSessionFlagSetByRank: 'player' }).allowed
  && m.evaluateCheatUse('cheat-gun', { ...mp, cheatSessionFlag: true, cheatSessionFlagSetByHost: true }).allowed
  && m.evaluateCheatUse('cheat-gun', { ...mp, cheatSessionFlag: true, cheatSessionFlagSetByRank: 'owner' }).allowed,
  'multiplayer cheats need host/owner cheat-session flag');

const cheatSession = m.createCheatSession({ mode: 'free-roam', unlockedAchievementIds: ALL });
check(!cheatSession.cheatAssisted && cheatSession.toggle('moon-gravity', true).ok
  && cheatSession.cheatAssisted && cheatSession.achievementsPaused
  && cheatSession.leaderboardsPaused, 'cheat use flags cheat-assisted, pauses achievements/leaderboards');
cheatSession.toggle('moon-gravity', false);
check(cheatSession.cheatAssisted, 'cheat-assisted sticky after toggling off');
const fx = m.cheatEffects(['moon-gravity', 'big-head', 'rainbow-trail',
  'infinite-glide-stamina', 'cheat-vehicle', 'cheat-gun']);
check(fx.gravityScale === 0.35 && fx.headScale === 1.8 && fx.rainbowTrail
  && fx.infiniteGlideStamina && fx.vehicleMode && fx.gunMode, 'cheat effects descriptor');
let veh = { vehicleId: 'cheat-buggy', x: 0, z: 0, yaw: 0, speed: 0 };
for (let i = 0; i < 30; i++) veh = m.stepCheatVehicle(veh, { throttle: 1, steer: 0 }, 1 / 30);
check(veh.speed > 0 && veh.speed <= 14 && veh.z > 0 && veh.cheat === true, 'cheat vehicle step');
const shot = m.fireCheatGun({ gunId: 'cheat-pulse-gun', lastFiredAt: 0 }, 1000);
check(shot.fired && shot.cheat === true
  && !m.fireCheatGun({ gunId: 'cheat-pulse-gun', lastFiredAt: shot.lastFiredAt }, 1100).fired,
  'cheat gun cooldown');

check(m.ownerPanelDescriptor('owner').visible
  && ['admin', 'moderator', 'vip', 'player', 'guest'].every((r) => !m.ownerPanelDescriptor(r).visible),
  'owner panel owner-only, hidden otherwise');
const audit = m.createAuditLog();
m.grantRank('owner', 'user-1', 'admin', audit);
m.grantRank('admin', 'user-2', 'owner', audit);
check(audit.list('owner').length === 2 && audit.list('owner')[1].ok === false
  && audit.list('admin').length === 0, 'audit log owner-only, denied grants audited');
check(m.grantRank('admin', 'user-1', 'moderator', audit).ok
  && !m.grantRank('admin', 'user-1', 'admin', audit).ok
  && m.moderationAction('moderator', 'kick', 'user-9', audit).ok
  && !m.moderationAction('vip', 'mute', 'user-9', audit).ok,
  'grant/moderation permission enforcement (prep)');
const mpSession = m.prepareMultiplayerSession({
  hostId: 'host-1',
  members: [
    { id: 'host-1', claim: { serverValidated: true, rank: 'player' } },
    { id: 'guest-1', claim: { rank: 'owner' } },
    { id: 'mod-1', claim: { serverValidated: true, rank: 'moderator' } },
  ],
  cheatSessionFlag: true, cheatSessionFlagSetById: 'mod-1',
});
check(mpSession.cheatSessionFlag === false
  && mpSession.members.find((x) => x.id === 'guest-1').rank === 'guest'
  && mpSession.members.find((x) => x.id === 'guest-1').canJoin === false
  && m.MULTIPLAYER_PREP.enabled === false,
  'multiplayer prep: unvalidated fail-closed, flag host/owner only, not live');

// --- Expansion: bigger cheat list, VIP early access, staff help + gifts ---
check(m.CHEATS.length === 22 && new Set(m.CHEATS.map((c) => c.id)).size === 22
  && ['tiny-mode', 'confetti-trail', 'lantern-glow', 'wardrobe-preview', 'map-reveal',
    'super-speed', 'super-jump', 'infinite-sprint', 'no-fall-damage', 'invulnerable',
    'slow-motion', 'loot-magnet', 'zero-gravity'].every((id) => ids.includes(id)),
  'expanded cheat list: 22 unique cheats');
check(m.CHEATS.every((c) => c.label.startsWith('CHEAT — ')
    && c.allowedModes.every((mode) => ['free-roam', 'story'].includes(mode)))
  && m.unlockedCheats(ALL).length === m.CHEATS.length
  && m.CHEATS.every((c) => ['ranked', 'pvp', 'story-critical'].every((mode) =>
    !m.evaluateCheatUse(c.id, { mode, unlockedAchievementIds: ALL }).allowed)),
  'all cheats labelled/achievement-gated, blocked ranked/PvP/story-critical');
const fx2 = m.cheatEffects(['super-speed', 'super-jump', 'infinite-sprint',
  'invulnerable', 'slow-motion', 'tiny-mode', 'loot-magnet']);
check(fx2.moveSpeedScale === 1.6 && fx2.jumpScale === 1.8 && fx2.infiniteSprintStamina
  && fx2.damageTakenScale === 0 && fx2.timeScale === 0.5 && fx2.bodyScale === 0.6
  && fx2.lootMagnetRadius === 8 && m.cheatEffects([]).moveSpeedScale === 1,
  'expanded cheat effects descriptor');
const vipCtx = { rank: 'vip', rankServerValidated: true, unlockedAchievementIds: [] };
check(m.CHEATS.filter((c) => c.vipEarlyAccess).length >= 7
  && m.CHEATS.filter((c) => c.vipEarlyAccess)
    .every((c) => ['cosmetic', 'qol'].includes(c.category)
      && m.hasVipEarlyAccess(c.id, 'vip', true)
      && m.evaluateCheatUse(c.id, { ...vipCtx, mode: 'free-roam' }).reason === 'vip-early-access'),
  'VIP early access: flagged cosmetic/QoL cheats only');
check(['cheat-gun', 'cheat-vehicle', 'invulnerable', 'super-speed']
    .every((id) => !m.hasVipEarlyAccess(id, 'owner', true)
      && !m.evaluateCheatUse(id, { ...vipCtx, mode: 'free-roam' }).allowed)
  && !m.hasVipEarlyAccess('tiny-mode', 'vip', false)
  && !m.hasVipEarlyAccess('tiny-mode', 'player', true)
  && m.hasVipEarlyAccess('tiny-mode', 'moderator', true)
  && !m.evaluateCheatUse('tiny-mode', { ...vipCtx, mode: 'pvp' }).allowed
  && !m.evaluateCheatUse('tiny-mode', { ...vipCtx, mode: 'multiplayer', multiplayer: true }).allowed
  && m.accessibleCheats({ rank: 'vip', unlockedAchievementIds: [] }).length === 0,
  'VIP early access fail-closed: unvalidated/player/power/blocked/multiplayer');
check(m.VIP_EARLY_ACCESS_FEATURES.length >= 6
  && m.VIP_EARLY_ACCESS_FEATURES.every((f) => ['cosmetic', 'qol'].includes(f.kind)
    && f.power === false && f.moderation === false)
  && m.evaluateVipFeature('menu-themes', { phase: 'early', rank: 'vip', rankServerValidated: true }).allowed
  && !m.evaluateVipFeature('menu-themes', { phase: 'early', rank: 'vip' }).allowed
  && !m.evaluateVipFeature('menu-themes', { phase: 'early', rank: 'player', rankServerValidated: true }).allowed
  && m.evaluateVipFeature('menu-themes', { phase: 'general', rank: 'guest' }).allowed
  && !m.evaluateVipFeature('bogus', { phase: 'early', rank: 'owner', rankServerValidated: true }).allowed
  && m.can('vip', 'vip.early-access') && !m.can('player', 'vip.early-access'),
  'VIP early-access features cosmetic/QoL power:false fail-closed');
check(['moderator', 'admin', 'owner'].every((r) => m.can(r, 'help.respond')
    && m.can(r, 'help.gift.money') && m.staffHelpDescriptor(r, true).visible
    && !m.staffHelpDescriptor(r, false).visible)
  && ['vip', 'player', 'guest'].every((r) => !m.can(r, 'help.gift.money')
    && !m.staffHelpDescriptor(r, true).visible)
  && m.can('admin', 'help.manage') && !m.can('moderator', 'help.manage')
  && m.giftCapsFor('vip') === null
  && m.GIFT_CAPS.owner.perGift > m.GIFT_CAPS.admin.perGift
  && m.GIFT_CAPS.admin.perGift > m.GIFT_CAPS.moderator.perGift,
  'staff help mod/admin/owner only, gift caps scale by rank');
const helpAudit = m.createAuditLog();
const queue = m.createHelpQueue({ auditLog: helpAudit });
const player = { playerId: 'p1', playerRank: 'player', rankServerValidated: true };
check(!queue.request({ ...player, rankServerValidated: false, category: 'stuck', message: 'stuck here', at: 0 }).ok
  && !queue.request({ playerId: 'g1', playerRank: 'guest', rankServerValidated: true, category: 'stuck', message: 'help me', at: 0 }).ok,
  'help request needs validated account (guest/unvalidated fail closed)');
const ticket = queue.request({ ...player, category: 'stuck', message: 'stuck in a wall', at: 0 });
check(ticket.ok && queue.request({ ...player, category: 'bug', message: 'another issue', at: 1000 }).reason === 'request-cooldown',
  'help request accepted + cooldown');
const mod = { actorId: 'm1', actorRank: 'moderator', rankServerValidated: true };
check(!queue.claim({ ticketId: ticket.ticket.id, ...mod, rankServerValidated: false }).ok
  && !queue.claim({ ticketId: ticket.ticket.id, actorId: 'v1', actorRank: 'vip', rankServerValidated: true }).ok
  && queue.claim({ ticketId: ticket.ticket.id, ...mod }).ok
  && !queue.resolve({ ticketId: ticket.ticket.id, actorId: 'm2', actorRank: 'moderator', rankServerValidated: true }).ok
  && queue.escalate({ ticketId: ticket.ticket.id, ...mod }).ok
  && !queue.claim({ ticketId: ticket.ticket.id, ...mod }).ok
  && queue.claim({ ticketId: ticket.ticket.id, actorId: 'a1', actorRank: 'admin', rankServerValidated: true }).ok
  && queue.resolve({ ticketId: ticket.ticket.id, actorId: 'a1', actorRank: 'admin', rankServerValidated: true }).ok
  && queue.list('vip', true).length === 0 && queue.snapshot().resolved === 1
  && helpAudit.list('owner').some((e) => e.action === 'help.claim' && e.ok === false)
  && !JSON.stringify(helpAudit.list('owner')).includes('stuck in a wall'),
  'help queue claim/escalate(admin+)/resolve gates + audit, message not audited');
check(m.IN_GAME_CURRENCY.id === 'scrap-credits' && m.IN_GAME_CURRENCY.paidConversion === false
  && m.IN_GAME_CURRENCY.convertibleToPaid === false && m.IN_GAME_CURRENCY.unifiedBalance === false,
  'gift currency scrap credits only, never paid/unified conversion');
const giftAudit = m.createAuditLog();
const ledger = m.createGiftLedger({ auditLog: giftAudit });
const giftMod = { actorId: 'm1', actorRank: 'moderator', rankServerValidated: true,
  recipientId: 'p1', recipientRank: 'player', reasonCode: 'stuck-compensation' };
const t0 = Date.UTC(2026, 11, 15, 12, 0, 0);
check(!ledger.gift({ ...giftMod, amount: 10, at: t0, rankServerValidated: false }).ok
  && !ledger.gift({ ...giftMod, actorRank: 'vip', amount: 10, at: t0 }).ok
  && ledger.gift({ ...giftMod, amount: 10, at: t0, currency: 'paid-credits' }).reason === 'in-game-currency-only'
  && ledger.gift({ ...giftMod, amount: 51, at: t0 }).reason === 'over-per-gift-cap'
  && !ledger.gift({ ...giftMod, amount: 10.5, at: t0 }).ok
  && ledger.gift({ ...giftMod, amount: 10, at: t0, recipientId: 'm1' }).reason === 'self-gift-not-allowed'
  && !ledger.gift({ ...giftMod, amount: 10, at: t0, recipientRank: 'guest' }).ok,
  'gift gates: validated staff, in-game currency, cap, amount, self, guest');
const gift = ledger.gift({ ...giftMod, amount: 50, at: t0, idempotencyKey: 'k1' });
check(gift.ok && gift.currency === 'scrap-credits' && gift.paidConversion === false
  && gift.convertibleToPaid === false && gift.unifiedBalance === false && gift.persisted === false
  && ledger.gift({ ...giftMod, amount: 50, at: t0 + 1000, idempotencyKey: 'k1' }).duplicate === true
  && ledger.totals({ actorId: 'm1', recipientId: 'p1', at: t0 }).actorToday === 50
  && ledger.gift({ ...giftMod, amount: 10, at: t0 + 1000 }).reason === 'gift-cooldown',
  'gift receipt + idempotency + cooldown, never paid conversion');
const afterCd = t0 + m.GIFT_CAPS.moderator.cooldownMs;
check(ledger.gift({ ...giftMod, amount: 50, at: afterCd }).ok
  && ledger.gift({ ...giftMod, amount: 1, at: afterCd + m.GIFT_CAPS.moderator.cooldownMs }).reason === 'over-recipient-daily-cap'
  && ledger.gift({ actorId: 'a1', actorRank: 'admin', rankServerValidated: true, recipientId: 'p2',
    recipientRank: 'vip', amount: 200, reasonCode: 'event-prize', at: t0 }).ok
  && ledger.gift({ ...giftMod, amount: 50, at: t0 + 24 * 60 * 60 * 1000 }).ok
  && giftAudit.list('owner').filter((e) => e.action === 'help.gift.money').length >= 12
  && giftAudit.list('owner').some((e) => e.ok === false)
  && ledger.list('admin', true).length === 0 && ledger.list('owner', true).length >= 4
  && ledger.list('owner', false).length === 0,
  'gift daily caps reset UTC, admin cap larger, audit + owner-only history');


console.log(`\n${passed} checks passed`);

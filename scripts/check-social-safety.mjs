#!/usr/bin/env node
// Slice D social safety + presence checks. Fake channels only; real
// WebRTC/NAT/TURN and two-device play are NOT proven here.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-safety-'));
writeFileSync(join(dir, 'entry.ts'),
  `export * from '${process.cwd()}/src/game/socialSafety.ts';\n`
  + `export * from '${process.cwd()}/src/game/peerCoop.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

// Minor-safe fail-closed defaults.
let s = m.sanitizeSocialSafety(null);
check(s.ageBand === 'unknown' && m.isMinorSafe(s), 'unknown age is minor-safe');
check(m.canSocialAction(s, 'voice-call', { invitedPeer: true }).allowed === false
  && m.CALLS_POLICY.enabled === false, 'calls flag-off, TURN not configured');
check(m.canSocialAction(s, 'direct-message', { isFriend: true }).allowed === false,
  'DMs closed while account endpoint is null');
check(m.canSocialAction(s, 'stranger-invite', {}).reason === 'minor-safe-no-stranger-invites',
  'minor-safe: no stranger invites');
check(m.canSocialAction(s, 'party-chat', { invitedPeer: true }).allowed === true
  && m.canSocialAction(s, 'party-chat', {}).allowed === false,
  'party chat only with invited peers');
check(m.stripContactDetails('see https://x.example or a@b.co or 07700 900461')
  .includes('[link removed]'), 'links/contact details stripped for minor-safe chat');

// Block/mute/report local-only.
let r = m.toggleBlock(s, 'Rin'); s = r.state;
check(m.isBlocked(s, 'rin') && m.isMuted(s, 'Rin'), 'block also mutes, case-insensitive');
check(m.filterChatForViewer([{ fromName: 'Rin', text: 'hi' }, { fromName: 'Ajaye', text: 'yo' }], s).length === 1,
  'blocked chat hidden for viewer');
r = m.queueReport(s, { subjectName: 'Vex', reason: 'harassment', detail: '<b>bad</b>' }, 1700000000000);
s = r.state;
check(r.ok && r.sent === false && r.endpoint === null
  && s.reports[0].status === 'queued-local-unsent' && m.isBlocked(s, 'Vex'),
  'report queued local-unsent and blocks locally; no moderator claim');
check(m.queueReport(s, { subjectName: 'Vex', reason: 'nope' }).ok === false, 'bad report reason refused');
const map = new Map();
const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
check(m.saveSocialSafety(s, storage) && m.loadSocialSafety(storage).blocked.includes('Vex'),
  'safety state persists local-first with read-back');
check(m.sanitizeSocialSafety({ ageBand: 'adult', blocked: ['Cipher', 'Rin', 'rin'] }).blocked.join() === 'Rin',
  'Cipher never a blockable peer identity; duplicates dropped');

// Host enforcement + presence bounds.
const hostSafety = m.sanitizeSocialSafety({ ageBand: 'unknown', blocked: ['Vex'] });
const host = new m.PeerPartyHost({ hostName: 'Ajaye', safety: hostSafety });
check(host.localIntent({ version: 1, type: 'presence', x: 10, y: 2, z: -5, heading: 1, element: 'wind' }).ok
  && host.view().members[0].presence.element === 'wind', 'bounded presence accepted');
check(host.localIntent({ version: 1, type: 'presence', x: 99999, y: 0, z: 0, heading: 0 }).ok === false,
  'out-of-world presence refused');
const dark = host.localIntent({ version: 1, type: 'presence', x: 0, y: 0, z: 0, heading: 0, element: 'dark' });
check(dark.ok && host.view().members[0].presence.element === null,
  'Dark is never a selectable presence element');
check(m.PEER_COOP_TRANSPORT.worldSync === 'presence-only-not-authoritative-world-sim'
  && m.PEER_COOP_TRANSPORT.calls === 'flag-off-turn-not-configured',
  'transport honesty: presence only, calls flag-off');
// Blocked guest refused at hello via direct route on an attached member:
// simulate by routing as a fabricated member is not possible; instead
// verify guest-side filtering of blocked gift/chat.
const guest = new m.PeerPartyGuest(storage, m.sanitizeSocialSafety({ blocked: ['Vex'], muted: ['Rin'] }));
guest.receive({ version: 1, type: 'party_state', party: {
  code: 'ABC123', epoch: 1, maxMembers: 4, members: [],
  chat: [{ id: '1', fromName: 'Vex', text: 'hi', at: 1 },
    { id: '2', fromName: 'Rin', text: 'hi', at: 2 },
    { id: '3', fromName: 'Ajaye', text: 'go https://x.example', at: 3 }],
} });
check(guest.party.chat.length === 1 && guest.party.chat[0].text.includes('[link removed]'),
  'guest view hides blocked/muted and strips links when minor-safe');
console.log(`social-safety checks: ${n} passed`);

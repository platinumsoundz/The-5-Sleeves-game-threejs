#!/usr/bin/env node
// Peer-hosted co-op party checks: manual invite codes, host authority,
// no fake players, display gifts persisted local-first, host migration
// without duplication. Fake RTC channels only — real WebRTC over a
// network is NOT proven here.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-peer-coop-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/peerCoop.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };

check(m.PEER_COOP_TRANSPORT.transport === 'webrtc-datachannel'
  && m.PEER_COOP_TRANSPORT.serverRequired === false
  && m.PEER_COOP_TRANSPORT.accountEndpoint === null
  && /closed/.test(m.PEER_COOP_TRANSPORT.ranked),
'transport honest: peer datachannel, no server, ranked closed, endpoint null');
check(m.PEER_PARTY_MAX === 4, 'party is host + 3 companions');
check(m.decodeSignal('garbage').ok === false, 'garbage invite rejected');

class FakeChannel {
  constructor() { this.readyState = 'connecting'; this.listeners = {}; this.peer = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  emit(type, event = {}) { for (const fn of this.listeners[type] || []) fn(event); }
  open() { this.readyState = 'open'; this.emit('open'); }
  send(data) { this.peer?.emit('message', { data }); }
  close() { this.readyState = 'closed'; this.emit('close'); this.peer?.emit('close'); }
}
function fakePair() {
  const hostChannel = new FakeChannel(); const guestChannel = new FakeChannel();
  hostChannel.peer = guestChannel; guestChannel.peer = hostChannel;
  const guestPc = {
    iceGatheringState: 'complete', localDescription: null, listeners: {},
    addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); },
    emit(t, e) { for (const fn of this.listeners[t] || []) fn(e); },
    async setRemoteDescription() {},
    async createAnswer() { return { type: 'answer', sdp: 'fake-answer' }; },
    async setLocalDescription(d) { this.localDescription = d; },
  };
  const hostPc = {
    iceGatheringState: 'complete', localDescription: null,
    createDataChannel() { return hostChannel; },
    async createOffer() { return { type: 'offer', sdp: 'fake-offer' }; },
    async setLocalDescription(d) { this.localDescription = d; },
    async setRemoteDescription() {
      hostChannel.open(); guestChannel.open();
      guestPc.emit('datachannel', { channel: guestChannel });
    },
  };
  return { hostPc, guestPc };
}

const map = new Map();
const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
const { hostPc, guestPc } = fakePair();
const host = new m.PeerPartyHost({ hostName: 'Ajaye', rtcFactory: () => hostPc });
check(host.view().members.length === 1, 'roster starts with host only — no fake players');
const invite = await host.createInvite();
const joined = await m.acceptPeerInvite(invite, {
  name: 'Rin', rtcFactory: () => guestPc, storage,
});
check(joined.ok && joined.partyCode === host.code, 'guest accepts invite, party code carried');
check((await host.acceptAnswer(joined.answerCode)).ok, 'host accepts answer');
const guest = joined.guest;
check(guest.party?.members.length === 2
  && guest.party.members.map((x) => x.name).sort().join() === 'Ajaye,Rin',
'roster is exactly the two connected peers');
check(host.view().members.find((x) => x.name === 'Rin')?.connected === true,
'guest presence is real connection state');

guest.setReady(true);
check(host.view().members.find((x) => x.name === 'Rin')?.ready === true,
'ready intent validated by host');
guest.chat('Road at dawn?');
check(host.view().chat.at(-1)?.text === 'Road at dawn?'
  && guest.party.chat.at(-1)?.fromName === 'Rin', 'party chat broadcast by host');
check(host.localIntent({ version: 1, type: 'chat', text: '<b>x</b>' }).ok
  && !host.view().chat.at(-1).text.includes('<'), 'chat markup stripped');

// Display gift guest -> host, persisted local-first, claim, no credits.
// Morality deed hook: only the host-confirmed receipt carries the
// entry id (exactly-once scope); the click itself records nothing.
const sentEntryIds = [];
guest.onGiftSent = (entryId) => sentEntryIds.push(entryId);
guest.gift('host', 'tide-lantern');
check(sentEntryIds.length === 1 && /^peer-gift-/.test(sentEntryIds[0]),
  'gift_sent receipt carries host-minted entry id for deed hook');
check(/display only/.test(guest.notice || ''), 'gift sent notice is display-only');
// Host receives via onGift in UI; here verify routing + cap + unknown.
let hostGift = null;
host.onGift = (entry) => { hostGift = entry; };
guest.gift('host', 'gale-kite');
check(hostGift?.giftName === 'Gale Kite' && hostGift.displayOnly === true,
'gift routed to host with catalogue name');
guest.gift('host', 'credits-999');
check(/unknown-gift/.test(guest.notice || ''), 'credit gift refused by host');
check(sentEntryIds.length === 2, 'refused gift fires no deed receipt');
const hostSent = host.localIntent({
  version: 1, type: 'gift', toId: host.view().members.find((x) => x.name === 'Rin').id,
  giftId: 'tide-lantern' });
check(hostSent.ok && /^peer-gift-/.test(hostSent.entryId || ''),
  'host local gift returns entry id only on confirmed send');
const received = m.receivePeerGift(m.sanitizePeerGiftInbox(null), hostGift);
check(received.ok && !received.duplicate, 'gift received into local inbox');
check(m.receivePeerGift(received.inbox, hostGift).duplicate === true,
'same gift id never duplicates');
const claimed = m.claimPeerGift(received.inbox, hostGift.id);
m.savePeerGiftInbox(claimed.inbox, storage);
check(m.loadPeerGiftInbox(storage).entries[0].claimed === true,
'claimed gift persists local-first');
check(m.PEER_GIFT_SAVE_TIER.cloudEndpoint === null, 'cloud endpoint null');
const forged = m.sanitizePeerGiftInbox({ entries: [
  { id: 'x', giftId: 'gale-kite', fromName: 'Rin', credits: 999, shards: 5 }] });
check(!('credits' in forged.entries[0]) && !('shards' in forged.entries[0]),
'forged credits/Shards dropped from inbox');

// Cipher can never be a peer identity.
check(host.localIntent({ version: 1, type: 'hello', name: 'Cipher' }).ok === false,
'Cipher rejected as peer name');

// Host migration: checkpoint, promote, roster restarts, replay refused.
const bundle = host.checkpointToGuests();
check(guest.checkpoint?.id === bundle.id, 'guest holds migration checkpoint');
const promoted = m.PeerPartyHost.fromMigration(guest.checkpoint, { hostName: 'Rin' });
check(promoted.ok && promoted.epoch === bundle.epoch + 1
  && promoted.host.code === host.code, 'promotion keeps party code, epoch+1');
check(promoted.host.view().members.length === 1
  && promoted.host.view().members[0].name === 'Rin',
'roster restarts with new host only — nobody duplicated or invented');
check(promoted.host.view().chat.length === host.view().chat.length,
'chat log carried over');
check(promoted.host.importMigration(bundle).reason === 'already-applied',
'bundle replay refused');
check(m.PeerPartyHost.fromMigration({ version: 1, kind: 'nope' }, { hostName: 'Rin' }).ok === false,
'invalid bundle refused');

console.log(`peer-coop checks: ${n} passed`);

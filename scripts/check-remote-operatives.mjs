#!/usr/bin/env node
// Remote-operative presence rendering: interpolator wiring, stale fade,
// blocked/minor-safe/element refusal, interest culling, marker sync.
// Presence only — no authoritative sim is claimed or tested here.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-remote-ops-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${process.cwd()}/src/game/remoteOperatives.ts';`,
  `export * from '${process.cwd()}/src/game/peerCoop.ts';`,
  `export * as THREE from '${process.cwd()}/node_modules/three/build/three.module.js';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true,
  platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`);
  console.log(`ok ${++n} - ${msg}`); };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const safety = (over = {}) => ({
  version: 1, ageBand: 'unknown', blocked: [], muted: [], reports: [], ...over,
});
const member = (id, name, presence, over = {}) => ({
  id, name, ready: true, host: false, connected: true, presence, ...over,
});
const pres = (at, x, element = 'wind', over = {}) => ({
  x, y: 0, z: 0, heading: 0, element, at, ...over,
});
const view = (members) => ({
  code: 'ABC123', epoch: 1, members, chat: [], maxMembers: 4,
});
const ingest = (tracker, members, nowMs, over = {}) => tracker.ingest(
  view(members), { selfId: 'me', safety: safety(), invitedParty: true, nowMs, ...over });
const T = 100000;

// Interpolation wiring: render-delay sample, never the raw latest.
{
  const t = new m.RemoteOperativeTracker();
  ingest(t, [member('me', 'Me', pres(1, 0)), member('p1', 'Pip', pres(1, 0))], T);
  ingest(t, [member('p1', 'Pip', pres(2, 10))], T + 100);
  const f = t.frame(T + 150, { x: 0, z: 0 });
  check(f.length === 1 && f[0].id === 'p1', 'self skipped, remote operative tracked');
  check(near(f[0].x, 3), `renders interpolated x=3 at render delay, not raw latest 10 (got ${f[0].x})`);
  check(f[0].opacity === 1 && !f[0].extrapolating, 'fresh frame is opaque, not extrapolating');
  // Repeated party-state broadcast of the same presence is not a snapshot.
  ingest(t, [member('p1', 'Pip', pres(2, 10))], T + 500);
  const dup = t.frame(T + 500, { x: 0, z: 0 });
  check(dup[0].ageMs === 400, 'duplicate presence broadcast does not refresh staleness');
  // Out-of-order host stamp ignored.
  ingest(t, [member('p1', 'Pip', pres(1, -50))], T + 600);
  check(t.frame(T + 600, { x: 0, z: 0 })[0].x > 0, 'out-of-order presence ignored');
}
// Capped extrapolation, then hold + fade, then gone.
{
  const t = new m.RemoteOperativeTracker();
  ingest(t, [member('p1', 'Pip', pres(1, 0))], T);
  ingest(t, [member('p1', 'Pip', pres(2, 10))], T + 100);
  const extra = t.frame(T + 1000, { x: 0, z: 0 });
  check(extra[0].extrapolating && near(extra[0].x, 25),
    `extrapolation capped at +150ms then holds (x=${extra[0].x})`);
  const fading = t.frame(T + 100 + 2750, { x: 0, z: 0 });
  check(near(fading[0].opacity, 0.5), 'stale operative fades (opacity 0.5 mid-fade)');
  check(t.frame(T + 100 + 4001, { x: 0, z: 0 }).length === 0,
    'stale operative hidden after fade window');
  check(t.frame(T + 100, null).length === 0, 'no local position renders nobody (fallback)');
}
// No snapshots yet / invalid presence: graceful absence, nothing invented.
{
  const t = new m.RemoteOperativeTracker();
  ingest(t, [member('p1', 'Pip', null)], T);
  check(t.frame(T, { x: 0, z: 0 }).length === 0, 'roster-only member renders nothing');
  const bad = ingest(t, [member('p1', 'Pip', pres(1, 99999))], T + 100);
  check(bad.refused.some((r) => r.reason === 'invalid-presence')
    && t.frame(T + 100, { x: 0, z: 0 }).length === 0,
  'out-of-world presence refused');
  const nan = ingest(t, [member('p1', 'Pip', pres(2, NaN))], T + 200);
  check(nan.refused.some((r) => r.reason === 'invalid-presence'), 'NaN presence refused');
}
// Blocked players never render, including blocking mid-session.
{
  const t = new m.RemoteOperativeTracker();
  const r = ingest(t, [member('p1', 'Bad', pres(1, 0))], T,
    { safety: safety({ blocked: ['bad'] }) });
  check(r.tracked === 0 && r.refused[0].reason === 'blocked'
    && t.frame(T, { x: 0, z: 0 }).length === 0, 'blocked player never rendered');
  ingest(t, [member('p1', 'Pip', pres(1, 0))], T);
  check(t.frame(T, { x: 0, z: 0 }).length === 1, 'unblocked operative renders');
  ingest(t, [member('p1', 'Pip', pres(2, 1))], T + 100,
    { safety: safety({ blocked: ['Pip'] }) });
  check(t.frame(T + 100, { x: 0, z: 0 }).length === 0,
    'blocking mid-session removes the marker');
}
// Minor-safe: invited party only, nameplate contact stripping.
{
  const t = new m.RemoteOperativeTracker();
  const r = ingest(t, [member('p1', 'Pip', pres(1, 0))], T, { invitedParty: false });
  check(r.tracked === 0 && r.refused[0].reason === 'not-invited-party'
    && t.frame(T, { x: 0, z: 0 }).length === 0,
  'no stranger presence: non-invited party renders nobody');
  ingest(t, [member('p1', 'www.evil.example Pip', pres(1, 0))], T,
    { safety: safety({ ageBand: 'minor' }) });
  const f = t.frame(T, { x: 0, z: 0 });
  check(f.length === 1 && f[0].name === '[link removed] Pip',
    `invited minor-safe party renders with stripped nameplate (${f[0]?.name})`);
  check(m.sanitizeNameplate('mail me a@b.example') === 'mail me [contact removed]',
    'email stripped from nameplate');
  check(m.sanitizeNameplate('Cipher') === null, 'Cipher refused as peer nameplate');
  check(m.sanitizeNameplate('<b>Pip</b>') === 'bPip/b', 'markup stripped from nameplate');
}
// Elements: four selectable only; Dark/Cipher/Spirit refused, null neutral.
{
  for (const el of ['dark', 'spirit', 'cipher', 'void']) {
    const t = new m.RemoteOperativeTracker();
    const r = ingest(t, [member('p1', 'Pip', pres(1, 0, el))], T);
    check(r.tracked === 0 && r.refused[0].reason === 'element-not-selectable'
      && t.frame(T, { x: 0, z: 0 }).length === 0, `${el} element refused, never rendered`);
  }
  const t = new m.RemoteOperativeTracker();
  ingest(t, [
    member('p1', 'Wren', pres(1, 0, 'wind')),
    member('p2', 'Wade', pres(1, 5, 'water')),
    member('p3', 'Ember', pres(1, -5, 'fire')),
  ], T);
  const f = t.frame(T, { x: 0, z: 0 });
  check(f.length === 3 && f.map((x) => x.element).join() === 'wind,water,fire',
    'wind/water/fire operatives render with elements');
  const t2 = new m.RemoteOperativeTracker();
  ingest(t2, [member('p1', 'Pip', pres(1, 0, null))], T);
  check(t2.frame(T, { x: 0, z: 0 })[0].element === null,
    'undeclared element renders neutral, not as a domain');
  const c = m.REMOTE_ELEMENT_COLOURS;
  check(new Set([c.wind, c.water, c.earth, c.fire, c.none]).size === 5,
    'element colours are distinct (wind/water/earth/fire/none)');
}
// Disconnected, departed and over-cap members are removed/refused.
{
  const t = new m.RemoteOperativeTracker();
  ingest(t, [member('p1', 'Pip', pres(1, 0))], T);
  ingest(t, [member('p1', 'Pip', pres(2, 1), { connected: false })], T + 100);
  check(t.frame(T + 100, { x: 0, z: 0 }).length === 0, 'disconnected operative removed');
  ingest(t, [member('p1', 'Pip', pres(3, 1))], T + 200);
  ingest(t, [], T + 300);
  check(t.size === 0 && t.frame(T + 300, { x: 0, z: 0 }).length === 0,
    'departed operative removed');
  const many = ingest(t, [1, 2, 3, 4, 5].map((i) =>
    member(`p${i}`, `Peer${i}`, pres(1, i))), T + 400);
  check(many.tracked === 3 && many.refused.some((r) => r.reason === 'party-cap'),
    'remote operatives capped at party size minus self');
  const gone = t.ingest(null, { safety: safety(), invitedParty: true, nowMs: T + 500 });
  check(gone.tracked === 0 && t.size === 0, 'null party clears all markers');
}
// Interest-cell culling around the local player, radius capped.
{
  const t = new m.RemoteOperativeTracker();
  ingest(t, [member('p1', 'Far', pres(1, 500))], T);
  check(t.frame(T, { x: 0, z: 0 }).length === 0,
    'operative outside interest cells is culled');
  check(t.frame(T, { x: 450, z: 0 }).length === 1,
    'operative inside interest cells renders');
  const t2 = new m.RemoteOperativeTracker();
  ingest(t2, [member('p1', 'Far', pres(1, 1000))], T);
  check(t2.frame(T, { x: 0, z: 0 }, { interestRadiusCells: 99 }).length === 0,
    'forged interest radius stays capped');
}
// Marker renderer sync (headless THREE scene, no WebGL).
{
  const scene = new m.THREE.Scene();
  const renderer = new m.RemoteOperativeRenderer(scene);
  const frame = {
    id: 'p1', name: 'Pip', element: 'earth', x: 3, y: 1, z: -2,
    heading: 0.5, opacity: 0.5, extrapolating: false, ageMs: 0,
  };
  renderer.update([frame]);
  const group = scene.getObjectByName('remote-operatives-presence-only');
  const marker = scene.getObjectByName('remote-operative:p1');
  check(renderer.count === 1 && group && marker, 'marker created in scene');
  check(marker.position.x === 3 && marker.position.z === -2
    && marker.rotation.y === 0.5, 'marker placed at interpolated frame transform');
  check(marker.userData.presenceOnly === true
    && marker.userData.authoritative === false
    && marker.userData.element === 'earth', 'marker labelled presence-only, not authoritative');
  const capsule = marker.getObjectByName('presence-capsule');
  check(capsule.material.opacity === 0.5
    && capsule.material.color.getHex() === m.REMOTE_ELEMENT_COLOURS.earth,
  'capsule carries element colour and fade opacity');
  renderer.update([{ ...frame, x: 4, element: 'fire', opacity: 1 }]);
  check(renderer.count === 1 && marker.position.x === 4
    && capsule.material.color.getHex() === m.REMOTE_ELEMENT_COLOURS.fire,
  'marker updates in place on element/position change');
  renderer.update([]);
  check(renderer.count === 0 && !scene.getObjectByName('remote-operative:p1'),
    'absent operative marker removed');
  renderer.update([frame]);
  renderer.dispose();
  check(!scene.getObjectByName('remote-operatives-presence-only'),
    'dispose removes marker group from scene');
}
// peerCoop -> tracker end to end, and leave/close drops the channel.
{
  const host = new m.PeerPartyHost({ hostName: 'Hosty', now: () => T });
  const sent = host.localIntent({
    version: 1, type: 'presence', x: 2, y: 0, z: 3, heading: 1, element: 'water',
  });
  check(sent.ok, 'host local presence accepted through peerCoop validation');
  const t = new m.RemoteOperativeTracker();
  t.ingest(host.view(), {
    selfId: 'guest-1', safety: safety(), invitedParty: true, nowMs: T,
  });
  const f = t.frame(T, { x: 0, z: 0 });
  check(f.length === 1 && f[0].name === 'Hosty' && f[0].element === 'water',
    'peerCoop party view drives remote-operative frame');
  let hostClosed = 0;
  host.attachChannel({
    readyState: 'open', send() {}, close() { hostClosed += 1; },
    addEventListener() {},
  });
  host.close();
  check(hostClosed === 1, 'host close() closes peer channels (leave)');
  const guest = new m.PeerPartyGuest(null);
  let guestClosed = 0; const packets = [];
  guest.attach({
    readyState: 'open',
    send(data) { packets.push(JSON.parse(data)); },
    close() { guestClosed += 1; },
    addEventListener() {},
  }, 'Guesty');
  check(guest.presence({ x: 1, y: 0, z: 1, heading: 0, element: 'earth' })
    && packets.some((p) => p.type === 'presence' && p.element === 'earth'),
  'guest presence packet sent on the P2P channel');
  guest.close();
  check(guestClosed === 1 && !guest.presence({ x: 0, y: 0, z: 0, heading: 0, element: null }),
    'guest close() drops channel and stops presence');
}
console.log(`remote-operatives: ${n}/${n} checks passed`);

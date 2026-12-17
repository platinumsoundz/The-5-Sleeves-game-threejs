#!/usr/bin/env node
// Local co-op checks: phone-pad protocol, P1-P4 slots, splitscreen
// geometry/quality, guild.controllers bridge messages, guest vitals.
// Source-audit tail asserts engine/App/bridge/controller wiring.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-coop-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/phonePad.ts';`,
  `export * from '${root}/src/game/splitscreen.ts';`,
  `export * from '${root}/src/game/qrCode.ts';`,
  '',
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => {
  if (!c) throw new Error(`FAIL: ${msg}`);
  console.log(`ok ${++n} - ${msg}`);
};

// Shared local-co-op contract tests (phone pad + slots/splitscreen).
// run(m, check) where m is the bundled/imported module namespace.
await (async () => {
  // Room codes
  check(m.isRoomCode('ABC234'), 'room code valid');
  check(!m.isRoomCode('ABC01I'), 'ambiguous room chars rejected');
  check(m.normalizeRoomCode(' abc234 ') === 'ABC234', 'room normalised');
  check(m.normalizeRoomCode('nope!') === null, 'bad room rejected');
  check(m.makeRoomCode(() => 0).length === 6, 'room generated');
  check(m.controllerUrl('https://example.test/game/', 'ABC234')
    === 'https://example.test/game/controller.html?c=ABC234', 'controller URL');
  check(m.controllerUrl('https://example.test/', 'bad!') === null,
    'controller URL fails closed');

  // Pad message validation (fail closed, clamped)
  const room = 'ABC234';
  const good = m.validatePadMessage({
    v: 1, game: 'sleeves', room, type: 'input', seq: 3,
    axes: { moveX: 2, moveY: -0.5, camX: 0, camY: 0 },
    buttons: { jump: true },
  }, room);
  check(good?.type === 'input' && good.axes.moveX === 1
    && good.buttons.jump === true
    && good.buttons.attack === false, 'input clamped');
  check(m.validatePadMessage({ v: 1, game: 'sleeves', room, type: 'input',
    seq: 4, axes: {}, buttons: { attack: 'yes' } }, room) === null,
    'non-boolean button rejected');
  check(m.validatePadMessage({ v: 1, game: 'sleeves', room: 'ZZZ999', type: 'hello' }, room) === null,
    'wrong room rejected');
  check(m.validatePadMessage({ v: 1, game: 'playfield', room, type: 'hello' }, room) === null,
    'wrong game rejected');
  check(m.validatePadMessage({ v: 2, game: 'sleeves', room, type: 'hello' }, room) === null,
    'wrong protocol rejected');
  check(m.validatePadMessage({ v: 1, game: 'sleeves', room, type: 'input', seq: -1,
    axes: {}, buttons: {} }, room) === null, 'bad seq rejected');
  check(m.validatePadMessage('x'.repeat(5000), room) === null, 'oversize rejected');
  check(m.validatePadMessage(null, room) === null, 'null rejected');

  // Session codes round-trip + wrong prefix
  const fingerprint = Array.from({ length: 32 }, (_, i) =>
    i.toString(16).padStart(2, '0').toUpperCase()).join(':');
  const sdp = [
    'v=0', 'a=ice-ufrag:abcd', 'a=ice-pwd:abcdefghijklmnopqrstuv',
    `a=fingerprint:sha-256 ${fingerprint}`, 'a=setup:actpass',
    'a=candidate:1 1 udp 2122260223 192.168.1.20 54321 typ host',
    'a=candidate:2 1 udp 1686052607 203.0.113.7 54322 typ srflx raddr 192.168.1.20 rport 54321',
  ].join('\r\n');
  const code = m.encodeSessionCode(sdp, room, 'offer');
  check(typeof code === 'string' && code.startsWith('SL1.'), 'SL1 offer code');
  const decoded = m.decodeSessionCode(code);
  check(decoded?.room === room && decoded?.role === 'offer'
    && decoded.sdp.includes('a=ice-ufrag:abcd')
    && decoded.sdp.includes('192.168.1.20'), 'session code round trip');
  check(m.decodeSessionCode(code.replace('SL1.', 'PF1.')) === null,
    'Playfield prefix rejected');
  check(m.decodeSessionCode('SL1.not-base64!!') === null, 'garbage code rejected');
  check(m.encodeSessionCode('v=0', room, 'offer') === null, 'thin SDP rejected');

  // Pad host: hello/input/replay/timeout neutralise/reconnect
  const inputs = [];
  const statuses = [];
  let timerFn = null;
  const host = m.createPadHost({
    room,
    onInput: (input) => inputs.push(input),
    onStatus: (status) => statuses.push(status),
    setTimer: (fn) => { timerFn = fn; return 1; },
    clearTimer: () => { timerFn = null; },
  });
  const sent = [];
  let receive = null;
  host.attach({
    send: (msg) => sent.push(typeof msg === 'string' ? JSON.parse(msg) : msg),
    onMessage: (fn) => { receive = fn; },
    onClose: () => {},
    close: () => {},
  });
  const wire = (obj) => receive(JSON.stringify(obj));
  wire({ v: 1, game: 'sleeves', room, type: 'input', seq: 1,
    axes: { moveX: 1 }, buttons: {} });
  check(inputs.length === 0, 'input before hello dropped');
  wire({ v: 1, game: 'sleeves', room, type: 'hello' });
  check(statuses.includes('connected') && sent.some((msg) => msg.type === 'welcome'),
    'hello welcomed');
  wire({ v: 1, game: 'sleeves', room, type: 'input', seq: 5,
    axes: { moveX: 0.5 }, buttons: { jump: true } });
  check(inputs.at(-1)?.axes.moveX === 0.5 && inputs.at(-1)?.buttons.jump,
    'input delivered');
  const before = inputs.length;
  wire({ v: 1, game: 'sleeves', room, type: 'input', seq: 5,
    axes: { moveX: -1 }, buttons: {} });
  check(inputs.length === before, 'replayed seq dropped');
  check(typeof timerFn === 'function', 'silence timer armed');
  timerFn();
  check(statuses.includes('timeout')
    && inputs.at(-1)?.axes.moveX === 0
    && inputs.at(-1)?.buttons.jump === false, 'timeout neutralises input');
  wire({ v: 1, game: 'sleeves', room, type: 'hello' });
  wire({ v: 1, game: 'sleeves', room, type: 'input', seq: 1,
    axes: { moveY: -1 }, buttons: {} });
  check(inputs.at(-1)?.axes.moveY === -1, 'reconnect resets seq');
  wire({ v: 1, game: 'sleeves', room, type: 'bye' });
  check(statuses.includes('disconnected')
    && inputs.at(-1)?.axes.moveY === 0, 'bye neutralises');
  host.dispose();

  // Slot sanitisation
  const defaults = m.sanitiseSlotsState(m.DEFAULT_SLOTS);
  check(defaults.slots.length === 4 && defaults.slots[0].connected
    && !defaults.splitscreen, 'defaults solo');
  check(defaults.slots.map((slot) => slot.element).join(',')
    === 'wind,water,earth,fire', 'default elements wind/water/earth/fire');
  const dirty = m.sanitiseSlotsState({
    splitscreen: true, layout: 'diagonal', gamepadOwner: 'nobody',
    slots: [
      { slot: 1, name: '  Host\u0007 ', colour: 'red', element: 'dark',
        source: 'none', connected: false },
      { slot: 2, name: 'Guest', colour: '#2563EB', element: 'cipher',
        source: 'phone', connected: true, profileId: 'bad id!' },
      { slot: 3, name: 'Ghost', colour: '#22c55e', element: 'earth',
        source: 'none', connected: true, awaitingRejoin: true },
      { slot: 4, name: 'Pad', colour: '#dc2626', element: 'fire',
        source: 'gamepad', gamepadIndex: 2, connected: false,
        awaitingRejoin: true },
    ],
  });
  check(dirty.slots[0].connected && dirty.slots[0].name === 'Host'
    && dirty.slots[0].colour === '#e8b13c' && dirty.slots[0].element === 'wind',
    'P1 forced connected, invalid fields fall back (no Dark slot)');
  check(dirty.slots[1].element === 'water' && dirty.slots[1].colour === '#2563eb'
    && dirty.slots[1].profileId === 'player-2',
    'Cipher element rejected to slot default (Ajaye-only)');
  check(!dirty.slots[2].connected && !dirty.slots[2].awaitingRejoin,
    'source-none guest cannot be present');
  check(dirty.slots[3].awaitingRejoin && dirty.splitscreen
    && dirty.layout === 'auto' && dirty.gamepadOwner === 'game',
    'awaiting guest holds splitscreen');
  check(m.localPlayerCount(dirty) === 3 && m.splitActive(dirty),
    'player count counts awaiting');
  check(m.awaitingRejoinSlots(dirty).join() === '4', 'awaiting list');

  // Geometry
  const land = m.splitGeometry(1600, 900, 'auto', 4, 2);
  check(land.layout === 'side-by-side' && land.viewports.length === 2
    && land.viewports[0].width === 798 && land.viewports[1].x === 802,
    '2P landscape side-by-side');
  const port = m.splitGeometry(800, 1200, 'auto', 4, 2);
  check(port.layout === 'top-bottom' && port.viewports[1].y === 602,
    '2P portrait top-bottom');
  check(m.splitGeometry(1600, 900, 'top-bottom', 4, 2).layout === 'top-bottom',
    'explicit layout wins');
  const trio = m.splitGeometry(1600, 900, 'auto', 4, 3);
  check(trio.layout === 'trio' && trio.viewports.length === 3
    && trio.viewports[2].x === 0 && trio.viewports[2].y === 452,
    '3P trio quadrants');
  const quad = m.splitGeometry(1600, 900, 'auto', 4, 4);
  check(quad.layout === 'quadrant' && quad.viewports.length === 4
    && quad.viewports[3].x === 802 && quad.viewports[3].y === 452,
    '4P quadrants');
  check(m.splitGeometry(1600, 900, 'auto', 4, 1).viewports[0].width === 1600,
    '1P full viewport');
  const gl = m.glViewport({ x: 802, y: 452, width: 798, height: 448 }, 900, 2);
  check(gl.x === 1604 && gl.y === 0 && gl.width === 1596 && gl.height === 896,
    'GL viewport conversion');

  // Quality governor
  const q2 = m.splitQuality('sharp', 2048, 2);
  check(q2.quality === 'balanced' && q2.pixelRatioFactor === 0.75
    && q2.post === false && q2.shadowMapSize === 1024,
    '2P quality steps down');
  const q4 = m.splitQuality('cinematic', 2048, 4);
  check(q4.quality === 'performance' && q4.pixelRatioFactor === 0.6,
    '4P quality performance');
  check(m.splitQuality('performance', 512, 3).shadowMapSize === 512,
    'shadow floor');

  // Guild bridge messages
  const slotsMsg = m.createGuildSlotsMessage('the-5-sleeves-threejs', dirty);
  const parsedSlots = m.parseGuildControllersMessage(
    { ...slotsMsg, injected: 'x' }, 'the-5-sleeves-threejs');
  check(parsedSlots?.type === 'slots.state'
    && parsedSlots.state.slots[1].name === 'Guest'
    && !('injected' in parsedSlots), 'slots.state round trip, extras stripped');
  check(m.parseGuildControllersMessage(slotsMsg, 'the-5-sleeves-3d') === null,
    'wrong game rejected');
  check(m.parseGuildControllersMessage(
    { ...slotsMsg, channel: 'guild.game' }, 'the-5-sleeves-threejs') === null,
    'wrong channel rejected');
  check(m.parseGuildControllersMessage(
    { ...slotsMsg, version: 2 }, 'the-5-sleeves-threejs') === null,
    'wrong version rejected');
  const inputMsg = m.createGuildSlotInputMessage('the-5-sleeves-3d', 3, 9, {
    axes: { moveX: 9, moveY: 0, camX: 0, camY: 0 },
    buttons: { jump: true },
  });
  const parsedInput = m.parseGuildControllersMessage(inputMsg, 'the-5-sleeves-3d');
  check(parsedInput?.type === 'slot.input' && parsedInput.slot === 3
    && parsedInput.input.axes.moveX === 1 && parsedInput.input.buttons.jump,
    'slot.input clamped');
  check(m.parseGuildControllersMessage(
    { ...inputMsg, slot: 5 }, 'the-5-sleeves-3d') === null, 'slot 5 rejected');

  // Guest vitals
  let vitals = m.freshP2Vitals();
  check(vitals.hp === 100 && vitals.energy === 100, 'vitals fresh');
  vitals = { ...vitals, stamina: 50, energy: 50 };
  const drained = m.tickP2Vitals(vitals, 1, true);
  check(drained.stamina < 50 && drained.energy > 50, 'sprint drains, energy regens');
  const rested = m.tickP2Vitals(vitals, 1, false);
  check(rested.stamina > 50, 'stamina regens');
  check(m.P2_CAST_ENERGY_COST === 25 && m.P2_ATTACK_DAMAGE > 0
    && m.P2_CAST_DAMAGE > m.P2_ATTACK_DAMAGE, 'combat numbers');

  // QR encoder smoke (original, dependency-free)
  const svg = m.qrSvg('https://example.test/controller.html?c=ABC234',
    { label: 'join' });
  check(typeof svg === 'string' && svg.includes('<svg') && svg.includes('join'),
    'QR svg generated');
  check(m.qrSvg('x'.repeat(400)) === '', 'oversize QR fails closed');
})();

// Wiring audit
const read = (path) => readFileSync(join(root, path), 'utf8');
const engine = read('src/game/FiveSleevesEngine.ts');
check(engine.includes('setSlotsState') && engine.includes('updateGuests')
  && engine.includes('setScissorTest'), 'engine split rendering wired');
check(engine.includes('onLocalCoopDisconnect'), 'engine disconnect callback');
const bridge = read('src/game/guildBridge.ts');
check(bridge.includes('parseGuildControllersMessage')
  && bridge.includes('controllers.ready'), 'guild.controllers bridge wired');
const app = read('src/App.tsx');
check(app.includes('LocalCoopPanel') && app.includes('setGuildControllersHandlers')
  && app.includes('disconnectPause'), 'App panel/HUD/disconnect pause wired');
check(read('vite.config.ts').includes("controller: 'controller.html'"),
  'controller page in build');
check(read('public/sw.js').includes("'./controller.html'"),
  'controller page in SW shell');
check(read('controller.html').includes('moveStick')
  && read('src/controller.ts').includes('createPadGuest'),
  'phone controller page dual-stick');
console.log(`\n${n}/${n} local co-op checks passed`);

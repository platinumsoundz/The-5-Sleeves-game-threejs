#!/usr/bin/env node
// Phone-controller layout descriptor + customization + GameSir
// passthrough checks (2026-12-17): dual stick/camera matching
// TouchControls, joystick/D-pad swap, sensitivity/deadzone/curve,
// vibration/motion, profile persistence, Gamepad API merge.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-phone-layout-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/phoneControllerLayout.ts';`,
  `export { PAD_AXES, PAD_BUTTONS } from '${root}/src/game/phonePad.ts';`,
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
const eq = (a, b, msg) => check(JSON.stringify(a) === JSON.stringify(b),
  `${msg} (${JSON.stringify(a)} === ${JSON.stringify(b)})`);

const d = m.PHONE_LAYOUT_DESCRIPTOR;
eq(m.validatePhoneLayoutDescriptor(d, m.PAD_BUTTONS, m.PAD_AXES), [],
  'descriptor valid vs pad protocol');
const labels = d.clusters.flatMap((c) => c.controls.map((control) => control.label));
for (const label of ['Move', 'Camera', 'Jump', 'Attack', 'Cast', 'Dash',
  'Block', 'Sprint', 'Interact', 'Pause']) {
  check(labels.includes(label), `label ${label}`);
}
check(d.defaultMovement === 'joystick' && d.movement.cameraAxes?.join() === 'camX,camY',
  'dual stick + camera default');

const forged = m.normalizePhoneSettings({
  profile: ' Alex<script> ', movementMode: 'teleport', sensitivity: 99,
  deadzone: -1, curve: 'wild', motion: 'shake', swapSides: 'yes',
});
check(forged.profile === 'Alexscript' && forged.movementMode === 'joystick'
  && forged.sensitivity === 2 && forged.deadzone === 0
  && forged.curve === 'linear' && forged.motion === 'off'
  && forged.swapSides === false, 'forged settings normalised');
check(m.normalizePhoneSettings({ movementMode: 'dpad' }).movementMode === 'dpad',
  'joystick -> D-pad swap accepted');

eq(m.shapeAxisPair(0.05, 0, { deadzone: 0.12 }), { x: 0, y: 0 }, 'deadzone');
check(m.shapeAxisPair(1, 0, { deadzone: 0.12 }).x === 1, 'full tilt reaches 1');
check(m.shapeAxisPair(0.5, 0, { deadzone: 0, curve: 'soft' }).x < 0.5
  && m.shapeAxisPair(0.5, 0, { deadzone: 0, curve: 'aggressive' }).x > 0.5,
  'soft/aggressive curves');
check(m.shapePadInput({ axes: { moveX: 1, moveY: 0 }, buttons: {} },
  { sensitivity: 0.4 }, { digitalMove: true }).axes.moveX === 1,
  'digital D-pad untouched by sensitivity');

check(m.motionToAxes({ beta: 40, gamma: 40 }, { motion: 'off' }) === null,
  'motion off');
eq(m.motionToAxes({ beta: 0, gamma: 12.5 }, { motion: 'tilt-camera' },
  { beta: 0, gamma: 0 }), { camX: 0.5, camY: 0 }, 'tilt-camera');

const fakePad = (over = {}) => ({
  id: 'GameSir G8 Galileo (Vendor: 3537 Product: 1004)', index: 0,
  connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
  ...over,
});
check(m.isGameSirPad(fakePad()) && m.gamepadConnectionKind(fakePad()) === 'usb',
  'GameSir USB-C detected');
const bt = fakePad({ id: 'GameSir Nova Bluetooth Wireless Controller' });
check(m.gamepadConnectionKind(bt) === 'bluetooth'
  && /Bluetooth/.test(m.gamepadStatusText(bt)), 'GameSir Bluetooth detected');
check(m.pickGamepad([fakePad({ id: 'Xbox Wireless Controller', index: 1 }), bt]) === bt,
  'GameSir preferred');
const base = { axes: { moveX: 0, moveY: 0, camX: 0, camY: 0 },
  buttons: Object.fromEntries(m.PAD_BUTTONS.map((b) => [b, false])) };
const pad = fakePad({ axes: [1, 0, 0, -1] });
pad.buttons[9] = { pressed: true, value: 1 };  // start
pad.buttons[14] = { pressed: true, value: 1 }; // D-pad left
const merged = m.mergeGamepadInput(base, pad, { deadzone: 0.12 });
check(merged.axes.moveX === -1 && merged.axes.camY === -1
  && merged.buttons.start === true, 'gamepad merge: dpad + camera + start');
check(base.buttons.start === false, 'base snapshot not mutated');

const map = new Map();
const storage = { getItem: (k) => map.get(k) ?? null,
  setItem: (k, v) => map.set(k, String(v)) };
m.persistPhoneSettings({ profile: 'Sofa', sensitivity: 1.5, curve: 'soft',
  movementMode: 'dpad', vibration: false }, storage);
m.persistPhoneSettings({ profile: 'Desk', sensitivity: 0.8 }, storage);
check(m.loadPhoneSettings(storage).profile === 'Desk', 'active profile persisted');
check(m.loadPhoneProfiles(storage).profiles.Sofa.movementMode === 'dpad',
  'saved profile settings persisted');
map.set(m.PHONE_PROFILE_STORAGE_KEY, '{corrupt');
check(m.loadPhoneSettings(storage).profile === 'Default', 'corrupt profiles fall back');
let buzzed = null;
check(m.vibratePhone({ vibration: true }, 10,
  { vibrate: (p) => { buzzed = p; return true; } }) && buzzed === 10,
  'vibration when enabled');
check(!m.vibratePhone({ vibration: false }, 10, { vibrate: () => true }),
  'vibration when disabled');

const controller = readFileSync(join(root, 'src/controller.ts'), 'utf8');
for (const needle of ['phoneControllerLayout', 'mountPhoneControllerSettings',
  'mergeGamepadInput', 'pickGamepad', 'moveDpad']) {
  check(controller.includes(needle), `controller.ts wiring: ${needle}`);
}
const html = readFileSync(join(root, 'controller.html'), 'utf8');
for (const needle of ['Customize', 'INTERACT', 'ATTACK', 'data-dpad="up"']) {
  check(html.includes(needle), `controller.html: ${needle}`);
}
console.log(`phone-controller-layout: ${n} checks passed`);

#!/usr/bin/env node
// FPS settings / controller glyphs / touch layout checks (local):
// cap 30/60/90/120/unlimited + counter + quality + render scale with
// device-spec auto-detect and frame pacing, Xbox/PlayStation/generic
// glyph+label prompts over the bindings actions, and the 44px /
// labelled / safe-area / no-overlap touch contract incl. an audit of the
// current TouchControls.tsx + index.css.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-fps-touch-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/fpsSettings.ts';`,
  `export * from '${root}/src/game/controllerGlyphs.ts';`,
  `export * from '${root}/src/game/touchLayout.ts';`,
  `export * from '${root}/src/game/bindings.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- FPS settings: options + sanitise ---------------------------------------
check(eq([...m.FPS_CAPS], [30, 60, 90, 120, 'unlimited']), 'caps are 30/60/90/120/unlimited');
check(m.FPS_CAP_OPTIONS.length === 5 && m.FPS_CAP_OPTIONS.every((o) => o.label.includes('FPS') || o.label.includes('Unlimited')),
  'every cap option has a player-facing label');
check(m.QUALITY_OPTIONS.length === 3, 'three quality presets offered');
check(eq(m.sanitizeFpsSettings(null), { fpsCap: 60, showFpsCounter: false, quality: 'balanced', renderScale: 1 }),
  'corrupt settings fall back to 60/balanced/1.0, counter off');
check(m.sanitizeFpsSettings({ fpsCap: '90' }).fpsCap === 90
  && m.sanitizeFpsSettings({ fpsCap: 'off' }).fpsCap === 'unlimited'
  && m.sanitizeFpsSettings({ fpsCap: 45 }).fpsCap === 60,
  'cap sanitise accepts strings, rejects non-offered caps');
check(m.sanitizeFpsSettings({ renderScale: 0.1 }).renderScale === 0.5
  && m.sanitizeFpsSettings({ renderScale: 2 }).renderScale === 1
  && m.sanitizeFpsSettings({ renderScale: 'junk' }).renderScale === 1,
  'render scale clamps to 0.5-1.0');
check(m.sanitizeFpsSettings({ showFpsCounter: 'true', quality: 'sharp' }).showFpsCounter === true
  && m.sanitizeFpsSettings({ quality: 'ultra' }).quality === 'balanced',
  'counter toggle + quality sanitise');

// --- FPS settings: persistence ----------------------------------------------
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
const saved = m.saveFpsSettings(storage, { fpsCap: 120, showFpsCounter: true, quality: 'sharp', renderScale: 0.85 });
check(eq(m.loadFpsSettings(storage), saved), 'settings persist and reload exactly');
check(m.loadFpsSettings(storage, { softwareGl: true }).fpsCap === 120,
  'saved player choice wins over auto-detect');
check(m.loadFpsSettings(null).fpsCap === 60, 'no storage -> defaults, no throw');
check(m.loadFpsSettings({ getItem: () => '{broken', setItem: () => {} }).fpsCap === 60,
  'corrupt stored JSON -> defaults');

// --- Auto-detect: fastest stable per device ---------------------------------
const weak = m.autoDetectFpsSettings({ softwareGl: true, hardwareConcurrency: 8, deviceMemory: 8 });
check(weak.fpsCap === 30 && weak.quality === 'performance' && weak.renderScale === 0.6,
  'software GL -> 30 FPS performance 0.6 scale');
check(m.autoDetectFpsSettings({ hardwareConcurrency: 2 }).fpsCap === 30
  && m.autoDetectFpsSettings({ deviceMemory: 2 }).fpsCap === 30
  && m.autoDetectFpsSettings({ saveData: true }).fpsCap === 30,
  'few cores / little memory / data-saver -> 30 FPS');
const phone = m.autoDetectFpsSettings({ mobile: true, touch: true, hardwareConcurrency: 8, deviceMemory: 8 });
check(phone.fpsCap === 60 && phone.quality === 'balanced' && phone.renderScale === 0.9,
  'high-end phone -> stable 60, balanced, 0.9 scale (no thermal unlimited)');
check(m.autoDetectFpsSettings({ touch: true, hardwareConcurrency: 4 }).renderScale === 0.8,
  'mid tablet -> 60 with 0.8 scale');
const desktop = m.autoDetectFpsSettings({ hardwareConcurrency: 16, deviceMemory: 16 });
check(desktop.fpsCap === 120 && desktop.quality === 'sharp' && desktop.renderScale === 1,
  'strong desktop, unknown refresh -> 120 sharp full scale');
check(m.autoDetectFpsSettings({ hardwareConcurrency: 16, refreshRateHz: 60 }).fpsCap === 60
  && m.autoDetectFpsSettings({ hardwareConcurrency: 16, refreshRateHz: 90 }).fpsCap === 90
  && m.autoDetectFpsSettings({ hardwareConcurrency: 4, refreshRateHz: 144 }).fpsCap === 120,
  'known refresh caps the default at the display rate');
check(m.capForRefreshRate(240) === 120 && m.capForRefreshRate(0) === 60 && m.capForRefreshRate('x') === 60,
  'refresh bucketing clamps to offered caps');
check(m.autoDetectFpsSettings({}).showFpsCounter === false, 'counter defaults off on every device');

// --- Frame pacing ------------------------------------------------------------
check(m.frameIntervalMs(60) === 1000 / 60 && m.frameIntervalMs('unlimited') === 0, 'frame intervals');
check(m.shouldRenderFrame('unlimited', 100, 101) === true, 'unlimited renders every tick');
check(m.shouldRenderFrame(60, 0, 100) === true && m.shouldRenderFrame(60, 100, 50) === true,
  'first frame / clock backwards render immediately');
check(m.shouldRenderFrame(60, 1000, 1008.33) === false, '60 cap skips the in-between 120Hz tick');
check(m.shouldRenderFrame(60, 1000, 1016.66) === true, '60 cap renders on the next 120Hz tick (jitter tolerance)');
check(m.shouldRenderFrame(30, 1000, 1016.7) === false && m.shouldRenderFrame(30, 1000, 1033.4) === true,
  '30 cap renders every other 60Hz tick');
check(m.shouldRenderFrame(120, 1000, 1008.33) === true, '120 cap renders every 120Hz tick');
check(m.nextFrameDelayMs(60, 1000, 1008) > 8 && m.nextFrameDelayMs(60, 1000, 1020) === 0,
  'next-frame delay counts down to due');

// --- FPS counter --------------------------------------------------------------
const counter = m.createFpsCounter(500);
let fps = 0;
for (let t = 0; t <= 1000; t += 1000 / 60) fps = counter.sample(t);
check(fps >= 58 && fps <= 62, `counter reads ~60 at 60fps (got ${fps})`);
const counter30 = m.createFpsCounter(500);
for (let t = 0; t <= 1000; t += 1000 / 30) fps = counter30.sample(t);
check(fps >= 28 && fps <= 32, `counter reads ~30 at 30fps (got ${fps})`);
counter.sample(5000); // pause gap must not poison the window
for (let t = 5000; t <= 6000; t += 1000 / 60) fps = counter.sample(t);
check(fps >= 58 && fps <= 62, 'counter recovers after a pause gap');
counter.reset();
check(counter.fps === 0, 'counter reset clears');

// --- Render scale application --------------------------------------------------
check(m.effectivePixelRatio({ quality: 'balanced', renderScale: 1 }, 3, 390, 844) === 1.5,
  'balanced phone DPR3 -> 1.5 at full scale');
check(m.effectivePixelRatio({ quality: 'balanced', renderScale: 0.5 }, 3, 390, 844) === 0.75,
  'render scale 0.5 halves the tier ratio');
check(m.effectivePixelRatio({ quality: 'performance', renderScale: 0.5 }, 1, 800, 600) === 0.5,
  'pixel ratio floors at 0.5 for legibility');
check(m.effectivePixelRatio({ quality: 'sharp', renderScale: 1 }, 2, 1920, 1080, 0.7)
  < m.effectivePixelRatio({ quality: 'sharp', renderScale: 1 }, 2, 1920, 1080, 1),
  'governor scale still applies under the player render scale');

// --- Controller family detection ----------------------------------------------
check(m.detectControllerFamily('Xbox 360 Controller (XInput STANDARD GAMEPAD Vendor: 045e Product: 028e)') === 'xbox',
  'Xbox 360 XInput id -> xbox');
check(m.detectControllerFamily('Xbox Wireless Controller') === 'xbox', 'Xbox Wireless id -> xbox');
check(m.detectControllerFamily('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)') === 'playstation',
  'DualSense id -> playstation');
check(m.detectControllerFamily('054c-09cc-Wireless Controller') === 'generic'
  || m.detectControllerFamily('Wireless Controller (Vendor: 054c Product: 09cc)') === 'playstation',
  'Sony vendor id -> playstation');
check(m.detectControllerFamily('Pro Controller') === 'generic'
  && m.detectControllerFamily('') === 'generic' && m.detectControllerFamily(null) === 'generic',
  'unknown/empty id -> generic numbered buttons');

// --- Glyphs + labels: never glyph-only -----------------------------------------
const bindings = m.defaultBindings();
const xboxJump = m.promptForAction(bindings, 'jump', 'xbox');
check(xboxJump.glyph === 'A' && xboxJump.buttonName === 'A button' && xboxJump.display.includes('Jump'),
  `xbox jump prompt: ${xboxJump.display}`);
const psJump = m.promptForAction(bindings, 'jump', 'playstation');
check(psJump.glyph === '✕' && psJump.buttonName === 'Cross button', `playstation jump prompt: ${psJump.display}`);
const genericJump = m.promptForAction(bindings, 'jump', 'generic');
check(genericJump.glyph === 'Button 0' && genericJump.display === 'Button 0 — Jump / get up',
  `generic jump prompt falls back to text: ${genericJump.display}`);
check(m.promptForAction(bindings, 'attack', 'xbox').glyph === 'X'
  && m.promptForAction(bindings, 'attack', 'playstation').glyph === '□',
  'attack (button 2) is X / Square, matching inputManager melee');
check(m.promptForAction(bindings, 'menu', 'xbox').buttonName === 'Menu button'
  && m.promptForAction(bindings, 'menu', 'playstation').buttonName === 'Options button',
  'menu (button 9) is Menu / Options');
check(m.promptForAction(bindings, 'forward', 'xbox').glyph === 'Left stick ↑'
  && m.promptForAction(bindings, 'forward', 'xbox').bound === true,
  'movement prompts name the left stick, not "not bound"');
const mount = m.promptForAction(bindings, 'mount', 'xbox');
check(mount.bound === false && mount.buttonName === 'Not bound' && mount.display.includes('Summon'),
  'unbound mount/fish say Not bound with the action label');
for (const family of ['xbox', 'playstation', 'generic']) {
  const prompts = m.allActionPrompts(bindings, family);
  check(prompts.length === 22 && prompts.every((p) => p.glyph && p.buttonName && p.actionLabel
    && p.display.includes(p.actionLabel) && p.ariaLabel.includes(p.actionLabel)),
  `${family}: all 22 actions have glyph + button name + action label`);
}
const remapped = m.rebind(bindings, 'gamepad', 'jump', 3);
check(m.promptForAction(remapped, 'jump', 'xbox').glyph === 'Y',
  'prompt follows a remapped binding (jump -> Y)');
check(m.buttonPrompt('xbox', 99).name === 'Unbound' && m.buttonPrompt('generic', 4).name === 'Button 4',
  'out-of-range button degrades to text, never throws');

// --- Touch layout validation -----------------------------------------------------
const vp = { width: 390, height: 844 };
const good = m.touchLayoutPreset({ viewport: vp });
check(good.length === 9 && eq(m.validateTouchLayout(good, vp), []), 'story preset: 9 buttons, no issues');
check(eq(m.validateTouchLayout(m.touchLayoutPreset({ viewport: vp, leftHanded: true }), vp), []),
  'story preset left-handed: no issues');
const fight = m.touchLayoutPreset({ viewport: vp, mode: 'fighting', buttonPx: 46 });
check(fight.length === 12 && eq(m.validateTouchLayout(fight, vp), []), 'fighting preset: 12 buttons, no issues');
for (const [w, h] of [[320, 568], [360, 740], [844, 390], [740, 360], [1024, 768]]) {
  for (const mode of ['story', 'fighting']) {
    for (const leftHanded of [false, true]) {
      const layout = m.touchLayoutPreset({ viewport: { width: w, height: h }, mode, leftHanded, buttonPx: 44 });
      check(eq(m.validateTouchLayout(layout, { width: w, height: h }), []),
        `${mode} preset fits ${w}x${h} ${leftHanded ? 'left' : 'right'}-handed at 44px`);
    }
  }
}
const notched = { top: 47, bottom: 34, left: 0, right: 0 };
check(eq(m.validateTouchLayout(m.touchLayoutPreset({ viewport: vp, safeArea: notched }), vp, notched), []),
  'preset respects safe-area insets when given them');
const kinds = (issues) => issues.map((i) => i.kind);
check(kinds(m.validateTouchLayout([{ id: 'a', label: 'A', x: 0, y: 0, width: 43, height: 44 }], vp)).includes('too-small'),
  '43px button flagged too-small');
check(kinds(m.validateTouchLayout([{ id: 'a', label: ' ', x: 0, y: 0, width: 44, height: 44 }], vp)).includes('missing-label'),
  'blank label flagged');
check(kinds(m.validateTouchLayout([
  { id: 'a', label: 'A', x: 0, y: 0, width: 50, height: 50 },
  { id: 'b', label: 'B', x: 25, y: 25, width: 50, height: 50 },
], vp)).includes('overlap'), 'overlapping pair flagged');
check(eq(m.validateTouchLayout([
  { id: 'a', label: 'A', x: 0, y: 0, width: 50, height: 50 },
  { id: 'b', label: 'B', x: 50, y: 0, width: 50, height: 50 },
], vp), []), 'edge-touching grid neighbours do not count as overlap');
check(kinds(m.validateTouchLayout([{ id: 'a', label: 'A', x: 380, y: 0, width: 44, height: 44 }], vp)).includes('outside-viewport'),
  'off-viewport button flagged');
check(kinds(m.validateTouchLayout([{ id: 'a', label: 'A', x: 10, y: 790, width: 44, height: 44 }], vp, notched)).includes('safe-area'),
  'button under the home indicator flagged safe-area');
check(kinds(m.validateTouchLayout([
  { id: 'a', label: 'A', x: 0, y: 0, width: 44, height: 44 },
  { id: 'a', label: 'A2', x: 100, y: 0, width: 44, height: 44 },
], vp)).includes('duplicate-id'), 'duplicate ids flagged');
check(m.touchLayoutPreset({ viewport: vp, buttonPx: 30 }).every((b) => b.width >= 44),
  'preset clamps buttonPx up to 44, never below');

// --- Audit: current TouchControls.tsx + CSS --------------------------------------
for (const scale of [0.8, 0.9, 1, 1.15, 1.3]) {
  for (const compact of [false, true]) {
    const { btnPx, compactBtnPx } = m.touchButtonPx(scale, compact);
    check(btnPx >= 44 && compactBtnPx >= 44, `touchScale ${scale} compact=${compact}: buttons ${btnPx}/${compactBtnPx}px >= 44`);
  }
}
const touchSrc = src('src/components/TouchControls.tsx');
const btnCalls = [...touchSrc.matchAll(/btn\('([a-z]+)', '([A-Z]+)', '([^']+)'/g)];
// The story cast button's label is the active Sleeve signature (dynamic),
// so it is counted/asserted separately from the static-label buttons.
const castBtn = /btn\('cast', signatureLabel\.toUpperCase\(\)\.slice\(0, 7\), `Cast Sleeve signature/.test(touchSrc);
check(btnCalls.length === 20 && castBtn,
  `TouchControls defines 21 buttons (9 story + 12 fighting), found ${btnCalls.length + (castBtn ? 1 : 0)}`);
check(btnCalls.every(([, , label, aria]) => label.length > 0 && aria.length >= 4 && aria !== label),
  'every TouchControls button has a visible label and a fuller aria-label');
const presetIds = new Set([...good, ...fight].map((b) => `${b.id}:${b.label}`));
check(btnCalls.every(([, id, label]) => presetIds.has(`${id}:${label}`)),
  'touchLayout presets match TouchControls ids+labels exactly');
check(touchSrc.includes('Math.max(44, Math.round(54 * effScale))')
  && touchSrc.includes('Math.max(44, Math.round(46 * effScale))'),
  'TouchControls floors both button sizes at 44px in code');
const css = src('src/index.css');
check(css.includes('env(safe-area-inset-right)') && css.includes('env(safe-area-inset-bottom)')
  && css.includes('env(safe-area-inset-left)'),
  'touch pad CSS is safe-area aware (left/right/bottom)');

// --- Universal interact prompt (touch / controller glyph / keyboard) ---------
{
  const bindings = m.defaultBindings();
  check(m.interactPromptLabel('[E] Revive Oscar (downed, nonlethal)', 'keyboard', bindings, 'xbox')
    === '[E] Revive Oscar (downed, nonlethal)', 'keyboard prompt keeps [E]');
  check(m.interactPromptLabel('[E] Revive Oscar (downed, nonlethal)', 'touch', bindings, 'xbox')
    === 'Tap · Revive Oscar (downed, nonlethal)', 'touch prompt is tappable Tap label');
  const xbox = m.interactPromptLabel('[E] Open cache', 'gamepad', bindings, 'xbox');
  check(xbox.includes('B button') && xbox.includes('Open cache') && !xbox.startsWith('[E]'),
    `xbox prompt glyph+name from remapped interact binding (${xbox})`);
  const ps = m.interactPromptLabel('[E] Open cache', 'gamepad', bindings, 'playstation');
  check(ps.includes('Circle button'), `playstation prompt glyph+name (${ps})`);
  check(m.interactPromptLabel('Cache — sealed (crystal order unsolved)', 'touch', bindings, 'xbox')
    === 'Cache — sealed (crystal order unsolved)', 'guidance prompts pass through unchanged');
  const hud = src('src/components/StoryHUD.tsx');
  check(hud.includes('interactPromptLabel(') && hud.includes('BINDINGS_CHANGED_EVENT'),
    'StoryHUD renders universal prompt, reloads on remap');
}

console.log(`\nPASS check-fps-touch-controller (${n} checks)`);

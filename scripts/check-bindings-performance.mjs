#!/usr/bin/env node
// Bindings / performance profiles / boot diagnostics / PWA checks (local):
// donor-parity 22-action remap with conflict swap + persistence, quality
// tiers + pixel-budget ratios + frame governor hysteresis, device
// detection, ported settings fields, boot preflight + failure report, and
// the service worker / manifest shell contract.
import { build } from 'esbuild';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-bindings-perf-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/bindings.ts';`,
  `export * from '${root}/src/game/performanceProfiles.ts';`,
  `export * from '${root}/src/game/bootDiagnostics.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- Bindings: donor parity -------------------------------------------------
check(m.BINDING_ACTIONS.length === 22, 'exactly 22 binding actions');
check(eq([...m.BINDING_ACTIONS], [
  'forward', 'back', 'left', 'right', 'attack', 'sleeve', 'jump', 'guard', 'sprint',
  'aim', 'crouch', 'interact', 'confirm', 'menu', 'map',
  'weaponPrev', 'weaponNext', 'menuUp', 'menuDown', 'heal', 'mount', 'fish',
]), 'action list matches the donor order');
check(m.BINDING_ACTIONS.every((a) => typeof m.ACTION_LABELS[a] === 'string' && m.ACTION_LABELS[a]),
  'every action has a label');
const defaults = m.defaultBindings();
check(eq(defaults.keyboard.forward, ['KeyW', 'ArrowUp']) && eq(defaults.keyboard.attack, ['KeyJ'])
  && eq(defaults.keyboard.sleeve, ['KeyK']) && eq(defaults.keyboard.interact, ['KeyE'])
  && eq(defaults.keyboard.guard, ['Semicolon']) && eq(defaults.keyboard.jump, ['Space'])
  && eq(defaults.keyboard.map, ['KeyM']) && eq(defaults.keyboard.mount, ['Comma'])
  && eq(defaults.keyboard.fish, ['Digit0']),
  'keyboard defaults match this game taught controls (J/K/E/;/M/comma)');
check(eq(defaults.keyboard.aim, ['KeyR']) && eq(defaults.keyboard.menuUp, []),
  'aim/dash is R; menuUp ships unbound on keyboard (arrows via forward)');
check(defaults.gamepad.attack[0] === 2 && defaults.gamepad.sleeve[0] === 3
  && defaults.gamepad.interact[0] === 1 && defaults.gamepad.guard[0] === 4
  && defaults.gamepad.jump[0] === 0 && defaults.gamepad.menu[0] === 9
  && defaults.gamepad.menuUp[0] === 12,
  'gamepad defaults match inputManager (X melee/Y cast/B interact/LB guard)');
check(eq(defaults.gamepad.forward, []) && eq(defaults.gamepad.mount, [])
  && eq(defaults.gamepad.weaponNext, []) && eq(defaults.gamepad.heal, []),
  'movement/mount/weapon/heal ship unbound on gamepad (stick / player-bound)');
// No value is owned by two actions in either device table.
for (const device of ['keyboard', 'gamepad']) {
  const values = m.BINDING_ACTIONS.flatMap((a) => defaults[device][a]);
  check(new Set(values).size === values.length, `defaults have no ${device} conflicts`);
}

// --- Bindings: sanitise -----------------------------------------------------
check(eq(m.sanitizeBindings(null), defaults) && eq(m.sanitizeBindings('junk'), defaults),
  'corrupt bindings fall back to defaults');
const explicit = m.sanitizeBindings({ keyboard: { attack: ['KeyE'] } });
check(eq(explicit.keyboard.attack, ['KeyE']) && eq(explicit.keyboard.interact, []),
  'explicit remap wins over another action default (never stolen back)');
const dupes = m.sanitizeBindings({
  keyboard: { attack: ['KeyJ', 'KeyJ', '', 42, 'x'.repeat(25)], sleeve: ['KeyJ'] },
  gamepad: { jump: [0, 0, -1, 18, 1.5, '0'] },
});
check(eq(dupes.keyboard.attack, ['KeyJ']) && eq(dupes.keyboard.sleeve, ['KeyK']),
  'duplicate/invalid keys dropped, first owner wins, loser refills its free default');
check(eq(dupes.gamepad.jump, [0]), 'out-of-range/non-integer buttons dropped');
check(eq(m.sanitizeBindings({ keyboard: { bogusAction: ['KeyZ'] } }), defaults),
  'unknown actions ignored');

// --- Bindings: rebind + conflict swap ---------------------------------------
const swapped = m.rebind(defaults, 'keyboard', 'attack', 'KeyE');
check(eq(swapped.keyboard.attack, ['KeyE']) && eq(swapped.keyboard.interact, ['KeyJ']),
  'keyboard conflict swaps instead of stealing');
const padSwapped = m.rebind(defaults, 'gamepad', 'jump', 1);
check(eq(padSwapped.gamepad.jump, [1]) && eq(padSwapped.gamepad.interact, [0]),
  'gamepad conflict swaps instead of stealing');
const aimBound = m.rebind(defaults, 'keyboard', 'menuUp', 'KeyJ');
check(eq(aimBound.keyboard.menuUp, ['KeyJ']) && eq(aimBound.keyboard.attack, []),
  'binding an unbound action over a taken key leaves the old owner unbound');
check(eq(m.rebind(defaults, 'keyboard', 'attack', ''), defaults)
  && eq(m.rebind(defaults, 'gamepad', 'attack', 99), defaults)
  && eq(m.rebind(defaults, 'keyboard', 'nope', 'KeyZ'), defaults),
  'invalid rebinds are no-ops');
check(eq(defaults, m.defaultBindings()), 'rebind does not mutate its input');

// --- Bindings: persistence + reverse lookup ---------------------------------
const store = new Map();
const storage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, v),
};
check(eq(m.loadBindings(storage), defaults), 'empty storage loads defaults');
m.saveBindings(storage, swapped);
check(store.has('five-sleeves.unified-store.v1') && !store.has(m.BINDINGS_KEY)
  && eq(m.loadBindings(storage), swapped),
  'bindings persist in unified store and reload');
store.set('five-sleeves.unified-store.v1', '{not json');
check(eq(m.loadBindings(storage), defaults)
  && store.get('five-sleeves.unified-store.v1') === '{not json',
'corrupt unified store loads defaults, untouched (fail-closed)');
const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
check(eq(m.loadBindings(throwing), defaults) && eq(m.saveBindings(throwing, swapped), swapped),
  'blocked storage never throws');
check(eq(m.loadBindings(null), defaults), 'null storage loads defaults');
check(m.keyboardActionForCode(defaults, 'KeyW') === 'forward'
  && m.keyboardActionForCode(defaults, 'ArrowDown') === 'back'
  && m.keyboardActionForCode(defaults, 'F13') === null, 'keyboard reverse lookup');
check(m.gamepadActionForButton(defaults, 2) === 'attack'
  && m.gamepadActionForButton(defaults, 17) === null, 'gamepad reverse lookup');
check(m.formatBindingValue('keyboard', 'KeyW') === 'W'
  && m.formatBindingValue('keyboard', 'ShiftLeft') === 'Shift (left)'
  && m.formatBindingValue('gamepad', 7) === 'Button 7', 'binding labels format for a remap UI');

// --- Performance: profiles + pixel ratio ------------------------------------
check(eq(m.QUALITY_PROFILES.performance, { maxRatio: 1, maxPixels: 1_150_000, minScale: 0.6 })
  && eq(m.QUALITY_PROFILES.balanced, { maxRatio: 1.5, maxPixels: 2_600_000, minScale: 0.65 })
  && eq(m.QUALITY_PROFILES.sharp, { maxRatio: 2, maxPixels: 4_200_000, minScale: 0.7 }),
  'quality profiles match donor values');
check(m.qualityProfile('bogus') === m.QUALITY_PROFILES.balanced
  && m.isQualityProfileName('sharp') && !m.isQualityProfileName('high'),
  'unknown quality falls back to balanced (not blueprintWorld "high")');
check(m.pixelRatioForQuality('balanced', 3, 390, 844) === 1.5, 'phone DPR capped by tier');
check(m.pixelRatioForQuality('performance', 3, 1920, 1080) === 0.74,
  'pixel budget caps a 1080p performance ratio');
check(m.pixelRatioForQuality('sharp', 2, 3840, 2160) === 0.71, 'pixel budget caps 4K sharp');
check(m.pixelRatioForQuality('performance', 1, 8000, 8000) === 0.5, 'readability floor is 0.5');
check(m.pixelRatioForQuality('balanced', NaN, 0, 0) === 1, 'corrupt DPR/viewport is safe');
check(m.governedPixelRatio('balanced', 3, 390, 844, 0.65) === 0.98,
  'governor scale multiplies the tier ratio');
check(m.governedPixelRatio('balanced', 3, 390, 844, NaN) === 1.5, 'corrupt governor scale is safe');

// --- Performance: frame governor --------------------------------------------
const gov = m.createFrameGovernor({ minScale: 0.65 });
check(gov.scale === 1 && gov.sample(1000, 0) === 1 && gov.sample(NaN, 0) === 1,
  'governor ignores pauses/corrupt frames');
for (let i = 0; i < 10; i += 1) gov.sample(40, i * 33);
check(gov.scale === 1, 'a short slow burst does not drop resolution');
for (let i = 10; i < 200; i += 1) gov.sample(40, i * 33);
check(gov.scale < 1 && gov.scale >= 0.65, `sustained slow frames step down (scale ${gov.scale})`);
for (let i = 200; i < 4000; i += 1) gov.sample(40, i * 2000);
check(gov.scale === 0.65, 'governor floors at the profile minScale');
for (let i = 0; i < 4000; i += 1) gov.sample(8, 10_000_000 + i * 2000);
check(gov.scale === 1, 'sustained headroom raises scale back to 1');
// Vsync-bound: 120 cap on a 60Hz panel presents at 16.7ms — display
// limit, not overload; must not shed. And a shed scale at exactly the
// 60Hz budget must probe back up (frames can never read "fast").
const vsyncGov = m.createFrameGovernor({ targetMs: 1000 / 120, minScale: 0.55 });
for (let i = 0; i < 600; i += 1) vsyncGov.sample(16.7, i * 17);
check(vsyncGov.scale === 1, `120 cap on 60Hz panel sheds nothing (scale ${vsyncGov.scale})`);
const probeGov = m.createFrameGovernor({ minScale: 0.65 });
for (let i = 0; i < 400; i += 1) probeGov.sample(40, i * 40);
const shedScale = probeGov.scale;
for (let i = 0; i < 4000; i += 1) probeGov.sample(16.7, 100000 + i * 17);
check(shedScale < 1 && probeGov.scale === 1,
  `on-budget vsync frames probe scale back up (${shedScale} -> ${probeGov.scale})`);
gov.sample(40, 99_000_000);
check(gov.reset(0.6) === 1 && gov.scale === 1, 'reset restores full scale + new floor');

// --- Device detection + suggested quality -----------------------------------
check(m.detectTouchCapability({ maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)' }),
  'iPadOS Macintosh UA + touch points detected');
check(!m.detectTouchCapability({ maxTouchPoints: 0, userAgent: 'Mozilla/5.0 (Macintosh)' }),
  'desktop Mac is not touch');
check(m.detectTouchCapability({ maxTouchPoints: 5, userAgent: 'Android 14 Mobile' }),
  'Android phone is touch');
check(!m.detectTouchCapability({ maxTouchPoints: 10, userAgent: 'Windows NT 10.0' }),
  'touch laptop without coarse pointer is not handheld touch (donor rule)');
check(m.isStandaloneDisplay({ displayModeStandalone: true }) && !m.isStandaloneDisplay({}),
  'standalone display detection');
check(m.suggestedQualityForDevice({ softwareGl: true }) === 'performance'
  && m.suggestedQualityForDevice({ saveData: true }) === 'performance'
  && m.suggestedQualityForDevice({ deviceMemory: 2 }) === 'performance'
  && m.suggestedQualityForDevice({ effectiveType: 'slow-2g' }) === 'performance',
  'constrained devices suggest performance');
check(m.suggestedQualityForDevice({ hardwareConcurrency: 16, deviceMemory: 16 }) === 'sharp'
  && m.suggestedQualityForDevice({ hardwareConcurrency: 16, touch: true }) === 'balanced'
  && m.suggestedQualityForDevice({}) === 'balanced',
  'only clearly capable non-touch devices suggest sharp');

// --- Ported settings fields ---------------------------------------------------
check(eq(m.sanitizePortedSettings({}), { invertY: false, quality: 'balanced', dayNight: 'cycle', weatherEffects: 'auto' }),
  'ported settings default to donor values (old saves migrate)');
check(eq(
  m.sanitizePortedSettings({ invertY: 'true', quality: 'sharp', dayNight: 'dusk', weatherEffects: 'off' }),
  { invertY: true, quality: 'sharp', dayNight: 'dusk', weatherEffects: 'off' },
), 'valid ported settings survive sanitise');
check(eq(
  m.sanitizePortedSettings({ invertY: 'yes', quality: 'ultra', dayNight: 'noon', weatherEffects: 'storm' }),
  { invertY: false, quality: 'balanced', dayNight: 'cycle', weatherEffects: 'auto' },
), 'corrupt ported settings fall back per-field');

// --- Boot diagnostics ---------------------------------------------------------
const healthy = m.runBootPreflight({
  webglVersion: 2, secureContext: true, storageWritable: true,
  serviceWorkerSupported: true, serviceWorkerControlled: true,
  audioContextSupported: true, online: true, connectionEffectiveType: '4g',
});
check(healthy.every((c) => c.status === 'pass') && m.summarizeBootChecks(healthy).ok,
  'healthy environment passes preflight');
const noGl = m.runBootPreflight({ webglVersion: 0 });
check(noGl[0].status === 'fail' && noGl[0].required && !m.summarizeBootChecks(noGl).ok,
  'missing WebGL is the one required failure');
const unknown = m.runBootPreflight({});
check(unknown.every((c) => c.status === 'warn') && m.summarizeBootChecks(unknown).ok,
  'unknown environment warns but never blocks boot');
const degraded = m.summarizeBootChecks(m.runBootPreflight({
  webglVersion: 1, secureContext: false, storageWritable: false,
  serviceWorkerSupported: false, audioContextSupported: false, online: false,
}));
check(degraded.ok && degraded.warnings.length === 6 && degraded.passed === 0,
  'degraded environment warns on every check, still boots');
const log = m.createBootEventLog(3, () => new Date('2026-12-15T00:00:00Z'));
for (let i = 0; i < 5; i += 1) log.record('test', `event ${i}`);
check(log.list().length === 3 && log.list()[2].message === 'event 4'
  && log.list()[0].time === '2026-12-15T00:00:00.000Z', 'boot event log caps and timestamps');
check(m.bootErrorInfo(new Error('boom')).message === 'boom'
  && m.bootErrorInfo('plain').name === 'Error'
  && m.bootErrorInfo(null).message === 'Startup failed.', 'error info normalises any throw');
check(m.formatBootFailureHeadline(new Error('bad\nstack'), 'module-preflight:./x.js')
  === 'Error: bad · MODULE ./x.js', 'failure headline names the failed module');
const report = JSON.parse(m.formatBootFailureReport({
  build: 'test-build',
  source: 'startup',
  error: new Error('kaboom'),
  snapshot: {
    pageUrl: 'https://example.test/game/?guildGameId=secret#frag',
    userAgent: 'TestBrowser', webglVersion: 0, viewportWidth: 390, viewportHeight: 844,
    serviceWorkerSupported: true, serviceWorkerControlled: false,
  },
  checks: noGl,
  events: log.list(),
  timestamp: '2026-12-15T00:00:00.000Z',
}));
check(report.build === 'test-build' && report.error.message === 'kaboom'
  && report.environment.page === 'https://example.test/game/'
  && report.environment.viewport === '390x844'
  && report.environment.serviceWorker === 'not-controlled'
  && report.checks[0].id === 'webgl' && report.events.length === 3,
  'failure report is copyable JSON with query params stripped');
check(eq(m.collectBootSnapshot(), {}), 'snapshot probe is a no-op outside a browser');

// --- PWA: service worker + manifest -------------------------------------------
const sw = src('public/sw.js');
for (const needle of [
  'sleeves-threejs-shell-', 'sleeves-threejs-runtime-', 'Promise.allSettled',
  "event.data.type === 'SKIP_WAITING'", "request.headers.has('range')",
  "request.mode === 'navigate'", 'url.origin !== self.location.origin',
  'response.status !== 200', 'self.clients.claim()',
]) {
  check(sw.includes(needle), `sw.js wires ${needle}`);
}
// No donor CDN engine (Vite bundles Three.js); the only jsDelivr use is
// runtime-caching the pinned KayKit CC0 operative GLBs (not precached).
check(!sw.includes('unpkg')
  && (sw.match(/cdn\.jsdelivr\.net/g) ?? []).length === 1
  && sw.includes('KayKit-Character-Pack-Adventures-1.0@672074b'),
  'sw.js precaches no donor CDN engine (Vite bundles Three.js)');
// index.html lives at the repo root (Vite emits dist/index.html); the rest
// are public/ files copied verbatim next to sw.js in dist/.
check(sw.includes('./index.html') && existsSync(join(root, 'index.html')),
  'shell precache entry exists: index.html');
for (const asset of [
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'icon-maskable-512.png', 'backgrounds/title-menu-background.webp',
  'backgrounds/title-menu-bg.jpg', 'backgrounds/loading-screen-gate.jpg',
]) {
  check(sw.includes(`./${asset}`) && existsSync(join(root, 'public', asset)),
    `shell precache entry exists: ${asset}`);
}
const manifest = JSON.parse(src('public/manifest.webmanifest'));
check(manifest.scope === './' && manifest.start_url === './', 'manifest scope + start_url');
check(manifest.orientation === 'any', 'manifest orientation matches donor');
check(manifest.display === 'standalone', 'manifest display standalone');
check(manifest.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512'),
  'manifest has a maskable 512 icon');
check(manifest.icons.every((i) => existsSync(join(root, 'public', i.src))),
  'every manifest icon exists in public/');
for (const file of ['src/game/bindings.ts', 'src/game/performanceProfiles.ts', 'src/game/bootDiagnostics.ts']) {
  check(!/from '(react|three)'/.test(src(file)), `${file} stays pure (no react/three import)`);
}

console.log(`\n${n} bindings/performance/boot/PWA checks passed`);

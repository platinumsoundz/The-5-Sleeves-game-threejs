#!/usr/bin/env node
// Install-prompt checks (local, not playtested): offer decision matrix,
// iOS Safari detection, snooze persistence, single-use deferred prompt,
// and the main/title wiring actually using it.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-install-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${root}/src/game/installPrompt.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const NOW = 1_800_000_000_000;
const base = { hasPrompt: true, standalone: false, embedded: false, installed: false, iosSafari: false, dismissedAt: null, nowMs: NOW };

// --- Offer matrix -----------------------------------------------------------
check(m.installOfferView(base).offer === 'prompt', 'deferred prompt ready -> prompt offer');
check(m.installOfferView({ ...base, hasPrompt: false }).offer === 'hidden', 'no browser offer -> hidden (no dead button)');
check(m.installOfferView({ ...base, hasPrompt: false, iosSafari: true }).offer === 'ios-manual', 'iOS Safari -> manual steps offer');
check(m.installOfferView({ ...base, standalone: true }).offer === 'hidden', 'standalone display hides offer');
check(m.installOfferView({ ...base, installed: true }).offer === 'hidden', 'already installed hides offer');
check(m.installOfferView({ ...base, embedded: true }).offer === 'hidden', 'Guild-framed play hides offer (host owns surface)');
check(m.installOfferView({ ...base, dismissedAt: NOW - 1000 }).reason === 'snoozed', 'recent dismissal snoozes');
check(m.installOfferView({ ...base, dismissedAt: NOW - m.INSTALL_SNOOZE_MS - 1 }).offer === 'prompt', 'snooze expires after 14 days');
check(m.installOfferView({ ...base, dismissedAt: NOW + 999999 }).offer === 'prompt', 'future dismissal stamp never snoozes forever');
check(m.INSTALL_SNOOZE_MS === 14 * 24 * 60 * 60 * 1000, 'snooze is exactly 14 days');

// --- iOS Safari detection ---------------------------------------------------
check(m.isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'), 'iPhone Safari detected');
check(m.isIosSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15', 5), 'iPadOS desktop UA + touch detected');
check(!m.isIosSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15', 0), 'desktop Mac Safari not iOS');
check(!m.isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/120.0 Mobile/15E148 Safari/604.1'), 'Chrome on iOS excluded');
check(!m.isIosSafari('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36'), 'Android Chrome excluded');
check(!m.isIosSafari(''), 'empty UA excluded');

// --- Dismissal parsing / snooze persistence ---------------------------------
check(m.parseDismissedAt(String(NOW)) === NOW, 'dismissal stamp parses');
check(m.parseDismissedAt(null) === null && m.parseDismissedAt('junk') === null && m.parseDismissedAt('-5') === null,
  'junk dismissal stamps sanitise to null');
const store = new Map();
const fakeStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
m.snoozeInstallOffer(NOW, fakeStorage);
check(store.get(m.INSTALL_DISMISS_KEY) === String(NOW), 'snooze persists dismissal stamp');
check(m.installSnapshot().dismissedAt === NOW, 'snooze publishes to snapshot subscribers');

// --- Single-use deferred prompt ---------------------------------------------
let promptCalls = 0;
m.__setDeferredForTest({
  preventDefault() {},
  prompt() { promptCalls += 1; },
  userChoice: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
});
check(await m.promptInstall(NOW, fakeStorage) === 'accepted', 'accepted outcome reported');
check(promptCalls === 1 && m.installSnapshot().hasPrompt === false && m.installSnapshot().installed === true,
  'accepted clears deferred event and marks installed');
check(await m.promptInstall(NOW, fakeStorage) === 'unavailable' && promptCalls === 1,
  'spent event can never re-prompt');

m.__setDeferredForTest({
  preventDefault() {},
  prompt() { promptCalls += 1; },
  userChoice: Promise.resolve({ outcome: 'dismissed' }),
});
check(await m.promptInstall(NOW + 5, fakeStorage) === 'dismissed', 'dismissed outcome reported');
check(store.get(m.INSTALL_DISMISS_KEY) === String(NOW + 5), 'native dismissal snoozes the offer');

m.__setDeferredForTest({
  preventDefault() {},
  prompt() { throw new Error('spent'); },
  userChoice: Promise.resolve({ outcome: 'accepted' }),
});
check(await m.promptInstall(NOW + 9, fakeStorage) === 'dismissed', 'throwing prompt treated as dismissed, never retried blind');

// --- Capture wiring ---------------------------------------------------------
const handlers = {};
const fakeTarget = { addEventListener: (type, fn) => { handlers[type] = fn; } };
check(m.captureInstallPrompt(fakeTarget, fakeStorage) === true, 'capture installs on a target');
check(m.captureInstallPrompt(fakeTarget, fakeStorage) === true && Object.keys(handlers).length === 2,
  'capture is idempotent (no double listeners)');
let prevented = false;
handlers.beforeinstallprompt({ preventDefault: () => { prevented = true; }, prompt() {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
check(prevented && m.installSnapshot().hasPrompt === true, 'beforeinstallprompt captured + mini-infobar suppressed');
handlers.appinstalled({});
check(m.installSnapshot().hasPrompt === false && m.installSnapshot().installed === true,
  'appinstalled clears prompt and marks installed');

// --- Source wiring guards ---------------------------------------------------
const main = src('src/main.tsx');
check(main.includes('captureInstallPrompt();') && main.indexOf('captureInstallPrompt();') < main.indexOf('createRoot(document'),
  'main captures install prompt before React renders');
const title = src('src/components/TitleScreen.tsx');
check(title.includes('<InstallAppButton />'), 'title screen mounts the install offer');
const btn = src('src/components/InstallAppButton.tsx');
check(btn.includes('installOfferView({') && btn.includes('isGuildBridgeActive()')
  && btn.includes('Add to Home Screen') && btn.includes('snoozeInstallOffer'),
  'button uses offer decision, Guild-frame guard, iOS steps and snooze');
const manifest = JSON.parse(src('public/manifest.webmanifest'));
check(manifest.display === 'standalone' && manifest.icons.length >= 3,
  'manifest stays installable (standalone + icons)');

console.log(`\n${n}/${n} install-prompt checks pass`);

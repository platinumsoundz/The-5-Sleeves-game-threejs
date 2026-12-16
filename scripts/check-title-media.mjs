#!/usr/bin/env node
// Title-media checks (local, not playtested): Logo 1 + showcase catalogue
// is hash/size-pinned to the shipped renditions, the pure model picks the
// right rendition per motion/data prefs and falls back to text, and the
// title/main-menu wiring replaced the old fixed index.html overlay.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-title-media-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${root}/src/game/titleMedia.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

// --- Catalogue pinned to shipped bytes --------------------------------------
const slots = [...Object.values(m.LOGO_SLOTS), ...m.SHOWCASE_CUTS];
check(Object.keys(m.LOGO_SLOTS).length === 5, '5 logo slots (webm/apng/static/glow/purple)');
check(m.SHOWCASE_CUTS.length === 5, '5 showcase cuts catalogued');
check(m.SHOWCASE_CUTS.filter((c) => c.isDefault).length === 1
  && m.showcaseCut(null).id === 'showcase-30s-logo', 'default cut is the 30s Logo 1 showcase');
check(new Set(slots.map((s) => s.uri)).size === slots.length, 'no duplicate rendition paths');
for (const slot of slots) {
  const bytes = readFileSync(join(root, 'public', slot.uri));
  const sha = createHash('sha256').update(bytes).digest('hex');
  check(sha === slot.sha256 && statSync(join(root, 'public', slot.uri)).size === slot.bytes,
    `${slot.id} hash+size pinned (${slot.bytes} B)`);
  check(m.titleMediaUri(slot) === slot.uri, `${slot.id} uri eligible`);
}
check(m.titleMediaUri({ ...m.LOGO_SLOTS.static, uri: 'assets/logo/../secret.png' }) === null,
  'path traversal uri rejected');
check(m.titleMediaUri({ ...m.LOGO_SLOTS.static, sha256: 'nope' }) === null,
  'unpinned slot rejected');
check(m.SHOWCASE_TOTAL_BYTES === m.SHOWCASE_CUTS.reduce((a, c) => a + c.bytes, 0)
  && m.formatMediaBytes(m.SHOWCASE_TOTAL_BYTES) === '18.9 MB', 'showcase total bytes honest (18.9 MB)');

// --- Logo model --------------------------------------------------------------
check(m.titleLogoModel({ webmSupported: true }).kind === 'animated-webm', 'default logo is animated WebM alpha');
check(m.titleLogoModel({ webmSupported: false }).kind === 'animated-apng', 'no-WebM engines get the APNG loop');
for (const [prefs, reason] of [
  [{ reducedMotion: true }, 'reduced-motion'],
  [{ saveData: true }, 'data-saver'],
  [{ effectiveType: 'slow-2g' }, 'data-saver'],
  [{ lowPower: true }, 'low-power'],
]) {
  const model = m.titleLogoModel({ webmSupported: true, ...prefs });
  check(model.kind === 'static' && model.reason === reason, `${reason} gets static Logo 1, never animated`);
}
check(m.titleLogoModel({ failed: ['animated-webm'] }).kind === 'animated-apng', 'webm failure falls to APNG');
check(m.titleLogoModel({ failed: ['animated-webm', 'animated-apng'] }).kind === 'static', 'apng failure falls to static');
check(m.titleLogoModel({ failed: ['animated-webm', 'animated-apng', 'static'] }).kind === 'text',
  'all renditions failing falls back to the text heading');
check(m.titleLogoModel({ reducedMotion: true, failed: ['static'] }).kind === 'text',
  'reduced-motion static failure goes straight to text (no animated retry)');

// --- Showcase model ------------------------------------------------------------
const plain = m.showcaseModel({});
check(plain.autoplay && plain.preload === 'metadata' && !plain.requiresDataConfirm,
  'explicit Watch press autoplays with metadata preload');
check(m.showcaseModel({ reducedMotion: true }).autoplay === false, 'reduced motion never autoplays showcase');
const saver = m.showcaseModel({ saveData: true });
check(saver.requiresDataConfirm && saver.preload === 'none' && !saver.autoplay,
  'data-saver confirms byte cost before any fetch');
check(m.showcaseModel({ saveData: true, dataConfirmed: true }).requiresDataConfirm === false,
  'confirmed data-saver plays');
check(m.showcaseModel({ cutId: 'showcase-v2' }).cut.id === 'showcase-v2', 'cut picker selects V2');
check(m.showcaseModel({ cutId: 'bogus' }).cut.id === 'showcase-30s-logo', 'unknown cut falls to default');
check(m.formatMediaBytes(6865479) === '6.5 MB' && m.formatMediaBytes(-1) === '—', 'byte formatting');

// --- Wiring ---------------------------------------------------------------------
const index = src('index.html');
check(!index.includes('sleeves-moving-logo') && index.includes('id="launch-cover"'),
  'index.html fixed always-on logo overlay removed (was over gameplay/HUD)');
const title = src('src/components/TitleScreen.tsx');
check(title.includes('<TitleLogo') && title.includes('<ShowcasePlayer') && title.includes('title.watchShowcase'),
  'TitleScreen renders Logo 1 + Watch Showcase');
check(title.includes("logoShowing") && title.includes("'sr-only'"),
  'text heading stays for AT and reappears if logo fails');
const media = src('src/components/TitleMedia.tsx');
check(media.includes('useFocusTrap') && media.includes('onEscape: onClose') && media.includes('controls'),
  'showcase player: focus trap, Esc/B close, native controls');
check(media.includes('visibilitychange') && media.includes('playsInline') && media.includes('muted'),
  'logo loop pauses hidden, muted inline autoplay');
check(!media.includes('preload="auto"') || media.indexOf('preload="auto"') < media.indexOf('ShowcasePlayer'),
  'showcase video never preloads on the title (logo loop only)');
check(src('src/App.tsx').includes('reducedMotion={effectiveReducedMotion(settings)}'),
  'App passes effective reduced-motion to the title');
check(src('src/components/MainMenu.tsx').includes('<MenuLogo'), 'main menu shows static Logo 1');
const sw = src('public/sw.js');
check(sw.includes("'./assets/logo/the-5-sleeves-logo.png'") && !sw.includes('assets/showcase'),
  'SW precaches static logo only, never showcase cuts');
check(src('src/i18n/locales.ts').includes("'title.watchShowcase': 'Watch Showcase'"),
  'showcase strings in en-GB catalogue (other locales fall back)');
console.log(`\n${n}/${n} title-media checks passed (test-checked, not playtested)`);

#!/usr/bin/env node
// Launch-sequence checks: Studioz -> 30s Logo 1 showcase -> title,
// ident first, preload behind, engine build deferred until ident ends.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-launch-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${root}/src/game/presentation.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');

check(m.LAUNCH_STAGES.map((s) => s.id).join(',') === 'studioz,showcase', 'order studioz -> showcase');
check(m.launchSequenceModel({}).mode === 'video', 'cold launch plays video sequence');
check(m.launchSequenceModel({}).reason === 'cold-launch', 'plain reload replays (no marker, no suppression)');
check(m.launchSequenceModel({ titleReturn: true }).show === false, 'title-return marker: no replay on pause/title return');
check(m.launchSequenceModel({ titleReturn: true }).reason === 'title-return', 'title-return reason');
check(m.launchSequenceModel({ titleReturn: true, force: true }).reason === 'replay', 'Replay intro forces');
{
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  storage.setItem(m.LAUNCH_SESSION_KEY, '1'); // stale completion flag
  check(m.consumeLaunchTitleReturn(storage) === false, 'stale completion flag never suppresses a launch/reload');
  check(m.markLaunchTitleReturn(storage) === true && store.has(m.LAUNCH_TITLE_RETURN_KEY), 'mark title return before reload-style exit');
  check(m.consumeLaunchTitleReturn(storage) === true, 'marker consumed at boot');
  check(m.consumeLaunchTitleReturn(storage) === false, 'consumed exactly once: next reload replays');
}
check(m.launchSequenceModel({ launchShowcase: false }).stages.join() === 'studioz', 'showcase opt-out honoured');
check(m.launchSequenceModel({ launchIntro: false }).stages.join() === 'showcase', 'ident opt-out honoured');
check(m.launchSequenceModel({ launchIntro: false, launchShowcase: false }).reason === 'opted-out', 'both off = straight to title gate');
for (const [prefs, reason] of [[{ reducedMotion: true }, 'reduced-motion'], [{ saveData: true }, 'data-saver'],
  [{ effectiveType: 'slow-2g' }, 'data-saver'], [{ lowPower: true }, 'low-power']]) {
  const model = m.launchSequenceModel(prefs);
  check(model.mode === 'static' && model.reason === reason, `${reason} static + Continue`);
}
for (const stage of m.LAUNCH_STAGES) {
  for (const [uri, sha] of [[stage.uri, stage.sha256], [stage.poster, stage.posterSha256]]) {
    const bytes = readFileSync(join(root, 'public', uri));
    check(createHash('sha256').update(bytes).digest('hex') === sha, `${uri} hash-pinned`);
  }
}
check(m.sanitizeSettings({}).launchIntro === true && m.sanitizeSettings({ launchIntro: false }).launchIntro === false,
  'settings toggles default on, opt-out persists');
const app = src('src/App.tsx');
check(app.includes('<LaunchSequence') && app.includes('launchDone && !loadingVisible'), 'title gated on sequence + ready');
check(app.includes('identDoneRef.current!.promise'), 'engine construction deferred until ident ends');
check(app.includes("import('./game/FiveSleevesEngine')"), 'engine chunk preloads behind ident');
check(!app.includes('startupDone'), 'old single-ident gate removed');
check(app.includes('consumeBootTitleReturn()') && app.includes('consumeLaunchTitleReturn'),
  'boot consumes title-return marker once (StrictMode-cached)');
check(!app.includes('getItem(LAUNCH_SESSION_KEY)'), 'completion flag never read: same-session reload replays');
{
  const exit = app.slice(app.indexOf('const exitToTitle'), app.indexOf('const exitToMenu'));
  check(exit.includes('setTitleOpen(true)') && !exit.includes('reload') && !exit.includes('markLaunchTitleReturn'),
    'exit-to-title is in-app: no replay, no marker (next reload still plays)');
}
const overlay = src('src/components/StartupOverlay.tsx');
for (const needle of ['Skip all', 'Tap for sound', 'Continue', 'canplay', 'getGamepads', 'autoplay-rejected']) {
  check(overlay.includes(needle), `overlay: ${needle}`);
}
check(src('index.html').includes('id="launch-cover"'), 'black cover before React mounts (no menu flash)');
check(src('src/components/PresentationPanel.tsx').includes('Replay intro'), 'settings Replay intro + toggles');
// Darkness Awaits under the 30s preview (2026-12-16).
{
  const pa = m.LAUNCH_PREVIEW_AUDIO;
  check(pa.title === 'Darkness Awaits' && pa.assetId === 'PA-0395', 'preview track is Darkness Awaits PA-0395');
  check(pa.syncStage === 'showcase' && pa.previewOnly === true && pa.loop === false,
    'preview-only, synced to showcase, never looped');
  check(pa.uri === 'audio/darkness-awaits.mp3'
    && createHash('sha256').update(readFileSync(join(root, 'public', pa.uri))).digest('hex') === pa.sha256,
    'existing Darkness rendition hash-pinned');
  check(pa.sha256 === m.BGM_CUES.find((c) => c.title === 'Darkness Awaits').sha256,
    'same rendition as story BGM cue (no duplicate file)');
  check(pa.titleTrackTitle === 'Sakura Haze' && pa.titleTrackAssetId === 'PA-0397',
    'title handoff track is Sakura Haze PA-0397');
  check(m.launchPreviewAudioGain(0) === 0 && m.launchPreviewAudioGain(0.4) === 0.5
    && m.launchPreviewAudioGain(5) === 1 && m.launchPreviewAudioGain(29.25) === 0.5
    && m.launchPreviewAudioGain(30) === 0, 'fade in 800ms / out last 1500ms envelope');
  const base = { mode: 'video', soundOn: true, muted: false, launchPreviewMusic: true, musicVolume: 0.8 };
  check(m.launchPreviewAudioAudible(base) === true, 'audible when sound on + settings allow');
  check(m.launchPreviewAudioAudible({ ...base, mode: 'static' }) === false, 'reduced static: no forced audio');
  check(m.launchPreviewAudioAudible({ ...base, soundOn: false }) === false, 'muted autoplay until tap-for-sound');
  check(m.launchPreviewAudioAudible({ ...base, muted: true }) === false, 'settings mute gates preview');
  check(m.launchPreviewAudioAudible({ ...base, launchPreviewMusic: false }) === false, 'preview-music toggle gates');
  check(m.launchPreviewAudioAudible({ ...base, musicVolume: 0 }) === false, 'music volume 0 gates');
  check(m.sanitizeSettings({}).launchPreviewMusic === true
    && m.sanitizeSettings({ launchPreviewMusic: false }).launchPreviewMusic === false,
    'launchPreviewMusic setting defaults on, opt-out persists');
  for (const needle of ['LAUNCH_PREVIEW_AUDIO', 'syncPreviewAudio', 'driftToleranceSeconds',
    'stopPreviewAudio(LAUNCH_PREVIEW_AUDIO.skipFadeMs)', "model.reason === 'replay'",
    'Muted in settings', 'Darkness Awaits — sound on', 'previewAudioRef']) {
    check(overlay.includes(needle), `overlay preview-audio: ${needle}`);
  }
  check(!overlay.includes('setSoundOn(false); setStatus'), 'tap-for-sound state carries ident -> preview');
  check(app.includes('launchPreviewMusic={settings.launchPreviewMusic}')
    && app.includes('musicVolume={settings.musicVolume}')
    && app.includes('muted={settings.muted}'), 'App passes volume/mute/preview settings');
  check(app.includes('titleBgmStartedRef') && app.includes("bgmCueForMode('menu')")
    && app.includes('info.soundEnabled'), 'Sakura title BGM exactly once after preview stops');
  check(app.includes("soundFX.setMusicTrack('off')"), 'replay stops title BGM first (no double)');
  check(src('src/components/PresentationPanel.tsx').includes('sleeves-launch-preview-music'),
    'settings Darkness-under-showcase toggle');
}
console.log(`\n${n}/${n} launch-sequence checks passed (test-checked, not playtested)`);

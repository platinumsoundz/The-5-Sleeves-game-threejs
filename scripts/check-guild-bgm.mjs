#!/usr/bin/env node
// guild.game v1 BGM bridge checks (local): exact-origin opt-in, ready
// capabilities, bgm-pause/duck/resume + exit commands with acks, and the
// SoundFXManager Guild factor (non-persisted, mute/volume untouched, synth
// advancement stops on pause, real track silenced at gain 0 and preserved,
// track/cue changes while paused deferred until duck/resume).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-guild-bgm-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * as bridge from '${root}/src/game/guildBridge.ts';`,
  `export * as audio from '${root}/src/game/audio.ts';`,
  `export * as presentation from '${root}/src/game/presentation.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });

// --- Fakes (installed before importing the bundle) -------------------------
const timers = new Map();
let nextTimer = 1;
class FakeParam {
  constructor() { this.value = 0; this.calls = []; }
  setValueAtTime(v, t) { this.calls.push(['setValueAtTime', v, t]); this.value = v; }
  linearRampToValueAtTime(v, t) { this.calls.push(['linearRampToValueAtTime', v, t]); }
  exponentialRampToValueAtTime(v, t) { this.calls.push(['exponentialRampToValueAtTime', v, t]); }
  setTargetAtTime(v, t, tc) { this.calls.push(['setTargetAtTime', v, t, tc]); this.value = v; }
  lastTarget() { return [...this.calls].reverse().find((c) => c[0] === 'setTargetAtTime')?.[1]; }
  lastRamp() { return [...this.calls].reverse().find((c) => c[0] === 'linearRampToValueAtTime')?.[1]; }
}
class FakeNode {
  constructor() { this.gain = new FakeParam(); this.frequency = new FakeParam(); this.stopCalls = 0; }
  connect() {}
  disconnect() {}
  start() { this.started = true; }
  stop() { this.stopCalls += 1; }
}
class FakeAudioContext {
  constructor() {
    this.state = 'running'; this.currentTime = 10; this.destination = {};
    this.oscillators = []; this.gains = []; this.sources = [];
  }
  createOscillator() { const n = new FakeNode(); this.oscillators.push(n); return n; }
  createGain() { const n = new FakeNode(); this.gains.push(n); return n; }
  createBufferSource() { const n = new FakeNode(); this.sources.push(n); return n; }
  resume() { return Promise.resolve(); }
}
globalThis.window = {
  AudioContext: FakeAudioContext,
  setInterval(cb) { const id = nextTimer++; timers.set(id, cb); return id; },
  clearInterval(id) { timers.delete(id); },
  setTimeout,
};
globalThis.fetch = async () => { throw new Error('no network in checks'); };

const m = await import(pathToFileURL(outfile).href);
const { bridge, audio, presentation } = m;
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const approx = (a, b) => Math.abs(a - b) < 1e-9;
const flush = async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setImmediate(r)); };
const tick = () => { for (const cb of [...timers.values()]) cb(); };
const src = (p) => readFileSync(join(root, p), 'utf8');
// KungFu: fighting/arena/boss-rush/raid are the real hash-pinned
// rendition with the arena synth pattern as load-failure fallback.
for (const context of ['fighting', 'arena', 'boss-rush', 'raid']) {
  const cue = presentation.BGM_CUES.find((c) => c.context === context);
  check(cue && cue.title === 'KungFu' && cue.runtimeEligible === true
    && cue.uri === 'audio/kungfu.mp3' && cue.sha256 === '6634d45c914aa1066799f1a5f374d8ec1dcdf25cfb9959f8ec357435774bc0d9'
    && cue.fallbackTrack === 'arena' && cue.loop === true,
    `KungFu ${context} cue real + hash-pinned, synth fallback arena`);
}
// BGM policy 2026-12-16: Darkness dark/Kael/preview only, never generic AUTO.
check(presentation.BGM_POLICY.menu.title === 'Sakura Haze'
  && presentation.BGM_POLICY.combat.title === 'KungFu'
  && presentation.BGM_POLICY.dark.title === 'Darkness Awaits'
  && presentation.BGM_POLICY.confirm.title === 'Synth confirm sting', 'BGM_POLICY descriptor titles');
check(presentation.bgmCueForMode('menu').title === 'Sakura Haze', 'AUTO menu = Sakura Haze');
check(presentation.bgmCueForMode('story').title !== 'Darkness Awaits'
  && presentation.bgmCueForMode('story').uri === null, 'AUTO generic story = synth, never Darkness');
for (const mode of ['fighting', 'arena', 'boss-rush', 'raid'])
  check(presentation.bgmCueForMode(mode).title === 'KungFu', `AUTO ${mode} = KungFu`);
for (const dark of [{ kael: true }, { region: 'region-dark' }, { evil: true },
  { darkMorality: true }, { horror: true }, { disasterNight: true }, { preview: true }])
  check(presentation.bgmCueForMode('story', dark).title === 'Darkness Awaits',
    `dark context ${JSON.stringify(dark)} = Darkness Awaits`);
check(presentation.bgmCueForMode('menu', { region: 'dark' }).title === 'Sakura Haze', 'menus keep Sakura');
check(presentation.isDarkBgmContext({}) === false, 'empty context is not dark');
check(readFileSync(join(root, 'public/audio/kungfu.mp3')).length === 2881872,
  'KungFu rendition on disk is 2,881,872 B');


function freshManager() {
  timers.clear();
  const mgr = new audio.SoundFXManager();
  mgr.ctx = new FakeAudioContext();
  return mgr;
}
function synthPeaks(mgr, fn) {
  const before = mgr.ctx.gains.length;
  fn();
  return mgr.ctx.gains.slice(before).map((g) => g.gain.lastRamp()).filter((v) => v !== undefined);
}

// --- Bridge: opt-in gating --------------------------------------------------
function fakeHost({ search = '?guildGameId=the-5-sleeves-threejs', referrer = 'https://guild-world.vercel.app/play' } = {}) {
  const sent = [];
  const parent = { postMessage: (msg, origin) => sent.push({ msg, origin }) };
  const listeners = new Map();
  const windowRef = {
    parent,
    location: { search },
    addEventListener: (t, fn) => listeners.set(t, fn),
    removeEventListener: (t) => listeners.delete(t),
  };
  const calls = [];
  const fakeAudio = {
    state: { mode: 'playing', factor: 1, duckLevel: null, paused: false, ducked: false },
    setGuildBgmState(next) {
      calls.push(next);
      const mode = next.mode;
      const factor = mode === 'paused' ? 0 : mode === 'ducked' ? next.duckLevel : 1;
      this.state = { mode, factor, duckLevel: mode === 'ducked' ? factor : null, paused: mode === 'paused', ducked: mode === 'ducked' };
      return this.state;
    },
    getGuildBgmState() { return this.state; },
  };
  const deliver = (data, { origin = 'https://guild-world.vercel.app', source = parent } = {}) =>
    listeners.get('message')?.({ origin, source, data });
  const cmd = (command, extra = {}) => ({
    channel: 'guild.game', version: 1, gameId: 'the-5-sleeves-threejs',
    type: 'command', command, ...extra,
  });
  return { sent, parent, windowRef, documentRef: { referrer }, fakeAudio, calls, deliver, cmd, listeners };
}

{
  const h = fakeHost({ search: '' });
  check(bridge.createGuildBridge({ audio: h.fakeAudio, windowRef: h.windowRef, documentRef: h.documentRef }) === null
    && h.sent.length === 0, 'no ?guildGameId= -> bridge does not install');
}
{
  const h = fakeHost({ search: '?guildGameId=fighting' });
  check(bridge.createGuildBridge({ audio: h.fakeAudio, windowRef: h.windowRef, documentRef: h.documentRef }) === null,
    'wrong guildGameId -> bridge does not install');
}
for (const referrer of [
  'https://evil.example/play',
  'https://the-guild-psi.vercel.app/play',
  'https://guild-world.vercel.app.evil.example/play',
  'http://guild-world.vercel.app/play',
  '',
]) {
  const h = fakeHost({ referrer });
  check(bridge.createGuildBridge({ audio: h.fakeAudio, windowRef: h.windowRef, documentRef: h.documentRef }) === null
    && h.sent.length === 0, `referrer ${referrer || '(empty)'} -> not trusted (exact origin only)`);
}
{
  const h = fakeHost();
  h.windowRef.parent = h.windowRef; // standalone, not framed
  check(bridge.createGuildBridge({ audio: h.fakeAudio, windowRef: h.windowRef, documentRef: h.documentRef }) === null,
    'standalone (parent === window) -> bridge does not install');
}

// --- Bridge: ready, commands, acks, exit ------------------------------------
{
  const h = fakeHost();
  const handle = bridge.createGuildBridge({ audio: h.fakeAudio, windowRef: h.windowRef, documentRef: h.documentRef });
  check(handle !== null && handle.parentOrigin === 'https://guild-world.vercel.app', 'exact Guild referrer installs bridge');
  check(h.sent.length === 2 && h.sent.every((entry) => entry.origin === 'https://guild-world.vercel.app'), 'ready + controllers.ready posted to exact parent origin');
  check(h.sent[1].msg.protocol === 'guild.controllers'
    && h.sent[1].msg.type === 'controllers.ready'
    && h.sent[1].msg.maxPlayers === 4
    && h.sent[1].msg.hostLayoutId === 'sleeves-three-dual-stick',
  'controllers.ready envelope + host layout id');
  const ready = h.sent[0].msg;
  check(ready.channel === 'guild.game' && ready.version === 1
    && ready.gameId === 'the-5-sleeves-threejs' && ready.type === 'ready', 'ready envelope is guild.game v1');
  check(ready.capabilities.bgm === true && ready.capabilities.exit === true
    && ready.capabilities.pause === true && ready.capabilities.quickSettings === true
    && ready.capabilities.screenState === true, 'ready capabilities {bgm,exit,pause,quickSettings,screenState}');

  // Forged / malformed messages are ignored.
  h.deliver(h.cmd('bgm-pause'), { origin: 'https://evil.example' });
  h.deliver(h.cmd('bgm-pause'), { source: {} });
  h.deliver({ ...h.cmd('bgm-pause'), channel: 'other' });
  h.deliver({ ...h.cmd('bgm-pause'), version: 2 });
  h.deliver({ ...h.cmd('bgm-pause'), gameId: 'fighting' });
  h.deliver(null);
  check(h.calls.length === 0 && h.sent.length === 2, 'wrong origin/source/channel/version/gameId ignored');

  h.deliver(h.cmd('bgm-duck', { requestId: 'req-1' }));
  let ack = h.sent.at(-1);
  check(ack.origin === 'https://guild-world.vercel.app' && ack.msg.type === 'ack'
    && ack.msg.command === 'bgm-duck' && ack.msg.requestId === 'req-1'
    && ack.msg.bgmState.mode === 'ducked' && ack.msg.bgmState.factor === 0.25,
  'bgm-duck defaults duckLevel 0.25 and acks {command,bgmState,requestId}');
  h.deliver(h.cmd('bgm-duck', { duckLevel: 2, requestId: 7 }));
  check(h.sent.at(-1).msg.bgmState.factor === 1 && h.sent.at(-1).msg.requestId === 7, 'duckLevel clamped to 1');
  h.deliver(h.cmd('bgm-duck', { duckLevel: -0.5 }));
  check(h.sent.at(-1).msg.bgmState.factor === 0 && h.sent.at(-1).msg.requestId === null, 'duckLevel clamped to 0, missing requestId acks null');
  h.deliver(h.cmd('bgm-duck', { duckLevel: 'loud' }));
  check(h.sent.at(-1).msg.bgmState.factor === 0.25, 'invalid duckLevel falls back to 0.25');
  h.deliver(h.cmd('bgm-pause', { requestId: 'p1' }));
  ack = h.sent.at(-1).msg;
  check(ack.command === 'bgm-pause' && ack.bgmState.mode === 'paused' && ack.bgmState.factor === 0
    && ack.bgmState.paused === true && ack.requestId === 'p1', 'bgm-pause acks paused state');
  h.deliver(h.cmd('bgm-resume'));
  ack = h.sent.at(-1).msg;
  check(ack.command === 'bgm-resume' && ack.bgmState.mode === 'playing' && ack.bgmState.factor === 1,
    'bgm-resume acks playing state');

  check(handle.requestExit() === true && h.sent.at(-1).msg.type === 'exit'
    && h.sent.at(-1).origin === 'https://guild-world.vercel.app', 'requestExit posts exit to exact origin');
  const before = h.sent.length;
  h.deliver(h.cmd('exit', { requestId: 'x1' }));
  check(h.sent.length === before + 2 && h.sent.at(-2).msg.type === 'ack'
    && h.sent.at(-2).msg.command === 'exit' && h.sent.at(-1).msg.type === 'exit',
  'host exit command acks then requests exit');

  handle.destroy();
  h.deliver(h.cmd('bgm-pause'));
  check(handle.requestExit() === false && h.calls.at(-1).mode === 'playing', 'destroy removes listener and blocks exit');
}
check(bridge.normalizeGuildDuckLevel(undefined) === 0.25
  && bridge.normalizeGuildDuckLevel(Number.NaN) === 0.25
  && bridge.normalizeGuildDuckLevel(0.4) === 0.4, 'normalizeGuildDuckLevel default/clamp');

// --- Audio: synth factor, pause advancement, volume/mute untouched ----------
{
  const mgr = freshManager();
  mgr.setMusicVolume(0.8);
  mgr.setMusicTrack('arena'); // KungFu real rendition; fetch throws in checks, so synth load-failure fallback
  check(timers.size === 1, 'synth loop running');
  let peaks = synthPeaks(mgr, tick);
  check(approx(peaks[0], 0.045 * 0.8) && approx(peaks[1], 0.024 * 0.8), 'synth gains at player volume');
  const snap = mgr.setGuildBgmState({ mode: 'ducked' });
  check(snap.mode === 'ducked' && snap.factor === 0.25 && snap.duckLevel === 0.25, 'duck defaults to 0.25');
  tick(); // step 1: lead only
  peaks = synthPeaks(mgr, tick);
  check(approx(peaks[0], 0.045 * 0.8 * 0.25), 'synth bass gain scaled by duck factor');
  mgr.setMusicVolume(0.4); // player change while ducked
  tick();
  peaks = synthPeaks(mgr, tick);
  check(approx(peaks[0], 0.045 * 0.4 * 0.25), 'volume change while ducked stays ducked');
  const stepBefore = mgr.musicStep;
  mgr.setGuildBgmState('paused');
  check(timers.size === 0 && mgr.getGuildBgmState().factor === 0, 'pause stops synth loop timer');
  tick();
  check(mgr.musicStep === stepBefore, 'pause stops synth advancement (step preserved)');
  mgr.setMusicVolume(0.6);
  mgr.setMuted(false); // settings-effect repeat must not unpause
  check(timers.size === 0 && mgr.isMuted() === false, 'volume/mute writes while paused stay silent, mute untouched');
  mgr.setGuildBgmState({ mode: 'playing' });
  check(timers.size === 1 && mgr.musicStep === stepBefore, 'resume restarts synth from preserved step');
  peaks = synthPeaks(mgr, tick); // preserved odd step: lead only
  check(peaks.length === 1 && approx(peaks[0], 0.024 * 0.6),
    'resume restores player musicVolume (0.6, not ducked/paused value)');
  peaks = synthPeaks(mgr, tick);
  check(approx(peaks[0], 0.045 * 0.6), 'resumed bass also at full player volume');
  await flush();
}

// --- Audio: track/cue change while paused is recorded, silent until resume --
{
  const mgr = freshManager();
  mgr.setMusicTrack('arena');
  mgr.setGuildBgmState('paused');
  mgr.setMusicTrack('cipher');
  check(mgr.getMusicTrack() === 'cipher' && timers.size === 0, 'setMusicTrack while paused records, stays silent');
  mgr.setGuildBgmState({ mode: 'playing' });
  check(timers.size === 1, 'resume starts the recorded track');
  await flush();

  const mgr2 = freshManager();
  mgr2.setMusicTrack('arena');
  mgr2.setGuildBgmState('paused');
  const arenaCue = presentation.BGM_CUES.find((c) => c.context === 'arena');
  mgr2.setBgmCue(arenaCue);
  check(timers.size === 0, 'setBgmCue while paused records, stays silent');
  mgr2.setGuildBgmState({ mode: 'ducked', duckLevel: 0.5 });
  check(timers.size === 1, 'duck from pause starts recorded cue ducked');
  const peaks = synthPeaks(mgr2, tick);
  check(approx(peaks[0], 0.045 * 0.8 * 0.5), 'recorded cue plays at duck factor');
  await flush();
}

// --- Audio: real track gain scaled, paused at 0, preserved ------------------
{
  const mgr = freshManager();
  mgr.setMusicVolume(0.8);
  mgr.setMusicTrack('arena');
  mgr.stopMusicLoop(); // simulate looping real rendition having taken over
  const realGain = new FakeNode();
  const realSource = new FakeNode();
  mgr.realGain = realGain; mgr.realSource = realSource; mgr.realLoopActive = true;
  mgr.setMusicVolume(0.8);
  check(approx(realGain.gain.lastTarget(), 0.72), 'realGain at 0.9 * player volume');
  mgr.setGuildBgmState({ mode: 'ducked', duckLevel: 0.25 });
  check(approx(realGain.gain.lastTarget(), 0.18), 'realGain scaled by duck factor');
  mgr.setGuildBgmState('paused');
  check(realGain.gain.lastTarget() === 0 && realSource.stopCalls === 0, 'pause silences real track at gain 0, source preserved');
  mgr.setMusicVolume(0.5);
  check(realGain.gain.lastTarget() === 0, 'volume change while paused keeps real gain 0');
  mgr.setGuildBgmState({ mode: 'playing' });
  check(approx(realGain.gain.lastTarget(), 0.45) && timers.size === 0,
    'resume restores player volume on preserved real track, no synth doubling');
  await flush();
}

// --- Audio: deferred/pending real rendition starts only on resume -----------
{
  const menuCue = presentation.BGM_CUES.find((c) => c.context === 'menu');
  const mgr = freshManager();
  mgr.realBufferCache.set(menuCue.uri, {}); // verified buffer already cached
  mgr.setGuildBgmState('paused');
  mgr.setBgmCue(menuCue);
  await flush();
  check(timers.size === 0 && mgr.ctx.sources.length === 0, 'eligible cue while paused: nothing starts');
  mgr.setGuildBgmState({ mode: 'playing' });
  await flush();
  check(mgr.ctx.sources.length === 1 && mgr.ctx.sources[0].started
    && approx(mgr.ctx.gains.at(-1).gain.lastRamp(), 0.72) && timers.size === 0,
  'resume starts deferred real rendition at player volume, synth replaced');

  const mgr2 = freshManager();
  mgr2.realBufferCache.set(menuCue.uri, {});
  mgr2.setBgmCue(menuCue);
  mgr2.setGuildBgmState('paused'); // load completes under the pause
  await flush();
  check(mgr2.ctx.sources.length === 0 && timers.size === 0, 'real load completing while paused does not start');
  mgr2.setGuildBgmState({ mode: 'ducked', duckLevel: 0.25 });
  await flush();
  check(mgr2.ctx.sources.length === 1
    && approx(mgr2.ctx.gains.at(-1).gain.lastRamp(), 0.72 * 0.25),
  'duck starts pending real rendition at ducked gain');
}

// --- Audio: mute interplay ---------------------------------------------------
{
  const mgr = freshManager();
  mgr.setMusicTrack('arena');
  mgr.setMuted(true);
  mgr.setGuildBgmState('paused');
  mgr.setMuted(false);
  check(timers.size === 0, 'unmute under Guild pause stays silent');
  mgr.setGuildBgmState({ mode: 'playing' });
  check(timers.size === 1 && mgr.isMuted() === false, 'Guild resume after unmute starts BGM');
  mgr.setGuildBgmState('paused');
  mgr.setMuted(true);
  mgr.setGuildBgmState({ mode: 'playing' });
  check(timers.size === 0 && mgr.isMuted() === true, 'Guild resume while player-muted stays silent');
  mgr.setMuted(false);
  check(timers.size === 1, 'player unmute after Guild resume starts BGM');
  await flush();
}

// --- Static wiring ------------------------------------------------------------
const bridgeSrc = src('src/game/guildBridge.ts');
const audioSrc = src('src/game/audio.ts');
check(bridgeSrc.includes("GUILD_PARENT_ORIGIN = 'https://guild-world.vercel.app'")
  && bridgeSrc.includes('event.origin !== parentOrigin')
  && bridgeSrc.includes('event.source !== windowRef.parent')
  && bridgeSrc.includes("params.get('guildGameId') !== GUILD_GAME_ID")
  && bridgeSrc.includes('new URL(documentRef.referrer'),
'bridge: referrer-derived exact origin + origin/source/gameId validation');
check(!bridgeSrc.includes("postMessage(") || !bridgeSrc.includes("'*'"), 'bridge never posts to *');
check(!bridgeSrc.includes('localStorage') && !audioSrc.includes('localStorage'),
  'Guild BGM state is non-persisted (no localStorage)');
check(audioSrc.includes('setGuildBgmState') && audioSrc.includes('guildBgmFactor'),
  'audio exposes setGuildBgmState factor');
check(src('src/main.tsx').includes('installGuildBridge(soundFX)'),
  'main.tsx installs bridge on the soundFX singleton');
check(bridgeSrc.includes('export function isGuildBridgeActive')
  && src('src/components/ReturnToGuildButton.tsx').includes('isGuildBridgeActive()')
  && src('src/App.tsx').includes('requestGuildExit()')
  && src('src/components/PauseMenu.tsx').includes('ReturnToGuildButton')
  && src('src/components/TitleScreen.tsx').includes('ReturnToGuildButton')
  && src('src/App.tsx').includes('GUILD_PARENT_ORIGIN'),
  'Return to Guild always visible; exact-origin bridge embedded, canonical navigation standalone');
check(JSON.parse(src('package.json')).scripts['check:guild-bgm'] === 'node scripts/check-guild-bgm.mjs',
  'package.json check:guild-bgm script');


// --- Protocol dialect + host commands + quick-settings/screen.state --------
{
  const h = fakeHost();
  const commands = [];
  const handle = bridge.createGuildBridge({ audio: h.fakeAudio, windowRef: h.windowRef,
    documentRef: h.documentRef, onHostCommand: (c) => commands.push(c) });
  // Guild music playing suppresses; Guild pause/end/stop/mute reverts.
  h.deliver({ protocol: 'guild.game', version: 1, type: 'music.state', state: 'playing', action: 'pause-bgm' });
  h.deliver({ protocol: 'guild.game', version: 1, type: 'music.state', state: 'paused', action: 'resume-bgm' });
  h.deliver({ protocol: 'guild.game', version: 1, type: 'music.state', state: 'paused', action: 'pause-bgm' });
  check(h.calls.map((c) => c.mode).join(',') === 'paused,playing',
    'protocol music.state agreement; contradictory pair ignored');
  h.deliver({ protocol: 'guild.game', version: 1, type: 'host.command', command: 'pause' });
  h.deliver(h.cmd('exit-to-title'));
  check(commands.join(',') === 'pause,exit-to-title', 'host pause/exit-to-title both dialects');
  h.sent.length = 0;
  check(handle.requestQuickSettings() === true
    && h.sent.every((m) => m.msg.type === 'quick-settings'
      && m.origin === 'https://guild-world.vercel.app'),
  'quick-settings request both dialects exact origin');
  check(handle.reportScreenState('paused') === true
    && handle.reportScreenState('paused') === false, 'screen.state deduped');
  handle.destroy();
}
check(src('src/App.tsx').includes('requestGuildQuickSettings()')
  && src('src/App.tsx').includes('setGuildHostCommandHandler')
  && src('src/components/PauseMenu.tsx').includes('fullscreenActionLabel')
  && src('src/components/StartupOverlay.tsx').includes('guildBgmFactorRef'),
  'App home/guide overlay, host handler, pause fullscreen, preview factor wired');

console.log(`\n${n} guild BGM checks passed`);

// Platinum 2026-12-17: stray corner buttons (Voice, Privacy choices,
// photo/emote chips) merged into Settings / pause / Tools wheel; bottom
// corners reserved for touch joystick/action controls (GTA-style HUD).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('no stray corner Voice button; voice rows live in Settings', () => {
  const vb = read('public/voice-barks.js');
  assert.doesNotMatch(vb, /position:fixed;right:10px;bottom:10px/);
  assert.doesNotMatch(vb, /toggle\.innerHTML.*Voice/);
  assert.match(vb, /data-voice-barks-settings/);
  assert.match(vb, /data-vb-enabled/);
  assert.match(vb, /openSettings/);
  assert.match(read('src/components/PresentationPanel.tsx'), /data-voice-barks-settings/);
  assert.match(read('src/components/StoryHUD.tsx'), /data-voice-barks-settings/);
});

test('privacy + perf merged into Settings, no corner button/link', () => {
  const ads = read('public/platinum-ads.js');
  assert.doesNotMatch(ads, /position:fixed;left:max\(12px[^']*bottom:max\(12px/);
  const panel = read('src/components/PresentationPanel.tsx');
  assert.match(panel, /openPrivacyChoices/);
  assert.match(panel, /href="\/privacy\.html"/);
  assert.match(panel, /SleevesPerfHud/);
  assert.doesNotMatch(read('index.html'), /<nav aria-label="Legal">/);
  const perf = read('public/perf-hud.js');
  assert.match(perf, /CORNERS = \['top-left', 'top-right'\]/);
  assert.doesNotMatch(perf, /'bottom-(left|right)': 'bottom:/);
});

test('photo/emote/bests are inline, touch corners keep joystick+pad', () => {
  const css = read('src/index.css');
  assert.doesNotMatch(css, /\.sleeves-photo-btn \{[^}]*position: fixed/);
  assert.doesNotMatch(css, /\.sleeves-emote-toggle \{[^}]*position: fixed/);
  assert.doesNotMatch(css, /\.sleeves-bests \{[^}]*position: fixed/);
  // Genuine touch gameplay controls keep the bottom corners, and the
  // expanded (non-touch) HUD still reclaims them GTA-style.
  assert.match(css, /\.sleeves-touch-pad\{[^}]*bottom:/);
  assert.match(css, /data-hud-modality="touch"\] \.sleeves-hud-weapon-cluster\{[^}]*visibility:hidden/);
  // GuildSocial voice/video is a menu panel note, not a corner button.
  assert.match(read('src/components/GuildSocial.tsx'), /Voice\/video calls are off/);
});

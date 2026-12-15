#!/usr/bin/env node
// Universal UI checks (local): design tokens match index.css, menu/settings
// order arrays match the spec and the current Title/MainMenu/Pause source
// order, every button variant meets the 44px floor, and HUD zones never
// overlap or escape the safe area at phone/desktop sizes. Known drift
// (docs/UNIVERSAL-UI-SPEC.md §7) is reported, not failed.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-universal-ui-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${root}/src/game/universalUi.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
const ids = (arr) => arr.map((x) => x.id);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- Tokens -----------------------------------------------------------------
check(m.UI_COLORS.cyan === '#67e8f9' && m.UI_COLORS.gold === '#e8c66f', 'cyan/gold tokens are the Unity-reference palette');
check(m.UI_FONTS.display.includes('Noto Serif'), 'display font is Noto Serif with Georgia fallback');
check(m.MIN_TOUCH_TARGET_PX === 44 && m.UI_BUTTON_SIZES.minTargetPx === 44, 'minimum target is 44px (shared with touchLayout)');
check(m.UI_BUTTON_VARIANTS.every((v) => v.minHeightPx >= 44), 'every button variant meets the 44px floor');
check(m.UI_BUTTON_VARIANTS[0].id === 'primary' && m.UI_BUTTON_VARIANTS[0].minHeightPx === 52, 'primary buttons are 52px');
const css = src('src/index.css');
for (const [name, value] of Object.entries(m.UI_CSS_VARIABLES)) {
  check(css.includes(`${name}: ${value}`), `index.css :root carries ${name}: ${value}`);
}
// Non-interactive min-sizes (arena rung number, feedback text) are exempt.
const interactiveCss = css.split('\n').filter((l) => !/arena-rung-no|minigames-feedback/.test(l)).join('\n');
check(!/min-(height|width): ?(2[0-9]|3[0-9]|4[0-3])px/.test(interactiveCss), 'no sub-44px interactive min-size targets left in index.css');
check(css.includes('.sleeves-title-btn{') && css.includes('min-height:52px'), 'title/pause buttons are 52px in CSS');

// --- Menu / settings order ----------------------------------------------------
check(eq([...m.MENU_FLOW], ['startup', 'title', 'main-menu', 'play', 'settings', 'help']), 'flow is Title -> Main -> Play -> Settings -> Help');
check(eq(ids(m.TITLE_ACTIONS), ['choose-mode', 'resume', 'how-to-play', 'return-guild', 'settings']), 'title order: Play (Choose Mode/Resume), How to Play, Return to Guild, Settings');
check(eq(ids(m.MAIN_MENU_SECTIONS), ['play', 'gear', 'world', 'system']), 'main-menu sections start with Play Modes');
check(ids(m.PLAY_MODES)[0] === 'story' && ids(m.PLAY_MODES).at(-1) === 'customizer', 'play modes: Story first, Character Studio last');
check(ids(m.PAUSE_ACTIONS)[0] === 'resume' && ids(m.PAUSE_ACTIONS).at(-1) === 'exit-title'
  && ids(m.PAUSE_ACTIONS).includes('quick-settings') && ids(m.PAUSE_ACTIONS).includes('return-guild'), 'pause: Resume first, Quick Settings + Return to Guild, Exit to Title Screen last');
check(m.isOrderConformant(['resume', 'quick-settings', 'exit-menu'], m.PAUSE_ACTIONS), 'omissions keep order conformance');
check(!m.isOrderConformant(['quick-settings', 'resume'], m.PAUSE_ACTIONS), 'reordering breaks conformance');
check(eq(ids(m.SETTINGS_SECTIONS), ['gameplay', 'display-performance', 'audio', 'controls', 'touch', 'accessibility-language', 'reset']),
  'settings sections in universal order, FPS section second');
check(eq(ids(m.FPS_SETTINGS_ORDER), ['fpsCap', 'quality', 'renderScale', 'showFpsCounter', 'autoDetect']),
  'FPS rows: cap, quality, render scale, counter, auto-detect');
check(ids(m.CONTROLS_SETTINGS_ORDER)[0] === 'bindings', 'controls section starts with bindings');

// Source order guards (components not yet rendering from the arrays).
const inOrder = (text, needles) => {
  let last = -1;
  for (const needle of needles) { const i = text.indexOf(needle, last + 1); if (i === -1) return false; last = i; }
  return true;
};
check(inOrder(src('src/components/TitleScreen.tsx'), ['onChooseMode', 'onResume', 'onHowToPlay', 'ReturnToGuildButton', 'onSettings']),
  'TitleScreen.tsx renders Play, How to Play, Return to Guild, Settings in spec order');
check(inOrder(src('src/components/MainMenu.tsx'), ["'Play Modes'", "'Gear & Progress'", "'Guild & Features'", "'System & Saves'"]),
  'MainMenu.tsx sections in spec order');
check(inOrder(src('src/components/MainMenu.tsx'), ["onSelectMode('story')", "onSelectMode('fighting')", "onSelectMode('arena')", "onSelectMode('boss-rush')", "onSelectMode('raid')", "onSelectMode('customizer')"]),
  'MainMenu.tsx play modes in spec order');
check(inOrder(src('src/components/PauseMenu.tsx'), ['onResume', 'Quick Settings (FPS / Audio / Controls)', 'onHowToPlay', 'ReturnToGuildButton', "setConfirmQuit('menu')", "setConfirmQuit('title')"]),
  'PauseMenu.tsx: Resume, Quick Settings, Help, Return to Guild, Exit last');
check(src('src/components/PauseMenu.tsx').includes("atRisk ? setConfirmQuit('title') : onQuitToTitle()")
  && src('src/components/PauseMenu.tsx').includes("setConfirmQuit('guild')")
  && src('src/App.tsx').includes('unsavedExitRisk({'),
  'pause/QS exit confirm only at unsaved risk (exitGuard: live match or unbanked run); story saves first, exits directly');
check(src('src/components/ReturnToGuildButton.tsx').includes('Return to Guild (preview)')
  && src('src/components/ReturnToGuildButton.tsx').includes('isGuildBridgeActive()')
  && src('src/components/ReturnToGuildButton.tsx').includes('disabled={!active}'),
  'Return to Guild always visible; live only on exact-origin bridge, labelled preview otherwise');
check(src('src/App.tsx').includes('saveBeforeExit') && src('src/App.tsx').includes('requestGuildExit()')
  && src('src/App.tsx').includes("e.code === 'Home'") && src('src/App.tsx').includes("setPanelTab('settings')"),
  'App: save-before-exit wired; Home key opens Quick Settings');
check(src('src/game/menuNavigation.ts').includes("has(16)") && src('src/game/menuNavigation.ts').includes("'home'"),
  'controller Home/Guide button (16) maps to Quick Settings where exposed');
check(src('src/components/PresentationPanel.tsx').includes('Quick Settings — FPS, audio')
  && src('src/components/PresentationPanel.tsx').includes('Exit Game (save')
  && src('src/components/PresentationPanel.tsx').includes('ReturnToGuildButton'),
  'Quick Settings panel carries FPS/audio/controls + Exit Game + Return to Guild');

// --- HUD zones ----------------------------------------------------------------
const storyZones = ['health', 'boss-timer', 'pause', 'minimap', 'prompt', 'touch-stick', 'touch-pad'];
const fightingZones = ['health', 'boss-timer', 'opponent', 'prompt', 'touch-stick', 'touch-pad'];
for (const [w, h] of [[360, 640], [390, 844], [844, 390], [1280, 720], [1920, 1080]]) {
  for (const leftHanded of [false, true]) {
    const rects = storyZones.map((id) => m.hudZoneRect(id, { width: w, height: h }, {}, { touchVisible: true, leftHanded }));
    const issues = m.validateHudZones(rects, { width: w, height: h });
    check(issues.length === 0, `story HUD zones fit ${w}x${h}${leftHanded ? ' left-handed' : ''}${issues.length ? `: ${issues.map((i) => i.message).join('; ')}` : ''}`);
  }
  const rects = fightingZones.map((id) => m.hudZoneRect(id, { width: w, height: h }, {}, { touchVisible: true, mode: 'fighting' }));
  check(m.validateHudZones(rects, { width: w, height: h }).length === 0, `fighting HUD zones fit ${w}x${h}`);
}
const phone = { width: 360, height: 640 };
const health = m.hudZoneRect('health', phone);
const minimap = m.hudZoneRect('minimap', phone);
const stick = m.hudZoneRect('touch-stick', phone, {}, { touchVisible: true });
const pad = m.hudZoneRect('touch-pad', phone, {}, { touchVisible: true });
const prompt = m.hudZoneRect('prompt', phone, {}, { touchVisible: true });
check(health.x < phone.width / 2 && health.y < 40, 'health is top-left');
check(minimap.x + minimap.width > phone.width / 2 && minimap.y < 40, 'minimap is top-right');
check(stick.x < phone.width / 2 && stick.y > phone.height / 2, 'touch stick is bottom-left');
check(pad.x + pad.width >= phone.width - 12 && pad.y > phone.height / 2, 'touch pad is bottom-right');
check(Math.abs(prompt.x + prompt.width / 2 - phone.width / 2) <= 1 && prompt.y + prompt.height <= pad.y,
  'prompt is bottom-centre, raised clear of the touch pad');
const notched = m.hudZoneRect('pause', phone, { top: 24, right: 10 });
check(notched.y >= 24 && notched.x + notched.width <= phone.width - 10, 'pause chip respects safe-area insets');
check(m.validateHudZones([health, { ...health, id: 'minimap' }], phone).some((i) => i.kind === 'zone-overlap'),
  'validator catches overlapping zones');
check(m.validateButtonSize('ok', 44, 52, 'primary').length === 0, '44x52 primary button passes');
check(m.validateButtonSize('small', 36, 36).length === 2, '36px target fails both dimensions');
check(m.validateButtonSize('short', 100, 44, 'primary').length === 1, '44px-tall primary fails the 52px variant floor');

// --- Known drift (reported, not failed; spec §7) -------------------------------
const drift = [];
const panel = src('src/components/PresentationPanel.tsx');
if (!/fpsCap|Frame Rate|Display & Performance/.test(panel)) drift.push('PresentationPanel.tsx: no Display & Performance (FPS) / Controls section yet');
for (const f of ['src/components/StoryHUD.tsx', 'src/components/FightingHUD.tsx', 'src/components/Minimap.tsx']) {
  if (src(f).includes('bg-zinc-950')) drift.push(`${f}: zinc HUD panels instead of universal glass tokens`);
}
if (/\.sleeves-pause-btn\{[^}]*top:56%/.test(css)) drift.push('index.css: pause chip right-middle, spec is top-right');
console.log(`drift (${drift.length}, coordinator):`);
for (const d of drift) console.log(`  - ${d}`);
console.log(`check-universal-ui: ${n} checks passed`);

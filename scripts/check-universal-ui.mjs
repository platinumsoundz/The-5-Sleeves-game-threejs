#!/usr/bin/env node
// Universal UI checks (local): design tokens match index.css, menu/settings
// order arrays match the spec and the current Title/MainMenu/Pause source
// order, every button variant meets the 44px floor, and HUD zones never
// overlap or escape the safe area at phone/desktop sizes. Known drift
// (docs/UNIVERSAL-UI-SPEC.md §7) is reported, not failed.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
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
// Font loading (round 11): the faces index.css names must actually load.
check(m.UI_FONTS.body.startsWith('"Plus Jakarta Sans"'), 'body font token matches index.css Plus Jakarta Sans');
const indexHtml = src('index.html');
check((indexHtml.match(/fonts\.googleapis\.com\/css2/g) || []).length === 1, 'one combined Google Fonts stylesheet request');
check((indexHtml.match(/rel="preconnect" href="https:\/\/fonts\.googleapis\.com"/g) || []).length === 1, 'no duplicate fonts preconnect');
check(indexHtml.includes('Barlow+Condensed:wght@600;700;800') && indexHtml.includes('Plus+Jakarta+Sans:wght@400;500;600;700;800'), 'Barlow Condensed + Plus Jakarta Sans weights requested');
check(indexHtml.includes('Noto+Serif:ital,wght@0,600;0,800;0,900;1,600;1,700'), 'Noto Serif italics + 900 requested (index.css/shareCard use them; no synthetic oblique)');
const sw = src('public/sw.js');
check(sw.includes("url.hostname === 'fonts.googleapis.com'") && sw.includes("url.hostname === 'fonts.gstatic.com'"), 'service worker runtime-caches fonts for offline PWA typography');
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
check(src('src/App.tsx').includes('GUILD_PARENT_ORIGIN')
  && src('src/components/ReturnToGuildButton.tsx').includes('isGuildBridgeActive()')
  && !src('src/components/ReturnToGuildButton.tsx').includes('disabled={!active}'),
  'Return to Guild always visible; exact-origin bridge embedded, canonical navigation standalone');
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
check(minimap.x < phone.width / 2 && minimap.y > phone.height / 2 && minimap.width > 112,
  'expanded minimap is enlarged bottom-left (keyboard/controller)');
const touchMap = m.hudZoneRect('minimap', phone, {}, { touchVisible: true });
check(touchMap.x + touchMap.width > phone.width / 2 && touchMap.y < 40 && touchMap.width === 112,
  'touch minimap is compact top-right, bottom corners reserved');
const weapon = m.hudZoneRect('weapon-cluster', phone);
check(weapon.x + weapon.width >= phone.width - 12 && weapon.y > phone.height / 2,
  'expanded weapon/ability/money cluster is bottom-right');
for (const [w, h] of [[360, 640], [390, 844], [844, 390], [1280, 720], [1920, 1080]]) {
  const expanded = ['health', 'pause', 'minimap', 'objective', 'weapon-cluster', 'prompt']
    .map((id) => m.hudZoneRect(id, { width: w, height: h }));
  const ei = m.validateHudZones(expanded, { width: w, height: h });
  check(ei.length === 0, `expanded HUD zones fit ${w}x${h}${ei.length ? `: ${ei.map((i) => i.message).join('; ')}` : ''}`);
  const touchZones = ['health', 'pause', 'minimap', 'objective', 'weapon-cluster', 'touch-stick', 'touch-pad', 'prompt']
    .map((id) => m.hudZoneRect(id, { width: w, height: h }, {}, { touchVisible: true }));
  const ti = m.validateHudZones(touchZones, { width: w, height: h });
  check(ti.length === 0, `touch HUD zones fit ${w}x${h}${ti.length ? `: ${ti.map((i) => i.message).join('; ')}` : ''}`);
}
check(m.ADAPTIVE_HUD.transitionMs === 350 && m.hudModalityFor(true) === 'touch'
  && m.hudModalityFor(false) === 'expanded', 'adaptive HUD spec constants');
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
// Palette roles are a hard gate, not drift: the old single-class probe
// reported 0 drift while ~240 neutral-grey classes remained in the HUDs,
// and ~530 more across every other panel/menu/modal. The gate now scans
// the whole src/ tree so no surface can quietly drift back.
const hudFiles = readdirSync(join(root, 'src'), { recursive: true })
  .map((f) => `src/${String(f).replaceAll('\\', '/')}`)
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .sort();
check(hudFiles.length > 40, `palette gate scans the whole src tree (${hudFiles.length} files)`);

// --- One-screen menus (platinum playtest 2026-12-16 11:08) ------------------
// Tabs/wrap instead of long scrolling; no action hidden behind a black
// bottom bar / Quick Settings / safe-area. h-screen (100vh) clipped the
// bottom row behind mobile browser chrome, so the root is h-dvh and no
// bare vh remains in UI source (dvh/svh/lvh only).
check(src('src/App.tsx').includes('relative h-dvh w-full overflow-hidden'),
  'app root is h-dvh w-full, not h-screen w-screen (100vh clip)');
for (const f of hudFiles) {
  const codeOnly = src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  check(!/(?<!d)(?<!s)(?<!l)\dvh\b/.test(codeOnly) && !/\bh-screen\b|\bw-screen\b/.test(codeOnly),
    `${f}: no bare vh / h-screen, dynamic viewport units only`);
}
check(css.includes('.sleeves-qs-exit{position:sticky;bottom:0;')
  && src('src/components/PresentationPanel.tsx').includes('sleeves-qs-exit flex flex-col'),
  'Quick Settings exit actions pinned at panel bottom (bottom:0, never negative)');
check(!/position:\s*sticky;[^}]*bottom:\s*calc\(-/.test(css),
  'no sticky bar pinned below the panel edge (negative bottom offset)');
check(src('src/components/PauseMenu.tsx').includes('grid grid-cols-2 gap-2')
  && src('src/components/TitleScreen.tsx').includes('grid grid-cols-2 gap-2'),
  'pause/title actions wrap into two columns on phone/short screens');
check((src('src/components/MainMenu.tsx').match(/grid grid-cols-2/g) || []).length >= 2
  && src('src/components/MainMenu.tsx').includes('sleeves-no-scroll-shell'),
  'main-menu tab grids are two columns on phone, not one long column');
check(src('src/components/MainMenu.tsx').includes('role="tablist" aria-label="Menu sections"')
  && src('src/components/PauseMenu.tsx').includes('role="tablist" aria-label="Pause sections"')
  && src('src/components/PresentationPanel.tsx').includes('role="tablist"'),
  'main menu, pause and Quick Settings are tabbed');
check(css.includes('padding-bottom:calc(10px + env(safe-area-inset-bottom))')
  && css.includes('max-height:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 24px)'),
  'pinned bars and panels reserve safe-area inset');

// Round 6 widened the gate from zinc to every Tailwind neutral family
// (white/black/slate/gray/grey/neutral/stone): intentional pure white/
// black now lives only in named roles (on-solid/marker*/letterbox).
const NEUTRAL_UTILITY = /\b(?:text|bg|border|ring|fill|stroke|from|to|via|divide|placeholder|outline|decoration|shadow|accent|caret)-(?:white|black|slate|gray|grey|neutral|stone|zinc)\b/;
for (const f of hudFiles) {
  check(!/zinc/.test(src(f)) && !NEUTRAL_UTILITY.test(src(f)), `${f}: no neutral utilities, universal palette roles only`);
}
// Round 7: raw-hex neutrals in UI components (the utility gate cannot see
// inline styles). World/character matter in src/game and user-selectable
// outfit swatches are content colours, not UI surfaces, and stay exempt;
// index.css keeps only the documented role/HC/skip/startup/matte exceptions.
const RAW_NEUTRAL = /#(?:fff|ffffff|000|000000|27272a|52525b|a1a1aa|292524|334155|cbd5e1)\b|rgba\(255, ?255, ?255|rgba\(0, ?0, ?0/;
const componentFiles = hudFiles.filter((f) => f.startsWith('src/components/') && f.endsWith('.tsx'));
check(componentFiles.length > 20, `raw-hex gate scans UI components (${componentFiles.length} files)`);
for (const f of componentFiles) {
  const body = src(f).split('\n').filter((l) => !l.includes('OUTFIT_SWATCHES')).join('\n');
  check(!RAW_NEUTRAL.test(body), `${f}: no raw-hex neutral UI colours, palette roles/vars only`);
}
check(src('src/components/CharacterStudio.tsx').includes('user-selectable content colours'),
  'outfit swatch exception is documented in place');
const cssRaw = css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !l.includes('sleeves-high-contrast')
  && !/hud-hover-text|hud-on-solid|hud-marker|hud-stroke-marker|hud-fill-marker|hud-letterbox|hud-solid|photo-frame-letterbox|photo-caption-view|skip-link|sleeves-startup\{|launch-poster|minigames-marker|touch-btn-down/.test(l)).join('\n');
check(!/#fff\b|#000\b|#cbd5e1\b/.test(cssRaw), 'index.css: raw white/black only in documented role/HC/skip/startup/matte exceptions');
const hudRoles = ['sleeves-hud-text', 'sleeves-hud-soft', 'sleeves-hud-muted', 'sleeves-hud-faint',
  'sleeves-hud-on-accent', 'sleeves-hud-track', 'sleeves-hud-inset', 'sleeves-hud-inset-soft',
  'sleeves-hud-border', 'sleeves-hud-dot-faint', 'sleeves-hud-stroke',
  'sleeves-hud-hover-track', 'sleeves-hud-hover-border', 'sleeves-hud-hover-text',
  'sleeves-hud-deep', 'sleeves-hud-scrim-soft', 'sleeves-hud-stroke-soft',
  'sleeves-hud-fill-inset', 'sleeves-hud-morality-gradient',
  'sleeves-hud-on-solid', 'sleeves-hud-marker', 'sleeves-hud-marker-soft',
  'sleeves-hud-stroke-marker', 'sleeves-hud-fill-marker', 'sleeves-hud-letterbox'];
const hudSrc = hudFiles.map((f) => src(f)).join('\n');
for (const role of hudRoles) {
  check(css.includes(`.${role}`), `index.css defines .${role}`);
  check(hudSrc.includes(role), `${role} is used by a surface (no dead role)`);
}
check(css.includes('.sleeves-high-contrast .sleeves-hud-muted') && css.includes('.sleeves-high-contrast .sleeves-hud-deep'), 'high-contrast covers palette roles');
check(/forced-colors[\s\S]*?\.sleeves-hud-muted/.test(css) && /forced-colors[\s\S]*?\.sleeves-hud-stroke-soft/.test(css), 'forced-colors covers palette roles');
// Round 9: mouse modality must not fall through to the keyboard badge
// (viewport-fit checkpoint caveat). Every activeInput badge names mouse.
for (const f of ['src/components/MainMenu.tsx', 'src/components/FightingHUD.tsx',
  'src/components/PauseMenu.tsx', 'src/components/StoryHUD.tsx']) {
  check(src(f).includes("activeInput === 'mouse' ? <Mouse"), `${f}: mouse modality shows Mouse icon, not Keyboard`);
}
check(src('src/components/MainMenu.tsx').includes("activeInput === 'mouse' ? 'Mouse' : 'Keyboard'"),
  'MainMenu input label names Mouse for mouse modality');
check(src('src/components/FightingHUD.tsx').includes("activeInput === 'mouse' ? 'Mouse' : '6-Btn'")
  && src('src/components/FightingHUD.tsx').includes('fighterInputPrompts(modality, padFamily)')
  && src('src/game/fighterMode.ts').includes("if (modality === 'mouse' || modality === 'touch') return '';"),
  'FightingHUD badge names Mouse; deck glyphs follow modality, hidden for mouse (buttons clickable)');
// Round 10: mouse fight bar had no block control and fell through to the
// keyboard 'Hold S Block' hint; SUPER/Dash/Jump lacked hint parity.
check(src('src/components/FightingHUD.tsx').includes("activeInput === 'mouse' ? 'Hold Block' : 'Hold S Block'")
  && src('src/components/FightingHUD.tsx').includes('onHeldBlock?.(down)')
  && src('src/components/FightingHUD.tsx').includes('aria-label="Hold to block"'),
  'FightingHUD mouse bar has a real hold-to-block button, not a Hold S hint');
check(src('src/App.tsx').includes("onHeldBlock={(down) => handleTouchHeld('block', down)}"),
  'App wires FightingHUD hold-block into the engine held-block path');
check(src('src/components/FightingHUD.tsx').includes("SUPER{glyph('super')}")
  && src('src/components/FightingHUD.tsx').includes("Dash{glyph('dash')}")
  && src('src/components/FightingHUD.tsx').includes("Jump{glyph('jump')}"),
  'FightingHUD SUPER/Dash/Jump carry modality glyph parity with the 6-button row');
check(src('src/components/PauseMenu.tsx').includes("'Mouse Active'") && src('src/components/PauseMenu.tsx').includes("'Keyboard Active'"),
  'PauseMenu badge distinguishes Mouse Active from Keyboard Active');
if (/\.sleeves-pause-btn\{[^}]*top:56%/.test(css)) drift.push('index.css: pause chip right-middle, spec is top-right');
console.log(`drift (${drift.length}, coordinator):`);
for (const d of drift) console.log(`  - ${d}`);
console.log(`check-universal-ui: ${n} checks passed`);

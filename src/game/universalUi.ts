// Universal UI design system (platinum steer 2026-12-15: most UI/buttons
// somewhat universal — same across games, similar layouts/UI). This is the
// pure, testable token/order/zone contract behind
// docs/UNIVERSAL-UI-SPEC.md; other Sleeves games mirror these values (they
// do not import across repos). It builds on the sibling modules instead of
// duplicating them: touchLayout.ts owns touch-button geometry/validation,
// controllerGlyphs.ts owns glyph+label prompts, bindings.ts owns actions,
// fpsSettings.ts/performanceProfiles.ts own FPS/quality values,
// menuNavigation.ts owns spatial focus movement.
//
// NOT YET WIRED into components (coordinator): App.tsx/HUD/menu components
// still hard-code most classes; index.css carries the same values as
// --sleeves-* custom properties. scripts/check-universal-ui.mjs proves the
// tokens, orders and HUD zones here match index.css and the current
// Title/Pause/MainMenu ordering, and lists known drift without failing.

import { MIN_TOUCH_TARGET_PX, type SafeAreaInsets, type ViewportSize } from './touchLayout';

export { MIN_TOUCH_TARGET_PX };
export type { SafeAreaInsets, ViewportSize };

// --- Design tokens -----------------------------------------------------------
// Colours are the Unity-reference palette from the shared presentation spec
// (deep purple/blue + cyan circuit glow + golden mist + cream text), as
// already used by the .sleeves-* shell in index.css. Colour is never the
// only signal: rarity/health/domain always pair with a text label.
export const UI_COLORS = Object.freeze({
  cyan: '#67e8f9', // circuit frame, focus outline, links
  gold: '#e8c66f', // primary action, kicker, selected/active
  goldBright: '#f7dc92', // primary button text
  cream: '#f6ecd4', // display text on artwork
  text: '#eef2ff', // body text on panels
  textMuted: '#dbeafe', // secondary text / chips
  panelTop: 'rgba(38,24,92,.96)', // panel gradient, top
  panelBottom: 'rgba(10,14,52,.97)', // panel gradient, bottom
  glassTop: 'rgba(28,18,74,.94)',
  glassBottom: 'rgba(8,12,42,.96)',
  backdrop: 'rgba(4,4,20,.72)', // modal dim behind panels
  health: '#10b981', // health bar (emerald-500, as in both HUDs)
  healthLow: '#f43f5e', // low health (rose-500) + striped + "Low" label
  dangerBorder: 'rgba(244,114,182,.7)',
  dangerText: '#fbcfe8',
  highContrastBg: '#050510',
  highContrastBorder: '#ffffff',
} as const);

export const UI_FONTS = Object.freeze({
  display: '"Noto Serif", Georgia, serif', // titles, headings, primary buttons
  body: '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', // matches index.css body
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', // Cipher/matrix only
} as const);

export const UI_TYPE = Object.freeze({
  titlePx: 48, // clamp down on phone (TitleScreen: 30/48/60 responsive)
  headingPx: 20,
  buttonPx: 15, // primary/standard, uppercase, letter-spacing .08em
  bodyPx: 14,
  chipPx: 13,
  kickerPx: 11, // uppercase, letter-spacing .22em, gold
  hudLabelPx: 11, // HUD micro-labels may go to 9-10px only with values beside
  minReadablePx: 11,
} as const);

export const UI_SPACE = Object.freeze({
  edgePx: 12, // HUD/menu inset from viewport edge (before safe-area)
  panelPaddingPx: 20,
  panelRadiusPx: 18,
  buttonRadiusPx: 12,
  chipRadiusPx: 999,
  rowRadiusPx: 12,
  gapPx: 8, // between buttons/chips (menus use 10px column gap)
  menuColumnGapPx: 10,
  menuMaxWidthPx: 384, // title/pause action column (max-w-sm)
  panelMaxWidthPx: 720,
} as const);

/** Every interactive target is at least 44px in both dimensions. */
export const UI_BUTTON_SIZES = Object.freeze({
  minTargetPx: MIN_TOUCH_TARGET_PX, // 44 — chips, rows, icon buttons, selects
  primaryMinHeightPx: 52, // title/pause action buttons (.sleeves-title-btn)
  standardMinHeightPx: 48, // dialogue/scene/pause-chip buttons
  chipMinHeightPx: 44,
  touchButtonPx: 54, // story/fighting pad (touchLayout preset default)
  touchCompactPx: 46, // compact pad buttons; still floored at 44
  pauseChipMinHeightPx: 48,
} as const);

export type UiButtonVariant = 'primary' | 'standard' | 'ghost' | 'danger' | 'chip' | 'touch';

/** Button variants every game offers, in emphasis order. Primary = the one
 *  recommended next action per screen (gold); danger = destructive only. */
export const UI_BUTTON_VARIANTS: readonly {
  id: UiButtonVariant;
  minHeightPx: number;
  borderColor: string;
  textColor: string;
  usage: string;
}[] = Object.freeze([
  { id: 'primary', minHeightPx: 52, borderColor: 'rgba(232,198,111,.8)', textColor: UI_COLORS.goldBright, usage: 'One per screen: Choose Mode / Resume / Confirm' },
  { id: 'standard', minHeightPx: 52, borderColor: 'rgba(103,232,249,.45)', textColor: UI_COLORS.text, usage: 'Normal menu actions (Resume Story, mode cards)' },
  { id: 'ghost', minHeightPx: 52, borderColor: 'rgba(103,232,249,.45)', textColor: UI_COLORS.text, usage: 'Secondary: How to Play, Settings, Back, Quit' },
  { id: 'danger', minHeightPx: 52, borderColor: UI_COLORS.dangerBorder, textColor: UI_COLORS.dangerText, usage: 'Destructive confirm only, never the default focus' },
  { id: 'chip', minHeightPx: 44, borderColor: 'rgba(103,232,249,.4)', textColor: UI_COLORS.textMuted, usage: 'Tabs, toggles, small panel actions; gold when active' },
  { id: 'touch', minHeightPx: 54, borderColor: 'rgba(103,232,249,.6)', textColor: '#e0f2fe', usage: 'Round labelled gameplay pad buttons (touchLayout)' },
]);

export const UI_Z_INDEX = Object.freeze({
  world: 0,
  touchControls: 15,
  hud: 20,
  titleMenu: 20,
  pauseChip: 35,
  panelBackdrop: 40,
  photoMode: 45,
  tutorial: 50,
  storyScene: 60,
  skipLink: 100,
} as const);

/** CSS custom properties mirroring the tokens; index.css :root must match. */
export const UI_CSS_VARIABLES: Readonly<Record<string, string>> = Object.freeze({
  '--sleeves-cyan': UI_COLORS.cyan,
  '--sleeves-gold': UI_COLORS.gold,
  '--sleeves-gold-bright': UI_COLORS.goldBright,
  '--sleeves-cream': UI_COLORS.cream,
  '--sleeves-text': UI_COLORS.text,
  '--sleeves-text-muted': UI_COLORS.textMuted,
  '--sleeves-health': UI_COLORS.health,
  '--sleeves-health-low': UI_COLORS.healthLow,
  '--sleeves-min-target': `${UI_BUTTON_SIZES.minTargetPx}px`,
  '--sleeves-btn-height': `${UI_BUTTON_SIZES.primaryMinHeightPx}px`,
  '--sleeves-panel-radius': `${UI_SPACE.panelRadiusPx}px`,
  '--sleeves-btn-radius': `${UI_SPACE.buttonRadiusPx}px`,
  '--sleeves-edge': `${UI_SPACE.edgePx}px`,
});

// --- Menu structure + order --------------------------------------------------
// Canonical flow every game follows; a game may omit an entry it does not
// have, but never reorders the ones it shows (isOrderConformant checks).
export const MENU_FLOW = Object.freeze([
  'startup', 'title', 'main-menu', 'play', 'settings', 'help',
] as const);

/** Title screen actions, top to bottom. Initial focus = first entry. */
export const TITLE_ACTIONS = Object.freeze([
  { id: 'choose-mode', label: 'Choose Mode', variant: 'primary' },
  { id: 'resume', label: 'Resume Story', variant: 'standard' },
  { id: 'how-to-play', label: 'How to Play', variant: 'ghost' },
  { id: 'return-guild', label: 'Return to Guild', variant: 'ghost' },
  { id: 'settings', label: 'Settings', variant: 'ghost' },
] as const);

/** Main-menu sections, left to right; Play is always first/default. */
export const MAIN_MENU_SECTIONS = Object.freeze([
  { id: 'play', label: 'Play Modes' },
  { id: 'gear', label: 'Gear & Progress' },
  { id: 'world', label: 'Guild & Features' },
  { id: 'system', label: 'System & Saves' },
] as const);

/** Play/Story/Modes order inside the Play section: story first, then the
 *  combat modes, creation last. Extra modes slot in without reordering. */
export const PLAY_MODES = Object.freeze([
  { id: 'story', label: 'Story' },
  { id: 'fighting', label: 'Fighting' },
  { id: 'arena', label: 'Arena Ladder' },
  { id: 'boss-rush', label: 'Boss Rush' },
  { id: 'raid', label: 'Raid' },
  { id: 'customizer', label: 'Character Studio' },
] as const);

/** Pause menu: Resume first (initial focus) -> Quick Settings (FPS/
 *  audio/controls) -> Help -> Return to Guild -> Exit to Menu ->
 *  Exit to Title Screen last. Confirm only where unsaved progress is
 *  at risk (live match/run); otherwise save-first and exit directly.
 *  Home/Guide opens Quick Settings, which also carries Exit Game /
 *  Return to Guild. */
export const PAUSE_ACTIONS = Object.freeze([
  { id: 'resume', label: 'Resume', variant: 'primary' },
  { id: 'sleeve-screen', label: 'Sleeve Screen', variant: 'standard' },
  { id: 'armoury', label: 'Armoury', variant: 'standard' },
  { id: 'story-scene', label: 'Story Scene', variant: 'standard' },
  { id: 'photo', label: 'Photo Mode', variant: 'standard' },
  { id: 'quick-settings', label: 'Quick Settings', variant: 'standard' },
  { id: 'how-to-play', label: 'How to Play', variant: 'standard' },
  { id: 'return-guild', label: 'Return to Guild', variant: 'standard' },
  { id: 'exit-fullscreen', label: 'Exit Fullscreen', variant: 'ghost' },
  { id: 'exit-menu', label: 'Exit to Main Menu', variant: 'ghost' },
  { id: 'exit-title', label: 'Exit to Title Screen', variant: 'ghost' },
] as const);

// Home/guide: embedded, request the Guild host overlay; standalone,
// local Quick Settings. Pause Quick Settings button stays local.
export function homeGuideDestination(embedded: boolean): 'guild-overlay' | 'quick-settings' {
  return embedded ? 'guild-overlay' : 'quick-settings';
}
export function fullscreenActionLabel(fullscreen: boolean, fullscreenEnabled = true): string {
  if (fullscreen) return 'Exit Fullscreen';
  return fullscreenEnabled ? 'Enter Fullscreen' : 'Exit Fullscreen · System Gesture';
}
export function fullscreenActionEnabled(fullscreen: boolean, fullscreenEnabled = true): boolean {
  return fullscreen || fullscreenEnabled;
}

// --- Settings layout ---------------------------------------------------------
// One settings panel, sections in this order in every game. Display &
// Performance (the FPS section) sits second — right after Gameplay — so
// frame-rate choices are findable without scrolling past audio/accessibility.
export const SETTINGS_SECTIONS = Object.freeze([
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'display-performance', label: 'Display & Performance' },
  { id: 'audio', label: 'Audio' },
  { id: 'controls', label: 'Controls' },
  { id: 'touch', label: 'Touch Layout' },
  { id: 'accessibility-language', label: 'Accessibility & Language' },
  { id: 'reset', label: 'Reset' },
] as const);

/** Row order inside Display & Performance; ids are fpsSettings.ts fields. */
export const FPS_SETTINGS_ORDER = Object.freeze([
  { id: 'fpsCap', label: 'Frame Rate Cap' }, // 30/60/90/120/unlimited
  { id: 'quality', label: 'Quality Preset' }, // performance/balanced/sharp
  { id: 'renderScale', label: 'Render Scale' }, // 0.5-1.0 slider
  { id: 'showFpsCounter', label: 'Show FPS Counter' },
  { id: 'autoDetect', label: 'Auto-detect for this device' },
] as const);

/** Row order inside Controls; prompts come from controllerGlyphs.ts. */
export const CONTROLS_SETTINGS_ORDER = Object.freeze([
  { id: 'bindings', label: 'Keyboard & Controller Bindings' },
  { id: 'controllerGlyphs', label: 'Controller Button Prompts' },
  { id: 'cameraSensitivity', label: 'Camera Sensitivity' },
  { id: 'screenShake', label: 'Screen Shake' },
] as const);

// --- HUD zones ---------------------------------------------------------------
export type HudZoneId =
  | 'health' // top-left: name, level, HP/energy/stamina (story) / P1 (fighting)
  | 'opponent' // top-right in fighting (P2); unused in story
  | 'boss-timer' // top-centre: boss bar / round timer
  | 'minimap' // top-right in story, below nothing, pause chip to its left
  | 'objective' // top-right under the minimap (missions/quest tracker)
  | 'pause' // top-right corner chip, left of minimap / above opponent
  | 'prompt' // bottom-centre interaction prompt, raised clear of touch pads
  | 'touch-stick' // bottom-left thumb zone (mirrors when left-handed)
  | 'touch-pad' // bottom-right thumb zone (mirrors when left-handed)
  | 'party' // bottom-left above stick; hidden on small phones with touch UI
  | 'weapon-cluster'; // weapon/ability/money: top-right compact (touch) / bottom-right expanded

export interface HudZone {
  id: HudZoneId;
  anchor: 'top-left' | 'top-centre' | 'top-right' | 'bottom-left' | 'bottom-centre' | 'bottom-right';
  interactive: boolean;
  description: string;
}

export const HUD_ZONES: readonly HudZone[] = Object.freeze([
  { id: 'health', anchor: 'top-left', interactive: false, description: 'Player health/energy/stamina, name + level' },
  { id: 'boss-timer', anchor: 'top-centre', interactive: false, description: 'Boss bar (story) or round timer (fighting)' },
  { id: 'pause', anchor: 'top-right', interactive: true, description: 'Pause chip, >=48px, safe-area inset' },
  { id: 'minimap', anchor: 'top-right', interactive: false, description: 'Minimap/radar 112px, left of/below pause chip' },
  { id: 'opponent', anchor: 'top-right', interactive: false, description: 'Opponent health/energy (fighting only)' },
  { id: 'objective', anchor: 'top-right', interactive: false, description: 'Objective/mission tracker under minimap' },
  { id: 'touch-stick', anchor: 'bottom-left', interactive: true, description: 'Movement stick thumb zone' },
  { id: 'touch-pad', anchor: 'bottom-right', interactive: true, description: 'Action pad thumb zone' },
  { id: 'prompt', anchor: 'bottom-centre', interactive: false, description: 'Interact prompt: glyph + label, above touch pads' },
  { id: 'party', anchor: 'bottom-left', interactive: true, description: 'Party strip above stick; collapses on phone' },
  { id: 'weapon-cluster', anchor: 'bottom-right', interactive: true, description: 'Weapon + Sleeve ability + money (Shards/credits); expanded bottom-right, compact top-right on touch' },
]);

/**
 * GTA-style adaptive HUD (shared spec: docs/ADAPTIVE-HUD.md, mirrored
 * in 2D). Modality is last-used input, never device capability alone:
 * - touch: bottom corners are RESERVED for joystick (left) and action
 *   buttons (right); minimap stays compact top-right, weapon cluster
 *   compact with vitals, prompt lifted above the reserves.
 * - keyboard/mouse/controller: touch layer hidden, HUD expands into
 *   the freed corners — minimap enlarged bottom-left, weapon/ability/
 *   money cluster bottom-right, prompt drops to the bottom edge.
 * Transitions animate transform/opacity/size over 350ms (none under
 * reduced motion); every zone stays inside safe-area insets and zones
 * never overlap at 360x640+ in either modality (validateHudZones).
 */
export const ADAPTIVE_HUD = Object.freeze({
  transitionMs: 350,
  touch: Object.freeze({
    minimap: 'top-right-compact', weaponCluster: 'top-compact',
    bottomLeft: 'joystick-reserve', bottomRight: 'buttons-reserve',
    promptLiftPx: 186,
  }),
  expanded: Object.freeze({
    minimap: 'bottom-left-expanded', weaponCluster: 'bottom-right',
    bottomLeft: 'minimap', bottomRight: 'weapon-cluster',
    promptLiftPx: 0,
  }),
} as const);
export type HudModality = 'touch' | 'expanded';
export const hudModalityFor = (touchVisible: boolean): HudModality =>
  (touchVisible ? 'touch' : 'expanded');

export interface HudRect { id: HudZoneId; x: number; y: number; width: number; height: number }

const insetOf = (v: number | undefined): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;

/**
 * Reserved rectangle for a HUD zone at a viewport size. Zones are sized so
 * the story set (health, boss-timer, pause, minimap, objective, prompt,
 * touch-stick, touch-pad) never overlaps at 360x640 or larger; the prompt
 * rises above the touch pads instead of sitting between thumbs.
 */
export function hudZoneRect(
  id: HudZoneId,
  viewport: ViewportSize,
  safeArea: SafeAreaInsets = {},
  options: { touchVisible?: boolean; leftHanded?: boolean; mode?: 'story' | 'fighting' } = {},
): HudRect {
  const edge = UI_SPACE.edgePx;
  const left = insetOf(safeArea.left) + edge;
  const right = viewport.width - insetOf(safeArea.right) - edge;
  const top = insetOf(safeArea.top) + edge;
  const bottom = viewport.height - insetOf(safeArea.bottom) - edge;
  const touch = options.touchVisible === true;
  const stickSide = options.leftHanded ? 'right' : 'left';
  switch (id) {
    case 'health': {
      const width = Math.min(272, Math.floor(viewport.width * 0.42));
      return { id, x: left, y: top, width, height: 104 };
    }
    case 'boss-timer': {
      // Wide screens: top-centre between health and minimap. Phone widths
      // cannot fit all three on one row, so the boss bar drops to a full
      // second row and the objective tracker collapses while it is active.
      if (viewport.width < 768) {
        const width = viewport.width - left - (viewport.width - right);
        return { id, x: left, y: top + 112 + 8, width, height: 56 };
      }
      // Centred in the gap between the health panel and the minimap, so
      // landscape-phone widths (844px) cannot overlap either side.
      const sideWidth = Math.min(272, Math.floor(viewport.width * 0.42));
      const gapStart = left + sideWidth + 8;
      const gapEnd = options.mode === 'fighting' ? right - sideWidth - 8 : right - 48 - 8 - 112 - 8;
      const maxWidth = options.mode === 'fighting' ? 160 : 360; // round timer vs boss bar
      const width = Math.max(96, Math.min(maxWidth, gapEnd - gapStart));
      return { id, x: Math.round(gapStart + (gapEnd - gapStart - width) / 2), y: top, width, height: 56 };
    }
    case 'pause':
      return { id, x: right - 48, y: top, width: 48, height: 48 };
    case 'minimap': {
      // Expanded (keyboard/controller): enlarged bottom-left, GTA-style.
      // Touch: compact top-right, bottom corners reserved for thumbs.
      if (touch) return { id, x: right - 48 - 8 - 112, y: top, width: 112, height: 112 };
      const mapSize = Math.min(160, Math.floor(viewport.width * 0.38));
      return { id, x: left, y: bottom - mapSize, width: mapSize, height: mapSize };
    }
    case 'weapon-cluster': {
      if (touch) {
        // Short landscape: no room under objective above the thumb
        // pad — cluster compacts under the vitals card instead.
        return viewport.height < 560
          ? { id, x: left, y: top + 104 + 8, width: 180, height: 44 }
          : { id, x: right - 220, y: top + 112 + 8 + 72 + 8, width: 220, height: 56 };
      }
      const clusterW = Math.min(240, Math.floor(viewport.width * 0.52));
      return { id, x: right - clusterW, y: bottom - 72, width: clusterW, height: 72 };
    }
    case 'opponent': {
      const width = Math.min(272, Math.floor(viewport.width * 0.42));
      return { id, x: right - width, y: top, width, height: 104 };
    }
    case 'objective': {
      const objW = Math.min(220, Math.floor(viewport.width * 0.45));
      return { id, x: right - objW, y: touch ? top + 112 + 8 : top + 48 + 8, width: objW, height: 72 };
    }
    case 'touch-stick':
    case 'touch-pad': {
      const isStick = id === 'touch-stick';
      const width = isStick ? 148 : 174; // 3x54 pad + gaps
      const height = isStick ? 148 : 174;
      const onLeft = isStick ? stickSide === 'left' : stickSide !== 'left';
      return { id, x: onLeft ? left : right - width, y: bottom - height, width, height };
    }
    case 'prompt': {
      // Touch: lifted clear of both thumb reserves. Expanded: sits on
      // the bottom edge between minimap and weapon cluster when wide
      // enough, otherwise lifted above both corners — never overlapping.
      const width = touch
        ? Math.min(420, Math.floor(viewport.width * 0.44))
        : Math.min(420, viewport.width - 24);
      const lift = touch ? 174 + 12 : viewport.width >= 900 ? 0 : viewport.width >= 700 ? 84 : Math.min(160, Math.floor(viewport.width * 0.38)) + 12;
      return { id, x: Math.round((viewport.width - width) / 2), y: bottom - 56 - lift, width, height: 56 };
    }
    case 'party':
      return { id, x: left, y: bottom - (touch ? 148 : 160) - 8 - 96, width: 220, height: 96 };
  }
}

// --- Focus / input -----------------------------------------------------------
/** Same inputs move focus in every menu (menuNavigation.ts implements). */
export const MENU_INPUT = Object.freeze({
  directions: 'Arrow keys, WASD and controller D-pad move focus spatially',
  confirm: 'Enter/Space, tap/click, or A/Cross confirms',
  back: 'Escape or B/Circle goes back one level (nothing on title)',
  pause: 'Escape or Start/Menu pauses in gameplay, resumes in pause',
  initialFocus: 'First primary action (Choose Mode / Resume / Play)',
  focusStyle: '3px cyan outline + gold halo, visible for every input type',
  wrap: 'Focus wraps at list edges; panels trap focus until closed',
} as const);

/** Never icon-only, glyph-only or colour-only (controllerGlyphs/rarity). */
export const LABEL_RULE =
  'Every button/prompt shows a text label; controller prompts show glyph + button name + action label; rarity/health/domain pair colour with words.';

// --- Validation helpers ------------------------------------------------------
export interface UiIssue { kind: string; id: string; message: string }

/** A button/target size conforms when both dimensions reach 44px
 *  (or the variant minimum when one is given). */
export function validateButtonSize(
  id: string,
  widthPx: number,
  heightPx: number,
  variant?: UiButtonVariant,
): UiIssue[] {
  const min = variant
    ? Math.max(MIN_TOUCH_TARGET_PX, UI_BUTTON_VARIANTS.find((v) => v.id === variant)?.minHeightPx ?? 0)
    : MIN_TOUCH_TARGET_PX;
  const issues: UiIssue[] = [];
  if (!Number.isFinite(widthPx) || widthPx < MIN_TOUCH_TARGET_PX) {
    issues.push({ kind: 'too-narrow', id, message: `${id} width ${widthPx}px < ${MIN_TOUCH_TARGET_PX}px minimum` });
  }
  if (!Number.isFinite(heightPx) || heightPx < min) {
    issues.push({ kind: 'too-short', id, message: `${id} height ${heightPx}px < ${min}px minimum` });
  }
  return issues;
}

function rectsOverlap(a: HudRect, b: HudRect): boolean {
  return a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5
    && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
}

/** HUD zone rects must stay inside the safe area and never overlap. */
export function validateHudZones(
  rects: readonly HudRect[],
  viewport: ViewportSize,
  safeArea: SafeAreaInsets = {},
): UiIssue[] {
  const issues: UiIssue[] = [];
  for (const r of rects) {
    if (r.x < insetOf(safeArea.left) || r.y < insetOf(safeArea.top)
      || r.x + r.width > viewport.width - insetOf(safeArea.right)
      || r.y + r.height > viewport.height - insetOf(safeArea.bottom)) {
      issues.push({ kind: 'safe-area', id: r.id, message: `${r.id} zone escapes the safe area` });
    }
    const zone = HUD_ZONES.find((z) => z.id === r.id);
    if (zone?.interactive) issues.push(...validateButtonSize(r.id, r.width, r.height));
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      if (rectsOverlap(rects[i], rects[j])) {
        issues.push({ kind: 'zone-overlap', id: rects[i].id, message: `${rects[i].id} overlaps ${rects[j].id}` });
      }
    }
  }
  return issues;
}

/** True when `actual` ids appear in canonical order (omissions allowed,
 *  unknown ids ignored) — a game may show fewer entries, never reordered. */
export function isOrderConformant(
  actual: readonly string[],
  canonical: readonly { id: string }[] | readonly string[],
): boolean {
  const order = canonical.map((c) => (typeof c === 'string' ? c : c.id));
  let last = -1;
  for (const id of actual) {
    const idx = order.indexOf(id);
    if (idx === -1) continue;
    if (idx < last) return false;
    last = idx;
  }
  return true;
}

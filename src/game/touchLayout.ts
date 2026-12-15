// Touch-button layout spec + validation (platinum steer 2026-12-15:
// touchscreen buttons displayed correctly with the UI — visible, labelled,
// 44px+, safe-area aware, no overlap). TouchControls.tsx renders the real
// buttons; this module is the pure, testable contract behind it: layout
// presets mirroring the component's story/fighting pads (both handednesses)
// and a validator any layout — preset, component-derived, or future — can
// be checked against before it ships.
//
// Coordinates are CSS pixels from the viewport's top-left, matching
// getBoundingClientRect, so the coordinator can also validate live DOM
// rects at runtime in a dev build.

export const MIN_TOUCH_TARGET_PX = 44;

export interface TouchButtonSpec {
  id: string;
  /** Visible text on the button. Required — icon/abbrev-only is not enough
   *  without it, and empty means the button renders blank. */
  label: string;
  /** Full spoken name; falls back to label when absent. */
  ariaLabel?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

/** env(safe-area-inset-*) values in CSS px; missing edges default to 0. */
export interface SafeAreaInsets {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

export type TouchLayoutIssueKind =
  | 'too-small'
  | 'missing-label'
  | 'duplicate-id'
  | 'outside-viewport'
  | 'safe-area'
  | 'overlap';

export interface TouchLayoutIssue {
  kind: TouchLayoutIssueKind;
  /** Button id the issue belongs to (first of the pair for overlap). */
  id: string;
  /** Second button id, overlap only. */
  otherId?: string;
  message: string;
}

const inset = (value: number | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

function overlaps(a: TouchButtonSpec, b: TouchButtonSpec): boolean {
  // Edge-touching is fine (adjacent grid cells); only real area overlap,
  // with 0.5px tolerance for sub-pixel rounding, counts.
  return (
    a.x < b.x + b.width - 0.5 &&
    b.x < a.x + a.width - 0.5 &&
    a.y < b.y + b.height - 0.5 &&
    b.y < a.y + a.height - 0.5
  );
}

/**
 * Validate a set of touch buttons against the 44px / labelled /
 * safe-area / no-overlap contract. Returns every issue found (empty =
 * pass). Safe-area: a button must sit fully inside the viewport shrunk
 * by the insets, so notches/home indicators never cover it.
 */
export function validateTouchLayout(
  buttons: readonly TouchButtonSpec[],
  viewport: ViewportSize,
  safeArea: SafeAreaInsets = {},
): TouchLayoutIssue[] {
  const issues: TouchLayoutIssue[] = [];
  const top = inset(safeArea.top);
  const right = inset(safeArea.right);
  const bottom = inset(safeArea.bottom);
  const left = inset(safeArea.left);
  const seen = new Set<string>();

  for (const b of buttons) {
    if (seen.has(b.id)) {
      issues.push({ kind: 'duplicate-id', id: b.id, message: `Duplicate touch button id "${b.id}"` });
    }
    seen.add(b.id);
    if (!b.label || !b.label.trim()) {
      issues.push({ kind: 'missing-label', id: b.id, message: `Touch button "${b.id}" has no visible label` });
    }
    if (!(b.width >= MIN_TOUCH_TARGET_PX) || !(b.height >= MIN_TOUCH_TARGET_PX)) {
      issues.push({
        kind: 'too-small', id: b.id,
        message: `Touch button "${b.id}" is ${b.width}x${b.height}px, below the ${MIN_TOUCH_TARGET_PX}px minimum`,
      });
    }
    if (b.x < 0 || b.y < 0 || b.x + b.width > viewport.width || b.y + b.height > viewport.height) {
      issues.push({
        kind: 'outside-viewport', id: b.id,
        message: `Touch button "${b.id}" extends outside the ${viewport.width}x${viewport.height} viewport`,
      });
    } else if (
      b.x < left || b.y < top ||
      b.x + b.width > viewport.width - right ||
      b.y + b.height > viewport.height - bottom
    ) {
      issues.push({
        kind: 'safe-area', id: b.id,
        message: `Touch button "${b.id}" intrudes into the safe-area insets`,
      });
    }
  }

  for (let i = 0; i < buttons.length; i += 1) {
    for (let j = i + 1; j < buttons.length; j += 1) {
      if (overlaps(buttons[i], buttons[j])) {
        issues.push({
          kind: 'overlap', id: buttons[i].id, otherId: buttons[j].id,
          message: `Touch buttons "${buttons[i].id}" and "${buttons[j].id}" overlap`,
        });
      }
    }
  }
  return issues;
}

// --- Layout presets ----------------------------------------------------------
// Mirror TouchControls.tsx: story = 3x3 pad, fighting = 6 utility buttons
// (3x2) above the 6-button arcade grid (3x2), anchored bottom-right, or
// bottom-left when left-handed (stick swaps to the other side). Keep ids
// and labels in step with the component; the check script asserts parity
// against the component source.

export type TouchLayoutMode = 'story' | 'fighting';

const STORY_BUTTONS: readonly { id: string; label: string; ariaLabel: string }[] = Object.freeze([
  { id: 'melee', label: 'ATK', ariaLabel: 'Melee combo attack' },
  { id: 'blaster', label: 'FIRE', ariaLabel: 'Fire equipped blaster' },
  { id: 'cast', label: 'SLEEVE', ariaLabel: 'Use Sleeve ability' },
  { id: 'jump', label: 'JUMP', ariaLabel: 'Jump or mantle' },
  { id: 'dash', label: 'DASH', ariaLabel: 'Phantom dash' },
  { id: 'sprint', label: 'RUN', ariaLabel: 'Hold to run or boost mount' },
  { id: 'interact', label: 'USE', ariaLabel: 'Use, talk, loot or drive' },
  { id: 'fish', label: 'FISH', ariaLabel: 'Fish at a pond or spring' },
  { id: 'slide', label: 'SLIDE', ariaLabel: 'Power slide or drop' },
]);

const FIGHTING_BUTTONS: readonly { id: string; label: string; ariaLabel: string }[] = Object.freeze([
  { id: 'jump', label: 'JUMP', ariaLabel: 'Jump' },
  { id: 'block', label: 'BLK', ariaLabel: 'Hold to block' },
  { id: 'throw', label: 'THRW', ariaLabel: 'Close throw' },
  { id: 'launcher', label: 'SLAM', ariaLabel: 'Anti-guard launcher' },
  { id: 'blaster', label: 'EX', ariaLabel: 'EX Sleeve special' },
  { id: 'super', label: 'SUPR', ariaLabel: '5-Sleeves Super Art' },
  { id: 'lp', label: 'LP', ariaLabel: 'Light Punch' },
  { id: 'mp', label: 'MP', ariaLabel: 'Medium Punch' },
  { id: 'hp', label: 'HP', ariaLabel: 'Heavy Punch' },
  { id: 'lk', label: 'LK', ariaLabel: 'Light Kick' },
  { id: 'mk', label: 'MK', ariaLabel: 'Medium Kick' },
  { id: 'hk', label: 'HK', ariaLabel: 'Heavy Kick' },
]);

export interface TouchLayoutOptions {
  viewport: ViewportSize;
  safeArea?: SafeAreaInsets;
  leftHanded?: boolean;
  mode?: TouchLayoutMode;
  /** Button edge px; clamped up to the 44px minimum, never below. */
  buttonPx?: number;
  /** Gap between buttons (component CSS: 6px, 4–5px on small screens). */
  gapPx?: number;
  /** Margin beyond the safe-area inset (component CSS: ~10–24px). */
  marginPx?: number;
}

/**
 * Positioned button specs for the story/fighting pad. Right-handed: pad
 * bottom-right, stick bottom-left. Left-handed mirrors the pad to
 * bottom-left. The floating stick itself is not a button and is excluded;
 * its rest position sits opposite the pad (see TouchControls CSS).
 */
export function touchLayoutPreset(options: TouchLayoutOptions): TouchButtonSpec[] {
  const { viewport } = options;
  const safeArea = options.safeArea ?? {};
  const leftHanded = options.leftHanded === true;
  const mode = options.mode ?? 'story';
  const px = Math.max(MIN_TOUCH_TARGET_PX, Math.round(options.buttonPx ?? 54));
  const gap = Math.max(0, options.gapPx ?? 6);
  const margin = Math.max(0, options.marginPx ?? 12);
  const defs = mode === 'story' ? STORY_BUTTONS : FIGHTING_BUTTONS;
  const cols = 3;
  const rows = Math.ceil(defs.length / cols);
  const padWidth = cols * px + (cols - 1) * gap;
  const padHeight = rows * px + (rows - 1) * gap;
  const originX = leftHanded
    ? inset(safeArea.left) + margin
    : viewport.width - inset(safeArea.right) - margin - padWidth;
  const originY = viewport.height - inset(safeArea.bottom) - margin - padHeight;

  return defs.map((def, i) => ({
    ...def,
    x: originX + (i % cols) * (px + gap),
    y: originY + Math.floor(i / cols) * (px + gap),
    width: px,
    height: px,
  }));
}

/**
 * Mirror of TouchControls.tsx sizing: effective scale floors at 0.75 and
 * both button sizes floor at 44px, so no settings combination (touchScale
 * 0.8–1.3, compact-phone 0.84 factor) can shrink a button below the
 * minimum. Exported so the audit/check can prove it across the range.
 */
export function touchButtonPx(scale: number, compactPhone: boolean): { btnPx: number; compactBtnPx: number; effScale: number } {
  const safeScale = typeof scale === 'number' && Number.isFinite(scale) ? scale : 1;
  const effScale = Math.max(0.75, safeScale * (compactPhone ? 0.84 : 1));
  return {
    effScale,
    btnPx: Math.max(MIN_TOUCH_TARGET_PX, Math.round(54 * effScale)),
    compactBtnPx: Math.max(MIN_TOUCH_TARGET_PX, Math.round(46 * effScale)),
  };
}

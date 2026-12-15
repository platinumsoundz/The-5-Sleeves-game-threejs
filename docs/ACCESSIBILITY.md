# Accessibility

What is implemented, where, and what is honestly still outstanding. Settings
live in the Settings panel (main menu → Settings) and persist on-device with
the rest of `PresentationSettings` (`src/game/presentation.ts`).

## Shared primitives (`src/components/accessibility.tsx`)

- **`useFocusTrap(containerRef, { active, onEscape, initialFocusRef })`** —
  the one modal focus implementation. On open it moves focus into the dialog
  (`initialFocusRef`, else `[data-autofocus]`, else first focusable, else the
  container); Tab/Shift+Tab cycle inside; focus that escapes (backdrop click,
  unmounted control) is pulled back; Escape closes via `onEscape`; on close,
  focus returns to the opener (only if focus is still inside/nowhere, so it
  never yanks focus the user deliberately moved). Traps form a **stack**:
  when dialogs nest (Records over Arena Ladder), only the topmost trap steers
  focus/Escape.
- **`AnnouncerProvider` / `useAnnounce()`** — polite (`role="status"`) and
  assertive (`role="alert"`) visually-hidden live regions. Repeating the same
  message is re-spoken (clear-then-set). Polite: screen/mode changes, language
  changes, match results. Assertive: low-health crossing only. Never
  per-frame.

## Focus management & keyboard

Every modal/overlay uses the trap and `role="dialog" aria-modal="true"` with
an accessible name (`aria-labelledby` heading or `aria-label`):

Settings/achievements/daily/codex panel, Arena Ladder, Boss Rush lobby and
results, Records & Replays, New Game+ (Prestige), Wardrobe, Mounts &
Vehicles, Tutorial,
Supply Shop, Skill Tree, World Map, story world/weather/save settings,
fighting command list, photo mode, Platinum Studioz startup overlay.

- Tabs (Settings panel, Records boards, Tutorial steps) use roving tabindex
  with ArrowLeft/ArrowRight/Home/End.
- Escape closes the topmost dialog only. While a modal is open, game
  shortcuts (B/M/T/P/./,) do not fire behind it (`App.tsx` guard); shortcut
  keys are also ignored while typing in inputs/selects.
- Skip link ("Skip to game controls") is the first focusable element and
  targets `<main id="game-main" tabIndex={-1}>`.
- Visible focus: 3px gold `:focus-visible` outline everywhere (white in
  high-contrast mode, `Highlight` under forced-colors).

## Screen-reader semantics

- The 3D canvas is `role="img"` with a label pointing at the on-screen
  controls and Settings shortcuts; `<html lang>` always matches the UI
  language (see `docs/LOCALISATION.md`).
- All health/energy/stamina/quest/boss/style/world-event/seasonal bars are
  `role="progressbar"` with min/max/now and, where it matters, `aria-valuetext`
  including the numbers and state (e.g. "25 / 100 — Low health").
- Timers use `role="timer"` with a spoken label ("42 seconds remaining",
  Boss Rush run time + boss x of y).
- Radar/minimap and the tactical map are `role="img"` with a text summary
  (hostiles nearby, boss presence, pylons activated, landmarks); their inner
  markers are `aria-hidden`.
- Cipher terminal log is `role="log" aria-live="polite"`; the nearby-interact
  prompt announces label changes; mount summon/dismount (including combat
auto-dismount) is announced politely; save/import, wardrobe and mount-unlock
notices are
  `role="status"`; achievement locked/unlocked and rung cleared/locked have
  screen-reader text, not just icons.
- Toggles expose state: `aria-pressed` (mute, domains, outfit swatches,
  photo grid/hide-UI, fighter/party/emote choices), `aria-expanded` (emote
  wheel, seasonal card, dock collapse, world-event list), `aria-selected`
  on tabs. Form controls have associated `<label htmlFor>` (including
  Character Studio) plus `aria-describedby` help where present.
- Decorative icons are `aria-hidden`; icon-only buttons have `aria-label`s.

## Motion, contrast, text size

- **Reduced motion** setting: Auto (follows `prefers-reduced-motion`), On, or
  Off. It disables CSS animation/transition (`.sleeves-reduced-motion`),
  the menu↔game fade veil, the startup overlay, emote bubble animation,
  background fade, screen shake (`effectiveScreenShake`), and mount gait
bob/leg-swing plus summon sparks (mount travel speed is unchanged). The OS media
  query is honoured independently in CSS.
- **High contrast** setting: opaque near-black panels, white borders/text,
  muted/zinc text forced to white, locked/dimmed rows restored to full
  opacity, background art hidden, white focus outline. Windows
  **forced-colors** mode is also supported (`Canvas`/`CanvasText` surfaces,
  `Highlight` progress fill and selected/pressed outlines).
- **Text size** setting: Normal / Large (112.5%) / Extra large (125%) via
  root font size plus shell classes; chips, mode cards and panel labels wrap
  (`overflow-wrap`) so long localised labels at large text do not clip.

## Targets & non-colour-only feedback

- **44px minimum targets**: global CSS floor for buttons (height *and*
  width), selects and text inputs; tutorial dots and world-event buttons
  raised to 44px; outfit swatches are 44px buttons with a smaller visual
  disc; close buttons in shop/skills/map/moves are 44px. Checkbox rows and
  range inputs reserve 44px height in panels.
- **Never colour alone**: low health is red **+ striped + "⚠ Low health"
  text + assertive announcement**; selected domain/swatch/photo toggles show
  ✓ as well as colour; cleared/stopped Boss Rush splits show ✓/✕; world-event
  severity is written out (calm/notice/warning/critical) with ⚠/! markers;
  wanted level is `role="img"` "Threat level x of 5" over the stars;
  super-ready and combo state are text, not just meter colour.

## Still outstanding (honest list)

- No screen-reader pass on a real device/AT combination has been done yet —
  semantics are implemented and build-verified, not AT-verified.
- The 3D world itself (enemy positions, parkour state, damage numbers) has
  only summary-level text alternatives (radar summary, quest/boss bars,
  parkour state label); there is no full audio-description/sonification mode.
- Some HUD dock buttons are dense on small phones at Extra-large text; they
  wrap and stay ≥44px, but a dedicated small-screen layout pass is still due.
- Untranslated long-form copy (see `docs/LOCALISATION.md`) is read in English
  even when `<html lang>` is set to another locale, which can mispronounce
  until those strings are keyed/translated.

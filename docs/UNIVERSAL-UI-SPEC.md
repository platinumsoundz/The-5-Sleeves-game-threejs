# Universal UI spec — The 5 Sleeves games (2026-12-15)

Platinum steer (2026-12-15 15:27 GMT): most UI/buttons should be somewhat
universal — the same across games, with similar layouts/UI. This document is
the shared design system; `src/game/universalUi.ts` is its machine-readable
mirror (tokens, order arrays, HUD zones, validation helpers) that other
games copy/mirror, and `scripts/check-universal-ui.mjs` proves this game
still matches. It extends `SHARED-PRESENTATION-STYLE.md` (Unity-reference
menus/BGM/artwork) from look-and-feel into exact sizes, positions and order.
Unity and Three.js are equal flagship builds (platinum, 2026-12-16); this spec is the shared reference both follow. The older 3D prototype is a legacy donor to the Three.js game, and the 2D/Fighting/Roblox siblings are live peers mirroring the same shell.

Status: local only, test-checked, **not playtested**. Components are not yet
rewired to import `universalUi.ts` (coordinator wiring); `index.css` carries
the same values as `--sleeves-*` custom properties.

## 1. Design tokens

| Token | Value | Use |
|---|---|---|
| Cyan | `#67e8f9` | Circuit frame, focus outline, links |
| Gold | `#e8c66f` | Primary action, kicker, selected/active |
| Gold bright | `#f7dc92` | Primary button text |
| Cream | `#f6ecd4` | Display text on artwork |
| Text / muted | `#eef2ff` / `#dbeafe` | Body / secondary text on panels |
| Panel | `rgba(38,24,92,.96)` → `rgba(10,14,52,.97)` gradient | Panels, glass menus |
| Backdrop | `rgba(4,4,20,.72)` | Modal dim |
| Health / low | `#10b981` / `#f43f5e` | Health bar; low adds stripes + "Low" label |
| Danger | pink border/text | Destructive confirm only |
| High contrast | `#050510` bg, white borders/text | Accessibility mode |

- **Fonts:** display `"Noto Serif", Georgia, serif` (titles, headings,
  primary buttons — live text, never a baked wordmark); body clean system
  sans; mono only for Cipher/matrix text.
- **Type:** title ~48px (responsive 30/48/60), heading 20px, button 15px
  uppercase letter-spacing .08em, body 14px, chip 13px, kicker 11px
  uppercase letter-spacing .22em gold. HUD micro-labels may reach 9–10px
  only beside their value; nothing readable below 11px elsewhere.
- **Shell:** full-bleed Unity/PA background + dark vignette + cyan circuit
  frame + gold/cyan button cards, slow pan/zoom with reduced-motion guard —
  same shell for title, main menu, pause, settings, loading.
- **Colour is never the only signal:** rarity (grey→crimson, Legendary
  always labelled), health, domain and active states pair colour with words.

## 2. Buttons

Every interactive target is **≥44×44px**, no exceptions for icon buttons.

| Variant | Min height | Look | Use |
|---|---|---|---|
| Primary | 52px | Gold border, gold-bright text | One per screen: the recommended next action |
| Standard | 52px | Cyan border, cream/white text | Normal menu actions, mode cards |
| Ghost | 52px | Translucent fill | Secondary: How to Play, Settings, Back, Quit |
| Danger | 52px | Pink border/text | Destructive confirm only; never default focus |
| Chip | 44px | Pill, cyan border; gold when active | Tabs, toggles, small panel actions |
| Touch | 54px (46 compact, floored 44) | Round, labelled | Gameplay pad (`touchLayout.ts`) |

- Radius 12px (buttons/rows), 18px panels, pill chips. Menu action column
  max 384px wide, 10px gaps, centred; panels max 720px, 20px padding,
  scrollable (`overflow-y:auto`, `overscroll-behavior:contain`) so nothing
  clips on phone or short windows.
- States everywhere: hover/focus = cyan border + glow; focus = **3px cyan
  outline + gold halo** (visible for touch, mouse, keyboard and controller
  alike); disabled = 45% opacity, not-allowed cursor, with a note saying why
  (e.g. Resume with no save); pressed touch button = white border + scale .92.
- **Labels:** never icon-only, glyph-only or colour-only. Every button shows
  text; controller prompts show glyph + button name + action label
  (`controllerGlyphs.ts`, resolving the player's remapped binding);
  icon buttons still carry `aria-label`.

## 3. Menu structure and order

Canonical flow: **Startup → Title → Main Menu → Play/Story/Modes →
Settings → Help**. A game may omit an entry it does not have; it never
reorders the ones it shows (`isOrderConformant` in `universalUi.ts`).

- **Title** (top→bottom, initial focus first): Play — Choose Mode
  (primary) → Resume Story → How to Play → Return to Guild (always
  visible; live only via the exact-origin Guild bridge, labelled
  preview standalone) → Settings. Daily/seasonal summary card and
  asset-status line sit below the actions, never between them.
- **Main menu sections** (left→right, Play default): Play Modes → Gear &
  Progress → Guild & Features → System & Saves. Back-to-title chip top-right.
- **Play modes:** Story → Fighting → Arena Ladder → Boss Rush → Raid →
  Character Studio. Extra modes slot in without reordering these.
- **Pause:** Resume (primary, initial focus) → Sleeve Screen → Armoury →
  Story Scene → Photo Mode → Quick Settings (FPS/audio/controls) →
  How to Play → Return to Guild → Exit to Main Menu → Exit to Title
  Screen. Exits are last, ghost, full-width ≥52px, save story progress
  first, and confirm only where unsaved progress is at risk (live
  fighting match/run); panels opened from pause close back to pause
  first. **Home/Guide** (keyboard Home, controller button 16 where the
  platform exposes it) opens Quick Settings, which also carries
  Exit Game (save & title) / Return to Guild.
- **Help** is always reachable from both title and pause, same label
  ("How to Play"), same tutorial content.

## 4. Settings layout

One settings panel, sections in this order in every game:

1. **Gameplay** — difficulty, etc.
2. **Display & Performance** (the FPS section, second so frame-rate choices
   are findable without scrolling past audio/accessibility). Row order:
   Frame Rate Cap (30/60/90/120/Unlimited) → Quality Preset
   (Performance/Balanced/Sharp) → Render Scale (0.5–1.0) → Show FPS Counter
   → Auto-detect for this device. Values/storage: `fpsSettings.ts` +
   `performanceProfiles.ts`.
3. **Audio** — music volume, context BGM, SFX volume, mute all.
4. **Controls** — keyboard & controller bindings (`bindings.ts`, 22 actions,
   same defaults/labels everywhere) → controller button prompts
   (`controllerGlyphs.ts`) → camera sensitivity → screen shake.
5. **Touch Layout** — touch pad Auto/Always On/Off, size, opacity,
   left-handed mirror.
6. **Accessibility & Language** — language, text size, high contrast,
   reduced motion.
7. **Reset** — last, restores defaults (keeping language/touch choices).

Rows are label-left/control-right, ≥44px tall; sliders and checkboxes keep
44px hit areas even when the visible control is smaller.

## 5. HUD placement

Reserved zones (`hudZoneRect`/`validateHudZones`); zones never overlap and
never escape the safe area.

| Zone | Position |
|---|---|
| Health (name, level, HP/energy/stamina) | **Top-left** |
| Boss bar / round timer | **Top-centre** (phone: full-width second row, objective collapses) |
| Pause chip (≥48px) | Top-right corner |
| Minimap (112px radar) | **Top-right**, left of pause chip |
| Objective/missions | Top-right under minimap |
| Opponent health (fighting) | Top-right (P1 top-left, timer centre) |
| Touch stick | **Bottom-left** thumb zone |
| Touch action pad | **Bottom-right** thumb zone (both mirror when left-handed) |
| Interact prompt (glyph + label) | **Bottom-centre**, raised clear above the touch pads when they show |
| Party strip | Bottom-left above stick; hidden/collapsed on small phones with touch UI |

- HUD containers are `pointer-events:none`; only real controls opt back in.
- Touch UI auto-hides when keyboard+mouse or a controller is detected, and
  HUD docks expand into the freed bottom space; with touch visible, HUD
  buttons move out of the thumb zones.
- Z-order: world 0 < touch 15 < HUD/title 20 < pause chip 35 < panels 40 <
  photo 45 < tutorial 50 < story scene 60 < skip link 100.

## 6. Safe area, focus and input

- Every fixed edge uses `max(12px, env(safe-area-inset-*))` (touch pads
  10–14px + offset); panels cap at `min(88dvh, 100%)` and scroll.
- **Focus order** is visual order (top→bottom, left→right); initial focus is
  the first primary action; focus wraps at list edges; panels trap focus and
  return it to the opener on close; a skip link is first in the tab order.
- **Inputs, same in every menu:** touch tap and mouse click use native
  buttons; **arrow keys and WASD** move focus spatially; **controller
  D-pad** moves focus, A/Cross confirms, B/Circle goes back one level
  (nothing on title), Start/Menu pauses/resumes, Home/Guide opens
  Quick Settings. Enter/Space confirms, Escape goes back/pauses.
  Implemented by `menuNavigation.ts`.
- Reduced motion (setting or `prefers-reduced-motion`) removes menu
  transitions/plate motion; high contrast and forced-colors modes keep
  borders and text legible; text-size setting scales UI text.

## 7. Audit of this game (2026-12-15)

Checked: `App.tsx`, `TitleScreen`, `MainMenu`, `PauseMenu`,
`PresentationPanel`, `StoryHUD`, `FightingHUD`, `TouchControls`, `Minimap`,
`index.css`. Test-checked by reading + `check-universal-ui.mjs`; not
playtested on device.

### Conforming

- Title order Play → How to Play → Return to Guild (canonical
  standalone) → Settings, primary/ghost variants, initial focus on
  Choose Mode (`TitleScreen.tsx`); pause order Resume → … → Quick
  Settings → How to Play → Return to Guild → Exit×2, save-first,
  confirm only for live fighting (`PauseMenu.tsx`); Home/Guide opens
  Quick Settings with Exit Game / Return to Guild; main-menu sections
  and Play-mode order as §3
  (`MainMenu.tsx`).
- `.sleeves-title-btn` 52px primary/standard/ghost/danger, chips/selects/
  ranges/labels ≥44px, global `button/select/input` 44px floor, dialog
  focus = cyan outline + gold halo (`index.css`).
- Story HUD health top-left, minimap top-right, centre-bottom interact
  prompt, dock collapses when touch shows (`StoryHUD.tsx`); fighting P1
  top-left / timer centre / P2 top-right (`FightingHUD.tsx`); touch stick
  bottom-left, pad bottom-right, left-handed mirror, safe-area insets,
  labelled buttons (`TouchControls.tsx` + `touchLayout.ts`).
- Menu navigation: arrows/WASD/D-pad spatial focus, A confirm, B back,
  Start pause (`menuNavigation.ts`, wired in `App.tsx`); rarity colour +
  label (`rarity.ts`/`RarityTag.tsx`); glyph + name + action prompts
  (`controllerGlyphs.ts`).

### Drift (coordinator to fix; not edited here except token-level CSS)

1. **No Display & Performance / Controls section in settings.**
   `PresentationPanel.tsx` has Gameplay → Accessibility & Audio (combined) →
   Touch Layout; the FPS rows (`fpsSettings.ts`), bindings and glyph prompts
   exist as modules but have no settings UI yet. Wire per §4 order.
2. **HUD panels use zinc, not the universal tokens.** `StoryHUD.tsx` and
   `FightingHUD.tsx` still hard-code `zinc-950/800` panels and Tailwind
   colour classes instead of the purple/cyan/gold glass shell the menus
   use — the HUD reads as a different game. Swap to
   `.sleeves-glass`/token variables; health/low colours already match.
   (`Minimap.tsx` fixed 2026-12-15: `.sleeves-glass` + cyan borders,
   layout unchanged; remaining zinc is marker-stroke contrast only.)
3. **Pause chip position — FIXED 2026-12-15.** `index.css`
   `.sleeves-pause-btn` now sits top-right corner always (safe-area
   inset, ≥48px), per §5; the touch-UI override was identical and was
   removed. The chip renders in customizer mode (no minimap there);
   story/fighting pause buttons live in their HUDs.
4. **Boss/objective crowding on phone.** Story top row is a flex row
   (health + boss + minimap); at 360px the boss bar squeezes instead of
   dropping to the §5 second row with the objective collapsed.
5. **Focus outline inconsistency.** Generic `:focus-visible` is 2px cyan in
   one rule and 3px gold in another; dialog focus (3px cyan + gold halo) is
   the spec — make it the single rule.
6. **Sub-44px targets — FIXED token-level in `index.css` this slice:**
   party buttons 40px → 44px, world-event button 36px → 44px, tutorial
   progress dots 28px → 44px (pip recentred). Also expanded `:root` with the
   full `--sleeves-*` token set mirroring `universalUi.ts`. No component or
   layout changes.
7. **Components don't import the tokens yet.** Orders/sizes are duplicated
   as literals in components/CSS; `check-universal-ui.mjs` guards the known
   orders, but coordinator wiring should render menus/settings from the
   `universalUi.ts` arrays so drift becomes impossible.

## 8. Other games (from the shared presentation spec only)

Not audited here. Per `SHARED-PRESENTATION-STYLE.md` (2026-12-13 scan):
Unity is the visual reference (painterly screens, cyan circuit frame, Noto
Serif, Sakura Haze/Darkness Awaits/KungFu BGM map); Fighting, 2D and the
legacy-donor 3D prototype had the media mapped but inert with gradient/basic menus
at scan time, so their first universal-UI step is the §1 shell + §3 menu
order; Roblox had no menu/HUD shell on main (build §3/§5 in source, media
via owner uploads); Cipher Scanner is doc-only/Ashley-gated (spec proposal
only). Each game mirrors `universalUi.ts` values in its own stack and runs
an equivalent check; merge/publish stays owner/Ashley+Valerie-gated.

## Matching surfaces, kept tidy (platinum 2026-12-15 15:33 GMT)

Same style across games for: startup animation launch (Platinum Studioz
video, black in/out, skippable once/session), loading screens (same shell,
progress + tip, no clutter), menus, pause, results, toasts, dialogs,
inventory, quest and social screens. One shell, one button style, one
label vocabulary. **Simplicity wins:** if a surface needs explaining, it is
too complicated — remove elements before adding them. No UI feature sprawl;
new panels reuse existing shell/rows/chips instead of inventing layouts.

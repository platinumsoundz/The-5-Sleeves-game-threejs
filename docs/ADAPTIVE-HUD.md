# GTA-Style Adaptive HUD — Shared Spec (2026-12-16)

Canonical spec for every 5 Sleeves surface. Implemented 2026-12-16 in
Three.js (`src/game/universalUi.ts` `ADAPTIVE_HUD` + `StoryHUD`) and
2D (`public/index.html` modality CSS + `#gta-cluster`). Other games
adopt by checklist below; Unity/Roblox are spec-only until their
gates open (no wiring claims).

## Principle

Modality = **last-used input**, never device capability alone and
never mere controller connection. Two layouts share one HUD:

| Zone | Touch | Keyboard / mouse / controller ("expanded") |
|---|---|---|
| Bottom-left | **Reserved**: joystick (mirrored if left-handed) | **Minimap enlarged** (~1.28× / up to 208px wide), safe-area inset |
| Bottom-right | **Reserved**: action buttons (mirrored if left-handed) | **Weapon / ability / money cluster** (≤240px, ≤52vw): weapon name, Sleeve ability + cooldown/Ready, Shards (Three) / credits (2D) |
| Minimap | Compact, top corner (Three top-right 112px; 2D top-left) | Bottom-left, enlarged |
| Weapon/ability/money | Compact inside vitals/top summary | Bottom-right cluster |
| Prompt | Bottom-centre, lifted clear of both thumb reserves (Three +186px; 2D above bottom-bar reserve) | Bottom edge between corners when wide (≥900px); lifted above corners when narrow |
| Objective/quest | Under compact minimap | Top-right under pause (minimap vacated) |
| Party | Above joystick / under compact radar; collapses on small/short screens | Above minimap (Three) or vacated top-left (2D); never over minimap/cluster |
| Toasts/feed/hints | Offset by compact radar; quick-inventory between thumbs (2D) | Re-anchored clear of both expanded corners; hints width = viewport − minimap − cluster − gaps, or above cluster when narrow |
| Scoreboard/kill-feed (2D canvas) | Below radar | **Above** bottom-left radar (never off the bottom edge) |

## Rules

1. **No overlap** at 360×640, 390×844, 844×390, 1280×720, 1920×1080
   in either modality, left-handed included. Three enforces this in
   code: `hudZoneRect` + `validateHudZones`, asserted in
   `scripts/check-universal-ui.mjs` for both zone sets at all five
   sizes. Narrow portrait shrinks corners (minimap ≤38vw, cluster
   ≤52vw) instead of overlapping; short landscape compacts the touch
   weapon cluster under vitals.
2. **Safe-area**: every corner zone insets by
   `env(safe-area-inset-*)` (min 10–12px). Notch case is tested.
3. **Transition**: 350ms, transform/opacity/size only — no layout
   thrash, no per-frame DOM writes (cluster text updates on change
   only). `prefers-reduced-motion` and the in-game reduced-motion
   setting disable it entirely.
4. **Touch targets** ≥44px; labels never colour-only or glyph-only
   (ability shows name + Ready/cooldown seconds; money shows number
   + unit; weapon shows full name, truncated visually only).
5. **Menus win**: cluster/minimap expansion yields to pause, Quick
   Settings, menus, deck/drawers and photo-hide-UI exactly like
   every other HUD bar. Pause still has Exit to Title; title still
   has Return to Guild; home/guide still opens Quick Settings.
6. **Fighting modes** are the exception: no minimap/weapon cluster;
   touch reserves bottom corners, expanded shows the bottom deck
   (EX/SUPER) with modality glyphs. Arena Duel / 2D Fighter already
   follow this.
7. **Canon**: cluster shows the equipped Sleeve weapon/ability only.
   Guns are cheat-only and never presented as standard kit; Dark is
   Kael-only, Cipher Ajaye-only, Spirit is the fifth tower linking
   Wind/Water/Earth/Fire — none of that changes per modality.

## Adoption checklist (other surfaces)

- [ ] Guild: no gameplay HUD; apply only to embedded game frames /
      overlay (Quick Settings, perf HUD) — corners stay clear of
      game minimap/cluster.
- [ ] Fighting (standalone, legacy): fighting-mode exception above;
      verify deck/touch reserves at the five sizes.
- [ ] 3D (legacy): port Three `ADAPTIVE_HUD` zones before any new
      HUD work; do not fork the geometry.
- [ ] Playfield: minigames keep their own controls; shell HUD (pause/
      Guild return) must not cover bottom corners on touch.
- [ ] Unity (Ashley-gated) / Roblox (prep, `Applied=false`): implement
      from this table when gates open; anchor presets = the two
      columns above, transition 350ms, safe-area via platform insets.
- [ ] Any new HUD element declares its zone in both modalities and
      passes the no-overlap sizes before merge.

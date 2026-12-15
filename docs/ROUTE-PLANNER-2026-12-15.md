# Spoke route planner + HUD universal wiring (2026-12-15, local only)

Mass-dev slice B (Three.js + 2D world). Test-checked, **not playtested**.
No push/merge/publish.

## Three.js
- `src/game/routePlanner.ts` (new, pure): `planSpokeRoute` over the
  Blueprint A waypoint atlas (handoverSystems WAYPOINTS/suggestedRoute/
  travelTimes) — legs with cardinal/bearing/distance, via-Centre
  cross-spoke routes, walk/sprint-cycle-road/mount-gallop ETAs,
  arrived state, canon notes (Dark domain null; Cipher only after the
  first tower; guidance grants no travel/discovery/unlock). Pin
  persistence via injected storage (`five_sleeves_route_pin_v1`).
- `WorldMapModal` atlas tab: Spoke route planner (44px destination
  select, leg list, ETAs, pin/clear waypoint button). Player diorama
  position converted with `dioramaToAtlas`.
- `Minimap`: pinned ◆ on the disc inset + footer guidance
  (cardinal + metres / arrived), live-updated via `ROUTE_PIN_EVENT`
  and `storage` events.
- Universal UI drift closed: Story/Fighting HUD zinc panels →
  `.sleeves-hud-panel` glass (high-contrast variant included);
  sub-44px HUD buttons (min-h-7/8/10, h-6) raised to the 44px floor;
  WorldMap tab buttons 40→44px.
- `LoadingScreen` now surfaces `bootDiagnostics` preflight
  (warn/fail only, never gates startup) — module was orphaned.
- Checks: `npm run check:route-planner` (24 checks).

## 2D mirror
- `planZoneRoute` BFS over the server worldMap exit graph in
  `public/src/map-presentation.js`; Map page Route Planner section
  (44px select, leg rows, tower locks reported never bypassed).
- Universal `--sleeves-*` tokens mirrored into `public/index.html`
  `:root` (same values as Three.js `universalUi.ts`).
- Tests: `test/route-planner.test.js` (5 tests).

Canon held both games: Blueprint A, Dark = Darkness-spirit identity
(domain null), Cipher never a destination and only after first tower.

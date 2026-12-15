# Settlement service directory (2026-12-15, local only)

Mass-dev slice B (Three.js). Test-checked, **not playtested**.
No push/merge/publish/deploy/new branches.

## Gap closed

All 50 spoke-settlement buildings are enterable with grant-free
stations and the route planner walks you to a settlement, but no
surface answered "where is the nearest forge / infirmary / open shop,
what does it actually do, and how do I get there?" — the minimap only
plotted a generic £ per settlement.

## What landed

- `src/game/serviceDirectory.ts` (new, pure): derives all 50 services
  from `sharedWorldDesign.WORLD_PLACEMENTS` + `atlasMirror`
  settlements (centre-ring placements excluded — not in the 50
  enterable buildings, so no centre service is claimed). Per-kind
  glyph/station/detail metadata, shop keeper names + 7:00–21:00 hours,
  `settlementServiceDirectory` (nearest-first), `nearestService`
  (spoke-road route legs/ETAs via `routePlanner`, open-now only when
  an hour is supplied, `openOnly` skips shut shops),
  `filterServiceEntries` (text + kind, forged kinds fail closed),
  shared glyph+word legend. Guidance only: grants/unlocks/buys/heals
  nothing; shop trade stays in Shards, never credits.
- `WorldMapModal` atlas tab: "Settlement services — nearest first"
  section — 44px kind filter chips, 44px search, nearest-service
  banner with route legs + pin-to-settlement (existing route-pin /
  minimap guidance), per-settlement cards with pin buttons. Atlas
  nav-region buttons raised 36px → 44px (`min-h-11 min-w-11`); no
  `min-h-9` controls remain in the World Map.
- Checks: `npm run check:service-directory` (39 checks), including
  parity guards against `blueprintWorld` (enterable placement ids,
  `BLUEPRINT_MARKER_LEGEND` glyphs, `WORLD_POLISH.shopHours`, keeper
  names) so the directory cannot drift from the world.

## Canon / gates

Blueprint A (settlements r2,300, disc r4,600); Dark services carry
`domain: null` (Darkness-spirit identity, not a domain); Cipher never
appears; credits never paid balance. Merge/publish remains
Ashley + Valerie gated. Open/closed is only claimed when a caller
supplies the world hour — the World Map has no hour in its props, so
it shows trading hours without claiming open-now.

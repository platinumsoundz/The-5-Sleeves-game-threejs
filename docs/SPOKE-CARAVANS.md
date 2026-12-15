# Spoke Relief Caravans (shared 3D + Three.js expansion)

Local only; no push/merge/publish without Ashley + Valerie approval.
Test-checked, not playtested; not yet wired into scene/minimap UI.

- Five relief caravans run the Blueprint A spoke roads Centre ->
  spoke settlement (r2300) on a deterministic daily schedule
  (departure 06/08/10/12/14, 5h journey, 8-12 crates), identical in
  both games for the same day index.
- `caravanAt(day, spoke, hour, hazards)` gives state
  (scheduled/en-route/arrived/held) and road position for minimap /
  world markers. Hazard severity 2 = escort-welcome, 3+ =
  shelter-hold at the Centre (wire to existing disaster/weather
  severity; no duplicate weather system).
- Aid evaluation recomputes crate counts from the schedule
  (forged-safe); rewards are display-only titles in a device-local
  ledger (`five-sleeves.spoke-caravans.v1`), one delivery per spoke
  per day. No credits, XP, items or Sleeve power.
- Canon: four domains only; Dark route domain is null (region, not
  a domain); Cipher is not a route/cargo/escort. Supplies help
  settlements endure — they stabilise, never fix/reset the world.
- 3D: `src/spoke-caravans.js` + `test/spoke-caravans.test.js`.
  Three.js: `src/game/spokeCaravans.ts` +
  `scripts/check-spoke-caravans.mjs` (day-7 schedule pinned equal).

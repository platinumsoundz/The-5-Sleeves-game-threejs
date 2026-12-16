# Handover systems integration — Three.js (local only)

Gate: **no push/merge/publish without Ashley + Valerie.** Reference:
`platinumsoundz/The-5-Sleeves-3D @ port/platinum-designs`
`docs/HANDOVER_2026-12-14.md` and `platinum-port/{navigation-map,
travel-tuning,sleeve-screen,dev-tools,media,transitions,host-adapter}.js`
(scaffolds there, not host-wired/playtested). This local build has no direct
port branch; systems were mirrored into existing owners, not duplicated.

## Reference vs local (before)

| System | Reference branch | Local threejs before | Now |
|---|---|---|---|
| Blueprint A | disc r4600, settlements r2300, towers r3700, bearings 0/72/144/216/288 | `atlasMirror.ts` already exact (rounded locked integers, e.g. Water settlement 2188,-711 vs polar 2187.4,-710.7) + Minimap/WorldMap display-only | reused as coordinate owner |
| Navigation | 17 waypoints, disc/region/player views, guidance, edge, route, hooks; no image param | markers only, no waypoint/guidance logic | `handoverSystems.ts` + Sleeve Navigation panel |
| Travel | foot/mount/car/boat tuning, stamina, fast travel gated first tower + discovery/stabilised, cost/cooldown/channel, server-authoritative request | candidate-only `planFastTravel`, locked destinations | tuning/times/stamina/fuel + `evaluateFastTravel` decision-only; execution host callback required, not wired |
| Sleeve Screen | 16:10 tablet, apps, Developer/Media internal panels, live stats, close button | none (separate modals) | `SleeveScreen.tsx` lazy, Slash key + story button; apps delegate to existing Map/Shop/Skills/Settings owners |
| Developer Settings | host-auth gated, hidden not disabled, confirm+debounce, sendDevCommand server intent, not-wired honesty | none | pure registry in `handoverSystems.ts`; local host has no auth so app is absent |
| Media | radio/gallery/video, concept blocked from runtime, PA-ID src null / 0 playable there | ahead: hash-pinned Sakura Haze/Darkness Awaits/KungFu (fighting/arena/boss-rush/raid, synth load-failure fallback), Unity backgrounds, Studioz startup video | catalogue derived from `presentation.ts` (no second list); radio plays via existing `audio.ts` owner |
| Transitions | real-scene fade/zoom/blur presets/routes, reduced motion | startup overlay + 450ms mode veil only | presets/routes/plans; App veil is route-aware, Sleeve open carries plan; full DOM zoom/blur animation not applied to canvas |
| Host wiring | `host-adapter.js` maps existing systems, unwired stays unwired | App/engine callbacks scattered | `createHandoverHost()` inert by default; auth/server/engine callbacks are the prep seam |

## Canon guards

Blueprint A locked; 4 domains Wind/Water/Earth/Fire; Dark region/identity
not a domain; Ajaye blue Sleeve LEFT forearm only; Cipher terminal/logs
gated until first tower stabilised (boot logs are REBIND); Rebind
stabilises, does not fix. Atlas guidance plans from Training Yard centre —
playable Sector 01 coordinates (±68) are never plotted as atlas coords.

## Verify

```sh
node scripts/check-handover-systems.mjs
npm run lint
npm run build
```

## Caveats / host steps still needed

- Not playtested in browser/device in this pass; build/lint + node harness only.
- Fast travel never executes locally (no atlas-scale traversal/streaming in
  the sector host); a server/host must validate discovery, cash, cooldown,
  party consent and origin, then execute.
- Developer Settings needs real host auth/session (+ server re-check in MP);
  deliberately no URL/localStorage/console unlock.
- Travel numbers are reference proposals pending Valerie/Ashley + playtest.
- Settlement proper names, first-tower order beyond Wind/Tower 01, terrain
  heightfield, interiors, other-region dressing: unchanged gaps.

# Terrain Water/Lava + Dressed Interiors (local source)

Local-only slice. Merge/publish/deploy needs Ashley + Valerie
approval. Blueprint A anchors are untouched: the story world is a
420-unit diorama of the locked disc (r4600, settlements r2300 on
Wind 0 / Water 72 / Earth 144 / Fire 216 / Dark 288, towers r3700 —
`src/game/atlasMirror.ts`). Dark is a region/identity, not a domain;
Cipher is a holographic presence, never domain/selectable/enemy.

## Terrain (`src/game/terrainWaterLava.ts`)

- **Heightfield**: `terrainHeightAt` = the incumbent hills formula
  verbatim (`baseHeightAt`, flat centre r≤62) minus two smooth basin
  depressions outside the centre. `worldBuilder.groundHeightAt`
  delegates to it, so terrain mesh, placement and controller share
  one height function. `buildHeightfield`/`sampleHeightfield` bake a
  113×113 collision grid with bilinear sampling.
- **Tide Lake** toward the Water bearing (72°): animated shader water
  (Unity cyan/deep-blue, ripple + sparkle + foam edge), swimmable
  centre, slow factor 0.55, never damages.
- **Ember Caldera** toward the Fire bearing (216°): animated shader
  lava (crust cells, flowing melt, hot spots), hazard data
  12 HP/s + slow 0.7 for the host.
- **Collision data**: `terrainSurfaceAt(x, z)` → kind/ground/surface/
  depth/slow/damage/swimmable; `resolveTerrainFloorY` → swim surface
  in deep water, lava crust, terrain elsewhere.

### Host wiring

Done: surfaces are added to the story group in `buildWorlds`,
`WorldHandles` exposes `terrainSurfaces`, `terrainSurfaceAt`,
`interiors`, `updateTerrain`, and the engine ambient loop animates
the materials every frame.

Flagged, not wired: applying slow/damage/swim to the player in the
controller. That is a balance change — when approved, query
`world.terrainSurfaceAt(controller.position.x, .z)` in the story
update and scale movement / apply damage over time / clamp to
`resolveTerrainFloorY`.

## Interiors (`src/game/interiors.ts`)

- **Sanctum Dojo** (origin 0,-152) and **Guild Lodge** (148,112):
  layout data (room, furniture rows naming the shared
  `sprites25d` dressing, spawn/exit) plus a builder producing walls
  with a doorway gap, circuit trim, roof beams, four domain-colour
  banners, dressed furniture and `PlatformBox` colliders.
- Done: built into the story group by `buildWorlds`, colliders merged
  into the world collider list — real walkable rooms.
- Flagged, not wired: doorway entry/exit triggers (spawn/exit points
  are on each `BuiltInterior`), NPC placement, any reward — interiors
  grant nothing; rewards stay display-only elsewhere.
- These 12 rooms are annexes beside their anchors. The settlement
  buildings themselves were all solid scenery until 2026-12-15, when
  the Wind Inn became the first enterable in place, followed by the
  Water Inn, the Earth Inn, the Fire Inn and then the Dark-region
  Inn, then the Wind Forge workshop, the Wind Infirmary
  treatment room, the Wind Archive reading room, the Wind Guild
  Lodge hall, the Wind Sleeve Atelier fitting room, the Wind
  Stable, both Wind Houses, the Wind Shop, then the Water Forge,
  Water Infirmary, Water Archive, Water Guild Lodge, Water Sleeve
  Atelier, Water Stable, both Water Houses, the Water Shop, then the
  whole Earth ring — Forge, Infirmary, Archive, Guild Lodge, Sleeve
  Atelier, Stable, both Houses and Shop, then the whole Fire ring
  and Dark-region ring in the same order (50/50, all five rings
  complete;
  Dark is a
  Darkness-spirit region, not a domain, and all its handles/markers
  carry `domain: null` with labels saying so; hollow walls, furnished, wired hearth
  cooking / forge workbench / infirmary treatment / archive
  Codex-reading / lodge bundled-notice / atelier armour-summary /
  stable mounts / house home-base / shop counter-catalogue prompts, indoor
  disaster shelter + map markers; see `docs/BLUEPRINT-WORLD.md`
  building enterability audit).
  No settlement building remains solid scenery. Each tower shaft
  also has an enterable ground-floor staging room in place
  (segmented ring wall, real doorway, furnished plinth/benches,
  grant-free staging prompt, disaster shelter) and a hollow upper
  shaft: central spiral stair (42 treads) past three furnished
  landings per tower with grant-free height-gated lectern prompts
  (`scripts/check-tower-ascent.mjs` drives the real controller up
  and down). The crown hatch/crystal above the top landing stays
  sealed and story-gated — do not describe the crystal as
  reachable or stabilisable from inside.

## Checks

`node scripts/check-terrain-interiors.mjs` (esbuild-bundled module
assertions, no WebGL) plus `npx tsc -b` and `npm run build`.

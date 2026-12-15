# Blueprint A World Scene (local source)

Local-only. Merge/publish/deploy and enabling travel/gameplay rewards
stay gated on Ashley + Valerie. Test-checked is not playtested.

The locked r4600 disc (`docs/BLUEPRINT-A-ATLAS.md`) is now built in
the story world at diorama scale **r150** (settlements r75, towers
r~121; `atlasToDiorama` in `src/game/atlasMirror.ts`, the single
projection every consumer shares). The incumbent Sector 01 diorama
(Training Yard centre, parkour, terrain/water/lava, dojo/lodge) is
kept; `src/game/blueprintWorld.ts` layers the full disc around it and
`worldBuilder` merges its colliders and exposes it as
`WorldHandles.blueprint` (+ `updateBlueprint`, called from the engine
ambient loop).

## What's built

- **Landscape**: five sector tint wedges, settlement/tower rings,
  glowing disc rim, ocean annulus beyond the rim (terrain water
  shader; hills poke through as coastline), distant hill ring, rim
  cliffs, instanced forest belts per sector (~200 trees, clear of
  roads/dungeons/camps; Dark grey, Fire sparse).
- **Roads**: five terrain-following spoke ribbons centre → settlement
  → tower → rim, domain-colour edge glow, lamp posts, waystones.
  No ring road, per Blueprint A.
- **Settlements (5)**: plaza platform, fountain, banner poles, and
  the 21 shared-design placements per spoke built procedurally —
  10 buildings (house/shop/forge/infirmary/archive/lodge/atelier/
  inn/stable) with roofs/doors/lit windows/banners, props
  (lamp/well/notice-board/gate/campfire/bridge), colliders.
- **Towers (5)**: terrace, shaft, battlements, circuit trim, door
  facing the road, animated crystal + beam + orbit ring.
- **Environment features (all shared env items, procedural)**:
  Wind cliff/cloud-bank/windmill (rotating blades)/sky-arch/
  gale-pines; Water lake/river (lake → dock → ocean ribbon)/
  waterfall + plunge pool/dock/reed-bed; Earth mountain + snowcap/
  cave/stone-circle/quarry/pine-forest; Fire volcano + crater lava +
  lava flow/lava-pool/obsidian-spires/hot-spring + steam/ash-dunes;
  Dark ruins/mist-bank/dead-trees/broken-arch/cipher-obelisk
  (inert scenery). Water/lava reuse `terrainWaterLava` shaders.
- **Region dressing (all 5 spokes)**: `regionDressing.ts` now covers
  Wind → Water → Earth → Fire → Dark (60 placements, 15 enemy
  markers, 15 quest previews); placements render as sprite
  billboards in scene, villagers stand at plazas, enemy markers are
  dormant guardian markers (`spawns: false`).
- **Interiors (12)**: dojo + lodge, one enterable hall per settlement
  and one chamber per tower (`interiors.ts`, annexed beside their
  anchors, colliders merged).
- **Building enterability audit (2026-12-15)**: **6/50** settlement
  buildings are enterable **in place** — the **Wind Inn**
  (`wind-inn-7`), the **Water Inn** (`water-inn-7`), the
  **Earth Inn** (`earth-inn-7`), the **Fire Inn**
  (`fire-inn-7`), the **Dark Settlement Inn** (`dark-inn-7`;
  Dark is a Darkness-spirit region, never a domain — its handle and
  map marker carry `domain: null`) and the **Wind Forge**
  (`wind-forge-2`, first non-inn). Inns keep the same
  4.2×3.8×3.6m footprint as every inn; the forge keeps its
  4.2×3.8×2.9m forge footprint. Each has hollow 0.3m walls, a real
  1.4×2.2m doorway with lintel/threshold/open leaf, floor +
  ceiling/beams under the existing roof, and a furnished interior
  (inn: hearth with fire, table, bed, shelf, lamp, rug; forge:
  anvil + coals, workbench, quench barrel, tool rack, lamp, rug)
  with colliders merged into the world list. The other **44** buildings are still
  solid scenery boxes with a painted door decal, and all 5 tower
  shafts are solid cylinders with a door decal — the 12 rooms above
  are annexes beside their anchors, not interiors of those buildings.
  `world.enterableBuildings` exposes entry/interior spawn/exit on the
  doorway axis; entry and exit are a straight walk (no
  trigger/teleport), verified by swept collider checks at the 0.42m
  player radius in `validateBlueprintWorld` and
  `scripts/check-blueprint-world.mjs`.
- **Inn hearth cooking (wired)**: inside any of the five inns, near the fire, a
  proximity prompt + [E] (`src/game/hearthCooking.ts`, engine
  prompt/interact) fronts the existing field-tools chain end to end —
  catch raw fish at a pond/spring ([0], rod + optional bait), cook
  one at the hearth via `fieldTools.cookFish` (Field Cook Kit still
  required; the hearth grants and waives nothing, lowest-rarity fish
  cooked first), then eat the Cooked Fish (+55 hunger, [E] at the
  hearth or in the shop [B]) or sell it in the shop [B] for Shards.
  Empty-handed / no-kit states show guidance instead of cooking; the
  prompt never fires from outside or through a wall. Each inn sits in
  its settlement safe zone, counts as disaster shelter while the
  player is indoors (engine `sheltered` indoors check; outside the
  door does not), and carries an `inn` map marker
  (`blueprintWorldMarkers`, 37 markers total). No innkeeper or
  rest/sleep service is wired, and credits never convert to paid
  balance.
- **Forge workbench (wired)**: inside the Wind Forge, near the bench,
  a proximity prompt + [E] (`src/game/forgeWorkbench.ts`, engine
  prompt/interact) fronts the existing crafting systems — it reports
  which `crafting.ts` `CRAFT_RECIPES` the carried materials can
  already make (`canCraft`, single-sourced) and points at the
  shop/workbench [B], where the player chooses a recipe and
  `craftItem`/`craftGathering` consume the materials. The workbench
  grants and waives nothing, never auto-crafts, and never touches
  credits/paid balance (Shards are in-game only). The prompt never
  fires from outside or through a wall; the forge sits in the Wind
  settlement safe zone, counts as disaster shelter while indoors,
  and carries a `forge` map marker. No smith NPC or repair/upgrade
  service is wired. Converting the remaining 44 buildings / tower
  shafts is future work, one verified shell at a time.
- **Caves/dungeons (5, enterable)**: Galehowl Cave, Tideworn
  Grotto, Basalt Deep Cave, Embervein Dungeon, Mistbound Hollow —
  rock mouth + torches, walled chamber with doorway, stalactites,
  braziers, **2 loot chests** each (canon item ids, `grants: false`),
  **3 dormant guardians** each (stats + telegraphs, `spawns: false`),
  and a **crystal-order puzzle** each (pure `pressPuzzleSwitch`
  logic: solution solves, wrong press resets, forged ids ignored).
- **Enemy camps (5)**: palisade ring with gate gap, 3 tents,
  watchtower, campfire, banners, crates, 3 guards, 1 loot chest.
- **Friendly safe zones (6)**: Training Yard + every settlement,
  green rings in scene, `safeZoneAt(x, z)` query with host rules
  (no combat / heal / aggro blocked) as data.
- **NPC shops (5)**: keeper (villager sprite) + stall + goods in
  front of each settlement shop building, stocking existing canon
  `SHOP_ITEMS` ids; `purchasesWired: false` — no economy wiring.

## Canon / gates held

Domains are Wind/Water/Earth/Fire only; every Dark entry carries
`domain: null`; Cipher has no region/shop/dungeon (obelisk is inert
scenery). Nothing grants currency/items/XP, no guardian is a live
hostile, no purchase/save/unlock/travel behaviour changed. Player
clamp (r82) still bounds on-foot reach to settlements; towers,
dungeons and camps beyond it are host-wiring prep until traversal
is approved and playtested.

## Checks

```sh
node scripts/check-blueprint-world.mjs   # scene build + data assertions
node scripts/check-hearth-cooking.mjs    # hearth prompt/cook/eat/sell chain
node scripts/check-forge-workbench.mjs   # forge workbench prompt/craft guidance
node scripts/check-map-world.mjs         # projection/grading/passability
node scripts/check-terrain-interiors.mjs
npm run build && npm run lint
```

## Map/world refinement (local)

- **Terrain grading** (`terrainWaterLava.ts`): flat pads under
  settlements/towers/halls/tower chambers/dungeon chambers+camps
  (sharpened weighted-average blend, basins win over grading) and
  road corridors levelled across their width. Flat centre and
  locked anchors untouched. Terrain mesh is 210 segments so the
  drawn surface tracks the walked height (~0.12 in the reachable
  disc).
- **Settlement layout**: shared-design building offsets expand
  2.8x in the diorama scene (ring ~13.7, doors face the plaza,
  5-unit road clearance; props 3.4). Atlas placements unchanged.
  Plaza/terrace tops sit flush with their pads; safe-zone radius
  16 with a terrain-draped ring. Halls annex 25 across from the
  settlement, tower chambers 22 across from the tower, doorways
  rotated to face their anchor (`interiors.ts` rotation support,
  segmented rotated-wall colliders).
- **Paths/collisions**: road waypoints every 2.5 units; bridges
  aligned with the spoke (deck flush, rails collide); waystone
  collider matches its mesh; camp palisade stakes collide (gate
  gap is the way in); peaks/arches/trees/lamps block without
  becoming climbable walls (`PlatformBox.climbable: false`);
  controller substeps movement (no dash tunnelling), steps up
  low lips, snaps down slopes, and resolves floor height at the
  final position. Road centrelines are clear except the fountain
  and tower shafts they lead to.
- **Maps** (`src/game/mapProjection.ts`): one projection for
  radar, tactical map and disc inset. Tactical map is square
  +/-84 (one x/z scale, settlements on-map, true road/safe-ring
  extents, spoke roads + settlement markers); radar shows
  settlements (rim-clamped), med-pods and cover; the disc inset
  and atlas plot the player at diorama scale, so the dot sits on
  a settlement marker when standing there.
- **Performance**: shared materials/geometries in the blueprint
  scene (~1,700 meshes, ~163 materials, ~815 geometries, shadow
  casters ~348); sector tints/rings/lake/camp ground are
  terrain-draped instead of flat discs buried by the hills.

Checks: `node scripts/check-map-world.mjs` (104 checks incl.
controller-simulated doorway/gate/road walks) alongside the
blueprint/terrain checks below.

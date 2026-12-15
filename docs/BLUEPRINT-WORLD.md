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
- **Towers (5)**: terrace, shaft, battlements, circuit trim, real
  doorway facing the road into an enterable ground-floor staging
  room (below), animated crystal + beam + orbit ring.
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
- **Building enterability audit (2026-12-15)**: **50/50** settlement
  buildings are enterable **in place** — the **Wind Inn**
  (`wind-inn-7`), the **Water Inn** (`water-inn-7`), the
  **Earth Inn** (`earth-inn-7`), the **Fire Inn**
  (`fire-inn-7`), the **Dark Settlement Inn** (`dark-inn-7`;
  Dark is a Darkness-spirit region, never a domain — its handle and
  map marker carry `domain: null`), the **Wind Forge**
  (`wind-forge-2`, first non-inn) and the **Wind Infirmary**
  (`wind-infirmary-3`, next Wind placement after the forge) and the
  **Wind Archive** (`wind-archive-4`, next Wind placement after the
  infirmary), the **Wind Guild Lodge** (`wind-lodge-5`, next after
  the archive), the **Wind Sleeve Atelier** (`wind-atelier-6`,
  next after the lodge), the **Wind Stable** (`wind-stable-8`,
  next Wind placement after the inn in ring order), the **Wind
  House** (`wind-house-9`, next after the stable), the **second
  Wind House** (`wind-house-0`, distinct id/label/ledger station so
  the two Wind houses never collide) and the **Wind Shop**
  (`wind-shop-1`, completing the Wind ring — all 10 Wind buildings
  are now enterable), the **Water Forge** (`water-forge-2`), the
  **Water Infirmary** (`water-infirmary-3`), the **Water Archive**
  (`water-archive-4`), the **Water Guild Lodge**
  (`water-lodge-5`), the **Water Sleeve Atelier**
  (`water-atelier-6`) and the **Water Stable** (`water-stable-8`;
  -7 is the Water Inn, already enterable — continuing the Water
  ring in the same order as Wind; same forge/infirmary/archive/
  lodge/atelier/stable shells, furniture and grant-free
  workbench/treatment/reading/notice/fitting/tack-rack stations
  fronting the existing crafting recipes, carried-treatment
  consumables, Codex, bundled developer notices, armour/
  accessories summary and mounts system — no smith, medic,
  archivist, lodgekeeper, tailor or stablehand NPC, no new
  currency/loot). Inns and the
  archives keep the same 4.2×3.8×3.6m footprint; the forge,
  infirmary, lodge, atelier, houses and shop keep their 4.2×3.8×2.9m
  footprints; the stable keeps its wider shared 5.2×3.8×2.9m
  footprint. Each has hollow
  0.3m walls, a real doorway with lintel/threshold/open leaf
  (1.4×2.2m; the infirmary, archive, atelier, stable, houses and shop have 1.6m double
  doorways — their diagonal placements mean rotated AABB wall
  colliders narrow a 1.4m doorway below player clearance on the
  swept path), floor +
  ceiling/beams under the existing roof, and a furnished interior
  (inn: hearth with fire, table, bed, shelf, lamp, rug; forge:
  anvil + coals, workbench, quench barrel, tool rack, lamp, rug;
  infirmary: treatment bed, medicine cabinet, cot, supply shelf,
  lamp, rug; archive: reading desk, bookshelf, scroll rack, archive
  shelf, lamp, rug; lodge: notice board, long table, bench row,
  trophy shelf, lamp, rug; atelier: fitting stand, armour rack,
  cloth rack, dye shelf, lamp, rug; stable: tack rack, stall
  divider, hay bale, feed shelf, lamp, straw mat; house: household
  ledger, dining table, bed, pantry shelf, lamp, rug; shop:
  counter, goods shelf, crate stack, stock shelf, lamp, rug) with
  colliders merged into the
  world list. The archive reading desk
  (`src/game/archiveReading.ts`) fronts the existing Codex
  (`presentation.CODEX`) — [E] reads entries in order,
  grants/unlocks nothing. The lodge notice board
  (`src/game/lodgeNotices.ts`) fronts the existing bundled
  developer notices (`socialDaily.DEVELOPER_NOTICES`, `live: false`)
  — [E] reads them in order, grants/sends nothing, not a live feed.
  The atelier fitting stand (`src/game/atelierFitting.ts`) fronts
  the existing armour/accessories summary
  (`armourAccessories.armourSummary`) — [E] reports owned/worn and
  points at the Armoury panel, grants/equips/buys/sells nothing.
  The stable tack rack (`src/game/stableMounts.ts`) fronts the
  existing mounts system (`mounts.ts` catalogue/unlocks, engine
  `[,]` summon) — [E] reports the selected mount/stamina or first
  unlock requirement, grants/unlocks/selects/summons nothing. The
  house household ledger (`src/game/houseLedger.ts`) fronts the
  existing home-base/base-building state (`homeBase.ts` +
  `baseBuilding.baseSummary`) — [E] reports placed/claimed and
  points at Home Base, claims/builds/stores/grants nothing (the
  settlement house is not the player's claimed plot; both Wind
  houses share that ledger). The shop counter
  (`src/game/shopCounter.ts`) fronts the existing canon catalogue
  (`canon.SHOP_ITEMS`, Shard prices, `engine.buyShopItem`) — [E]
  reports the carried Shard balance and what it affords and points
  at the shop [B] to buy/sell; the counter buys/sells/grants
  nothing, invents no currency/inventory, Shards never convert to
  credits/paid balance; the keeper stall outside sells canon stock
  in hours via `liveStations.ts` (`purchasesWired: true`). The
  **Earth ring** then followed in the same order (`earth-forge-2`,
  `earth-infirmary-3`, `earth-archive-4`, `earth-lodge-5`,
  `earth-atelier-6`, `earth-stable-8`, `earth-house-9`,
  `earth-house-0`, `earth-shop-1`; the Earth Inn was already
  enterable) with the same furnished shells and grant-free stations
  (`grants: false`), completing Wind + Water + Earth rings at
  32/50. The **Fire ring** (`fire-forge-2`, `fire-infirmary-3`,
  `fire-archive-4`, `fire-lodge-5`, `fire-atelier-6`,
  `fire-stable-8`, `fire-house-9`, `fire-house-0`, `fire-shop-1`)
  and the **Dark-region ring** (`dark-forge-2`, `dark-infirmary-3`,
  `dark-archive-4`, `dark-lodge-5`, `dark-atelier-6`,
  `dark-stable-8`, `dark-house-9`, `dark-house-0`, `dark-shop-1`;
  Dark is a Darkness-spirit region — every handle/marker carries
  `domain: null`, labels say so, never selectable/a domain) then
  followed in the same order, completing **all five rings at
  50/50** — no settlement building remains solid scenery or keeps
  a painted door decal. Each carries its map marker (81 markers
  total) and counts as disaster shelter while indoors, with the
  same grant-free prompt-wired station per kind (hearth cooking /
  forge workbench / infirmary treatment / archive Codex / lodge
  notices / atelier fitting / stable mounts / house ledger / shop
  counter; prompts render Tap / controller glyph / [E] via the
  universal HUD prompt). The 12 rooms above are annexes beside
  their anchors, not interiors of those buildings.
- **Towers (5, enterable ground floor + upper landings)**: each
  shaft's base is a 12-segment ring wall with a real 1.6×2.4m
  doorway (lintel/threshold/open leaf) facing the road, floor
  disc, and furnished staging (plinth + shard, two benches, lamp,
  rug) with colliders; swept entry path verified clear at the
  0.42m player radius. The upper shaft is hollow: a continuous
  central spiral stair (42 treads, 0.236m rise — walkable with
  the controller's 0.45m step-up, no jump/climb/glide needed)
  climbs past three furnished annulus landings per tower
  (harmonic / watch / crown at +3.6/+6.9/+10.2m; lectern, bench,
  shelf, lamp, rug each). Treads, landing floors and ring walls
  are InstancedMeshes (one draw call per part per tower, interior
  parts cast no shadow) with individual colliders tuned so
  rotated AABBs neither eat the annulus walkway nor block stair
  headroom — `scripts/check-tower-ascent.mjs` drives the real
  controller up and down all five towers. Staging/landing
  prompts + [E] (Tap / controller glyph via the universal HUD
  prompt) are height-gated to their own floor and grant/
  stabilise nothing (`grants: false`); indoors (any floor, not
  the roof) counts as disaster shelter. The **crown hatch above
  the top landing stays sealed** — the crystal is story-gated
  (warden / host approval), so no stabilisation, loot or Cipher
  access is granted or claimed; Rebind stabilises, never fixes.
  Dark tower landings carry `domain: null` (Darkness-spirit
  region, never selectable). Test-checked, not playtested.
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
  (`blueprintWorldMarkers`, 81 markers total). No innkeeper or
  rest/sleep service is wired, and credits never convert to paid
  balance.
- **Forge workbench (wired)**: inside the Wind or Water Forge, near the bench,
  a proximity prompt + [E] (`src/game/forgeWorkbench.ts`, engine
  prompt/interact) fronts the existing crafting systems — it reports
  which `crafting.ts` `CRAFT_RECIPES` the carried materials can
  already make (`canCraft`, single-sourced) and points at the
  shop/workbench [B], where the player chooses a recipe and
  `craftItem`/`craftGathering` consume the materials. The workbench
  grants and waives nothing, never auto-crafts, and never touches
  credits/paid balance (Shards are in-game only). The prompt never
  fires from outside or through a wall; each forge sits in its
  settlement safe zone, counts as disaster shelter while indoors,
  and carries a `forge` map marker. No smith NPC or repair/upgrade
  service is wired.
- **Infirmary treatment (wired)**: inside the Wind or Water Infirmary, near
  the treatment bed, a proximity prompt + [E]
  (`src/game/infirmaryTreatment.ts`, engine prompt/interact) fronts
  the existing carried-treatment systems — when hurt with a med
  pack carried, [E] uses one through the engine's existing
  `useConsumable('med')` (+55 HP, item consumed, exactly as [H]);
  otherwise it guides to the carried trauma kit [6] / antidote [N]
  or to buying/crafting treatment in the shop/workbench [B]. The
  infirmary grants no free heal, waives no item cost, and never
  touches credits/paid balance. The prompt never fires from
  outside or through a wall; each infirmary sits in its settlement
  safe zone, counts as disaster shelter while indoors,
  and carries an `infirmary` map marker. No medic NPC or
  rest/cure service is wired. All 50 buildings, all 5 tower
  ground floors and all 15 tower upper landings are now
  enterable in place (above); only the sealed crown hatches /
  crystals remain unenterable, by story design.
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
  green rings in scene, `safeZoneAt(x, z)` query; engine/AI enforce
  the rules live (slow heal, enemy aggro + strikes blocked, entering
  records fast-travel discovery — `liveStations.ts`).
- **NPC shops (5)**: keeper (villager sprite) + stall + goods in
  front of each settlement shop building, stocking existing canon
  `SHOP_ITEMS` ids; `purchasesWired: true` — [E] at the keeper buys
  the first affordable unowned stock item at canon Shard price inside
  shop hours, executed by `engine.buyShopItem` (Shards never credits). The Wind Shop building itself is enterable (above);
  its counter fronts the existing shop [B] catalogue and
  buys/sells/grants nothing.

## Canon / gates held

Domains are Wind/Water/Earth/Fire only; every Dark entry carries
`domain: null`; Cipher has no region/shop/dungeon (obelisk is inert
scenery) and stays non-playable, present only after the first tower.
Live stations (2026-12-15, `liveStations.ts`): dungeon crystal order
unseals the main hoard, side/camp caches grant canon items exactly
once (camp spoils locked while hostiles hold the ring), keeper stalls
sell in hours, safe zones heal/block aggro/record discovery, and
fast travel executes from the World Map under the handover judge
(first tower, discovered destination, settlement origin, no combat,
Shard fare). Guardian markers still never spawn (`spawns: false`).
Not playtested; merge/publish still Ashley + Valerie gated.

## Checks

```sh
node scripts/check-blueprint-world.mjs   # scene build + data assertions
node scripts/check-hearth-cooking.mjs    # hearth prompt/cook/eat/sell chain
node scripts/check-forge-workbench.mjs   # forge workbench prompt/craft guidance
node scripts/check-infirmary-treatment.mjs # infirmary treatment prompt/consumables
node scripts/check-archive-reading.mjs   # archive desk prompt/Codex
node scripts/check-lodge-notices.mjs     # lodge board prompt/bundled notices
node scripts/check-atelier-fitting.mjs   # atelier stand prompt/armour summary
node scripts/check-stable-house.mjs      # stable tack rack/mounts + house ledger/home base
node scripts/check-house-shop.mjs        # second house ledger + shop counter/catalogue
node scripts/check-tower-ascent.mjs      # spiral stair controller sim + landings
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
  and tower terraces they lead to (tower doorways face the road).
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

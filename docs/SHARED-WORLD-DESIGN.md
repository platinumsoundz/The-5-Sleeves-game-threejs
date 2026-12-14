# Shared World Design — Blueprint A (all games, same world)

LOCAL/BRANCHES ONLY — no merge/publish without Ashley approval + Valerie
go-ahead. Syntax-checked/tested is not playtested. Dark is a region, not a
domain (domains: Wind/Water/Earth/Fire). Cipher is not a domain or place.

One catalogue + one placement list, mirrored byte-for-design in 2D, 3D,
Three.js, Roblox and Fighting (stage/minimap presentation), so every world
is designed the same: disc r4600, centre + Training Yard (0,0), settlements
r2300, towers r3700, bearings Wind 0 / Water 72 / Earth 144 / Fire 216 /
Dark 288. The 2D game uses the same map/world design as the 3D games,
rendered 2.5D oblique with transparent PNG sprites.

## Catalogue (52 items, 124 placements)
- Buildings (enterable doorways): house, shop, forge, infirmary, archive,
  lodge, atelier, inn, stable, merchant hall — same ring around every
  settlement (centre + 5 spokes).
- Wind: cliffs, cloud banks, windmill, sky arch, gale pines.
- Water: lake, river, waterfall, dock, reed bed.
- Earth: mountain, cave (enterable), stone circle, quarry, pine forest.
- Fire: volcano, lava pool, obsidian spire, hot spring, ash dunes.
- Dark: ruins, mist banks, dead trees, broken arch, Cipher obelisk.
- Centre: plaza fountain, Training Yard, market stalls, banner poles,
  sakura grove.
- Props: bridge, lamp post, bench, crates, barrel, fence, well, campfire,
  notice board, gate, statue, garden.

## Per-game files
- 2D: `public/src/shared-world-design.js` + sprites in
  `public/assets/sprites25d/` (code-generated transparent PNGs).
- 3D: `src/shared-world-design.js` (placement data for scene dressing).
- Three.js: `src/game/sharedWorldDesign.ts`.
- Roblox: `src/shared/SharedWorldDesign.luau` (`Applied=false`, zero
  invented asset IDs; Studio scan of live place first).
- Fighting: `src/shared-world-design.js` (stage/minimap dressing data).

Placements are design data only: they grant nothing, spawn nothing and do
not change saves/economy. Host wiring + playtest per game is the next step.
Region dressing Water -> Earth -> Fire -> Dark is now display-wired in
Three.js (`src/game/regionDressing.ts` + World Map cards/dots, see
`docs/REGION-DRESSING.md`): 12 extra placements, 3 enemy markers and 3
locked quest previews per region, still spawning/granting nothing.

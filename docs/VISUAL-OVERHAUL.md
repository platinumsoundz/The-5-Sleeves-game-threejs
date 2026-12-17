# Visual overhaul slice (2026-12-17)

Original, licence-safe, procedural only — no downloaded assets, no
copied code. Shared design with the legacy 3D game
(`src/visual-overhaul.js` mirrors `src/game/visualOverhaul.ts`).

## What changed

- **Character** (`characterBuilder.ts`): face from shared `FACE_LAYOUT`
  (eye white/iris/pupil, brows, nose + bridge, mouth + lower lip, ears,
  jaw/cheek planes — legacy fighter parity), clothing trim (zip, chest
  pocket, hem, shoulder pads, belt/buckle/pouches, cuffs, knee pads,
  cargo pockets, ankle wraps, boot sole/toe, thumbs), PBR-ish material
  presets, and six named weapon sockets (right/left hand, back,
  hip-left/right, shoulder-left). Sleeve stays left-forearm only;
  wardrobe recolour still touches jacket material only.
- **Building kit** (`blueprintWorld.ts`): every settlement building
  gets ~83 trim pieces from `buildingKitPlan` — corner boards, wall
  battens, fascia/gutter/downpipes, foundation skirt, door frame +
  handle plate + lantern, framed/shuttered/mullioned windows on all
  four walls with sills/planters, sign board, crate/barrel props.
  Pieces instance by role + 75 m chunk (4,150 instances, 62 draw
  calls), distance-culled as detail, no colliders, doorway corridor
  untouched (all 50 buildings still enterable, swept paths clear).
- **PBR-ish surfaces** (`proceduralTextures.ts`): seeded canvas
  paintings now derive Sobel normal maps + roughness maps; walls and
  roofs use them instead of bump alone. Data maps stay linear.
- **Lighting/shadow tiers** (`visualOverhaul.shadowTierFor`): map size,
  extent, bias, caster policy per quality; mobile/splitscreen step
  down, software GL sheds the shadow map.
- **Instancing/LOD/density** (`densityBudgetFor`, `lodVisibleAt`,
  `instanceChunkPlan`): per-tier scatter/chunk/cull budgets, far/mid/
  near LOD bands, per-draw instance caps.
- **Weather region spread** (`regionWeatherAt` + engine front): a
  front starts in the player's region and spreads ring-by-ring over
  ~45 s with region bias (rain stronger over Water, thinner over
  Fire, fog thicker in the Dark region). Presentation only; Dark
  remains a Kael-only region, never a domain.
- **Post tiers + mobile governor** (`POST_TIERS`,
  `mobileGovernorPlan`): `GRAPHICS_PROFILES` now source from the
  shared tiers; the governor plan forces MSAA samples off on mobile,
  caps pixel ratio, and sheds grain → bloom → render-scale →
  shadow-map → detail-distance under frame/thermal/battery pressure.

## Verification

`npm run check:visual-overhaul` — 65/65 (incl. rig socket/mesh counts,
blueprint validation, kit instance/draw-call counts). Test-checked,
not playtested.

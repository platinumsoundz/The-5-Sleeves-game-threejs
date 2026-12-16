# Graphics upgrade — toward San Andreas richness (original assets only)

Goal: the *richness* of a PS2-era open-world city game — dense streets,
readable roads, layered vegetation, golden-hour light, haze — rebuilt
from our own procedural/original assets. No franchise assets, names,
vehicles, signage or map layout.

## Audit (2026-12-16, before this slice)

Already strong: ACES tone mapping, sRGB output, PMREM environment,
procedural sky dome (sun/moon/stars), FogExp2, PCF-soft shadows with
texel-snapped follow, day/night + weather atmosphere plan, instanced
trees/detail scatter/tower parts, distance culling with hysteresis,
shared material/geometry caches, quality tiers with pixel budgets and
an adaptive resolution governor, vertex-coloured terrain.

Gaps: no post-processing (flat highlights, no bloom/grade), flat
single-colour building walls/roofs, untextured roads, one-cone trees,
no clouds, studio IBL washing out sunlight, camera far fixed at 260.

## Implemented in this slice

- **Post pipeline** (`src/game/graphicsPost.ts`): RenderPass →
  UnrealBloom (restrained) → custom grade (saturation/contrast,
  warm highlights/cool shadows, vignette, subtle grain) → OutputPass,
  on a half-float target (4× MSAA on Sharp/Cinematic). Performance
  tier stays direct-render for phones/software GL. The FPS governor
  sheds bloom before it crushes resolution further; grain disables
  with reduced motion.
- **Cinematic (PC) quality tier**: 5.2M pixel budget, 64-unit shadow
  extent, 400 camera far, stronger bloom/grade. Selectable in
  Settings → FPS & Display. Auto-detect still never picks it.
- **Procedural textures** (`src/game/proceduralTextures.ts`, seeded,
  original): multi-scale ground detail + bump, asphalt with aggregate,
  cracks, worn edge lines and dashed centre line, plaster/stone wall
  courses with weather streaks, shingle roofs. Applied to terrain,
  spoke roads, sector highways, building walls and roofs.
- **Sky**: two-octave procedural cloud deck lit toward the sun and
  greyed by weather cloudiness, plus a horizon haze band so distant
  terrain melts into the sky.
- **Vegetation**: second narrower canopy tier per pine (one extra
  instanced draw), deterministic per-tree tint variation, trunk
  shadows.
- **Lighting**: environment IBL halved so sun/sky carry the scene.

## Roadmap (next slices, in impact order)

1. **Street dressing density**: instanced kerbs, pavements, crossings,
   signs (original Sleeve iconography), fences, crates/barrels,
   market stalls along settlement streets; chunked by distance cull.
2. **Building variety**: 3–4 facade/roof silhouettes per settlement,
   awnings/shutters/balconies, emissive window variation, rooftop
   props; merge static geometry per settlement (one draw per material).
3. **Vegetation LOD**: cross-plane impostors beyond ~90 units, grass
   blade instancing near camera only, wind sway in vertex shader.
4. **Characters**: cloth/hair material detail, rim-light tuning,
   foot IK on slopes, facial texture atlas from approved masters.
5. **Vehicles/mounts**: body panels, wheels with spokes, headlight
   cones at night (cheat vehicles stay cheat-only per canon).
6. **Water**: normal-scrolling shader, shore foam animation, sun
   glitter path; lava emissive pulse already partly present.
7. **Post extras (Cinematic only)**: GTAO/SSAO, depth of field in
   photo mode, motion blur off by default, LUT per region/time.
8. **Streaming/LOD system**: settlement/tower chunk load by radius,
   texture mip/anisotropy budgets per tier, draw-call counter in the
   perf HUD so regressions are visible.

## Performance rules

- Every tier keeps a pixel budget; the governor owns dynamic
  resolution and now sheds bloom first.
- New dressing must be instanced or merged and distance-culled;
  no per-prop materials.
- Phone (Balanced) target: stable 60 at 0.9 render scale on a
  Galaxy S23-class device; verify on device before claiming.

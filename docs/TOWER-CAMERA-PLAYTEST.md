# Tower camera — phone/controller playtest checklist

Status: **not playtested**. The shaft camera mitigation
(`src/game/towerCamera.ts`) is test-checked only:
`npm run check:tower-camera` drives deterministic ascent/descent
camera sims across all 5 towers (0 camera-in-collider faults in the
47k-pose sweep; the old generic camera faulted ~5.2k of those poses).
A real phone/controller pass is still required before claiming the
clipping is fixed. Record device, browser, FPS setting and camera
mode for every run; note any frame where the view enters a wall,
floor slab, stair core or the player model.

## What changed (what to look for)

- Inside a tower shaft the third-person camera distance caps at
  3.4m, pulls in before walls (no forced 0.9m minimum through the
  ring wall) and swings around the stair core instead of clipping.
- Damped camera movement is re-collided every frame in the shaft, so
  corner-cutting through wall/floor segments should not happen.
- Top-down 2.5D inside the shaft settles into a tight over-shoulder
  view instead of clipping the landing/roof slabs. This is expected,
  not a bug — judge whether it stays readable.
- First-person is unchanged: eye at the head. Facing a wall/core at
  point-blank range can still near-plane clip; note if it does.
- No wall fading (shared instanced materials); if pull-in feels too
  tight at landing edges, that is the trade-off to report.

## Setup

1. Phone (portrait and landscape) and, separately, a paired
   controller (Xbox/PlayStation/generic glyphs should match the pad).
2. Start story mode, third-person camera. Note the FPS/perf setting.
3. Travel to any tower (Wind is the reference; repeat spot-checks on
   Dark — domain: null, Darkness-spirit region — and one diagonal
   spoke, Earth or Fire, where wall AABBs intrude most).

## Steps (each tower, each input method)

1. **Enter**: walk through the doorway into the staging room.
   Expected: prompt shows `[E] … Staging Plinth` on keyboard,
   **Tap** wording on touch, controller glyph + label on pad —
   never glyph-only. Camera stays inside the room; no wall clip
   while turning a full 360° in place.
2. **Ascent**: climb the spiral stair slowly, then at sprint, to
   Harmonic (1), Watch (2) and Crown (3) landings. At each landing
   step off, walk to the outer wall, turn to face the wall, then
   face the lectern. Expected: camera pulls in/swings, never shows
   the outside of the shaft or the inside of a wall/slab; the
   `[E]`/Tap/glyph lectern prompt appears only on its own floor.
3. **Orbit stress**: on the stair between landings, hold movement
   and drag/stick-orbit the camera continuously for two full turns
   each direction; pinch/wheel zoom fully out (distance setting
   max) and repeat. Expected: view stays in the shaft, no flicker
   through treads/floors, no sudden 180° flips; note any swing that
   feels disorienting even if it does not clip.
4. **Pitch extremes**: look fully up and fully down on the stair
   and on the Crown landing under the sealed hatch. Expected: no
   roof/hatch clip; hatch stays sealed (no crystal/Cipher access,
   grants nothing).
5. **Camera modes**: press `V` (or the touch/controller camera
   toggle) to cycle first-person → top-down 2.5D → third-person
   while on a landing and again mid-stair. Expected: top-down
   settles tight over-shoulder in the shaft and returns to normal
   2.5D outside; first-person note point-blank clipping only.
6. **Descent**: walk back down the full spiral without jumping,
   camera trailing, then exit through the doorway. Expected: no
   clip on the way down; outside, camera distance eases back to
   the normal setting (no permanent tight camera).
7. **Perf**: watch FPS counter / frame hitches during steps 2–3,
   especially on the phone in landscape. Expected: no new hitches
   vs open world (resolver is bounded: ≤160 segment tests worst
   case in sim, tower-local colliders only).
8. **Interruptions**: open/close pause and Sleeve Screen mid-stair;
   rotate phone portrait↔landscape on a landing; disconnect/
   reconnect the controller. Expected: camera recovers without
   ending up inside geometry; prompts keep Tap/glyph wording.

## Known risks / honest limits

- Sim colliders are AABBs; rotated wall/floor segments intrude past
  their meshes at diagonal bearings, so the sim is conservative —
  the camera may pull in slightly earlier than visually necessary.
- Boxes containing the head are exempt (lintel, slab above stair):
  at exact headroom spots the camera may still cross that slab's
  AABB. Watch step 2/4 for this specifically.
- Swing candidates can rotate the view up to 180° in the tightest
  spots; sim cannot judge comfort — step 3 decides.
- Mounted/vehicle camera distance (≥7.6m) is still shaft-capped if
  a mount/vehicle somehow gets inside; mounts/vehicles should not
  be in a shaft at all — if one can get in, report it separately.
- Credits/paid balance, Cipher (post-first-tower, non-playable) and
  Dark domain:null are untouched by this change; any prompt or
  station claiming otherwise is a bug.

## Pass criteria

All steps on phone + controller, Wind + Dark + one diagonal tower,
with zero wall/slab/core clip frames, readable prompts, and no FPS
regression. Anything less: file the exact step/tower/mode and keep
the status at "mitigated in sim, not playtested".

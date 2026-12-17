# Realistic character design lock — The 5 Sleeves 3D games

**Locked by platinum, 2026-12-17:** "Much better, lock in this design
across my 3d games" — after rejecting KayKit cast ("doesnt look like my
cast at all") and the stylised proof, and approving the realistic
MakeHuman Ajaye/Korb/Ella proof.

## The lock
- **Canonical base:** MakeHuman (MPFB2 v2.0.17, Blender build-time only —
  MPFB code is GPL, never copied into game repos) with the **MakeHuman
  system assets CC0** pack (commercial use, no credit required;
  sha256 `b542127a…a0107`). `game_engine` rig.
- **Look:** realistic proportions, skin and modern streetwear
  (jackets/hoodies, jeans, trainers) — not fantasy armour, not toy/chibi.
- **Sleeve:** glowing bands on the **left forearm** (`lowerarm_l`),
  never mirrored. Ajaye blue until Cipher (then white/purple-blue);
  Korb Wind green; Ella Water blue.
- **Cast presets (proof settings):** Ajaye 16, 1.61 m, slim, curly brown
  mop, charcoal jacket, white trainers · Korb 1.79 m, bulkier, short
  dark hair, Wind-green jacket · Ella 1.59 m, long dark hair, water-blue
  top + jeans (proposed Water/Tide design — no approved Ella artwork yet).
  Exact phenotype sliders: `realistic-design-lock.json` beside this file
  (Three.js/Multiverse: `src/game/characterKit/`).
- **Player creator:** same phenotype sliders + hair/wardrobe slots —
  GTA-Online-style breadth, completely free/CC0 catalogue only.
- **Applies to:** Three.js game, Sleeves Multiverse, legacy 3D,
  Dark Signal. Unity/Roblox consume the descriptor (`Applied:false`
  until their own code renders it; Unity stays Ashley-gated).

## Honest status / what this lock does NOT claim
- Faces are still generic MakeHuman — **not finished likenesses**.
  Custom hair, Ajaye freckles/face texture and signature wardrobe are
  still owed, from approved artwork.
- Runtime bodies tonight are still the KayKit animated placeholders +
  procedural fallback. KayKit is now **environment props + placeholder
  only**, never presented as the cast.
- Proof meshes are heavy: decimation/LOD + GLB export + animation
  retarget is the next pipeline step before hero bodies ship in-game
  (S23+ balanced-60fps budget; raw proof meshes never ship).

## Canon guardrails (unchanged)
Dark is Kael-only and Cipher Ajaye-only in canon; operatives are
Wind/Water/Earth/Fire; Dark Signal/Multiverse are non-canon exceptions.
No vampires/werewolves/witches/magicians/superheroes.

## Cast + NPCs shipped (2026-12-17, platinum: "Finish the cast and npcs realistic")
All 8 cast (Ajaye/Korb/Ella/Oscar/Reegan/Sensei/Lex/Kael), 4 domain
operatives and 8 diverse civilians built from MakeHuman CC0 assets,
decimated ~8-12k tris, 256px textures, Sleeve bands skinned to
lowerarm_l (cast/operatives; civilians none). GLBs ship as base64
text in public/characters/realistic/ (snapshot push is UTF-8-only),
fetched lazily per character, decoded + parsed at runtime with
procedural/KayKit fallback. Animation is a procedural bone animator
(idle/walk/run/jump/attack/block/cast/hit) on the game_engine rig —
no baked clips yet. Faces remain generic MakeHuman, not final
likenesses; Ajaye freckles/custom curls/signature hoodie still owed.

## Head-height + shared-rig fix (2026-12-17, platinum: heads too low/high; same animation all models, shared rig)
Root causes found and fixed in the Blender pipeline: (1) removing
shape keys without baking reset every body to the default phenotype
while clothes/hair/eyes kept their real height, so heads sat too
low/high for their bodies; (2) detailed_helpers off meant MPFB could
not fit the rig, shipping a default skeleton ~0.85m below the mesh
(broken animation pivots, Sleeve bands at the feet). All 20 models
rebuilt: phenotype morphs baked into geometry, shared game_engine
rig fitted to each body, feet at y=0, heads at each character's real
crown height (1.55-1.88m, registry heightM = measured). One shared
RealisticAnimator (identical file in Three.js + Multiverse) drives
every model: idle/walk/run/jump/attack/cast/block/hit/dodge with
pose blending (no state snaps), speed-matched stride, pelvis
bob/sway, arm swing + adduction, foot toe-off, timed jump/attack.
Verified numerically in Three.js on all 20 GLBs (head/foot bone
heights, foot swing 0.80-1.01m, hand swing 0.32-0.37m across
idle/walk/run/jump/attack/block). Not playtested on device yet.

## Shared animation set (2026-12-17, fluid movement)

One `RealisticAnimator` in `realisticCharacters.ts` (identical file in
Three.js + Multiverse) drives all 20 bodies: idle/walk/run/sprint,
crouch/crouch-walk, jump/fall/land-absorb, climb, ledge hang, glide,
slide, vault, wall-run, swim, ride (mount), sit (vehicle/BMX/chair),
dodge/dash, attack combo variants/kick/throw/cast/aim/block/hit/emote.
Poses are slerp-blended targets at per-state rates; stride/climb/swim
phase follows real speed. `resolveRealisticAnimState` maps the rich
movement input both games compute to one state — no dead states, no
dropped crouch/climb/glide/ride fields. Guard:
`scripts/check-realistic-animation.mjs`.

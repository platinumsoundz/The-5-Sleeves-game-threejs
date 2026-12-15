# Wildlife — shared design (both 3D games)

LOCAL ONLY: no merge/publish without Ashley + Valerie. Source/test-checked is
not playtested.

One design, mirrored: `3d/src/wildlife.js` + `3d/src/wildlife-models.js` and
`threejs/src/game/wildlife.ts` + `threejs/src/game/wildlifeModels.ts`, parity
pinned by `3d/test/wildlife.test.js` and `threejs/scripts/check-wildlife.mjs`.
Pure deterministic core (no THREE, no `Math.random`, no `Date`); engine
adapters own meshes and apply poses.

## Canon guards

- Domains are Wind, Water, Earth, Fire only. **Dark is a region**
  (`domain: null`), centre likewise. Shade creatures are shade-adapted
  animals — no domain power, no Darkness-spirit identity, no Cipher link.
- Wildlife is ecology/presentation only: no damage, loot, XP, colliders or
  story gating. Predators stalk/chase and always break off.
- Variant names are descriptive field names, not new story canon.
- Personal-media call hooks (`audio.wildlife-*`) are runtime-ineligible
  until a hash-pinned Platinum rendition exists: synth fallback, zero
  requests. No external/model assets; free-assets rule untouched.

## Species × region variants (24)

Archetypes (existing kinds): `deer` grazer, `wolf` predator, `falcon` bird,
`ash-rat` small. Each of centre/Wind/Water/Earth/Fire/Dark has a variant with
its own name, palette, scale, speed, activity clock
(diurnal/nocturnal/crepuscular), temperament, weather tolerance, habitat and
model features (antlers, crest, fin, shell-plates, ember-mane, glow-eyes,
long-ears, mask, tail-plume). E.g. Meadow/Gale/Reed/Basalt/Ember/Shade Hart;
Cinder Wolf and Cinder Rat tolerate ashfall, Reed Hart/Bank Rat tolerate
rain, Shade/Night creatures are nocturnal with glow eyes.

## Behaviour

States: `wander`, `graze`, `flee`, `stalk`, `chase`, `rest`, `shelter`,
`circle`, `perch`. Priority: flee (player proximity, gunfire noise,
predator) → shelter in harsh weather beyond the variant's tolerance →
predator stalk/chase/break-off → off-clock rest/perch → graze/wander cycle
(falcons circle a thermal, tightening/lowering as weather worsens). Herd
cohesion + separation for deer/rats, home leash, world-bounds steering.
Day/night uses the shared 12-minute clock hour; weather uses the shared
atmosphere vocabulary (legacy `ash-storm` → `ashfall`).

## Models + animation

`wildlifeModelSpec(kind, region)` returns a procedural primitive part list
(box/sphere/cone/cylinder/torus) with anim pivots (`leg-0..3`, `wing-l/r`,
`head`, `tail`, `ear-l/r`). Builders construct identical creatures in both
games; `wildlifePose(agent, {elapsed, reducedMotion})` drives diagonal-pair
leg swing, wing flap/glide/fold, graze head-down, stalk crouch, tail sway,
ear flicks and breathing. Reduced motion damps motion.

## Spawns + wiring

`wildlifeSpawnPlan(region, {anchor, radius, seed, quality})` is deterministic
(7/13/19 creatures by performance/balanced/sharp) and anchor-relative, so it
fits legacy scenes and Blueprint A spoke settlements without hardcoding map
coordinates.

- Three.js game: `worldBuilder` spawns 18 named creatures across all six
  region variants (incl. ash-rats and Dark-region Shade Hart/Wolf, Night
  Falcon); `aiHandler.updateWildlife` steps the shared population with the
  engine's atmosphere hour, weather, gunfire noise and Sanctuary shelter.
  Mounts still reuse the centre deer/wolf rigs. Minimap snapshot entries now
  carry `region`/`variantId`/`state`.
- 3D game: `world.js` runs a centre population in the legacy scene via
  `createWildlifeSystem`, fed by the atmosphere plan (hour/weather), player
  position and reduced-motion pref; `world.wildlife` snapshot +
  `drainWildlifeEvents()` exposed. Blueprint preview staging untouched.

## Owner/Ashley+Valerie gates

Merge/publish; Blueprint A disc-space population placement (anchor/radius per
spoke settlement) with the default-on host wiring; any real Platinum call
audio rendition + hash pin; playtest on device (phone perf with full
populations, creature scale vs settlements).

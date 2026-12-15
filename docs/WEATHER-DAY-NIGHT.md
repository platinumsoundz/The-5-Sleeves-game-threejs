# Weather & Day/Night — shared design (2026-12-14, local only, no push/merge; Ashley + Valerie gate)

Deterministic epoch clock, same sky for every player, no server state:
- Game day = 12 real minutes (midnight→dawn→noon→dusk), weather fronts = 3 minutes.
- Weathers: clear, rain, snow, storm (lightning), fog/mist, ashfall, petal drift; rainbow after rain/storm fronts in daylight.
- Region flavour on Blueprint A: Fire = ashfall, Dark = mist (Dark is a region/identity, not a domain), Water = rain/storm, Wind = petal drift, Earth/grass = mostly clear, arena = clear.
- Sky: night tint, dawn/dusk gold, weather grey, sun/moon arcs, stars at night, drifting clouds.
- Sprites: code-generated transparent PNGs (snowflake, raindrop, sun, moon, star, cloud, dark cloud, lightning, fog, rainbow, petal, ash) — Unity palette deep purple/cyan/gold/mist. Generator: 2D `tools/generate-weather-sprites.py`, output `public/assets/sprites25d/weather-*.png`.
- Settings toggle on/off; reduced motion = no particles, no lightning flash, static tint/sun/moon only.
- Implemented in 2D (`public/src/weather.js` pure logic + `public/src/modules/weather.js` overlay, priority 35). Other games mirror this design/data; host wiring + playtest per game next. Syntax/tests ≠ playtested.

## Lighting & ground textures
- Code-generated: pavement/path/road tileable textures, torch, lamp, lit-window sprites (`tools/generate-lighting-sprites.py`).
- Dynamic lighting: night darkness overlay under HUD, warm pools from torches/lamps/windows/towers, player Sleeve light, flicker (steady under reduced motion), storms/fog darken earlier. Implemented in 2D `public/src/modules/lighting.js`; mirror design in other games.

## World atmosphere + natural disasters (2026-12-14, local only)
- ONE shared pure core mirrored in both 3D games: `3d/src/world-atmosphere.js` ≡ `threejs/src/game/worldAtmosphere.ts` (parity pin asserted in `3d/test/world-atmosphere.test.js` + `threejs/scripts/check-world-atmosphere.mjs`). No per-game forks; legacy names (ash-storm, petal-drift) normalise onto shared kinds.
- Living 12-minute day (dawn/day/dusk/night, sun+moon arcs, stars, twilight), blended weather fronts (clear/overcast/rain/storm/fog/snow/ashfall/petal), Blueprint A region flavour (Fire embers, Wind leaves, Water rain, Dark mist + damped daylight — Dark is a region, domain null; Cipher not a domain/place).
- Dynamic lighting: sun/moon + hemisphere from the plan, fog (linear 3D / exp2 Three.js), exposure, deterministic lightning + delayed thunder, real PCF-soft shadows following the player (texel-snapped; 512/1024/2048 by quality, off at performance tier where blob shadows remain).
- Particles: rain/snow/leaves/embers/mist Points fields seeded+stepped by the core, scaled by quality/reduced-motion/data-saver/weather toggle.
- Ambience+SFX: synth filtered-noise layers (rain/wind/embers/water/disaster), birds/crickets, thunder, disaster siren; personal-media hooks `audio.ambience-*` declared ineligible (no hash-pinned Platinum rendition yet) = zero requests, synth fallback, ducked under Sakura Haze/Darkness Awaits/KungFu BGM.
- Natural disasters: hurricane, acid rain, asteroid rain, blizzard, lava rain (Fire Region only). Deterministic rare auto-schedule (never first ~9 min) + host trigger API. Phases watch → warning → active → clearing with HUD warning + countdown + shelter advice + siren; harm (damage/contamination/push/slow/visibility) only while active and unsheltered — shelter = interior/safe zone/cover point/override API. Signatures: acid-green rain, fast lava/asteroid embers, blizzard whiteout, hurricane debris leaves.
- Wiring: 3D `world.js`/`game.js`/`main.js`/`audio-runtime.js`; Three.js engine (Living Clock preset default, presets pin hour) + `worldBuilder` fields/sky stars-moon + `audio.ts` + StoryHUD warning chip. Test/build-checked, NOT playtested; no push/merge.

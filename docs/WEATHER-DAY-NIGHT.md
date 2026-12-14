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

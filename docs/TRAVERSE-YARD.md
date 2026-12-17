# Traverse Yard (Three.js) — original licence-safe slices

Launched from the Guild Minigames hub (`Traverse Yard` card). Three
playable slices share one Three.js yard; keys 1/2/3 switch, touch
buttons, keyboard (WASD/arrows) and a standard-mapping controller
(left stick, RT/LT, A/B/X/Y, d-pad, LB/RB) all drive the same inputs.

## 1. Settlement (`src/game/settlementDensity.ts`)
Procedural, seeded settlement density: clustered buildings around a
clear plaza with two walkable lanes, roof/awning/pole perch points
derived from the placed buildings, residents with full-day routines
(home → work → market → perch-watch → plaza → rest, walking between
stops), and a bird flock assigned to perches within capacity, with
dawn/foraging/dusk/roosting phases. Density tiers (low/medium/high),
a time-of-day slider, and a "new layout" seed button are in the UI.
Inspiration is only the generic idea of a dense settlement with
perches and routines; all code, layout, names and numbers are original.

## 2. BMX & Pelican (`src/game/bmxPelicanSport.ts`)
Non-canon sport traversal, separate from story canon. Standing vehicle
rules are enforced in code by `evaluateSportEntry`: the bike opens only
from minigames/sport/menu contexts and is refused for story, ranked,
PvP and story-critical play; rewards are display-only and never map to
credits, tokens or progression. Pedal/brake/steer, bunny hop, speed-
gated ramps, air-spin tricks banked on landing, eight sequential rings
with a capped time bonus, and a yard fence. The pelican companion
scouts (circles) the next ring, perches and recovers stamina when the
rider stops, follows when tired, and answers a call (C / Y / button).
Original code/course/character; no copied assets or names.

## 3. Voxel Yard (`src/game/voxelYard.ts`)
Original block-building minigame: 8×8×5 grid, six materials with
limited stock, support rule (ground / below / side neighbour, so
arches work and floating cubes do not), three target blueprints with
ghost blocks, exact/wrong-material/extra scoring, undo, and
forged-safe serialisation clamped to stock. Tap/click a ghost, plinth
or block face to place; right-click/shift/Remove mode to remove;
arrows + Enter/Backspace, R/F layer, Q material; controller d-pad +
A/B and LB/RB layer. The generic voxel-grid concept is the pattern
platinum named from the upstream MIT Blockyard project — see
`THIRD_PARTY_NOTICES.md`. No Blockyard code, assets, names, world
format, server or wallet is used.

## Guild bridge / music
The yard starts no BGM of its own, so Guild host music keeps priority
through the existing exact-origin bridge (`guildBridge.ts`). It reports
`playing` screen state while open and `paused` on exit, and its
Return to Guild button uses App's existing `returnToGuild` path
(bridge exit when framed, canonical Guild origin standalone).

## Records
Display-only bests on this device (`sleeves-threejs.traverse-yard.v1`),
clamped to the modules' score ceilings on load.

## Checks
`npm run check:traverse-yard` — determinism, density/perch/routine
invariants, sport gate, bike/pelican behaviour, voxel rules/scoring,
forged-save clamping, and hub/App/Guild wiring pins.

## Universal tailoring (2026-12-17)
`src/game/traverseYardShell.ts` ties the yard into the shared shell:
Studioz startup → 30s Logo 1 preview → title (Traverse Yard button) →
main menu card → pause tile (save-first) → Quick Settings/settings →
HUD header (Logo 1, hero + domain, P1–P4 slot chips, BGM label).
Inside the yard: Pause (P / Escape / button) with Resume, Quick
Settings, Exit to hub, Exit to Title, Return to Guild; settings panel
pauses the yard behind it. BGM is menu-context Sakura Haze through the
shared audio manager (Guild host music still wins; Darkness Awaits is
never yard BGM), completion SFX via `playLevelUp`. Characters/domains:
walker wears the attunement colour; only Wind/Water/Earth/Fire are
selectable — Dark is Kael's bonded spirit, Cipher is Ajaye's bonded
ally. Controllers: touch, keyboard/mouse, pad 1, plus P2–P4 Guild
phone slots / pads 2–4 / IJKL (P2) with own walkers and splitscreen
viewports (`splitGeometry`, up to 4). Save/profile: bests + completed
slices bank into the shared `minigamesBest` save (legacy yard key
migrated by max); achievements `traverse-first/all/bmx/voxel` emit
through `recordPortedEvent` into the persistent tracker.

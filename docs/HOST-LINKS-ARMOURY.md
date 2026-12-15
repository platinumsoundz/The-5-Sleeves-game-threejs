# Host Links + Armoury wiring (2026-12-15)

Audit found five orphaned modules (nothing imported them): `ArmouryPanel`
(+ `armourAccessories`), `cloudSaveBridge`, `spokeCaravans`,
`offlineMods`, `animIconsAudio`. All are now wired; no `src/` module is
orphaned. Digging/gardening/gathering and base building were being wired
concurrently by another agent (`gathering.ts` / `baseBuilding.ts`) and
were left to that work.

## Implemented

- **Armoury** (Main Menu chip + Story pause menu): own persisted slot
  `sleeves-threejs.armoury.v1`, Shard buys/sells settle through
  `engine.adjustShards` (fail-closed, never credits). Worn passive
  bonuses delta-apply in the engine (attack/defense/max HP/stamina/
  energy/speed, crit/dodge/energy-regen/loot-luck); the checkpoint save
  stores base stats only and load/reset re-applies exactly once, so
  bonuses never double-count. Active enchantments resolve on their
  triggers with finite energy/stamina costs and cooldowns: on-hit burn,
  on-dodge stamina/speed/counter, on-block reflect/shield (new Story
  guard: hold `[;]` or touch BLOCK, halves the blow for 4 stamina),
  low-health heal-over-time, on-cast fatigue relief, exploration
  weather/cold/heat resist (disaster damage) and salvage bonus (loot).
- **Host Links tab** (Settings panel): spoke relief caravans (today's
  five, UTC; aid recorded in Story after arrival, once per spoke/day,
  display-only title), cross-game progression bundle export/import
  (monotonic merge into a display-only record; no backend exists),
  offline personal mods (typed `offlineMods.ts`, same format/checksum;
  settings-level tweaks apply, the rest are reported unapplied), and
  region media (cue source honesty, domain/identity icons, catalogue
  SFX test via `soundFX.playCatalogueSfx`).
- **Save export/import** now carries the armoury, tutorial, ghost
  toggle (raw `on`/`off`), minigame record sub-slots (course trials,
  Lantern Drift, Pylon Pulse, Basalt Breaker, Wayline Weave, expedition
  stamps), caravan ledger and cross-game record. Old bundles still
  import; every slot is optional and sanitised by its own loader.
- Checks: `scripts/check-host-links.mjs` (26 checks, `npm run
  check:host-links`).

## Canon held

Four domains (Wind/Water/Earth/Fire); Dark is a Darkness-spirit identity
and a region caravan route with `domain: null`; Cipher is never an item,
domain, route or selectable (only after the first tower, as before);
Ajaye's left forearm/Sleeve stays uncovered by hands/bracelet pieces;
Sensei bouts stay first-to-3 nonlethal; vehicles/guns remain cheat-only
in the cheat system (pre-existing story blaster/vehicles untouched —
owner decision still pending, see below).

## Remaining / honest limits

- No Sanctuary/SmartHub account, cloud endpoint or Guild deep-link
  origin is wired: cross-game bundles are files the player moves, and
  the mod owner id is typed and matched against the file (a personal
  guard, not authentication). Guild BGM bridge is unchanged.
- Caravans have no world entity/escort gameplay yet; aid is recorded
  from the panel in Story mode after arrival. Armour `lightRadius`,
  `noiseReduction` and `parryWindow` enchantments are surfaced in
  `engine.armourSnapshot()` but have no world hook yet.
- Story reset does not clear the armoury slot (like wardrobe/mounts),
  so worn pieces re-apply at level 1; equip level gates still apply to
  new equips.
- Not playtested in browser/phone; test-checked only. Concurrent
  gathering/base-building work may still be landing in the same tree.

## Update — armour world hooks + caravan entity prep (2026-12-15)

- **Armour world hooks live** (`src/game/armourWorldHooks.ts`, engine
  wiring): Lantern Glow `lightRadius` spawns a warm point light that
  follows the player while worn; Quiet Soles `noiseReduction` lowers
  the scent strength enemies read (capped, never erased); Parry Spring
  `parryWindow` widens a real timed-parry window — a blow landing
  within base 0.18s + enchantments (cap 0.45s) of guard starting is
  PARRIED for no damage, still paying guard stamina and firing
  on-block effects; long-held guard remains an ordinary block.
  `armourSnapshot()` now reports `lantern` + `parryWindowSeconds`.
- **Caravan world-entity prep** (`src/game/caravanWorld.ts`): today's
  five caravans as render-ready descriptors (scene position mapped
  from Blueprint A disc space into host bounds, heading, crates,
  visibility, aid prompt + proximity check). Prep only — no scene
  spawns them yet and aid still records from Host Links after arrival;
  spawning waits for the Blueprint A host (Ashley + Valerie gate).
- Checks: `npm run check:armour-world` (29). Not playtested.

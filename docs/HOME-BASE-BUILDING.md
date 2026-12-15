# Home base + base building

Local/offline. Nothing here is a live housing system or online sharing.

## Display plot (`src/game/homeBase.ts`)

6×4 menu plot of milestone-unlocked structures/furnishings/decor,
display-only: no cost, no stats, no rest bonus. Unlocks derive from the
wardrobe milestones and are banked in the `sleeves-threejs.home-base.v1`
slot, which rides save export/import. Cipher is never a domain/piece;
Dark is Darkness-spirit identity copy only.

## Base building: claim a house (`src/game/baseBuilding.ts`)

Shared seeded design with the 3D game (`src/base-building.js`): identical
plots, pieces, prices, grid tiers and permission matrix; only the local
currency column differs (Shards here, scrap credits there, the economy's
~30 scrap ≈ 1 Shard anchor). Currencies never convert to each other, to
credits, or to any paid balance. The base state rides inside the
existing home-base save slot as `base` (claimed-only, so legacy saves
keep their exact shape; display-plot edits and clearing preserve it;
the save-bundle validator bounds it).

- Claim: one house plot per Blueprint A settlement on the 9200 disc
  (centre 20 Shards, spokes 30, Dark region 40; Dark is a region,
  `domain: null`). One claim per player; abandoning loses everything
  built with no refund (two-step confirm in the panel). Shard charges/
  refunds go through the engine's fail-closed `adjustShards` bridge.
- Build: 13 pieces — floors, walls (incl. passable door), furniture,
  nonlethal defences (barricade, watch post, circuit ward; no damage,
  no Cipher piece). Floors underlap the object layer; furniture needs
  floor beneath every cell; placement validation/collision, bounds and
  tier locks refuse with reasons; solid cells export as a collision
  model. Plot tiers 1–3 grow the grid 6×5 → 8×6 → 10×8 and gate pieces;
  pieces upgrade to the plot tier. Demolish refunds half the invested
  cost; a floor under furniture cannot be demolished.
- Permissions: owner (all), co-owner (enter/build/demolish/upgrade),
  guest (enter when unlocked), visitor (enter only when unlocked and
  access is public, or party access applies). Lock, visitor access
  (private/party/public), party access (none/guest/co-owner) and named
  members (cap 12) are owner-managed. Enforced locally/offline; online
  intents fail closed without server verification, and
  `baseIntentForServer` builds the packet a future server must
  re-validate (no wallet/role trust). Nothing grants stats/XP/power.
- Home marker/fast travel: the claimed home shows as ⌂ on the minimap
  Blueprint A disc inset at its exact settlement anchor.
  `planFastTravelHome` judges eligibility (claim, enter permission,
  settlement unlocked, not in combat, online verified) but never
  teleports — live fast travel is not approved yet.

## Limits

- Panel only: built pieces do not appear in the 3D world, have no
  interiors or NPCs, and cannot be entered in world space; permissions
  are a local model until a server exists. The local actor id is
  `local-player` until accounts land.

## Verification

`node scripts/check-base-building.mjs` — 48 checks: catalogue/canon,
claim/abandon, build validation/collision, upgrades/refunds, permission
matrix, online fail-closed, forged-state sanitising, home-base-slot
persistence, marker/travel plan, UI wiring, and catalogue identity with
the 3D game when its checkout is beside this one. Test-checked, not
playtested.

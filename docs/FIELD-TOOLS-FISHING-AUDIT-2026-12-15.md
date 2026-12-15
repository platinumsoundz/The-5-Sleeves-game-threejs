# Field tools & fishing audit — 2026-12-15 (local only)

Question from platinum: "fishing mentioned — are fishing rods implemented?"
Answer at audit start: **no.** Sleeve Fishing was a display-only minigame in
both 3D games (catch-and-release titles, no rod, bait, fish item, or link
into hunger/economy/codex). This pass implemented the missing tool chain,
mirrored identically: `3d/src/field-tools.js` ≡
`threejs/src/game/fieldTools.ts` (pinned by `3d/test/field-tools.test.js`
and `threejs/scripts/check-field-tools.mjs`).

## Implemented

- **Rods** (rarity colour + label): Reed (common, starter), Stillwater
  (uncommon), Lantern (rare), Tideglass (epic). Better rod = better catch
  chance and higher max fish rarity; shop trade-in refunds 40% of the old
  rod. Prices: 45/150/360/750 scrap · 2/5/9/14 Shards.
- **Starter access**: new saves and pre-existing saves (3D save v11,
  Three.js story save) gain the Reed Rod + 3 crumb bait on sanitize, so
  fishing is never hard-locked behind cash.
- **Bait**: Crumb (common, pack 5), Herb (uncommon, pack 3), Lantern Lure
  (rare, pack 1) in both shops. Optional — rods catch without bait; bait
  adds catch chance/luck, lowest tier consumed first.
- **Spots**: cast with `0` / FISH (remappable in 3D bindings) at the seeded
  pond/spring survival sources. Wells refuse with "Wells are for drinking —
  fish at a pond or spring." Each spot rests 90s after a cast.
- **Fish**: the five minigame species (Mistglass Minnow → Stillwater King,
  common→legendary). Eat raw (+12..40 hunger), cook with the **Field Cook
  Kit** (common, shop, gates cooking with clear messaging) into Cooked Fish
  (+55 hunger), or sell (18..450 scrap / 1..9 Shards). Hunger, economy and
  the fish codex (caught-species record in both shop UIs) are all wired;
  3D achievements: First Cast / Stillwater Hand / Stillwater Codex.
- **Field-kit restock (3D)**: field kits were a finite consumable with no
  replenishment route; the shop now sells them (40 cash, cap 20).

Currencies stay in-game only (scrap/Shards never convert to each other,
credits or any paid balance). Canon held: tools grant no Sleeve/domain;
four domains only; Dark is a region/identity; Cipher is never a tool/fish.

## Feature → tool/link audit (both games)

| Feature | Required tool/link | State |
|---|---|---|
| Fishing minigame | rod, bait, spots, fish item | **Was missing — implemented above** |
| Hunger/thirst | food/water sources, shop, forage | Existed (survival sources/shop); fish now feeds hunger too |
| Cooking | cook kit/station, raw ingredient | **Was missing — cook kit + fish implemented** |
| Crafting (3D) | workshop recipes, base item, cash | Existed (upgrade recipes); rod trade-in in shop |
| Crafting (Three.js) | materials from drops, recipes | Existed (consumables); rods/bait via shop |
| Foraging | nodes, yield | Existed (berries/herb mask, no tool gate by design) |
| Mining/digging | pick, ore nodes | No mining feature existed at audit start (separate gathering work in flight locally — not touched here) |
| Climb/glide | gear | Innate Rebind movement by design; gating would hard-lock traversal — left ungated |
| Armour/accessories | equip slots, shop, loot, enchant | Existed both games (120-item catalogue) |
| Weapons | shop/craft/loot, equip | Existed; guns remain cheat-only |
| Mounts/boats/vehicles | unlocks | Mounts milestone-unlocked; vehicles cheat-only; boat is host-validated handover descriptor, no player boat feature |
| Dungeons | keys | Puzzle-gated by design, loot-once; no key item needed |
| Maps | chart item | World map free by design |
| Field kits (3D) | restock | **Was missing — shop restock added** |
| Sell sink (Three.js) | sell route | **Was missing for consumables — fish sell added** |
| Codex/achievements | records | Fish codex + 3D achievements added; lore codex stays canon-only |

## Remaining gaps (not done here)

- No rod loot drops or quest reward yet (shop + starter only).
- No fishing animation/rod visual in-world; cast is instant with messaging.
- Test-checked, **not playtested**; nothing pushed/merged/published.

## Update — field-chain completion, Three.js (2026-12-15, local only)

Closed the Three.js-side gaps above without forking shared designs
(the daily-quest pool and fieldTools/gathering catalogues stay pinned
identical to the 3D game, so field events were not added to daily
quests):

- **Touch FISH button** in the story touch pad, routed in App to
  `engine.castFishingHere()` — exactly keyboard `[0]`.
- **Bait loot drops**: crumb (common ×5) and herb (uncommon ×3) bait
  added to the supply-crate bonus table (`crafting.ts`
  CRATE_BONUS_LOOT, shop pack sizes/rarities); the engine grants them
  into `fieldTools.bait` capped at 99. Rod drops still shop/starter.
- **Field achievements** (`src/game/fieldAchievements.ts`): 10
  display-only commendations derived from existing save counters
  (totalCaught/totalCooked/caughtSpecies, gathering totals) — First
  Cast / Stillwater Hand / Stillwater Codex (mirroring 3D), Field
  Cook, Marked Ground, First Harvest, Road Gardener, Field Gatherer,
  Made Not Bought, Road Smith. No new save fields, no rewards/XP/
  Shards; rendered in the shop panel with unlocked count + next goal.
- Checks: `npm run check:field-chain` (19). Test-checked, not
  playtested; nothing pushed/merged/published.

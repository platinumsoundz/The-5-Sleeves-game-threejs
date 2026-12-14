# Interactables — gap audit + implementation (2026-12-14, local only)

## Already existed (reused, not duplicated)
Archive terminals (lore/XP), merchant + Arena Master NPCs, workshop bench
crafting, shop, city fast-travel unlocks, Sleeve Fishing, Rust Warden
spawns, road gates, housing/base, mounts.

## Gaps found and now implemented
Physical world objects with prompts, sprites and server validation
(`server/interactables.js`, `server/modules/interactables.js`,
`public/src/modules/interactables.js`):
- Enterable doorways → interior scenes (Merchant Hall, Guild Lodge,
  Infirmary) with furniture sprites; F exits. Server tracks interior state.
- Ponds (haven) / lakes (wild): swim-blocked on server tick (pushed to
  bank), F = fish from bank (Sleeve Fishing).
- Chests: once-per-operative loot, persisted, open sprite after looting.
- Crafting tables: open the existing workshop (merchant-bench radius kept).
- Enemy nests (wild): disturb → 2 real Rust Wardens spawn, 90s zone cooldown.
- Guide/road NPCs, signs, haven/road terminals: readable panels.
- Portals: menu of unlocked havens only; server refuses locked/forged.
- Resource nodes (crystal/herb): gather +4 core charge, 5-min respawn.
- Beds/cots: full rest, 60s cooldown. Shop stalls: open merchant trade.
- Quest boards: notices panel (rewards stay with owning systems).

Placements: haven 14, wild 12, tower 4, arena 0. Client sends id only
(+ portal choice); proximity/cooldown/loot/rewards server-derived.

## Sprites
Code-generated transparent PNGs in `public/assets/sprites25d/`
(doorway, pond, lake, chest, chest-open, crafting-table, enemy-nest,
npc-guide, sign, terminal, portal, resource-crystal, resource-herb, bed,
shop-stall, quest-board) via `tools/generate-interactable-sprites.py`.
Unity theme: deep purple, cyan circuit, gold trim, mist. Stylised, not
painterly — texture pass is a follow-up.

## Honest limits
Interiors are scene overlays, not separate simulated rooms (no other
players inside, furniture not individually interactable yet). Water block
is tick push-out (client movement is position-based). Not browser/phone
verified. No push — branches/other account + Ashley/Valerie gates stand.

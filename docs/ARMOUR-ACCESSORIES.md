# Armour & Accessories (shared design)

One shared system in both Three.js Sleeves games: this game
(`src/game/armourAccessories.ts` + `src/components/ArmouryPanel.tsx`) and
The-5-Sleeves-3D (`src/armour-accessories.js` + `src/armoury-ui.js`, the same
module with types stripped). IDs, stats, prices and rolls mean the same in
both. Neither panel is wired into the host app yet — that is a deliberate
one-line host decision (state ownership + save slot), see "Wiring" below.

## Catalogue

- **12 slots**: head, shoulders, chest, back, hands, waist, legs, feet
  (armour) and neck, ring, bracelet, charm (accessories).
- **120 items**: 10 per slot — 36 common, 24 uncommon, 24 rare, 12 epic,
  12 legendary, 12 mythic. Rarity is the shared six-tier scale, always
  colour **and** label (grey/green/blue/purple/gold/crimson).
- Stats: ATK, DEF, HP, STA, EN, SPD, CRIT, DODGE, EN/s, LUCK, scaled by
  slot profile and rarity; level requirements 1–10. Mythic is loot-only.
- Hands/bracelet pieces leave the left forearm (the Sleeve) uncovered.

## Enchantments

28 field-craft/tech enchantments. Inherent count by rarity:
common 0, uncommon/rare 1, epic/legendary 2, mythic 3. Player sockets:
rare/epic 1, legendary/mythic 2 (`applyEnchantment` / `removeEnchantment`,
slot-compatibility enforced). Passive enchantments fold into
`armourBonuses`; active ones (on-hit, on-dodge, on-block, low-health,
on-cast, exploration) surface via `armourAbilities` with magnitude scaled
by piece rarity, finite Sleeve-energy/host-stamina costs and cooldowns for
the combat/exploration layer to resolve.

Field-kit synergy: 3+ worn pieces sharing a domain flavour (or the
Darkness-spirit identity) give +2 DEF/+4 STA, 5+ give +4 DEF/+8 STA. Fit
and familiarity only — never Sleeve power.

## Shops & loot

- `armourShopStock({ level, rotation })`: deterministic, one rotating piece
  per slot, rarity capped by level (common at Lv1 → legendary at Lv8+),
  mythic never stocked.
- Prices: scrap uses the shared economy multipliers (buy 1.5× value, sell
  0.6×); Shards use a separate tier table (1/2/3/5/8, mythic unpriced).
  The currencies never convert to each other, credits or any paid balance.
- `rollArmourLoot(rng, { ownedIds, level, slot, category, luck, source })`:
  shared weighted rarity roll, capped by source — field rare, elite epic,
  boss legendary, tower mythic — falling to the nearest lower tier with an
  eligible piece.

## State

`ArmourState = { owned, equipped, customEnchants }`, all helpers pure and
immutable with `{ ok, reason, state }` results: `addArmour`, `removeArmour`,
`equipArmour` (level gate, reports previous), `unequipArmour`, `buyArmour`,
`sellArmour`, `compareArmour`, `filterArmourItems`, `armourCard`,
`armourSummary`, and `normalizeArmourState` to sanitise any save fragment.

## Canon

Four domains (Wind/Water/Earth/Fire) as flavour/synergy only; Dark is a
Darkness-spirit identity, never a fifth domain; Cipher is never an item or
enchantment; no piece grants a Sleeve or spirit power; enchantment
abilities cost finite energy/stamina and never override spirit consent;
Tide Mend stabilises, it does not fix.

## Wiring (host decision, not done here)

Rendered from `src/App.tsx` (menu/story) with `ArmourState` persisted
by the host and `armourBonuses(state).stats` applied in the engine.
Since 2026-12-16 the panel also takes `priceFor`/`tillLabel`
(engine `shopTill` — Armoury buy/sell display = debit at the
standing/region morality till, willTrade always, Shards in-game
only) and `premiumGate` (engine `spiritConsentGate('shop-premium')`
— rare+ stock waits while consent is withheld; common/uncommon
essential stock and selling always trade; mythic loot-only).
Check: `node scripts/check-armour-accessories.mjs` and
`node scripts/check-morality.mjs`.

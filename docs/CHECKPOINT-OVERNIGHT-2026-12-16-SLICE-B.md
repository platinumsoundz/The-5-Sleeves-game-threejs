# Checkpoint — overnight Slice B, 2026-12-16 (Three.js)

Local only. No push/merge/deploy, no generation. Test-checked, **not**
browser/phone playtested. No pending-decision option was assumed: this
slice only applied the already-settled morality contract (settlement
till + shop-premium consent gate) to a live surface that was bypassing
it. Canon held: Dark spirit-AI Kael only, Cipher spirit-AI Ajaye only,
operatives Wind/Water/Earth/Fire, morality branching games-only,
credits/Shards in-game only (never a paid balance), willTrade always,
no soft-lock.

## Clash avoidance (mtimes checked first, ~00:37 GMT)

- 2D morality (00:34–00:37), Playfield (00:31–00:33), anime and the
  ecosystem matrix (00:37): avoided, per brief.
- 3D morality/world files modified 00:28–00:29 (inside ~15 min):
  not touched.
- Fighting morality modified 00:21–00:22: not touched.
- Three.js was the quiet tree (morality/engine/check last touched
  00:15, Seam Fence 00:02), so the audit ran here.

## Audit result

- All 10 `WORLD_DEED_EVENTS` already have live callers (engine
  auto-record, caravan panel, peer-gift plaques). Nothing to wire.
- Catalogue deeds with no world event (`free-captive`,
  `tell-truth-costly`, `heal-rival`, `steal-supplies`,
  `threaten-npc`, `break-promise`, `extort-traveller`,
  `abandon-wounded`, `sell-out-ally`) have **no real occurrence** in
  this game (no captive/theft/extort/attackable-NPC/PvP-harm system);
  they stay choice-only. Not faked.
- Known honest gaps left alone, per brief: Three.js quest-bonus
  consent surface (no payout surface exists), 3D Seam Fence caller
  (Blueprint host-on gate), 3D unwired world-deed rows.
- **Real gap found:** the Armoury shop stock was the one live Shard
  shop bypassing the morality chain. `ArmouryPanel` bought/sold at
  flat tier prices (`armourShardPrice`/`armourShardSellPrice`,
  common 1 … legendary 8 Shards) with no standing/region till and no
  spirit-consent gate on rare+ stock — while the Supply Shop, field
  tools, gathering and the Seam Fence all route through
  `engine.shopTill` / `spiritConsentGate('shop-premium')`. Balance
  is the real `stats.coins` Shard balance (App `adjustShards`,
  fail-closed), so the bypass was live, not display-only.

## Wiring (exactly-once, display = charge)

- `src/components/ArmouryPanel.tsx`: new optional `priceFor`,
  `tillLabel`, `premiumGate` props (same shape as the Supply Shop
  modal). Buy/sell label, disabled state and the `buyArmour`/
  `sellArmour` charge all use one `buyPrice`/`sellPrice` till quote.
  Rare/epic/legendary stock (`consentSurfaceForShopItem` →
  `shop-premium`) is disabled with the gate reason shown while
  consent is withheld; common/uncommon essential stock and selling
  always trade; mythic stays loot-only. 44px (`min-h-11`) glyph+label
  buy/sell buttons, aria-labels carry price or withheld reason.
  In-panel canon copy now states Dark = spirit-AI Kael only, Cipher =
  spirit-AI Ajaye only, never selectable.
- `src/App.tsx`: passes `engine.shopTill` quote, till label and
  `engine.spiritConsentGate('shop-premium')` into the Armoury, exactly
  as it already does for the Supply Shop.
- `src/game/FiveSleevesEngine.ts`: comment only (live consent-gate
  callers list now includes the Armoury).
- Exactly-once: `buyArmour` refuses an already-owned replay with no
  second debit (pinned in tests); App's `adjustShards` delta is
  fail-closed, so a failed balance update applies nothing.
- Neutral standing leaves every tier price unchanged; legendary
  base 8 → 7 at score +100, → 10 at −96; sell follows standing the
  same way. Shards in-game only; no deed is recorded by trading.

## Tests (exact counts)

- `scripts/check-morality.mjs`: **136 checks passed** (6 new:
  panel wiring, App wiring, tier bases/neutral till, radiant/dreaded
  till arithmetic + willTrade, debit = quote + replay refused,
  stock consent classification + mythic loot-only). The script now
  also bundles `armourAccessories.ts` to pin the real tier table.
- `scripts/check-armour-accessories.mjs`: **48 checks passed**.
- Full suite: **61/61 `scripts/check-*.mjs` pass** (44 package
  `check:*` scripts + 17 run directly), including morality 136,
  unified-store 90, seam-fence 39, blueprint-world 628.
- `npm run lint` (eslint src): clean. `npm run build`
  (`tsc -b && vite build`): pass (pre-existing >500 kB chunk warning
  only).

## Limits / follow-ups

- Not playtested in browser/phone; panel behaviour is source- and
  unit-checked only.
- If the engine is not ready, `priceFor`/`premiumGate` are absent and
  the panel falls back to flat tier prices with no consent gate —
  the same fallback the Supply Shop modal already has. In menu mode
  the till sector follows the engine controller position (centre
  fallback), as with the shop modal.
- Sell base remains `floor(tier/2)`, so common pieces sell for 0
  Shards at any standing (pre-existing table, unchanged).
- 3D parity not done in this slice: the 3D tree was inside the
  clash window. 3D has its own armoury UI (`src/armoury-ui.js`);
  whether it bypasses the 3D till/consent gate the same way needs a
  separate audit when that tree is quiet.
- Docs updated: `docs/MORALITY.md`, `docs/ARMOUR-ACCESSORIES.md`.
  `~/memory` and `ECOSYSTEM-INTEGRATION-MATRIX.md` untouched.

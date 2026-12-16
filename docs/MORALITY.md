# Morality + four-element creation (2026-12-15)

Identical contract in The-5-Sleeves-3D (`src/morality.js`,
`test/morality.test.js`) and The-5-Sleeves-game-threejs
(`src/game/morality.ts`, `scripts/check-morality.mjs`). Local only; no push.

## Canon

- Four selectable elements only: **Wind, Water, Earth, Fire**.
- **Dark is reserved for Kael only; Cipher is reserved for Ajaye only.**
  Both are spirits turned artificial intelligence, exclusively bonded to
  their holder — never a selectable element, identity, faction or class,
  and no morality path, bargain or unlock grants either bond.
- Void Siphon / Rare Darkness is Kael's alone (`kaelDarkAbility('kael')`).
- The Cipher scanner is **Ajaye-granted only**: a grant from Ajaye naming
  the holder (`createAjayeScannerGrant`). There is no player/operative
  Cipher bond; legacy `cipherBond`/`cipherBonded`/`cipherScanner` flags
  are stripped on sanitize/migration. The ordinary Field Pulse Scanner
  module is field kit, not Cipher.

## Legacy Dark profile migration

Existing `dark` operative profiles are not dropped and not auto-assigned:
progression, loadout/modules, appearance, Sleeve award and timestamps are
preserved verbatim, identity is parked (`sleeveDomain: null`,
`elementReselectRequired: true`, `legacyIdentity: 'dark'`), Kael-only and
player-bond flags are stripped, and play/multiplayer/world entry is
blocked until the player reselects Wind, Water, Earth or Fire
(`reselectOperativeElement`, creator/profile UI in both games).

## Morality (playable)

- Light/dark **deeds** (`MORALITY_ACTIONS`, idempotent instance ids) and
  **choices** (`MORALITY_CHOICES`, light/neutral/dark options, once each).
- **Anime beats** (`MORALITY_BEATS`): staged panels (shot/speaker/line)
  with a quest anchor play before each choice in the universal panel;
  `nextMoralityBeat` / `resolveMoralityBeat` advance exactly once.
- Score −100..+100 re-derives from the validated deed log (forged scores
  dropped). Bands: Radiant ≥60, Trusted ≥25, Neutral, Feared ≤−25,
  Dreaded ≤−60.
- **NPC prices**: settlement buy/sell is the 2D server formula exactly
  (continuous in score, see till slice below); black-market keeps a
  band table (2D Seam Fence counterpart landed 2026-12-15; still no
  live black-market NPC caller in this game). Wired into
  the real shop buy paths and price display in both games. In-game
  currency only, never a paid balance.
- **Spirit consent**: asked, purpose-specific, revocable, never bought.
  Dark answers only to Kael, Cipher only to Ajaye. Element spirits are
  wary of feared hosts (essential use only), refuse dreaded hosts, and
  coercion (`coerce-spirit` / forcing the plea) withdraws consent until
  light deeds rebuild trust.
- **Kael temptation**: offers at score ≤−10, ≥2 dark deeds, or the final
  offer; accept −15 / refuse +7, once per beat. The bargain is a shortcut
  and a debt — Dark stays Kael's.
- **Endings**: Rebind Together, The Uneasy Rebind, Rebind by Fear,
  Kael's Bargain, The Long Way Back (redemption). None grants Dark/Cipher.
- **Universal UI**: one view model (`moralityUiView`) — same rows/order,
  meter, label-never-colour-only, 44px targets, touch/mouse/keyboard/
  controller hints — rendered in the 3D Field Menu Morality section and
  the Three.js Pause → Morality tab, with beat dialogue and choice /
  temptation buttons playable there.
- Persistence (Three.js, Slice B): the morality section of the unified
  versioned store (`five-sleeves.unified-store.v1`, see
  `docs/UNIFIED-STORE.md`), migrating once from the legacy
  `five-sleeves.morality.v1` key. Saves merge deed logs so an older
  copy never erases newer deeds; corrupt/future storage is fail-closed.
  (3D still uses its campaign save `morality` block.)
- **World deed auto-recording** (Three.js): tower stabilised, threats
  cleared, holding patrol, four pylons, caravan deliveries, companion
  revives and Sensei's yield record light deeds automatically;
  casting after a spirit withdrew consent records coercion. Ordinary
  combat records nothing. Idempotent, anti-farm scoped
  (`src/game/moralityWorldEvents.ts`).
- **Finale** (Three.js): post-tower Kael final-offer scene, ending
  resolver and five final scenes (`src/game/endingScenes.ts`), playable
  from Pause → Morality. First recorded ending wins.

- **Peer gift deeds**: host-confirmed peer gift plaques record
  `gift-given` +3 (from the `gift_sent` receipt / host send result,
  entry id as exactly-once scope) and `gift-received` +1 (newly
  received entry only; duplicates and malformed entry ids record
  nothing). Display only — no credits move. Queued local gift
  intents are unsent and record nothing; staff credit gifts are
  moderation, never morality. No theft system, attackable NPC or
  PvP harm exists here, so steal/threaten stay choice-only and
  ordinary combat records nothing.

Test-checked locally, not browser/phone playtested.

- **Title standing** (Slice A, 2026-12-15, local only): once any deed
  is recorded, the title summary shows band/score, light/dark deed
  counts and ending state read-only, pointing to Pause → Morality for
  choices. It records no deed. Checked by `check:morality`.
  Not playtested.

- **Standing parity + exactly-once beyond the log** (Slice B
  overnight, 2026-12-15, local only; identical contract in 3D):
  `moralityStanding` exposes the same descriptor shape as
  Fighting/Playfield `moralityBranch` / 2D `standing` (band path,
  alignment, disposition, settlement price multiplier, projected
  ending, deed counts, region reaction, next-band distance; same
  thresholds). `moralityUiView` carries `standing`/`projectedEnding`
  plus Path and Next-band rows, and the Ending row shows the
  projection before a finale is recorded. Deed instance ids are
  retained in a seen ledger (`MORALITY_SEEN_LIMIT` 1000) separate
  from the 200-entry log, and pruned deeds fold into `archived`
  totals (score, light/dark counts, Kael accept/refuse, final-offer
  outcome) so replays, resolved beats and endings survive pruning;
  `mergeMoralityStates` unions the ledger/choices and keeps the
  larger lineage's archived totals (never sums them). A bare forged
  archived/score with no ledger is dropped; morality still moves no
  credits/paid balance/power. Test-checked (`check:morality`), not
  playtested.

- **Deed journal parity** (2026-12-15, local only; identical contract
  in 3D): `moralityJournal` / `moralityUiView.journal` — latest 8
  deeds newest-first with label, delta, friendly source (choice title
  or world/Kael-offer tag) and light/dark/neutral lean, exact
  light/dark/neutral counts, last deed and cap honesty (log retains
  200, seen ledger up to 1000; pruned deeds stay in archived totals
  and their per-deed breakdown is labelled retained-only, never
  invented). Raw instance ids/timestamps are never shown. Pause →
  Morality panel: 44px native button toggle (`aria-expanded`) with
  the connected pad's confirm glyph + label (standard-mapping button
  0, e.g. "A (A button) — Select"); rows 44px. Deeds move morality
  only: never credits/paid balance, no power, Dark Kael-only /
  Cipher Ajaye-only. Test-checked (`check:morality`), not playtested.

- **Blueprint A region reactions** (Slice C overnight, 2026-12-15, local
  only; identical contract in 3D): `moralityRegionReactions` +
  `moralityUiView(state, { region })` — the standing resolver was
  region-aware but Pause → Morality rendered centre-only. Now all six
  branches are previewable (Centre 0,0; Wind 0,-2300; Water 2188,-711;
  Earth 1352,1861; Fire -1352,1861; Dark-region -2188,-711;
  settlements r2300 on the r4600 disc) with 44px native buttons
  (`aria-pressed`, connected-pad confirm glyph + label), NPC
  disposition and settlement buy multiplier. Preview is display-only:
  no deed, credit, power, travel or unlock; willTrade always true;
  Dark is a region, never a domain (spirit-AI Kael-only), Cipher
  Ajaye-only. Checked by `check:morality`, not playtested.

- **Morality till = 2D multipliers, repair/craft/rod, sector**
  (Slice B overnight, 2026-12-15, local only; identical contract in
  the other tree): settlement till arithmetic is now **exactly** the
  2D server's (`server/morality.js` `priceModifier`/`sellModifier` +
  `regionReactionEffect`), replacing the old band-step table.
  Global reputation: buy `score>=0 ? 1-(score/100)*0.15 :
  1+(-score/100)*0.20`; sell `score>=0 ? 1+(score/100)*0.10 :
  1-(-score/100)*0.15` (+100 ×0.85/×1.10, +60 ×0.91/×1.06, +25
  ×0.9625/×1.025, 0 ×1/×1, −25 ×1.05/×0.9625, −60 ×1.12/×0.91,
  −100 ×1.20/×0.85). Region factor: home (validated
  Wind/Water/Earth/Fire element) score ≥25 buy ×0.95/sell ×1.05,
  ≤−25 ×1.05/×0.95; Dark **region** inverts it (≤−25 ×0.95/×1.05,
  ≥25 ×1.05/×0.95); centre/away and −24..24 everywhere ×1/×1.
  Combined multiplier `round3(global × factor)`, price
  `max(0, round(base × multiplier))` — verified against the 2D
  module for every score −100..100 × 6 regions × 4 home elements ×
  buy/sell × 8 bases (77,184 price cases, 0 mismatches; proof run
  locally, table pinned in tests). Black-market joined 2D equality
  2026-12-15: 2D's Seam Fence (Dark-region havens, server till) uses
  the same band table with the same region-factor stacking
  (`twoDEqual:true`); this game still has no live fence NPC caller.
  `willTrade` always, forged
  Dark/Cipher claims rejected (home = none), Dark region
  `domain:null, selectable:false`, Dark Kael-only / Cipher
  Ajaye-only, in-game credits only, client-side
  `serverAuthoritative:false`.
  Repair/craft now share the till: gathering-tool repair quotes
  (`gatherToolQuote`) and seed/bait quotes are the single
  display/charge source with till rounding; 3D workshop craft
  (`craftState` `tillPriceFor`) and the workshop repair bench debit
  the displayed `moralityTillPrice` quote atomically (rollback on
  debit failure). Material-only craft (gathering recipes; Three.js
  `crafting.ts`) has no credit cost, so there is nothing to
  till-price — labels say "materials only · no credits/Shards"
  instead of inventing a fee. Rod trade-in is real: quote
  (`fieldToolQuote`) shows base − 40% trade-in credit (floored;
  Reed Rod in Shards credits 0 and says so) before the till
  multiplier, display = debit, and the old rod is actually removed
  on purchase (previously kept). Touched buttons are 44px
  glyph+label.
  Sector approximation improved: region is the **nearest Blueprint
  A settlement anchor** (centre 0,0; spokes r2300; on-spoke flip at
  r1150; ties keep region order), with a descriptor
  (`moralitySectorForPosition`: domain/selectable, anchor, distance,
  bearing, `offDisc`, `approximation:'nearest-settlement-anchor'`).
  Units are explicit — Three.js converts its diorama scene units
  (disc r150) to atlas space, which fixes region being pinned to
  centre in live play; 3D's live strip is not disc-space yet
  (`blueprintTerrain:false`), so it honestly resolves centre until
  the mega-map scene lands, with no invented strip→spoke mapping.
  Still an approximation: 2D derives region from the actual
  shop/zone server-side; here the shop is a menu and region follows
  where the player stands. Test-checked, not playtested.

- **Armoury till + premium consent** (Slice B overnight, 2026-12-16,
  local only): audit found the Armoury shop stock was the one live
  Shard shop bypassing the morality chain — flat tier prices
  (common 1 … legendary 8 Shards) with no standing/region till and
  no spirit-consent gate on rare+ stock, unlike the Supply Shop,
  field tools, gathering and the Seam Fence. Now Armoury buy/sell
  quotes are the engine `shopTill` quote (single display = debit
  source, settlement arithmetic, willTrade always, Shards in-game
  only, never a paid balance), and rare/epic/legendary stock waits
  while `spiritConsentGate('shop-premium')` is withheld, with the
  gate reason shown in-panel; common/uncommon essential stock and
  selling always trade, mythic stays loot-only, and a light deed
  restores consent (no soft-lock). Neutral standing leaves every
  tier price unchanged; e.g. legendary base 8 → 7 at +100, 10 at
  −96. Checked by `check:morality` (136 checks), not playtested.
  Detail: `docs/CHECKPOINT-OVERNIGHT-2026-12-16-SLICE-B.md`.

- **Premium sub-shop consent** (Slice B overnight, 2026-12-16, local
  only): field tools, bait and gathering tools were till-priced
  (quote = debit) but never read the shop-premium consent gate, so
  rare/epic rods, the rare Lantern Lure and rare/epic gathering
  tools sold while spirit consent was withheld — unlike Supply Shop
  and Armoury stock. Now `fieldToolAction`/`gatheringAction` refuse
  a *new* premium acquisition before any debit (REBIND reason, shop
  buttons show ◆ Premium waits — consent withheld, 44px), while
  common/uncommon essential stock, all-common seeds, selling and
  repair of an already-owned tool always trade (owned gear never
  revoked, no soft-lock; a light deed restores consent). Shards
  in-game only, never a paid balance. Checked by `check:morality`
  (142 checks), not playtested. The 3D sibling has the same sub-shop
  gap — not closed here. (Quest-bonus payout: closed below.)

- **Element-module store/swap parity** (Slice B overnight, 2026-12-16,
  local only): audit found Three.js was the one game whose element swap
  had no module contract — `setDomain` refused only `cipher` (a forged
  `dark`/junk id seated and persisted), a forged/legacy `cipher`
  `activeDomain` restored on load (DOMAINS carries her identity record),
  swaps did not persist until the next checkpoint, and DOMAINS colours
  drifted from the 2026-12-16 decisions (sky/orange). Now exact
  2D/Playfield `ELEMENT_MODULE_TOKENS` + `elementModuleDescriptor`
  (Wind green/Water blue/Earth amber-brown/Fire red, Dark black/red
  Kael-only, Cipher white/purple + blue holographs + green hacker text
  Ajaye-only, Ajaye blue Sleeve pre-Cipher) and fail-closed
  `resolveElementModuleSwap` drive HUD ◆ 44px buttons + keys 1-4:
  forged Dark/Cipher/junk change nothing, re-selecting the held module
  is an idempotent no-op, a real swap persists immediately (quiet
  checkpoint), moves no credits (never a paid balance), grants no power
  beyond the module signature, willTrade always. Forged save/deploy/NG+
  domains drop to the held module/Wind without resetting progress.
  Checked by `check:element-modules`, not playtested. Quest-bonus still
  has no payout surface (not invented); 3D Seam Fence caller remains
  Blueprint host-on gated (Ashley+Valerie).

- **Quest spirit bonus** (overnight, 2026-12-16, local only): audit
  found a real core reward claim the earlier "no payout surface" note
  missed — the Next Era campaign chain (`portedWiring.advanceCampaign`,
  Field Systems panel) banks operative XP/credits exactly once. The
  spirit bonus now rides that claim: +5 in-game operative credits
  (3D/Fighting parity) on credit-paying quests only (XP-only quests
  have no bonus surface), core always claims, and while
  `spiritConsentGate('quest-bonus')` is withheld the bonus waits on an
  exactly-once receipt in the campaign progress
  (`spiritBonusWaiting` → `spiritBonusPaid`); a light deed restoring
  consent pays it instantly on that deed (every deed-persistence path —
  engine actions/choices/Kael refusal/world deeds, MoralityPanel commit,
  caravan/peer-gift storage writer — calls
  `restoreWaitingQuestBonusesAfterDeed` after persisting; the gate
  decides, so dark deeds pay nothing), with panel open / next advance
  kept as backstops, never twice.
  Legacy completions with no receipt pay nothing retroactively.
  ◆ glyph+label state in the campaign list; credits in-game only,
  never a paid balance; Dark Kael-only, Cipher Ajaye-only, neither is
  the operative element. Checked by `check:ported-wiring`, not
  playtested. The sector quest chain remains derived completion with
  no payout of its own.

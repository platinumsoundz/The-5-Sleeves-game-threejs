# Economy balance — shared design (2026-12-15)

One economy design for both Three.js Sleeves games: `3d/src/economy.js`
and `threejs/src/game/economy.ts` carry identical constants/helpers, and
each game wires its payouts, prices and stamina costs from them.
Simulation: `npm run sim:economy` in either game. Checks:
`3d/test/economy-balance.test.js`, `threejs/scripts/check-economy.mjs`
(`npm run check:economy`).

Currencies (scrap/cash in 3D, Shards in Three.js) are earned in play only,
spent only in-game, and **never convert to each other, to credits, to real
money or to any paid/unified balance**, and cannot be bought. The
"~30 scrap ≈ 1 Shard" rate below is a design comparison for
time-to-afford only — there is no exchange. Canon held: four domains
(Wind/Water/Earth/Fire), Dark is a Darkness-spirit identity, Cipher is not
a domain, Rebind stabilises and does not fix, display-only titles still
pay nothing, power still costs finite energy + host stamina/fatigue.

## Anchor and targets

One standard encounter ≈ 60 XP + 45 scrap / 1 Shard. Consumables
0.3–2 encounters (3D) / 1–5 (Three.js, 1-Shard floor); uncommon upgrade
4–8 / 6; rare 9–14 / 9; epic 18–24 / 12; legendary 35–37 list / 18.
One-time authored income covers an epic outright in 3D and the whole
upgrade catalogue in Three.js, and gear also drops/crafts in 3D, so
nothing requires farming. Repeatable sources (spar, world events, drills,
respawning enemies) pay at encounter parity, not above it.

## What was wrong (audit, before)

- XP curves diverged and both walled: 3D `80×1.22^L` (cap 20), Three.js
  `100×1.35^L` uncapped — level 20 cost 2,868 XP in one, 22,178 in the
  other.
- Skill points: 1/level against sinks of 16 (3D, done at L16) and 34
  (Three.js skills+modules, done ~L27) — a grind wall in both.
- 3D cash: one-time income ≈1,021 scrap vs buy prices at 2× value
  (legendary 2,100–2,200, epic 1,080–1,440); sell-back only 25% of buy;
  survival stew 95 scrap ≈ 3–4 encounters; repeatable spar paid
  120 XP/40, double a standard encounter, in perfect safety.
- Three.js Shards: upgrades totalled 29 against ~51 one-time Shards
  (26 placed coins alone nearly bought everything), while placed coins
  also paid 30 XP each (780 free XP).
- Stamina: sprint 16/s vs 14.5/s, dodge 18 vs dash 6, cast 4, sleeve
  signature 20, regen 20 vs 19 — same bar, different games.

## After (both games, unless noted)

- XP: `90×1.18^(L-1)`, cap 20. L2 at 90 XP (~1.5 encounters), cumulative
  L10 1,717, L12 2,587, L20 11,108. Old Three.js saves migrate: threshold
  recomputed from level, XP clamped inside the level, nothing lost.
- Skill points: start 1, **+2/level**. 3D tree (16) done by L9;
  Three.js skills 14 + modules 20→13 (2/2/2/2/1/4) = 27, covered exactly
  by one-time income at L10 (start 1 + pylons 4 + boss 2 + crates 2 +
  18 from levels). Save anti-forgery budget uses the same cadence.
- 3D payouts: quest cash 700→1,050 total (XP unchanged 2,100, First Link
  450 XP/225 paid once by the console); enemies 555→590 XP, 235→360
  scrap; salvage 46→70; discoveries 50→70 XP; world-event bonuses
  25–40→40–90 XP / 10–40→25–70 scrap; spar 120/40→60/20; campaign
  quests 25/50/100→40/80/120 XP, 0/10/25→0/20/40 credits.
  One-time total: **2,820 XP → L12, 1,500 scrap, 23 skill points**.
- 3D prices: buy 2×→**1.5× value**, sell 0.5×→**0.6×** (40% of buy, no
  arbitrage). Common 60–105, uncommon 180–360, rare 390–630, epic
  810–1,080, legendary 1,575–1,650 (mythic loot-only). Craft costs
  unchanged (60–320, ~30–37% of result buy price — the discount route).
  Survival: 18/45/95/24/48/60 → 12/30/60/15/45/50 scrap, Shards 1/1/2/1/2/2
  in both games. Workshop bench stays 10.
- Three.js payouts: placed Shard 30→10 XP; crate 55→60 XP; pylon
  65→60 XP; tower 140→150 XP; enemy XP (35–100, boss 240), drops, drills
  unchanged. One-time total: **2,005 XP → L10, 62 Shards, 27 skill points**.
- Three.js prices: upgrades by tier 6/9/12/18 Shards (was 4–6, total
  29→60); trauma kit 4→5; other consumables 1–2 unchanged.
- Stamina (identical): pool 100 +4/level (Three.js now grows too),
  sprint 14/s (~7.1s), glide 7/s, dodge/dash 12, jump/light action 6,
  signature 15, ultimate 20, regen 22/s grounded (11 air, ×1.25
  sanctuary) after 0.6s delay; full refill ~5.1s at L1.

## Not changed

Display-only rewards (chapter/boss-rush/course/minigame titles) still pay
no XP/currency. Loot rarity weights, level requirements, crafting
materials, mount stamina and Sleeve energy costs are untouched. No
playtest yet — these are simulation-checked numbers, not feel-checked.

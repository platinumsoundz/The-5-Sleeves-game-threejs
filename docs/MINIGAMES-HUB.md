# Minigames hub + Sleeve Fishing + Lantern Drift Pairs + Pylon Pulse Rhythm

Original, self-contained hub in the Guild menu, written for this
project — no third-party minigame code, assets or names are used.

## What ships

- **Sleeve Fishing** (`src/game/minigames.ts`,
  `src/components/MinigamesHub.tsx`) — cast-power sweep, bite wait,
  three reel hits. Display points and catch records on this device
  only; they grant nothing and never map to credits or any paid
  balance.
- **Lantern Drift Pairs** (`src/game/lanternDrift.ts`) — the second
  playable slot, cross-pollinated with the 3D game's Lantern Drift:
  both deal the identical seeded deck, score identically (100 per
  pair, −15 per mismatch, 600 max; S Lantern Keeper / A Mist Reader /
  B Drift Watcher / C First Lights) and share the
  `five-sleeves.lantern-drift.v1` record contract. Twelve face-down
  lanterns, six pairs, flip two at a time; a mismatch stays visible
  until the next flip so it can be memorised. The seed-42 deck is
  pinned in `scripts/check-lantern-drift.mjs` and in the 3D game's
  `test/lantern-drift.test.js`, so the boards cannot drift apart.
- **Pylon Pulse Rhythm** (`src/game/pulseBell.ts`) — the third
  playable slot, cross-pollinated with the 3D game's Ember Bell: both
  deal the identical seeded pulse plan, judge identically (perfect
  ≤60 ms / good ≤140 ms / ok ≤260 ms; 800 max; S Bell Keeper / A
  Pulse Reader / B Ember Listener / C First Rings) and share the
  `five-sleeves.pulse-bell.v1` record contract. Eight pulses at
  readable 900–1400 ms intervals; strike as each lands. The seed-42
  plan is pinned in `scripts/check-pulse-bell.mjs` and in the 3D
  game's `test/pulse-bell.test.js`.
- **Locked original shell** — Basalt Breaker Trials is a locked,
  unselectable slot with no game behind it yet.

## Rewards and persistence

Display-only titles by grade. No XP, cash, items, healing or Sleeve
power; the campaign save is untouched. Personal bests persist on this
device only, separate from campaign saves.

Forged-safe: a finished Lantern Drift board or Pulse Rhythm session is recorded
only after its score is recomputed from the seed and flips/strikes — forged
claims, illegal flips, unfinished boards and padding after completion
record nothing. A hand-edited store cannot invent a best: no sessions
means no best, scores cap at each game's maximum, and grade/label are
always re-derived. Corrupt JSON and quota failures are safe.

## Canon guards

The four elemental domains are Wind, Water, Earth and Fire. Cipher is
not a hub slot, not a domain, not a lantern and never selectable;
Dark is the Darkness-spirit identity (Cipher-adjacent, not a fifth
domain) and appears in neither game. There is no combat here, so the
telegraph readability floor does not apply. Presentation follows the
shared Unity style, with 44 px+ controls, reduced-motion handling and
every result also announced as text (never colour alone).

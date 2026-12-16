# The 5 Sleeves Game — Three.js

**The Three.js 3D game: one of the live 5 Sleeves siblings, sharing the
same story, world and design across platforms.**

**Unity and Three.js are equal** (platinum, 2026-12-16): neither
supersedes the other. The Unity game (`The-5-Sleeves-Game`) and this
Three.js game are peer flagship 3D builds; the 2D, Fighting Game and
Roblox games are live siblings that cross-pollinate with this one
(shared canon, Blueprint A world, presentation and systems), Cipher
Scanner stays doc-only/Ashley-gated, and the older 3D prototype
(`The-5-Sleeves-3D`) is a legacy donor whose features port here — that
donor relationship is the only supersession. Nothing here puts a
sibling game on hold.

World Atmosphere + Disasters (`src/game/worldAtmosphere.ts`, checks in `scripts/check-world-atmosphere.mjs`) — shared verbatim with the 3D game: 12-minute living clock (Living Clock preset default; daylight/dusk/cipher-night pin the hour), blended weather fronts, Blueprint A region flavour (Dark a region, domain null), sun/moon/stars sky, fog, player-following shadows, rain/snow/leaves/embers/mist particles, synth ambience (personal hooks ineligible until hash-pinned) and disasters (hurricane, acid rain, asteroid rain, blizzard, Fire-only lava rain) with warnings, shelter and effects. Test/build-checked, not playtested.

## The decision (platinum, 2026-12-16; supersedes the 11 Dec plan)

- Unity and Three.js are equal peer 3D games. The 2026-12-11 "one final
  game, everything else on hold" plan (Ashley) no longer governs; see
  `docs/GAME_PLAN.md` for the corrected ruling and the historical plan.
- The other games are live siblings, not merged away: 2D, Fighting Game
  and Roblox keep developing and cross-pollinate (same stories/designs,
  different places, platforms and code); every game links back to The
  Guild. Cipher Scanner is doc-only pending Ashley.
- The 3D prototype is a legacy donor: its features port into this
  Three.js game (`docs/FEATURE-PARITY-3D-TO-THREEJS.md`), and it is not
  a live sibling surface.
- Shared modes/design across the flagship builds: offline story,
  online custom character, and fighting — implemented per platform.

## Engine

- **Three.js + React + Vite** (this repo; Capacitor wrapper for Android).
- The Unity sibling runs Unity 6.7 LTS in its own repo; presentation
  (menus, BGM, artwork) is shared so the games feel like one family.
- The Guild launches the games. Ashley's music scores them. The comic
  is the story they follow.

## Canon (essentials)

- Ajaye, 16, 5'6" / 168 cm, slim and athletic, blue eyes, tight curls that drop down, layered dark charcoal outfit, blue Sleeve on the LEFT FOREARM only.
- Cipher: holographic blue, long braids, gold hoops, purple orb. Objects she plays with are holographic purple. Text in her space is matrix green. "Not Valerie. Not a copy. Cipher."
- Four elemental domains: Wind (green), Water (blue), Earth (amber-brown), Fire (red); Dark is black/red. Dark is reserved for Kael only and Cipher is reserved for Ajaye only — the two spirits turned into artificial intelligence, exclusively bonded; the Dark region is a region, not a fifth domain, and neither identity is selectable by any other character/player. Cipher (non-playable; AI sparring hologram only in fighting modes) appears only after the first tower is stabilised.
- Rebind stabilises the world; it does not fix it. Setting is about 2036, five years after collapse. Towers stabilise local conditions, never a planetary reset.
- Sensei bouts are first to 3 clean touches and nonlethal — stop at the yield. Spirits are intelligent agents: power needs willing cooperation, finite Sleeve energy and host stamina (charging a Sleeve does not rest the host). Blueprint A: disc r4600, settlements r2300, towers r3700. Canon regression checks: `node scripts/check-canon.mjs`.
- The full canon lives in the Canon Bible (Google Drive). Proposed changes go in `Canon-Bible-v2.1-proposed-changes.md`, never by editing the Bible directly.

## Project notes (for ChatGPT and Muse)

- `docs/GAME_PLAN.md` — the full game plan: modes, what carries over, what doesn't, next steps.
- `docs/ASSET_LIBRARY.md` — the free asset library (characters, animations, environments, code templates) this game is built from. It lives on the dev PC at `D:\game-assets\`.
- `docs/` is the source of truth for decisions. If a decision changes, update the docs in this repo first, so every AI working on the game reads the same plan.

## Working rules

- Nothing merges, deploys or goes live without Ashley's explicit approval for that action.
- Free assets only, unless Ashley approves otherwise.
- The Unity project folder is a Git repo. Commit the project (Assets, ProjectSettings, Packages). Never commit `Library/`, `Temp/`, `Logs/`, `obj/`, build output, or the raw asset library. Only assets actually used in the game go into this repo.
- Big raw asset packs stay on the dev PC at `D:\game-assets\` (the local source library), not in this repo. GitHub has a 5 GB repo limit and a 100 MB per-file limit.

## Status (11 Dec 2026)

- Repo created, docs landed. Unity Editor installing to D:.
- Ajaye 3D model: v6 built in Blender from the Human Base Meshes stylised male (1.68 m, 17-bone rig). v7 to be built from the asset library. Curly hair is the main gap: the free Quaternius pack has no curly hairstyle and no Teen body.
- Asset library landed on D: (see `docs/ASSET_LIBRARY.md`): Quaternius animations (43 actions), Shooter Asset Library (3,309 models), Unity/Godot controller templates.
- Next: finish Ajaye v7, set up the Unity project in this repo, get Unity Starter Assets in, build story mode first, then fighting, then online.

## Deployment & APK (owner deployment)

Web: Vercel (Vite) — `npm run build`, output `dist`, see `vercel.json`.
Android: Capacitor wrapper config in `capacitor.config.json`; owner build/signing steps in `docs/APK-BUILD.md`.

**Settled (platinum, 2026-12-16):** Unity and Three.js are equal — this
repo makes no "final game" claim over the Unity sibling, and the other
games are live siblings. Nothing deploys without the relevant approval
(see Working rules).

## Local build status 2026-12-14 (final polish)
Local-only work, no push from this account; other account pushes. Branches-only for Blueprint A handover work — no merge/publish without Ashley approval + Valerie go-ahead. Syntax/test-checked is not playtested.
Includes: real BGM (Sakura Haze/Darkness Awaits/KungFu combat-arena-boss-raid, hash-pinned; synth only on load failure; KungFu rights platinum-confirmed, not independently verified), Unity menu backgrounds, Platinum Studioz startup video, Blueprint A mega-map (disc r4600, centre+Training Yard, settlements r2300, towers r3700, Dark region not domain), shared world design/sprites, menus/pause/skill/cash over Unity artwork with touch/mouse/arrows/WASD/D-pad, boss rush, NG+, companions+difficulty, replay/ghost, story, cosmetics, i18n/a11y, photo/daily, guild social, raids, marketplace, housing, mounts, minigames, season pass, region dressing, NPC dialogue/story, scenes/walk-ins/win-draw-lose where applicable.
Owner steps: push, deploy, APK signing/appId freeze, Roblox Studio scan/DataStore/asset uploads+IDs, Guild canonical origin, device/phone playtest.

Expedition Stamp Card (`src/game/expeditionStamps.ts`, checks in `scripts/check-expedition-stamps.mjs`) — shared with the 3D game: eleven stamps over the locked Blueprint A map (centre, five settlements r2300, five towers r3700; Dark a region, domain null), visits judged by recomputed distance within 120 units, display-only tiers up to Full Circuit (1300 pts), seeded daily featured stamp, nearest-unstamped guidance, forged-safe local store. Stamp-card panel wired into the Minigames hub (display-only; world-host visit recording still pending); test-checked, not playtested.

Course Trials (`src/game/courseTrials.ts`, checks in `scripts/check-course-trials.mjs`) — four original pastimes in the Minigames hub beside the domain slots, shared seeded design with the 3D game (seed 42 pinned in both): Sakura Rooftop Run parkour course (ten rooftops, Training Yard → settlement ring r2300 → tower scaffold r3700), Mistfall Obby obstacle course (eight clue-read platform stages), Tower Sigils card game (five tricks, trump rotates Wind/Water/Earth/Fire then a Dark-region no-trump trick; Cipher Echo only after the first tower is stabilised), and Pylon Stack block drop. Display-only titles, forged-safe local records; test-checked, not playtested.

Hunger, thirst and scent (`src/game/survival.ts`, checks `scripts/check-survival.mjs`) — shared identically-seeded design with the 3D game (seed 20261214, pinned source layout in both suites): hunger/thirst meters deplete with exertion and weather (Sanctuary slower), tiered debuffs to speed/stamina/attack plus empty-meter HP drain floored at 1 HP, six food/water/scent-mask supplies in the Supply Shop (in-game Shards only; eat [7], drink [8], mask [9]), 18 seeded forage/well/pond/spring sources across centre and the Wind/Water/Earth/Fire spokes plus the Dark region (not a domain) with markers and regrow cooldowns, scent trail points enemies track, and wind/weather-modified enemy scent detection (downwind far, upwind almost none; rain/snow/ash/storm wash scent, fog does not). HUD hunger/thirst meters + scent/wind indicator; persisted in the story save (trail transient). Test-checked, not playtested.

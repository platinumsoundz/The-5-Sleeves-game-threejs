# The 5 Sleeves Game

**One game. Three modes. Everything the 5 Sleeves universe was building toward, in a single 3D game.**

This repo is the home of the final 5 Sleeves game. It supersedes all previous 5 Sleeves game repos (2D, 3D, Fighting Game, Roblox, Cipher Scanner), which are on hold. All ideas from those games are ported into this one.

## The decision (Ashley, 11 Dec 2026)

- One big final 3D game with multiple modes inside it.
- No separate 2D game. A 2.5D fixed-camera mode (side-scroller / top-down, still 3D) is possible later but not needed.
- The fighting game is 3D, using the game's own 3D models, not 2D sprites.

## Modes

1. **Offline story mode** — single-player, third-person (optional first-person). The story from the comic: Ajaye, the towers, Rebind, the Sleeves, Cipher. Exploration, missions, combat.
2. **Online custom character mode** — multiplayer. Players build their own character (bodies, hair, outfits from the asset library) and play online.
3. **Fighting game mode** — Street Fighter-style fighting with the game's 3D models. Possibly with a custom character option too.

## Engine

- **Unity 6.7 LTS (6000.7.0f1)** — Editor + Android Build Support + Windows IL2CPP Build Support.
- Installed on the dev PC at `D:\Unity\Editor\6000.7.0f1` (C: is too full for it).
- Unity Starter Assets (free, third-person + first-person controllers) are the starting point for movement and camera.
- The Guild launches this game. Ashley's music (Platinum-Assets `Audio/`) scores it. The comic is the story it follows.

## Canon (essentials)

- Ajaye, 16, 5'6" / 168 cm, slim and athletic, blue eyes, tight curls that drop down, layered dark charcoal outfit, green Sleeve on the LEFT FOREARM only.
- Cipher: holographic blue, long braids, gold hoops, purple orb. Objects she plays with are holographic purple. Text in her space is matrix green. "Not Valerie. Not a copy. Cipher."
- Four elemental domains: Wind, Water, Earth, Fire. Cipher is a fifth distinct identity, not a domain.
- Rebind stabilises the world; it does not fix it. Setting is about 2036, five years after collapse.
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

**Decision pending:** this repo's "final game" claim vs the Unity game needs owner/Ashley confirmation before promotion or public redeployment. Nothing deploys without Ashley's explicit approval (see Working rules).

## Local build status 2026-12-14 (final polish)
Local-only work, no push from this account; other account pushes. Branches-only for Blueprint A handover work — no merge/publish without Ashley approval + Valerie go-ahead. Syntax/test-checked is not playtested.
Includes: real BGM (Sakura Haze/Darkness Awaits/Ajaye jingle, hash-pinned; KungFu synth pending source), Unity menu backgrounds, Platinum Studioz startup video, Blueprint A mega-map (disc r4600, centre+Training Yard, settlements r2300, towers r3700, Dark region not domain), shared world design/sprites, menus/pause/skill/cash over Unity artwork with touch/mouse/arrows/WASD/D-pad, boss rush, NG+, companions+difficulty, replay/ghost, story, cosmetics, i18n/a11y, photo/daily, guild social, raids, marketplace, housing, mounts, minigames, season pass, region dressing, NPC dialogue/story, scenes/walk-ins/win-draw-lose where applicable.
Owner steps: push, deploy, APK signing/appId freeze, Roblox Studio scan/DataStore/asset uploads+IDs, KungFu source, Guild canonical origin, device/phone playtest.

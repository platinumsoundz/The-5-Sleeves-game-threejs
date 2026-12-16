# The 5 Sleeves Game — The One Game (Final Plan)

**Decided by Ashley, 11 December 2026, 02:31 GMT. This replaces the earlier unified-game plan.**

## The decision

All other games are on hold. There is ONE game now: **The 5 Sleeves Game**, in the new GitHub repo **platinumsoundz/The-5-Sleeves-Game** (created 11 Dec 2026, private, default branch main, empty at creation).

Every current game is superseded by this new game:
- The-5-Sleeves-2D — on hold, ideas merged into the one game.
- The-5-Sleeves-3D — on hold, ideas merged into the one game.
- The-5-Sleeves-Fighting-Game — on hold, fighting becomes a mode in the one game.
- The-5-Sleeves-Roblox — on hold.
- The-5-Sleeves-Cipher-Scanner — on hold.

No separate 2D game anymore. If a 2D-style view is ever wanted, it would be a 2.5D mode inside the 3D game: all still 3D, but the camera fixed to make it play like a side-scroller or top-down view. Ashley does not think it is needed.

## The one game

**One 3D game, multiple modes inside it.** All ideas from the other games ported into this one.

### Modes

1. **Offline story mode** — the single-player story from the comic. Ajaye, the towers, Rebind, the Sleeves, Cipher. Third-person (with optional first-person). Exploration, missions, combat.
2. **Online custom character mode** — multiplayer with a custom character creator. Players make their own character (using the asset library: bodies, hairstyles, outfits, customisation) and play online.
3. **Fighting game mode** — Street Fighter-style fighting, but with the 3D models from the game (not 2D sprites). Possibly with a custom character option too. Uses the same Ajaye model, rig and animations as the rest of the game.

### Engine

Unity hosts the game (the 3D third-person core, the fighting mode, the online mode). The Godot work is on hold along with the other games; if a Godot piece is ever needed, it lives inside this one game, not as a separate app.

### What carries over

- **Ajaye** — the 3D model being built in Blender (currently v6, working toward v7 from the asset library). Blue Sleeve on the left forearm only. Tight curls that drop down. 16, 5'6" / 168 cm, slim and athletic, blue eyes, layered dark charcoal outfit.
- **The comic** — the story the game follows (Book One and beyond).
- **Ashley's music** — scores the game and is available to the Guild music player.
- **The asset library** — D:\game-assets\ on the desktop, documented in docs/ASSET_LIBRARY.md. Characters, animations, environments, weapons, vehicles, nature, props, and the Unity/Godot code templates. This is what the game is built from.
- **The Guild** — launches the one game.

### What does NOT carry over

- The old 3D game assets (bad and blocky, not being salvaged).
- The 2D sprite fighting game (superseded by the 3D fighting mode).
- The separate 2D game (superseded; its ideas merge into the 3D game).
- Separate apps for separate modes. Everything is one game with modes inside it.

## Canon (unchanged)

- Ajaye's Sleeve is blue, left arm, forearm only.
- Cipher is holographic blue; objects she plays with are holographic purple; text in her space is matrix green.
- Four elemental domains: Wind, Water, Earth, Fire. Cipher is reserved for Ajaye only and Dark for Kael only (the two spirits turned artificial intelligence, exclusively bonded; platinum 2026-12-15) — neither is a domain or a selectable identity for anyone else.
- Rebind stabilises the world; it does not fix it.
- Setting is about 2036, roughly five years after collapse.
- Five-book saga, 75-chapter outline; only Book One is fully designed.
- "Not Valerie. Not a copy. Cipher."

## Next steps

1. Finish the asset library (curly hair for Ajaye is the main gap — the free Quaternius pack has no curly hairstyle and no Teen body, so the Blender base mesh is the Teen body and the hair must be sculpted or found elsewhere).
2. Build Ajaye v7 from the best parts of the library.
3. Set up the Unity project in The-5-Sleeves-Game (Unity Editor 6.7 LTS installing to D:\Unity\Editor\6000.7.0f1 on the desktop).
4. Get the Unity Starter Assets (free, third-person + first-person controllers) into the project.
5. Build the story mode first, then the fighting mode, then the online custom character mode.
6. The Guild launches it.

## What this replaces

The earlier plan (5-Sleeves-Unified-Game-Plan.md, 11 Dec 2026) had Unity hosting a 3D core plus a separate Godot game (fighting + 2D exploration) living inside Unity. That plan is superseded by this one: one game, one repo, all 3D, modes inside it.

# The 5 Sleeves Games — Plan (corrected 2026-12-16)

**Current ruling (platinum, 2026-12-16): Unity and Three.js are equal.**
Neither flagship 3D build supersedes the other. The 2D, Fighting Game
and Roblox games are live siblings — same stories and designs in
different places, platforms and code — cross-pollinating with the
flagships and linking back to The Guild. Cipher Scanner stays
doc-only/Ashley-gated. The older 3D prototype is a legacy donor whose
features port into the Three.js game; that donor relationship is the
only supersession, and no sibling game is on hold.

Dark is reserved for Kael only and Cipher for Ajaye only (the two
spirits turned artificial intelligence, exclusively bonded); new
operatives choose one of Wind/Water/Earth/Fire. Element colours: Water
blue, Fire red, Wind green, Earth amber-brown, Dark black/red; Ajaye's
Sleeve is blue until Cipher appears; Cipher is white/purple with blue
holographs and green hacker text. The fifth tower is the Spirit tower
(spirit/AI/life/chakra + technology, linking the other four).

## Historical decision (Ashley, 11 December 2026 — superseded, kept for the record)

The 11 Dec plan put every other game on hold behind one Unity game
(**The 5 Sleeves Game**, platinumsoundz/The-5-Sleeves-Game): 2D, 3D,
Fighting Game, Roblox and Cipher Scanner were all to merge into it,
with no separate 2D game. That is no longer the ruling — see the
2026-12-16 correction at the top of this file: Unity and Three.js are
equal, the siblings are live, and only the 3D prototype is a
legacy donor to Three.js.

## The one game (historical 11 Dec framing — superseded above)

**Historical framing:** one 3D game, multiple modes inside it. The modes below remain the shared flagship design; the games themselves are live siblings (see top).

### Modes

1. **Offline story mode** — the single-player story from the comic. Ajaye, the towers, Rebind, the Sleeves, Cipher. Third-person (with optional first-person). Exploration, missions, combat.
2. **Online custom character mode** — multiplayer with a custom character creator. Players make their own character (using the asset library: bodies, hairstyles, outfits, customisation) and play online.
3. **Fighting game mode** — Street Fighter-style fighting, but with the 3D models from the game (not 2D sprites). Possibly with a custom character option too. Uses the same Ajaye model, rig and animations as the rest of the game.

### Engine

Unity hosts its own flagship build (the 3D third-person core, the fighting mode, the online mode) as an equal peer of the Three.js game; the sibling games are live, not on hold.

### What carries over

- **Ajaye** — the 3D model being built in Blender (currently v6, working toward v7 from the asset library). Blue Sleeve on the left forearm only. Tight curls that drop down. 16, 5'6" / 168 cm, slim and athletic, blue eyes, layered dark charcoal outfit.
- **The comic** — the story the game follows (Book One and beyond).
- **Ashley's music** — scores the game and is available to the Guild music player.
- **The asset library** — D:\game-assets\ on the desktop, documented in docs/ASSET_LIBRARY.md. Characters, animations, environments, weapons, vehicles, nature, props, and the Unity/Godot code templates. This is what the game is built from.
- **The Guild** — launches the games.

### What does NOT carry over

- The old 3D game assets (bad and blocky, not being salvaged).
- (Historical) The 2D sprite fighting game was to be superseded by the 3D fighting mode; the Fighting sibling is live.
- (Historical) The separate 2D game was to merge into the 3D game; the 2D sibling is live and cross-pollinates.
- (Historical) Separate apps for separate modes. Superseded: sibling games are live peers sharing design.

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

The earlier plan (5-Sleeves-Unified-Game-Plan.md, 11 Dec 2026) had Unity hosting a 3D core plus a separate Godot game (fighting + 2D exploration) living inside Unity. That plan was superseded by the 11 Dec plan, which the 2026-12-16 ruling at the top of this file in turn supersedes: Unity and Three.js equal, siblings live.

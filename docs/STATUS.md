# Status - 11 Dec 2026

## Where things stand
- Unity 6.7 (6000.7.0f1) 3D project lives in this repo (Assets/, Packages/, ProjectSettings/). Opens cleanly headless.
- Curated starter assets imported and verified: Ajaye v6 FBX (WIP proof, 17-bone rig), Quaternius Superhero M/F base characters + 16 hairstyle FBXs, UAL1 animation library (43 actions), 132 weapons, 65 NPC characters + 16 enemies, 100 starter environment models, MolassesLover third-person controller scripts.
- glTFast 6.21.0 added (Packages/manifest.json) - Unity has no native GLB import.
- Android SDK/NDK/JDK are set up on the desktop (SDK D:\Android\Sdk, NDK 27.2.12479018, JDK 17.0.21.1) for future Android builds.

## Known caveats
- 181 models render white/untextured: they reference a colormap.png the shooter library doesn't ship. A plain-white placeholder stands in for now; swap in the real Kenney colormaps per kit later.
- The 25 starter props are all food (alphabetical pick). Re-pick a balanced mix when the first environment is built.
- Assets/ has no SampleScene yet (headless project creation doesn't generate one; appears on first GUI open).
- Ajaye v6 is a proof, not production: materials, hair, jacket, boots and Sleeve all need the v7 pass.

## What's next (in order)
1. Story mode core first: third-person controller, Ajaye in a first level, camera, movement, basic combat.
2. Fighting mode next: Street Fighter-style, using the same 3D models.
3. Online custom-character mode after that.
4. Obtain Unity Starter Assets (free, via Asset Store) as the preferred controller; MolassesLover is the interim.
5. Build Ajaye v7 from the Blender base mesh (fix the v6 list above).
6. Raw asset packs stay on D:\game-assets\ - only import what the project uses.

## Working rules
- Free assets only. Commit only used assets. No merges/deploys without Ashley's approval. ChatGPT does the heavy lifting; Muse steps in only where ChatGPT can't.
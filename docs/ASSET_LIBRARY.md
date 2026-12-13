# 5 Sleeves Free Asset Library

A library of free assets that work together for character creation, customisation, NPCs, animation and world building. All CC0 unless noted. No paid assets. Everything is free to use, modify and ship in a commercial game.

This library feeds the one game: The 5 Sleeves Game (offline story, online custom character, 3D fighting modes). See docs/GAME_PLAN.md.

## Location

- Working folder (C:): `C:\Users\plati\game-assets\` (C: has only ~9 GB free — use for small files only)
- Main library (D:): `D:\game-assets\` (D: has ~131 GB free — use for downloads and extracts)

## Characters (bases)

| Asset | Source | Licence | What it is | Status |
|---|---|---|---|---|
| Blender Human Base Meshes v1.4.1 | Blender Studio / blender.org demo files | CC0 | Stylised male/female/realistic base meshes for sculpting. 382 meshes. Stylised male is GEO-body_male_stylized (12,502 verts). | Downloaded, verified (SHA-256 match). At `C:\Users\plati\human-base-meshes\`. Used for Ajaye v6. |
| Quaternius Universal Base Characters | quaternius.com / itch.io | CC0 | 6 game-ready bodies (Superhero/Regular/Teen x M/F), 20 hairstyles, humanoid rig, FBX + glTF, ~13k tris. Teen male is the right age for Ajaye. | **Downloaded, recovered and extracted, BUT the free Standard version is a subset.** The licence file states: "This is the standard FREE version of the Universal Base Characters Kit, which only contains a portion of the models. You can buy the SOURCE version which has all the models with rigged .blends." What the free Standard actually contains: only 2 bodies (Superhero Male and Superhero Female), 6 hairstyles (Beard, Buns, Buzzed, BuzzedFemale, Long, SimpleParted), 2 eyebrows. **No Teen body and no curly hairstyle in the free version.** The full 6-body / 20-hairstyle pack is the paid Source version. For Ajaye, the Blender Human Base Meshes stylised male (already used in v6) remains the best free Teen body. Curly hair will need to be sculpted in Blender or found from another free source. Zip saved at D:\game-assets\characters\Universal_Base_Characters_Standard.zip (128,968,391 bytes). Extracted to D:\game-assets\characters\quaternius-base\. |
| KayKit Adventurers | kaylousberg.itch.io | CC0 | 5 low-poly characters + 25 accessories, shared rig, ~1k tris each. Good for NPCs. | To gather. |

## Animations

| Asset | Source | Licence | What it is | Status |
|---|---|---|---|---|
| Quaternius Universal Animation Library | quaternius.itch.io | CC0 | 120+ humanoid animations: 8-direction locomotion, jog, sprint, crawl, swim, combat, gun, emotes, deaths. Root-motion and in-place versions. FBX, GLB, Blend. | Downloaded, verified, extracted. Standard version has 43 actions in the FBX (not 120+ — the 120+ count is the full library/Source version). Actions: T-Pose, Crouch (fwd/idle), Dance, Death, Driving, Fixing/Kneeling, Hit (chest/head), Idle (loop/talking/torch), Interact, Jog, Jump (land/loop/start), PickUp, Pistol (aim down/neutral/up, idle, reload, shoot), Punch (cross/jab), Push, Roll, Sitting (enter/exit/idle/talking), Spell (enter/exit/idle/shoot), Sprint, Swim (fwd/idle), Sword (attack/idle), Walk (formal/loop). 1 armature, 65 bones. Files: UAL1_Standard.fbx (23.8 MB) and UAL1_Standard_RM.fbx (23.8 MB) in the Unity folder, plus GLB versions in Unreal-Godot. At D:\game-assets\animations\quaternius-ual1\. |
| Quaternius Universal Animation Library 2 | quaternius.itch.io | CC0 | 130+ animations: combat combos, parkour, farming, fishing, zombie locomotion. | To gather. |
| KayKit Character Animations | kaylousberg.itch.io | CC0 | 161 humanoid clips (general, movement, melee, ranged, magic, emotes, tools). Built for KayKit rigs, retargetable. | To gather. |
| Mixamo | mixamo.com (Adobe) | Free, Adobe terms | Auto-rig a character and download animations in the browser. Free with an Adobe account. | Browser service, use as needed. |
| KinemIQ free animations | kinemiq.app | 175 clips CC0, 285 clips CC-BY | 460 clips (locomotion, combat, etc.) on one humanoid skeleton. FBX/GLB/BVH. | To gather as needed. |

## Outfits / clothes

| Asset | Source | Licence | What it is | Status |
|---|---|---|---|---|
| Quaternius Modular Character Outfits (Fantasy) | quaternius.itch.io | CC0 | 12 outfits, 62 mix-and-match parts, 3 colour variants each. Built for Universal Base Characters on the same skeleton. | To gather. |
| Kenney Blocky Characters | kenney.nl | CC0 | One model, 18 texture skins, 27 animation clips. | To gather. |

## Environments / world

| Asset | Source | Licence | What it is | Status |
|---|---|---|---|---|
| **Shooter Asset Library** | GitHub: Touhid-HZ/shooter-asset-library | CC0 | **3,309 free CC0 models, all single .glb files.** Buildings 901, nature 614, sci-fi 516, vehicles 480, props 440, prototype 145, weapons 132, characters 65, enemies 16. Curated from Kenney and Quaternius. Every model has a rendered preview image and a live 3D viewer on the gallery page. | **Cloned and verified: 3,309 GLB files, 458.9 MB.** Category counts confirmed on disk: buildings 901, characters 65, enemies 16, nature 614, props 440, prototype 145, sci-fi 516, vehicles 480, weapons 132. At D:\game-assets\shooter-library\. Folders: assets\ (with k- prefix for Kenney, q- prefix for Quaternius) and previews\. |
| Kenney 3D kits (50 packs) | kenney.nl | CC0 | City, nature, dungeon, furniture, food, vehicles, space, pirate, platformer kits. Consistent low-poly style. GLB, FBX, OBJ. | Largely covered by the shooter-library clone (Kenney models). Individual kits to gather only if a specific one is missing. |
| Poly Haven | polyhaven.com | CC0 | Realistic models, PBR textures, HDRIs. Open API, no key. | To gather via API as needed. |
| Quaternius environments | quaternius.com | CC0 | Nature, city, dungeon, vehicles, creatures. Same stylised style as the characters. | Largely covered by the shooter-library clone (Quaternius models). Individual packs to gather only if a specific one is missing. |

## Sky / lighting

| Asset | Source | Licence | What it is | Status |
|---|---|---|---|---|
| Poly Haven HDRIs | polyhaven.com | CC0 | Sky, sun and cloud HDRIs for lighting and backgrounds. Open API, no key. | To gather via API as needed. |
| Kenney Sky / clouds | kenney.nl | CC0 | Cloud and sky props in the Nature and Platformer kits. | In the shooter-library clone / Kenney kits. |

## Code / templates (Unity and Godot)

These are free scripts and starter projects, not models. They give you a working character controller, camera, combat, inventory and more, so you don't write them from scratch.

### Unity (free)

| Asset | Source | Licence | What it is | Status |
|---|---|---|---|---|
| Unity Starter Assets (Third Person + First Person) | Unity Asset Store (free) | Unity Companion Licence | Official Unity third-person and first-person controllers. Fully rigged animated Humanoid character, playground scene, level prototyping prefabs, mobile touch controls. Works with Unity 2022.3 LTS and Unity 6 LTS. Requires Input System + Cinemachine. | Get in Unity via Package Manager / Asset Store (free). Not a direct download. |
| Invector 3rd Person Controller – Basic Locomotion LITE | Unity Asset Store (free) / GitHub | Free | Sets up a 3D character in seconds. Character Creator auto-builds the controller, camera and capsule collider. | To get from the Asset Store. |
| EasyStart Third Person Controller | GitHub: conradosaud/ThirdPersonPack | Free, open source | Only 2 scripts (CameraController.cs + ThirdPersonController.cs). Simple, modular. | Cloned: 152 files, 19.4 MB. At D:\game-assets\code\easystart-unity-tpc\. |
| MolassesLover third-person-unity-controller | GitHub: MolassesLover/third-person-unity-controller | MIT | Free open-source Unity player framework, modular. | Cloned: 60 files, 3.4 MB. At D:\game-assets\code\molasses-unity-tpc\. |
| Active Ragdoll | GitHub: Atthree/ActiveRagdoll | Free | Physics-driven wobbly character controller for Unity 6 (Gang Beasts style). Works with any Humanoid character. | To gather. |

### Godot 4 (free)

| Asset | Source | Licence | What it is | Status |
|---|---|---|---|---|
| GDQuest Godot 4 3D Third Person Controller | GitHub: gdquest-demos/godot-4-3d-third-person-controller | MIT (code), CC-BY 4.0 (assets) | Run, jump, melee attack, aim, shoot, throw grenades. Flying wasp + beetle enemies, breakable crates, jumping pads, coins. Plug-and-play Player scene. | Cloned: 424 files, 31.7 MB. At D:\game-assets\code\gdquest-godot4-3d-controller\. |
| Godot 4 Third Person Combat Prototype | GitHub: Snaiel/Godot4ThirdPersonCombatPrototype | Open source | Third-person combat: movement, camera, animations, combat, enemy AI, UI, sound, music. Sekiro-inspired. Uses Mixamo models/animations. | Cloned: 541 files, 344.8 MB. At D:\game-assets\code\godot4-third-person-combat\. |
| Jeh3no Godot Third Person Controller | GitHub: Jeh3no/Godot-Third-Person-Controller | Free | Finite-state-machine controller, camera modes (default, aim/shooter, above shoulder), animated character, test map. Godot 4.4–4.7. | Cloned: 166 files, 6 MB. At D:\game-assets\code\jeh3no-godot-tpc\. |
| Godot 3D Soulslike Game Template | itch.io: dar7hvad3r | Free content pack | Complete Action RPG: movement, melee combat, equipment, inventory, enemy AI, checkpoints, save slots, world progression. Godot 4.7+. | To gather. |
| Godot 3D Multiplayer Template | Godot Asset Store | MIT | 3D multiplayer: movement, sessions, inventory, equipment, chat, world items, dedicated-server support. | To gather. |

### Blender (free tools)

| Asset | Source | Licence | What it is | Status |
|---|---|---|---|---|
| Rigify | Built into Blender | Free | Auto-rigging: generates a full humanoid rig with IK/FK controls from a meta-rig. | Already in Blender 4.5. |
| Blender Human Base Meshes | Blender Studio (already downloaded) | CC0 | The base meshes Ajaye v6 is built on. | Downloaded. |
| CharMorph / MB-Lab | GitHub | Free / open source | Character creation add-on (MB-Lab archived 2024, development moved to CharMorph). Generates parametric humans. | To evaluate if needed. |

## How the pieces fit together

- **Ajaye**: Blender Human Base Meshes stylised male (already the v6 base) OR Quaternius Teen male. Reshaped to 1.68 m, slim athletic, tight curls, green Sleeve on left forearm, hanging clothes. Rigged with a humanoid rig.
- **NPCs**: Quaternius base bodies (Regular/Teen, M/F) + KayKit characters, with different hairstyles, outfits and skin/eye colours. Same rig, so animations retarget across all of them.
- **Animations**: Quaternius Universal Animation Library (and Library 2, KayKit) retargeted to the humanoid rig. One set of animations drives Ajaye and all NPCs.
- **Outfits**: Quaternius Modular Outfits swap by toggling meshes on the same skeleton. Clothes for Ajaye and NPCs.
- **World**: Kenney kits + Quaternius environments + Poly Haven textures/HDRIs for the settlement, towers and open world.

## Licences to record per file

- CC0 = public domain, no credit needed, free for commercial use, can modify and redistribute.
- CC-BY = free for commercial use, credit the creator.
- Mixamo = royalty-free under Adobe terms, free with an Adobe account.
- Always save a copy of the licence text and the page URL with each download, with the date.

## Status (11 Dec 2026)

- Both Quaternius downloads landed and are verified: the Animation Library (43 actions, at D:\game-assets\animations\quaternius-ual1\) and the Base Characters Standard pack (2 bodies, 6 hairstyles, at D:\game-assets\characters\quaternius-base\). The Base Characters download stalled twice in Chrome but the complete file was recovered from the browser temp file.
- The Shooter Asset Library is cloned and verified (3,309 GLB files, 458.9 MB).
- The code templates are cloned (GDQuest, Godot combat prototype, Jeh3no, EasyStart, MolassesLover).
- **The one game:** all other 5 Sleeves games are on hold. This library now feeds one final 3D game — The 5 Sleeves Game (platinumsoundz/The-5-Sleeves-Game) — with offline story, online custom character, and 3D fighting modes. See docs/GAME_PLAN.md.

## Next steps

1. Gather the remaining packs: Quaternius UAL2, Modular Outfits, KayKit animations + Adventurers, Kenney kits.
2. Build Ajaye v7 from the best parts: Blender base mesh + a real curly hairstyle (sculpted in Blender or found from another free source) + proper clothes + the animation library retargeted.
3. Keep this file updated as assets land.

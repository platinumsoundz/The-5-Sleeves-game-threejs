# Third-party notices — The 5 Sleeves (Three.js)

Slice G (2026-12-17): small **patterns reimplemented in original code**
from the MIT/Apache-2.0 references below. No wholesale clone/reskin, no
parody names/assets, no GPL/AGPL/no-licence code. Pinned source commits
were verified 2026-12-17. This file must travel with any copy that keeps
the derived pattern modules.

## Blockyard
- Source: https://github.com/Potrock/blockyard
- Pinned commit: `91d52779886f1f0f50d7418729956569f40d9c09`
- Licence: MIT
- Copyright: Copyright (c) 2026 Patrick Blais
- Used here: host-authoritative + client prediction *pattern* for remote-presence rendering in `src/game/presenceInterpolation.ts`. No code, games, names or assets copied; Blockyard remix remains platinum's separate future decision.
- Also used here (2026-12-17): the generic voxel-grid *concept* (place/remove cubes on a 3D grid) as the pattern reference for the original voxel build minigame in `src/game/voxelYard.ts`. Original code only — no Blockyard code, assets, names, world format, server or wallet; the MIT notice above covers the concept reference.

## Metacube
- Source: https://github.com/metacube-games/metacube.games
- Pinned commit: `ceb490a97b752a3238e271e0c2747e16e0992fd5`
- Licence: MIT
- Copyright: Copyright (c) 2026 Metacube
- Used here: chunk-interest *pattern* reduced to bounded Blueprint A cells. No voxel, Starknet/NFT, wallet or server code.

## Colyseus
- Source: https://github.com/colyseus/colyseus
- Pinned commit: `f165c5ef59504f3cf2e6deed57ea61b3510d3cea`
- Licence: MIT
- Copyright: Copyright (c) 2015-2026 Endel Dreyer
- Used here: schema-delta *pattern* (changed fields only). No dependency, no persistent server; P2P directive unchanged.

## glTF Transform
- Source: https://github.com/donmccurdy/glTF-Transform
- Pinned commit: `c5cfdeb0d57162b4d920104d2e8c203331f2810b`
- Licence: MIT
- Copyright: Copyright (c) 2024 Don McCurdy
- Used here: approved build-time tool only (not bundled, not yet a dependency). If added, pin the exact version and audit transitive/native deps first.

## Capacitor
- Source: https://github.com/ionic-team/capacitor
- Pinned commit: `76ab8b1a32d60405758219de7ac9c06da6dc1481`
- Licence: MIT
- Copyright: Copyright (c) 2017-present Drifty Co.
- Used here: `capacitor.config.json` shell config only in this repo (no Capacitor dependency here yet); each plugin needs its own licence check before adding.


## Graphics reference patterns (2026-12-17)

`src/game/graphicsReferencePatterns.ts` reimplements generic patterns in
original code only. No code, shaders, scenes, names or assets were copied
from any entry below, and no binary was downloaded or bundled. CC0 texture
slots in the PBR registry are empty placeholders (1K maximum) until an
owner-approved file with recorded provenance fills one; the module's
intake gate enforces that, and refuses raw animation-library files.

| Reference | Licence | Pattern used here | Boundary |
|---|---|---|---|
| Babylon.js | Apache-2.0 | PBR parameters / IBL intensity as data | no engine code or shaders |
| Godot | MIT | environment presets, animation blend trees as data | no engine code or scenes |
| O3DE | Apache-2.0/MIT | quality-tiered post chain, per-pass budget | no engine code or assets |
| Unsung Vale | MIT | small lighting rigs per place/time | no code, art, names or world |
| Meridian | MIT | speed-threshold locomotion blends | no code, art, names or world |
| Bunker | MIT | fixed post-effect shed order, mobile budget | no code, art, names or world |
| Siege | MIT | interrupt states overriding locomotion | no code, art, names or world |
| Kenney | CC0-1.0 | flat-shaded low-poly surface treatment | no assets bundled |
| KayKit | CC0-1.0 | cloth/metal PBR separation | pattern only here; operative models below |
| Poly Haven | CC0-1.0 | albedo/normal/roughness/AO slot layout | slots empty, nothing downloaded |
| ambientCG | CC0-1.0 | tileable slot repeat/colour-space rules | slots empty, nothing downloaded |
| Quaternius | CC0-1.0 | baked-clip blending by state weight | baked only; raw Universal Animation Library files never ship |

Apache-2.0 entries: pattern reference only, so no Apache-licensed code is
redistributed here; if Apache-licensed code is ever added, include the
full licence text and any upstream NOTICE file with that change.

## MIT licence text (applies to the MIT entries above)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## KayKit operative models (2026-12-17)

- Source: https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
- Creator: Kay Lousberg (KayKit) — https://kaylousberg.itch.io/kaykit-adventurers
- Pinned commit: `672074b73ba276876a19e8816ecdc5241817ab47`
- Licence: CC0-1.0 (public domain; attribution not required, credited here anyway)
- Used here: the five character GLBs under
  `addons/kaykit_character_pack_adventures/Characters/gltf/` are loaded
  at runtime from the pinned commit via jsDelivr
  (`src/game/kaykitOperatives.ts`) and presented as Sleeves operatives
  with domain recolour and a left-forearm Sleeve band. No binary is
  bundled in this repo (text-only snapshot); the service worker
  runtime-caches the pinned files after first load, and every load
  failure falls back to the procedural rig. Held-prop variants baked
  into each GLB are hidden at load; no other modification.

## Traverse Yard inspirations (2026-12-17)

The settlement-density/perch/routine slice (`src/game/settlementDensity.ts`)
and the BMX + pelican sport slice (`src/game/bmxPelicanSport.ts`) are
original code written for this project from generic ideas (a dense
settlement with perch points and daily routines; bike traversal with a
bird companion). No code, assets, names, layouts or numbers were taken
from any AI-Studio or other unlicensed project, so no third-party notice
applies to them beyond this statement of originality.

## KayKit environment models (2026-12-17)

- Creator: Kay Lousberg (KayKit) — https://kaylousberg.itch.io/
- Licence: CC0-1.0 (public domain; attribution not required, credited
  here anyway)
- Used here: settlement trees, buildings and street props from the
  packs below are loaded at runtime from pinned commits via jsDelivr
  (raw.githubusercontent.com fallback) and instanced over the
  procedural settlements (`src/game/kaykitEnvironment.ts`): Traverse
  Yard, the five blueprint settlements and the centre Training Yard.
  No binary is bundled in this repo (text-only snapshot); the service
  worker runtime-caches the pinned files after first load, every load
  failure falls back to the procedural dressing, and
  performance-tier / software-GL / save-data devices skip the
  downloads entirely. Models are scaled to normalised heights and
  grounded at their footprint centre; no other modification.
  Halloween Bits dressing appears only as Dark-region scenery.

| Pack | Pinned commit |
| --- | --- |
| KayKit Medieval Hexagon Pack 1.0 | `84fa4e91af6a88989be7c99e0891cede11f2ca38` |
| KayKit City Builder Bits 1.0 | `63976910ca04d16f0fc531b9c614244be8128713` |
| KayKit Furniture Bits 1.0 | `96d5930a8dbdb363409bbc2d3341718b00e17c9c` |
| KayKit Halloween Bits 1.0 | `6dc69bf6b2fa766a985754f35ec6a0324090e6c6` |
| KayKit Prototype Bits 1.0 | `bb159596f4f5106b663741d002c8eb45c80c0f41` |
| KayKit Dungeon Remastered 1.0 | `b0ca9bd96a8072ab36a3a5464f00ed1e06a16d07` |

## MakeHuman system assets (realistic character design lock, 2026-12-17)
MakeHuman system assets CC0 pack — **CC0 1.0**, commercial use, no credit
required (sha256 `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107`).
Built with MPFB2/Blender as a build-time tool only; no MPFB (GPL) code is
copied into this repo. See the realistic design lock doc.

## Poly Haven realistic environment models + HDRI (2026-12-17)
- Source: https://polyhaven.com (big CC0 catalogue: 522 models /
  876 textures / 1,004 HDRIs live-checked via api.polyhaven.com
  2026-12-17; ambientCG's 2,502 CC0 assets are the next texture
  pipeline, not wired yet)
- Licence: CC0-1.0 (public domain; attribution not required,
  credited here anyway)
- Used here: realistic PBR props (barrel_03, wine_barrel_01,
  grass_medium_02, fern_02, painted_wooden_bench, wooden_crate_01,
  stone_fire_pit, street_lamp_01, rock_07, Lantern_01; 1k textures)
  replace the stylised KayKit barrel/crate/bench/bush/rock/lamp
  placements at medium tier and up, streamed from dl.polyhaven.org
  and instanced (`src/game/kaykitEnvironment.ts`); low tier and any
  load failure fall back to the KayKit model. The
  kloofendal_48d_partly_cloudy_puresky 1k HDRI replaces the indoor
  RoomEnvironment reflections at medium tier and up. No binary is
  bundled in this repo; models are scaled to normalised heights and
  grounded at their footprint centre; no other modification.

Expanded 2026-12-17 (photorealistic collection): 49 Poly Haven CC0 glTF
models wired/catalogued — world props, furniture, nature, medieval
weapons (ornate dagger/war hammer, kite shield, axes) and tools
(hammer, saw, wrench, pliers, crowbar, spade, toolbox, etc.) — plus
10 scanned 1k PBR texture sets (grass, cobblestone, medieval wood,
plaster-stone, clay roof, bark, sand, snow, dirt, stone pathway).
Real 3D geometry/textures streamed from dl.polyhaven.org at runtime,
tier-gated (weapons/tools ultra only), KayKit/procedural fallback.
Firearms excluded. CC0-1.0, no attribution required; credited here.

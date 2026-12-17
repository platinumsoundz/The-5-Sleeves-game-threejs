# Blender + CC0 asset pipeline — Sleeves character kit (2026-12-17)

Checkpoint. Local only: **not pushed to GitHub, no game repos touched**
(parent handles integration). Free assets only; paid tiers parked;
laptop untouched. Priority per platinum update: reusable customizable
characters first, environment slots second.

## Proven (evidence in logs/ + exports/)

### Blender runs headless in this VM
- No apt lists (`apt-cache policy blender` empty), so official tarball route:
  `blender-4.2.23-linux-x64.tar.xz`, 350,707,672 bytes, sha256
  `bea0eb3146be13eae6225409a117b215184f41b7f79e799f97cb3abb8f6dc404`
  verified **OK** against `blender-4.2.23.sha256`.
- `download.blender.org` and `mirror.blender.org` returned **403** from this
  VM; OCF mirror worked:
  https://mirrors.ocf.berkeley.edu/blender/release/Blender4.2/blender-4.2.23-linux-x64.tar.xz
- `Blender 4.2.23 LTS (hash d0cbe84903e8)` runs `-b --factory-startup`.
  Extracted tree ~1.3 GB in `tools/` — **do not commit** (see .gitignore);
  re-download + verify sha256 instead. Tarball kept beside it for now
  (335 MB; delete freely, sha above is the pin).
- Workbench/EEVEE render **fails** here (`libEGL.so.1` missing); Cycles CPU
  render works and produced the proof images.

### KayKit Adventurers — pinned, CC0, downloaded, hashed
- Repo `KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0`,
  pinned commit `672074b73ba276876a19e8816ecdc5241817ab47`
  (also current HEAD/main via `git ls-remote`, 2026-12-17).
- `LICENSE.txt`: "License: (Creative Commons Zero, CC0)", Kay Lousberg.
  Licence sha256 in `asset-manifest.json`.
- 5 bodies downloaded from jsDelivr pinned CDN into
  `downloads/kaykit-adventurers/` (+ 4 atlas PNGs 1024×1024):

  | Body | Bytes | Tris (all gear) | Anims | sha256 (first 16) |
  |---|---:|---:|---:|---|
  | Knight | 3,659,532 | 6,952 | 76 | 60428e3abc09ba83 |
  | Rogue | 3,616,284 | 6,377 | 76 | e825437cd4d2ee9c |
  | Rogue_Hooded | 3,597,652 | 6,035 | 76 | 93e6e25213009952 |
  | Mage | 3,589,240 | 5,683 | 76 | cf898585da33fab5 |
  | Barbarian | 3,613,268 | 6,543 | 76 | cefc311a0e10c785 |

  Full hashes: `logs/all-sha256.txt`, `logs/kaykit-sha256.txt`.
  Each GLB: 1 skin, 41 joints (incl. IK/control), 1 gradient-atlas material,
  weapons/shields/helmet/cape baked in as separate meshes. Knight body-only
  (arms+body+head+legs) = 4,148 tris; +helmet+cape = 4,712.
  Clips include Idle/Walking/Running/Jump/Dodge/Hit/Death/Block/Spellcast/
  Sit/Lie/Interact/Cheer/attacks (full list in `logs/inspect-knight.txt`).

### Character kit built in Blender (12 GLBs in exports/character-kit/)
Pipeline: `scripts/sleeves_kaykit_pipeline.py`
(rebuild all: `./scripts/build_character_kit.sh`, ~2 min).
Per variant: domain recolour, Sleeve band, 5 sockets, optional proportions,
gear strip, decimate budget, animation subset.

- Domains: Wind `#35c759`, Water `#2f7fe0`, Earth `#d98a2b`,
  Fire `#e03a2f`, Spirit `#c9a7ff` (white-purple).
  **Gotcha found+fixed:** Blender's glTF exporter drops `baseColorFactor`
  when a texture is connected, so tint is baked into a resized atlas copy
  (256px phone / 512px full; gradient atlas stays clean). Accent meshes
  (cape/helmet/hood/hat) get stronger tint + slight emissive; Sleeve band
  is solid domain colour + emissive (Spirit: near-white base, purple glow).
  Body tint 0.24–0.32 because one atlas covers skin+cloth+metal together —
  skin does take some domain colour (see proof renders; tunable via
  `--tint-strength`). True per-garment recolour = future UV-region material
  split or runtime shader mask, not claimed here.
- Sleeve: torus (256 tris, r=0.175/0.045) bone-parented to `lowerarm.l`
  at 38% elbow→wrist, node name `Sleeve_LeftForearm` in every export.
- Sockets (exported empties, verified in GLB JSON): `socket_head`,
  `socket_torso`, `socket_leftForearm`, `socket_rightHand`, `socket_seat`.
- Animation sets: core 21 / combat 25 / social 16 / full 76 clips,
  clean clip names (`Idle`, not `Idle_Rig`).
- Proportions: `--bulk` (body/arm/leg XY), `--head-scale`,
  `--height-scale` (armature scale; root motion scales too).
  Proven by `barbarian-fire-bulk` (1.15 / 0.92 / 1.05, combat set).
- Decimate: `--tri-budget` (Sleeve exempt, budget reserved).
  `knight-earth-npc3000` = 2,993 tris. Budgets: hero 7,500 / phone 5,000 /
  npc 3,000 / crowd 2,000. Eyeball anything under ~2,500 before shipping.
- **Size reality:** animation data dominates. Core-set phone GLB ≈ 1.05 MB,
  full 76-clip ≈ 3.59 MB, even at ~5k tris. Blender animation optimisation
  must stay ON (explicitly disabling it inflated core GLB 1.07→1.58 MB;
  pipeline now defaults it on). Next size lever is gltfpack/meshopt
  (MIT, free; needs meshopt decoder in Three.js) or Draco — not yet applied,
  do not claim compressed sizes.

  | Variant | Tris | Anims | Bytes |
  |---|---:|---:|---:|
  | knight-wind-full (all gear, 512px) | 7,208 | 76 | 3,588,352 |
  | knight-{wind,water,earth,fire,spirit} | 4,968 | 21 | ~1,074,700 |
  | rogue-fire | 4,996 | 21 | 1,065,024 |
  | rogue-hooded-water | 4,915 | 21 | 1,056,188 |
  | mage-spirit | 4,765 | 21 | 1,053,488 |
  | barbarian-earth | 4,991 | 21 | 1,055,068 |
  | barbarian-fire-bulk (combat) | 5,033 | 25 | 1,283,944 |
  | knight-earth-npc3000 | 2,993 | 21 | 993,644 |

  Hashes/materials/sockets per variant: `asset-manifest.json` +
  `exports/character-kit/*.report.json`.
- Visual proof (Cycles CPU, Idle pose, re-imported exports):
  `exports/character-kit/proof-domains.png` (Knight × 5 domains),
  `proof-bodies.png` (5 bodies). Sleeve band visible on left forearm in
  both. **Not playtested** in any game/engine; not checked on phone.

### Config other games consume
- `character-config.schema.json` — body/domain/proportions/sleeve/
  accessories-by-socket/gearVisibility/animationSet/lod/tintStrength.
- `character-config.example.json` — 3 example characters (archetypes only;
  canon casting is platinum's call, nothing assigned here).
- `asset-manifest.json` — pinned CDN URLs + sha256 for bodies, 27
  accessories (sword/shield/staff/etc. glTF), built variants, KayKit
  environment packs, Kenney/Quaternius/Poly Haven/ambientCG slots,
  licence policy, Blender pin. Regenerate: `python3 scripts/build_manifest.py`.

### KayKit environment packs — verified CC0 at pinned commits
Via `git ls-remote` + jsDelivr listing + LICENSE.txt fetch (logs/):
Furniture Bits `96d5930a…` (216 files, 53 glTF), Dungeon Remastered
`b0ca9bd9…` (622 files, 203 GLB), Medieval Hexagon `84fa4e91…`
(996 files, 221 glTF), City Builder Bits `63976910…` (208 files),
Halloween Bits `6dc69bf6…` (270 files), Skeletons characters
`15b62b9b…` (4 GLB: Warrior/Mage/Rogue/Minion — same rig family, enemy
bodies for the kit), Prototype Bits `bb159596…` (302 files).
All LICENSE.txt say CC0. Full commits/CDN bases in manifest.
Note most packs ship `.gltf`+`.bin` (not GLB) — load directly or convert
in Blender with the same pipeline pattern.

## Slots / not proven
- **KayKit Forest Nature** (100+ free models, CC0 per itch): no GitHub
  repo found; itch download = browser step (`BROWSER-CREDIT-STEPS.md`).
- **Kenney** (Nature/Furniture/City/Castle… CC0 per pack page),
  **Quaternius CC0-only** (UAL/UAL2/Base Characters/Nature+Props MegaKits;
  **QAL packs excluded** — newest Quaternius packs switched licence),
  **Poly Haven** + **ambientCG** (CC0, public APIs, 1K for phone):
  manifest slots with URLs; nothing downloaded yet, pin sha256 at download.
- External AI/credits: none used (subagent has no live browser/sign-in;
  no service was named). Exact parent steps + platinumashley@gmail.com
  rules in `BROWSER-CREDIT-STEPS.md`. Hunyuan excluded (UK), no Mixamo
  raw, no QAL raw, paid parked.
- Not done: gltfpack/Draco compression, per-garment recolour, skeleton
  bodies through pipeline, accessory GLB conversion, engine import test
  (Three/Unity/Roblox), phone perf, 2D sprite bake from these bodies.

## Files
- `scripts/sleeves_kaykit_pipeline.py` — production bpy pipeline
- `scripts/build_character_kit.sh` — rebuild 12 variants
- `scripts/inspect_glb.py` — stdlib GLB inspector (tris/nodes/anims)
- `scripts/render_proof.py` — Cycles proof renders
- `scripts/build_manifest.py`, `scripts/probe_import.py`
- `asset-manifest.json`, `character-config.schema.json`,
  `character-config.example.json`, `BROWSER-CREDIT-STEPS.md`
- `exports/character-kit/*.glb` (12) + `*.report.json` + proof PNGs
- `downloads/kaykit-adventurers/` — pinned source GLBs/textures/LICENSE
- `logs/` — probe/inspect/export/render logs, listings, hashes
- `tools/` — Blender 4.2.23 (do not commit)

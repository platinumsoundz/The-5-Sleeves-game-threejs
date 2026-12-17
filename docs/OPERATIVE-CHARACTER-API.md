# Operative Character API — reusable characters across all Sleeves games

Important-assets-first: one portable character definition builds the same
animated operative in every game. No binary ships in any repo — the KayKit
CC0 bodies load at runtime from a pinned CDN commit, with a procedural
fallback so every game still works offline.

## Pieces (copy these into another game)

| File | Role | Dependencies |
|---|---|---|
| `src/game/kaykitOperatives.ts` | Config type, presets, validation, pinned URLs, clip mapping, `KaykitAnimator` | `three`, an `ElementDomain` type |
| `src/game/assetLoader.ts` | GLB load + animation clips, skeleton-safe cloning, timeout | `three` |
| `src/game/characterBuilder.ts` | Rig builder honouring `OperativeBuildOptions` (Sleeve band on forearm bone, domain/clothing tint, proportions, accessory toggles) | this game's canon/wardrobe |
| `src/game/operativeCharacter.ts` | `buildOperativeCharacter(config)` entry point + `setOperativeAnimation` | the three above |

## Config (JSON-portable)

```jsonc
{
  "version": 1,
  "name": "Fogline Scout Operative",
  "bodyVariant": "fogline-scout",   // vanguard | bruiser | signal | scout | fogline-scout | procedural
  "domain": "wind",                 // wind | water | earth | fire (Dark = Kael-only, Cipher = Ajaye-only)
  "colours": {
    "skin": "#c68642",              // procedural fallback skin
    "hair": "#14110f",              // procedural fallback hair
    "clothing": "#22c55e",          // recolour blended over the KayKit atlas
    "sleeve": null                  // null = domain colour
  },
  "sleeve": { "side": "left", "glow": true },        // canon: left forearm
  "proportions": { "heightM": 1.68, "bulk": 1 },
  "accessories": { "cape": true, "headgear": true, "heldProps": false },
  "animation": { "initialState": "idle", "tintStrength": 0.34 }
}
```

`parseOperativeConfig(raw)` validates/clamps untrusted JSON (saves, share
codes, another game's export) and never throws. `OPERATIVE_PRESETS` has one
domain-matched preset per body variant; `defaultOperativeConfig(variant)`
starts a custom one. `serializeOperativeConfig` round-trips through the
validator.

Honest limits: each KayKit body is one painted atlas, so skin/hair colours
apply to the procedural fallback, while `clothing` + `tintStrength` recolour
the whole operative (detail preserved). `heldProps: true` shows every
weapon variant baked into the GLB at once — leave it off and use the game's
weapon socket.

## Building + animating

```ts
import { buildOperativeCharacter, setOperativeAnimation }
  from './game/operativeCharacter';
import { defaultOperativeConfig } from './game/kaykitOperatives';

const cfg = defaultOperativeConfig('vanguard');
cfg.domain = 'earth';
const rig = await buildOperativeCharacter(cfg, 'npc-sentry');
scene.add(rig.root);
// Per frame, simple driver (previews / other games):
setOperativeAnimation(rig, speed > 4.2 ? 'run' : speed > 0.25 ? 'walk' : 'idle', dt, speed);
```

In this game, `animateCharacterRig(rig, input, dt)` drives the same clips
from full gameplay input (attack/block/cast/hit/jump/dodge included), and
uniformed NPCs, the custom-character default, Kael and two roster fighters
already build through this path. Animation states map to the GLBs' 76
embedded clips by preferred name, then fuzzy token match
(`pickKaykitClip`), with crossfades and speed-scaled locomotion.

## Assets / licence

KayKit Character Pack: Adventures 1.0 by Kay Lousberg, CC0-1.0, pinned
commit `672074b73ba276876a19e8816ecdc5241817ab47`, loaded from jsDelivr
(see `THIRD_PARTY_NOTICES.md`). Display labels are Sleeves operative roles
only — source-pack class names never appear in UI, and the signal
operative's pointed hat is hidden for the retheme. The service worker
runtime-caches the pinned files after first load; before that (or offline)
the procedural rig is used. Each GLB is ~3.6 MB; distinct variants download
in parallel and are cached per URL in the loader.

No paid/AI-generated asset is needed for this kit. Anything beyond it
(e.g. bespoke Sleeves bodies via an AI/Blender pipeline) would need
platinum's own account/credits step — not attempted here.

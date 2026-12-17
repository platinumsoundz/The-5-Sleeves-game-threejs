# The 5 Sleeves — Character Kit v1

> **REALISTIC DESIGN LOCK (platinum, 2026-12-17):** canonical character
> design is realistic MakeHuman/CC0 — see `REALISTIC-DESIGN-LOCK.md` +
> `realistic-design-lock.json`. KayKit bodies are placeholder/fallback
> animation bodies only, never the cast.

One reusable, customizable, versatile character kit for **all** Sleeves
games. Text-only: copy the folder (or single files) straight into any game
repo. No build step, no dependencies, no binary assets — bodies stream from
a pinned CC0 CDN with a capsule fallback, so nothing here can break a game
that is offline.

## Files

| File | What it is |
|---|---|
| `character-kit.ts` | Canonical kit: schema v1, presets, validation, migration, randomize/crowds, save slots, palette + engine descriptors, Three.js peer applier. JSDoc-typed, no TS-only syntax. |
| `character-kit.mjs` | Byte-identical copy for no-build games (`import … from "./character-kit.mjs"`). Keep the pair in sync — edit one, copy over the other. |
| `customizer.ts` / `customizer.mjs` | Framework-agnostic vanilla-DOM customizer panel (44px targets, bottom corners left free). |
| `demo/index.html` | Standalone demo: Three.js CDN + KayKit GLB + full controls. Works from `file://` or any static host; capsule fallback if CDN/GLB fails. |
| `presets.json` | All presets as data, for non-JS consumers (Roblox/Unity/2D tooling). |
| `asset-manifest.json` | Pinned KayKit CDN URLs, fallback rules, credit line. |
| `THIRD_PARTY_NOTICES.md` | CC0 credit + rules for future generated assets. |
| `tests/character-kit.test.mjs` | Plain-node tests, no deps: `node --test tests/*.test.mjs` |

## Canon guardrails (enforced by validation, not just documented)

- **Sleeve on the left arm, locked.** `sleeve.side` is always `"left"`;
  right-side configs fail validation, `normalizeConfig` repairs them.
- **Operative domains: Wind / Water / Earth / Fire** (green/blue/amber/red).
  Spirit is hero/NPC-only; **Dark exists only as the Kael variant**
  (`id:"kael"`, `nonCanon:true`, never selectable). Customizers never offer
  Spirit/Dark.
- **No Mage/magician** body, label, wand or staff. KayKit bodies are
  rethemed: Knight→Guardian, Rogue→Operative, Rogue_Hooded→Scout,
  Barbarian→Guardian (heavy). Fantasy names are asset filenames only.
- Presets: Ajaye (blue Sleeve → Cipher white/purple via `altColour` +
  `moduleElement:"cipher"`), Korb, Ella, Oscar, Reegan, Sensei, Lex,
  Kael (Dark, non-canon), generic operatives ×4 domains, plus
  `randomize(seed)` and `generateCrowd(seed, count)` (deterministic —
  same seed, same NPCs, every platform).
- Preset skin/hair/clothing palettes are **starting points**, not locked
  canon art — verify against platinum's approved masters before calling
  any preset final. Known open flags: Sensei white-robe vs brown-gear,
  and the exact Spirit colour.

## Quick start (any web game)

```js
import { getPreset, validateConfig, applyToThreeObject,
         KAYKIT_MANIFEST, resolveAnimation } from "./character-kit.mjs";
import { createCharacterCustomizer } from "./customizer.mjs";

let config = getPreset("operative-wind");           // fresh mutable copy
const gltf = await new GLTFLoader().loadAsync(KAYKIT_MANIFEST.bodies[config.body]);
scene.add(gltf.scene);
applyToThreeObject(gltf.scene, config, THREE);      // scale, toggles, Sleeve band
const clip = resolveAnimation(gltf.animations.map(a => a.name), "run");
createCharacterCustomizer(panelEl, { config, onChange: (cfg) => {
  config = cfg; applyToThreeObject(gltf.scene, cfg, THREE);
}});
```

Config shape (schema v1): `id/name/selectable/nonCanon`, `body`,
`proportions {height,build,headScale}` (0.8–1.25), `colours {skin,hair,eyes}`,
`hairStyle`, `clothing {top,bottom,boots,gloves,hood,cape,showHood,showCape,showGloves}`,
`domain`, `sleeve {side:"left",colour,altColour,glow,moduleElement}`,
`accessories {weapon,shield,backpack,hat}`, `facePreset`, `voiceBarkSet`,
`animations {idle,walk,run,sprint,jump,crouch,attack,hit,death,emote}`.
All colours `#rrggbb`. Helpers: `validateConfig` (never throws),
`normalizeConfig`, `migrateConfig` (v0 flat → v1; newer versions throw),
`serializeConfig`/`deserializeConfig`, `saveSlot/loadSlot/clearSlot/listSlots`
(localStorage, fully guarded — quota/private-mode/file:// safe, injectable
storage for tests), `randomize(seed)`, `generateCrowd(seed,count,{domain})`.

**Honest limit:** KayKit bodies use one texture/material, so per-layer
clothing colours cannot tint the 3D body separately yet. Today the kit
applies proportions, cape/hood/helmet/weapon/shield node toggles and an
emissive left-forearm Sleeve band; layer colours drive UI, 2D palettes and
the capsule fallback. The Blender split below removes this limit.
**No crouch clip** exists in the pack (76 clips/body, verified): `crouch`
falls back to a low idle — blend hips down until a real crouch is authored.

## Integration per game

Copy this folder to e.g. `src/character-kit/` (or `character-kit/` at repo
root for no-build games), then:

- **Three.js game + Multiverse** (first push targets): import
  `character-kit.mjs` + `customizer.mjs` as above; load bodies from
  `KAYKIT_MANIFEST.bodies` (pinned CDN) with the fallback chain
  body→Rogue→capsule; wire `onChange` to `applyToThreeObject`; save the
  player config with `saveSlot("player", cfg)` and/or the game's own save.
  Multiverse shards may surface Kael/Dark as antagonist material only.
- **Legacy 3D**: same as Three.js; if it has its own character code, keep
  it and adopt the config + presets + customizer first, bodies second.
- **Fighting**: presets are the roster starting point (heroes
  non-selectable here = story-locked; the fighter may still list them as
  fighters — that is a game decision, keep `selectable` meaning
  "customizer-selectable"). Map `animations.attack/hit/death/emote` to
  fighter states; phone-controller players each get a `randomize(seed)`
  or saved slot config.
- **2D**: `exportSpritePalette(config)` → flat hex map + CSS variables;
  draw the Sleeve on the sprite's left arm; crowd NPCs from
  `generateCrowd(settlementSeed, n, {domain})` so 2D and 3D settlements
  match person-for-person from the same seed.
- **Roblox / Unity**: `exportEngineDescriptor(config, "roblox"|"unity")`
  (or `presets.json`) is the data contract. **`Applied:false` on purpose** —
  nothing is applied in those engines until their own code renders a
  character from the descriptor; only that engine's code may flip it.
  Unity work stays behind Ashley's approval gate; this kit changes nothing
  about that.
- **Guild**: character creation/customizer is a natural Guild screen;
  store the serialized config per profile and hand it to games on launch
  (games must still work standalone with a local slot).

Push hygiene: text-only, batch into one commit per repo with `[skip ci]`
where the repo uses it, verify the live surface after the quota deployment
— pushed ≠ live. Suggested first targets: Three.js, then Multiverse.

## Assets & licence

KayKit Adventurers 1.0 (Kay Lousberg), **CC0**, pinned commit
`672074b73ba276876a19e8816ecdc5241817ab47` via jsDelivr — URLs and
fallbacks in `asset-manifest.json`, credit in `THIRD_PARTY_NOTICES.md`.
Filenames verified against the jsDelivr listing + local GLB inspection
2026-12-17 (Knight/Rogue/Rogue_Hooded/Barbarian `.glb`, ~3.6 MB each,
76 clips; accessory `.gltf` files need their sibling `.bin`, so load by
URL or vendor both). Vendoring is CC0-legal but heavy; prefer CDN+cache or
one vendored body per game. Free assets only, platinum's media first;
never commit Mixamo/Sonniss/Quaternius-QAL raw files.

## Blender pipeline hooks (next step, removes the tint limit)

1. Import pinned GLB → split the single material into named materials
   (`skin`, `hair`, `top`, `bottom`, `boots`, `gloves`, `hood`, `cape`)
   by UV island / vertex selection; keep the original texture as base.
2. Add Sleeve band geometry on `lowerarm.l` with material `sleeve`
   (emissive = `sleeve.colour` × `glow`); export `sleeveAlt` as a second
   material slot for Cipher/Dark shifts.
3. Hair/hat/backpack variants as separate meshes on `head`/`chest` bones
   matching the slot ids in the schema; author a real crouch clip.
4. Export GLB (Draco/meshopt if the game already uses it), record source
   commit + changes in `THIRD_PARTY_NOTICES.md`, and bump the manifest —
   games keep working against either version because slot ids are stable.

## Browser / credit asset generation (for the parent / browser agent)

Platinum has authorised external AI/credits using
**platinumashley@gmail.com**, via the browser agent only — this kit was
built without any sign-in or credits. When generating hero props, hair,
backpacks or Sleeve variants:

1. Use platinum's approved artwork as the reference input; never invent
   faces, text or logos. Generate small tests first for platinum's
   feedback before committing credits to a set.
2. Preferred routes: **TRELLIS.2** (Microsoft, MIT, free Hugging Face demo)
   for hero props from approved art; **Meshy** free tier (~100 credits/mo,
   untextured Lite downloads, CC BY 4.0 — credit Meshy) for blockouts.
   Check each tool's current terms in-browser before spending credits;
   confirm commercial use + redistribution in public repos.
3. **Excluded: Hunyuan3D** — its licence does not apply in the UK/EU.
   Also excluded: anything requiring a paid upgrade platinum hasn't asked
   for, and any tool whose output licence forbids repo redistribution.
4. Download GLB → inspect (tris, rig, licence) → Blender cleanup/retopo →
   slot-id naming → manifest + `THIRD_PARTY_NOTICES.md` entry (tool, date,
   plan, terms) **before** it ships in any game. No entry = do not ship.
5. Report credits spent and what was generated; park anything paid.

## Tests

`node --test tests/*.test.mjs` — 10 tests, plain node, no deps: presets
valid + selectable set, Ajaye/Kael canon, violation rejection, normalize,
serialize roundtrip, v0 migration, deterministic randomize/crowd, save
slots (injected + broken storage), pinned manifest/no-Mage, animation
fallback, palette, engine descriptor `Applied:false`.

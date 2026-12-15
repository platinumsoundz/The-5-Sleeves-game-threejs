# Region Dressing — Wind → Water → Earth → Fire → Dark

Status: **local source only, display-only.** Nothing pushed, merged,
deployed or published; enabling any of this as gameplay (spawning,
quest progress, rewards, travel) stays gated on Ashley + Valerie
(see `docs/BLUEPRINT-A-ATLAS.md`).

## What was added

- `src/game/regionDressing.ts` — typed dressing data for all five spokes, in roadmap order, derived from the locked Blueprint A atlas
  (`src/game/atlasMirror.ts`), the shared catalogue/placements
  (`src/game/sharedWorldDesign.ts`) and the sprite catalogue
  (`src/game/spriteCatalogue.ts`, sprites in `public/assets/sprites25d/`).
- `src/components/WorldMapModal.tsx` — dressing dots on the disc atlas
  (scenery faint, enemy markers ringed) plus one card per region with
  tower/villager/enemy/quest sprites, coordinates, scenery list, enemy
  telegraphs and locked quest previews.

Per region (12 placements, 3 enemy markers, 3 quest previews; 60/15/15
in total):

| Region | Bearing | Settlement (r2300) | Tower (r3700) | Domain |
| --- | ---: | --- | --- | --- |
| Wind | 0° | (0, -2300) | (0, -3700) | Wind |
| Water | 72° | (2188, -711) | (3519, -1143) | Water |
| Earth | 144° | (1352, 1861) | (2175, 2993) | Earth |
| Fire | 216° | (-1352, 1861) | (-2175, 2993) | Fire |
| Dark | 288° | (-2188, -711) | (-3519, -1143) | **none — not a domain** |

- **Placements:** each region's five environment items (e.g. Water:
  lake/river/waterfall/dock/reed-bed; Dark: ruins/mist-bank/dead-trees/
  broken-arch/cipher-obelisk) plus settlement/wilds/tower-approach props,
  all inside the r4600 disc and the sector's ±36° wedge, layered
  roadside → settlement → wilds → tower-approach. These sit alongside the
  21 shared-design placements already on each spoke.
- **Enemies:** three markers per region (roadside, wilds, tower approach)
  using `enemy-<region>.png`, with display level bands rising
  Water → Dark and a telegraph line each. `spawns: false` — no live
  hostiles are created.
- **Quests:** three locked previews per region (reach settlement →
  patrol road → scout tower approach), anchored to the real atlas ids
  (`settlement-*`, `road-*`, `tower-*`) and chained
  Wind → Water → Earth → Fire → Dark. They are **not** in the Book One chain,
  touch no save, and grant nothing (`rewardLabel` says so).

Dark carries `domain: null` + `affinity: 'darkness-spirit'` everywhere;
Cipher gets no region, enemy or quest. `validateRegionDressing()` in the
module self-checks order, bearings, disc/wedge containment, catalogue
legality, sprite domain/affinity, atlas ids and the prerequisite chain.

## Verification

```sh
npm run build   # tsc -b && vite build
npm run lint    # eslint src
```

Both must pass locally. Passing them does not lift the gate, and this is
syntax/display verification, not a playtest.

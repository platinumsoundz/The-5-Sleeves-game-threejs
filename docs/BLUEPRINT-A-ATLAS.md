# Blueprint A — Locked Disc Atlas

Status: **local source integration only.** Nothing here has been pushed,
merged, deployed or published, and this document is not an approval.

## Gate — Ashley + Valerie

**Merge, deploy, publish, canon sign-off, and enabling real fast travel
(traversal) are all gated on explicit approval from both Ashley and
Valerie.** Until that approval is given:

- this integration stays local (no push, no merge, no deploy);
- fast travel remains candidate-only (`traversable: false` on every plan
  from `planFastTravel`, every destination locked unless a caller passes
  unlocked settlement ids — and even then nothing moves);
- no save format, unlock, reward or gameplay behaviour changes.

Silence is not approval. If Ashley or Valerie changes any coordinate,
label or rule below, the code in `src/game/atlasMirror.ts` and this
document must be updated together.

## Locked geometry

One disc, radius **4600**, centred on **(0, 0)**. North is `-z`; bearings
run clockwise from north. Five spokes, 72° apart. Coordinates are the
exact locked integers (ring radii/bearings are the nominal values they
round to). Units are blueprint units, not claimed metres.

| Spoke | Bearing | Settlement (r2300) | Tower (r3700) | Domain |
| --- | ---: | --- | --- | --- |
| Wind | 0° | Wind Settlement (0, -2300) | Wind Tower (0, -3700) | Wind |
| Water | 72° | Water Settlement (2188, -711) | Water Tower (3519, -1143) | Water |
| Earth | 144° | Earth Settlement (1352, 1861) | Earth Tower (2175, 2993) | Earth |
| Fire | 216° | Fire Settlement (-1352, 1861) | Fire Tower (-2175, 2993) | Fire |
| Dark | 288° | Dark Settlement (-2188, -711) | Dark Tower (-3519, -1143) | **none — Dark is not a domain** |

- **Centre (0, 0): the Training Yard** (`training-yard`), the hub every
  road passes through.
- **Five roads** (`road-wind` … `road-dark`): one spoke per bearing,
  centre → settlement → tower. There is no ring road; settlement-to-
  settlement routes pass through the Training Yard.
- **Five sectors** (`sector-wind` … `sector-dark`): 72° wedges
  (±36° around each bearing) tiling the disc out to r4600.
- **Dark is not a domain.** Dark is a Darkness-spirit identity; it has a
  sector, settlement, road and tower on the disc, and every Dark entry
  carries `domain: null`. The four elemental domains stay Wind, Water,
  Earth and Fire. Cipher is a distinct ally, has no atlas entry, and is
  not a domain either. Bare ids `dark`, `cipher` and domain names
  (`wind`, …) never resolve via `resolveAtlasId`.

## Where it is wired

- `src/game/atlasMirror.ts` — the single source of truth: `ATLAS_DISC`,
  `ATLAS_BOUNDS` (±4600), sectors, settlements, roads, towers,
  `resolveAtlasId` / `resolveAtlasPosition` (exact matches and exact
  coordinates only), `atlasPointPercent` (projection across the disc's
  bounding square, north up), `atlasMapMarkers`,
  `fastTravelDestinations` (Training Yard + five settlements, exact
  coordinates, locked by default) and `planFastTravel` (spoke routes via
  the centre, always `traversable: false`).
- `src/components/Minimap.tsx` — sector-local radar unchanged, plus a
  Blueprint A disc inset (disc, r2300/r3700 rings, five spoke roads,
  settlements, towers, Training Yard centre) resolved from
  `atlasMirror`. The player's sector-local position is never plotted as
  an atlas coordinate; the local Tower 01 beacon (0, -20) is gameplay
  space, not the Wind Tower atlas coordinate (0, -3700).
- `src/components/WorldMapModal.tsx` — Sector 01 tactical map unchanged,
  plus the locked disc atlas with labelled settlements/towers and the
  fast-travel destination list showing exact coordinates, all locked /
  candidate-only.
- `src/game/questChain.ts` — quest `atlasId`s reconciled onto Blueprint
  A (`training-yard`, `road-wind`, `tower-wind`); display/planning only.
- `src/types/game.ts` — `MissionObjective.atlasId` comment updated.

## Superseded

The previous provisional 10000 × 6000 west-to-east atlas (five region
bands, six havens, `haven-*` / `wild-*` ids) is replaced in full. Those
ids no longer resolve; `resolveAtlasId` returns `null` for them, as it
does for forged ids.

## Verification

```sh
npm run build   # tsc -b && vite build
npm run lint    # eslint src
```

Both must pass locally before this is shown for the Ashley + Valerie
gate. Passing them does not lift the gate.

# Unified versioned store + world deeds + finale (Slice B, 2026-12-15)

Local only; no push. Test-checked (`npm run check:unified-store`, 85
checks), not browser/phone playtested.

## One document for morality / save / settings

`src/game/unifiedStore.ts` — morality, the story save and settings
(presentation + bindings + FPS) now live in ONE localStorage document
instead of five separate keys:

```
five-sleeves.unified-store.v1
{ kind: 'five-sleeves-unified-store', version: 1, revision, updatedAt,
  sections: {
    morality: { revision, updatedAt, data },
    save:     { revision, updatedAt, data | null },   // null = tombstone
    settings: { presentation: { revision, updatedAt, data },
                bindings:     { revision, updatedAt, data },
                fps:          { revision, updatedAt, data } } } }
```

Rules enforced in `unifiedStore.ts` so no caller can bypass them:

- **Migration**: a section absent from the document is read once from
  its legacy key (`five-sleeves.morality.v1`,
  `five_sleeves_story_save_v2`, `sleeves-threejs.presentation.v1`,
  `sleeves-threejs.bindings.v1`, `sleeves-threejs.fps.v1`), sanitised
  by its domain loader, written into the document, and the legacy key
  removed. A stale legacy key never overrides an existing section.
- **Older never overwrites newer**: each section carries a revision
  and `updatedAt`. Stale-revision or older-timestamp writes are
  refused and the newer stored data is returned for re-sync. Morality
  saves additionally merge (deed-log union), so a stale in-memory copy
  cannot erase newer deeds; settings/bindings holders (App,
  PresentationPanel) track their base revision explicitly. The only
  bypass is an explicit user-intentional restore/import (`force`),
  which still bumps the revision and never moves `updatedAt` back.
- **Fail-closed**: a corrupt, wrong-kind, malformed-section or
  future-version document is never overwritten or "repaired" in
  place. Loaders fall back to defaults in memory; writes refuse.
  Same for a future morality schema or future story-save version
  inside a readable document. Story reset writes a tombstone, so an
  older copy/import cannot resurrect the checkpoint (morality and
  settings sections survive a story reset).
- Other sections — including unknown ones — are preserved verbatim
  on every write. Save export/import (`saveTransfer.ts`) carries the
  unified document; old bundles' legacy story/settings entries are
  converted into sections on import, and import refuses over a
  corrupt/future document.

Out of scope (unchanged, own slots): manual save slots, campaign
envelopes, prestige, wardrobe/armoury/mounts and the other record
slots. The save-tier contract (local primary, cloud endpoint null)
is unchanged — this is the on-device document those tiers read.

## Morality deed auto-recording (world events)

`src/game/moralityWorldEvents.ts`: real world occurrences record
catalogue deeds automatically (no new actions — the cross-game deed
contract is unchanged), with deterministic idempotent instance ids
`world:<event>:<scope>` and anti-farm scoping:

| Event | Deed | Cap |
|---|---|---|
| Tower 01 stabilised | protect-settlement +10 | once |
| Settlement threats cleared (3) | protect-settlement +10 | once |
| Holding patrol complete (8, post-tower) | keep-promise +7 | once |
| Four pylons aligned (Wind/Water/Earth/Fire) | keep-promise +7 | once |
| Caravan relief delivery | donate-supplies +5 | per spoke per week |
| Companion revived | help-stranger +6 | per companion per day |
| Sensei bout won nonlethally | spare-defeated +8 | once |
| Sleeve cast after spirit withdrew consent | coerce-spirit −12 | per element per day |

Ordinary combat records nothing — defeating corrupted threats, boss
kills and wanted heat are neither light nor dark deeds. Dark deeds
still come from choices, Kael's bargain and coercion. Wired in the
engine (tower/pylons/threats/patrol/caravan/revive/Sensei/cast) and
the caravan panel; a REBIND notice shows only when a deed is newly
recorded.

## Ending resolver + final scenes

`src/game/endingScenes.ts`: after Tower 01 is stabilised, Kael's
final offer scene plays, the answer (accept −15 / refuse +7, applied
exactly once) plus the deed record resolve one of the five endings,
and the matching final scene plays through the ordinary StoryScene
staging (skippable, camera shots, speaker plates). Fail-closed
before the tower; the first recorded ending wins and is never
rewritten. Pause → Morality carries the finale controls and ending
replay; the engine exposes the same resolver.

Canon throughout: four elements only (Wind/Water/Earth/Fire); Dark
reserved for Kael only, Cipher for Ajaye only — spirits turned AI,
exclusively bonded, never selectable, and no deed, bargain or ending
grants either bond. Rebind stabilises the world; it does not fix it.

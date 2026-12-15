# NPC Dialogue, Schedules & Region Chapters

Status: **local source only.** Nothing here has been pushed, merged,
deployed or published.

## What was extended (no duplicates)

- The five friendly NPCs from `worldBuilder.ts` (Settlement Scout,
  Dr. Sera, Armorer Kael, West/East Sentries) keep their ids, roles and
  meshes. Sensei joins as a dialogue/schedule profile at the Training
  Yard (no new world mesh yet).
- `questChain.ts` still owns the playable sector chain (Chapters
  I–X: Wind, Water VII, Earth VIII, Fire IX, Dark region X) and
  one-line quest guidance; `aiHandler.getStoryDialogue`
  still produces the ambient comms line on interact.
- `atlasMirror.ts` (Blueprint A) still owns disc geometry; chapters
  only reference its ids.

New in `src/game/npcStory.ts` (pure, deterministic):

1. **Branching dialogue** — 27 nodes across Scout / Medic /
   Quartermaster / Sentry / Sensei, with context-gated choices
   (disease, low HP, wanted level, ash-storm, tower stabilised).
   Urgency branches win, mirroring the ambient lines.
   `dialogueGraphIssues()` validates the graph (no dangling,
   duplicate or unreachable nodes).
2. **Deterministic AI schedules** — a 300-second in-game day; each
   role has a 24-hour timetable (dawn/morning/midday/dusk/night).
   `scheduleAt(npcId, elapsed)` is a pure function: same story time,
   same activity and anchor, every device. `aiHandler` free-duty
   movement follows it (the old `Math.random` patrol is gone);
   party orders, hazard-weather shelter and sentry alerts override.
   Live activity/clock ride the minimap snapshot (optional fields).
3. **Story chapter per region** — Training Yard centre (Sensei
   prologue) plus Wind/Water/Earth/Fire/Dark sectors, all playable:
   status derives from completed quest ids (roads beyond Wind read
   locked until Tower 01). Oscar debuts in-world at the Earth
   Settlement (VIII), Reegan at the Fire Settlement (IX); Lex stays
   panel/voice only; Dark is a region/identity, `domain: null`,
   never selectable.

UI: `src/components/NpcStoryPanel.tsx` ("People of the Disc"),
opened by talking to any NPC in-world or from the quest panel button.
Unity pause artwork (`UnityBackground`), glass/circuit shell,
scrollable lists, native buttons: touch/mouse tap, arrows/WASD/D-pad
spatial focus via the shared menu navigation, A/Enter confirm,
B/Escape close. Talking to the Scout now opens dialogue; the Cipher
terminal keeps its own interact point.

## Canon guards

- Domains are Wind, Water, Earth and Fire only. Dark is a region and
  a Darkness-spirit identity (`domain: null`), never a domain.
  Cipher is an ally, never a domain, never selectable — unchanged
  `DOMAIN_LIST`, and she has no "domain" dialogue tree.
- Ajaye's green Sleeve is on his **left** forearm in every line.
- Sensei's bouts are **first-to-3 clean touches, nonlethal**, stop
  at the yield.
- Rebind **stabilises** the world; it does not fix it.

## Rewards & saves

All rewards are display-only commendation labels; dialogue choices
grant no Shards, items, XP or stats. Progress (seen nodes, choices,
chapters read, commendations) persists in one optional slot,
`sleeves-threejs.npc-story.v1`, allowlisted in `saveTransfer.ts`.
Old bundles omit it and import unchanged; forged slots sanitise to
known ids only. Export checkpoints it once any progress exists.

## Verification

```sh
npm run build   # tsc -b && vite build
npm run lint    # eslint src
```

Plus a bundled-module check of `dialogueGraphIssues()`, schedule
determinism/coverage (24h per role), chapter status derivation,
forged-slot sanitising, and old/new save-bundle round-trips.

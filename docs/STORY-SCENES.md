# Story / NPC dialogue scenes — staging design

Implemented in source (local only, not pushed): `src/game/storyScenes.ts`
(model), `src/components/StoryScene.tsx` (overlay), engine camera staging
in `FiveSleevesEngine.setStorySceneCamera`, wired in `App.tsx` via the
story-mode "▶ Story scene" chip for the active quest. NPC branching
dialogue (`npcStory.ts` / `NpcStoryPanel`) is unchanged — this is the
staged cinematic layer for quest beats, complementing it.

## Design

- 6 scenes mapped to Book One quests (Chapters I–VI), each skippable,
  lines reusing established quest/NPC copy anchors; presentation only —
  grants nothing, completes no quest, unlocks no scanner, writes no save.
- Staging: Unity background rendition per scene (pause/loading/arena/
  menu slots from `presentation.ts`, gradient fallback), letterbox,
  speaker plates left/right/centre with active speaker labelled
  "● Speaking" in words (never colour alone), monograms (never mirrored,
  so Ajaye's left-forearm Sleeve canon cannot flip).
- Camera: 5 shots (wide / two-shot / close-up / over-shoulder /
  tower-look) with player-facing offsets, look height, FOV and move
  seconds. While a scene is open the engine freezes story gameplay/AI/
  weather/projectiles and damps the camera to the shot (instant under
  reduced motion); FOV restores to 60 and gameplay resumes on close.
  Shot + background are labelled on screen.
- Dialogue: typewriter (first press completes the line), optional
  reply choices with response lines (Chapter II: ask about Cipher /
  ask about Dark), backlog log, autoplay (never auto-chooses),
  two-step skip confirm ("objective unchanged").

## Accessible controls

Space/Enter/E advance · Arrow Left back · L log · 1/2 choices ·
Esc skip-confirm · Tab focus trap with restore · gamepad A advance /
B skip / Y log / LB back. Every action is also a ≥48px button.
Full line announced once via aria-live (typewriter text is aria-hidden).
Reduced motion: instant line, no plate motion, instant camera.
High-contrast and forced-colors styles included; text size follows the
existing presentation settings (root font scaling).

## Canon guards

Four domains only: Wind, Water, Earth, Fire. Cipher is a distinct ally
— not a domain, not selectable, and she speaks only in the post-tower
Chapter VI scene (`scene-holding`); the validator rejects Cipher lines
in any earlier scene. Dark is a Darkness-spirit /
Cipher-adjacent identity — not a domain, not selectable. Ajaye's green
Sleeve is on his left forearm. Rebind stabilises the world; it does not
fix it. Setting ~2036. `validateStoryScenes()` in the model enforces
these plus skippable/known-speaker/known-shot checks.

## Not yet verified

No device/phone playtest of the overlay or camera moves; background
renditions are the existing hash-pinned Unity JPEGs, but scene framing
on small screens and gamepad polling need a real-device pass.

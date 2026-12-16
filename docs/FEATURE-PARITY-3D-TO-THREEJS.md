# Feature parity: 3D (donor) → Three.js (surviving game)

Platinum decision 2026-12-15 15:18 GMT: "All features in the 3d game need
porting to the three.js version, i think the three.js version should
supercede the 3d game". Port first; 3D repo retirement steps are platinum's
call after parity is proven. No supersession announced in READMEs yet.

**Settled (platinum, 2026-12-16): Unity and Three.js are equal** peer
flagship 3D builds — neither is "the final game" over the other, and
the 2D/Fighting/Roblox siblings are live. This port only makes
Three.js ≥ the legacy-donor 3D prototype.

Bases: donor `pulled-2026-12-15/The-5-Sleeves-3D` (978/978), target this
tree (Valerie HUD/loading/character-studio refactor kept, 50/50 buildings
enterable + 5 tower ground floors after the Fire/Dark rings round). `big-build/{3d,threejs}` verified STALE
(subset of pulled) — never port from it. Test-checked, NOT playtested.

Legend: ✓ present wired · ◐ partial · ✗ missing · → ported 2026-12-15.

## Matrix

| Feature | 3D state | Three.js state | Port action |
|---|---|---|---|
| Blueprint A world, settlements/towers, interiors | Host-flagged OFF, Perimeter 4/4, relay tower | ✓ default world, 50/50 enterable, 0 scenery, 5 tower ground floors (upper shafts sealed) | Stair/climb design for upper shafts + playtest; host-on gate Ashley+Valerie noted, local only |
| Movement/glide/vault/climb, camera, collision | Wired | ✓ (cross-pollinated earlier, Valerie gamepad) | Verify interior floors vs her terrain floor — playtest |
| Combat/abilities/skill trees/weapons | Wired, weapon combos/poses modules | ◐ SkillTreeModal, 6-button fight; **ported** weaponCombos.ts | Wire combos into fight input |
| Armour/accessories/enchantments | 120 items, combat hooks | ✓ armourAccessories + world hooks, ArmouryPanel | None |
| Survival hunger/thirst/scent | Wired | ✓ survival.ts | None |
| Gathering/crafting/fishing/gardening/digging/field tools | Wired chains | ✓ gathering/fieldTools/hearth/forge, fishing chain | None |
| Building/housing | Housing + base building | ✓ homeBase/baseBuilding/houseLedger | None |
| Shops/economy/marketplace | Wired, rebalanced | ✓ economy/marketplace/shopCounter | None |
| Quests/campaign/NPC dialogue | campaign-quests, story-chapter | ◐ questChain/npcStory/storyScenes; **ported** campaignQuests.ts | Wire campaign chain |
| Cipher presence/loadout/scan/story | Wired post-first-tower | **ported** cipherPresence.ts (non-playable) | Wire post-first-tower presence |
| Party companions/tactics/revive | Full companion runtime | ◐ party.ts/PartyBar; **ported** companionRuntime.ts | Wire companion AI/tactics |
| Clan social | clan-social.js | **ported** clanSocial.ts | Wire clan panel |
| Achievements | Persistent achievements.js | **ported** achievementsTracker.ts | Wire persistent unlocks |
| Save slots/profiles | save-slots, operative profiles ≤8 | ✗ single config → **ported** operativeProfiles.ts (67/67) | Wire into CharacterStudio/App |
| Character customization | 14 slots + palettes + presets | ◐ 6 swatches → **ported** customizationCatalog.ts | Wire slots into CharacterStudio |
| Character profiles/visual reference | Wired codex | → **ported** characterProfiles.ts | Wire into codex/NPC panel |
| Weather/disasters/day-night/lighting | world-climate/hazards/atmosphere | **ported** worldHazards.ts + saveSlots.ts + arcadeCatalog.ts | Wire disasters/slots |
| Wildlife | 24 species | ✓ wildlife + models | None |
| Minigames/arcade | Hub + arcade catalog | ✓ minigames/MinigamesHub/courseTrials | None |
| Mounts/vehicles-cheat | Wired, cheat-only vehicles | ✓ mounts/stableMounts, ranksCheats | None |
| Social/party/friends/messages/gifts/notices | social-daily | ✓ guildSocial/socialDaily (67/67 after donor-path fix) | None; endpoint null |
| Multiplayer P2P | Full p2p stack + server room | ◐ peerCoop; **ported** server/room-core.ts + cloudflare-worker.ts | Owner Cloudflare deploy |
| Cheats/ranks/owner panel | Wired | ✓ ranksCheats (43/43) | None |
| Saves tiers/cloud bundle | Wired, endpoint null | ✓ cloudSaveBridge/saveTransfer (42/42) | None |
| Offline mods | Wired | ✓ offlineMods | None |
| Guild bridge/music/host links | Wired | ✓ guildBridge/hostLinks | None |
| Media/startup video/BGM/backgrounds | In-repo renditions | ✓ MD5-identical in-repo, StartupOverlay | KungFu real hash-pinned rendition both sides (synth load-failure fallback) |
| Menus/HUD/minimap | Wired | ✓ Valerie HUD/Minimap | Quest-tracker surface verify |
| Accessibility/i18n | 6 locales | ✓ 6 locales, accessibility.tsx | Telegraph/subtitle verify |
| Tutorial/onboarding/help | Device cards + progress | ◐ tutorial → **ported** onboardingCards.ts | Wire cards |
| Settings completeness | invertY/quality/dayNight/weather | → **ported+wired** presentation.ts + panel | Engine must consume fields |
| Bindings remap | 22 actions kbd+gamepad | ✗ fixed → **ported** bindings.ts (87 checks w/ perf) | Wire inputManager + rebind UI |
| Performance/device | Quality profiles, frame governor | → **ported** performanceProfiles.ts | Wire engine pixel-ratio/governor |
| PWA/service worker/boot | SW precache, boot diagnostics | ✓ public/sw.js + bootDiagnostics.ts, SW registered prod; install-prompt UI wired 2026-12-16 (below) | None |
| Field journal | Wired | ✗ → **ported** fieldJournal.ts (81 checks w/ codex) | Wire panel |
| Codex tracking | Categories/search/unread | ◐ browse-only → **ported** codexTracker.ts | Wire panel |
| Devcodes | 4 codes | ✗ → **ported** devcodes.ts | Wire redemption UI, cheat-assisted |
| Scan readout | scanEnemy | ✗ → **ported** scanReadout.ts | Wire input/HUD |
| Daily tracker/streak/photo prompt | daily-photo.js | ◐ DailyLogin → **ported** dailyTracker.ts | Wire, no double rewards |
| Cinematic director | Portraits/staging/shots | ◐ storyScenes | Remaining: director features |
| Daily photo/share/replay/leaderboards/arena/boss/course/stamps | Wired | ✓ all present | None |
| Touch buttons correct (44px+/labelled/safe-area/no overlap) | Touch layout | ✓ audited 44px floor + safe-area; **ported** touchLayout.ts validator (99 checks w/ FPS) | Phone playtest proof |
| Controller glyphs + action labels (Xbox/PS/generic) | Gamepad wired | → **ported** controllerGlyphs.ts | Wire prompts to glyph+label |
| FPS settings (cap 30/60/90/120/unlimited, counter, quality, render scale, auto-detect fastest stable) | Quality only | → **ported+wired** fpsSettings.ts + panel controls | Engine cap/counter/render-scale consumption |
| Matching startup/loading/pause/results/toasts/dialogs/inventory/quest/social, tidy not overcomplicated | Unity-style shell | ✓ spec section added 15:33 steer; StartupOverlay/LoadingScreen/PauseMenu present | Other games converge; simplicity audit in playtest |
| Universal UI (shared design system, button styles/sizes/positions, menu order, HUD zones, icons/glyphs/labels, settings layout incl FPS) | Unity-style presentation | → **ported** docs/UNIVERSAL-UI-SPEC.md + universalUi.ts (59 checks); drift: Minimap zinc panels, pause chip right-middle vs top-right | Fix drift; other games converge (hourly) |

## Verify (2026-12-15, this run)
Baseline all check scripts pass except check-social-daily donor-path crash
(fixed: sibling `3d` or `The-5-Sleeves-3D`; now 67/67). Blueprint 568/568.
New: operative-profiles 67/67, bindings-performance 87, journal-codex 81,
fps-touch-controller 99, universal-ui 59, campaign-companions 96.
All 45 check scripts pass. `tsc -b` clean, eslint clean (2 control-regex
errors fixed), vite build succeeds 15.21s; dist 36MB (media), JS chunks:
three 592kB/151kB gzip, index 444kB/141kB, engine 288kB/85kB — chunk-size
warning only, code-split further before phone APK. Not playtested.

## Audit gaps still open (slices A/B, source-verified)
- **In-world P2P co-op sync** (biggest): donor lobby/intents/snapshot/anticheat vs target party chat/gifts only; engine has no remote avatars.
- **Sector chapters**: only Wind quests playable; Water/Earth/Fire/Dark preview (donor chain is template).
- **Dungeons/camps/shops/safe-zones inert** in target geometry; donor pure dungeon-run logic unhosted — combine.
- **Enemy AI**: no telegraph/stagger/defence/enrage (donor RaiderAI); guard-break + parry-stagger missing.
- **Castable Sleeve signatures** (Gale Push/Tide Snare/Bulwark/Ember Lance) + melee obtain chain missing; guns vs cheat-only-guns decision.
- **Camera collision** missing (clips interiors).
- **Catalogue merges**: donor items/skills/quests/seasonal/leaderboard IDs, field caches/kits, marketplace stalls/watchlist, housing structures, fishing session scoring, crafting recipe chain.
- **Offline mods full application** beyond settings; **Guild pause/resume** command; fast-travel execution (neither side live); diorama scale (r150 vs Blueprint r4600) decision; minimap enemy/companion/objective markers.
- ⚠️ Normal unlockable mount-vehicles in BOTH contradict cheat-only vehicles/guns — platinum ruling needed.

## Wiring round 2026-12-15 ~15:50 GMT (test-checked, not playtested)
Ported modules wired into engine/App via `src/game/portedWiring.ts` +
`check-ported-wiring.mjs` (38 checks): operativeProfiles/customizationCatalog
in CharacterStudio (Operatives + Outfit Slots tabs, palette drives preview);
fieldJournal/codexTracker/dailyTracker/achievementsTracker in
PresentationPanel (search/categories/read state, stamps/caravans, daily
challenge + photo prompt, persistent tracked rows); onboardingCards deck in
Tutorial (PC/controller/touch); campaignQuests/cipherPresence/
companionRuntime/weaponCombos/worldHazards/saveSlots/arcadeCatalog in the
new lazy FieldSystemsPanel (main-menu Gear + story pause), with campaign
rewards exactly once in the operative envelope, party orders/vitals and
Cipher loadout persisted, combo drill, climate/travel/disaster telegraphs,
3 manual slots + checksummed bundle export/import, arcade launch gates.
Engine: enemy-down/level-up feed achievements+daily at source, story melee
uses the staff combo chain/window, travel conditions feed speed, disaster
harm routed through the survivability cap. Vite: three-addons split from
three core (both behind the lazy engine chunk). Still unwired then: bindings
input + rebind UI, FPS cap/counter/render-scale engine consumption,
devcodes/scanReadout/clanSocial/characterProfiles panels, companion actors
in-world (orders/vitals persist, no story-companion meshes yet), Cipher
module acquisition source (custody UI only; allocation undecided).

## Wiring round 2026-12-15 ~16:10 GMT (test-checked, not playtested)
Bindings + FPS + devcodes/scan/clan/cast wired end-to-end
(`check-bindings-fps-wiring.mjs` 38/38; all 47 check scripts pass,
blueprint 568/568, tsc/eslint/build clean):
- **Bindings**: defaults realigned from donor to this game's taught
  controls (J melee/K cast/E interact/; guard/Tab weapon/M map/, mount;
  pad X/Y/B/LB) — donor defaults would have silently remapped everything
  the tutorial teaches; Three.js is the reference, other games converge.
  Hosts translate physical input to the canonical code/button of its
  bound action (`translateKeyboardCode`/`translateGamepadButton`), so
  story, fighting, movement, guard, menu/map/mount all honour rebinds;
  old keys really switch off, conflicts swap, local-2P keeps raw
  arrows/numpad, party orders stay raw. Player-bound pad
  weapon/heal/mount/fish (ship unbound) fire directly from the poller.
  Settings rebind UI: 22 rows, key/button capture, glyph + button name +
  action label prompts with family detection, reset, 44px chips.
- **FPS**: engine paces its loop by cap (30/60/90/120/unlimited; clock
  delta only on rendered frames), applies quality × render-scale ×
  frame-governor pixel ratio (governor target follows cap), measured
  counter overlay (FPS · cap · quality · scale), App pushes settings on
  init/change, settings Auto-detect button uses device hints.
- **Dev codes**: Field Systems "Clan, Scan & Dev" tab redemption —
  exactly-once, audit-logged, latches cheat-assisted in the App session
  (achievements/leaderboards pause, frozen set captured), XP via real
  level curve, cash scrap-credits only (never paid balance), items/
  permission persisted on checkpoint stats (`devGrantedItems`/
  `devPermissions`, save/load sanitised).
- **Scan**: engine `scanNearestEnemy()` judged by scanReadout (first-
  tower bond + Sleeve, 30m, 4s cooldown persisted, CACHED confidence);
  REBIND system line, not a CIPHER voice (canon). Threat level derived
  from XP reward (no per-enemy level in this engine).
- **Clan/cast**: clanSocialView over the real guildSocial store with
  contribution from tracked achievements + completed campaign quests
  (honest offline shell, nobody online); story-cast profiles listed.
Still unwired: companion actors in-world, Cipher module acquisition
source, sector chapters beyond Wind, dungeons/camps/shops/safe-zone
stations, enemy telegraph/stagger, castable Sleeve signatures, camera
collision, fast-travel execution, Guild music pause/resume, 30/50
buildings scenery.

## Combat-depth round 2026-12-15 ~16:19 GMT (test-checked, not playtested)
Castable Sleeve signatures + enemy telegraph/stagger/defence/enrage +
camera collision wired end-to-end (`src/game/combatDepth.ts` pure rules,
`check-combat-depth.mjs` 72/72):
- **Signatures** replace the generic cast: Gale Push (Wind, knockback +
  heavy stagger), Tide Snare (Water, 0.25x slow 2.2s), Bulwark (Earth,
  instant area shockwave + 18 guard shield, heaviest stagger), Ember
  Lance (Fire, piercing + 3s burn, hardest hit). Each has its own
  energy+stamina cost and cooldown (both pools must cover it; canon
  `abilityName` aligned). Cipher/Dark fail-closed — never castable.
  HUD cast button names the signature + live cooldown (44px), touch
  button carries the signature short label.
- **Enemy AI**: attacks telegraph first (melee 0.55s / ranged 0.65s,
  boss x1.25, enrage <30% HP x0.72 + faster cooldowns/feet) with a
  shrinking ground ring + "! STRIKE"/"! SHOT" label (shape+text, never
  colour alone; reduced-motion ring static). Strikes whiff if the
  player left range. Stagger meter (70 normal / 150 boss, decay 6/s)
  fed by melee combo, finisher and signatures; breaking it interrupts
  the telegraph (guard-break) into a +50%-damage-taken window (no
  stun-lock re-trigger). Braced mid-telegraph takes -25%. Parry fills
  the attacker's meter outright. Burn ticks pay loot/XP through the
  normal kill path.
- **Camera collision**: third-person and 2.5D cameras pull in toward
  the head against world colliders (segment/AABB, 0.35m margin, 0.9m
  min distance; head-inside boxes ignored so doorways never pin it) —
  interiors no longer clip through walls/roofs.
Guild music pause/resume was already live (guildBridge exact-origin,
check-guild-bgm) — earlier "still unwired" lines were stale there.
Integration steer 16:25 GMT: pause menu now offers "Return to The Guild"
only when the exact-origin bridge is active (requestGuildExit; standalone
never shows it), and Studio `.platinum-mod.json` consumption widened —
camera.distance/fov land in new persisted camera settings the engine
consumes (setCameraPrefs), difficulty scales map to the nearest real
difficulty profile, weather.disastersEnabled maps to weatherEffects;
palette/bgm-track/cosmetic tweaks still honestly reported unapplied.
SmartHub/Sanctuary account + cloud saves remain flag-off, endpoint null
(ranksCheats/cloudSaveBridge) — no fake integration. Checks:
guild-bgm 59/59, host-links 28/28.

## Live-stations / Water / Korb round 2026-12-15 ~16:40 GMT (test-checked, not playtested)
Coherent subset closing five gaps together (`src/game/liveStations.ts`
pure rules + persisted exactly-once state, `check-live-stations.mjs`
64/64):
- **Live stations**: dungeon crystals pressable in-world (blue/green/
  gold, wrong press resets) unsealing the main hoard; side + camp
  caches grant canon items exactly once through the existing inventory
  path (camp spoils locked while live hostiles hold the ring; guardian
  markers still `spawns: false`); shop keepers sell first affordable
  unowned stock at canon Shard price inside 7:00–21:00 via
  `buyShopItem` (Shards never credits/paid); safe zones heal 2 HP/s,
  block enemy aggro/strikes in the AI, and record discovery on entry.
- **Fast-travel execution gated**: World Map [M] Travel buttons execute
  through `handoverSystems.evaluateFastTravel` — first tower
  stabilised, physically discovered destination, settlement safe-zone
  origin, no combat, Shard fare, 8s cooldown; arrival inside the ring,
  checkpoint saved. Undiscovered nodes say walk the road first.
- **Sector chapter beyond Wind**: Chapter VII · The Tide Road (reach
  Water Settlement, solve Tideworn Grotto, recover 2 station caches,
  ride the Rebind line) derived from live station counters; banked
  progress counts, nothing completes before Tower 01; display-only
  commendations. Earth/Fire/Dark chapters still unbuilt.
- **Companion actor in-world**: Korb (Wind ally) joins after Tower 01
  with a real rig — companionRuntime intent movement/engagement, Wind
  bolts through the normal kill path, shared orders/vitals/progression
  store with the Field Systems panel, nonlethal downed + [E] revive,
  minimap marker. Lex/Oscar/Reegan debut in later books and stay
  panel-only until their chapters exist (canon debuts held).
- **Buildings 23/50**: Water Houses + Water Shop enterable, completing
  the Water ring (Wind + Water rings done; 27 scenery + 5 tower
  shafts remain).

## Sector chapters VIII–X / Earth ring round 2026-12-15 (test-checked, not playtested)
- **Chapters VIII · Basalt Road (Earth), IX · Ember Road (Fire),
  X · Mist Road (Dark region)** in `questChain.ts` (24 quests I–X):
  each reach settlement / solve dungeon crystal order / recover 2
  region caches / ride the Rebind line (cumulative travel 2/3/4),
  derived from `liveStations.stationProgress` region counters,
  completing in road order with banked progress credited; rewards
  display-only commendations, fares Shards never credits. Dark is a
  Darkness-spirit region (`domain: null`), never selectable/unlock;
  Cipher non-playable, post-first-tower only. Story panel
  (`npcStory.REGION_CHAPTERS`) and HUD quest card show VII–X playable.
  Bug fixed en route: `stationCachesClaimed` was never fed from
  live stations into the quest chain.
- **Companion actors**: Oscar (Earth ally) debuts in-world on
  reaching the Earth Settlement, Reegan (Fire ally) at the Fire
  Settlement (`companionActors.ts` gates + engine rigs/intent/bolts/
  nonlethal downed/revive/minimap/fast-travel/XP, shared party
  store). Lex stays panel/voice only — Wayfinder comms on entering
  the Dark safe zone, no Lex rig. Inactive actors hidden/skipped.
- **Buildings 32/50**: Earth ring enterable in place, furnished,
  one grant-free (`grants: false`) prompt-wired station each;
  18 scenery (Fire/Dark rings beyond inns) + 5 tower shafts remain.
  Markers 63.
- **Universal prompt**: HUD interact prompt renders Tap (touch) /
  remapped controller glyph + button name (gamepad) / [E] (keyboard)
  via `controllerGlyphs.interactPromptLabel`.
Checks: live-stations 90/90, blueprint-world 621/621,
fps-touch-controller 105, world-polish 39/39 (full suite in report).

## Fire/Dark rings + tower ground floors round 2026-12-15 (test-checked, not playtested)
- **Buildings 50/50**: Fire ring (`fire-forge-2` … `fire-shop-1`)
  and Dark-region ring (`dark-forge-2` … `dark-shop-1`) enterable
  in place, furnished, one grant-free prompt-wired station each,
  safe-zone disaster shelter, markers 81. Dark handles/markers
  `domain: null`, labels spell out Darkness-spirit region, never
  selectable/a domain; Cipher non-playable unchanged.
- **Tower ground floors 5/5**: segmented ring wall, real doorway
  facing the road, furnished staging plinth/benches, grant-free
  staging prompt (Tap/controller glyph/[E]), disaster shelter,
  swept paths collider-verified. Upper shafts sealed solid — no
  stairs/climb to the crystal claimed (remaining blocker).
Checks: blueprint-world 628/628 (full suite in report).

## Remaining before 3D retirement
Lex in-world actor (her own chapter), cinematic
director depth, sealed upper tower shafts (no stair/climb interior),
appId freeze
(fivesleeves3d vs fivesleevesthreejs), playtest everything.
Verdict: NOT retirement-ready yet — feature modules at parity, wiring +
playtest proof outstanding.

## Objective + companion map markers round 2026-12-15 19:11 GMT (test-checked, not playtested)
Vertical tower interiors were already done (50/50 buildings, 5 tower
ground floors + 15 upper landings, crown hatches sealed story-gated)
and pause/title/quick-settings + exit-guard already verified — not
redone. Next linked world/map gap closed instead: the active quest
objective had no marker on any map surface and companions were
indistinguishable generic NPC dots.
- `src/game/minimapMarkers.ts`: objective marker from the active
  mission's existing `atlasId` (same selection as
  `summariseQuestChain`), exact Blueprint A coords + shared diorama
  projection + disc percent, ✦ shape+label, `grants:false`,
  `unlocksTravel:false`; no/forged atlasId (incl. `cipher`, bare
  `dark`) yields no marker — a location is never invented. Dark
  objectives carry `domain: null`.
- Companion markers from engine-tagged snapshot rows (explicit
  `downed` flag now emitted for Korb/Oscar/Reegan, name-suffix
  fallback): ◎ ring + initial standing, ✚ cross + revive label
  downed, deduped, non-finite dropped; generic NPC dots no longer
  double-plot companions. Lex stays panel/voice only, never plotted.
- Wired into radar (rim-clamped objective star, companion rings,
  aria labels, guidance cardinal/distance + downed revive line in
  the legend) , Blueprint A disc inset (objective star), and the
  World Map tactical tab (objective star + title, companion rings,
  Map Key legend) via `StoryHUD` passing `missions` to both.
Checks: `check-minimap-markers` 31/31 (full suite/build/lint in
round report). Crown hatch/crystal stays sealed (story-gated);
no push/merge/deploy.

## Install-prompt UI round 2026-12-16 (test-checked, not playtested)
The last PWA parity row closed: manifest + service worker existed but
nothing captured `beforeinstallprompt`, so the browser mini-infobar was
the only install path and iOS Safari had none.
- `src/game/installPrompt.ts`: idempotent early capture (called in
  `main.tsx` before React renders, mini-infobar suppressed), pure offer
  decision (prompt / iOS-manual / hidden), 14-day persisted snooze,
  single-use deferred event cleared on any outcome, `appinstalled`
  hides for good.
- `InstallAppButton` on the title screen: renders only when the browser
  actually offered install or on iOS Safari (honest Share → Add to Home
  Screen steps); never an auto-popup, hidden standalone/installed/
  Guild-framed (host owns that surface), "Not now" snoozes.
Checks: `check-install-prompt` 34/34 (full suite/build/lint in round
report). Real-device install still needs a phone/browser playtest.

## HUD universal-palette sweep 2026-12-16 (test-checked, not playtested)
The last universal-UI drift row closed — and the drift probe itself was
the bug: it only looked for `bg-zinc-950` and reported 0 drift while
~243 zinc classes remained across StoryHUD (120), FightingHUD (118)
and Minimap (5). All converted to semantic palette roles in
`src/index.css` (`sleeves-hud-text/soft/muted/faint/on-accent/track/
inset/inset-soft/border/dot-faint/stroke` + hover roles), built from
the universal cyan/gold/cream tokens, with high-contrast and
forced-colors coverage. `check-universal-ui` now hard-fails on any
zinc returning to those files, on a missing role definition, and on
a dead role (97 checks, was 64). Roblox mirrors the roles as
`UniversalShell.HudPalette` (Theme.Colors names, Applied=false).
Visual result still needs a browser/phone playtest.

## Palette sweep completed 2026-12-16 round 5 (test-checked, not playtested)
The remaining neutral-grey utilities outside the HUDs — 528 classes
across 32 files (every panel, menu, modal, WorldMap, Shop, SkillTree,
CharacterStudio, MoralityPanel, App root, loading/title media) — now
use the same semantic roles, plus five new ones where the old shades
had no equivalent: `sleeves-hud-deep` (solid deep-navy card/scrim/
option/root), `-scrim-soft`, `-stroke-soft` (map rings/roads),
`-fill-inset` (map disc), `-morality-gradient` (rose→cream→amber,
cream midpoint). High-contrast and forced-colors cover the new
roles; the stale high-contrast selectors for the removed classes are
gone. `check-universal-ui` now scans the whole `src/` tree (288
checks, drift 0) so no surface can drift back. Roblox
`UniversalShell.HudPalette` gained the matching descriptor roles
(Applied=false). Visual result still needs a browser/phone playtest:
muted/soft text is cream/blue on indigo by design, and collapsed
scrim opacities (/40–/95 → three roles) may read slightly flatter.

## Round 6 (2026-12-16, local) — white/black neutral audit

No slate/gray/grey/neutral/stone utilities existed anywhere in `src/`;
the remaining neutrals were 165 white/black utilities across 30 files.
Primary text (`text-white`, 117) → `sleeves-hud-text`; hover (16) →
`sleeves-hud-hover-text` (now brightens to pure white on hover);
progress track `bg-white/10` → hud-track; note scrim `bg-black/40` →
hud-inset-soft; thumbnail border → hud-border. Intentional pure
white/black became named roles in `src/index.css`: `on-solid` (text on
teal/purple/swatch solid fills), `marker`/`marker-soft`/`stroke-marker`/
`fill-marker` (map/minimap pins and selected outlines, white to read
over coloured terrain), `letterbox` (video matte). Root body zinc hexes
(#09090b/#f4f4f5) → deep/text. Raw #fff/#000 left in CSS is deliberate:
high-contrast mode, skip link, startup black, text-shadow scrims.
`check-universal-ui` gate widened from zinc to all neutral families
(288 → 300 checks, drift 0). Roblox HudPalette mirrors the six new
roles against nearest Theme colours, Applied=false. Test-checked,
not playtested.

## Round 7 (2026-12-16, local) — raw-hex neutral audit

The utility gate could not see inline styles: raw-hex neutrals remained
in UI components/CSS. Converted: BattlePass Earth gradient stone →
amber-brown deep (#2b1a0e, canon Earth), Style rank D zinc →
`--sleeves-text-muted`, Wardrobe outfit fallback zinc → deep indigo
and aura white → cyan, WorldMap grid zinc → cyan, objective text-shadow
black → deep navy (Minimap/WorldMap/StoryHUD), enemy-dot stroke `#fff`
→ `sleeves-hud-stroke-marker` role, 17 CSS display-text `#fff` →
`var(--sleeves-text)`, records-empty slate → text-muted, HC mount-bar
`#333` → deep navy. Deliberate exceptions, documented in place:
user-selectable outfit swatches and `src/game` world/character matter
(content colours), plus CSS role/HC/skip-link/startup-black/photo
letterbox + on-photo caption/marker whites. `check-universal-ui` now
gates raw-hex neutrals across all UI components + CSS exceptions
(300 → 352 checks, drift 0). Roblox HudPalette mirrors
RawHexNeutralAllowed=false + ContentColourException, Applied=false.
Test-checked, not playtested.

## Round 8 (2026-12-16, local) — one-screen menus

Platinum playtest direction: menus fit one screen, tabs/dropdowns/wrap
instead of long scrolling, no buttons hidden behind a black bottom
bar / Quick Settings / safe-area. Audit found the app root still
`h-screen w-screen` (100vh — bottom row clipped behind mobile browser
chrome) and bare `vh` in Armoury/PresentationPanel/scene/photo CSS;
all are `dvh` now and `check-universal-ui` gates bare vh/h-screen
across the whole src tree. Pause (up to 12 actions) and title (7)
wrap into two columns on phone/short screens; main-menu tab grids are
two columns on phone; Quick Settings exit actions pin to the panel
bottom (`bottom:0`, safe-area padded, opaque) while settings scroll
behind. `check-universal-ui` 352 → 542 checks, drift 0. Roblox
OneScreenMenu descriptor mirrors the rule, Applied=false.
Test-checked, not playtested.

## Round 9 (2026-12-16) — mouse modality badge
Viewport-fit checkpoint caveat closed: mouse no longer falls through
to the keyboard badge. MainMenu label/icon, FightingHUD badge (Mouse,
keyboard key hints hidden — buttons clickable), PauseMenu (Mouse
Active vs Keyboard Active) and StoryHUD dock icon all name mouse.
`check-universal-ui` 542 → 549 checks, drift 0. Roblox
InputModalityBadge descriptor mirrors the rule, Applied=false.
Test-checked, not playtested.

## Round 10 (2026-12-16) — mouse fight-bar block + hint parity
Round-9 leftovers: the mouse fight bar had no block control and fell
through to the keyboard "Hold S Block" hint; controls card still showed
Super [H/O] / Dash [Shift] for mouse; SUPER/Dash/Jump buttons lacked the
modality hints the 6-button row carries. Now: real hold-to-block button
(pointer/keyboard hold, releases on leave/cancel/blur/unmount, wired to
the engine held-block path), mouse label "Hold Block", SUPER [H]/[R3],
Dash [Shift]/[LT], Jump [W]/[D-Up], mouse hints hidden throughout.
`check-universal-ui` 549 → 552 checks, drift 0. Roblox
InputModalityBadge mirrors FightBarHoldBlockButton + block labels +
SuperDashJumpHintParity, Applied=false. Test-checked, not playtested.

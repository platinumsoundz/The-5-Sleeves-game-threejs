# Unity 6.7 LTS Copy-Paste Guide (`/docs/UNITY_SYNC/`)

Reference copies for the Unity project (`platinumsoundz/The-5-Sleeves-Game` at `Unity 6000.7.0f1`). Unity and Three.js are equal; these files are **not** a blind copy-paste parity claim — check each file against current canon before use (the Unity repo itself is Ashley-gated and is not edited from here).

## Canon (2026-12-16, governs every file below)

- Four selectable elemental domains only: Wind (green, Korb's emerald Sleeve), Water (blue), Earth (amber-brown), Fire (red). New operatives choose one of these four.
- **Cipher is reserved for Ajaye only** (white/purple, blue holographs, green hacker text): she is not a domain, not selectable, and not a fifth Sleeve anyone else can hold. Ajaye (pronounced A-J) has a blue Sleeve on his left forearm until Cipher appears.
- **Dark is reserved for Kael only** (black/red): Dark is a region and Kael's spirit-AI identity, not a domain and never selectable.
- Five towers: Wind, Water, Earth, Fire, and the fifth **Spirit** tower (spirit/AI/life/chakra + technology, linking the other four). Any older three-tower layout in these reference files is a superseded blockout, not the canon map.
- Guns and vehicles are **cheat-only** unlocks (past/cheat kit, blocked from ranked/PvP/story-critical use; scarce repaired vehicles/taming are the normal transport). They are never standard-issue, default-unlocked, or normal arena kit.
- Ajaye never kills; Sensei is nonlethal only when training Ajaye (first to 3 clean touches), other battles may be lethal. Morality choices live in the games only.

## 1. Folder Placement in Unity
Copy all `.cs` files into:
`Assets/Code/The5Sleeves/`

*(Or place `ParkourGliderAbilities.cs` directly inside `Assets/Code/ThirdPersonController/Scripts/Player/` alongside `Player.cs` and `WallRunning.cs` — it uses `namespace SyrupPlayer`.)*

## 2. Script Responsibilities (1:1 Web Parity)
- `FiveSleevesTypes.cs` — Shared enums (`ElementDomain`, `WeaponId`, `GunModuleId`, `SkillId`, `HardwareModuleId`, `WildlifeKind`, `NpcRole` including `Villager` & `Lorekeeper`, `VehicleKind`, `WeatherKind`, `DiseaseKind`, `WorldZoneId` including `Wilderness`, `FightMoveType`), `OperativeStats` (including `cash`, `comboStep`, `chestsOpened`, `activeGunModule`, `gunAmmo`, `stamina`, `batteryCharge`, `traumaKits`, `staminaBoosts`, `equippedModules`), save structs, and `FiveSleevesCatalog`.
- `ParkourGliderAbilities.cs` — Upward wall-climb, sideways wall-run (`IsWallRunning`, `WallSide`), ledge hang/shimmy/mantle/drop (`IsLedgeHanging`), sprint power slide (`IsSliding`), low-obstacle auto-vault (`Vault`), double jump, and Rebind Glider (`IsGliding`).
- `SleeveProgressionManager.cs` — XP & Level-ups, 3-branch Skill Tree, 5 Hardware Modules, Unarmed 4-hit Punch & Kick combos (`[1]`), Katana (`[2]`), Bo Staff (`[3]`), Ash-Breaker Blunt Maul (`[4]`), cheat-only gun modules (`[5]` / `[L]`, gated behind the cheat unlock — never default-unlocked or standard issue), Cash (`$`) economy, Sanctuary Training Drills, Combat Abilities (`[R]/[U]/[X]/[Z]/[Y]`), Threat Stars, and `PlayerPrefs` JSON save/load.
- `WorldAIHandler.cs` — Autonomous wildlife AI (Deer wander/flee/storm-shelter, Wolves, circling Falcons), story/tip friendly NPCs (`Villager`, `Lorekeeper`, `Scout`, `Medic`, `Quartermaster`, `Sentry`), random Loot Chests (`[E]`), patrols around the five towers (Wind/Water/Earth/Fire/Spirit; Dark is a region, not a tower domain), and cheat-only vehicles (`[E]` enter/exit only after the cheat unlock; scarce repaired vehicles/taming are normal transport).
- `WeatherContagionZoneSystem.cs` — 6 Biome Zones (`Sanctuary`, `Wilderness`, `Corridor`, `Ashlands`, `HydroBasin`, `TowerSector`), 4-Weather auto-cycle (`Clear`, `Rain`, `AshStorm`, `Snow`), post-collapse diseases (`AshRot`, `StaticBlight`, `ChillFever`), and Sanctuary air-scrubber cleanse.
- `ArenaFighterController.cs` — 3D Fighting Arena controller (`[J]` Light, `[K]` Heavy, `[U]` Throw, `[X]` Breaker Slam launcher, `[L]` EX Special, `[H]` 5-Sleeves Super Art, hold `[S]` Guard, Hit-Stop coroutine).
- `Sector01WorldLayout.cs` — Legacy sector blockout generator (Sanctuary + three placeholder tower structures). Superseded as a canon map: the real layout is Blueprint A with four elemental towers plus the fifth Spirit tower and a Dark region — rebuild positions from the atlas before use, do not ship the three-tower layout.

## 3. Animator Parameters to Add in Unity
On Ajaye / Player `AnimatorController`, create these parameters so `ParkourGliderAbilities` drives your animations automatically:
- `IsClimbing` (Bool)
- `IsWallRunning` (Bool)
- `IsLedgeHanging` (Bool)
- `IsGliding` (Bool)
- `IsSliding` (Bool)
- `WallSide` (Float: `-1` Left, `0` None, `1` Right)
- `Vault` (Trigger)

## 4. Scene Setup Checklist
1. Attach `ParkourGliderAbilities`, `SleeveProgressionManager`, and `WeatherContagionZoneSystem` to your Player root `GameObject` (with `Rigidbody` and `CapsuleCollider`).
2. Attach `WorldAIHandler` to a scene manager object and wire `playerTransform`, `progression`, and your scene wildlife/NPC/loot-chest transforms (vehicle transforms only behind the cheat-only unlock).
3. Assign `gliderWingObject` on `ParkourGliderAbilities` to a child glider wing mesh placed on Ajaye's back (disabled by default).
4. Assign `sanctuaryCenter` on `WeatherContagionZoneSystem` to an empty Transform at `(0, 0, 26)` and optionally hook up Rain / Ash / Snow `ParticleSystem` prefabs.
5. For Fighting Mode scenes, attach `ArenaFighterController` to both P1 and P2 fighter rigs and cross-assign each other's `opponent` field in the Inspector.

# Unity 6.7 LTS Copy-Paste Guide (`/docs/UNITY_SYNC/`)

Every script in this folder mirrors the playable TypeScript/Three.js build so you can copy-paste them directly into your local Unity project (`platinumsoundz/The-5-Sleeves-Game` at `Unity 6000.7.0f1`).

## 1. Folder Placement in Unity
Copy all `.cs` files into:
`Assets/Code/The5Sleeves/`

*(Or place `ParkourGliderAbilities.cs` directly inside `Assets/Code/ThirdPersonController/Scripts/Player/` alongside `Player.cs` and `WallRunning.cs` — it uses `namespace SyrupPlayer`.)*

## 2. Script Responsibilities (1:1 Web Parity)
- `FiveSleevesTypes.cs` — Shared enums (`ElementDomain`, `WeaponId`, `GunModuleId`, `SkillId`, `HardwareModuleId`, `WildlifeKind`, `NpcRole` including `Villager` & `Lorekeeper`, `VehicleKind`, `WeatherKind`, `DiseaseKind`, `WorldZoneId` including `Wilderness`, `FightMoveType`), `OperativeStats` (including `cash`, `comboStep`, `chestsOpened`, `activeGunModule`, `gunAmmo`, `stamina`, `batteryCharge`, `traumaKits`, `staminaBoosts`, `equippedModules`), save structs, and `FiveSleevesCatalog`.
- `ParkourGliderAbilities.cs` — Upward wall-climb, sideways wall-run (`IsWallRunning`, `WallSide`), ledge hang/shimmy/mantle/drop (`IsLedgeHanging`), sprint power slide (`IsSliding`), low-obstacle auto-vault (`Vault`), double jump, and Rebind Glider (`IsGliding`).
- `SleeveProgressionManager.cs` — XP & Level-ups, 3-branch Skill Tree, 5 Hardware Modules, Unarmed 4-hit Punch & Kick combos (`[1]`), Katana (`[2]`), Bo Staff (`[3]`), Ash-Breaker Blunt Maul (`[4]`), Module-Activated Normal Ballistic Gunfire (`[5]` / `[L]` with Sidearm, automatic SMG & Rifle, Shotgun, Rail modules & `[Q]` reload), Cash (`$`) economy, Sanctuary Training Drills, Combat Abilities (`[R]/[U]/[X]/[Z]/[Y]`), Threat Stars, and `PlayerPrefs` JSON save/load.
- `WorldAIHandler.cs` — Autonomous wildlife AI (Deer wander/flee/storm-shelter, Wolves, circling Falcons), story/tip friendly NPCs (`Villager`, `Lorekeeper`, `Scout`, `Medic`, `Quartermaster`, `Sentry`), random Loot Chests (`[E]`), 3-tower autonomous patrols, and drivable vehicles (`[E]` enter/exit + high-speed enemy ramming).
- `WeatherContagionZoneSystem.cs` — 6 Biome Zones (`Sanctuary`, `Wilderness`, `Corridor`, `Ashlands`, `HydroBasin`, `TowerSector`), 4-Weather auto-cycle (`Clear`, `Rain`, `AshStorm`, `Snow`), post-collapse diseases (`AshRot`, `StaticBlight`, `ChillFever`), and Sanctuary air-scrubber cleanse.
- `ArenaFighterController.cs` — 3D Fighting Arena controller (`[J]` Light, `[K]` Heavy, `[U]` Throw, `[X]` Breaker Slam launcher, `[L]` EX Special, `[H]` 5-Sleeves Super Art, hold `[S]` Guard, Hit-Stop coroutine).
- `Sector01WorldLayout.cs` — Spacious 3-Tower open-world map generator: Sanctuary (`0,0,26`), North Citadel Tower 01 (`0,0,-96`), West Relay Tower (`-92,0,-18`), East Hydro-Forge Tower (`92,0,-18`), connecting highways, 14 Loot Chest anchors, Pylons, Med-Pods, and rebalanced Enemy Spawn anchors.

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
2. Attach `WorldAIHandler` to a scene manager object and wire `playerTransform`, `progression`, and your scene wildlife/NPC/vehicle/loot-chest transforms.
3. Assign `gliderWingObject` on `ParkourGliderAbilities` to a child glider wing mesh placed on Ajaye's back (disabled by default).
4. Assign `sanctuaryCenter` on `WeatherContagionZoneSystem` to an empty Transform at `(0, 0, 26)` and optionally hook up Rain / Ash / Snow `ParticleSystem` prefabs.
5. For Fighting Mode scenes, attach `ArenaFighterController` to both P1 and P2 fighter rigs and cross-assign each other's `opponent` field in the Inspector.

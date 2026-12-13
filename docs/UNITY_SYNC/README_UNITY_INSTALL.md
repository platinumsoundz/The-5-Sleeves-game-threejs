# Unity 6.7 LTS Copy-Paste Guide (`/docs/UNITY_SYNC/`)

Every script in this folder mirrors the playable TypeScript/Three.js build so you can copy-paste them directly into your local Unity project (`platinumsoundz/The-5-Sleeves-Game` at `Unity 6000.7.0f1`).

## 1. Folder Placement in Unity
Copy all `.cs` files into:
`Assets/Code/The5Sleeves/`

*(Or place `ParkourGliderAbilities.cs` directly inside `Assets/Code/ThirdPersonController/Scripts/Player/` alongside `Player.cs` and `WallRunning.cs` — it uses `namespace SyrupPlayer`.)*

## 2. Script Responsibilities (1:1 Web Parity)
- `FiveSleevesTypes.cs` — Shared enums (`ElementDomain`, `WeaponId`, `SkillId`, `ModuleId`, `WildlifeKind`, `NpcRole`, `VehicleKind`, `WeatherKind`, `DiseaseKind`, `WorldZoneId`, `FightMoveType`), `OperativeStats` (including `stamina`, `batteryCharge`, `traumaKits`, `staminaBoosts`, `equippedModules`), save structs, and `FiveSleevesCatalog`.
- `ParkourGliderAbilities.cs` — Upward wall-climb, sideways wall-run (`IsWallRunning`, `WallSide`), ledge hang/shimmy/mantle/drop (`IsLedgeHanging`), sprint power slide (`IsSliding`), low-obstacle auto-vault (`Vault`), double jump, and Rebind Glider (`IsGliding`).
- `SleeveProgressionManager.cs` — XP & Level-ups, 3-branch Skill Tree, 5 Equipable Sleeve Modules (3 slots max), 4-Weapon Arsenal (`[Tab]` cycle / `[L]` fire), Stamina drain/regen, passive Rechargeable Battery Pack (`[I]`), Full Trauma Med-Kit (`[6]`), Adrenaline Stamina Surge (`[O]`), Sanctuary Training Drills, Combat Abilities (`[R]/[U]/[X]/[Z]/[Y]`), Threat Stars, and `PlayerPrefs` JSON save/load.
- `WorldAIHandler.cs` — Autonomous wildlife AI (Deer wander/flee/storm-shelter, Wolves, circling Falcons), story/weather-reactive friendly NPCs + covering-fire Sentries, autonomous patrol drones, and drivable vehicles (`[E]` enter/exit + high-speed enemy ramming).
- `WeatherContagionZoneSystem.cs` — 5 Biome Zones (`Sanctuary`, `Corridor`, `Ashlands`, `HydroBasin`, `TowerSector`), 4-Weather auto-cycle (`Clear`, `Rain`, `AshStorm`, `Snow`), post-collapse diseases (`AshRot`, `StaticBlight`, `ChillFever`), and Sanctuary air-scrubber cleanse.
- `ArenaFighterController.cs` — 3D Fighting Arena controller (`[J]` Light, `[K]` Heavy, `[U]` Throw, `[X]` Breaker Slam launcher, `[L]` EX Special, `[H]` 5-Sleeves Super Art, hold `[S]` Guard, Hit-Stop coroutine).
- `Sector01WorldLayout.cs` — Full Sector 01 map blockout generator (transit roadways, Sanctuary walls, Training Dojo Pad, West Ashlands Watchtower, East Forge 3-Tier Skyline Scaffold, North Citadel Observation Deck, Pylons, Med-Pods, and Enemy Spawn anchors).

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
2. Attach `WorldAIHandler` to a scene manager object and wire `playerTransform`, `progression`, and your scene wildlife/NPC/vehicle transforms.
3. Assign `gliderWingObject` on `ParkourGliderAbilities` to a child glider wing mesh placed on Ajaye's back (disabled by default).
4. Assign `sanctuaryCenter` on `WeatherContagionZoneSystem` to an empty Transform at `(0, 0, 14)` and optionally hook up Rain / Ash / Snow `ParticleSystem` prefabs.
5. For Fighting Mode scenes, attach `ArenaFighterController` to both P1 and P2 fighter rigs and cross-assign each other's `opponent` field in the Inspector.

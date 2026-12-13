using System;
using System.Collections.Generic;
using UnityEngine;

namespace The5Sleeves
{
    public enum ElementDomain
    {
        Wind,
        Water,
        Earth,
        Fire,
        Cipher
    }

    public enum WeaponId
    {
        PulseBlaster,
        ScatterShotgun,
        ThermalCarbine,
        CipherRail
    }

    public enum SkillBranch
    {
        Brawler,
        Arsenal,
        Tactician
    }

    public enum SkillId
    {
        HurricaneKick,
        SeismicSlam,
        CriticalFocus,
        FiveSleevesOverdrive,
        ScatterShotgun,
        ThermalCarbine,
        RailCannon,
        AmberOvercharge,
        PhantomDash,
        DoubleJump,
        HardlightCover,
        ScavengerInstinct
    }

    public enum WeatherKind
    {
        Clear,
        Rain,
        AshStorm,
        Snow
    }

    public enum DiseaseKind
    {
        None,
        AshRot,
        StaticBlight,
        ChillFever
    }

    public enum WorldZoneId
    {
        Sanctuary,
        Corridor,
        Ashlands,
        HydroBasin,
        TowerSector
    }

    public enum FightMoveType
    {
        Light,
        Heavy,
        Throw,
        BreakerSlam,
        ExSpecial,
        SuperArt
    }

    public enum ModuleId
    {
        KineticRecoil,
        DynamoBattery,
        AeroThruster,
        CryoFilter,
        TacticalScanner
    }

    public enum WildlifeKind
    {
        Deer,
        Wolf,
        Falcon,
        AshRat
    }

    public enum NpcRole
    {
        Scout,
        Medic,
        Quartermaster,
        Sentry
    }

    public enum VehicleKind
    {
        HoverRover,
        AshBuggy,
        PatrolDrone
    }

    [Serializable]
    public struct WeaponDefinition
    {
        public WeaponId id;
        public string displayName;
        public float damageMultiplier;
        public float energyCost;
        public float cooldown;
        public int pellets;
        public float spreadRadians;
        public float projectileSpeed;
        public Color boltColor;
    }

    [Serializable]
    public struct SkillNodeDefinition
    {
        public SkillId id;
        public SkillBranch branch;
        public string displayName;
        public int cost;
        public bool hasPrerequisite;
        public SkillId prerequisite;
        public string description;
    }

    [Serializable]
    public struct TrainingDrillDefinition
    {
        public string id;
        public string displayName;
        public float energyCost;
        public float cooldownSeconds;
        public int xpReward;
        public int attackBonus;
        public float maxHpBonus;
        public float maxEnergyBonus;
        public float cleanseAmount;
    }

    [Serializable]
    public struct ModuleDefinition
    {
        public ModuleId id;
        public string displayName;
        public int cost;
        public string statLabel;
        public string summary;
    }

    [Serializable]
    public class OperativeStats
    {
        public float hp = 100f;
        public float maxHp = 100f;
        public float energy = 100f;
        public float maxEnergy = 100f;
        public float stamina = 100f;
        public float maxStamina = 100f;
        public float staminaBoostTimer = 0f;
        public float batteryCharge = 100f;
        public int xp = 0;
        public int level = 1;
        public int nextLevelXp = 100;
        public int skillPoints = 1;
        public int shards = 0;
        public float attack = 18f;
        public float defense = 4f;
        public float speedBonus = 0f;
        public int wantedLevel = 0;

        public int medPacks = 1;
        public int traumaKits = 1;
        public int staminaBoosts = 1;
        public int energyCells = 1;
        public int antidotes = 1;

        public ElementDomain activeDomain = ElementDomain.Wind;
        public WeaponId activeWeapon = WeaponId.PulseBlaster;
        public WeatherKind weather = WeatherKind.Clear;
        public DiseaseKind disease = DiseaseKind.None;
        public WorldZoneId zoneId = WorldZoneId.Sanctuary;
        public float contamination = 0f;
        public float immunityTimer = 0f;

        public bool hasBioFilter = false;
        public bool hasBatteryOverhaul = false;
        public bool towerStabilized = false;
        public bool inVehicle = false;
        public string vehicleName = string.Empty;
        public List<SkillId> unlockedSkills = new List<SkillId>();
        public List<ModuleId> unlockedModules = new List<ModuleId>();
        public List<ModuleId> equippedModules = new List<ModuleId>();
        public List<WeaponId> unlockedWeapons = new List<WeaponId> { WeaponId.PulseBlaster };
        public List<string> ownedUpgrades = new List<string>();
    }

    [Serializable]
    public class OperativeSaveData
    {
        public OperativeStats stats = new OperativeStats();
        public Vector3 position;
    }

    public static class FiveSleevesCatalog
    {
        public static readonly Dictionary<WeaponId, WeaponDefinition> Weapons = new Dictionary<WeaponId, WeaponDefinition>
        {
            {
                WeaponId.PulseBlaster,
                new WeaponDefinition
                {
                    id = WeaponId.PulseBlaster,
                    displayName = "Rebind Pulse Blaster",
                    damageMultiplier = 1.15f,
                    energyCost = 8f,
                    cooldown = 0.22f,
                    pellets = 1,
                    spreadRadians = 0f,
                    projectileSpeed = 30f,
                    boltColor = new Color(0.22f, 0.74f, 0.97f)
                }
            },
            {
                WeaponId.ScatterShotgun,
                new WeaponDefinition
                {
                    id = WeaponId.ScatterShotgun,
                    displayName = "Arc Scatter Shotgun",
                    damageMultiplier = 0.72f,
                    energyCost = 16f,
                    cooldown = 0.52f,
                    pellets = 5,
                    spreadRadians = 0.22f,
                    projectileSpeed = 26f,
                    boltColor = new Color(0.96f, 0.62f, 0.04f)
                }
            },
            {
                WeaponId.ThermalCarbine,
                new WeaponDefinition
                {
                    id = WeaponId.ThermalCarbine,
                    displayName = "Thermal Twin Carbine",
                    damageMultiplier = 0.85f,
                    energyCost = 10f,
                    cooldown = 0.16f,
                    pellets = 2,
                    spreadRadians = 0.05f,
                    projectileSpeed = 34f,
                    boltColor = new Color(0.98f, 0.45f, 0.09f)
                }
            },
            {
                WeaponId.CipherRail,
                new WeaponDefinition
                {
                    id = WeaponId.CipherRail,
                    displayName = "Cipher Rail-Cannon",
                    damageMultiplier = 2.85f,
                    energyCost = 26f,
                    cooldown = 0.68f,
                    pellets = 1,
                    spreadRadians = 0f,
                    projectileSpeed = 44f,
                    boltColor = new Color(0.66f, 0.33f, 0.97f)
                }
            }
        };

        public static readonly SkillNodeDefinition[] SkillTree = new[]
        {
            new SkillNodeDefinition { id = SkillId.HurricaneKick, branch = SkillBranch.Brawler, displayName = "Hurricane Sweep [U]", cost = 1, hasPrerequisite = false, description = "360-degree spinning sweep with knockback." },
            new SkillNodeDefinition { id = SkillId.SeismicSlam, branch = SkillBranch.Brawler, displayName = "Seismic Nova Slam [X]", cost = 1, hasPrerequisite = true, prerequisite = SkillId.HurricaneKick, description = "Heavy shockwave slam in Story & Arena." },
            new SkillNodeDefinition { id = SkillId.CriticalFocus, branch = SkillBranch.Brawler, displayName = "Master Crit Focus", cost = 1, hasPrerequisite = true, prerequisite = SkillId.HurricaneKick, description = "25% Crit chance (1.6x damage) and +6 Attack." },
            new SkillNodeDefinition { id = SkillId.FiveSleevesOverdrive, branch = SkillBranch.Brawler, displayName = "5-Sleeves Overdrive [Z]", cost = 2, hasPrerequisite = true, prerequisite = SkillId.SeismicSlam, description = "Fires all five Sleeve domain orbs simultaneously." },

            new SkillNodeDefinition { id = SkillId.ScatterShotgun, branch = SkillBranch.Arsenal, displayName = "Arc Scatter Shotgun", cost = 1, hasPrerequisite = false, description = "Unlocks 5-pellet close-range spread weapon." },
            new SkillNodeDefinition { id = SkillId.ThermalCarbine, branch = SkillBranch.Arsenal, displayName = "Thermal Twin Carbine", cost = 1, hasPrerequisite = true, prerequisite = SkillId.ScatterShotgun, description = "Unlocks rapid twin-bolt assault carbine." },
            new SkillNodeDefinition { id = SkillId.RailCannon, branch = SkillBranch.Arsenal, displayName = "Cipher Rail-Cannon", cost = 2, hasPrerequisite = true, prerequisite = SkillId.ThermalCarbine, description = "Unlocks high-velocity 2.85x precision railgun." },
            new SkillNodeDefinition { id = SkillId.AmberOvercharge, branch = SkillBranch.Arsenal, displayName = "Sleeve Capacitor Mastery", cost = 1, hasPrerequisite = true, prerequisite = SkillId.ScatterShotgun, description = "-30% weapon Energy cost and +40% passive Energy regen." },

            new SkillNodeDefinition { id = SkillId.PhantomDash, branch = SkillBranch.Tactician, displayName = "Phantom Dodge Dash [R]", cost = 1, hasPrerequisite = false, description = "Tactical directional dash with brief i-frames." },
            new SkillNodeDefinition { id = SkillId.DoubleJump, branch = SkillBranch.Tactician, displayName = "Aero Double Jump [Space]", cost = 1, hasPrerequisite = true, prerequisite = SkillId.PhantomDash, description = "Jump a second time in mid-air." },
            new SkillNodeDefinition { id = SkillId.HardlightCover, branch = SkillBranch.Tactician, displayName = "Deploy Hardlight Cover [Y]", cost = 1, hasPrerequisite = true, prerequisite = SkillId.PhantomDash, description = "Constructs a 16s Rebind shield barrier with +2.5 HP/s aura." },
            new SkillNodeDefinition { id = SkillId.ScavengerInstinct, branch = SkillBranch.Tactician, displayName = "Sector Scavenger", cost = 1, hasPrerequisite = true, prerequisite = SkillId.HardlightCover, description = "+1 Shard per kill, +25% XP, and +4 Defense." }
        };

        public static readonly TrainingDrillDefinition[] TrainingDrills = new[]
        {
            new TrainingDrillDefinition { id = "sparring", displayName = "Shadow Martial Sparring", energyCost = 20f, cooldownSeconds = 18f, xpReward = 45, attackBonus = 2 },
            new TrainingDrillDefinition { id = "target-range", displayName = "Blaster Range Calibration", energyCost = 20f, cooldownSeconds = 18f, xpReward = 40, maxEnergyBonus = 5f },
            new TrainingDrillDefinition { id = "endurance-run", displayName = "Sector Parkour & Bio-Drill", energyCost = 15f, cooldownSeconds = 18f, xpReward = 50, maxHpBonus = 5f, cleanseAmount = 40f }
        };

        public static readonly ModuleDefinition[] Modules = new[]
        {
            new ModuleDefinition { id = ModuleId.KineticRecoil, displayName = "Kinetic Recoil Stabiliser", cost = 3, statLabel = "+15% Damage & Fire Rate", summary = "Boosts weapon & melee power and tightens rapid-fire cycling." },
            new ModuleDefinition { id = ModuleId.DynamoBattery, displayName = "Dynamo Battery Module", cost = 3, statLabel = "+60% Battery Charge & +25 Eng", summary = "Auto-trickles charge into your Rechargeable Battery Pack [I]." },
            new ModuleDefinition { id = ModuleId.AeroThruster, displayName = "Aero Micro-Thrusters", cost = 3, statLabel = "+18% Agility & -40% Stamina Cost", summary = "Reduces Stamina drain while sprinting/gliding and boosts agility." },
            new ModuleDefinition { id = ModuleId.CryoFilter, displayName = "Cryo-Bio Scrub Module", cost = 3, statLabel = "+5 Defense & -45% Contagion", summary = "Hardens Sleeve plating against storms and Ash-Rot spores." },
            new ModuleDefinition { id = ModuleId.TacticalScanner, displayName = "Cipher Pulse Scanner", cost = 2, statLabel = "+20% XP & Full Recon Ping", summary = "Reveals wildlife, vehicles, NPCs, and Supply Crates on Sector Radar." }
        };
    }
}

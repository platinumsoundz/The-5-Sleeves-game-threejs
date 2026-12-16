using System;
using System.Collections.Generic;
using UnityEngine;

namespace The5Sleeves
{
    // Selectable elemental domains only: Wind (green), Water (blue),
    // Earth (amber-brown), Fire (red). Cipher is reserved for Ajaye only
    // (white/purple spirit-AI, not a domain, never selectable); Dark is
    // reserved for Kael only (black/red region/identity, not a domain).
    // The fifth tower is Spirit (spirit/AI/life/chakra + technology,
    // linking the four elemental towers) — a tower, not a fifth element
    // operatives can select.
    public enum ElementDomain
    {
        Wind,
        Water,
        Earth,
        Fire
    }

    public enum TowerKind
    {
        Wind,
        Water,
        Earth,
        Fire,
        Spirit
    }

    public enum WeaponId
    {
        Unarmed,
        Katana,
        BoStaff,
        BluntMaul,
        GunMode
    }

    // Cheat-only: guns are past/cheat kit, never standard issue,
    // default-unlocked, or normal arena/story-critical equipment.
    public enum GunModuleId
    {
        SidearmModule,
        SmgModule,
        RifleModule,
        ShotgunModule,
        RailModule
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
        KatanaMastery,
        BluntMaulBreaker,
        GunsmithCapacitor,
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
        Wilderness,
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

    public enum HardwareModuleId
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
        Sentry,
        Villager,
        Lorekeeper
    }

    // Cheat-only unlocks; scarce repaired vehicles/taming are the normal
    // transport, these are never freely drivable by default.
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
        public int cashCost;
        public float baseDamage;
        public float reach;
        public float cooldown;
        public float knockback;
    }

    [Serializable]
    public struct GunModuleDefinition
    {
        public GunModuleId id;
        public string displayName;
        public int cashCost;
        public float damage;
        public int pellets;
        public float spreadRadians;
        public float fireRateSeconds;
        public bool automatic;
        public float range;
        public float projectileSpeed;
        public int magSize;
        public float reloadSeconds;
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
        public HardwareModuleId id;
        public string displayName;
        public int cost;
        public string statLabel;
        public string summary;
    }

    [Serializable]
    public class OperativeStats
    {
        public float hp = 120f;
        public float maxHp = 120f;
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
        public int cash = 150;
        public float attack = 16f;
        public float defense = 4f;
        public float speedBonus = 0f;
        public int wantedLevel = 0;
        public int comboStep = 0;
        public int chestsOpened = 0;

        public int medPacks = 2;
        public int traumaKits = 1;
        public int staminaBoosts = 1;
        public int energyCells = 1;
        public int antidotes = 1;

        public ElementDomain activeDomain = ElementDomain.Wind;
        public WeaponId activeWeapon = WeaponId.Unarmed;
        public GunModuleId activeGunModule = GunModuleId.SidearmModule;
        public int gunAmmo = 12;
        public int gunMaxAmmo = 12;
        public float gunReloadTimer = 0f;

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
        public List<HardwareModuleId> unlockedModules = new List<HardwareModuleId>();
        public List<HardwareModuleId> equippedModules = new List<HardwareModuleId>();
        public List<WeaponId> unlockedWeapons = new List<WeaponId> { WeaponId.Unarmed }; // GunMode is cheat-only, never default-unlocked
        public List<GunModuleId> unlockedGunModules = new List<GunModuleId>(); // cheat-only: empty until the cheat unlock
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
                WeaponId.Unarmed,
                new WeaponDefinition { id = WeaponId.Unarmed, displayName = "Bare-Knuckle Combos", cashCost = 0, baseDamage = 18f, reach = 2.5f, cooldown = 0.24f, knockback = 4.2f }
            },
            {
                WeaponId.Katana,
                new WeaponDefinition { id = WeaponId.Katana, displayName = "Rebind Katana", cashCost = 140, baseDamage = 26f, reach = 3.2f, cooldown = 0.28f, knockback = 4.6f }
            },
            {
                WeaponId.BoStaff,
                new WeaponDefinition { id = WeaponId.BoStaff, displayName = "Ironwood Bo Staff", cashCost = 110, baseDamage = 22f, reach = 3.6f, cooldown = 0.26f, knockback = 6.2f }
            },
            {
                WeaponId.BluntMaul,
                new WeaponDefinition { id = WeaponId.BluntMaul, displayName = "Ash-Breaker Blunt Maul", cashCost = 180, baseDamage = 35f, reach = 3.0f, cooldown = 0.45f, knockback = 9.0f }
            },
            {
                WeaponId.GunMode,
                new WeaponDefinition { id = WeaponId.GunMode, displayName = "Firearm Module Rig", cashCost = 0, baseDamage = 18f, reach = 42f, cooldown = 0.24f, knockback = 2.0f }
            }
        };

        public static readonly Dictionary<GunModuleId, GunModuleDefinition> GunModules = new Dictionary<GunModuleId, GunModuleDefinition>
        {
            {
                GunModuleId.SidearmModule,
                new GunModuleDefinition
                {
                    id = GunModuleId.SidearmModule, displayName = "9mm Sidearm Module", cashCost = 0,
                    damage = 18f, pellets = 1, spreadRadians = 0.015f, fireRateSeconds = 0.26f, automatic = false,
                    range = 40f, projectileSpeed = 38f, magSize = 12, reloadSeconds = 1.15f,
                    boltColor = new Color(0.96f, 0.88f, 0.45f)
                }
            },
            {
                GunModuleId.SmgModule,
                new GunModuleDefinition
                {
                    id = GunModuleId.SmgModule, displayName = "Viper SMG Module", cashCost = 160,
                    damage = 12f, pellets = 1, spreadRadians = 0.065f, fireRateSeconds = 0.11f, automatic = true,
                    range = 34f, projectileSpeed = 40f, magSize = 30, reloadSeconds = 1.45f,
                    boltColor = new Color(0.32f, 0.85f, 0.96f)
                }
            },
            {
                GunModuleId.RifleModule,
                new GunModuleDefinition
                {
                    id = GunModuleId.RifleModule, displayName = "Vanguard Assault Rifle Module", cashCost = 260,
                    damage = 22f, pellets = 1, spreadRadians = 0.025f, fireRateSeconds = 0.17f, automatic = true,
                    range = 52f, projectileSpeed = 48f, magSize = 24, reloadSeconds = 1.6f,
                    boltColor = new Color(0.98f, 0.56f, 0.15f)
                }
            },
            {
                GunModuleId.ShotgunModule,
                new GunModuleDefinition
                {
                    id = GunModuleId.ShotgunModule, displayName = "Breacher Shotgun Module", cashCost = 210,
                    damage = 11f, pellets = 6, spreadRadians = 0.22f, fireRateSeconds = 0.58f, automatic = false,
                    range = 24f, projectileSpeed = 34f, magSize = 8, reloadSeconds = 1.75f,
                    boltColor = new Color(0.96f, 0.36f, 0.22f)
                }
            },
            {
                GunModuleId.RailModule,
                new GunModuleDefinition
                {
                    id = GunModuleId.RailModule, displayName = "Rail Rifle Module (cheat-only)", cashCost = 360,
                    damage = 54f, pellets = 1, spreadRadians = 0f, fireRateSeconds = 0.72f, automatic = false,
                    range = 68f, projectileSpeed = 60f, magSize = 6, reloadSeconds = 1.9f,
                    boltColor = new Color(0.68f, 0.36f, 0.98f)
                }
            }
        };

        public static readonly SkillNodeDefinition[] SkillTree = new[]
        {
            new SkillNodeDefinition { id = SkillId.HurricaneKick, branch = SkillBranch.Brawler, displayName = "Hurricane Sweep [U]", cost = 1, hasPrerequisite = false, description = "360-degree spinning kick sweep with knockback." },
            new SkillNodeDefinition { id = SkillId.SeismicSlam, branch = SkillBranch.Brawler, displayName = "Seismic Nova Slam [X]", cost = 1, hasPrerequisite = true, prerequisite = SkillId.HurricaneKick, description = "Heavy shockwave slam in Story & Arena." },
            new SkillNodeDefinition { id = SkillId.CriticalFocus, branch = SkillBranch.Brawler, displayName = "Master Crit Focus", cost = 1, hasPrerequisite = true, prerequisite = SkillId.HurricaneKick, description = "25% Crit chance (1.6x damage) and +6 Attack." },
            new SkillNodeDefinition { id = SkillId.FiveSleevesOverdrive, branch = SkillBranch.Brawler, displayName = "5-Sleeves Overdrive [Z]", cost = 2, hasPrerequisite = true, prerequisite = SkillId.SeismicSlam, description = "Fires all five Sleeve domain orbs simultaneously." },

            new SkillNodeDefinition { id = SkillId.KatanaMastery, branch = SkillBranch.Arsenal, displayName = "Katana & Staff Mastery", cost = 1, hasPrerequisite = false, description = "Unlocks the Rebind Katana & Ironwood Bo Staff (+15% melee dmg)." },
            new SkillNodeDefinition { id = SkillId.BluntMaulBreaker, branch = SkillBranch.Arsenal, displayName = "Maul Armor Breaker", cost = 1, hasPrerequisite = true, prerequisite = SkillId.KatanaMastery, description = "Unlocks the Ash-Breaker Blunt Maul with heavy stagger." },
            new SkillNodeDefinition { id = SkillId.GunsmithCapacitor, branch = SkillBranch.Arsenal, displayName = "Ballistic Gunsmith", cost = 2, hasPrerequisite = true, prerequisite = SkillId.BluntMaulBreaker, description = "-30% Reload time and +25% Gun Module damage." },
            new SkillNodeDefinition { id = SkillId.AmberOvercharge, branch = SkillBranch.Arsenal, displayName = "Sleeve Capacitor Mastery", cost = 1, hasPrerequisite = true, prerequisite = SkillId.KatanaMastery, description = "+40% passive Sleeve Energy regen for elemental casts." },

            new SkillNodeDefinition { id = SkillId.PhantomDash, branch = SkillBranch.Tactician, displayName = "Phantom Dodge Dash [R]", cost = 1, hasPrerequisite = false, description = "Tactical directional dash with brief i-frames." },
            new SkillNodeDefinition { id = SkillId.DoubleJump, branch = SkillBranch.Tactician, displayName = "Aero Double Jump [Space]", cost = 1, hasPrerequisite = true, prerequisite = SkillId.PhantomDash, description = "Jump a second time in mid-air." },
            new SkillNodeDefinition { id = SkillId.HardlightCover, branch = SkillBranch.Tactician, displayName = "Deploy Hardlight Cover [Y]", cost = 1, hasPrerequisite = true, prerequisite = SkillId.PhantomDash, description = "Constructs a 16s Rebind shield barrier with +2.5 HP/s aura." },
            new SkillNodeDefinition { id = SkillId.ScavengerInstinct, branch = SkillBranch.Tactician, displayName = "Sector Scavenger", cost = 1, hasPrerequisite = true, prerequisite = SkillId.HardlightCover, description = "+$20 Cash per kill, +25% XP, and +4 Defense." }
        };

        public static readonly TrainingDrillDefinition[] TrainingDrills = new[]
        {
            new TrainingDrillDefinition { id = "sparring", displayName = "4-Hit Unarmed & Kata Sparring", energyCost = 20f, cooldownSeconds = 18f, xpReward = 45, attackBonus = 2 },
            new TrainingDrillDefinition { id = "target-range", displayName = "Module Ballistics Calibration", energyCost = 20f, cooldownSeconds = 18f, xpReward = 40, maxEnergyBonus = 5f },
            new TrainingDrillDefinition { id = "endurance-run", displayName = "Wilderness Parkour & Bio-Drill", energyCost = 15f, cooldownSeconds = 18f, xpReward = 50, maxHpBonus = 5f, cleanseAmount = 40f }
        };

        public static readonly ModuleDefinition[] Modules = new[]
        {
            new ModuleDefinition { id = HardwareModuleId.KineticRecoil, displayName = "Kinetic Recoil Stabiliser", cost = 3, statLabel = "+15% Melee & Gun Damage", summary = "Boosts punch combos, melee weapons, and firearm module velocity." },
            new ModuleDefinition { id = HardwareModuleId.DynamoBattery, displayName = "Dynamo Battery Module", cost = 3, statLabel = "+60% Battery Charge & +25 Eng", summary = "Auto-trickles charge into your Rechargeable Battery Pack [I]." },
            new ModuleDefinition { id = HardwareModuleId.AeroThruster, displayName = "Aero Micro-Thrusters", cost = 3, statLabel = "+18% Agility & -40% Stamina Cost", summary = "Reduces Stamina drain while sprinting/gliding and boosts agility." },
            new ModuleDefinition { id = HardwareModuleId.CryoFilter, displayName = "Cryo-Bio Scrub Module", cost = 3, statLabel = "+5 Defense & -45% Contagion", summary = "Hardens Sleeve plating against storms and Ash-Rot spores." },
            new ModuleDefinition { id = HardwareModuleId.TacticalScanner, displayName = "Pulse Scanner", cost = 2, statLabel = "+20% XP & Full Recon Ping", summary = "Reveals Loot Chests, wildlife, vehicles, and NPCs on Sector Radar." }
        };
    }
}

using System;
using System.Collections.Generic;
using UnityEngine;

namespace The5Sleeves
{
    /// <summary>
    /// Drop-in Unity 6 manager for XP/Level-ups, 3-branch Skill Tree, Weapon Arsenal [Tab],
    /// Sanctuary Training Drills, Combat Abilities ([R] Dash, [U] Sweep, [X] Slam, [Z] Overdrive),
    /// Fortnite-style Deployable Hardlight Cover [Y], GTA Threat Stars, Consumables, and PlayerPrefs Save/Load.
    /// </summary>
    public class SleeveProgressionManager : MonoBehaviour
    {
        private const string SaveKey = "FiveSleeves_UnitySave_v1";

        [Header("Operative References")]
        public OperativeStats stats = new OperativeStats();
        public SyrupPlayer.ParkourGliderAbilities parkour;
        public Transform weaponMuzzle;
        public GameObject projectilePrefab;
        public GameObject hardlightCoverPrefab;
        public LayerMask enemyLayers = ~0;

        [Header("Events for UI Binding")]
        public Action<OperativeStats> OnStatsChanged;
        public Action<string> OnCommsAlert;

        private float blasterCooldown;
        private float dashCooldown;
        private float kickCooldown;
        private float slamCooldown;
        private float overdriveCooldown;
        private float coverCooldown;
        private float drillCooldown;
        private float dashIframes;
        private float heatScore;

        private void Awake()
        {
            if (parkour == null) parkour = GetComponent<SyrupPlayer.ParkourGliderAbilities>();
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            blasterCooldown = Mathf.Max(0f, blasterCooldown - dt);
            dashCooldown = Mathf.Max(0f, dashCooldown - dt);
            kickCooldown = Mathf.Max(0f, kickCooldown - dt);
            slamCooldown = Mathf.Max(0f, slamCooldown - dt);
            overdriveCooldown = Mathf.Max(0f, overdriveCooldown - dt);
            coverCooldown = Mathf.Max(0f, coverCooldown - dt);
            drillCooldown = Mathf.Max(0f, drillCooldown - dt);
            dashIframes = Mathf.Max(0f, dashIframes - dt);

            float energyRegen = stats.unlockedSkills.Contains(SkillId.AmberOvercharge) ? 14.5f : 10.2f;
            if (stats.disease == DiseaseKind.StaticBlight) energyRegen *= 0.5f;
            stats.energy = Mathf.Min(stats.maxEnergy, stats.energy + energyRegen * dt);

            stats.staminaBoostTimer = Mathf.Max(0f, stats.staminaBoostTimer - dt);
            bool sprinting = Input.GetKey(KeyCode.LeftShift) && (Mathf.Abs(Input.GetAxisRaw("Horizontal")) > 0.1f || Mathf.Abs(Input.GetAxisRaw("Vertical")) > 0.1f);
            float staminaCost = stats.equippedModules.Contains(ModuleId.AeroThruster) ? 10f : 16f;
            if (stats.staminaBoostTimer > 0f)
            {
                stats.stamina = stats.maxStamina;
            }
            else if (sprinting && !stats.inVehicle)
            {
                stats.stamina = Mathf.Max(0f, stats.stamina - staminaCost * dt);
            }
            else
            {
                stats.stamina = Mathf.Min(stats.maxStamina, stats.stamina + 19f * dt);
            }

            float batteryRate = stats.zoneId == WorldZoneId.Sanctuary ? 4.8f : 1.7f;
            if (stats.hasBatteryOverhaul) batteryRate *= 1.8f;
            if (stats.equippedModules.Contains(ModuleId.DynamoBattery)) batteryRate *= 1.6f;
            stats.batteryCharge = Mathf.Min(100f, stats.batteryCharge + batteryRate * dt);

            HandleCombatInput();
        }

        private void HandleCombatInput()
        {
            if (Input.GetKeyDown(KeyCode.Tab)) CycleWeapon();
            if (Input.GetKeyDown(KeyCode.L) || Input.GetKeyDown(KeyCode.F)) FireActiveWeapon();
            if (Input.GetKeyDown(KeyCode.R)) PerformPhantomDash();
            if (Input.GetKeyDown(KeyCode.U)) PerformHurricaneSweep();
            if (Input.GetKeyDown(KeyCode.X)) PerformSeismicSlam();
            if (Input.GetKeyDown(KeyCode.Z)) PerformFiveSleevesOverdrive();
            if (Input.GetKeyDown(KeyCode.Y)) DeployHardlightCover();
            if (Input.GetKeyDown(KeyCode.H)) UseConsumable("med");
            if (Input.GetKeyDown(KeyCode.Alpha6)) UseConsumable("trauma");
            if (Input.GetKeyDown(KeyCode.O)) UseConsumable("stamina");
            if (Input.GetKeyDown(KeyCode.I)) UseConsumable("battery");
            if (Input.GetKeyDown(KeyCode.G)) UseConsumable("cell");
            if (Input.GetKeyDown(KeyCode.N)) UseConsumable("antidote");

            if (Input.GetKeyDown(KeyCode.Alpha1)) SetDomain(ElementDomain.Wind);
            if (Input.GetKeyDown(KeyCode.Alpha2)) SetDomain(ElementDomain.Water);
            if (Input.GetKeyDown(KeyCode.Alpha3)) SetDomain(ElementDomain.Earth);
            if (Input.GetKeyDown(KeyCode.Alpha4)) SetDomain(ElementDomain.Fire);
            if (Input.GetKeyDown(KeyCode.Alpha5)) SetDomain(ElementDomain.Cipher);
        }

        public void SetDomain(ElementDomain domain)
        {
            stats.activeDomain = domain;
            OnStatsChanged?.Invoke(stats);
        }

        public bool UnlockSkill(SkillId skillId)
        {
            if (stats.unlockedSkills.Contains(skillId)) return false;

            SkillNodeDefinition node = default;
            bool found = false;
            foreach (var s in FiveSleevesCatalog.SkillTree)
            {
                if (s.id == skillId) { node = s; found = true; break; }
            }
            if (!found) return false;
            if (node.hasPrerequisite && !stats.unlockedSkills.Contains(node.prerequisite)) return false;
            if (stats.skillPoints < node.cost) return false;

            stats.skillPoints -= node.cost;
            stats.unlockedSkills.Add(skillId);

            if (skillId == SkillId.CriticalFocus) stats.attack += 6f;
            if (skillId == SkillId.ScavengerInstinct) stats.defense += 4f;
            if (skillId == SkillId.DoubleJump && parkour != null) parkour.allowDoubleJump = true;

            if (skillId == SkillId.ScatterShotgun) UnlockAndEquipWeapon(WeaponId.ScatterShotgun);
            if (skillId == SkillId.ThermalCarbine) UnlockAndEquipWeapon(WeaponId.ThermalCarbine);
            if (skillId == SkillId.RailCannon) UnlockAndEquipWeapon(WeaponId.CipherRail);

            OnCommsAlert?.Invoke($"Skill Unlocked: {node.displayName}");
            OnStatsChanged?.Invoke(stats);
            return true;
        }

        private void UnlockAndEquipWeapon(WeaponId weaponId)
        {
            if (!stats.unlockedWeapons.Contains(weaponId)) stats.unlockedWeapons.Add(weaponId);
            stats.activeWeapon = weaponId;
        }

        public bool UnlockOrToggleModule(ModuleId moduleId)
        {
            ModuleDefinition def = default;
            bool found = false;
            foreach (var m in FiveSleevesCatalog.Modules)
            {
                if (m.id == moduleId) { def = m; found = true; break; }
            }
            if (!found) return false;

            if (!stats.unlockedModules.Contains(moduleId))
            {
                if (stats.skillPoints < def.cost) return false;
                stats.skillPoints -= def.cost;
                stats.unlockedModules.Add(moduleId);
                if (stats.equippedModules.Count < 3) ApplyModuleEquipState(moduleId, true);
                OnCommsAlert?.Invoke($"Module Unlocked: {def.displayName}");
                OnStatsChanged?.Invoke(stats);
                return true;
            }

            if (stats.equippedModules.Contains(moduleId))
            {
                ApplyModuleEquipState(moduleId, false);
                OnStatsChanged?.Invoke(stats);
                return true;
            }

            if (stats.equippedModules.Count >= 3)
            {
                OnCommsAlert?.Invoke("Maximum 3 Sleeve Modules equipped.");
                return false;
            }

            ApplyModuleEquipState(moduleId, true);
            OnStatsChanged?.Invoke(stats);
            return true;
        }

        private void ApplyModuleEquipState(ModuleId moduleId, bool equip)
        {
            float sign = equip ? 1f : -1f;
            if (equip)
            {
                if (!stats.equippedModules.Contains(moduleId)) stats.equippedModules.Add(moduleId);
            }
            else
            {
                stats.equippedModules.Remove(moduleId);
            }

            if (moduleId == ModuleId.KineticRecoil) stats.attack += 5f * sign;
            if (moduleId == ModuleId.DynamoBattery)
            {
                stats.maxEnergy += 25f * sign;
                stats.energy = Mathf.Min(stats.maxEnergy, stats.energy);
            }
            if (moduleId == ModuleId.AeroThruster) stats.speedBonus += 1.4f * sign;
            if (moduleId == ModuleId.CryoFilter) stats.defense += 5f * sign;
        }

        public void CycleWeapon()
        {
            if (stats.unlockedWeapons.Count == 0) return;
            int idx = stats.unlockedWeapons.IndexOf(stats.activeWeapon);
            stats.activeWeapon = stats.unlockedWeapons[(idx + 1) % stats.unlockedWeapons.Count];
            OnCommsAlert?.Invoke($"Weapon Equipped: {FiveSleevesCatalog.Weapons[stats.activeWeapon].displayName}");
            OnStatsChanged?.Invoke(stats);
        }

        public void FireActiveWeapon()
        {
            WeaponDefinition w = FiveSleevesCatalog.Weapons[stats.activeWeapon];
            float discount = stats.unlockedSkills.Contains(SkillId.AmberOvercharge) ? 0.7f : 1f;
            float cost = w.energyCost * discount;
            if (blasterCooldown > 0f || stats.energy < cost) return;

            blasterCooldown = w.cooldown;
            stats.energy = Mathf.Max(0f, stats.energy - cost);

            Vector3 origin = weaponMuzzle != null ? weaponMuzzle.position : transform.position + Vector3.up * 1.25f + transform.forward * 0.8f;
            for (int i = 0; i < w.pellets; i++)
            {
                float offsetRatio = w.pellets == 1 ? 0f : (float)i / (w.pellets - 1) - 0.5f;
                Quaternion rot = Quaternion.AngleAxis(offsetRatio * w.spreadRadians * Mathf.Rad2Deg, Vector3.up) * transform.rotation;
                Vector3 dir = rot * Vector3.forward;

                if (projectilePrefab != null)
                {
                    GameObject proj = Instantiate(projectilePrefab, origin, rot);
                    if (proj.TryGetComponent<Rigidbody>(out var projRb))
                    {
                        projRb.linearVelocity = dir * w.projectileSpeed;
                    }
                    Destroy(proj, 1.5f);
                }
                else if (Physics.Raycast(origin, dir, out RaycastHit hit, 35f, enemyLayers))
                {
                    float dmg = RollDamage(stats.attack * w.damageMultiplier);
                    hit.collider.SendMessage("ApplyRebindDamage", dmg, SendMessageOptions.DontRequireReceiver);
                }
            }
            OnStatsChanged?.Invoke(stats);
        }

        public void PerformPhantomDash()
        {
            if (!stats.unlockedSkills.Contains(SkillId.PhantomDash) || dashCooldown > 0f) return;
            dashCooldown = 2.2f;
            dashIframes = 0.42f;
            if (TryGetComponent<Rigidbody>(out var rb))
            {
                rb.AddForce(transform.forward * 19f, ForceMode.VelocityChange);
            }
            OnCommsAlert?.Invoke("Phantom Dodge Dash!");
        }

        public void PerformHurricaneSweep()
        {
            if (!stats.unlockedSkills.Contains(SkillId.HurricaneKick) || kickCooldown > 0f || stats.energy < 15f) return;
            kickCooldown = 3.0f;
            stats.energy -= 15f;
            DamageNearbyEnemies(3.6f, RollDamage(stats.attack * 1.5f), 6.5f);
            OnCommsAlert?.Invoke("Hurricane Sweep!");
            OnStatsChanged?.Invoke(stats);
        }

        public void PerformSeismicSlam()
        {
            if (!stats.unlockedSkills.Contains(SkillId.SeismicSlam) || slamCooldown > 0f || stats.energy < 22f) return;
            slamCooldown = 4.5f;
            stats.energy -= 22f;
            DamageNearbyEnemies(4.6f, RollDamage(stats.attack * 2.05f), 4.0f);
            OnCommsAlert?.Invoke("Seismic Nova Slam!");
            OnStatsChanged?.Invoke(stats);
        }

        public void PerformFiveSleevesOverdrive()
        {
            if (!stats.unlockedSkills.Contains(SkillId.FiveSleevesOverdrive) || overdriveCooldown > 0f || stats.energy < 45f) return;
            overdriveCooldown = 9.0f;
            stats.energy -= 45f;
            DamageNearbyEnemies(6.0f, RollDamage(stats.attack * 2.8f), 8.0f);
            OnCommsAlert?.Invoke("5-Sleeves Overdrive Unleashed!");
            OnStatsChanged?.Invoke(stats);
        }

        public void DeployHardlightCover()
        {
            if (!stats.unlockedSkills.Contains(SkillId.HardlightCover) || coverCooldown > 0f || stats.energy < 20f) return;
            coverCooldown = 10.0f;
            stats.energy -= 20f;

            Vector3 spawnPos = transform.position + transform.forward * 2.2f;
            if (hardlightCoverPrefab != null)
            {
                GameObject cover = Instantiate(hardlightCoverPrefab, spawnPos, transform.rotation);
                Destroy(cover, 16f);
            }
            else
            {
                GameObject barrier = GameObject.CreatePrimitive(PrimitiveType.Cube);
                barrier.transform.SetPositionAndRotation(spawnPos + Vector3.up * 0.9f, transform.rotation);
                barrier.transform.localScale = new Vector3(3.2f, 1.8f, 0.35f);
                Destroy(barrier, 16f);
            }
            OnCommsAlert?.Invoke("Hardlight Shield Cover Deployed (16s).");
            OnStatsChanged?.Invoke(stats);
        }

        public bool RunTrainingDrill(string drillId)
        {
            if (drillCooldown > 0f) return false;
            foreach (var drill in FiveSleevesCatalog.TrainingDrills)
            {
                if (drill.id != drillId) continue;
                if (stats.energy < drill.energyCost) return false;

                stats.energy -= drill.energyCost;
                drillCooldown = drill.cooldownSeconds;
                stats.attack += drill.attackBonus;
                stats.maxHp += drill.maxHpBonus;
                stats.hp = Mathf.Min(stats.maxHp, stats.hp + drill.maxHpBonus * 2f);
                stats.maxEnergy += drill.maxEnergyBonus;
                stats.contamination = Mathf.Max(0f, stats.contamination - drill.cleanseAmount);
                AwardXp(drill.xpReward);
                OnCommsAlert?.Invoke($"Training Complete: {drill.displayName}");
                OnStatsChanged?.Invoke(stats);
                return true;
            }
            return false;
        }

        public void UseConsumable(string kind)
        {
            if (kind == "med" && stats.medPacks > 0)
            {
                stats.medPacks--;
                stats.hp = Mathf.Min(stats.maxHp, stats.hp + 55f);
                stats.contamination = Mathf.Max(0f, stats.contamination - 35f);
            }
            else if (kind == "trauma" && stats.traumaKits > 0)
            {
                stats.traumaKits--;
                stats.hp = stats.maxHp;
                stats.stamina = stats.maxStamina;
                stats.disease = DiseaseKind.None;
                stats.contamination = 0f;
                OnCommsAlert?.Invoke("Full Trauma Med-Kit deployed.");
            }
            else if (kind == "stamina" && stats.staminaBoosts > 0)
            {
                stats.staminaBoosts--;
                stats.stamina = stats.maxStamina;
                stats.staminaBoostTimer = 18f;
                OnCommsAlert?.Invoke("Adrenaline Stamina Surge active (18s).");
            }
            else if (kind == "battery" && stats.batteryCharge >= 15f && stats.energy < stats.maxEnergy)
            {
                float transfer = Mathf.Min(stats.batteryCharge, stats.maxEnergy - stats.energy);
                stats.batteryCharge = Mathf.Max(0f, stats.batteryCharge - transfer);
                stats.energy = Mathf.Min(stats.maxEnergy, stats.energy + transfer);
                OnCommsAlert?.Invoke($"Transferred {Mathf.RoundToInt(transfer)} Energy from Battery Pack.");
            }
            else if (kind == "cell" && stats.energyCells > 0)
            {
                stats.energyCells--;
                stats.energy = Mathf.Min(stats.maxEnergy, stats.energy + 65f);
            }
            else if (kind == "antidote" && stats.antidotes > 0)
            {
                stats.antidotes--;
                stats.disease = DiseaseKind.None;
                stats.contamination = 0f;
                stats.immunityTimer = 60f;
            }
            OnStatsChanged?.Invoke(stats);
        }

        public void RegisterElimination(int xpAmount, bool isBoss)
        {
            heatScore = Mathf.Min(15f, heatScore + (isBoss ? 4f : 1f));
            stats.wantedLevel = Mathf.Min(5, Mathf.FloorToInt(heatScore / 2f));
            if (stats.unlockedSkills.Contains(SkillId.ScavengerInstinct)) stats.shards += 1;
            if (isBoss) stats.skillPoints += 2;
            AwardXp(xpAmount);
        }

        public void CoolHeatInSanctuary(float dt)
        {
            if (heatScore <= 0f) return;
            heatScore = Mathf.Max(0f, heatScore - dt * 1.4f);
            stats.wantedLevel = Mathf.FloorToInt(heatScore / 2f);
        }

        public bool IsInvulnerable() => dashIframes > 0f;

        private float RollDamage(float baseDamage)
        {
            if (stats.unlockedSkills.Contains(SkillId.CriticalFocus) && UnityEngine.Random.value < 0.25f)
            {
                return Mathf.Round(baseDamage * 1.6f);
            }
            return Mathf.Round(baseDamage);
        }

        private void DamageNearbyEnemies(float radius, float damage, float knockback)
        {
            Collider[] hits = Physics.OverlapSphere(transform.position, radius, enemyLayers);
            foreach (var col in hits)
            {
                col.SendMessage("ApplyRebindDamage", damage, SendMessageOptions.DontRequireReceiver);
                if (col.TryGetComponent<Rigidbody>(out var enemyRb))
                {
                    Vector3 push = (col.transform.position - transform.position).normalized;
                    enemyRb.AddForce(push * knockback, ForceMode.VelocityChange);
                }
            }
        }

        private void AwardXp(int amount)
        {
            float mult = stats.unlockedSkills.Contains(SkillId.ScavengerInstinct) ? 1.25f : 1f;
            stats.xp += Mathf.RoundToInt(amount * mult);
            while (stats.xp >= stats.nextLevelXp)
            {
                stats.xp -= stats.nextLevelXp;
                stats.level++;
                stats.skillPoints++;
                stats.nextLevelXp = Mathf.RoundToInt(stats.nextLevelXp * 1.35f);
                stats.maxHp += 15f;
                stats.hp = stats.maxHp;
                stats.maxEnergy += 10f;
                stats.energy = stats.maxEnergy;
                stats.attack += 3f;
                stats.defense += 1f;
                OnCommsAlert?.Invoke($"Level Up! Reached Level {stats.level} (+1 Skill Point).");
            }
            OnStatsChanged?.Invoke(stats);
        }

        public void SaveCheckpoint()
        {
            var data = new OperativeSaveData { stats = stats, position = transform.position };
            PlayerPrefs.SetString(SaveKey, JsonUtility.ToJson(data));
            PlayerPrefs.Save();
            OnCommsAlert?.Invoke("Story checkpoint saved.");
        }

        public bool LoadCheckpoint()
        {
            if (!PlayerPrefs.HasKey(SaveKey)) return false;
            var data = JsonUtility.FromJson<OperativeSaveData>(PlayerPrefs.GetString(SaveKey));
            if (data == null || data.stats == null) return false;
            stats = data.stats;
            transform.position = data.position;
            if (parkour != null) parkour.allowDoubleJump = stats.unlockedSkills.Contains(SkillId.DoubleJump);
            OnStatsChanged?.Invoke(stats);
            return true;
        }
    }
}

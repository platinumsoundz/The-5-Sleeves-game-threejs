using System;
using UnityEngine;

namespace The5Sleeves
{
    /// <summary>
    /// Drop-in Unity 6 manager for XP/Level-ups, 3-branch Skill Tree,
    /// Unarmed 4-hit Punch &amp; Kick Combos + Katana/Bo Staff/Blunt Maul hotbar [1-5],
    /// Cheat-only gun modules (Sidearm/SMG/Rifle/Shotgun/Rail — gated behind
    /// the cheat unlock, never default-unlocked/standard issue/arena kit),
    /// Sanctuary Training Drills, Combat Abilities ([R]/[U]/[X]/[Z]/[Y]), Cash ($) economy, and PlayerPrefs Save/Load.
    /// </summary>
    public class SleeveProgressionManager : MonoBehaviour
    {
        private const string SaveKey = "FiveSleeves_UnitySave_v2";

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

        private float attackCooldown;
        private float comboResetTimer;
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
            attackCooldown = Mathf.Max(0f, attackCooldown - dt);
            comboResetTimer = Mathf.Max(0f, comboResetTimer - dt);
            if (comboResetTimer <= 0f && stats.comboStep != 0) stats.comboStep = 0;

            dashCooldown = Mathf.Max(0f, dashCooldown - dt);
            kickCooldown = Mathf.Max(0f, kickCooldown - dt);
            slamCooldown = Mathf.Max(0f, slamCooldown - dt);
            overdriveCooldown = Mathf.Max(0f, overdriveCooldown - dt);
            coverCooldown = Mathf.Max(0f, coverCooldown - dt);
            drillCooldown = Mathf.Max(0f, drillCooldown - dt);
            dashIframes = Mathf.Max(0f, dashIframes - dt);

            if (stats.gunReloadTimer > 0f)
            {
                stats.gunReloadTimer = Mathf.Max(0f, stats.gunReloadTimer - dt);
                if (stats.gunReloadTimer <= 0f)
                {
                    var gun = FiveSleevesCatalog.GunModules[stats.activeGunModule];
                    stats.gunMaxAmmo = gun.magSize;
                    stats.gunAmmo = gun.magSize;
                    OnCommsAlert?.Invoke($"{gun.displayName} Reloaded.");
                    OnStatsChanged?.Invoke(stats);
                }
            }

            float energyRegen = stats.unlockedSkills.Contains(SkillId.AmberOvercharge) ? 14.5f : 10.2f;
            if (stats.disease == DiseaseKind.StaticBlight) energyRegen *= 0.5f;
            stats.energy = Mathf.Min(stats.maxEnergy, stats.energy + energyRegen * dt);

            stats.staminaBoostTimer = Mathf.Max(0f, stats.staminaBoostTimer - dt);
            bool sprinting = Input.GetKey(KeyCode.LeftShift) && (Mathf.Abs(Input.GetAxisRaw("Horizontal")) > 0.1f || Mathf.Abs(Input.GetAxisRaw("Vertical")) > 0.1f);
            float staminaCost = stats.equippedModules.Contains(HardwareModuleId.AeroThruster) ? 10f : 16f;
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
            if (stats.equippedModules.Contains(HardwareModuleId.DynamoBattery)) batteryRate *= 1.6f;
            stats.batteryCharge = Mathf.Min(100f, stats.batteryCharge + batteryRate * dt);

            HandleCombatInput();
        }

        private void HandleCombatInput()
        {
            // Hotbar weapon slots [1..5]
            if (Input.GetKeyDown(KeyCode.Alpha1)) SelectWeapon(WeaponId.Unarmed);
            if (Input.GetKeyDown(KeyCode.Alpha2)) SelectWeapon(WeaponId.Katana);
            if (Input.GetKeyDown(KeyCode.Alpha3)) SelectWeapon(WeaponId.BoStaff);
            if (Input.GetKeyDown(KeyCode.Alpha4)) SelectWeapon(WeaponId.BluntMaul);
            if (Input.GetKeyDown(KeyCode.Alpha5)) SelectWeapon(WeaponId.GunMode);
            if (Input.GetKeyDown(KeyCode.Tab)) CycleGunModule();
            if (Input.GetKeyDown(KeyCode.Q)) ReloadGun();

            // Normal melee / unarmed combo [J] or [F]
            if (Input.GetKeyDown(KeyCode.J)) PerformMeleeCombo();

            // Cheat-only gunfire [L] (only reachable after the cheat unlock)
            var activeGun = FiveSleevesCatalog.GunModules[stats.activeGunModule];
            bool triggerGun = activeGun.automatic
                ? (Input.GetKey(KeyCode.L) || (stats.activeWeapon == WeaponId.GunMode && Input.GetMouseButton(0)))
                : (Input.GetKeyDown(KeyCode.L) || (stats.activeWeapon == WeaponId.GunMode && Input.GetMouseButtonDown(0)));
            if (triggerGun) FireActiveGunModule();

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
        }

        public void SetDomain(ElementDomain domain)
        {
            stats.activeDomain = domain;
            OnStatsChanged?.Invoke(stats);
        }

        public void SelectWeapon(WeaponId weaponId)
        {
            if (!stats.unlockedWeapons.Contains(weaponId))
            {
                OnCommsAlert?.Invoke($"{FiveSleevesCatalog.Weapons[weaponId].displayName} locked — buy in Cash Shop or unlock in Skill Tree.");
                return;
            }
            stats.activeWeapon = weaponId;
            stats.comboStep = 0;
            OnStatsChanged?.Invoke(stats);
        }

        public void CycleGunModule()
        {
            if (stats.unlockedGunModules.Count == 0) return;
            int idx = stats.unlockedGunModules.IndexOf(stats.activeGunModule);
            SelectGunModule(stats.unlockedGunModules[(idx + 1) % stats.unlockedGunModules.Count]);
        }

        public void SelectGunModule(GunModuleId gunId)
        {
            if (!stats.unlockedGunModules.Contains(gunId)) return;
            stats.activeGunModule = gunId;
            var def = FiveSleevesCatalog.GunModules[gunId];
            stats.gunMaxAmmo = def.magSize;
            stats.gunAmmo = Mathf.Min(stats.gunAmmo <= 0 ? def.magSize : stats.gunAmmo, def.magSize);
            stats.gunReloadTimer = 0f;
            OnCommsAlert?.Invoke($"Active Firearm Module: {def.displayName}");
            OnStatsChanged?.Invoke(stats);
        }

        // Cheat-only: cash alone never unlocks a gun. The cheat system sets
        // gunCheatUnlocked (latching cheat-assisted) before this can succeed.
        public bool gunCheatUnlocked = false;

        public bool UnlockOrSelectGunModule(GunModuleId gunId)
        {
            if (!gunCheatUnlocked)
            {
                OnCommsAlert?.Invoke("Guns are cheat-only past kit — locked.");
                return false;
            }
            if (stats.unlockedGunModules.Contains(gunId))
            {
                SelectGunModule(gunId);
                return true;
            }
            var def = FiveSleevesCatalog.GunModules[gunId];
            if (stats.cash < def.cashCost)
            {
                OnCommsAlert?.Invoke($"Need ${def.cashCost} Cash to install {def.displayName}.");
                return false;
            }
            stats.cash -= def.cashCost;
            stats.unlockedGunModules.Add(gunId);
            stats.activeGunModule = gunId;
            stats.activeWeapon = WeaponId.GunMode;
            stats.gunMaxAmmo = def.magSize;
            stats.gunAmmo = def.magSize;
            OnCommsAlert?.Invoke($"Installed {def.displayName}!");
            OnStatsChanged?.Invoke(stats);
            return true;
        }

        public void ReloadGun()
        {
            if (stats.gunReloadTimer > 0f) return;
            var gun = FiveSleevesCatalog.GunModules[stats.activeGunModule];
            if (stats.gunAmmo >= gun.magSize) return;
            float speedMult = stats.unlockedSkills.Contains(SkillId.GunsmithCapacitor) ? 0.7f : 1f;
            stats.gunReloadTimer = gun.reloadSeconds * speedMult;
            OnCommsAlert?.Invoke($"Reloading {gun.displayName}...");
            OnStatsChanged?.Invoke(stats);
        }

        public void PerformMeleeCombo()
        {
            if (attackCooldown > 0f) return;

            WeaponId weapon = stats.activeWeapon == WeaponId.GunMode ? WeaponId.Unarmed : stats.activeWeapon;
            WeaponDefinition def = FiveSleevesCatalog.Weapons[weapon];

            stats.comboStep = (stats.comboStep % (weapon == WeaponId.Unarmed ? 4 : 3)) + 1;
            comboResetTimer = 1.05f;
            attackCooldown = def.cooldown;

            float comboMult = weapon == WeaponId.Unarmed
                ? stats.comboStep switch { 1 => 0.9f, 2 => 1.05f, 3 => 1.25f, _ => 1.55f }
                : stats.comboStep switch { 1 => 1.0f, 2 => 1.15f, _ => 1.4f };

            float skillBonus = (weapon == WeaponId.Katana || weapon == WeaponId.BoStaff) && stats.unlockedSkills.Contains(SkillId.KatanaMastery) ? 1.15f : 1f;
            if (weapon == WeaponId.BluntMaul && stats.unlockedSkills.Contains(SkillId.BluntMaulBreaker)) skillBonus = 1.2f;

            float dmg = RollDamage((def.baseDamage + stats.attack * 0.45f) * comboMult * skillBonus);
            DamageConeEnemies(def.reach, dmg, def.knockback * (stats.comboStep >= 3 ? 1.35f : 1f));

            if (weapon == WeaponId.Unarmed)
            {
                string moveName = stats.comboStep switch
                {
                    1 => "Left Jab",
                    2 => "Right Cross",
                    3 => "High Snap Kick",
                    _ => "Spinning Heel Finisher"
                };
                OnCommsAlert?.Invoke($"Combo {stats.comboStep}/4: {moveName}");
            }
            OnStatsChanged?.Invoke(stats);
        }

        public void FireActiveGunModule()
        {
            if (attackCooldown > 0f || stats.gunReloadTimer > 0f) return;
            if (stats.gunAmmo <= 0)
            {
                ReloadGun();
                return;
            }

            GunModuleDefinition gun = FiveSleevesCatalog.GunModules[stats.activeGunModule];
            attackCooldown = gun.fireRateSeconds;
            stats.gunAmmo = Mathf.Max(0, stats.gunAmmo - 1);

            float damageBonus = stats.unlockedSkills.Contains(SkillId.GunsmithCapacitor) ? 1.25f : 1f;
            if (stats.equippedModules.Contains(HardwareModuleId.KineticRecoil)) damageBonus += 0.15f;

            Vector3 origin = weaponMuzzle != null ? weaponMuzzle.position : transform.position + Vector3.up * 1.25f + transform.forward * 0.7f;
            for (int i = 0; i < gun.pellets; i++)
            {
                float spreadYaw = UnityEngine.Random.Range(-gun.spreadRadians, gun.spreadRadians) * Mathf.Rad2Deg;
                Quaternion rot = Quaternion.AngleAxis(spreadYaw, Vector3.up) * transform.rotation;
                Vector3 dir = rot * Vector3.forward;

                if (projectilePrefab != null)
                {
                    GameObject proj = Instantiate(projectilePrefab, origin, rot);
                    if (proj.TryGetComponent<Rigidbody>(out var projRb)) projRb.linearVelocity = dir * gun.projectileSpeed;
                    Destroy(proj, 1.5f);
                }
                else if (Physics.Raycast(origin, dir, out RaycastHit hit, gun.range, enemyLayers))
                {
                    float dmg = RollDamage(gun.damage * damageBonus);
                    hit.collider.SendMessage("ApplyRebindDamage", dmg, SendMessageOptions.DontRequireReceiver);
                }
            }

            if (stats.gunAmmo == 0) ReloadGun();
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

            if (skillId == SkillId.KatanaMastery)
            {
                if (!stats.unlockedWeapons.Contains(WeaponId.Katana)) stats.unlockedWeapons.Add(WeaponId.Katana);
                if (!stats.unlockedWeapons.Contains(WeaponId.BoStaff)) stats.unlockedWeapons.Add(WeaponId.BoStaff);
                stats.activeWeapon = WeaponId.Katana;
            }
            if (skillId == SkillId.BluntMaulBreaker)
            {
                if (!stats.unlockedWeapons.Contains(WeaponId.BluntMaul)) stats.unlockedWeapons.Add(WeaponId.BluntMaul);
                stats.activeWeapon = WeaponId.BluntMaul;
            }

            OnCommsAlert?.Invoke($"Skill Unlocked: {node.displayName}");
            OnStatsChanged?.Invoke(stats);
            return true;
        }

        public bool UnlockOrToggleModule(HardwareModuleId moduleId)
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

        private void ApplyModuleEquipState(HardwareModuleId moduleId, bool equip)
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

            if (moduleId == HardwareModuleId.KineticRecoil) stats.attack += 5f * sign;
            if (moduleId == HardwareModuleId.DynamoBattery)
            {
                stats.maxEnergy += 25f * sign;
                stats.energy = Mathf.Min(stats.maxEnergy, stats.energy);
            }
            if (moduleId == HardwareModuleId.AeroThruster) stats.speedBonus += 1.4f * sign;
            if (moduleId == HardwareModuleId.CryoFilter) stats.defense += 5f * sign;
        }

        public void PerformPhantomDash()
        {
            if (!stats.unlockedSkills.Contains(SkillId.PhantomDash) || dashCooldown > 0f) return;
            dashCooldown = 2.2f;
            dashIframes = 0.42f;
            if (TryGetComponent<Rigidbody>(out var rb)) rb.AddForce(transform.forward * 19f, ForceMode.VelocityChange);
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

        public void RegisterElimination(int xpAmount, int cashReward, bool isBoss)
        {
            heatScore = Mathf.Min(15f, heatScore + (isBoss ? 4f : 1f));
            stats.wantedLevel = Mathf.Min(5, Mathf.FloorToInt(heatScore / 2f));
            stats.cash += cashReward + (stats.unlockedSkills.Contains(SkillId.ScavengerInstinct) ? 20 : 0);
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

        private void DamageConeEnemies(float radius, float damage, float knockback)
        {
            Collider[] hits = Physics.OverlapSphere(transform.position + transform.forward * (radius * 0.45f), radius * 0.75f, enemyLayers);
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

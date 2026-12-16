using System;
using System.Collections.Generic;
using UnityEngine;

namespace The5Sleeves
{
    [Serializable]
    public class WildlifeAgent
    {
        public string id;
        public WildlifeKind kind;
        public Transform transform;
        public Vector3 homePosition;
        public float wanderRadius = 16f;
        public float wanderAngle;
        public float decisionTimer;
        public float speed = 3.2f;
        public float panicTimer;
        public bool sheltered;
    }

    [Serializable]
    public class FriendlyNpcAgent
    {
        public string id;
        public string displayName;
        public NpcRole role;
        public Transform transform;
        public Vector3 homePosition;
        public float patrolRadius = 5f;
        public float phase;
        public float fireCooldown;
    }

    [Serializable]
    public class VehicleAgent
    {
        public string id;
        public string displayName;
        public VehicleKind kind;
        public Transform transform;
        public Vector3 homePosition;
        public bool autonomousPatrol;
        public bool occupied;
        public float speed;
        public float yaw;
        public float maxSpeed = 18f;
        public float patrolPhase;
    }

    [Serializable]
    public class LootChestAgent
    {
        public string id;
        public Transform transform;
        public Transform lidPivot;
        public bool opened;
    }

    /// <summary>
    /// Drop-in Unity 6 autonomous AI handler for wildlife, story/tip NPCs (Villager, Lorekeeper, Scout, Medic, Quartermaster, Sentry),
    /// Autonomous patrols around the five towers (Wind/Water/Earth/Fire/Spirit;
    /// Dark is a region, not a domain), cheat-only vehicles ([E] enter/exit
    /// only after the cheat unlock), and random Loot Chests.
    /// Mirrors /src/game/aiHandler.ts in the playable web build.
    /// </summary>
    public class WorldAIHandler : MonoBehaviour
    {
        [Header("Player & Progression")]
        public Transform playerTransform;
        public SleeveProgressionManager progression;
        public LayerMask enemyLayer = ~0;

        [Header("Scene Agents")]
        public List<WildlifeAgent> wildlife = new List<WildlifeAgent>();
        public List<FriendlyNpcAgent> friendlyNpcs = new List<FriendlyNpcAgent>();
        public List<VehicleAgent> vehicles = new List<VehicleAgent>();
        public List<LootChestAgent> lootChests = new List<LootChestAgent>();

        [Header("Vehicle & Loot Controls")]
        // Cheat-only: vehicles stay locked until the cheat unlock sets this.
        public bool vehicleCheatUnlocked = false;
        public float enterVehicleRange = 4.2f;
        public float openChestRange = 3.2f;
        public float ramDamageThreshold = 7.5f;

        private VehicleAgent activeVehicle;
        private float gunshotAlertTimer;
        private Vector3 lastGunshotPosition;

        private static readonly string[] UniverseLoreAndTips = new[]
        {
            "2036 Collapse Lore: Five Sleeves containment spires shattered the sky into Ashlands, Hydro-Basins, and Static Storms.",
            "Sleeve Tip: Cipher is Ajaye-only — nobody else wields her. Guns are cheat-only past kit, never standard issue.",
            "Combat Tip: Fight bare-handed [Slot 1] to chain a 4-hit Punch & Kick combo ending in a heavy Spinning Heel Finisher.",
            "Exploration Tip: Loot Chests across the five-tower wilderness drop Cash ($), Skill Points, and Trauma Kits.",
            "Lorekeeper Note: Ajaye's blue Sleeve (left forearm) is his until Cipher appears. Stabilise — never fix — the Wind, Water, Earth, Fire and Spirit towers."
        };

        public void NotifyGunshot(Vector3 origin)
        {
            lastGunshotPosition = origin;
            gunshotAlertTimer = 5f;
        }

        private void Update()
        {
            if (playerTransform == null || progression == null) return;
            float dt = Time.deltaTime;
            gunshotAlertTimer = Mathf.Max(0f, gunshotAlertTimer - dt);

            if (Input.GetKeyDown(KeyCode.E))
            {
                if (!TryOpenNearestChest())
                {
                    TryToggleNearestVehicle();
                }
            }

            UpdateWildlife(dt);
            UpdateFriendlyNpcs(dt);
            UpdateVehicles(dt);
        }

        private bool TryOpenNearestChest()
        {
            foreach (var chest in lootChests)
            {
                if (chest.opened || chest.transform == null) continue;
                if (Vector3.Distance(playerTransform.position, chest.transform.position) <= openChestRange)
                {
                    chest.opened = true;
                    if (chest.lidPivot != null) chest.lidPivot.localRotation = Quaternion.Euler(-66f, 0f, 0f);
                    int cashDrop = UnityEngine.Random.Range(70, 186);
                    progression.stats.cash += cashDrop;
                    progression.stats.chestsOpened++;
                    progression.stats.medPacks++;
                    progression.OnCommsAlert?.Invoke($"Loot Chest opened: +${cashDrop} Cash & +1 Med-Pack!");
                    progression.OnStatsChanged?.Invoke(progression.stats);
                    return true;
                }
            }
            return false;
        }

        private void TryToggleNearestVehicle()
        {
            if (!vehicleCheatUnlocked && activeVehicle == null) return; // cheat-only
            if (activeVehicle != null)
            {
                activeVehicle.occupied = false;
                playerTransform.position = activeVehicle.transform.position + activeVehicle.transform.right * 2.4f;
                progression.stats.inVehicle = false;
                progression.stats.vehicleName = string.Empty;
                progression.OnStatsChanged?.Invoke(progression.stats);
                activeVehicle = null;
                return;
            }

            VehicleAgent best = null;
            float bestDist = enterVehicleRange;
            foreach (var veh in vehicles)
            {
                if (veh.transform == null || veh.kind == VehicleKind.PatrolDrone) continue;
                float d = Vector3.Distance(playerTransform.position, veh.transform.position);
                if (d < bestDist)
                {
                    bestDist = d;
                    best = veh;
                }
            }

            if (best != null)
            {
                activeVehicle = best;
                activeVehicle.occupied = true;
                progression.stats.inVehicle = true;
                progression.stats.vehicleName = activeVehicle.displayName;
                progression.OnCommsAlert?.Invoke($"Entered {activeVehicle.displayName} — WASD Drive · Space Boost · [E] Exit.");
                progression.OnStatsChanged?.Invoke(progression.stats);
            }
        }

        private void UpdateWildlife(float dt)
        {
            WeatherKind weather = progression.stats.weather;
            bool harshWeather = weather == WeatherKind.AshStorm || weather == WeatherKind.Snow;

            foreach (var ani in wildlife)
            {
                if (ani.transform == null) continue;
                Vector3 pos = ani.transform.position;

                if (ani.kind == WildlifeKind.Falcon)
                {
                    ani.wanderAngle += dt * 0.9f;
                    float x = ani.homePosition.x + Mathf.Cos(ani.wanderAngle) * ani.wanderRadius;
                    float z = ani.homePosition.z + Mathf.Sin(ani.wanderAngle) * ani.wanderRadius;
                    float y = ani.homePosition.y + Mathf.Sin(ani.wanderAngle * 2.2f) * 1.1f;
                    ani.transform.position = new Vector3(x, y, z);
                    ani.transform.rotation = Quaternion.Euler(0f, -ani.wanderAngle * Mathf.Rad2Deg, 0f);
                    continue;
                }

                float playerDist = Vector3.Distance(pos, playerTransform.position);
                if (gunshotAlertTimer > 0f && Vector3.Distance(pos, lastGunshotPosition) < 24f)
                {
                    ani.panicTimer = 3.5f;
                }

                Vector3 target;
                float moveSpeed = ani.speed;

                if (ani.panicTimer > 0f || (ani.kind == WildlifeKind.Deer && playerDist < 9f))
                {
                    ani.panicTimer = Mathf.Max(0f, ani.panicTimer - dt);
                    Vector3 away = (pos - playerTransform.position).normalized;
                    target = pos + away * 10f;
                    moveSpeed *= 1.85f;
                }
                else if (harshWeather)
                {
                    ani.sheltered = Vector3.Distance(pos, ani.homePosition) < 4.5f;
                    target = ani.homePosition;
                }
                else
                {
                    ani.decisionTimer -= dt;
                    if (ani.decisionTimer <= 0f)
                    {
                        ani.decisionTimer = UnityEngine.Random.Range(2.4f, 5.2f);
                        ani.wanderAngle = UnityEngine.Random.Range(0f, Mathf.PI * 2f);
                    }
                    target = ani.homePosition + new Vector3(Mathf.Cos(ani.wanderAngle), 0f, Mathf.Sin(ani.wanderAngle)) * ani.wanderRadius;
                }

                Vector3 delta = target - pos;
                delta.y = 0f;
                if (delta.sqrMagnitude > 0.25f)
                {
                    Vector3 dir = delta.normalized;
                    ani.transform.position += dir * moveSpeed * dt;
                    ani.transform.rotation = Quaternion.Slerp(ani.transform.rotation, Quaternion.LookRotation(dir), dt * 7f);
                }
            }
        }

        private void UpdateFriendlyNpcs(float dt)
        {
            foreach (var npc in friendlyNpcs)
            {
                if (npc.transform == null) continue;
                npc.phase += dt * 0.7f;
                npc.fireCooldown = Mathf.Max(0f, npc.fireCooldown - dt);

                if (npc.patrolRadius > 0.1f)
                {
                    Vector3 goal = npc.homePosition + new Vector3(Mathf.Cos(npc.phase), 0f, Mathf.Sin(npc.phase)) * npc.patrolRadius;
                    Vector3 delta = goal - npc.transform.position;
                    delta.y = 0f;
                    if (delta.sqrMagnitude > 0.15f)
                    {
                        npc.transform.position += delta.normalized * 1.9f * dt;
                        npc.transform.rotation = Quaternion.Slerp(npc.transform.rotation, Quaternion.LookRotation(delta.normalized), dt * 6f);
                    }
                }
                else
                {
                    Vector3 look = playerTransform.position - npc.transform.position;
                    look.y = 0f;
                    if (look.sqrMagnitude > 0.2f && look.magnitude < 11f)
                    {
                        npc.transform.rotation = Quaternion.Slerp(npc.transform.rotation, Quaternion.LookRotation(look.normalized), dt * 5f);
                    }
                }

                if (npc.role == NpcRole.Sentry && npc.fireCooldown <= 0f)
                {
                    Collider[] hits = Physics.OverlapSphere(npc.transform.position, 22f, enemyLayer);
                    if (hits.Length > 0)
                    {
                        npc.fireCooldown = 1.6f;
                        hits[0].SendMessage("ApplyRebindDamage", 12f, SendMessageOptions.DontRequireReceiver);
                    }
                }
            }
        }

        private void UpdateVehicles(float dt)
        {
            foreach (var veh in vehicles)
            {
                if (veh.transform == null) continue;

                if (veh == activeVehicle && veh.occupied)
                {
                    float throttle = Input.GetAxisRaw("Vertical");
                    float steer = Input.GetAxisRaw("Horizontal");
                    float boost = Input.GetKey(KeyCode.Space) ? 1.35f : 1f;

                    veh.speed = Mathf.Abs(throttle) > 0.05f
                        ? Mathf.MoveTowards(veh.speed, throttle * veh.maxSpeed * boost, 22f * dt)
                        : Mathf.MoveTowards(veh.speed, 0f, 14f * dt);

                    if (Mathf.Abs(veh.speed) > 0.6f)
                    {
                        veh.yaw += steer * 115f * dt * Mathf.Sign(veh.speed);
                    }

                    veh.transform.rotation = Quaternion.Euler(0f, veh.yaw, 0f);
                    veh.transform.position += veh.transform.forward * veh.speed * dt;
                    playerTransform.position = veh.transform.position + Vector3.up * 0.45f;

                    if (Mathf.Abs(veh.speed) > ramDamageThreshold)
                    {
                        Collider[] ramHits = Physics.OverlapSphere(veh.transform.position, 2.2f, enemyLayer);
                        foreach (var col in ramHits)
                        {
                            col.SendMessage("ApplyRebindDamage", 26f, SendMessageOptions.DontRequireReceiver);
                        }
                    }
                }
                else if (veh.autonomousPatrol)
                {
                    veh.patrolPhase += dt * 0.35f;
                    float x = veh.homePosition.x + Mathf.Cos(veh.patrolPhase) * 34f;
                    float z = veh.homePosition.z + Mathf.Sin(veh.patrolPhase * 0.7f) * 24f;
                    Vector3 next = new Vector3(x, veh.homePosition.y, z);
                    Vector3 move = next - veh.transform.position;
                    move.y = 0f;
                    if (move.sqrMagnitude > 0.01f)
                    {
                        veh.transform.rotation = Quaternion.Slerp(veh.transform.rotation, Quaternion.LookRotation(move.normalized), dt * 5f);
                    }
                    veh.transform.position = next;
                }
            }
        }

        public string GetStoryDialogue(NpcRole role)
        {
            if (role == NpcRole.Villager || role == NpcRole.Lorekeeper)
            {
                return UniverseLoreAndTips[UnityEngine.Random.Range(0, UniverseLoreAndTips.Length)];
            }

            if (progression.stats.towerStabilized)
            {
                return role switch
                {
                    NpcRole.Medic => "Sanctuary Bio-Med: Sector air readings normalised after Tower 01 stabilised.",
                    NpcRole.Quartermaster => "Quartermaster: Melee weapons cleared for Cash requisition. Firearms are cheat-only past kit.",
                    NpcRole.Sentry => "Sentry: Sector perimeter secure across all five towers — Wind, Water, Earth, Fire, Spirit.",
                    _ => "Scout: Wilderness trails and Loot Chest camps are open across the basin."
                };
            }

            return role switch
            {
                NpcRole.Medic => "Sanctuary Bio-Med: Rest inside Sanctuary to clear spores, or carry Med-Packs & Trauma Kits.",
                NpcRole.Quartermaster => "Quartermaster: Spend Cash ($) in the Shop [B] for Katana, Bo Staff, or Maul. Guns are cheat-only past kit.",
                NpcRole.Sentry => "Sentry: Stay clear of Warden plasma fire — I'll cover you inside range.",
                _ => "Scout: Wilderness trails and Loot Chest camps are open across the basin. Vehicles are cheat-only; taming and scarce repaired transport are the normal way."
            };
        }
    }
}

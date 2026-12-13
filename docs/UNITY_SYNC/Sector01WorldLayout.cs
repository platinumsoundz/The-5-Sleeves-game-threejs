using System;
using UnityEngine;

namespace The5Sleeves
{
    /// <summary>
    /// Full Sector 01 World Map Layout & Blockout Generator for Unity 6.7 (6000.7.0f1).
    /// Generates the exact 1:1 Sector 01 map districts, roads, wall-run lanes, climbable towers,
    /// Glider Launch Decks, Elemental Pylons, Med-Pods, Shards, and Enemy Spawn Anchors.
    /// Right-click this component in the Inspector -> "Build Sector 01 Blockout", or enable buildOnStart.
    /// </summary>
    public class Sector01WorldLayout : MonoBehaviour
    {
        [Serializable]
        public struct BoxSpec
        {
            public string label;
            public Vector3 center;
            public Vector3 size;
            public bool climbableWallRun;
            public bool gliderDeck;
        }

        [Serializable]
        public struct AnchorSpec
        {
            public string label;
            public Vector3 position;
        }

        [Header("Generation Settings")]
        public bool buildOnStart = false;
        public string climbableLayerName = "Default";
        public Material groundMaterial;
        public Material wallMaterial;
        public Material accentTrimMaterial;

        [Header("Canonical District Landmarks")]
        public Vector3 sanctuaryCenter = new Vector3(0f, 0f, 14f);
        public Vector3 trainingPadPosition = new Vector3(7.4f, 0.08f, 17.5f);
        public Vector3 cipherTerminalPosition = new Vector3(-4.8f, 0f, 12.5f);
        public Vector3 scoutPosition = new Vector3(5.5f, 0f, 14.5f);
        public Vector3 rebindTowerPosition = new Vector3(0f, 0f, -20f);

        public static readonly AnchorSpec[] PylonAnchors = new[]
        {
            new AnchorSpec { label = "WindPylon", position = new Vector3(25f, 0f, 5f) },
            new AnchorSpec { label = "WaterPylon", position = new Vector3(-25f, 0f, 5f) },
            new AnchorSpec { label = "EarthPylon", position = new Vector3(-23f, 0f, 23f) },
            new AnchorSpec { label = "FirePylon", position = new Vector3(23f, 0f, 23f) },
        };

        public static readonly AnchorSpec[] MedPodAnchors = new[]
        {
            new AnchorSpec { label = "MedPod_Sanctuary", position = new Vector3(-10.5f, 0f, 16f) },
            new AnchorSpec { label = "MedPod_TowerApproach", position = new Vector3(10.5f, 0f, -10.5f) },
            new AnchorSpec { label = "MedPod_WestAshlands", position = new Vector3(-29f, 0f, 18f) },
            new AnchorSpec { label = "MedPod_EastForge", position = new Vector3(29f, 0f, 18f) },
        };

        public static readonly AnchorSpec[] EnemySpawnAnchors = new[]
        {
            new AnchorSpec { label = "RiftSlime", position = new Vector3(-13f, 0f, -2f) },
            new AnchorSpec { label = "AshStalker", position = new Vector3(13f, 0f, -2f) },
            new AnchorSpec { label = "AshlandsBlightHound", position = new Vector3(-29f, 0f, 2f) },
            new AnchorSpec { label = "ForgeAutomatonDrone", position = new Vector3(29f, 0f, 2f) },
            new AnchorSpec { label = "HollowSkeleton", position = new Vector3(-18f, 0f, -15f) },
            new AnchorSpec { label = "TowerBruteOrc", position = new Vector3(18f, 0f, -15f) },
            new AnchorSpec { label = "SouthOutskirtsLurker", position = new Vector3(-16f, 0f, 29f) },
            new AnchorSpec { label = "RebindAnomaly", position = new Vector3(0f, 0f, -31f) },
            new AnchorSpec { label = "BOSS_CorruptedTowerWarden", position = new Vector3(0f, 0f, -26f) },
        };

        public static readonly BoxSpec[] ArchitectureSpecs = new[]
        {
            // Wall-Run Canyon Lanes & Citadel Bastions
            new BoxSpec { label = "CorridorWall_Left", center = new Vector3(-5.4f, 2.4f, -2f), size = new Vector3(1.1f, 4.8f, 14f), climbableWallRun = true },
            new BoxSpec { label = "CorridorWall_Right", center = new Vector3(5.4f, 2.4f, -2f), size = new Vector3(1.1f, 4.8f, 14f), climbableWallRun = true },
            new BoxSpec { label = "AshlandsCanyon_Inner", center = new Vector3(-16.5f, 2.4f, -7f), size = new Vector3(1.1f, 4.8f, 12f), climbableWallRun = true },
            new BoxSpec { label = "AshlandsCanyon_Outer", center = new Vector3(-24.5f, 2.6f, -7f), size = new Vector3(1.1f, 5.2f, 12f), climbableWallRun = true },
            new BoxSpec { label = "ForgeCanyon_Inner", center = new Vector3(16.5f, 2.4f, -7f), size = new Vector3(1.1f, 4.8f, 12f), climbableWallRun = true },
            new BoxSpec { label = "ForgeCanyon_Outer", center = new Vector3(24.5f, 2.6f, -7f), size = new Vector3(1.1f, 5.2f, 12f), climbableWallRun = true },
            new BoxSpec { label = "CitadelBastion_West", center = new Vector3(-15.5f, 2.8f, -25f), size = new Vector3(1.2f, 5.6f, 14f), climbableWallRun = true },
            new BoxSpec { label = "CitadelBastion_East", center = new Vector3(15.5f, 2.8f, -25f), size = new Vector3(1.2f, 5.6f, 14f), climbableWallRun = true },
            new BoxSpec { label = "SanctuaryGateWall_West", center = new Vector3(-11.5f, 1.6f, 21f), size = new Vector3(1.0f, 3.2f, 9f), climbableWallRun = true },
            new BoxSpec { label = "SanctuaryGateWall_East", center = new Vector3(11.5f, 1.6f, 21f), size = new Vector3(1.0f, 3.2f, 9f), climbableWallRun = true },

            // Central Parkour Steps & Low Sprint-Vault Hurdles
            new BoxSpec { label = "ParkourStep_1", center = new Vector3(0f, 0.55f, 3.5f), size = new Vector3(3.6f, 1.1f, 3.2f) },
            new BoxSpec { label = "ParkourStep_2", center = new Vector3(0f, 1.05f, -2f), size = new Vector3(3.6f, 2.1f, 3.2f) },
            new BoxSpec { label = "ParkourStep_3", center = new Vector3(0f, 1.5f, -8f), size = new Vector3(4.0f, 3.0f, 3.6f), climbableWallRun = true },
            new BoxSpec { label = "VaultHurdle_West", center = new Vector3(-8.5f, 0.475f, 5.5f), size = new Vector3(2.2f, 0.95f, 1.1f) },
            new BoxSpec { label = "VaultHurdle_East", center = new Vector3(8.5f, 0.475f, 5.5f), size = new Vector3(2.2f, 0.95f, 1.1f) },
            new BoxSpec { label = "VaultHurdle_SouthGate", center = new Vector3(0f, 0.475f, 25.5f), size = new Vector3(3.2f, 0.95f, 1.1f) },

            // Climbable Sky-Overlooks & Glider Launch Towers
            new BoxSpec { label = "SkyOverlook_CorridorWest", center = new Vector3(-9.5f, 2.9f, -2.5f), size = new Vector3(3.8f, 5.8f, 3.8f), climbableWallRun = true, gliderDeck = true },
            new BoxSpec { label = "SkyOverlook_CorridorEast", center = new Vector3(9.5f, 2.9f, -2.5f), size = new Vector3(3.8f, 5.8f, 3.8f), climbableWallRun = true, gliderDeck = true },
            new BoxSpec { label = "SkyOverlook_TowerWest", center = new Vector3(-11.5f, 4.3f, -14.5f), size = new Vector3(4.4f, 8.6f, 4.4f), climbableWallRun = true, gliderDeck = true },
            new BoxSpec { label = "SkyOverlook_TowerEast", center = new Vector3(11.5f, 4.3f, -14.5f), size = new Vector3(4.4f, 8.6f, 4.4f), climbableWallRun = true, gliderDeck = true },
            new BoxSpec { label = "AshlandsWatchtower_Step", center = new Vector3(-29f, 1.7f, 14f), size = new Vector3(3.8f, 3.4f, 3.8f), climbableWallRun = true },
            new BoxSpec { label = "AshlandsGliderLaunchDeck", center = new Vector3(-30f, 3.7f, 9.5f), size = new Vector3(4.6f, 7.4f, 4.6f), climbableWallRun = true, gliderDeck = true },
            new BoxSpec { label = "ForgeSkyline_Tier1", center = new Vector3(29f, 1.6f, 14f), size = new Vector3(3.8f, 3.2f, 3.8f), climbableWallRun = true },
            new BoxSpec { label = "ForgeSkyline_Tier2", center = new Vector3(30f, 3.0f, 8f), size = new Vector3(4.0f, 6.0f, 4.0f), climbableWallRun = true },
            new BoxSpec { label = "ForgeSkyline_GliderDeck", center = new Vector3(31f, 4.4f, -3f), size = new Vector3(4.8f, 8.8f, 4.8f), climbableWallRun = true, gliderDeck = true },
            new BoxSpec { label = "CitadelRearObservationDeck", center = new Vector3(0f, 3.4f, -34.5f), size = new Vector3(6.4f, 6.8f, 4.2f), climbableWallRun = true, gliderDeck = true },
        };

        private void Start()
        {
            if (buildOnStart) BuildSector01Blockout();
        }

        [ContextMenu("Build Sector 01 Blockout")]
        public void BuildSector01Blockout()
        {
            Transform existing = transform.Find("Sector01_Generated");
            if (existing != null) DestroyImmediate(existing.gameObject);

            GameObject root = new GameObject("Sector01_Generated");
            root.transform.SetParent(transform, false);

            int layer = LayerMask.NameToLayer(climbableLayerName);
            if (layer < 0) layer = 0;

            // Ground Slab
            GameObject ground = GameObject.CreatePrimitive(PrimitiveType.Cube);
            ground.name = "Sector01_Ground";
            ground.transform.SetParent(root.transform, false);
            ground.transform.position = new Vector3(0f, -0.5f, -4f);
            ground.transform.localScale = new Vector3(120f, 1f, 120f);
            if (groundMaterial != null) ground.GetComponent<Renderer>().sharedMaterial = groundMaterial;

            // Roadways
            CreateBox(root.transform, "Road_NorthSouth", new Vector3(0f, 0.02f, -4f), new Vector3(5.6f, 0.04f, 78f), layer, null);
            CreateBox(root.transform, "Road_EastWest", new Vector3(0f, 0.02f, 5.5f), new Vector3(74f, 0.04f, 5.2f), layer, null);

            // Architecture & Parkour Blocks
            foreach (var spec in ArchitectureSpecs)
            {
                CreateBox(root.transform, spec.label, spec.center, spec.size, layer, spec.gliderDeck ? accentTrimMaterial : wallMaterial);
            }

            // Rebind Tower 01 Base
            CreateBox(root.transform, "Tower01_BasePlatform", rebindTowerPosition + Vector3.up * 0.6f, new Vector3(14f, 1.2f, 14f), layer, wallMaterial);
            CreateBox(root.transform, "Tower01_SpireCore", rebindTowerPosition + Vector3.up * 7.5f, new Vector3(2.4f, 14f, 2.4f), layer, accentTrimMaterial);

            // Empty Spawn & Landmark Anchors
            CreateAnchor(root.transform, "Landmark_SanctuaryCenter", sanctuaryCenter);
            CreateAnchor(root.transform, "Landmark_TrainingDojoPad", trainingPadPosition);
            CreateAnchor(root.transform, "Landmark_CipherTerminal", cipherTerminalPosition);
            CreateAnchor(root.transform, "Landmark_SettlementScout", scoutPosition);

            foreach (var p in PylonAnchors) CreateAnchor(root.transform, p.label, p.position);
            foreach (var m in MedPodAnchors) CreateAnchor(root.transform, m.label, m.position);
            foreach (var e in EnemySpawnAnchors) CreateAnchor(root.transform, "Spawn_" + e.label, e.position);
        }

        private static void CreateBox(Transform parent, string label, Vector3 center, Vector3 size, int layer, Material mat)
        {
            GameObject go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = label;
            go.layer = layer;
            go.transform.SetParent(parent, false);
            go.transform.position = center;
            go.transform.localScale = size;
            if (mat != null) go.GetComponent<Renderer>().sharedMaterial = mat;
        }

        private static void CreateAnchor(Transform parent, string label, Vector3 pos)
        {
            GameObject anchor = new GameObject(label);
            anchor.transform.SetParent(parent, false);
            anchor.transform.position = pos;
        }
    }
}

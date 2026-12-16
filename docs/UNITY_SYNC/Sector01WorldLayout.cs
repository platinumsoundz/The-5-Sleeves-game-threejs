using System;
using UnityEngine;

namespace The5Sleeves
{
    /// <summary>
    /// Legacy sector blockout generator for Unity 6.7 (6000.7.0f1).
    /// SUPERSEDED as a canon map: it places only three placeholder tower
    /// structures. Canon is Blueprint A — four elemental towers (Wind
    /// green / Water blue / Earth amber-brown / Fire red) plus the fifth
    /// Spirit tower (spirit/AI/life/chakra + technology, linking the
    /// four), with Dark as a region (Kael-only, black/red), not a tower
    /// domain. Cipher is Ajaye-only and is not a tower/domain either.
    /// Rebuild tower positions from the Blueprint A atlas before use.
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

        [Header("Legacy Blockout Landmarks (superseded — see canon note above)")]
        public Vector3 sanctuaryCenter = new Vector3(0f, 0f, 26f);
        public Vector3 trainingPadPosition = new Vector3(8.5f, 0.08f, 26f);
        public Vector3 cipherTerminalPosition = new Vector3(-7.5f, 0f, 24f);
        public Vector3 scoutPosition = new Vector3(5.5f, 0f, 30f);

        public Vector3 northTowerPosition = new Vector3(0f, 0f, -96f);
        public Vector3 westRelayTowerPosition = new Vector3(-92f, 0f, -18f);
        public Vector3 eastForgeTowerPosition = new Vector3(92f, 0f, -18f);

        public static readonly AnchorSpec[] PylonAnchors = new[]
        {
            new AnchorSpec { label = "WindPylon_WestRelay", position = new Vector3(-74f, 0f, -14f) },
            new AnchorSpec { label = "WaterPylon_EastForge", position = new Vector3(74f, 0f, -14f) },
            new AnchorSpec { label = "EarthPylon_NorthWest", position = new Vector3(-22f, 0f, -72f) },
            new AnchorSpec { label = "FirePylon_NorthEast", position = new Vector3(22f, 0f, -72f) },
        };

        public static readonly AnchorSpec[] MedPodAnchors = new[]
        {
            new AnchorSpec { label = "MedPod_Sanctuary", position = new Vector3(-11.5f, 0f, 27f) },
            new AnchorSpec { label = "MedPod_CentralCrossroads", position = new Vector3(8f, 0f, -22f) },
            new AnchorSpec { label = "MedPod_WestRelay", position = new Vector3(-80f, 0f, -8f) },
            new AnchorSpec { label = "MedPod_EastForge", position = new Vector3(80f, 0f, -8f) },
        };

        public static readonly AnchorSpec[] LootChestAnchors = new[]
        {
            new AnchorSpec { label = "LootChest_01_NorthTrail", position = new Vector3(11f, 0f, -12f) },
            new AnchorSpec { label = "LootChest_02_WestTrail", position = new Vector3(-34f, 0f, 8f) },
            new AnchorSpec { label = "LootChest_03_EastTrail", position = new Vector3(34f, 0f, 8f) },
            new AnchorSpec { label = "LootChest_04_WildernessNW", position = new Vector3(-48f, 0f, -48f) },
            new AnchorSpec { label = "LootChest_05_WildernessNE", position = new Vector3(48f, 0f, -48f) },
            new AnchorSpec { label = "LootChest_06_SouthWoodsW", position = new Vector3(-52f, 0f, 44f) },
            new AnchorSpec { label = "LootChest_07_SouthWoodsE", position = new Vector3(52f, 0f, 44f) },
            new AnchorSpec { label = "LootChest_08_WestRelayRim", position = new Vector3(-104f, 0f, -30f) },
            new AnchorSpec { label = "LootChest_09_WestRelayGorge", position = new Vector3(-84f, 0f, 18f) },
            new AnchorSpec { label = "LootChest_10_EastForgeDock", position = new Vector3(104f, 0f, -30f) },
            new AnchorSpec { label = "LootChest_11_EastBasin", position = new Vector3(84f, 0f, 18f) },
            new AnchorSpec { label = "LootChest_12_CitadelWest", position = new Vector3(-24f, 0f, -92f) },
            new AnchorSpec { label = "LootChest_13_CitadelEast", position = new Vector3(24f, 0f, -92f) },
            new AnchorSpec { label = "LootChest_14_DeepWilds", position = new Vector3(0f, 0f, 68f) },
        };

        public static readonly AnchorSpec[] EnemySpawnAnchors = new[]
        {
            new AnchorSpec { label = "RiftSlime_Wilds", position = new Vector3(-28f, 0f, 12f) },
            new AnchorSpec { label = "AshStalker_Corridor", position = new Vector3(26f, 0f, 10f) },
            new AnchorSpec { label = "AshlandsBlightHound_W", position = new Vector3(-62f, 0f, -10f) },
            new AnchorSpec { label = "ForgeDrone_E", position = new Vector3(62f, 0f, -10f) },
            new AnchorSpec { label = "WestRelaySentinel", position = new Vector3(-92f, 0f, -4f) },
            new AnchorSpec { label = "EastForgeBrute", position = new Vector3(92f, 0f, -4f) },
            new AnchorSpec { label = "HollowSkeleton_NW", position = new Vector3(-36f, 0f, -54f) },
            new AnchorSpec { label = "TowerBruteOrc_NE", position = new Vector3(36f, 0f, -54f) },
            new AnchorSpec { label = "SouthWildsLurker", position = new Vector3(-18f, 0f, 58f) },
            new AnchorSpec { label = "RebindAnomaly_N", position = new Vector3(0f, 0f, -112f) },
            new AnchorSpec { label = "BOSS_CorruptedTowerWarden", position = new Vector3(0f, 0f, -82f) },
        };

        public static readonly BoxSpec[] ArchitectureSpecs = new[]
        {
            // Sanctuary Perimeter Gate Walls
            new BoxSpec { label = "SanctuaryGateWall_West", center = new Vector3(-13.5f, 1.5f, 16f), size = new Vector3(1.1f, 3.0f, 10f), climbableWallRun = true },
            new BoxSpec { label = "SanctuaryGateWall_East", center = new Vector3(13.5f, 1.5f, 16f), size = new Vector3(1.1f, 3.0f, 10f), climbableWallRun = true },

            // North Corridor Wall-Run & Parkour Overlooks
            new BoxSpec { label = "CorridorWall_Left", center = new Vector3(-8.5f, 2.3f, -34f), size = new Vector3(1.1f, 4.6f, 16f), climbableWallRun = true },
            new BoxSpec { label = "CorridorWall_Right", center = new Vector3(8.5f, 2.3f, -34f), size = new Vector3(1.1f, 4.6f, 16f), climbableWallRun = true },
            new BoxSpec { label = "SkyOverlook_CorridorWest", center = new Vector3(-14f, 3.2f, -38f), size = new Vector3(4.2f, 6.4f, 4.2f), climbableWallRun = true, gliderDeck = true },
            new BoxSpec { label = "SkyOverlook_CorridorEast", center = new Vector3(14f, 3.2f, -38f), size = new Vector3(4.2f, 6.4f, 4.2f), climbableWallRun = true, gliderDeck = true },

            // West Relay Tower Approach Decks
            new BoxSpec { label = "WestRelayCanyon_North", center = new Vector3(-76f, 2.5f, -24f), size = new Vector3(14f, 5.0f, 1.2f), climbableWallRun = true },
            new BoxSpec { label = "WestRelayGliderDeck", center = new Vector3(-84f, 4.0f, -6f), size = new Vector3(4.8f, 8.0f, 4.8f), climbableWallRun = true, gliderDeck = true },

            // East Hydro-Forge Approach Decks
            new BoxSpec { label = "EastForgeCanyon_North", center = new Vector3(76f, 2.5f, -24f), size = new Vector3(14f, 5.0f, 1.2f), climbableWallRun = true },
            new BoxSpec { label = "EastForgeGliderDeck", center = new Vector3(84f, 4.0f, -6f), size = new Vector3(4.8f, 8.0f, 4.8f), climbableWallRun = true, gliderDeck = true },

            // North Citadel Overlook
            new BoxSpec { label = "CitadelObservationDeck", center = new Vector3(0f, 3.8f, -112f), size = new Vector3(7.0f, 7.6f, 4.4f), climbableWallRun = true, gliderDeck = true },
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

            // Spacious 320x320 Open World Ground
            GameObject ground = GameObject.CreatePrimitive(PrimitiveType.Cube);
            ground.name = "OpenWorld_Ground";
            ground.transform.SetParent(root.transform, false);
            ground.transform.position = new Vector3(0f, -0.5f, -16f);
            ground.transform.localScale = new Vector3(320f, 1f, 320f);
            if (groundMaterial != null) ground.GetComponent<Renderer>().sharedMaterial = groundMaterial;

            // Highway spokes (legacy blockout; canon spokes link Sanctuary to the five towers)
            CreateBox(root.transform, "Highway_NorthSouth", new Vector3(0f, 0.02f, -34f), new Vector3(6.8f, 0.04f, 132f), layer, null);
            CreateBox(root.transform, "Highway_EastWest", new Vector3(0f, 0.02f, -18f), new Vector3(196f, 0.04f, 6.4f), layer, null);

            foreach (var spec in ArchitectureSpecs)
            {
                CreateBox(root.transform, spec.label, spec.center, spec.size, layer, spec.gliderDeck ? accentTrimMaterial : wallMaterial);
            }

            // Legacy placeholder towers only — canon has five (Wind/Water/Earth/Fire/Spirit)
            CreateTowerStructure(root.transform, "Tower01_NorthCitadel", northTowerPosition, 16f, layer);
            CreateTowerStructure(root.transform, "Tower02_WestRelay", westRelayTowerPosition, 14f, layer);
            CreateTowerStructure(root.transform, "Tower03_EastHydroForge", eastForgeTowerPosition, 14f, layer);

            // Anchors
            CreateAnchor(root.transform, "Landmark_SanctuaryCenter", sanctuaryCenter);
            CreateAnchor(root.transform, "Landmark_TrainingDojoPad", trainingPadPosition);
            CreateAnchor(root.transform, "Landmark_CipherTerminal", cipherTerminalPosition);
            CreateAnchor(root.transform, "Landmark_SettlementScout", scoutPosition);

            foreach (var p in PylonAnchors) CreateAnchor(root.transform, p.label, p.position);
            foreach (var m in MedPodAnchors) CreateAnchor(root.transform, m.label, m.position);
            foreach (var c in LootChestAnchors) CreateAnchor(root.transform, c.label, c.position);
            foreach (var e in EnemySpawnAnchors) CreateAnchor(root.transform, "Spawn_" + e.label, e.position);
        }

        private void CreateTowerStructure(Transform parent, string label, Vector3 pos, float height, int layer)
        {
            CreateBox(parent, $"{label}_Base", pos + Vector3.up * 0.6f, new Vector3(15f, 1.2f, 15f), layer, wallMaterial);
            CreateBox(parent, $"{label}_Spire", pos + Vector3.up * (height * 0.5f), new Vector3(2.8f, height, 2.8f), layer, accentTrimMaterial);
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

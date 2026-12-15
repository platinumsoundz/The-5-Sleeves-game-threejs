using UnityEngine;

namespace The5Sleeves
{
    /// <summary>
    /// Drop-in Unity 6 controller for the 6 Biome Zones (Sanctuary, Wilderness, Corridor, Ashlands, HydroBasin, TowerSector),
    /// 4-Weather Auto-Cycle, Post-Collapse Diseases (AshRot, StaticBlight, ChillFever), Sanctuary Cleanse, and Threat Heat Cooldown.
    /// </summary>
    public class WeatherContagionZoneSystem : MonoBehaviour
    {
        [Header("References")]
        public SleeveProgressionManager progression;
        public Transform sanctuaryCenter;
        public float sanctuaryRadius = 15.5f;
        public Vector3 northTowerCenter = new Vector3(0f, 0f, -96f);
        public Vector3 westRelayCenter = new Vector3(-92f, 0f, -18f);
        public Vector3 eastForgeCenter = new Vector3(92f, 0f, -18f);

        [Header("Weather Visuals")]
        public bool autoWeatherCycle = true;
        public float cycleIntervalSeconds = 75f;
        public ParticleSystem rainParticles;
        public ParticleSystem ashStormParticles;
        public ParticleSystem snowParticles;

        private float weatherTimer;

        private void Awake()
        {
            if (progression == null) progression = GetComponent<SleeveProgressionManager>();
            weatherTimer = cycleIntervalSeconds;
            ApplyWeatherVisuals();
        }

        private void Update()
        {
            if (progression == null) return;
            float dt = Time.deltaTime;
            var stats = progression.stats;

            if (autoWeatherCycle)
            {
                weatherTimer -= dt;
                if (weatherTimer <= 0f)
                {
                    weatherTimer = cycleIntervalSeconds;
                    int next = ((int)stats.weather + 1) % 4;
                    SetWeather((WeatherKind)next);
                }
            }

            if (stats.immunityTimer > 0f)
            {
                stats.immunityTimer = Mathf.Max(0f, stats.immunityTimer - dt);
            }

            WorldZoneId zone = ResolveZone(transform.position);
            stats.zoneId = zone;

            if (zone == WorldZoneId.Sanctuary)
            {
                stats.contamination = Mathf.Max(0f, stats.contamination - dt * 26f);
                if (stats.contamination <= 0f) stats.disease = DiseaseKind.None;
                progression.CoolHeatInSanctuary(dt);
            }
            else if (stats.immunityTimer <= 0f)
            {
                float hazardRate = 0f;
                DiseaseKind candidate = DiseaseKind.AshRot;

                if (zone == WorldZoneId.Ashlands)
                {
                    hazardRate += 4.0f;
                    candidate = DiseaseKind.AshRot;
                }
                else if (zone == WorldZoneId.TowerSector && !stats.towerStabilized)
                {
                    hazardRate += 4.8f;
                    candidate = DiseaseKind.StaticBlight;
                }

                if (stats.weather == WeatherKind.AshStorm)
                {
                    hazardRate += 4.5f;
                    candidate = DiseaseKind.AshRot;
                }
                else if (stats.weather == WeatherKind.Snow)
                {
                    hazardRate += 3.0f;
                    candidate = DiseaseKind.ChillFever;
                }
                else if (stats.weather == WeatherKind.Rain)
                {
                    hazardRate += 1.6f;
                    candidate = DiseaseKind.ChillFever;
                }

                if (stats.hasBioFilter) hazardRate *= 0.4f;

                if (hazardRate > 0f && stats.disease == DiseaseKind.None)
                {
                    stats.contamination = Mathf.Min(100f, stats.contamination + hazardRate * dt);
                    if (stats.contamination >= 100f)
                    {
                        stats.disease = candidate;
                        progression.OnCommsAlert?.Invoke($"Bio-Alert: Contracted {candidate}!");
                    }
                }
            }

            if (stats.disease == DiseaseKind.AshRot) stats.hp = Mathf.Max(1f, stats.hp - dt * 1.5f);
            else if (stats.disease == DiseaseKind.StaticBlight) stats.hp = Mathf.Max(1f, stats.hp - dt * 1.0f);
        }

        public void SetWeather(WeatherKind nextWeather)
        {
            if (progression != null)
            {
                progression.stats.weather = nextWeather;
                progression.OnCommsAlert?.Invoke($"Weather Front shifted to {nextWeather}.");
            }
            ApplyWeatherVisuals();
        }

        private void ApplyWeatherVisuals()
        {
            WeatherKind w = progression != null ? progression.stats.weather : WeatherKind.Clear;
            ToggleParticle(rainParticles, w == WeatherKind.Rain);
            ToggleParticle(ashStormParticles, w == WeatherKind.AshStorm);
            ToggleParticle(snowParticles, w == WeatherKind.Snow);

            RenderSettings.fog = true;
            RenderSettings.fogColor = w == WeatherKind.AshStorm
                ? new Color(0.47f, 0.33f, 0.23f)
                : w == WeatherKind.Snow
                    ? new Color(0.75f, 0.82f, 0.89f)
                    : new Color(0.61f, 0.70f, 0.79f);
        }

        private static void ToggleParticle(ParticleSystem ps, bool active)
        {
            if (ps == null) return;
            if (active && !ps.isPlaying) ps.Play();
            else if (!active && ps.isPlaying) ps.Stop();
        }

        private WorldZoneId ResolveZone(Vector3 pos)
        {
            Vector3 sanctuaryPos = sanctuaryCenter != null ? sanctuaryCenter.position : new Vector3(0f, 0f, 26f);
            Vector2 p2 = new Vector2(pos.x, pos.z);
            if (Vector2.Distance(p2, new Vector2(sanctuaryPos.x, sanctuaryPos.z)) <= sanctuaryRadius)
            {
                return WorldZoneId.Sanctuary;
            }
            if (Vector2.Distance(p2, new Vector2(northTowerCenter.x, northTowerCenter.z)) <= 28f ||
                Vector2.Distance(p2, new Vector2(westRelayCenter.x, westRelayCenter.z)) <= 24f ||
                Vector2.Distance(p2, new Vector2(eastForgeCenter.x, eastForgeCenter.z)) <= 24f)
            {
                return WorldZoneId.TowerSector;
            }
            if (pos.x < -36f) return WorldZoneId.Ashlands;
            if (pos.x > 36f) return WorldZoneId.HydroBasin;
            if (Mathf.Abs(pos.x) <= 18f && pos.z < 12f && pos.z > -75f) return WorldZoneId.Corridor;
            return WorldZoneId.Wilderness;
        }
    }
}

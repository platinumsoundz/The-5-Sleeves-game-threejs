// Port slice 6 (3D -> Three.js): travel hazards, radiation exposure,
// deterministic climate cycle/presentation, and the dynamic world-event
// director. Donor: The-5-Sleeves-3D src/world-hazards.js,
// src/world-climate.js, src/world-events.js.
//
// Already present and NOT duplicated: worldAtmosphere.ts already ports
// the disaster machine (hurricane / acid rain / asteroid rain / blizzard
// / lava rain with watch -> warning -> active -> clearing phases,
// shelter rules and damage snapshots) and worldEvents.ts surfaces
// state-derived notices. The genuine gaps ported here:
//  - travel conditions (speed/stamina/visibility penalties + hazard zone)
//  - radiation exposure tracker + radiated archetypes
//  - a survivability/telegraph summary over the existing disasters
//  - the deterministic weather cycle + presentation guards
//  - the encounter director (warning -> active -> completed/expired),
//    which worldEvents.ts notices do not provide
//
// Canon held: disasters are telegraphed (watch/warning before harm) and
// survivable (shelter negates damage; exposed damage is capped well
// below lethal for a full-health player who seeks cover). Dark is a
// region / Darkness-spirit identity, never a domain; no event names a
// fifth domain. Hostiles are knocked down/driven off, never killed.
// Event rewards are local XP/cash only, never a paid balance.

import {
  DISASTERS, DISASTER_KINDS, disasterSnapshot,
  type DisasterKind, type DisasterState,
} from './worldAtmosphere';

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

// --- Disaster telegraph / survivability summary ---------------------------
// Reads the existing worldAtmosphere machine; adds the player-facing
// guarantee: harm only in 'active' while unsheltered, with watch+warning
// lead time always shown first.
export interface DisasterTelegraph {
  kind: DisasterKind;
  label: string;
  /** Seconds of watch+warning before any harm can occur. */
  telegraphSeconds: number;
  activeSeconds: number;
  /** Worst-case exposed damage over the whole active phase. */
  maxExposedDamage: number;
  shelterNegatesDamage: true;
  survivableFromFullHealth: boolean;
  advice: string;
}

/**
 * Survivability cap: exposed disaster harm never exceeds this rate, so
 * even standing in lava rain for its whole active phase (95s) cannot
 * down a full-health player. Shelter still negates damage entirely.
 * Wiring must route harm through disasterHarmPerSecond/travelConditionsAt
 * (which apply this cap), not read the raw atmosphere snapshot rate.
 */
export const DISASTER_DAMAGE_CAP_PER_SECOND = 0.9;

export function cappedDisasterDamagePerSecond(rawRate: number): number {
  return Math.min(Math.max(0, rawRate || 0), DISASTER_DAMAGE_CAP_PER_SECOND);
}

export function disasterTelegraph(kind: DisasterKind): DisasterTelegraph {
  const def = DISASTERS[kind];
  const maxExposedDamage = cappedDisasterDamagePerSecond(def.damagePerSecond)
    * def.activeSeconds;
  return {
    kind,
    label: def.label,
    telegraphSeconds: def.watchSeconds + def.warningSeconds,
    activeSeconds: def.activeSeconds,
    maxExposedDamage,
    shelterNegatesDamage: true,
    // Even standing exposed for the entire event cannot down a
    // full-health (100 HP) player; shelter removes damage entirely.
    survivableFromFullHealth: maxExposedDamage < 100,
    advice: def.shelterAdvice,
  };
}

export function allDisasterTelegraphs(): DisasterTelegraph[] {
  return DISASTER_KINDS.map((kind) => disasterTelegraph(kind));
}

/** Current harm rate from a disaster state; 0 unless active+unsheltered. */
export function disasterHarmPerSecond(
  state: DisasterState | null, sheltered: boolean,
): number {
  return cappedDisasterDamagePerSecond(
    disasterSnapshot(state, { sheltered }).damagePerSecond);
}

// --- Travel conditions (donor world-hazards.js) ---------------------------
export interface TravelHazardZone {
  id: string; regionId: string; label: string;
  center: { x: number; z: number }; radius: number;
  radiation: number; status: string;
}

export const TRAVEL_HAZARD_ZONES: readonly TravelHazardZone[] = Object.freeze([
  Object.freeze({
    id: 'relay-contamination-test-zone',
    regionId: 'legacy-prototype',
    label: 'CONTAMINATED RELAY APPROACH',
    center: Object.freeze({ x: 0, z: -63 }),
    radius: 11,
    radiation: 0.72,
    status: 'prototype',
  }),
]);

export interface ClimateInput {
  weather?: string; wind?: number; rain?: number; fog?: number;
  snow?: number; ash?: number;
}
export interface DisasterTravelInput {
  phase?: string; kind?: string | null; sheltered?: boolean;
  moveMultiplier?: number; staminaMultiplier?: number; visibility?: number;
  damagePerSecond?: number; contaminationPerSecond?: number;
}

export interface TravelConditions {
  weather: string;
  hazardZoneId: string | null;
  hazardLabel: string | null;
  radiation: number;
  protected: boolean;
  travelSpeedMultiplier: number;
  staminaCostMultiplier: number;
  visibilityMultiplier: number;
  disasterKind: string | null;
  disasterPhase: string;
  disasterSheltered: boolean;
  disasterDamagePerSecond: number;
  disasterContaminationPerSecond: number;
}

export function travelConditionsAt(
  position: { x: number; z: number },
  climate: ClimateInput = {},
  { regionId = 'legacy-prototype', protectiveFilter = false, disaster = null }: {
    regionId?: string; protectiveFilter?: boolean;
    disaster?: DisasterTravelInput | null;
  } = {},
): Readonly<TravelConditions> {
  const x = Number(position?.x);
  const z = Number(position?.z);
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    throw new TypeError('A finite travel position is required.');
  }
  const weather = ['clear', 'overcast', 'rain', 'fog', 'storm', 'snow', 'ashfall', 'petal']
    .includes(climate.weather ?? '') ? climate.weather as string : 'clear';
  const wind = clamp(Number.isFinite(climate.wind) ? climate.wind as number : 0, 0, 1);
  const rain = clamp(Number.isFinite(climate.rain) ? climate.rain as number : 0, 0, 1);
  const fog = clamp(Number.isFinite(climate.fog) ? climate.fog as number : 0, 0, 1);
  const zone = regionId === 'legacy-prototype'
    ? TRAVEL_HAZARD_ZONES.find(
      (candidate) => Math.hypot(x - candidate.center.x, z - candidate.center.z)
        <= candidate.radius) ?? null
    : null;
  const radiation = zone ? zone.radiation * (protectiveFilter ? 0.28 : 1) : 0;
  const stormPenalty = weather === 'storm' ? 0.22 : 0;
  const rainPenalty = rain * 0.1;
  const fogPenalty = fog * 0.12;
  const windPenalty = wind * (weather === 'storm' ? 0.08 : 0.025);
  const radiationPenalty = radiation * 0.08;
  const snowPenalty = clamp(Number.isFinite(climate.snow) ? climate.snow as number : 0, 0, 1) * 0.09;
  const ashPenalty = clamp(Number.isFinite(climate.ash) ? climate.ash as number : 0, 0, 1) * 0.05;
  const dis = disaster && disaster.phase && disaster.phase !== 'none' ? disaster : null;
  const disasterSpeed = dis ? clamp(dis.moveMultiplier ?? 1, 0.3, 1) : 1;
  const disasterStamina = dis ? clamp(dis.staminaMultiplier ?? 1, 1, 2.2) : 1;
  const travelSpeedMultiplier = clamp(
    (1 - stormPenalty - rainPenalty - fogPenalty - windPenalty
      - radiationPenalty - snowPenalty - ashPenalty) * disasterSpeed, 0.3, 1);
  const staminaCostMultiplier = (1 + stormPenalty * 1.4 + rainPenalty
    + radiationPenalty * 1.8 + snowPenalty) * disasterStamina;
  return Object.freeze({
    weather,
    hazardZoneId: zone?.id ?? null,
    hazardLabel: zone?.label ?? null,
    radiation,
    protected: protectiveFilter && radiation > 0,
    travelSpeedMultiplier,
    staminaCostMultiplier,
    visibilityMultiplier: clamp(
      (1 - fog * 0.62 - (weather === 'storm' ? 0.12 : 0))
        * (dis ? clamp(dis.visibility ?? 1, 0.15, 1) : 1), 0.15, 1),
    disasterKind: dis ? dis.kind ?? null : null,
    disasterPhase: dis ? dis.phase as string : 'none',
    disasterSheltered: dis ? dis.sheltered === true : false,
    disasterDamagePerSecond: dis
      ? cappedDisasterDamagePerSecond(dis.damagePerSecond ?? 0) : 0,
    disasterContaminationPerSecond: dis
      ? Math.max(0, dis.contaminationPerSecond ?? 0) : 0,
  });
}

// --- Radiation exposure ----------------------------------------------------
export interface RadiationSnapshot {
  exposure: number; warningShown: boolean; critical: boolean;
  warning?: boolean; damage?: boolean;
}
export interface RadiationExposureTracker {
  update(deltaSeconds: number, radiation: number, protectiveFilter?: boolean): Readonly<RadiationSnapshot>;
  addExposure(amount: number): Readonly<RadiationSnapshot>;
  snapshot(): Readonly<RadiationSnapshot>;
  reset(): Readonly<RadiationSnapshot>;
}

export function createRadiationExposureTracker(
  { warningAt = 8, criticalAt = 24 }: { warningAt?: number; criticalAt?: number } = {},
): RadiationExposureTracker {
  let exposure = 0;
  let warningShown = false;
  let damageClock = 0;
  const tracker: RadiationExposureTracker = {
    update(deltaSeconds, radiation, protectiveFilter = false) {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0 || deltaSeconds > 1
        || !Number.isFinite(radiation) || radiation < 0) {
        return tracker.snapshot();
      }
      const rate = protectiveFilter ? radiation * 0.22 : radiation;
      exposure = clamp(
        exposure + rate * deltaSeconds - (radiation === 0 ? 1.8 * deltaSeconds : 0), 0, 100);
      damageClock = radiation > 0 ? damageClock + deltaSeconds : 0;
      const damage = radiation > 0 && exposure >= criticalAt && damageClock >= 5;
      if (damage) damageClock = 0;
      const warning = exposure >= warningAt && !warningShown;
      if (warning) warningShown = true;
      return Object.freeze({ ...tracker.snapshot(), warning, damage });
    },
    addExposure(amount) {
      if (!Number.isFinite(amount) || amount <= 0) return tracker.snapshot();
      exposure = clamp(exposure + amount, 0, 100);
      const warning = exposure >= warningAt && !warningShown;
      if (warning) warningShown = true;
      return Object.freeze({ ...tracker.snapshot(), warning });
    },
    snapshot() {
      return Object.freeze({ exposure, warningShown, critical: exposure >= criticalAt });
    },
    reset() {
      exposure = 0;
      warningShown = false;
      damageClock = 0;
      return tracker.snapshot();
    },
  };
  return Object.freeze(tracker);
}

export interface RadiatedArchetype {
  id: string; name: string; variant: string; level: number; maxHp: number;
  reach: number; windup: number; cooldown: number; accuracy: number;
  visionRange: number; abilities: readonly string[];
  weaknesses: readonly string[]; loot: string; xp: number; cash: number;
}

export const RADIATED_ENEMY_ARCHETYPES: readonly RadiatedArchetype[] = Object.freeze([
  Object.freeze({
    id: 'glow-stalker', name: 'GLOW-STALKER', variant: 'radiated-stalker',
    level: 5, maxHp: 68, reach: 1.72, windup: 0.38, cooldown: 0.88,
    accuracy: 0.7, visionRange: 25,
    abilities: Object.freeze(['LUNGE', 'IRRADIATED CLAW']),
    weaknesses: Object.freeze(['Slow to recover after a lunge.', 'Bright core is exposed during recovery.']),
    loot: 'filter-coat', xp: 110, cash: 70,
  }),
  Object.freeze({
    id: 'rad-brute', name: 'RAD-BRUTE', variant: 'radiated-brute',
    level: 6, maxHp: 112, reach: 2.25, windup: 0.78, cooldown: 1.42,
    accuracy: 0.78, visionRange: 19,
    abilities: Object.freeze(['HEAVY IMPACT', 'CONTAMINATED SWEEP']),
    weaknesses: Object.freeze(['Large wind-up leaves it open.', 'Slow turning and pursuit.']),
    loot: 'reinforced-staff', xp: 160, cash: 90,
  }),
]);

// --- Deterministic climate cycle (donor world-climate.js) -----------------
// Presentation-only schedule; gameplay/saves must not depend on it.
export const WORLD_DAY_LENGTH_SECONDS = 12 * 60;
export const WORLD_START_HOUR = 8;

interface WeatherCycleEntry {
  type: string; duration: number; cloud: number; rain: number; fog: number;
  wind: number; snow: number; ash: number; leaves: number;
}
const WEATHER_CYCLE: readonly WeatherCycleEntry[] = Object.freeze([
  { type: 'clear', duration: 300, cloud: 0.08, rain: 0, fog: 0, wind: 0.12, snow: 0, ash: 0, leaves: 0.1 },
  { type: 'petal', duration: 180, cloud: 0.24, rain: 0, fog: 0.05, wind: 0.38, snow: 0, ash: 0, leaves: 0.85 },
  { type: 'overcast', duration: 240, cloud: 0.72, rain: 0, fog: 0.12, wind: 0.2, snow: 0, ash: 0, leaves: 0.14 },
  { type: 'rain', duration: 210, cloud: 0.9, rain: 0.72, fog: 0.22, wind: 0.48, snow: 0, ash: 0, leaves: 0.05 },
  { type: 'fog', duration: 180, cloud: 0.58, rain: 0, fog: 0.82, wind: 0.08, snow: 0, ash: 0, leaves: 0.04 },
  { type: 'snow', duration: 200, cloud: 0.8, rain: 0, fog: 0.3, wind: 0.34, snow: 0.85, ash: 0, leaves: 0 },
  { type: 'clear', duration: 300, cloud: 0.05, rain: 0, fog: 0, wind: 0.16, snow: 0, ash: 0, leaves: 0.12 },
  { type: 'ashfall', duration: 170, cloud: 0.66, rain: 0, fog: 0.34, wind: 0.42, snow: 0, ash: 0.85, leaves: 0.02 },
  { type: 'storm', duration: 180, cloud: 1, rain: 1, fog: 0.38, wind: 0.92, snow: 0, ash: 0, leaves: 0.3 },
].map((row) => Object.freeze(row)));

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

function weatherAt(seconds: number): Omit<WeatherCycleEntry, 'duration'> {
  const cycleLength = WEATHER_CYCLE.reduce((sum, entry) => sum + entry.duration, 0);
  let cursor = ((seconds % cycleLength) + cycleLength) % cycleLength;
  let index = 0;
  while (cursor >= WEATHER_CYCLE[index].duration) {
    cursor -= WEATHER_CYCLE[index].duration;
    index += 1;
  }
  const current = WEATHER_CYCLE[index];
  const next = WEATHER_CYCLE[(index + 1) % WEATHER_CYCLE.length];
  const fade = clamp((cursor - (current.duration - 28)) / 28, 0, 1);
  const blend = smoothstep(0, 1, fade);
  const mix = (key: 'cloud' | 'rain' | 'fog' | 'wind' | 'snow' | 'ash' | 'leaves'): number =>
    current[key] + (next[key] - current[key]) * blend;
  return {
    type: current.type, cloud: mix('cloud'), rain: mix('rain'), fog: mix('fog'),
    wind: mix('wind'), snow: mix('snow'), ash: mix('ash'), leaves: mix('leaves'),
  };
}

export interface WorldClimate {
  elapsedSeconds: number; hour: number; hourLabel: string;
  daylight: number; sunAltitude: number;
  cloud: number; rain: number; fog: number; wind: number;
  snow: number; ash: number; leaves: number;
  weather: string; stars: number;
}

export function worldClimateAt(
  elapsedSeconds: number,
  { dayLengthSeconds = WORLD_DAY_LENGTH_SECONDS, startHour = WORLD_START_HOUR }: {
    dayLengthSeconds?: number; startHour?: number;
  } = {},
): Readonly<WorldClimate> {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
    throw new TypeError('Elapsed world time must be non-negative.');
  }
  if (!Number.isFinite(dayLengthSeconds) || dayLengthSeconds < 120) {
    throw new TypeError('World day length must be at least 120 seconds.');
  }
  if (!Number.isFinite(startHour) || startHour < 0 || startHour >= 24) {
    throw new TypeError('Start hour must be between 0 and 24.');
  }
  const hour = (startHour + elapsedSeconds / dayLengthSeconds * 24) % 24;
  const daylight = smoothstep(5.2, 7.2, hour) * (1 - smoothstep(18.1, 20.1, hour));
  const sunAngle = (hour - 6) / 12 * Math.PI;
  const weather = weatherAt(elapsedSeconds);
  return Object.freeze({
    elapsedSeconds,
    hour,
    hourLabel: `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`,
    daylight,
    sunAltitude: Math.sin(sunAngle),
    cloud: weather.cloud, rain: weather.rain, fog: weather.fog,
    wind: weather.wind, snow: weather.snow, ash: weather.ash,
    leaves: weather.leaves,
    weather: weather.type,
    stars: 1 - daylight,
  });
}

export function createWorldClimate(options: {
  dayLengthSeconds?: number; startHour?: number;
} = {}): Readonly<{
  update(deltaSeconds: number): Readonly<WorldClimate>;
  snapshot(): Readonly<WorldClimate>;
  reset(): Readonly<WorldClimate>;
}> {
  let elapsedSeconds = 0;
  return Object.freeze({
    update(deltaSeconds: number) {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
        return worldClimateAt(elapsedSeconds, options);
      }
      elapsedSeconds += Math.min(deltaSeconds, 0.25);
      return worldClimateAt(elapsedSeconds, options);
    },
    snapshot() { return worldClimateAt(elapsedSeconds, options); },
    reset() {
      elapsedSeconds = 0;
      return worldClimateAt(elapsedSeconds, options);
    },
  });
}

// Presentation layer over the raw climate: turning weather effects off
// never changes game rules. Reduced motion freezes particles and kills
// the storm flash; data-saver/2G/performance quality reduce particle load.
const FIXED_DAY_NIGHT: Record<string, { hour: number; daylight: number; sunAltitude: number }> = Object.freeze({
  day: Object.freeze({ hour: 10, daylight: 1, sunAltitude: 0.85 }),
  dusk: Object.freeze({ hour: 18.7, daylight: 0.32, sunAltitude: 0.12 }),
  night: Object.freeze({ hour: 23, daylight: 0, sunAltitude: -0.4 }),
});

export function climatePresentation(
  climate: WorldClimate,
  {
    dayNight = 'cycle', weatherEffects = 'auto', reducedMotion = false,
    saveData = false, effectiveType = '', quality = 'balanced',
  }: {
    dayNight?: string; weatherEffects?: string; reducedMotion?: boolean;
    saveData?: boolean; effectiveType?: string; quality?: string;
  } = {},
): Readonly<{
  hour: number; hourLabel: string; daylight: number; sunAltitude: number;
  cloud: number; rain: number; fog: number; snow: number; ash: number;
  leaves: number; wind: number; weather: string; weatherMode: string;
  dayNightMode: string; rainVisible: boolean; rainOpacity: number;
  mistVisible: boolean; mistOpacity: number; particleScale: number;
  animateParticles: boolean; stormFlash: boolean; skyBlendRate: number;
}> {
  const fixed = FIXED_DAY_NIGHT[dayNight] ?? null;
  const hour = fixed ? fixed.hour : climate.hour;
  const daylight = fixed ? fixed.daylight : climate.daylight;
  const slowConnection = saveData === true || /(^|-)2g$/.test(String(effectiveType));
  const mode = weatherEffects === 'off' ? 'off'
    : weatherEffects === 'reduced'
      || (weatherEffects !== 'full' && (slowConnection || quality === 'performance'))
      ? 'reduced' : 'full';
  const scale = mode === 'off' ? 0 : mode === 'reduced' ? 0.4 : 1;
  const rain = mode === 'off' ? 0 : climate.rain * (mode === 'reduced' ? 0.45 : 1);
  const channel = (v: number): number =>
    (mode === 'off' ? 0 : (v || 0) * (mode === 'reduced' ? 0.5 : 1));
  const fog = mode === 'off' ? 0 : climate.fog * (mode === 'reduced' ? 0.55 : 1);
  const cloud = mode === 'off' ? 0.08 : climate.cloud * (mode === 'reduced' ? 0.75 : 1);
  const particleScale = reducedMotion ? Math.min(scale, 0.3) : scale;
  return Object.freeze({
    hour,
    hourLabel: `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`,
    daylight,
    sunAltitude: fixed ? fixed.sunAltitude : climate.sunAltitude,
    cloud, rain, fog,
    snow: channel(climate.snow), ash: channel(climate.ash),
    leaves: channel(climate.leaves),
    wind: mode === 'off' ? 0.12 : climate.wind,
    weather: mode === 'off' ? 'clear' : climate.weather,
    weatherMode: mode,
    dayNightMode: fixed ? dayNight : 'cycle',
    rainVisible: rain > 0.08 && particleScale > 0,
    rainOpacity: 0.24 + rain * 0.42,
    mistVisible: fog > 0.16 && particleScale > 0,
    mistOpacity: Math.min(0.5, fog * 0.55) * (reducedMotion ? 0.7 : 1),
    particleScale,
    animateParticles: !reducedMotion && particleScale > 0,
    stormFlash: !reducedMotion && mode === 'full' && climate.weather === 'storm',
    skyBlendRate: reducedMotion ? 12 : 1.8,
  });
}

// --- Dynamic world-event director (donor world-events.js) -----------------
// Deterministic rotation seeded by UTC day + zone; events only run in the
// wilds, announce with a warning phase first (never an unfair instant
// ambush), and resolve from real gameplay evidence. The director grants
// nothing; the game awards local XP/cash on a 'completed' transition.
export interface DirectorWorldEvent {
  id: string; title: string; kicker: string; warning: string;
  objective: string; requiredKnockdowns: number; durationMs: number;
  rewardXp: number; rewardCash: number;
}

export const DIRECTOR_WORLD_EVENTS: readonly DirectorWorldEvent[] = Object.freeze([
  Object.freeze({ id: 'raider-ambush', title: 'Raider Ambush', kicker: 'WORLD EVENT', warning: 'Movement in the treeline — raiders are closing in.', objective: 'Defeat the ambush party', requiredKnockdowns: 3, durationMs: 180000, rewardXp: 90, rewardCash: 60 }),
  Object.freeze({ id: 'tower-surge', title: 'Tower Surge', kicker: 'WORLD EVENT', warning: 'The tower hums — the surge is drawing hostiles.', objective: 'Hold the approach until the surge passes', requiredKnockdowns: 2, durationMs: 150000, rewardXp: 70, rewardCash: 40 }),
  Object.freeze({ id: 'supply-raid', title: 'Supply Raid', kicker: 'WORLD EVENT', warning: 'Scavengers are stripping a supply cache nearby.', objective: 'Drive off the scavengers', requiredKnockdowns: 2, durationMs: 150000, rewardXp: 60, rewardCash: 70 }),
  Object.freeze({ id: 'storm-front', title: 'Storm Front', kicker: 'WORLD EVENT', warning: 'A storm front rolls over the wilds — visibility will drop.', objective: 'Weather the front and clear nearby hostiles', requiredKnockdowns: 1, durationMs: 120000, rewardXp: 40, rewardCash: 25 }),
]);

export const WORLD_EVENT_WARNING_MS = 15000;
export const WORLD_EVENT_COOLDOWN_MS = 240000;

function hashSeed(text: string): number {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0) as number;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function directorWorldEventFor(
  dayKey: string, zone: string, slot = 0,
): DirectorWorldEvent {
  const seed = hashSeed(`${dayKey}|${zone}|${slot}`);
  return DIRECTOR_WORLD_EVENTS[seed % DIRECTOR_WORLD_EVENTS.length];
}

export type DirectorPhase = 'idle' | 'warning' | 'active' | 'cooldown';
export interface DirectorSnapshot {
  phase: DirectorPhase;
  event: Readonly<Partial<DirectorWorldEvent> & { id: string; title: string }> | null;
  msRemaining?: number;
  completedCount: number;
}
export interface DirectorUpdate extends DirectorSnapshot {
  transition: 'warning' | 'active' | 'completed' | 'expired' | null;
}

export interface WorldEventDirector {
  update(ctx?: {
    now?: number; zone?: string; playing?: boolean;
    dayKey?: string; defeatedCount?: number;
  }): DirectorUpdate;
  snapshot(now?: number): DirectorSnapshot;
  reset(): void;
}

export function createWorldEventDirector(
  { warningMs = WORLD_EVENT_WARNING_MS, cooldownMs = WORLD_EVENT_COOLDOWN_MS }: {
    warningMs?: number; cooldownMs?: number;
  } = {},
): WorldEventDirector {
  let phase: DirectorPhase = 'idle';
  let event: DirectorWorldEvent | null = null;
  let phaseUntil = 0;
  let slot = 0;
  let knockdownsAtStart = 0;
  let completedCount = 0;

  function snapshot(now: number): DirectorSnapshot {
    if (!event || phase === 'idle' || phase === 'cooldown') {
      return Object.freeze({ phase, event: null, completedCount });
    }
    return Object.freeze({
      phase,
      event: Object.freeze({
        id: event.id, title: event.title, kicker: event.kicker,
        warning: event.warning, objective: event.objective,
        requiredKnockdowns: event.requiredKnockdowns,
        rewardXp: event.rewardXp, rewardCash: event.rewardCash,
      }),
      msRemaining: Math.max(0, phaseUntil - now),
      completedCount,
    });
  }

  return Object.freeze({
    update(ctx: Parameters<WorldEventDirector['update']>[0] = {}): DirectorUpdate {
      const now = Number(ctx.now);
      if (!Number.isFinite(now)) return { transition: null, ...snapshot(0) };
      const eligible = ctx.playing === true && ctx.zone === 'wilds';
      const defeated = Math.max(0, Math.floor(Number(ctx.defeatedCount) || 0));
      let transition: DirectorUpdate['transition'] = null;

      if (phase === 'idle') {
        if (eligible) {
          event = directorWorldEventFor(
            ctx.dayKey ?? new Date(now).toISOString().slice(0, 10), ctx.zone as string, slot);
          phase = 'warning';
          phaseUntil = now + warningMs;
          transition = 'warning';
        }
      } else if (phase === 'warning') {
        if (!eligible) { phase = 'idle'; event = null; }
        else if (now >= phaseUntil && event) {
          phase = 'active';
          phaseUntil = now + event.durationMs;
          knockdownsAtStart = defeated;
          transition = 'active';
        }
      } else if (phase === 'active' && event) {
        if (defeated - knockdownsAtStart >= event.requiredKnockdowns) {
          transition = 'completed';
          completedCount += 1;
          phase = 'cooldown';
          phaseUntil = now + cooldownMs;
          slot += 1;
        } else if (now >= phaseUntil || !eligible) {
          transition = 'expired';
          phase = 'cooldown';
          phaseUntil = now + cooldownMs;
          slot += 1;
        }
      } else if (phase === 'cooldown' && now >= phaseUntil) {
        phase = 'idle';
        event = null;
      }
      const snap = snapshot(now);
      // On completion/expiry the snapshot hides the event; surface it once
      // so the caller can award/announce exactly once.
      return {
        transition, ...snap,
        ...((transition === 'completed' || transition === 'expired') && event
          ? { event: Object.freeze({ id: event.id, title: event.title, rewardXp: event.rewardXp, rewardCash: event.rewardCash }) }
          : {}),
      };
    },
    snapshot(now = 0) { return snapshot(now); },
    reset() {
      phase = 'idle'; event = null; phaseUntil = 0;
      slot = 0; knockdownsAtStart = 0; completedCount = 0;
    },
  });
}

export function worldEventBannerModel(snap: DirectorSnapshot | null | undefined): Readonly<{
  kind: string; kicker: string; title: string; sub: string;
}> | null {
  if (!snap?.event || (snap.phase !== 'warning' && snap.phase !== 'active')) return null;
  const seconds = Math.ceil((snap.msRemaining ?? 0) / 1000);
  return Object.freeze({
    kind: snap.phase,
    kicker: snap.event.kicker ?? 'WORLD EVENT',
    title: snap.event.title,
    sub: snap.phase === 'warning'
      ? `${snap.event.warning} (${seconds}s)`
      : `${snap.event.objective} · ${seconds}s`,
  });
}

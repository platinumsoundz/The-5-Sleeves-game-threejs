// Hunger, thirst and scent — shared survival design, identical in the
// 3D game (src/game/survival.ts) and the 3D game (src/survival.js):
// same seed, same items, same rates, same source layout. Keep the two
// modules in step; the pinned seed values in the tests/check script fail
// if they drift.
//
// Canon guards: food, water and scent are ordinary field survival. No
// item grants a Sleeve or a domain; the four domains stay Wind, Water,
// Earth and Fire, Dark is a region / Darkness-spirit identity (never a
// domain), and Cipher is never an item, source or scent effect.


export interface SurvivalItem {
  id: string; name: string; kind: 'food' | 'drink' | 'utility'; glyph: string;
  hunger: number; thirst: number; maskSeconds: number;
  priceScrap: number; priceShards: number; description: string;
}
export interface SurvivalSource {
  id: string; kind: 'well' | 'pond' | 'spring' | 'forage'; label: string;
  region: string; u: number; v: number; radius: number;
  respawnSeconds: number; yieldItem: string; yieldCount: number; drinkThirst: number;
}
export interface MappedSurvivalSource extends SurvivalSource {
  x: number; z: number; radiusMetres: number;
}
export interface ScentPoint { x: number; z: number; age: number; strength: number }
export interface SurvivalState {
  hunger: number; thirst: number; items: Record<string, number>;
  scentMaskSeconds: number; cooldowns: Record<string, number>;
  elapsed: number; trail: ScentPoint[];
}
export interface WindState {
  x: number; z: number; angle: number; strength: number;
  compass: string; weather: string;
}
export interface SurvivalBounds { minX: number; maxX: number; minZ: number; maxZ: number }

export const SURVIVAL_SEED = 20261214;
export const SURVIVAL_MAX = 100;
export const SURVIVAL_START = 85;
export const MAX_SURVIVAL_ITEMS = 99;
export const SCENT_TRAIL_MAX_POINTS = 40;
export const SCENT_TRAIL_LIFE_SECONDS = 90;

// priceScrap is the 3D game's in-game cash price, priceShards the
// Three.js game's in-game Shard price. Both are earned in play only and
// never convert to credits, real money or any paid balance.
export const SURVIVAL_ITEMS: readonly SurvivalItem[] = Object.freeze([
  Object.freeze({
    id: 'forage-berries', name: 'Forage Berries', kind: 'food', glyph: '●',
    hunger: 22, thirst: 4, maskSeconds: 0, priceScrap: 12, priceShards: 1,
    description: 'Roadside berries, picked clean. A small meal that also wets the mouth.'
  }),
  Object.freeze({
    id: 'trail-rations', name: 'Trail Rations', kind: 'food', glyph: '▣',
    hunger: 48, thirst: 0, maskSeconds: 0, priceScrap: 30, priceShards: 1,
    description: 'Counted, wrapped and honest. The standard road meal.'
  }),
  Object.freeze({
    id: 'hearty-stew', name: 'Hearty Stew', kind: 'food', glyph: '◍',
    hunger: 82, thirst: 14, maskSeconds: 0, priceScrap: 60, priceShards: 2,
    description: 'A sealed settlement stew. Fills you properly — and smells like it, briefly.'
  }),
  Object.freeze({
    id: 'water-flask', name: 'Water Flask', kind: 'drink', glyph: '◆',
    hunger: 0, thirst: 52, maskSeconds: 0, priceScrap: 15, priceShards: 1,
    description: 'A filled field flask. Refill it free at any well, pond or spring.'
  }),
  Object.freeze({
    id: 'spring-water', name: 'Sealed Spring Water', kind: 'drink', glyph: '◇',
    hunger: 0, thirst: 88, maskSeconds: 0, priceScrap: 45, priceShards: 2,
    description: 'Settlement-sealed spring water. One bottle, most of a day’s thirst.'
  }),
  Object.freeze({
    id: 'herb-scent-mask', name: 'Herb Scent Mask', kind: 'utility', glyph: '❀',
    hunger: 0, thirst: 0, maskSeconds: 180, priceScrap: 50, priceShards: 2,
    description: 'Crushed roadside herbs rubbed into cloth. Masks your scent for 3 minutes.'
  })
]);

const ITEM_BY_ID = new Map<string, SurvivalItem>(SURVIVAL_ITEMS.map((item) => [item.id, item]));
export function survivalItemById(id: string): SurvivalItem | null {
  return ITEM_BY_ID.get(id) || null;
}

export const STARTING_SURVIVAL_ITEMS: Readonly<Record<string, number>> = Object.freeze({
  'trail-rations': 2, 'water-flask': 2
});

// Deterministic PRNG (mulberry32) so both games seed the same layout.
export function survivalRng(seed: number = SURVIVAL_SEED): () => number {
  let state = (Number(seed) >>> 0) || SURVIVAL_SEED;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Source layout in normalised disc space (u east, v south, -1..1) so
// each game maps the identical seeded layout onto its own playable
// bounds. Regions follow Blueprint A: centre plus the Wind, Water,
// Earth and Fire spokes and the Dark region (not a domain).
const REGION_ANCHORS = Object.freeze([
  Object.freeze({ region: 'centre', label: 'Centre', u: 0, v: 0.6 }),
  Object.freeze({ region: 'wind', label: 'Wind', u: 0, v: -0.55 }),
  Object.freeze({ region: 'water', label: 'Water', u: 0.58, v: -0.18 }),
  Object.freeze({ region: 'earth', label: 'Earth', u: 0.36, v: 0.46 }),
  Object.freeze({ region: 'fire', label: 'Fire', u: -0.36, v: 0.46 }),
  Object.freeze({ region: 'dark', label: 'Dark', u: -0.58, v: -0.18 })
]);

const WATER_KINDS: Readonly<Record<string, SurvivalSource['kind']>> = Object.freeze({
  centre: 'well', wind: 'well', water: 'pond',
  earth: 'well', fire: 'spring', dark: 'pond'
});

export function generateSurvivalSources(seed: number = SURVIVAL_SEED): readonly SurvivalSource[] {
  const random = survivalRng(seed);
  const sources: SurvivalSource[] = [];
  for (const anchor of REGION_ANCHORS) {
    const jitter = () => (random() * 2 - 1) * 0.13;
    const waterKind = WATER_KINDS[anchor.region];
    sources.push(Object.freeze({
      id: `${anchor.region}-${waterKind}`,
      kind: waterKind,
      label: `${anchor.label} ${waterKind === 'well' ? 'Well' : waterKind === 'pond' ? 'Pond' : 'Spring'}`,
      region: anchor.region,
      u: anchor.u + jitter(), v: anchor.v + jitter(),
      radius: 0.05, respawnSeconds: 180,
      yieldItem: 'water-flask', yieldCount: 1, drinkThirst: 55
    }));
    for (let index = 0; index < 2; index += 1) {
      const berries = random() < 0.65;
      sources.push(Object.freeze({
        id: `${anchor.region}-forage-${index + 1}`,
        kind: 'forage',
        label: `${anchor.label} Forage`,
        region: anchor.region,
        u: anchor.u + jitter() * 1.6, v: anchor.v + jitter() * 1.6,
        radius: 0.045, respawnSeconds: 240,
        yieldItem: berries ? 'forage-berries' : 'herb-scent-mask',
        yieldCount: berries ? 2 : 1, drinkThirst: 0
      }));
    }
  }
  return Object.freeze(sources);
}

export const SURVIVAL_SOURCES: readonly SurvivalSource[] = generateSurvivalSources();
const SOURCE_BY_ID = new Map<string, SurvivalSource>(SURVIVAL_SOURCES.map((source) => [source.id, source]));
export function survivalSourceById(id: string): SurvivalSource | null {
  return SOURCE_BY_ID.get(id) || null;
}

// Map a normalised source onto a game's local playable bounds.
export function mapSurvivalSource(source: SurvivalSource, bounds: SurvivalBounds): MappedSurvivalSource {
  const { minX, maxX, minZ, maxZ } = bounds;
  const x = minX + ((source.u + 1) / 2) * (maxX - minX);
  const z = minZ + ((source.v + 1) / 2) * (maxZ - minZ);
  const scale = ((maxX - minX) + (maxZ - minZ)) / 4;
  return { ...source, x, z, radiusMetres: Math.max(2.2, source.radius * scale) };
}

export function emptySurvival(): SurvivalState {
  return {
    hunger: SURVIVAL_START,
    thirst: SURVIVAL_START,
    items: { ...STARTING_SURVIVAL_ITEMS },
    scentMaskSeconds: 0,
    cooldowns: {},
    elapsed: 0,
    trail: []
  };
}

const clampMeter = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.max(0, Math.min(SURVIVAL_MAX, number))
    : SURVIVAL_START;
};

export function sanitizeSurvival(raw: unknown): SurvivalState {
  const state = emptySurvival();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  const record = raw as Record<string, unknown>;
  state.hunger = clampMeter(record.hunger);
  state.thirst = clampMeter(record.thirst);
  state.items = {};
  if (record.items && typeof record.items === 'object' && !Array.isArray(record.items)) {
    const rawItems = record.items as Record<string, unknown>;
    for (const item of SURVIVAL_ITEMS) {
      const count = Math.floor(Number(rawItems[item.id]));
      if (Number.isFinite(count) && count > 0) {
        state.items[item.id] = Math.min(MAX_SURVIVAL_ITEMS, count);
      }
    }
  }
  const mask = Number(record.scentMaskSeconds);
  state.scentMaskSeconds = Number.isFinite(mask)
    ? Math.max(0, Math.min(600, mask)) : 0;
  state.cooldowns = {};
  if (record.cooldowns && typeof record.cooldowns === 'object' && !Array.isArray(record.cooldowns)) {
    const rawCooldowns = record.cooldowns as Record<string, unknown>;
    for (const source of SURVIVAL_SOURCES) {
      const left = Number(rawCooldowns[source.id]);
      if (Number.isFinite(left) && left > 0) {
        state.cooldowns[source.id] = Math.min(source.respawnSeconds, left);
      }
    }
  }
  const elapsed = Number(record.elapsed);
  state.elapsed = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0;
  // The scent trail is transient field state, never persisted.
  state.trail = [];
  return state;
}

// Persisted shape: meters, carried food/water, mask time, source
// cooldowns and the survival clock. No trail, no forged extras.
export function survivalSnapshot(state: SurvivalState): Omit<SurvivalState, 'trail'> {
  const safe = sanitizeSurvival(state);
  return {
    hunger: safe.hunger,
    thirst: safe.thirst,
    items: safe.items,
    scentMaskSeconds: safe.scentMaskSeconds,
    cooldowns: safe.cooldowns,
    elapsed: safe.elapsed
  };
}

export function addSurvivalItem(state: SurvivalState, id: string, count = 1): number {
  if (!survivalItemById(id)) return 0;
  const amount = Math.max(0, Math.floor(Number(count) || 0));
  // Forged over-cap counts clamp to the cap instead of shrinking.
  const current = Math.min(MAX_SURVIVAL_ITEMS,
    Math.max(0, Math.floor(Number(state.items[id])) || 0));
  const next = Math.min(MAX_SURVIVAL_ITEMS, current + amount);
  if (next > 0) state.items[id] = next;
  return next - current;
}

export function consumeSurvivalItem(state: SurvivalState, id: string) {
  const item = survivalItemById(id);
  if (!item || !(state.items[id] > 0)) {
    return { used: false, reason: 'none-carried', item };
  }
  const hungerGain = Math.min(item.hunger, SURVIVAL_MAX - state.hunger);
  const thirstGain = Math.min(item.thirst, SURVIVAL_MAX - state.thirst);
  if (item.kind !== 'utility' && hungerGain <= 0 && thirstGain <= 0) {
    return { used: false, reason: 'already-full', item };
  }
  // Same no-waste rule for the scent mask (3D parity): re-applying
  // while the mask already lasts at least as long would consume it
  // for zero gain.
  if (item.maskSeconds > 0 && state.scentMaskSeconds >= item.maskSeconds) {
    return { used: false, reason: 'already-masked', item };
  }
  state.items[id] -= 1;
  if (state.items[id] <= 0) delete state.items[id];
  state.hunger = clampMeter(state.hunger + item.hunger);
  state.thirst = clampMeter(state.thirst + item.thirst);
  if (item.maskSeconds > 0) {
    state.scentMaskSeconds = Math.max(state.scentMaskSeconds, item.maskSeconds);
  }
  return { used: true, item, hungerGain, thirstGain };
}

// What a harvest would grant right now, without mutating anything —
// prompts mirror this so they never offer a zero-gain harvest.
export function survivalHarvestPreview(state: SurvivalState, sourceId: string) {
  const source = survivalSourceById(sourceId);
  if (!source) return null;
  const carried = Math.min(MAX_SURVIVAL_ITEMS,
    Math.max(0, Math.floor(Number(state.items?.[source.yieldItem])) || 0));
  const room = Math.max(0, MAX_SURVIVAL_ITEMS - carried);
  const added = Math.min(source.yieldCount, room);
  const thirstGain = Math.min(source.drinkThirst,
    SURVIVAL_MAX - clampMeter(state.thirst));
  return Object.freeze({
    source, item: survivalItemById(source.yieldItem), carried, room,
    added, thirstGain, wouldGain: added > 0 || thirstGain > 0
  });
}

// Harvest a forage node or drink/refill at a well, pond or spring.
// Cooldowns are remaining seconds, ticked down by tickSurvival, so a
// saved cooldown resumes exactly where it left off.
export function harvestSurvivalSource(state: SurvivalState, sourceId: string) {
  const source = survivalSourceById(sourceId);
  if (!source) return { harvested: false, reason: 'unknown-source', source: null };
  const left = state.cooldowns[source.id] || 0;
  if (left > 0) {
    return { harvested: false, reason: 'regrowing', source, cooldownSeconds: left };
  }
  // No-waste rule (3D parity): yield at the carry cap AND no thirst
  // to gain means harvesting could only start the regrow/settling
  // cooldown for zero gain — refuse first, source left ready. Room
  // for the item alone, or thirst alone, still harvests.
  const preview = survivalHarvestPreview(state, sourceId)!;
  if (!preview.wouldGain) {
    return {
      harvested: false, reason: 'bag-full', source, item: preview.item,
      added: 0, thirstGain: 0, cooldownSeconds: 0,
      message: `Nothing to gain here — ${preview.item!.name} is at `
        + `${MAX_SURVIVAL_ITEMS}/${MAX_SURVIVAL_ITEMS}`
        + `${source.drinkThirst > 0 ? ' and your thirst is full' : ''}. `
        + 'Use or sell some first; the source is left untouched.'
    };
  }
  const added = addSurvivalItem(state, source.yieldItem, source.yieldCount);
  const thirstGain = preview.thirstGain;
  state.thirst = clampMeter(state.thirst + source.drinkThirst);
  state.cooldowns[source.id] = source.respawnSeconds;
  return {
    harvested: true, source, item: survivalItemById(source.yieldItem),
    added, thirstGain
  };
}

export function nearestSurvivalSource(
  state: SurvivalState,
  position: { x: number; z: number } | null | undefined,
  bounds: SurvivalBounds,
  maxDistance = Infinity,
): (MappedSurvivalSource & { distance: number; cooldownSeconds: number }) | null {
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return null;
  let nearest: (MappedSurvivalSource & { distance: number; cooldownSeconds: number }) | null = null;
  for (const source of SURVIVAL_SOURCES) {
    const mapped = mapSurvivalSource(source, bounds);
    const distance = Math.hypot(position.x - mapped.x, position.z - mapped.z);
    const limit = Math.min(mapped.radiusMetres,
      Number.isFinite(maxDistance) ? maxDistance : mapped.radiusMetres);
    if (distance <= limit && (!nearest || distance < nearest.distance)) {
      nearest = {
        ...mapped, distance,
        cooldownSeconds: state.cooldowns[source.id] || 0
      };
    }
  }
  return nearest;
}

const WEATHER_WIND: Readonly<Record<string, number>> = Object.freeze({
  clear: 0.18, petal: 0.4, overcast: 0.25, rain: 0.5, fog: 0.08,
  snow: 0.35, ashfall: 0.45, 'ash-storm': 0.45, storm: 0.95
});

// How well scent carries in each weather: rain, snow, ash and storm
// wash/disperse it; fog barely touches scent (unlike vision).
const WEATHER_SCENT: Readonly<Record<string, number>> = Object.freeze({
  clear: 1, petal: 0.9, overcast: 0.95, rain: 0.55, fog: 1.05,
  snow: 0.65, ashfall: 0.6, 'ash-storm': 0.6, storm: 0.4
});

export function weatherScentFactor(weather: string): number {
  return WEATHER_SCENT[weather] ?? 1;
}

const COMPASS = Object.freeze(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);

// Deterministic wind: direction rotates slowly from the shared seed
// phase, strength follows the weather (or a caller-supplied intensity
// such as the 3D climate snapshot's wind channel). The vector points
// where the wind blows *toward*: scent travels downwind along it.
export function windAt(elapsedSeconds: number, weather = 'clear', intensity: number | null = null): WindState {
  const elapsed = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const supplied = intensity !== null && Number.isFinite(intensity) ? intensity : null;
  const base = supplied !== null
    ? Math.max(0, Math.min(1, supplied))
    : (WEATHER_WIND[weather] ?? 0.18);
  const gust = 0.85 + 0.15 * Math.sin(elapsed * 0.11 + SURVIVAL_SEED % 7);
  const strength = Math.max(0, Math.min(1, base * gust));
  // Angle in x/z plane: 0 blows toward +z (south), PI toward -z (north).
  const angle = (SURVIVAL_SEED % 628) / 100 + elapsed * 0.004;
  const x = Math.sin(angle);
  const z = Math.cos(angle);
  const bearing = Math.atan2(x, -z);
  const compass = COMPASS[((Math.round(bearing / (Math.PI / 4)) % 8) + 8) % 8];
  return Object.freeze({ x, z, angle, strength, compass, weather });
}

function meterTier(value: number): 'ok' | 'low' | 'critical' | 'empty' {
  if (value <= 0) return 'empty';
  if (value <= 15) return 'critical';
  if (value <= 35) return 'low';
  return 'ok';
}

const TIER_SPEED: Readonly<Record<string, number>> = Object.freeze({ ok: 1, low: 0.94, critical: 0.85, empty: 0.72 });
const TIER_STAMINA: Readonly<Record<string, number>> = Object.freeze({ ok: 1, low: 0.8, critical: 0.55, empty: 0.35 });
const TIER_ATTACK: Readonly<Record<string, number>> = Object.freeze({ ok: 1, low: 0.95, critical: 0.88, empty: 0.78 });

// Debuffs are multipliers the host applies to movement, stamina regen
// and outgoing damage, plus a slow HP drain only at a fully empty
// meter. Hosts floor HP at 1: hunger/thirst weaken, they never kill
// outright in a sparring/story game.
export function survivalDebuffs(state: SurvivalState) {
  const hungerTier = meterTier(state.hunger);
  const thirstTier = meterTier(state.thirst);
  return Object.freeze({
    hungerTier,
    thirstTier,
    speedMultiplier: Math.max(0.55,
      TIER_SPEED[hungerTier] * TIER_SPEED[thirstTier]),
    staminaRegenMultiplier: Math.max(0.2,
      TIER_STAMINA[hungerTier] * TIER_STAMINA[thirstTier]),
    attackMultiplier: Math.max(0.6,
      TIER_ATTACK[hungerTier] * TIER_ATTACK[thirstTier]),
    hpDrainPerSecond: (hungerTier === 'empty' ? 0.35 : 0)
      + (thirstTier === 'empty' ? 0.5 : 0),
    label: hungerTier === 'empty' ? 'Starving'
      : thirstTier === 'empty' ? 'Dehydrated'
        : hungerTier === 'critical' ? 'Very hungry'
          : thirstTier === 'critical' ? 'Very thirsty'
            : hungerTier === 'low' ? 'Hungry'
              : thirstTier === 'low' ? 'Thirsty' : ''
  });
}

// How strongly the player smells right now, 0..1 before weather/wind.
// Sprinting and fighting carry further; carried cooked food adds a
// little; a herb mask cuts it hard.
export function playerScentStrength(state: SurvivalState, activity = 0): number {
  const effort = Math.max(0, Math.min(1, Number(activity) || 0));
  let strength = 0.45 + 0.55 * effort;
  if ((state.items['hearty-stew'] || 0) > 0
    || (state.items['trail-rations'] || 0) > 0) strength += 0.08;
  if (state.scentMaskSeconds > 0) strength *= 0.3;
  return Math.max(0, Math.min(1, strength));
}

export function scentHudModel(
  state: SurvivalState,
  { activity = 0, weather = 'clear', wind = null }: {
    activity?: number; weather?: string; wind?: WindState | null;
  } = {},
) {
  const strength = playerScentStrength(state, activity) * weatherScentFactor(weather);
  const level = state.scentMaskSeconds > 0 ? 'masked'
    : strength >= 0.75 ? 'strong'
      : strength >= 0.45 ? 'noticeable' : 'faint';
  return Object.freeze({
    strength,
    level,
    masked: state.scentMaskSeconds > 0,
    maskSeconds: Math.ceil(state.scentMaskSeconds),
    windCompass: wind?.compass || '',
    windStrength: wind?.strength ?? 0,
    label: `Scent ${level}${wind?.compass ? ` · wind → ${wind.compass}` : ''}`
  });
}

// Drop a scent point. Hosts call this when the player has moved a few
// metres or a second or so has passed, so the trail reads as a path an
// enemy can follow back, not a dot cloud.
export function emitScentTrail(
  state: SurvivalState,
  position: { x: number; z: number } | null | undefined,
  activity = 0,
): ScentPoint | null {
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) {
    return null;
  }
  const point = {
    x: position.x, z: position.z, age: 0,
    strength: playerScentStrength(state, activity)
  };
  state.trail.push(point);
  while (state.trail.length > SCENT_TRAIL_MAX_POINTS) state.trail.shift();
  return point;
}

// Advance depletion, cooldowns, mask and trail decay/drift. Activity
// is 0 idle, ~0.35 walking, 1 sprinting/fighting. Safe ground
// (settlement/sanctuary) slows depletion so hubs never punish resting.
export function tickSurvival(
  state: SurvivalState,
  dt: number,
  { activity = 0, weather = 'clear', safe = false, wind = null }: {
    activity?: number; weather?: string; safe?: boolean; wind?: WindState | null;
  } = {},
) {
  const step = Number.isFinite(dt) ? Math.max(0, Math.min(5, dt)) : 0;
  if (step <= 0) return survivalDebuffs(state);
  const effort = Math.max(0, Math.min(1, Number(activity) || 0));
  const safeFactor = safe ? 0.35 : 1;
  const hungerWeather = weather === 'snow' || weather === 'ashfall'
    || weather === 'ash-storm' ? 1.2 : 1;
  const thirstWeather = weather === 'ashfall' || weather === 'ash-storm'
    || weather === 'storm' ? 1.35
    : weather === 'rain' ? 0.75
      : weather === 'snow' ? 0.9 : 1;
  state.hunger = clampMeter(state.hunger
    - 0.055 * (1 + 0.9 * effort) * hungerWeather * safeFactor * step);
  state.thirst = clampMeter(state.thirst
    - 0.085 * (1 + 1.1 * effort) * thirstWeather * safeFactor * step);
  state.scentMaskSeconds = Math.max(0, state.scentMaskSeconds - step);
  for (const id of Object.keys(state.cooldowns)) {
    state.cooldowns[id] -= step;
    if (state.cooldowns[id] <= 0) delete state.cooldowns[id];
  }
  state.elapsed += step;
  // Trail points age out faster when weather washes scent away, and
  // drift downwind so a strong wind smears the trail off the true path.
  const life = SCENT_TRAIL_LIFE_SECONDS * weatherScentFactor(weather);
  const drift = wind ? wind.strength * 0.35 * step : 0;
  state.trail = state.trail.filter(point => {
    point.age += step;
    if (wind) {
      point.x += wind.x * drift;
      point.z += wind.z * drift;
    }
    return point.age < life;
  });
  return survivalDebuffs(state);
}

// Enemy scent detection. Direct scent: range scales with how strongly
// the player smells, the weather, and wind alignment — an enemy
// downwind of the player (wind blowing player → enemy) catches scent
// far beyond vision; upwind, almost none. Trail scent: a fresh trail
// point near the enemy gives a tracking target even when the player
// themselves is out of range or hidden.
export function scentDetection({
  enemy, player, trail = [], scentStrength = 0.5,
  wind = null, weather = 'clear', baseRange = 16,
}: {
  enemy?: { x: number; z: number } | null;
  player?: { x: number; z: number } | null;
  trail?: ScentPoint[];
  scentStrength?: number;
  wind?: WindState | null;
  weather?: string;
  baseRange?: number;
} = {}) {
  const none = Object.freeze({
    detected: false, strength: 0, range: 0, via: null, target: null
  });
  if (!enemy || !player
    || !Number.isFinite(enemy.x) || !Number.isFinite(enemy.z)
    || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return none;
  const weatherFactor = weatherScentFactor(weather);
  const dx = enemy.x - player.x;
  const dz = enemy.z - player.z;
  const distance = Math.hypot(dx, dz);
  let alignment = 0;
  if (wind && distance > 0.001) {
    alignment = (dx / distance) * wind.x + (dz / distance) * wind.z;
  }
  const windFactor = alignment >= 0
    ? 1 + 0.9 * (wind?.strength ?? 0) * alignment
    : 1 - 0.75 * (wind?.strength ?? 0) * -alignment;
  const range = baseRange
    * (0.35 + 0.65 * Math.max(0, Math.min(1, scentStrength)))
    * weatherFactor * windFactor;
  let best: { detected: boolean; strength: number; range: number; via: string | null; target: { x: number; z: number } | null } = none;
  if (distance <= range) {
    best = {
      detected: true,
      strength: Math.max(0.15, 1 - distance / Math.max(0.001, range)),
      range, via: 'direct', target: { x: player.x, z: player.z }
    };
  }
  const life = SCENT_TRAIL_LIFE_SECONDS * weatherFactor;
  for (const point of trail) {
    const pointDistance = Math.hypot(enemy.x - point.x, enemy.z - point.z);
    const radius = (3.5 + 4 * (point.strength || 0)) * weatherFactor;
    if (pointDistance > radius) continue;
    const freshness = Math.max(0, 1 - (point.age || 0) / Math.max(1, life));
    const strength = freshness * (1 - pointDistance / Math.max(0.001, radius)) * 0.9;
    if (strength > best.strength) {
      best = {
        detected: strength > 0.05, strength, range: radius,
        via: 'trail', target: { x: point.x, z: point.z }
      };
    }
  }
  return Object.freeze(best);
}

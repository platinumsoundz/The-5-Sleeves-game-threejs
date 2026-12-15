// Shared wildlife — ONE design for both 3D games (mirrored in
// 3d/src/wildlife.js; parity pinned by tests/checks).
// Pure + deterministic: no THREE, no Math.random, no Date. This module owns
// species/region variants, behaviour (wander/graze/flee/predator stalk+chase,
// day/night activity, weather response), procedural primitive model specs,
// animation poses, spawn plans and codex/ambience data. Engine adapters own
// meshes and apply poses. Wildlife is ecology/presentation only: creatures
// never deal damage, grant loot or gate story/combat. LOCAL ONLY: no
// merge/publish without Ashley + Valerie. Canon: the only domains are Wind,
// Water, Earth and Fire; Dark is a REGION (domain: null), never a fifth
// domain; Cipher is not a domain, region or creature. Variant names below are
// descriptive field names for the shared design, not new story canon.

export type WildlifeKindId = 'deer' | 'wolf' | 'falcon' | 'ash-rat';
export type WildlifeRegionId = 'centre' | 'wind' | 'water' | 'earth' | 'fire' | 'dark';
export type WildlifeState = 'wander' | 'graze' | 'flee' | 'stalk' | 'chase' | 'rest' | 'shelter' | 'circle' | 'perch';
export interface WildlifePalette { fur: number; belly: number; accent: number; eye: number; glow: number }
export interface WildlifeVariantBase {
  name: string; palette: WildlifePalette; scale: number; speedMul: number;
  activity: string; temperament: string; tolerance: Record<string, number>;
  features: readonly string[]; habitat: string;
}
export interface WildlifeVariant extends WildlifeVariantBase {
  id: string; kind: WildlifeKindId; region: WildlifeRegionId; regionId: string;
  domain: string | null; role: string; bodyPlan: string;
}
export interface WildlifeArchetype {
  kind: string; role: string; label: string; bodyPlan: string; baseSpeed: number;
  fleeSpeed: number; turnRate: number; alertRadius: number; noiseRadius: number;
  grazeSeconds: readonly number[]; wanderSeconds: readonly number[]; altitude: number;
  herd: boolean; stalkRadius?: number; chaseRadius?: number; breakOffRadius?: number;
}
export interface WildlifeAgent {
  id: string; kind: WildlifeKindId; region: WildlifeRegionId; variantId: string;
  role: string; x: number; z: number; y: number; yaw: number;
  homeX: number; homeZ: number; altitude: number; state: WildlifeState;
  stateTimer: number; speed: number; phase: number; rngState: number;
  seed: number; alert: number; lastEvent: string | null;
  wanderYaw?: number; activity?: number; weatherStress?: number;
}
export interface WildlifePoint { x: number; z: number }
export interface WildlifeStepContext {
  dt?: number; elapsed?: number; hour?: number; weather?: string;
  player?: WildlifePoint | null; playerNoise?: number | boolean;
  threat?: WildlifePoint | null; prey?: WildlifePoint | null;
  shelter?: WildlifePoint | null; neighbours?: WildlifePoint[];
  boundsRadius?: number; leashRadius?: number; reducedMotion?: boolean;
}
export interface WildlifeEvent { type: string; id: string; kind: string; region: string }
export interface WildlifePose {
  legSwing: number; legPhase: readonly number[]; wingFlap: number; wingFold: number;
  headPitch: number; headYaw: number; tailSway: number; bodyBob: number;
  bodyPitch: number; crouch: number; earFlick: number; breath: number; scale: number;
}
export interface WildlifePart {
  name: string; shape: string; size: readonly number[]; pos: readonly number[];
  rot: readonly number[]; color: number; emissive: number; emissiveIntensity: number;
  anim: string | null; pivot: readonly number[] | null;
}
export interface WildlifeModelSpec {
  variantId: string; kind: WildlifeKindId; region: WildlifeRegionId;
  scale: number; parts: readonly WildlifePart[];
}
export interface WildlifeSpawnEntry {
  id: string; kind: WildlifeKindId; region: WildlifeRegionId; variantId: string;
  name: string; x: number; z: number; homeX: number; homeZ: number;
  yaw: number; seed: number; altitude: number;
}
export interface WildlifeSpawnOptions {
  anchor?: WildlifePoint; radius?: number; seed?: number; quality?: string;
}

export const WILDLIFE_VERSION = 1;
export const WILDLIFE_KINDS: readonly WildlifeKindId[] = Object.freeze(['deer', 'wolf', 'falcon', 'ash-rat']);
export const WILDLIFE_REGIONS: readonly WildlifeRegionId[] = Object.freeze(['centre', 'wind', 'water', 'earth', 'fire', 'dark']);
export const WILDLIFE_STATES: readonly WildlifeState[] = Object.freeze(
  ['wander', 'graze', 'flee', 'stalk', 'chase', 'rest', 'shelter', 'circle', 'perch']);

// Region -> domain. Centre and Dark are deliberately null.
const REGION_DOMAIN: Record<string, string | null> = Object.freeze({
  centre: null, wind: 'wind', water: 'water', earth: 'earth', fire: 'fire', dark: null
});
export function normalizeWildlifeRegion(region?: string | null): WildlifeRegionId {
  const key = String(region || 'centre').trim().toLowerCase().replace(/^region-/, '');
  return (WILDLIFE_REGIONS as readonly string[]).includes(key) ? key as WildlifeRegionId : 'centre';
}
export function normalizeWildlifeKind(kind?: string | null): WildlifeKindId {
  const key = String(kind || 'deer').trim().toLowerCase();
  return (WILDLIFE_KINDS as readonly string[]).includes(key) ? key as WildlifeKindId : 'deer';
}
// Same weather vocabulary as world-atmosphere (legacy names map, never fork).
const WEATHER_ALIASES: Record<string, string> = Object.freeze({
  'ash-storm': 'ashfall', ash: 'ashfall', embers: 'ashfall', 'petal-drift': 'petal',
  leaves: 'petal', mist: 'fog', blizzard: 'snow', hurricane: 'storm',
  'acid-rain': 'rain', 'lava-rain': 'ashfall', 'asteroid-rain': 'ashfall'
});
const WEATHER_KINDS = Object.freeze(
  ['clear', 'overcast', 'rain', 'storm', 'fog', 'snow', 'ashfall', 'petal']);
export function normalizeWildlifeWeather(weather?: string | null): string {
  const key = String(weather || 'clear').trim().toLowerCase();
  if ((WEATHER_KINDS as readonly string[]).includes(key)) return key;
  return WEATHER_ALIASES[key] || 'clear';
}

// Archetypes: body plan + base tuning shared by every region variant.
export const WILDLIFE_ARCHETYPES: Record<string, WildlifeArchetype> = Object.freeze({
  deer: Object.freeze({ kind: 'deer', role: 'grazer', label: 'Hart', bodyPlan: 'quadruped',
    baseSpeed: 3.0, fleeSpeed: 6.4, turnRate: 3.2, alertRadius: 7, noiseRadius: 16,
    grazeSeconds: [3, 7], wanderSeconds: [3, 6], altitude: 0, herd: true }),
  wolf: Object.freeze({ kind: 'wolf', role: 'predator', label: 'Wolf', bodyPlan: 'quadruped',
    baseSpeed: 3.7, fleeSpeed: 6.8, turnRate: 3.8, alertRadius: 6, noiseRadius: 14,
    grazeSeconds: [2, 4], wanderSeconds: [4, 8], altitude: 0, herd: false,
    stalkRadius: 26, chaseRadius: 11, breakOffRadius: 34 }),
  falcon: Object.freeze({ kind: 'falcon', role: 'bird', label: 'Falcon', bodyPlan: 'bird',
    baseSpeed: 5.2, fleeSpeed: 9.5, turnRate: 2.4, alertRadius: 10, noiseRadius: 22,
    grazeSeconds: [2, 4], wanderSeconds: [5, 9], altitude: 11, herd: false }),
  'ash-rat': Object.freeze({ kind: 'ash-rat', role: 'small', label: 'Rat', bodyPlan: 'small-quadruped',
    baseSpeed: 2.2, fleeSpeed: 4.6, turnRate: 5.5, alertRadius: 5, noiseRadius: 11,
    grazeSeconds: [1.5, 3.5], wanderSeconds: [1.5, 3.5], altitude: 0, herd: true })
});

// Region variants: palette, scale, activity clock, temperament, weather
// tolerance (0 = seeks shelter at once, 1 = unbothered) and model features.
// activity: diurnal | nocturnal | crepuscular (dawn/dusk peaks).
const V = (name: string, palette: WildlifePalette, scale: number, speedMul: number,
  activity: string, temperament: string, tolerance: Record<string, number>,
  features: string[], habitat: string): WildlifeVariantBase =>
  Object.freeze({ name, palette: Object.freeze(palette), scale, speedMul, activity,
    temperament, tolerance: Object.freeze(tolerance),
    features: Object.freeze(features), habitat });
const T = (storm: number, ashfall: number, snow: number, rain: number) => ({ storm, ashfall, snow, rain });

const VARIANT_TABLE: Record<string, Record<string, WildlifeVariantBase>> = Object.freeze({
  centre: Object.freeze({
    deer: V('Meadow Hart', { fur: 0xb45309, belly: 0xfef3c7, accent: 0x92400e, eye: 0x1c1917, glow: 0xfbbf24 },
      1, 1, 'diurnal', 'calm', T(.15, .1, .3, .55), ['antlers', 'tail-plume'], 'Training-yard meadows and settlement green edges'),
    wolf: V('Meadow Wolf', { fur: 0x64748b, belly: 0xe2e8f0, accent: 0x334155, eye: 0x1c1917, glow: 0xf59e0b },
      1, 1, 'crepuscular', 'wary', T(.3, .25, .5, .6), ['mask'], 'Open ground beyond the centre settlement'),
    falcon: V('Meadow Falcon', { fur: 0x78350f, belly: 0xfef3c7, accent: 0x92400e, eye: 0x1c1917, glow: 0xfbbf24 },
      1, 1, 'diurnal', 'bold', T(.2, .15, .35, .5), ['crest'], 'Circling above the centre and its roads'),
    'ash-rat': V('Meadow Rat', { fur: 0x78716c, belly: 0xd6d3d1, accent: 0x44403c, eye: 0x1c1917, glow: 0xfbbf24 },
      1, 1, 'crepuscular', 'skittish', T(.1, .2, .25, .4), ['long-ears'], 'Grass margins, crates and low cover')
  }),
  wind: Object.freeze({
    deer: V('Gale Hart', { fur: 0x65a30d, belly: 0xecfccb, accent: 0x3f6212, eye: 0x1c1917, glow: 0xa3e635 },
      .94, 1.18, 'diurnal', 'skittish', T(.45, .15, .35, .6), ['antlers', 'crest', 'tail-plume'], 'Wind-region grassland and petal drifts'),
    wolf: V('Gale Wolf', { fur: 0x4d7c0f, belly: 0xd9f99d, accent: 0x365314, eye: 0x1c1917, glow: 0xa3e635 },
      .95, 1.15, 'crepuscular', 'wary', T(.5, .2, .45, .65), ['mask', 'crest'], 'Leeward slopes of the Wind spoke'),
    falcon: V('Gale Falcon', { fur: 0x166534, belly: 0xdcfce7, accent: 0x14532d, eye: 0x052e16, glow: 0x4ade80 },
      1.08, 1.22, 'diurnal', 'bold', T(.65, .2, .4, .55), ['crest', 'tail-plume'], 'Riding updrafts over the Wind tower road'),
    'ash-rat': V('Gale Rat', { fur: 0x84cc16, belly: 0xf7fee7, accent: 0x4d7c0f, eye: 0x1c1917, glow: 0xa3e635 },
      .9, 1.2, 'crepuscular', 'skittish', T(.35, .15, .3, .5), ['long-ears', 'tail-plume'], 'Seed heads and wind-bent scrub')
  }),
  water: Object.freeze({
    deer: V('Reed Hart', { fur: 0x0e7490, belly: 0xcffafe, accent: 0x155e75, eye: 0x082f49, glow: 0x38bdf8 },
      1.02, .96, 'crepuscular', 'calm', T(.3, .15, .3, .95), ['antlers', 'fin'], 'Reed beds and shallow Water-region pools'),
    wolf: V('Marsh Wolf', { fur: 0x155e75, belly: 0xa5f3fc, accent: 0x164e63, eye: 0x082f49, glow: 0x38bdf8 },
      1.03, .98, 'nocturnal', 'wary', T(.4, .2, .4, .9), ['mask', 'fin'], 'Marsh tracks between Water settlements'),
    falcon: V('Reed Falcon', { fur: 0x0369a1, belly: 0xe0f2fe, accent: 0x0c4a6e, eye: 0x082f49, glow: 0x7dd3fc },
      1, 1.05, 'diurnal', 'bold', T(.35, .15, .35, .8), ['crest', 'fin'], 'Stooping over Water-region shallows'),
    'ash-rat': V('Bank Rat', { fur: 0x0891b2, belly: 0xecfeff, accent: 0x155e75, eye: 0x082f49, glow: 0x38bdf8 },
      1.05, .95, 'nocturnal', 'skittish', T(.25, .15, .3, .9), ['long-ears', 'fin'], 'Banks, culverts and reed roots')
  }),
  earth: Object.freeze({
    deer: V('Basalt Hart', { fur: 0x92400e, belly: 0xfde68a, accent: 0x78350f, eye: 0x1c1917, glow: 0xf59e0b },
      1.12, .9, 'diurnal', 'calm', T(.35, .4, .45, .5), ['antlers', 'shell-plates'], 'Earth-region terraces and stone meadows'),
    wolf: V('Stone Wolf', { fur: 0x57534e, belly: 0xd6d3d1, accent: 0x292524, eye: 0x1c1917, glow: 0xf59e0b },
      1.1, .94, 'crepuscular', 'bold', T(.45, .5, .55, .55), ['mask', 'shell-plates'], 'Rocky Earth spoke and old quarry paths'),
    falcon: V('Cliff Falcon', { fur: 0xb45309, belly: 0xffedd5, accent: 0x7c2d12, eye: 0x1c1917, glow: 0xfb923c },
      1.04, 1, 'diurnal', 'bold', T(.4, .35, .4, .5), ['crest', 'shell-plates'], 'Cliff thermals above the Earth tower road'),
    'ash-rat': V('Burrow Rat', { fur: 0xa16207, belly: 0xfef9c3, accent: 0x713f12, eye: 0x1c1917, glow: 0xfacc15 },
      1.08, .92, 'nocturnal', 'skittish', T(.3, .45, .4, .45), ['long-ears', 'shell-plates'], 'Burrows in Earth-region banks')
  }),
  fire: Object.freeze({
    deer: V('Ember Hart', { fur: 0x9a3412, belly: 0xffedd5, accent: 0x7c2d12, eye: 0x431407, glow: 0xfb923c },
      1, 1.02, 'crepuscular', 'wary', T(.4, .9, .15, .25), ['antlers', 'ember-mane'], 'Ash meadows on the Fire spoke'),
    wolf: V('Cinder Wolf', { fur: 0x44403c, belly: 0xfdba74, accent: 0x1c1917, eye: 0x431407, glow: 0xf97316 },
      1.05, 1.04, 'nocturnal', 'bold', T(.5, .95, .2, .3), ['mask', 'ember-mane', 'glow-eyes'], 'Cinder fields beyond the Fire settlement'),
    falcon: V('Ash Falcon', { fur: 0x7c2d12, belly: 0xfee2e2, accent: 0x450a0a, eye: 0x431407, glow: 0xfb923c },
      1, 1.08, 'diurnal', 'bold', T(.45, .9, .2, .3), ['crest', 'ember-mane'], 'Thermal columns over Fire-region vents'),
    'ash-rat': V('Cinder Rat', { fur: 0x57534e, belly: 0xfed7aa, accent: 0x292524, eye: 0x431407, glow: 0xfb923c },
      .95, 1.05, 'nocturnal', 'skittish', T(.35, .95, .2, .3), ['long-ears', 'ember-mane'], 'Warm ash, slag heaps and vent margins')
  }),
  dark: Object.freeze({
    // Dark is a region, not a domain: these are shade-adapted animals, with
    // no domain power, no Cipher link and no Darkness-spirit identity.
    deer: V('Shade Hart', { fur: 0x312e81, belly: 0xc7d2fe, accent: 0x1e1b4b, eye: 0x0f172a, glow: 0x818cf8 },
      1.04, .98, 'nocturnal', 'wary', T(.35, .3, .4, .6), ['antlers', 'glow-eyes', 'tail-plume'], 'Mist woods of the Dark region'),
    wolf: V('Shade Wolf', { fur: 0x1e293b, belly: 0x94a3b8, accent: 0x020617, eye: 0x0f172a, glow: 0xa5b4fc },
      1.06, 1.06, 'nocturnal', 'bold', T(.45, .35, .5, .65), ['mask', 'glow-eyes'], 'Dark-region tree lines and fog banks'),
    falcon: V('Night Falcon', { fur: 0x3730a3, belly: 0xe0e7ff, accent: 0x1e1b4b, eye: 0x0f172a, glow: 0xa5b4fc },
      1.02, 1.04, 'nocturnal', 'wary', T(.3, .25, .4, .55), ['crest', 'glow-eyes'], 'Silent circuits over the Dark region at night'),
    'ash-rat': V('Shade Rat', { fur: 0x334155, belly: 0xcbd5e1, accent: 0x0f172a, eye: 0x0f172a, glow: 0x818cf8 },
      1, 1, 'nocturnal', 'skittish', T(.25, .3, .35, .55), ['long-ears', 'glow-eyes'], 'Root hollows and unlit Dark-region paths')
  })
});

export function wildlifeVariant(kind?: string | null, region?: string | null): WildlifeVariant {
  const k = normalizeWildlifeKind(kind);
  const r = normalizeWildlifeRegion(region);
  const base = VARIANT_TABLE[r][k];
  const arch = WILDLIFE_ARCHETYPES[k];
  return Object.freeze({
    id: `${r}-${k}`, kind: k, region: r, regionId: `region-${r}`,
    domain: REGION_DOMAIN[r], role: arch.role, bodyPlan: arch.bodyPlan,
    ...base
  });
}
export function wildlifeVariantsForRegion(region?: string | null): WildlifeVariant[] {
  const r = normalizeWildlifeRegion(region);
  return WILDLIFE_KINDS.map(kind => wildlifeVariant(kind, r));
}
export const WILDLIFE_VARIANTS = Object.freeze(
  WILDLIFE_REGIONS.flatMap(region => wildlifeVariantsForRegion(region)));

// Personal-media call hooks: ineligible until a hash-pinned Platinum
// rendition exists, so adapters must make zero requests (synth fallback).
export const WILDLIFE_CALL_HOOKS = Object.freeze(Object.fromEntries(
  WILDLIFE_KINDS.map(kind => [kind, Object.freeze({
    slot: `audio.wildlife-${kind}`, runtimeEligible: false, fallback: 'synth' })])));

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const clamp01 = (v: number) => clamp(v, 0, 1);
const smoothstep = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// Deterministic 0..1 hash (same family as world-atmosphere; never Math.random).
export const wildlifeHash = (n: number) => {
  let x = (Math.floor(Math.abs(n)) + 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97) >>> 0;
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
};
function nextRandom(agent: WildlifeAgent) {
  // mulberry32 step stored on the agent: identical seeds replay identically.
  agent.rngState = (agent.rngState + 0x6d2b79f5) >>> 0;
  let t = agent.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const range = (agent: WildlifeAgent, [lo, hi]: readonly number[]) => lo + nextRandom(agent) * (hi - lo);

/** Activity 0..1 for a variant at an hour (shared 12-minute day clock). */
export function wildlifeActivityAt(variant: WildlifeVariant, hour: number) {
  const h = ((Number.isFinite(hour) ? hour : 12) % 24 + 24) % 24;
  const daylight = smoothstep(5.2, 7.2, h) * (1 - smoothstep(18.1, 20.1, h));
  if (variant.activity === 'nocturnal') return clamp01(1 - daylight * .92);
  if (variant.activity === 'crepuscular') {
    const dawn = Math.exp(-((h - 6.4) ** 2) / 3.2);
    const dusk = Math.exp(-((h - 19.2) ** 2) / 3.2);
    return clamp01(.22 + Math.max(dawn, dusk) * .85);
  }
  return clamp01(.08 + daylight * .92); // diurnal
}

/** Weather stress 0..1: harsh weather minus this variant's tolerance. */
export function wildlifeWeatherStress(variant: WildlifeVariant, weather?: string | null) {
  const w = normalizeWildlifeWeather(weather);
  const harsh = ({ clear: 0, petal: .05, overcast: .12, fog: .3, rain: .55, snow: .75, ashfall: .85, storm: 1 } as Record<string, number>)[w] ?? 0;
  const tol = variant.tolerance[w] ?? (w === 'fog' ? .45 : w === 'petal' || w === 'overcast' ? .8 : 0);
  return clamp01(harsh * (1 - tol));
}

export function createWildlifeAgent({ id, kind, region, x = 0, z = 0, yaw = 0, seed = 1,
  home = null, altitude = null }: { id?: string; kind?: string; region?: string;
  x?: number; z?: number; yaw?: number; seed?: number;
  home?: WildlifePoint | null; altitude?: number | null } = {}): WildlifeAgent {
  const variant = wildlifeVariant(kind, region);
  const arch = WILDLIFE_ARCHETYPES[variant.kind];
  const agent: WildlifeAgent = {
    id: String(id || `${variant.id}-0`), kind: variant.kind, region: variant.region,
    variantId: variant.id, role: variant.role,
    x, z, y: altitude ?? arch.altitude, yaw,
    homeX: home?.x ?? x, homeZ: home?.z ?? z,
    altitude: altitude ?? arch.altitude,
    state: variant.kind === 'falcon' ? 'circle' : 'wander',
    stateTimer: 2, speed: 0, phase: wildlifeHash(seed) * Math.PI * 2,
    rngState: (Math.floor(Math.abs(seed)) * 2654435761) >>> 0 || 1,
    seed, alert: 0, lastEvent: null
  };
  agent.stateTimer = range(agent, arch.wanderSeconds);
  return agent;
}

function turnToward(current: number, target: number, maxStep: number) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + clamp(diff, -maxStep, maxStep);
}
const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

/**
 * Advance one creature. ctx: { dt, elapsed, hour, weather, player:{x,z}|null,
 * playerNoise (0..1 or bool), threat:{x,z}|null (predator for prey),
 * prey:{x,z}|null (for predators), shelter:{x,z}|null, neighbours:[{x,z}],
 * boundsRadius, leashRadius, reducedMotion }.
 * Returns events [{type, id, state}] for state changes (adapter cues only).
 * Predators stalk/chase prey but always break off: no damage, no kills.
 */
export function stepWildlife(agent: WildlifeAgent, ctx: WildlifeStepContext = {}): WildlifeEvent[] {
  const dt = clamp(ctx.dt ?? 1 / 60, 0, .25);
  const variant = wildlifeVariant(agent.kind, agent.region);
  const arch = WILDLIFE_ARCHETYPES[agent.kind];
  const hour = ctx.hour ?? 12;
  const activity = wildlifeActivityAt(variant, hour);
  const stress = wildlifeWeatherStress(variant, ctx.weather);
  const events: WildlifeEvent[] = [];
  const setState = (state: WildlifeState, timer?: number) => {
    if (agent.state !== state) {
      agent.state = state;
      agent.lastEvent = state;
      events.push({ type: `wildlife-${state}`, id: agent.id, kind: agent.kind, region: agent.region });
    }
    if (timer !== undefined) agent.stateTimer = timer;
  };
  agent.stateTimer -= dt;
  agent.alert = clamp01(agent.alert - dt * .25);

  const noise = ctx.playerNoise === true ? 1 : clamp01(ctx.playerNoise || 0);
  const playerDist = ctx.player ? dist(agent.x, agent.z, ctx.player.x, ctx.player.z) : Infinity;
  const threatDist = ctx.threat ? dist(agent.x, agent.z, ctx.threat.x, ctx.threat.z) : Infinity;
  const preyDist = ctx.prey ? dist(agent.x, agent.z, ctx.prey.x, ctx.prey.z) : Infinity;
  const skittish = variant.temperament === 'skittish' ? 1.35
    : variant.temperament === 'calm' ? .7 : variant.temperament === 'bold' ? .85 : 1;
  const alertRadius = arch.alertRadius * skittish * (activity < .25 ? .7 : 1);
  const startled = agent.role !== 'predator' && (
    threatDist < alertRadius * 2 ||
    playerDist < alertRadius ||
    (noise > 0 && playerDist < arch.noiseRadius * noise * Math.max(1, skittish)));
  const predatorStartled = agent.role === 'predator' && noise > 0
    && playerDist < arch.noiseRadius * .55 * noise;

  let targetYaw = agent.yaw;
  let speed = 0;
  const base = arch.baseSpeed * variant.speedMul;
  const flee = arch.fleeSpeed * variant.speedMul;

  if (startled || predatorStartled) {
    const from = threatDist <= playerDist && ctx.threat ? ctx.threat : ctx.player;
    setState('flee', 2.4);
    agent.alert = 1;
    if (from) targetYaw = Math.atan2(agent.x - from.x, agent.z - from.z);
    speed = flee;
  } else if (agent.state === 'flee' && agent.stateTimer > 0) {
    speed = flee * .85; // keep running briefly after the trigger clears
  } else if (stress > .42 && ctx.shelter) {
    // Harsh weather: head for shelter/cover, then hunker (rest) there.
    const d = dist(agent.x, agent.z, ctx.shelter.x, ctx.shelter.z);
    if (d > 3) {
      setState('shelter');
      targetYaw = Math.atan2(ctx.shelter.x - agent.x, ctx.shelter.z - agent.z);
      speed = base * 1.25;
    } else {
      setState(agent.kind === 'falcon' ? 'perch' : 'rest');
      speed = 0;
    }
  } else if (agent.role === 'predator' && ctx.prey && activity > .3
      && preyDist < (arch.stalkRadius ?? 26)) {
    // Stalk at range, chase when close, break off if prey escapes or the
    // chase timer runs out — ecology theatre, never a kill.
    if (agent.state === 'chase' && (preyDist > (arch.breakOffRadius ?? 34) || agent.stateTimer <= 0)) {
      setState('wander', range(agent, arch.wanderSeconds));
      targetYaw = agent.yaw + Math.PI * .75;
      speed = base * .6;
    } else if (preyDist < (arch.chaseRadius ?? 11)) {
      if (agent.state !== 'chase') setState('chase', 6);
      targetYaw = Math.atan2(ctx.prey.x - agent.x, ctx.prey.z - agent.z);
      speed = flee * .92;
    } else {
      setState('stalk');
      targetYaw = Math.atan2(ctx.prey.x - agent.x, ctx.prey.z - agent.z);
      speed = base * .45;
    }
  } else if (activity < .22 && stress <= .42) {
    // Off-clock: diurnal creatures sleep at night, nocturnal by day.
    setState(agent.kind === 'falcon' ? 'perch' : 'rest');
    speed = 0;
  } else if (agent.kind === 'falcon') {
    // Circle home on a thermal; storm/ash tightens and lowers the circle.
    setState('circle');
    const radius = 13 - stress * 7;
    const angle = (ctx.elapsed || 0) * .38 * variant.speedMul + agent.phase;
    const tx = agent.homeX + Math.cos(angle) * radius;
    const tz = agent.homeZ + Math.sin(angle) * radius;
    targetYaw = Math.atan2(tx - agent.x, tz - agent.z);
    speed = base * (1 - stress * .35);
    agent.y = agent.altitude * (1 - stress * .55)
      + Math.sin((ctx.elapsed || 0) * 1.7 + agent.phase) * .5;
  } else {
    if (agent.stateTimer <= 0 || !['wander', 'graze'].includes(agent.state)) {
      if (agent.state === 'wander' && agent.role !== 'predator') {
        setState('graze', range(agent, arch.grazeSeconds));
      } else {
        setState('wander', range(agent, arch.wanderSeconds));
        const homeDist = dist(agent.x, agent.z, agent.homeX, agent.homeZ);
        targetYaw = homeDist > (ctx.leashRadius ?? 18)
          ? Math.atan2(agent.homeX - agent.x, agent.homeZ - agent.z)
          : agent.yaw + (nextRandom(agent) - .5) * 2.4;
        agent.wanderYaw = targetYaw;
      }
    }
    if (agent.state === 'wander') {
      targetYaw = agent.wanderYaw ?? agent.yaw;
      if (dist(agent.x, agent.z, agent.homeX, agent.homeZ) > (ctx.leashRadius ?? 18) * 1.4) {
        targetYaw = Math.atan2(agent.homeX - agent.x, agent.homeZ - agent.z);
      }
      // Herd cohesion + separation, kept gentle and deterministic.
      if (Array.isArray(ctx.neighbours) && ctx.neighbours.length) {
        let cx = 0, cz = 0, sx = 0, sz = 0;
        for (const n of ctx.neighbours) {
          cx += n.x; cz += n.z;
          const d = dist(agent.x, agent.z, n.x, n.z);
          if (d > .01 && d < 1.6) { sx += (agent.x - n.x) / d; sz += (agent.z - n.z) / d; }
        }
        cx /= ctx.neighbours.length; cz /= ctx.neighbours.length;
        if (arch.herd && dist(agent.x, agent.z, cx, cz) > 6) {
          targetYaw = Math.atan2(cx - agent.x, cz - agent.z);
        }
        if (sx || sz) targetYaw = Math.atan2(Math.sin(targetYaw) + sx, Math.cos(targetYaw) + sz);
      }
      speed = base * (.55 + activity * .45) * (1 - stress * .4);
    } else {
      speed = 0; // graze: head down, occasional ear flick (pose layer)
    }
  }

  // Leash + world bounds: steer home rather than teleport/clamp hard.
  const bounds = ctx.boundsRadius ?? Infinity;
  const fromCentre = Math.hypot(agent.x, agent.z);
  if (Number.isFinite(bounds) && fromCentre > bounds) {
    targetYaw = Math.atan2(-agent.x, -agent.z);
    speed = Math.max(speed, base);
  }
  agent.yaw = turnToward(agent.yaw, targetYaw, arch.turnRate * dt * (agent.state === 'flee' ? 1.6 : 1));
  if (speed > 0 && dt > 0) {
    agent.x += Math.sin(agent.yaw) * speed * dt;
    agent.z += Math.cos(agent.yaw) * speed * dt;
    if (Number.isFinite(bounds)) {
      const d = Math.hypot(agent.x, agent.z);
      if (d > bounds) { agent.x *= bounds / d; agent.z *= bounds / d; }
    }
  }
  if (agent.kind !== 'falcon') agent.y = 0;
  else if (agent.state === 'perch') agent.y = Math.max(1.2, agent.y - dt * 3);
  agent.speed = speed;
  agent.activity = activity;
  agent.weatherStress = stress;
  return events;
}

/** Step a whole population, wiring predator<->prey senses automatically. */
export function stepWildlifePopulation(agents: WildlifeAgent[], ctx: WildlifeStepContext = {}): WildlifeEvent[] {
  const events: WildlifeEvent[] = [];
  const prey = agents.filter(a => a.role === 'grazer' || a.role === 'small');
  const predators = agents.filter(a => a.role === 'predator');
  for (const agent of agents) {
    let threat: WildlifeAgent | null = null, threatD = Infinity, target: WildlifeAgent | null = null, targetD = Infinity;
    if (agent.role !== 'predator') {
      for (const p of predators) {
        const d = dist(agent.x, agent.z, p.x, p.z);
        if (d < threatD) { threatD = d; threat = p; }
      }
    } else {
      for (const p of prey) {
        const d = dist(agent.x, agent.z, p.x, p.z);
        if (d < targetD) { targetD = d; target = p; }
      }
    }
    const neighbours = agents.filter(a => a !== agent && a.kind === agent.kind)
      .map(a => ({ x: a.x, z: a.z }));
    events.push(...stepWildlife(agent, { ...ctx, threat, prey: target, neighbours }));
  }
  return events;
}

/**
 * Animation pose (pure): adapters rotate leg/wing/head/tail pivots by these
 * values. Reduced motion damps everything except a slow breath.
 */
export function wildlifePose(agent: WildlifeAgent, { elapsed = 0, reducedMotion = false }: { elapsed?: number; reducedMotion?: boolean } = {}): WildlifePose {
  const variant = wildlifeVariant(agent.kind, agent.region);
  const speed = agent.speed || 0;
  const damp = reducedMotion ? .18 : 1;
  const strideFreq = 2.2 + speed * 1.15;
  const stride = Math.sin(elapsed * strideFreq + (agent.phase || 0))
    * clamp(speed / 5, 0, 1) * .62 * damp;
  const flying = agent.kind === 'falcon' && agent.state === 'circle';
  const fleeing = agent.state === 'flee' || agent.state === 'chase';
  const flapRate = fleeing ? 13 : 8.5;
  const glide = flying && !fleeing ? .55 + Math.sin(elapsed * .7 + (agent.phase || 0)) * .3 : 0;
  const headPitch = agent.state === 'graze' ? .78
    : agent.state === 'stalk' ? .34
    : agent.state === 'rest' || agent.state === 'perch' ? .42
    : agent.state === 'flee' ? -.12 : Math.sin(elapsed * 1.3 + (agent.phase || 0)) * .07;
  return Object.freeze({
    legSwing: stride,
    legPhase: [0, Math.PI, Math.PI, 0], // diagonal pairs
    wingFlap: flying ? Math.sin(elapsed * flapRate + (agent.phase || 0)) * .55 * (1 - glide) * damp : 0,
    wingFold: agent.kind === 'falcon' && !flying ? .85 : 0,
    headPitch: headPitch * (reducedMotion ? .5 : 1),
    headYaw: agent.state === 'graze' || agent.state === 'rest'
      ? Math.sin(elapsed * .45 + (agent.phase || 0)) * .22 * damp : 0,
    tailSway: Math.sin(elapsed * (agent.state === 'graze' ? 3.4 : 1.8) + (agent.phase || 0)) * .3 * damp,
    bodyBob: Math.abs(Math.sin(elapsed * strideFreq + (agent.phase || 0)))
      * clamp(speed / 6, 0, 1) * .07 * damp,
    bodyPitch: agent.state === 'stalk' ? .1 : fleeing ? -.05 : 0,
    crouch: agent.state === 'stalk' ? .16 : agent.state === 'rest' ? .22 : 0,
    earFlick: wildlifeHash(Math.floor(elapsed * 2) + Math.floor((agent.phase || 0) * 10)) > .82
      ? .5 * damp : 0,
    breath: Math.sin(elapsed * (agent.state === 'rest' ? .9 : 1.8) + (agent.phase || 0)) * .02,
    scale: variant.scale
  });
}

// ------------------------------------------------------------------ models
// Procedural primitive spec: adapters build meshes from this list only, so
// both games show the same creature. Part: { name, shape, size, pos, rot,
// color, emissive, emissiveIntensity, anim, pivot } — anim tags name the
// pivot group the pose layer drives ('leg-0'..'leg-3', 'wing-l/r', 'head',
// 'tail', 'ear-l/r', 'body').
export function wildlifeModelSpec(kind?: string | null, region?: string | null): WildlifeModelSpec {
  const v = wildlifeVariant(kind, region);
  const p = v.palette;
  const parts: WildlifePart[] = [];
  const add = (name: string, shape: string, size: number[], pos: number[], color: number,
    extra: { rot?: number[]; emissive?: number; emissiveIntensity?: number;
      anim?: string; pivot?: number[] } = {}) => parts.push(Object.freeze({
    name, shape, size: Object.freeze(size), pos: Object.freeze(pos),
    rot: Object.freeze(extra.rot || [0, 0, 0]), color,
    emissive: extra.emissive || 0, emissiveIntensity: extra.emissiveIntensity || 0,
    anim: extra.anim || null, pivot: extra.pivot ? Object.freeze(extra.pivot) : null
  }));
  const glowEye = v.features.includes('glow-eyes');
  const eyeMat = { emissive: glowEye ? p.glow : 0, emissiveIntensity: glowEye ? 1.6 : 0 };

  if (v.kind === 'falcon') {
    add('body', 'cone', [.17, .78, 7], [0, 0, 0], p.fur, { rot: [Math.PI / 2, 0, 0], anim: 'body' });
    add('belly', 'sphere', [.15, 8, 6], [0, -.05, .08], p.belly, { anim: 'body' });
    add('head', 'sphere', [.145, 9, 7], [0, .07, .38], p.belly, { anim: 'head', pivot: [0, .02, .3] });
    add('beak', 'cone', [.055, .17, 6], [0, .04, .54], p.accent,
      { rot: [Math.PI / 2, 0, 0], anim: 'head', pivot: [0, .02, .3] });
    for (const s of [-1, 1]) {
      add(`eye-${s < 0 ? 'l' : 'r'}`, 'sphere', [.028, 6, 5], [s * .1, .11, .46], p.eye,
        { ...eyeMat, anim: 'head', pivot: [0, .02, .3] });
      add(`wing-${s < 0 ? 'l' : 'r'}`, 'box', [.86, .035, .3], [s * .48, .05, .0], p.fur,
        { anim: s < 0 ? 'wing-l' : 'wing-r', pivot: [s * .07, .05, 0] });
      add(`wingtip-${s < 0 ? 'l' : 'r'}`, 'box', [.3, .03, .2], [s * .98, .05, -.05], p.accent,
        { anim: s < 0 ? 'wing-l' : 'wing-r', pivot: [s * .07, .05, 0] });
      add(`talon-${s < 0 ? 'l' : 'r'}`, 'cone', [.035, .14, 5], [s * .08, -.18, .1], p.accent,
        { rot: [Math.PI, 0, 0] });
    }
    add('tail', 'box', [.3, .03, .34], [0, .02, -.46], p.accent, { anim: 'tail', pivot: [0, .02, -.3] });
    if (v.features.includes('crest')) {
      add('crest', 'cone', [.07, .3, 5], [0, .26, .3], p.glow,
        { rot: [-.5, 0, 0], emissive: p.glow, emissiveIntensity: .35, anim: 'head', pivot: [0, .02, .3] });
    }
    if (v.features.includes('ember-mane')) {
      add('ember-ruff', 'torus', [.16, .045, 6, 12], [0, .04, .26], p.glow,
        { emissive: p.glow, emissiveIntensity: .9 });
    }
    if (v.features.includes('fin')) {
      add('dorsal-fin', 'cone', [.05, .34, 4], [0, .2, -.08], p.glow,
        { rot: [-.7, 0, 0], emissive: p.glow, emissiveIntensity: .3 });
    }
    return Object.freeze({ variantId: v.id, kind: v.kind, region: v.region,
      scale: v.scale, parts: Object.freeze(parts) });
  }

  const deer = v.kind === 'deer';
  const rat = v.kind === 'ash-rat';
  const bodyY = deer ? .88 : rat ? .3 : .64;
  const bodySize = deer ? [.54, .5, 1.18] : rat ? [.3, .28, .62] : [.46, .42, .98];
  const legH = deer ? .66 : rat ? .2 : .48;
  add('body', 'box', bodySize, [0, bodyY, 0], p.fur, { anim: 'body' });
  add('belly', 'box', [bodySize[0] * .86, bodySize[1] * .55, bodySize[2] * .9],
    [0, bodyY - bodySize[1] * .3, 0], p.belly, { anim: 'body' });
  const neckY = deer ? 1.22 : rat ? .4 : .8;
  const headY = deer ? 1.46 : rat ? .44 : .92;
  const headZ = deer ? .64 : rat ? .4 : .62;
  const headPivot = [0, neckY, headZ - .16];
  add('neck', 'box', [deer ? .25 : .2, deer ? .5 : .28, .24],
    [0, neckY, headZ - .18], p.fur, { rot: [.28, 0, 0], anim: 'head', pivot: headPivot });
  add('head', 'box', rat ? [.2, .18, .26] : [.25, .25, .38], [0, headY, headZ],
    v.features.includes('mask') ? p.accent : p.belly, { anim: 'head', pivot: headPivot });
  add('muzzle', 'box', rat ? [.11, .1, .16] : [.15, .14, .2],
    [0, headY - .04, headZ + (rat ? .18 : .26)], p.accent, { anim: 'head', pivot: headPivot });
  for (const s of [-1, 1]) {
    add(`eye-${s < 0 ? 'l' : 'r'}`, 'sphere', [rat ? .026 : .032, 6, 5],
      [s * (rat ? .08 : .11), headY + .05, headZ + .14], p.eye,
      { ...eyeMat, anim: 'head', pivot: headPivot });
    const earH = v.features.includes('long-ears') ? .3 : .16;
    add(`ear-${s < 0 ? 'l' : 'r'}`, 'cone', [.05, earH, 5],
      [s * .11, headY + .16 + earH / 3, headZ - .06], p.fur,
      { rot: [0, 0, s * -.35], anim: s < 0 ? 'ear-l' : 'ear-r', pivot: headPivot });
  }
  add('tail', 'box', rat ? [.045, .045, .5] : [.1, .15, .34],
    [0, bodyY + .04, -bodySize[2] / 2 - (rat ? .24 : .14)],
    v.features.includes('tail-plume') ? p.glow : p.belly,
    { rot: [rat ? 1.25 : deer ? .45 : -.4, 0, 0], anim: 'tail',
      pivot: [0, bodyY + .08, -bodySize[2] / 2],
      ...(v.features.includes('tail-plume') ? { emissive: p.glow, emissiveIntensity: .3 } : {}) });
  const legOffsets = [[-.17, .36], [.17, .36], [-.17, -.36], [.17, -.36]]
    .map(([lx, lz]) => [lx * (rat ? .65 : 1), lz * (rat ? .7 : 1)]);
  legOffsets.forEach(([lx, lz], i) => {
    add(`leg-${i}`, 'box', [rat ? .07 : .12, legH, rat ? .07 : .12],
      [lx, legH / 2, lz], p.fur, { anim: `leg-${i}`, pivot: [lx, legH, lz] });
    add(`hoof-${i}`, 'box', [rat ? .08 : .13, .06, rat ? .1 : .15],
      [lx, .03, lz + .02], p.accent, { anim: `leg-${i}`, pivot: [lx, legH, lz] });
  });
  if (v.features.includes('antlers')) {
    for (const s of [-1, 1]) {
      add(`antler-${s < 0 ? 'l' : 'r'}`, 'cylinder', [.022, .034, .46, 6],
        [s * .12, headY + .34, headZ - .08], 0xe7e5e4,
        { rot: [-.25, 0, s * -.38], anim: 'head', pivot: headPivot });
      add(`antler-tine-${s < 0 ? 'l' : 'r'}`, 'cylinder', [.014, .02, .24, 5],
        [s * .2, headY + .44, headZ - .02], 0xe7e5e4,
        { rot: [.5, 0, s * -.7], anim: 'head', pivot: headPivot });
    }
  }
  if (v.features.includes('crest')) {
    add('crest', 'cone', [.06, .34, 5], [0, headY + .3, headZ - .14], p.glow,
      { rot: [-.55, 0, 0], emissive: p.glow, emissiveIntensity: .35, anim: 'head', pivot: headPivot });
  }
  if (v.features.includes('ember-mane')) {
    add('ember-mane', 'box', [.3, .42, .16], [0, neckY + .08, headZ - .3], p.glow,
      { rot: [.3, 0, 0], emissive: p.glow, emissiveIntensity: .85, anim: 'head', pivot: headPivot });
  }
  if (v.features.includes('fin')) {
    add('dorsal-fin', 'cone', [.05, .4, 4], [0, bodyY + bodySize[1] / 2 + .14, -.05], p.glow,
      { rot: [-.65, 0, 0], emissive: p.glow, emissiveIntensity: .3, anim: 'body' });
  }
  if (v.features.includes('shell-plates')) {
    for (let i = 0; i < 3; i++) {
      add(`shell-plate-${i}`, 'box', [bodySize[0] * .8, .07, .26],
        [0, bodyY + bodySize[1] / 2 + .02, .3 - i * .3], p.accent,
        { rot: [(i - 1) * .12, 0, 0], anim: 'body' });
    }
  }
  return Object.freeze({ variantId: v.id, kind: v.kind, region: v.region,
    scale: v.scale, parts: Object.freeze(parts) });
}

// ------------------------------------------------------------------ spawns
const QUALITY_COUNTS: Record<string, Record<string, number>> = Object.freeze({
  performance: Object.freeze({ deer: 3, wolf: 1, falcon: 1, 'ash-rat': 2 }),
  balanced: Object.freeze({ deer: 5, wolf: 2, falcon: 2, 'ash-rat': 4 }),
  sharp: Object.freeze({ deer: 7, wolf: 3, falcon: 3, 'ash-rat': 6 })
});
/**
 * Deterministic spawn plan around an anchor (settlement/meadow). Adapters
 * pass their own anchor/radius, so the same design fits the legacy scenes
 * and Blueprint A spoke settlements without hardcoding map coordinates.
 */
export function wildlifeSpawnPlan(region: string | null | undefined,
  { anchor = { x: 0, z: 0 }, radius = 26, seed = 7, quality = 'balanced' }: WildlifeSpawnOptions = {}): readonly WildlifeSpawnEntry[] {
  const r = normalizeWildlifeRegion(region);
  const counts = QUALITY_COUNTS[quality] || QUALITY_COUNTS.balanced;
  const plan: WildlifeSpawnEntry[] = [];
  let index = 0;
  for (const kind of WILDLIFE_KINDS) {
    // Herd/cluster centre per kind, individuals scattered deterministically.
    const clusterAngle = wildlifeHash(seed * 31 + index * 17) * Math.PI * 2;
    const clusterDist = radius * (.45 + wildlifeHash(seed * 13 + index * 7) * .45);
    const cx = anchor.x + Math.cos(clusterAngle) * clusterDist;
    const cz = anchor.z + Math.sin(clusterAngle) * clusterDist;
    for (let i = 0; i < counts[kind]; i++) {
      const a = wildlifeHash(seed * 101 + index * 37 + i * 11) * Math.PI * 2;
      const d = (kind === 'deer' ? 3.2 : kind === 'ash-rat' ? 1.8 : 5)
        * wildlifeHash(seed * 57 + index * 19 + i * 5);
      plan.push(Object.freeze({
        id: `wild-${r}-${kind}-${i}`, kind, region: r,
        variantId: `${r}-${kind}`, name: wildlifeVariant(kind, r).name,
        x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d,
        homeX: cx, homeZ: cz,
        yaw: wildlifeHash(seed * 71 + i * 3 + index) * Math.PI * 2,
        seed: seed * 1000 + index * 100 + i,
        altitude: WILDLIFE_ARCHETYPES[kind].altitude
      }));
    }
    index++;
  }
  return Object.freeze(plan);
}
export function createWildlifePopulation(region: string | null | undefined, options: WildlifeSpawnOptions = {}): WildlifeAgent[] {
  return wildlifeSpawnPlan(region, options).map(entry => createWildlifeAgent({
    id: entry.id, kind: entry.kind, region: entry.region, x: entry.x, z: entry.z,
    yaw: entry.yaw, seed: entry.seed, home: { x: entry.homeX, z: entry.homeZ },
    altitude: entry.altitude
  }));
}

/** Codex/legend entries for UI: honest ecology copy, no loot/combat claims. */
export function wildlifeCodex() {
  return WILDLIFE_VARIANTS.map(v => Object.freeze({
    id: v.id, name: v.name, kind: v.kind, region: v.region, domain: v.domain,
    role: v.role, activity: v.activity, temperament: v.temperament,
    habitat: v.habitat, features: v.features,
    behaviour: v.role === 'predator'
      ? 'Stalks and chases prey at dawn/dusk, then breaks off. Wary of people; never attacks them.'
      : v.role === 'bird'
        ? 'Circles on thermals by day, perches at night and in harsh weather.'
        : 'Wanders and grazes in loose groups, fleeing noise, people and predators; shelters in harsh weather.'
  }));
}

/** Synth ambience call level 0..1 (personal-media hook stays ineligible). */
export function wildlifeCallLevel(variant: WildlifeVariant, { hour = 12, weather = 'clear', state = 'wander' }: { hour?: number; weather?: string; state?: string } = {}) {
  const activity = wildlifeActivityAt(variant, hour);
  const stress = wildlifeWeatherStress(variant, weather);
  const stateBoost = state === 'flee' ? .5 : state === 'graze' || state === 'circle' ? .18 : 0;
  return clamp01(activity * .55 * (1 - stress) + stateBoost);
}

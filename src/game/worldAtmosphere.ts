// Shared world atmosphere — ONE design for every 3D game (mirrored verbatim
// in 3d/src/world-atmosphere.js; parity pinned by tests/checks).
// Pure + deterministic: no THREE, no Math.random, no Date. Adapters own the
// renderer/audio; this module owns time-of-day, weather, Blueprint A region
// flavour, lighting/fog/shadow budgets, particle plans, ambience mix and
// natural-disaster events. Presentation + environmental pressure only —
// story/combat rules never read this. LOCAL ONLY: no merge/publish without
// Ashley + Valerie. Canon: Blueprint A disc r4600, settlements r2300, towers
// r3700; Dark is a REGION (domain: null), never a fifth domain; Cipher is
// not a domain or a place. Spirit (fifth tower, spirit/AI/life/chakra +
// technology, linking Wind/Water/Earth/Fire) is likewise domain: null and
// never selectable: its atmosphere spoke is the convergence field where
// the spoke roads meet at the disc centre (SPIRIT_CONVERGENCE), not a
// sixth wedge and not a moved Blueprint A coordinate. NOTE (round 28):
// the 3D mirror (3d/src/world-atmosphere.js) needs the same Spirit/motes
// addition before cross-game parity is claimed again; Three.js leads.

export type WeatherKindShared = 'clear' | 'overcast' | 'rain' | 'storm' | 'fog' | 'snow' | 'ashfall' | 'petal';
export type ParticleKind = 'rain' | 'snow' | 'leaves' | 'embers' | 'mist' | 'motes';
export type RegionSpoke = 'centre' | 'wind' | 'water' | 'earth' | 'fire' | 'spirit' | 'dark';
export type DisasterKind = 'hurricane' | 'acid-rain' | 'asteroid-rain' | 'blizzard' | 'lava-rain';
export type DisasterPhase = 'none' | 'watch' | 'warning' | 'active' | 'clearing';
export type Rgb = number[];
export interface Intensities { cloud: number; rain: number; fog: number; wind: number; snow: number; ash: number; leaves: number }
export interface ParticlePlan { visible: boolean; intensity: number; count: number; opacity: number; size: number; fallSpeed: number; sway: number; driftX: number; driftZ: number; box: number; top: number; color: Rgb; animate: boolean }
export interface AmbienceLayer { level: number; filterHz: number; hook: { slot: string; runtimeEligible: boolean; fallback: string } }
export interface AtmospherePlan {
  version: number; hour: number; hourLabel: string; phase: string; daylight: number;
  twilight: number; stars: number; weather: string; weatherMode: string;
  region: string; regionId: string; regionLabel: string; domain: string | null;
  intensities: Intensities;
  sun: { direction: number[]; altitude: number; color: Rgb; intensity: number };
  moon: { direction: number[]; color: Rgb; intensity: number };
  hemisphere: { sky: Rgb; ground: Rgb; intensity: number };
  sky: { top: Rgb; mid: Rgb; horizon: Rgb; ground: Rgb };
  fog: { color: Rgb; density: number; nearFactor: number; farFactor: number };
  exposure: number;
  shadow: { enabled: boolean; mapSize: number; extent: number; bias: number; normalBias: number; radius: number; opacity: number };
  particles: Record<ParticleKind, ParticlePlan>; particleScale: number; animateParticles: boolean;
  lightning: { flash: number; strikeId: number; secondsUntilStrike: number | null; thunderDelaySeconds: number; stormy: boolean };
  ambience: { rain: AmbienceLayer; wind: AmbienceLayer; thunder: AmbienceLayer; birds: AmbienceLayer; crickets: AmbienceLayer; embers: AmbienceLayer; water: AmbienceLayer; disaster: AmbienceLayer; duckUnderMusic: number };
  disaster: { kind: string; phase: string; intensity: number } | null;
}
export interface DisasterState { kind: DisasterKind | null; phase: DisasterPhase; phaseElapsed: number; intensity: number; id: number; warnedPhase: string | null; lastSlot?: number }
export interface DisasterDef { kind: DisasterKind; label: string; regions: readonly string[] | null;
  watchSeconds: number; warningSeconds: number; activeSeconds: number; clearingSeconds: number;
  weather: WeatherKindShared; push: number; moveMultiplier: number; staminaMultiplier: number;
  visibility: number; damagePerSecond: number; contaminationPerSecond: number; shelterAdvice: string }
export interface RegionDef { id: string; spoke: RegionSpoke; domain: string | null; label: string;
  bias: Partial<Intensities>; tint: readonly number[]; daylightDamp: number; ambience: Record<string, number> }
export interface DisasterEvent { type: string; kind: string; id?: number; reason?: string }

export const ATMOSPHERE_VERSION = 3; // v3: Spirit convergence spoke + motes
export const DAY_LENGTH_SECONDS = 12 * 60; // shared design: 12-minute day
export const DAY_START_HOUR = 8;
export const WEATHER_FRONT_SECONDS = 3 * 60;

export const WEATHER_KINDS: readonly WeatherKindShared[] = Object.freeze(
  ['clear', 'overcast', 'rain', 'storm', 'fog', 'snow', 'ashfall', 'petal']);
export const PARTICLE_KINDS: readonly ParticleKind[] = Object.freeze(['rain', 'snow', 'leaves', 'embers', 'mist', 'motes']);

// Legacy names from the two engines map onto the shared kinds, never fork.
const WEATHER_ALIASES: Record<string, WeatherKindShared> = Object.freeze({
  'ash-storm': 'ashfall', ash: 'ashfall', embers: 'ashfall',
  'petal-drift': 'petal', leaves: 'petal', mist: 'fog', blizzard: 'snow',
  hurricane: 'storm', 'acid-rain': 'rain', 'lava-rain': 'ashfall',
  'asteroid-rain': 'ashfall'
});
export function normalizeWeatherKind(kind?: string | null): WeatherKindShared {
  const key = String(kind || 'clear').trim().toLowerCase();
  if ((WEATHER_KINDS as readonly string[]).includes(key)) return key as WeatherKindShared;
  return WEATHER_ALIASES[key] || 'clear';
}

// Base intensities per kind: cloud/rain/fog/wind/snow/ash/leaves, all 0..1.
export const WEATHER_INTENSITIES = Object.freeze({
  clear: Object.freeze({ cloud: .08, rain: 0, fog: 0, wind: .14, snow: 0, ash: 0, leaves: .1 }),
  overcast: Object.freeze({ cloud: .72, rain: 0, fog: .12, wind: .22, snow: 0, ash: 0, leaves: .14 }),
  rain: Object.freeze({ cloud: .9, rain: .72, fog: .22, wind: .48, snow: 0, ash: 0, leaves: .05 }),
  storm: Object.freeze({ cloud: 1, rain: 1, fog: .38, wind: .92, snow: 0, ash: 0, leaves: .3 }),
  fog: Object.freeze({ cloud: .58, rain: 0, fog: .85, wind: .08, snow: 0, ash: 0, leaves: .04 }),
  snow: Object.freeze({ cloud: .8, rain: 0, fog: .3, wind: .34, snow: .85, ash: 0, leaves: 0 }),
  ashfall: Object.freeze({ cloud: .66, rain: 0, fog: .34, wind: .42, snow: 0, ash: .85, leaves: .02 }),
  petal: Object.freeze({ cloud: .24, rain: 0, fog: .05, wind: .38, snow: 0, ash: 0, leaves: .85 })
});

// Blueprint A region flavour. `domain` is null for centre AND dark: only
// wind/water/earth/fire are domains. Biases add to weather intensities;
// tint multiplies sky/fog colour; daylightDamp dims the sun (Dark region).
export const REGION_ATMOSPHERE: Record<RegionSpoke, RegionDef> = Object.freeze({
  centre: Object.freeze({ id: 'region-centre', spoke: 'centre', domain: null, label: 'Centre',
    bias: Object.freeze({ leaves: .12 }), tint: Object.freeze([1, .98, .94]), daylightDamp: 1,
    ambience: Object.freeze({ birds: .5, water: .1 }) }),
  wind: Object.freeze({ id: 'region-wind', spoke: 'wind', domain: 'wind', label: 'Wind Region',
    bias: Object.freeze({ leaves: .45, wind: .16 }), tint: Object.freeze([.94, 1, .97]), daylightDamp: 1,
    ambience: Object.freeze({ birds: .45, wind: .3 }) }),
  water: Object.freeze({ id: 'region-water', spoke: 'water', domain: 'water', label: 'Water Region',
    bias: Object.freeze({ rain: .14, fog: .1 }), tint: Object.freeze([.9, .97, 1.04]), daylightDamp: .97,
    ambience: Object.freeze({ water: .55, birds: .3 }) }),
  earth: Object.freeze({ id: 'region-earth', spoke: 'earth', domain: 'earth', label: 'Earth Region',
    bias: Object.freeze({ leaves: .2 }), tint: Object.freeze([1.02, 1, .9]), daylightDamp: 1,
    ambience: Object.freeze({ birds: .55 }) }),
  fire: Object.freeze({ id: 'region-fire', spoke: 'fire', domain: 'fire', label: 'Fire Region',
    bias: Object.freeze({ ash: .5, fog: .08, wind: .06 }), tint: Object.freeze([1.06, .9, .8]), daylightDamp: .94,
    ambience: Object.freeze({ embers: .55, wind: .15 }) }),
  // Spirit convergence: domain null (never selectable; new operatives
  // choose Wind/Water/Earth/Fire only). Distinct behaviour, not a
  // recolour: rising motes, a thin luminous fog veil (never Dark-thick),
  // a violet horizon lift and birds+crickets together (life + technology
  // hours overlap) -- see atmosphereAt.
  spirit: Object.freeze({ id: 'region-spirit', spoke: 'spirit', domain: null, label: 'Spirit Convergence',
    bias: Object.freeze({ fog: .05, leaves: -.06 }), tint: Object.freeze([1.02, .96, 1.08]), daylightDamp: 1,
    ambience: Object.freeze({ birds: .35, crickets: .35, water: .15 }) }),
  dark: Object.freeze({ id: 'region-dark', spoke: 'dark', domain: null, label: 'Dark Region',
    bias: Object.freeze({ fog: .38, leaves: -.1 }), tint: Object.freeze([.82, .86, 1.05]), daylightDamp: .8,
    ambience: Object.freeze({ crickets: .4, wind: .2 }) })
});
/** Spirit convergence field, diorama units: the centre disc (r12, the
 *  same disc dioramaRegionAt calls 'centre'; atlas r<=368) where the
 *  five spoke roads meet. The fifth Spirit tower links the four
 *  elemental spokes, so its atmosphere gathers at their meeting point
 *  rather than claiming a sixth wedge or moving a locked coordinate.
 *  Physical Spirit-tower placement remains a platinum/Ashley world
 *  decision; this is the atmosphere spoke only. */
export const SPIRIT_CONVERGENCE = Object.freeze({ x: 0, z: 0, radius: 12 });
export function spiritConvergenceAt(x: number, z: number): boolean {
  return Number.isFinite(x) && Number.isFinite(z)
    && Math.hypot(x - SPIRIT_CONVERGENCE.x, z - SPIRIT_CONVERGENCE.z)
      <= SPIRIT_CONVERGENCE.radius;
}
export function regionAtmosphere(region?: string | null) {
  const key = String(region || 'centre').trim().toLowerCase().replace(/^region-/, '');
  return (REGION_ATMOSPHERE as Record<string, RegionDef>)[key] || REGION_ATMOSPHERE.centre;
}

// Personal-media ambience hooks: Platinum renditions replace the synth layer
// only after a hash-pinned rendition exists. None do yet, so every hook is
// ineligible and adapters must make ZERO requests (synth fallback plays).
export const PERSONAL_AMBIENCE_HOOKS = Object.freeze(Object.fromEntries(
  ['rain', 'wind', 'thunder', 'birds', 'crickets', 'embers', 'water',
    'hurricane', 'acid', 'asteroid', 'blizzard', 'lava'].map(layer => [layer,
    Object.freeze({ slot: `audio.ambience-${layer}`, runtimeEligible: false, fallback: 'synth' })])));

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const clamp01 = (v: number) => clamp(v, 0, 1);
const smoothstep = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const scale3 = (a: Rgb, s: readonly number[]): Rgb => [clamp01(a[0] * s[0]), clamp01(a[1] * s[1]), clamp01(a[2] * s[2])];
// Deterministic 0..1 hash (lightning/disaster scheduling; never Math.random).
export const atmosphereHash = (n: number): number => {
  let x = (Math.floor(Math.abs(n)) + 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97) >>> 0;
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
};

export function hourAt(elapsedSeconds: number, { dayLengthSeconds = DAY_LENGTH_SECONDS, startHour = DAY_START_HOUR }: { dayLengthSeconds?: number; startHour?: number } = {}): number {
  const e = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  return (startHour + e / Math.max(120, dayLengthSeconds) * 24) % 24;
}
export const hourLabel = (hour: number): string => {
  const h = ((hour % 24) + 24) % 24;
  return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
};
export function daylightAt(hour: number): number {
  return smoothstep(5.2, 7.2, hour) * (1 - smoothstep(18.1, 20.1, hour));
}
export function phaseAt(hour: number): string {
  if (hour >= 5 && hour < 7.5) return 'dawn';
  if (hour >= 7.5 && hour < 17.5) return 'day';
  if (hour >= 17.5 && hour < 20.5) return 'dusk';
  return 'night';
}

// ---------------------------------------------------------------- disasters
// Event layer over weather. Phases: watch (heads-up) -> warning (seek
// shelter, no harm yet) -> active (effects) -> clearing (fade out).
// Lava rain is Fire-region only; asking for it elsewhere resolves to null.
export const DISASTER_KINDS: readonly DisasterKind[] = Object.freeze(
  ['hurricane', 'acid-rain', 'asteroid-rain', 'blizzard', 'lava-rain']);
export const DISASTERS: Record<DisasterKind, DisasterDef> = Object.freeze({
  hurricane: Object.freeze({ kind: 'hurricane', label: 'Hurricane', regions: null,
    watchSeconds: 45, warningSeconds: 30, activeSeconds: 120, clearingSeconds: 30,
    weather: 'storm', push: 7.5, moveMultiplier: .62, staminaMultiplier: 1.5,
    visibility: .38, damagePerSecond: 0, contaminationPerSecond: 1.2,
    shelterAdvice: 'Get indoors or behind solid cover — debris and crosswinds outside.' }),
  'acid-rain': Object.freeze({ kind: 'acid-rain', label: 'Acid Rain', regions: null,
    watchSeconds: 40, warningSeconds: 30, activeSeconds: 105, clearingSeconds: 25,
    weather: 'rain', push: 0, moveMultiplier: .88, staminaMultiplier: 1.15,
    visibility: .55, damagePerSecond: .55, contaminationPerSecond: 4.5,
    shelterAdvice: 'Shelter under a roof or canopy — the rain burns exposed skin and gear.' }),
  'asteroid-rain': Object.freeze({ kind: 'asteroid-rain', label: 'Asteroid Rain', regions: null,
    watchSeconds: 50, warningSeconds: 35, activeSeconds: 90, clearingSeconds: 25,
    weather: 'ashfall', push: 0, moveMultiplier: .8, staminaMultiplier: 1.3,
    visibility: .6, damagePerSecond: 1.1, contaminationPerSecond: 2,
    shelterAdvice: 'Take hard cover — falling fragments strike open ground.' }),
  blizzard: Object.freeze({ kind: 'blizzard', label: 'Blizzard', regions: null,
    watchSeconds: 45, warningSeconds: 30, activeSeconds: 120, clearingSeconds: 35,
    weather: 'snow', push: 3.2, moveMultiplier: .55, staminaMultiplier: 1.65,
    visibility: .22, damagePerSecond: .3, contaminationPerSecond: 3.2,
    shelterAdvice: 'Find shelter and warmth — whiteout and wind-chill outside.' }),
  'lava-rain': Object.freeze({ kind: 'lava-rain', label: 'Lava Rain', regions: Object.freeze(['fire']),
    watchSeconds: 40, warningSeconds: 30, activeSeconds: 95, clearingSeconds: 30,
    weather: 'ashfall', push: 0, moveMultiplier: .78, staminaMultiplier: 1.35,
    visibility: .5, damagePerSecond: 1.6, contaminationPerSecond: 2.6,
    shelterAdvice: 'Get under stone cover — molten rain falls across the Fire Region.' })
});
export function disasterAllowed(kind: string, region?: string | null): boolean {
  const def = (DISASTERS as Record<string, DisasterDef>)[kind];
  if (!def) return false;
  return !def.regions || def.regions.includes(regionAtmosphere(region).spoke);
}
// Deterministic rare auto-schedule: one candidate slot every ~9 minutes of
// world time, ~38% actually fire; kind hashed, lava only in Fire region.
export function scheduledDisasterAt(elapsedSeconds: number, region = 'centre') {
  const slotSeconds = 540;
  const slot = Math.floor(Math.max(0, elapsedSeconds || 0) / slotSeconds);
  if (slot < 1) return null; // never ambush a fresh session
  const roll = atmosphereHash(slot * 31 + 7);
  if (roll > .38) return null;
  const pool = DISASTER_KINDS.filter(k => disasterAllowed(k, region));
  const kind = pool[Math.floor(atmosphereHash(slot * 57 + 13) * pool.length) % pool.length];
  const start = slot * slotSeconds + Math.floor(atmosphereHash(slot * 91 + 3) * 180);
  return Object.freeze({ kind, slot, startSeconds: start });
}
export function createDisasterState(): DisasterState {
  return { kind: null, phase: 'none', phaseElapsed: 0, intensity: 0, id: 0, warnedPhase: null };
}
// Advance the disaster machine. `trigger` forces a kind (dev/host/API);
// `auto` consults the deterministic schedule. Returns events for HUD/SFX.
export function advanceDisaster(state: DisasterState, dtSeconds: number, { elapsedSeconds = 0, region = 'centre',
  trigger = null, auto = true }: { elapsedSeconds?: number; region?: string; trigger?: DisasterKind | null; auto?: boolean } = {}): DisasterEvent[] {
  const dt = clamp(dtSeconds, 0, .25);
  const events: DisasterEvent[] = [];
  if (trigger && DISASTERS[trigger] && state.phase === 'none') {
    if (disasterAllowed(trigger, region)) {
      state.kind = trigger; state.phase = 'watch'; state.phaseElapsed = 0;
      state.id += 1; state.warnedPhase = null;
      events.push({ type: 'disaster-watch', kind: trigger, id: state.id });
    } else events.push({ type: 'disaster-rejected', kind: trigger, reason: 'region' });
  }
  if (state.phase === 'none' && auto) {
    const due = scheduledDisasterAt(elapsedSeconds, region);
    if (due && elapsedSeconds >= due.startSeconds
      && elapsedSeconds < due.startSeconds + 5 && state.lastSlot !== due.slot) {
      state.lastSlot = due.slot; state.kind = due.kind as DisasterKind; state.phase = 'watch';
      state.phaseElapsed = 0; state.id += 1; state.warnedPhase = null;
      events.push({ type: 'disaster-watch', kind: due.kind, id: state.id });
    }
  }
  if (state.phase === 'none') { state.intensity = 0; return events; }
  const def = (DISASTERS as Record<string, DisasterDef>)[state.kind as string];
  state.phaseElapsed += dt;
  const durations: Record<string, number> = { watch: def.watchSeconds, warning: def.warningSeconds,
    active: def.activeSeconds, clearing: def.clearingSeconds };
  const order: DisasterPhase[] = ['watch', 'warning', 'active', 'clearing', 'none'];
  if (state.phaseElapsed >= durations[state.phase]) {
    state.phase = order[order.indexOf(state.phase) + 1];
    state.phaseElapsed = 0;
    if (state.phase === 'none') {
      events.push({ type: 'disaster-ended', kind: def.kind, id: state.id });
      state.kind = null; state.intensity = 0; return events;
    }
    events.push({ type: `disaster-${state.phase}`, kind: def.kind, id: state.id });
  }
  const t = state.phaseElapsed / durations[state.phase];
  state.intensity = state.phase === 'watch' ? .12 * t
    : state.phase === 'warning' ? .12 + .38 * t
    : state.phase === 'active' ? .5 + .5 * Math.min(1, t * 4)
    : 1 - t; // clearing
  return events;
}
export function disasterSnapshot(state: DisasterState | null, { sheltered = false }: { sheltered?: boolean } = {}) {
  if (!state || state.phase === 'none' || !state.kind) {
    return Object.freeze({ active: false, kind: null, label: null, phase: 'none',
      intensity: 0, secondsLeft: 0, sheltered, moveMultiplier: 1,
      staminaMultiplier: 1, visibility: 1, push: 0, damagePerSecond: 0,
      contaminationPerSecond: 0, warning: null });
  }
  const def = (DISASTERS as Record<string, DisasterDef>)[state.kind as string];
  const harming = state.phase === 'active' && !sheltered;
  const secondsLeft = Math.max(0, Math.ceil(
    ({ watch: def.watchSeconds, warning: def.warningSeconds,
      active: def.activeSeconds, clearing: def.clearingSeconds } as Record<string, number>)[state.phase] - state.phaseElapsed));
  return Object.freeze({
    active: state.phase === 'active', kind: def.kind, label: def.label,
    phase: state.phase, intensity: state.intensity, secondsLeft, sheltered,
    moveMultiplier: lerp(1, def.moveMultiplier, state.intensity),
    staminaMultiplier: lerp(1, def.staminaMultiplier, state.intensity),
    visibility: lerp(1, def.visibility, state.intensity),
    push: sheltered ? 0 : def.push * state.intensity,
    damagePerSecond: harming ? def.damagePerSecond * state.intensity : 0,
    contaminationPerSecond: harming ? def.contaminationPerSecond * state.intensity : 0,
    warning: Object.freeze({
      level: state.phase === 'watch' ? 'watch' : state.phase === 'clearing' ? 'clearing' : 'warning',
      title: `${def.label} ${state.phase === 'watch' ? 'watch' : state.phase === 'clearing' ? 'clearing' : 'warning'}`,
      advice: def.shelterAdvice, secondsLeft })
  });
}
// Shelter: explicit cover flag, indoors, or within a shelter point's radius.
export function isSheltered(position: { x: number; z: number } | null, { indoors = false, underCover = false, shelters = [] }: { indoors?: boolean; underCover?: boolean; shelters?: { x: number; z: number; radius?: number }[] } = {}): boolean {
  if (indoors || underCover) return true;
  if (!position || ![position.x, position.z].every(Number.isFinite)) return false;
  return shelters.some(s => s && Number.isFinite(s.x) && Number.isFinite(s.z)
    && Math.hypot(position.x - s.x, position.z - s.z) <= (Number.isFinite(s.radius) ? (s.radius as number) : 6));
}

// ------------------------------------------------------------------- plan
const QUALITY: Record<string, { particleScale: number; shadowMapSize: number; shadowExtent: number; shadows: boolean }> = Object.freeze({
  performance: Object.freeze({ particleScale: .35, shadowMapSize: 512, shadowExtent: 26, shadows: false }),
  balanced: Object.freeze({ particleScale: .65, shadowMapSize: 1024, shadowExtent: 38, shadows: true }),
  sharp: Object.freeze({ particleScale: 1, shadowMapSize: 2048, shadowExtent: 52, shadows: true }),
  cinematic: Object.freeze({ particleScale: 1.15, shadowMapSize: 2048, shadowExtent: 64, shadows: true })
});
const PARTICLE_BASE: Record<ParticleKind, { count: number; size: number; fallSpeed: number; sway: number; box: number; top: number; color: Rgb }> = Object.freeze({
  rain: Object.freeze({ count: 900, size: .14, fallSpeed: 17, sway: .2, box: 26, top: 24, color: [.62, .76, .9] }),
  snow: Object.freeze({ count: 700, size: .2, fallSpeed: 2.6, sway: 1.6, box: 26, top: 22, color: [.97, .98, 1] }),
  leaves: Object.freeze({ count: 280, size: .3, fallSpeed: 1.1, sway: 2.4, box: 24, top: 14, color: [.85, .62, .78] }),
  embers: Object.freeze({ count: 340, size: .17, fallSpeed: -1.4, sway: 1.1, box: 24, top: 16, color: [1, .55, .22] }),
  mist: Object.freeze({ count: 150, size: 2.4, fallSpeed: .05, sway: .5, box: 28, top: 3.2, color: [.78, .84, .86] }),
  // Spirit motes: slow RISE (negative fallSpeed, like embers but a
  // quarter of the speed and no heat), wide sway, pale violet-white.
  motes: Object.freeze({ count: 220, size: .16, fallSpeed: -.35, sway: 2.8, box: 20, top: 9, color: [.92, .85, 1] })
});
const SKY: Record<string, Record<'top' | 'mid' | 'horizon' | 'ground', Rgb>> = Object.freeze({
  night: Object.freeze({ top: [.01, .02, .07], mid: [.04, .07, .16], horizon: [.1, .1, .24], ground: [.02, .02, .04] }),
  dawn: Object.freeze({ top: [.16, .2, .48], mid: [.48, .36, .58], horizon: [1, .62, .36], ground: [.1, .08, .1] }),
  day: Object.freeze({ top: [.11, .3, .75], mid: [.38, .65, .98], horizon: [.8, .84, .88], ground: [.2, .24, .3] }),
  dusk: Object.freeze({ top: [.12, .08, .3], mid: [.49, .22, .62], horizon: [1, .45, .14], ground: [.12, .09, .14] })
});
function skyAt(hour: number, daylight: number) {
  const dawnW = smoothstep(4.8, 6.4, hour) * (1 - smoothstep(7, 8.6, hour));
  const duskW = smoothstep(17.2, 18.8, hour) * (1 - smoothstep(19.6, 21, hour));
  const mix = (key: 'top' | 'mid' | 'horizon' | 'ground'): Rgb => {
    let c = lerp3(SKY.night[key], SKY.day[key], daylight);
    c = lerp3(c, SKY.dawn[key], dawnW * .85);
    return lerp3(c, SKY.dusk[key], duskW * .85);
  };
  return { top: mix('top'), mid: mix('mid'), horizon: mix('horizon'), ground: mix('ground'),
    twilight: Math.max(dawnW, duskW) };
}

// The one resolver both engines call each frame (cheap; no allocation of
// geometries — plain numbers/arrays for the adapter to apply + blend).
export interface AtmosphereInput {
  hour?: number; weather?: string; intensities?: Partial<Intensities> | null; region?: string;
  quality?: string; reducedMotion?: boolean; weatherEffects?: string;
  saveData?: boolean; effectiveType?: string; elapsedSeconds?: number;
  disaster?: { kind: DisasterKind; phase: string; intensity: number } | null;
}
export function atmosphereAt({
  hour = DAY_START_HOUR, weather = 'clear', intensities = null, region = 'centre',
  quality = 'balanced', reducedMotion = false, weatherEffects = 'auto',
  saveData = false, effectiveType = '', elapsedSeconds = 0, disaster = null
}: AtmosphereInput = {}): AtmospherePlan {
  const reg = regionAtmosphere(region);
  const kind = normalizeWeatherKind(weather);
  const base: Intensities = { ...WEATHER_INTENSITIES[kind], ...(intensities || {}) };
  const dis = disaster && disaster.kind ? disaster : null;
  const disDef = dis ? (DISASTERS as Record<string, DisasterDef>)[dis.kind] : null;
  const disI = dis ? clamp01(dis.intensity) : 0;
  if (dis && disDef && disI > 0) {
    const target = WEATHER_INTENSITIES[disDef.weather as WeatherKindShared];
    for (const k of Object.keys(target) as (keyof Intensities)[]) base[k] = lerp(base[k] ?? 0, Math.max(base[k] ?? 0, target[k]), disI);
    if (dis.kind === 'hurricane') { base.wind = lerp(base.wind, 1, disI); base.leaves = lerp(base.leaves, .8, disI); }
    if (dis.kind === 'blizzard') { base.snow = lerp(base.snow, 1, disI); base.wind = lerp(base.wind, .95, disI); base.fog = lerp(base.fog, .8, disI); }
    if (dis.kind === 'lava-rain') base.ash = lerp(base.ash, 1, disI);
    if (dis.kind === 'asteroid-rain') base.ash = lerp(base.ash, .9, disI);
    if (dis.kind === 'acid-rain') base.rain = lerp(base.rain, .95, disI);
  }
  const slow = saveData === true || /(^|-)2g$/.test(String(effectiveType));
  const mode = weatherEffects === 'off' ? 'off'
    : weatherEffects === 'reduced' || (weatherEffects !== 'full' && (slow || quality === 'performance'))
      ? 'reduced' : 'full';
  const effectScale = mode === 'off' ? 0 : mode === 'reduced' ? .45 : 1;
  const q = QUALITY[quality] || QUALITY.balanced;
  const particleScale = q.particleScale * effectScale * (reducedMotion ? .3 : 1);

  const h = ((hour % 24) + 24) % 24;
  const daylight = daylightAt(h) * reg.daylightDamp;
  const sunAngle = (h - 6) / 12 * Math.PI;
  const sunDirRaw = [Math.cos(sunAngle), Math.sin(sunAngle), .42];
  const sunLen = Math.hypot(...sunDirRaw);
  const sunDir = sunDirRaw.map(v => v / sunLen);
  const moonDir = [-sunDir[0], Math.max(.18, -sunDir[1]), -sunDir[2]];
  const sky = skyAt(h, daylightAt(h));
  const grey = [.42, .47, .5];
  const cloudGrey = clamp01(base.cloud) * .55 * effectScale + disI * .2;
  for (const key of ['top', 'mid', 'horizon'] as const) sky[key] = scale3(lerp3(sky[key], grey, cloudGrey * daylight), reg.tint);
  // Spirit horizon lift: the convergence veil glows pale violet even at
  // midday (scaled down as cloud closes over it); no other spoke does this.
  if (reg.spoke === 'spirit') sky.horizon = lerp3(sky.horizon, [.78, .68, .95], .18 * (1 - clamp01(base.cloud) * .7));
  if (dis?.kind === 'acid-rain') sky.horizon = lerp3(sky.horizon, [.45, .75, .3], disI * .45);
  if (dis?.kind === 'lava-rain' || dis?.kind === 'asteroid-rain') sky.horizon = lerp3(sky.horizon, [.85, .35, .12], disI * .5);
  if (dis?.kind === 'blizzard') sky.horizon = lerp3(sky.horizon, [.9, .93, .97], disI * .6);

  const inten = {} as Intensities;
  for (const k of ['cloud', 'rain', 'fog', 'wind', 'snow', 'ash', 'leaves'] as (keyof Intensities)[]) {
    inten[k] = clamp01((base[k] ?? 0) + ((reg.bias as Partial<Intensities>)[k] ?? 0) * (mode === 'off' ? 0 : 1));
    if (mode === 'off') inten[k] = k === 'cloud' ? .08 : k === 'wind' ? .12 : 0;
    else if (mode === 'reduced') inten[k] *= .6;
  }
  // Lightning: deterministic strikes while stormy; flash envelope ~0.12s.
  const stormy = inten.rain > .72 && inten.cloud > .82;
  const strikeWindow = 7.3;
  const strikeIndex = Math.floor(elapsedSeconds / strikeWindow);
  const strikeAt = strikeIndex * strikeWindow + atmosphereHash(strikeIndex * 17 + 5) * 4;
  const sinceStrike = elapsedSeconds - strikeAt;
  const flash = stormy && !reducedMotion && mode === 'full'
    && sinceStrike >= 0 && sinceStrike < .14 ? (1 - sinceStrike / .14) : 0;
  const baseFogDensity = clamp(.0022 + inten.fog * .016 + inten.rain * .003 + inten.snow * .006
    + (1 - daylight) * .002 + disI * .006, .001, .045);
  // Spirit fog is a thin luminous veil, never Dark-thick: weather fog is
  // damped to 70% and a small constant veil is added, so the convergence
  // always reads clear-but-glowing instead of murky.
  const fogDensity = reg.spoke === 'spirit'
    ? clamp(baseFogDensity * .7 + .0012, .001, .045) : baseFogDensity;

  const particleFor = (name: ParticleKind, intensity: number, opacityScale: number, colorOverride: Rgb | null = null, sizeScale = 1, fallScale = 1): ParticlePlan => {
    const b = PARTICLE_BASE[name];
    const visible = intensity > .04 && particleScale > 0;
    return { visible, intensity, count: visible ? Math.round(b.count * particleScale * clamp01(intensity * 1.15)) : 0,
      opacity: visible ? clamp01(opacityScale * intensity) : 0, size: b.size * sizeScale,
      fallSpeed: b.fallSpeed * fallScale, sway: reducedMotion ? 0 : b.sway,
      // Motes hang in the convergence field: wind barely moves them.
      driftX: inten.wind * (name === 'rain' ? 5 : name === 'motes' ? 1.1 : 3.2),
      driftZ: inten.wind * (name === 'motes' ? .5 : 1.4),
      box: b.box, top: b.top, color: colorOverride || b.color, animate: !reducedMotion && visible };
  };
  const particles = {
    rain: particleFor('rain', inten.rain, .85,
      dis?.kind === 'acid-rain' ? [.45, .95, .35] : null, 1, dis?.kind === 'hurricane' ? 1.5 : 1),
    snow: particleFor('snow', inten.snow, .95, null, dis?.kind === 'blizzard' ? 1.3 : 1,
      dis?.kind === 'blizzard' ? 2.2 : 1),
    leaves: particleFor('leaves', inten.leaves, .8, null, 1, dis?.kind === 'hurricane' ? 3 : 1),
    embers: particleFor('embers', inten.ash, .9,
      dis?.kind === 'lava-rain' ? [1, .38, .08] : dis?.kind === 'asteroid-rain' ? [1, .72, .4] : null,
      dis?.kind === 'lava-rain' ? 2.1 : dis?.kind === 'asteroid-rain' ? 1.7 : 1,
      dis?.kind === 'lava-rain' ? -7 : dis?.kind === 'asteroid-rain' ? -11 : 1),
    mist: particleFor('mist', inten.fog, .5),
    // Motes exist ONLY in the Spirit convergence; rain washes them out,
    // snow thins them, weather-off/reduced/perf shed via particleScale
    // and mode exactly like every other field (no strobe: slow rise).
    motes: particleFor('motes',
      reg.spoke === 'spirit' && mode !== 'off'
        ? clamp01(.85 - inten.rain * .9 - inten.snow * .5) * (mode === 'reduced' ? .55 : 1)
        : 0, .75)
  };
  // Asteroid/lava fall downward fast: fallSpeed sign flips via negative scale
  // above (embers normally rise). Keep explicit for adapters/tests.
  const amb = reg.ambience as Record<string, number>;
  const layer = (name: string, level: number, filterHz: number): AmbienceLayer => ({ level: clamp01(level), filterHz,
    hook: (PERSONAL_AMBIENCE_HOOKS as Record<string, AmbienceLayer['hook']>)[name] });
  const ambience = {
    rain: layer('rain', inten.rain * .55, 1100 + inten.rain * 700),
    wind: layer('wind', inten.wind * .4 + (amb.wind || 0) * .3, 380 + inten.wind * 520),
    thunder: layer('thunder', stormy ? .8 : 0, 120),
    birds: layer('birds', daylight * (1 - inten.cloud) * (amb.birds || .25), 3200),
    crickets: layer('crickets', (1 - daylight) * (amb.crickets || .3) * (1 - inten.rain), 4600),
    embers: layer('embers', inten.ash * .4 + (amb.embers || 0) * .35, 700),
    water: layer('water', (amb.water || 0) * .5, 900),
    disaster: dis ? layer(dis.kind === 'acid-rain' ? 'acid' : dis.kind === 'asteroid-rain' ? 'asteroid'
      : dis.kind === 'lava-rain' ? 'lava' : dis.kind, disI * .85, 300) : layer('wind', 0, 300),
    duckUnderMusic: .55
  };
  return {
    version: ATMOSPHERE_VERSION, hour: h, hourLabel: hourLabel(h), phase: phaseAt(h),
    daylight, twilight: sky.twilight, stars: clamp01(1 - daylight - inten.cloud * .7),
    weather: mode === 'off' ? 'clear' : kind, weatherMode: mode,
    region: reg.spoke, regionId: reg.id, regionLabel: reg.label, domain: reg.domain,
    intensities: inten,
    sun: { direction: sunDir, altitude: Math.sin(sunAngle),
      color: lerp3([1, .55, .3], [1, .92, .8], daylight),
      intensity: daylight * 2.4 * (1 - inten.cloud * .5) + flash * 1.6 },
    moon: { direction: moonDir, color: [.62, .7, 1],
      intensity: (1 - daylight) * .55 * (1 - inten.cloud * .6) },
    hemisphere: { sky: lerp3([.1, .14, .28], [.72, .85, .95], daylight),
      ground: lerp3([.04, .04, .06], [.32, .3, .24], daylight),
      intensity: .34 + daylight * .75 + flash * .5 },
    sky: { top: sky.top, mid: sky.mid, horizon: sky.horizon, ground: sky.ground },
    fog: { color: sky.horizon, density: fogDensity,
      nearFactor: clamp(1 - inten.fog * .55 - disI * .3, .25, 1),
      farFactor: clamp(1 - inten.fog * .58 - inten.rain * .12 - inten.snow * .2 - disI * .35, .18, 1) },
    exposure: .74 + daylight * .34 - inten.cloud * .06 + flash * .35,
    shadow: { enabled: q.shadows && daylight > .04, mapSize: q.shadowMapSize,
      extent: q.shadowExtent, bias: -.0005, normalBias: .02, radius: 2 + inten.cloud * 3,
      opacity: clamp01(daylight * (1 - inten.cloud * .65)) },
    particles, particleScale, animateParticles: !reducedMotion && particleScale > 0,
    lightning: { flash, strikeId: stormy ? strikeIndex : -1,
      secondsUntilStrike: stormy ? Math.max(0, strikeAt + (sinceStrike > .14 ? strikeWindow : 0) - elapsedSeconds) : null,
      thunderDelaySeconds: .4 + atmosphereHash(strikeIndex * 29 + 11) * 1.8, stormy },
    ambience,
    disaster: dis ? { kind: dis.kind, phase: dis.phase, intensity: disI } : null
  };
}

// Crossfade two plans (weather front / region / preset change): numeric
// leaves + colour arrays lerp; labels/booleans take the target once the
// blend passes half. Rate ~0.35/s gives a soft ~4s front.
export function blendAtmosphere(previous: AtmospherePlan | null, target: AtmospherePlan, dtSeconds: number, rate = .35): AtmospherePlan {
  if (!previous) return target;
  const alpha = 1 - Math.exp(-Math.max(0, dtSeconds || 0) * rate);
  const walk = (a: unknown, b: unknown): unknown => {
    if (typeof b === 'number') return typeof a === 'number' && Number.isFinite(a) ? lerp(a, b, alpha) : b;
    if (Array.isArray(b)) return b.map((v, i) => walk(Array.isArray(a) ? a[i] : undefined, v));
    if (b && typeof b === 'object') {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(b)) out[k] = walk(a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined, (b as Record<string, unknown>)[k]);
      return out;
    }
    return alpha > .5 || a === undefined ? b : a;
  };
  return walk(previous, target) as AtmospherePlan;
}

// Deterministic particle field seeding + stepping, shared by both engines
// (replaces per-engine Math.random loops). Positions are local to a box
// centred on the camera/player; adapters move the Points object.
export function seedParticleField(count: number, { box = 26, top = 24, seed = 1 }: { box?: number; top?: number; seed?: number } = {}): Float32Array {
  const positions = new Float32Array(Math.max(0, count) * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (atmosphereHash(seed * 100003 + i * 3) * 2 - 1) * box;
    positions[i * 3 + 1] = atmosphereHash(seed * 200003 + i * 3 + 1) * top;
    positions[i * 3 + 2] = (atmosphereHash(seed * 300007 + i * 3 + 2) * 2 - 1) * box;
  }
  return positions;
}
export function stepParticleField(positions: Float32Array, plan: ParticlePlan, dtSeconds: number, elapsedSeconds = 0): number {
  if (!positions || !plan?.visible || !plan.animate) return 0;
  const dt = clamp(dtSeconds, 0, .05);
  const active = Math.min(positions.length / 3, plan.count || 0);
  for (let i = 0; i < active; i++) {
    const o = i * 3;
    const sway = plan.sway ? Math.sin(elapsedSeconds * 1.7 + i * 1.37) * plan.sway : 0;
    positions[o] += (plan.driftX + sway) * dt;
    positions[o + 1] -= plan.fallSpeed * dt;
    positions[o + 2] += (plan.driftZ + sway * .6) * dt;
    if (positions[o + 1] < 0) positions[o + 1] += plan.top;
    if (positions[o + 1] > plan.top) positions[o + 1] -= plan.top;
    if (positions[o] > plan.box) positions[o] -= plan.box * 2;
    if (positions[o] < -plan.box) positions[o] += plan.box * 2;
    if (positions[o + 2] > plan.box) positions[o + 2] -= plan.box * 2;
    if (positions[o + 2] < -plan.box) positions[o + 2] += plan.box * 2;
  }
  return active;
}

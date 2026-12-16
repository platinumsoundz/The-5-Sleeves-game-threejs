// Handover systems mirror (2026-12-14) — LOCAL ONLY, Ashley + Valerie gate.
// Reference: platinumsoundz/The-5-Sleeves-3D @ port/platinum-designs
// docs/HANDOVER_2026-12-14.md + platinum-port/{navigation-map,travel-tuning,
// sleeve-screen,dev-tools,media,transitions,host-adapter}.js (scaffolds,
// not host-wired/playtested there). This module integrates the missing
// pieces into the local Three.js host WITHOUT duplicating existing owners:
//   atlasMirror.ts  owns Blueprint A coordinates (rounded locked integers)
//   presentation.ts owns BGM/background/startup media slots + settings
//   audio.ts        owns playback; WorldMapModal/Minimap own map chrome
//   menuNavigation  owns menu keys/gamepad; App owns mode/scene state
// Canon: Blueprint A disc r4600, 4 domains (Wind/Water/Earth/Fire), Dark is
// a region/identity NOT a domain, Ajaye's blue Sleeve is LEFT forearm only,
// Cipher appears only after the first tower, Rebind stabilises (not fixes).
// Nothing here teleports, grants, persists, or unlocks: fast-travel/dev
// execution requires explicit host callbacks (server-authoritative in MP).

import {
  ATLAS_DISC, ATLAS_REGIONS, ATLAS_ROADS, ATLAS_SETTLEMENTS, ATLAS_TOWERS,
  type AtlasPoint,
} from './atlasMirror';
import {
  BACKGROUND_SLOTS, BGM_CUES, HANDOVER_MEDIA_SLOTS, STARTUP_SLOT, TRANSITION_FADE_MS,
  type BackgroundSlot, type BgmCue, type HandoverMediaSlot,
} from './presentation';
import type { ElementDomain, GameMode, MusicTrackId } from '../types/game';

export const HANDOVER_GATE = 'local-only; no merge/publish without Ashley + Valerie' as const;
export const CANON = Object.freeze({
  blueprint: 'A', discRadius: ATLAS_DISC.radius, domains: ['wind', 'water', 'earth', 'fire'] as const,
  darkIsDomain: false, ajayeSleeveSide: 'left' as const, ajayeSleeveColour: 'blue',
  cipherAfterFirstTower: true, rebind: 'stabilises, does not fix',
});
export const cipherAvailable = (firstTowerStabilised: boolean): boolean => firstTowerStabilised === true;

// ---------------------------------------------------------------- navigation
export type WaypointKind = 'centre-settlement' | 'training-yard' | 'settlement' | 'tower' | 'road-via';
export interface Waypoint {
  readonly id: string; readonly kind: WaypointKind; readonly label: string;
  readonly region: string | null; readonly domain: string | null;
  readonly bearingDeg: number | null; readonly position: AtlasPoint;
}
const wp = (w: Waypoint): Waypoint => Object.freeze({ ...w, position: Object.freeze({ ...w.position }) });
/** 17 waypoints as reference: centre settlement + Training Yard (both 0,0),
 *  5 settlements, 5 towers, 5 road-via points. Vector/exact-coord only —
 *  concept/AI art is never a navigation background (no image param exists). */
export const WAYPOINTS: readonly Waypoint[] = Object.freeze([
  wp({ id: 'settlement-centre', kind: 'centre-settlement', label: 'Centre Settlement', region: null, domain: null, bearingDeg: null, position: { x: 0, z: 0 } }),
  wp({ id: 'training-yard', kind: 'training-yard', label: 'Training Yard', region: null, domain: null, bearingDeg: null, position: { x: 0, z: 0 } }),
  ...ATLAS_SETTLEMENTS.filter((s) => !s.isCentre).map((s) => wp({
    id: s.id, kind: 'settlement', label: s.label, region: s.affiliation, domain: s.domain,
    bearingDeg: s.bearingDeg, position: s.position,
  })),
  ...ATLAS_TOWERS.map((t) => wp({
    id: t.id, kind: 'tower', label: t.label, region: t.affiliation, domain: t.domain,
    bearingDeg: t.bearingDeg, position: t.position,
  })),
  ...ATLAS_ROADS.map((r) => {
    const s = ATLAS_SETTLEMENTS.find((x) => x.id === r.toSettlementId);
    return wp({
      id: `road-via-${r.affiliation}`, kind: 'road-via',
      label: `${r.affiliation[0].toUpperCase()}${r.affiliation.slice(1)} Road via Settlement`,
      region: r.affiliation, domain: r.domain, bearingDeg: s?.bearingDeg ?? null,
      position: s?.position ?? r.position,
    });
  }),
]);
export const waypointById = (id: unknown): Waypoint | null =>
  WAYPOINTS.find((w) => w.id === id) ?? null;
export const waypointsInRegion = (region: string): Waypoint[] => WAYPOINTS.filter((w) => w.region === region);

export interface MapRect { x: number; y: number; width: number; height: number }
export interface MapView {
  kind: 'disc' | 'region' | 'player'; rect: MapRect; centre: AtlasPoint;
  scale: number; rotationDeg: number; regionId: string | null;
}
const fit = (rect: MapRect, w: number, h: number, pad = 2) =>
  Math.min(Math.max(1, rect.width - pad * 2) / w, Math.max(1, rect.height - pad * 2) / h);
const view = (kind: MapView['kind'], rect: MapRect, centre: AtlasPoint, scale: number,
  opts: { rotateWithPlayer?: boolean; playerBearingDeg?: number; regionId?: string } = {}): MapView =>
  Object.freeze({ kind, rect: Object.freeze({ ...rect }), centre: Object.freeze({ ...centre }), scale,
    rotationDeg: opts.rotateWithPlayer ? -(((opts.playerBearingDeg ?? 0) % 360 + 360) % 360) : 0,
    regionId: opts.regionId ?? null });
export const discView = (rect: MapRect, opts = {}): MapView =>
  view('disc', rect, { x: 0, z: 0 }, fit(rect, ATLAS_DISC.radius * 2, ATLAS_DISC.radius * 2), opts);
export function regionWedgePoints(regionId: string, steps = 12): AtlasPoint[] {
  const r = ATLAS_REGIONS.find((x) => x.affiliation === regionId || x.id === regionId);
  if (!r) throw new Error(`unknown region: ${regionId}`);
  const pts: AtlasPoint[] = [{ x: 0, z: 0 }];
  for (let i = 0; i <= steps; i++) {
    const b = (r.bearingDeg - r.halfAngleDeg + (2 * r.halfAngleDeg * i) / steps) * Math.PI / 180;
    pts.push({ x: Math.sin(b) * ATLAS_DISC.radius, z: -Math.cos(b) * ATLAS_DISC.radius });
  }
  return pts;
}
export function regionView(rect: MapRect, regionId: string, opts = {}): MapView {
  const pts = regionWedgePoints(regionId);
  const xs = pts.map((p) => p.x); const zs = pts.map((p) => p.z);
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return view('region', rect, { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 },
    fit(rect, maxX - minX, maxZ - minZ), { ...opts, regionId });
}
export const playerView = (rect: MapRect, pos: AtlasPoint, opts: { worldRadius?: number; rotateWithPlayer?: boolean; playerBearingDeg?: number } = {}): MapView =>
  view('player', rect, pos, fit(rect, (opts.worldRadius ?? 600) * 2, (opts.worldRadius ?? 600) * 2, 0), opts);
/** North = -z. Exact inverses (harness round-tripped). */
export function worldToMap(v: MapView, p: AtlasPoint): { x: number; y: number } {
  const dx = (p.x - v.centre.x) * v.scale; const dz = (p.z - v.centre.z) * v.scale;
  const a = v.rotationDeg * Math.PI / 180; const c = Math.cos(a); const s = Math.sin(a);
  return { x: v.rect.x + v.rect.width / 2 + dx * c - dz * s, y: v.rect.y + v.rect.height / 2 + dx * s + dz * c };
}
export function mapToWorld(v: MapView, m: { x: number; y: number }): AtlasPoint {
  const mx = m.x - (v.rect.x + v.rect.width / 2); const my = m.y - (v.rect.y + v.rect.height / 2);
  const a = -v.rotationDeg * Math.PI / 180; const c = Math.cos(a); const s = Math.sin(a);
  return { x: v.centre.x + (mx * c - my * s) / v.scale, z: v.centre.z + (mx * s + my * c) / v.scale };
}
export const bearingBetween = (from: AtlasPoint, to: AtlasPoint): number =>
  ((Math.atan2(to.x - from.x, -(to.z - from.z)) * 180 / Math.PI) + 360) % 360;
export const relativeBearingDeg = (player: number, target: number): number =>
  ((target - player + 540) % 360) - 180;
export const cardinalOf = (deg: number): string =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
export interface Guidance { distance: number; bearingDeg: number; cardinal: string; relativeBearingDeg: number | null; arrived: boolean }
export function guidanceTo(from: AtlasPoint, target: AtlasPoint, playerBearingDeg?: number): Guidance {
  const distance = Math.hypot(target.x - from.x, target.z - from.z);
  const bearingDeg = bearingBetween(from, target);
  return { distance, bearingDeg, cardinal: cardinalOf(bearingDeg),
    relativeBearingDeg: playerBearingDeg == null ? null : relativeBearingDeg(playerBearingDeg, bearingDeg),
    arrived: distance <= 24 };
}
/** Suggested spoke route (not pathfinding): same spoke direct, else via centre. */
export function suggestedRoute(from: AtlasPoint, target: Waypoint): AtlasPoint[] {
  const sameSpoke = target.region != null && Math.abs(relativeBearingDeg(bearingBetween({ x: 0, z: 0 }, from), target.bearingDeg ?? -999)) < 1;
  return sameSpoke || (from.x === 0 && from.z === 0) ? [from, target.position] : [from, { x: 0, z: 0 }, target.position];
}
export function edgeIndicator(v: MapView, p: AtlasPoint, inset = 14): { x: number; y: number; onScreen: boolean; angleRad: number } {
  const m = worldToMap(v, p); const cx = v.rect.x + v.rect.width / 2; const cy = v.rect.y + v.rect.height / 2;
  const onScreen = m.x >= v.rect.x && m.x <= v.rect.x + v.rect.width && m.y >= v.rect.y && m.y <= v.rect.y + v.rect.height;
  if (onScreen) return { ...m, onScreen, angleRad: Math.atan2(m.y - cy, m.x - cx) };
  const dx = m.x - cx; const dy = m.y - cy;
  const t = Math.min(dx ? (v.rect.width / 2 - inset) / Math.abs(dx) : Infinity,
    dy ? (v.rect.height / 2 - inset) / Math.abs(dy) : Infinity);
  return { x: cx + dx * t, y: cy + dy * t, onScreen, angleRad: Math.atan2(dy, dx) };
}
export type HostStateHook = ((id: string) => boolean) | ReadonlySet<string> | readonly string[] | Record<string, boolean> | undefined;
const hookHas = (hook: HostStateHook, id: string): boolean | null => {
  if (!hook) return null;
  if (typeof hook === 'function') return hook(id);
  if (hook instanceof Set || Array.isArray(hook)) return (hook as ReadonlySet<string>).has?.(id) ?? (hook as readonly string[]).includes(id);
  return (hook as Record<string, boolean>)[id] === true;
};
export interface AnnotatedWaypoint extends Waypoint { discovered: boolean | null; stabilised: boolean | null; marker: 'normal' | 'undiscovered' | 'stabilised' }
export const annotateWaypoint = (w: Waypoint, hooks: { isDiscovered?: HostStateHook; isStabilised?: HostStateHook } = {}): AnnotatedWaypoint => {
  const discovered = hookHas(hooks.isDiscovered, w.id);
  const stabilised = w.kind === 'tower' ? hookHas(hooks.isStabilised, w.id) : null;
  return { ...w, discovered, stabilised, marker: stabilised ? 'stabilised' : discovered === false ? 'undiscovered' : 'normal' };
};
export function createNavigation(hooks: { isDiscovered?: HostStateHook; isStabilised?: HostStateHook } = {}) {
  let current: Waypoint | { id: 'custom'; label: 'Custom waypoint'; position: AtlasPoint } | null = null;
  return {
    listWaypoints: () => WAYPOINTS.map((w) => annotateWaypoint(w, hooks)),
    setWaypoint: (idOrPoint: string | AtlasPoint) => {
      current = typeof idOrPoint === 'string' ? waypointById(idOrPoint)
        : { id: 'custom', label: 'Custom waypoint', position: clampToDisc(idOrPoint) };
      return current;
    },
    setCustomWaypointFromMap: (v: MapView, m: { x: number; y: number }) => {
      const snap = WAYPOINTS.find((w) => { const p = worldToMap(v, w.position); return Math.hypot(p.x - m.x, p.y - m.y) <= 14; });
      current = snap ?? { id: 'custom', label: 'Custom waypoint', position: clampToDisc(mapToWorld(v, m)) };
      return current;
    },
    clearWaypoint: () => { current = null; },
    waypoint: () => current,
    guidance: (from: AtlasPoint, playerBearingDeg?: number) =>
      current ? guidanceTo(from, current.position, playerBearingDeg) : null,
    route: (from: AtlasPoint) => current && 'kind' in current ? suggestedRoute(from, current) : current ? [from, current.position] : [],
  };
}
export const clampToDisc = (p: AtlasPoint): AtlasPoint => {
  const r = Math.hypot(p.x, p.z);
  return r <= ATLAS_DISC.radius ? { ...p } : { x: p.x / r * ATLAS_DISC.radius, z: p.z / r * ATLAS_DISC.radius };
};

// -------------------------------------------------------------------- travel
// Reference proposals pending Valerie/Ashley + playtest; scale kept (9,200).
export const TRAVEL = Object.freeze({
  foot: Object.freeze({ walk: 7, sprint: 12, roadMultiplier: 1.15, roadHalfWidth: 12, staminaMax: 100,
    sprintDrainPerSec: 4, regenPerSec: 18, regenDelaySec: 1, exhaustedUntil: 20,
    dashSpeed: 22, dashDurationSec: 0.35, dashStaminaCost: 18, dashCooldownSec: 1.4 }),
  mount: Object.freeze({ trot: 16, gallop: 24, gallopDrainPerSec: 6, regenPerSec: 14, regenDelaySec: 1 }),
  car: Object.freeze({ cruise: 32, top: 44, offRoadCap: 18, fuelMax: 100, fuelPer1000Cruise: 12, fuelPer1000Top: 20 }),
  boat: Object.freeze({ cruise: 20, top: 28, fuelMax: 100, fuelPer1000Cruise: 8, fuelPer1000Top: 13, surface: 'water-host-validated' }),
  fastTravel: Object.freeze({ cooldownSec: 60, channelSec: 3, baseCost: 20, perStarted500: 10, capCost: 120 }),
});
export function sprintCycleAverageSpeed(onRoad = false): number {
  const m = onRoad ? TRAVEL.foot.roadMultiplier : 1;
  const sprintSec = TRAVEL.foot.staminaMax / TRAVEL.foot.sprintDrainPerSec;
  const regenSec = TRAVEL.foot.regenDelaySec + TRAVEL.foot.staminaMax / TRAVEL.foot.regenPerSec;
  return (TRAVEL.foot.sprint * m * sprintSec + TRAVEL.foot.walk * m * regenSec) / (sprintSec + regenSec);
}
export const travelTimes = (distance: number) => Object.freeze({
  walkSec: distance / TRAVEL.foot.walk, sprintCycleSec: distance / sprintCycleAverageSpeed(),
  sprintCycleRoadSec: distance / sprintCycleAverageSpeed(true),
  mountGallopSec: distance / TRAVEL.mount.gallop, carCruiseSec: distance / TRAVEL.car.cruise,
  boatCruiseSec: distance / TRAVEL.boat.cruise,
});
export interface StaminaState { stamina: number; exhausted: boolean; regenDelayLeft: number; dashReadyAt?: number }
export function tickStamina(s: StaminaState, dt: number, activity: string): StaminaState & { canSprint: boolean } {
  const next = { ...s, stamina: Math.max(0, Math.min(100, s.stamina)) };
  if (activity === 'sprint' && !next.exhausted && next.stamina > 0) {
    next.stamina = Math.max(0, next.stamina - TRAVEL.foot.sprintDrainPerSec * dt);
    next.regenDelayLeft = TRAVEL.foot.regenDelaySec;
    if (next.stamina === 0) next.exhausted = true;
  } else {
    const regen = Math.max(0, dt - next.regenDelayLeft);
    next.regenDelayLeft = Math.max(0, next.regenDelayLeft - dt);
    next.stamina = Math.min(100, next.stamina + TRAVEL.foot.regenPerSec * regen);
    if (next.exhausted && next.stamina >= TRAVEL.foot.exhaustedUntil) next.exhausted = false;
  }
  return { ...next, canSprint: !next.exhausted && next.stamina > 0 };
}
export const fuelForDistance = (kind: 'car' | 'boat', units: number, mode: 'cruise' | 'top' = 'cruise'): number =>
  units / 1000 * (mode === 'top' ? TRAVEL[kind].fuelPer1000Top : TRAVEL[kind].fuelPer1000Cruise);

export interface FastTravelHostState {
  firstTowerStabilised: boolean; discoveredIds: readonly string[]; stabilisedTowerIds: readonly string[];
  originWaypointId: string | null; cash: number; cooldownUntilSec?: number; nowSec?: number;
  inCombat?: boolean; moving?: boolean;
}
export interface FastTravelDecision {
  ok: boolean; reason: string; destination: Waypoint | null; cost: number | null;
  channelSec: number; traversable: false; // execution is host/server only
}
/** Client sends ONLY {destinationId, requestId}; coords/cost/unlock flags are
 *  tampering. No fast travel until first tower stabilised (Cipher beat);
 *  settlements need discovery, towers need that tower stabilised, origin
 *  must be a node. Decision only — host executes (or reports not wired). */
export function evaluateFastTravel(request: unknown, host: FastTravelHostState): FastTravelDecision {
  const deny = (reason: string, destination: Waypoint | null = null, cost: number | null = null): FastTravelDecision =>
    ({ ok: false, reason, destination, cost, channelSec: TRAVEL.fastTravel.channelSec, traversable: false });
  if (!request || typeof request !== 'object') return deny('bad-request');
  const keys = Object.keys(request as object);
  if (keys.some((k) => !['destinationId', 'requestId'].includes(k))) return deny('tampered-request: client sends only destinationId + requestId');
  const { destinationId, requestId } = request as { destinationId?: unknown; requestId?: unknown };
  if (typeof requestId !== 'string' || !requestId) return deny('missing-request-id');
  const dest = waypointById(destinationId);
  if (!dest || !['settlement', 'centre-settlement', 'training-yard', 'tower'].includes(dest.kind)) return deny('unknown-destination');
  if (!host.firstTowerStabilised) return deny('locked: no fast travel until the first tower is stabilised via Rebind', dest);
  const origin = waypointById(host.originWaypointId);
  if (!origin || origin.kind === 'road-via') return deny('origin must be a settlement/tower node', dest);
  if (dest.id === origin.id) return deny('same-destination', dest);
  if (dest.kind === 'tower' && !host.stabilisedTowerIds.includes(dest.id)) return deny('tower node needs that tower stabilised (discovery alone is not enough)', dest);
  if (dest.kind !== 'tower' && dest.id !== 'training-yard' && dest.id !== 'settlement-centre'
    && !host.discoveredIds.includes(dest.id)) return deny('settlement not discovered', dest);
  if (host.inCombat || host.moving) return deny('channel interrupted: moving/combat', dest);
  if ((host.cooldownUntilSec ?? 0) > (host.nowSec ?? 0)) return deny('cooldown', dest);
  const distance = Math.hypot(dest.position.x - origin.position.x, dest.position.z - origin.position.z);
  const cost = dest.id === 'training-yard' || dest.id === 'settlement-centre' ? 0
    : Math.min(TRAVEL.fastTravel.capCost, TRAVEL.fastTravel.baseCost + Math.ceil(distance / 500) * TRAVEL.fastTravel.perStarted500);
  if (host.cash < cost) return deny('insufficient cash', dest, cost);
  return { ok: true, reason: 'eligible — host/server execution required (not wired locally)', destination: dest, cost,
    channelSec: TRAVEL.fastTravel.channelSec, traversable: false };
}

// ------------------------------------------------------------- Sleeve Screen
export type SleeveAppId = 'navigation' | 'map' | 'inventory' | 'skills' | 'media' | 'settings' | 'developer';
export interface SleeveApp { id: SleeveAppId; label: string; owner: string }
export const SLEEVE_SCREEN = Object.freeze({ form: 'forearm holographic tablet', aspect: '16:10', phone: false });
/** Developer app exists only when host auth gates it in — hidden, not disabled. */
export function sleeveApps(developer: boolean): SleeveApp[] {
  const apps: SleeveApp[] = [
    { id: 'navigation', label: 'Navigation', owner: 'handoverSystems + atlasMirror' },
    { id: 'map', label: 'Map', owner: 'WorldMapModal (existing)' },
    { id: 'inventory', label: 'Inventory', owner: 'ShopInventoryModal (existing)' },
    { id: 'skills', label: 'Skills', owner: 'SkillTreeModal (existing)' },
    { id: 'media', label: 'Media', owner: 'presentation slots + audio.ts (existing)' },
    { id: 'settings', label: 'Settings', owner: 'PresentationPanel (existing)' },
  ];
  if (developer) apps.push({ id: 'developer', label: 'Developer', owner: 'host-gated dev panel' });
  return apps;
}
/** Theme by the four domains only; Cipher/Dark never select a domain theme. */
export const sleeveTheme = (domain: ElementDomain): string =>
  // Platinum 2026-12-16 colours; Cipher white/purple (Ajaye only).
  // Dark black/red is Kael's identity theme only, never a selectable domain.
  ({ wind: '#22c55e', water: '#2563eb', earth: '#b45309', fire: '#dc2626', cipher: '#f8f7ff', dark: '#7f1d1d' })[domain];

// --------------------------------------------------------- Developer Settings
export type DevRole = 'owner' | 'developer' | 'admin' | 'dev';
/** Host auth/session only. Deliberately NO URL/localStorage/console unlock. */
export function resolveDeveloper(opts: { isDeveloper?: boolean | (() => boolean); role?: string | readonly string[] } = {}): boolean {
  if (typeof opts.isDeveloper === 'function' ? opts.isDeveloper() : opts.isDeveloper === true) return true;
  const roles = Array.isArray(opts.role) ? opts.role : [opts.role];
  return roles.some((r) => ['owner', 'developer', 'admin', 'dev'].includes(String(r ?? '').toLowerCase()));
}
export interface DevCommand { id: string; label: string; group: string; confirm?: boolean; hostName: string; arg?: unknown }
export const DEV_COMMANDS: readonly DevCommand[] = Object.freeze([
  { id: 'cash-1k', label: 'Cash +1,000', group: 'Grants', confirm: true, hostName: 'addCash', arg: 1000 },
  { id: 'xp-100', label: 'XP +100', group: 'Grants', confirm: true, hostName: 'addXp', arg: 100 },
  { id: 'heal', label: 'Heal full', group: 'Player', hostName: 'heal' },
  { id: 'god', label: 'God mode toggle', group: 'Player', hostName: 'setGodMode' },
  { id: 'fly', label: 'Fly toggle', group: 'Movement', hostName: 'setFly' },
  { id: 'teleport-training-yard', label: 'Teleport: Training Yard', group: 'Teleport', hostName: 'teleport', arg: 'training-yard' },
  { id: 'teleport-tower-wind', label: 'Teleport: Wind Tower', group: 'Teleport', hostName: 'teleport', arg: 'tower-wind' },
  { id: 'weather-clear', label: 'Weather: clear', group: 'World', hostName: 'setWeather', arg: 'clear' },
  { id: 'weather-rain', label: 'Weather: rain', group: 'World', hostName: 'setWeather', arg: 'rain' },
]);
export interface DevHost {
  [name: string]: ((...args: never[]) => unknown) | undefined;
}
/** Confirm (3s arm) + debounce (350ms); sendDevCommand routes intents to a
 *  server which must re-check role — no local effect then. Unwired commands
 *  report "Not wired" instead of faking success. */
export function createDevTools(opts: {
  developer: boolean; host?: DevHost;
  sendDevCommand?: (intent: { id: string; hostName: string; arg?: unknown }) => void;
  now?: () => number;
}) {
  const armed = new Map<string, number>(); const lastRun = new Map<string, number>();
  const now = opts.now ?? (() => Date.now());
  return {
    visible: opts.developer === true,
    commands: opts.developer ? DEV_COMMANDS : [],
    run(id: string, runOpts: { confirmed?: boolean } = {}): { ok: boolean; message: string } {
      if (!opts.developer) return { ok: false, message: 'Developer Settings hidden: host has not gated this user in' };
      const cmd = DEV_COMMANDS.find((c) => c.id === id);
      if (!cmd) return { ok: false, message: `Unknown dev command: ${id}` };
      if (now() - (lastRun.get(id) ?? -Infinity) < 350) return { ok: false, message: 'Debounced' };
      if (cmd.confirm && !runOpts.confirmed) {
        const armedAt = armed.get(id);
        if (!armedAt || now() - armedAt > 3000) { armed.set(id, now()); return { ok: false, message: 'Confirm?' }; }
        armed.delete(id);
      }
      lastRun.set(id, now());
      if (opts.sendDevCommand) {
        opts.sendDevCommand({ id: cmd.id, hostName: cmd.hostName, arg: cmd.arg });
        return { ok: true, message: `Intent sent to server: ${cmd.id} (server must re-check role)` };
      }
      const fn = opts.host?.[cmd.hostName];
      if (typeof fn !== 'function') return { ok: false, message: `Not wired: host.${cmd.hostName}()` };
      (fn as (arg?: unknown) => unknown)(cmd.arg);
      return { ok: true, message: `${cmd.label} done` };
    },
  };
}

// --------------------------------------------------------------------- media
export type MediaSurface = 'title' | 'loading' | 'transition' | 'studio-intro' | 'radio' | 'screen' | 'gallery';
export interface MediaEntry {
  id: string; kind: 'audio' | 'image' | 'video'; title: string; section: 'radio' | 'gallery' | 'video';
  uri: string | null; sha256: string | null; runtimeEligible: boolean; conceptOnly: boolean;
  fallbackTrack?: MusicTrackId;
}
const SHA = /^[a-f0-9]{64}$/i;
/** Catalogue derived from presentation.ts owners — no second media list. */
export const MEDIA_CATALOGUE: readonly MediaEntry[] = Object.freeze([
  ...BGM_CUES.filter((c, i) => BGM_CUES.findIndex((x) => x.assetId === c.assetId) === i).map((c: BgmCue) => ({
    id: c.assetId, kind: 'audio' as const, title: c.title, section: 'radio' as const,
    uri: c.uri, sha256: c.sha256, runtimeEligible: c.runtimeEligible, conceptOnly: false, fallbackTrack: c.fallbackTrack,
  })),
  ...BACKGROUND_SLOTS.filter((b, i) => BACKGROUND_SLOTS.findIndex((x) => x.uri === b.uri) === i).map((b: BackgroundSlot) => ({
    id: b.assetId, kind: 'image' as const, title: `${b.context} background`, section: 'gallery' as const,
    uri: b.uri, sha256: b.sha256, runtimeEligible: b.runtimeEligible, conceptOnly: false,
  })),
  { id: STARTUP_SLOT.slot, kind: 'video' as const, title: 'Platinum Studioz startup (black → logo → black)',
    section: 'video' as const, uri: STARTUP_SLOT.uri, sha256: STARTUP_SLOT.sha256,
    runtimeEligible: STARTUP_SLOT.runtimeEligible, conceptOnly: false },
  // Handover decoded media: exact nav maps are navigation; AI region /
  // items art is concept (loading/gallery only, never nav/map/title).
  ...HANDOVER_MEDIA_SLOTS.map((s: HandoverMediaSlot) => ({
    id: s.assetId, kind: 'image' as const, title: s.slot, section: 'gallery' as const,
    uri: s.uri, sha256: s.sha256, runtimeEligible: s.runtimeEligible,
    conceptOnly: s.role === 'loading-concept' || s.role === 'concept-items',
  })),
]);
export function mediaBlockReason(e: MediaEntry, surface: MediaSurface): string | null {
  if (e.conceptOnly && surface !== 'gallery' && surface !== 'loading') return `concept/mood only — blocked from runtime ${surface} surface`;
  if (!e.runtimeEligible) return 'runtimeEligible:false — rendition not generated/hash-pinned yet; synth/gradient fallback only';
  if (!e.uri || !e.sha256 || !SHA.test(e.sha256)) return 'not wired: no hash-pinned rendition URI';
  return null;
}
export const resolveMediaUri = (e: MediaEntry, surface: MediaSurface): string | null =>
  mediaBlockReason(e, surface) ? null : e.uri;

// --------------------------------------------------------------- transitions
export const TRANSITION_ROUTES = Object.freeze([
  'menu->story', 'menu->fighting', 'gameplay->pause', 'pause->gameplay',
  'loading->gameplay', 'knockdown->respawn', 'sleeve-open', 'sleeve-close',
] as const);
export type TransitionRoute = typeof TRANSITION_ROUTES[number];
export const TRANSITION_PRESETS: Readonly<Record<TransitionRoute, { durationMs: number; veil: string | null; zoomFrom: number; zoomTo: number; blurPx: number }>> = Object.freeze({
  'menu->story': { durationMs: 700, veil: '#05080f', zoomFrom: 1.08, zoomTo: 0.96, blurPx: 14 },
  'menu->fighting': { durationMs: 550, veil: '#0a0508', zoomFrom: 1.12, zoomTo: 0.94, blurPx: 10 },
  'gameplay->pause': { durationMs: 280, veil: 'rgba(4,8,16,.55)', zoomFrom: 1.03, zoomTo: 1, blurPx: 10 },
  'pause->gameplay': { durationMs: 240, veil: 'rgba(4,8,16,.55)', zoomFrom: 1.02, zoomTo: 0.99, blurPx: 8 },
  'loading->gameplay': { durationMs: 800, veil: '#05080f', zoomFrom: 1.04, zoomTo: 0.95, blurPx: 16 },
  'knockdown->respawn': { durationMs: 1100, veil: '#12040a', zoomFrom: 1.1, zoomTo: 0.97, blurPx: 18 },
  'sleeve-open': { durationMs: 240, veil: null, zoomFrom: 0.92, zoomTo: 1, blurPx: 6 },
  'sleeve-close': { durationMs: 200, veil: null, zoomFrom: 1, zoomTo: 0.94, blurPx: 6 },
});
/** Real-scene fade/zoom/blur plan over actual DOM/canvas; AI clips are never
 *  a transition surface. Reduced motion drops zoom/blur, shortens fade. */
export function transitionPlan(route: TransitionRoute, reducedMotion = false) {
  const p = TRANSITION_PRESETS[route];
  return Object.freeze(reducedMotion
    ? { route, durationMs: Math.min(TRANSITION_FADE_MS, 120), veil: p.veil, zoomFrom: 1, zoomTo: 1, blurPx: 0, reducedMotion: true }
    : { route, ...p, reducedMotion: false });
}
export const routeForModeChange = (prev: GameMode | null, next: GameMode): TransitionRoute | null => {
  if (!prev || prev === next) return null;
  if (prev === 'menu' && next === 'story') return 'menu->story';
  if (prev === 'menu' && (next === 'fighting' || next === 'arena' || next === 'boss-rush' || next === 'raid')) return 'menu->fighting';
  if (next === 'menu') return 'pause->gameplay';
  return null;
};

// --------------------------------------------------------------- host wiring
export interface HandoverHost {
  isDeveloper?: boolean | (() => boolean); role?: string | readonly string[];
  sendDevCommand?: (intent: { id: string; hostName: string; arg?: unknown }) => void;
  devHost?: DevHost;
  executeFastTravel?: (decision: FastTravelDecision, requestId: string) => { ok: boolean; message: string };
  fastTravelState?: () => FastTravelHostState;
}
/** Host wiring prep: defaults are safe/inert. Developer hidden, fast travel
 *  decision-only, until a real host (auth/server/engine) supplies callbacks. */
export function createHandoverHost(host: HandoverHost = {}) {
  const developer = resolveDeveloper(host);
  return Object.freeze({
    gate: HANDOVER_GATE, developer,
    sleeveApps: () => sleeveApps(developer),
    devTools: createDevTools({ developer, host: host.devHost, sendDevCommand: host.sendDevCommand }),
    requestFastTravel(request: unknown) {
      if (!host.fastTravelState) return { ok: false, message: 'Not wired: host.fastTravelState()', decision: null };
      const decision = evaluateFastTravel(request, host.fastTravelState());
      if (!decision.ok) return { ok: false, message: decision.reason, decision };
      if (!host.executeFastTravel) return { ok: false, message: 'Not wired: host.executeFastTravel() — eligible, not executed', decision };
      const requestId = (request as { requestId: string }).requestId;
      return { ...host.executeFastTravel(decision, requestId), decision };
    },
  });
}
export const LOCAL_HANDOVER_HOST = createHandoverHost();

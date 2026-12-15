import * as THREE from 'three';
import { NpcRole, VehicleKind, WeatherKind, WildlifeKind } from '../types/game';
import { PlatformBox } from './controller';
import { EnemyEntity } from './worldBuilder';
import { questDialogueLine } from './questChain';
import { scheduleAt } from './npcStory';
import {
  companionBoltDamage,
  companionCatchUpSpeed,
  companionFireCooldown,
  companionProfile,
  formationOffset,
  type PartyCommand,
} from './party';
import { difficultyProfile, sanitizeDifficulty, type DifficultyId } from './difficulty';
import {
  COMBAT_TUNING, beginTelegraph, createEnemyCombat, enemySpeedMult,
  isEnraged, telegraphProgress, tickEnemyCombat, type TelegraphKind,
} from './combatDepth';
import { scentDetection, type ScentPoint, type WindState } from './survival';
import {
  createWildlifeAgent, stepWildlifePopulation, wildlifePose,
  type WildlifeAgent, type WildlifeRegionId, type WildlifeState,
} from './wildlife';
import { buildWildlifeModel, type BuiltWildlife } from './wildlifeModels';

import { animateCharacterRig, type ArticulatedCharacter } from './characterBuilder';

export interface WildlifeEntity {
  id: string;
  kind: WildlifeKind;
  name: string;
  mesh: THREE.Group;
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
  position: THREE.Vector3;
  homePosition: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  speed: number;
  state: 'roam' | WildlifeState;
  stateTimer: number;
  altitudeOffset: number;
  /** Shared wildlife design (wildlife.ts): region variant + behaviour agent. */
  region?: WildlifeRegionId;
  variantId?: string;
  agent?: WildlifeAgent;
  built?: BuiltWildlife;
}

export interface FriendlyNpcEntity {
  id: string;
  name: string;
  role: NpcRole;
  mesh: THREE.Group;
  rig?: ArticulatedCharacter;
  position: THREE.Vector3;
  homePosition: THREE.Vector3;
  patrolTarget: THREE.Vector3;
  yaw: number;
  speed: number;
  state: 'patrol' | 'shelter' | 'alert' | 'idle';
  stateTimer: number;
  fireCooldown: number;
  muzzleTimer?: number;
  castAnimTimer?: number;
  talkCount: number;
}

export interface VehicleEntity {
  id: string;
  kind: VehicleKind;
  name: string;
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
  position: THREE.Vector3;
  homePosition: THREE.Vector3;
  yaw: number;
  speed: number;
  maxSpeed: number;
  occupied: boolean;
  autonomous: boolean;
  waypointIndex: number;
}

export interface SupplyCrateEntity {
  id: string;
  label: string;
  mesh: THREE.Group;
  ringMesh: THREE.Mesh;
  position: THREE.Vector3;
  opened: boolean;
  lootKind: 'trauma' | 'stamina' | 'battery' | 'module-shards';
}

export interface AIWorldContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  playerRecentShot: boolean;
  playerWantedLevel: number;
  playerHpRatio: number;
  playerDisease: string;
  towerStabilized: boolean;
  weather: WeatherKind;
  groundHeightAt: (x: number, z: number) => number;
  deployableCovers: { collider: PlatformBox }[];
  /** damage defaults to the free-duty sentry bolt (14) when omitted. */
  onSentryFire: (origin: THREE.Vector3, dir: THREE.Vector3, colorHex: number, damage?: number) => void;
  onEnemyFire: (origin: THREE.Vector3, dir: THREE.Vector3, damage: number, colorHex: number) => void;
  onPlayerDamage: (amount: number, isBoss: boolean, attacker?: EnemyEntity) => void;
  /** Wind-up started: engine shows the "!" + label (never colour alone). */
  onEnemyTelegraph?: (enemy: EnemyEntity, kind: TelegraphKind) => void;
  /** Ember burn tick: engine applies HP/loot/XP exactly like a hit. */
  onEnemyBurn?: (enemy: EnemyEntity, damage: number) => void;
  partyOrders?: Record<string, { command: PartyCommand; slot: number }>;
  playerYaw?: number;
  /** Horizontal player speed (m/s), so companions can match Ajaye's pace. */
  playerSpeed?: number;
  /** Player difficulty; missing/corrupt reads as Normal. */
  difficulty?: DifficultyId;
  onPartySupport?: (role: NpcRole) => void;
  /** Player scent for enemy detection (survival.ts): strength, trail,
   *  wind and weather. Absent = no scent detection (legacy contexts). */
  scent?: {
    strength: number;
    trail: ScentPoint[];
    wind: WindState;
    weather: string;
  };
  /** Shared 12-minute day clock hour for wildlife activity (default noon). */
  hour?: number;
  reducedMotion?: boolean;
  /** World solid building/prop colliders to steer AI entities around. */
  colliders?: PlatformBox[];
  /** Player inside a settlement safe zone: enemy aggro + strikes blocked
   *  (liveStations.ts safe-zone rules, enforced here). */
  playerInSafeZone?: boolean;
}

const REGION_SHELTERS: Record<WildlifeRegionId, { x: number; z: number }> = {
  centre: { x: 0, z: 14 },
  wind: { x: 0, z: -75 },
  water: { x: 71.3, z: -23.2 },
  earth: { x: 44.1, z: 60.7 },
  fire: { x: -44.1, z: 60.7 },
  dark: { x: -71.3, z: -23.2 },
};

function pushOutOfColliders(
  pos: THREE.Vector3,
  radius: number,
  colliders: PlatformBox[] | undefined,
): void {
  if (!colliders || colliders.length === 0) return;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.maxY < pos.y + 0.35 || c.minY > pos.y + 1.5) continue;
    const minX = c.minX - radius;
    const maxX = c.maxX + radius;
    const minZ = c.minZ - radius;
    const maxZ = c.maxZ + radius;
    if (pos.x <= minX || pos.x >= maxX || pos.z <= minZ || pos.z >= maxZ) continue;
    const dxLeft = pos.x - minX;
    const dxRight = maxX - pos.x;
    const dzFront = pos.z - minZ;
    const dzBack = maxZ - pos.z;
    const minPen = Math.min(dxLeft, dxRight, dzFront, dzBack);
    if (minPen === dxLeft) pos.x = minX;
    else if (minPen === dxRight) pos.x = maxX;
    else if (minPen === dzFront) pos.z = minZ;
    else pos.z = maxZ;
  }
}

/** Turn `current` yaw toward `target` along the shortest arc (no snapping). */
function turnToward(current: number, target: number, dt: number, rate = 7): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, dt * rate);
}

/**
 * Build a creature from the shared primitive spec (wildlife.ts +
 * wildlifeModels.ts): region variants for centre/wind/water/earth/fire/dark,
 * no model files. Mounts reuse the centre deer/wolf rigs as before.
 */
export function createWildlifeMesh(kind: WildlifeKind, region: WildlifeRegionId = 'centre'): {
  mesh: THREE.Group;
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
  head: THREE.Object3D | null;
  tail: THREE.Object3D | null;
  built: BuiltWildlife;
} {
  const built = buildWildlifeModel(kind, region);
  return {
    mesh: built.root, legs: built.legs, wings: built.wings,
    head: built.head, tail: built.tail, built,
  };
}

export function createVehicleMesh(kind: VehicleKind): {
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
} {
  const mesh = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  if (kind === 'patrol-drone') {
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.85, 0.36, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.75 }),
    );
    hull.position.y = 1.65;
    const beacon = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.06, 6, 20),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.4 }),
    );
    beacon.rotation.x = Math.PI / 2;
    beacon.position.y = 1.65;
    mesh.add(hull, beacon);
    return { mesh, wheels };
  }

  const isRover = kind === 'hover-rover';
  const chassisColor = isRover ? 0x0f766e : 0xb45309;
  const trimColor = isRover ? 0x22c55e : 0xf59e0b;

  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.62, 3.1),
    new THREE.MeshStandardMaterial({ color: chassisColor, roughness: 0.42, metalness: 0.55 }),
  );
  chassis.position.y = 0.68;
  chassis.castShadow = true;
  chassis.receiveShadow = true;

  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.54, 1.55),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.7 }),
  );
  cab.position.set(0, 1.18, -0.15);
  cab.castShadow = true;

  const glowBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.12, 0.14),
    new THREE.MeshStandardMaterial({ color: trimColor, emissive: trimColor, emissiveIntensity: 1.4 }),
  );
  glowBar.position.set(0, 0.74, 1.56);

  const rearGlow = glowBar.clone();
  rearGlow.position.z = -1.56;
  mesh.add(chassis, cab, glowBar, rearGlow);

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.8 });
  const rimMat = new THREE.MeshStandardMaterial({ color: trimColor, emissive: trimColor, emissiveIntensity: 0.5 });
  for (const [wx, wz] of [
    [-0.96, 1.02],
    [0.96, 1.02],
    [-0.96, -1.02],
    [0.96, -1.02],
  ] as [number, number][]) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(wx, 0.4, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.28, 14), wheelMat);
    tire.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10), rimMat);
    rim.rotation.z = Math.PI / 2;
    wheelGroup.add(tire, rim);
    mesh.add(wheelGroup);
    wheels.push(wheelGroup);
  }

  return { mesh, wheels };
}

const PATROL_ROUTE: [number, number][] = [
  [0, 22],
  [0, -10],
  [26, -10],
  [26, 18],
  [-26, 18],
  [-26, -10],
];

export class WorldAIHandler {
  /**
   * Shared wildlife behaviour (wildlife.ts, mirrored with the 3D game):
   * wander/graze/flee, predator stalk/chase with break-off (never damage),
   * day/night activity by variant, weather sheltering, herd cohesion.
   */
  public updateWildlife(wildlife: WildlifeEntity[], ctx: AIWorldContext): void {
    const byRegion = new Map<WildlifeRegionId, WildlifeAgent[]>();
    for (const w of wildlife) {
      const reg: WildlifeRegionId = w.region || 'centre';
      if (!w.agent) {
        w.agent = createWildlifeAgent({
          id: w.id, kind: w.kind, region: reg,
          x: w.position.x, z: w.position.z, yaw: w.yaw,
          seed: 1000 + wildlife.indexOf(w),
          home: { x: w.homePosition.x, z: w.homePosition.z },
          altitude: w.altitudeOffset,
        });
        w.variantId = w.agent.variantId;
      }
      const list = byRegion.get(reg);
      if (list) list.push(w.agent);
      else byRegion.set(reg, [w.agent]);
    }
    for (const [reg, agents] of byRegion.entries()) {
      stepWildlifePopulation(agents, {
        dt: ctx.dt,
        elapsed: ctx.elapsed,
        hour: ctx.hour ?? 12,
        weather: ctx.weather,
        player: { x: ctx.playerPos.x, z: ctx.playerPos.z },
        playerNoise: ctx.playerRecentShot ? 1 : 0,
        shelter: REGION_SHELTERS[reg] ?? REGION_SHELTERS.centre,
        boundsRadius: 142,
        leashRadius: 28,
        reducedMotion: ctx.reducedMotion,
      });
    }
    for (const w of wildlife) {
      const agent = w.agent!;
      w.state = agent.state === 'wander' ? 'roam' : agent.state;
      w.stateTimer = agent.stateTimer;
      w.yaw = agent.yaw;
      w.speed = agent.speed;
      w.position.set(
        agent.x,
        ctx.groundHeightAt(agent.x, agent.z) + agent.y,
        agent.z,
      );
      if (w.altitudeOffset <= 0.1) {
        pushOutOfColliders(w.position, w.kind === 'ash-rat' ? 0.35 : 0.65, ctx.colliders);
        w.position.y = ctx.groundHeightAt(w.position.x, w.position.z) + agent.y;
        agent.x = w.position.x;
        agent.z = w.position.z;
      }
      w.mesh.position.copy(w.position);
      w.mesh.rotation.y = w.yaw;
      const pose = wildlifePose(agent, { elapsed: ctx.elapsed, reducedMotion: ctx.reducedMotion });
      if (w.built) {
        w.built.applyPose(pose);
      } else {
        w.legs.forEach((leg, i) => { leg.rotation.x = pose.legSwing * Math.cos(pose.legPhase[i] || 0); });
        if (w.wings[0]) w.wings[0].rotation.z = pose.wingFlap + pose.wingFold;
        if (w.wings[1]) w.wings[1].rotation.z = -pose.wingFlap - pose.wingFold;
      }
    }
  }

  public updateFriendlyNpcs(
    npcs: FriendlyNpcEntity[],
    enemies: EnemyEntity[],
    ctx: AIWorldContext,
  ): void {
    const isHazardWeather = ctx.weather === 'ash-storm' || ctx.weather === 'snow';
    const difficulty = sanitizeDifficulty(ctx.difficulty);
    const diffProfile = difficultyProfile(difficulty);
    const partySize = ctx.partyOrders ? Object.keys(ctx.partyOrders).length : npcs.length;
    for (const npc of npcs) {
      if (npc.fireCooldown > 0) npc.fireCooldown -= ctx.dt;
      if ((npc.muzzleTimer ?? 0) > 0) npc.muzzleTimer = Math.max(0, (npc.muzzleTimer ?? 0) - ctx.dt);
      if ((npc.castAnimTimer ?? 0) > 0) npc.castAnimTimer = Math.max(0, (npc.castAnimTimer ?? 0) - ctx.dt);
      npc.stateTimer -= ctx.dt;
      const prevX = npc.position.x;
      const prevZ = npc.position.z;
      const order = ctx.partyOrders?.[npc.id];
      if (order && order.command !== 'free') {
        // --- Party / co-op companion behaviour (difficulty-scaled) ---
        const yaw = ctx.playerYaw ?? 0;
        const role = companionProfile(npc.role);
        const boltColor = npc.role === 'medic' ? 0x10b981 : npc.role === 'scout' ? 0x38bdf8 : npc.role === 'sentry' ? 0x22c55e : 0xf59e0b;
        const distToPlayer = npc.position.distanceTo(ctx.playerPos);
        const formationTarget = (cmd: PartyCommand) => {
          const off = formationOffset(order.slot, yaw, cmd, partySize);
          return { x: ctx.playerPos.x + off.x, z: ctx.playerPos.z + off.z };
        };
        // Protect Ajaye first: prefer the hostile closest to him, weighted
        // by how far the companion must travel; bosses draw focus.
        const pickThreat = (maxFromNpc: number, maxFromPlayer: number) => {
          let threat: EnemyEntity | null = null;
          let bestScore = Infinity;
          let threatDist = Infinity;
          for (const e of enemies) {
            if (!e.alive) continue;
            const dNpc = e.position.distanceTo(npc.position);
            const dPlayer = e.position.distanceTo(ctx.playerPos);
            if (dNpc > maxFromNpc || dPlayer > maxFromPlayer) continue;
            const score = dPlayer + dNpc * 0.35 - (e.isBoss ? 4 : 0);
            if (score < bestScore) { bestScore = score; threat = e; threatDist = dNpc; }
          }
          return threat ? { threat, dist: threatDist } : null;
        };
        const coverFire = (threat: EnemyEntity) => {
          if (npc.fireCooldown > 0) return;
          npc.fireCooldown = companionFireCooldown(npc.role, difficulty);
          npc.muzzleTimer = 0.24;
          const origin = npc.position.clone().setY(npc.position.y + 1.25);
          const dir = new THREE.Vector3(threat.position.x - npc.position.x, 0, threat.position.z - npc.position.z).normalize();
          ctx.onSentryFire(origin, dir, boltColor, companionBoltDamage(npc.role, difficulty));
        };
        const medicPatch = () => {
          if (npc.role !== 'medic' || npc.fireCooldown > 0) return;
          if (ctx.playerHpRatio >= 0.85 || distToPlayer >= 7) return;
          npc.fireCooldown = diffProfile.supportCooldownSeconds;
          npc.castAnimTimer = 0.36;
          ctx.onPartySupport?.(npc.role);
        };

        let tx: number | null = null;
        let tz: number | null = null;
        let arrive = 0.7;
        let faceYaw: number | null = null;
        let speedOverride: number | null = null;

        if (order.command === 'follow' || order.command === 'support' || order.command === 'regroup') {
          const slotPos = formationTarget(order.command);
          tx = slotPos.x; tz = slotPos.z;
          if (order.command === 'support') {
            medicPatch();
            // Non-medics (and a medic between patches) lay down covering
            // fire on hostiles closing on Ajaye, without leaving formation.
            const picked = pickThreat(role.engageRange, 17);
            if (picked) {
              faceYaw = Math.atan2(picked.threat.position.x - npc.position.x, picked.threat.position.z - npc.position.z);
              if (npc.role !== 'medic' || ctx.playerHpRatio >= 0.85) coverFire(picked.threat);
            }
          } else if (order.command === 'follow') {
            // Defensive fire only: a follower shoots what is already on Ajaye.
            const picked = pickThreat(role.engageRange, 11);
            if (picked) {
              faceYaw = Math.atan2(picked.threat.position.x - npc.position.x, picked.threat.position.z - npc.position.z);
              coverFire(picked.threat);
            }
          }
        } else if (order.command === 'attack') {
          // Leash: never chase across the sector away from Ajaye.
          const picked = distToPlayer > 40 ? null : pickThreat(role.engageRange + 8, 36);
          if (picked) {
            const { threat, dist } = picked;
            npc.state = 'alert';
            faceYaw = Math.atan2(threat.position.x - npc.position.x, threat.position.z - npc.position.z);
            if (dist > role.preferredRange) {
              tx = threat.position.x; tz = threat.position.z; arrive = role.preferredRange;
            } else {
              coverFire(threat);
              if (dist < role.preferredRange - 2.5) {
                // Too close: back off to preferred range.
                const awayX = npc.position.x - threat.position.x;
                const awayZ = npc.position.z - threat.position.z;
                const len = Math.hypot(awayX, awayZ) || 1;
                tx = npc.position.x + (awayX / len) * 2;
                tz = npc.position.z + (awayZ / len) * 2;
                arrive = 0.3;
                speedOverride = npc.speed * 1.9;
              } else {
                // Strafe slowly around the target instead of standing still.
                const side = Math.sin(ctx.elapsed * 0.9 + order.slot * 1.7) >= 0 ? 1 : -1;
                const dirX = (threat.position.x - npc.position.x) / (dist || 1);
                const dirZ = (threat.position.z - npc.position.z) / (dist || 1);
                tx = npc.position.x - dirZ * side * 1.7;
                tz = npc.position.z + dirX * side * 1.7;
                arrive = 0.3;
                speedOverride = npc.speed * 1.5;
              }
            }
          } else {
            const slotPos = formationTarget('follow');
            tx = slotPos.x; tz = slotPos.z;
          }
        } else if (order.command === 'hold') {
          npc.state = 'idle';
          medicPatch();
          const picked = pickThreat(role.engageRange * 0.8, Infinity);
          if (picked) {
            npc.state = 'alert';
            faceYaw = Math.atan2(picked.threat.position.x - npc.position.x, picked.threat.position.z - npc.position.z);
            coverFire(picked.threat);
          } else {
            faceYaw = Math.atan2(ctx.playerPos.x - npc.position.x, ctx.playerPos.z - npc.position.z);
          }
        }

        if (tx !== null && tz !== null) {
          const dx = tx - npc.position.x;
          const dz = tz - npc.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > arrive) {
            if (order.command !== 'attack') npc.state = 'patrol';
            npc.yaw = turnToward(npc.yaw, Math.atan2(dx, dz), ctx.dt);
            // Catch-up: match Ajaye's pace, sprint when left behind,
            // never teleport (see companionCatchUpSpeed).
            const sp = speedOverride ?? companionCatchUpSpeed(
              npc.speed, dist, ctx.playerSpeed ?? 0, order.command, difficulty,
            );
            const step = Math.min(dist - arrive + 0.05, sp * ctx.dt);
            npc.position.x += (dx / dist) * step;
            npc.position.z += (dz / dist) * step;
          } else if (faceYaw !== null) {
            npc.yaw = turnToward(npc.yaw, faceYaw, ctx.dt);
          } else if (order.command !== 'attack') {
            npc.yaw = turnToward(
              npc.yaw,
              Math.atan2(ctx.playerPos.x - npc.position.x, ctx.playerPos.z - npc.position.z),
              ctx.dt,
            );
          }
        } else if (faceYaw !== null) {
          npc.yaw = turnToward(npc.yaw, faceYaw, ctx.dt);
        }

        // Separation: ordered companions don't stack inside each other.
        for (const other of npcs) {
          if (other === npc) continue;
          const otherOrder = ctx.partyOrders?.[other.id];
          if (!otherOrder || otherOrder.command === 'free') continue;
          const sx = npc.position.x - other.position.x;
          const sz = npc.position.z - other.position.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.001 && sd < 1.15) {
            const push = Math.min((1.15 - sd) * 0.5, ctx.dt * 1.6);
            npc.position.x += (sx / sd) * push;
            npc.position.z += (sz / sd) * push;
          }
        }

        pushOutOfColliders(npc.position, 0.5, ctx.colliders);
        npc.position.y = ctx.groundHeightAt(npc.position.x, npc.position.z);
        npc.mesh.position.copy(npc.position);
        npc.mesh.rotation.y = npc.yaw;
        if (npc.rig) {
          const npcSpeed = Math.hypot(npc.position.x - prevX, npc.position.z - prevZ) / Math.max(0.001, ctx.dt);
          animateCharacterRig(npc.rig, {
            speed: npcSpeed,
            isGrounded: true,
            isWallRunning: false,
            wallSide: 0,
            attackTimer: npc.muzzleTimer ?? 0,
            castTimer: npc.castAnimTimer ?? 0,
            comboStyle: npc.role === 'sentry' || npc.role === 'quartermaster' ? 'gun' : 'unarmed',
            isBlocking: false,
            hitFlashTimer: 0,
            elapsed: ctx.elapsed,
          }, ctx.dt);
        }
        continue;
      }

      // Sentries actively defend Sanctuary perimeter!
      if (npc.role === 'sentry') {
        let nearestThreat: EnemyEntity | null = null;
        let bestDist = 19;
        for (const e of enemies) {
          if (!e.alive) continue;
          const d = e.position.distanceTo(npc.position);
          if (d < bestDist) {
            bestDist = d;
            nearestThreat = e;
          }
        }
        if (nearestThreat) {
          npc.state = 'alert';
          const dirX = nearestThreat.position.x - npc.position.x;
          const dirZ = nearestThreat.position.z - npc.position.z;
          npc.yaw = Math.atan2(dirX, dirZ);
          if (npc.fireCooldown <= 0) {
            npc.fireCooldown = 1.45;
            npc.muzzleTimer = 0.24;
            const origin = npc.position.clone().setY(npc.position.y + 1.25);
            const dir = new THREE.Vector3(dirX, 0, dirZ).normalize();
            ctx.onSentryFire(origin, dir, 0x22c55e);
          }
        } else {
          // No threat: fall through to the deterministic schedule below.
          npc.state = 'patrol';
          const now = scheduleAt(npc.id, ctx.elapsed);
          npc.patrolTarget.set(
            npc.homePosition.x + now.anchor.x, 0, npc.homePosition.z + now.anchor.z,
          );
        }
      } else if (isHazardWeather && npc.position.distanceTo(npc.homePosition) > 3.5) {
        npc.state = 'shelter';
        npc.patrolTarget.copy(npc.homePosition);
      } else {
        // Deterministic daily schedule (npcStory.ts): same story time,
        // same activity/anchor on every device — no Math.random patrol.
        // Party orders above, hazard shelter and sentry alerts override.
        const now = scheduleAt(npc.id, ctx.elapsed);
        npc.state = now.state === 'shelter' ? 'shelter' : now.state;
        npc.patrolTarget.set(
          npc.homePosition.x + now.anchor.x, 0, npc.homePosition.z + now.anchor.z,
        );
      }

      if (npc.state === 'patrol' || npc.state === 'shelter') {
        const dx = npc.patrolTarget.x - npc.position.x;
        const dz = npc.patrolTarget.z - npc.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          npc.yaw = turnToward(npc.yaw, Math.atan2(dx, dz), ctx.dt);
          const step = Math.min(dist, npc.speed * scheduleAt(npc.id, ctx.elapsed).speedScale * ctx.dt);
          npc.position.x += (dx / dist) * step;
          npc.position.z += (dz / dist) * step;
        }
      } else if (npc.position.distanceTo(ctx.playerPos) < 4.5 && npc.role !== 'sentry') {
        npc.yaw = turnToward(npc.yaw, Math.atan2(ctx.playerPos.x - npc.position.x, ctx.playerPos.z - npc.position.z), ctx.dt);
      }

      pushOutOfColliders(npc.position, 0.5, ctx.colliders);
      npc.position.y = ctx.groundHeightAt(npc.position.x, npc.position.z);
      npc.mesh.position.copy(npc.position);
      npc.mesh.rotation.y = npc.yaw;

      if (npc.rig) {
        const npcSpeed = Math.hypot(npc.position.x - prevX, npc.position.z - prevZ) / Math.max(0.001, ctx.dt);
        const isSenseiIdle = npc.id === 'npc-sensei' && npcSpeed < 0.25 && npc.state === 'patrol';
        animateCharacterRig(npc.rig, {
          speed: npcSpeed,
          isGrounded: true,
          isWallRunning: false,
          wallSide: 0,
          attackTimer: isSenseiIdle ? ((ctx.elapsed % 2.8) < 0.32 ? 0.2 : 0) : (npc.muzzleTimer ?? 0),
          castTimer: npc.castAnimTimer ?? 0,
          comboStep: isSenseiIdle ? (Math.floor(ctx.elapsed / 2.8) % 4) + 1 : 1,
          comboStyle: npc.role === 'sentry' || npc.role === 'quartermaster' ? 'gun' : 'unarmed',
          isBlocking: false,
          hitFlashTimer: 0,
          elapsed: ctx.elapsed,
        }, ctx.dt);
      }
    }
  }

  public updateAutonomousVehicles(vehicles: VehicleEntity[], ctx: AIWorldContext): void {
    for (const v of vehicles) {
      if (!v.autonomous || v.occupied) continue;
      const wp = PATROL_ROUTE[v.waypointIndex % PATROL_ROUTE.length];
      const dx = wp[0] - v.position.x;
      const dz = wp[1] - v.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.0) {
        v.waypointIndex = (v.waypointIndex + 1) % PATROL_ROUTE.length;
      } else {
        v.yaw = Math.atan2(dx, dz);
        v.position.x += (dx / dist) * v.maxSpeed * ctx.dt;
        v.position.z += (dz / dist) * v.maxSpeed * ctx.dt;
      }
      v.position.y = ctx.groundHeightAt(v.position.x, v.position.z) + Math.sin(ctx.elapsed * 3.2) * 0.14;
      v.mesh.position.copy(v.position);
      v.mesh.rotation.y = v.yaw;
    }
  }

  public updateEnemies(enemies: EnemyEntity[], ctx: AIWorldContext): { bossNear: EnemyEntity | null } {
    let bossNear: EnemyEntity | null = null;
    const heatSpeedBoost = 1 + ctx.playerWantedLevel * 0.08;
    // Difficulty: alertness (aggro radius) and attack cadence here;
    // HP/attack/speed are scaled from base stats by the engine.
    const diffProfile = difficultyProfile(sanitizeDifficulty(ctx.difficulty));

    for (const enemy of enemies) {
      if (!enemy.alive) {
        enemy.respawnTimer -= ctx.dt;
        if (enemy.respawnTimer <= 0) {
          enemy.alive = true;
          enemy.hp = enemy.maxHp;
          enemy.hpBarFill.scale.x = 1;
          enemy.hpBarFill.position.x = 0;
          enemy.position.copy(enemy.homePosition);
          enemy.mesh.position.copy(enemy.homePosition);
          enemy.mesh.visible = true;
          enemy.combat = createEnemyCombat(enemy.isBoss);
          enemy.telegraphRing.visible = false;
          enemy.mesh.rotation.z = 0;
        }
        continue;
      }

      if (enemy.hitFlash > 0) enemy.hitFlash -= ctx.dt;
      if (enemy.attackCooldown > 0) enemy.attackCooldown -= ctx.dt;

      const distToPlayer = enemy.position.distanceTo(ctx.playerPos);
      if (enemy.isBoss && distToPlayer < 24) {
        bossNear = enemy;
      }
      const enraged = isEnraged(enemy.hp, enemy.maxHp);
      const isRanged =
        enemy.name.includes('Drone') || enemy.name.includes('Anomaly') || enemy.name.includes('Warden');

      // Combat-depth timers: burn ticks pay out through the engine, a
      // completed telegraph strikes (whiffing if the player left range —
      // the wind-up is the dodge window), stagger recovery is silent.
      const tick = tickEnemyCombat(enemy.combat, ctx.dt);
      if (tick.burnDamage > 0) ctx.onEnemyBurn?.(enemy, tick.burnDamage);
      if (!enemy.alive) continue; // burn may have finished it
      if (ctx.playerInSafeZone) {
        // Safe zone: a telegraph already winding up fizzles — no strike
        // lands inside the ring, and no new aggro starts below.
        enemy.telegraphRing.visible = false;
      } else if (tick.strike === 'ranged') {
        if (distToPlayer <= 17 * diffProfile.enemyAggroMult && distToPlayer > 1.6) {
          const origin = enemy.position.clone().setY(enemy.position.y + (enemy.isBoss ? 1.8 : 1.1));
          const dir = new THREE.Vector3(
            ctx.playerPos.x - enemy.position.x, 0, ctx.playerPos.z - enemy.position.z,
          ).normalize();
          ctx.onEnemyFire(origin, dir, Math.max(5, Math.round(enemy.attackPower * 0.72)), enemy.isBoss ? 0xa855f7 : 0xf97316);
        }
      } else if (tick.strike === 'melee') {
        if (distToPlayer <= (enemy.isBoss ? 3.1 : 2.7)) {
          ctx.onPlayerDamage(enemy.attackPower, enemy.isBoss, enemy);
        }
      }

      // Telegraph/stagger presentation: shrinking ground ring while
      // winding up, tilted slump while staggered. Shape + motion, so it
      // reads without colour vision; reduced motion keeps the ring static.
      const phase = enemy.combat.phase;
      enemy.telegraphRing.visible = phase === 'telegraph';
      if (phase === 'telegraph') {
        const shrink = ctx.reducedMotion ? 1 : 1.3 - 0.5 * telegraphProgress(enemy.combat);
        enemy.telegraphRing.scale.setScalar(shrink);
      }
      enemy.mesh.rotation.z = phase === 'staggered' ? 0.16 : 0;

      const baseAggro = (enemy.isBoss ? 22 : 14 + ctx.playerWantedLevel * 1.6) * diffProfile.enemyAggroMult;
      // Scent detection (survival.ts): wind/weather-modified. Direct
      // scent can extend aggro beyond sight downwind; a fresh trail
      // point gives a tracking target when the player is out of range.
      const scent = ctx.scent
        ? scentDetection({
          enemy: enemy.position, player: ctx.playerPos,
          trail: ctx.scent.trail, scentStrength: ctx.scent.strength,
          wind: ctx.scent.wind, weather: ctx.scent.weather,
          baseRange: baseAggro,
        })
        : null;
      const aggroRadius = scent?.detected && scent.via === 'direct'
        ? Math.max(baseAggro, scent.range)
        : baseAggro;
      const stopDist = isRanged ? 8.5 : enemy.isBoss ? 2.2 : 1.55;
      // Slow (Tide Snare) and enrage scale feet; telegraph/stagger plant them.
      const speedMult = enemySpeedMult(enemy.combat, enraged);

      if (!ctx.playerInSafeZone && distToPlayer < aggroRadius) {
        const toPlayerX = ctx.playerPos.x - enemy.position.x;
        const toPlayerZ = ctx.playerPos.z - enemy.position.z;
        enemy.yaw = Math.atan2(toPlayerX, toPlayerZ);
        enemy.mesh.rotation.y = enemy.yaw;

        if (distToPlayer > stopDist && speedMult > 0) {
          const normLen = Math.hypot(toPlayerX, toPlayerZ) || 1;
          const step = enemy.speed * heatSpeedBoost * speedMult * ctx.dt;
          const nextEx = enemy.position.x + (toPlayerX / normLen) * step;
          const nextEz = enemy.position.z + (toPlayerZ / normLen) * step;
          const blockedByCover = ctx.deployableCovers.some(
            (c) =>
              nextEx >= c.collider.minX - 0.5 &&
              nextEx <= c.collider.maxX + 0.5 &&
              nextEz >= c.collider.minZ - 0.5 &&
              nextEz <= c.collider.maxZ + 0.5,
          );
          if (!blockedByCover) {
            enemy.position.x = nextEx;
            enemy.position.z = nextEz;
            enemy.position.y = ctx.groundHeightAt(enemy.position.x, enemy.position.z);
          }
        }

        // Attacks telegraph first (combatDepth.ts): begin the wind-up,
        // strike on completion above. Cooldown covers wind-up + recovery,
        // so a guard-break interrupt still buys the player real time.
        if (phase === 'idle' && enemy.attackCooldown <= 0) {
          const kind: TelegraphKind | null =
            isRanged && distToPlayer <= 15 * diffProfile.enemyAggroMult && distToPlayer > 2.4
              ? 'ranged'
              : distToPlayer <= (enemy.isBoss ? 2.6 : 1.95) ? 'melee' : null;
          if (kind && beginTelegraph(enemy.combat, kind, { isBoss: enemy.isBoss, enraged })) {
            const baseCooldown = (kind === 'ranged'
              ? (enemy.isBoss ? 1.85 : 2.3)
              : (enemy.isBoss ? 1.45 : 1.35)) * diffProfile.enemyCooldownMult
              * (enraged ? COMBAT_TUNING.enrageCooldownMult : 1);
            enemy.attackCooldown = enemy.combat.telegraphTotal + baseCooldown;
            ctx.onEnemyTelegraph?.(enemy, kind);
          }
        }
      } else if (!ctx.playerInSafeZone && scent?.detected && scent.via === 'trail' && scent.target && speedMult > 0) {
        // Tracking the scent trail at a searching pace toward its
        // freshest point; combat still needs the player in aggro range.
        const dx = scent.target.x - enemy.position.x;
        const dz = scent.target.z - enemy.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.6) {
          enemy.position.x += (dx / d) * (enemy.speed * 0.55 * speedMult) * ctx.dt;
          enemy.position.z += (dz / d) * (enemy.speed * 0.55 * speedMult) * ctx.dt;
          enemy.position.y = ctx.groundHeightAt(enemy.position.x, enemy.position.z);
          enemy.mesh.rotation.y = Math.atan2(dx, dz);
          enemy.yaw = enemy.mesh.rotation.y;
        }
      } else if (speedMult > 0) {
        // Autonomous ambient patrol around home anchor when player is out of range
        const patrolAngle = ctx.elapsed * 0.55 + enemy.homePosition.x;
        const targetX = enemy.homePosition.x + Math.cos(patrolAngle) * 2.8;
        const targetZ = enemy.homePosition.z + Math.sin(patrolAngle) * 2.8;
        const dx = targetX - enemy.position.x;
        const dz = targetZ - enemy.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.2) {
          enemy.position.x += (dx / d) * (enemy.speed * 0.35 * speedMult) * ctx.dt;
          enemy.position.z += (dz / d) * (enemy.speed * 0.35 * speedMult) * ctx.dt;
          enemy.position.y = ctx.groundHeightAt(enemy.position.x, enemy.position.z);
          enemy.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }

      pushOutOfColliders(enemy.position, enemy.isBoss ? 1.0 : 0.55, ctx.colliders);
      enemy.position.y = ctx.groundHeightAt(enemy.position.x, enemy.position.z);
      enemy.mesh.position.copy(enemy.position);
    }

    return { bossNear };
  }

  public getStoryDialogue(npc: FriendlyNpcEntity, ctx: Pick<AIWorldContext, 'playerHpRatio' | 'playerDisease' | 'towerStabilized' | 'playerWantedLevel' | 'weather'> & { activeQuestId?: string | null }): string {
    npc.talkCount += 1;

    if (npc.role === 'medic') {
      if (ctx.playerDisease !== 'none') {
        return `Dr. Sera (Bio-Medic): You've contracted ${ctx.playerDisease.toUpperCase()}! Stay inside the green Sanctuary ring or press [N] for an Antidote Vial.`;
      }
      if (ctx.playerHpRatio < 0.65) {
        return 'Dr. Sera (Bio-Medic): Heart rate spiked — use a Trauma Med-Kit [6], Med-Pack [H], or touch the Sanctuary Med-Pod west of the plaza.';
      }
      if (ctx.weather === 'ash-storm') {
        return 'Dr. Sera (Bio-Medic): Ash-Storm spores outside the Sanctuary walls will trigger Ash-Rot. Equip your Bio-Filter Module in [T]!';
      }
      const medicQuest = questDialogueLine(npc.role, ctx.activeQuestId);
      if (medicQuest && npc.talkCount % 2 === 1) return medicQuest;
      return 'Dr. Sera (Bio-Medic): Vitals steady, Ajaye. Stock Trauma Kits and Stamina Boosts in the Supply Shop [B] before heading to Tower 01.';
    }

    // Quest guidance on alternate talks; urgent medic/sentry lines above win.
    const questLine = questDialogueLine(npc.role, ctx.activeQuestId);
    if (questLine && !(npc.role === 'sentry' && ctx.playerWantedLevel >= 3) && (npc.role === 'scout' || npc.talkCount % 2 === 1)) return questLine;

    if (npc.role === 'quartermaster') {
      return npc.talkCount % 2 === 1
        ? 'Armorer Kael: Swap unlocked firearms with [Tab] and press [I] to discharge your Rechargeable Battery Pack whenever Sleeve Energy runs low.'
        : 'Armorer Kael: Modules unlocked in Skills [T] boost weapon recoil, stamina, and battery recharge. Check outer districts for Supply Crates!';
    }

    if (npc.role === 'sentry') {
      if (ctx.playerWantedLevel >= 3) {
        return `Sanctuary Sentry: Threat Heat is at ${ctx.playerWantedLevel} stars! Stay inside Sanctuary until hostile scanners cool down.`;
      }
      return ctx.towerStabilized
        ? 'Sanctuary Sentry: Tower 01 harmonics are holding, but Ashlands raiders and Anomaly drones still patrol the outer ridge.'
        : 'Sanctuary Sentry: Perimeter clear. If any corrupted creatures wander close to the Plaza, our turrets will lay down covering fire.';
    }

    // Scout
    const scoutLines = [
      'Settlement Scout: Four Elemental Pylons surround Sector 01. Align them, grab a Hover-Rover [E] at the South Gate, and push north!',
      'Settlement Scout: Watch the wildlife — Sanctuary deer scatter if gunfire breaks out or when Ash-Storms roll across the basin.',
      'Settlement Scout: Try the Training Dojo Pad east of the Plaza or open Skills & Modules [T] to sharpen combat arts and unlock new guns.',
    ];
    return scoutLines[(npc.talkCount - 1) % scoutLines.length];
  }
}

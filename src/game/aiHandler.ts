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
  state: 'roam' | 'graze' | 'flee' | 'circle';
  stateTimer: number;
  altitudeOffset: number;
}

export interface FriendlyNpcEntity {
  id: string;
  name: string;
  role: NpcRole;
  mesh: THREE.Group;
  position: THREE.Vector3;
  homePosition: THREE.Vector3;
  patrolTarget: THREE.Vector3;
  yaw: number;
  speed: number;
  state: 'patrol' | 'shelter' | 'alert' | 'idle';
  stateTimer: number;
  fireCooldown: number;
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
  onPlayerDamage: (amount: number, isBoss: boolean) => void;
  partyOrders?: Record<string, { command: PartyCommand; slot: number }>;
  playerYaw?: number;
  /** Horizontal player speed (m/s), so companions can match Ajaye's pace. */
  playerSpeed?: number;
  /** Player difficulty; missing/corrupt reads as Normal. */
  difficulty?: DifficultyId;
  onPartySupport?: (role: NpcRole) => void;
}

/** Turn `current` yaw toward `target` along the shortest arc (no snapping). */
function turnToward(current: number, target: number, dt: number, rate = 7): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, dt * rate);
}

export function createWildlifeMesh(kind: WildlifeKind): {
  mesh: THREE.Group;
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
} {
  const mesh = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];

  if (kind === 'falcon') {
    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.72, 6),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }),
    );
    body.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 }),
    );
    head.position.set(0, 0.05, 0.36);

    const wingMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 });
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.28), wingMat);
    leftWing.position.set(-0.42, 0.04, 0.02);
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.28), wingMat);
    rightWing.position.set(0.42, 0.04, 0.02);
    mesh.add(body, head, leftWing, rightWing);
    wings.push(leftWing, rightWing);
    return { mesh, legs, wings };
  }

  const isDeer = kind === 'deer';
  const furColor = isDeer ? 0xb45309 : 0x64748b;
  const accentColor = isDeer ? 0xfef3c7 : 0x334155;
  const furMat = new THREE.MeshStandardMaterial({ color: furColor, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.72 });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(isDeer ? 0.52 : 0.44, isDeer ? 0.48 : 0.4, isDeer ? 1.15 : 0.96),
    furMat,
  );
  body.position.y = isDeer ? 0.85 : 0.62;
  body.castShadow = true;

  const neck = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, isDeer ? 0.48 : 0.26, 0.24),
    furMat,
  );
  neck.position.set(0, isDeer ? 1.18 : 0.78, isDeer ? 0.48 : 0.44);
  neck.rotation.x = 0.28;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.36), accentMat);
  head.position.set(0, isDeer ? 1.42 : 0.88, isDeer ? 0.62 : 0.6);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.32), accentMat);
  tail.position.set(0, isDeer ? 0.9 : 0.68, isDeer ? -0.62 : -0.58);
  tail.rotation.x = isDeer ? 0.4 : -0.35;

  mesh.add(body, neck, head, tail);

  if (isDeer) {
    const antlerMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.6 });
    const antL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.42, 6), antlerMat);
    antL.position.set(-0.1, 1.66, 0.56);
    antL.rotation.z = 0.35;
    const antR = antL.clone();
    antR.position.x = 0.1;
    antR.rotation.z = -0.35;
    mesh.add(antL, antR);
  }

  const legH = isDeer ? 0.64 : 0.46;
  const legOffsets: [number, number][] = [
    [-0.17, 0.36],
    [0.17, 0.36],
    [-0.17, -0.36],
    [0.17, -0.36],
  ];
  for (const [lx, lz] of legOffsets) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, legH, lz);
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, legH, 0.12), furMat);
    legMesh.position.y = -legH / 2;
    legMesh.castShadow = true;
    legPivot.add(legMesh);
    mesh.add(legPivot);
    legs.push(legPivot);
  }

  return { mesh, legs, wings };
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
  public updateWildlife(wildlife: WildlifeEntity[], ctx: AIWorldContext): void {
    const isStorm = ctx.weather === 'ash-storm';
    for (const w of wildlife) {
      w.stateTimer -= ctx.dt;

      if (w.kind === 'falcon') {
        const angle = ctx.elapsed * 0.45 + w.homePosition.x * 0.1;
        const radius = isStorm ? 6 : 14;
        const tx = w.homePosition.x + Math.cos(angle) * radius;
        const tz = w.homePosition.z + Math.sin(angle) * radius;
        const dx = tx - w.position.x;
        const dz = tz - w.position.z;
        w.yaw = Math.atan2(dx, dz);
        w.position.x += dx * ctx.dt * 1.4;
        w.position.z += dz * ctx.dt * 1.4;
        w.position.y =
          ctx.groundHeightAt(w.position.x, w.position.z) +
          (isStorm ? 4.5 : w.altitudeOffset) +
          Math.sin(ctx.elapsed * 2.2 + w.homePosition.z) * 0.45;
        w.mesh.position.copy(w.position);
        w.mesh.rotation.y = w.yaw;
        for (let i = 0; i < w.wings.length; i++) {
          w.wings[i].rotation.z = Math.sin(ctx.elapsed * 9.5 + i * Math.PI) * 0.42;
        }
        continue;
      }

      const distToPlayer = w.position.distanceTo(ctx.playerPos);
      if (w.kind === 'deer' && ((distToPlayer < 8.5 && ctx.playerRecentShot) || distToPlayer < 4.5)) {
        w.state = 'flee';
        w.stateTimer = 2.6;
        const awayX = w.position.x - ctx.playerPos.x;
        const awayZ = w.position.z - ctx.playerPos.z;
        w.yaw = Math.atan2(awayX, awayZ);
      } else if (isStorm && w.kind === 'deer') {
        // Herd gently toward Sanctuary shelter in storms
        w.state = 'roam';
        const toSanctuaryX = 0 - w.position.x;
        const toSanctuaryZ = 14 - w.position.z;
        if (Math.hypot(toSanctuaryX, toSanctuaryZ) > 13) {
          w.yaw = Math.atan2(toSanctuaryX, toSanctuaryZ);
        }
      } else if (w.stateTimer <= 0) {
        if (w.state === 'graze') {
          w.state = 'roam';
          w.stateTimer = 3.0 + Math.random() * 3.5;
          const distHome = w.position.distanceTo(w.homePosition);
          if (distHome > 14) {
            w.yaw = Math.atan2(w.homePosition.x - w.position.x, w.homePosition.z - w.position.z);
          } else {
            w.yaw += (Math.random() - 0.5) * 2.2;
          }
        } else {
          w.state = 'graze';
          w.stateTimer = 2.0 + Math.random() * 2.5;
        }
      }

      const moveSpeed = w.state === 'flee' ? w.speed * 1.9 : w.state === 'roam' ? w.speed : 0;
      if (moveSpeed > 0.05) {
        w.position.x += Math.sin(w.yaw) * moveSpeed * ctx.dt;
        w.position.z += Math.cos(w.yaw) * moveSpeed * ctx.dt;
        const clampedDist = Math.hypot(w.position.x, w.position.z);
        if (clampedDist > 78) {
          w.position.x *= 78 / clampedDist;
          w.position.z *= 78 / clampedDist;
          w.yaw += Math.PI;
        }
      }
      w.position.y = ctx.groundHeightAt(w.position.x, w.position.z);
      w.mesh.position.copy(w.position);
      w.mesh.rotation.y = w.yaw;

      const stride = moveSpeed > 0.1 ? Math.sin(ctx.elapsed * (moveSpeed * 2.4)) * 0.5 : 0;
      for (let i = 0; i < w.legs.length; i++) {
        w.legs[i].rotation.x = i % 2 === 0 ? stride : -stride;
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
      npc.stateTimer -= ctx.dt;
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
          const origin = npc.position.clone().setY(npc.position.y + 1.25);
          const dir = new THREE.Vector3(threat.position.x - npc.position.x, 0, threat.position.z - npc.position.z).normalize();
          ctx.onSentryFire(origin, dir, boltColor, companionBoltDamage(npc.role, difficulty));
        };
        const medicPatch = () => {
          if (npc.role !== 'medic' || npc.fireCooldown > 0) return;
          if (ctx.playerHpRatio >= 0.85 || distToPlayer >= 7) return;
          npc.fireCooldown = diffProfile.supportCooldownSeconds;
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

        npc.position.y = ctx.groundHeightAt(npc.position.x, npc.position.z);
        npc.mesh.position.copy(npc.position);
        npc.mesh.rotation.y = npc.yaw;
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
          npc.yaw = Math.atan2(dx, dz);
          const step = Math.min(dist, npc.speed * scheduleAt(npc.id, ctx.elapsed).speedScale * ctx.dt);
          npc.position.x += (dx / dist) * step;
          npc.position.z += (dz / dist) * step;
        }
      } else if (npc.position.distanceTo(ctx.playerPos) < 4.5 && npc.role !== 'sentry') {
        npc.yaw = Math.atan2(ctx.playerPos.x - npc.position.x, ctx.playerPos.z - npc.position.z);
      }

      npc.position.y = ctx.groundHeightAt(npc.position.x, npc.position.z);
      npc.mesh.position.copy(npc.position);
      npc.mesh.rotation.y = npc.yaw;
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
        }
        continue;
      }

      if (enemy.hitFlash > 0) enemy.hitFlash -= ctx.dt;
      if (enemy.attackCooldown > 0) enemy.attackCooldown -= ctx.dt;

      const distToPlayer = enemy.position.distanceTo(ctx.playerPos);
      if (enemy.isBoss && distToPlayer < 24) {
        bossNear = enemy;
      }

      const isRanged =
        enemy.name.includes('Drone') || enemy.name.includes('Anomaly') || enemy.name.includes('Warden');
      const aggroRadius = (enemy.isBoss ? 22 : 14 + ctx.playerWantedLevel * 1.6) * diffProfile.enemyAggroMult;
      const stopDist = isRanged ? 8.5 : enemy.isBoss ? 2.2 : 1.55;

      if (distToPlayer < aggroRadius) {
        const toPlayerX = ctx.playerPos.x - enemy.position.x;
        const toPlayerZ = ctx.playerPos.z - enemy.position.z;
        enemy.yaw = Math.atan2(toPlayerX, toPlayerZ);
        enemy.mesh.rotation.y = enemy.yaw;

        if (distToPlayer > stopDist) {
          const normLen = Math.hypot(toPlayerX, toPlayerZ) || 1;
          const nextEx = enemy.position.x + (toPlayerX / normLen) * enemy.speed * heatSpeedBoost * ctx.dt;
          const nextEz = enemy.position.z + (toPlayerZ / normLen) * enemy.speed * heatSpeedBoost * ctx.dt;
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

        if (isRanged && distToPlayer <= 15 * diffProfile.enemyAggroMult && distToPlayer > 2.4 && enemy.attackCooldown <= 0) {
          enemy.attackCooldown = (enemy.isBoss ? 1.85 : 2.3) * diffProfile.enemyCooldownMult;
          const origin = enemy.position.clone().setY(enemy.position.y + (enemy.isBoss ? 1.8 : 1.1));
          const dir = new THREE.Vector3(toPlayerX, 0, toPlayerZ).normalize();
          ctx.onEnemyFire(origin, dir, Math.max(5, Math.round(enemy.attackPower * 0.72)), enemy.isBoss ? 0xa855f7 : 0xf97316);
        } else if (distToPlayer <= (enemy.isBoss ? 2.35 : 1.65) && enemy.attackCooldown <= 0) {
          enemy.attackCooldown = (enemy.isBoss ? 1.45 : 1.35) * diffProfile.enemyCooldownMult;
          ctx.onPlayerDamage(enemy.attackPower, enemy.isBoss);
        }
      } else {
        // Autonomous ambient patrol around home anchor when player is out of range
        const patrolAngle = ctx.elapsed * 0.55 + enemy.homePosition.x;
        const targetX = enemy.homePosition.x + Math.cos(patrolAngle) * 2.8;
        const targetZ = enemy.homePosition.z + Math.sin(patrolAngle) * 2.8;
        const dx = targetX - enemy.position.x;
        const dz = targetZ - enemy.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.2) {
          enemy.position.x += (dx / d) * (enemy.speed * 0.35) * ctx.dt;
          enemy.position.z += (dz / d) * (enemy.speed * 0.35) * ctx.dt;
          enemy.position.y = ctx.groundHeightAt(enemy.position.x, enemy.position.z);
          enemy.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }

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

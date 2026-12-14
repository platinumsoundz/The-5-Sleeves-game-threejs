import * as THREE from 'three';
import { ElementDomain, NpcRole, VehicleKind, WildlifeKind } from '../types/game';
import {
  FriendlyNpcEntity,
  SupplyCrateEntity,
  VehicleEntity,
  WildlifeEntity,
  createVehicleMesh,
  createWildlifeMesh,
} from './aiHandler';
import { DOMAINS, MODEL_CATALOG } from './canon';
import { modelManager } from './assetLoader';
import { PlatformBox } from './controller';
import {
  TerrainSurfacesHandle, TerrainSurfaceSample, buildTerrainSurfaces,
  terrainHeightAt, terrainSurfaceAt,
} from './terrainWaterLava';
import { BuiltInterior, buildInteriors } from './interiors';

export interface CollectibleCoin {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
  isDrop?: boolean;
}

export interface MedPod {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  cooldown: number;
}

export interface ElementalPylon {
  domain: ElementDomain;
  mesh: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  position: THREE.Vector3;
  activated: boolean;
}

export interface EnemyEntity {
  id: string;
  name: string;
  isBoss: boolean;
  mesh: THREE.Group;
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  position: THREE.Vector3;
  homePosition: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  attackPower: number;
  /** Unscaled base stats; NG+ prestige scaling is always recomputed from
   *  these so re-applying a tier never compounds. */
  baseMaxHp: number;
  baseSpeed: number;
  baseAttackPower: number;
  attackCooldown: number;
  hitFlash: number;
  xpReward: number;
  alive: boolean;
  respawnTimer: number;
}

export interface WorldHandles {
  storyGroup: THREE.Group;
  fightingGroup: THREE.Group;
  skyDome: THREE.Mesh;
  skyUniforms: {
    topColor: { value: THREE.Color };
    midColor: { value: THREE.Color };
    horizonColor: { value: THREE.Color };
    groundColor: { value: THREE.Color };
    sunDir: { value: THREE.Vector3 };
  };
  rainPoints: THREE.Points;
  colliders: PlatformBox[];
  coins: CollectibleCoin[];
  medPods: MedPod[];
  pylons: ElementalPylon[];
  enemies: EnemyEntity[];
  wildlife: WildlifeEntity[];
  npcs: FriendlyNpcEntity[];
  vehicles: VehicleEntity[];
  crates: SupplyCrateEntity[];
  towerRings: THREE.Mesh[];
  towerCore: THREE.Mesh;
  towerBeam: THREE.Mesh;
  cipherNpcs: THREE.Group[];
  scoutPosition: THREE.Vector3;
  arenaFloor: THREE.Mesh;
  arenaFrontLine: THREE.Mesh;
  arenaBackLine: THREE.Mesh;
  groundHeightAt: (x: number, z: number) => number;
  /** Water/lava surface meshes + animation handle (terrainWaterLava.ts). */
  terrainSurfaces: TerrainSurfacesHandle;
  /** Collision/effect query for the host (slow/damage not yet applied). */
  terrainSurfaceAt: (x: number, z: number) => TerrainSurfaceSample;
  /** Dressed dojo/lodge interiors; colliders already merged above. */
  interiors: BuiltInterior[];
  /** Animate water/lava materials; called from the engine ambient loop. */
  updateTerrain: (elapsed: number) => void;
}

// Heightfield lives in terrainWaterLava.ts: the incumbent hills
// formula plus lake/caldera basins outside the flat centre. Mesh,
// placement and controller all read this one function.
export function groundHeightAt(x: number, z: number): number {
  return terrainHeightAt(x, z);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d4739';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 2 + Math.random() * 6;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(74, 222, 128, 0.08)' : i % 2 === 0 ? 'rgba(20, 40, 30, 0.18)' : 'rgba(101, 118, 92, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let g = 0; g <= 512; g += 64) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(512, g);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(44, 44);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createProceduralSkyDome() {
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x1d4ed8) },
    midColor: { value: new THREE.Color(0x60a5fa) },
    horizonColor: { value: new THREE.Color(0xcbd5e1) },
    groundColor: { value: new THREE.Color(0x334155) },
    sunDir: { value: new THREE.Vector3(0.45, 0.52, 0.42).normalize() },
  };
  const skyGeo = new THREE.SphereGeometry(185, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, max(h, 0.0)));
        col = mix(col, topColor, smoothstep(0.25, 0.85, max(h, 0.0)));
        if (h < 0.0) {
          col = mix(horizonColor, groundColor, smoothstep(0.0, -0.25, h));
        }
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.92, 0.75) * pow(sunAmt, 48.0) * 0.75;
        col += vec3(1.0, 0.88, 0.65) * pow(sunAmt, 8.0) * 0.16;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { skyDome: new THREE.Mesh(skyGeo, skyMat), skyUniforms };
}

function createRainSystem(): THREE.Points {
  const count = 900;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 44;
    positions[i * 3 + 1] = Math.random() * 24;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 44;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xbae6fd,
    size: 0.14,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.visible = false;
  return pts;
}

export async function buildWorlds(renderer: THREE.WebGLRenderer): Promise<WorldHandles> {
  const storyGroup = new THREE.Group();
  const fightingGroup = new THREE.Group();
  const colliders: PlatformBox[] = [];
  const coins: CollectibleCoin[] = [];
  const medPods: MedPod[] = [];
  const pylons: ElementalPylon[] = [];
  const enemies: EnemyEntity[] = [];
  const wildlife: WildlifeEntity[] = [];
  const npcs: FriendlyNpcEntity[] = [];
  const vehicles: VehicleEntity[] = [];
  const crates: SupplyCrateEntity[] = [];
  const towerRings: THREE.Mesh[] = [];
  const cipherNpcs: THREE.Group[] = [];

  const { skyDome, skyUniforms } = createProceduralSkyDome();
  const rainPoints = createRainSystem();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const groundTex = createGroundTexture(maxAniso);
  const shadowTex = createContactShadowTexture();

  // 1. Large Open-World Terrain Mesh (420x420 Basin)
  const terrainGeo = new THREE.PlaneGeometry(420, 420, 112, 112);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.92,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  storyGroup.add(terrainMesh);

  // Water/lava surfaces over their heightfield basins + dressed
  // dojo/lodge interiors (colliders merged into the world list).
  const terrainSurfaces = buildTerrainSurfaces();
  storyGroup.add(terrainSurfaces.group);
  const interiors = buildInteriors(groundHeightAt);
  for (const interior of interiors) {
    storyGroup.add(interior.group);
    colliders.push(...interior.colliders);
  }

  // Sector 01 Extended Transit Highways (North Citadel Spine, South Vehicle Highway, East-West Basin Link)
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.1 });
  const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.06, 118), roadMat);
  nsRoad.position.set(0, 0.02, 5);
  nsRoad.receiveShadow = true;
  const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(114, 0.06, 5.6), roadMat);
  ewRoad.position.set(0, 0.02, 5.5);
  ewRoad.receiveShadow = true;
  storyGroup.add(nsRoad, ewRoad);

  // Central Plaza Stone Ring & Sanctuary Safe Zone Border
  const plazaRing = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 12.2, 0.14, 32),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78, metalness: 0.12 }),
  );
  plazaRing.position.set(0, 0.04, 14);
  plazaRing.receiveShadow = true;
  storyGroup.add(plazaRing);

  const sanctuaryBorder = new THREE.Mesh(
    new THREE.TorusGeometry(12.1, 0.09, 6, 48),
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.85,
    }),
  );
  sanctuaryBorder.rotation.x = Math.PI / 2;
  sanctuaryBorder.position.set(0, 0.14, 14);
  storyGroup.add(sanctuaryBorder);

  // Sanctuary Sparring & Training Pad (East side of Sanctuary)
  const trainingPad = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 3.0, 0.12, 24),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }),
  );
  trainingPad.position.set(7.4, 0.08, 17.5);
  const trainingBorder = new THREE.Mesh(
    new THREE.TorusGeometry(2.9, 0.06, 6, 32),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.9 }),
  );
  trainingBorder.rotation.x = Math.PI / 2;
  trainingBorder.position.set(7.4, 0.15, 17.5);
  storyGroup.add(trainingPad, trainingBorder);

  // Biome District Pads & Outer Open-World Outpost Markers
  for (const [bx, bz, col] of [
    [-18, -2, 0xf59e0b],
    [-28, 12, 0xd97706],
    [-30, -8, 0xf59e0b],
    [-48, 8, 0xf59e0b],
    [-46, -18, 0xd97706],
    [18, -2, 0x0ea5e9],
    [28, 12, 0xf97316],
    [32, -8, 0x38bdf8],
    [48, 8, 0x0ea5e9],
    [46, -18, 0xf97316],
    [-12, -28, 0xa855f7],
    [12, -28, 0xa855f7],
    [0, -48, 0xa855f7],
    [-6, 38, 0x22c55e],
    [6, 38, 0x38bdf8],
  ] as [number, number, number][]) {
    const pad = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.5, 24),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(bx, groundHeightAt(bx, bz) + 0.05, bz);
    storyGroup.add(pad);
  }

  // 2. North Tower Sector 01 Complex (at Z = -20)
  const towerGroup = new THREE.Group();
  towerGroup.position.set(0, 0, -20);
  storyGroup.add(towerGroup);

  const towerBase = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 8.2, 1.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.35 }),
  );
  towerBase.position.y = 0.6;
  towerBase.receiveShadow = true;
  towerBase.castShadow = true;
  towerGroup.add(towerBase);
  colliders.push({ minX: -7, maxX: 7, minY: 0, maxY: 1.2, minZ: -27, maxZ: -13 });

  const spireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.1, 14, 1.1), spireMat);
    leg.position.set(Math.cos(angle) * 3.6, 7.5, Math.sin(angle) * 3.6);
    leg.castShadow = true;
    towerGroup.add(leg);
  }

  const towerCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.45, 0),
    new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x9333ea,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.5,
    }),
  );
  towerCore.position.y = 6.2;
  towerGroup.add(towerCore);

  const towerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.55, 34, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  towerBeam.position.y = 18;
  towerGroup.add(towerBeam);

  for (let r = 0; r < 3; r++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.6 + r * 0.8, 0.08, 8, 32),
      new THREE.MeshStandardMaterial({
        color: r === 1 ? 0x22c55e : 0xa855f7,
        emissive: r === 1 ? 0x16a34a : 0x7e22ce,
        emissiveIntensity: 1.2,
      }),
    );
    ring.position.y = 5 + r * 2.1;
    ring.rotation.x = Math.PI / 2 + (r - 1) * 0.25;
    towerGroup.add(ring);
    towerRings.push(ring);
  }

  const towerLight = new THREE.PointLight(0xa855f7, 4.5, 28);
  towerLight.position.set(0, 7.5, -20);
  storyGroup.add(towerLight);

  // 3. Four Elemental Domain Pylons (Wind, Water, Earth, Fire across West Ashlands & East Ridge)
  const pylonCoords: { domain: ElementDomain; x: number; z: number }[] = [
    { domain: 'wind', x: 25, z: 5 },
    { domain: 'water', x: -25, z: 5 },
    { domain: 'earth', x: -23, z: 23 },
    { domain: 'fire', x: 23, z: 23 },
  ];

  for (const pc of pylonCoords) {
    const dInfo = DOMAINS[pc.domain];
    const gy = groundHeightAt(pc.x, pc.z);
    const pGroup = new THREE.Group();
    pGroup.position.set(pc.x, gy, pc.z);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.35, 0.7, 6),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.5 }),
    );
    base.position.y = 0.35;
    base.castShadow = true;
    pGroup.add(base);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({
        color: dInfo.hex,
        emissive: dInfo.emissiveHex,
        emissiveIntensity: 0.45,
        roughness: 0.25,
      }),
    );
    crystal.position.y = 1.8;
    pGroup.add(crystal);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.05, 6, 20),
      new THREE.MeshStandardMaterial({
        color: dInfo.hex,
        emissive: dInfo.emissiveHex,
        emissiveIntensity: 0.4,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.8;
    pGroup.add(ring);

    storyGroup.add(pGroup);
    pylons.push({
      domain: pc.domain,
      mesh: pGroup,
      crystal,
      ring,
      position: new THREE.Vector3(pc.x, gy, pc.z),
      activated: false,
    });
  }

  // 4. Full-Sector Parkour Walls, Skyline Scaffolds, Glider Launch Towers & Auto-Vault Hurdles
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.45,
  });
  const wallStripMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });
  const gliderTrimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });

  // North-South & District Wall-Run Lanes
  const wallConfigs = [
    // Central Parkour Corridor
    { x: -5.4, z: -2, w: 1.1, h: 4.8, d: 14 },
    { x: 5.4, z: -2, w: 1.1, h: 4.8, d: 14 },
    // West Ashlands Ruin Canyon Walls
    { x: -16.5, z: -7, w: 1.1, h: 4.8, d: 12 },
    { x: -24.5, z: -7, w: 1.1, h: 5.2, d: 12 },
    // East Forge Canyon Walls
    { x: 16.5, z: -7, w: 1.1, h: 4.8, d: 12 },
    { x: 24.5, z: -7, w: 1.1, h: 5.2, d: 12 },
    // North Citadel Flanking Bastions
    { x: -15.5, z: -25, w: 1.2, h: 5.6, d: 14 },
    { x: 15.5, z: -25, w: 1.2, h: 5.6, d: 14 },
    // Sanctuary Perimeter Gates (East/West Shield Walls)
    { x: -11.5, z: 21, w: 1.0, h: 3.2, d: 9 },
    { x: 11.5, z: 21, w: 1.0, h: 3.2, d: 9 },
    // Outer West Crater Outpost & East Hydro Docks Wall-Run Lanes
    { x: -46, z: 5, w: 1.2, h: 5.0, d: 14 },
    { x: 46, z: 5, w: 1.2, h: 5.0, d: 14 },
  ];

  for (const wc of wallConfigs) {
    const wallGroup = new THREE.Group();
    wallGroup.position.set(wc.x, 0, wc.z);

    const wallBody = new THREE.Mesh(new THREE.BoxGeometry(wc.w, wc.h, wc.d), wallMat);
    wallBody.position.y = wc.h / 2;
    wallBody.castShadow = true;
    wallBody.receiveShadow = true;
    wallGroup.add(wallBody);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(wc.w + 0.08, 0.2, wc.d - 0.6), wallStripMat);
    strip.position.y = Math.min(wc.h - 0.3, 2.7);
    wallGroup.add(strip);

    storyGroup.add(wallGroup);
    colliders.push({
      minX: wc.x - wc.w / 2,
      maxX: wc.x + wc.w / 2,
      minY: 0,
      maxY: wc.h,
      minZ: wc.z - wc.d / 2,
      maxZ: wc.z + wc.d / 2,
      isWallRun: true,
    });
  }

  // Climbable Platforms, Vault Hurdles, Skyline Scaffolds & Glider Launch Decks
  const stepPlatforms: { x: number; y: number; z: number; w: number; d: number; isLaunch?: boolean }[] = [
    // Central Parkour Steps
    { x: 0, y: 1.1, z: 3.5, w: 3.6, d: 3.2 },
    { x: 0, y: 2.1, z: -2.0, w: 3.6, d: 3.2 },
    { x: 0, y: 3.0, z: -8.0, w: 4.0, d: 3.6 },
    // Low Sprint-Vault Hurdles (0.95m tall for automatic parkour vaulting)
    { x: -8.5, y: 0.95, z: 5.5, w: 2.2, d: 1.1 },
    { x: 8.5, y: 0.95, z: 5.5, w: 2.2, d: 1.1 },
    { x: 0, y: 0.95, z: 25.5, w: 3.2, d: 1.1 },
    // Mid-height District Stepping Blocks
    { x: -13, y: 1.5, z: 9, w: 3.6, d: 3.6 },
    { x: 13, y: 1.5, z: 9, w: 3.6, d: 3.6 },
    // Corridor High Sky-Overlooks (climb/hang/drop)
    { x: -9.5, y: 5.8, z: -2.5, w: 3.8, d: 3.8, isLaunch: true },
    { x: 9.5, y: 5.8, z: -2.5, w: 3.8, d: 3.8, isLaunch: true },
    // Tower 01 Twin Sky-Overlooks
    { x: -11.5, y: 8.6, z: -14.5, w: 4.4, d: 4.4, isLaunch: true },
    { x: 11.5, y: 8.6, z: -14.5, w: 4.4, d: 4.4, isLaunch: true },
    // West Ashlands Climbable Watchtower & Glider Launch Deck
    { x: -29, y: 3.4, z: 14, w: 3.8, d: 3.8 },
    { x: -30, y: 7.4, z: 9.5, w: 4.6, d: 4.6, isLaunch: true },
    // East Forge 3-Tier Skyline Parkour Scaffold & Glider Deck
    { x: 29, y: 3.2, z: 14, w: 3.8, d: 3.8 },
    { x: 30, y: 6.0, z: 8, w: 4.0, d: 4.0 },
    { x: 31, y: 8.8, z: -3, w: 4.8, d: 4.8, isLaunch: true },
    // North Citadel Rear Observation Deck (behind Tower 01)
    { x: 0, y: 6.8, z: -34.5, w: 6.4, d: 4.2, isLaunch: true },
    // Outer West Crater Watchtower & Glider Launch Deck
    { x: -50, y: 3.6, z: -10, w: 4.0, d: 4.0 },
    { x: -52, y: 7.8, z: -16, w: 5.0, d: 5.0, isLaunch: true },
    // Outer East Hydro Docks Sky-Platform
    { x: 50, y: 3.6, z: -10, w: 4.0, d: 4.0 },
    { x: 52, y: 7.8, z: -16, w: 5.0, d: 5.0, isLaunch: true },
    // South Highway Checkpoint Roof
    { x: 0, y: 4.4, z: 46, w: 6.0, d: 4.0, isLaunch: true },
  ];

  const platMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.28 });
  for (const sp of stepPlatforms) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(sp.w, sp.y, sp.d), platMat);
    plat.position.set(sp.x, sp.y / 2, sp.z);
    plat.castShadow = true;
    plat.receiveShadow = true;
    storyGroup.add(plat);
    if (sp.y >= 4.5 || sp.isLaunch) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(sp.w + 0.16, 0.18, sp.d + 0.16),
        sp.isLaunch ? gliderTrimMat : wallStripMat,
      );
      trim.position.set(sp.x, sp.y - 0.12, sp.z);
      storyGroup.add(trim);
    }
    colliders.push({
      minX: sp.x - sp.w / 2,
      maxX: sp.x + sp.w / 2,
      minY: 0,
      maxY: sp.y,
      minZ: sp.z - sp.d / 2,
      maxZ: sp.z + sp.d / 2,
      isWallRun: sp.y >= 3.0,
    });
  }

  // 5. Load Real Curated GLB Props & Environment Models across all Districts
  const placeGlb = async (
    url: string,
    x: number,
    z: number,
    scale = 1,
    rotY = 0,
    yOffset = 0,
    parent: THREE.Group = storyGroup,
    tintHex?: number,
  ): Promise<THREE.Group | null> => {
    const model = await modelManager.load(url, { scale, tintHex });
    if (!model) return null;
    const box = new THREE.Box3().setFromObject(model);
    const groundY = parent === storyGroup ? groundHeightAt(x, z) : 0;
    model.position.set(x, groundY - box.min.y + yOffset, z);
    model.rotation.y = rotY;
    parent.add(model);
    return model;
  };

  await Promise.all([
    // South Sanctuary Camp & Gateways
    placeGlb(MODEL_CATALOG.env.tent, -10.5, 20, 2.2, 0.6),
    placeGlb(MODEL_CATALOG.env.tent, 10.5, 21, 2.2, -0.7),
    placeGlb(MODEL_CATALOG.env.tent, -7.5, 25, 1.9, 0.2),
    placeGlb(MODEL_CATALOG.env.doorway, 0, 27.5, 2.2, 0),
    placeGlb(MODEL_CATALOG.env.crate, -9, 13, 1.6, 0.3),
    placeGlb(MODEL_CATALOG.env.crate, 9.5, 13, 1.6, -0.2),
    // North Citadel & Tower Approach
    placeGlb(MODEL_CATALOG.env.corridor, -4, -15, 2.0, 0),
    placeGlb(MODEL_CATALOG.env.corridor, 4, -15, 2.0, 0),
    placeGlb(MODEL_CATALOG.env.corridor, 0, -29, 2.2, 0),
    placeGlb(MODEL_CATALOG.env.cables, -2.5, -13, 1.8, 0.4),
    placeGlb(MODEL_CATALOG.env.cables, 2.5, -13, 1.8, -0.4),
    placeGlb(MODEL_CATALOG.env.button, 0, -12.6, 2.0, 0, 0.04),
    placeGlb(MODEL_CATALOG.env.column, -8, -17, 2.2, 0),
    placeGlb(MODEL_CATALOG.env.column, 8, -17, 2.2, 0),
    placeGlb(MODEL_CATALOG.env.column, -12, -29, 2.4, 0),
    placeGlb(MODEL_CATALOG.env.column, 12, -29, 2.4, 0),
    // West Ashlands & East Forge Bridges + Ruin Outposts
    placeGlb(MODEL_CATALOG.env.bridge, -20.5, 5.5, 2.4, Math.PI / 2),
    placeGlb(MODEL_CATALOG.env.bridge, 20.5, 5.5, 2.4, Math.PI / 2),
    placeGlb(MODEL_CATALOG.env.tent, -33, 21, 2.2, 0.9),
    placeGlb(MODEL_CATALOG.env.crate, -33, -2, 1.8, 0.5),
    placeGlb(MODEL_CATALOG.env.cables, 29, 1, 2.1, 0.8),
    placeGlb(MODEL_CATALOG.env.junction, 34, 10, 2.0, 0),
    placeGlb(MODEL_CATALOG.env.doorway, -20.5, -16, 2.0, 0.3),
    placeGlb(MODEL_CATALOG.env.doorway, 20.5, -16, 2.0, -0.3),
    // Outer Open-World Districts (South Highway, West Crater Camp, East Hydro Docks, North Perimeter)
    placeGlb(MODEL_CATALOG.env.doorway, 0, 46, 2.4, 0),
    placeGlb(MODEL_CATALOG.env.tent, -48, 12, 2.4, 0.7),
    placeGlb(MODEL_CATALOG.env.tent, -51, 20, 2.1, -0.5),
    placeGlb(MODEL_CATALOG.env.bridge, 42, 5.5, 2.6, Math.PI / 2),
    placeGlb(MODEL_CATALOG.env.bridge, -42, 5.5, 2.6, Math.PI / 2),
    placeGlb(MODEL_CATALOG.env.corridor, 49, 14, 2.2, 0.4),
    placeGlb(MODEL_CATALOG.env.junction, 52, -4, 2.2, 0),
    placeGlb(MODEL_CATALOG.env.column, -24, -46, 2.5, 0),
    placeGlb(MODEL_CATALOG.env.column, 24, -46, 2.5, 0),
    placeGlb(MODEL_CATALOG.env.corridor, 0, -49, 2.4, 0),
  ]);

  // Outer Perimeter Forest & Crater Ridges (Expanded 60..92m Ring)
  const naturePromises: Promise<THREE.Group | null>[] = [];
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2;
    const radius = 62 + (i % 6) * 6;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const treeUrl = i % 2 === 0 ? MODEL_CATALOG.env.treeHigh : MODEL_CATALOG.env.tree;
    naturePromises.push(placeGlb(treeUrl, tx, tz, 2.6 + (i % 3) * 0.5, angle));
  }
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2 + 0.15;
    const radius = 56 + (i % 4) * 7;
    const rx = Math.cos(angle) * radius;
    const rz = Math.sin(angle) * radius;
    const rockUrl = i % 2 === 0 ? MODEL_CATALOG.env.rocksHigh : MODEL_CATALOG.env.rocksLow;
    naturePromises.push(placeGlb(rockUrl, rx, rz, 2.2 + (i % 3) * 0.4, angle * 1.3));
  }
  await Promise.all(naturePromises);

  // 6. Cipher Hologram Terminal & Settlement Scout NPC
  const cipherTerminal = new THREE.Group();
  cipherTerminal.position.set(-4.8, 0, 12.5);
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.8, 0.9, 12),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.7 }),
  );
  pedestal.position.y = 0.45;
  pedestal.castShadow = true;
  cipherTerminal.add(pedestal);

  const holoFigure = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.32, 1.35, 12),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.0,
      transparent: true,
      opacity: 0.78,
    }),
  );
  holoFigure.position.y = 1.65;
  cipherTerminal.add(holoFigure);

  const holoOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x9333ea,
      emissiveIntensity: 1.4,
    }),
  );
  holoOrb.position.set(0.38, 1.85, 0.15);
  cipherTerminal.add(holoOrb);

  const matrixRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.025, 6, 24),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.2 }),
  );
  matrixRing.rotation.x = Math.PI / 2;
  matrixRing.position.y = 0.95;
  cipherTerminal.add(matrixRing);

  storyGroup.add(cipherTerminal);
  cipherNpcs.push(cipherTerminal);

  const scoutPosition = new THREE.Vector3(5.5, 0, 14.5);

  // Friendly Story-Reactive NPCs (Scout, Bio-Medic Dr. Sera, Armorer Kael, & 2 Perimeter Sentries)
  const npcConfigs: { id: string; name: string; role: NpcRole; model: string; x: number; z: number; tint: number; speed: number }[] = [
    { id: 'npc-scout', name: 'Settlement Scout', role: 'scout', model: MODEL_CATALOG.bodies[3].path, x: 5.5, z: 14.5, tint: 0x334155, speed: 1.9 },
    { id: 'npc-medic', name: 'Dr. Sera (Bio-Medic)', role: 'medic', model: MODEL_CATALOG.bodies[7].path, x: -7.5, z: 17.5, tint: 0x10b981, speed: 1.6 },
    { id: 'npc-armorer', name: 'Armorer Kael', role: 'quartermaster', model: MODEL_CATALOG.bodies[6].path, x: 7.5, z: 10.5, tint: 0xf59e0b, speed: 1.5 },
    { id: 'npc-sentry-w', name: 'Sanctuary West Sentry', role: 'sentry', model: MODEL_CATALOG.bodies[4].path, x: -10.5, z: 8.5, tint: 0x22c55e, speed: 2.2 },
    { id: 'npc-sentry-e', name: 'Sanctuary East Sentry', role: 'sentry', model: MODEL_CATALOG.bodies[4].path, x: 10.5, z: 8.5, tint: 0x22c55e, speed: 2.2 },
  ];

  for (const nc of npcConfigs) {
    const npcModel = await modelManager.load(nc.model, { scale: 1.25, tintHex: nc.tint });
    const wrapper = new THREE.Group();
    if (npcModel) {
      const box = new THREE.Box3().setFromObject(npcModel);
      npcModel.position.y -= box.min.y;
      wrapper.add(npcModel);
    }
    const npcShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 1.25),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    npcShadow.rotation.x = -Math.PI / 2;
    npcShadow.position.y = 0.03;
    wrapper.add(npcShadow);
    const gy = groundHeightAt(nc.x, nc.z);
    wrapper.position.set(nc.x, gy, nc.z);
    storyGroup.add(wrapper);

    npcs.push({
      id: nc.id,
      name: nc.name,
      role: nc.role,
      mesh: wrapper,
      position: new THREE.Vector3(nc.x, gy, nc.z),
      homePosition: new THREE.Vector3(nc.x, gy, nc.z),
      patrolTarget: new THREE.Vector3(nc.x, gy, nc.z),
      yaw: 0,
      speed: nc.speed,
      state: 'patrol',
      stateTimer: 2 + Math.random() * 2,
      fireCooldown: 0,
      talkCount: 0,
    });
  }

  // Autonomous & Drivable Open-World Vehicles (Hover-Rover, Ash Buggy, Patrol Drone)
  const vehicleConfigs: { id: string; kind: VehicleKind; name: string; x: number; z: number; maxSpeed: number; autonomous: boolean }[] = [
    { id: 'veh-rover', kind: 'hover-rover', name: 'Rebind Hover-Rover', x: -6.5, z: 24.5, maxSpeed: 16.5, autonomous: false },
    { id: 'veh-buggy', kind: 'ash-buggy', name: 'Ashlands Outrider Buggy', x: -24.5, z: 12.5, maxSpeed: 18.0, autonomous: false },
    { id: 'veh-drone', kind: 'patrol-drone', name: 'Sanctuary Recon Drone', x: 0, z: 22.0, maxSpeed: 6.8, autonomous: true },
  ];

  for (const vc of vehicleConfigs) {
    const built = createVehicleMesh(vc.kind);
    const gy = groundHeightAt(vc.x, vc.z);
    built.mesh.position.set(vc.x, gy, vc.z);
    storyGroup.add(built.mesh);
    vehicles.push({
      id: vc.id,
      kind: vc.kind,
      name: vc.name,
      mesh: built.mesh,
      wheels: built.wheels,
      position: new THREE.Vector3(vc.x, gy, vc.z),
      homePosition: new THREE.Vector3(vc.x, gy, vc.z),
      yaw: 0,
      speed: 0,
      maxSpeed: vc.maxSpeed,
      occupied: false,
      autonomous: vc.autonomous,
      waypointIndex: 0,
    });
  }

  // Autonomous Roaming Wildlife (Deer Herds, Timber Wolves, Sky Falcons)
  const wildlifeConfigs: { kind: WildlifeKind; name: string; x: number; z: number; speed: number; alt: number }[] = [
    { kind: 'deer', name: 'Basin Stag', x: -18, z: 34, speed: 3.1, alt: 0 },
    { kind: 'deer', name: 'Settlement Doe', x: -14, z: 38, speed: 2.9, alt: 0 },
    { kind: 'deer', name: 'Hydro Meadow Stag', x: 38, z: 22, speed: 3.2, alt: 0 },
    { kind: 'deer', name: 'Hydro Meadow Doe', x: 42, z: 26, speed: 2.9, alt: 0 },
    { kind: 'wolf', name: 'Ashlands Timber Wolf', x: -38, z: -12, speed: 3.8, alt: 0 },
    { kind: 'wolf', name: 'Crater Stalker Wolf', x: -45, z: 16, speed: 3.9, alt: 0 },
    { kind: 'wolf', name: 'Ridge Runner Wolf', x: 42, z: -16, speed: 3.7, alt: 0 },
    { kind: 'falcon', name: 'Sanctuary Sky Falcon', x: 0, z: 12, speed: 4.5, alt: 10.5 },
    { kind: 'falcon', name: 'Ashlands Horizon Falcon', x: -34, z: -6, speed: 4.5, alt: 12.0 },
    { kind: 'falcon', name: 'Citadel Spire Falcon', x: 24, z: -22, speed: 4.5, alt: 13.0 },
  ];

  for (let i = 0; i < wildlifeConfigs.length; i++) {
    const wc = wildlifeConfigs[i];
    const built = createWildlifeMesh(wc.kind);
    const gy = groundHeightAt(wc.x, wc.z) + wc.alt;
    built.mesh.position.set(wc.x, gy, wc.z);
    storyGroup.add(built.mesh);
    wildlife.push({
      id: `wild-${i}`,
      kind: wc.kind,
      name: wc.name,
      mesh: built.mesh,
      legs: built.legs,
      wings: built.wings,
      position: new THREE.Vector3(wc.x, gy, wc.z),
      homePosition: new THREE.Vector3(wc.x, gy, wc.z),
      velocity: new THREE.Vector3(),
      yaw: Math.random() * Math.PI * 2,
      speed: wc.speed,
      state: wc.kind === 'falcon' ? 'circle' : 'roam',
      stateTimer: 2 + Math.random() * 3,
      altitudeOffset: wc.alt,
    });
  }

  // Interactive Supply Crates (Trauma Kits, Stamina Boosts, Battery Cells, Module Shards)
  const crateConfigs: { label: string; x: number; z: number; lootKind: SupplyCrateEntity['lootKind'] }[] = [
    { label: 'South Gate Field Crate', x: 7.5, z: 27.5, lootKind: 'stamina' },
    { label: 'West Ashlands Trauma Cache', x: -35, z: 18, lootKind: 'trauma' },
    { label: 'West Crater Module Locker', x: -50, z: -4, lootKind: 'module-shards' },
    { label: 'East Forge Battery Crate', x: 36, z: 12, lootKind: 'battery' },
    { label: 'East Hydro Supply Drop', x: 50, z: -8, lootKind: 'trauma' },
    { label: 'North Citadel Reserve Crate', x: -8, z: -38, lootKind: 'module-shards' },
  ];

  for (let i = 0; i < crateConfigs.length; i++) {
    const cc = crateConfigs[i];
    const gy = groundHeightAt(cc.x, cc.z);
    const crateGroup = new THREE.Group();
    crateGroup.position.set(cc.x, gy, cc.z);
    const crateModel = await modelManager.load(MODEL_CATALOG.env.crate, { scale: 1.75, tintHex: 0x38bdf8 });
    if (crateModel) {
      const box = new THREE.Box3().setFromObject(crateModel);
      crateModel.position.y -= box.min.y;
      crateGroup.add(crateModel);
    } else {
      const fallbackBox = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.9, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.45 }),
      );
      fallbackBox.position.y = 0.45;
      crateGroup.add(fallbackBox);
    }
    const ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.05, 6, 24),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.3 }),
    );
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.14;
    crateGroup.add(ringMesh);
    storyGroup.add(crateGroup);

    crates.push({
      id: `crate-${i}`,
      label: cc.label,
      mesh: crateGroup,
      ringMesh,
      position: new THREE.Vector3(cc.x, gy, cc.z),
      opened: false,
      lootKind: cc.lootKind,
    });
  }

  // Rebind Med-Pods (Sanctuary + Citadel + Ashlands + Forge + Outer East/West)
  for (const [idx, mx, mz] of [
    [0, -10.5, 16.0],
    [1, 10.5, -10.5],
    [2, -29.0, 18.0],
    [3, 29.0, 18.0],
    [4, -48.0, 10.0],
    [5, 48.0, 10.0],
  ] as [number, number, number][]) {
    const podGroup = new THREE.Group();
    const gy = groundHeightAt(mx, mz);
    podGroup.position.set(mx, gy, mz);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 1.2,
        roughness: 0.2,
      }),
    );
    crystal.position.y = 0.85;
    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.04, 6, 20),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.0 }),
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.12;
    podGroup.add(crystal, baseRing);
    storyGroup.add(podGroup);

    medPods.push({
      id: `med-${idx}`,
      mesh: podGroup,
      position: new THREE.Vector3(mx, gy, mz),
      cooldown: 0,
    });
  }

  // 7. Collectible Rebind Shards (26 across all parkour decks, bridges & outer districts)
  const coinSpots = [
    new THREE.Vector3(0, 1.8, 3.5),
    new THREE.Vector3(0, 2.8, -2.0),
    new THREE.Vector3(0, 3.7, -8.0),
    new THREE.Vector3(-4.5, 2.8, -2.0),
    new THREE.Vector3(4.5, 2.8, -2.0),
    new THREE.Vector3(-9.5, 6.6, -2.5),
    new THREE.Vector3(9.5, 6.6, -2.5),
    new THREE.Vector3(-11.5, 9.4, -14.5),
    new THREE.Vector3(11.5, 9.4, -14.5),
    new THREE.Vector3(-13, 2.3, 9),
    new THREE.Vector3(13, 2.3, 9),
    new THREE.Vector3(-20.5, 1.2, 5.5),
    new THREE.Vector3(20.5, 1.2, 5.5),
    new THREE.Vector3(-30, 8.2, 9.5),
    new THREE.Vector3(31, 9.6, -3),
    new THREE.Vector3(0, 7.6, -34.5),
    new THREE.Vector3(0, 2.0, -14),
    new THREE.Vector3(0, 1.0, 31.5),
    new THREE.Vector3(-42, 1.2, 5.5),
    new THREE.Vector3(42, 1.2, 5.5),
    new THREE.Vector3(-52, 8.6, -16),
    new THREE.Vector3(52, 8.6, -16),
    new THREE.Vector3(0, 5.2, 46),
    new THREE.Vector3(0, 1.0, 52),
    new THREE.Vector3(0, 1.0, -50),
    new THREE.Vector3(-24, 1.0, -44),
  ];

  for (let i = 0; i < coinSpots.length; i++) {
    const pos = coinSpots[i];
    const coinModel = await modelManager.load(MODEL_CATALOG.env.coin, {
      scale: 1.2,
      emissiveHex: 0x16a34a,
      emissiveIntensity: 0.65,
    });
    const wrapper = coinModel ?? new THREE.Group();
    if (!coinModel) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 0.1, 16),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.8 }),
      );
      disc.rotation.x = Math.PI / 2;
      wrapper.add(disc);
    }
    wrapper.position.copy(pos);
    storyGroup.add(wrapper);
    coins.push({
      id: `coin-${i}`,
      mesh: wrapper,
      position: pos.clone(),
      collected: false,
    });
  }

  // 8. Corrupted Enemies across all Biomes + Corrupted Tower Warden Boss
  const enemyConfigs = [
    { name: 'Rift Slime', url: MODEL_CATALOG.enemies.slime, x: -13, z: -2, hp: 60, speed: 2.8, atk: 8, xp: 35, tint: 0xa855f7, scale: 1.35, isBoss: false },
    { name: 'Ash Stalker Rat', url: MODEL_CATALOG.enemies.rat, x: 13, z: -2, hp: 65, speed: 3.6, atk: 9, xp: 40, tint: 0xf97316, scale: 1.35, isBoss: false },
    { name: 'Ashlands Blight Hound', url: MODEL_CATALOG.enemies.rat, x: -29, z: 2, hp: 85, speed: 3.9, atk: 11, xp: 55, tint: 0xf59e0b, scale: 1.5, isBoss: false },
    { name: 'Forge Automaton Drone', url: MODEL_CATALOG.enemies.alien, x: 29, z: 2, hp: 95, speed: 3.2, atk: 12, xp: 65, tint: 0x38bdf8, scale: 1.35, isBoss: false },
    { name: 'Hollow Skeleton', url: MODEL_CATALOG.enemies.skeleton, x: -18, z: -15, hp: 90, speed: 3.2, atk: 11, xp: 55, tint: 0xe2e8f0, scale: 1.35, isBoss: false },
    { name: 'Tower Brute Orc', url: MODEL_CATALOG.enemies.orc, x: 18, z: -15, hp: 125, speed: 2.6, atk: 14, xp: 80, tint: 0x15803d, scale: 1.45, isBoss: false },
    { name: 'South Outskirts Lurker', url: MODEL_CATALOG.enemies.slime, x: -16, z: 29, hp: 75, speed: 2.9, atk: 10, xp: 45, tint: 0x22c55e, scale: 1.4, isBoss: false },
    { name: 'Outer Crater Raider', url: MODEL_CATALOG.enemies.orc, x: -48, z: -12, hp: 135, speed: 3.0, atk: 15, xp: 85, tint: 0xf59e0b, scale: 1.5, isBoss: false },
    { name: 'Hydro Dock Drone', url: MODEL_CATALOG.enemies.alien, x: 48, z: -12, hp: 115, speed: 3.4, atk: 13, xp: 75, tint: 0x0ea5e9, scale: 1.4, isBoss: false },
    { name: 'South Highway Skirmisher', url: MODEL_CATALOG.enemies.skeleton, x: 14, z: 42, hp: 95, speed: 3.3, atk: 12, xp: 60, tint: 0xe2e8f0, scale: 1.35, isBoss: false },
    { name: 'Rebind Anomaly', url: MODEL_CATALOG.enemies.alien, x: 0, z: -31, hp: 145, speed: 3.1, atk: 13, xp: 100, tint: 0x38bdf8, scale: 1.4, isBoss: false },
    { name: 'Corrupted Tower Warden', url: MODEL_CATALOG.enemies.orc, x: 0, z: -26, hp: 360, speed: 2.9, atk: 19, xp: 240, tint: 0x7e22ce, scale: 2.15, isBoss: true },
  ];

  for (let i = 0; i < enemyConfigs.length; i++) {
    const ec = enemyConfigs[i];
    const model = await modelManager.load(ec.url, {
      scale: ec.scale,
      tintHex: ec.tint,
      emissiveHex: ec.isBoss ? 0x7e22ce : undefined,
      emissiveIntensity: ec.isBoss ? 0.45 : undefined,
    });
    const wrapper = new THREE.Group();
    if (model) {
      const box = new THREE.Box3().setFromObject(model);
      model.position.y -= box.min.y;
      wrapper.add(model);
    } else {
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.45, 0.8, 6, 10),
        new THREE.MeshStandardMaterial({ color: ec.tint, roughness: 0.5 }),
      );
      body.position.y = 0.85;
      wrapper.add(body);
    }

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(ec.isBoss ? 2.6 : 1.5, ec.isBoss ? 2.6 : 1.5),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.03;
    wrapper.add(contactShadow);

    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, ec.isBoss ? 3.5 : 2.25, 0);
    const barW = ec.isBoss ? 2.0 : 1.2;
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(barW, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x18181b, side: THREE.DoubleSide }),
    );
    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(barW - 0.08, 0.09),
      new THREE.MeshBasicMaterial({ color: ec.isBoss ? 0xa855f7 : 0xef4444, side: THREE.DoubleSide }),
    );
    hpBarFill.position.z = 0.01;
    hpBarGroup.add(barBg, hpBarFill);
    wrapper.add(hpBarGroup);

    const gy = groundHeightAt(ec.x, ec.z);
    wrapper.position.set(ec.x, gy, ec.z);
    storyGroup.add(wrapper);

    enemies.push({
      id: `enemy-${i}`,
      name: ec.name,
      isBoss: ec.isBoss,
      mesh: wrapper,
      hpBarGroup,
      hpBarFill,
      position: new THREE.Vector3(ec.x, gy, ec.z),
      homePosition: new THREE.Vector3(ec.x, gy, ec.z),
      yaw: 0,
      hp: ec.hp,
      maxHp: ec.hp,
      speed: ec.speed,
      attackPower: ec.atk,
      baseMaxHp: ec.hp,
      baseSpeed: ec.speed,
      baseAttackPower: ec.atk,
      attackCooldown: 0,
      hitFlash: 0,
      xpReward: ec.xp,
      alive: true,
      respawnTimer: 0,
    });
  }

  // 9. Build 3D Fighting Arena
  const arenaFloor = new THREE.Mesh(
    new THREE.BoxGeometry(26, 1.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.55 }),
  );
  arenaFloor.position.set(0, -0.6, 0);
  arenaFloor.receiveShadow = true;
  fightingGroup.add(arenaFloor);

  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 1.0,
  });
  const frontLine = new THREE.Mesh(new THREE.BoxGeometry(24, 0.06, 0.16), edgeMat);
  frontLine.position.set(0, 0.03, 3.6);
  const backLine = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.06, 0.16),
    new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 1.0 }),
  );
  backLine.position.set(0, 0.03, -3.6);
  fightingGroup.add(frontLine, backLine);

  const arenaHorizon = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95 }),
  );
  arenaHorizon.rotation.x = -Math.PI / 2;
  arenaHorizon.position.y = -1.2;
  fightingGroup.add(arenaHorizon);

  await Promise.all([
    placeGlb(MODEL_CATALOG.env.column, -11, -5, 2.6, 0, 0, fightingGroup),
    placeGlb(MODEL_CATALOG.env.column, 11, -5, 2.6, 0, 0, fightingGroup),
    placeGlb(MODEL_CATALOG.env.corridor, 0, -6.5, 2.4, 0, 0, fightingGroup),
    placeGlb(MODEL_CATALOG.env.cables, -5, -4.5, 2.0, 0, 0, fightingGroup),
    placeGlb(MODEL_CATALOG.env.cables, 5, -4.5, 2.0, 0, 0, fightingGroup),
    placeGlb(MODEL_CATALOG.env.treeHigh, -15, -9, 2.8, 0.4, -1.2, fightingGroup),
    placeGlb(MODEL_CATALOG.env.treeHigh, 15, -9, 2.8, -0.5, -1.2, fightingGroup),
  ]);

  fightingGroup.visible = false;

  return {
    storyGroup,
    fightingGroup,
    skyDome,
    skyUniforms,
    rainPoints,
    colliders,
    coins,
    medPods,
    pylons,
    enemies,
    wildlife,
    npcs,
    vehicles,
    crates,
    towerRings,
    towerCore,
    towerBeam,
    cipherNpcs,
    scoutPosition,
    arenaFloor,
    arenaFrontLine: frontLine,
    arenaBackLine: backLine,
    groundHeightAt,
    terrainSurfaces,
    terrainSurfaceAt,
    interiors,
    updateTerrain: (elapsed: number) => terrainSurfaces.update(elapsed),
  };
}

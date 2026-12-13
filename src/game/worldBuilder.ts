import * as THREE from 'three';
import { ElementDomain } from '../types/game';
import { DOMAINS, MODEL_CATALOG } from './canon';
import { modelManager } from './assetLoader';
import { PlatformBox } from './controller';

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
  hp: number;
  maxHp: number;
  speed: number;
  attackPower: number;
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
  towerRings: THREE.Mesh[];
  towerCore: THREE.Mesh;
  towerBeam: THREE.Mesh;
  cipherNpcs: THREE.Group[];
  scoutPosition: THREE.Vector3;
  arenaFloor: THREE.Mesh;
  arenaFrontLine: THREE.Mesh;
  arenaBackLine: THREE.Mesh;
  groundHeightAt: (x: number, z: number) => number;
}

export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  if (dist <= 34) return 0;
  const blend = THREE.MathUtils.smoothstep(dist, 34, 72);
  const hills =
    Math.sin(x * 0.08) * Math.cos(z * 0.08) * 3.8 +
    Math.sin(x * 0.035 + 1.2) * 2.2 +
    Math.cos(z * 0.045) * 1.9;
  return Math.max(0, (hills + 1.6) * blend);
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
  tex.repeat.set(30, 30);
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
  const towerRings: THREE.Mesh[] = [];
  const cipherNpcs: THREE.Group[] = [];

  const { skyDome, skyUniforms } = createProceduralSkyDome();
  const rainPoints = createRainSystem();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const groundTex = createGroundTexture(maxAniso);
  const shadowTex = createContactShadowTexture();

  // 1. Extended Terrain Mesh
  const terrainGeo = new THREE.PlaneGeometry(300, 300, 96, 96);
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

  // Biome Hazard Pads (West Blighted Ashlands & East Storm Forge Ridge)
  for (const [bx, bz, col] of [
    [-16, -2, 0xf59e0b],
    [-19, 12, 0xd97706],
    [16, -2, 0x0ea5e9],
    [19, 12, 0xf97316],
  ] as [number, number, number][]) {
    const pad = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 2.2, 24),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(bx, groundHeightAt(bx, bz) + 0.05, bz);
    storyGroup.add(pad);
  }

  // 2. Rebind Tower Complex (at Z = -20)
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

  // 3. Four Elemental Domain Pylons (Wind, Water, Earth, Fire)
  const pylonCoords: { domain: ElementDomain; x: number; z: number }[] = [
    { domain: 'wind', x: 22, z: 6 },
    { domain: 'water', x: -22, z: 6 },
    { domain: 'earth', x: -19, z: 22 },
    { domain: 'fire', x: 19, z: 22 },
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

  // 4. Wall-Run Parkour Corridor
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

  const wallConfigs = [
    { x: -5.4, z: -2, len: 14 },
    { x: 5.4, z: -2, len: 14 },
    { x: -16, z: -8, len: 12 },
    { x: 16, z: -8, len: 12 },
  ];

  for (const wc of wallConfigs) {
    const wallGroup = new THREE.Group();
    wallGroup.position.set(wc.x, 0, wc.z);

    const wallBody = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.6, wc.len), wallMat);
    wallBody.position.y = 2.3;
    wallBody.castShadow = true;
    wallBody.receiveShadow = true;
    wallGroup.add(wallBody);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, wc.len - 0.8), wallStripMat);
    strip.position.y = 2.6;
    wallGroup.add(strip);

    storyGroup.add(wallGroup);
    colliders.push({
      minX: wc.x - 0.55,
      maxX: wc.x + 0.55,
      minY: 0,
      maxY: 4.6,
      minZ: wc.z - wc.len / 2,
      maxZ: wc.z + wc.len / 2,
      isWallRun: true,
    });
  }

  const stepPlatforms = [
    { x: 0, y: 1.1, z: 3.5, w: 3.6, d: 3.2 },
    { x: 0, y: 2.1, z: -2.0, w: 3.6, d: 3.2 },
    { x: 0, y: 3.0, z: -8.0, w: 4.0, d: 3.6 },
    { x: -12, y: 1.4, z: 8, w: 3.4, d: 3.4 },
    { x: 12, y: 1.4, z: 8, w: 3.4, d: 3.4 },
    // High-altitude climb, hang, drop & glider launch towers
    { x: -9.5, y: 5.8, z: -2.5, w: 3.8, d: 3.8 },
    { x: 9.5, y: 5.8, z: -2.5, w: 3.8, d: 3.8 },
    { x: -11.5, y: 8.6, z: -14.5, w: 4.2, d: 4.2 },
    { x: 11.5, y: 8.6, z: -14.5, w: 4.2, d: 4.2 },
  ];
  const platMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.28 });
  for (const sp of stepPlatforms) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(sp.w, sp.y, sp.d), platMat);
    plat.position.set(sp.x, sp.y / 2, sp.z);
    plat.castShadow = true;
    plat.receiveShadow = true;
    storyGroup.add(plat);
    if (sp.y >= 5.0) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(sp.w + 0.14, 0.18, sp.d + 0.14),
        wallStripMat,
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
      isWallRun: sp.y >= 4.5,
    });
  }

  // 5. Load Real Curated GLB Props & Environment Models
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
    placeGlb(MODEL_CATALOG.env.tent, -12, 18, 2.2, 0.6),
    placeGlb(MODEL_CATALOG.env.tent, 13, 19, 2.2, -0.7),
    placeGlb(MODEL_CATALOG.env.doorway, 0, 26, 2.0, 0),
    placeGlb(MODEL_CATALOG.env.corridor, -4, -15, 2.0, 0),
    placeGlb(MODEL_CATALOG.env.corridor, 4, -15, 2.0, 0),
    placeGlb(MODEL_CATALOG.env.cables, -2.5, -13, 1.8, 0.4),
    placeGlb(MODEL_CATALOG.env.cables, 2.5, -13, 1.8, -0.4),
    placeGlb(MODEL_CATALOG.env.button, 0, -12.6, 2.0, 0, 0.04),
    placeGlb(MODEL_CATALOG.env.column, -8, -17, 2.2, 0),
    placeGlb(MODEL_CATALOG.env.column, 8, -17, 2.2, 0),
    placeGlb(MODEL_CATALOG.env.crate, -9, 13, 1.6, 0.3),
    placeGlb(MODEL_CATALOG.env.crate, 9.5, 13, 1.6, -0.2),
    placeGlb(MODEL_CATALOG.env.bridge, -20, 4, 2.2, Math.PI / 2),
    placeGlb(MODEL_CATALOG.env.bridge, 20, 4, 2.2, Math.PI / 2),
  ]);

  const naturePromises: Promise<THREE.Group | null>[] = [];
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2;
    const radius = 36 + (i % 5) * 8;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const treeUrl = i % 2 === 0 ? MODEL_CATALOG.env.treeHigh : MODEL_CATALOG.env.tree;
    naturePromises.push(placeGlb(treeUrl, tx, tz, 2.4 + (i % 3) * 0.5, angle));
  }
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2 + 0.15;
    const radius = 32 + (i % 4) * 6;
    const rx = Math.cos(angle) * radius;
    const rz = Math.sin(angle) * radius;
    const rockUrl = i % 2 === 0 ? MODEL_CATALOG.env.rocksHigh : MODEL_CATALOG.env.rocksLow;
    naturePromises.push(placeGlb(rockUrl, rx, rz, 2.0 + (i % 3) * 0.4, angle * 1.3));
  }
  await Promise.all(naturePromises);

  // 6. Cipher Hologram Terminal NPC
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
  const scoutModel = await placeGlb(MODEL_CATALOG.bodies[3].path, scoutPosition.x, scoutPosition.z, 1.25, -0.8, 0, storyGroup, 0x334155);
  if (scoutModel) {
    const scoutShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 1.3),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    scoutShadow.rotation.x = -Math.PI / 2;
    scoutShadow.position.set(scoutPosition.x, 0.02, scoutPosition.z);
    storyGroup.add(scoutShadow);
  }

  // Rebind Med-Pods
  for (const [idx, mx, mz] of [[0, -10.5, 16.0], [1, 10.5, -10.5]] as [number, number, number][]) {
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

  // 7. Collectible Rebind Energy Coins
  const coinSpots = [
    new THREE.Vector3(0, 1.8, 3.5),
    new THREE.Vector3(0, 2.8, -2.0),
    new THREE.Vector3(0, 3.7, -8.0),
    new THREE.Vector3(-4.5, 2.8, -2.0),
    new THREE.Vector3(4.5, 2.8, -2.0),
    new THREE.Vector3(-12, 2.2, 8),
    new THREE.Vector3(12, 2.2, 8),
    new THREE.Vector3(-18, 0.9, -4),
    new THREE.Vector3(18, 0.9, -4),
    new THREE.Vector3(0, 2.0, -14),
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

  // 8. Corrupted Enemies + Tower Warden Boss
  const enemyConfigs = [
    { name: 'Rift Slime', url: MODEL_CATALOG.enemies.slime, x: -13, z: -2, hp: 60, speed: 2.8, atk: 8, xp: 35, tint: 0xa855f7, scale: 1.35, isBoss: false },
    { name: 'Ash Stalker Rat', url: MODEL_CATALOG.enemies.rat, x: 13, z: -2, hp: 65, speed: 3.6, atk: 9, xp: 40, tint: 0xf97316, scale: 1.35, isBoss: false },
    { name: 'Hollow Skeleton', url: MODEL_CATALOG.enemies.skeleton, x: -15, z: -14, hp: 85, speed: 3.2, atk: 11, xp: 55, tint: 0xe2e8f0, scale: 1.35, isBoss: false },
    { name: 'Tower Brute Orc', url: MODEL_CATALOG.enemies.orc, x: 14, z: -15, hp: 120, speed: 2.6, atk: 14, xp: 80, tint: 0x15803d, scale: 1.45, isBoss: false },
    { name: 'Rebind Anomaly', url: MODEL_CATALOG.enemies.alien, x: 0, z: -31, hp: 140, speed: 3.1, atk: 13, xp: 100, tint: 0x38bdf8, scale: 1.4, isBoss: false },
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
      hp: ec.hp,
      maxHp: ec.hp,
      speed: ec.speed,
      attackPower: ec.atk,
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
    towerRings,
    towerCore,
    towerBeam,
    cipherNpcs,
    scoutPosition,
    arenaFloor,
    arenaFrontLine: frontLine,
    arenaBackLine: backLine,
    groundHeightAt,
  };
}

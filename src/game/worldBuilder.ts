import * as THREE from 'three';
import { createGroundDetailTextures, sharedAsphaltTexture } from './proceduralTextures';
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
  terrainHeightAt, terrainSurfaceAt, terrainVertexColorAt,
} from './terrainWaterLava';
import { BuiltInterior, buildInteriors } from './interiors';
import { BlueprintWorldHandle, buildBlueprintWorld, type BlueprintUpdateEnv } from './blueprintWorld';
import { buildCharacterFromConfig } from './characterBuilder';
import { buildOperativeCharacter } from './operativeCharacter';
import {
  defaultOperativeConfig, type OperativeBodyVariant, type OperativeDomain,
} from './kaykitOperatives';
import { PARTICLE_KINDS, seedParticleField, type ParticleKind } from './worldAtmosphere';
import { createWildlifeAgent, type WildlifeRegionId } from './wildlife';
import { createEnemyCombat, type EnemyCombatState } from './combatDepth';
import { studioArtUri } from './studioArtInterchange';
import { resolvePbrPreset } from './graphicsReferencePatterns';
import { applyRealisticTextureSet } from './kaykitEnvironment';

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
  /** Telegraph/stagger/slow/burn state (combatDepth.ts). */
  combat: EnemyCombatState;
  /** Ground ring shown only while telegraphing (shape, not colour alone). */
  telegraphRing: THREE.Mesh;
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
    moonDir: { value: THREE.Vector3 };
    starIntensity: { value: number };
    cloudiness: { value: number };
    time: { value: number };
  };
  /** Shared-atmosphere particle fields (rain/snow/leaves/embers/mist). */
  particleFields: Record<ParticleKind, { points: THREE.Points; positions: Float32Array }>;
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
  updateTerrain: (elapsed: number, reducedMotion?: boolean) => void;
  /**
   * Blueprint A disc scene (roads, settlements, towers, environment,
   * dungeons, camps, safe zones, shops) + host query data.
   */
  blueprint: BlueprintWorldHandle;
  /** Animate blueprint crystals/beams/water; engine ambient loop. */
  updateBlueprint: (elapsed: number, env?: BlueprintUpdateEnv) => void;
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

function createProceduralSkyDome() {
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x1d4ed8) },
    midColor: { value: new THREE.Color(0x60a5fa) },
    horizonColor: { value: new THREE.Color(0xcbd5e1) },
    groundColor: { value: new THREE.Color(0x334155) },
    sunDir: { value: new THREE.Vector3(0.45, 0.52, 0.42).normalize() },
    moonDir: { value: new THREE.Vector3(-0.4, 0.6, -0.4).normalize() },
    starIntensity: { value: 0 },
    cloudiness: { value: 0.12 },
    time: { value: 0 },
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
      uniform vec3 moonDir;
      uniform float starIntensity;
      uniform float cloudiness;
      uniform float time;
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
        float moonAmt = max(dot(dir, moonDir), 0.0);
        col += vec3(0.75, 0.82, 1.0) * pow(moonAmt, 220.0) * 0.9 * starIntensity;
        col += vec3(0.5, 0.6, 0.9) * pow(moonAmt, 10.0) * 0.08 * starIntensity;
        vec3 cell = floor(dir * 140.0);
        float starHash = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float star = step(0.997, starHash) * smoothstep(0.02, 0.3, h);
        col += vec3(0.9, 0.95, 1.0) * star * starIntensity;
        // Procedural cloud deck: two-octave value noise projected on
        // the sky plane, lit warm toward the sun, greyed by weather.
        if (h > 0.015 && cloudiness > 0.02) {
          vec2 cuv = dir.xz / (h + 0.22) * 1.35 + vec2(time * 0.004, time * 0.0016);
          float n = 0.0;
          float amp = 0.58;
          vec2 p = cuv;
          for (int i = 0; i < 4; i++) {
            vec2 ip = floor(p);
            vec2 fp = fract(p);
            vec2 u = fp * fp * (3.0 - 2.0 * fp);
            float a = fract(sin(dot(ip, vec2(127.1, 311.7))) * 43758.5453);
            float b = fract(sin(dot(ip + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
            float c = fract(sin(dot(ip + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
            float d = fract(sin(dot(ip + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
            n += amp * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
            p = p * 2.13 + vec2(19.7, 7.3);
            amp *= 0.52;
          }
          float cover = smoothstep(1.02 - cloudiness * 0.85, 1.28 - cloudiness * 0.55, n);
          float horizonFade = smoothstep(0.015, 0.16, h);
          vec3 cloudCol = mix(horizonColor * 0.92, vec3(1.02, 1.0, 0.98), 0.55);
          cloudCol += vec3(1.0, 0.72, 0.42) * pow(sunAmt, 3.0) * 0.35;
          cloudCol *= 1.0 - cloudiness * 0.34;
          col = mix(col, cloudCol, cover * horizonFade * clamp(cloudiness * 1.6, 0.0, 0.92));
        }
        // Horizon haze band so distant terrain melts into the sky.
        col = mix(col, horizonColor, smoothstep(0.16, 0.0, abs(h)) * 0.42);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { skyDome: new THREE.Mesh(skyGeo, skyMat), skyUniforms };
}

// Five shared-atmosphere fields, seeded deterministically by the core
// (worldAtmosphere.ts) — the engine steps/recolours them from the plan,
// so disasters turn rain acid-green, embers lava-orange, etc.
function createParticleFields(): WorldHandles['particleFields'] {
  const caps: Record<ParticleKind, number> = { rain: 900, snow: 700, leaves: 280, embers: 340, mist: 150, motes: 220 };
  const seeds: Record<ParticleKind, number> = { rain: 11, snow: 23, leaves: 37, embers: 41, mist: 53, motes: 67 };
  const fields = {} as WorldHandles['particleFields'];
  for (const kind of PARTICLE_KINDS) {
    const positions = seedParticleField(caps[kind], { seed: seeds[kind] });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.15, transparent: true, opacity: 0, depthWrite: false,
    }));
    points.visible = false;
    points.frustumCulled = false;
    points.name = `atmosphere-${kind}`;
    fields[kind] = { points, positions };
  }
  return fields;
}

export async function buildWorlds(
  renderer: THREE.WebGLRenderer,
  onProgress?: (progress: number, stage: string) => void,
): Promise<WorldHandles> {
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
  const particleFields = createParticleFields();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const groundTextures = createGroundDetailTextures(maxAniso);
  const groundTex = groundTextures.map;
  const shadowTex = createContactShadowTexture();
  onProgress?.(20, 'Carving Sector 01 terrain & basins...');

  // 1. Large Open-World Terrain Mesh (420x420 Basin). 210 segments
  // (2-unit cells) keeps the drawn surface within ~0.12 of the
  // analytic height the controller walks on inside the reachable
  // disc; at 112 the mesh and the feet disagreed by up to 0.31.
  const terrainGeo = new THREE.PlaneGeometry(420, 420, 210, 210);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  // Heights first, then biome vertex colours: slope grade comes from
  // neighbouring grid heights (free) instead of extra height calls.
  const gridSize = 211;
  const gridHeights = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    gridHeights[i] = groundHeightAt(vx, vz);
    posAttr.setY(i, gridHeights[i]);
  }
  const terrainColors = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const row = Math.floor(i / gridSize), col = i % gridSize;
    const axis = (a: number | null, b: number | null) =>
      a !== null && b !== null ? (a - b) / 4
        : a !== null ? (a - gridHeights[i]) / 2
          : b !== null ? (gridHeights[i] - b) / 2 : 0;
    const grade = Math.hypot(
      axis(col + 1 < gridSize ? gridHeights[i + 1] : null,
        col > 0 ? gridHeights[i - 1] : null),
      axis(row + 1 < gridSize ? gridHeights[i + gridSize] : null,
        row > 0 ? gridHeights[i - gridSize] : null));
    const [cr, cg, cb] = terrainVertexColorAt(vx, vz, gridHeights[i], grade);
    terrainColors[i * 3] = cr;
    terrainColors[i * 3 + 1] = cg;
    terrainColors[i * 3 + 2] = cb;
  }
  terrainGeo.setAttribute('color',
    new THREE.BufferAttribute(terrainColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    ...resolvePbrPreset('terrain-grass').materialParams,
    map: groundTex,
    bumpMap: groundTextures.bumpMap,
    bumpScale: 0.55,
    vertexColors: true,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  // Photorealistic scanned detail over the biome-tinted terrain
  // (normal/roughness only; vertex colour keeps region identity).
  void applyRealisticTextureSet(terrainMat, 'grass_ground', 'medium', { repeat: 90, detailOnly: true });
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

  // Blueprint A disc at diorama scale around the incumbent sector:
  // spoke roads, dressed settlements/towers, region dressing (all 5),
  // environment features, enterable dungeons, enemy camps, safe
  // zones and NPC shops. Colliders merge into the world list.
  const spriteLoader = new THREE.TextureLoader();
  const spriteCache = new Map<string, THREE.Texture>();
  const blueprint = buildBlueprintWorld({
    groundHeightAt,
    loadSprite: (spriteUri) => {
      // Studio art-interchange consumer: approved, hash-pinned slots
      // resolve via the Studio plan; everything else keeps its
      // existing in-repo path (fallback). Local paths only.
      const resolvedUri = studioArtUri(spriteUri);
      const cached = spriteCache.get(resolvedUri);
      if (cached) return cached;
      const texture = spriteLoader.load(`${import.meta.env.BASE_URL}${resolvedUri}`);
      texture.colorSpace = THREE.SRGBColorSpace;
      spriteCache.set(resolvedUri, texture);
      return texture;
    },
  });
  storyGroup.add(blueprint.group);
  colliders.push(...blueprint.colliders);
  onProgress?.(38, 'Raising towers, plazas & sanctuaries...');
  await new Promise<void>((resolve) => setTimeout(resolve, 0));

  // Sector 01 Extended Transit Highways (North Citadel Spine, South Vehicle Highway, East-West Basin Link)
  const asphalt = sharedAsphaltTexture();
  const roadMat = new THREE.MeshStandardMaterial({
    ...resolvePbrPreset('road-asphalt').materialParams,
    map: asphalt ?? undefined,
  });
  const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.06, 112), roadMat);
  nsRoad.position.set(0, 0.02, 2);
  nsRoad.receiveShadow = true;
  const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(114, 0.06, 5.6), roadMat);
  ewRoad.position.set(0, 0.02, 5.5);
  ewRoad.receiveShadow = true;
  storyGroup.add(nsRoad, ewRoad);

  // Central Plaza Stone Ring & Sanctuary Safe Zone Border
  const plazaMat = new THREE.MeshStandardMaterial(resolvePbrPreset('centre-stone').materialParams);
  void applyRealisticTextureSet(plazaMat, 'cobblestone_floor_01', 'medium', { repeat: 10 });
  const plazaRing = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 12.2, 0.14, 32),
    plazaMat,
  );
  plazaRing.position.set(0, -0.03, 14);
  plazaRing.receiveShadow = true;
  storyGroup.add(plazaRing);

  const sanctuaryBorder = new THREE.Mesh(
    new THREE.TorusGeometry(12.1, 0.09, 6, 48),
    new THREE.MeshStandardMaterial(resolvePbrPreset('safe-ring').materialParams),
  );
  sanctuaryBorder.rotation.x = Math.PI / 2;
  sanctuaryBorder.position.set(0, 0.14, 14);
  storyGroup.add(sanctuaryBorder);

  // Sanctuary Sparring & Training Pad (East side of Sanctuary)
  const trainingPadMat = new THREE.MeshStandardMaterial(resolvePbrPreset('training-pad-wood').materialParams);
  void applyRealisticTextureSet(trainingPadMat, 'medieval_wood', 'medium', { repeat: 3 });
  const trainingPad = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 3.0, 0.12, 24),
    trainingPadMat,
  );
  trainingPad.position.set(7.4, 0.0, 17.5);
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

  const spireMat = new THREE.MeshStandardMaterial(resolvePbrPreset('spire-metal').materialParams);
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
    colliders.push({
      minX: pc.x - 1.0, maxX: pc.x + 1.0, minY: gy, maxY: gy + 0.7,
      minZ: pc.z - 1.0, maxZ: pc.z + 1.0, climbable: false,
    });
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
    // Outer Open-World Glider Launch Outposts near the 5 Regional Rings (r ~ 88-105m)
    { x: -12, y: 5.8, z: -96, w: 4.4, d: 4.4, isLaunch: true },
    { x: 92, y: 5.8, z: -32, w: 4.4, d: 4.4, isLaunch: true },
    { x: 56, y: 5.8, z: 78, w: 4.4, d: 4.4, isLaunch: true },
    { x: -56, y: 5.8, z: 78, w: 4.4, d: 4.4, isLaunch: true },
    { x: -92, y: 5.8, z: -32, w: 4.4, d: 4.4, isLaunch: true },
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
  onProgress?.(52, 'Streaming settlements & 3D environments...');
  const placeGlb = async (
    url: string,
    x: number,
    z: number,
    scale = 1,
    rotY = 0,
    yOffset = 0,
    parent: THREE.Group = storyGroup,
    tintHex?: number,
    colliderScale = 0,
  ): Promise<THREE.Group | null> => {
    const model = await modelManager.load(url, { scale, tintHex });
    if (!model) return null;
    const box = new THREE.Box3().setFromObject(model);
    const groundY = parent === storyGroup ? groundHeightAt(x, z) : 0;
    model.position.set(x, groundY - box.min.y + yOffset, z);
    model.rotation.y = rotY;
    parent.add(model);
    if (colliderScale > 0 && parent === storyGroup) {
      // Solid props (tents, crates, columns, trees, rocks) block
      // movement; bridges/doorways/corridors stay walk-through.
      const size = box.getSize(new THREE.Vector3());
      const half = THREE.MathUtils.clamp(
        (Math.max(size.x, size.z) / 2) * colliderScale, 0.35, 2.4,
      );
      colliders.push({
        minX: x - half, maxX: x + half,
        minY: groundY, maxY: groundY + Math.min(size.y, 3.2),
        minZ: z - half, maxZ: z + half,
        climbable: false,
      });
    }
    return model;
  };

  await Promise.all([
    // South Sanctuary Camp & Gateways
    placeGlb(MODEL_CATALOG.env.tent, -10.5, 20, 2.2, 0.6, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.tent, 10.5, 21, 2.2, -0.7, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.tent, -7.5, 25, 1.9, 0.2, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.doorway, 0, 27.5, 2.2, 0),
    placeGlb(MODEL_CATALOG.env.crate, -9, 13, 1.6, 0.3, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.crate, 9.5, 13, 1.6, -0.2, 0, storyGroup, undefined, 0.8),
    // North Citadel & Tower Approach
    placeGlb(MODEL_CATALOG.env.corridor, -4, -15, 2.0, 0),
    placeGlb(MODEL_CATALOG.env.corridor, 4, -15, 2.0, 0),
    placeGlb(MODEL_CATALOG.env.corridor, 0, -29, 2.2, 0),
    placeGlb(MODEL_CATALOG.env.cables, -2.5, -13, 1.8, 0.4),
    placeGlb(MODEL_CATALOG.env.cables, 2.5, -13, 1.8, -0.4),
    placeGlb(MODEL_CATALOG.env.button, 0, -12.6, 2.0, 0, 0.04),
    placeGlb(MODEL_CATALOG.env.column, -8, -17, 2.2, 0, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.column, 8, -17, 2.2, 0, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.column, -12, -29, 2.4, 0, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.column, 12, -29, 2.4, 0, 0, storyGroup, undefined, 0.8),
    // West Ashlands & East Forge Bridges + Ruin Outposts
    placeGlb(MODEL_CATALOG.env.bridge, -20.5, 5.5, 2.4, Math.PI / 2),
    placeGlb(MODEL_CATALOG.env.bridge, 20.5, 5.5, 2.4, Math.PI / 2),
    placeGlb(MODEL_CATALOG.env.tent, -33, 21, 2.2, 0.9, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.crate, -33, -2, 1.8, 0.5, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.cables, 29, 1, 2.1, 0.8),
    placeGlb(MODEL_CATALOG.env.junction, 34, 10, 2.0, 0, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.doorway, -20.5, -16, 2.0, 0.3),
    placeGlb(MODEL_CATALOG.env.doorway, 20.5, -16, 2.0, -0.3),
    // Outer Open-World Districts & Regional Frontier Outposts
    placeGlb(MODEL_CATALOG.env.doorway, 0, 46, 2.4, 0),
    placeGlb(MODEL_CATALOG.env.tent, -48, 12, 2.4, 0.7, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.tent, -51, 20, 2.1, -0.5, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.bridge, 42, 5.5, 2.6, Math.PI / 2),
    placeGlb(MODEL_CATALOG.env.bridge, -42, 5.5, 2.6, Math.PI / 2),
    placeGlb(MODEL_CATALOG.env.corridor, 49, 14, 2.2, 0.4),
    placeGlb(MODEL_CATALOG.env.junction, 52, -4, 2.2, 0, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.column, -24, -46, 2.5, 0, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.column, 24, -46, 2.5, 0, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.corridor, 0, -49, 2.4, 0),
    // Outer Ring Frontier Buildings (Wind N, Water ENE, Earth ESE, Fire SSW, Dark WNW)
    placeGlb(MODEL_CATALOG.env.tent, -14, -84, 2.3, 0.4, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.crate, 14, -84, 1.8, -0.3, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.tent, 82, -16, 2.3, -0.8, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.corridor, 78, -36, 2.1, 1.1),
    placeGlb(MODEL_CATALOG.env.tent, 54, 68, 2.3, 0.9, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.column, 38, 72, 2.5, 0, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.tent, -54, 68, 2.3, -0.9, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.junction, -38, 72, 2.1, 0.4, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.tent, -82, -16, 2.3, 0.8, 0, storyGroup, undefined, 0.8),
    placeGlb(MODEL_CATALOG.env.column, -80, -38, 2.5, 0, 0, storyGroup, undefined, 0.8),
  ]);

  // Outer Perimeter Forest & Crater Ridges (Expanded 56..126m Open-World Ring).
  // Placement is nudged around the circle until clear of the five
  // spoke roads and the settlement/tower anchors, so the ring
  // never plants a tree in the carriageway or a plaza.
  const spokeBearings = [0, 72, 144, 216, 288];
  const clearOfPaths = (x: number, z: number): boolean => {
    for (const bearing of spokeBearings) {
      const rad = (bearing * Math.PI) / 180;
      const along = x * Math.sin(rad) - z * Math.cos(rad);
      const across = Math.abs(x * Math.cos(rad) + z * Math.sin(rad));
      if (along > 35 && across < 6) return false;
      const settlement = { x: Math.sin(rad) * 75, z: -Math.cos(rad) * 75 };
      if (Math.hypot(x - settlement.x, z - settlement.z) < 20) return false;
      const tower = { x: Math.sin(rad) * 121, z: -Math.cos(rad) * 121 };
      if (Math.hypot(x - tower.x, z - tower.z) < 12) return false;
    }
    return true;
  };
  const natureSpot = (angle: number, radius: number): { x: number; z: number; angle: number } => {
    let a = angle;
    for (let attempt = 0; attempt < 24; attempt++) {
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      if (clearOfPaths(x, z)) return { x, z, angle: a };
      a += 0.07;
    }
    return { x: Math.cos(a) * radius, z: Math.sin(a) * radius, angle: a };
  };
  const naturePromises: Promise<THREE.Group | null>[] = [];
  for (let i = 0; i < 84; i++) {
    const radius = 58 + (i % 7) * 10;
    const spot = natureSpot((i / 84) * Math.PI * 2, radius);
    const treeUrl = i % 2 === 0 ? MODEL_CATALOG.env.treeHigh : MODEL_CATALOG.env.tree;
    naturePromises.push(placeGlb(
      treeUrl, spot.x, spot.z, 2.6 + (i % 3) * 0.5, spot.angle, 0, storyGroup, undefined, 0.32,
    ));
  }
  for (let i = 0; i < 46; i++) {
    const radius = 56 + (i % 6) * 11;
    const spot = natureSpot((i / 46) * Math.PI * 2 + 0.15, radius);
    const rockUrl = i % 2 === 0 ? MODEL_CATALOG.env.rocksHigh : MODEL_CATALOG.env.rocksLow;
    naturePromises.push(placeGlb(
      rockUrl, spot.x, spot.z, 2.2 + (i % 3) * 0.4, spot.angle * 1.3, 0, storyGroup, undefined, 0.55,
    ));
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
  colliders.push({
    minX: -4.8 - 0.7, maxX: -4.8 + 0.7, minY: 0, maxY: 0.9,
    minZ: 12.5 - 0.7, maxZ: 12.5 + 0.7, climbable: false,
  });
  cipherNpcs.push(cipherTerminal);

  const scoutPosition = new THREE.Vector3(5.5, 0, 14.5);

  // Friendly Story-Reactive NPCs (Sanctuary Core + Sensei at Training Yard + 5 Regional Settlement Guards/Scouts)
  const npcConfigs: {
    id: string;
    name: string;
    role: NpcRole;
    domain: ElementDomain;
    x: number;
    z: number;
    outfit: string;
    skin: string;
    weapon: string;
    speed: number;
    /** KayKit CC0 operative body for uniformed roles; named story
     *  characters keep the procedural identity rig. Offline the
     *  builder falls back to procedural automatically. */
    body?: string;
  }[] = [
    { id: 'npc-scout', name: 'Settlement Scout', role: 'scout', domain: 'wind', x: 5.5, z: 14.5, outfit: '#334155', skin: '#8d5524', weapon: 'procedural:bo-staff', speed: 1.9, body: 'realistic:npc-operative-wind' },
    { id: 'npc-medic', name: 'Dr. Sera (Bio-Medic)', role: 'medic', domain: 'water', x: -7.5, z: 17.5, outfit: '#10b981', skin: '#c68642', weapon: 'none', speed: 1.6 },
    { id: 'npc-armorer', name: 'Armorer Kael', role: 'quartermaster', domain: 'earth', x: 7.5, z: 10.5, outfit: '#f59e0b', skin: '#5c3818', weapon: MODEL_CATALOG.weapons[2].path, speed: 1.5 },
    { id: 'npc-sentry-w', name: 'Sanctuary West Sentry', role: 'sentry', domain: 'wind', x: -10.5, z: 8.5, outfit: '#15803d', skin: '#8d5524', weapon: MODEL_CATALOG.weapons[4].path, speed: 2.2, body: 'realistic:npc-operative-wind' },
    { id: 'npc-sentry-e', name: 'Sanctuary East Sentry', role: 'sentry', domain: 'wind', x: 10.5, z: 8.5, outfit: '#15803d', skin: '#8d5524', weapon: MODEL_CATALOG.weapons[4].path, speed: 2.2, body: 'realistic:npc-operative-wind' },
    { id: 'npc-sensei', name: 'Sensei', role: 'scout', domain: 'fire', x: 7.4, z: 17.5, outfit: '#7c2d12', skin: '#d2a679', weapon: 'procedural:katana', speed: 1.4 },
    // Regional Settlement NPCs across the 5 Spoke Settlements (r ~ 75m)
    { id: 'npc-wind-watch', name: 'Windstep Watchman', role: 'sentry', domain: 'wind', x: 5.5, z: -72, outfit: '#166534', skin: '#8d5524', weapon: MODEL_CATALOG.weapons[3].path, speed: 2.0, body: 'realistic:npc-operative-wind' },
    { id: 'npc-water-envoy', name: 'Rilldock Envoy', role: 'medic', domain: 'water', x: 67, z: -26, outfit: '#0284c7', skin: '#c68642', weapon: 'none', speed: 1.6, body: 'realistic:npc-operative-water' },
    { id: 'npc-earth-warden', name: 'Quarry Ledger Warden', role: 'quartermaster', domain: 'earth', x: 40, z: 57, outfit: '#a16207', skin: '#5c3818', weapon: 'procedural:blunt-maul', speed: 1.5, body: 'realistic:npc-operative-earth' },
    { id: 'npc-fire-outrider', name: 'Ashwatch Outrider', role: 'scout', domain: 'fire', x: -40, z: 57, outfit: '#b91c1c', skin: '#8d5524', weapon: MODEL_CATALOG.weapons[1].path, speed: 2.1, body: 'realistic:npc-operative-fire' },
    { id: 'npc-dark-ranger', name: 'Shadecairn Ranger', role: 'sentry', domain: 'wind', x: -67, z: -26, outfit: '#312e81', skin: '#c68642', weapon: MODEL_CATALOG.weapons[4].path, speed: 2.0, body: 'realistic:npc-civilian-m2' },
  ];

  // Build rigs in parallel: KayKit bodies share the loader's in-flight
  // cache per file, so distinct operatives download concurrently
  // instead of serialising world load behind each CDN fetch.
  const npcRigs = await Promise.all(npcConfigs.map((nc) => {
    if (nc.body?.startsWith('kaykit:')) {
      // Uniformed roles build through the reusable operative API:
      // variant body, NPC domain/clothing/skin, canon left Sleeve.
      const cfg = defaultOperativeConfig(
        nc.body.replace('kaykit:', '') as OperativeBodyVariant);
      cfg.name = nc.name;
      cfg.domain = nc.domain as OperativeDomain;
      cfg.colours.clothing = nc.outfit;
      cfg.colours.skin = nc.skin;
      return buildOperativeCharacter(cfg, nc.id, { weaponModel: nc.weapon });
    }
    const realisticNpc: Record<string, string> = {
      'npc-sensei': 'realistic:sensei',
      'npc-medic': 'realistic:npc-civilian-f4',
      'npc-armorer': 'realistic:npc-civilian-m4',
    };
    return buildCharacterFromConfig({
      id: nc.id,
      name: nc.name,
      isAjaye: false,
      bodyModel: realisticNpc[nc.id] ?? 'realistic:npc-civilian-f1',
      hairModel: 'none',
      weaponModel: nc.weapon,
      sleeveDomain: nc.domain,
      outfitColor: nc.outfit,
      skinTone: nc.skin,
    });
  }));
  for (const [npcIndex, nc] of npcConfigs.entries()) {
    const rig = npcRigs[npcIndex];
    const npcShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 1.25),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    npcShadow.rotation.x = -Math.PI / 2;
    npcShadow.position.y = 0.03;
    rig.root.add(npcShadow);
    const gy = groundHeightAt(nc.x, nc.z);
    rig.root.position.set(nc.x, gy, nc.z);
    storyGroup.add(rig.root);

    npcs.push({
      id: nc.id,
      name: nc.name,
      role: nc.role,
      mesh: rig.root,
      rig,
      position: new THREE.Vector3(nc.x, gy, nc.z),
      homePosition: new THREE.Vector3(nc.x, gy, nc.z),
      patrolTarget: new THREE.Vector3(nc.x, gy, nc.z),
      yaw: 0,
      speed: nc.speed,
      state: 'patrol',
      stateTimer: 2 + Math.random() * 2,
      fireCooldown: 0,
      muzzleTimer: 0,
      castAnimTimer: 0,
      talkCount: 0,
    });
  }

  // Autonomous & Drivable Open-World Vehicles (Sanctuary + Outer Spoke Hubs)
  const vehicleConfigs: { id: string; kind: VehicleKind; name: string; x: number; z: number; maxSpeed: number; autonomous: boolean }[] = [
    { id: 'veh-rover', kind: 'hover-rover', name: 'Rebind Hover-Rover', x: -6.5, z: 24.5, maxSpeed: 17.5, autonomous: false },
    { id: 'veh-buggy', kind: 'ash-buggy', name: 'Ashlands Outrider Buggy', x: -24.5, z: 12.5, maxSpeed: 19.0, autonomous: false },
    { id: 'veh-rover-wind', kind: 'hover-rover', name: 'Windstep Patrol Rover', x: 6.5, z: -66.0, maxSpeed: 17.5, autonomous: false },
    { id: 'veh-buggy-earth', kind: 'ash-buggy', name: 'Earthstone Quarry Buggy', x: 38.0, z: 54.0, maxSpeed: 19.0, autonomous: false },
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

  // Autonomous roaming wildlife spread across Centre + all 5 Outer Regions (Wind/Water/Earth/Fire/Dark)
  const wildlifeConfigs: {
    kind: WildlifeKind; region: WildlifeRegionId; name: string;
    x: number; z: number; speed: number; alt: number;
  }[] = [
    { kind: 'deer', region: 'centre', name: 'Basin Stag', x: -18, z: 34, speed: 3.1, alt: 0 },
    { kind: 'deer', region: 'centre', name: 'Settlement Doe', x: -14, z: 38, speed: 2.9, alt: 0 },
    { kind: 'deer', region: 'wind', name: 'Breeze-Ridge Stag', x: -24, z: -64, speed: 3.2, alt: 0 },
    { kind: 'deer', region: 'wind', name: 'Windstep Doe', x: 22, z: -68, speed: 3.0, alt: 0 },
    { kind: 'deer', region: 'water', name: 'Hydro Meadow Stag', x: 58, z: 18, speed: 3.2, alt: 0 },
    { kind: 'deer', region: 'water', name: 'Rilldock Doe', x: 64, z: -4, speed: 2.9, alt: 0 },
    { kind: 'deer', region: 'earth', name: 'Basalt Hart', x: 26, z: 68, speed: 2.8, alt: 0 },
    { kind: 'deer', region: 'fire', name: 'Cindergrass Buck', x: -24, z: 72, speed: 3.0, alt: 0 },
    { kind: 'deer', region: 'dark', name: 'Shade Hart', x: -78, z: -38, speed: 2.9, alt: 0 },
    { kind: 'wolf', region: 'fire', name: 'Ashlands Timber Wolf', x: -56, z: 42, speed: 3.8, alt: 0 },
    { kind: 'wolf', region: 'earth', name: 'Crater Stalker Wolf', x: 58, z: 44, speed: 3.9, alt: 0 },
    { kind: 'wolf', region: 'wind', name: 'Ridge Runner Wolf', x: 28, z: -86, speed: 3.7, alt: 0 },
    { kind: 'wolf', region: 'dark', name: 'Shade Wolf', x: -84, z: -12, speed: 3.8, alt: 0 },
    { kind: 'falcon', region: 'centre', name: 'Sanctuary Sky Falcon', x: 0, z: 12, speed: 4.5, alt: 10.5 },
    { kind: 'falcon', region: 'fire', name: 'Ashlands Horizon Falcon', x: -46, z: 64, speed: 4.5, alt: 12.0 },
    { kind: 'falcon', region: 'wind', name: 'Citadel Spire Falcon', x: 14, z: -92, speed: 4.5, alt: 13.0 },
    { kind: 'falcon', region: 'water', name: 'Coastline Sea Falcon', x: 86, z: -18, speed: 4.5, alt: 12.5 },
    { kind: 'falcon', region: 'dark', name: 'Night Falcon', x: -86, z: -42, speed: 4.5, alt: 11.0 },
    { kind: 'ash-rat', region: 'fire', name: 'Cinder Rat', x: -52, z: 76, speed: 2.2, alt: 0 },
    { kind: 'ash-rat', region: 'water', name: 'Bank Rat', x: 76, z: 10, speed: 2.1, alt: 0 },
    { kind: 'ash-rat', region: 'centre', name: 'Meadow Rat', x: 10, z: 30, speed: 2.2, alt: 0 },
    { kind: 'ash-rat', region: 'earth', name: 'Quarry Rat', x: 56, z: 74, speed: 2.2, alt: 0 },
    { kind: 'ash-rat', region: 'dark', name: 'Shade Rat', x: -72, z: -48, speed: 2.2, alt: 0 },
  ];

  for (let i = 0; i < wildlifeConfigs.length; i++) {
    const wc = wildlifeConfigs[i];
    const built = createWildlifeMesh(wc.kind, wc.region);
    const gy = groundHeightAt(wc.x, wc.z) + wc.alt;
    built.mesh.position.set(wc.x, gy, wc.z);
    storyGroup.add(built.mesh);
    const agent = createWildlifeAgent({
      id: `wild-${i}`, kind: wc.kind, region: wc.region, x: wc.x, z: wc.z,
      yaw: (i * 2.399963) % (Math.PI * 2), seed: 5000 + i,
      home: { x: wc.x, z: wc.z }, altitude: wc.alt,
    });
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
      yaw: agent.yaw,
      speed: wc.speed,
      state: wc.kind === 'falcon' ? 'circle' : 'roam',
      stateTimer: agent.stateTimer,
      altitudeOffset: wc.alt,
      region: wc.region,
      variantId: agent.variantId,
      agent,
      built: built.built,
    });
  }

  // Interactive Supply Crates spread across Sanctuary, Inner Districts & All 5 Outer Regions
  const crateConfigs: { label: string; x: number; z: number; lootKind: SupplyCrateEntity['lootKind'] }[] = [
    { label: 'South Gate Field Crate', x: 7.5, z: 27.5, lootKind: 'stamina' },
    { label: 'West Ashlands Trauma Cache', x: -35, z: 18, lootKind: 'trauma' },
    { label: 'West Crater Module Locker', x: -50, z: -4, lootKind: 'module-shards' },
    { label: 'East Forge Battery Crate', x: 36, z: 12, lootKind: 'battery' },
    { label: 'East Hydro Supply Drop', x: 50, z: -8, lootKind: 'trauma' },
    { label: 'North Citadel Reserve Crate', x: -8, z: -38, lootKind: 'module-shards' },
    { label: 'Wind Tower Approach Cache', x: 10, z: -98, lootKind: 'battery' },
    { label: 'Rilldock Coast Supply Crate', x: 86, z: -28, lootKind: 'stamina' },
    { label: 'Earthstone Quarry Locker', x: 52, z: 74, lootKind: 'trauma' },
    { label: 'Caldera Rim Field Crate', x: -52, z: 74, lootKind: 'battery' },
    { label: 'Shadecairn Outpost Cache', x: -88, z: -28, lootKind: 'stamina' },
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

  // Rebind Med-Pods (Sanctuary + Citadel + Districts + 5 Outer Settlements)
  for (const [idx, mx, mz] of [
    [0, -10.5, 16.0],
    [1, 10.5, -10.5],
    [2, -29.0, 18.0],
    [3, 29.0, 18.0],
    [4, -48.0, 10.0],
    [5, 48.0, 10.0],
    [6, -6.5, -75.0],
    [7, 71.0, -18.0],
    [8, 45.0, 64.0],
    [9, -45.0, 64.0],
    [10, -71.0, -18.0],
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

  // 7. Collectible Rebind Shards across parkour decks, spoke roads, outer settlements & towers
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
    // Outer open-world shards along spoke outposts and r~115 tower rings
    new THREE.Vector3(-12, 6.6, -96),
    new THREE.Vector3(92, 6.6, -32),
    new THREE.Vector3(56, 6.6, 78),
    new THREE.Vector3(-56, 6.6, 78),
    new THREE.Vector3(-92, 6.6, -32),
    new THREE.Vector3(0, 1.4, -112),
    new THREE.Vector3(106, 1.4, -36),
    new THREE.Vector3(64, 1.4, 92),
    new THREE.Vector3(-64, 1.4, 92),
    new THREE.Vector3(-106, 1.4, -36),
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

  // 8. Corrupted Enemies across all Biomes, Outer Wilds & Corrupted Tower Warden Boss
  onProgress?.(66, 'Populating wildlife, patrol rigs & foes...');
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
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
    { name: 'Windstep Tower Drone', url: MODEL_CATALOG.enemies.alien, x: 18, z: -102, hp: 130, speed: 3.4, atk: 14, xp: 85, tint: 0x22c55e, scale: 1.45, isBoss: false },
    { name: 'Rilldock Reef Lurker', url: MODEL_CATALOG.enemies.slime, x: 96, z: -42, hp: 120, speed: 3.0, atk: 13, xp: 80, tint: 0x38bdf8, scale: 1.5, isBoss: false },
    { name: 'Earthstone Crusher Orc', url: MODEL_CATALOG.enemies.orc, x: 64, z: 86, hp: 150, speed: 2.8, atk: 16, xp: 95, tint: 0xd97706, scale: 1.6, isBoss: false },
    { name: 'Caldera Rim Stalker', url: MODEL_CATALOG.enemies.skeleton, x: -64, z: 86, hp: 130, speed: 3.5, atk: 15, xp: 90, tint: 0xf97316, scale: 1.45, isBoss: false },
    { name: 'Shadecairn Prowler', url: MODEL_CATALOG.enemies.rat, x: -98, z: -42, hp: 125, speed: 4.0, atk: 14, xp: 85, tint: 0xa855f7, scale: 1.55, isBoss: false },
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

    // Telegraph ring: flat torus at the feet, hidden until the enemy
    // winds up; the AI shrinks it as the strike approaches so the timing
    // reads by shape/motion, never colour alone.
    const telegraphRing = new THREE.Mesh(
      new THREE.TorusGeometry(ec.isBoss ? 1.7 : 1.05, 0.07, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 }),
    );
    telegraphRing.rotation.x = Math.PI / 2;
    telegraphRing.position.y = 0.06;
    telegraphRing.visible = false;
    wrapper.add(telegraphRing);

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
      combat: createEnemyCombat(ec.isBoss),
      telegraphRing,
      xpReward: ec.xp,
      alive: true,
      respawnTimer: 0,
    });
  }

  // 9. Build 3D Fighting Arena
  onProgress?.(74, 'Constructing rooftop fighting arena...');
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
    particleFields,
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
    updateTerrain: (elapsed: number, reducedMotion = false) =>
      terrainSurfaces.update(elapsed, reducedMotion),
    blueprint,
    updateBlueprint: (elapsed: number, env?: BlueprintUpdateEnv) => blueprint.update(elapsed, env),
  };
}

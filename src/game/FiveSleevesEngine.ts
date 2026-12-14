import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AtmospherePreset,
  BossStatus,
  CharacterConfig,
  DamageNumber,
  ElementDomain,
  FightMatchOptions,
  FightVsMode,
  FightingStageId,
  FightingState,
  GameMode,
  MinimapSnapshot,
  MissionObjective,
  ModuleId,
  NearbyPrompt,
  PlayerStats,
  SkillId,
  StorySaveData,
  TrainingDrillDef,
  WeaponId,
  WeatherKind,
  WorldZoneId,
} from '../types/game';
import {
  AJAYE_CANON_CONFIG,
  ARCADE_LADDER_IDS,
  DISEASE_INFO,
  DOMAINS,
  FIGHTER_ROSTER,
  FIGHTING_STAGES,
  MODEL_CATALOG,
  MODULES_CATALOG,
  SHOP_ITEMS,
  SKILL_TREE,
  TRAINING_DRILLS,
  WEAPONS_CATALOG,
  WEATHER_OPTIONS,
  WORLD_ZONES,
} from './canon';
import { modelManager } from './assetLoader';
import {
  CRAFT_RECIPES,
  STARTER_MATERIALS,
  addMaterials,
  applyCraft,
  missingMaterials,
  salvageForDefeat,
  sanitiseMaterials,
} from './crafting';
import { soundFX } from './audio';
import {
  ArticulatedCharacter,
  animateCharacterRig,
  applyEmotePoseToRig,
  applyWardrobeToRig,
  buildCharacterFromConfig,
  createCipherOrbMesh,
  setRigDomainColor,
  swapRigWeapon,
} from './characterBuilder';
import {
  EMPTY_MILESTONES,
  EMPTY_WARDROBE,
  wardrobeVisual as computeWardrobeVisual,
  type EmotePose,
  type WardrobeVisual,
} from './wardrobe';
import { ThirdPersonPlayerController } from './controller';
import { VehicleEntity, WorldAIHandler, createVehicleMesh, createWildlifeMesh } from './aiHandler';
import {
  accelDampFor, canBoostMount, mountById, stepMountStamina, turnSmoothingFor,
  type MountDef,
} from './mounts';
import { buildQuestChain, summariseQuestChain } from './questChain';
import { scheduleAt } from './npcStory';
import type { StoryCameraShot } from './storyScenes';
import { commandForKey, createParty, cycleSelection, deserializeParty, issueCommand, partyCommandLabel, selectMember, serializeParty, type PartyCommand, type PartyState } from './party';
import { applyDifficultyToEnemyStats, difficultyProfile, sanitizeDifficulty, DEFAULT_DIFFICULTY, type DifficultyId } from './difficulty';
import { WorldHandles, buildWorlds, createContactShadowTexture, groundHeightAt } from './worldBuilder';
import {
  STORY_SAVE_STORAGE_KEY,
  clampPrestigeTier,
  loadPrestige,
  prestigeEligibility,
  prestigeScaling,
  scaleEnemyStats,
} from './prestige';
import { raidPartyEffect } from './raid';
import {
  GHOST_FLAGS, INPUT_BITS, MatchRecorder, RECORDABLE_VS_MODES,
  createSeededRng, newMatchSeed, sampleGhostAt,
  type MatchReplay,
} from './replay';

interface Projectile {
  mesh: THREE.Group;
  velocity: THREE.Vector3;
  life: number;
  damage: number;
  domain: ElementDomain;
  fromPlayer: boolean;
  fromSentry?: boolean;
  owner?: 'p1' | 'p2';
}

interface HitSpark {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onStatsChange: (stats: PlayerStats) => void;
  onMissionsChange: (missions: MissionObjective[]) => void;
  onFightingChange: (state: FightingState) => void;
  onNearbyPrompt: (prompt: NearbyPrompt) => void;
  onBossChange: (boss: BossStatus) => void;
  onDamageNumber: (dmg: DamageNumber) => void;
  onMinimapUpdate: (snap: MinimapSnapshot) => void;
  onCipherComms: (speaker: 'CIPHER' | 'AJAYE' | 'REBIND' | 'SCOUT', text: string) => void;
  onInteractCipher: () => void;
  /** Branching NPC dialogue (npcStory.ts); ambient comms line still fires. */
  onNpcDialogue?: (npc: { id: string; name: string; role: string }) => void;
  onPartyChange?: (party: PartyState) => void;
  onAssetReady: () => void;
  /** A recordable match finished; carries its sealed replay/ghost. */
  onReplayRecorded?: (replay: MatchReplay) => void;
  /** Replay playback progress (throttled); finished=true at the last frame. */
  onReplayProgress?: (progressMs: number, durationMs: number, finished: boolean) => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

export class FiveSleevesEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private clock = new THREE.Clock();
  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;

  private mode: GameMode = 'menu';
  /** Pause menu freeze: updates stop, rendering continues, clock offset
   *  keeps ambient animation from jumping on resume. */
  private paused = false;
  private pauseStartedMs = 0;
  private elapsedOffsetSec = 0;
  /** Touch joystick vector (x right, z forward, -1..1) + held buttons. */
  private touchMove = { x: 0, z: 0 };
  private touchSprint = false;
  private touchBlock = false;
  /** Staged story-scene camera (storyScenes.ts); non-null freezes story gameplay. */
  private storySceneShot: StoryCameraShot | null = null;
  private storySceneReducedMotion = false;
  private world: WorldHandles | null = null;
  private controller = new ThirdPersonPlayerController();
  private weather: WeatherKind = 'clear';
  private autoWeatherCycle = true;
  private weatherCycleTimer = 75;
  private lastZoneAnnounced: WorldZoneId = 'sanctuary';
  private atmosphere: AtmospherePreset = 'daylight';

  // Player & Companion
  private playerConfig: CharacterConfig = AJAYE_CANON_CONFIG;
  private playerRig: ArticulatedCharacter | null = null;
  private playerShadow: THREE.Mesh;
  private cipherCompanionOrb: THREE.Group;
  private customPreviewRig: ArticulatedCharacter | null = null;
  // Wardrobe cosmetics + emote (display-only; zero gameplay stats). The
  // visual is pushed in by App whenever the equipped look changes and is
  // re-applied to every player-side rig as it is rebuilt. Replay/ghost
  // rigs are historical and never restyled.
  private wardrobeVisualState: WardrobeVisual = computeWardrobeVisual(EMPTY_WARDROBE, EMPTY_MILESTONES);
  private activeEmote: { pose: EmotePose; startedAtMs: number; durationMs: number; reducedMotion: boolean } | null = null;
  private customPreviewGroup = new THREE.Group();
  private customPreviewYaw = 0.3;
  private customPreviewZoom = 3.6;

  // Fighting Mode Rigs & State
  private fighter1Rig: ArticulatedCharacter | null = null;
  private fighter2Rig: ArticulatedCharacter | null = null;
  private fighter1Pos = new THREE.Vector3(-4.5, 0, 0);
  private fighter2Pos = new THREE.Vector3(4.5, 0, 0);
  private fighter1Vel = new THREE.Vector3();
  private fighter2Vel = new THREE.Vector3();
  private f1AttackTimer = 0;
  private f2AttackTimer = 0;
  private f1CastTimer = 0;
  private f2CastTimer = 0;
  private f1HitFlash = 0;
  private f2HitFlash = 0;
  private f1Blocking = false;
  private f2Blocking = false;
  private f1Facing = 1;
  private f2Facing = -1;
  private f2AiDecisionTimer = 0;
  private f2AiAction: 'approach' | 'retreat' | 'light' | 'heavy' | 'special' | 'throw' | 'super' | 'block' = 'approach';
  private hitStopTimer = 0;
  private screenShake = 0;
  private screenShakeEnabled = true;
  private matchToken = 0;
  private calloutTimer = 0;
  private trainingRegenDelay = 0;
  private arcadeP1Config: CharacterConfig = AJAYE_CANON_CONFIG;
  // Per-match modifiers (Arena Ladder / Boss Rush / Raid); reset to
  // defaults on every startFightMatch.
  private fightOptions = { p2MaxHp: 100, p2DamageMultiplier: 1, timerSeconds: 60, p1StartEnergy: 40, aiAggroBonus: 0 };
  // Raid party tactics: one shared tactical cooldown, plus the Hold guard
  // window (incoming boss damage halved while active). Wall-clock ms.
  private raidPartyCooldownUntilMs = 0;
  private raidGuardUntilMs = 0;
  // Replay/ghost: seeded CPU decisions + input log + ghost frames per match,
  // an optional translucent ghost racer beside the player, and ghost-frame
  // playback of a saved replay (input/AI/damage disabled while watching).
  private fightSeed = 0;
  private fightRng: () => number = Math.random;
  private recorder: MatchRecorder | null = null;
  private pendingGhost: MatchReplay | null = null;
  private ghostRig: ArticulatedCharacter | null = null;
  private ghostReplay: MatchReplay | null = null;
  private ghostClockMs = 0;
  private playback: { replay: MatchReplay; clockMs: number; playing: boolean; speed: number; progressTimer: number } | null = null;

  // Combat & Projectiles
  private projectiles: Projectile[] = [];
  private sparks: HitSpark[] = [];
  private deployableCovers: {
    mesh: THREE.Group;
    collider: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
    position: THREE.Vector3;
    life: number;
  }[] = [];
  private attackCooldown = 0;
  private castCooldown = 0;
  private blasterCooldown = 0;
  private dashIframes = 0;
  private drillCooldown = 0;
  private heatScore = 0;
  private recentShotTimer = 0;
  private vehicleRamCooldown = 0;
  private aiHandler = new WorldAIHandler();
  private party: PartyState = createParty([]);
  private partySupportCooldown = 0;
  private announcedQuestIds: Set<string> | null = null;
  private activeVehicle: VehicleEntity | null = null;
  // Mounts & summonable vehicles (mounts.ts): traversal only. App pushes
  // the selected (already unlock-checked) mount in; the engine owns the
  // live mounted state, its stamina pool and the reused-rig visual, and
  // auto-dismounts for combat, arena/fighting modes and world vehicles.
  private selectedMount: MountDef | null = null;
  private mountedMount: MountDef | null = null;
  private mountMesh: THREE.Group | null = null;
  private mountLegs: THREE.Object3D[] = [];
  private mountWheels: THREE.Object3D[] = [];
  private mountStaminaValue = 0;
  private mountReducedMotion = false;
  private mountBobPhase = 0;
  private playerAttackTimer = 0;
  private playerCastTimer = 0;
  private playerHitFlash = 0;
  private wallSparkTimer = 0;
  private dmgSeq = 1;

  // Input state
  private keys: Record<string, boolean> = {};
  private jumpQueued = false;
  private dropQueued = false;
  private slideQueued = false;
  private glideQueued = false;
  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Player Stats & Missions
  private stats: PlayerStats = {
    hp: 100,
    maxHp: 100,
    energy: 100,
    maxEnergy: 100,
    stamina: 100,
    maxStamina: 100,
    staminaBoostTimer: 0,
    batteryCharge: 100,
    xp: 0,
    level: 1,
    nextLevelXp: 100,
    skillPoints: 1,
    unlockedSkills: [],
    unlockedModules: [],
    equippedModules: [],
    activeWeapon: 'pulse-blaster',
    unlockedWeapons: ['pulse-blaster'],
    wantedLevel: 0,
    coins: 0,
    attack: 18,
    defense: 4,
    speedBonus: 0,
    medPacks: 1,
    traumaKits: 1,
    staminaBoosts: 1,
    energyCells: 1,
    antidotes: 1,
    materials: { ...STARTER_MATERIALS },
    disease: 'none',
    contamination: 0,
    immunityTimer: 0,
    zoneId: 'sanctuary',
    weather: 'clear',
    dashCooldown: 0,
    kickCooldown: 0,
    slamCooldown: 0,
    overdriveCooldown: 0,
    coverCooldown: 0,
    ownedUpgrades: [],
    pylonsActivated: [],
    defeatedCount: 0,
    bossDefeated: false,
    wallRunDistance: 0,
    towerStabilized: false,
    activeDomain: 'wind',
    unlockedDomains: ['wind', 'water', 'earth', 'fire', 'cipher'],
    isWallRunning: false,
    isClimbing: false,
    isLedgeHanging: false,
    isGliding: false,
    isSliding: false,
    isGrounded: true,
    inVehicle: false,
    vehicleName: null,
    mountedId: null,
    mountName: null,
    mountStamina: 0,
    mountStaminaMax: 0,
    cameraMode: 'third-person',
  };

  private fightState: FightingState = {
    phase: 'select',
    vsMode: 'ai',
    stageId: 'rebind-rooftop',
    arcadeStage: 1,
    arcadeTotalStages: ARCADE_LADDER_IDS.length,
    round: 1,
    maxRounds: 3,
    timer: 60,
    bannerText: '',
    calloutText: '',
    p1Name: 'Ajaye',
    p1Hp: 100,
    p1MaxHp: 100,
    p1Energy: 40,
    p1Wins: 0,
    p1Combo: 0,
    p1Domain: 'wind',
    p2Id: 'orc',
    p2Name: 'Ash-Zone Enforcer',
    p2Hp: 100,
    p2MaxHp: 100,
    p2Energy: 40,
    p2Wins: 0,
    p2Combo: 0,
    p2Domain: 'earth',
    winner: null,
  };

  /** NG+ prestige tier (0 = first run); reconciled from the prestige slot
   *  and the story save on load, mirrored back into every story save. */
  private prestigeTier = 0;
  /** Player difficulty from Settings (default Normal); stacks with prestige. */
  private difficulty: DifficultyId = DEFAULT_DIFFICULTY;
  private hudSyncTimer = 0;
  private minimapSyncTimer = 0;
  private towerStabilizeAnnounced = false;
  private wallRunNotified = false;
  private lastPromptKey = '';
  private lastBossActive = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x94a3b8);
    this.scene.fog = new THREE.FogExp2(0x9cb3c9, 0.0085);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 260);
    this.camera.position.set(0, 5.5, 24);

    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x334155, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4dc, 1.85);
    this.keyLight.position.set(28, 42, 24);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 100;
    this.keyLight.shadow.camera.left = -34;
    this.keyLight.shadow.camera.right = 34;
    this.keyLight.shadow.camera.top = 34;
    this.keyLight.shadow.camera.bottom = -34;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0xa855f7, 0.5);
    rimLight.position.set(-18, 12, -26);
    this.scene.add(rimLight);

    this.playerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.playerShadow);

    this.cipherCompanionOrb = createCipherOrbMesh();
    this.cipherCompanionOrb.scale.setScalar(0.75);
    this.scene.add(this.cipherCompanionOrb);

    this.customPreviewGroup.visible = false;
    this.customPreviewGroup.position.set(0, 0, 0);
    this.scene.add(this.customPreviewGroup);

    this.controller.onStep = () => soundFX.playStep();
    this.controller.onJump = () => soundFX.playJump();
    this.controller.onLand = () => soundFX.playLand();

    this.bindEvents();
    this.initSceneAsync();
    this.startLoop();
  }

  private async initSceneAsync(): Promise<void> {
    this.world = await buildWorlds(this.renderer);
    if (this.disposed) return;

    this.scene.add(this.world.skyDome);
    this.scene.add(this.world.rainPoints);
    this.scene.add(this.world.storyGroup);
    this.scene.add(this.world.fightingGroup);

    await this.rebuildPlayerRig(this.playerConfig);
    await this.rebuildCustomPreview(this.playerConfig);

    // Prestige tier first (old saves simply yield 0), so story enemies are
    // scaled before the checkpoint load reconciles anything further.
    this.prestigeTier = loadPrestige().tier;
    this.applyEnemyScaling(true);
    this.loadStoryProgress(true);
    this.applyAtmosphere(this.atmosphere);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.callbacks.onAssetReady();
    this.emitMissions();
    this.callbacks.onStatsChange({ ...this.stats });
  }

  public setAtmosphere(preset: AtmospherePreset): void {
    this.atmosphere = preset;
    this.applyAtmosphere(preset);
  }

  /**
   * Photo-mode capture: render one fresh frame and copy it out in the
   * same synchronous tick, so the WebGL drawing buffer is still valid
   * without paying for preserveDrawingBuffer on every frame. Returns a
   * detached 2D canvas the caller may composite/share, or null when the
   * engine is disposed or the copy fails (e.g. a tainted canvas).
   */
  public captureFrame(): HTMLCanvasElement | null {
    if (this.disposed) return null;
    try {
      this.renderer.render(this.scene, this.camera);
      const source = this.renderer.domElement;
      if (!source.width || !source.height) return null;
      const copy = document.createElement('canvas');
      copy.width = source.width;
      copy.height = source.height;
      const ctx = copy.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(source, 0, 0);
      return copy;
    } catch {
      return null;
    }
  }

  public setFightingStage(stageId: FightingStageId): void {
    this.fightState.stageId = stageId;
    if (this.world) {
      const cfg = FIGHTING_STAGES.find((s) => s.id === stageId) ?? FIGHTING_STAGES[0];
      (this.world.arenaFloor.material as THREE.MeshStandardMaterial).color.setHex(cfg.floorHex);
      const frontMat = this.world.arenaFrontLine.material as THREE.MeshStandardMaterial;
      frontMat.color.setHex(cfg.frontHex);
      frontMat.emissive.setHex(cfg.frontHex);
      const backMat = this.world.arenaBackLine.material as THREE.MeshStandardMaterial;
      backMat.color.setHex(cfg.backHex);
      backMat.emissive.setHex(cfg.backHex);
    }
    this.callbacks.onFightingChange({ ...this.fightState });
  }

  public setRainEnabled(enabled: boolean): void {
    this.setWeather(enabled ? 'rain' : 'clear');
  }

  public setWeather(weather: WeatherKind): void {
    this.weather = weather;
    this.stats.weather = weather;
    this.applyWeatherVisuals();
    this.applyAtmosphere(this.atmosphere);
    this.callbacks.onStatsChange({ ...this.stats });
  }

  public setAutoWeatherCycle(enabled: boolean): void {
    this.autoWeatherCycle = enabled;
    this.weatherCycleTimer = 75;
  }

  private applyWeatherVisuals(): void {
    if (!this.world) return;
    const pts = this.world.rainPoints;
    const mat = pts.material as THREE.PointsMaterial;
    if (this.weather === 'clear') {
      pts.visible = false;
      return;
    }
    pts.visible = true;
    if (this.weather === 'rain') {
      mat.color.setHex(0x93c5fd);
      mat.size = 0.15;
      mat.opacity = 0.6;
    } else if (this.weather === 'ash-storm') {
      mat.color.setHex(0xf59e0b);
      mat.size = 0.22;
      mat.opacity = 0.72;
    } else {
      mat.color.setHex(0xf8fafc);
      mat.size = 0.2;
      mat.opacity = 0.8;
    }
  }

  private applyAtmosphere(preset: AtmospherePreset): void {
    if (!this.world) return;
    const u = this.world.skyUniforms;
    const isAsh = this.weather === 'ash-storm';
    if (preset === 'daylight') {
      u.topColor.value.setHex(isAsh ? 0x451a03 : 0x1d4ed8);
      u.midColor.value.setHex(isAsh ? 0xb45309 : 0x60a5fa);
      u.horizonColor.value.setHex(isAsh ? 0xd6d3d1 : 0xcbd5e1);
      u.groundColor.value.setHex(0x334155);
      u.sunDir.value.set(0.45, 0.52, 0.42).normalize();
      this.scene.fog = new THREE.FogExp2(isAsh ? 0x78553a : 0x9cb3c9, isAsh ? 0.014 : 0.0085);
      this.hemiLight.color.setHex(isAsh ? 0xfde68a : 0xbae6fd);
      this.hemiLight.intensity = 0.9;
      this.keyLight.color.setHex(0xfff4dc);
      this.keyLight.intensity = 1.85;
    } else if (preset === 'dusk') {
      u.topColor.value.setHex(0x1e1b4b);
      u.midColor.value.setHex(isAsh ? 0x9a3412 : 0x7c3aed);
      u.horizonColor.value.setHex(0xf97316);
      u.groundColor.value.setHex(0x1e293b);
      u.sunDir.value.set(-0.5, 0.18, -0.6).normalize();
      this.scene.fog = new THREE.FogExp2(isAsh ? 0x6c3d28 : 0x5b3b54, isAsh ? 0.016 : 0.011);
      this.hemiLight.color.setHex(0xfdba74);
      this.hemiLight.intensity = 0.72;
      this.keyLight.color.setHex(0xffedd5);
      this.keyLight.intensity = 1.45;
    } else {
      u.topColor.value.setHex(0x020617);
      u.midColor.value.setHex(isAsh ? 0x431407 : 0x0f172a);
      u.horizonColor.value.setHex(isAsh ? 0x7c2d12 : 0x1e1b4b);
      u.groundColor.value.setHex(0x09090b);
      u.sunDir.value.set(0.2, 0.7, -0.5).normalize();
      this.scene.fog = new THREE.FogExp2(isAsh ? 0x2b1810 : 0x0f172a, isAsh ? 0.018 : 0.014);
      this.hemiLight.color.setHex(isAsh ? 0xfb923c : 0x38bdf8);
      this.hemiLight.intensity = 0.48;
      this.keyLight.color.setHex(0xa5b4fc);
      this.keyLight.intensity = 0.95;
    }
  }

  private async rebuildPlayerRig(config: CharacterConfig): Promise<void> {
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    this.playerConfig = config;
    this.playerRig = await buildCharacterFromConfig(config);
    this.playerRig.root.position.copy(this.controller.position);
    this.playerRig.root.rotation.y = this.controller.yaw;
    this.scene.add(this.playerRig.root);
    setRigDomainColor(this.playerRig, this.stats.activeDomain);
    applyWardrobeToRig(this.playerRig, this.wardrobeVisualState);
    void swapRigWeapon(this.playerRig, WEAPONS_CATALOG[this.stats.activeWeapon].weaponModelPath);
  }

  public async rebuildCustomPreview(config: CharacterConfig): Promise<void> {
    if (this.customPreviewRig) {
      this.customPreviewGroup.remove(this.customPreviewRig.root);
    }
    this.customPreviewRig = await buildCharacterFromConfig(config);
    applyWardrobeToRig(this.customPreviewRig, this.wardrobeVisualState);
    this.customPreviewGroup.add(this.customPreviewRig.root);
  }

  /** Push the equipped wardrobe look onto every player-side rig. */
  public setWardrobeVisual(visual: WardrobeVisual): void {
    this.wardrobeVisualState = visual;
    if (this.playerRig) applyWardrobeToRig(this.playerRig, visual);
    if (this.customPreviewRig) applyWardrobeToRig(this.customPreviewRig, visual);
    if (this.fighter1Rig && !this.playback) applyWardrobeToRig(this.fighter1Rig, visual);
  }

  /**
   * Play a display-only emote pose on the player-side rig. Cooldown is
   * enforced by the caller (wardrobe.ts tryTriggerEmote); the pose never
   * moves the player or changes any stat.
   */
  public playEmote(pose: EmotePose, durationMs: number, reducedMotion: boolean): void {
    this.activeEmote = {
      pose,
      startedAtMs: Date.now(),
      durationMs: Math.min(4000, Math.max(200, durationMs || 2000)),
      reducedMotion,
    };
  }

  private applyActiveEmote(rig: ArticulatedCharacter): void {
    if (!this.activeEmote) return;
    const progress = (Date.now() - this.activeEmote.startedAtMs) / this.activeEmote.durationMs;
    if (progress >= 1) {
      this.activeEmote = null;
      rig.headGroup.rotation.x = 0;
      return;
    }
    applyEmotePoseToRig(rig, this.activeEmote.pose, progress, this.activeEmote.reducedMotion);
  }

  // --- Mounts & summonable vehicles (mounts.ts) -------------------------
  // App owns unlocks/selection persistence and pushes the effective
  // selected mount id in (null = none unlocked). The engine only ever
  // summons that mount, in story mode, on the ground, out of combat.

  public setSelectedMount(mountId: string | null, reducedMotion: boolean): void {
    this.mountReducedMotion = reducedMotion;
    const next = mountById(mountId);
    if (this.mountedMount && next?.id !== this.mountedMount.id) {
      this.dismountMount('selection changed', false);
    }
    if (next?.id !== this.selectedMount?.id) {
      // A different mount arrives with a full stamina pool; re-pushing the
      // same selection (settings changes) never refills it.
      this.mountStaminaValue = next ? next.stamina : 0;
    }
    this.selectedMount = next;
    this.syncMountStats();
    this.callbacks.onStatsChange({ ...this.stats });
  }

  public isMounted(): boolean {
    return this.mountedMount !== null;
  }

  /** Summon/dismount toggle for the [,] key and HUD/panel buttons. */
  public toggleMount(): { mounted: boolean; mountName: string | null; reason: string } {
    if (this.mountedMount) {
      const name = this.mountedMount.name;
      this.dismountMount('manual');
      return { mounted: false, mountName: name, reason: `Dismounted ${name}.` };
    }
    return this.summonMount();
  }

  private hostileNearMount(): boolean {
    if (!this.world) return false;
    return this.world.enemies.some(
      (enemy) => enemy.alive
        && enemy.position.distanceTo(this.controller.position) < (enemy.isBoss ? 10 : 7),
    );
  }

  private summonMount(): { mounted: boolean; mountName: string | null; reason: string } {
    const mount = this.selectedMount;
    const refuse = (reason: string) => {
      this.callbacks.onCipherComms('REBIND', reason);
      return { mounted: false, mountName: mount?.name ?? null, reason };
    };
    if (!mount) {
      return refuse('No mount unlocked yet — reach level 2 (First Steps) for the Sanctuary Stag. See Mounts in the menu.');
    }
    if (this.mode !== 'story') return refuse('Mounts are story-mode traversal only.');
    if (this.activeVehicle) return refuse(`Exit ${this.activeVehicle.name} before summoning ${mount.name}.`);
    if (!this.controller.isGrounded || this.controller.gluedToWall || this.controller.isClimbing
      || this.controller.isLedgeHanging || this.controller.isGliding || this.controller.isSliding) {
      return refuse(`Land and steady yourself before summoning ${mount.name}.`);
    }
    if (this.hostileNearMount()) {
      return refuse(`Hostiles too close — ${mount.name} will not answer in combat.`);
    }

    this.mountMesh = this.buildMountMesh(mount);
    this.mountMesh.position.copy(this.controller.position);
    this.mountMesh.rotation.y = this.controller.yaw;
    this.scene.add(this.mountMesh);
    this.mountedMount = mount;
    this.mountBobPhase = 0;
    this.controller.traversalMode = true;
    this.controller.isGliding = false;
    this.controller.isSliding = false;
    this.syncControllerSpeed();
    this.syncMountStats();
    if (!this.mountReducedMotion) {
      this.spawnSparks(
        this.controller.position.clone().setY(this.controller.position.y + 0.7),
        new THREE.Color(mount.tint).getHex(),
        14,
      );
    }
    soundFX.playLevelUp();
    this.callbacks.onCipherComms(
      'REBIND',
      `${mount.name} summoned. Cruise ${mount.cruiseSpeed.toFixed(1)} m/s, Shift boosts to ${mount.boostSpeed.toFixed(1)} m/s `
      + `on mount stamina. [,] dismounts; combat and arena modes dismiss it automatically.`,
    );
    this.callbacks.onStatsChange({ ...this.stats });
    return { mounted: true, mountName: mount.name, reason: `${mount.name} summoned.` };
  }

  /** Dismount (manual, combat, mode change, vehicle boarding, reset…). */
  public dismountMount(reason: string, announce = true): boolean {
    const mount = this.mountedMount;
    if (!mount) return false;
    if (this.mountMesh) {
      this.scene.remove(this.mountMesh);
      this.mountMesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const material of materials) material.dispose();
        }
      });
      this.mountMesh = null;
    }
    this.mountLegs = [];
    this.mountWheels = [];
    this.mountedMount = null;
    this.controller.traversalMode = false;
    this.syncControllerSpeed();
    this.syncMountStats();
    if (announce) {
      this.callbacks.onCipherComms(
        'REBIND',
        reason === 'combat'
          ? `Combat — ${mount.name} dismissed. Fight on foot.`
          : `${mount.name} dismissed.`,
      );
    }
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  /** Combat always happens on foot: attacks and incoming hits dismount. */
  private autoDismountForCombat(): void {
    if (this.mountedMount) this.dismountMount('combat');
  }

  private syncMountStats(): void {
    const pool = this.mountedMount ?? this.selectedMount;
    this.stats.mountedId = this.mountedMount?.id ?? null;
    this.stats.mountName = this.mountedMount?.name ?? null;
    this.stats.mountStaminaMax = pool ? pool.stamina : 0;
    this.stats.mountStamina = pool
      ? Math.min(pool.stamina, Math.max(0, this.mountStaminaValue))
      : 0;
  }

  /**
   * Build the mount visual from an existing rig (wildlife deer/wolf or a
   * drivable-vehicle mesh), tinted toward the catalogue colour. No mount
   * ships its own model file.
   */
  private buildMountMesh(mount: MountDef): THREE.Group {
    let mesh: THREE.Group;
    if (mount.rig === 'deer' || mount.rig === 'wolf') {
      const built = createWildlifeMesh(mount.rig);
      mesh = built.mesh;
      this.mountLegs = built.legs;
      this.mountWheels = [];
    } else {
      const built = createVehicleMesh(mount.rig);
      mesh = built.mesh;
      this.mountLegs = [];
      this.mountWheels = built.wheels;
    }
    const tint = new THREE.Color(mount.tint);
    mesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const source = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const material = (source as THREE.MeshStandardMaterial).clone();
        material.color.lerp(tint, 0.45);
        obj.material = material;
        obj.castShadow = !this.isSoftwareGl;
      }
    });
    mesh.scale.setScalar(mount.scale);
    return mesh;
  }

  public async deployCharacterToStory(config: CharacterConfig): Promise<void> {
    this.stats.activeDomain = config.sleeveDomain;
    await this.rebuildPlayerRig(config);
    this.setMode('story');
    this.callbacks.onCipherComms(
      'CIPHER',
      `Identity loaded: ${config.name}. Sleeve frequency tuned to ${DOMAINS[config.sleeveDomain].name}.`,
    );
  }

  public setCameraSensitivity(val: number): void {
    this.controller.cameraSensitivity = THREE.MathUtils.clamp(Number.isFinite(val) ? val : 1, 0.4, 2.2);
  }

  public setScreenShakeEnabled(enabled: boolean): void {
    this.screenShakeEnabled = enabled;
    if (!enabled) this.screenShake = 0;
  }

  /**
   * Apply the player's difficulty setting. Enemy stats recompute from base
   * (prestige x difficulty), live enemies keep their HP ratio, and party
   * help / enemy AI read the same profile each frame. Safe to call before
   * the world finishes building — scaling re-runs when it does.
   */
  public setDifficulty(difficulty: DifficultyId): void {
    const next = sanitizeDifficulty(difficulty);
    if (next === this.difficulty && this.world) return;
    this.difficulty = next;
    this.applyEnemyScaling();
  }

  public getDifficulty(): DifficultyId {
    return this.difficulty;
  }

  private addScreenShake(amount: number): void {
    if (this.screenShakeEnabled) this.screenShake = Math.max(this.screenShake, amount);
  }

  public buyShopItem(itemId: string): boolean {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return false;
    if (this.stats.coins < item.cost) {
      this.callbacks.onCipherComms('REBIND', `Not enough Shards for ${item.name} (need ${item.cost}).`);
      return false;
    }
    if (item.kind === 'upgrade' && this.stats.ownedUpgrades.includes(item.id)) {
      return false;
    }

    this.stats.coins -= item.cost;
    if (item.id === 'med-pack') this.stats.medPacks += 1;
    else if (item.id === 'energy-cell') this.stats.energyCells += 1;
    else if (item.id === 'antidote-vial') this.stats.antidotes += 1;
    else if (item.id === 'trauma-kit') this.stats.traumaKits += 1;
    else if (item.id === 'stamina-boost') this.stats.staminaBoosts += 1;
    else {
      this.stats.ownedUpgrades.push(item.id);
      if (item.id === 'gale-bracer') this.stats.attack += 8;
      if (item.id === 'basalt-plate') {
        this.stats.defense += 6;
        this.stats.maxHp += 25;
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 25);
      }
      if (item.id === 'kinetic-boots') {
        this.stats.speedBonus += 1.6;
        this.syncControllerSpeed();
      }
      if (item.id === 'overclock-core') {
        this.stats.attack += 10;
        this.stats.maxEnergy += 30;
        this.stats.energy = this.stats.maxEnergy;
      }
      if (item.id === 'battery-overhaul') {
        this.stats.batteryCharge = 100;
      }
    }

    soundFX.playCoin();
    this.callbacks.onCipherComms('REBIND', `Acquired ${item.name} (${item.statEffect}).`);
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  public craftItem(recipeId: string): boolean {
    const recipe = CRAFT_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    const next = applyCraft(this.stats.materials, recipe);
    if (!next) {
      const missing = missingMaterials(this.stats.materials, recipe)
        .map((m) => `${m.name} ${m.have}/${m.need}`)
        .join(', ');
      this.callbacks.onCipherComms('REBIND', `Cannot craft ${recipe.name} yet \u2014 missing ${missing}.`);
      return false;
    }
    this.stats.materials = next;
    this.stats[recipe.output] += 1;
    soundFX.playCoin();
    this.callbacks.onCipherComms('REBIND', `Crafted ${recipe.name} (${recipe.outputLabel}).`);
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  public useConsumable(kind: 'med' | 'cell' | 'antidote' | 'trauma' | 'stamina' | 'battery'): void {
    if (kind === 'med') {
      if (this.stats.medPacks <= 0 || (this.stats.hp >= this.stats.maxHp && this.stats.contamination <= 0)) return;
      this.stats.medPacks -= 1;
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 55);
      this.stats.contamination = Math.max(0, this.stats.contamination - 35);
      soundFX.playHeal();
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.8), '+55 HP', '#4ade80');
      this.callbacks.onStatsChange({ ...this.stats });
    } else if (kind === 'trauma') {
      if (this.stats.traumaKits <= 0) return;
      if (this.stats.hp >= this.stats.maxHp && this.stats.disease === 'none' && this.stats.stamina >= this.stats.maxStamina) return;
      this.stats.traumaKits -= 1;
      this.stats.hp = this.stats.maxHp;
      this.stats.stamina = this.stats.maxStamina;
      this.stats.disease = 'none';
      this.stats.contamination = 0;
      this.syncControllerSpeed();
      soundFX.playHeal();
      this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 1.1), 0x4ade80, 18);
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.9), 'FULL TRAUMA HEAL!', '#4ade80');
      this.callbacks.onCipherComms('REBIND', 'Full Trauma Med-Kit deployed: 100% HP, Stamina restored & toxins cleared.');
      this.callbacks.onStatsChange({ ...this.stats });
    } else if (kind === 'stamina') {
      if (this.stats.staminaBoosts <= 0) return;
      this.stats.staminaBoosts -= 1;
      this.stats.stamina = this.stats.maxStamina;
      this.stats.staminaBoostTimer = 18;
      this.syncControllerSpeed();
      soundFX.playLevelUp();
      this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 1.0), 0xfacc15, 14);
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.9), 'ADRENALINE SURGE!', '#facc15');
      this.callbacks.onCipherComms('REBIND', 'Adrenaline Stamina Surge active (18s unlimited stamina & +25% agility).');
      this.callbacks.onStatsChange({ ...this.stats });
    } else if (kind === 'battery') {
      if (this.stats.batteryCharge < 15) {
        this.callbacks.onCipherComms('REBIND', 'Battery Pack recharging — wait for charge or step near Sanctuary/Pylons.');
        return;
      }
      if (this.stats.energy >= this.stats.maxEnergy) {
        this.callbacks.onCipherComms('REBIND', 'Sleeve Energy capacitor is already full.');
        return;
      }
      const transfer = Math.min(this.stats.batteryCharge, this.stats.maxEnergy - this.stats.energy);
      this.stats.batteryCharge = Math.max(0, this.stats.batteryCharge - transfer);
      this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + transfer);
      soundFX.playCipherBlip();
      this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 1.1), 0x38bdf8, 12);
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.8), `+${Math.round(transfer)} BATTERY`, '#38bdf8');
      this.callbacks.onStatsChange({ ...this.stats });
    } else if (kind === 'cell') {
      if (this.stats.energyCells <= 0 || this.stats.energy >= this.stats.maxEnergy) return;
      this.stats.energyCells -= 1;
      this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + 65);
      soundFX.playCipherBlip();
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.8), '+65 ENG', '#38bdf8');
      this.callbacks.onStatsChange({ ...this.stats });
    } else {
      if (this.stats.antidotes <= 0) return;
      if (this.stats.disease === 'none' && this.stats.contamination <= 0 && this.stats.immunityTimer > 30) return;
      this.stats.antidotes -= 1;
      this.stats.disease = 'none';
      this.stats.contamination = 0;
      this.stats.immunityTimer = 60;
      this.syncControllerSpeed();
      soundFX.playHeal();
      this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 1.1), 0x2dd4bf, 14);
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.8), '+IMMUNE 60s', '#2dd4bf');
      this.callbacks.onCipherComms('REBIND', 'Antidote Vial administered. All ailments purged (60s Bio-Immunity).');
      this.callbacks.onStatsChange({ ...this.stats });
    }
  }

  public unlockOrToggleModule(moduleId: ModuleId): boolean {
    const mod = MODULES_CATALOG[moduleId];
    if (!mod) return false;

    const alreadyUnlocked = this.stats.unlockedModules.includes(moduleId);
    if (!alreadyUnlocked) {
      if (this.stats.skillPoints < mod.cost) {
        this.callbacks.onCipherComms('REBIND', `Need ${mod.cost} Skill Points to unlock ${mod.name}.`);
        return false;
      }
      this.stats.skillPoints -= mod.cost;
      this.stats.unlockedModules.push(moduleId);
      soundFX.playLevelUp();
      if (this.stats.equippedModules.length < 3) {
        this.applyModuleEquipState(moduleId, true);
      }
      this.callbacks.onCipherComms('CIPHER', `Module unlocked: ${mod.name} (${mod.statLabel}).`);
      this.callbacks.onStatsChange({ ...this.stats });
      return true;
    }

    const isEquipped = this.stats.equippedModules.includes(moduleId);
    if (isEquipped) {
      this.applyModuleEquipState(moduleId, false);
      soundFX.playCipherBlip();
      this.callbacks.onCipherComms('REBIND', `Unequipped module: ${mod.name}.`);
      this.callbacks.onStatsChange({ ...this.stats });
      return true;
    }

    if (this.stats.equippedModules.length >= 3) {
      this.callbacks.onCipherComms('REBIND', 'Maximum 3 Sleeve Modules equipped — unequip one slot first.');
      return false;
    }

    this.applyModuleEquipState(moduleId, true);
    soundFX.playCipherBlip();
    this.callbacks.onCipherComms('REBIND', `Equipped module: ${mod.name}.`);
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  private applyModuleEquipState(moduleId: ModuleId, equip: boolean): void {
    const sign = equip ? 1 : -1;
    if (equip) {
      if (!this.stats.equippedModules.includes(moduleId)) {
        this.stats.equippedModules.push(moduleId);
      }
    } else {
      this.stats.equippedModules = this.stats.equippedModules.filter((id) => id !== moduleId);
    }

    if (moduleId === 'kinetic-recoil') this.stats.attack += 5 * sign;
    if (moduleId === 'cryo-filter') this.stats.defense += 5 * sign;
    if (moduleId === 'dynamo-battery') {
      this.stats.maxEnergy = Math.max(100, this.stats.maxEnergy + 25 * sign);
      this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + (equip ? 25 : 0));
    }
    if (moduleId === 'aero-thruster') {
      this.stats.speedBonus = Math.max(0, this.stats.speedBonus + 1.2 * sign);
      this.syncControllerSpeed();
    }
  }

  public unlockSkill(skillId: SkillId): boolean {
    const node = SKILL_TREE.find((s) => s.id === skillId);
    if (!node) return false;
    if (this.stats.unlockedSkills.includes(skillId)) return false;
    if (node.requires && !this.stats.unlockedSkills.includes(node.requires)) {
      this.callbacks.onCipherComms('REBIND', `Unlock prerequisite skill first to learn ${node.name}.`);
      return false;
    }
    if (this.stats.skillPoints < node.cost) {
      this.callbacks.onCipherComms('REBIND', `Need ${node.cost} Skill Point(s) to unlock ${node.name}.`);
      return false;
    }

    this.stats.skillPoints -= node.cost;
    this.stats.unlockedSkills.push(skillId);

    if (skillId === 'critical-focus') this.stats.attack += 6;
    if (skillId === 'scavenger-instinct') this.stats.defense += 4;
    if (skillId === 'double-jump') this.controller.allowDoubleJump = true;
    if (skillId === 'scatter-shotgun' && !this.stats.unlockedWeapons.includes('scatter-shotgun')) {
      this.stats.unlockedWeapons.push('scatter-shotgun');
      this.selectWeapon('scatter-shotgun');
    }
    if (skillId === 'thermal-carbine' && !this.stats.unlockedWeapons.includes('thermal-carbine')) {
      this.stats.unlockedWeapons.push('thermal-carbine');
      this.selectWeapon('thermal-carbine');
    }
    if (skillId === 'rail-cannon' && !this.stats.unlockedWeapons.includes('cipher-rail')) {
      this.stats.unlockedWeapons.push('cipher-rail');
      this.selectWeapon('cipher-rail');
    }

    soundFX.playLevelUp();
    this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 1.4), 0xa855f7, 16);
    this.callbacks.onCipherComms('CIPHER', `Skill unlocked: ${node.name}.`);
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  public selectWeapon(weaponId?: WeaponId): void {
    if (weaponId) {
      if (!this.stats.unlockedWeapons.includes(weaponId)) return;
      this.stats.activeWeapon = weaponId;
    } else {
      const idx = this.stats.unlockedWeapons.indexOf(this.stats.activeWeapon);
      this.stats.activeWeapon = this.stats.unlockedWeapons[(idx + 1) % this.stats.unlockedWeapons.length];
    }
    const info = WEAPONS_CATALOG[this.stats.activeWeapon];
    if (this.playerRig) {
      void swapRigWeapon(this.playerRig, info.weaponModelPath);
    }
    soundFX.playCipherBlip();
    this.callbacks.onCipherComms('REBIND', `Weapon equipped: ${info.name}.`);
    this.callbacks.onStatsChange({ ...this.stats });
  }

  public runTrainingDrill(drillId: TrainingDrillDef['id']): boolean {
    const drill = TRAINING_DRILLS.find((d) => d.id === drillId);
    if (!drill) return false;
    if (this.drillCooldown > 0) {
      this.callbacks.onCipherComms(
        'SCOUT',
        `Training rig cooling down (${Math.ceil(this.drillCooldown)}s remaining).`,
      );
      return false;
    }
    if (this.stats.energy < drill.energyCost) {
      this.callbacks.onCipherComms('REBIND', `Need ${drill.energyCost} Sleeve Energy to begin ${drill.name}.`);
      return false;
    }

    this.stats.energy = Math.max(0, this.stats.energy - drill.energyCost);
    this.drillCooldown = drill.cooldownSeconds;

    if (drill.id === 'sparring') {
      this.stats.attack += 2;
      this.awardXp(45);
    } else if (drill.id === 'target-range') {
      this.stats.maxEnergy += 5;
      this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + 10);
      this.awardXp(40);
    } else {
      this.stats.maxHp += 5;
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 15);
      this.stats.contamination = Math.max(0, this.stats.contamination - 40);
      this.awardXp(50);
    }

    soundFX.playLevelUp();
    this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 1.3), 0xfacc15, 18);
    this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 2.0), 'DRILL COMPLETE!', '#facc15');
    this.callbacks.onCipherComms('SCOUT', `${drill.name} completed (${drill.rewardLabel}).`);
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  private syncControllerSpeed(): void {
    const diseaseMult = this.stats.disease === 'chill-fever' ? 0.78 : 1;
    if (this.mountedMount) {
      // Mount traversal replaces on-foot speeds wholesale: cruise/boost
      // from the catalogue, handling as turn smoothing + velocity damping.
      // Disease still slows the rider's mount; the stamina-surge consumable
      // is an on-foot effect and does not stack onto a mount.
      this.controller.movementSpeed = this.mountedMount.cruiseSpeed * diseaseMult;
      this.controller.sprintSpeed = this.mountedMount.boostSpeed * diseaseMult;
      this.controller.turnSmoothing = turnSmoothingFor(this.mountedMount);
      this.controller.accelDamp = accelDampFor(this.mountedMount);
      return;
    }
    const surgeMult = this.stats.staminaBoostTimer > 0 ? 1.25 : 1;
    this.controller.movementSpeed = (5.5 + this.stats.speedBonus) * diseaseMult * surgeMult;
    this.controller.sprintSpeed = (8.8 + this.stats.speedBonus * 1.25) * diseaseMult * surgeMult;
    this.controller.turnSmoothing = 0.1;
    this.controller.accelDamp = 0;
  }

  public saveStoryProgress(): void {
    try {
      const save: StorySaveData = {
        level: this.stats.level,
        xp: this.stats.xp,
        nextLevelXp: this.stats.nextLevelXp,
        hp: this.stats.hp,
        maxHp: this.stats.maxHp,
        energy: this.stats.energy,
        maxEnergy: this.stats.maxEnergy,
        stamina: this.stats.stamina,
        maxStamina: this.stats.maxStamina,
        batteryCharge: this.stats.batteryCharge,
        coins: this.stats.coins,
        attack: this.stats.attack,
        defense: this.stats.defense,
        speedBonus: this.stats.speedBonus,
        medPacks: this.stats.medPacks,
        traumaKits: this.stats.traumaKits,
        staminaBoosts: this.stats.staminaBoosts,
        energyCells: this.stats.energyCells,
        antidotes: this.stats.antidotes,
        materials: { ...this.stats.materials },
        skillPoints: this.stats.skillPoints,
        unlockedSkills: this.stats.unlockedSkills,
        unlockedModules: this.stats.unlockedModules,
        equippedModules: this.stats.equippedModules,
        activeWeapon: this.stats.activeWeapon,
        unlockedWeapons: this.stats.unlockedWeapons,
        ownedUpgrades: this.stats.ownedUpgrades,
        pylonsActivated: this.stats.pylonsActivated,
        defeatedCount: this.stats.defeatedCount,
        bossDefeated: this.stats.bossDefeated,
        wallRunDistance: this.stats.wallRunDistance,
        towerStabilized: this.stats.towerStabilized,
        activeDomain: this.stats.activeDomain,
        position: {
          x: this.controller.position.x,
          y: this.controller.position.y,
          z: this.controller.position.z,
        },
        prestigeTier: this.prestigeTier,
      };
      localStorage.setItem(STORY_SAVE_STORAGE_KEY, JSON.stringify(save));
      soundFX.playCoin();
      this.callbacks.onCipherComms('REBIND', 'Story checkpoint saved to local storage.');
    } catch {
      // Ignore
    }
  }

  public loadStoryProgress(silent = false): boolean {
    try {
      const raw = localStorage.getItem(STORY_SAVE_STORAGE_KEY);
      if (!raw) return false;
      const save = JSON.parse(raw) as Partial<StorySaveData>;
      if (typeof save.level !== 'number' || !Number.isFinite(save.level)) return false;
      // Corrupt-safe field guards: unknown ids / non-finite numbers in a
      // hand-edited or truncated save are dropped, never trusted.
      const finiteOr = (v: unknown, fallback: number) =>
        (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
      const knownIds = <T extends string>(v: unknown, known: readonly T[]): T[] =>
        (Array.isArray(v) ? v.filter((id): id is T => known.includes(id as T)) : []);

      this.stats.level = Math.max(1, Math.floor(save.level));
      this.stats.xp = Math.max(0, finiteOr(save.xp, 0));
      this.stats.nextLevelXp = Math.max(1, finiteOr(save.nextLevelXp, 100));
      this.stats.maxHp = Math.max(1, finiteOr(save.maxHp, 100));
      this.stats.hp = Math.min(this.stats.maxHp, Math.max(0, finiteOr(save.hp, this.stats.maxHp)));
      this.stats.maxEnergy = Math.max(1, finiteOr(save.maxEnergy, 100));
      this.stats.energy = Math.min(this.stats.maxEnergy, Math.max(0, finiteOr(save.energy, this.stats.maxEnergy)));
      this.stats.maxStamina = Math.max(1, finiteOr(save.maxStamina, 100));
      this.stats.stamina = Math.min(this.stats.maxStamina, Math.max(0, finiteOr(save.stamina, 100)));
      this.stats.batteryCharge = Math.min(100, Math.max(0, finiteOr(save.batteryCharge, 100)));
      this.stats.coins = Math.max(0, finiteOr(save.coins, 0));
      this.stats.attack = Math.max(0, finiteOr(save.attack, 18));
      this.stats.defense = Math.max(0, finiteOr(save.defense, 4));
      this.stats.speedBonus = Math.max(0, finiteOr(save.speedBonus, 0));
      this.stats.medPacks = Math.max(0, finiteOr(save.medPacks, 1));
      this.stats.traumaKits = Math.max(0, finiteOr(save.traumaKits, 1));
      this.stats.staminaBoosts = Math.max(0, finiteOr(save.staminaBoosts, 1));
      this.stats.energyCells = Math.max(0, finiteOr(save.energyCells, 1));
      this.stats.antidotes = Math.max(0, finiteOr(save.antidotes, 1));
      this.stats.materials = sanitiseMaterials(save.materials);
      this.stats.skillPoints = Math.max(0, finiteOr(save.skillPoints, 1));
      this.stats.unlockedSkills = knownIds(save.unlockedSkills, SKILL_TREE.map((s) => s.id));
      this.stats.unlockedModules = knownIds(save.unlockedModules, Object.keys(MODULES_CATALOG) as ModuleId[]);
      this.stats.equippedModules = knownIds(save.equippedModules, this.stats.unlockedModules);
      const loadedWeapons = knownIds(save.unlockedWeapons, Object.keys(WEAPONS_CATALOG) as WeaponId[]);
      this.stats.unlockedWeapons = loadedWeapons.length > 0 ? loadedWeapons : ['pulse-blaster'];
      this.stats.activeWeapon = save.activeWeapon && this.stats.unlockedWeapons.includes(save.activeWeapon)
        ? save.activeWeapon
        : 'pulse-blaster';
      if (this.playerRig) {
        void swapRigWeapon(this.playerRig, WEAPONS_CATALOG[this.stats.activeWeapon].weaponModelPath);
      }
      this.controller.allowDoubleJump = this.stats.unlockedSkills.includes('double-jump');
      this.stats.ownedUpgrades = knownIds(save.ownedUpgrades, SHOP_ITEMS.map((i) => i.id));
      // Only the four elemental domains can ever be activated pylons.
      this.stats.pylonsActivated = knownIds(save.pylonsActivated, ['wind', 'water', 'earth', 'fire'] as ElementDomain[]);
      this.stats.defeatedCount = Math.max(0, finiteOr(save.defeatedCount, 0));
      this.stats.bossDefeated = Boolean(save.bossDefeated);
      this.stats.wallRunDistance = Math.max(0, finiteOr(save.wallRunDistance, 0));
      this.stats.towerStabilized = Boolean(save.towerStabilized);
      // Prestige migration: old saves have no prestigeTier (tier 0); a
      // corrupt value clamps to 0. The tier never moves backwards on load,
      // so loading an older checkpoint cannot undo a prestige.
      this.prestigeTier = Math.max(
        this.prestigeTier,
        loadPrestige().tier,
        clampPrestigeTier(save.prestigeTier),
      );
      this.applyEnemyScaling();
      this.syncControllerSpeed();

      if (this.world) {
        for (const p of this.world.pylons) {
          p.activated = this.stats.pylonsActivated.includes(p.domain);
          (p.crystal.material as THREE.MeshStandardMaterial).emissiveIntensity = p.activated ? 1.8 : 0.45;
          (p.ring.material as THREE.MeshStandardMaterial).emissiveIntensity = p.activated ? 1.5 : 0.4;
        }
      }

      if (save.activeDomain && DOMAINS[save.activeDomain]) {
        this.stats.activeDomain = save.activeDomain;
        if (this.playerRig) setRigDomainColor(this.playerRig, save.activeDomain);
      }
      if (
        save.position
        && Number.isFinite(save.position.x)
        && Number.isFinite(save.position.y)
        && Number.isFinite(save.position.z)
      ) {
        this.controller.reset(save.position.x, save.position.y, save.position.z, Math.PI);
      }
      // Loading a checkpoint teleports the rider; the mount does not follow.
      this.dismountMount('checkpoint loaded', false);
      this.syncMountStats();
      this.emitMissions();
      this.callbacks.onStatsChange({ ...this.stats });
      if (!silent) {
        soundFX.playCipherBlip();
        this.callbacks.onCipherComms('REBIND', `Checkpoint loaded (Level ${this.stats.level}).`);
      }
      return true;
    } catch {
      return false;
    }
  }

  public resetStoryProgress(): void {
    try {
      localStorage.removeItem(STORY_SAVE_STORAGE_KEY);
    } catch {
      // Ignore
    }
    this.exitVehicle();
    // Banked mount unlocks/selection live in their own slot and are NOT
    // cleared by a story reset; only the live ride ends.
    this.dismountMount('story reset', false);
    this.stats = {
      hp: 100,
      maxHp: 100,
      energy: 100,
      maxEnergy: 100,
      stamina: 100,
      maxStamina: 100,
      staminaBoostTimer: 0,
      batteryCharge: 100,
      xp: 0,
      level: 1,
      nextLevelXp: 100,
      skillPoints: 1,
      unlockedSkills: [],
      unlockedModules: [],
      equippedModules: [],
      activeWeapon: 'pulse-blaster',
      unlockedWeapons: ['pulse-blaster'],
      wantedLevel: 0,
      coins: 0,
      attack: 18,
      defense: 4,
      speedBonus: 0,
      medPacks: 1,
      traumaKits: 1,
      staminaBoosts: 1,
      energyCells: 1,
      antidotes: 1,
      materials: { ...STARTER_MATERIALS },
      disease: 'none',
      contamination: 0,
      immunityTimer: 0,
      zoneId: 'sanctuary',
      weather: this.weather,
      dashCooldown: 0,
      kickCooldown: 0,
      slamCooldown: 0,
      overdriveCooldown: 0,
      coverCooldown: 0,
      ownedUpgrades: [],
      pylonsActivated: [],
      defeatedCount: 0,
      bossDefeated: false,
      wallRunDistance: 0,
      towerStabilized: false,
      activeDomain: 'wind',
      unlockedDomains: ['wind', 'water', 'earth', 'fire', 'cipher'],
      isWallRunning: false,
      isClimbing: false,
      isLedgeHanging: false,
      isGliding: false,
      isSliding: false,
      isGrounded: true,
      inVehicle: false,
      vehicleName: null,
      mountedId: null,
      mountName: null,
      mountStamina: 0,
      mountStaminaMax: 0,
      cameraMode: 'third-person',
    };
    this.heatScore = 0;
    this.controller.allowDoubleJump = false;
    this.syncControllerSpeed();
    this.syncMountStats();
    this.towerStabilizeAnnounced = false;
    this.wallRunNotified = false;
    this.controller.reset(0, 0, 16, Math.PI);
    if (this.playerRig) {
      setRigDomainColor(this.playerRig, 'wind');
      void swapRigWeapon(this.playerRig, WEAPONS_CATALOG['pulse-blaster'].weaponModelPath);
    }
    // Prestige tier, bests, achievements and cosmetics live in their own
    // slots and are deliberately NOT cleared by a story reset (same as the
    // Arena Ladder / Boss Rush records). Enemies stay prestige-scaled.
    this.resetStoryWorldObjects();
    this.emitMissions();
    this.callbacks.onStatsChange({ ...this.stats });
    this.callbacks.onCipherComms('CIPHER', 'Story state reset to Book One entry.');
  }

  /** Coins/pylons/crates back to untouched; enemies revived at home with
   *  full (prestige-scaled) HP. Shared by story reset and New Game+. */
  private resetStoryWorldObjects(): void {
    if (!this.world) return;
    for (const c of this.world.coins) {
      if (c.isDrop) this.world.storyGroup.remove(c.mesh);
      else {
        c.collected = false;
        c.mesh.visible = true;
      }
    }
    this.world.coins = this.world.coins.filter((c) => !c.isDrop);
    for (const p of this.world.pylons) {
      p.activated = false;
      (p.crystal.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.45;
      (p.ring.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.4;
    }
    for (const cr of this.world.crates) {
      cr.opened = false;
      (cr.ringMesh.material as THREE.MeshStandardMaterial).color.setHex(0x38bdf8);
      (cr.ringMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x0284c7);
    }
    for (const enemy of this.world.enemies) {
      enemy.alive = true;
      enemy.hp = enemy.maxHp;
      enemy.attackCooldown = 0;
      enemy.hitFlash = 0;
      enemy.respawnTimer = 0;
      enemy.position.copy(enemy.homePosition);
      enemy.mesh.position.copy(enemy.homePosition);
      enemy.mesh.visible = true;
      enemy.hpBarFill.scale.x = 1;
      enemy.hpBarFill.position.x = 0;
    }
  }

  public getPrestigeTier(): number {
    return this.prestigeTier;
  }

  /**
   * Recompute every story enemy from its base stats at the current
   * prestige tier and difficulty (multiplicative). Idempotent: scaling
   * always starts from base values, so switching difficulty or loading a
   * save never compounds. Live enemies keep their HP ratio unless
   * fullHeal is set (NG+ start / first build).
   */
  private applyEnemyScaling(fullHeal = false): void {
    if (!this.world) return;
    for (const enemy of this.world.enemies) {
      const ratio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
      const scaled = applyDifficultyToEnemyStats(
        scaleEnemyStats(
          { maxHp: enemy.baseMaxHp, attackPower: enemy.baseAttackPower, speed: enemy.baseSpeed },
          this.prestigeTier,
        ),
        this.difficulty,
      );
      enemy.maxHp = scaled.maxHp;
      enemy.attackPower = scaled.attackPower;
      enemy.speed = scaled.speed;
      enemy.hp = fullHeal || !enemy.alive
        ? enemy.maxHp
        : Math.min(enemy.maxHp, Math.max(1, Math.round(ratio * enemy.maxHp)));
      const hpRatio = Math.max(0.01, enemy.hp / enemy.maxHp);
      enemy.hpBarFill.scale.x = hpRatio;
      enemy.hpBarFill.position.x = -(1 - hpRatio) * (enemy.isBoss ? 0.96 : 0.56);
    }
  }

  /**
   * Start New Game+ at the next prestige tier. Refused (returns false,
   * nothing changes) until Book One is finished — Warden defeated and
   * Tower 01 stabilised — or at the tier cap. Chapter progress resets;
   * level/skills/modules/weapons/upgrades/currency and the chosen
   * character's cosmetics carry over, and story enemies get harder.
   * Achievements/bests carry via the prestige record the caller banks.
   */
  public startNewGamePlus(config?: CharacterConfig): boolean {
    const eligibility = prestigeEligibility(this.stats, this.prestigeTier);
    if (!eligibility.eligible) {
      this.callbacks.onCipherComms(
        'REBIND',
        `New Game+ locked: ${eligibility.missing.join('; ')}.`,
      );
      return false;
    }
    this.prestigeTier += 1;
    this.exitVehicle();
    this.dismountMount('new game plus', false);

    // Chapter progress resets; the build carries.
    this.stats.hp = this.stats.maxHp;
    this.stats.energy = this.stats.maxEnergy;
    this.stats.stamina = this.stats.maxStamina;
    this.stats.staminaBoostTimer = 0;
    this.stats.batteryCharge = 100;
    this.stats.wantedLevel = 0;
    this.stats.disease = 'none';
    this.stats.contamination = 0;
    this.stats.immunityTimer = 0;
    this.stats.zoneId = 'sanctuary';
    this.stats.dashCooldown = 0;
    this.stats.kickCooldown = 0;
    this.stats.slamCooldown = 0;
    this.stats.overdriveCooldown = 0;
    this.stats.coverCooldown = 0;
    this.stats.pylonsActivated = [];
    this.stats.defeatedCount = 0;
    this.stats.bossDefeated = false;
    this.stats.wallRunDistance = 0;
    this.stats.towerStabilized = false;
    this.heatScore = 0;
    this.towerStabilizeAnnounced = false;
    this.wallRunNotified = false;
    this.controller.reset(0, 0, 16, Math.PI);

    if (config) {
      // Canon guard: a legacy 'cipher' sleeve deploys attuned to Wind;
      // Cipher is a distinct ally, not a selectable domain.
      const domain: ElementDomain = config.sleeveDomain === 'cipher' ? 'wind' : config.sleeveDomain;
      this.stats.activeDomain = domain;
      void this.rebuildPlayerRig({ ...config, sleeveDomain: domain });
    } else if (this.playerRig) {
      setRigDomainColor(this.playerRig, this.stats.activeDomain);
    }

    this.applyEnemyScaling(true);
    this.resetStoryWorldObjects();
    this.syncControllerSpeed();
    this.setMode('story');
    this.emitMissions();
    this.callbacks.onStatsChange({ ...this.stats });
    // Checkpoint immediately (mirrors the new tier into the story save),
    // then announce NG+ last so it is the line the player reads.
    this.saveStoryProgress();
    soundFX.playLevelUp();
    this.callbacks.onCipherComms(
      'CIPHER',
      `New Game+${this.prestigeTier} begun. ${prestigeScaling(this.prestigeTier).label} `
      + 'Your build, cosmetics, achievements and bests carried over; Book One starts again.',
    );
    return true;
  }

  /**
   * Stage a story/NPC dialogue scene camera, or clear it (null).
   * While staged, story gameplay/AI/weather freeze and the camera
   * damps to the shot (instant under reduced motion); FOV restores
   * to 60 on clear. Presentation only: no stats/quests/saves change.
   */
  public setStorySceneCamera(shot: StoryCameraShot | null, reducedMotion = false): void {
    this.storySceneShot = shot;
    this.storySceneReducedMotion = reducedMotion;
    if (!shot && Math.abs(this.camera.fov - 60) > 0.01) {
      this.camera.fov = 60;
      this.camera.updateProjectionMatrix();
    }
  }

  public setMode(nextMode: GameMode): void {
    if (nextMode !== 'story') this.setStorySceneCamera(null);
    // Mounts are story traversal only: arena/fighting/boss-rush/raid,
    // menu and customizer all auto-dismount.
    if (nextMode !== 'story') this.dismountMount('mode change', false);
    this.mode = nextMode;
    this.clearTouchInput();
    this.matchToken += 1;
    this.clearProjectiles();
    // Any mode switch ends recording/playback/ghost; a new match or replay
    // started afterwards re-creates what it needs.
    this.playback = null;
    this.recorder = null;
    this.clearGhostRacer();

    if (this.world) {
      this.world.storyGroup.visible = nextMode === 'menu' || nextMode === 'story';
      this.world.fightingGroup.visible = nextMode === 'fighting' || nextMode === 'arena' || nextMode === 'boss-rush' || nextMode === 'raid';
    }
    if (this.playerRig) {
      this.playerRig.root.visible =
        nextMode === 'menu' ||
        (nextMode === 'story' && this.stats.cameraMode !== 'first-person');
    }
    this.playerShadow.visible = nextMode === 'menu' || nextMode === 'story';
    this.cipherCompanionOrb.visible = nextMode === 'story';
    this.customPreviewGroup.visible = nextMode === 'customizer';

    if (this.fighter1Rig) this.fighter1Rig.root.visible = nextMode === 'fighting' || nextMode === 'arena' || nextMode === 'boss-rush' || nextMode === 'raid';
    if (this.fighter2Rig) this.fighter2Rig.root.visible = nextMode === 'fighting' || nextMode === 'arena' || nextMode === 'boss-rush' || nextMode === 'raid';

    if (nextMode === 'story') {
      if (this.controller.position.length() < 0.1) {
        this.controller.reset(0, 0, 16, Math.PI);
      }
    } else if (nextMode === 'fighting' || nextMode === 'arena') {
      this.fightState.phase = 'select';
      this.callbacks.onFightingChange({ ...this.fightState });
    }
  }

  public setPaused(next: boolean): void {
    if (this.paused === next) return;
    this.paused = next;
    if (next) {
      this.pauseStartedMs = performance.now();
      this.keys = {};
      this.clearTouchInput();
      this.isDraggingCamera = false;
    } else {
      this.elapsedOffsetSec += (performance.now() - this.pauseStartedMs) / 1000;
      this.clock.getDelta(); // swallow the paused span
    }
  }

  public isPaused(): boolean { return this.paused; }

  /** Analogue touch joystick; (0,0) on release. */
  public setTouchMove(x: number, z: number): void {
    const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0);
    this.touchMove = { x: clamp(x), z: clamp(z) };
  }

  public setTouchHeld(held: 'sprint' | 'block', down: boolean): void {
    if (held === 'sprint') this.touchSprint = down;
    else this.touchBlock = down;
  }

  public clearTouchInput(): void {
    this.touchMove = { x: 0, z: 0 };
    this.touchSprint = false;
    this.touchBlock = false;
  }

  /** Camera swipe (touch drag on empty screen); same feel as mouse drag. */
  public rotateCameraBy(dx: number, dy: number): void {
    if (this.paused) return;
    if (this.mode === 'story') {
      const sens = 0.0055 * this.controller.cameraSensitivity;
      this.controller.cameraYaw -= dx * sens;
      this.controller.cameraPitch = THREE.MathUtils.clamp(
        this.controller.cameraPitch + dy * sens * 0.75, -0.25, 1.05);
    } else if (this.mode === 'customizer') {
      this.customPreviewYaw += dx * 0.01;
    }
  }

  /** Pinch zoom: positive delta zooms out (camera distance grows). */
  public zoomCameraBy(delta: number): void {
    if (this.paused || !Number.isFinite(delta)) return;
    if (this.mode === 'story' && this.stats.cameraMode === 'third-person') {
      this.controller.cameraDistance = THREE.MathUtils.clamp(
        this.controller.cameraDistance + delta, 3.5, 11.0);
    } else if (this.mode === 'customizer') {
      this.customPreviewZoom = THREE.MathUtils.clamp(
        this.customPreviewZoom + delta, 2.4, 5.8);
    }
  }

  public setDomain(domain: ElementDomain): void {
    // Canon guard: Wind/Water/Earth/Fire are the selectable domains. Cipher
    // is a distinct ally, not a domain, so she can never be selected as one
    // (her DOMAINS entry is only her identity/palette record).
    if (domain === 'cipher') return;
    this.stats.activeDomain = domain;
    if (this.playerRig) {
      setRigDomainColor(this.playerRig, domain);
    }
    soundFX.playCipherBlip();
    this.callbacks.onStatsChange({ ...this.stats });
  }

  public toggleCameraPerspective(): void {
    const order: PlayerStats['cameraMode'][] = ['third-person', 'first-person', 'top-down-25d'];
    const idx = order.indexOf(this.stats.cameraMode);
    this.stats.cameraMode = order[(idx + 1) % order.length];
    if (this.playerRig) {
      this.playerRig.root.visible =
        this.mode === 'story' ? this.stats.cameraMode !== 'first-person' : true;
    }
    this.callbacks.onStatsChange({ ...this.stats });
  }

  private ensureParty(): void {
    if (this.party.members.length || !this.world) return;
    const roster = this.world.npcs.map((n) => ({ id: n.id, name: n.name, role: n.role }));
    try { this.party = deserializeParty(localStorage.getItem('five-sleeves.party.v1'), roster); }
    catch { this.party = createParty(roster); }
    this.callbacks.onPartyChange?.(this.party);
  }
  public issuePartyCommand(command: PartyCommand, scope: 'selected' | 'all' = 'all'): void {
    this.ensureParty();
    const { state, ack } = issueCommand(this.party, command, scope);
    this.party = state;
    this.persistParty();
    this.callbacks.onPartyChange?.(state);
    // In a raid fight the order is also a real tactic (volley / patch /
    // guard / energy on a shared cooldown — see raid.ts raidPartyEffect).
    const tactic = this.applyRaidPartyTactic(command);
    this.callbacks.onCipherComms(
      'CIPHER',
      `Party order acknowledged — ${ack} (${partyCommandLabel(command)})${tactic ? ` ${tactic}` : ''}`,
    );
  }

  /**
   * Apply one party order as a raid tactic. Returns the player-facing
   * outcome line, or null outside a live raid phase. Free is a stance
   * order and never consumes the shared tactical cooldown.
   */
  private applyRaidPartyTactic(command: PartyCommand): string | null {
    if (this.mode !== 'fighting' || this.fightState.vsMode !== 'raid'
      || this.fightState.phase !== 'fight' || this.playback) return null;
    const effect = raidPartyEffect(
      command,
      this.party.members.map((m) => m.role),
      this.difficulty,
    );
    if (effect.kind === 'none') {
      this.setFightCallout('PARTY: FREE');
      this.callbacks.onFightingChange({ ...this.fightState });
      return effect.label;
    }
    const now = Date.now();
    if (now < this.raidPartyCooldownUntilMs) {
      const wait = Math.ceil((this.raidPartyCooldownUntilMs - now) / 1000);
      this.setFightCallout(`PARTY TACTICS RECHARGING — ${wait}s`);
      this.callbacks.onFightingChange({ ...this.fightState });
      return `Party tactics recharging (${wait}s) — order noted, no effect yet.`;
    }
    this.raidPartyCooldownUntilMs = now + effect.cooldownSeconds * 1000;
    switch (effect.kind) {
      case 'damage':
        this.applyFightDamage('p2', effect.amount, true, 1);
        break;
      case 'heal':
      case 'heal-energy':
        this.fightState.p1Hp = Math.min(100, this.fightState.p1Hp + effect.amount);
        this.fightState.p1Energy = Math.min(100, this.fightState.p1Energy + effect.energyAmount);
        break;
      case 'guard':
        this.raidGuardUntilMs = now + effect.amount * 1000;
        break;
      case 'energy':
        this.fightState.p1Energy = Math.min(100, this.fightState.p1Energy + effect.amount);
        break;
      default:
        break;
    }
    if (this.fightState.phase === 'fight') {
      this.setFightCallout(`PARTY: ${effect.label.toUpperCase()}`);
      this.callbacks.onFightingChange({ ...this.fightState });
    }
    soundFX.playCipherBlip();
    return `${effect.label}. Tactics recharge in ${effect.cooldownSeconds}s.`;
  }
  public cyclePartySelection(): void {
    this.ensureParty();
    this.party = cycleSelection(this.party);
    this.persistParty();
    this.callbacks.onPartyChange?.(this.party);
  }
  public selectPartyMember(id: string): void {
    this.ensureParty();
    this.party = selectMember(this.party, id);
    this.persistParty();
    this.callbacks.onPartyChange?.(this.party);
  }
  private persistParty(): void {
    try { localStorage.setItem('five-sleeves.party.v1', serializeParty(this.party)); } catch { /* private mode */ }
  }
  public getParty(): PartyState { this.ensureParty(); return this.party; }

  public triggerAction(
    action:
      | 'melee'
      | 'cast'
      | 'blaster'
      | 'throw'
      | 'super'
      | 'launcher'
      | 'dash'
      | 'kick'
      | 'slam'
      | 'overdrive'
      | 'cover'
      | 'glide'
      | 'slide'
      | 'drop'
      | 'interact'
      | 'jump',
  ): void {
    if (this.paused) return;
    if (this.mode === 'story') {
      if (action === 'jump') this.jumpQueued = true;
      if (action === 'glide') this.glideQueued = true;
      if (action === 'slide') this.slideQueued = true;
      if (action === 'drop') this.dropQueued = true;
      if (action === 'melee') this.performStoryMelee();
      if (action === 'cast') this.performStoryCast();
      if (action === 'blaster') this.performStoryBlaster();
      if (action === 'dash') this.performPhantomDash();
      if (action === 'kick') this.performHurricaneKick();
      if (action === 'slam') this.performSeismicSlam();
      if (action === 'overdrive') this.performFiveSleevesOverdrive();
      if (action === 'cover') this.deployHardlightCover();
      if (action === 'interact') this.performStoryInteract();
    } else if (this.mode === 'fighting' && this.fightState.phase === 'fight' && !this.playback) {
      if (action === 'melee') this.performFightAttack('p1', 'light');
      if (action === 'cast') this.performFightAttack('p1', 'heavy');
      if (action === 'blaster') this.performFightAttack('p1', 'special');
      if (action === 'throw') this.performFightAttack('p1', 'throw');
      if (action === 'super') this.performFightAttack('p1', 'super');
      if (action === 'launcher') this.performFightAttack('p1', 'launcher');
      if (action === 'jump' && this.fighter1Pos.y <= 0.02) {
        this.fighter1Vel.y = 10.5;
        this.recorder?.noteAction(INPUT_BITS.jump);
        soundFX.playJump();
      }
    }
  }

  public async startFightMatch(
    p1Config: CharacterConfig,
    opponentId: string,
    vsMode: FightVsMode = 'ai',
    stageId?: FightingStageId,
    arcadeStage = 1,
    options?: FightMatchOptions,
  ): Promise<void> {
    const clampOpt = (v: number | undefined, fallback: number, min: number, max: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    this.raidPartyCooldownUntilMs = 0;
    this.raidGuardUntilMs = 0;
    this.fightOptions = {
      p2MaxHp: Math.round(100 * clampOpt(options?.p2HpMultiplier, 1, 0.5, 2.5)),
      p2DamageMultiplier: clampOpt(options?.p2DamageMultiplier, 1, 0.5, 2),
      timerSeconds: Math.round(clampOpt(options?.timerSeconds, 60, 20, 99)),
      p1StartEnergy: Math.round(clampOpt(options?.p1StartEnergy, 40, 0, 100)),
      aiAggroBonus: clampOpt(options?.aiAggroBonus, 0, 0, 0.2),
    };
    const token = ++this.matchToken;
    this.arcadeP1Config = p1Config;
    const resolvedOpponentId =
      vsMode === 'arcade' ? ARCADE_LADDER_IDS[Math.min(arcadeStage - 1, ARCADE_LADDER_IDS.length - 1)] : opponentId;
    const opp = FIGHTER_ROSTER.find((f) => f.id === resolvedOpponentId) || FIGHTER_ROSTER[2];

    if (stageId) {
      this.setFightingStage(stageId);
    }

    if (this.fighter1Rig) this.scene.remove(this.fighter1Rig.root);
    if (this.fighter2Rig) this.scene.remove(this.fighter2Rig.root);

    this.fighter1Rig = await buildCharacterFromConfig(p1Config);
    this.fighter2Rig = await buildCharacterFromConfig({
      id: opp.id,
      name: opp.name,
      isAjaye: Boolean(opp.isAjaye),
      bodyModel: opp.bodyModel,
      hairModel: opp.hairModel ?? 'none',
      weaponModel: opp.weaponModel,
      sleeveDomain: opp.domain,
      outfitColor: opp.accentColor,
      skinTone: '#8d5524',
    });

    if (this.disposed || this.matchToken !== token) return;

    // Player-side wardrobe only; the opponent keeps their own look.
    applyWardrobeToRig(this.fighter1Rig, this.wardrobeVisualState);
    this.scene.add(this.fighter1Rig.root, this.fighter2Rig.root);

    const isTraining = vsMode === 'training';
    const readyBanner =
      options?.bannerLabel ??
      (vsMode === 'arcade'
        ? `STAGE ${arcadeStage}/${ARCADE_LADDER_IDS.length} — VS ${opp.name.toUpperCase()}`
        : isTraining
          ? 'TRAINING DOJO — FREE PRACTICE'
          : 'ROUND 1 — READY');

    this.fightState = {
      phase: 'intro',
      vsMode,
      stageId: stageId ?? this.fightState.stageId,
      arcadeStage,
      arcadeTotalStages: options?.totalStages ?? ARCADE_LADDER_IDS.length,
      round: 1,
      maxRounds: 3,
      timer: isTraining ? 99 : this.fightOptions.timerSeconds,
      bannerText: readyBanner,
      calloutText: '',
      p1Name: p1Config.name,
      p1Hp: 100,
      p1MaxHp: 100,
      p1Energy: isTraining ? 100 : this.fightOptions.p1StartEnergy,
      p1Wins: 0,
      p1Combo: 0,
      p1Domain: p1Config.sleeveDomain,
      p2Id: opp.id,
      p2Name: opp.name,
      p2Hp: this.fightOptions.p2MaxHp,
      p2MaxHp: this.fightOptions.p2MaxHp,
      p2Energy: isTraining ? 100 : 40,
      p2Wins: 0,
      p2Combo: 0,
      p2Domain: opp.domain,
      winner: null,
    };

    this.resetFightRoundPositions();
    // Replay recording: fresh seed drives every CPU decision this match, so
    // seed + input log + context reproduce the AI; ghost frames (10 Hz) are
    // the authoritative playback. Training/local-2P are not recorded.
    this.playback = null;
    this.fightSeed = newMatchSeed();
    this.fightRng = createSeededRng(this.fightSeed);
    this.recorder = RECORDABLE_VS_MODES.includes(vsMode)
      ? new MatchRecorder(this.fightSeed, {
        vsMode,
        stageId: this.fightState.stageId,
        opponentId: opp.id,
        opponentName: opp.name,
        stageIndex: arcadeStage,
        difficulty: this.difficulty,
        modifiers: {
          p2HpMultiplier: this.fightOptions.p2MaxHp / 100,
          p2DamageMultiplier: this.fightOptions.p2DamageMultiplier,
          timerSeconds: this.fightOptions.timerSeconds,
          p1StartEnergy: this.fightOptions.p1StartEnergy,
          aiAggroBonus: this.fightOptions.aiAggroBonus,
        },
      }, p1Config)
      : null;
    void this.spawnGhostRacer(token);
    soundFX.playRoundChime();
    this.callbacks.onFightingChange({ ...this.fightState });

    setTimeout(() => {
      if (this.disposed || this.matchToken !== token) return;
      if (this.mode === 'fighting' && this.fightState.phase === 'intro') {
        this.fightState.phase = 'fight';
        this.fightState.bannerText = isTraining ? '' : 'FIGHT!';
        this.callbacks.onFightingChange({ ...this.fightState });
        if (!isTraining) {
          setTimeout(() => {
            if (this.disposed || this.matchToken !== token) return;
            if (this.fightState.phase === 'fight') {
              this.fightState.bannerText = '';
              this.callbacks.onFightingChange({ ...this.fightState });
            }
          }, 900);
        }
      }
    }, 1100);
  }

  private resetFightRoundPositions(): void {
    this.fighter1Pos.set(-4.2, 0, 0);
    this.fighter2Pos.set(4.2, 0, 0);
    this.fighter1Vel.set(0, 0, 0);
    this.fighter2Vel.set(0, 0, 0);
    this.f1Facing = 1;
    this.f2Facing = -1;
    this.f1AttackTimer = 0;
    this.f2AttackTimer = 0;
    this.f1Blocking = false;
    this.f2Blocking = false;
    this.clearProjectiles();
  }

  /** Queue a ghost to race beside the player in the next match (or null). */
  public setPendingGhost(replay: MatchReplay | null): void {
    this.pendingGhost = replay;
  }

  private clearGhostRacer(): void {
    if (this.ghostRig) {
      this.scene.remove(this.ghostRig.root);
      this.ghostRig.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.material && !Array.isArray(mesh.material)) mesh.material.dispose();
      });
      this.ghostRig = null;
    }
    this.ghostReplay = null;
    this.ghostClockMs = 0;
  }

  private async spawnGhostRacer(token: number): Promise<void> {
    this.clearGhostRacer();
    const ghost = this.pendingGhost;
    this.pendingGhost = null;
    if (!ghost || this.playback) return;
    const rig = await buildCharacterFromConfig(ghost.player);
    if (this.disposed || this.matchToken !== token || this.mode !== 'fighting') return;
    // Translucent cyan hologram, offset behind the fight plane: display
    // only, no collision, no damage, never blocks the real fighters.
    rig.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const cloned = mats.map((m) => {
        const c = (m as THREE.MeshStandardMaterial).clone();
        c.transparent = true;
        c.opacity = 0.38;
        if ('emissive' in c) { c.emissive = new THREE.Color(0x155e75); c.emissiveIntensity = 0.9; }
        c.depthWrite = false;
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
    });
    if (rig.sleeveGlowLight) rig.sleeveGlowLight.intensity = 0;
    rig.root.position.set(ghost.ghostFrames[0][1], ghost.ghostFrames[0][2], -1.5);
    this.scene.add(rig.root);
    this.ghostRig = rig;
    this.ghostReplay = ghost;
    this.ghostClockMs = 0;
  }

  private sealRecorder(winner: 'p1' | 'p2'): void {
    if (!this.recorder) return;
    const replay = this.recorder.finish({
      winner,
      p1Wins: this.fightState.p1Wins,
      p2Wins: this.fightState.p2Wins,
      p1Hp: Math.max(0, Math.round(this.fightState.p1Hp)),
      p2Hp: Math.max(0, Math.round(this.fightState.p2Hp)),
      p2MaxHp: this.fightState.p2MaxHp,
      bestCombo: this.recorder.bestCombo,
    });
    this.recorder = null;
    if (replay) this.callbacks.onReplayRecorded?.(replay);
  }

  /**
   * Watch a saved replay: ghost-frame playback in the arena. Input, AI and
   * damage are disabled; the recorded frames are authoritative, so what
   * plays is exactly what happened. Exit via setMode()/stopReplayPlayback().
   */
  public async startReplayPlayback(replay: MatchReplay): Promise<void> {
    const token = ++this.matchToken;
    this.mode = 'fighting';
    this.recorder = null;
    this.clearGhostRacer();
    this.clearProjectiles();
    this.setFightingStage(replay.context.stageId);
    if (this.world) {
      this.world.storyGroup.visible = false;
      this.world.fightingGroup.visible = true;
    }
    const opp = FIGHTER_ROSTER.find((f) => f.id === replay.context.opponentId) || FIGHTER_ROSTER[2];
    if (this.fighter1Rig) this.scene.remove(this.fighter1Rig.root);
    if (this.fighter2Rig) this.scene.remove(this.fighter2Rig.root);
    this.fighter1Rig = await buildCharacterFromConfig(replay.player);
    this.fighter2Rig = await buildCharacterFromConfig({
      id: opp.id,
      name: opp.name,
      isAjaye: Boolean(opp.isAjaye),
      bodyModel: opp.bodyModel,
      hairModel: opp.hairModel ?? 'none',
      weaponModel: opp.weaponModel,
      sleeveDomain: opp.domain,
      outfitColor: opp.accentColor,
      skinTone: '#8d5524',
    });
    if (this.disposed || this.matchToken !== token) return;
    this.scene.add(this.fighter1Rig.root, this.fighter2Rig.root);
    this.fightState = {
      phase: 'fight',
      vsMode: replay.context.vsMode,
      stageId: replay.context.stageId,
      arcadeStage: replay.context.stageIndex,
      arcadeTotalStages: replay.context.stageIndex,
      round: 1,
      maxRounds: 3,
      timer: replay.context.modifiers.timerSeconds,
      bannerText: 'REPLAY',
      calloutText: '',
      p1Name: replay.player.name,
      p1Hp: 100,
      p1MaxHp: 100,
      p1Energy: replay.context.modifiers.p1StartEnergy,
      p1Wins: 0,
      p1Combo: 0,
      p1Domain: replay.player.sleeveDomain,
      p2Id: opp.id,
      p2Name: replay.context.opponentName,
      p2Hp: replay.result.p2MaxHp,
      p2MaxHp: replay.result.p2MaxHp,
      p2Energy: 40,
      p2Wins: 0,
      p2Combo: 0,
      p2Domain: opp.domain,
      winner: null,
    };
    this.resetFightRoundPositions();
    this.playback = { replay, clockMs: 0, playing: true, speed: 1, progressTimer: 0 };
    this.callbacks.onFightingChange({ ...this.fightState });
    this.callbacks.onReplayProgress?.(0, replay.durationMs, false);
  }

  public setReplayPlaying(playing: boolean): void {
    if (this.playback) this.playback.playing = playing;
  }

  public setReplaySpeed(speed: number): void {
    if (this.playback) this.playback.speed = Math.min(4, Math.max(0.25, speed || 1));
  }

  public seekReplay(ms: number): void {
    if (!this.playback) return;
    this.playback.clockMs = Math.min(this.playback.replay.durationMs, Math.max(0, ms || 0));
    this.callbacks.onReplayProgress?.(
      this.playback.clockMs,
      this.playback.replay.durationMs,
      this.playback.clockMs >= this.playback.replay.durationMs,
    );
  }

  public stopReplayPlayback(): void {
    this.playback = null;
  }

  public isReplaying(): boolean {
    return this.playback !== null;
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const s of this.sparks) this.scene.remove(s.mesh);
    this.sparks = [];
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.mode === 'story' && this.stats.cameraMode === 'third-person') {
      this.controller.cameraDistance = THREE.MathUtils.clamp(
        this.controller.cameraDistance + e.deltaY * 0.004,
        3.5,
        11.0,
      );
    } else if (this.mode === 'customizer') {
      this.customPreviewZoom = THREE.MathUtils.clamp(
        this.customPreviewZoom + e.deltaY * 0.0025,
        2.4,
        5.8,
      );
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.paused) return;
    if (this.mode !== 'story' && this.mode !== 'customizer') return;
    if (e.button === 0) {
      this.isDraggingCamera = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else if (e.button === 2 && this.mode === 'story') {
      this.performStoryCast();
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingCamera) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.mode === 'story') {
      const sens = 0.0055 * this.controller.cameraSensitivity;
      this.controller.cameraYaw -= dx * sens;
      this.controller.cameraPitch = THREE.MathUtils.clamp(
        this.controller.cameraPitch + dy * sens * 0.75,
        -0.25,
        1.05,
      );
    } else if (this.mode === 'customizer') {
      this.customPreviewYaw += dx * 0.01;
    }
  };

  private onPointerUp = (): void => {
    this.isDraggingCamera = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (this.paused) return; // menu keys must not queue gameplay actions
    this.keys[e.code] = true;

    if (this.mode === 'story') {
      if (e.code === 'Space') this.jumpQueued = true;
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        this.slideQueued = true;
        this.dropQueued = true;
      }
      if (e.code === 'KeyP') this.glideQueued = true;
      if (e.code === 'KeyJ') this.performStoryMelee();
      if (e.code === 'KeyK') this.performStoryCast();
      if (e.code === 'KeyL' || e.code === 'KeyF') this.performStoryBlaster();
      if (e.code === 'KeyR') this.performPhantomDash();
      if (e.code === 'KeyU') this.performHurricaneKick();
      if (e.code === 'KeyX') this.performSeismicSlam();
      if (e.code === 'KeyZ') this.performFiveSleevesOverdrive();
      if (e.code === 'KeyY') this.deployHardlightCover();
      if (e.code === 'Tab') {
        e.preventDefault();
        this.selectWeapon();
      }
      if (e.code === 'KeyE') this.performStoryInteract();
      if (e.code === 'KeyV') this.toggleCameraPerspective();
      if (e.code === 'KeyH') this.useConsumable('med');
      if (e.code === 'Digit6') this.useConsumable('trauma');
      if (e.code === 'KeyO') this.useConsumable('stamina');
      if (e.code === 'KeyI') this.useConsumable('battery');
      if (e.code === 'KeyG') this.useConsumable('cell');
      if (e.code === 'KeyN') this.useConsumable('antidote');
      const partyCmd = commandForKey(e.code, e.altKey);
      if (partyCmd) { e.preventDefault(); this.issuePartyCommand(partyCmd, e.shiftKey ? 'selected' : 'all'); }
      else if (e.altKey && e.code === 'Tab') { e.preventDefault(); this.cyclePartySelection(); }
      else if (e.code === 'Digit1') this.setDomain('wind');
      if (e.code === 'Digit2') this.setDomain('water');
      if (e.code === 'Digit3') this.setDomain('earth');
      if (e.code === 'Digit4') this.setDomain('fire');
      // No Digit5 domain: Cipher is not a domain and is not selectable.
    } else if (this.mode === 'fighting' && this.fightState.phase === 'fight') {
      // Raid party tactics: Alt+1..5/0 orders (Shift = selected companion),
      // Alt+Tab cycles selection — same keys as Story Mode.
      if (this.fightState.vsMode === 'raid') {
        const partyCmd = commandForKey(e.code, e.altKey);
        if (partyCmd) { e.preventDefault(); this.issuePartyCommand(partyCmd, e.shiftKey ? 'selected' : 'all'); return; }
        if (e.altKey && e.code === 'Tab') { e.preventDefault(); this.cyclePartySelection(); return; }
      }
      if ((e.code === 'KeyW' || e.code === 'Space') && this.fighter1Pos.y <= 0.02) {
        this.fighter1Vel.y = 10.5;
        this.recorder?.noteAction(INPUT_BITS.jump);
        soundFX.playJump();
      }
      if (e.code === 'KeyJ') this.performFightAttack('p1', 'light');
      if (e.code === 'KeyK') this.performFightAttack('p1', 'heavy');
      if (e.code === 'KeyU') this.performFightAttack('p1', 'throw');
      if (e.code === 'KeyX') this.performFightAttack('p1', 'launcher');
      if (e.code === 'KeyL') this.performFightAttack('p1', 'special');
      if (e.code === 'KeyH' || (this.fightState.vsMode !== 'local-2p' && e.code === 'KeyO')) {
        this.performFightAttack('p1', 'super');
      }

      if (this.fightState.vsMode === 'local-2p') {
        if (e.code === 'ArrowUp' && this.fighter2Pos.y <= 0.02) {
          this.fighter2Vel.y = 10.5;
          soundFX.playJump();
        }
        if (e.code === 'KeyI' || e.code === 'Numpad1') this.performFightAttack('p2', 'light');
        if (e.code === 'KeyO' || e.code === 'Numpad2') this.performFightAttack('p2', 'heavy');
        if (e.code === 'BracketLeft' || e.code === 'Numpad4') this.performFightAttack('p2', 'throw');
        if (e.code === 'KeyP' || e.code === 'Numpad3') this.performFightAttack('p2', 'special');
        if (e.code === 'BracketRight' || e.code === 'Numpad0') this.performFightAttack('p2', 'super');
      } else if (e.code === 'ArrowUp' && this.fighter1Pos.y <= 0.02) {
        this.fighter1Vel.y = 10.5;
        this.recorder?.noteAction(INPUT_BITS.jump);
        soundFX.playJump();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private emitDamageNumber(worldPos: THREE.Vector3, text: string, color: string): void {
    _projVec.copy(worldPos).project(this.camera);
    if (_projVec.z > 1) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const x = ((_projVec.x + 1) / 2) * w;
    const y = ((-_projVec.y + 1) / 2) * h;
    this.callbacks.onDamageNumber({ id: this.dmgSeq++, x, y, text, color });
  }

  private spawnSparks(pos: THREE.Vector3, colorHex: number, count = 10): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.11, 0.11),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 8,
          2 + Math.random() * 6,
          (Math.random() - 0.5) * 8,
        ),
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.55,
      });
    }
  }

  private rollStoryDamage(baseAmount: number): { amount: number; isCrit: boolean } {
    if (this.stats.unlockedSkills.includes('critical-focus') && Math.random() < 0.25) {
      return { amount: Math.round(baseAmount * 1.6), isCrit: true };
    }
    return { amount: baseAmount, isCrit: false };
  }

  private performStoryMelee(): void {
    if (this.attackCooldown > 0 || !this.world) return;
    this.autoDismountForCombat();
    this.attackCooldown = 0.34;
    this.playerAttackTimer = 0.24;
    soundFX.playMelee();

    const forwardX = Math.sin(this.controller.yaw);
    const forwardZ = Math.cos(this.controller.yaw);
    const hitCenter = _vec3A.set(
      this.controller.position.x + forwardX * 1.55,
      this.controller.position.y + 1.0,
      this.controller.position.z + forwardZ * 1.55,
    );

    const baseDamage = this.stats.attack + 10;
    for (const enemy of this.world.enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(hitCenter);
      if (dist < (enemy.isBoss ? 2.8 : 2.25)) {
        const hit = this.rollStoryDamage(baseDamage);
        this.damageEnemy(enemy, hit.amount, DOMAINS[this.stats.activeDomain].hex, hit.isCrit);
      }
    }
  }

  private performStoryCast(): void {
    if (this.castCooldown > 0 || this.stats.energy < 18) return;
    this.autoDismountForCombat();
    this.castCooldown = 0.48;
    this.playerCastTimer = 0.3;
    this.stats.energy = Math.max(0, this.stats.energy - 18);

    const domain = this.stats.activeDomain;
    const info = DOMAINS[domain];
    soundFX.playSleeveCast(domain);

    const forwardX = Math.sin(this.controller.yaw);
    const forwardZ = Math.cos(this.controller.yaw);

    const projGroup = new THREE.Group();
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 12),
      new THREE.MeshStandardMaterial({
        color: info.hex,
        emissive: info.emissiveHex,
        emissiveIntensity: 1.5,
      }),
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.04, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    projGroup.add(orb, ring);
    projGroup.position.set(
      this.controller.position.x + forwardX * 0.9,
      this.controller.position.y + 1.15,
      this.controller.position.z + forwardZ * 0.9,
    );
    this.scene.add(projGroup);

    const baseDamage = this.stats.attack + (domain === 'fire' || domain === 'cipher' ? 24 : 16);
    this.projectiles.push({
      mesh: projGroup,
      velocity: new THREE.Vector3(forwardX * 22, 0, forwardZ * 22),
      life: 1.4,
      damage: baseDamage,
      domain,
      fromPlayer: true,
    });
  }

  private performStoryBlaster(): void {
    const weapon = WEAPONS_CATALOG[this.stats.activeWeapon];
    const discount = this.stats.unlockedSkills.includes('amber-overcharge') ? 0.7 : 1;
    const energyCost = Math.ceil(weapon.energyCost * discount);
    if (this.blasterCooldown > 0 || this.stats.energy < energyCost) return;
    this.autoDismountForCombat();

    const rateMult = this.stats.equippedModules.includes('kinetic-recoil') ? 0.85 : 1;
    this.blasterCooldown = weapon.cooldown * rateMult;
    this.playerAttackTimer = 0.16;
    this.recentShotTimer = 2.2;
    this.stats.energy = Math.max(0, this.stats.energy - energyCost);
    soundFX.playBlaster();

    const baseYaw = this.controller.yaw;
    for (let i = 0; i < weapon.pellets; i++) {
      const offsetRatio = weapon.pellets === 1 ? 0 : i / (weapon.pellets - 1) - 0.5;
      const shotYaw = baseYaw + offsetRatio * weapon.spread;
      const forwardX = Math.sin(shotYaw);
      const forwardZ = Math.cos(shotYaw);

      const projGroup = new THREE.Group();
      const radius = weapon.id === 'cipher-rail' ? 0.1 : 0.06;
      const len = weapon.id === 'cipher-rail' ? 1.15 : 0.55;
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, len, 8),
        new THREE.MeshBasicMaterial({ color: weapon.colorHex }),
      );
      bolt.rotation.x = Math.PI / 2;
      projGroup.add(bolt);
      projGroup.position.set(
        this.controller.position.x + forwardX * 0.85,
        this.controller.position.y + 1.18,
        this.controller.position.z + forwardZ * 0.85,
      );
      projGroup.rotation.y = shotYaw;
      this.scene.add(projGroup);

      const dmg = Math.round(this.stats.attack * weapon.damageMult);
      this.projectiles.push({
        mesh: projGroup,
        velocity: new THREE.Vector3(forwardX * weapon.speed, 0, forwardZ * weapon.speed),
        life: weapon.id === 'scatter-shotgun' ? 0.65 : 1.15,
        damage: dmg,
        domain: this.stats.activeDomain,
        fromPlayer: true,
      });
    }
  }

  private performPhantomDash(): void {
    if (!this.stats.unlockedSkills.includes('phantom-dash')) {
      this.callbacks.onCipherComms('REBIND', 'Unlock Phantom Dodge Dash in Skill Tree [T] first.');
      return;
    }
    if (this.stats.dashCooldown > 0) return;
    this.autoDismountForCombat();

    this.stats.dashCooldown = 2.2;
    this.dashIframes = 0.42;
    const fx = Math.sin(this.controller.yaw);
    const fz = Math.cos(this.controller.yaw);
    this.controller.triggerDash(fx, fz, 21, 0.19);
    soundFX.playJump();
    this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 0.9), DOMAINS[this.stats.activeDomain].hex, 12);
    this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.8), 'DASH!', '#38bdf8');
  }

  private performHurricaneKick(): void {
    if (!this.world) return;
    if (!this.stats.unlockedSkills.includes('hurricane-kick')) {
      this.callbacks.onCipherComms('REBIND', 'Unlock Hurricane Sweep in Skill Tree [T] first.');
      return;
    }
    if (this.stats.kickCooldown > 0 || this.stats.energy < 15) return;
    this.autoDismountForCombat();

    this.stats.kickCooldown = 3.0;
    this.stats.energy -= 15;
    this.playerAttackTimer = 0.38;
    soundFX.playThrow();
    this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 1.0), 0x22c55e, 18);

    const dmgBase = Math.round(this.stats.attack * 1.5);
    for (const enemy of this.world.enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(this.controller.position);
      if (dist <= 3.6) {
        const hit = this.rollStoryDamage(dmgBase);
        this.damageEnemy(enemy, hit.amount, 0x22c55e, hit.isCrit);
        _vec3A.subVectors(enemy.position, this.controller.position).setY(0).normalize();
        enemy.position.addScaledVector(_vec3A, 2.4);
      }
    }
  }

  private performSeismicSlam(): void {
    if (!this.world) return;
    if (!this.stats.unlockedSkills.includes('seismic-slam')) {
      this.callbacks.onCipherComms('REBIND', 'Unlock Seismic Nova Slam in Skill Tree [T] first.');
      return;
    }
    if (this.stats.slamCooldown > 0 || this.stats.energy < 22) return;
    this.autoDismountForCombat();

    this.stats.slamCooldown = 4.5;
    this.stats.energy -= 22;
    this.playerCastTimer = 0.4;
    soundFX.playHit(true);
    this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 0.5), 0xf59e0b, 26);
    this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 2.0), 'SEISMIC NOVA!', '#f59e0b');

    const dmgBase = Math.round(this.stats.attack * 2.05);
    for (const enemy of this.world.enemies) {
      if (!enemy.alive) continue;
      if (enemy.position.distanceTo(this.controller.position) <= 4.6) {
        const hit = this.rollStoryDamage(dmgBase);
        this.damageEnemy(enemy, hit.amount, 0xf59e0b, hit.isCrit);
      }
    }
  }

  private performFiveSleevesOverdrive(): void {
    if (!this.stats.unlockedSkills.includes('five-sleeves-overdrive')) {
      this.callbacks.onCipherComms('REBIND', 'Unlock 5-Sleeves Overdrive in Skill Tree [T] first.');
      return;
    }
    if (this.stats.overdriveCooldown > 0 || this.stats.energy < 45) return;
    this.autoDismountForCombat();

    this.stats.overdriveCooldown = 9.0;
    this.stats.energy -= 45;
    this.playerCastTimer = 0.5;
    soundFX.playSuper();
    this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 2.1), '5-SLEEVES OVERDRIVE!', '#c084fc');

    const domains: ElementDomain[] = ['wind', 'water', 'earth', 'fire', 'cipher'];
    const baseYaw = this.controller.yaw;
    domains.forEach((dom, i) => {
      const info = DOMAINS[dom];
      const angle = baseYaw + (i - 2) * 0.18;
      const fx = Math.sin(angle);
      const fz = Math.cos(angle);
      const projGroup = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 10),
        new THREE.MeshStandardMaterial({ color: info.hex, emissive: info.emissiveHex, emissiveIntensity: 1.8 }),
      );
      projGroup.add(core);
      projGroup.position.set(this.controller.position.x + fx * 0.9, this.controller.position.y + 1.2, this.controller.position.z + fz * 0.9);
      this.scene.add(projGroup);
      this.projectiles.push({
        mesh: projGroup,
        velocity: new THREE.Vector3(fx * 25, 0, fz * 25),
        life: 1.5,
        damage: Math.round(this.stats.attack * 1.45),
        domain: dom,
        fromPlayer: true,
      });
    });
  }

  private deployHardlightCover(): void {
    if (!this.world) return;
    if (!this.stats.unlockedSkills.includes('hardlight-cover')) {
      this.callbacks.onCipherComms('REBIND', 'Unlock Deploy Hardlight Cover in Skill Tree [T] first.');
      return;
    }
    if (this.stats.coverCooldown > 0 || this.stats.energy < 20) return;
    this.autoDismountForCombat();

    this.stats.coverCooldown = 10.0;
    this.stats.energy -= 20;
    soundFX.playLevelUp();

    const fx = Math.sin(this.controller.yaw);
    const fz = Math.cos(this.controller.yaw);
    const cx = this.controller.position.x + fx * 2.2;
    const cz = this.controller.position.z + fz * 2.2;
    const cy = groundHeightAt(cx, cz);

    const coverGroup = new THREE.Group();
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 1.0,
      transparent: true,
      opacity: 0.72,
      roughness: 0.2,
    });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 0.35), shieldMat);
    wall.position.y = 0.9;
    coverGroup.add(wall);
    coverGroup.position.set(cx, cy, cz);
    coverGroup.rotation.y = this.controller.yaw;
    this.world.storyGroup.add(coverGroup);

    const halfW = Math.abs(Math.cos(this.controller.yaw)) * 1.6 + Math.abs(Math.sin(this.controller.yaw)) * 0.25;
    const halfD = Math.abs(Math.sin(this.controller.yaw)) * 1.6 + Math.abs(Math.cos(this.controller.yaw)) * 0.25;
    const collider = {
      minX: cx - halfW,
      maxX: cx + halfW,
      minY: cy,
      maxY: cy + 1.8,
      minZ: cz - halfD,
      maxZ: cz + halfD,
    };
    this.world.colliders.push(collider);
    this.deployableCovers.push({
      mesh: coverGroup,
      collider,
      position: new THREE.Vector3(cx, cy, cz),
      life: 16,
    });
    this.spawnSparks(new THREE.Vector3(cx, cy + 1.0, cz), 0x10b981, 14);
    this.emitDamageNumber(new THREE.Vector3(cx, cy + 2.1, cz), 'COVER DEPLOYED', '#34d399');
  }

  private exitVehicle(): void {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    v.occupied = false;
    v.speed = 0;
    this.activeVehicle = null;
    this.stats.inVehicle = false;
    this.stats.vehicleName = null;
    const sideX = v.position.x + Math.cos(v.yaw) * 2.1;
    const sideZ = v.position.z - Math.sin(v.yaw) * 2.1;
    this.controller.reset(sideX, groundHeightAt(sideX, sideZ), sideZ, v.yaw);
    if (this.playerRig) {
      this.playerRig.root.visible = this.mode === 'story' && this.stats.cameraMode !== 'first-person';
    }
    this.playerShadow.visible = this.mode === 'story';
    soundFX.playLand();
    this.callbacks.onStatsChange({ ...this.stats });
  }

  private performStoryInteract(): void {
    if (!this.world) return;
    if (this.activeVehicle) {
      const exitedName = this.activeVehicle.name;
      this.exitVehicle();
      this.callbacks.onCipherComms('REBIND', `Exited ${exitedName}.`);
      return;
    }

    const pos = this.controller.position;
    const distToCipher = Math.hypot(pos.x - -4.8, pos.z - 12.5);
    const distToTower = Math.hypot(pos.x - 0, pos.z - -13);

    if (distToCipher < 3.5) {
      soundFX.playCipherBlip();
      this.callbacks.onInteractCipher();
      return;
    }

    // Check Supply Crates
    for (const crate of this.world.crates) {
      if (!crate.opened && Math.hypot(pos.x - crate.position.x, pos.z - crate.position.z) < 3.4) {
        crate.opened = true;
        (crate.ringMesh.material as THREE.MeshStandardMaterial).color.setHex(0x22c55e);
        (crate.ringMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x16a34a);
        this.stats.coins += 2;
        this.awardXp(55);
        if (crate.lootKind === 'trauma') {
          this.stats.traumaKits += 1;
          this.callbacks.onCipherComms('REBIND', `${crate.label}: Found Full Trauma Med-Kit [6] & +2 Shards!`);
        } else if (crate.lootKind === 'stamina') {
          this.stats.staminaBoosts += 1;
          this.callbacks.onCipherComms('REBIND', `${crate.label}: Found Adrenaline Stamina Surge [O] & +2 Shards!`);
        } else if (crate.lootKind === 'battery') {
          this.stats.batteryCharge = 100;
          this.stats.energyCells += 1;
          this.callbacks.onCipherComms('REBIND', `${crate.label}: Battery Pack charged 100%, +1 Capacitor & +2 Shards!`);
        } else {
          this.stats.skillPoints += 1;
          this.callbacks.onCipherComms('CIPHER', `${crate.label}: Recovered Module Data Core (+1 Skill Point & +2 Shards)!`);
        }
        soundFX.playLevelUp();
        this.spawnSparks(crate.position.clone().setY(crate.position.y + 1.0), 0x38bdf8, 18);
        this.emitDamageNumber(crate.position.clone().setY(crate.position.y + 1.6), 'CRATE LOOTED!', '#38bdf8');
        this.callbacks.onStatsChange({ ...this.stats });
        return;
      }
    }

    // Check Drivable Vehicles
    for (const veh of this.world.vehicles) {
      if (!veh.autonomous && Math.hypot(pos.x - veh.position.x, pos.z - veh.position.z) < 3.8) {
        this.dismountMount('boarding world vehicle', false);
        this.activeVehicle = veh;
        veh.occupied = true;
        this.stats.inVehicle = true;
        this.stats.vehicleName = veh.name;
        this.controller.isGliding = false;
        this.controller.isClimbing = false;
        this.controller.isLedgeHanging = false;
        if (this.playerRig) this.playerRig.root.visible = false;
        this.playerShadow.visible = false;
        soundFX.playLevelUp();
        this.callbacks.onCipherComms('REBIND', `Boarded ${veh.name}. Drive with [W/S/A/D], Boost [Shift], Exit [E].`);
        this.callbacks.onStatsChange({ ...this.stats });
        return;
      }
    }

    // Check Friendly Story-Reactive NPCs
    for (const npc of this.world.npcs) {
      if (Math.hypot(pos.x - npc.position.x, pos.z - npc.position.z) < 3.6) {
        soundFX.playCipherBlip();
        const line = this.aiHandler.getStoryDialogue(npc, {
          playerHpRatio: this.stats.hp / Math.max(1, this.stats.maxHp),
          playerDisease: this.stats.disease,
          towerStabilized: this.stats.towerStabilized,
          playerWantedLevel: this.stats.wantedLevel,
          weather: this.weather,
          activeQuestId: summariseQuestChain(buildQuestChain(this.stats)).active?.id ?? null,
        });
        this.callbacks.onCipherComms(npc.role === 'scout' ? 'SCOUT' : 'REBIND', line);
        // Branching dialogue panel (all NPCs, Scout included); the
        // Cipher terminal keeps its own interact point west of plaza.
        if (this.callbacks.onNpcDialogue) {
          this.callbacks.onNpcDialogue({ id: npc.id, name: npc.name, role: npc.role });
        } else if (npc.role === 'scout') {
          this.callbacks.onInteractCipher();
        }
        return;
      }
    }

    for (const pylon of this.world.pylons) {
      if (Math.hypot(pos.x - pylon.position.x, pos.z - pylon.position.z) < 3.4) {
        if (!pylon.activated) {
          pylon.activated = true;
          if (!this.stats.pylonsActivated.includes(pylon.domain)) {
            this.stats.pylonsActivated.push(pylon.domain);
            this.stats.skillPoints += 1;
          }
          (pylon.crystal.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.8;
          (pylon.ring.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.5;
          this.awardXp(65);
          this.stats.coins += 2;
          soundFX.playLevelUp();
          this.spawnSparks(pylon.position.clone().setY(pylon.position.y + 1.8), DOMAINS[pylon.domain].hex, 18);
          this.callbacks.onCipherComms(
            'REBIND',
            `${DOMAINS[pylon.domain].name} Pylon aligned! (+2 Shards, +65 XP, +1 Skill Point)`,
          );
          this.emitMissions();
          this.callbacks.onStatsChange({ ...this.stats });
        } else {
          soundFX.playCipherBlip();
          this.callbacks.onCipherComms('REBIND', `${DOMAINS[pylon.domain].name} Pylon already attuned.`);
        }
        return;
      }
    }

    if (distToTower < 5.5) {
      if (!this.stats.towerStabilized) {
        this.stats.towerStabilized = true;
        this.awardXp(140);
        this.saveStoryProgress();
        soundFX.playLevelUp();
        this.spawnSparks(new THREE.Vector3(0, 4.5, -20), 0x22c55e, 24);
        this.callbacks.onCipherComms(
          'CIPHER',
          'Tower harmonic locked. Remember: Rebind stabilises the world; it does not fix it.',
        );
        this.emitMissions();
        this.callbacks.onStatsChange({ ...this.stats });
      } else {
        soundFX.playCipherBlip();
        this.callbacks.onCipherComms('REBIND', 'Rebind Tower Beacon 01 — Resonance steady.');
      }
    }
  }

  private async spawnLootDrop(pos: THREE.Vector3): Promise<void> {
    if (!this.world) return;
    const dropModel = await modelManager.load(MODEL_CATALOG.env.coin, {
      scale: 1.35,
      emissiveHex: 0xa855f7,
      emissiveIntensity: 0.9,
    });
    const wrapper = dropModel ?? new THREE.Group();
    if (!dropModel) {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 1.0 }),
      );
      wrapper.add(gem);
    }
    const dropPos = new THREE.Vector3(pos.x, pos.y + 0.95, pos.z);
    wrapper.position.copy(dropPos);
    this.world.storyGroup.add(wrapper);
    this.world.coins.push({
      id: `drop-${Date.now()}-${Math.random()}`,
      mesh: wrapper,
      position: dropPos,
      collected: false,
      isDrop: true,
    });
  }

  private damageEnemy(
    enemy: WorldHandles['enemies'][number],
    amount: number,
    sparkColor: number,
    isCrit = false,
  ): void {
    enemy.hp = Math.max(0, enemy.hp - amount);
    enemy.hitFlash = 0.16;
    const ratio = Math.max(0.01, enemy.hp / enemy.maxHp);
    enemy.hpBarFill.scale.x = ratio;
    const barHalf = enemy.isBoss ? 0.96 : 0.56;
    enemy.hpBarFill.position.x = -(1 - ratio) * barHalf;

    soundFX.playHit(amount >= 35 || isCrit);
    const hitPos = enemy.position.clone().setY(enemy.position.y + (enemy.isBoss ? 2.1 : 1.1));
    this.spawnSparks(hitPos, isCrit ? 0xfacc15 : sparkColor, isCrit ? 15 : 10);
    this.emitDamageNumber(
      hitPos,
      isCrit ? `CRIT -${amount}!` : `-${amount}`,
      isCrit ? '#fde047' : amount >= 34 ? '#facc15' : '#ffffff',
    );

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.mesh.visible = false;
      enemy.respawnTimer = enemy.isBoss ? 30 : 14;
      this.stats.defeatedCount += 1;
      this.stats.materials = addMaterials(
        this.stats.materials,
        salvageForDefeat(this.stats.defeatedCount, enemy.isBoss),
      );
      this.heatScore = Math.min(15, this.heatScore + (enemy.isBoss ? 4 : 1));
      this.stats.wantedLevel = Math.min(5, Math.floor(this.heatScore / 2));

      if (this.stats.unlockedSkills.includes('scavenger-instinct')) {
        this.stats.coins += 1;
      }

      if (enemy.isBoss) {
        this.stats.bossDefeated = true;
        this.stats.coins += 5;
        this.stats.skillPoints += 2;
        this.callbacks.onCipherComms(
          'CIPHER',
          'Corrupted Tower Warden defeated! (+5 Shards, +240 XP, +2 Skill Points)',
        );
      } else {
        void this.spawnLootDrop(enemy.position);
      }
      this.awardXp(enemy.xpReward);
      this.emitMissions();
    }
  }

  private applyPlayerDamage(rawAmount: number, isBoss: boolean): void {
    if (this.dashIframes > 0) {
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.9), 'EVADED!', '#38bdf8');
      return;
    }
    // Taking a hit is combat: the mount dismisses (it grants no armour).
    this.autoDismountForCombat();
    const vehicleArmor = this.activeVehicle ? 4 : 0;
    const dmgTaken = Math.max(2, rawAmount - Math.floor((this.stats.defense + vehicleArmor) * 0.5));
    this.stats.hp = Math.max(0, this.stats.hp - dmgTaken);
    this.playerHitFlash = 0.2;
    if (this.stats.immunityTimer <= 0 && this.stats.disease === 'none') {
      this.stats.contamination = Math.min(100, this.stats.contamination + 14);
    }
    soundFX.playHit(isBoss);
    this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 1.0), 0xef4444, 8);
    this.emitDamageNumber(
      this.controller.position.clone().setY(this.controller.position.y + 1.9),
      `-${dmgTaken}`,
      '#f87171',
    );
    if (this.stats.hp <= 0) {
      this.exitVehicle();
      this.stats.hp = this.stats.maxHp;
      this.stats.stamina = this.stats.maxStamina;
      this.heatScore = 0;
      this.stats.wantedLevel = 0;
      this.controller.reset(0, 0, 16, Math.PI);
      this.callbacks.onCipherComms('CIPHER', 'Emergency Rebind tether triggered — pulled you back to the plaza.');
    }
  }

  private awardXp(amount: number): void {
    const scavBonus = this.stats.unlockedSkills.includes('scavenger-instinct') ? 0.25 : 0;
    const scannerBonus = this.stats.equippedModules.includes('tactical-scanner') ? 0.2 : 0;
    this.stats.xp += Math.round(amount * (1 + scavBonus + scannerBonus));
    while (this.stats.xp >= this.stats.nextLevelXp) {
      this.stats.xp -= this.stats.nextLevelXp;
      this.stats.level += 1;
      this.stats.skillPoints += 1;
      this.stats.nextLevelXp = Math.round(this.stats.nextLevelXp * 1.35);
      this.stats.maxHp += 15;
      this.stats.hp = this.stats.maxHp;
      this.stats.maxEnergy += 10;
      this.stats.energy = this.stats.maxEnergy;
      this.stats.attack += 3;
      this.stats.defense += 1;
      soundFX.playLevelUp();
      this.callbacks.onCipherComms(
        'REBIND',
        `Level Up! Reached Level ${this.stats.level} (+15 Max HP, +3 Attack, +1 Skill Point).`,
      );
    }
  }

  private setFightCallout(text: string): void {
    this.fightState.calloutText = text;
    this.calloutTimer = 1.05;
  }

  private performFightAttack(
    who: 'p1' | 'p2',
    kind: 'light' | 'heavy' | 'special' | 'throw' | 'super' | 'launcher',
  ): void {
    if (this.playback) return; // watching a replay: nobody can attack
    const isP1 = who === 'p1';
    if (isP1) this.recorder?.noteAction(INPUT_BITS[kind]);
    if (isP1 && this.f1AttackTimer > 0) return;
    if (!isP1 && this.f2AttackTimer > 0) return;

    const attackerPos = isP1 ? this.fighter1Pos : this.fighter2Pos;
    const defenderPos = isP1 ? this.fighter2Pos : this.fighter1Pos;
    const facing = isP1 ? this.f1Facing : this.f2Facing;
    const domain = isP1 ? this.fightState.p1Domain : this.fightState.p2Domain;
    const currentEnergy = isP1 ? this.fightState.p1Energy : this.fightState.p2Energy;

    if (kind === 'super') {
      if (currentEnergy < 100) return;
      if (isP1) {
        this.fightState.p1Energy = 0;
        this.f1CastTimer = 0.55;
        this.f1AttackTimer = 0.65;
      } else {
        this.fightState.p2Energy = 0;
        this.f2CastTimer = 0.55;
        this.f2AttackTimer = 0.65;
      }

      soundFX.playSuper();
      this.hitStopTimer = 0.085;
      this.addScreenShake(0.42);
      this.setFightCallout('5-SLEEVES SUPER ART!');

      const info = DOMAINS[domain];
      for (let i = 0; i < 3; i++) {
        const proj = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 12, 12),
          new THREE.MeshStandardMaterial({ color: info.hex, emissive: info.emissiveHex, emissiveIntensity: 1.9 }),
        );
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.56, 0.06, 6, 16),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        );
        proj.add(core, halo);
        proj.position.set(attackerPos.x + facing * (0.9 + i * 0.85), attackerPos.y + 1.15 + (i - 1) * 0.14, 0);
        this.scene.add(proj);
        this.projectiles.push({
          mesh: proj,
          velocity: new THREE.Vector3(facing * (21 + i * 2), 0, 0),
          life: 1.4,
          damage: 16,
          domain,
          fromPlayer: false,
          owner: who,
        });
      }
      this.callbacks.onFightingChange({ ...this.fightState });
      return;
    }

    if (kind === 'special') {
      if (currentEnergy < 35) return;
      if (isP1) {
        this.fightState.p1Energy -= 35;
        this.f1CastTimer = 0.35;
        this.f1AttackTimer = 0.42;
      } else {
        this.fightState.p2Energy -= 35;
        this.f2CastTimer = 0.35;
        this.f2AttackTimer = 0.42;
      }

      soundFX.playSleeveCast(domain);
      this.setFightCallout('EX SLEEVE SPECIAL!');
      const info = DOMAINS[domain];
      const proj = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 12, 12),
        new THREE.MeshStandardMaterial({ color: info.hex, emissive: info.emissiveHex, emissiveIntensity: 1.6 }),
      );
      proj.add(sphere);
      proj.position.set(attackerPos.x + facing * 0.9, attackerPos.y + 1.15, 0);
      this.scene.add(proj);
      this.projectiles.push({
        mesh: proj,
        velocity: new THREE.Vector3(facing * 19, 0, 0),
        life: 1.4,
        damage: 20,
        domain,
        fromPlayer: false,
        owner: who,
      });
      this.callbacks.onFightingChange({ ...this.fightState });
      return;
    }

    if (kind === 'throw') {
      if (isP1) this.f1AttackTimer = 0.38;
      else this.f2AttackTimer = 0.38;
      const dist = Math.abs(attackerPos.x - defenderPos.x);
      const heightDiff = Math.abs(attackerPos.y - defenderPos.y);
      if (dist <= 1.9 && heightDiff < 1.1) {
        soundFX.playThrow();
        this.setFightCallout('THROW! GUARD BROKEN');
        if (isP1) this.fighter2Vel.y = 4.6;
        else this.fighter1Vel.y = 4.6;
        this.applyFightDamage(isP1 ? 'p2' : 'p1', 15, true, facing * 1.45);
      } else {
        soundFX.playMelee();
      }
      return;
    }

    if (kind === 'launcher') {
      if (isP1) this.f1AttackTimer = 0.44;
      else this.f2AttackTimer = 0.44;
      soundFX.playHit(true);
      const dist = Math.abs(attackerPos.x - defenderPos.x);
      const heightDiff = Math.abs(attackerPos.y - defenderPos.y);
      if (dist <= 2.35 && heightDiff < 1.6) {
        this.setFightCallout('BREAKER SLAM!');
        if (isP1) this.fighter2Vel.y = 7.4;
        else this.fighter1Vel.y = 7.4;
        this.applyFightDamage(isP1 ? 'p2' : 'p1', 14, true, facing * 0.9);
      }
      return;
    }

    if (isP1) this.f1AttackTimer = kind === 'heavy' ? 0.4 : 0.22;
    else this.f2AttackTimer = kind === 'heavy' ? 0.4 : 0.22;
    soundFX.playMelee();

    const dist = Math.abs(attackerPos.x - defenderPos.x);
    const heightDiff = Math.abs(attackerPos.y - defenderPos.y);
    const reach = kind === 'heavy' ? 2.45 : 2.05;

    if (dist <= reach && heightDiff < 1.5) {
      const defenderBlocking = isP1 ? this.f2Blocking : this.f1Blocking;
      const defenderAttacking = isP1 ? this.f2AttackTimer > 0.05 : this.f1AttackTimer > 0.05;
      const skillBonus = isP1 && this.stats.unlockedSkills.includes('critical-focus') ? 1.15 : 1;
      const baseDmg = Math.round((kind === 'heavy' ? 16 : 8) * skillBonus);
      let dmg = defenderBlocking ? Math.max(2, Math.round(baseDmg * 0.22)) : baseDmg;

      if (!defenderBlocking && defenderAttacking) {
        dmg = Math.round(dmg * 1.25);
        this.setFightCallout('COUNTER HIT!');
      } else if (defenderBlocking && kind === 'heavy') {
        this.setFightCallout('GUARD PRESSURE!');
      }

      this.applyFightDamage(isP1 ? 'p2' : 'p1', dmg, kind === 'heavy', facing);
    }
  }

  private applyFightDamage(target: 'p1' | 'p2', rawDmg: number, heavy: boolean, knockDir: number): void {
    // Raid scaling: boss damage multiplier (difficulty × NG+), and the
    // party Hold guard window halves what gets through. Both default to
    // no-ops outside raid matches.
    let dmg = rawDmg;
    if (target === 'p1') {
      dmg = Math.max(1, Math.round(dmg * this.fightOptions.p2DamageMultiplier));
      if (this.fightState.vsMode === 'raid' && Date.now() < this.raidGuardUntilMs) {
        dmg = Math.max(1, Math.ceil(dmg / 2));
      }
    }
    soundFX.playHit(heavy);
    this.hitStopTimer = heavy ? 0.065 : 0.035;
    this.addScreenShake(heavy ? 0.32 : 0.16);
    this.trainingRegenDelay = 1.65;

    if (target === 'p2') {
      this.fightState.p2Hp = Math.max(0, this.fightState.p2Hp - dmg);
      this.fightState.p1Energy = Math.min(100, this.fightState.p1Energy + 14);
      this.fightState.p2Energy = Math.min(100, this.fightState.p2Energy + 9);
      this.fightState.p1Combo += 1;
      if (this.recorder) this.recorder.bestCombo = Math.max(this.recorder.bestCombo, this.fightState.p1Combo);
      this.fightState.p2Combo = 0;
      this.f2HitFlash = 0.18;
      this.fighter2Vel.x += knockDir * (heavy ? 7.5 : 4.2);
      this.spawnSparks(this.fighter2Pos.clone().setY(this.fighter2Pos.y + 1.1), 0x22c55e, 12);
    } else {
      this.fightState.p1Hp = Math.max(0, this.fightState.p1Hp - dmg);
      this.fightState.p2Energy = Math.min(100, this.fightState.p2Energy + 14);
      this.fightState.p1Energy = Math.min(100, this.fightState.p1Energy + 9);
      this.fightState.p2Combo += 1;
      this.fightState.p1Combo = 0;
      this.f1HitFlash = 0.18;
      this.fighter1Vel.x += knockDir * (heavy ? 7.5 : 4.2);
      this.spawnSparks(this.fighter1Pos.clone().setY(this.fighter1Pos.y + 1.1), 0xf97316, 12);
    }

    if (this.fightState.vsMode === 'training') {
      if (this.fightState.p1Hp <= 0) this.fightState.p1Hp = 100;
      if (this.fightState.p2Hp <= 0) this.fightState.p2Hp = this.fightState.p2MaxHp;
      this.callbacks.onFightingChange({ ...this.fightState });
      return;
    }

    if (this.fightState.p1Hp <= 0 || this.fightState.p2Hp <= 0) {
      this.finishFightRound();
    } else {
      this.callbacks.onFightingChange({ ...this.fightState });
    }
  }

  private finishFightRound(): void {
    const token = this.matchToken;
    soundFX.playKO();
    this.fightState.phase = 'round-over';
    if (this.fightState.p1Hp > this.fightState.p2Hp) {
      this.fightState.p1Wins += 1;
      this.fightState.bannerText = `${this.fightState.p1Name.toUpperCase()} WINS ROUND ${this.fightState.round}!`;
    } else if (this.fightState.p2Hp > this.fightState.p1Hp) {
      this.fightState.p2Wins += 1;
      this.fightState.bannerText = `${this.fightState.p2Name.toUpperCase()} WINS ROUND ${this.fightState.round}!`;
    } else {
      this.fightState.bannerText = 'DOUBLE K.O.!';
    }
    this.callbacks.onFightingChange({ ...this.fightState });

    setTimeout(() => {
      if (this.disposed || this.matchToken !== token || this.mode !== 'fighting') return;
      if (this.fightState.p1Wins >= 2 || this.fightState.p2Wins >= 2) {
        const winner: 'p1' | 'p2' = this.fightState.p1Wins > this.fightState.p2Wins ? 'p1' : 'p2';
        if (
          this.fightState.vsMode === 'arcade' &&
          winner === 'p1' &&
          this.fightState.arcadeStage < ARCADE_LADDER_IDS.length
        ) {
          const nextStage = this.fightState.arcadeStage + 1;
          this.sealRecorder('p1');
          this.fightState.bannerText = `STAGE ${this.fightState.arcadeStage} CLEAR — NEXT CHALLENGER!`;
          this.callbacks.onFightingChange({ ...this.fightState });
          setTimeout(() => {
            if (this.disposed || this.matchToken !== token || this.mode !== 'fighting') return;
            void this.startFightMatch(
              this.arcadeP1Config,
              ARCADE_LADDER_IDS[nextStage - 1],
              'arcade',
              this.fightState.stageId,
              nextStage,
            );
          }, 1500);
          return;
        }

        this.fightState.phase = 'match-over';
        this.fightState.winner = winner;
        this.sealRecorder(winner);
        if (this.fightState.vsMode === 'arcade' && winner === 'p1') {
          this.fightState.bannerText = `${this.fightState.p1Name.toUpperCase()} — ARCADE CHAMPION!`;
        } else {
          this.fightState.bannerText =
            winner === 'p1'
              ? `${this.fightState.p1Name.toUpperCase()} VICTORY!`
              : `${this.fightState.p2Name.toUpperCase()} VICTORY!`;
        }
        this.callbacks.onFightingChange({ ...this.fightState });
      } else {
        this.fightState.round += 1;
        this.fightState.p1Hp = 100;
        this.fightState.p2Hp = this.fightOptions.p2MaxHp;
        this.fightState.timer = this.fightOptions.timerSeconds;
        this.fightState.p1Combo = 0;
        this.fightState.p2Combo = 0;
        this.fightState.phase = 'intro';
        this.fightState.bannerText = `ROUND ${this.fightState.round} — READY`;
        this.resetFightRoundPositions();
        soundFX.playRoundChime();
        this.callbacks.onFightingChange({ ...this.fightState });
        setTimeout(() => {
          if (this.disposed || this.matchToken !== token) return;
          if (this.mode === 'fighting' && this.fightState.phase === 'intro') {
            this.fightState.phase = 'fight';
            this.fightState.bannerText = 'FIGHT!';
            this.callbacks.onFightingChange({ ...this.fightState });
            setTimeout(() => {
              if (this.disposed || this.matchToken !== token) return;
              if (this.fightState.phase === 'fight') {
                this.fightState.bannerText = '';
                this.callbacks.onFightingChange({ ...this.fightState });
              }
            }, 850);
          }
        }, 1000);
      }
    }, 1800);
  }

  private emitMissions(): void {
    const missions = buildQuestChain(this.stats);
    const completedIds = missions.filter((m) => m.completed).map((m) => m.id);
    if (this.announcedQuestIds === null) {
      // First emit (including a loaded save) establishes the baseline quietly.
      this.announcedQuestIds = new Set(completedIds);
    } else {
      for (const mission of missions) {
        if (mission.completed && !this.announcedQuestIds.has(mission.id)) {
          this.announcedQuestIds.add(mission.id);
          const summary = summariseQuestChain(missions);
          this.callbacks.onCipherComms(
            'CIPHER',
            summary.active
              ? `Quest complete: ${mission.title}. Next: ${summary.active.title} — ${summary.active.hint ?? summary.active.description}`
              : `Quest complete: ${mission.title}. Book One chain complete — Tower 01 is holding.`,
          );
        }
      }
      // A reset/load backwards re-arms announcements for unfinished quests.
      for (const id of [...this.announcedQuestIds]) {
        if (!completedIds.includes(id)) this.announcedQuestIds.delete(id);
      }
    }
    this.callbacks.onMissionsChange(missions);
  }

  private resolveZone(x: number, z: number): WorldZoneId {
    if (Math.hypot(x, z - 14) <= 12.2) return 'sanctuary';
    if (z < -10) return 'tower-sector';
    if (x < -10.5) return 'ashlands';
    if (x > 10.5) return 'hydro-basin';
    return 'corridor';
  }

  private updateStory(dt: number, elapsed: number): void {
    if (!this.world || !this.playerRig) return;
    if (this.storySceneShot) {
      // Dialogue staging: freeze gameplay, move only the camera.
      const shot = this.storySceneShot;
      const yaw = this.controller.yaw;
      const sin = Math.sin(yaw); const cos = Math.cos(yaw);
      const p = this.controller.position;
      const camX = p.x + shot.offset.x * cos + shot.offset.z * sin;
      const camZ = p.z - shot.offset.x * sin + shot.offset.z * cos;
      const camY = Math.max(groundHeightAt(camX, camZ) + 0.6, p.y + shot.offset.y);
      if (this.storySceneReducedMotion || shot.moveSeconds <= 0) {
        this.camera.position.set(camX, camY, camZ);
        this.camera.fov = shot.fov;
      } else {
        const lambda = 3 / shot.moveSeconds;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camX, lambda, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camY, lambda, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camZ, lambda, dt);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, shot.fov, lambda, dt);
      }
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(p.x, p.y + shot.lookHeight, p.z);
      return;
    }

    // Combat auto-dismount: a hostile closing to fighting range (7m, boss
    // 10m) dismisses the mount before it can be used to kite or ram.
    if (this.mountedMount && this.hostileNearMount()) {
      this.autoDismountForCombat();
    }

    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.castCooldown > 0) this.castCooldown -= dt;
    if (this.blasterCooldown > 0) this.blasterCooldown -= dt;
    if (this.dashIframes > 0) this.dashIframes -= dt;
    if (this.drillCooldown > 0) this.drillCooldown -= dt;
    if (this.recentShotTimer > 0) this.recentShotTimer = Math.max(0, this.recentShotTimer - dt);
    if (this.vehicleRamCooldown > 0) this.vehicleRamCooldown = Math.max(0, this.vehicleRamCooldown - dt);
    if (this.stats.dashCooldown > 0) this.stats.dashCooldown = Math.max(0, this.stats.dashCooldown - dt);
    if (this.stats.kickCooldown > 0) this.stats.kickCooldown = Math.max(0, this.stats.kickCooldown - dt);
    if (this.stats.slamCooldown > 0) this.stats.slamCooldown = Math.max(0, this.stats.slamCooldown - dt);
    if (this.stats.overdriveCooldown > 0) this.stats.overdriveCooldown = Math.max(0, this.stats.overdriveCooldown - dt);
    if (this.stats.coverCooldown > 0) this.stats.coverCooldown = Math.max(0, this.stats.coverCooldown - dt);
    if (this.playerAttackTimer > 0) this.playerAttackTimer -= dt;
    if (this.playerCastTimer > 0) this.playerCastTimer -= dt;
    if (this.playerHitFlash > 0) this.playerHitFlash -= dt;

    if (this.stats.staminaBoostTimer > 0) {
      this.stats.staminaBoostTimer = Math.max(0, this.stats.staminaBoostTimer - dt);
      if (this.stats.staminaBoostTimer === 0) {
        this.syncControllerSpeed();
      }
    }

    // Auto-Weather Cycle
    if (this.autoWeatherCycle) {
      this.weatherCycleTimer -= dt;
      if (this.weatherCycleTimer <= 0) {
        this.weatherCycleTimer = 75;
        const order: WeatherKind[] = ['clear', 'rain', 'ash-storm', 'snow'];
        const nextWeather = order[(order.indexOf(this.weather) + 1) % order.length];
        this.setWeather(nextWeather);
        const wMeta = WEATHER_OPTIONS.find((w) => w.id === nextWeather);
        if (wMeta) {
          this.callbacks.onCipherComms('REBIND', `Weather front shifting: ${wMeta.label} (${wMeta.effect}).`);
        }
      }
    }

    const energyRegenMult =
      (this.stats.unlockedSkills.includes('amber-overcharge') ? 1.4 : 1) *
      (this.stats.disease === 'static-blight' ? 0.5 : 1);
    this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + dt * 9.5 * energyRegenMult);

    const keyX = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
    const keyZ = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const moveX = THREE.MathUtils.clamp(keyX + this.touchMove.x, -1, 1);
    const moveZ = THREE.MathUtils.clamp(keyZ + this.touchMove.z, -1, 1);
    const touchMagnitude = Math.hypot(this.touchMove.x, this.touchMove.z);
    const wantsSprint = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchSprint);

    if (this.keys['KeyQ']) this.controller.cameraYaw += dt * 2.2;
    if (this.keys['KeyC']) this.controller.cameraYaw -= dt * 2.2;

    const prevPos = _vec3B.copy(this.controller.position);

    if (this.activeVehicle) {
      // Drivable Vehicle Physics
      const v = this.activeVehicle;
      const throttle = moveZ;
      const steer = moveX;
      const topSpeed = v.maxSpeed * (wantsSprint ? 1.32 : 1.0);
      const targetSpeed = throttle * topSpeed;
      v.speed = THREE.MathUtils.damp(v.speed, targetSpeed, throttle !== 0 ? 4.5 : 3.0, dt);

      if (Math.abs(v.speed) > 0.35) {
        const turnSign = v.speed >= 0 ? 1 : -1;
        v.yaw -= steer * turnSign * 2.15 * dt;
      }

      v.position.x += Math.sin(v.yaw) * v.speed * dt;
      v.position.z += Math.cos(v.yaw) * v.speed * dt;
      const distSq = v.position.x * v.position.x + v.position.z * v.position.z;
      if (distSq > 80 * 80) {
        const d = Math.sqrt(distSq);
        v.position.x *= 80 / d;
        v.position.z *= 80 / d;
        v.speed *= 0.25;
      }
      v.position.y = groundHeightAt(v.position.x, v.position.z);
      v.mesh.position.copy(v.position);
      v.mesh.rotation.y = v.yaw;
      for (const wheel of v.wheels) {
        wheel.rotation.x += v.speed * dt * 1.4;
      }

      this.controller.position.set(v.position.x, v.position.y + 0.4, v.position.z);
      this.controller.yaw = v.yaw;
      this.controller.cameraYaw = THREE.MathUtils.damp(this.controller.cameraYaw, v.yaw + Math.PI, 2.8, dt);

      // Vehicle Ram Damage against Enemies
      if (Math.abs(v.speed) > 7.5 && this.vehicleRamCooldown <= 0) {
        for (const enemy of this.world.enemies) {
          if (!enemy.alive) continue;
          if (enemy.position.distanceTo(v.position) < 2.5) {
            this.vehicleRamCooldown = 0.45;
            this.damageEnemy(enemy, Math.round(28 + Math.abs(v.speed) * 1.6), 0xf59e0b, true);
            break;
          }
        }
      }

      this.jumpQueued = false;
      this.dropQueued = false;
      this.slideQueued = false;
      this.glideQueued = false;
    } else {
      // Mounted boost draws on mount stamina, not the player's; on foot
      // sprint is exactly as before.
      const canSprint = this.mountedMount
        ? wantsSprint && canBoostMount(this.mountStaminaValue)
        : wantsSprint && (this.stats.stamina > 2 || this.stats.staminaBoostTimer > 0);
      this.controller.update(
        dt,
        {
          moveX,
          moveZ,
          jumpPressed: this.jumpQueued,
          dropPressed: this.dropQueued,
          slidePressed: this.slideQueued,
          glideTogglePressed: this.glideQueued,
          sprint: canSprint,
          moveMagnitude: keyX !== 0 || keyZ !== 0 ? 1 : touchMagnitude,
        },
        groundHeightAt,
        this.world.colliders,
        82,
      );
      this.jumpQueued = false;
      this.dropQueued = false;
      this.slideQueued = false;
      this.glideQueued = false;
    }

    // Stamina Drain & Regeneration
    const horizSpeed = this.activeVehicle
      ? Math.abs(this.activeVehicle.speed)
      : Math.hypot(this.controller.velocity.x, this.controller.velocity.z);
    const aeroMult = this.stats.equippedModules.includes('aero-thruster') ? 0.6 : 1.0;
    const isDrainingStamina =
      !this.activeVehicle &&
      !this.mountedMount &&
      this.stats.staminaBoostTimer <= 0 &&
      ((wantsSprint && horizSpeed > 1.2) ||
        this.controller.gluedToWall ||
        this.controller.isClimbing ||
        this.controller.isGliding);

    if (isDrainingStamina) {
      const drainRate = (this.controller.isGliding ? 8.5 : 14.5) * aeroMult;
      this.stats.stamina = Math.max(0, this.stats.stamina - drainRate * dt);
    } else {
      const regenBase = this.controller.isGrounded || this.activeVehicle ? 19 : 9.5;
      const sanctuaryMult = this.stats.zoneId === 'sanctuary' ? 1.45 : 1.0;
      this.stats.stamina = Math.min(this.stats.maxStamina, this.stats.stamina + regenBase * sanctuaryMult * dt);
    }

    // Mount stamina: boost (Shift at speed) drains the mount's pool;
    // cruising, idling and being dismounted all refill it.
    const mountPool = this.mountedMount ?? this.selectedMount;
    if (mountPool) {
      const boosting = Boolean(this.mountedMount) && wantsSprint && horizSpeed > 1.2;
      this.mountStaminaValue = stepMountStamina(this.mountStaminaValue, mountPool, boosting, dt);
      this.syncMountStats();
    }

    // Update Biome Zone & Sanctuary Effects
    const currentZone = this.resolveZone(this.controller.position.x, this.controller.position.z);
    this.stats.zoneId = currentZone;
    if (currentZone !== this.lastZoneAnnounced) {
      this.lastZoneAnnounced = currentZone;
      const zMeta = WORLD_ZONES[currentZone];
      this.callbacks.onCipherComms('REBIND', `Entered ${zMeta.name} — ${zMeta.subtitle}`);
    }

    // Rechargeable Battery Pack Auto-Recharge
    let batteryRate = currentZone === 'sanctuary' ? 5.8 : 2.4;
    for (const p of this.world.pylons) {
      if (p.activated && p.position.distanceTo(this.controller.position) < 9.5) {
        batteryRate += 5.0;
        break;
      }
    }
    if (this.stats.ownedUpgrades.includes('battery-overhaul')) batteryRate *= 1.8;
    if (this.stats.equippedModules.includes('dynamo-battery')) batteryRate *= 1.6;
    this.stats.batteryCharge = Math.min(100, this.stats.batteryCharge + batteryRate * dt);

    if (this.stats.immunityTimer > 0) {
      this.stats.immunityTimer = Math.max(0, this.stats.immunityTimer - dt);
    }

    // Sanctuary Safe Zone Cleansing & GTA Threat Heat Cooldown
    if (currentZone === 'sanctuary') {
      if (this.stats.contamination > 0 || this.stats.disease !== 'none') {
        this.stats.contamination = Math.max(0, this.stats.contamination - dt * 26);
        if (this.stats.contamination <= 0 && this.stats.disease !== 'none') {
          this.stats.disease = 'none';
          this.syncControllerSpeed();
          this.callbacks.onCipherComms('REBIND', 'Sanctuary air scrubbers purged active infection.');
        }
      }
      if (this.heatScore > 0) {
        this.heatScore = Math.max(0, this.heatScore - dt * 1.4);
        this.stats.wantedLevel = Math.floor(this.heatScore / 2);
      }
    } else if (this.stats.immunityTimer <= 0) {
      // Contagion accumulation from harsh zones & weather
      let hazardRate = 0;
      let candidateDisease: 'ash-rot' | 'static-blight' | 'chill-fever' = 'ash-rot';
      if (currentZone === 'ashlands') {
        hazardRate += 4.2;
        candidateDisease = 'ash-rot';
      } else if (currentZone === 'tower-sector' && !this.stats.towerStabilized) {
        hazardRate += 5.0;
        candidateDisease = 'static-blight';
      }
      if (this.weather === 'ash-storm') {
        hazardRate += 4.8;
        candidateDisease = 'ash-rot';
      } else if (this.weather === 'snow') {
        hazardRate += 3.2;
        candidateDisease = 'chill-fever';
      } else if (this.weather === 'rain') {
        hazardRate += 1.8;
        candidateDisease = 'chill-fever';
      }

      if (this.stats.ownedUpgrades.includes('bio-filter')) {
        hazardRate *= 0.4;
      }
      if (this.stats.equippedModules.includes('cryo-filter')) {
        hazardRate *= 0.55;
      }

      if (hazardRate > 0 && this.stats.disease === 'none') {
        this.stats.contamination = Math.min(100, this.stats.contamination + hazardRate * dt);
        if (this.stats.contamination >= 100) {
          this.stats.disease = candidateDisease;
          this.syncControllerSpeed();
          const dInfo = DISEASE_INFO[candidateDisease];
          this.callbacks.onCipherComms('CIPHER', `Bio-Alert: Contracted ${dInfo.name}! (${dInfo.effect})`);
        }
      } else if (hazardRate === 0 && this.stats.disease === 'none' && this.stats.contamination > 0) {
        this.stats.contamination = Math.max(0, this.stats.contamination - dt * 3.5);
      }
    }

    // Active Disease Ticks
    if (this.stats.disease === 'ash-rot') {
      this.stats.hp = Math.max(1, this.stats.hp - dt * 1.5);
    } else if (this.stats.disease === 'static-blight') {
      this.stats.hp = Math.max(1, this.stats.hp - dt * 1.0);
    }

    // Fortnite Deployable Hardlight Cover Tick + Healing Aura
    for (let i = this.deployableCovers.length - 1; i >= 0; i--) {
      const cov = this.deployableCovers[i];
      cov.life -= dt;
      if (cov.position.distanceTo(this.controller.position) < 3.2 && this.stats.hp < this.stats.maxHp) {
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + dt * 2.5);
      }
      if (cov.life <= 0) {
        this.world.storyGroup.remove(cov.mesh);
        const cIdx = this.world.colliders.indexOf(cov.collider);
        if (cIdx !== -1) this.world.colliders.splice(cIdx, 1);
        this.deployableCovers.splice(i, 1);
      }
    }

    this.stats.isWallRunning = !this.activeVehicle && this.controller.gluedToWall;
    this.stats.isClimbing = !this.activeVehicle && this.controller.isClimbing;
    this.stats.isLedgeHanging = !this.activeVehicle && this.controller.isLedgeHanging;
    this.stats.isGliding = !this.activeVehicle && this.controller.isGliding;
    this.stats.isSliding = !this.activeVehicle && this.controller.isSliding;
    this.stats.isGrounded = this.activeVehicle ? true : this.controller.isGrounded;
    if (!this.activeVehicle && (this.controller.gluedToWall || this.controller.isClimbing || this.controller.isSliding)) {
      if (this.controller.gluedToWall || this.controller.isClimbing) {
        this.stats.wallRunDistance += this.controller.position.distanceTo(prevPos);
      }
      this.wallSparkTimer -= dt;
      if (this.wallSparkTimer <= 0) {
        this.wallSparkTimer = 0.12;
        this.spawnSparks(
          this.controller.position.clone().setY(this.controller.position.y + (this.controller.isSliding ? 0.15 : 0.45)),
          this.controller.isClimbing ? 0x38bdf8 : 0x22c55e,
          3,
        );
      }
      if (!this.wallRunNotified && this.stats.wallRunDistance >= 8) {
        this.wallRunNotified = true;
        this.awardXp(60);
        this.emitMissions();
        this.callbacks.onCipherComms('CIPHER', 'Wall-run & climb mastery unlocked. Keep moving toward the Tower.');
      }
    }

    if (!this.activeVehicle) {
      const mount = this.mountedMount;
      if (mount && this.mountMesh) {
        // Mount visual follows the controller; leg swing / wheel spin and
        // the gait bob scale with speed and stop entirely under reduced
        // motion (the mount still travels at full speed).
        const speedRatio = Math.min(1, horizSpeed / Math.max(1, mount.boostSpeed));
        this.mountBobPhase += dt * (2.2 + horizSpeed * 0.85);
        const bob = this.mountReducedMotion ? 0 : Math.abs(Math.sin(this.mountBobPhase)) * 0.055 * speedRatio;
        // The patrol-drone rig hovers at y=1.65 before scaling; drop it so
        // its hull top meets the catalogue seat height.
        const meshYOffset = mount.rig === 'patrol-drone' ? -1.15 : 0;
        this.mountMesh.position.set(
          this.controller.position.x,
          this.controller.position.y + meshYOffset + bob,
          this.controller.position.z,
        );
        this.mountMesh.rotation.y = this.controller.yaw;
        this.mountLegs.forEach((leg, i) => {
          leg.rotation.x = this.mountReducedMotion
            ? 0
            : Math.sin(this.mountBobPhase + (i % 2) * Math.PI) * 0.55 * speedRatio;
        });
        for (const wheel of this.mountWheels) {
          wheel.rotation.x += horizSpeed * dt * 1.4;
        }
      }
      this.playerRig.root.position.copy(this.controller.position);
      if (mount) this.playerRig.root.position.y += mount.seatHeight;
      this.playerRig.root.rotation.y = this.controller.yaw;

      const groundY = groundHeightAt(this.controller.position.x, this.controller.position.z);
      this.playerShadow.position.set(this.controller.position.x, groundY + 0.03, this.controller.position.z);
      const heightGap = Math.max(0, this.controller.position.y - groundY);
      const shadowScale = Math.max(0.35, 1 - heightGap * 0.18);
      this.playerShadow.scale.setScalar(shadowScale);

      animateCharacterRig(
        this.playerRig,
        {
          // Seated rider: no run cycle while mounted (pose applied below).
          speed: this.mountedMount ? 0 : horizSpeed,
          isGrounded: this.controller.isGrounded,
          isWallRunning: this.controller.gluedToWall,
          isClimbing: this.controller.isClimbing,
          isLedgeHanging: this.controller.isLedgeHanging,
          isGliding: this.controller.isGliding,
          isSliding: this.controller.isSliding,
          isVaulting: this.controller.vaultTimer > 0,
          wallSide: this.controller.wallSide,
          attackTimer: this.playerAttackTimer,
          castTimer: this.playerCastTimer,
          isBlocking: false,
          hitFlashTimer: this.playerHitFlash,
          elapsed,
        },
        dt,
      );
      if (this.mountedMount) {
        // Seated pose over the idle animation: knees bent, hands forward.
        this.playerRig.leftLeg.rotation.x = -1.15;
        this.playerRig.rightLeg.rotation.x = -1.15;
        this.playerRig.leftArm.rotation.x = -0.4;
        this.playerRig.rightArm.rotation.x = -0.4;
      }
      this.applyActiveEmote(this.playerRig);
    }

    const orbGoalX = this.controller.position.x - Math.cos(this.controller.yaw) * 0.75;
    const orbGoalZ = this.controller.position.z + Math.sin(this.controller.yaw) * 0.75;
    const orbGoalY = this.controller.position.y + 1.75 + Math.sin(elapsed * 2.8) * 0.12;
    this.cipherCompanionOrb.position.x = THREE.MathUtils.damp(this.cipherCompanionOrb.position.x, orbGoalX, 6, dt);
    this.cipherCompanionOrb.position.y = THREE.MathUtils.damp(this.cipherCompanionOrb.position.y, orbGoalY, 6, dt);
    this.cipherCompanionOrb.position.z = THREE.MathUtils.damp(this.cipherCompanionOrb.position.z, orbGoalZ, 6, dt);
    this.cipherCompanionOrb.children[1].rotation.z += dt * 2.4;
    this.cipherCompanionOrb.children[2].rotation.y += dt * 1.9;

    // Collectibles & Loot Drops
    for (const coin of this.world.coins) {
      if (coin.collected) continue;
      coin.mesh.rotation.y += dt * 2.4;
      coin.mesh.position.y = coin.position.y + Math.sin(elapsed * 3 + coin.position.x) * 0.15;
      if (coin.position.distanceTo(this.controller.position.clone().setY(this.controller.position.y + 0.9)) < 1.8) {
        coin.collected = true;
        coin.mesh.visible = false;
        this.stats.coins += 1;
        this.awardXp(30);
        soundFX.playCoin();
        this.spawnSparks(coin.position, coin.isDrop ? 0xa855f7 : 0x22c55e, 12);
        this.emitDamageNumber(coin.position, '+1 SHARD', '#4ade80');
        this.emitMissions();
      }
    }

    // Rebind Med-Pods (Heal + Cleanse Toxins)
    for (const pod of this.world.medPods) {
      if (pod.cooldown > 0) {
        pod.cooldown -= dt;
        pod.mesh.children[0].visible = pod.cooldown <= 0;
        continue;
      }
      pod.mesh.children[0].rotation.y += dt * 1.8;
      if (
        (this.stats.hp < this.stats.maxHp || this.stats.contamination > 0 || this.stats.disease !== 'none') &&
        pod.position.distanceTo(this.controller.position) < 1.8
      ) {
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 35);
        this.stats.contamination = Math.max(0, this.stats.contamination - 50);
        this.stats.disease = 'none';
        this.syncControllerSpeed();
        pod.cooldown = 15;
        pod.mesh.children[0].visible = false;
        soundFX.playHeal();
        this.spawnSparks(pod.position.clone().setY(pod.position.y + 0.8), 0x10b981, 14);
        this.emitDamageNumber(pod.position.clone().setY(pod.position.y + 1.2), '+35 HP / CURED', '#4ade80');
        this.callbacks.onCipherComms('REBIND', 'Rebind Med-Pod absorbed (+35 HP & toxins purged).');
      }
    }

    // Animate Elemental Pylons & Supply Crates
    for (const pylon of this.world.pylons) {
      pylon.crystal.rotation.y += dt * (pylon.activated ? 2.6 : 0.9);
      pylon.crystal.position.y = 1.8 + Math.sin(elapsed * 2.5 + pylon.position.x) * 0.14;
    }
    for (const crate of this.world.crates) {
      if (!crate.opened) {
        crate.ringMesh.rotation.z += dt * 1.6;
      }
    }

    this.ensureParty();
    // Autonomous World AI Handler (Wildlife, Story-Reactive NPCs, Patrol Vehicles & Hostiles)
    const aiCtx = {
      dt,
      elapsed,
      playerPos: this.controller.position,
      playerRecentShot: this.recentShotTimer > 0,
      playerWantedLevel: this.stats.wantedLevel,
      playerHpRatio: this.stats.hp / Math.max(1, this.stats.maxHp),
      playerDisease: this.stats.disease,
      towerStabilized: this.stats.towerStabilized,
      weather: this.weather,
      groundHeightAt,
      deployableCovers: this.deployableCovers,
      onSentryFire: (origin: THREE.Vector3, dir: THREE.Vector3, colorHex: number, damage = 14) => {
        const boltGroup = new THREE.Group();
        const bolt = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 8, 8),
          new THREE.MeshBasicMaterial({ color: colorHex }),
        );
        boltGroup.add(bolt);
        boltGroup.position.copy(origin);
        this.scene.add(boltGroup);
        this.projectiles.push({
          mesh: boltGroup,
          velocity: dir.clone().multiplyScalar(22),
          life: 1.2,
          damage,
          domain: 'wind',
          fromPlayer: false,
          fromSentry: true,
        });
      },
      onEnemyFire: (origin: THREE.Vector3, dir: THREE.Vector3, damage: number, colorHex: number) => {
        const boltGroup = new THREE.Group();
        const bolt = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 8, 8),
          new THREE.MeshBasicMaterial({ color: colorHex }),
        );
        boltGroup.add(bolt);
        boltGroup.position.copy(origin);
        this.scene.add(boltGroup);
        this.projectiles.push({
          mesh: boltGroup,
          velocity: dir.clone().multiplyScalar(17),
          life: 1.35,
          damage,
          domain: 'fire',
          fromPlayer: false,
          fromSentry: false,
        });
      },
      onPlayerDamage: (amount: number, isBoss: boolean) => {
        this.applyPlayerDamage(amount, isBoss);
      },
      partyOrders: Object.fromEntries(this.party.members.map((m) => [m.id, { command: m.command, slot: m.slot }])),
      playerYaw: this.controller.yaw,
      playerSpeed: this.activeVehicle
        ? Math.abs(this.activeVehicle.speed)
        : Math.hypot(this.controller.velocity.x, this.controller.velocity.z),
      difficulty: this.difficulty,
      onPartySupport: () => {
        if (this.partySupportCooldown > 0 || this.stats.hp >= this.stats.maxHp) return;
        const profile = difficultyProfile(this.difficulty);
        this.partySupportCooldown = profile.supportCooldownSeconds;
        const healed = Math.min(profile.supportHeal, this.stats.maxHp - this.stats.hp);
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + profile.supportHeal);
        this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.6), `+${Math.round(healed)} HP · SERA`, '#4ade80');
        this.callbacks.onStatsChange({ ...this.stats });
      },
    };

    this.aiHandler.updateWildlife(this.world.wildlife, aiCtx);
    if (this.partySupportCooldown > 0) this.partySupportCooldown -= dt;
    this.aiHandler.updateFriendlyNpcs(this.world.npcs, this.world.enemies, aiCtx);
    this.aiHandler.updateAutonomousVehicles(this.world.vehicles, aiCtx);
    const { bossNear } = this.aiHandler.updateEnemies(this.world.enemies, aiCtx);

    for (const enemy of this.world.enemies) {
      if (enemy.alive) {
        enemy.hpBarGroup.lookAt(this.camera.position);
      }
    }

    if (bossNear) {
      this.lastBossActive = true;
      this.callbacks.onBossChange({
        active: true,
        name: bossNear.name,
        hp: bossNear.hp,
        maxHp: bossNear.maxHp,
      });
    } else if (this.lastBossActive) {
      this.lastBossActive = false;
      this.callbacks.onBossChange({ active: false, name: '', hp: 0, maxHp: 1 });
    }

    // Nearby Interactive Prompts
    const distCipher = Math.hypot(this.controller.position.x - -4.8, this.controller.position.z - 12.5);
    const distTower = Math.hypot(this.controller.position.x - 0, this.controller.position.z - -13);
    let nextPrompt: NearbyPrompt = { type: null, label: '' };

    if (this.activeVehicle) {
      nextPrompt = { type: 'vehicle', targetId: this.activeVehicle.id, label: `[E] Exit ${this.activeVehicle.name}` };
    } else if (distCipher < 3.5) {
      nextPrompt = { type: 'cipher', label: '[E] Open Cipher Terminal' };
    } else if (distTower < 5.5) {
      nextPrompt = {
        type: 'tower',
        label: this.stats.towerStabilized ? '[E] Inspect Stabilised Tower' : '[E] Stabilise Rebind Tower 01',
      };
    }

    if (!nextPrompt.type) {
      for (const crate of this.world.crates) {
        if (!crate.opened && Math.hypot(this.controller.position.x - crate.position.x, this.controller.position.z - crate.position.z) < 3.4) {
          nextPrompt = { type: 'crate', targetId: crate.id, label: `[E] Loot ${crate.label}` };
          break;
        }
      }
    }
    if (!nextPrompt.type) {
      for (const veh of this.world.vehicles) {
        if (!veh.autonomous && Math.hypot(this.controller.position.x - veh.position.x, this.controller.position.z - veh.position.z) < 3.8) {
          nextPrompt = { type: 'vehicle', targetId: veh.id, label: `[E] Drive ${veh.name}` };
          break;
        }
      }
    }
    if (!nextPrompt.type) {
      for (const npc of this.world.npcs) {
        if (Math.hypot(this.controller.position.x - npc.position.x, this.controller.position.z - npc.position.z) < 3.6) {
          nextPrompt = {
            type: npc.role === 'scout' ? 'scout' : 'npc',
            targetId: npc.id,
            label: `[E] Talk to ${npc.name}`,
          };
          break;
        }
      }
    }
    if (!nextPrompt.type) {
      for (const pylon of this.world.pylons) {
        if (Math.hypot(this.controller.position.x - pylon.position.x, this.controller.position.z - pylon.position.z) < 3.4) {
          nextPrompt = {
            type: 'pylon',
            targetId: pylon.domain,
            label: pylon.activated
              ? `${DOMAINS[pylon.domain].name} Pylon Aligned`
              : `[E] Align ${DOMAINS[pylon.domain].name} Pylon`,
          };
          break;
        }
      }
    }

    const promptKey = `${nextPrompt.type ?? 'none'}:${nextPrompt.targetId ?? ''}:${nextPrompt.label}`;
    if (promptKey !== this.lastPromptKey) {
      this.lastPromptKey = promptKey;
      this.callbacks.onNearbyPrompt(nextPrompt);
    }

    // Camera Positioning (Third-Person, First-Person, or 2.5D Fixed).
    // Mounted, the eye/target lift by part of the seat height so the
    // rider and mount stay framed; no FOV kick (reduced-motion safe).
    const seatLift = this.mountedMount ? this.mountedMount.seatHeight * 0.55 : 0;
    if (this.stats.cameraMode === 'first-person') {
      const eyeX = this.controller.position.x;
      const eyeY = this.controller.position.y + 1.56 + seatLift;
      const eyeZ = this.controller.position.z;
      this.camera.position.set(eyeX, eyeY, eyeZ);
      const lookX = eyeX - Math.sin(this.controller.cameraYaw) * 8;
      const lookY = eyeY - Math.sin(this.controller.cameraPitch) * 6;
      const lookZ = eyeZ - Math.cos(this.controller.cameraYaw) * 8;
      this.camera.lookAt(lookX, lookY, lookZ);
    } else if (this.stats.cameraMode === 'top-down-25d') {
      const targetX = this.controller.position.x;
      const targetY = this.controller.position.y + 13.5;
      const targetZ = this.controller.position.z + 11.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 8, dt);
      this.camera.lookAt(this.controller.position.x, this.controller.position.y + 0.8, this.controller.position.z);
    } else {
      const dist = this.activeVehicle || this.mountedMount
        ? Math.max(this.controller.cameraDistance, 7.6)
        : this.controller.cameraDistance;
      const camX =
        this.controller.position.x +
        Math.sin(this.controller.cameraYaw) * Math.cos(this.controller.cameraPitch) * dist;
      const camY =
        this.controller.position.y + 1.6 + seatLift + Math.sin(this.controller.cameraPitch) * dist;
      const camZ =
        this.controller.position.z +
        Math.cos(this.controller.cameraYaw) * Math.cos(this.controller.cameraPitch) * dist;

      const minGround = groundHeightAt(camX, camZ) + 0.6;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camX, 12, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, Math.max(minGround, camY), 12, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camZ, 12, dt);

      _camTarget.set(
        this.controller.position.x,
        this.controller.position.y + 1.32 + seatLift,
        this.controller.position.z,
      );
      this.camera.lookAt(_camTarget);
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.callbacks.onStatsChange({ ...this.stats });
    }

    this.minimapSyncTimer += dt;
    if (this.minimapSyncTimer >= 0.14) {
      this.minimapSyncTimer = 0;
      this.callbacks.onMinimapUpdate({
        playerX: this.controller.position.x,
        playerZ: this.controller.position.z,
        playerYaw: this.controller.yaw,
        enemies: this.world.enemies.filter((e) => e.alive).map((e) => ({ x: e.position.x, z: e.position.z, isBoss: e.isBoss })),
        coins: this.world.coins.filter((c) => !c.collected).map((c) => ({ x: c.position.x, z: c.position.z })),
        pylons: this.world.pylons.map((p) => ({
          x: p.position.x,
          z: p.position.z,
          color: DOMAINS[p.domain].color,
          activated: p.activated,
          label: DOMAINS[p.domain].name[0],
        })),
        medPods: this.world.medPods.map((m) => ({
          x: m.position.x,
          z: m.position.z,
          ready: m.cooldown <= 0,
        })),
        covers: this.deployableCovers.map((c) => ({
          x: c.position.x,
          z: c.position.z,
        })),
        vehicles: this.world.vehicles.filter((v) => !v.autonomous).map((v) => ({
          x: v.position.x,
          z: v.position.z,
          occupied: v.occupied,
        })),
        npcs: this.world.npcs.map((n) => {
          const now = scheduleAt(n.id, elapsed);
          return {
            x: n.position.x,
            z: n.position.z,
            role: n.role,
            id: n.id,
            name: n.name,
            activity: now.activity,
            clockLabel: now.clockLabel,
          };
        }),
        wildlife: this.world.wildlife.map((w) => ({
          x: w.position.x,
          z: w.position.z,
          kind: w.kind,
        })),
        crates: this.world.crates.filter((cr) => !cr.opened).map((cr) => ({
          x: cr.position.x,
          z: cr.position.z,
          opened: cr.opened,
        })),
      });
    }
  }

  private updateFighting(dt: number, elapsed: number): void {
    if (!this.fighter1Rig || !this.fighter2Rig) return;

    if (this.playback) {
      this.updateReplayPlayback(dt, elapsed);
      return;
    }

    if (this.recorder) {
      const isLocal2P = this.fightState.vsMode === 'local-2p';
      const heldMask =
        (this.keys['KeyA'] || (!isLocal2P && this.keys['ArrowLeft']) || this.touchMove.x < -0.3 ? INPUT_BITS.left : 0)
        | (this.keys['KeyD'] || (!isLocal2P && this.keys['ArrowRight']) || this.touchMove.x > 0.3 ? INPUT_BITS.right : 0)
        | (this.keys['KeyS'] || (!isLocal2P && this.keys['ArrowDown']) || this.touchBlock ? INPUT_BITS.block : 0)
        | (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchSprint ? INPUT_BITS.sprint : 0);
      this.recorder.advance(dt, heldMask, () => [
        this.fighter1Pos.x, this.fighter1Pos.y,
        this.fighter2Pos.x, this.fighter2Pos.y,
        this.fightState.p1Hp, this.fightState.p2Hp,
        this.fightState.p1Energy, this.fightState.p2Energy,
        (this.f1Blocking ? GHOST_FLAGS.p1Block : 0)
        | (this.f1AttackTimer > 0 ? GHOST_FLAGS.p1Attack : 0)
        | (this.f1CastTimer > 0 ? GHOST_FLAGS.p1Cast : 0)
        | (this.f1HitFlash > 0 ? GHOST_FLAGS.p1Hit : 0)
        | (this.f2Blocking ? GHOST_FLAGS.p2Block : 0)
        | (this.f2AttackTimer > 0 ? GHOST_FLAGS.p2Attack : 0)
        | (this.f2CastTimer > 0 ? GHOST_FLAGS.p2Cast : 0)
        | (this.f2HitFlash > 0 ? GHOST_FLAGS.p2Hit : 0)
        | (this.f1Facing > 0 ? GHOST_FLAGS.p1FacingRight : 0)
        | ((Math.min(3, Math.max(1, this.fightState.round)) - 1) << 9),
      ]);
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    if (this.f1AttackTimer > 0) this.f1AttackTimer -= dt;
    if (this.f2AttackTimer > 0) this.f2AttackTimer -= dt;
    if (this.f1CastTimer > 0) this.f1CastTimer -= dt;
    if (this.f2CastTimer > 0) this.f2CastTimer -= dt;
    if (this.f1HitFlash > 0) this.f1HitFlash -= dt;
    if (this.f2HitFlash > 0) this.f2HitFlash -= dt;

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0 && this.fightState.calloutText) {
        this.fightState.calloutText = '';
      }
    }

    if (this.fightState.phase === 'fight') {
      const isTraining = this.fightState.vsMode === 'training';
      if (!isTraining) {
        this.fightState.timer = Math.max(0, this.fightState.timer - dt);
        if (this.fightState.timer <= 0) {
          this.finishFightRound();
        }
      } else {
        this.fightState.timer = 99;
        if (this.trainingRegenDelay > 0) {
          this.trainingRegenDelay -= dt;
        } else {
          this.fightState.p1Hp = Math.min(100, this.fightState.p1Hp + dt * 35);
          this.fightState.p2Hp = Math.min(this.fightState.p2MaxHp, this.fightState.p2Hp + dt * 35);
          this.fightState.p1Energy = Math.min(100, this.fightState.p1Energy + dt * 28);
          this.fightState.p2Energy = Math.min(100, this.fightState.p2Energy + dt * 28);
          if (this.fightState.p2Hp >= this.fightState.p2MaxHp - 1) this.fightState.p1Combo = 0;
        }
      }

      const isLocal2P = this.fightState.vsMode === 'local-2p';
      const keyDir =
        (this.keys['KeyD'] || (!isLocal2P && this.keys['ArrowRight']) ? 1 : 0) -
        (this.keys['KeyA'] || (!isLocal2P && this.keys['ArrowLeft']) ? 1 : 0);
      const p1Dir = keyDir !== 0 ? keyDir
        : Math.abs(this.touchMove.x) < 0.3 ? 0 : this.touchMove.x;
      this.f1Blocking = Boolean(this.keys['KeyS'] || (!isLocal2P && this.keys['ArrowDown']) || this.touchBlock);
      const p1Speed = this.f1Blocking ? 2.2 : (this.keys['ShiftLeft'] || this.touchSprint) ? 10.2 : 6.4;
      this.fighter1Vel.x = THREE.MathUtils.damp(this.fighter1Vel.x, p1Dir * p1Speed, 14, dt);

      if (isLocal2P) {
        const p2Dir = (this.keys['ArrowRight'] ? 1 : 0) - (this.keys['ArrowLeft'] ? 1 : 0);
        this.f2Blocking = Boolean(this.keys['ArrowDown']);
        const p2Speed = this.f2Blocking ? 2.2 : 6.4;
        this.fighter2Vel.x = THREE.MathUtils.damp(this.fighter2Vel.x, p2Dir * p2Speed, 14, dt);
      } else if (isTraining) {
        this.f2Blocking = false;
        this.fighter2Vel.x = THREE.MathUtils.damp(this.fighter2Vel.x, 0, 12, dt);
      } else {
        this.f2AiDecisionTimer -= dt;
        const dx = this.fighter1Pos.x - this.fighter2Pos.x;
        const dist = Math.abs(dx);
        const diffProfile = difficultyProfile(this.difficulty);
        const stageAggro = Math.max(-0.1, (this.fightState.vsMode === 'arcade' ? (this.fightState.arcadeStage - 1) * 0.04 : 0) + this.fightOptions.aiAggroBonus + diffProfile.cpuAggroBonus);
        if (this.f2AiDecisionTimer <= 0) {
          // Seeded RNG: the recorded match seed reproduces these choices.
          this.f2AiDecisionTimer = (Math.max(0.16, 0.28 - stageAggro) + this.fightRng() * 0.22) * diffProfile.cpuDecisionMult;
          if (this.fightState.p2Energy >= 100 && dist > 1.8 && this.fightRng() < 0.65) {
            this.f2AiAction = 'super';
          } else if (dist > 3.2) {
            this.f2AiAction = this.fightState.p2Energy >= 35 && this.fightRng() < 0.36 ? 'special' : 'approach';
          } else if (dist < 1.85 && this.f1Blocking && this.fightRng() < 0.4) {
            this.f2AiAction = 'throw';
          } else if (dist < 2.25) {
            const r = this.fightRng();
            if (r < 0.34) this.f2AiAction = 'light';
            else if (r < 0.58) this.f2AiAction = 'heavy';
            else if (r < 0.76) this.f2AiAction = 'block';
            else this.f2AiAction = 'retreat';
          } else {
            this.f2AiAction = 'approach';
          }
        }

        this.f2Blocking = this.f2AiAction === 'block';
        let p2DesiredVx = 0;
        if (this.f2AiAction === 'approach') p2DesiredVx = Math.sign(dx) * (5.2 + stageAggro * 12);
        else if (this.f2AiAction === 'retreat') p2DesiredVx = -Math.sign(dx) * 4.5;
        else if (this.f2AiAction === 'light') this.performFightAttack('p2', 'light');
        else if (this.f2AiAction === 'heavy') this.performFightAttack('p2', 'heavy');
        else if (this.f2AiAction === 'special') this.performFightAttack('p2', 'special');
        else if (this.f2AiAction === 'throw') this.performFightAttack('p2', 'throw');
        else if (this.f2AiAction === 'super') this.performFightAttack('p2', 'super');

        this.fighter2Vel.x = THREE.MathUtils.damp(this.fighter2Vel.x, p2DesiredVx, 12, dt);
      }
    } else {
      this.fighter1Vel.x = THREE.MathUtils.damp(this.fighter1Vel.x, 0, 10, dt);
      this.fighter2Vel.x = THREE.MathUtils.damp(this.fighter2Vel.x, 0, 10, dt);
    }

    for (const [pos, vel] of [
      [this.fighter1Pos, this.fighter1Vel],
      [this.fighter2Pos, this.fighter2Vel],
    ] as [THREE.Vector3, THREE.Vector3][]) {
      vel.y += -26 * dt;
      pos.x = THREE.MathUtils.clamp(pos.x + vel.x * dt, -11.2, 11.2);
      pos.y += vel.y * dt;
      if (pos.y <= 0) {
        pos.y = 0;
        vel.y = 0;
      }
    }

    const sep = this.fighter2Pos.x - this.fighter1Pos.x;
    if (Math.abs(sep) < 1.05 && Math.abs(this.fighter1Pos.y - this.fighter2Pos.y) < 1.2) {
      const push = (1.05 - Math.abs(sep)) * 0.5 * (sep >= 0 ? 1 : -1);
      this.fighter1Pos.x -= push;
      this.fighter2Pos.x += push;
    }

    this.f1Facing = this.fighter2Pos.x >= this.fighter1Pos.x ? 1 : -1;
    this.f2Facing = -this.f1Facing;

    this.fighter1Rig.root.position.copy(this.fighter1Pos);
    this.fighter1Rig.root.rotation.y = this.f1Facing > 0 ? Math.PI / 2 : -Math.PI / 2;

    this.fighter2Rig.root.position.copy(this.fighter2Pos);
    this.fighter2Rig.root.rotation.y = this.f2Facing > 0 ? Math.PI / 2 : -Math.PI / 2;

    animateCharacterRig(
      this.fighter1Rig,
      {
        speed: Math.abs(this.fighter1Vel.x),
        isGrounded: this.fighter1Pos.y <= 0.02,
        isWallRunning: false,
        wallSide: 0,
        attackTimer: this.f1AttackTimer,
        castTimer: this.f1CastTimer,
        isBlocking: this.f1Blocking,
        hitFlashTimer: this.f1HitFlash,
        elapsed,
      },
      dt,
    );
    this.applyActiveEmote(this.fighter1Rig);

    animateCharacterRig(
      this.fighter2Rig,
      {
        speed: Math.abs(this.fighter2Vel.x),
        isGrounded: this.fighter2Pos.y <= 0.02,
        isWallRunning: false,
        wallSide: 0,
        attackTimer: this.f2AttackTimer,
        castTimer: this.f2CastTimer,
        isBlocking: this.f2Blocking,
        hitFlashTimer: this.f2HitFlash,
        elapsed,
      },
      dt,
    );

    if (this.ghostRig && this.ghostReplay) {
      // Advance through intro/round-over too: the recording includes those
      // gaps, so this keeps the ghost in step with the live match clock.
      if (this.fightState.phase !== 'select') this.ghostClockMs += dt * 1000;
      const sample = sampleGhostAt(this.ghostReplay.ghostFrames, this.ghostClockMs);
      this.ghostRig.root.visible = !sample.finished && this.fightState.phase !== 'match-over' && this.fightState.phase !== 'select';
      this.ghostRig.root.position.set(sample.p1x, sample.p1y, -1.5);
      this.ghostRig.root.rotation.y = (sample.flags & GHOST_FLAGS.p1FacingRight) ? Math.PI / 2 : -Math.PI / 2;
      animateCharacterRig(this.ghostRig, {
        speed: sample.p1Speed,
        isGrounded: sample.p1y <= 0.02,
        isWallRunning: false,
        wallSide: 0,
        attackTimer: (sample.flags & GHOST_FLAGS.p1Attack) ? 0.3 : 0,
        castTimer: (sample.flags & GHOST_FLAGS.p1Cast) ? 0.3 : 0,
        isBlocking: Boolean(sample.flags & GHOST_FLAGS.p1Block),
        hitFlashTimer: 0,
        elapsed,
      }, dt);
    }

    const midX = (this.fighter1Pos.x + this.fighter2Pos.x) * 0.5;
    const span = Math.abs(this.fighter1Pos.x - this.fighter2Pos.x);
    const camZ = THREE.MathUtils.clamp(7.5 + span * 0.55, 8.2, 13.5);

    let shakeX = 0;
    let shakeY = 0;
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 1.8);
      shakeX = (Math.random() - 0.5) * this.screenShake;
      shakeY = (Math.random() - 0.5) * this.screenShake;
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, midX, 8, dt) + shakeX;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.3, 8, dt) + shakeY;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camZ, 8, dt);
    this.camera.lookAt(midX, 1.35, 0);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.callbacks.onFightingChange({ ...this.fightState });
    }
  }

  private updateReplayPlayback(dt: number, elapsed: number): void {
    const playback = this.playback;
    if (!playback || !this.fighter1Rig || !this.fighter2Rig) return;
    const { replay } = playback;
    if (playback.playing) {
      playback.clockMs = Math.min(replay.durationMs, playback.clockMs + dt * 1000 * playback.speed);
    }
    const sample = sampleGhostAt(replay.ghostFrames, playback.clockMs);
    this.fighter1Pos.set(sample.p1x, sample.p1y, 0);
    this.fighter2Pos.set(sample.p2x, sample.p2y, 0);
    this.f1Facing = (sample.flags & GHOST_FLAGS.p1FacingRight) ? 1 : -1;
    this.f2Facing = -this.f1Facing;
    this.fightState.round = sample.round;
    this.fightState.p1Hp = Math.max(0, Math.round(sample.p1Hp));
    this.fightState.p2Hp = Math.max(0, Math.round(sample.p2Hp));
    this.fightState.p1Energy = Math.round(sample.p1Energy);
    this.fightState.p2Energy = Math.round(sample.p2Energy);
    this.fightState.bannerText = sample.finished ? 'REPLAY COMPLETE' : 'REPLAY';
    this.fighter1Rig.root.position.copy(this.fighter1Pos);
    this.fighter1Rig.root.rotation.y = this.f1Facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.fighter2Rig.root.position.copy(this.fighter2Pos);
    this.fighter2Rig.root.rotation.y = this.f2Facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    animateCharacterRig(this.fighter1Rig, {
      speed: sample.p1Speed,
      isGrounded: sample.p1y <= 0.02,
      isWallRunning: false,
      wallSide: 0,
      attackTimer: (sample.flags & GHOST_FLAGS.p1Attack) ? 0.3 : 0,
      castTimer: (sample.flags & GHOST_FLAGS.p1Cast) ? 0.3 : 0,
      isBlocking: Boolean(sample.flags & GHOST_FLAGS.p1Block),
      hitFlashTimer: (sample.flags & GHOST_FLAGS.p1Hit) ? 0.15 : 0,
      elapsed,
    }, dt);
    animateCharacterRig(this.fighter2Rig, {
      speed: sample.p2Speed,
      isGrounded: sample.p2y <= 0.02,
      isWallRunning: false,
      wallSide: 0,
      attackTimer: (sample.flags & GHOST_FLAGS.p2Attack) ? 0.3 : 0,
      castTimer: (sample.flags & GHOST_FLAGS.p2Cast) ? 0.3 : 0,
      isBlocking: Boolean(sample.flags & GHOST_FLAGS.p2Block),
      hitFlashTimer: (sample.flags & GHOST_FLAGS.p2Hit) ? 0.15 : 0,
      elapsed,
    }, dt);
    const midX = (sample.p1x + sample.p2x) * 0.5;
    const span = Math.abs(sample.p1x - sample.p2x);
    const camZ = THREE.MathUtils.clamp(7.5 + span * 0.55, 8.2, 13.5);
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, midX, 8, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.3, 8, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camZ, 8, dt);
    this.camera.lookAt(midX, 1.35, 0);
    playback.progressTimer += dt;
    if (playback.progressTimer >= 0.2 || sample.finished) {
      playback.progressTimer = 0;
      this.callbacks.onFightingChange({ ...this.fightState });
      this.callbacks.onReplayProgress?.(playback.clockMs, replay.durationMs, sample.finished);
      if (sample.finished) playback.playing = false;
    }
  }

  private updateProjectilesAndSparks(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.rotation.z += dt * 8;

      let hit = false;
      if (this.mode === 'story' && (p.fromPlayer || p.fromSentry) && this.world) {
        for (const enemy of this.world.enemies) {
          if (!enemy.alive) continue;
          const dist = enemy.position.clone().setY(enemy.position.y + 0.9).distanceTo(p.mesh.position);
          if (dist < (enemy.isBoss ? 1.85 : 1.3)) {
            this.damageEnemy(enemy, p.damage, DOMAINS[p.domain].hex);
            hit = true;
            break;
          }
        }
      } else if (this.mode === 'story' && !p.fromPlayer && !p.fromSentry && this.world) {
        const px = p.mesh.position.x;
        const pz = p.mesh.position.z;
        const hitCover = this.deployableCovers.some(
          (c) => px >= c.collider.minX - 0.3 && px <= c.collider.maxX + 0.3 && pz >= c.collider.minZ - 0.3 && pz <= c.collider.maxZ + 0.3,
        );
        if (hitCover) {
          this.spawnSparks(p.mesh.position.clone(), 0x10b981, 8);
          hit = true;
        } else if (p.mesh.position.distanceTo(this.controller.position.clone().setY(this.controller.position.y + 1.0)) < 1.15) {
          this.applyPlayerDamage(p.damage, false);
          hit = true;
        }
      } else if (this.mode === 'fighting' && this.fightState.phase === 'fight') {
        if (p.owner === 'p1') {
          if (Math.abs(p.mesh.position.x - this.fighter2Pos.x) < 0.9 && Math.abs(p.mesh.position.y - (this.fighter2Pos.y + 1.0)) < 1.3) {
            this.applyFightDamage('p2', this.f2Blocking ? 6 : p.damage, true, Math.sign(p.velocity.x));
            hit = true;
          }
        } else if (p.owner === 'p2') {
          if (Math.abs(p.mesh.position.x - this.fighter1Pos.x) < 0.9 && Math.abs(p.mesh.position.y - (this.fighter1Pos.y + 1.0)) < 1.3) {
            this.applyFightDamage('p1', this.f1Blocking ? 6 : p.damage, true, Math.sign(p.velocity.x));
            hit = true;
          }
        }
      }

      if (hit || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.velocity.y -= 16 * dt;
      s.mesh.position.addScaledVector(s.velocity, dt);
      s.mesh.scale.setScalar(Math.max(0.01, s.life / s.maxLife));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }
  }

  private animateAmbientWorld(dt: number, elapsed: number): void {
    if (!this.world) return;
    this.world.updateTerrain(elapsed);
    this.world.towerCore.rotation.y += dt * 1.1;
    this.world.towerCore.position.y = 6.2 + Math.sin(elapsed * 2) * 0.28;
    const targetBeamColor = this.stats.towerStabilized ? 0x22c55e : 0xa855f7;
    (this.world.towerBeam.material as THREE.MeshBasicMaterial).color.setHex(targetBeamColor);
    if (this.stats.towerStabilized && !this.towerStabilizeAnnounced) {
      this.towerStabilizeAnnounced = true;
      (this.world.towerCore.material as THREE.MeshStandardMaterial).emissive.setHex(0x16a34a);
    }

    this.world.towerRings.forEach((ring, idx) => {
      ring.rotation.z += dt * (0.7 + idx * 0.35) * (idx % 2 === 0 ? 1 : -1);
    });

    for (const cNpc of this.world.cipherNpcs) {
      const orb = cNpc.children[2];
      if (orb) {
        orb.position.y = 1.85 + Math.sin(elapsed * 2.5) * 0.1;
      }
    }

    if (this.weather !== 'clear') {
      this.world.rainPoints.position.set(this.camera.position.x, 0, this.camera.position.z);
      const posAttr = this.world.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      const fallSpeed = this.weather === 'rain' ? 22 : this.weather === 'ash-storm' ? 7 : 3.6;
      const driftX = this.weather === 'ash-storm' ? 9 : this.weather === 'snow' ? Math.sin(elapsed * 1.4) * 1.6 : 0;
      for (let i = 0; i < posAttr.count; i++) {
        let px = posAttr.getX(i) + dt * driftX;
        let py = posAttr.getY(i) - dt * fallSpeed;
        if (py < 0) py = 24;
        if (px > 26) px -= 52;
        if (px < -26) px += 52;
        posAttr.setX(i, px);
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const rawDt = Math.min(this.clock.getDelta(), 0.05);
      const dt = this.paused ? 0 : rawDt;
      const elapsed = this.clock.getElapsedTime() - this.elapsedOffsetSec
        - (this.paused ? (performance.now() - this.pauseStartedMs) / 1000 : 0);

      this.animateAmbientWorld(dt, elapsed);
      if (!this.storySceneShot) this.updateProjectilesAndSparks(dt);

      if (this.mode === 'menu') {
        if (this.playerRig) {
          // No locomotion animation in the menu: reset then pose, so an
          // expired (incl. reduced-motion static) emote never freezes.
          this.playerRig.bodyGroup.rotation.set(0, 0, 0);
          this.playerRig.bodyGroup.position.y = 0;
          this.playerRig.headGroup.rotation.x = 0;
          this.playerRig.leftArm.rotation.set(0, 0, 0.08);
          this.playerRig.rightArm.rotation.set(0, 0, -0.08);
          this.applyActiveEmote(this.playerRig);
        }
        const angle = elapsed * 0.16;
        this.camera.position.set(Math.sin(angle) * 24, 9.5 + Math.sin(elapsed * 0.3) * 1.2, Math.cos(angle) * 24 - 4);
        this.camera.lookAt(0, 3.8, -12);
      } else if (this.mode === 'story' && !this.paused) {
        this.updateStory(dt, elapsed);
      } else if (this.mode === 'fighting' && !this.paused) {
        this.updateFighting(dt, elapsed);
      } else if (this.mode === 'customizer' && !this.paused) {
        if (!this.isDraggingCamera) {
          this.customPreviewYaw += dt * 0.35;
        }
        this.customPreviewGroup.rotation.y = this.customPreviewYaw;
        if (this.customPreviewRig) {
          // Preview rig has no locomotion animation; reset then pose so
          // emotes layer cleanly and never accumulate.
          this.customPreviewRig.bodyGroup.rotation.set(0, 0, 0);
          this.customPreviewRig.bodyGroup.position.y = 0;
          this.customPreviewRig.headGroup.rotation.x = 0;
          this.customPreviewRig.leftArm.rotation.set(0, 0, 0.08);
          this.customPreviewRig.rightArm.rotation.set(0, 0, -0.08);
          this.applyActiveEmote(this.customPreviewRig);
        }
        this.camera.position.set(0, 1.35, this.customPreviewZoom);
        this.camera.lookAt(0, 0.95, 0);
      }

      if (this.world) {
        this.world.skyDome.position.copy(this.camera.position);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    tick();
  }

  public dispose(): void {
    this.disposed = true;
    this.clearGhostRacer();
    this.playback = null;
    this.recorder = null;
    this.matchToken += 1;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

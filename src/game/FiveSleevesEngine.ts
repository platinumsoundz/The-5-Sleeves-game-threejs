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
  rollBonusMaterial,
  rollCrateBonusLoot,
  salvageForDefeat,
  sanitiseMaterials,
} from './crafting';
import { lootName, rarityOf } from './rarity';
import { ECONOMY, xpForNextLevel } from './economy';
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
import {
  cheatEffects, fireCheatGun as fireCheatGunPure, stepCheatVehicle,
  type CheatEffects,
} from './ranksCheats';
import { buildQuestChain, summariseQuestChain } from './questChain';
import { scheduleAt } from './npcStory';
import type { StoryCameraShot } from './storyScenes';
import { commandForKey, createParty, cycleSelection, deserializeParty, issueCommand, partyCommandLabel, selectMember, serializeParty, type PartyCommand, type PartyState } from './party';
import {
  RemoteOperativeRenderer, RemoteOperativeTracker, sanitizeRemoteElement,
  type RemotePartyUpdate,
} from './remoteOperatives';
import type { PeerElement } from './peerCoop';
import { applyDifficultyToEnemyStats, difficultyProfile, sanitizeDifficulty, DEFAULT_DIFFICULTY, type DifficultyId } from './difficulty';
import { WorldHandles, buildWorlds, createContactShadowTexture, groundHeightAt } from './worldBuilder';
import {
  applyRealisticEnvironment, buildKaykitEnvironment, envTierForHints, planEnvScatter,
  type EnvHandle, type EnvPlacement, type EnvScatterZone,
} from './kaykitEnvironment';
import {
  TOWER_ASCENT, towerStationMessage, towerStationPromptLabel,
  usableTowerStation,
} from './blueprintWorld';
import {
  PARTICLE_KINDS, advanceDisaster, atmosphereAt, blendAtmosphere, createDisasterState,
  disasterSnapshot, hourAt, isSheltered, spiritConvergenceAt, stepParticleField,
  type AtmospherePlan, type DisasterKind, type DisasterState,
} from './worldAtmosphere';
import {
  clampPrestigeTier,
  loadPrestige,
  prestigeEligibility,
  prestigeScaling,
  scaleEnemyStats,
} from './prestige';
import { raidPartyEffect } from './raid';
import {
  armourAbilities, armourBonuses, emptyArmourState, normalizeArmourState,
  type ActiveAbility, type ArmourState,
} from './armourAccessories';
import {
  isParryTiming, lanternLight, parryWindowSeconds, scentStrengthAfterNoise,
} from './armourWorldHooks';
import {
  SURVIVAL_ITEMS, SURVIVAL_SOURCES, addSurvivalItem, consumeSurvivalItem, emitScentTrail,
  emptySurvival, harvestSurvivalSource, mapSurvivalSource,
  nearestSurvivalSource, playerScentStrength, sanitizeSurvival,
  scentHudModel, survivalDebuffs, survivalItemById, survivalSnapshot,
  tickSurvival, windAt, type SurvivalState,
} from './survival';
import {
  baitById, bestRod, castFishing, cookFish, eatFish, emptyFieldTools,
  fieldToolById, fieldToolsSnapshot, purchaseBait, purchaseFieldTool,
  sanitizeFieldTools, sellFish, tickFieldTools,
} from './fieldTools';
import {
  hearthView, isInsideEnterableBuilding, usableCookingStation, useHearth,
} from './hearthCooking';
import {
  usableWorkbenchStation, useWorkbench, workbenchView,
} from './forgeWorkbench';
import {
  treatmentView, usableTreatmentStation, useTreatment,
} from './infirmaryTreatment';
import {
  archiveView, usableReadingStation, useArchive,
} from './archiveReading';
import {
  lodgeNoticeView, usableNoticeStation, useLodgeNoticeBoard,
} from './lodgeNotices';
import {
  atelierFittingView, usableFittingStation, useFittingStand,
} from './atelierFitting';
import {
  stableMountView, usableMountStation, useTackRack,
} from './stableMounts';
import {
  usableHouseholdStation, useHouseholdLedger,
} from './houseLedger';
import {
  shopCounterView, usableCounterStation, useShopCounter,
} from './shopCounter';
import { loadHomeBase } from './homeBase';
import {
  GATHER_NODES, craftGathering, eatGatheredFood, emptyGathering,
  gatherToolById, gatheringSnapshot, mapGatherNode, nearestGatherNode,
  purchaseGatherTool,
  gatherFoodById, gatherMaterialById,
  purchaseSeed, sanitizeGathering, sellGatheringItem, tickGathering,
  useGatherNode,
} from './gathering';
import {
  GHOST_FLAGS, INPUT_BITS, MatchRecorder, RECORDABLE_VS_MODES,
  createSeededRng, newMatchSeed, sampleGhostAt,
  type MatchReplay,
} from './replay';
import { GamepadPoller, type GamepadFrame } from './inputManager';
import { resolveTerrainFloorY, terrainSurfaceAt } from './terrainWaterLava';
import {
  CARAVAN_AID_RADIUS_METRES, caravanEntities, nearestCaravanEntity,
  type CaravanEntity,
} from './caravanWorld';
import { caravanDayIndex, caravanHourUtc, claimCaravanAid } from './hostLinks';
import type { CaravanSpoke } from './spokeCaravans';
import { WEAPON_COMBO_WINDOW, weaponComboMove } from './weaponCombos';
import { cappedDisasterDamagePerSecond, travelConditionsAt } from './worldHazards';
import {
  browserStorage, loadCompanionStore, recordPortedEvent,
  restoreWaitingQuestBonusesAfterDeed, saveCompanionStore,
  type CompanionStore,
} from './portedWiring';
import {
  claimStationCache, discoverSettlement, loadLiveStations, nearestStation,
  pressDungeonSwitch, safeZoneHeal, saveLiveStations, shopKeeperOffer,
  shopOpenAtHour, stationProgress, STATION_INTERACT_RADIUS,
  type LiveStationsState, type StationAction, type StationShop,
} from './liveStations';
import {
  isSeamFenceShop, seamFenceOffer, seamFenceSellQuote, seamFenceView,
  shopNpcKind, type SeamFenceContext, type SeamFenceView,
} from './seamFence';
import { evaluateFastTravel } from './handoverSystems';
import { ATLAS_SETTLEMENTS, atlasToDiorama } from './atlasMirror';
import {
  COMPANION_MAX_HP, awardCompanionXp, companionRuntimeIntent,
  damageCompanion, restoreCompanionVitalState, companionVitalSnapshot,
  reviveCompanion,
} from './companionRuntime';
import {
  COMPANION_ACTORS, LEX_PRESENCE, companionActorActive,
  type CompanionActorDef,
} from './companionActors';
import {
  BINDINGS_CHANGED_EVENT, loadBindings, translateKeyboardCode, type Bindings,
} from './bindings';
import {
  collectDeviceSpecHints, createFpsCounter, createFrameStats,
  effectivePixelRatio, governorTargetMs, loadFpsSettings,
  sanitizeFpsSettings, shouldRenderFrame,
  type FrameStats, type FpsSettings,
} from './fpsSettings';
import { createFrameGovernor, qualityProfile } from './performanceProfiles';
import { GraphicsPostPipeline, graphicsProfile } from './graphicsPost';
import { regionWeatherAt } from './visualOverhaul';
import {
  createLightingRigDriver, lightingAccentFor, lightingRegionForPlace,
  lightingRigFor, lightingTimeForPhase, type LightingAccent,
  type LightingRigDriver,
} from './graphicsReferencePatterns';
import { evaluateScan, sanitizeScanState, type ScanResult } from './scanReadout';
import {
  applyMoralityAction, applyMoralityChoice, consentSurfaceForShopItem,
  consentSurfaceForSkill, createAjayeScannerGrant,
  kaelTemptationOffer, loadMoralityState, moralityRegionForPosition,
  moralityTillPrice, moralityUiView,
  requestSpiritConsent, resolveElementModuleSwap, resolveKaelTemptation,
  saveMoralityState,
  spiritConsentGate, spiritConsentStatus, type MoralityState,
} from './morality';
import {
  caravanDeedScope, recordWorldDeed, worldDeedDayScope,
} from './moralityWorldEvents';
import { resolveFinalEnding, type FinalChoice } from './endingScenes';
import {
  duelMatchOutcome, duelMoralityOutcome, duelResultNote, duelRoundWinner,
  duelRulesFor, fighterProfileFor, isSenseiAjayePair, p1FighterIdFor,
  resolveDuelOpponentId, resolvePlayerFighterId, sanitizePlayerSleeveDomain,
} from './fighterMode';
import {
  clearStorySave, loadStorySave, storySaveVersion,
  MAX_READABLE_STORY_SAVE_VERSION, writeStorySave,
} from './unifiedStore';
import type { DevCodeEffect } from './devcodes';
import {
  COMBAT_TUNING, applyBurn, applySlow, applyStagger, canCastSignature,
  collideCamera, createEnemyCombat, damageTakenMult,
  type SleeveSignature,
} from './combatDepth';
import {
  resolveShaftCamera, shaftColliders, towerShaftAt,
} from './towerCamera';
import {
  neutralPadInput, padButtonEdges, type PadInput,
} from './phonePad';
import {
  DEFAULT_SLOTS, P2_ATTACK_DAMAGE, P2_CAST_DAMAGE, P2_CAST_ENERGY_COST,
  SLOT_ELEMENT_COLOURS, activeGuestCount, activeGuests, awaitingRejoinSlots,
  createPadSmoother, freshP2Vitals, glViewport, localPlayerCount,
  sanitiseSlotsState,
  splitActive, splitGeometry, splitQuality, tickP2Vitals,
  type ControllerSlotsState, type P2Vitals, type PadSmoother,
  type SlotIndex, type SplitGeometry,
} from './splitscreen';

interface Projectile {
  mesh: THREE.Group;
  velocity: THREE.Vector3;
  life: number;
  damage: number;
  domain: ElementDomain;
  fromPlayer: boolean;
  fromSentry?: boolean;
  owner?: 'p1' | 'p2';
  /** Sleeve signature carried by this projectile (combatDepth.ts). */
  signature?: SleeveSignature;
  /** Piercing signatures hit each enemy at most once. */
  hitEnemyIds?: Set<string>;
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
  onRaidPartyChange?: (party: PartyState) => void;
  onAssetReady: () => void;
  onLoadProgress?: (progress: number, stage: string) => void;
  /** A recordable match finished; carries its sealed replay/ghost. */
  onReplayRecorded?: (replay: MatchReplay) => void;
  /** Replay playback progress (throttled); finished=true at the last frame. */
  onReplayProgress?: (progressMs: number, durationMs: number, finished: boolean) => void;
  /** Fired whenever Gamepad input is detected so UI hides touch controls cleanly. */
  onGamepadActivity?: (name: string) => void;
  /** Fired on Gamepad Start/Select presses. */
  onGamepadUiAction?: (action: 'pause' | 'map') => void;
  /** Local co-op slot state + guest vitals for per-player HUD. */
  onLocalCoopChange?: (view: LocalCoopView) => void;
  /** A guest dropped mid-session: App pauses for rejoin/drop. */
  onLocalCoopDisconnect?: (slots: SlotIndex[]) => void;
}

export interface LocalCoopGuestView extends P2Vitals {
  slot: SlotIndex;
  x: number; z: number;
  connected: boolean;
  awaitingRejoin: boolean;
}

export interface LocalCoopView {
  state: ControllerSlotsState;
  split: boolean;
  layout: 'side-by-side' | 'top-bottom' | 'trio' | 'quadrant' | null;
  guests: LocalCoopGuestView[];
  awaiting: SlotIndex[];
}

interface GuestOperative {
  slot: SlotIndex;
  controller: ThirdPersonPlayerController;
  camera: THREE.PerspectiveCamera;
  rig: ArticulatedCharacter | null;
  rigKey: string;
  shadow: THREE.Mesh | null;
  input: PadInput;
  prevInput: PadInput;
  smoother: PadSmoother;
  lastPushedInput: PadInput | null;
  vitals: P2Vitals;
  attackTimer: number; castTimer: number;
  attackCooldown: number; castCooldown: number; dashCooldown: number;
  hitFlash: number;
  spawned: boolean;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

// Seeded survival sources (survival.ts, shared with the 3D game) mapped
// onto this game's full open-world disc.
const SURVIVAL_BOUNDS = { minX: -135, maxX: 135, minZ: -135, maxZ: 135 };

type FightMoveKind = 'lp' | 'mp' | 'hp' | 'lk' | 'mk' | 'hk' | 'throw' | 'special' | 'super';

export class FiveSleevesEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  // Region/time lighting-rig accent (graphicsReferencePatterns): rim +
  // fill + env + bounded fog/exposure scale, crossfaded rate-capped so
  // region/time/weather changes can never pop or strobe. Atmosphere
  // stays authoritative for sky/sun/hemi/shadow/base exposure.
  private lightingDriver: LightingRigDriver = createLightingRigDriver(
    lightingAccentFor(lightingRigFor('centre', 'day')));
  private postPipeline: GraphicsPostPipeline | null = null;
  private clock = new THREE.Clock();
  private isSoftwareGl = false;
  private envHandle: EnvHandle | null = null;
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
  /** Tower-local camera colliders, cached per tower (towerCamera.ts). */
  private shaftColliderCache = new Map<
    string, ReturnType<typeof shaftColliders>>();
  private controller = new ThirdPersonPlayerController();
  // Local co-op / splitscreen (splitscreen.ts): Guild owns slots when
  // embedded (guild.controllers bridge); standalone pairing panel is
  // the fallback. P2 is a second operative in the same world with its
  // own controller, camera, rig and vitals — P1 sim/save untouched.
  private slotsState: ControllerSlotsState = sanitiseSlotsState(DEFAULT_SLOTS);
  private guests = new Map<SlotIndex, GuestOperative>();
  private p1GuildPrevInput: PadInput = neutralPadInput();
  private p1Smoother = createPadSmoother();
  private coopSyncTimer = 0;
  private splitGeometryCache: SplitGeometry | null = null;
  private splitPlayerCount = 1;
  private weather: WeatherKind = 'clear';
  /** Weather front spreading ring-by-ring from its origin region
   *  (visualOverhaul.regionWeatherAt): the disc no longer flips kind
   *  everywhere at once — Fire can still be clear while Water rains. */
  private weatherFront = {
    previous: 'clear' as WeatherKind, origin: 'centre', progress: 1,
  };
  private autoWeatherCycle = true;
  private weatherCycleTimer = 75;
  // Achievement-unlocked cheats (ranksCheats.ts, mirrored with the 3D
  // game): App owns the cheat session and pushes effects; all-off default.
  private cheatFx: CheatEffects = cheatEffects([]);
  private cheatVehicleState: ReturnType<typeof stepCheatVehicle> | null = null;
  private cheatGunState = { gunId: 'cheat-pulse-gun', lastFiredAt: 0 };
  // Armour & accessories (armourAccessories.ts): App owns the persisted
  // state and pushes it in; passive bonuses are delta-applied onto stats
  // (tracked here so re-equip/load/reset can never double-count, and the
  // checkpoint save subtracts the applied delta). Active enchantments
  // resolve on their triggers with finite energy/stamina costs+cooldowns.
  private armourState: ArmourState = emptyArmourState();
  private armourApplied = { attack: 0, defense: 0, maxHp: 0, maxStamina: 0, maxEnergy: 0, speedBonus: 0 };
  private armourPassive = { critChance: 0, dodgeChance: 0, energyRegen: 0, lootLuck: 0 };
  private armourAbilityList: ActiveAbility[] = [];
  private armourExploration: Record<string, number> = {};
  private armourCooldownUntil = new Map<string, number>();
  private armourGuardShield = 0;
  private armourHealRate = 0;
  private armourHealUntilMs = 0;
  private armourSpeedBurst = 0;
  private armourSpeedBurstUntilMs = 0;
  private armourTempAttack = 0;
  private armourTempAttackUntilMs = 0;
  private armourTriggering = false;
  // Armour world hooks (armourWorldHooks.ts): lantern point light follows
  // the player while a lightRadius piece is worn; guard start time drives
  // the parry window (base + parryWindow enchantments).
  private armourLantern: THREE.PointLight | null = null;
  private guardStartedAtMs: number | null = null;
  private lastZoneAnnounced: WorldZoneId = 'sanctuary';
  private atmosphere: AtmospherePreset = 'cycle';
  // Shared world atmosphere (worldAtmosphere.ts, mirrored with the 3D game):
  // living 12-minute clock, blended weather fronts, region flavour,
  // disasters with warnings/shelter, five particle fields, ambience mix.
  private atmospherePlan: AtmospherePlan | null = null;
  private atmosphereElapsed = 0;
  private atmosphereRegion = 'centre';
  private atmosphereRegionLocked = false;
  private atmosphereReducedMotion = false;
  private atmosphereQuality = 'balanced';
  private ambienceTimer = 0;
  private disasterState: DisasterState = createDisasterState();
  private shelteredOverride: boolean | null = null;
  private shelterPoints: { x: number; z: number; radius?: number }[] = [];
  private disasterDamageCarry = 0;
  private terrainSpeedFactor = 1;
  private terrainHazardCarry = 0;
  private lastTerrainBodyId: string | null = null;
  private caravanMeshes = new Map<CaravanSpoke, { group: THREE.Group; wheels: THREE.Mesh[]; lanternMat: THREE.MeshStandardMaterial }>();
  private caravanSnapshot: CaravanEntity[] = [];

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
  private f1Crouching = false;
  private f2Crouching = false;
  private f1FightMove: FightMoveKind | null = null;
  private f2FightMove: FightMoveKind | null = null;
  private f1DashTimer = 0;
  private f2DashTimer = 0;
  private f1Facing = 1;
  private f2Facing = -1;
  private f2AiDecisionTimer = 0;
  private f2AiAction:
    | 'approach'
    | 'retreat'
    | 'lp'
    | 'mp'
    | 'hp'
    | 'lk'
    | 'mk'
    | 'hk'
    | 'special'
    | 'throw'
    | 'super'
    | 'block' = 'approach';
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
  private raidParty: PartyState = createParty([]);
  // Remote operatives (remoteOperatives.ts): invited peer-party presence
  // rendered from presenceInterpolation samples as capsule markers.
  // Presence only — never authoritative sim/combat/loot/saves.
  private remoteTracker = new RemoteOperativeTracker();
  private remoteRenderer: RemoteOperativeRenderer | null = null;
  private remotePartyActive = false;
  private raidLobbyActive = false;
  private partySupportCooldown = 0;
  // Live stations (liveStations.ts): dungeon/camp caches, shop keepers,
  // safe-zone discovery/heal and gated fast-travel execution. Persisted
  // exactly-once state; grants reuse buyShopItem's inventory path.
  private liveStations: LiveStationsState = loadLiveStations(browserStorage());
  private lastSafeZoneId: string | null = null;
  private fastTravelCooldownUntilSec = 0;
  // Story companion actors (companionActors.ts): Korb (Wind ally) joins
  // in-world after the first tower is stabilised; Oscar (Earth ally)
  // debuts on reaching the Earth Settlement (Chapter VIII) and Reegan
  // (Fire ally) at the Fire Settlement (Chapter IX). Lex stays
  // panel/voice only (Wayfinder comms in the Dark region, Chapter X) —
  // no Lex rig is spawned. Orders, vitals and progression are the
  // shared companionRuntime store the Field Systems panel edits; the
  // actors consume them live. Hidden rigs cost no per-frame work.
  private korbRig: ArticulatedCharacter | null = null;
  private korbPos = new THREE.Vector3(2.5, 0, 18);
  private korbYaw = Math.PI;
  private korbAttackCooldown = 0;
  private sectorActors: {
    def: CompanionActorDef;
    rig: ArticulatedCharacter | null;
    pos: THREE.Vector3;
    yaw: number;
    attackCooldown: number;
    announced: boolean;
  }[] = COMPANION_ACTORS.filter((d) => d.id !== 'korb').map((def) => ({
    def, rig: null, pos: new THREE.Vector3(2.5, 0, 18),
    yaw: Math.PI, attackCooldown: 0, announced: false,
  }));
  private lexVoiceAnnounced = false;
  private korbStore: CompanionStore = loadCompanionStore(browserStorage());
  private korbStoreRefreshTimer = 0;
  private korbAnnounced = false;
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
  private playerWeaponFireTimer = 0;
  private storyComboStep = 1;
  private storyComboTimer = 0;
  private playerHitFlash = 0;
  private wallSparkTimer = 0;
  private dmgSeq = 1;

  // Input state
  private keys: Record<string, boolean> = {};
  private gamepadPoller = new GamepadPoller();
  /** Player remaps (bindings.ts), reloaded on BINDINGS_CHANGED_EVENT. */
  private bindings: Bindings = loadBindings(
    typeof localStorage !== 'undefined' ? localStorage : null);
  /** FPS cap/counter/quality/render-scale (fpsSettings.ts), pushed by App
   * from PresentationSettings; first run auto-detects from device hints. */
  private fpsSettings: FpsSettings = { ...loadFpsSettings(null, collectDeviceSpecHints()) };
  private frameGovernor = createFrameGovernor();
  /** Cap the governor target was built for; rebuilt when it drifts. */
  private governorCap: FpsSettings['fpsCap'] | null = null;
  private fpsCounter = createFpsCounter();
  private frameStats = createFrameStats();
  private lastRenderMs = 0;
  private fpsOverlay: HTMLDivElement | null = null;
  private fpsOverlayAtMs = 0;
  private gamepadFrame: GamepadFrame = this.gamepadPoller.poll();
  private jumpQueued = false;
  private dropQueued = false;
  /** Injectable for tests; weighted bonus-loot rolls draw from here. */
  public lootRng: () => number = Math.random;
  private slideQueued = false;
  private glideQueued = false;
  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Player Stats & Missions
  // Morality (morality.ts; identical contract in 3D). Persisted under its
  // own key so deeds survive across modes; score re-derives from the log.
  private morality: MoralityState = loadMoralityState(
    typeof localStorage !== 'undefined' ? localStorage : null);
  private stats: PlayerStats = {
    hp: 100,
    maxHp: 100,
    energy: 100,
    maxEnergy: 100,
    stamina: 100,
    maxStamina: 100,
    staminaBoostTimer: 0,
    hunger: 85,
    thirst: 85,
    survivalItems: { 'trail-rations': 2, 'water-flask': 2 },
    fieldTools: emptyFieldTools(),
    gathering: emptyGathering(),
    scentLabel: 'Scent faint',
    survivalDebuff: '',
    batteryCharge: 100,
    xp: 0,
    level: 1,
    nextLevelXp: xpForNextLevel(1),
    skillPoints: ECONOMY.startingSkillPoints,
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
    signatureCooldown: 0,
    kickCooldown: 0,
    slamCooldown: 0,
    overdriveCooldown: 0,
    coverCooldown: 0,
    ownedUpgrades: [],
    devGrantedItems: [],
    devPermissions: [],
    pylonsActivated: [],
    defeatedCount: 0,
    bossDefeated: false,
    wallRunDistance: 0,
    towerStabilized: false,
    activeDomain: 'wind',
    unlockedDomains: ['wind', 'water', 'earth', 'fire'], // Cipher/Dark are not domains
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
    terrainSurfaceLabel: null,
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
  /** Hunger/thirst/scent state (survival.ts); stats mirror it for HUD. */
  private survival: SurvivalState = emptySurvival();
  private survivalActivity = 0;
  private survivalDebuffLabel = '';
  private scentEmitTimer = 0;
  private lastScentPoint: { x: number; z: number } | null = null;
  private survivalMarkers = new Map<string, THREE.Group>();
  private gatheringMarkers = new Map<string, THREE.Group>();
  private minimapSyncTimer = 0;
  private towerStabilizeAnnounced = false;
  private wallRunNotified = false;
  private lastPromptKey = '';
  private lastBossActive = false;
  /** Next Codex entry the archive reading desk will read. */
  private archiveCodexIndex = 0;
  /** Next bundled notice the lodge notice board will read. */
  private lodgeNoticeIndex = 0;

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
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = lightingRigFor('centre', 'day').exposure;
    this.fpsSettings = loadFpsSettings(null, collectDeviceSpecHints(this.isSoftwareGl));
    this.atmosphereQuality = this.fpsSettings.quality;
    this.rebuildGovernor();
    this.gamepadPoller.setBindings(this.bindings);
    this.applyPixelRatio(container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);
    this.fpsOverlay = document.createElement('div');
    this.fpsOverlay.setAttribute('aria-hidden', 'true');
    this.fpsOverlay.style.cssText = 'position:absolute;top:max(12px,env(safe-area-inset-top));'
      + 'left:50%;transform:translateX(-50%);z-index:20;pointer-events:none;'
      + 'padding:4px 10px;border-radius:999px;border:1px solid rgba(103,232,249,.55);'
      + 'background:rgba(10,14,52,.82);color:#f6ecd4;font:600 12px system-ui,sans-serif;display:none';
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    container.appendChild(this.fpsOverlay);
    window.addEventListener(BINDINGS_CHANGED_EVENT, this.onBindingsChanged);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x94a3b8);
    this.scene.fog = new THREE.FogExp2(0x9cb3c9, 0.0085);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    // RoomEnvironment is a neutral studio IBL; at full strength it washes
    // out the sun/sky. Half strength keeps PBR sheen without flattening.
    this.scene.environmentIntensity = this.lightingDriver.current.envIntensity;
    pmremGenerator.dispose();
    // Realistic outdoor sky (Poly Haven CC0 HDRI) replaces the indoor
    // RoomEnvironment reflections once it arrives; medium+ only, the
    // studio fallback stands on failure/offline.
    void applyRealisticEnvironment(this.scene, this.renderer, envTierForHints({
      softwareGl: this.isSoftwareGl, qualityTier: this.fpsSettings.quality,
    }));

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1,
      graphicsProfile(this.isSoftwareGl ? 'performance' : this.fpsSettings.quality).cameraFar);
    this.camera.position.set(0, 5.5, 24);

    const initialRig = lightingRigFor('centre', 'day',
      this.isSoftwareGl ? 'performance' : this.fpsSettings.quality);
    this.hemiLight = new THREE.HemisphereLight(
      initialRig.hemisphere.sky, initialRig.hemisphere.ground,
      initialRig.hemisphere.intensity);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initialRig.key.color, initialRig.key.intensity);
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
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(
      this.lightingDriver.current.rimColor, this.lightingDriver.current.rimIntensity);
    this.rimLight.position.set(-18, 12, -26);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);
    // Fill: soft counter-light, no shadow (cheap). Shed (intensity 0) on
    // performance/software tiers by lightingAccentFor's mobile budget.
    this.fillLight = new THREE.DirectionalLight(
      this.lightingDriver.current.fillColor, this.lightingDriver.current.fillIntensity);
    this.fillLight.position.set(-24, 18, 30);
    this.scene.add(this.fillLight);
    this.scene.add(this.fillLight.target);
    if (!this.isSoftwareGl) {
      this.postPipeline = new GraphicsPostPipeline(
        this.renderer, this.scene, this.camera,
        this.fpsSettings.quality, w, h);
    }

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
    this.remoteRenderer = new RemoteOperativeRenderer(this.scene);

    this.controller.onStep = () => soundFX.playStep();
    this.controller.onJump = () => soundFX.playJump();
    this.controller.onLand = () => soundFX.playLand();

    this.bindEvents();
    this.initSceneAsync();
    this.startLoop();
  }

  private async initSceneAsync(): Promise<void> {
    this.callbacks.onLoadProgress?.(12, 'Booting Three.js renderer...');
    this.world = await buildWorlds(this.renderer, this.callbacks.onLoadProgress);
    if (this.disposed) return;

    this.scene.add(this.world.skyDome);
    for (const kind of PARTICLE_KINDS) this.scene.add(this.world.particleFields[kind].points);
    this.scene.add(this.world.storyGroup);
    this.scene.add(this.world.fightingGroup);
    this.buildSpokeCaravans();
    this.buildKaykitEnvironmentDensity();

    this.callbacks.onLoadProgress?.(80, 'Rigging Ajaye & combat stances...');
    await this.rebuildPlayerRig(this.playerConfig);
    await this.rebuildCustomPreview(this.playerConfig);
    // Korb actor rig (green/earth layers, emerald Wind Sleeve per his
    // character profile; weapon none — his bolts are Sleeve casts).
    this.korbRig = await buildCharacterFromConfig({
      id: 'korb-companion', name: 'Korb', isAjaye: false,
      bodyModel: 'realistic:korb', hairModel: 'none',
      weaponModel: 'none', sleeveDomain: 'wind',
      outfitColor: '#3f6212', skinTone: '#c68642',
    });
    this.korbRig.root.position.copy(this.korbPos);
    this.korbRig.root.visible = false;
    this.scene.add(this.korbRig.root);
    // Oscar/Reegan rigs (Earth/Fire layers + restrained Sleeve colours
    // per their character profiles; weapon none — bolts are Sleeve
    // casts). Built once, hidden until their debut settlement.
    for (const actor of this.sectorActors) {
      actor.rig = await buildCharacterFromConfig({
        id: `${actor.def.id}-companion`, name: actor.def.name,
        isAjaye: false, bodyModel: `realistic:${actor.def.id}`,
        hairModel: 'none', weaponModel: 'none',
        sleeveDomain: actor.def.domain,
        outfitColor: actor.def.outfitColor, skinTone: actor.def.skinTone,
      });
      actor.rig.root.position.copy(actor.pos);
      actor.rig.root.visible = false;
      this.scene.add(actor.rig.root);
    }

    this.callbacks.onLoadProgress?.(90, 'Synchronizing saves & world clock...');
    // Prestige tier first (old saves simply yield 0), so story enemies are
    // scaled before the checkpoint load reconciles anything further.
    this.prestigeTier = loadPrestige().tier;
    this.applyEnemyScaling(true);
    this.loadStoryProgress(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.callbacks.onLoadProgress?.(100, 'Sector 01 ready');
    this.callbacks.onAssetReady();
    this.emitMissions();
    this.callbacks.onStatsChange({ ...this.stats });
  }

  /**
   * KayKit CC0 environment density over the procedural settlements:
   * instanced trees/houses/props seeded per settlement, tier-scaled
   * by the FPS quality setting. Performance tier / software GL /
   * save-data skip the downloads entirely; failed models drop out
   * alone. Scenery only — the Dark region gets dead trees and a ruin
   * as Kael's-region dressing, never a selectable Dark/Cipher option.
   * Fire-and-forget: the world is playable before models arrive.
   */
  private buildKaykitEnvironmentDensity(): void {
    if (!this.world || this.envHandle) return;
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    const tier = envTierForHints({
      softwareGl: this.isSoftwareGl,
      saveData: connection?.saveData,
      effectiveType: connection?.effectiveType,
      qualityTier: this.fpsSettings.quality,
    });
    if (tier === 'off') return;

    const colourByRegion: Record<string, string> = {
      wind: 'green', water: 'blue', fire: 'red', earth: 'yellow',
    };
    const zones: EnvScatterZone[] = [];
    const placements: EnvPlacement[] = [];

    this.world.blueprint.settlements.forEach((settlement) => {
      const { x: cx, z: cz } = settlement.centre;
      const lane = { angleRad: Math.atan2(cz, cx), halfWidth: 4.2 };
      const colour = colourByRegion[settlement.region];
      if (colour) {
        zones.push(
          {
            cx, cz, rMin: 7.6, rMax: 11, count: 26, lane,
            modelIds: ['ph-bench', 'ph-fern', 'ph-barrel', 'ph-crate', 'ph-table-real', 'ph-chair-real', `flag-${colour}`, 'ph-lantern', 'ph-wine-barrel', 'ph-fire-pit', 'ph-bucket', 'ph-basket', 'ph-flower', 'ph-bookshelf', 'ph-ladder'],
            minSpacing: 1.8, faceCentre: true,
          },
          {
            cx, cz, rMin: 17.5, rMax: 27, count: 42, lane,
            modelIds: ['tree-a', 'tree-b', 'trees-a-small', 'trees-b-medium', 'trees-a-large', 'ph-fern', 'ph-grass', 'ph-rock', 'ph-bush-real', 'ph-flower', 'ph-stump', 'ph-rock-09', 'ph-grass-bermuda'],
            minSpacing: 3,
          },
          {
            cx, cz, rMin: 19, rMax: 25, count: 3, lane,
            modelIds: [`market-${colour}`, `home-b-${colour}`, `well-${colour}`],
            minSpacing: 9, faceCentre: true, scaleMin: 0.85, scaleMax: 1,
          },
        );
      } else {
        // Dark region (Kael's): dead trees, gothic fence, ruin.
        zones.push(
          {
            cx, cz, rMin: 7.6, rMax: 11, count: 18, lane,
            modelIds: ['pumpkin', 'ph-lantern', 'ph-rock', 'ph-barrel', 'ph-wine-barrel'],
            minSpacing: 1.8, faceCentre: true,
          },
          {
            cx, cz, rMin: 17.5, rMax: 27, count: 40, lane,
            modelIds: ['dead-tree-large', 'dead-tree-medium', 'pine-orange', 'rock-e', 'rock-c'],
            minSpacing: 3,
          },
          {
            cx, cz, rMin: 20, rMax: 25, count: 2, lane,
            modelIds: ['ruin'],
            minSpacing: 10, faceCentre: true, scaleMin: 0.9, scaleMax: 1.1,
          },
        );
      }
    });

    // Centre Training Yard dressing, clear of the cross roads/plaza.
    const roadRects = [
      { minX: -4, maxX: 4, minZ: -30, maxZ: 30 },
      { minX: -30, maxX: 30, minZ: -2, maxZ: 9 },
      { minX: -13, maxX: 13, minZ: 1, maxZ: 27 },
    ];
    zones.push(
      {
        cx: 0, cz: 0, rMin: 15, rMax: 26, count: 34,
        modelIds: ['tree-a', 'tree-b', 'ph-fern', 'ph-grass', 'target-stand', 'ph-barrel', 'ph-crate'],
        avoidRects: roadRects, minSpacing: 2.8,
      },
      {
        cx: 0, cz: 0, rMin: 12.5, rMax: 15, count: 18,
        modelIds: ['ph-bench', 'ph-fern', 'ph-barrel', 'ph-crate', 'banner-green', 'ph-fire-pit'],
        avoidRects: roadRects, minSpacing: 2, faceCentre: true,
      },
      {
        // Photorealistic weapons/tools laid out at the Training Yard
        // (ultra tier downloads; lower tiers get the fallback props).
        cx: 0, cz: 0, rMin: 13, rMax: 16, count: 14,
        modelIds: ['ph-dagger', 'ph-war-hammer', 'ph-kite-shield', 'ph-wooden-axe', 'ph-hatchet', 'ph-hammer', 'ph-handsaw', 'ph-toolbox', 'ph-spade', 'ph-sledgehammer', 'ph-watering-can', 'ph-medical-box'],
        avoidRects: roadRects, minSpacing: 2.2, faceCentre: true,
      },
    );

    placements.push(...planEnvScatter(20261217, zones));
    this.envHandle = buildKaykitEnvironment(
      this.world.storyGroup, placements, {
        tier,
        groundY: (x, z) => groundHeightAt(x, z),
        name: 'kaykit-settlement-environment',
      },
    );
  }

  private buildSpokeCaravans(): void {
    if (!this.world) return;
    const spokeColors: Record<CaravanSpoke, number> = {
      wind: 0x22c55e,
      water: 0x2563eb,
      earth: 0xb45309,
      fire: 0xdc2626,
      dark: 0x450a0a, // Black/red region identity only (domain null)
    };
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.35 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.92, metalness: 0.04 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85, metalness: 0.05 });

    (['wind', 'water', 'earth', 'fire', 'dark'] as CaravanSpoke[]).forEach((spoke) => {
      const group = new THREE.Group();
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, 3.1), woodMat);
      bed.position.y = 0.62;
      bed.castShadow = !this.isSoftwareGl;
      bed.receiveShadow = true;
      group.add(bed);

      // Arched canopy roof + timber ribs (open ends so cargo crates are visible)
      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 0.92, 2.75, 10, 1, true, -Math.PI / 2, Math.PI),
        canopyMat,
      );
      canopy.rotation.z = Math.PI / 2;
      canopy.rotation.y = Math.PI / 2;
      canopy.position.set(0, 1.32, -0.05);
      canopy.material.side = THREE.DoubleSide;
      group.add(canopy);

      const accentBand = new THREE.Mesh(
        new THREE.BoxGeometry(1.82, 0.14, 2.85),
        new THREE.MeshStandardMaterial({ color: spokeColors[spoke], roughness: 0.55, metalness: 0.2 }),
      );
      accentBand.position.set(0, 0.82, -0.05);
      group.add(accentBand);

      for (const [cx, cy, cz] of [[-0.4, 0.98, 0.55], [0.42, 0.98, 0.48], [0, 0.98, -0.55]] as [number, number, number][]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.56), crateMat);
        crate.position.set(cx, cy, cz);
        group.add(crate);
      }

      // Hitch yoke + front/rear axles + 4 spoked wheels (pivot at bottom y = 0)
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.3), trimMat);
      pole.position.set(0, 0.55, 2.0);
      group.add(pole);

      const lanternMat = new THREE.MeshStandardMaterial({
        color: spokeColors[spoke],
        emissive: spokeColors[spoke],
        emissiveIntensity: 1.35,
        roughness: 0.25,
      });
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), lanternMat);
      lantern.position.set(0, 1.95, 1.38);
      group.add(lantern);

      const wheels: THREE.Mesh[] = [];
      const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.16, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      for (const [wx, wz] of [[-0.95, 1.05], [0.95, 1.05], [-0.95, -1.05], [0.95, -1.05]] as [number, number][]) {
        const wheel = new THREE.Mesh(wheelGeo, trimMat);
        wheel.position.set(wx, 0.46, wz);
        wheel.castShadow = !this.isSoftwareGl;
        group.add(wheel);
        wheels.push(wheel);
      }

      group.visible = false;
      this.world!.storyGroup.add(group);
      this.caravanMeshes.set(spoke, { group, wheels, lanternMat });
    });
  }

  private syncSpokeCaravans(dt: number, elapsed: number): void {
    const now = new Date();
    const list = caravanEntities(caravanDayIndex(now), caravanHourUtc(now), SURVIVAL_BOUNDS);
    this.caravanSnapshot = list;
    for (const entity of list) {
      const entry = this.caravanMeshes.get(entity.spoke);
      if (!entry) continue;
      entry.group.visible = entity.visibleOnRoad;
      if (!entity.visibleOnRoad) continue;
      const gy = groundHeightAt(entity.x, entity.z);
      entry.group.position.set(entity.x, gy, entity.z);
      entry.group.rotation.y = entity.heading;
      entry.lanternMat.emissiveIntensity = entity.state === 'arrived'
        ? 1.55 + Math.sin(elapsed * 3.2) * 0.25
        : 1.15;
      if (entity.state === 'en-route') {
        for (const wheel of entry.wheels) wheel.rotation.x += dt * 1.1;
      }
    }
  }

  public setAtmosphere(preset: AtmospherePreset): void {
    this.atmosphere = preset;
  }

  public setAtmosphereRegion(region: string): void {
    this.atmosphereRegion = region || 'centre';
    this.atmosphereRegionLocked = true;
  }
  public setAtmospherePrefs(prefs: { reducedMotion?: boolean; quality?: string }): void {
    if (typeof prefs.reducedMotion === 'boolean') {
      this.atmosphereReducedMotion = prefs.reducedMotion;
      this.postPipeline?.setReducedMotion(prefs.reducedMotion);
    }
    if (typeof prefs.quality === 'string') this.atmosphereQuality = prefs.quality;
  }
  private onBindingsChanged = (): void => {
    this.bindings = loadBindings(typeof localStorage !== 'undefined' ? localStorage : null);
    this.gamepadPoller.setBindings(this.bindings);
    this.keys = {};
  };

  public setBindings(bindings: Bindings): void {
    this.bindings = bindings;
    this.gamepadPoller.setBindings(bindings);
    this.keys = {};
  }

  private applyPixelRatio(w: number, h: number): void {
    const splitFactor = this.splitRendering()
      ? splitQuality(this.fpsSettings.quality, 1024,
          localPlayerCount(this.slotsState)).pixelRatioFactor : 1;
    const ratio = effectivePixelRatio(this.fpsSettings, window.devicePixelRatio || 1,
      w, h, this.frameGovernor.scale) * splitFactor;
    this.renderer.setPixelRatio(this.isSoftwareGl ? Math.min(1, ratio) : ratio);
    this.postPipeline?.setGovernorScale(this.frameGovernor.scale);
    this.postPipeline?.setSize(w, h, this.renderer.getPixelRatio());
  }

  /** Governor target follows the cap (governorTargetMs): a deliberate 30
   * cap must not read as "slow" and crush resolution, and a 90/120 cap
   * is sustained, not just allowed. Rebuilt whenever cap/quality drift
   * from what it was built for — including App's first push matching the
   * auto-detected settings, which previously left a 60 FPS target
   * judging 33 ms capped frames as slow. */
  private rebuildGovernor(): void {
    this.frameGovernor = createFrameGovernor({
      targetMs: governorTargetMs(this.fpsSettings.fpsCap),
      minScale: qualityProfile(this.fpsSettings.quality).minScale,
    });
    this.governorCap = this.fpsSettings.fpsCap;
  }

  /** App pushes PresentationSettings FPS fields here on init + change:
   * cap paces the loop, quality/render-scale/governor set pixel ratio,
   * counter toggles the measured overlay. App calls this on *every*
   * settings change, so unchanged fields must be free: no counter reset
   * and no setPixelRatio (which reallocates the drawing buffer) when
   * only e.g. music volume moved. */
  public setFpsSettings(next: Partial<FpsSettings>): FpsSettings {
    const prev = this.fpsSettings;
    this.fpsSettings = sanitizeFpsSettings({ ...this.fpsSettings, ...next });
    const capChanged = this.fpsSettings.fpsCap !== prev.fpsCap;
    const qualityChanged = this.fpsSettings.quality !== prev.quality;
    if (capChanged || qualityChanged || this.governorCap !== this.fpsSettings.fpsCap) {
      this.rebuildGovernor();
    }
    if (qualityChanged) {
      this.atmosphereQuality = this.fpsSettings.quality;
      this.postPipeline?.setQuality(this.fpsSettings.quality);
      const far = graphicsProfile(this.fpsSettings.quality).cameraFar;
      if (this.camera.far !== far) {
        this.camera.far = far;
        this.camera.updateProjectionMatrix();
      }
      for (const guest of this.guests.values()) {
        if (guest.camera.far !== far) {
          guest.camera.far = far;
          guest.camera.updateProjectionMatrix();
        }
      }
    }
    if (capChanged) {
      this.lastRenderMs = 0;
      this.fpsCounter.reset();
      this.frameStats.reset();
    }
    if (qualityChanged || capChanged
      || this.fpsSettings.renderScale !== prev.renderScale) {
      this.applyPixelRatio(this.container.clientWidth || window.innerWidth,
        this.container.clientHeight || window.innerHeight);
    }
    if (this.fpsOverlay) {
      this.fpsOverlay.style.display = this.fpsSettings.showFpsCounter ? 'block' : 'none';
    }
    return { ...this.fpsSettings };
  }

  public fpsSnapshot(): {
    settings: FpsSettings; measuredFps: number; governorScale: number;
    governorTargetMs: number; pixelRatio: number; frameStats: FrameStats;
  } {
    return {
      settings: { ...this.fpsSettings }, measuredFps: this.fpsCounter.fps,
      governorScale: this.frameGovernor.scale,
      governorTargetMs: governorTargetMs(this.fpsSettings.fpsCap),
      pixelRatio: this.renderer.getPixelRatio(),
      frameStats: this.frameStats.stats,
    };
  }

  public setSheltered(value: boolean | null): void { this.shelteredOverride = value; }
  public addShelterPoint(point: { x: number; z: number; radius?: number }): number {
    if (point && [point.x, point.z].every(Number.isFinite)) this.shelterPoints.push(point);
    return this.shelterPoints.length;
  }
  public get sheltered(): boolean {
    if (this.shelteredOverride !== null) return this.shelteredOverride;
    if (this.stats.zoneId === 'sanctuary') return true; // safe-zone cover
    // Indoors in an enterable building (inn/forge/infirmary/archive/
    // lodge/atelier/stable/house/shop) is disaster shelter;
    // standing outside its door is not.
    const pos = this.controller.position;
    if (this.world?.blueprint.enterableBuildings.some(
      (b) => isInsideEnterableBuilding(b, pos.x, pos.z))) return true;
    // Inside a tower (staging room or any upper landing) is
    // shelter too; on the roof/battlements above it is not.
    if (this.world?.blueprint.towers.some((t) =>
      Math.hypot(pos.x - t.centre.x, pos.z - t.centre.z)
        <= t.groundFloor.radius
      && pos.y >= t.centre.y - 0.5
      && pos.y <= t.centre.y + TOWER_ASCENT.roofTop)) return true;
    return isSheltered(
      { x: this.controller.position.x, z: this.controller.position.z },
      { shelters: this.shelterPoints });
  }
  public getDisaster() {
    return disasterSnapshot(this.disasterState, { sheltered: this.sheltered });
  }
  public getAtmospherePlan(): AtmospherePlan | null { return this.atmospherePlan; }
  /** Current applied lighting-rig accent (copy; diagnostics/HUD-safe). */
  public getLightingAccent(): LightingAccent {
    return { ...this.lightingDriver.current };
  }
  // Select the region/time rig for this frame and crossfade toward its
  // weather-modulated accent. Region follows the player's place (Dark
  // place -> dark-region dressing; Dark itself stays Kael-only), time
  // follows the atmosphere phase, quality sheds accent lights on the
  // mobile/software budget.
  private advanceLightingRig(plan: AtmospherePlan, dt: number): LightingAccent {
    const quality = this.isSoftwareGl ? 'performance' : this.fpsSettings.quality;
    const rig = lightingRigFor(
      lightingRegionForPlace(plan.region),
      lightingTimeForPhase(plan.phase, plan.hour), quality);
    const target = lightingAccentFor(rig, {
      cloud: plan.intensities.cloud, rain: plan.intensities.rain,
      fog: plan.intensities.fog, snow: plan.intensities.snow,
      ash: plan.intensities.ash, flash: plan.lightning.flash,
      reducedMotion: this.atmosphereReducedMotion,
      shedAccentLights: quality === 'performance',
    });
    return this.lightingDriver.advance(target, dt,
      { reducedMotion: this.atmosphereReducedMotion });
  }
  public triggerDisaster(kind: DisasterKind): void {
    const events = advanceDisaster(this.disasterState, 0, {
      elapsedSeconds: this.atmosphereElapsed, region: this.atmosphereRegion,
      trigger: kind, auto: false });
    this.announceDisasterEvents(events);
  }
  private announceDisasterEvents(events: { type: string; kind: string }[]): void {
    for (const event of events) {
      const snap = this.getDisaster();
      if (event.type === 'disaster-watch' || event.type === 'disaster-warning') {
        this.callbacks.onCipherComms('REBIND',
          `⚠ ${snap.warning?.title}: ${snap.warning?.advice} (${snap.warning?.secondsLeft}s)`);
        soundFX.playDisasterWarning(event.type === 'disaster-watch' ? 'watch' : 'warning');
      } else if (event.type === 'disaster-active') {
        this.callbacks.onCipherComms('REBIND',
          `${snap.label} is here — ${snap.sheltered ? 'you are sheltered.' : 'find cover now!'}`);
        soundFX.playDisasterWarning('warning');
      } else if (event.type === 'disaster-ended') {
        this.callbacks.onCipherComms('REBIND', 'The disaster has passed. The world settles again.');
      } else if (event.type === 'disaster-rejected') {
        this.callbacks.onCipherComms('REBIND', `${event.kind} cannot form in this region.`);
      }
    }
  }

  /** Splitscreen renders only in story free-roam with a guest present. */
  private splitRendering(): boolean {
    return this.mode === 'story' && splitActive(this.slotsState);
  }

  private guestFor(slot: SlotIndex): GuestOperative {
    let guest = this.guests.get(slot);
    if (!guest) {
      const camera = new THREE.PerspectiveCamera(
        60, 1, 0.1, this.camera.far);
      camera.position.set(slot * 2, 5.5, 24);
      guest = {
        slot,
        controller: new ThirdPersonPlayerController(),
        camera,
        rig: null, rigKey: '', shadow: null,
        input: neutralPadInput(), prevInput: neutralPadInput(),
        smoother: createPadSmoother(), lastPushedInput: null,
        vitals: freshP2Vitals(),
        attackTimer: 0, castTimer: 0, attackCooldown: 0,
        castCooldown: 0, dashCooldown: 0, hitFlash: 0,
        spawned: false,
      };
      this.guests.set(slot, guest);
    }
    return guest;
  }

  /** Guests occupying viewports, in slot order. */
  private activeGuestList(): GuestOperative[] {
    return activeGuests(this.slotsState).map((slot) => this.guestFor(slot.slot));
  }

  private renderFrame(elapsedSeconds: number): void {
    if (this.splitRendering()) {
      // Scissored viewports (2P halves, 3-4P quadrants), post off
      // (single-camera pipeline), sky dome follows each camera.
      // Quality/pixel-ratio stepped down in setSlotsState/applyPixelRatio.
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const guests = this.activeGuestList();
      const geometry = splitGeometry(
        w, h, this.slotsState.layout, 4, 1 + guests.length);
      this.splitGeometryCache = geometry;
      const ratio = this.renderer.getPixelRatio();
      const cameras = [this.camera, ...guests.map((guest) => guest.camera)];
      this.renderer.setScissorTest(true);
      this.renderer.setClearColor(0x05070f, 1);
      this.renderer.clear(true, true);
      geometry.viewports.forEach((viewport, index) => {
        const cam = cameras[index];
        if (!cam) return;
        cam.aspect = viewport.aspect;
        cam.updateProjectionMatrix();
        const gl = glViewport(viewport, h, ratio);
        this.renderer.setViewport(gl.x, gl.y, gl.width, gl.height);
        this.renderer.setScissor(gl.x, gl.y, gl.width, gl.height);
        if (this.world) this.world.skyDome.position.copy(cam.position);
        this.renderer.render(this.scene, cam);
      });
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, Math.round(w * ratio), Math.round(h * ratio));
      if (this.world) this.world.skyDome.position.copy(this.camera.position);
      return;
    }
    this.splitGeometryCache = null;
    if (this.postPipeline) {
      this.postPipeline.render(this.scene, this.camera, elapsedSeconds);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /* ---------------- Local co-op slots / guests ----------------------- */

  public getSlotsState(): ControllerSlotsState {
    return sanitiseSlotsState(this.slotsState);
  }

  public localCoopView(): LocalCoopView {
    const split = this.splitRendering();
    return {
      state: this.getSlotsState(),
      split,
      layout: split
        ? (this.splitGeometryCache?.layout
          ?? splitGeometry(
            this.container.clientWidth || window.innerWidth,
            this.container.clientHeight || window.innerHeight,
            this.slotsState.layout, 4, localPlayerCount(this.slotsState)).layout)
        : null,
      guests: this.slotsState.slots.slice(1).map((slot) => {
        const guest = this.guests.get(slot.slot);
        return {
          slot: slot.slot,
          ...(guest ? guest.vitals : freshP2Vitals()),
          x: guest?.controller.position.x ?? 0,
          z: guest?.controller.position.z ?? 0,
          connected: slot.connected,
          awaitingRejoin: slot.awaitingRejoin,
        };
      }),
      awaiting: awaitingRejoinSlots(this.slotsState),
    };
  }

  private emitLocalCoop(): void {
    this.callbacks.onLocalCoopChange?.(this.localCoopView());
  }

  /**
   * Apply slot state from the Guild hub (guild.controllers) or the
   * standalone pairing panel. Spawns guest operatives, rebuilds rigs
   * when profile/colour/element changes, steps quality down while
   * split, and raises the disconnect pause when a guest drops.
   */
  public setSlotsState(next: ControllerSlotsState): void {
    const wasSplit = this.splitRendering();
    const prevAwaiting = new Set(awaitingRejoinSlots(this.slotsState));
    this.slotsState = sanitiseSlotsState(next);
    for (const slot of this.slotsState.slots.slice(1)) {
      const guest = this.guestFor(slot.slot);
      if (!slot.connected) {
        // Disconnect/drop neutralises immediately: no stale movement.
        guest.input = neutralPadInput();
        guest.prevInput = neutralPadInput();
        guest.smoother.reset();
        guest.lastPushedInput = null;
      }
      const present = slot.connected || slot.awaitingRejoin;
      if (present && !guest.spawned) this.spawnGuest(guest);
      if (guest.rig) guest.rig.root.visible = present && this.mode === 'story';
      if (guest.shadow) guest.shadow.visible = present && this.mode === 'story';
      const rigKey = `${slot.profileId}|${slot.colour}|${slot.element}`;
      if (present && rigKey !== guest.rigKey) {
        guest.rigKey = rigKey;
        void this.rebuildGuestRig(guest);
      }
    }
    const nowAwaiting = awaitingRejoinSlots(this.slotsState);
    const newlyAwaiting = nowAwaiting.filter((slot) => !prevAwaiting.has(slot));
    if (newlyAwaiting.length && this.mode === 'story') {
      // Disconnect pause: App freezes the sim and shows rejoin/drop.
      this.callbacks.onLocalCoopDisconnect?.(newlyAwaiting);
    }
    const nowSplit = this.splitRendering();
    if (wasSplit !== nowSplit
      || (nowSplit && localPlayerCount(this.slotsState) !== this.splitPlayerCount)) {
      this.splitPlayerCount = localPlayerCount(this.slotsState);
      const shadowSize = nowSplit
        ? splitQuality(this.fpsSettings.quality, 1024, this.splitPlayerCount).shadowMapSize
        : 1024;
      if (this.keyLight.shadow.mapSize.x !== shadowSize) {
        this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
        if (this.keyLight.shadow.map) {
          this.keyLight.shadow.map.dispose();
          this.keyLight.shadow.map = null;
        }
      }
      this.applyPixelRatio(
        this.container.clientWidth || window.innerWidth,
        this.container.clientHeight || window.innerHeight);
      this.onResize();
    }
    this.emitLocalCoop();
  }

  /** Per-slot input from Guild bridge / standalone phone / keyboard. */
  public setSlotInput(slot: SlotIndex, input: PadInput): void {
    if (slot === 1) {
      this.p1Smoother.push(input, performance.now());
      return;
    }
    const slotState = this.slotsState.slots[slot - 1];
    if (!slotState?.connected) return;
    this.guestFor(slot).input = input;
  }

  /** Standalone fallback: panel owns pairing, engine owns the sim. */
  public setStandaloneGuest(
    slot: SlotIndex, connected: boolean,
    source: 'phone' | 'keyboard-p2' | 'gamepad' | 'none',
    profile?: {
      name?: string; colour?: string;
      element?: ControllerSlotsState['slots'][1]['element'];
    },
    awaitingRejoin = false,
  ): void {
    if (slot === 1) return;
    const next = this.getSlotsState();
    next.gamepadOwner = 'game';
    next.slots[slot - 1] = {
      ...next.slots[slot - 1],
      ...(profile?.name ? { name: profile.name } : {}),
      ...(profile?.colour ? { colour: profile.colour } : {}),
      ...(profile?.element ? { element: profile.element } : {}),
      source: connected || awaitingRejoin ? source : 'none',
      connected,
      awaitingRejoin: awaitingRejoin && !connected,
    };
    next.splitscreen = activeGuestCount(next) > 0;
    this.setSlotsState(next);
  }

  public setStandaloneP2(
    connected: boolean, source: 'phone' | 'keyboard-p2' | 'none',
    profile?: {
      name?: string; colour?: string;
      element?: ControllerSlotsState['slots'][1]['element'];
    },
  ): void {
    this.setStandaloneGuest(2, connected, source, profile);
  }

  public setSplitLayout(layout: ControllerSlotsState['layout']): void {
    const next = this.getSlotsState();
    next.layout = layout;
    this.setSlotsState(next);
  }

  private spawnGuest(guest: GuestOperative): void {
    const p1 = this.controller.position;
    // Fan guests out beside/behind P1 so quadrants start readable.
    const offsets: Record<number, [number, number]> = {
      2: [2.2, 0], 3: [-2.2, 0], 4: [0, 2.6],
    };
    const [ox, oz] = offsets[guest.slot] ?? [2.2, 0];
    const cos = Math.cos(this.controller.yaw);
    const sin = Math.sin(this.controller.yaw);
    guest.controller.reset(
      p1.x + ox * cos + oz * sin, p1.y, p1.z - ox * sin + oz * cos,
      this.controller.yaw);
    guest.controller.cameraYaw = this.controller.cameraYaw;
    guest.controller.cameraPitch = this.controller.cameraPitch;
    guest.vitals = freshP2Vitals();
    guest.spawned = true;
    const slot = this.slotsState.slots[guest.slot - 1];
    this.callbacks.onCipherComms('REBIND',
      `${slot.name} joined locally as P${guest.slot} — splitscreen operative ready.`);
  }

  private async rebuildGuestRig(guest: GuestOperative): Promise<void> {
    const slot = this.slotsState.slots[guest.slot - 1];
    const rig = await buildCharacterFromConfig({
      id: `local-p${guest.slot}-${slot.profileId}`,
      name: slot.name,
      isAjaye: false,
      bodyModel: `realistic:npc-operative-${slot.element}`,
      hairModel: 'none',
      weaponModel: 'none',
      sleeveDomain: slot.element,
      outfitColor: slot.colour,
      skinTone: '#c68642',
    });
    if (this.disposed) return;
    if (guest.rig) this.scene.remove(guest.rig.root);
    guest.rig = rig;
    rig.root.position.copy(guest.controller.position);
    const present = slot.connected || slot.awaitingRejoin;
    rig.root.visible = present && this.mode === 'story';
    this.scene.add(rig.root);
    if (!guest.shadow) {
      guest.shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 1.15),
        new THREE.MeshBasicMaterial({
          map: createContactShadowTexture(), transparent: true, depthWrite: false,
        }),
      );
      guest.shadow.rotation.x = -Math.PI / 2;
      this.scene.add(guest.shadow);
    }
    // Slot-colour ground ring so each viewport owner is readable.
    guest.shadow.material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(slot.colour), transparent: true, opacity: 0.35,
      depthWrite: false,
    });
  }

  private updateGuests(dt: number, elapsed: number): void {
    if (!this.world) return;
    for (const slot of this.slotsState.slots.slice(1)) {
      if (!slot.connected) continue;
      this.updateGuest(this.guestFor(slot.slot), dt, elapsed);
    }
    this.coopSyncTimer += dt;
    if (this.coopSyncTimer >= 0.12 && activeGuestCount(this.slotsState) > 0) {
      this.coopSyncTimer = 0;
      this.emitLocalCoop();
    }
  }

  /**
   * One guest's sim tick (story only): camera-relative move via its
   * own ThirdPersonPlayerController (same parkour/colliders as P1),
   * jump/dash/attack/cast/block/sprint/interact, vitals, rig anim,
   * third-person camera with the same collision rule as P1. Enemies
   * keep targeting P1 (host-authoritative story); guest damage goes
   * through the shared damageEnemy path.
   */
  private updateGuest(guest: GuestOperative, dt: number, elapsed: number): void {
    if (!this.world) return;
    const slot = this.slotsState.slots[guest.slot - 1];
    if (!guest.spawned) this.spawnGuest(guest);
    let input = guest.input;
    if (slot.source === 'keyboard-p2') {
      const kb = neutralPadInput();
      kb.axes.moveX = (this.keys['KeyL'] ? 1 : 0) - (this.keys['KeyJ'] ? 1 : 0);
      kb.axes.moveY = (this.keys['KeyK'] ? 1 : 0) - (this.keys['KeyI'] ? 1 : 0);
      kb.axes.camX = (this.keys['KeyO'] ? 1 : 0) - (this.keys['KeyU'] ? 1 : 0);
      // Numpad actions (fighting local-2P precedent); IJKL/UO are
      // suppressed for P1 while a keyboard guest is active (onKeyDown).
      kb.buttons.jump = Boolean(this.keys['Numpad0']);
      kb.buttons.attack = Boolean(this.keys['Numpad1']);
      kb.buttons.cast = Boolean(this.keys['Numpad2']);
      kb.buttons.dash = Boolean(this.keys['Numpad3']);
      kb.buttons.sprint = Boolean(this.keys['ShiftRight']);
      kb.buttons.block = Boolean(this.keys['NumpadEnter']);
      kb.buttons.interact = Boolean(this.keys['Numpad5']);
      input = kb;
      guest.input = kb;
    }
    // Slice C: axes smoothed/predicted, buttons pass through raw so
    // edges fire once; stale pads fade to neutral (see splitscreen).
    const nowMs = performance.now();
    if (input !== guest.lastPushedInput) {
      guest.smoother.push(input, nowMs);
      guest.lastPushedInput = input;
    }
    input = guest.smoother.sample(nowMs);
    const edges = padButtonEdges(input, guest.prevInput);
    guest.prevInput = input;
    const ctrl = guest.controller;

    if (Math.abs(input.axes.camX) > 0.05) {
      ctrl.cameraYaw -= input.axes.camX * dt * 2.5 * ctrl.cameraSensitivity;
    }
    if (Math.abs(input.axes.camY) > 0.05) {
      ctrl.cameraPitch = THREE.MathUtils.clamp(
        ctrl.cameraPitch + input.axes.camY * dt * 1.7 * ctrl.cameraSensitivity,
        -0.25, 1.05);
    }
    const sprinting = input.buttons.sprint && guest.vitals.stamina > 1
      && Math.hypot(input.axes.moveX, input.axes.moveY) > 0.2;
    guest.vitals = tickP2Vitals(guest.vitals, dt, sprinting);
    ctrl.movementSpeed = 5.5;
    ctrl.sprintSpeed = 8.8;
    ctrl.update(
      dt,
      {
        moveX: input.axes.moveX,
        // Pad moveY is screen-space (up = -1); controller wants forward +.
        moveZ: -input.axes.moveY,
        jumpPressed: edges.includes('jump'),
        sprint: sprinting,
        moveMagnitude: Math.min(1, Math.hypot(input.axes.moveX, input.axes.moveY)),
      },
      resolveTerrainFloorY,
      this.world.colliders,
      142,
    );
    guest.attackCooldown = Math.max(0, guest.attackCooldown - dt);
    guest.castCooldown = Math.max(0, guest.castCooldown - dt);
    guest.dashCooldown = Math.max(0, guest.dashCooldown - dt);
    guest.attackTimer = Math.max(0, guest.attackTimer - dt);
    guest.castTimer = Math.max(0, guest.castTimer - dt);
    guest.hitFlash = Math.max(0, guest.hitFlash - dt);

    const pos = ctrl.position;
    const yaw = ctrl.yaw;
    const fx = Math.sin(yaw); const fz = Math.cos(yaw);
    const colourHex = new THREE.Color(slot.colour).getHex();
    const elementHex = new THREE.Color(SLOT_ELEMENT_COLOURS[slot.element]).getHex();
    if (edges.includes('dash') && guest.dashCooldown <= 0) {
      guest.dashCooldown = 0.9;
      ctrl.triggerDash(fx, fz, 16, 0.16);
      this.spawnSparks(pos.clone().setY(pos.y + 0.9), colourHex, 10);
    }
    if (edges.includes('attack') && guest.attackCooldown <= 0) {
      guest.attackCooldown = 0.42;
      guest.attackTimer = 0.32;
      let best: WorldHandles['enemies'][number] | null = null;
      let bestDist = 2.6;
      for (const enemy of this.world.enemies) {
        if (!enemy.alive) continue;
        const dx = enemy.position.x - pos.x;
        const dz = enemy.position.z - pos.z;
        const dist = Math.hypot(dx, dz);
        const facing = dist < 0.01 || (dx * fx + dz * fz) / dist > 0.35;
        if (facing && dist < bestDist) { best = enemy; bestDist = dist; }
      }
      if (best) {
        this.damageEnemy(best, P2_ATTACK_DAMAGE, elementHex);
      } else {
        this.spawnSparks(
          new THREE.Vector3(pos.x + fx * 1.2, pos.y + 1.1, pos.z + fz * 1.2),
          colourHex, 5);
      }
    }
    if (edges.includes('cast') && guest.castCooldown <= 0
      && guest.vitals.energy >= P2_CAST_ENERGY_COST) {
      guest.castCooldown = 0.8;
      guest.castTimer = 0.4;
      guest.vitals = {
        ...guest.vitals,
        energy: guest.vitals.energy - P2_CAST_ENERGY_COST,
      };
      const mesh = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 10),
        new THREE.MeshStandardMaterial({
          color: elementHex, emissive: elementHex, emissiveIntensity: 1.4,
        }),
      );
      mesh.add(core);
      mesh.position.set(pos.x + fx * 0.9, pos.y + 1.35, pos.z + fz * 0.9);
      this.scene.add(mesh);
      this.projectiles.push({
        mesh,
        velocity: new THREE.Vector3(fx * 22, 0.5, fz * 22),
        life: 1.6,
        damage: P2_CAST_DAMAGE,
        domain: slot.element,
        fromPlayer: true,
        owner: 'p2',
      });
    }
    if (edges.includes('interact')) {
      // Guest interact: heal pulse for P1 when close, else a labelled
      // ping at the guest so the button always does something real.
      const p1Dist = Math.hypot(
        this.controller.position.x - pos.x, this.controller.position.z - pos.z);
      if (p1Dist < 3.5 && this.stats.hp < this.stats.maxHp) {
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 20);
        this.spawnSparks(
          this.controller.position.clone().setY(this.controller.position.y + 1.2),
          colourHex, 14);
        this.emitDamageNumber(
          this.controller.position.clone().setY(this.controller.position.y + 2),
          `${slot.name} +20 HP`, slot.colour);
        this.callbacks.onStatsChange({ ...this.stats });
      } else {
        this.spawnSparks(pos.clone().setY(pos.y + 1.6), colourHex, 8);
        this.emitDamageNumber(pos.clone().setY(pos.y + 2.1), slot.name, slot.colour);
      }
    }
    if (edges.includes('pause') || edges.includes('start')) {
      this.callbacks.onGamepadUiAction?.('pause');
    }

    if (guest.rig) {
      guest.rig.root.visible = this.mode === 'story';
      guest.rig.root.position.copy(pos);
      guest.rig.root.rotation.y = yaw;
      animateCharacterRig(guest.rig, {
        speed: Math.hypot(ctrl.velocity.x, ctrl.velocity.z),
        isGrounded: ctrl.isGrounded,
        isWallRunning: ctrl.gluedToWall,
        isClimbing: ctrl.isClimbing,
        isLedgeHanging: ctrl.isLedgeHanging,
        isGliding: ctrl.isGliding,
        isSliding: ctrl.isSliding,
        isVaulting: ctrl.vaultTimer > 0,
        isSprinting: sprinting,
        verticalSpeed: ctrl.velocity.y,
        wallSide: ctrl.wallSide,
        attackTimer: guest.attackTimer,
        castTimer: guest.castTimer,
        comboStep: 1,
        comboStyle: 'unarmed',
        isBlocking: input.buttons.block,
        hitFlashTimer: guest.hitFlash,
        elapsed,
        reducedMotion: this.atmosphereReducedMotion,
      }, dt);
    }
    if (guest.shadow) {
      guest.shadow.visible = this.mode === 'story';
      const groundY = resolveTerrainFloorY(pos.x, pos.z);
      guest.shadow.position.set(pos.x, groundY + 0.04, pos.z);
    }
    const dist = ctrl.cameraDistance;
    const camX = pos.x + Math.sin(ctrl.cameraYaw) * Math.cos(ctrl.cameraPitch) * dist;
    const camY = pos.y + 1.6 + Math.sin(ctrl.cameraPitch) * dist;
    const camZ = pos.z + Math.cos(ctrl.cameraYaw) * Math.cos(ctrl.cameraPitch) * dist;
    const head = { x: pos.x, y: pos.y + 1.32, z: pos.z };
    const safe = collideCamera(head, {
      x: camX, y: Math.max(groundHeightAt(camX, camZ) + 0.6, camY), z: camZ,
    }, this.world.colliders);
    guest.camera.position.x = THREE.MathUtils.damp(guest.camera.position.x, safe.x, 12, dt);
    guest.camera.position.y = THREE.MathUtils.damp(guest.camera.position.y, safe.y, 12, dt);
    guest.camera.position.z = THREE.MathUtils.damp(guest.camera.position.z, safe.z, 12, dt);
    guest.camera.lookAt(pos.x, pos.y + 1.32, pos.z);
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
      this.renderFrame(0);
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

  /** Cheat effects pushed by App after cheat-session toggles. */
  public setCheatEffects(fx: Partial<CheatEffects>): CheatEffects {
    this.cheatFx = { ...cheatEffects([]), ...(fx || {}) };
    this.controller.gravity = -19.62 * this.cheatFx.gravityScale;
    // CHEAT super-jump (free-roam): jump height scales with the cheat.
    this.controller.jumpHeight = 2.5 * this.cheatFx.jumpScale;
    if (!this.cheatFx.vehicleMode) this.cheatVehicleState = null;
    return this.cheatFx;
  }

  public cheatSnapshot(): CheatEffects { return { ...this.cheatFx }; }

  /** CHEAT vehicle driving (free-roam only; session enforces unlock/mode). */
  public driveCheatVehicle(dt: number, input: { throttle?: number; steer?: number } = {}) {
    if (!this.cheatFx.vehicleMode) return null;
    const pos = this.controller.position;
    this.cheatVehicleState = stepCheatVehicle(
      this.cheatVehicleState
        || { vehicleId: 'cheat-buggy', x: pos.x, z: pos.z, yaw: this.controller.yaw, speed: 0 },
      input, dt);
    pos.x = this.cheatVehicleState.x;
    pos.z = this.cheatVehicleState.z;
    this.controller.yaw = this.cheatVehicleState.yaw;
    return this.cheatVehicleState;
  }

  /** CHEAT gun fire gate (labelled cheat, no canon reward). */
  public fireCheatGun(nowMs = Date.now()) {
    if (!this.cheatFx.gunMode) return { fired: false, reason: 'cheat-gun-not-active', cheat: true as const };
    const result = fireCheatGunPure(this.cheatGunState, nowMs);
    if (result.fired) {
      this.cheatGunState = { gunId: result.gunId, lastFiredAt: result.lastFiredAt };
    }
    return result;
  }

  /** Weather/time cheat: only while the cheat is active. */
  public setCheatWeather(weather: WeatherKind): boolean {
    if (!this.cheatFx.weatherControl) return false;
    this.setAutoWeatherCycle(false);
    this.setWeather(weather);
    return true;
  }

  public setRainEnabled(enabled: boolean): void {
    this.setWeather(enabled ? 'rain' : 'clear');
  }

  public setWeather(weather: WeatherKind): void {
    if (weather !== this.weather) {
      this.weatherFront = {
        previous: this.weather, origin: this.atmosphereRegion, progress: 0,
      };
    }
    this.weather = weather;
    this.stats.weather = weather;
    this.callbacks.onStatsChange({ ...this.stats });
  }

  public setAutoWeatherCycle(enabled: boolean): void {
    this.autoWeatherCycle = enabled;
    this.weatherCycleTimer = 75;
  }

  // Apply the shared atmosphere plan: sky dome, fog, sun/moon + shadow
  // budget, exposure and all five particle fields. Called every frame;
  // the plan itself is blended in animateAmbientWorld so fronts crossfade.
  private applyAtmospherePlan(plan: AtmospherePlan, dt: number, elapsed: number): void {
    if (!this.world) return;
    const u = this.world.skyUniforms;
    u.topColor.value.setRGB(...(plan.sky.top as [number, number, number]));
    u.midColor.value.setRGB(...(plan.sky.mid as [number, number, number]));
    u.horizonColor.value.setRGB(...(plan.sky.horizon as [number, number, number]));
    u.groundColor.value.setRGB(...(plan.sky.ground as [number, number, number]));
    u.sunDir.value.set(plan.sun.direction[0], plan.sun.direction[1], plan.sun.direction[2]).normalize();
    u.moonDir.value.set(plan.moon.direction[0], plan.moon.direction[1], plan.moon.direction[2]).normalize();
    u.starIntensity.value = plan.stars;
    u.cloudiness.value = plan.intensities.cloud;
    u.time.value = this.atmosphereReducedMotion ? 0 : elapsed;
    if (!(this.scene.fog instanceof THREE.FogExp2)) {
      this.scene.fog = new THREE.FogExp2(0x9cb3c9, plan.fog.density);
    }
    (this.scene.fog as THREE.FogExp2).color.setRGB(...(plan.fog.color as [number, number, number]));
    const accent = this.advanceLightingRig(plan, dt);
    (this.scene.fog as THREE.FogExp2).density = Math.min(0.045,
      plan.fog.density * accent.fogDensityScale);
    this.scene.background = (this.scene.background as THREE.Color).setRGB(
      ...(plan.sky.horizon as [number, number, number]));
    this.hemiLight.color.setRGB(...(plan.hemisphere.sky as [number, number, number]));
    this.hemiLight.groundColor.setRGB(...(plan.hemisphere.ground as [number, number, number]));
    this.hemiLight.intensity = plan.hemisphere.intensity;
    const focus = this.controller.position;
    const useMoon = plan.sun.intensity < plan.moon.intensity;
    const dir = useMoon ? plan.moon.direction : plan.sun.direction;
    this.keyLight.color.setRGB(...((useMoon ? plan.moon.color : plan.sun.color) as [number, number, number]));
    this.keyLight.intensity = Math.max(plan.sun.intensity, plan.moon.intensity);
    const extent = plan.shadow.extent;
    const texel = (extent * 2) / plan.shadow.mapSize;
    const snapX = Math.round(focus.x / texel) * texel;
    const snapZ = Math.round(focus.z / texel) * texel;
    this.keyLight.position.set(snapX + dir[0] * 60, Math.max(8, dir[1] * 60), snapZ + dir[2] * 60);
    this.keyLight.target.position.set(snapX, 0, snapZ);
    this.keyLight.target.updateMatrixWorld();
    this.keyLight.castShadow = !this.isSoftwareGl && (plan.shadow.enabled || useMoon);
    if (this.keyLight.shadow.mapSize.x !== plan.shadow.mapSize) {
      this.keyLight.shadow.mapSize.set(plan.shadow.mapSize, plan.shadow.mapSize);
      if (this.keyLight.shadow.map) { this.keyLight.shadow.map.dispose(); this.keyLight.shadow.map = null; }
    }
    const cam = this.keyLight.shadow.camera;
    if (cam.right !== extent) {
      cam.left = -extent; cam.right = extent; cam.top = extent; cam.bottom = -extent;
      cam.updateProjectionMatrix();
    }
    this.keyLight.shadow.radius = plan.shadow.radius;
    this.renderer.toneMappingExposure = plan.exposure * accent.exposureScale;
    this.scene.environmentIntensity = accent.envIntensity;
    this.rimLight.color.setHex(accent.rimColor);
    this.rimLight.intensity = accent.rimIntensity;
    this.fillLight.color.setHex(accent.fillColor);
    this.fillLight.intensity = accent.fillIntensity;
    // Accent lights track the player like the shadow camera does, so the
    // rim/fill direction stays meaningful across the Blueprint A disc.
    this.rimLight.position.set(focus.x - 18, 12, focus.z - 26);
    this.rimLight.target.position.set(focus.x, 0, focus.z);
    this.fillLight.position.set(focus.x - 24, 18, focus.z + 30);
    this.fillLight.target.position.set(focus.x, 0, focus.z);
    for (const kind of PARTICLE_KINDS) {
      const field = this.world.particleFields[kind];
      const particle = plan.particles[kind];
      field.points.visible = particle.visible;
      if (!particle.visible) continue;
      field.points.position.set(this.camera.position.x, 0, this.camera.position.z);
      const mat = field.points.material as THREE.PointsMaterial;
      mat.color.setRGB(...(particle.color as [number, number, number]));
      mat.opacity = particle.opacity;
      mat.size = particle.size;
      field.points.geometry.setDrawRange(0, particle.count);
      if (stepParticleField(field.positions, particle, dt, elapsed) > 0) {
        (field.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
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
    // Fail-closed module canon: a forged/legacy 'dark'/'cipher'/unknown
    // sleeveDomain deploys attuned to Wind — Dark is Kael-only, Cipher
    // Ajaye-only, neither is a module a player can hold.
    const swap = resolveElementModuleSwap(null, config.sleeveDomain);
    const domain = swap.element ?? 'wind';
    this.stats.activeDomain = domain;
    await this.rebuildPlayerRig({ ...config, sleeveDomain: domain });
    this.setMode('story');
    this.callbacks.onCipherComms(
      'CIPHER',
      `Identity loaded: ${config.name}. ◆ ${DOMAINS[domain].name} module seated — a piece of Cipher’s spirit lives in your Sleeve.`,
    );
  }

  public setCameraSensitivity(val: number): void {
    this.controller.cameraSensitivity = THREE.MathUtils.clamp(Number.isFinite(val) ? val : 1, 0.4, 2.2);
  }

  /** Camera distance/FOV prefs (settings + Studio mod camera.* tweaks). */
  private baseCameraFov = 60;
  public setCameraPrefs(prefs: { distance?: number; fov?: number }): void {
    if (typeof prefs.distance === 'number' && Number.isFinite(prefs.distance)) {
      this.controller.cameraDistance = THREE.MathUtils.clamp(prefs.distance, 3.5, 11);
    }
    if (typeof prefs.fov === 'number' && Number.isFinite(prefs.fov)) {
      this.baseCameraFov = THREE.MathUtils.clamp(prefs.fov, 45, 80);
      if (!this.storySceneShot) {
        this.camera.fov = this.baseCameraFov;
        this.camera.updateProjectionMatrix();
      }
    }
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

  // Region till (morality.ts): Blueprint A sector from player position,
  // home element from the active domain claim. The controller stands
  // in diorama units (disc r150), so the sector resolver converts to
  // atlas space (r4600) before nearest-anchor resolution — feeding
  // scene units in as atlas units pinned every position to centre.
  // Cipher is Ajaye's story domain (home = none); a forged operative
  // Dark/Cipher claim is rejected inside the till and trade still
  // proceeds — willTrade always, Shards in-game only, client-side
  // (not server-authoritative, unlike 2D). Single quote source for
  // display and debit.
  private moralityClaim() {
    const domain = this.stats.activeDomain;
    return {
      element: domain,
      holderId: domain === 'cipher' ? 'ajaye' : 'operative',
    };
  }

  public shopTill(
    basePrice: number, side: 'buy' | 'sell' = 'buy', npcKind = 'settlement',
    regionOverride?: string,
  ) {
    this.morality = loadMoralityState(
      typeof localStorage !== 'undefined' ? localStorage : null);
    return moralityTillPrice(basePrice, this.morality, {
      region: regionOverride ?? moralityRegionForPosition(
        this.controller?.position?.x, this.controller?.position?.z,
        { units: 'diorama' }),
      claim: this.moralityClaim(),
      side, npcKind,
    });
  }

  public npcBuyPrice(basePrice: number, npcKind = 'settlement'): number {
    return this.shopTill(basePrice, 'buy', npcKind).price;
  }

  public npcSellPrice(basePrice: number, npcKind = 'settlement'): number {
    return this.shopTill(basePrice, 'sell', npcKind).price;
  }

  public buyShopItem(itemId: string): boolean {
    return this.buyShopItemAtTill(itemId, 'settlement');
  }

  /** Buy through a named till. Private: the only black-market caller
   *  is buyFromSeamFence, which derives the kind from the canonical
   *  world shop handle + proximity + hours — a caller payload can
   *  never select the fence till or its price. */
  private buyShopItemAtTill(
    itemId: string, npcKind: 'settlement' | 'black-market',
  ): boolean {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return false;
    // Spirit consent gates premium settlement stock only (rare+);
    // essential stock trades whatever the standing. The Seam Fence
    // black-market till is exempt: its will-trade contract (quote =
    // debit, dreaded-friendly) is the temptation, and it never asks
    // a spirit's leave. Refused before any debit; Shards in-game only.
    if (npcKind === 'settlement') {
      const gate = this.spiritConsentGate(consentSurfaceForShopItem(item));
      if (!gate.allowed) {
        this.callbacks.onCipherComms('REBIND',
          `${item.name} waits — ${gate.reason}`);
        return false;
      }
    }
    const till = npcKind === 'black-market'
      ? this.shopTill(item.cost, 'buy', 'black-market', 'dark-region')
      : this.shopTill(item.cost, 'buy');
    const price = till.price;
    if (this.stats.coins < price) {
      this.callbacks.onCipherComms('REBIND', `Not enough Shards for ${item.name} (need ${price}).`);
      return false;
    }
    if (item.kind === 'upgrade' && this.stats.ownedUpgrades.includes(item.id)) {
      return false;
    }
    if (survivalItemById(item.id) && (this.survival.items[item.id] || 0) >= 99) {
      this.callbacks.onCipherComms('REBIND', `Cannot carry more ${item.name}.`);
      return false;
    }

    // Atomic till: every gate above validated before debit; if the
    // grant throws, the debit is refunded in full.
    this.stats.coins -= price;
    try {
      this.applyShopItem(item);
    } catch {
      this.stats.coins += price;
      return false;
    }
    soundFX.playCoin();
    this.callbacks.onCipherComms('REBIND',
      npcKind === 'black-market'
        ? `◆ Seam Fence: acquired ${lootName(item)} (${item.statEffect}) `
          + `for ${price} Shards · Dark region · will trade.`
        : `Acquired ${lootName(item)} (${item.statEffect}) for ${price} Shards · ${till.regionLabel}.`);
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  // --- Seam Fence (seamFence.ts): live black-market caller -------------
  // Nocturne at the Dark-region shop trades through the black-market
  // till. The shop handle is re-read from the built world (never a
  // caller object), proximity + hours are revalidated at trade time,
  // and the debited/credited price is the seamFence quote re-derived
  // from the same moralityTillPrice shape. willTrade always; Shards
  // in-game only; no deed, identity or power is granted.

  private canonicalSeamFence(): StationShop | null {
    const shop = this.world?.blueprint.shops.find((row) => isSeamFenceShop(row));
    return shop ?? null;
  }

  private seamFenceContext(): SeamFenceContext {
    this.morality = loadMoralityState(
      typeof localStorage !== 'undefined' ? localStorage : null);
    return {
      hour: this.atmospherePlan?.hour ?? 12,
      shards: this.stats.coins,
      ownedUpgradeIds: this.stats.ownedUpgrades,
      morality: this.morality,
      claim: this.moralityClaim(),
    };
  }

  /** Fence handle only while the player stands at the keeper. */
  private seamFenceHere(): StationShop | null {
    const shop = this.canonicalSeamFence();
    if (!shop || !this.controller) return null;
    const pos = this.controller.position;
    return Math.hypot(pos.x - shop.position.x, pos.z - shop.position.z)
      <= STATION_INTERACT_RADIUS ? shop : null;
  }

  /** Shop-modal fence panel view; null away from the keeper. */
  public seamFencePanelView(): SeamFenceView {
    const shop = this.seamFenceHere();
    if (!shop) return null;
    const gathering = this.stats.gathering;
    const sellRows = [
      ...Object.entries(gathering.materials).map(([id, count]) => {
        const row = gatherMaterialById(id);
        return row ? { id, name: row.name, count, baseSellPrice: row.sellShards } : null;
      }),
      ...Object.entries(gathering.foods).map(([id, count]) => {
        const row = gatherFoodById(id);
        return row ? { id, name: row.name, count, baseSellPrice: row.sellShards } : null;
      }),
    ].filter((row): row is NonNullable<typeof row> => Boolean(row));
    return seamFenceView(shop, SHOP_ITEMS, this.seamFenceContext(), sellRows);
  }

  /** Buy the fence's current offer. Revalidates place/hours/quote. */
  public buyFromSeamFence(): boolean {
    const shop = this.seamFenceHere();
    if (!shop) {
      this.callbacks.onCipherComms('REBIND',
        '◆ Seam Fence trades in person — stand at Nocturne in the Dark region.');
      return false;
    }
    const offer = seamFenceOffer(shop, SHOP_ITEMS, this.seamFenceContext());
    if (!offer.ok) {
      this.callbacks.onCipherComms('REBIND', offer.label);
      return false;
    }
    // buyShopItemAtTill re-derives the identical till; its debit is
    // the quoted price unless morality changed in between.
    return this.buyShopItemAtTill(offer.item.id, shopNpcKind(shop));
  }

  /** Sell one carried gathering item to the fence at its quote. */
  public sellToSeamFence(id: string): boolean {
    const shop = this.seamFenceHere();
    if (!shop) {
      this.callbacks.onCipherComms('REBIND',
        '◆ Seam Fence trades in person — stand at Nocturne in the Dark region.');
      return false;
    }
    if (!shopOpenAtHour(this.atmospherePlan?.hour ?? 12, shop.hours)) {
      this.callbacks.onCipherComms('REBIND',
        `◆ Seam Fence shut — ${shop.keeperName} trades `
        + `${shop.hours.opens}:00–${shop.hours.closes}:00.`);
      return false;
    }
    const row = gatherMaterialById(id) ?? gatherFoodById(id);
    const state = this.stats.gathering;
    const carried = row
      ? (gatherMaterialById(id) ? state.materials[id] : state.foods[id]) ?? 0
      : 0;
    if (!row || carried <= 0) {
      this.callbacks.onCipherComms('REBIND',
        row ? `No ${row.name} carried to sell.` : 'Nothing to sell.');
      return false;
    }
    const quote = seamFenceSellQuote(
      shop, row.sellShards, this.seamFenceContext());
    if (!quote) return false;
    // Atomic: quote judged before the bag changes; credit is the
    // quoted price exactly, in Shards only.
    const result = sellGatheringItem(state, id);
    if (!result.ok) return false;
    this.stats.coins += quote.price;
    this.stats.gathering = { ...state };
    soundFX.playCoin();
    this.callbacks.onCipherComms('REBIND',
      `◆ Seam Fence bought ${row.name} · +${quote.price} Shards · will trade.`);
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  /** Inventory/stat application shared by purchases and station-cache
   *  grants. Owned upgrades and full survival stacks are refused by the
   *  callers' gates; a duplicate upgrade grant converts to +2 Shards so
   *  an exactly-once cache never pays out nothing. */
  private applyShopItem(item: (typeof SHOP_ITEMS)[number]): void {
    if (item.kind === 'upgrade' && this.stats.ownedUpgrades.includes(item.id)) {
      this.stats.coins += 2;
      return;
    }
    if (item.id === 'med-pack') this.stats.medPacks += 1;
    else if (item.id === 'energy-cell') this.stats.energyCells += 1;
    else if (item.id === 'antidote-vial') this.stats.antidotes += 1;
    else if (item.id === 'trauma-kit') this.stats.traumaKits += 1;
    else if (item.id === 'stamina-boost') this.stats.staminaBoosts += 1;
    else if (survivalItemById(item.id)) {
      addSurvivalItem(this.survival, item.id, 1);
      this.syncSurvivalStats();
    }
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
  }

  // Base-building wallet bridge: apply a Shard charge/refund judged by
  // baseBuilding.ts. Fail-closed — a delta that would overdraw is refused
  // and nothing changes. Shards never convert to credits.
  public adjustShards(delta: number): boolean {
    if (!Number.isInteger(delta) || this.stats.coins + delta < 0) return false;
    this.stats.coins += delta;
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  /** Push the persisted armour state in (App owns the slot). Passive
   *  bonuses delta-apply onto stats; returns the applied totals. */
  public setArmourState(state: ArmourState) {
    const clean = normalizeArmourState(state);
    this.armourState = clean;
    const bonuses = armourBonuses(clean);
    const next = {
      attack: bonuses.stats.attack,
      defense: bonuses.stats.defense,
      maxHp: bonuses.stats.maxHp,
      maxStamina: bonuses.stats.maxStamina,
      maxEnergy: bonuses.stats.maxEnergy,
      // speed is a fraction of the 5.5 m/s base walk (syncControllerSpeed)
      speedBonus: Math.round(bonuses.stats.speed * 5.5 * 1000) / 1000,
    };
    const prev = this.armourApplied;
    this.stats.attack = Math.max(0, this.stats.attack + next.attack - prev.attack);
    this.stats.defense = Math.max(0, this.stats.defense + next.defense - prev.defense);
    this.stats.maxHp = Math.max(1, this.stats.maxHp + next.maxHp - prev.maxHp);
    this.stats.maxStamina = Math.max(1, this.stats.maxStamina + next.maxStamina - prev.maxStamina);
    this.stats.maxEnergy = Math.max(1, this.stats.maxEnergy + next.maxEnergy - prev.maxEnergy);
    this.stats.speedBonus = Math.max(0, this.stats.speedBonus + next.speedBonus - prev.speedBonus);
    this.stats.hp = Math.min(this.stats.hp, this.stats.maxHp);
    this.stats.stamina = Math.min(this.stats.stamina, this.stats.maxStamina);
    this.stats.energy = Math.min(this.stats.energy, this.stats.maxEnergy);
    this.armourApplied = next;
    this.armourPassive = {
      critChance: Math.min(0.6, bonuses.stats.critChance),
      dodgeChance: Math.min(0.5, bonuses.stats.dodgeChance),
      energyRegen: bonuses.stats.energyRegen,
      lootLuck: Math.min(0.5, bonuses.stats.lootLuck),
    };
    this.armourAbilityList = armourAbilities(clean);
    this.armourExploration = {};
    for (const ability of this.armourAbilityList) {
      if (ability.trigger === 'exploration') {
        this.armourExploration[ability.effect] =
          (this.armourExploration[ability.effect] || 0) + ability.magnitude;
      }
    }
    this.syncArmourLantern();
    this.syncControllerSpeed();
    this.callbacks.onStatsChange({ ...this.stats });
    return this.armourSnapshot();
  }

  public armourSnapshot() {
    return {
      applied: { ...this.armourApplied },
      passive: { ...this.armourPassive },
      abilities: [...this.armourAbilityList],
      exploration: { ...this.armourExploration },
      guardShield: Math.round(this.armourGuardShield),
      // World hooks now live: lantern light, scent/noise reduction and
      // the timed parry window (armourWorldHooks.ts).
      lantern: lanternLight(this.armourAbilityList),
      parryWindowSeconds: parryWindowSeconds(this.armourAbilityList),
    };
  }

  /** Lantern Glow: warm point light at the player while worn, else off. */
  private syncArmourLantern(): void {
    const light = lanternLight(this.armourAbilityList);
    if (!light.lit) {
      if (this.armourLantern) this.armourLantern.intensity = 0;
      return;
    }
    if (!this.armourLantern) {
      this.armourLantern = new THREE.PointLight(0xffb45e, 0, 10, 1.6);
      this.scene.add(this.armourLantern);
    }
    this.armourLantern.distance = light.distance;
    this.armourLantern.intensity = light.intensity;
    this.armourLantern.position.set(
      this.controller.position.x,
      this.controller.position.y + 1.6,
      this.controller.position.z,
    );
  }

  /** Track guard start for the parry window; called on input transitions. */
  private noteGuardInput(): void {
    const guarding = Boolean(this.keys['Semicolon'] || this.touchBlock);
    if (guarding && this.guardStartedAtMs === null) {
      this.guardStartedAtMs = Date.now();
    } else if (!guarding) {
      this.guardStartedAtMs = null;
    }
  }

  /** Host reward bridge (caravan aid etc.): materials + Shards, atomic
   *  and fail-closed. Shards never convert to credits/paid balance. */
  public grantHostReward(reward: {
    shards?: number;
    materials?: Partial<Record<'salvage' | 'fibre' | 'cell-scrap' | 'herb', number>>;
  }): boolean {
    const shards = reward.shards ?? 0;
    if (!Number.isInteger(shards) || this.stats.coins + shards < 0) return false;
    const mats = reward.materials ?? {};
    for (const value of Object.values(mats)) {
      if (!Number.isInteger(value) || (value as number) < 0) return false;
    }
    this.stats.coins += shards;
    this.stats.materials = addMaterials(this.stats.materials, mats);
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  private nearestAliveEnemy(maxDist: number) {
    if (!this.world) return null;
    let best: WorldHandles['enemies'][number] | null = null;
    let bestDist = maxDist;
    for (const enemy of this.world.enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(this.controller.position);
      if (dist < bestDist) { bestDist = dist; best = enemy; }
    }
    return best;
  }

  /** Resolve active enchantments for a trigger. Finite costs/cooldowns;
   *  a trigger the host cannot afford simply does not fire. */
  private triggerArmour(
    trigger: ActiveAbility['trigger'],
    enemy?: WorldHandles['enemies'][number] | null,
  ): void {
    if (this.armourTriggering || this.mode !== 'story') return;
    const now = Date.now();
    for (const ability of this.armourAbilityList) {
      if (ability.trigger !== trigger) continue;
      const key = `${ability.itemId}:${ability.enchantmentId}`;
      if ((this.armourCooldownUntil.get(key) ?? 0) > now) continue;
      if (this.stats.energy < ability.energyCost
        || this.stats.stamina < ability.staminaCost) continue;
      this.stats.energy -= ability.energyCost;
      this.stats.stamina -= ability.staminaCost;
      if (ability.cooldownSec > 0) {
        this.armourCooldownUntil.set(key, now + ability.cooldownSec * 1000);
      }
      switch (ability.effect) {
        case 'restoreStamina':
          this.stats.stamina = Math.min(
            this.stats.maxStamina, this.stats.stamina + ability.magnitude);
          break;
        case 'guardShield':
          this.armourGuardShield += ability.magnitude;
          break;
        case 'healOverTime':
          this.armourHealRate = ability.magnitude / 10;
          this.armourHealUntilMs = now + 10_000;
          break;
        case 'speedBurst':
          this.armourSpeedBurst = ability.magnitude;
          this.armourSpeedBurstUntilMs = now + 3000;
          this.syncControllerSpeed();
          break;
        case 'attack':
          if (this.armourTempAttackUntilMs <= now) {
            this.armourTempAttack = ability.magnitude;
            this.armourTempAttackUntilMs = now + 5000;
            this.stats.attack += ability.magnitude;
          }
          break;
        case 'fatigueRelief':
          this.stats.stamina = Math.min(this.stats.maxStamina,
            this.stats.stamina + ECONOMY.stamina.signatureCost * ability.magnitude);
          break;
        case 'reflectDamage':
        case 'counterAttack':
        case 'burnDamage': {
          const target = enemy?.alive ? enemy : this.nearestAliveEnemy(4.5);
          if (target) {
            this.armourTriggering = true;
            try {
              this.damageEnemy(target, Math.max(1, Math.round(ability.magnitude)),
                0xf59e0b, false);
            } finally { this.armourTriggering = false; }
          }
          break;
        }
        default:
          // Exploration/parry-window effects are read from
          // armourExploration / armourSnapshot at their use sites.
          break;
      }
      this.emitDamageNumber(
        this.controller.position.clone().setY(this.controller.position.y + 2.1),
        ability.name.toUpperCase(), '#7dd3fc');
    }
  }

  /** Re-apply worn armour onto freshly loaded/reset base stats. */
  private reapplyArmour(): void {
    this.armourApplied = { attack: 0, defense: 0, maxHp: 0, maxStamina: 0, maxEnergy: 0, speedBonus: 0 };
    this.armourGuardShield = 0;
    this.setArmourState(this.armourState);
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
    this.callbacks.onCipherComms('REBIND', `Crafted ${lootName(recipe)} (${recipe.outputLabel}).`);
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  private syncSurvivalStats(): void {
    const wind = windAt(this.survival.elapsed, this.weather);
    const scent = scentHudModel(this.survival, {
      activity: this.survivalActivity, weather: this.weather, wind,
    });
    this.stats.hunger = this.survival.hunger;
    this.stats.thirst = this.survival.thirst;
    this.stats.survivalItems = { ...this.survival.items };
    this.stats.scentLabel = scent.label;
    this.stats.survivalDebuff = survivalDebuffs(this.survival).label;
  }

  /** Eat/drink/mask a specific carried survival item (shop buttons). */
  public useSurvivalItem(itemId: string): boolean {
    const result = consumeSurvivalItem(this.survival, itemId);
    if (!result.used || !result.item) {
      if (result.item) {
        this.callbacks.onCipherComms('REBIND', result.reason === 'already-full'
          ? `Already full — save the ${result.item.name}.`
          : result.reason === 'already-masked'
            ? `Your scent is already masked — save the ${result.item.name}.`
            : `No ${result.item.name} carried. Buy, forage or refill first.`);
      }
      return false;
    }
    const parts: string[] = [];
    if ((result.hungerGain ?? 0) > 0) parts.push(`+${Math.round(result.hungerGain ?? 0)} hunger`);
    if ((result.thirstGain ?? 0) > 0) parts.push(`+${Math.round(result.thirstGain ?? 0)} thirst`);
    if (result.item.maskSeconds > 0) parts.push('scent masked for 3 minutes');
    soundFX.playHeal();
    this.emitDamageNumber(
      this.controller.position.clone().setY(this.controller.position.y + 1.8),
      result.item.name.toUpperCase(), '#e8b75f');
    this.callbacks.onCipherComms('REBIND',
      `${result.item.name} used${parts.length ? ` — ${parts.join(' · ')}` : ''}.`);
    this.syncSurvivalStats();
    this.syncControllerSpeed();
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  /** Premium sub-shop refusal: rare+ field/gathering stock waits while
   *  shop-premium consent is withheld (Supply Shop + Armoury parity).
   *  Essential common/uncommon stock, seeds (all common), selling and
   *  repair of an already-owned tool always trade — no soft-lock, owned
   *  gear is never revoked, and a light deed restores consent. Refused
   *  before any debit; Shards are in-game only, never a paid balance.
   *  Returns true when the purchase must not proceed. */
  private premiumSubShopRefusal(
    item: { name: string; rarity?: string | null } | null,
  ): boolean {
    if (!item) return false;
    const gate = this.spiritConsentGate(consentSurfaceForShopItem(item));
    if (gate.allowed) return false;
    this.callbacks.onCipherComms('REBIND', `${item.name} waits — ${gate.reason}`);
    return true;
  }

  // ---- Field tools & fishing (fieldTools.ts, shared with 3D) ----
  // Rods/bait/cook kit bought with Shards in the shop; fish feed hunger,
  // cook with the kit, or sell for Shards. Starter reed rod included.
  public fieldToolAction(
    action: 'buy-tool' | 'buy-bait' | 'cook' | 'eat' | 'sell', id: string,
  ): boolean {
    const state = this.stats.fieldTools;
    if (action === 'buy-tool') {
      // Already-owned premium gear is never revoked (purchase refuses
      // as already-owned below); only a new premium acquisition waits.
      if (!state.ownedTools.includes(id)
        && this.premiumSubShopRefusal(fieldToolById(id))) return false;
      const result = purchaseFieldTool(state, id, {
        currency: 'shards', balance: this.stats.coins,
        priceMultiplier: this.shopTill(100, 'buy').multiplier,
      });
      if (!result.ok || !result.tool) {
        this.callbacks.onCipherComms('REBIND', result.reason === 'already-owned'
          ? `${result.tool?.name} is already in your kit.`
          : `Not enough Shards for ${result.tool?.name ?? 'that tool'} (need ${result.cost}).`);
        return false;
      }
      this.stats.coins -= result.cost;
      soundFX.playCoin();
      this.callbacks.onCipherComms('REBIND',
        `Acquired ${lootName(result.tool)} for ${result.cost} Shards.`
        + (result.tradeInId
          ? ` Traded in ${result.quote.tradeIn?.name} (−${result.tradeInCredit}).`
          : ''));
    } else if (action === 'buy-bait') {
      if (this.premiumSubShopRefusal(baitById(id))) return false;
      const result = purchaseBait(state, id, {
        currency: 'shards', balance: this.stats.coins,
        priceMultiplier: this.shopTill(100, 'buy').multiplier,
      });
      if (!result.ok || !result.bait) {
        this.callbacks.onCipherComms('REBIND',
          `Not enough Shards for ${result.bait?.name ?? 'that bait'} (need ${result.cost}).`);
        return false;
      }
      this.stats.coins -= result.cost;
      soundFX.playCoin();
      this.callbacks.onCipherComms('REBIND',
        `Acquired ${result.bait.name} x${result.added} for ${result.cost} Shards.`);
    } else if (action === 'cook') {
      const result = cookFish(state, id);
      this.callbacks.onCipherComms('REBIND', result.message ?? 'Nothing to cook.');
      if (!result.ok) return false;
      soundFX.playHeal();
    } else if (action === 'eat') {
      const result = eatFish(state, id, this.survival.hunger);
      this.callbacks.onCipherComms('REBIND', result.message ?? 'Nothing to eat.');
      if (!result.ok) return false;
      this.survival.hunger = Math.min(100, this.survival.hunger + result.hungerGain);
      this.syncSurvivalStats();
      this.syncControllerSpeed();
      soundFX.playHeal();
    } else {
      const result = sellFish(state, id);
      if (!result.ok) {
        this.callbacks.onCipherComms('REBIND', result.message ?? 'Nothing to sell.');
        return false;
      }
      const value = this.npcSellPrice(result.sellShards);
      this.stats.coins += value;
      soundFX.playCoin();
      this.callbacks.onCipherComms('REBIND',
        `${result.message} +${value} Shards.`);
    }
    this.stats.fieldTools = { ...state };
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }


  // ---- Digging, gardening & gathering (gathering.ts, shared with 3D) ----
  // Designated nodes only: digging can never break the map, roads or
  // settlements, and holes refill themselves. Tools/seeds bought with
  // Shards; materials craft into leather/cloth, tools, and armour/weapon
  // upgrades; garden food feeds the hunger meter.
  public gatheringAction(
    action: 'buy-tool' | 'buy-seed' | 'craft' | 'eat' | 'sell', id: string,
  ): boolean {
    const state = this.stats.gathering;
    if (action === 'buy-tool') {
      // Repair of an owned tool is essential maintenance and always
      // trades; only first acquiring a rare+ tool waits on consent.
      if (state.tools[id] === undefined
        && this.premiumSubShopRefusal(gatherToolById(id))) return false;
      const result = purchaseGatherTool(state, id, {
        currency: 'shards', balance: this.stats.coins,
        priceMultiplier: this.shopTill(100, 'buy').multiplier,
      });
      if (!result.ok || !result.tool) {
        this.callbacks.onCipherComms('REBIND', result.reason === 'already-owned'
          ? `${result.tool?.name} is already in your kit at full durability.`
          : `Not enough Shards for ${result.tool?.name ?? 'that tool'} (need ${result.cost}).`);
        return false;
      }
      this.stats.coins -= result.cost;
      soundFX.playCoin();
      this.callbacks.onCipherComms('REBIND',
        `${result.tool.name} ${result.reason === 'repaired' ? 'repaired' : 'acquired'} for ${result.cost} Shards.`);
    } else if (action === 'buy-seed') {
      const result = purchaseSeed(state, id, {
        currency: 'shards', balance: this.stats.coins,
        priceMultiplier: this.shopTill(100, 'buy').multiplier,
      });
      if (!result.ok || !result.crop) {
        this.callbacks.onCipherComms('REBIND',
          `Not enough Shards for ${result.crop?.name ?? 'that'} seed (need ${result.cost}).`);
        return false;
      }
      this.stats.coins -= result.cost;
      soundFX.playCoin();
      this.callbacks.onCipherComms('REBIND',
        `Acquired ${result.crop.name} seed x${result.added} for ${result.cost} Shards.`);
    } else if (action === 'craft') {
      const result = craftGathering(state, id, {
        ownedGear: this.stats.ownedUpgrades,
      });
      this.callbacks.onCipherComms('REBIND', result.message);
      if (!result.ok || !result.output) return false;
      if (result.output.kind === 'armour' || result.output.kind === 'weapon') {
        this.stats.ownedUpgrades.push(result.output.id);
        if (result.output.attack) this.stats.attack += result.output.attack;
        if (result.output.defense) this.stats.defense += result.output.defense;
      }
      soundFX.playCoin();
    } else if (action === 'eat') {
      const result = eatGatheredFood(state, id, this.survival.hunger);
      this.callbacks.onCipherComms('REBIND', result.message);
      if (!result.ok) return false;
      this.survival.hunger = Math.min(100, this.survival.hunger + result.hungerGain);
      this.survival.thirst = Math.min(100, this.survival.thirst + result.thirstGain);
      this.syncSurvivalStats();
      this.syncControllerSpeed();
      soundFX.playHeal();
    } else {
      const result = sellGatheringItem(state, id);
      if (!result.ok) {
        this.callbacks.onCipherComms('REBIND',
          result.item ? `No ${result.item.name} carried to sell.` : 'Nothing to sell.');
        return false;
      }
      const value = this.npcSellPrice(result.sellShards);
      this.stats.coins += value;
      soundFX.playCoin();
      this.callbacks.onCipherComms('REBIND',
        `${result.message} +${value} Shards.`);
    }
    this.stats.gathering = { ...state };
    this.callbacks.onStatsChange({ ...this.stats });
    return true;
  }

  /** Markers for designated dig/garden/gather nodes; dim while a hole
   *  refills or a node regrows. Created lazily with the story world. */
  private syncGatheringMarkers(): void {
    if (!this.world) return;
    if (this.gatheringMarkers.size === 0) {
      const colors: Record<string, number> = {
        'dig-spot': 0xc4a66d, 'garden-plot': 0x79c986,
        'deadfall-timber': 0x8a6a3b, 'stone-outcrop': 0xaab3ae,
        'ore-vein': 0xe8b75f, 'cotton-patch': 0xf5ecd8, 'shed-hide': 0xb08968,
      };
      for (const node of GATHER_NODES) {
        const mapped = mapGatherNode(node, SURVIVAL_BOUNDS);
        const group = new THREE.Group();
        const color = colors[node.kind] ?? 0x79c986;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.9, 1.15, 24),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.06;
        const post = new THREE.Mesh(
          new THREE.ConeGeometry(0.32, 1.1, 6),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }),
        );
        post.position.y = 0.55;
        group.add(ring, post);
        group.position.set(mapped.x, groundHeightAt(mapped.x, mapped.z), mapped.z);
        this.world.storyGroup.add(group);
        this.gatheringMarkers.set(node.id, group);
      }
    }
    for (const [id, marker] of this.gatheringMarkers) {
      marker.visible = !((this.stats.gathering.cooldowns[id] || 0) > 0);
    }
  }

  /** Cast at the nearest pond/spring survival source [0]. */
  public castFishingHere(): boolean {
    const source = nearestSurvivalSource(
      this.survival, this.controller.position, SURVIVAL_BOUNDS);
    if (!source) {
      this.callbacks.onCipherComms('REBIND',
        'No fishing here — stand at a pond or spring and press [0].');
      return false;
    }
    const result = castFishing(this.stats.fieldTools, {
      sourceKind: source.kind, sourceId: source.id, rng: this.lootRng,
    });
    this.callbacks.onCipherComms('REBIND', result.message);
    if (result.caught && result.fish) {
      soundFX.playLevelUp();
      this.emitDamageNumber(
        this.controller.position.clone().setY(this.controller.position.y + 1.8),
        result.fish.name.toUpperCase(), rarityOf(result.fish).color);
    }
    this.stats.fieldTools = { ...this.stats.fieldTools };
    this.callbacks.onStatsChange({ ...this.stats });
    return result.ok;
  }

  public useConsumable(
    kind: 'med' | 'cell' | 'antidote' | 'trauma' | 'stamina' | 'battery' | 'food' | 'drink' | 'mask',
  ): void {
    if (kind === 'food' || kind === 'drink' || kind === 'mask') {
      // Best carried item of the kind first (largest restore).
      const candidates = SURVIVAL_ITEMS
        .filter((item) => item.kind === (kind === 'mask' ? 'utility' : kind)
          && (this.survival.items[item.id] || 0) > 0)
        .sort((a, b) => (b.hunger + b.thirst) - (a.hunger + a.thirst));
      if (!candidates.length) {
        this.callbacks.onCipherComms('REBIND', kind === 'food'
          ? 'No food carried — forage, or stock up in the Supply Shop [B].'
          : kind === 'drink'
            ? 'No water carried — drink at a well, pond or spring, or buy a flask [B].'
            : 'No herb scent mask carried — forage herbs or buy one [B].');
        return;
      }
      this.useSurvivalItem(candidates[0].id);
      return;
    }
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
      this.callbacks.onCipherComms('REBIND', `Module unlocked: ${lootName(mod)} (${mod.statLabel}).`);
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
    if (moduleId === 'warden-toolkit') {
      this.stats.attack += 8 * sign;
      this.stats.defense += 8 * sign;
    }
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
    // Spirit consent gates NEW advanced unlocks only (nodes with a
    // prerequisite, 3D skills.js parity); root skills and already-
    // unlocked forms stay open, so a light deed is always reachable.
    const consentGate = this.spiritConsentGate(consentSurfaceForSkill(node));
    if (!consentGate.allowed) {
      this.callbacks.onCipherComms('REBIND',
        `${node.name} waits — ${consentGate.reason}`);
      return false;
    }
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
    this.callbacks.onCipherComms('REBIND', `Skill unlocked: ${node.name}.`);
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

  public selectPrevWeapon(): void {
    const list = this.stats.unlockedWeapons;
    if (!list.length) return;
    const idx = list.indexOf(this.stats.activeWeapon);
    this.selectWeapon(list[(idx - 1 + list.length) % list.length]);
  }

  /** Dev-code effect routing (devcodes.ts): XP through the real level
   * curve, cash as in-game scrap credits only (never a paid balance),
   * items/permission recorded on the checkpoint stats. Caller latches
   * cheat-assisted; this grants nothing canon. */
  public applyDevCodeEffect(effect: DevCodeEffect): string {
    const parts: string[] = [];
    if (effect.xp > 0) { this.awardXp(effect.xp); parts.push(`+${effect.xp} XP`); }
    if (effect.cash > 0) {
      this.stats.coins += effect.cash;
      parts.push(`+${effect.cash} scrap credits (in-game only)`);
    }
    for (const item of effect.items) {
      if (!this.stats.devGrantedItems.includes(item)) this.stats.devGrantedItems.push(item);
      parts.push(item);
    }
    if (effect.permission && !this.stats.devPermissions.includes(effect.permission)) {
      this.stats.devPermissions.push(effect.permission);
      parts.push(`${effect.permission} permission (dev test asset, not story Sleeve acquisition)`);
    }
    this.callbacks.onStatsChange({ ...this.stats });
    return parts.join(' · ') || 'Nothing granted.';
  }

  // --- Morality (morality.ts; identical contract in 3D) -------------------
  public moralityState(): MoralityState { return this.morality; }

  // Spirit-consent reader for optional surfaces (3D game.js parity).
  // Refreshes from storage first so pause-panel deeds count, and asks
  // as the active domain: Cipher resolves to no operative element
  // inside the gate (Ajaye-only; Dark Kael-only, never an element).
  // Essentials always stay open — no soft-lock, willTrade always.
  // Live callers: unlockSkill (ability-advanced), the settlement
  // till and the Armoury shop stock (shop-premium, via App), and the
  // Next Era campaign core reward claim (quest-bonus, via
  // portedWiring.advanceCampaign — the sector quest chain itself is
  // derived completion with no payout, so the bonus rides the real
  // campaign claim instead of an invented one).
  public spiritConsentGate(surface = 'ability-advanced') {
    this.morality = loadMoralityState(
      typeof localStorage !== 'undefined' ? localStorage : null);
    return spiritConsentGate(this.morality, surface, {
      element: this.stats.activeDomain,
    });
  }
  public moralityView() {
    const till = this.shopTill(100, 'buy');
    return moralityUiView(this.morality, {
      region: till.region,
      claim: { element: this.stats.activeDomain,
        holderId: this.stats.activeDomain === 'cipher' ? 'ajaye' : 'operative' },
    });
  }

  private persistMorality(): void {
    this.morality = saveMoralityState(
      typeof localStorage !== 'undefined' ? localStorage : null, this.morality);
  }

  // Instant quest-bonus restore: after a deed is persisted, a light deed
  // that restored spirit consent pays waiting spirit-bonus receipts in
  // the same moment (exactly once via the receipt move; dark deeds pay
  // nothing). Panel-open / next-advance claims stay as backstops.
  private restoreQuestBonusesAfterDeed(): void {
    const restored = restoreWaitingQuestBonusesAfterDeed(browserStorage());
    if (restored.notice) this.callbacks.onCipherComms('REBIND', restored.notice);
  }

  public recordMoralityAction(actionId: string, instanceId: string) {
    const result = applyMoralityAction(this.morality, actionId, { instanceId, at: Date.now() });
    if (result.ok) {
      this.morality = result.state; this.persistMorality();
      this.restoreQuestBonusesAfterDeed();
    }
    return result;
  }

  public recordMoralityChoice(choiceId: string, optionId: string, instanceId: string) {
    const result = applyMoralityChoice(this.morality, choiceId, optionId, { instanceId, at: Date.now() });
    if (result.ok) {
      this.morality = result.state; this.persistMorality();
      this.restoreQuestBonusesAfterDeed();
    }
    return result;
  }

  public requestSpiritConsent(spiritId: string, holderId = 'ajaye', purpose = 'sleeve-use') {
    const result = requestSpiritConsent(this.morality, {
      spiritId, holderId, purpose, at: Date.now(),
    });
    this.morality = result.state;
    this.persistMorality();
    return result;
  }

  public kaelTemptation(beatId: string) {
    return kaelTemptationOffer(this.morality, beatId);
  }

  public resolveKaelTemptation(beatId: string, accept: boolean) {
    const result = resolveKaelTemptation(this.morality, beatId, accept === true, { at: Date.now() });
    if (result.ok) {
      this.morality = result.state; this.persistMorality();
      this.restoreQuestBonusesAfterDeed();
    }
    return result;
  }

  /**
   * Auto-record a deed from a real world occurrence
   * (moralityWorldEvents.ts catalogue; idempotent instance ids, so
   * replays/reloads never double-count). Refreshes from storage first
   * so pause-panel deeds are never clobbered, persists merged, and
   * surfaces a REBIND notice only when a deed is newly recorded.
   */
  private autoRecordDeed(eventId: string, scope: string): void {
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    this.morality = loadMoralityState(storage);
    const result = recordWorldDeed(this.morality, eventId, scope, { at: Date.now() });
    this.morality = result.state;
    if (result.ok) {
      this.persistMorality();
      if (result.notice) this.callbacks.onCipherComms('REBIND', result.notice);
      this.restoreQuestBonusesAfterDeed();
    }
  }

  /**
   * Finale resolver (endingScenes.ts): gated on Tower 01 stabilised,
   * applies Kael's final-offer deed once, records the ending (first
   * recorded ending wins) and returns the final scene to play.
   */
  public moralityEnding(finalChoice: FinalChoice | null = null) {
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    this.morality = loadMoralityState(storage);
    const result = resolveFinalEnding(this.morality, {
      finalChoice,
      towerStabilized: this.stats.towerStabilized,
      at: Date.now(),
    });
    if (result.ok) {
      this.morality = result.state;
      this.persistMorality();
      this.restoreQuestBonusesAfterDeed();
    }
    return result;
  }

  /** Cipher scan of the nearest live enemy (scanReadout.ts): Ajaye-granted
   * only — Ajaye (the player in story) grants use once the first tower is
   * stabilised; no player Cipher bond exists. Range/cooldown judged in
   * scanReadout; state persists so CACHED confidence stays honest. */
  public scanNearestEnemy(): ScanResult {
    const key = 'sleeves-threejs.scan.v1';
    let prior: unknown = null;
    try { prior = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { prior = null; }
    const enemy = this.nearestAliveEnemy(200);
    const result = evaluateScan(enemy ? {
      id: enemy.id, name: enemy.name,
      // No per-enemy level in this engine; threat tier from XP reward.
      level: Math.max(1, Math.round(enemy.xpReward / 20)),
      weapon: enemy.isBoss ? 'katana' : 'staff',
      state: { hp: enemy.hp, maxHp: enemy.maxHp, isDown: !enemy.alive },
      ai: { alert: enemy.attackCooldown > 0 ? 'spotted' : 'suspicious' },
      position: { x: enemy.position.x, z: enemy.position.z },
    } : null, {
      scannerGrant: this.stats.towerStabilized
        ? createAjayeScannerGrant({ grantedToId: 'ajaye', storyBeat: 'first-tower' })
        : null,
      holderId: 'ajaye',
      playerPosition: { x: this.controller.position.x, z: this.controller.position.z },
      scanState: sanitizeScanState(prior),
    });
    if (result.ok) {
      try { localStorage.setItem(key, JSON.stringify(result.state)); } catch { /* cooldown just won't persist */ }
      const r = result.readout;
      // REBIND system line, not a CIPHER voice: Cipher speaks only in
      // the post-tower story scene (canon check).
      this.callbacks.onCipherComms('REBIND',
        `Cipher scan: ${r.name} Lv${r.level} · ${r.hp}/${r.maxHp} HP (${r.healthBand}) · ${r.state}`
        + ` · ${r.distanceMetres ?? '?'}m · ${r.confidence}. ${r.weaknesses[0] ?? ''} ${r.note}`);
    }
    return result;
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
    const travel = travelConditionsAt(
      { x: this.controller.position.x, z: this.controller.position.z },
      this.weather === 'rain' ? { weather: 'rain', rain: 0.72, wind: 0.48 }
        : this.weather === 'snow' ? { weather: 'snow', snow: 0.85, wind: 0.34 }
          : this.weather === 'ash-storm' ? { weather: 'ashfall', ash: 0.85, wind: 0.42 }
            : { weather: 'clear', wind: 0.12 });
    const diseaseMult = (this.stats.disease === 'chill-fever' ? 0.78 : 1)
      * this.getDisaster().moveMultiplier
      * travel.travelSpeedMultiplier
      * survivalDebuffs(this.survival).speedMultiplier
      * this.terrainSpeedFactor;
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
    // CHEAT super-speed (free-roam, cheat-assisted session).
    const cheatSpeed = this.cheatFx.moveSpeedScale;
    const armourBurst = this.armourSpeedBurstUntilMs > Date.now()
      ? 1 + this.armourSpeedBurst : 1;
    this.controller.movementSpeed = (5.5 + this.stats.speedBonus) * diseaseMult * surgeMult * cheatSpeed * armourBurst;
    this.controller.sprintSpeed = (8.8 + this.stats.speedBonus * 1.25) * diseaseMult * surgeMult * cheatSpeed;
    this.controller.turnSmoothing = 0.1;
    this.controller.accelDamp = 0;
  }

  public saveStoryProgress(options: { announce?: boolean } = {}): boolean {
    try {
      const save: StorySaveData = {
        version: MAX_READABLE_STORY_SAVE_VERSION,
        savedAt: Date.now(),
        level: this.stats.level,
        xp: this.stats.xp,
        nextLevelXp: this.stats.nextLevelXp,
        hp: Math.min(this.stats.hp, Math.max(1, this.stats.maxHp - this.armourApplied.maxHp)),
        // Armour bonuses are re-derived from the armoury slot on load;
        // the checkpoint stores base stats only (no double-count).
        maxHp: Math.max(1, this.stats.maxHp - this.armourApplied.maxHp),
        energy: Math.min(this.stats.energy, Math.max(1, this.stats.maxEnergy - this.armourApplied.maxEnergy)),
        maxEnergy: Math.max(1, this.stats.maxEnergy - this.armourApplied.maxEnergy),
        stamina: Math.min(this.stats.stamina, Math.max(1, this.stats.maxStamina - this.armourApplied.maxStamina)),
        maxStamina: Math.max(1, this.stats.maxStamina - this.armourApplied.maxStamina),
        batteryCharge: this.stats.batteryCharge,
        coins: this.stats.coins,
        attack: Math.max(0, this.stats.attack - this.armourApplied.attack - (this.armourTempAttackUntilMs > Date.now() ? this.armourTempAttack : 0)),
        defense: Math.max(0, this.stats.defense - this.armourApplied.defense),
        speedBonus: Math.max(0, this.stats.speedBonus - this.armourApplied.speedBonus),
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
        devGrantedItems: [...this.stats.devGrantedItems],
        devPermissions: [...this.stats.devPermissions],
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
        survival: survivalSnapshot(this.survival),
        fieldTools: fieldToolsSnapshot(this.stats.fieldTools),
        gathering: gatheringSnapshot(this.stats.gathering),
      };
      // Unified store save section: older checkpoints never overwrite
      // newer ones, and a newer-schema save is fail-closed.
      const written = writeStorySave(
        typeof localStorage !== 'undefined' ? localStorage : null,
        save as unknown as Record<string, unknown>);
      if (!written.ok) {
        this.callbacks.onCipherComms('REBIND', written.futureSave
          ? 'Checkpoint not saved — the stored save is from a newer version and was kept untouched.'
          : 'Checkpoint not saved — a newer checkpoint is already stored and was kept.');
        return false;
      }
      if (options.announce !== false) {
        soundFX.playCoin();
        this.callbacks.onCipherComms('REBIND', 'Story checkpoint saved to local storage.');
      }
      return true;
    } catch {
      return false;
    }
  }

  public loadStoryProgress(silent = false): boolean {
    try {
      // Unified store save section (legacy key migrates on read).
      const stored = loadStorySave(
        typeof localStorage !== 'undefined' ? localStorage : null);
      if (!stored) return false;
      if (storySaveVersion(stored) > MAX_READABLE_STORY_SAVE_VERSION) {
        // Fail-closed: a newer-schema save is neither loaded nor touched.
        if (!silent) {
          this.callbacks.onCipherComms('REBIND',
            'Stored checkpoint is from a newer version — kept untouched, not loaded.');
        }
        return false;
      }
      const save = stored as Partial<StorySaveData>;
      if (typeof save.level !== 'number' || !Number.isFinite(save.level)) return false;
      // Corrupt-safe field guards: unknown ids / non-finite numbers in a
      // hand-edited or truncated save are dropped, never trusted.
      const finiteOr = (v: unknown, fallback: number) =>
        (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
      const knownIds = <T extends string>(v: unknown, known: readonly T[]): T[] =>
        (Array.isArray(v) ? v.filter((id): id is T => known.includes(id as T)) : []);

      this.stats.level = Math.min(ECONOMY.maxLevel, Math.max(1, Math.floor(save.level)));
      // Shared XP curve (game/economy.ts): recompute the threshold from
      // level so saves from the old 1.35x curve migrate without losing
      // progress; xp is clamped inside the current level.
      this.stats.nextLevelXp = xpForNextLevel(this.stats.level);
      this.stats.xp = this.stats.level >= ECONOMY.maxLevel ? 0
        : Math.min(Math.max(0, finiteOr(save.xp, 0)), this.stats.nextLevelXp - 1);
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
      this.survival = sanitizeSurvival(save.survival);
      this.stats.fieldTools = sanitizeFieldTools(save.fieldTools);
      this.stats.gathering = sanitizeGathering(save.gathering);
      this.syncSurvivalStats();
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
      this.stats.devGrantedItems = knownIds(save.devGrantedItems,
        ['reinforced-staff', 'scout-boots', 'filter-coat']);
      this.stats.devPermissions = knownIds(save.devPermissions, ['sleeve-prototype']);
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

      // Module canon on load: only Wind/Water/Earth/Fire restore. A forged
      // or legacy 'cipher'/'dark' activeDomain (DOMAINS carries Cipher's
      // identity record, so membership alone would restore her) is dropped
      // and the current module stands — progress is never reset.
      const restored = resolveElementModuleSwap(null, save.activeDomain);
      if (restored.ok && restored.element) {
        this.stats.activeDomain = restored.element;
        if (this.playerRig) setRigDomainColor(this.playerRig, restored.element);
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
      this.reapplyArmour(); // base stats exclude armour (see save)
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
    // Tombstone in the unified store: an older copy/import cannot
    // resurrect the reset checkpoint. Morality/settings sections are
    // untouched — deeds and settings survive a story reset.
    clearStorySave(typeof localStorage !== 'undefined' ? localStorage : null);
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
      hunger: 85,
      thirst: 85,
      survivalItems: { 'trail-rations': 2, 'water-flask': 2 },
      fieldTools: emptyFieldTools(),
      gathering: emptyGathering(),
      scentLabel: 'Scent faint',
      survivalDebuff: '',
      batteryCharge: 100,
      xp: 0,
      level: 1,
      nextLevelXp: xpForNextLevel(1),
      skillPoints: ECONOMY.startingSkillPoints,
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
      signatureCooldown: 0,
      kickCooldown: 0,
      slamCooldown: 0,
      overdriveCooldown: 0,
      coverCooldown: 0,
      ownedUpgrades: [],
      devGrantedItems: [],
      devPermissions: [],
      pylonsActivated: [],
      defeatedCount: 0,
      bossDefeated: false,
      wallRunDistance: 0,
      towerStabilized: false,
      activeDomain: 'wind',
      unlockedDomains: ['wind', 'water', 'earth', 'fire'], // Cipher/Dark are not domains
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
    this.survival = emptySurvival();
    this.survivalDebuffLabel = '';
    this.syncSurvivalStats();
    // Armoury slot is not cleared by a story reset (like wardrobe);
    // worn bonuses re-apply onto the fresh base stats exactly once.
    this.reapplyArmour();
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
    this.party = createParty(this.buildDefaultPartyRoster());
    try { localStorage.removeItem('five-sleeves.party.v1'); } catch { /* private mode */ }
    this.callbacks.onPartyChange?.(this.party);
    this.emitMissions();
    this.callbacks.onStatsChange({ ...this.stats });
    this.callbacks.onCipherComms('REBIND', 'Story state reset to Book One entry.');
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
      enemy.combat = createEnemyCombat(enemy.isBoss);
      enemy.telegraphRing.visible = false;
      enemy.mesh.rotation.z = 0;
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
    this.stats.signatureCooldown = 0;
    this.castCooldown = 0;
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
      // Canon guard: a legacy/forged 'cipher'/'dark' sleeve deploys
      // attuned to Wind; neither reserved spirit-AI is selectable.
      const domain: ElementDomain =
        resolveElementModuleSwap(null, config.sleeveDomain).element ?? 'wind';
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
    if (!shot && Math.abs(this.camera.fov - this.baseCameraFov) > 0.01) {
      this.camera.fov = this.baseCameraFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public setMode(nextMode: GameMode): void {
    if (nextMode !== 'story') this.setStorySceneCamera(null);
    // Mounts are story traversal only: arena/fighting/boss-rush/raid,
    // menu and customizer all auto-dismount.
    if (nextMode !== 'story') {
      this.dismountMount('mode change', false);
      this.terrainSpeedFactor = 1;
      this.terrainHazardCarry = 0;
      this.lastTerrainBodyId = null;
      this.stats.terrainSurfaceLabel = null;
      this.syncControllerSpeed();
    }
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
    for (const slot of this.slotsState.slots.slice(1)) {
      const guest = this.guests.get(slot.slot);
      const present = slot.connected || slot.awaitingRejoin;
      if (guest?.rig) guest.rig.root.visible = nextMode === 'story' && present;
      if (guest?.shadow) guest.shadow.visible = nextMode === 'story' && present;
    }
    if (nextMode !== 'story') {
      for (const guest of this.guests.values()) guest.input = neutralPadInput();
      this.p1Smoother.reset();
    }
    this.emitLocalCoop();
    this.cipherCompanionOrb.visible = nextMode === 'story' && this.stats.towerStabilized; // Cipher appears only after the first tower
    this.customPreviewGroup.visible = nextMode === 'customizer';

    if (this.fighter1Rig) this.fighter1Rig.root.visible = nextMode === 'fighting' || nextMode === 'arena' || nextMode === 'boss-rush' || nextMode === 'raid';
    if (this.fighter2Rig) this.fighter2Rig.root.visible = nextMode === 'fighting' || nextMode === 'arena' || nextMode === 'boss-rush' || nextMode === 'raid';

    if (nextMode === 'story') {
      this.clearRaidParty();
      if (this.controller.position.length() < 0.1) {
        this.controller.reset(0, 0, 16, Math.PI);
      }
    } else if (nextMode === 'raid') {
      this.prepareRaidParty();
    } else {
      if (nextMode === 'menu' || nextMode === 'customizer' || nextMode === 'arena' || nextMode === 'boss-rush') {
        this.clearRaidParty();
      }
      if (nextMode === 'fighting' || nextMode === 'arena') {
        this.fightState.phase = 'select';
        this.callbacks.onFightingChange({ ...this.fightState });
      }
    }
  }

  public setPaused(next: boolean): void {
    if (this.paused === next) return;
    this.paused = next;
    if (next) {
      this.pauseStartedMs = performance.now();
      this.keys = {};
      this.clearTouchInput();
      for (const guest of this.guests.values()) guest.input = neutralPadInput();
      this.p1Smoother.reset();
      this.isDraggingCamera = false;
    } else {
      this.elapsedOffsetSec += (performance.now() - this.pauseStartedMs) / 1000;
      this.clock.getDelta(); // swallow the paused span
    }
  }

  public isPaused(): boolean { return this.paused; }

  /**
   * Invited peer-party presence for remote-operative markers. App
   * forwards every party-view/safety change here; the tracker refuses
   * blocked players, non-selectable elements (Dark/Cipher/Spirit) and
   * anything that is not an invited party. Rendering samples the
   * interpolator per frame in story mode only.
   */
  public setRemoteParty(update: RemotePartyUpdate): void {
    this.remotePartyActive = Boolean(update.view && update.invitedParty);
    this.remoteTracker.ingest(update.view, {
      selfId: update.selfId, safety: update.safety,
      invitedParty: update.invitedParty, nowMs: Date.now(),
    });
    this.updateRemoteOperatives();
  }

  public clearRemoteParty(): void {
    this.remotePartyActive = false;
    this.remoteTracker.clear();
    this.remoteRenderer?.clear();
  }

  /**
   * Local presence to send to the invited party (5/s pump in
   * GuildSocial, under the host's 10/s cap). Story mode only, so menu
   * idling never broadcasts a spawn-point ghost. Element is the four
   * selectable domains only — Cipher/Dark/Spirit send as null.
   */
  public getLocalPresence(element: string | null): {
    x: number; y: number; z: number; heading: number;
    element: PeerElement | null;
  } | null {
    if (this.mode !== 'story' || this.disposed) return null;
    const clean = sanitizeRemoteElement(element);
    return {
      x: this.controller.position.x,
      y: this.controller.position.y,
      z: this.controller.position.z,
      heading: this.controller.yaw,
      element: clean === 'refused' ? null : clean,
    };
  }

  private updateRemoteOperatives(): void {
    if (!this.remoteRenderer) return;
    if (!this.remotePartyActive || this.mode !== 'story') {
      this.remoteRenderer.update([]);
      return;
    }
    this.remoteRenderer.update(this.remoteTracker.frame(Date.now(), {
      x: this.controller.position.x, z: this.controller.position.z,
    }));
  }

  /** Analogue touch joystick; (0,0) on release. */
  public setTouchMove(x: number, z: number): void {
    const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0);
    this.touchMove = { x: clamp(x), z: clamp(z) };
  }

  public setTouchHeld(held: 'sprint' | 'block', down: boolean): void {
    if (held === 'sprint') this.touchSprint = down;
    else { this.touchBlock = down; this.noteGuardInput(); }
  }

  public clearTouchInput(): void {
    this.touchMove = { x: 0, z: 0 };
    this.touchSprint = false;
    this.touchBlock = false;
    this.noteGuardInput();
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

  /**
   * Swap the seated element module (HUD buttons + keys 1-4; 2D/Playfield
   * parity). Elements live in swappable modules and each selected Sleeve
   * carries a piece of Cipher's spirit. Fail-closed via
   * resolveElementModuleSwap: Dark (Kael-only), Cipher (Ajaye-only) and
   * forged ids change nothing; re-selecting the held module is an
   * idempotent no-op (no re-save, no re-announce). A real swap persists
   * immediately through the quiet checkpoint write, moves no credits
   * (never a paid balance) and never closes trade.
   */
  public setDomain(domain: ElementDomain) {
    const swap = resolveElementModuleSwap(this.stats.activeDomain, domain);
    if (!swap.ok || !swap.changed || !swap.element) return swap;
    this.stats.activeDomain = swap.element;
    if (this.playerRig) {
      setRigDomainColor(this.playerRig, swap.element);
    }
    soundFX.playCipherBlip();
    const persisted = this.saveStoryProgress({ announce: false });
    this.callbacks.onStatsChange({ ...this.stats });
    this.callbacks.onCipherComms('REBIND', persisted
      ? swap.notice!
      : `${swap.notice} (Checkpoint save failed — the swap holds this session.)`);
    return swap;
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

  /** Cached tower-local colliders for shaft camera (perf bound). */
  private shaftCollidersFor(
    tower: { atlasId: string; centre: { x: number; y: number; z: number } },
  ): ReturnType<typeof shaftColliders> {
    let local = this.shaftColliderCache.get(tower.atlasId);
    if (!local) {
      local = shaftColliders(this.world?.colliders ?? [], tower);
      this.shaftColliderCache.set(tower.atlasId, local);
    }
    return local;
  }

  private buildDefaultPartyRoster(): { id: string; name: string; role: string }[] {
    return this.world ? this.world.npcs.map((n) => ({ id: n.id, name: n.name, role: n.role })) : [];
  }

  private isRaidContext(): boolean {
    return this.raidLobbyActive || this.mode === 'raid' || (this.mode === 'fighting' && this.fightState.vsMode === 'raid');
  }

  private ensureParty(): void {
    if (this.party.members.length || !this.world) return;
    const roster = this.buildDefaultPartyRoster();
    try { this.party = deserializeParty(localStorage.getItem('five-sleeves.party.v1'), roster); }
    catch { this.party = createParty(roster); }
    this.callbacks.onPartyChange?.(this.party);
  }

  public prepareRaidParty(): PartyState {
    this.raidLobbyActive = true;
    const roster = this.buildDefaultPartyRoster();
    this.raidParty = createParty(roster);
    this.callbacks.onRaidPartyChange?.(this.raidParty);
    return this.raidParty;
  }

  public clearRaidParty(): void {
    this.raidLobbyActive = false;
    this.raidParty = createParty([]);
    this.callbacks.onRaidPartyChange?.(this.raidParty);
    if (this.world) {
      this.ensureParty();
      this.callbacks.onPartyChange?.(this.party);
    }
  }

  public issueRaidPartyCommand(command: PartyCommand, scope: 'selected' | 'all' = 'all'): void {
    if (!this.raidParty.members.length) {
      this.raidParty = createParty(this.buildDefaultPartyRoster());
    }
    const { state, ack } = issueCommand(this.raidParty, command, scope);
    this.raidParty = state;
    this.callbacks.onRaidPartyChange?.(state);
    const tactic = this.applyRaidPartyTactic(command);
    this.callbacks.onCipherComms(
      'CIPHER',
      `Raid squad order — ${ack} (${partyCommandLabel(command)})${tactic ? ` ${tactic}` : ''}`,
    );
  }

  public cycleRaidPartySelection(): void {
    if (!this.raidParty.members.length) {
      this.raidParty = createParty(this.buildDefaultPartyRoster());
    }
    this.raidParty = cycleSelection(this.raidParty);
    this.callbacks.onRaidPartyChange?.(this.raidParty);
  }

  public selectRaidPartyMember(id: string): void {
    if (!this.raidParty.members.length) {
      this.raidParty = createParty(this.buildDefaultPartyRoster());
    }
    this.raidParty = selectMember(this.raidParty, id);
    this.callbacks.onRaidPartyChange?.(this.raidParty);
  }

  public issuePartyCommand(command: PartyCommand, scope: 'selected' | 'all' = 'all'): void {
    if (this.isRaidContext()) {
      this.issueRaidPartyCommand(command, scope);
      return;
    }
    this.ensureParty();
    const { state, ack } = issueCommand(this.party, command, scope);
    this.party = state;
    this.persistParty();
    this.callbacks.onPartyChange?.(state);
    this.callbacks.onCipherComms(
      'CIPHER',
      `Party order acknowledged — ${ack} (${partyCommandLabel(command)})`,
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
      this.raidParty.members.map((m) => m.role),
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
        this.fightState.p1Hp = Math.min(this.fightState.p1MaxHp, this.fightState.p1Hp + effect.amount);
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
    if (this.isRaidContext()) {
      this.cycleRaidPartySelection();
      return;
    }
    this.ensureParty();
    this.party = cycleSelection(this.party);
    this.persistParty();
    this.callbacks.onPartyChange?.(this.party);
  }
  public selectPartyMember(id: string): void {
    if (this.isRaidContext()) {
      this.selectRaidPartyMember(id);
      return;
    }
    this.ensureParty();
    this.party = selectMember(this.party, id);
    this.persistParty();
    this.callbacks.onPartyChange?.(this.party);
  }
  private persistParty(): void {
    try { localStorage.setItem('five-sleeves.party.v1', serializeParty(this.party)); } catch { /* private mode */ }
  }
  public getParty(): PartyState {
    if (this.isRaidContext()) {
      if (!this.raidParty.members.length) this.prepareRaidParty();
      return this.raidParty;
    }
    this.ensureParty();
    return this.party;
  }

  public triggerAction(
    action:
      | 'melee'
      | 'cast'
      | 'blaster'
      | 'throw'
      | 'special'
      | 'super'
      | 'launcher'
      | 'lp'
      | 'mp'
      | 'hp'
      | 'lk'
      | 'mk'
      | 'hk'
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
      if (action === 'melee') this.performFightAttack('p1', 'lp');
      if (action === 'cast') this.performFightAttack('p1', 'hp');
      if (action === 'blaster' || action === 'special') this.performFightAttack('p1', 'special');
      if (action === 'lp' || action === 'mp' || action === 'hp' || action === 'lk' || action === 'mk' || action === 'hk') {
        this.performFightAttack('p1', action);
      }
      if (action === 'throw') this.performFightAttack('p1', 'throw');
      if (action === 'super') this.performFightAttack('p1', 'super');
      if (action === 'launcher') this.performFightAttack('p1', 'launcher');
      if (action === 'dash' && this.f1DashTimer <= 0) {
        const dashDir = Math.abs(this.touchMove.x) > 0.35 ? Math.sign(this.touchMove.x) : this.f1Facing;
        this.f1DashTimer = 0.2;
        this.fighter1Vel.x = dashDir * 13.5;
        this.recorder?.noteAction(INPUT_BITS.sprint);
        soundFX.playJump();
      }
      if (action === 'jump' && this.fighter1Pos.y <= 0.02) {
        this.fighter1Vel.y = 10.5;
        this.recorder?.noteAction(INPUT_BITS.jump);
        soundFX.playJump();
      }
    }
  }

  /**
   * Fight phase transitions (intro -> fight, round-over -> next round)
   * must not advance behind a pause / moves-modal: defer while paused
   * and re-check, so closing the modal resumes the exact pending step.
   */
  private scheduleFightStep(step: () => void, delayMs: number, token: number): void {
    setTimeout(() => {
      if (this.disposed || this.matchToken !== token) return;
      if (this.paused) {
        this.scheduleFightStep(step, 120, token);
        return;
      }
      step();
    }, delayMs);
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
    // Shared fighter rules (fighterMode.ts): Dark is Kael-only and Cipher
    // is Ajaye-only, so a Kael/Dark/Cipher player pick migrates to Ajaye
    // and a forged dark/cipher sleeve deploys attuned to Wind.
    const safeP1Config: CharacterConfig =
      resolvePlayerFighterId(p1Config.id) === 'ajaye'
        && (p1Config.id === 'kael' || p1Config.id === 'dark' || p1Config.id === 'cipher')
        ? AJAYE_CANON_CONFIG
        : { ...p1Config, sleeveDomain: sanitizePlayerSleeveDomain(p1Config.sleeveDomain) };
    this.arcadeP1Config = safeP1Config;
    const resolvedOpponentId =
      vsMode === 'arcade'
        ? ARCADE_LADDER_IDS[Math.min(arcadeStage - 1, ARCADE_LADDER_IDS.length - 1)]
        // Canon: Cipher is a distinct, non-playable ally. She may appear as
        // an AI sparring hologram, but never as the human Player 2 fighter.
        // Kael/Dark is likewise CPU-only (resolveDuelOpponentId).
        : vsMode === 'local-2p' && opponentId === 'cipher'
          ? 'sensei'
          : resolveDuelOpponentId(opponentId, vsMode);
    const opp = FIGHTER_ROSTER.find((f) => f.id === resolvedOpponentId) || FIGHTER_ROSTER[2];

    if (stageId) {
      this.setFightingStage(stageId);
    }

    if (this.fighter1Rig) this.scene.remove(this.fighter1Rig.root);
    if (this.fighter2Rig) this.scene.remove(this.fighter2Rig.root);

    this.fighter1Rig = await buildCharacterFromConfig(safeP1Config);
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
    const p1Id = p1FighterIdFor(safeP1Config.id);
    const p1Profile = fighterProfileFor(p1Id);
    const isSenseiBout = opp.id === 'sensei' || isSenseiAjayePair(p1Id, opp.id);
    const duelRules = duelRulesFor(opp.id, vsMode, p1Id);
    const readyBanner =
      options?.bannerLabel ??
      (isSenseiBout && !isTraining
        ? 'SENSEI — FIRST TO 3 CLEAN TOUCHES · NONLETHAL · STOP AT THE YIELD'
        : opp.id === 'kael' && !isTraining
          ? 'KAEL — DARK IS HIS ALONE · FIRST TO 2 · STOP AT THE YIELD'
          : vsMode === 'arcade'
            ? `STAGE ${arcadeStage}/${ARCADE_LADDER_IDS.length} — VS ${opp.name.toUpperCase()}`
            : isTraining
              ? 'TRAINING DOJO — FREE PRACTICE'
              : `ARENA DUEL — ${safeP1Config.name.toUpperCase()} VS ${opp.name.toUpperCase()} · FIRST TO ${duelRules.winsNeeded} · NONLETHAL`);

    this.fightState = {
      phase: 'intro',
      vsMode,
      stageId: stageId ?? this.fightState.stageId,
      arcadeStage,
      arcadeTotalStages: options?.totalStages ?? ARCADE_LADDER_IDS.length,
      round: 1,
      // Sensei: first to 3 clean touches (up to 5 rounds); every bout is
      // nonlethal and stops at the yield (fighterMode duelRulesFor).
      maxRounds: duelRules.maxRounds,
      timer: isTraining ? 99 : this.fightOptions.timerSeconds,
      bannerText: readyBanner,
      calloutText: '',
      p1Name: safeP1Config.name,
      p1Id,
      p1Hp: p1Profile.maxHp,
      p1MaxHp: p1Profile.maxHp,
      p1Energy: isTraining ? 100 : this.fightOptions.p1StartEnergy,
      p1Wins: 0,
      p1Combo: 0,
      p1Domain: safeP1Config.sleeveDomain,
      p2Id: opp.id,
      p2Name: opp.name,
      p2Hp: this.fightOptions.p2MaxHp,
      p2MaxHp: this.fightOptions.p2MaxHp,
      p2Energy: isTraining ? 100 : 40,
      p2Wins: 0,
      p2Combo: 0,
      p2Domain: opp.domain,
      winner: null,
      resultNote: '',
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
      }, safeP1Config)
      : null;
    void this.spawnGhostRacer(token);
    soundFX.playRoundChime();
    this.callbacks.onFightingChange({ ...this.fightState });

    this.scheduleFightStep(() => {
      if (this.mode === 'fighting' && this.fightState.phase === 'intro') {
        this.fightState.phase = 'fight';
        this.fightState.bannerText = isTraining ? '' : 'FIGHT!';
        this.callbacks.onFightingChange({ ...this.fightState });
        if (!isTraining) {
          this.scheduleFightStep(() => {
            if (this.fightState.phase === 'fight') {
              this.fightState.bannerText = '';
              this.callbacks.onFightingChange({ ...this.fightState });
            }
          }, 900, token);
        }
      }
    }, 1100, token);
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
    this.f1CastTimer = 0;
    this.f2CastTimer = 0;
    this.f1FightMove = null;
    this.f2FightMove = null;
    this.f1Blocking = false;
    this.f2Blocking = false;
    this.f1Crouching = false;
    this.f2Crouching = false;
    this.f1DashTimer = 0;
    this.f2DashTimer = 0;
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

  private sealRecorder(winner: 'p1' | 'p2' | 'draw'): void {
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
    // Player remaps: translate to the canonical code of the bound action
    // (bindings.ts). Local 2P keeps raw arrows/numpad for player 2.
    const local2p = this.mode === 'fighting' && this.fightState.vsMode === 'local-2p';
    const code = local2p ? e.code : translateKeyboardCode(this.bindings, e.code);
    if (code === null) return; // canonical key rebound away: really off
    this.keys[code] = true;
    if (code === 'Semicolon') this.noteGuardInput();
    // Keyboard guest owns IJKL/UO in story: P1 actions on those keys
    // are suppressed so one keyboard can drive two operatives.
    const keyboardGuest = this.mode === 'story' && this.slotsState.slots
      .some((slot) => slot.connected && slot.source === 'keyboard-p2');
    if (keyboardGuest
      && ['KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyO'].includes(code)) return;

    if (this.mode === 'story') {
      if (code === 'Space') this.jumpQueued = true;
      if (code === 'ControlLeft' || code === 'ControlRight') {
        this.slideQueued = true;
        this.dropQueued = true;
      }
      if (code === 'KeyP') this.glideQueued = true;
      if (code === 'KeyJ') this.performStoryMelee();
      if (code === 'KeyK') this.performStoryCast();
      if (code === 'KeyL' || code === 'KeyF') this.performStoryBlaster();
      // CHEAT gun (achievement-unlocked, free-roam): G fires it.
      if (code === 'KeyG' && this.cheatFx.gunMode) this.fireCheatGun();
      if (code === 'KeyR') this.performPhantomDash();
      if (code === 'KeyU') this.performHurricaneKick();
      if (code === 'KeyX') this.performSeismicSlam();
      if (code === 'KeyZ') this.performFiveSleevesOverdrive();
      if (code === 'KeyY') this.deployHardlightCover();
      if (code === 'Tab') {
        e.preventDefault();
        this.selectWeapon();
      }
      if (code === 'BracketLeft') this.selectPrevWeapon();
      if (code === 'BracketRight') this.selectWeapon();
      if (code === 'KeyE') this.performStoryInteract();
      if (code === 'KeyV') this.toggleCameraPerspective();
      if (code === 'KeyH') this.useConsumable('med');
      if (code === 'Digit6') this.useConsumable('trauma');
      if (code === 'KeyO') this.useConsumable('stamina');
      if (code === 'KeyI') this.useConsumable('battery');
      if (code === 'KeyG') this.useConsumable('cell');
      if (code === 'KeyN') this.useConsumable('antidote');
      if (code === 'Digit7') this.useConsumable('food');
      if (code === 'Digit8') this.useConsumable('drink');
      if (code === 'Digit9') this.useConsumable('mask');
      if (code === 'Digit0') this.castFishingHere();
      const partyCmd = commandForKey(e.code, e.altKey); // raw: party orders are not rebindable
      if (partyCmd) { e.preventDefault(); this.issuePartyCommand(partyCmd, e.shiftKey ? 'selected' : 'all'); }
      else if (e.altKey && e.code === 'Tab') { e.preventDefault(); this.cyclePartySelection(); }
      else if (code === 'Digit1') this.setDomain('wind');
      if (code === 'Digit2') this.setDomain('water');
      if (code === 'Digit3') this.setDomain('earth');
      if (code === 'Digit4') this.setDomain('fire');
      // No Digit5 domain: Cipher is not a domain and is not selectable.
    } else if (this.mode === 'fighting' && this.fightState.phase === 'fight') {
      // Raid party tactics: Alt+1..5/0 orders (Shift = selected companion),
      // Alt+Tab cycles selection — same keys as Story Mode.
      if (this.fightState.vsMode === 'raid') {
        const partyCmd = commandForKey(e.code, e.altKey); // raw: party orders are not rebindable
        if (partyCmd) { e.preventDefault(); this.issuePartyCommand(partyCmd, e.shiftKey ? 'selected' : 'all'); return; }
        if (e.altKey && e.code === 'Tab') { e.preventDefault(); this.cyclePartySelection(); return; }
      }
      if ((code === 'KeyW' || code === 'Space') && this.fighter1Pos.y <= 0.02) {
        this.fighter1Vel.y = 10.5;
        this.recorder?.noteAction(INPUT_BITS.jump);
        soundFX.playJump();
      }
      if (code === 'KeyJ') this.performFightAttack('p1', 'lp');
      if (code === 'KeyK') this.performFightAttack('p1', 'hp');
      if (code === 'KeyN') this.performFightAttack('p1', 'lk');
      if (code === 'KeyM') this.performFightAttack('p1', 'mk');
      if (code === 'Comma') this.performFightAttack('p1', 'hk');
      if (code === 'KeyU') this.performFightAttack('p1', 'throw');
      if (code === 'KeyX') this.performFightAttack('p1', 'launcher');
      if (code === 'KeyL') this.performFightAttack('p1', 'special');
      if (code === 'KeyH' || (this.fightState.vsMode !== 'local-2p' && code === 'KeyO')) {
        this.performFightAttack('p1', 'super');
      }
      if (this.fightState.vsMode !== 'local-2p' && code === 'KeyI') {
        this.performFightAttack('p1', 'mp');
      }
      if ((code === 'ShiftLeft' || code === 'ShiftRight') && this.f1DashTimer <= 0 && !this.playback) {
        const dashDir = this.keys['KeyA'] || this.keys['ArrowLeft'] ? -1 : this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : this.f1Facing;
        this.f1DashTimer = 0.2;
        this.fighter1Vel.x = dashDir * 13.5;
        this.recorder?.noteAction(INPUT_BITS.sprint);
        soundFX.playJump();
      }

      if (this.fightState.vsMode === 'local-2p') {
        if (code === 'ArrowUp' && this.fighter2Pos.y <= 0.02) {
          this.fighter2Vel.y = 10.5;
          soundFX.playJump();
        }
        if (code === 'KeyI' || code === 'Numpad1') this.performFightAttack('p2', 'lp');
        if (code === 'KeyO' || code === 'Numpad2') this.performFightAttack('p2', 'hp');
        if (code === 'BracketLeft' || code === 'Numpad4') this.performFightAttack('p2', 'throw');
        if (code === 'KeyP' || code === 'Numpad3') this.performFightAttack('p2', 'special');
        if (code === 'BracketRight' || code === 'Numpad0') this.performFightAttack('p2', 'super');
      } else if (code === 'ArrowUp' && this.fighter1Pos.y <= 0.02) {
        this.fighter1Vel.y = 10.5;
        this.recorder?.noteAction(INPUT_BITS.jump);
        soundFX.playJump();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const local2p = this.mode === 'fighting' && this.fightState.vsMode === 'local-2p';
    const code = local2p ? e.code : translateKeyboardCode(this.bindings, e.code);
    if (code === null) return;
    this.keys[code] = false;
    if (code === 'Semicolon') this.noteGuardInput();
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyPixelRatio(w, h);
    this.renderer.setSize(w, h);
    this.postPipeline?.setSize(w, h, this.renderer.getPixelRatio());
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
    this.storyComboStep = this.storyComboTimer > 0 ? (this.storyComboStep % 4) + 1 : 1;
    this.storyComboTimer = WEAPON_COMBO_WINDOW;
    this.playerWeaponFireTimer = 0;
    this.attackCooldown = this.storyComboStep === 4 ? 0.42 : 0.3;
    this.playerAttackTimer = this.storyComboStep === 4 ? 0.34 : 0.25;
    soundFX.playMelee();

    const forwardX = Math.sin(this.controller.yaw);
    const forwardZ = Math.cos(this.controller.yaw);
    if (this.controller.isGrounded && !this.activeVehicle && !this.controller.isSliding) {
      this.controller.triggerDash(forwardX, forwardZ, this.storyComboStep === 4 ? 9.5 : 6.8, 0.09);
    }
    const hitCenter = _vec3A.set(
      this.controller.position.x + forwardX * 1.55,
      this.controller.position.y + 1.0,
      this.controller.position.z + forwardZ * 1.55,
    );
    this.spawnSparks(hitCenter, DOMAINS[this.stats.activeDomain].hex, this.storyComboStep === 4 ? 9 : 5);

    const comboStep = weaponComboMove(
      'staff', Math.min(this.storyComboStep, 3) - 2, WEAPON_COMBO_WINDOW);
    const comboMult = this.storyComboStep === 4
      ? 1.32 : (comboStep?.damageScale ?? 1);
    const baseDamage = (this.stats.attack + 10) * comboMult * survivalDebuffs(this.survival).attackMultiplier;
    for (const enemy of this.world.enemies) {
      if (!enemy.alive) continue;
      const dist = enemy.position.distanceTo(hitCenter);
      if (dist < (enemy.isBoss ? 3.0 : 2.45)) {
        const hit = this.rollStoryDamage(baseDamage);
        this.damageEnemy(enemy, hit.amount, DOMAINS[this.stats.activeDomain].hex, hit.isCrit, {
          stagger: this.storyComboStep === 4
            ? COMBAT_TUNING.meleeFinisherStagger : COMBAT_TUNING.meleeStagger,
        });
      }
    }
  }

  /**
   * Cast the active domain's Sleeve signature (combatDepth.ts): Gale Push
   * (knockback), Tide Snare (slow), Bulwark (area + guard shield), Ember
   * Lance (piercing + burn). Power has cost: finite Sleeve energy AND
   * host stamina are distinct pools and both must cover the cast — a
   * spirit cooperates willingly, it is never a button. Cipher/Dark have
   * no signature and can never be cast (fail-closed in signatureFor).
   */
  private performStoryCast(): void {
    const check = canCastSignature(this.stats.activeDomain, {
      energy: this.stats.energy,
      stamina: this.stats.stamina,
      cooldownLeft: this.castCooldown,
    });
    if (!check.ok || !check.signature) {
      if (check.reason === 'energy' || check.reason === 'stamina') {
        this.callbacks.onCipherComms('REBIND',
          `${check.signature?.name ?? 'Sleeve'} needs ${check.signature?.energyCost ?? 0} Sleeve energy and a rested host (${check.signature?.staminaCost ?? 0} stamina). Power has cost.`);
      }
      return;
    }
    const sig = check.signature;
    // Spirit consent is real: casting after the active element's spirit
    // withdrew consent is coercion, recorded once per element per day.
    // (Dark/Cipher have no castable signature — Kael's/Ajaye's alone.)
    this.morality = loadMoralityState(
      typeof localStorage !== 'undefined' ? localStorage : null);
    if (spiritConsentStatus(this.morality, sig.domain) === 'withdrawn') {
      this.autoRecordDeed('spirit-coerced-cast', worldDeedDayScope(sig.domain));
    }
    this.autoDismountForCombat();
    this.castCooldown = sig.cooldownSec;
    this.stats.signatureCooldown = sig.cooldownSec;
    this.playerCastTimer = 0.3;
    this.stats.energy = Math.max(0, this.stats.energy - sig.energyCost);
    this.stats.stamina = Math.max(0, this.stats.stamina - sig.staminaCost);
    this.triggerArmour('on-cast'); // e.g. Courteous Binding fatigue relief

    const domain = sig.domain;
    const info = DOMAINS[domain];
    soundFX.playSleeveCast(domain);
    const forwardX = Math.sin(this.controller.yaw);
    const forwardZ = Math.cos(this.controller.yaw);
    const baseDamage = (this.stats.attack + 16)
      * survivalDebuffs(this.survival).attackMultiplier * sig.damageMult;
    this.emitDamageNumber(
      this.controller.position.clone().setY(this.controller.position.y + 2.1),
      `${sig.glyph} ${sig.name.toUpperCase()}`, info.color);

    if (sig.projectileSpeed <= 0) {
      // Bulwark: instant shockwave around the host + guard shield.
      if (sig.shield > 0) {
        this.armourGuardShield = Math.max(this.armourGuardShield, sig.shield);
        this.emitDamageNumber(
          this.controller.position.clone().setY(this.controller.position.y + 1.7),
          `SHIELD +${sig.shield}`, '#fbbf24');
      }
      this.spawnSparks(
        this.controller.position.clone().setY(this.controller.position.y + 0.5),
        info.hex, 26);
      this.addScreenShake(0.12);
      if (this.world) {
        for (const enemy of this.world.enemies) {
          if (!enemy.alive) continue;
          if (enemy.position.distanceTo(this.controller.position) <= sig.radius) {
            this.applySignatureHit(enemy, sig, baseDamage, forwardX, forwardZ);
          }
        }
      }
      this.callbacks.onStatsChange({ ...this.stats });
      return;
    }

    const projGroup = new THREE.Group();
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(domain === 'fire' ? 0.18 : 0.24, 12, 12),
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
    this.projectiles.push({
      mesh: projGroup,
      velocity: new THREE.Vector3(
        forwardX * sig.projectileSpeed, 0, forwardZ * sig.projectileSpeed),
      life: sig.projectileLifeSec,
      damage: baseDamage,
      domain,
      fromPlayer: true,
      signature: sig,
      hitEnemyIds: sig.piercing ? new Set<string>() : undefined,
    });
    this.callbacks.onStatsChange({ ...this.stats });
  }

  /** One signature connecting: damage + stagger + its signature effect. */
  private applySignatureHit(
    enemy: WorldHandles['enemies'][number],
    sig: SleeveSignature,
    damage: number,
    dirX: number,
    dirZ: number,
  ): void {
    if (sig.slow) applySlow(enemy.combat, sig.slow.factor, sig.slow.durationSec);
    if (sig.burn) {
      applyBurn(enemy.combat, Math.max(1, damage * sig.burn.dpsMult), sig.burn.durationSec);
    }
    if (sig.knockback > 0 && !enemy.isBoss) {
      // Push away from the host, not along facing, so Bulwark shoves
      // outward in every direction; bosses hold their ground.
      _vec3B.subVectors(enemy.position, this.controller.position).setY(0);
      const len = _vec3B.length();
      if (len > 0.01) {
        _vec3B.multiplyScalar(sig.knockback / len);
        enemy.position.add(_vec3B);
        enemy.mesh.position.copy(enemy.position);
      } else {
        enemy.position.x += dirX * sig.knockback;
        enemy.position.z += dirZ * sig.knockback;
        enemy.mesh.position.copy(enemy.position);
      }
    }
    this.damageEnemy(enemy, damage, DOMAINS[sig.domain].hex, false, {
      stagger: sig.stagger,
    });
    if (enemy.alive && sig.slow) {
      this.emitDamageNumber(
        enemy.position.clone().setY(enemy.position.y + 1.9), 'SNARED', '#7dd3fc');
    }
    if (enemy.alive && sig.burn) {
      this.emitDamageNumber(
        enemy.position.clone().setY(enemy.position.y + 1.9), 'BURNING', '#fb923c');
    }
  }

  private performStoryBlaster(): void {
    const weapon = WEAPONS_CATALOG[this.stats.activeWeapon];
    const discount = this.stats.unlockedSkills.includes('amber-overcharge') ? 0.7 : 1;
    const energyCost = Math.ceil(weapon.energyCost * discount);
    if (this.blasterCooldown > 0 || this.stats.energy < energyCost) return;
    this.autoDismountForCombat();

    const rateMult = this.stats.equippedModules.includes('kinetic-recoil') ? 0.85 : 1;
    this.blasterCooldown = weapon.cooldown * rateMult;
    this.playerAttackTimer = 0.2;
    this.playerWeaponFireTimer = 0.28;
    this.recentShotTimer = 2.2;
    this.stats.energy = Math.max(0, this.stats.energy - energyCost);
    soundFX.playBlaster();

    const baseYaw = this.controller.yaw;
    const muzzleX = this.controller.position.x + Math.sin(baseYaw) * 0.95 - Math.cos(baseYaw) * 0.24;
    const muzzleZ = this.controller.position.z + Math.cos(baseYaw) * 0.95 + Math.sin(baseYaw) * 0.24;
    this.spawnSparks(new THREE.Vector3(muzzleX, this.controller.position.y + 1.18, muzzleZ), weapon.colorHex, 6);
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

      const dmg = Math.round(this.stats.attack * weapon.damageMult * survivalDebuffs(this.survival).attackMultiplier);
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
    if (this.stats.dashCooldown > 0 || this.stats.energy < 10 || this.stats.stamina < ECONOMY.stamina.dodgeCost) return;
    this.autoDismountForCombat();
    this.stats.energy = Math.max(0, this.stats.energy - 10);
    this.stats.stamina = Math.max(0, this.stats.stamina - ECONOMY.stamina.dodgeCost);
    this.stats.dashCooldown = 2.2;
    this.dashIframes = 0.42;
    this.triggerArmour('on-dodge');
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

    const dmgBase = Math.round(this.stats.attack * 1.5 * survivalDebuffs(this.survival).attackMultiplier);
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

    const dmgBase = Math.round(this.stats.attack * 2.05 * survivalDebuffs(this.survival).attackMultiplier);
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
    if (this.stats.overdriveCooldown > 0 || this.stats.energy < 45 || this.stats.stamina < ECONOMY.stamina.ultimateCost) {
      this.callbacks.onCipherComms('REBIND', `Overdrive needs willing spirit cooperation, 45 Sleeve energy and a rested host (${ECONOMY.stamina.ultimateCost} stamina). Power has cost.`);
      return;
    }
    this.autoDismountForCombat();

    this.stats.overdriveCooldown = 9.0;
    this.stats.energy -= 45;
    this.stats.stamina = Math.max(0, this.stats.stamina - ECONOMY.stamina.ultimateCost);
    this.playerCastTimer = 0.5;
    soundFX.playSuper();
    this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 2.1), '5-SLEEVES OVERDRIVE!', '#c084fc');

    const domains: ElementDomain[] = ['wind', 'water', 'earth', 'fire']; // four domains; Cipher/Dark are not wielded
    const baseYaw = this.controller.yaw;
    domains.forEach((dom, i) => {
      const info = DOMAINS[dom];
      const angle = baseYaw + (i - 1.5) * 0.18;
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

  /** Simple readable markers for seeded forage/water sources; dim while
   *  regrowing/settling. Created lazily once the story world exists. */
  private syncSurvivalMarkers(): void {
    if (!this.world) return;
    this.ensureSurvivalMarkers();
    for (const [id, marker] of this.survivalMarkers) {
      const cooling = (this.survival.cooldowns[id] || 0) > 0;
      marker.visible = !cooling;
    }
  }

  private ensureSurvivalMarkers(): void {
    if (!this.world || this.survivalMarkers.size > 0) return;
    for (const mapped of this.mappedSurvivalSources()) {
      const group = new THREE.Group();
      const color = mapped.kind === 'forage' ? 0x79c986
        : mapped.kind === 'spring' ? 0x9adbd3 : 0x6abfe8;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.9, 1.15, 24),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      const post = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 1.1, 6),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }),
      );
      post.position.y = 0.55;
      group.add(ring, post);
      group.position.set(
        mapped.x, groundHeightAt(mapped.x, mapped.z), mapped.z);
      this.world.storyGroup.add(group);
      this.survivalMarkers.set(mapped.id, group);
    }
  }

  private mappedSurvivalSources() {
    return SURVIVAL_SOURCES.map((source) => mapSurvivalSource(source, SURVIVAL_BOUNDS));
  }

  /** Read-only snapshot of the existing mount state for the stable. */
  private stableMountSnapshot() {
    return {
      selectedId: this.selectedMount?.id ?? null,
      mountedId: this.mountedMount?.id ?? null,
      stamina: this.mountStaminaValue,
      staminaMax: (this.mountedMount ?? this.selectedMount)?.stamina ?? 0,
    };
  }

  // --- Live stations + fast travel + Korb actor ---------------------------

  private persistLiveStations(): void {
    saveLiveStations(browserStorage(), this.liveStations);
  }

  /** Nearest live station action at the player, judged by liveStations. */
  private stationActionHere(): StationAction | null {
    if (!this.world) return null;
    const pos = this.controller.position;
    return nearestStation(this.liveStations, this.world.blueprint, pos, {
      hostilesInCamp: (camp) => this.world!.enemies.some((e) => e.alive
        && Math.hypot(e.position.x - camp.centre.x, e.position.z - camp.centre.z)
          <= camp.radius),
      shopLabel: (shop) => isSeamFenceShop(shop)
        ? seamFenceOffer(shop, SHOP_ITEMS, this.seamFenceContext()).label
        : shopKeeperOffer(shop, SHOP_ITEMS, {
            hour: this.atmospherePlan?.hour ?? 12,
            shards: this.stats.coins,
            ownedUpgradeIds: this.stats.ownedUpgrades,
            priceFor: (item) => this.shopTill(item.cost, 'buy').price,
          }).label,
    });
  }

  /** [E] on a dungeon crystal / cache / shop keeper. True when handled. */
  private performStationInteract(): boolean {
    const action = this.stationActionHere();
    if (!action) return false;
    if (action.kind === 'dungeon-switch') {
      const result = pressDungeonSwitch(
        this.liveStations, action.dungeon, action.switchId);
      this.liveStations = result.state;
      this.persistLiveStations();
      this.callbacks.onCipherComms('REBIND', result.message);
      if (result.solved) {
        soundFX.playLevelUp();
        this.emitMissions();
      } else if (result.reset) {
        soundFX.playHit(false);
      } else {
        soundFX.playCipherBlip();
      }
      return true;
    }
    if (action.kind === 'cache') {
      const result = claimStationCache(
        this.liveStations, action.cache, action.lockedReason);
      this.callbacks.onCipherComms('REBIND', result.message);
      if (!result.ok) return true;
      this.liveStations = result.state;
      this.persistLiveStations();
      const granted: string[] = [];
      for (const itemId of result.grantItemIds) {
        const item = SHOP_ITEMS.find((i) => i.id === itemId);
        if (!item) continue;
        this.applyShopItem(item);
        granted.push(lootName(item));
      }
      soundFX.playLevelUp();
      this.spawnSparks(
        new THREE.Vector3(action.cache.position.x,
          this.controller.position.y + 1.0, action.cache.position.z),
        0xfacc15, 18);
      if (granted.length) {
        this.callbacks.onCipherComms(
          'REBIND', `${action.cache.label}: ${granted.join(' · ')}`);
      }
      this.callbacks.onStatsChange({ ...this.stats });
      this.emitMissions();
      return true;
    }
    // Seam Fence: the Dark-region keeper trades through the
    // black-market till (seamFence.ts); kind/region derived from the
    // canonical shop handle, quote = debit, willTrade always.
    if (isSeamFenceShop(action.shop)) {
      this.buyFromSeamFence();
      return true;
    }
    // Shop keeper: offer judged by liveStations at the till quote,
    // purchase executed by the existing buyShopItem (Shard deduction
    // + inventory, never credits).
    const offer = shopKeeperOffer(action.shop, SHOP_ITEMS, {
      hour: this.atmospherePlan?.hour ?? 12,
      shards: this.stats.coins,
      ownedUpgradeIds: this.stats.ownedUpgrades,
      priceFor: (item) => this.shopTill(item.cost, 'buy').price,
    });
    if (!offer.ok) {
      this.callbacks.onCipherComms('REBIND', offer.label);
      return true;
    }
    this.buyShopItem(offer.item.id);
    return true;
  }

  /** Settlement the player is standing in (safe-zone ring), if any. */
  private originSettlementId(): string | null {
    if (!this.world) return null;
    const pos = this.controller.position;
    const zone = this.world.blueprint.safeZoneAt(pos.x, pos.z);
    if (!zone) return null;
    if (zone.affiliation === 'centre') return 'training-yard';
    return `settlement-${zone.affiliation}`;
  }

  private inCombatNow(): boolean {
    if (!this.world) return false;
    if (this.stats.wantedLevel > 0) return true;
    const pos = this.controller.position;
    return this.world.enemies.some((e) => e.alive
      && Math.hypot(e.position.x - pos.x, e.position.z - pos.z) < 16);
  }

  /** Fast-travel view for the World Map: discovered nodes + live gates. */
  public fastTravelView(): {
    discoveredIds: string[];
    originId: string | null;
    towerStabilized: boolean;
    inCombat: boolean;
    shards: number;
  } {
    return {
      discoveredIds: [...this.liveStations.discoveredSettlementIds],
      originId: this.originSettlementId(),
      towerStabilized: this.stats.towerStabilized,
      inCombat: this.inCombatNow(),
      shards: this.stats.coins,
    };
  }

  /**
   * Execute gated fast travel. Eligibility is judged by
   * handoverSystems.evaluateFastTravel (first tower stabilised,
   * discovered destination, settlement origin, not in combat, fare in
   * Shards — never credits/paid balance). On success the fare is
   * deducted and Ajaye (and Korb, when following) arrive at the
   * destination settlement ring; the checkpoint saves the new position.
   */
  public executeFastTravel(destinationId: string): { ok: boolean; message: string } {
    const originId = this.originSettlementId();
    const decision = evaluateFastTravel(
      { destinationId, requestId: `travel-${Date.now()}` },
      {
        firstTowerStabilised: this.stats.towerStabilized,
        discoveredIds: this.liveStations.discoveredSettlementIds,
        stabilisedTowerIds: this.stats.towerStabilized ? ['tower-wind'] : [],
        originWaypointId: originId ?? '',
        cash: this.stats.coins,
        inCombat: this.inCombatNow(),
        cooldownUntilSec: this.fastTravelCooldownUntilSec,
        nowSec: Date.now() / 1000,
      },
    );
    if (!decision.ok || !decision.destination) {
      const message = decision.reason.startsWith('locked')
        ? 'Fast travel is locked until Tower 01 is stabilised.'
        : decision.reason === 'settlement not discovered'
          ? 'That settlement is not discovered yet — walk the road there first.'
          : decision.reason === 'origin must be a settlement/tower node'
            ? 'Stand inside a settlement safe zone to ride the Rebind line.'
            : decision.reason.startsWith('channel interrupted')
              ? 'Cannot travel in combat — break away first.'
              : decision.reason === 'insufficient cash'
                ? `Fare is ${decision.cost ?? '?'} Shards — you carry ${this.stats.coins}.`
                : decision.reason === 'cooldown'
                  ? 'The Rebind line is recharging — a few seconds more.'
                  : decision.reason === 'same-destination'
                    ? 'You are already there.'
                    : `Fast travel refused: ${decision.reason}`;
      this.callbacks.onCipherComms('REBIND', message);
      return { ok: false, message };
    }
    const dest = ATLAS_SETTLEMENTS.find((s) => s.id === destinationId);
    if (!dest) return { ok: false, message: 'Unknown destination.' };
    const at = atlasToDiorama(dest.position);
    // Arrive just inside the safe-zone ring, clear of the plaza centre.
    const arriveX = dest.isCentre ? 0 : at.x * 0.96;
    const arriveZ = dest.isCentre ? 16 : at.z * 0.96;
    this.stats.coins -= decision.cost ?? 0;
    this.dismountMount('fast travel', false);
    this.controller.reset(
      arriveX, groundHeightAt(arriveX, arriveZ), arriveZ,
      Math.atan2(-arriveX, -arriveZ));
    this.korbPos.set(arriveX + 2.2, groundHeightAt(arriveX + 2.2, arriveZ), arriveZ + 1.5);
    this.sectorActors.forEach((actor, i) => {
      if (!actor.announced) return;
      actor.pos.set(arriveX + 3.4 + i * 1.4,
        groundHeightAt(arriveX + 3.4 + i * 1.4, arriveZ), arriveZ + 2.2);
    });
    this.fastTravelCooldownUntilSec = Date.now() / 1000 + 8;
    this.liveStations = {
      ...this.liveStations,
      fastTravelCount: this.liveStations.fastTravelCount + 1,
    };
    this.persistLiveStations();
    soundFX.playLevelUp();
    const message = `Rode the Rebind line to ${dest.label}`
      + `${(decision.cost ?? 0) > 0 ? ` (−${decision.cost} Shards)` : ''}. `
      + 'Rebind stabilises the route; it does not fix the world.';
    this.callbacks.onCipherComms('REBIND', message);
    this.callbacks.onStatsChange({ ...this.stats });
    this.emitMissions();
    this.saveStoryProgress();
    return { ok: true, message };
  }

  /**
   * Safe-zone enforcement + discovery, once per story frame: entering a
   * settlement ring records discovery (fast travel + Water chapter),
   * and standing inside heals slowly. Enemy aggro blocking is passed
   * to the AI context (`playerInSafeZone`).
   */
  private updateSafeZone(dt: number): boolean {
    if (!this.world) return false;
    const pos = this.controller.position;
    const zone = this.world.blueprint.safeZoneAt(pos.x, pos.z);
    if (!zone) {
      this.lastSafeZoneId = null;
      return false;
    }
    if (zone.id !== this.lastSafeZoneId) {
      this.lastSafeZoneId = zone.id;
      const settlementId = zone.affiliation === 'centre'
        ? 'training-yard' : `settlement-${zone.affiliation}`;
      const result = discoverSettlement(this.liveStations, settlementId);
      if (result.discovered) {
        this.liveStations = result.state;
        this.persistLiveStations();
        this.callbacks.onCipherComms('REBIND',
          `${zone.label} discovered — safe zone: slow heal, enemy aggro blocked, `
          + 'fast-travel node recorded (map [M]).');
        this.emitMissions();
      }
    }
    if (zone.affiliation === 'dark' && this.stats.towerStabilized
      && !this.lexVoiceAnnounced) {
      this.lexVoiceAnnounced = true;
      this.callbacks.onCipherComms('SCOUT', LEX_PRESENCE.darkRegionVoice);
    }
    const heal = safeZoneHeal(this.stats.hp, this.stats.maxHp, dt, true);
    if (heal > 0) this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + heal);
    return true;
  }

  /**
   * Korb in-world: follows/engages per the shared companionRuntime
   * orders the Field Systems panel edits, casts Wind bolts at his
   * intent target, takes damage from hostiles on top of him, can be
   * downed (nonlethal) and revived with [E]. Vitals/progression persist
   * in the same store the panel reads. Joins only after Tower 01.
   */
  private updateKorb(dt: number, elapsed: number): void {
    if (!this.korbRig || !this.world) return;
    const active = this.mode === 'story' && this.stats.towerStabilized;
    this.korbRig.root.visible = active;
    if (!active) return;
    if (!this.korbAnnounced) {
      this.korbAnnounced = true;
      this.korbPos.set(
        this.controller.position.x + 2.5,
        this.controller.position.y,
        this.controller.position.z + 2.0);
      this.callbacks.onCipherComms('SCOUT',
        'Korb falls in beside you — Wind ally, orders in Field Systems (party tab). '
        + 'He is downed, never killed; revive him with [E].');
    }
    this.korbStoreRefreshTimer -= dt;
    if (this.korbStoreRefreshTimer <= 0) {
      this.korbStoreRefreshTimer = 2;
      this.korbStore = loadCompanionStore(browserStorage());
    }
    const vitals = restoreCompanionVitalState(['korb'], this.korbStore.vitals);
    const vital = vitals.get('korb')!;
    const leader = this.controller.position;
    let speed = 0;
    if (vital.downed) {
      this.korbRig.root.rotation.x = -Math.PI / 2.4;
    } else {
      this.korbRig.root.rotation.x = 0;
      const enemies = this.world.enemies.filter((e) => e.alive).map((e) => ({
        id: e.id, alive: true,
        position: { x: e.position.x, z: e.position.z },
        hpFraction: e.hp / Math.max(1, e.maxHp),
      }));
      let intent: ReturnType<typeof companionRuntimeIntent> | null = null;
      try {
        intent = companionRuntimeIntent({
          party: this.korbStore.tactics, memberId: 'korb', memberIndex: 0,
          companionPosition: { x: this.korbPos.x, z: this.korbPos.z },
          leaderPosition: { x: leader.x, z: leader.z },
          enemies,
          maxSpeed: 5.6, deltaSeconds: Math.min(dt, 0.1),
          healthFraction: vital.hp / COMPANION_MAX_HP,
        });
      } catch { intent = null; }
      if (intent) {
        const moveLen = Math.hypot(intent.move.x, intent.move.z);
        if (moveLen > 0.05) {
          // Catch-up is earned by running, never teleporting — except a
          // hard leash snap when a vehicle/fast travel left him a sector
          // behind, so he is never lost for the session.
          const distLeader = Math.hypot(leader.x - this.korbPos.x, leader.z - this.korbPos.z);
          if (distLeader > 90) {
            this.korbPos.set(leader.x + 2.5, leader.y, leader.z + 2.0);
          } else {
            this.korbPos.x += intent.move.x * dt;
            this.korbPos.z += intent.move.z * dt;
            this.korbYaw = Math.atan2(intent.move.x, intent.move.z);
            speed = moveLen;
          }
        }
        // Cast at the intent target when in range; damage pays through
        // the normal enemy kill path (loot/XP/missions unchanged).
        this.korbAttackCooldown -= dt;
        if (intent.canAttemptAttack && intent.targetId
          && this.korbAttackCooldown <= 0) {
          const target = this.world.enemies.find(
            (e) => e.id === intent!.targetId && e.alive);
          if (target && Math.hypot(
            target.position.x - this.korbPos.x,
            target.position.z - this.korbPos.z) <= 9) {
            this.korbAttackCooldown = 1.6;
            this.korbYaw = Math.atan2(
              target.position.x - this.korbPos.x,
              target.position.z - this.korbPos.z);
            const boltGroup = new THREE.Group();
            const bolt = new THREE.Mesh(
              new THREE.SphereGeometry(0.14, 8, 8),
              new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
            );
            boltGroup.add(bolt);
            boltGroup.position.set(this.korbPos.x, this.korbPos.y + 1.3, this.korbPos.z);
            this.scene.add(boltGroup);
            const dir = new THREE.Vector3(
              target.position.x - this.korbPos.x, 0,
              target.position.z - this.korbPos.z).normalize();
            this.projectiles.push({
              mesh: boltGroup, velocity: dir.multiplyScalar(24),
              life: 0.9, damage: 11, domain: 'wind',
              fromPlayer: false, fromSentry: true,
            });
          }
        }
      }
      // Hostiles on top of Korb hurt him (nonlethal downed at 0).
      const attacker = this.world.enemies.find((e) => e.alive
        && Math.hypot(e.position.x - this.korbPos.x, e.position.z - this.korbPos.z) < 2.4);
      if (attacker) {
        const before = vital.hp;
        const hurt = damageCompanion(vitals, 'korb', 5 * dt);
        if (hurt.downed && before > 0) {
          this.callbacks.onCipherComms('REBIND',
            'Korb is down — nonlethal, as always. Reach him and press [E] to revive.');
          this.korbStore = {
            ...this.korbStore, vitals: { ...this.korbStore.vitals, ...companionVitalSnapshot(vitals) },
          };
          saveCompanionStore(browserStorage(), this.korbStore);
        }
      }
    }
    this.korbPos.y = groundHeightAt(this.korbPos.x, this.korbPos.z);
    this.korbRig.root.position.copy(this.korbPos);
    this.korbRig.root.rotation.y = this.korbYaw;
    animateCharacterRig(this.korbRig, {
      speed, isGrounded: true, isWallRunning: false, isClimbing: false,
      isLedgeHanging: false, isGliding: false, isSliding: false,
      isVaulting: false, wallSide: 0, attackTimer: 0, castTimer: 0,
      comboStep: 1, comboStyle: 'unarmed', isBlocking: false,
      hitFlashTimer: 0, elapsed,
    }, dt);
  }

  /** Korb snapshot for minimap/prompt (null before he joins). */
  private korbSnapshot(): { x: number; z: number; downed: boolean } | null {
    if (!this.stats.towerStabilized) return null;
    const vitals = restoreCompanionVitalState(['korb'], this.korbStore.vitals);
    return { x: this.korbPos.x, z: this.korbPos.z, downed: vitals.get('korb')!.downed };
  }

  /**
   * Oscar/Reegan in-world (Chapters VIII/IX): same companionRuntime
   * orders/vitals/revive contract as Korb, gated on physically
   * discovering their debut settlement after Tower 01. Inactive actors
   * are hidden and skipped entirely (no per-frame cost, FPS-safe).
   */
  private updateSectorActors(dt: number, elapsed: number): void {
    if (!this.world) return;
    const discovered = this.liveStations.discoveredSettlementIds;
    for (const actor of this.sectorActors) {
      if (!actor.rig) continue;
      const active = this.mode === 'story' && companionActorActive(actor.def, {
        towerStabilized: this.stats.towerStabilized,
        discoveredSettlementIds: discovered,
      });
      actor.rig.root.visible = active;
      if (!active) continue;
      const leader = this.controller.position;
      if (!actor.announced) {
        actor.announced = true;
        actor.pos.set(leader.x + 2.8, leader.y, leader.z + 2.2);
        this.callbacks.onCipherComms('SCOUT', actor.def.announce);
        this.emitMissions();
      }
      const vitals = restoreCompanionVitalState([actor.def.id], this.korbStore.vitals);
      const vital = vitals.get(actor.def.id)!;
      let speed = 0;
      if (vital.downed) {
        actor.rig.root.rotation.x = -Math.PI / 2.4;
      } else {
        actor.rig.root.rotation.x = 0;
        const enemies = this.world.enemies.filter((e) => e.alive).map((e) => ({
          id: e.id, alive: true,
          position: { x: e.position.x, z: e.position.z },
          hpFraction: e.hp / Math.max(1, e.maxHp),
        }));
        let intent: ReturnType<typeof companionRuntimeIntent> | null = null;
        try {
          intent = companionRuntimeIntent({
            party: this.korbStore.tactics, memberId: actor.def.id,
            memberIndex: actor.def.memberIndex,
            companionPosition: { x: actor.pos.x, z: actor.pos.z },
            leaderPosition: { x: leader.x, z: leader.z },
            enemies, maxSpeed: 5.4, deltaSeconds: Math.min(dt, 0.1),
            healthFraction: vital.hp / COMPANION_MAX_HP,
          });
        } catch { intent = null; }
        if (intent) {
          const moveLen = Math.hypot(intent.move.x, intent.move.z);
          if (moveLen > 0.05) {
            const distLeader = Math.hypot(leader.x - actor.pos.x, leader.z - actor.pos.z);
            if (distLeader > 90) {
              actor.pos.set(leader.x + 2.8, leader.y, leader.z + 2.2);
            } else {
              actor.pos.x += intent.move.x * dt;
              actor.pos.z += intent.move.z * dt;
              actor.yaw = Math.atan2(intent.move.x, intent.move.z);
              speed = moveLen;
            }
          }
          actor.attackCooldown -= dt;
          if (intent.canAttemptAttack && intent.targetId
            && actor.attackCooldown <= 0) {
            const target = this.world.enemies.find(
              (e) => e.id === intent!.targetId && e.alive);
            if (target && Math.hypot(
              target.position.x - actor.pos.x,
              target.position.z - actor.pos.z) <= 9) {
              actor.attackCooldown = 1.8;
              actor.yaw = Math.atan2(
                target.position.x - actor.pos.x,
                target.position.z - actor.pos.z);
              const boltGroup = new THREE.Group();
              const bolt = new THREE.Mesh(
                new THREE.SphereGeometry(0.14, 8, 8),
                new THREE.MeshBasicMaterial({ color: actor.def.boltColor }),
              );
              boltGroup.add(bolt);
              boltGroup.position.set(actor.pos.x, actor.pos.y + 1.3, actor.pos.z);
              this.scene.add(boltGroup);
              const dir = new THREE.Vector3(
                target.position.x - actor.pos.x, 0,
                target.position.z - actor.pos.z).normalize();
              this.projectiles.push({
                mesh: boltGroup, velocity: dir.multiplyScalar(24),
                life: 0.9, damage: actor.def.boltDamage,
                domain: actor.def.domain,
                fromPlayer: false, fromSentry: true,
              });
            }
          }
        }
        const attacker = this.world.enemies.find((e) => e.alive
          && Math.hypot(e.position.x - actor.pos.x, e.position.z - actor.pos.z) < 2.4);
        if (attacker) {
          const before = vital.hp;
          const hurt = damageCompanion(vitals, actor.def.id, 5 * dt);
          if (hurt.downed && before > 0) {
            this.callbacks.onCipherComms('REBIND',
              `${actor.def.name} is down — nonlethal, as always. Reach them and press [E] to revive.`);
            this.korbStore = {
              ...this.korbStore,
              vitals: { ...this.korbStore.vitals, ...companionVitalSnapshot(vitals) },
            };
            saveCompanionStore(browserStorage(), this.korbStore);
          }
        }
      }
      actor.pos.y = groundHeightAt(actor.pos.x, actor.pos.z);
      actor.rig.root.position.copy(actor.pos);
      actor.rig.root.rotation.y = actor.yaw;
      animateCharacterRig(actor.rig, {
        speed, isGrounded: true, isWallRunning: false, isClimbing: false,
        isLedgeHanging: false, isGliding: false, isSliding: false,
        isVaulting: false, wallSide: 0, attackTimer: 0, castTimer: 0,
        comboStep: 1, comboStyle: 'unarmed', isBlocking: false,
        hitFlashTimer: 0, elapsed,
      }, dt);
    }
  }

  /** Active sector-actor snapshots for minimap/prompt/revive. */
  private sectorActorSnapshots(): {
    id: string; name: string; x: number; z: number; downed: boolean;
  }[] {
    const discovered = this.liveStations.discoveredSettlementIds;
    return this.sectorActors
      .filter((actor) => companionActorActive(actor.def, {
        towerStabilized: this.stats.towerStabilized,
        discoveredSettlementIds: discovered,
      }))
      .map((actor) => {
        const vitals = restoreCompanionVitalState(
          [actor.def.id], this.korbStore.vitals);
        return {
          id: actor.def.id, name: actor.def.name,
          x: actor.pos.x, z: actor.pos.z,
          downed: vitals.get(actor.def.id)!.downed,
        };
      });
  }

  /**
   * Tower station the player can use (staging plinth or landing
   * lectern), height-gated to its own floor by usableTowerStation
   * so prompts never fire through a landing slab.
   */
  private usableTowerStaging() {
    if (!this.world) return null;
    return usableTowerStation(
      this.world.blueprint.towers, this.controller.position);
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

    // Inn hearth cooking (hearthCooking.ts -> fieldTools.cookFish /
    // eatFish): only inside an enterable inn, near its fire. Cooks
    // one carried raw fish (cook kit still required, nothing granted)
    // or eats a Cooked Fish; otherwise guidance on obtaining fish/kit.
    const hearthBuilding = usableCookingStation(
      this.world.blueprint.enterableBuildings, pos.x, pos.z);
    if (hearthBuilding) {
      const result = useHearth(
        hearthBuilding, this.stats.fieldTools, this.survival.hunger);
      this.callbacks.onCipherComms('REBIND', result.message);
      if (result.ok) {
        if (result.hungerGain > 0) {
          this.survival.hunger = Math.min(
            100, this.survival.hunger + result.hungerGain);
          this.syncSurvivalStats();
          this.syncControllerSpeed();
        }
        soundFX.playHeal();
        const station = hearthBuilding.cookingStation!.position;
        this.spawnSparks(
          new THREE.Vector3(station.x, station.y + 1.0, station.z),
          0xff9a3d, 14);
        this.stats.fieldTools = { ...this.stats.fieldTools };
        this.callbacks.onStatsChange({ ...this.stats });
      }
      return;
    }

    // Forge workbench (forgeWorkbench.ts -> crafting.CRAFT_RECIPES):
    // only inside an enterable forge, near its bench. Reports which
    // existing recipes carried materials can make and points at the
    // shop/workbench [B] to choose; grants/consumes nothing here.
    const forgeBuilding = usableWorkbenchStation(
      this.world.blueprint.enterableBuildings, pos.x, pos.z);
    if (forgeBuilding) {
      const result = useWorkbench(forgeBuilding, this.stats.materials);
      this.callbacks.onCipherComms('REBIND', result.message);
      return;
    }

    // Infirmary treatment (infirmaryTreatment.ts -> useConsumable):
    // only inside an enterable infirmary, near its treatment bed.
    // Uses one carried med pack via the existing consumable path
    // (item consumed, +55 HP, as [H]); otherwise guidance to the
    // carried trauma kit [6] / antidote [N] or the shop [B]. The
    // infirmary itself grants no free heal.
    const infirmaryBuilding = usableTreatmentStation(
      this.world.blueprint.enterableBuildings, pos.x, pos.z);
    if (infirmaryBuilding) {
      const result = useTreatment(infirmaryBuilding, this.stats);
      this.callbacks.onCipherComms('REBIND', result.message);
      if (result.ok) this.useConsumable('med');
      return;
    }

    // Archive reading desk (archiveReading.ts -> presentation.CODEX):
    // only inside an enterable archive, near its desk. Reads the
    // next existing Codex entry in place; grants/unlocks nothing.
    const archiveBuilding = usableReadingStation(
      this.world.blueprint.enterableBuildings, pos.x, pos.z);
    if (archiveBuilding) {
      const result = useArchive(archiveBuilding, this.archiveCodexIndex);
      this.archiveCodexIndex = result.nextIndex;
      this.callbacks.onCipherComms('REBIND', result.message);
      return;
    }

    // Lodge notice board (lodgeNotices.ts ->
    // socialDaily.DEVELOPER_NOTICES): only inside an enterable
    // guild lodge, near its board. Reads the next bundled notice
    // in place; grants/sends nothing, not a live feed.
    const lodgeBuilding = usableNoticeStation(
      this.world.blueprint.enterableBuildings, pos.x, pos.z);
    if (lodgeBuilding) {
      const result = useLodgeNoticeBoard(lodgeBuilding, this.lodgeNoticeIndex);
      this.lodgeNoticeIndex = result.nextIndex;
      this.callbacks.onCipherComms('REBIND', result.message);
      return;
    }

    // Atelier fitting stand (atelierFitting.ts ->
    // armourAccessories.armourSummary): only inside an enterable
    // sleeve atelier, near its stand. Reports the existing
    // owned/worn summary and points at the Armoury panel;
    // grants/equips/buys/sells nothing.
    const atelierBuilding = usableFittingStation(
      this.world.blueprint.enterableBuildings, pos.x, pos.z);
    if (atelierBuilding) {
      const result = useFittingStand(atelierBuilding, this.armourState);
      this.callbacks.onCipherComms('REBIND', result.message);
      return;
    }

    // Stable tack rack (stableMounts.ts -> mounts.ts): only inside
    // an enterable stable, near its tack rack. Reports the existing
    // selected mount/stamina or first unlock requirement and points
    // at the Mounts panel / [,] summon outside; grants/unlocks/
    // selects/summons nothing.
    const stableBuilding = usableMountStation(
      this.world.blueprint.enterableBuildings, pos.x, pos.z);
    if (stableBuilding) {
      const result = useTackRack(stableBuilding, this.stableMountSnapshot());
      this.callbacks.onCipherComms('REBIND', result.message);
      return;
    }

    // House household ledger (houseLedger.ts -> homeBase.ts +
    // baseBuilding.baseSummary): only inside an enterable house,
    // near its ledger. Reads the existing home-base save slot (the
    // App owns/saves that state) and reports placed/claimed;
    // claims/builds/stores/grants nothing.
    const houseBuilding = usableHouseholdStation(
      this.world.blueprint.enterableBuildings, pos.x, pos.z);
    if (houseBuilding) {
      const result = useHouseholdLedger(houseBuilding, loadHomeBase());
      this.callbacks.onCipherComms('REBIND', result.message);
      return;
    }

    // Shop counter (shopCounter.ts -> canon.SHOP_ITEMS): only inside
    // an enterable shop, near its counter. Reports the carried
    // Shard balance against the existing catalogue and points at
    // the shop [B] to buy/sell; buys/sells/grants nothing itself,
    // and Shards never convert to credits/paid balance.
    const shopBuilding = usableCounterStation(
      this.world.blueprint.enterableBuildings, pos.x, pos.z);
    if (shopBuilding) {
      const result = useShopCounter(shopBuilding, {
        shards: this.stats.coins,
        ownedUpgradeIds: this.stats.ownedUpgrades,
      });
      this.callbacks.onCipherComms('REBIND', result.message);
      return;
    }

    // Live stations: dungeon crystals/caches, camp spoils, shop keepers
    // (liveStations.ts) + companion revive (Korb/Oscar/Reegan).
    // Exactly-once grants, honest gates; damage is always nonlethal.
    const downedCompanion = [
      ...(this.korbSnapshot()
        ? [{ id: 'korb', name: 'Korb', ...this.korbSnapshot()! }] : []),
      ...this.sectorActorSnapshots(),
    ].find((c) => c.downed && Math.hypot(pos.x - c.x, pos.z - c.z) < 3.2);
    if (downedCompanion) {
      const vitals = restoreCompanionVitalState(
        [downedCompanion.id], this.korbStore.vitals);
      if (reviveCompanion(vitals, downedCompanion.id)) {
        this.korbStore = {
          ...this.korbStore, vitals: { ...this.korbStore.vitals, ...companionVitalSnapshot(vitals) },
        };
        saveCompanionStore(browserStorage(), this.korbStore);
        soundFX.playHeal();
        this.callbacks.onCipherComms('REBIND',
          `${downedCompanion.name} is back on their feet — nonlethal as always. Orders in Field Systems.`);
        this.autoRecordDeed('companion-revived',
          worldDeedDayScope(downedCompanion.id));
      }
      return;
    }
    // Tower station (staging plinth / landing lectern): grant-free;
    // reports the ascent and sealed crown hatch honestly, nothing
    // granted or stabilised here.
    const towerStation = this.usableTowerStaging();
    if (towerStation) {
      this.callbacks.onCipherComms('REBIND',
        towerStationMessage(towerStation.tower, towerStation.level));
      return;
    }
    if (this.performStationInteract()) return;

    const distToCipher = Math.hypot(pos.x - -4.8, pos.z - 12.5);
    const distToTower = Math.hypot(pos.x - 0, pos.z - -13);

    if (distToCipher < 3.5) {
      if (!this.stats.towerStabilized) {
        this.callbacks.onCipherComms('REBIND', 'Dormant terminal. Cipher appears only after the first tower is stabilised — stabilising holds the sector, it does not fix the world.');
        return;
      }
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
        this.awardXp(60);
        if (crate.lootKind === 'trauma') {
          this.stats.traumaKits += 1;
          this.callbacks.onCipherComms('REBIND', `${crate.label}: Found [EPIC] Full Trauma Med-Kit [6] & +2 Shards!`);
        } else if (crate.lootKind === 'stamina') {
          this.stats.staminaBoosts += 1;
          this.callbacks.onCipherComms('REBIND', `${crate.label}: Found [UNCOMMON] Adrenaline Stamina Surge [O] & +2 Shards!`);
        } else if (crate.lootKind === 'battery') {
          this.stats.batteryCharge = 100;
          this.stats.energyCells += 1;
          this.callbacks.onCipherComms('REBIND', `${crate.label}: Battery Pack charged 100%, +1 [COMMON] Capacitor & +2 Shards!`);
        } else {
          this.stats.skillPoints += 1;
          this.callbacks.onCipherComms('REBIND', `${crate.label}: Recovered [MYTHIC] Module Data Core (+1 Skill Point & +2 Shards)!`);
        }
        // Weighted bonus loot on top of the crate's authored contents:
        // rarity-weighted roll (crafting.ts CRATE_BONUS_LOOT), announced
        // with its tier tag and shown in the tier colour.
        const bonus = rollCrateBonusLoot(this.lootRng);
        if (bonus.kind === 'material' && bonus.materialId) {
          this.stats.materials = addMaterials(this.stats.materials, {
            [bonus.materialId]: bonus.amount,
          });
        } else if (bonus.kind === 'bait' && bonus.baitId) {
          // Fishing bait drop (fieldTools.ts): capped like every counted
          // field item, so a crate can never mint an unbounded stack.
          const carried = this.stats.fieldTools.bait[bonus.baitId] || 0;
          this.stats.fieldTools = {
            ...this.stats.fieldTools,
            bait: {
              ...this.stats.fieldTools.bait,
              [bonus.baitId]: Math.min(99, carried + bonus.amount),
            },
          };
        } else if (bonus.kind === 'stamina-boost') this.stats.staminaBoosts += bonus.amount;
        else if (bonus.kind === 'energy-cell') this.stats.energyCells += bonus.amount;
        else if (bonus.kind === 'trauma-kit') this.stats.traumaKits += bonus.amount;
        else if (bonus.kind === 'shards') this.stats.coins += bonus.amount;
        else if (bonus.kind === 'skill-point') this.stats.skillPoints += bonus.amount;
        this.callbacks.onCipherComms(
          'REBIND',
          `${crate.label} bonus loot: ${lootName(bonus)}!`,
        );
        soundFX.playLevelUp();
        const bonusTier = rarityOf(bonus);
        this.spawnSparks(
          crate.position.clone().setY(crate.position.y + 1.0),
          parseInt(bonusTier.color.slice(1), 16),
          18,
        );
        this.emitDamageNumber(
          crate.position.clone().setY(crate.position.y + 1.6),
          `${lootName(bonus)}!`,
          bonusTier.color,
        );
        this.callbacks.onStatsChange({ ...this.stats });
        return;
      }
    }

    // Designated dig spot / garden plot / gather node (gathering.ts).
    // Only these marked nodes can be dug or gathered — never the map.
    const gatherNode = nearestGatherNode(
      this.stats.gathering, pos, SURVIVAL_BOUNDS);
    if (gatherNode) {
      const result = useGatherNode(this.stats.gathering, gatherNode.id, {
        rng: this.lootRng,
      });
      this.callbacks.onCipherComms('REBIND', result.message);
      if (result.ok) {
        soundFX.playHeal();
        this.spawnSparks(
          new THREE.Vector3(gatherNode.x, pos.y + 0.8, gatherNode.z),
          0xc4a66d, 12);
      }
      this.stats.gathering = { ...this.stats.gathering };
      this.callbacks.onStatsChange({ ...this.stats });
      return;
    }

    // Forage / well / pond / spring (survival.ts seeded sources)
    const survivalSource = nearestSurvivalSource(
      this.survival, pos, SURVIVAL_BOUNDS);
    if (survivalSource) {
      const result = harvestSurvivalSource(this.survival, survivalSource.id);
      if (!result.harvested) {
        this.callbacks.onCipherComms('REBIND', result.reason === 'bag-full'
          ? (result.message ?? 'Nothing to gain here — your bag is full.')
          : `${survivalSource.label} is ${survivalSource.kind === 'forage' ? 'regrowing' : 'settling'} (${Math.ceil(result.cooldownSeconds ?? 0)}s).`);
        return;
      }
      const gained = result.added && result.added > 0 && result.item
        ? ` +${result.added} ${result.item.name}.` : '';
      const drank = (result.thirstGain ?? 0) > 0
        ? ` Drank deeply (+${Math.round(result.thirstGain ?? 0)} thirst).` : '';
      soundFX.playHeal();
      this.spawnSparks(
        new THREE.Vector3(survivalSource.x, pos.y + 0.8, survivalSource.z),
        survivalSource.kind === 'forage' ? 0x79c986 : 0x6abfe8, 12);
      this.callbacks.onCipherComms('REBIND', survivalSource.kind === 'forage'
        ? `Foraged at the ${survivalSource.label.toLowerCase()}.${gained}`
        : `${survivalSource.label}.${drank}${gained}`);
      this.syncSurvivalStats();
      this.syncControllerSpeed();
      this.callbacks.onStatsChange({ ...this.stats });
      return;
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

    // Spoke Relief Caravans (caravanWorld.ts + hostLinks.ts)
    const nearbyCaravan = nearestCaravanEntity(
      this.caravanSnapshot, pos, CARAVAN_AID_RADIUS_METRES,
    );
    if (nearbyCaravan) {
      if (nearbyCaravan.state === 'arrived') {
        const res = claimCaravanAid({
          spoke: nearbyCaravan.spoke,
          mode: 'story',
          storage: localStorage,
        });
        if (res.ok) {
          soundFX.playLevelUp();
          this.autoRecordDeed('caravan-delivery',
            caravanDeedScope(nearbyCaravan.spoke, caravanDayIndex()));
        } else soundFX.playCipherBlip();
        this.callbacks.onCipherComms('REBIND', res.message);
        if (res.ok) {
          const cy = groundHeightAt(nearbyCaravan.x, nearbyCaravan.z);
          this.spawnSparks(new THREE.Vector3(nearbyCaravan.x, cy + 1.4, nearbyCaravan.z), 0xfbbf24, 16);
          this.emitDamageNumber(
            new THREE.Vector3(nearbyCaravan.x, cy + 2.0, nearbyCaravan.z),
            'AID RECORDED',
            '#fbbf24',
          );
        }
      } else {
        soundFX.playCipherBlip();
        this.callbacks.onCipherComms('REBIND', nearbyCaravan.prompt);
      }
      return;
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
          activeQuestId: summariseQuestChain(buildQuestChain({ ...this.stats, ...stationProgress(this.liveStations) })).active?.id ?? null,
        });
        this.callbacks.onCipherComms(npc.role === 'scout' ? 'SCOUT' : 'REBIND', line);
        // Branching dialogue panel (all NPCs, Scout included); the
        // Cipher terminal keeps its own interact point west of plaza.
        if (this.callbacks.onNpcDialogue) {
          this.callbacks.onNpcDialogue({ id: npc.id, name: npc.name, role: npc.role });
        } else if (npc.role === 'scout' && this.stats.towerStabilized) {
          // Cipher channel opens only after the first tower is stabilised.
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
          this.awardXp(60);
          this.stats.coins += 2;
          soundFX.playLevelUp();
          this.spawnSparks(pylon.position.clone().setY(pylon.position.y + 1.8), DOMAINS[pylon.domain].hex, 18);
          this.callbacks.onCipherComms(
            'REBIND',
            `${DOMAINS[pylon.domain].name} Pylon aligned! (+2 Shards, +60 XP, +1 Skill Point)`,
          );
          if (new Set(this.stats.pylonsActivated).size >= 4) {
            this.autoRecordDeed('four-pylons-aligned', 'four-pylons');
          }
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
        this.awardXp(150);
        this.saveStoryProgress();
        soundFX.playLevelUp();
        this.spawnSparks(new THREE.Vector3(0, 4.5, -20), 0x22c55e, 24);
        this.callbacks.onCipherComms(
          'CIPHER',
          'Tower harmonic locked. Remember: Rebind stabilises the world; it does not fix it.',
        );
        this.autoRecordDeed('tower-stabilised', 'tower-01');
        if (this.stats.defeatedCount >= 8) {
          this.autoRecordDeed('holding-patrol-complete', 'holding-patrol');
        }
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
    opts: { stagger?: number; isBurn?: boolean } = {},
  ): void {
    // Defence (combatDepth.ts): braced mid-telegraph takes less, staggered
    // takes more. Burn ticks bypass the multiplier — they were priced in.
    if (!opts.isBurn) amount = Math.max(1, Math.round(amount * damageTakenMult(enemy.combat)));
    // Armour crit (Focus Lens etc.): story hits only, never fight mode.
    if (!isCrit && this.armourPassive.critChance > 0
      && this.lootRng() < this.armourPassive.critChance) {
      amount = Math.round(amount * 1.5);
      isCrit = true;
    }
    enemy.hp = Math.max(0, enemy.hp - amount);
    if (enemy.hp > 0 && opts.stagger) {
      const broken = applyStagger(enemy.combat, opts.stagger, enemy.isBoss);
      if (broken !== 'none') {
        enemy.telegraphRing.visible = false;
        this.emitDamageNumber(
          enemy.position.clone().setY(enemy.position.y + 2.3),
          broken === 'interrupted' ? 'GUARD BROKEN!' : 'STAGGERED!', '#facc15');
        soundFX.playHit(true);
        this.spawnSparks(
          enemy.position.clone().setY(enemy.position.y + 1.2), 0xfacc15, 16);
      }
    }
    if (enemy.hp > 0) this.triggerArmour('on-hit', enemy);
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
      enemy.telegraphRing.visible = false;
      enemy.mesh.rotation.z = 0;
      enemy.respawnTimer = enemy.isBoss ? 30 : 14;
      this.stats.defeatedCount += 1;
      if (this.stats.defeatedCount === 3) {
        this.autoRecordDeed('settlement-threats-cleared', 'first-three');
      }
      if (this.stats.defeatedCount === 8 && this.stats.towerStabilized) {
        this.autoRecordDeed('holding-patrol-complete', 'holding-patrol');
      }
      recordPortedEvent(browserStorage(), 'enemy-down', { boss: enemy.isBoss });
      if (this.stats.towerStabilized) {
        const prog = { ...this.korbStore.progression };
        awardCompanionXp(prog, 'korb', enemy.isBoss ? 40 : 10);
        for (const snap of this.sectorActorSnapshots()) {
          awardCompanionXp(prog, snap.id, enemy.isBoss ? 40 : 10);
        }
        this.korbStore = { ...this.korbStore, progression: prog };
        saveCompanionStore(browserStorage(), this.korbStore);
      }
      this.stats.materials = addMaterials(
        this.stats.materials,
        salvageForDefeat(this.stats.defeatedCount, enemy.isBoss),
      );
      // Weighted bonus material on top of the deterministic salvage:
      // 20% for regular hostiles, guaranteed (and luckier) for bosses.
      // Announced as a tier-tagged pickup in the tier colour.
      if (enemy.isBoss || this.lootRng() < 0.2 + this.armourPassive.lootLuck
        + (this.armourExploration.salvageBonus || 0)) {
        const bonusMaterial = rollBonusMaterial(this.lootRng, { isBoss: enemy.isBoss });
        this.stats.materials = addMaterials(this.stats.materials, {
          [bonusMaterial.id]: 1,
        });
        this.emitDamageNumber(
          enemy.position.clone().setY(enemy.position.y + 2.1),
          `+1 ${lootName(bonusMaterial)}`,
          rarityOf(bonusMaterial).color,
        );
      }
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

  private applyPlayerDamage(
    rawAmount: number,
    isBoss: boolean,
    attacker?: WorldHandles['enemies'][number],
  ): void {
    if (this.dashIframes > 0) {
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.9), 'EVADED!', '#38bdf8');
      return;
    }
    // Armour dodge (Gale Step etc.): a clean step aside, on-dodge fires.
    if (this.armourPassive.dodgeChance > 0
      && this.lootRng() < this.armourPassive.dodgeChance) {
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 1.9), 'DODGED!', '#7dd3fc');
      this.triggerArmour('on-dodge');
      return;
    }
    // Taking a hit is combat: the mount dismisses (it grants no armour).
    this.autoDismountForCombat();
    const vehicleArmor = this.activeVehicle ? 4 : 0;
    // Story guard: hold [;], controller LB, or the touch BLOCK button. Halves the blow
    // for a stamina cost and fires on-block enchantments.
    const guarding = Boolean(this.keys['Semicolon'] || this.touchBlock || this.gamepadFrame.block)
      && this.stats.stamina >= 4;
    // Parry: a blow landing inside the parry window after guard starts
    // (base window + Parry Spring enchantments) is turned aside entirely.
    // It still pays the guard stamina cost and fires on-block effects.
    const parried = guarding && this.guardStartedAtMs !== null
      && isParryTiming((Date.now() - this.guardStartedAtMs) / 1000, this.armourAbilityList);
    let dmgTaken = Math.max(2, rawAmount - Math.floor((this.stats.defense + vehicleArmor) * 0.5));
    if (guarding) {
      this.stats.stamina -= 4;
      dmgTaken = parried ? 0 : Math.max(1, Math.ceil(dmgTaken / 2));
      this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 2.2),
        parried ? 'PARRIED!' : 'BLOCKED', parried ? '#fde68a' : '#93c5fd');
      // Parry-stagger: turning a telegraphed blow aside breaks the
      // attacker's guard outright (combatDepth.ts guard-break reward).
      if (parried && attacker?.alive) {
        const broken = applyStagger(attacker.combat, COMBAT_TUNING.parryStagger, attacker.isBoss);
        if (broken !== 'none') {
          attacker.telegraphRing.visible = false;
          this.emitDamageNumber(
            attacker.position.clone().setY(attacker.position.y + 2.3),
            'GUARD BROKEN!', '#facc15');
        }
      }
    }
    if (this.armourGuardShield > 0) {
      const absorbed = Math.min(this.armourGuardShield, dmgTaken);
      this.armourGuardShield -= absorbed;
      dmgTaken -= absorbed;
      if (absorbed > 0) {
        this.emitDamageNumber(this.controller.position.clone().setY(this.controller.position.y + 2.2), `SHIELD -${absorbed}`, '#7dd3fc');
      }
    }
    this.stats.hp = Math.max(0, this.stats.hp - dmgTaken);
    if (guarding) this.triggerArmour('on-block');
    if (this.stats.hp > 0 && this.stats.hp <= this.stats.maxHp * 0.3) {
      this.triggerArmour('low-health');
    }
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
      this.callbacks.onCipherComms('REBIND', 'Emergency Rebind tether triggered — pulled you back to the plaza.');
    }
  }

  private awardXp(amount: number): void {
    const scavBonus = this.stats.unlockedSkills.includes('scavenger-instinct') ? 0.25 : 0;
    const scannerBonus = this.stats.equippedModules.includes('tactical-scanner') ? 0.2 : 0;
    if (this.stats.level >= ECONOMY.maxLevel) { this.stats.xp = 0; return; }
    this.stats.xp += Math.round(amount * (1 + scavBonus + scannerBonus));
    // Shared curve with the 3D game (game/economy.ts): 90 XP to level 2,
    // +18% per level, cap 20, 2 skill points and +4 max stamina per level.
    while (this.stats.level < ECONOMY.maxLevel
      && this.stats.xp >= xpForNextLevel(this.stats.level)) {
      this.stats.xp -= xpForNextLevel(this.stats.level);
      this.stats.level += 1;
      recordPortedEvent(browserStorage(), 'level-up', { level: this.stats.level });
      this.stats.skillPoints += ECONOMY.skillPointsPerLevel;
      this.stats.nextLevelXp = xpForNextLevel(this.stats.level);
      this.stats.maxHp += 15;
      this.stats.hp = this.stats.maxHp;
      this.stats.maxEnergy += 10;
      this.stats.energy = this.stats.maxEnergy;
      this.stats.maxStamina += ECONOMY.stamina.maxPerLevel;
      this.stats.stamina = this.stats.maxStamina;
      this.stats.attack += 3;
      this.stats.defense += 1;
      soundFX.playLevelUp();
      this.callbacks.onCipherComms(
        'REBIND',
        `Level Up! Reached Level ${this.stats.level} (+15 Max HP, +3 Attack, +${ECONOMY.skillPointsPerLevel} Skill Points).`,
      );
    }
    if (this.stats.level >= ECONOMY.maxLevel) this.stats.xp = 0;
  }

  private setFightCallout(text: string): void {
    this.fightState.calloutText = text;
    this.calloutTimer = 1.05;
  }

  private performFightAttack(
    who: 'p1' | 'p2',
    kind: 'light' | 'heavy' | 'lp' | 'mp' | 'hp' | 'lk' | 'mk' | 'hk' | 'special' | 'throw' | 'super' | 'launcher',
  ): void {
    if (this.playback) return; // watching a replay: nobody can attack
    const isP1 = who === 'p1';
    if (isP1) {
      const bit =
        kind === 'lp' || kind === 'lk' || kind === 'light'
          ? INPUT_BITS.light
          : kind === 'mp' || kind === 'hp' || kind === 'mk' || kind === 'hk' || kind === 'heavy'
            ? INPUT_BITS.heavy
            : INPUT_BITS[kind];
      this.recorder?.noteAction(bit);
    }
    if (isP1 && this.f1AttackTimer > 0) return;
    if (!isP1 && this.f2AttackTimer > 0) return;

    const attackerPos = isP1 ? this.fighter1Pos : this.fighter2Pos;
    const defenderPos = isP1 ? this.fighter2Pos : this.fighter1Pos;
    const facing = isP1 ? this.f1Facing : this.f2Facing;
    const domain = isP1 ? this.fightState.p1Domain : this.fightState.p2Domain;
    const currentEnergy = isP1 ? this.fightState.p1Energy : this.fightState.p2Energy;
    // Arena stat profile (fighterMode.ts): Korb lighter/faster, Sensei
    // heavier/slower, Ajaye/custom baseline — both sides, so a CPU Korb
    // or Sensei hits with their own profile too.
    const damageScale = fighterProfileFor(
      isP1 ? this.fightState.p1Id : this.fightState.p2Id).damageScale;
    const scaled = (dmg: number) => Math.max(1, Math.round(dmg * damageScale));

    const setMoveState = (move: FightMoveKind, timer: number, cast = 0) => {
      if (isP1) {
        this.f1FightMove = move;
        this.f1AttackTimer = timer;
        if (cast > 0) this.f1CastTimer = cast;
      } else {
        this.f2FightMove = move;
        this.f2AttackTimer = timer;
        if (cast > 0) this.f2CastTimer = cast;
      }
    };

    if (kind === 'super') {
      if (currentEnergy < 100) return;
      if (isP1) this.fightState.p1Energy = 0;
      else this.fightState.p2Energy = 0;
      setMoveState('super', 0.65, 0.55);

      soundFX.playSuper();
      this.hitStopTimer = 0.085;
      this.addScreenShake(0.42);
      this.setFightCallout(`${fighterProfileFor(isP1 ? this.fightState.p1Id : this.fightState.p2Id).superName.toUpperCase()}!`);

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
          damage: scaled(16),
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
      if (isP1) this.fightState.p1Energy -= 35;
      else this.fightState.p2Energy -= 35;
      setMoveState('special', 0.42, 0.35);

      soundFX.playSleeveCast(domain);
      this.setFightCallout(`${fighterProfileFor(isP1 ? this.fightState.p1Id : this.fightState.p2Id).specialName.toUpperCase()}!`);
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
        damage: scaled(20),
        domain,
        fromPlayer: false,
        owner: who,
      });
      this.callbacks.onFightingChange({ ...this.fightState });
      return;
    }

    if (kind === 'throw') {
      setMoveState('throw', 0.38);
      const dist = Math.abs(attackerPos.x - defenderPos.x);
      const heightDiff = Math.abs(attackerPos.y - defenderPos.y);
      if (dist <= 1.9 && heightDiff < 1.1) {
        soundFX.playThrow();
        this.setFightCallout('THROW! GUARD BROKEN');
        if (isP1) this.fighter2Vel.y = 4.6;
        else this.fighter1Vel.y = 4.6;
        this.applyFightDamage(isP1 ? 'p2' : 'p1', scaled(15), true, facing * 1.45);
      } else {
        soundFX.playMelee();
      }
      return;
    }

    if (kind === 'launcher') {
      setMoveState('hp', 0.44);
      soundFX.playHit(true);
      const dist = Math.abs(attackerPos.x - defenderPos.x);
      const heightDiff = Math.abs(attackerPos.y - defenderPos.y);
      if (dist <= 2.35 && heightDiff < 1.6) {
        this.setFightCallout('BREAKER SLAM!');
        if (isP1) this.fighter2Vel.y = 7.4;
        else this.fighter1Vel.y = 7.4;
        this.applyFightDamage(isP1 ? 'p2' : 'p1', scaled(14), true, facing * 0.9);
      }
      return;
    }

    // 6-button normals (mapping legacy 'light'/'heavy' -> 'lp'/'hp')
    const norm: 'lp' | 'mp' | 'hp' | 'lk' | 'mk' | 'hk' =
      kind === 'light' ? 'lp' : kind === 'heavy' ? 'hp' : kind;
    const isHeavy = norm === 'hp' || norm === 'hk';
    const isMed = norm === 'mp' || norm === 'mk';
    const isKick = norm === 'lk' || norm === 'mk' || norm === 'hk';
    const frameTime = isHeavy ? 0.39 : isMed ? 0.28 : 0.19;
    const reach = (isHeavy ? 2.45 : isMed ? 2.25 : 2.0) + (isKick ? 0.2 : 0);
    const rawNormalDmg = isHeavy ? (isKick ? 16 : 15) : isMed ? (isKick ? 11 : 10) : isKick ? 7 : 6;

    setMoveState(norm, frameTime);
    soundFX.playMelee();

    const dist = Math.abs(attackerPos.x - defenderPos.x);
    const heightDiff = Math.abs(attackerPos.y - defenderPos.y);

    if (dist <= reach && heightDiff < 1.55) {
      const defenderBlocking = isP1 ? this.f2Blocking : this.f1Blocking;
      const defenderAttacking = isP1 ? this.f2AttackTimer > 0.05 : this.f1AttackTimer > 0.05;
      const skillBonus = isP1 && this.stats.unlockedSkills.includes('critical-focus') ? 1.15 : 1;
      const baseDmg = Math.round(rawNormalDmg * skillBonus * damageScale);
      let dmg = defenderBlocking ? Math.max(2, Math.round(baseDmg * 0.22)) : baseDmg;

      if (!defenderBlocking && defenderAttacking) {
        dmg = Math.round(dmg * 1.25);
        this.setFightCallout('COUNTER HIT!');
      } else if (defenderBlocking && isHeavy) {
        this.setFightCallout('GUARD PRESSURE!');
      }

      this.applyFightDamage(isP1 ? 'p2' : 'p1', dmg, isHeavy, facing);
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

    // Ajaye never kills: every arena bout floors at the yield (hpFloor 1).
    const hpFloor = duelRulesFor(this.fightState.p2Id, this.fightState.vsMode, this.fightState.p1Id).hpFloor;
    if (target === 'p2') {
      this.fightState.p2Hp = Math.max(hpFloor, this.fightState.p2Hp - dmg);
      this.fightState.p1Energy = Math.min(100, this.fightState.p1Energy + 14);
      this.fightState.p2Energy = Math.min(100, this.fightState.p2Energy + 9);
      this.fightState.p1Combo += 1;
      if (this.recorder) this.recorder.bestCombo = Math.max(this.recorder.bestCombo, this.fightState.p1Combo);
      this.fightState.p2Combo = 0;
      this.f2HitFlash = 0.18;
      this.fighter2Vel.x += knockDir * (heavy ? 7.5 : 4.2);
      this.spawnSparks(this.fighter2Pos.clone().setY(this.fighter2Pos.y + 1.1), 0x22c55e, 12);
    } else {
      this.fightState.p1Hp = Math.max(hpFloor, this.fightState.p1Hp - dmg);
      this.fightState.p2Energy = Math.min(100, this.fightState.p2Energy + 14);
      this.fightState.p1Energy = Math.min(100, this.fightState.p1Energy + 9);
      this.fightState.p2Combo += 1;
      this.fightState.p1Combo = 0;
      this.f1HitFlash = 0.18;
      this.fighter1Vel.x += knockDir * (heavy ? 7.5 : 4.2);
      this.spawnSparks(this.fighter1Pos.clone().setY(this.fighter1Pos.y + 1.1), 0xf97316, 12);
    }

    if (this.fightState.vsMode === 'training') {
      if (this.fightState.p1Hp <= hpFloor) this.fightState.p1Hp = this.fightState.p1MaxHp;
      if (this.fightState.p2Hp <= hpFloor) this.fightState.p2Hp = this.fightState.p2MaxHp;
      this.callbacks.onFightingChange({ ...this.fightState });
      return;
    }

    if (this.fightState.p1Hp <= hpFloor || this.fightState.p2Hp <= hpFloor) {
      this.finishFightRound();
    } else {
      this.callbacks.onFightingChange({ ...this.fightState });
    }
  }

  private finishFightRound(): void {
    const token = this.matchToken;
    const isSenseiBout = this.fightState.p2Id === 'sensei'
      || isSenseiAjayePair(this.fightState.p1Id, this.fightState.p2Id);
    // Shared duel rules: Sensei first-to-3 clean touches, others first-to-2;
    // every round ends at the yield or on the timer — never a kill.
    const duelRules = duelRulesFor(this.fightState.p2Id, this.fightState.vsMode, this.fightState.p1Id);
    soundFX.playRoundChime();
    this.fightState.phase = 'round-over';
    const roundWinner = duelRoundWinner(this.fightState.p1Hp, this.fightState.p2Hp);
    if (roundWinner === 'p1') {
      this.fightState.p1Wins += 1;
      this.fightState.bannerText = isSenseiBout
        ? `CLEAN TOUCH — ${this.fightState.p1Name.toUpperCase()} ${this.fightState.p1Wins}–${this.fightState.p2Wins} · NONLETHAL, STOP AT THE YIELD`
        : `${this.fightState.p1Name.toUpperCase()} WINS ROUND ${this.fightState.round} — YIELD HONOURED`;
    } else if (roundWinner === 'p2') {
      this.fightState.p2Wins += 1;
      this.fightState.bannerText = isSenseiBout
        ? `CLEAN TOUCH — ${this.fightState.p2Name.toUpperCase()} ${this.fightState.p2Wins}–${this.fightState.p1Wins} · NONLETHAL, STOP AT THE YIELD`
        : `${this.fightState.p2Name.toUpperCase()} WINS ROUND ${this.fightState.round} — YIELD HONOURED`;
    } else {
      this.fightState.bannerText = isSenseiBout
        ? 'DOUBLE YIELD — NO TOUCH SCORED'
        : 'DOUBLE YIELD — NO ROUND SCORED';
    }
    this.callbacks.onFightingChange({ ...this.fightState });

    this.scheduleFightStep(() => {
      if (this.mode !== 'fighting') return;
      const outcome = duelMatchOutcome({
        p1Wins: this.fightState.p1Wins,
        p2Wins: this.fightState.p2Wins,
        round: this.fightState.round,
        rules: duelRules,
      });
      if (outcome.over && outcome.winner) {
        const winner: 'p1' | 'p2' | 'draw' = outcome.winner;
        if (
          this.fightState.vsMode === 'arcade' &&
          winner === 'p1' &&
          this.fightState.arcadeStage < ARCADE_LADDER_IDS.length
        ) {
          const nextStage = this.fightState.arcadeStage + 1;
          this.sealRecorder('p1');
          this.fightState.bannerText = `STAGE ${this.fightState.arcadeStage} CLEAR — NEXT CHALLENGER!`;
          this.callbacks.onFightingChange({ ...this.fightState });
          this.scheduleFightStep(() => {
            if (this.mode !== 'fighting') return;
            void this.startFightMatch(
              this.arcadeP1Config,
              ARCADE_LADDER_IDS[nextStage - 1],
              'arcade',
              this.fightState.stageId,
              nextStage,
            );
          }, 1500, token);
          return;
        }

        this.fightState.phase = 'match-over';
        this.fightState.winner = winner;
        this.sealRecorder(winner);
        // Morality: a CPU-duel win honouring the yield records the existing
        // 'spare-defeated' deed once per opponent (fighterMode.ts). Reload
        // first so pause-panel deeds are never clobbered.
        const moralityOutcome = duelMoralityOutcome({
          winner, vsMode: this.fightState.vsMode, opponentId: this.fightState.p2Id,
          p1Id: this.fightState.p1Id,
        });
        let moralityRecorded = false;
        if (moralityOutcome) {
          const storage = typeof localStorage !== 'undefined' ? localStorage : null;
          this.morality = loadMoralityState(storage);
          const deed = applyMoralityAction(this.morality, moralityOutcome.actionId, {
            instanceId: moralityOutcome.instanceId, at: Date.now(),
          });
          this.morality = deed.state;
          moralityRecorded = deed.ok;
          if (deed.ok) {
            this.persistMorality();
            this.restoreQuestBonusesAfterDeed();
          }
        }
        this.fightState.resultNote = duelResultNote({
          winner,
          opponentName: this.fightState.p2Name,
          moralityRecorded,
          moralityEligible: moralityOutcome !== null,
          p1Id: this.fightState.p1Id,
        });
        if (winner === 'draw') {
          this.fightState.bannerText = `DRAWN BOUT ${this.fightState.p1Wins}–${this.fightState.p2Wins} · NONLETHAL`;
        } else if (isSenseiBout) {
          if (winner === 'p1' && this.fightState.p2Id === 'sensei') {
            this.autoRecordDeed('sensei-yield-honoured', 'sensei-first');
          }
          const winnerName = winner === 'p1' ? this.fightState.p1Name : this.fightState.p2Name;
          this.fightState.bannerText = `${winnerName.toUpperCase()} WINS THE BOUT ${Math.max(this.fightState.p1Wins, this.fightState.p2Wins)}–${Math.min(this.fightState.p1Wins, this.fightState.p2Wins)} · FIRST TO 3, NONLETHAL`;
        } else if (this.fightState.vsMode === 'arcade' && winner === 'p1') {
          this.fightState.bannerText = `${this.fightState.p1Name.toUpperCase()} — ARCADE CHAMPION!`;
        } else {
          this.fightState.bannerText =
            winner === 'p1'
              ? `${this.fightState.p1Name.toUpperCase()} WINS THE DUEL ${this.fightState.p1Wins}–${this.fightState.p2Wins}!`
              : `${this.fightState.p2Name.toUpperCase()} WINS THE DUEL ${this.fightState.p2Wins}–${this.fightState.p1Wins}!`;
        }
        this.callbacks.onFightingChange({ ...this.fightState });
      } else {
        this.fightState.round += 1;
        this.fightState.p1Hp = this.fightState.p1MaxHp;
        this.fightState.p2Hp = this.fightOptions.p2MaxHp;
        this.fightState.timer = this.fightOptions.timerSeconds;
        this.fightState.p1Combo = 0;
        this.fightState.p2Combo = 0;
        this.fightState.phase = 'intro';
        this.fightState.bannerText = `ROUND ${this.fightState.round} — READY`;
        this.resetFightRoundPositions();
        soundFX.playRoundChime();
        this.callbacks.onFightingChange({ ...this.fightState });
        this.scheduleFightStep(() => {
          if (this.mode === 'fighting' && this.fightState.phase === 'intro') {
            this.fightState.phase = 'fight';
            this.fightState.bannerText = 'FIGHT!';
            this.callbacks.onFightingChange({ ...this.fightState });
            this.scheduleFightStep(() => {
              if (this.fightState.phase === 'fight') {
                this.fightState.bannerText = '';
                this.callbacks.onFightingChange({ ...this.fightState });
              }
            }, 850, token);
          }
        }, 1000, token);
      }
    }, 1800, token);
  }

  private emitMissions(): void {
    const missions = buildQuestChain({
      ...this.stats, ...stationProgress(this.liveStations),
    });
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
              : `Quest complete: ${mission.title}. Sector chain complete — every road held. Rebind stabilises; it does not fix.`,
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
    if (this.castCooldown > 0) this.castCooldown = Math.max(0, this.castCooldown - dt);
    this.stats.signatureCooldown = this.castCooldown;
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
    if (this.playerWeaponFireTimer > 0) this.playerWeaponFireTimer = Math.max(0, this.playerWeaponFireTimer - dt);
    if (this.storyComboTimer > 0) this.storyComboTimer = Math.max(0, this.storyComboTimer - dt);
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
    this.stats.energy = Math.min(this.stats.maxEnergy,
      this.stats.energy + dt * (9.5 * energyRegenMult + this.armourPassive.energyRegen));
    // Armour timers: heal-over-time, temp attack and speed burst expiry.
    if (this.armourHealUntilMs > Date.now() && this.stats.hp > 0) {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + this.armourHealRate * dt);
    }
    if (this.armourTempAttack > 0 && this.armourTempAttackUntilMs <= Date.now()) {
      this.stats.attack = Math.max(0, this.stats.attack - this.armourTempAttack);
      this.armourTempAttack = 0;
    }
    if (this.armourSpeedBurst > 0 && this.armourSpeedBurstUntilMs <= Date.now()) {
      this.armourSpeedBurst = 0;
      this.syncControllerSpeed();
    }

    const keyX = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
    const keyZ = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    // Guild owns physical gamepads while embedded: it forwards the
    // assigned pad per slot, so the local poller must not also drive
    // P1 (double-input). Guild P1 snapshot merges as an extra source.
    const gp = this.slotsState.gamepadOwner === 'guild'
      ? { ...this.gamepadFrame, moveX: 0, moveZ: 0, camX: 0, camY: 0,
          sprint: false, block: false }
      : this.gamepadFrame;
    const guildP1 = this.p1Smoother.sample(performance.now());
    const moveX = THREE.MathUtils.clamp(
      keyX + this.touchMove.x + gp.moveX + guildP1.axes.moveX, -1, 1);
    const moveZ = THREE.MathUtils.clamp(
      keyZ + this.touchMove.z + gp.moveZ - guildP1.axes.moveY, -1, 1);
    const touchMagnitude = Math.max(Math.hypot(this.touchMove.x, this.touchMove.z), Math.hypot(gp.moveX, gp.moveZ));
    const wantsSprint = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchSprint || gp.sprint || guildP1.buttons.sprint);

    if (this.keys['KeyQ']) this.controller.cameraYaw += dt * 2.2;
    if (this.keys['KeyC']) this.controller.cameraYaw -= dt * 2.2;
    if (Math.abs(gp.camX) > 0.05) {
      this.controller.cameraYaw -= gp.camX * dt * 2.5 * this.controller.cameraSensitivity;
    }
    if (Math.abs(gp.camY) > 0.05) {
      this.controller.cameraPitch = THREE.MathUtils.clamp(
        this.controller.cameraPitch + gp.camY * dt * 1.7 * this.controller.cameraSensitivity,
        -0.25,
        1.05,
      );
    }

    if (Math.abs(guildP1.axes.camX) > 0.05) {
      this.controller.cameraYaw -= guildP1.axes.camX * dt * 2.5
        * this.controller.cameraSensitivity;
    }
    if (Math.abs(guildP1.axes.camY) > 0.05) {
      this.controller.cameraPitch = THREE.MathUtils.clamp(
        this.controller.cameraPitch + guildP1.axes.camY * dt * 1.7
          * this.controller.cameraSensitivity, -0.25, 1.05);
    }
    for (const edge of padButtonEdges(guildP1, this.p1GuildPrevInput)) {
      if (edge === 'jump') this.jumpQueued = true;
      else if (edge === 'attack') this.triggerAction('melee');
      else if (edge === 'cast') this.triggerAction('cast');
      else if (edge === 'dash') this.triggerAction('dash');
      else if (edge === 'interact') this.triggerAction('interact');
      else if (edge === 'pause' || edge === 'start') {
        this.callbacks.onGamepadUiAction?.('pause');
      }
    }
    this.p1GuildPrevInput = guildP1;

    const prevPos = _vec3B.copy(this.controller.position);

    if (this.cheatFx.vehicleMode && !this.activeVehicle) {
      // CHEAT vehicle mode (achievement-unlocked, free-roam only):
      // labelled cheat toy driving with the normal move input.
      const cheatVeh = this.driveCheatVehicle(dt, { throttle: moveZ, steer: -moveX });
      if (cheatVeh) {
        this.controller.position.y = groundHeightAt(cheatVeh.x, cheatVeh.z) + 0.4;
        this.controller.cameraYaw = THREE.MathUtils.damp(
          this.controller.cameraYaw, cheatVeh.yaw + Math.PI, 2.8, dt);
      }
      this.jumpQueued = false;
      this.dropQueued = false;
      this.slideQueued = false;
      this.glideQueued = false;
    } else if (this.activeVehicle) {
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
      if (distSq > 140 * 140) {
        const d = Math.sqrt(distSq);
        v.position.x *= 140 / d;
        v.position.z *= 140 / d;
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
        resolveTerrainFloorY,
        this.world.colliders,
        142,
      );
      this.jumpQueued = false;
      this.dropQueued = false;
      this.slideQueued = false;
      this.glideQueued = false;
    }

    // Terrain Water & Lava Physics (terrainWaterLava.ts): Tide Lake slows
    // & supports swimming without harm; Ember Caldera scorches on contact.
    const terrainSample = terrainSurfaceAt(this.controller.position.x, this.controller.position.z);
    const activeSlow = this.activeVehicle ? 1 : terrainSample.slowFactor;
    if (activeSlow !== this.terrainSpeedFactor) {
      this.terrainSpeedFactor = activeSlow;
      this.syncControllerSpeed();
    }
    this.stats.terrainSurfaceLabel =
      terrainSample.kind === 'water'
        ? (terrainSample.swimmable ? 'Tide Lake · Swimming' : 'Tide Lake · Shallow')
        : terrainSample.kind === 'lava'
          ? 'Ember Caldera · Lava Hazard'
          : null;
    if (terrainSample.kind !== 'land' && terrainSample.bodyId !== this.lastTerrainBodyId) {
      this.lastTerrainBodyId = terrainSample.bodyId;
      this.callbacks.onCipherComms(
        'REBIND',
        terrainSample.kind === 'lava'
          ? 'Warning: Ember Caldera molten crust — severe heat hazard!'
          : terrainSample.swimmable
            ? 'Entered Tide Lake deep water — swimming.'
            : 'Wading into Tide Lake shallows.',
      );
    } else if (terrainSample.kind === 'land') {
      this.lastTerrainBodyId = null;
    }
    if (terrainSample.kind === 'lava' && terrainSample.damagePerSecond > 0 && !this.activeVehicle) {
      const fireResist = this.stats.activeDomain === 'fire' ? 0.45 : 0;
      const heatResist = Math.min(0.65, this.armourExploration.heatResist || 0);
      const effectiveDps = terrainSample.damagePerSecond * (1 - Math.max(fireResist, heatResist));
      this.terrainHazardCarry += effectiveDps * dt;
      if (this.terrainHazardCarry >= 1) {
        const dmg = Math.floor(this.terrainHazardCarry);
        this.terrainHazardCarry -= dmg;
        this.stats.hp = Math.max(0, this.stats.hp - dmg);
        this.spawnSparks(this.controller.position.clone().setY(this.controller.position.y + 0.35), 0xf97316, 4);
        if (this.stats.hp <= 0) {
          this.exitVehicle();
          this.stats.hp = this.stats.maxHp;
          this.stats.stamina = this.stats.maxStamina;
          this.heatScore = 0;
          this.stats.wantedLevel = 0;
          this.controller.reset(0, 0, 16, Math.PI);
          this.callbacks.onCipherComms('REBIND', 'Emergency Rebind tether triggered — pulled you clear of Ember Caldera.');
        }
      }
    } else {
      this.terrainHazardCarry = 0;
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
        // CHEAT infinite glide/sprint stamina (free-roam, achievement-unlocked).
        (this.controller.isGliding && !this.cheatFx.infiniteGlideStamina)
        && !(wantsSprint && this.cheatFx.infiniteSprintStamina
          && !this.controller.isGliding && !this.controller.gluedToWall
          && !this.controller.isClimbing));

    if (isDrainingStamina) {
      const drainRate = (this.controller.isGliding
        ? ECONOMY.stamina.glidePerSecond : ECONOMY.stamina.sprintPerSecond) * aeroMult;
      this.stats.stamina = Math.max(0, this.stats.stamina - drainRate * dt);
    } else {
      const regenBase = this.controller.isGrounded || this.activeVehicle
        ? ECONOMY.stamina.regenPerSecond : ECONOMY.stamina.airRegenPerSecond;
      const sanctuaryMult = this.stats.zoneId === 'sanctuary'
        ? ECONOMY.stamina.sanctuaryRegenMultiplier : 1.0;
      this.stats.stamina = Math.min(this.stats.maxStamina, this.stats.stamina + regenBase * sanctuaryMult * survivalDebuffs(this.survival).staminaRegenMultiplier * dt);
    }

    // Hunger, thirst and scent (survival.ts, shared with the 3D game).
    // Sanctuary is safe ground; sprinting/fighting depletes faster and
    // smells stronger. Debuffs floor HP at 1 — they weaken, never kill.
    this.survivalActivity = this.recentShotTimer > 0 || horizSpeed > 6.5
      ? 1 : horizSpeed > 0.6 ? 0.35 : 0;
    const survivalWind = windAt(this.survival.elapsed, this.weather);
    tickFieldTools(this.stats.fieldTools, dt);
    tickGathering(this.stats.gathering, dt);
    const survivalDebuff = tickSurvival(this.survival, dt, {
      activity: this.survivalActivity,
      weather: this.weather,
      safe: this.stats.zoneId === 'sanctuary',
      wind: survivalWind,
    });
    if (survivalDebuff.label !== this.survivalDebuffLabel) {
      if (['Starving', 'Dehydrated', 'Very hungry', 'Very thirsty']
        .includes(survivalDebuff.label)) {
        this.callbacks.onCipherComms('REBIND',
          `${survivalDebuff.label} — eat [7] or drink [8] before the road takes more from you.`);
      }
      this.survivalDebuffLabel = survivalDebuff.label;
      this.syncControllerSpeed();
    }
    if (survivalDebuff.hpDrainPerSecond > 0) {
      this.stats.hp = Math.max(1, this.stats.hp - survivalDebuff.hpDrainPerSecond * dt);
    }
    this.scentEmitTimer -= dt;
    if (this.stats.zoneId !== 'sanctuary') {
      const moved = this.lastScentPoint
        ? Math.hypot(this.controller.position.x - this.lastScentPoint.x,
          this.controller.position.z - this.lastScentPoint.z)
        : Infinity;
      if (moved >= 2.4 || this.scentEmitTimer <= 0) {
        emitScentTrail(this.survival, this.controller.position, this.survivalActivity);
        this.lastScentPoint = {
          x: this.controller.position.x, z: this.controller.position.z,
        };
        this.scentEmitTimer = 1.5;
      }
    }
    this.syncSurvivalStats();
    this.syncSurvivalMarkers();
    this.syncGatheringMarkers();
    this.syncSpokeCaravans(dt, elapsed);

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

    // Disaster harm + crosswind push (active + unsheltered only; the
    // watch/warning phases are the player's chance to reach cover).
    const disasterNow = this.getDisaster();
    if (disasterNow.damagePerSecond > 0 && currentZone !== 'sanctuary') {
      const resist = Math.min(0.75, Math.max(
        this.armourExploration.weatherResist || 0,
        this.armourExploration.coldResist || 0,
        this.armourExploration.heatResist || 0));
      this.disasterDamageCarry += cappedDisasterDamagePerSecond(disasterNow.damagePerSecond) * (1 - resist) * dt;
      if (this.disasterDamageCarry >= 1) {
        const damage = Math.floor(this.disasterDamageCarry);
        this.disasterDamageCarry -= damage;
        this.stats.hp = Math.max(1, this.stats.hp - damage);
        this.callbacks.onCipherComms('REBIND', `${disasterNow.label} harm — seek shelter!`);
      }
    } else this.disasterDamageCarry = 0;
    if (disasterNow.push > 0 && !this.mountedMount) {
      const drift = this.atmospherePlan?.particles.leaves;
      const dx = drift?.driftX ?? 1;
      const dz = drift?.driftZ ?? 0;
      const len = Math.hypot(dx, dz) || 1;
      this.controller.position.x += (dx / len) * disasterNow.push * dt;
      this.controller.position.z += (dz / len) * disasterNow.push * dt;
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

      // Natural disasters: exposed players accumulate contamination;
      // shelter (sanctuary/cover) negates it entirely.
      const disaster = this.getDisaster();
      if (disaster.contaminationPerSecond > 0) {
        hazardRate += disaster.contaminationPerSecond;
        candidateDisease = disaster.kind === 'blizzard' || disaster.kind === 'acid-rain'
          ? 'chill-fever' : 'ash-rot';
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
          this.callbacks.onCipherComms('REBIND', `Bio-Alert: Contracted ${dInfo.name}! (${dInfo.effect})`);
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
        this.callbacks.onCipherComms('REBIND', 'Wall-run & climb mastery unlocked. Keep moving toward the Tower.');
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

      const groundY = resolveTerrainFloorY(this.controller.position.x, this.controller.position.z);
      this.playerShadow.position.set(this.controller.position.x, groundY + 0.03, this.controller.position.z);
      if (this.armourLantern && this.armourLantern.intensity > 0) {
        this.armourLantern.position.set(
          this.controller.position.x,
          this.controller.position.y + 1.6,
          this.controller.position.z,
        );
      }
      const heightGap = Math.max(0, this.controller.position.y - groundY);
      const shadowScale = Math.max(0.35, 1 - heightGap * 0.18);
      this.playerShadow.scale.setScalar(shadowScale);

      const weaponPath = this.playerConfig.weaponModel || 'none';
      const activeComboStyle: 'unarmed' | 'katana' | 'bo-staff' | 'blunt-maul' | 'gun' =
        this.playerWeaponFireTimer > 0
          ? 'gun'
          : weaponPath === 'procedural:katana'
            ? 'katana'
            : weaponPath === 'procedural:bo-staff'
              ? 'bo-staff'
              : weaponPath === 'procedural:blunt-maul'
                ? 'blunt-maul'
                : this.playerAttackTimer > 0
                  ? 'unarmed'
                  : weaponPath !== 'none'
                    ? 'gun'
                    : 'unarmed';
      animateCharacterRig(
        this.playerRig,
        {
          speed: horizSpeed,
          isGrounded: this.controller.isGrounded,
          isWallRunning: this.controller.gluedToWall,
          isClimbing: this.controller.isClimbing,
          isLedgeHanging: this.controller.isLedgeHanging,
          isGliding: this.controller.isGliding,
          isSliding: this.controller.isSliding,
          isVaulting: this.controller.vaultTimer > 0,
          isSprinting: wantsSprint && horizSpeed > 1.2,
          isRiding: Boolean(this.mountedMount),
          isSeated: Boolean(this.activeVehicle),
          isSwimming: terrainSample.swimmable && !this.activeVehicle
            && !this.mountedMount,
          verticalSpeed: this.controller.velocity.y,
          wallSide: this.controller.wallSide,
          attackTimer: this.playerAttackTimer,
          castTimer: this.playerCastTimer,
          comboStep: this.storyComboStep,
          comboStyle: activeComboStyle,
          isBlocking: Boolean(this.keys['Semicolon'] || this.touchBlock || gp.block),
          hitFlashTimer: this.playerHitFlash,
          elapsed,
          reducedMotion: this.atmosphereReducedMotion,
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

    this.cipherCompanionOrb.visible = this.mode === 'story' && this.stats.towerStabilized;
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
        this.awardXp(10);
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
    const playerInSafeZone = this.updateSafeZone(dt);
    // Autonomous World AI Handler (Wildlife, Story-Reactive NPCs, Patrol Vehicles & Hostiles)
    const aiCtx = {
      playerInSafeZone,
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
      colliders: this.world.colliders,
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
      onPlayerDamage: (amount: number, isBoss: boolean, attacker?: WorldHandles['enemies'][number]) => {
        this.applyPlayerDamage(amount, isBoss, attacker);
      },
      onEnemyTelegraph: (enemy: WorldHandles['enemies'][number], kind: 'melee' | 'ranged') => {
        // Shape + text, never colour alone: "!" plus what is coming, so
        // guard/parry/dodge timing is readable for every player.
        this.emitDamageNumber(
          enemy.position.clone().setY(enemy.position.y + (enemy.isBoss ? 3.9 : 2.6)),
          kind === 'melee' ? '! STRIKE' : '! SHOT', '#facc15');
        soundFX.playCipherBlip();
      },
      onEnemyBurn: (enemy: WorldHandles['enemies'][number], damage: number) => {
        if (enemy.alive) {
          this.damageEnemy(enemy, damage, 0xf97316, false, { isBurn: true });
        }
      },
      partyOrders: Object.fromEntries(this.party.members.map((m) => [m.id, { command: m.command, slot: m.slot }])),
      playerYaw: this.controller.yaw,
      scent: {
        // Quiet Soles: scent-masked footwear lowers what enemies read.
        strength: scentStrengthAfterNoise(
          playerScentStrength(this.survival, this.survivalActivity),
          this.armourAbilityList),
        trail: this.survival.trail,
        wind: windAt(this.survival.elapsed, this.weather),
        weather: this.weather,
      },
      playerSpeed: this.activeVehicle
        ? Math.abs(this.activeVehicle.speed)
        : Math.hypot(this.controller.velocity.x, this.controller.velocity.z),
      difficulty: this.difficulty,
      hour: this.atmospherePlan?.hour ?? 12,
      reducedMotion: this.atmosphereReducedMotion,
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
    this.updateKorb(dt, elapsed);
    this.updateSectorActors(dt, elapsed);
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
      nextPrompt = { type: 'cipher', label: this.stats.towerStabilized ? '[E] Open Cipher Terminal' : '[E] Dormant Terminal (Cipher after first tower)' };
    } else if (distTower < 5.5) {
      nextPrompt = {
        type: 'tower',
        label: this.stats.towerStabilized ? '[E] Inspect Stabilised Tower' : '[E] Stabilise Rebind Tower 01',
      };
    }

    if (!nextPrompt.type) {
      const hearthBuilding = usableCookingStation(
        this.world.blueprint.enterableBuildings,
        this.controller.position.x, this.controller.position.z);
      if (hearthBuilding) {
        nextPrompt = {
          type: 'cooking',
          targetId: hearthBuilding.cookingStation!.id,
          label: hearthView(hearthBuilding, this.stats.fieldTools).label,
        };
      }
    }
    if (!nextPrompt.type) {
      const forgeBuilding = usableWorkbenchStation(
        this.world.blueprint.enterableBuildings,
        this.controller.position.x, this.controller.position.z);
      if (forgeBuilding) {
        nextPrompt = {
          type: 'workbench',
          targetId: forgeBuilding.workbenchStation!.id,
          label: workbenchView(forgeBuilding, this.stats.materials).label,
        };
      }
    }
    if (!nextPrompt.type) {
      const infirmaryBuilding = usableTreatmentStation(
        this.world.blueprint.enterableBuildings,
        this.controller.position.x, this.controller.position.z);
      if (infirmaryBuilding) {
        nextPrompt = {
          type: 'treatment',
          targetId: infirmaryBuilding.treatmentStation!.id,
          label: treatmentView(infirmaryBuilding, this.stats).label,
        };
      }
    }
    if (!nextPrompt.type) {
      const archiveBuilding = usableReadingStation(
        this.world.blueprint.enterableBuildings,
        this.controller.position.x, this.controller.position.z);
      if (archiveBuilding) {
        nextPrompt = {
          type: 'archive',
          targetId: archiveBuilding.readingStation!.id,
          label: archiveView(archiveBuilding, this.archiveCodexIndex).label,
        };
      }
    }
    if (!nextPrompt.type) {
      const lodgeBuilding = usableNoticeStation(
        this.world.blueprint.enterableBuildings,
        this.controller.position.x, this.controller.position.z);
      if (lodgeBuilding) {
        nextPrompt = {
          type: 'lodge',
          targetId: lodgeBuilding.noticeStation!.id,
          label: lodgeNoticeView(lodgeBuilding, this.lodgeNoticeIndex).label,
        };
      }
    }
    if (!nextPrompt.type) {
      const atelierBuilding = usableFittingStation(
        this.world.blueprint.enterableBuildings,
        this.controller.position.x, this.controller.position.z);
      if (atelierBuilding) {
        nextPrompt = {
          type: 'atelier',
          targetId: atelierBuilding.fittingStation!.id,
          label: atelierFittingView(atelierBuilding, this.armourState).label,
        };
      }
    }
    if (!nextPrompt.type) {
      const stableBuilding = usableMountStation(
        this.world.blueprint.enterableBuildings,
        this.controller.position.x, this.controller.position.z);
      if (stableBuilding) {
        nextPrompt = {
          type: 'stable',
          targetId: stableBuilding.mountStation!.id,
          label: stableMountView(stableBuilding, this.stableMountSnapshot()).label,
        };
      }
    }
    if (!nextPrompt.type) {
      const houseBuilding = usableHouseholdStation(
        this.world.blueprint.enterableBuildings,
        this.controller.position.x, this.controller.position.z);
      if (houseBuilding) {
        nextPrompt = {
          type: 'house',
          targetId: houseBuilding.householdStation!.id,
          // Generic label: the App owns home-base state, so the
          // per-frame prompt does not re-read its save slot; [E]
          // reads it once via loadHomeBase().
          label: '[E] Household Ledger — check your home base '
            + '(placed pieces + claimed plot; manage it in Home Base)',
        };
      }
    }
    if (!nextPrompt.type) {
      const shopBuilding = usableCounterStation(
        this.world.blueprint.enterableBuildings,
        this.controller.position.x, this.controller.position.z);
      if (shopBuilding) {
        nextPrompt = {
          type: 'shop',
          targetId: shopBuilding.counterStation!.id,
          label: shopCounterView(shopBuilding, {
            shards: this.stats.coins,
            ownedUpgradeIds: this.stats.ownedUpgrades,
          }).label,
        };
      }
    }
    if (!nextPrompt.type) {
      const towerStation = this.usableTowerStaging();
      if (towerStation) {
        nextPrompt = {
          type: towerStation.level === 0 ? 'tower-staging' : 'tower-landing',
          targetId: towerStation.station.id,
          label: towerStationPromptLabel(
            towerStation.tower, towerStation.level),
        };
      }
    }
    if (!nextPrompt.type) {
      const downed = [
        ...(this.korbSnapshot()
          ? [{ id: 'korb', name: 'Korb', ...this.korbSnapshot()! }] : []),
        ...this.sectorActorSnapshots(),
      ].find((c) => c.downed && Math.hypot(
        this.controller.position.x - c.x,
        this.controller.position.z - c.z) < 3.2);
      if (downed) {
        nextPrompt = {
          type: 'companion', targetId: downed.id,
          label: `[E] Revive ${downed.name} (downed, nonlethal)`,
        };
      }
    }
    if (!nextPrompt.type) {
      const station = this.stationActionHere();
      if (station) {
        nextPrompt = {
          type: 'station',
          targetId: station.kind === 'cache' ? station.cache.id
            : station.kind === 'shop-keeper' ? station.shop.id
              : station.switchId,
          label: station.label,
        };
      }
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
      const node = nearestGatherNode(
        this.stats.gathering, this.controller.position, SURVIVAL_BOUNDS);
      if (node) {
        nextPrompt = {
          type: 'gathering',
          targetId: node.id,
          label: node.cooldownSeconds > 0
            ? `${node.label} — ${node.kind === 'dig-spot' ? 'hole refilling' : 'recovering'} (${Math.ceil(node.cooldownSeconds)}s)`
            : node.kind === 'garden-plot'
              ? node.plotStage === 'ready'
                ? `[E] Harvest ${node.plotCrop?.name ?? 'crop'} — ${node.label}`
                : node.plotStage && node.plotStage !== 'empty'
                  ? `${node.plotCrop?.name ?? 'Crop'} ${node.plotStage} (${Math.ceil(node.plotSecondsLeft ?? 0)}s) — ${node.label}`
                  : `[E] Plant seed — ${node.label} (hoe + seed; buy seed in the shop [B])`
              : node.kind === 'dig-spot'
                ? `[E] Dig — ${node.label} (marked spot only; hole refills)`
                : `[E] Gather — ${node.label}`,
        };
      }
    }
    if (!nextPrompt.type) {
      const source = nearestSurvivalSource(
        this.survival, this.controller.position, SURVIVAL_BOUNDS);
      if (source) {
        nextPrompt = {
          type: 'survival',
          targetId: source.id,
          label: source.cooldownSeconds > 0
            ? `${source.label} — ${source.kind === 'forage' ? 'regrowing' : 'settling'} (${Math.ceil(source.cooldownSeconds)}s)`
            : source.kind === 'forage'
              ? `[E] Forage — ${source.label}`
              : source.kind === 'well'
                ? `[E] Drink & refill — ${source.label} (wells are for drinking; fish at a pond/spring)`
                : `[E] Drink & refill · [0] Fish with ${bestRod(this.stats.fieldTools)?.name ?? 'a rod (buy one in the shop [B])'} — ${source.label}`,
        };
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
      const car = nearestCaravanEntity(
        this.caravanSnapshot, this.controller.position, CARAVAN_AID_RADIUS_METRES,
      );
      if (car) {
        const capSpoke = car.spoke[0].toUpperCase() + car.spoke.slice(1);
        nextPrompt = {
          type: 'caravan',
          targetId: car.spoke,
          label: car.state === 'arrived'
            ? `[E] Record ${capSpoke} caravan aid (${car.crates} crates)`
            : `[E] Inspect ${capSpoke} relief caravan`,
        };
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
    // Tower-shaft camera (towerCamera.ts): inside a shaft the generic
    // min-distance camera clipped through ring walls/slabs; the shaft
    // resolver caps distance, pulls in and swings around the core.
    const shaftTower = towerShaftAt(
      this.world.blueprint.towers, this.controller.position);
    const shaftLocal = shaftTower ? this.shaftCollidersFor(shaftTower) : null;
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
      // Same collision rule as third-person: indoors the 2.5D camera
      // pulls under the roof instead of clipping through it. In a
      // tower shaft it settles tight over-shoulder (shaft resolver).
      const topHead = {
        x: this.controller.position.x,
        y: this.controller.position.y + 1.0,
        z: this.controller.position.z,
      };
      const safeTop = shaftLocal
        ? resolveShaftCamera(topHead,
          { x: targetX, y: targetY, z: targetZ }, shaftLocal).position
        : collideCamera(topHead,
          { x: targetX, y: targetY, z: targetZ }, this.world.colliders,
          { margin: 0.4, minDistance: 2.2 });
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, safeTop.x, 8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, safeTop.y, 8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, safeTop.z, 8, dt);
      if (shaftLocal) {
        // Damping must not carry the camera through a slab/wall.
        const fixed = resolveShaftCamera(
          topHead, this.camera.position, shaftLocal,
          { pullInOnly: true }).position;
        this.camera.position.set(fixed.x, fixed.y, fixed.z);
      }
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
      // Camera collision (combatDepth.ts): pull in toward the head so the
      // view never clips through interior/building walls. Damping then
      // smooths the pull-in and the release back out.
      const head = {
        x: this.controller.position.x,
        y: this.controller.position.y + 1.32 + seatLift,
        z: this.controller.position.z,
      };
      const desiredCam = { x: camX, y: Math.max(minGround, camY), z: camZ };
      const safeCam = shaftLocal
        ? resolveShaftCamera(head, desiredCam, shaftLocal).position
        : collideCamera(head, desiredCam, this.world.colliders);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, safeCam.x, 12, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, safeCam.y, 12, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, safeCam.z, 12, dt);
      if (shaftLocal) {
        // Re-collide the damped pose (pull-in only): corner-cutting
        // through ring-wall/floor segments is undone every frame.
        const fixed = resolveShaftCamera(
          head, this.camera.position, shaftLocal,
          { pullInOnly: true }).position;
        this.camera.position.set(fixed.x, fixed.y, fixed.z);
      }

      _camTarget.set(
        this.controller.position.x,
        this.controller.position.y + 1.32 + seatLift,
        this.controller.position.z,
      );
      this.camera.lookAt(_camTarget);
    }

    this.updateGuests(dt, elapsed);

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
        npcs: [
          ...(this.korbSnapshot() ? [{
            x: this.korbSnapshot()!.x, z: this.korbSnapshot()!.z,
            role: 'scout' as const, id: 'korb',
            name: this.korbSnapshot()!.downed ? 'Korb (down)' : 'Korb',
            activity: 'companion', clockLabel: '', downed: this.korbSnapshot()!.downed,
          }] : []),
          ...this.sectorActorSnapshots().map((snap) => ({
            x: snap.x, z: snap.z, role: 'scout' as const, id: snap.id,
            name: snap.downed ? `${snap.name} (down)` : snap.name,
            activity: 'companion', clockLabel: '', downed: snap.downed,
          })),
          ...this.world.npcs.map((n) => {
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
        ],
        wildlife: this.world.wildlife.map((w) => ({
          x: w.position.x,
          z: w.position.z,
          kind: w.kind,
          region: w.region,
          variantId: w.variantId,
          state: w.state,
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
        | ((Math.min(5, Math.max(1, this.fightState.round)) - 1) << 9),
      ]);
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    if (this.f1AttackTimer > 0) this.f1AttackTimer -= dt;
    if (this.f1AttackTimer <= 0) this.f1FightMove = null;
    if (this.f2AttackTimer > 0) this.f2AttackTimer -= dt;
    if (this.f2AttackTimer <= 0) this.f2FightMove = null;
    if (this.f1CastTimer > 0) this.f1CastTimer -= dt;
    if (this.f2CastTimer > 0) this.f2CastTimer -= dt;
    if (this.f1HitFlash > 0) this.f1HitFlash -= dt;
    if (this.f2HitFlash > 0) this.f2HitFlash -= dt;
    if (this.f1DashTimer > 0) this.f1DashTimer -= dt;
    if (this.f2DashTimer > 0) this.f2DashTimer -= dt;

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
          this.fightState.p1Hp = Math.min(this.fightState.p1MaxHp, this.fightState.p1Hp + dt * 35);
          this.fightState.p2Hp = Math.min(this.fightState.p2MaxHp, this.fightState.p2Hp + dt * 35);
          this.fightState.p1Energy = Math.min(100, this.fightState.p1Energy + dt * 28);
          this.fightState.p2Energy = Math.min(100, this.fightState.p2Energy + dt * 28);
          if (this.fightState.p2Hp >= this.fightState.p2MaxHp - 1) this.fightState.p1Combo = 0;
        }
      }

      const isLocal2P = this.fightState.vsMode === 'local-2p';
      const gp = this.gamepadFrame;
      const keyDir =
        (this.keys['KeyD'] || (!isLocal2P && this.keys['ArrowRight']) ? 1 : 0) -
        (this.keys['KeyA'] || (!isLocal2P && this.keys['ArrowLeft']) ? 1 : 0);
      const gpMoveX = Math.abs(gp.moveX) >= 0.25 ? gp.moveX : 0;
      const p1Dir = keyDir !== 0 ? keyDir
        : gpMoveX !== 0 ? gpMoveX
          : Math.abs(this.touchMove.x) < 0.3 ? 0 : this.touchMove.x;
      this.f1Blocking = Boolean(
        this.keys['KeyS'] || (!isLocal2P && this.keys['ArrowDown']) || this.touchBlock || this.touchMove.z > 0.55 || gp.block || gp.crouch,
      );
      this.f1Crouching = this.f1Blocking && this.fighter1Pos.y <= 0.05;
      const p1SpeedScale = fighterProfileFor(this.fightState.p1Id).speedScale;
      const p1Speed = (this.f1Blocking ? 2.2 : (this.keys['ShiftLeft'] || this.touchSprint || gp.sprint) ? 10.2 : 6.4) * p1SpeedScale;
      if (this.f1DashTimer > 0) {
        this.fighter1Vel.x = THREE.MathUtils.damp(this.fighter1Vel.x, Math.sign(this.fighter1Vel.x || this.f1Facing) * 11, 6, dt);
      } else {
        this.fighter1Vel.x = THREE.MathUtils.damp(this.fighter1Vel.x, p1Dir * p1Speed, 14, dt);
      }

      if (isLocal2P) {
        const p2Dir = (this.keys['ArrowRight'] ? 1 : 0) - (this.keys['ArrowLeft'] ? 1 : 0);
        this.f2Blocking = Boolean(this.keys['ArrowDown']);
        this.f2Crouching = this.f2Blocking && this.fighter2Pos.y <= 0.05;
        const p2Speed = (this.f2Blocking ? 2.2 : 6.4) * fighterProfileFor(this.fightState.p2Id).speedScale;
        this.fighter2Vel.x = THREE.MathUtils.damp(this.fighter2Vel.x, p2Dir * p2Speed, 14, dt);
      } else if (isTraining) {
        this.f2Blocking = false;
        this.f2Crouching = false;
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
          } else if (dist < 2.35) {
            const r = this.fightRng();
            if (r < 0.16) this.f2AiAction = 'lp';
            else if (r < 0.30) this.f2AiAction = 'lk';
            else if (r < 0.43) this.f2AiAction = 'mp';
            else if (r < 0.54) this.f2AiAction = 'mk';
            else if (r < 0.64) this.f2AiAction = 'hp';
            else if (r < 0.72) this.f2AiAction = 'hk';
            else if (r < 0.86) this.f2AiAction = 'block';
            else this.f2AiAction = 'retreat';
          } else {
            this.f2AiAction = 'approach';
          }
        }

        this.f2Blocking = this.f2AiAction === 'block';
        this.f2Crouching = this.f2Blocking && this.fighter2Pos.y <= 0.05;
        let p2DesiredVx = 0;
        if (this.f2AiAction === 'approach') p2DesiredVx = Math.sign(dx) * (5.2 + stageAggro * 12);
        else if (this.f2AiAction === 'retreat') p2DesiredVx = -Math.sign(dx) * 4.5;
        else if (
          this.f2AiAction === 'lp' ||
          this.f2AiAction === 'mp' ||
          this.f2AiAction === 'hp' ||
          this.f2AiAction === 'lk' ||
          this.f2AiAction === 'mk' ||
          this.f2AiAction === 'hk' ||
          this.f2AiAction === 'special' ||
          this.f2AiAction === 'throw' ||
          this.f2AiAction === 'super'
        ) {
          this.performFightAttack('p2', this.f2AiAction);
        }

        this.fighter2Vel.x = THREE.MathUtils.damp(this.fighter2Vel.x, p2DesiredVx, 12, dt);
      }
    } else {
      this.f1Crouching = false;
      this.f2Crouching = false;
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
        isCrouching: this.f1Crouching,
        verticalSpeed: this.fighter1Vel.y,
        fightMove: this.f1AttackTimer > 0 ? this.f1FightMove : null,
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
        isCrouching: this.f2Crouching,
        verticalSpeed: this.fighter2Vel.y,
        fightMove: this.f2AttackTimer > 0 ? this.f2FightMove : null,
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
          if (p.hitEnemyIds?.has(enemy.id)) continue;
          const dist = enemy.position.clone().setY(enemy.position.y + 0.9).distanceTo(p.mesh.position);
          if (dist < (enemy.isBoss ? 1.85 : 1.3)) {
            if (p.signature) {
              const vlen = Math.hypot(p.velocity.x, p.velocity.z) || 1;
              this.applySignatureHit(
                enemy, p.signature, p.damage, p.velocity.x / vlen, p.velocity.z / vlen);
            } else {
              this.damageEnemy(enemy, p.damage, DOMAINS[p.domain].hex);
            }
            if (p.signature?.piercing) {
              p.hitEnemyIds?.add(enemy.id);
              continue; // lance carries on through the next threat
            }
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
    this.world.updateTerrain(elapsed, this.atmosphereReducedMotion);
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
      // Cipher's hologram appears only after the first tower is stabilised;
      // before that the terminal pedestal/ring sit dormant.
      if (cNpc.children[1]) cNpc.children[1].visible = this.stats.towerStabilized;
      if (cNpc.children[2]) cNpc.children[2].visible = this.stats.towerStabilized;
      const orb = cNpc.children[2];
      if (orb) {
        orb.position.y = 1.85 + Math.sin(elapsed * 2.5) * 0.1;
      }
    }

    // Shared atmosphere: living clock (presets pin the hour), blended
    // fronts, Blueprint A region flavour from the prototype zone unless
    // the host locked a region, disaster machine + ambience at ~1Hz.
    this.atmosphereElapsed += dt;
    if (!this.atmosphereRegionLocked) {
      const playerDist = Math.hypot(this.controller.position.x, this.controller.position.z);
      // Spirit convergence spoke (round 28): the centre disc where the
      // spoke roads meet reports 'spirit' -- motes, thin luminous fog,
      // violet horizon, Spirit lighting rig. Atmosphere only: zoneId,
      // domains and saves are untouched, Dark stays Kael-only, Cipher
      // Ajaye-only, and a host-locked region still wins over this.
      if (spiritConvergenceAt(this.controller.position.x, this.controller.position.z)) {
        this.atmosphereRegion = 'spirit';
      } else if (playerDist > 42 && this.world?.blueprint) {
        this.atmosphereRegion = this.world.blueprint.regionAt(this.controller.position.x, this.controller.position.z) ?? 'centre';
      } else {
        this.atmosphereRegion = this.stats.zoneId === 'ashlands' ? 'fire'
          : this.stats.zoneId === 'hydro-basin' ? 'water'
          : this.stats.zoneId === 'tower-sector' ? 'dark'
          : this.stats.zoneId === 'corridor' ? 'wind' : 'centre';
      }
    }
    this.announceDisasterEvents(advanceDisaster(this.disasterState, dt, {
      elapsedSeconds: this.atmosphereElapsed, region: this.atmosphereRegion }));
    const pinnedHour = this.atmosphere === 'daylight' ? 10
      : this.atmosphere === 'dusk' ? 18.7
      : this.atmosphere === 'cipher-night' ? 23 : null;
    // Front travel: ~45 s for a front to cross the whole disc.
    if (this.weatherFront.progress < 1) {
      this.weatherFront.progress = Math.min(
        1, this.weatherFront.progress + dt / 45);
    }
    const regionalWeather = regionWeatherAt({
      previousKind: this.weatherFront.previous, nextKind: this.weather,
      origin: this.weatherFront.origin, region: this.atmosphereRegion,
      progress: this.weatherFront.progress,
    });
    const target = atmosphereAt({
      hour: pinnedHour ?? hourAt(this.atmosphereElapsed),
      weather: regionalWeather.kind, region: this.atmosphereRegion,
      quality: this.isSoftwareGl ? 'performance' : this.atmosphereQuality,
      reducedMotion: this.atmosphereReducedMotion,
      elapsedSeconds: this.atmosphereElapsed,
      disaster: this.disasterState.kind ? { kind: this.disasterState.kind,
        phase: this.disasterState.phase, intensity: this.disasterState.intensity } : null,
    });
    this.atmospherePlan = blendAtmosphere(this.atmospherePlan, target, dt);
    // Publish the real in-game hour for HUD/map surfaces (service
    // directory open-now). Same atmospherePlan.hour the shop keeper
    // judges trading by, so claims cannot disagree with the keeper;
    // absent/null until this first tick, never an invented clock.
    // The existing ~12.5Hz hudSync stats emit carries it to React.
    this.stats.worldHour = this.atmospherePlan.hour;
    this.applyAtmospherePlan(this.atmospherePlan, dt, elapsed);
    // Blueprint polish layer: culling + lit windows/torches/rings
    // answer the same atmosphere plan (darkness/weather/disaster).
    this.world.updateBlueprint(elapsed, {
      player: { x: this.controller.position.x, z: this.controller.position.z },
      quality: this.isSoftwareGl ? 'performance' : this.atmosphereQuality,
      // Graphics profile detail radius drives scatter/detail culling
      // (blueprintWorld cullDistancesForDetailDistance); software-GL
      // pins the Performance radius like cameraFar above.
      detailDistance: graphicsProfile(
        this.isSoftwareGl ? 'performance' : this.atmosphereQuality).detailDistance,
      darkness: 1 - this.atmospherePlan.daylight,
      weather: this.atmospherePlan.weather,
      disasterKind: this.disasterState.kind,
      reducedMotion: this.atmosphereReducedMotion,
    });
    this.ambienceTimer -= dt;
    if (this.ambienceTimer <= 0) {
      this.ambienceTimer = 1;
      soundFX.setAmbience(this.atmospherePlan);
      this.syncControllerSpeed();
      const snap = this.getDisaster();
      const changed = this.stats.disasterKind !== snap.kind
        || this.stats.disasterPhase !== snap.phase
        || this.stats.disasterSheltered !== snap.sheltered;
      this.stats.disasterKind = snap.kind;
      this.stats.disasterPhase = snap.phase;
      this.stats.disasterSecondsLeft = snap.secondsLeft;
      this.stats.disasterSheltered = snap.sheltered;
      if (changed || snap.phase !== 'none') this.callbacks.onStatsChange({ ...this.stats });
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
      // FPS cap pacing (fpsSettings.ts): skip update+render until the
      // next frame is due; clock delta is only consumed on rendered
      // frames so gameplay speed is cap-independent.
      const nowMs = performance.now();
      if (!shouldRenderFrame(this.fpsSettings.fpsCap, this.lastRenderMs, nowMs)) {
        // Stay on rAF: a setTimeout wake renders mid-refresh and the
        // compositor only presents at the next vsync, which turned a
        // 30 cap on a 60 Hz display into juddering ~20 FPS. Skipping
        // rAF ticks keeps every presented frame vsync-aligned.
        // (Software GL keeps its timeout path; afterDraw already paces
        // it far below any cap.)
        this.frameId = this.isSoftwareGl
          ? window.setTimeout(tick, 5)
          : requestAnimationFrame(tick);
        return;
      }
      const frameMs = this.lastRenderMs > 0 ? nowMs - this.lastRenderMs : 0;
      this.lastRenderMs = nowMs;
      const rawDt = Math.min(this.clock.getDelta(), 0.05);
      const dt = this.paused ? 0 : rawDt;
      const elapsed = this.clock.getElapsedTime() - this.elapsedOffsetSec
        - (this.paused ? (performance.now() - this.pauseStartedMs) / 1000 : 0);

      this.gamepadFrame = this.gamepadPoller.poll();
      if (this.gamepadFrame.hadActivity) {
        this.callbacks.onGamepadActivity?.(this.gamepadFrame.name);
      }
      if (this.gamepadFrame.storyActions.includes('pause') || this.gamepadFrame.fightActions.includes('pause')) {
        this.callbacks.onGamepadUiAction?.('pause');
      } else if (this.mode === 'story' && !this.paused && this.gamepadFrame.storyActions.includes('map')) {
        this.callbacks.onGamepadUiAction?.('map');
      }
      if (!this.paused) {
        if (this.mode === 'story') {
          for (const act of this.gamepadFrame.storyActions) {
            if (act === 'swapWeapon') {
              this.selectWeapon();
            } else if (act === 'weaponPrev') {
              this.selectPrevWeapon();
            } else if (act === 'heal') {
              this.useConsumable('med');
            } else if (act === 'mount') {
              this.toggleMount();
            } else if (act === 'fish') {
              this.castFishingHere();
            } else if (act !== 'pause' && act !== 'map') {
              this.triggerAction(act);
            }
          }
        } else if (this.mode === 'fighting' && this.fightState.phase === 'fight') {
          for (const act of this.gamepadFrame.fightActions) {
            if (act !== 'pause') {
              this.triggerAction(act);
            }
          }
        }
      }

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
          this.customPreviewRig.weaponAnchor.rotation.set(0, 0, 0);
          this.applyActiveEmote(this.customPreviewRig);
        }
        this.camera.position.set(0, 1.35, this.customPreviewZoom);
        this.camera.lookAt(0, 0.95, 0);
      }

      if (this.world) {
        this.world.skyDome.position.copy(this.camera.position);
      }

      // Remote-operative presence markers (interpolated, interest-
      // culled, stale-faded; story mode + invited party only).
      this.updateRemoteOperatives();
      this.renderFrame(elapsed);

      // Measured FPS counter + adaptive governor (dynamic resolution).
      const measured = this.fpsCounter.sample(nowMs);
      if (frameMs > 0) this.frameStats.sample(frameMs);
      if (frameMs > 0 && frameMs < 250) {
        const before = this.frameGovernor.scale;
        const scale = this.frameGovernor.sample(frameMs, nowMs);
        if (scale !== before) {
          this.applyPixelRatio(this.container.clientWidth || window.innerWidth,
            this.container.clientHeight || window.innerHeight);
        }
      }
      if (this.fpsOverlay && this.fpsSettings.showFpsCounter
        && nowMs - this.fpsOverlayAtMs >= 500) {
        this.fpsOverlayAtMs = nowMs;
        const cap = this.fpsSettings.fpsCap === 'unlimited'
          ? 'unlimited' : `${this.fpsSettings.fpsCap} cap`;
        const stats = this.frameStats.stats;
        this.fpsOverlay.textContent = `${measured} FPS · ${cap} · ${this.fpsSettings.quality}`
          + ` · scale ${Math.round(this.fpsSettings.renderScale * this.frameGovernor.scale * 100)}%`
          + (stats.samples >= 10
            ? ` · ${stats.avgMs}ms avg · p95 ${stats.p95Ms}ms · 1% low ${stats.onePercentLowFps}`
            : '');
      }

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
    this.envHandle?.dispose();
    this.envHandle = null;
    this.remoteTracker.clear();
    this.remoteRenderer?.dispose();
    this.remoteRenderer = null;
    this.clearGhostRacer();
    this.playback = null;
    this.recorder = null;
    this.matchToken += 1;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener(BINDINGS_CHANGED_EVENT, this.onBindingsChanged);
    this.fpsOverlay?.remove();
    this.fpsOverlay = null;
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

    this.postPipeline?.dispose();
    this.postPipeline = null;
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

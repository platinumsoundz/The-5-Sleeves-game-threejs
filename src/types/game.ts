import type { AtlasId } from '../game/atlasMirror';
import type { SurvivalState } from '../game/survival';
import type { RarityId } from '../game/rarity';

export type { RarityId };

export type GameMode = 'menu' | 'story' | 'fighting' | 'customizer' | 'arena' | 'boss-rush' | 'raid';

// 'cipher'/'dark' are spirit-AI identity records (Cipher Ajaye-only, Dark
// Kael-only), never selectable domains: selectable lists stay the four.
export type ElementDomain = 'wind' | 'water' | 'earth' | 'fire' | 'cipher' | 'dark';

export type CameraPerspective = 'third-person' | 'first-person' | 'top-down-25d';

export type FightVsMode = 'arcade' | 'ai' | 'local-2p' | 'training' | 'arena-ladder' | 'boss-rush' | 'raid';

/** Optional per-match modifiers (Arena Ladder rungs); engine clamps every value. */
export interface FightMatchOptions {
  p2HpMultiplier?: number;
  /** Opponent damage multiplier (Raid difficulty/NG+ scaling); engine clamps. */
  p2DamageMultiplier?: number;
  timerSeconds?: number;
  p1StartEnergy?: number;
  aiAggroBonus?: number;
  bannerLabel?: string;
  totalStages?: number;
}

export type FightingStageId = 'rebind-rooftop' | 'tower-spire' | 'sanctuary-dojo';

export type AtmospherePreset = 'cycle' | 'daylight' | 'dusk' | 'cipher-night';

export type WeatherKind = 'clear' | 'rain' | 'ash-storm' | 'snow';

export type DiseaseKind = 'none' | 'ash-rot' | 'static-blight' | 'chill-fever';

export type WorldZoneId = 'sanctuary' | 'corridor' | 'ashlands' | 'hydro-basin' | 'tower-sector';

export type MusicTrackId = 'off' | 'settlement' | 'tower' | 'cipher' | 'arena';

export type WeaponId = 'pulse-blaster' | 'scatter-shotgun' | 'thermal-carbine' | 'cipher-rail';

export type ModuleId =
  | 'kinetic-recoil'
  | 'dynamo-battery'
  | 'aero-thruster'
  | 'cryo-filter'
  | 'tactical-scanner'
  | 'warden-toolkit';

export type WildlifeKind = 'deer' | 'wolf' | 'falcon' | 'ash-rat';
export type NpcRole = 'scout' | 'medic' | 'quartermaster' | 'sentry';
export type VehicleKind = 'hover-rover' | 'ash-buggy' | 'patrol-drone';

export type SkillBranch = 'brawler' | 'arsenal' | 'tactician';

export type SkillId =
  | 'hurricane-kick'
  | 'seismic-slam'
  | 'critical-focus'
  | 'five-sleeves-overdrive'
  | 'scatter-shotgun'
  | 'thermal-carbine'
  | 'rail-cannon'
  | 'amber-overcharge'
  | 'phantom-dash'
  | 'double-jump'
  | 'hardlight-cover'
  | 'scavenger-instinct';

export interface SkillNodeDef {
  id: SkillId;
  branch: SkillBranch;
  name: string;
  keyHint?: string;
  cost: number;
  description: string;
  requires?: SkillId;
}

export interface WeaponInfo {
  id: WeaponId;
  name: string;
  shortLabel: string;
  damageMult: number;
  energyCost: number;
  cooldown: number;
  pellets: number;
  spread: number;
  speed: number;
  colorHex: number;
  weaponModelPath: string;
  description: string;
  requiredSkill?: SkillId;
  /** Rarity tier (game/rarity.ts): label + colour on every surface. */
  rarity: RarityId;
}

export interface ModuleDef {
  id: ModuleId;
  name: string;
  cost: number;
  summary: string;
  statLabel: string;
  /** Tools carry rarity tiers too (game/rarity.ts). */
  rarity: RarityId;
}

export interface TrainingDrillDef {
  id: 'sparring' | 'target-range' | 'endurance-run';
  name: string;
  subtitle: string;
  rewardLabel: string;
  energyCost: number;
  cooldownSeconds: number;
}

export interface DomainInfo {
  id: ElementDomain;
  name: string;
  keyHint: string;
  color: string;
  hex: number;
  emissiveHex: number;
  abilityName: string;
  description: string;
}

export interface CharacterConfig {
  id: string;
  name: string;
  isAjaye: boolean;
  bodyModel: string;
  hairModel: string;
  weaponModel: string;
  sleeveDomain: ElementDomain;
  outfitColor: string;
  skinTone: string;
}

export type MaterialId = 'salvage' | 'fibre' | 'cell-scrap' | 'herb';
export type MaterialInventory = Record<MaterialId, number>;

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  kind: 'consumable' | 'upgrade';
  statEffect: string;
  rarity: RarityId;
}

export interface MissionObjective {
  id: string;
  chapter?: string;
  title: string;
  description: string;
  hint?: string;
  current: number;
  target: number;
  completed: boolean;
  status?: 'complete' | 'active' | 'upcoming';
  /** Display-only reward text (e.g. a commendation). Rendering it must
   *  never grant currency, items, XP or stats. */
  rewardLabel?: string;
  /** Optional Blueprint A disc-atlas location reference (see
   *  game/atlasMirror.ts). Display/planning only; absent on old saves and
   *  bundles, which load unchanged. Never a domain — Cipher has no atlas
   *  id, and Dark entries carry domain: null. */
  atlasId?: AtlasId;
}

export interface PlayerStats {
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  stamina: number;
  maxStamina: number;
  staminaBoostTimer: number;
  /** Hunger/thirst meters 0..100 (game/survival.ts, shared with 3D). */
  hunger: number;
  thirst: number;
  /** Carried food/water/scent-mask counts by survival item id. */
  survivalItems: Record<string, number>;
  /** Field tools & fishing state (game/fieldTools.ts, shared with 3D). */
  fieldTools: import('../game/fieldTools').FieldToolsState;
  /** Digging/gardening/gathering state (game/gathering.ts, shared with 3D). */
  gathering: import('../game/gathering').GatheringState;
  /** Scent indicator label, e.g. "Scent noticeable · wind → SE". */
  scentLabel: string;
  /** Active hunger/thirst debuff label, '' when fed and watered. */
  survivalDebuff: string;
  batteryCharge: number;
  xp: number;
  level: number;
  nextLevelXp: number;
  skillPoints: number;
  unlockedSkills: SkillId[];
  unlockedModules: ModuleId[];
  equippedModules: ModuleId[];
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  wantedLevel: number;
  coins: number;
  attack: number;
  defense: number;
  speedBonus: number;
  medPacks: number;
  traumaKits: number;
  staminaBoosts: number;
  energyCells: number;
  antidotes: number;
  materials: MaterialInventory;
  disease: DiseaseKind;
  contamination: number;
  immunityTimer: number;
  zoneId: WorldZoneId;
  weather: WeatherKind;
  /** Shared-atmosphere disaster warning (optional; engine-maintained). */
  disasterKind?: string | null;
  disasterPhase?: string;
  disasterSecondsLeft?: number;
  disasterSheltered?: boolean;
  /** Engine in-game hour 0..24 (atmospherePlan.hour — the same hour
   *  shop keepers judge trading by). Null/absent before the first
   *  atmosphere tick: surfaces must show trading hours with no
   *  open-now claim rather than invent a clock. */
  worldHour?: number | null;
  dashCooldown: number;
  /** Sleeve signature (combatDepth.ts) cooldown seconds left; 0 = ready. */
  signatureCooldown: number;
  kickCooldown: number;
  slamCooldown: number;
  overdriveCooldown: number;
  coverCooldown: number;
  ownedUpgrades: string[];
  /** Dev-code grants (devcodes.ts): non-canon, cheat-assisted only. */
  devGrantedItems: string[];
  devPermissions: string[];
  pylonsActivated: ElementDomain[];
  defeatedCount: number;
  bossDefeated: boolean;
  wallRunDistance: number;
  towerStabilized: boolean;
  activeDomain: ElementDomain;
  unlockedDomains: ElementDomain[];
  isWallRunning: boolean;
  isClimbing: boolean;
  isLedgeHanging: boolean;
  isGliding: boolean;
  isSliding: boolean;
  isGrounded: boolean;
  terrainSurfaceLabel?: string | null;
  inVehicle: boolean;
  vehicleName: string | null;
  /** Summoned mount/vehicle (mounts.ts) currently ridden, if any.
   *  Traversal only: auto-dismounts for combat and arena/fighting modes. */
  mountedId: string | null;
  mountName: string | null;
  /** Selected mount's stamina pool (boost charge), 0 when none selected. */
  mountStamina: number;
  mountStaminaMax: number;
  cameraMode: CameraPerspective;
}

export interface BossStatus {
  active: boolean;
  name: string;
  hp: number;
  maxHp: number;
}

export interface DamageNumber {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface MinimapSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  enemies: { x: number; z: number; isBoss: boolean }[];
  coins: { x: number; z: number }[];
  pylons: { x: number; z: number; color: string; activated: boolean; label?: string }[];
  medPods: { x: number; z: number; ready: boolean }[];
  covers?: { x: number; z: number }[];
  vehicles?: { x: number; z: number; occupied: boolean }[];
  npcs?: { x: number; z: number; role: NpcRole; id?: string; name?: string; activity?: string; clockLabel?: string; /** Companions only: nonlethal downed state for map markers. */ downed?: boolean }[];
  wildlife?: { x: number; z: number; kind: WildlifeKind; region?: string; variantId?: string; state?: string }[];
  crates?: { x: number; z: number; opened: boolean }[];
}

export interface CipherLogEntry {
  id: string;
  speaker: 'CIPHER' | 'AJAYE' | 'REBIND' | 'SCOUT';
  text: string;
}

export interface FighterOption {
  id: string;
  name: string;
  subtitle: string;
  domain: ElementDomain;
  bodyModel: string;
  hairModel?: string;
  weaponModel: string;
  isAjaye?: boolean;
  isCipher?: boolean;
  isKael?: boolean;
  /** CPU/boss only — never player-selectable or human Player 2. */
  cpuOnly?: boolean;
  /** Spirit-AI bonded to this fighter (Dark=Kael, Cipher=Ajaye). */
  spiritAi?: 'dark' | 'cipher';
  accentColor: string;
}

export interface FightingState {
  phase: 'select' | 'intro' | 'fight' | 'round-over' | 'match-over';
  vsMode: FightVsMode;
  stageId: FightingStageId;
  arcadeStage: number;
  arcadeTotalStages: number;
  round: number;
  maxRounds: number;
  timer: number;
  bannerText: string;
  calloutText: string;
  p1Name: string;
  /** Fielded P1 fighter id: ajaye | korb | sensei | custom (fighterMode.ts). */
  p1Id?: string;
  p1Hp: number;
  p1MaxHp: number;
  p1Energy: number;
  p1Wins: number;
  p1Combo: number;
  p1Domain: ElementDomain;
  p2Id: string;
  p2Name: string;
  p2Hp: number;
  p2MaxHp: number;
  p2Energy: number;
  p2Wins: number;
  p2Combo: number;
  p2Domain: ElementDomain;
  winner: 'p1' | 'p2' | 'draw' | null;
  /** Match-over line: yield honoured / morality outcome (fighterMode.ts). */
  resultNote?: string;
}

export interface NearbyPrompt {
  type: 'cipher' | 'tower' | 'scout' | 'npc' | 'pylon' | 'vehicle' | 'crate' | 'survival' | 'gathering' | 'cooking' | 'workbench' | 'treatment' | 'archive' | 'lodge' | 'atelier' | 'stable' | 'house' | 'shop' | 'tower-staging' | 'tower-landing' | 'caravan' | 'station' | 'companion' | null;
  label: string;
  targetId?: string;
}

export interface StorySaveData {
  /** Unified-store save section metadata (unifiedStore.ts): schema
   *  version (newer than readable = fail-closed) and write timestamp
   *  (older checkpoints never overwrite newer ones). Optional so
   *  pre-unified legacy saves load unchanged. */
  version?: number;
  savedAt?: number;
  level: number;
  xp: number;
  nextLevelXp: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  stamina?: number;
  maxStamina?: number;
  batteryCharge?: number;
  coins: number;
  attack: number;
  defense: number;
  speedBonus: number;
  medPacks: number;
  traumaKits?: number;
  staminaBoosts?: number;
  energyCells: number;
  antidotes?: number;
  materials?: Partial<MaterialInventory>;
  skillPoints?: number;
  unlockedSkills?: SkillId[];
  unlockedModules?: ModuleId[];
  equippedModules?: ModuleId[];
  activeWeapon?: WeaponId;
  unlockedWeapons?: WeaponId[];
  ownedUpgrades: string[];
  devGrantedItems?: string[];
  devPermissions?: string[];
  pylonsActivated: ElementDomain[];
  defeatedCount: number;
  bossDefeated: boolean;
  wallRunDistance: number;
  towerStabilized: boolean;
  activeDomain: ElementDomain;
  position: { x: number; y: number; z: number };
  /** NG+ prestige tier mirrored from the prestige slot. Optional so
   *  pre-prestige saves load unchanged (missing/corrupt = tier 0). */
  prestigeTier?: number;
  /** Hunger/thirst/scent survival block; absent on old saves (defaults
   *  apply) and sanitised on load. The scent trail is never persisted. */
  survival?: Omit<SurvivalState, 'trail'>;
  /** Field tools/fishing; absent on old saves (starter rod applies). */
  fieldTools?: import('../game/fieldTools').FieldToolsState;
  /** Digging/gardening/gathering; absent on old saves (starter kit applies). */
  gathering?: import('../game/gathering').GatheringState;
}

export type GameMode = 'menu' | 'story' | 'fighting' | 'customizer';

export type ElementDomain = 'wind' | 'water' | 'earth' | 'fire' | 'cipher';

export type CameraPerspective = 'third-person' | 'first-person' | 'top-down-25d';

export type FightVsMode = 'arcade' | 'ai' | 'local-2p' | 'training';

export type FightingStageId = 'rebind-rooftop' | 'tower-spire' | 'sanctuary-dojo';

export type AtmospherePreset = 'daylight' | 'dusk' | 'cipher-night';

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
  | 'tactical-scanner';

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
}

export interface ModuleDef {
  id: ModuleId;
  name: string;
  cost: number;
  summary: string;
  statLabel: string;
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

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  kind: 'consumable' | 'upgrade';
  statEffect: string;
}

export interface MissionObjective {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  completed: boolean;
}

export interface PlayerStats {
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  stamina: number;
  maxStamina: number;
  staminaBoostTimer: number;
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
  disease: DiseaseKind;
  contamination: number;
  immunityTimer: number;
  zoneId: WorldZoneId;
  weather: WeatherKind;
  dashCooldown: number;
  kickCooldown: number;
  slamCooldown: number;
  overdriveCooldown: number;
  coverCooldown: number;
  ownedUpgrades: string[];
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
  inVehicle: boolean;
  vehicleName: string | null;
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
  npcs?: { x: number; z: number; role: NpcRole }[];
  wildlife?: { x: number; z: number; kind: WildlifeKind }[];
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
}

export interface NearbyPrompt {
  type: 'cipher' | 'tower' | 'scout' | 'npc' | 'pylon' | 'vehicle' | 'crate' | null;
  label: string;
  targetId?: string;
}

export interface StorySaveData {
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
  skillPoints?: number;
  unlockedSkills?: SkillId[];
  unlockedModules?: ModuleId[];
  equippedModules?: ModuleId[];
  activeWeapon?: WeaponId;
  unlockedWeapons?: WeaponId[];
  ownedUpgrades: string[];
  pylonsActivated: ElementDomain[];
  defeatedCount: number;
  bossDefeated: boolean;
  wallRunDistance: number;
  towerStabilized: boolean;
  activeDomain: ElementDomain;
  position: { x: number; y: number; z: number };
}

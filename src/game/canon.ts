import {
  AtmospherePreset,
  CharacterConfig,
  DiseaseKind,
  DomainInfo,
  ElementDomain,
  FighterOption,
  FightingStageId,
  ModuleDef,
  ModuleId,
  MusicTrackId,
  ShopItem,
  SkillNodeDef,
  TrainingDrillDef,
  WeaponId,
  WeaponInfo,
  WeatherKind,
  WorldZoneId,
} from '../types/game';

// Canon: the four elemental Sleeve domains are Wind, Water, Earth and Fire.
// DOMAINS also carries a 'cipher' entry, but that is Cipher's identity /
// palette record for her fighter, hologram and legacy saves — Cipher is a
// distinct ally, NOT a fifth domain. Anything that lets the player *select*
// a domain must use DOMAIN_LIST below, which contains only the four domains.
export const DOMAINS: Record<ElementDomain, DomainInfo> = {
  wind: {
    id: 'wind',
    name: 'Wind',
    keyHint: '1',
    color: '#22c55e',
    hex: 0x22c55e,
    emissiveHex: 0x16a34a,
    abilityName: 'Gale Sleeve Arc',
    description: 'Ajaye’s signature green Sleeve current — high-speed gale projectiles and agile bursts.',
  },
  water: {
    id: 'water',
    name: 'Water',
    keyHint: '2',
    color: '#38bdf8',
    hex: 0x38bdf8,
    emissiveHex: 0x0284c7,
    abilityName: 'Tidal Surge',
    description: 'Focused hydro wave that slows corrupted threats and restores Sleeve flow.',
  },
  earth: {
    id: 'earth',
    name: 'Earth',
    keyHint: '3',
    color: '#f59e0b',
    hex: 0xf59e0b,
    emissiveHex: 0xd97706,
    abilityName: 'Basalt Shockwave',
    description: 'Heavy kinetic impact that shatters armour and fortifies stance.',
  },
  fire: {
    id: 'fire',
    name: 'Fire',
    keyHint: '4',
    color: '#f97316',
    hex: 0xf97316,
    emissiveHex: 0xea580c,
    abilityName: 'Ember Lance',
    description: 'High-damage thermal bolt forged from post-collapse forge coils.',
  },
  cipher: {
    id: 'cipher',
    name: 'Cipher',
    keyHint: '5',
    color: '#a855f7',
    hex: 0xa855f7,
    emissiveHex: 0x7e22ce,
    abilityName: 'Hologram Resonance',
    description: 'Distinct ally identity outside the four elemental domains — not a domain. Purple holographic pulse that destabilises tower anomalies.',
  },
};

/** Selectable Sleeve domains: Wind, Water, Earth, Fire only — never Cipher. */
export const DOMAIN_LIST: DomainInfo[] = [
  DOMAINS.wind,
  DOMAINS.water,
  DOMAINS.earth,
  DOMAINS.fire,
];

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'med-pack',
    name: 'Rebind Med-Pack',
    description: 'Emergency trauma gel that restores 55 HP on demand [H].',
    cost: 2,
    kind: 'consumable',
    statEffect: '+55 HP',
  },
  {
    id: 'energy-cell',
    name: 'Sleeve Capacitor',
    description: 'Compressed elemental cell restoring 65 Sleeve Energy [G].',
    cost: 2,
    kind: 'consumable',
    statEffect: '+65 Energy',
  },
  {
    id: 'gale-bracer',
    name: 'Gale-Weave Bracer',
    description: 'Reinforces left-forearm Sleeve conduction for melee & casts.',
    cost: 4,
    kind: 'upgrade',
    statEffect: '+8 Attack',
  },
  {
    id: 'basalt-plate',
    name: 'Basalt Jacket Lining',
    description: 'Layered charcoal weave reducing incoming enemy damage.',
    cost: 4,
    kind: 'upgrade',
    statEffect: '+6 Defence & +25 Max HP',
  },
  {
    id: 'kinetic-boots',
    name: 'Kinetic Striders',
    description: 'Boosts sprint, jump agility, and wall-run momentum.',
    cost: 5,
    kind: 'upgrade',
    statEffect: '+1.6 Speed',
  },
  {
    id: 'overclock-core',
    name: 'Cipher Overclock Core',
    description: 'Harmonic amplifier boosting Sleeve capacity and blast damage.',
    cost: 6,
    kind: 'upgrade',
    statEffect: '+10 Attack & +30 Max Energy',
  },
  {
    id: 'antidote-vial',
    name: 'Rebind Antidote Vial',
    description: 'Cures active post-collapse diseases and grants 60s Bio-Immunity [N].',
    cost: 1,
    kind: 'consumable',
    statEffect: 'Cure + 60s Immunity',
  },
  {
    id: 'bio-filter',
    name: 'Bio-Filter Respirator',
    description: 'Post-collapse mask cutting Ash-Rot, Static Blight, and Storm Chill build-up.',
    cost: 5,
    kind: 'upgrade',
    statEffect: '-60% Contagion Rate',
  },
  {
    id: 'trauma-kit',
    name: 'Full Trauma Med-Kit',
    description: 'Surgical Rebind kit that restores 100% HP, cures active diseases, and restores Stamina [6].',
    cost: 4,
    kind: 'consumable',
    statEffect: 'Full Heal + Cure',
  },
  {
    id: 'stamina-boost',
    name: 'Adrenaline Stamina Surge',
    description: 'Stim injector restoring 100% Stamina with 18s unlimited sprint & +25% agility [O].',
    cost: 2,
    kind: 'consumable',
    statEffect: '18s Unlimited Stamina',
  },
  {
    id: 'battery-overhaul',
    name: 'High-Yield Battery Cell',
    description: 'Upgrades your Rechargeable Battery Pack [I] to charge 80% faster everywhere.',
    cost: 5,
    kind: 'upgrade',
    statEffect: '+80% Battery Recharge',
  },
];

export const WEATHER_OPTIONS: { id: WeatherKind; label: string; effect: string }[] = [
  { id: 'clear', label: 'Clear Sky', effect: 'Standard visibility' },
  { id: 'rain', label: '2036 Rain', effect: 'Mild Storm Chill risk' },
  { id: 'ash-storm', label: 'Ash Storm', effect: 'High Contagion outside Sanctuary' },
  { id: 'snow', label: 'Winter Fallout', effect: 'Slow drift + Chill Fever risk' },
];

export const WORLD_ZONES: Record<
  WorldZoneId,
  { id: WorldZoneId; name: string; subtitle: string; badgeColor: string; isSafe: boolean }
> = {
  sanctuary: {
    id: 'sanctuary',
    name: 'Settlement Sanctuary',
    subtitle: 'Safe Zone — Auto-cleanses diseases & shelters Cipher Terminal',
    badgeColor: '#22c55e',
    isSafe: true,
  },
  corridor: {
    id: 'corridor',
    name: 'Rebind Parkour Corridor',
    subtitle: 'Magnetic wall-run transit lane linking Plaza to Tower 01',
    badgeColor: '#38bdf8',
    isSafe: false,
  },
  ashlands: {
    id: 'ashlands',
    name: 'West Blighted Ashlands',
    subtitle: 'Ash-Rot miasma zone — Earth & Water Pylons located here',
    badgeColor: '#f59e0b',
    isSafe: false,
  },
  'hydro-basin': {
    id: 'hydro-basin',
    name: 'East Storm & Forge Ridge',
    subtitle: 'Storm-swept ruin — Wind & Fire Pylons located here',
    badgeColor: '#0ea5e9',
    isSafe: false,
  },
  'tower-sector': {
    id: 'tower-sector',
    name: 'North Tower Sector 01',
    subtitle: 'High Static Blight hazard — Guarded by Corrupted Tower Warden',
    badgeColor: '#a855f7',
    isSafe: false,
  },
};

export const DISEASE_INFO: Record<
  DiseaseKind,
  { id: DiseaseKind; name: string; effect: string; color: string }
> = {
  none: { id: 'none', name: 'Healthy', effect: 'No active ailments', color: '#4ade80' },
  'ash-rot': {
    id: 'ash-rot',
    name: 'Ash-Spore Rot',
    effect: '-1.5 HP/s — Cure at Sanctuary, Med-Pod, or [N] Antidote',
    color: '#f59e0b',
  },
  'static-blight': {
    id: 'static-blight',
    name: 'Static Blight',
    effect: '-1 HP/s & halved Energy regen — Stabilise Tower or use [N]',
    color: '#c084fc',
  },
  'chill-fever': {
    id: 'chill-fever',
    name: 'Storm Chill',
    effect: '-22% Move Speed in harsh weather — Shelter or use [N]',
    color: '#38bdf8',
  },
};

export const MUSIC_TRACKS: { id: MusicTrackId; label: string }[] = [
  { id: 'off', label: 'Music Off' },
  { id: 'settlement', label: 'Sakura Haze · PA-0397' },
  { id: 'tower', label: 'Darkness Awaits · PA-0395' },
  { id: 'cipher', label: 'Ajaye Jingle · PA-0384' },
  { id: 'arena', label: 'Arena Clash (synth · KungFu pending)' },
];

export const ATMOSPHERE_PRESETS: { id: AtmospherePreset; label: string }[] = [
  { id: 'daylight', label: 'Clear Daylight' },
  { id: 'dusk', label: '2036 Golden Dusk' },
  { id: 'cipher-night', label: 'Cipher Night' },
];

export const WEAPONS_CATALOG: Record<WeaponId, WeaponInfo> = {
  'pulse-blaster': {
    id: 'pulse-blaster',
    name: 'Rebind Pulse Blaster',
    shortLabel: 'Pulse',
    damageMult: 1.15,
    energyCost: 8,
    cooldown: 0.22,
    pellets: 1,
    spread: 0,
    speed: 30,
    colorHex: 0x38bdf8,
    weaponModelPath: '/assets/models/weapons/k-blaster-blaster-a.glb',
    description: 'Standard sidearm firing rapid hydro-plasma bolts.',
  },
  'scatter-shotgun': {
    id: 'scatter-shotgun',
    name: 'Arc Scatter Shotgun',
    shortLabel: 'Shotgun',
    damageMult: 0.72,
    energyCost: 16,
    cooldown: 0.52,
    pellets: 5,
    spread: 0.22,
    speed: 26,
    colorHex: 0xf59e0b,
    weaponModelPath: '/assets/models/weapons/k-blaster-blaster-d.glb',
    description: '5-pellet close-range spread blast built for crowd control.',
    requiredSkill: 'scatter-shotgun',
  },
  'thermal-carbine': {
    id: 'thermal-carbine',
    name: 'Thermal Twin Carbine',
    shortLabel: 'Carbine',
    damageMult: 0.85,
    energyCost: 10,
    cooldown: 0.16,
    pellets: 2,
    spread: 0.05,
    speed: 34,
    colorHex: 0xf97316,
    weaponModelPath: '/assets/models/weapons/q-guns50-assaultrifle-1.glb',
    description: 'High-rate twin-bolt assault carbine for sustained firefights.',
    requiredSkill: 'thermal-carbine',
  },
  'cipher-rail': {
    id: 'cipher-rail',
    name: 'Cipher Rail-Cannon',
    shortLabel: 'Railgun',
    damageMult: 2.85,
    energyCost: 26,
    cooldown: 0.68,
    pellets: 1,
    spread: 0,
    speed: 44,
    colorHex: 0xa855f7,
    weaponModelPath: '/assets/models/weapons/q-guns50-pistol-1.glb',
    description: 'Heavy holographic lance dealing massive precision damage.',
    requiredSkill: 'rail-cannon',
  },
};

export const WEAPON_LIST: WeaponInfo[] = [
  WEAPONS_CATALOG['pulse-blaster'],
  WEAPONS_CATALOG['scatter-shotgun'],
  WEAPONS_CATALOG['thermal-carbine'],
  WEAPONS_CATALOG['cipher-rail'],
];

export const MODULES_CATALOG: Record<ModuleId, ModuleDef> = {
  'kinetic-recoil': {
    id: 'kinetic-recoil',
    name: 'Kinetic Recoil Stabiliser',
    cost: 3,
    summary: 'Boosts all weapon & melee attack power and tightens rapid-fire cycling.',
    statLabel: '+15% Damage & Fire Rate',
  },
  'dynamo-battery': {
    id: 'dynamo-battery',
    name: 'Dynamo Battery Module',
    cost: 3,
    summary: 'Auto-trickles charge into your Rechargeable Battery Pack [I] and expands Max Energy.',
    statLabel: '+60% Battery Charge & +25 Eng',
  },
  'aero-thruster': {
    id: 'aero-thruster',
    name: 'Aero Micro-Thrusters',
    cost: 3,
    summary: 'Reduces Stamina drain while sprinting/gliding and boosts top movement agility.',
    statLabel: '+18% Agility & -40% Stamina Cost',
  },
  'cryo-filter': {
    id: 'cryo-filter',
    name: 'Cryo-Bio Scrub Module',
    cost: 3,
    summary: 'Hardens Sleeve plating against storms, Ash-Rot spores, and hostile hits.',
    statLabel: '+5 Defence & -45% Contagion',
  },
  'tactical-scanner': {
    id: 'tactical-scanner',
    name: 'Cipher Pulse Scanner',
    cost: 2,
    summary: 'Reveals wildlife, vehicles, friendly NPCs, and Supply Crates on Sector Radar & Map.',
    statLabel: '+20% XP & Full Recon Ping',
  },
};

export const MODULE_LIST: ModuleDef[] = Object.values(MODULES_CATALOG);

export const SKILL_TREE: SkillNodeDef[] = [
  // Branch 1: Brawler & Fighting Moves
  {
    id: 'hurricane-kick',
    branch: 'brawler',
    name: 'Hurricane Sweep',
    keyHint: 'U',
    cost: 1,
    description: 'Unlocks 360-degree spinning martial sweep [U] that damages and knocks back surrounding foes.',
  },
  {
    id: 'seismic-slam',
    branch: 'brawler',
    name: 'Seismic Nova Slam',
    keyHint: 'X',
    cost: 1,
    requires: 'hurricane-kick',
    description: 'Unlocks heavy shockwave slam [X] in Story & Fighting Arena.',
  },
  {
    id: 'critical-focus',
    branch: 'brawler',
    name: 'Master Crit Focus',
    cost: 1,
    requires: 'hurricane-kick',
    description: 'Grants 25% Critical Hit chance (1.6x damage) and +6 permanent Attack.',
  },
  {
    id: 'five-sleeves-overdrive',
    branch: 'brawler',
    name: '5-Sleeves Overdrive',
    keyHint: 'Z',
    cost: 2,
    requires: 'seismic-slam',
    description: 'Unlocks Ultimate Art [Z] — unleashes Wind, Water, Earth, Fire & Cipher orbs simultaneously.',
  },

  // Branch 2: Arsenal & Weapon Skills
  {
    id: 'scatter-shotgun',
    branch: 'arsenal',
    name: 'Arc Scatter Shotgun',
    keyHint: 'Tab',
    cost: 1,
    description: 'Unlocks the 5-pellet Arc Scatter Shotgun weapon mode. Swap weapons with [Tab].',
  },
  {
    id: 'thermal-carbine',
    branch: 'arsenal',
    name: 'Thermal Twin Carbine',
    keyHint: 'Tab',
    cost: 1,
    requires: 'scatter-shotgun',
    description: 'Unlocks high-velocity twin-bolt Thermal Carbine for rapid ranged DPS.',
  },
  {
    id: 'rail-cannon',
    branch: 'arsenal',
    name: 'Cipher Rail-Cannon',
    keyHint: 'Tab',
    cost: 2,
    requires: 'thermal-carbine',
    description: 'Unlocks precision purple Rail-Cannon firing ultra-fast 2.85x damage lances.',
  },
  {
    id: 'amber-overcharge',
    branch: 'arsenal',
    name: 'Sleeve Capacitor Mastery',
    cost: 1,
    requires: 'scatter-shotgun',
    description: 'Reduces weapon Energy cost by 30% and boosts passive Energy regeneration by 40%.',
  },

  // Branch 3: Tactician (GTA / Fortnite Survival & Mobility)
  {
    id: 'phantom-dash',
    branch: 'tactician',
    name: 'Phantom Dodge Dash',
    keyHint: 'R',
    cost: 1,
    description: 'Unlocks instant tactical dash [R] with brief evasion sparks and momentum burst.',
  },
  {
    id: 'double-jump',
    branch: 'tactician',
    name: 'Aero Double Jump',
    keyHint: 'Space',
    cost: 1,
    requires: 'phantom-dash',
    description: 'Jump a second time in mid-air to scale towers, walls, and rooftop ledges.',
  },
  {
    id: 'hardlight-cover',
    branch: 'tactician',
    name: 'Deploy Hardlight Cover',
    keyHint: 'Y',
    cost: 1,
    requires: 'phantom-dash',
    description: 'Constructs a solid Rebind Shield Barricade [Y] for 16s that blocks threats & restores +2.5 HP/s nearby.',
  },
  {
    id: 'scavenger-instinct',
    branch: 'tactician',
    name: 'Sector Scavenger',
    cost: 1,
    requires: 'hardlight-cover',
    description: '+1 Bonus Shard from defeated threats, +25% XP earned, and +4 Defence.',
  },
];

export const TRAINING_DRILLS: TrainingDrillDef[] = [
  {
    id: 'sparring',
    name: 'Shadow Martial Sparring',
    subtitle: 'Sensei Sanctuary form drill — sharpens hand-to-hand strike power.',
    rewardLabel: '+45 XP & +2 Attack',
    energyCost: 20,
    cooldownSeconds: 18,
  },
  {
    id: 'target-range',
    name: 'Blaster Range Calibration',
    subtitle: 'Timed moving target volley — expands Sleeve capacitor reserve.',
    rewardLabel: '+40 XP & +5 Max Energy',
    energyCost: 20,
    cooldownSeconds: 18,
  },
  {
    id: 'endurance-run',
    name: 'Sector Parkour & Bio-Drill',
    subtitle: 'High-intensity wall-run conditioning & trauma resistance.',
    rewardLabel: '+50 XP, +5 Max HP & Cleanse 40% Toxins',
    energyCost: 15,
    cooldownSeconds: 18,
  },
];

export const MODEL_CATALOG = {
  bodies: [
    { id: 'ajaye-rig', label: 'Ajaye (Canon 1.68m)', path: 'procedural-ajaye' },
    { id: 'superhero-male', label: 'Superhero Male (Quaternius)', path: '/assets/models/characters/q-basechars-superhero-male-fullbody.glb' },
    { id: 'superhero-female', label: 'Superhero Female (Quaternius)', path: '/assets/models/characters/q-basechars-superhero-female-fullbody.glb' },
    { id: 'casual-male', label: 'Settlement Scout', path: '/assets/models/characters/q-toonshooter-u-casual-male.glb' },
    { id: 'soldier', label: 'Tower Guard', path: '/assets/models/characters/q-toonshooter-character-soldier.glb' },
    { id: 'robot', label: 'Rebind Automaton', path: '/assets/models/characters/q-robot-robot.glb' },
    { id: 'mini-male', label: 'Mini Operative M', path: '/assets/models/characters/k-mini-characters-character-male-a.glb' },
    { id: 'mini-female', label: 'Mini Operative F', path: '/assets/models/characters/k-mini-characters-character-female-a.glb' },
  ],
  hairs: [
    { id: 'curls', label: 'Ajaye Tight Curls', path: 'procedural-curls' },
    { id: 'none', label: 'Default / Helmet', path: 'none' },
    { id: 'simple', label: 'Simple Parted', path: '/assets/models/characters/q-basechars-hair-simpleparted.glb' },
    { id: 'long', label: 'Long Flowing', path: '/assets/models/characters/q-basechars-hair-long.glb' },
    { id: 'buzzed', label: 'Buzzed Cut', path: '/assets/models/characters/q-basechars-hair-buzzed.glb' },
    { id: 'buns', label: 'Double Buns', path: '/assets/models/characters/q-basechars-hair-buns.glb' },
  ],
  weapons: [
    { id: 'none', label: 'Unarmed / Sleeve Focus', path: 'none' },
    { id: 'blaster-a', label: 'Rebind Pulse Blaster A', path: '/assets/models/weapons/k-blaster-blaster-a.glb' },
    { id: 'blaster-d', label: 'Heavy Arc Blaster D', path: '/assets/models/weapons/k-blaster-blaster-d.glb' },
    { id: 'pistol-1', label: 'Compact Sidearm', path: '/assets/models/weapons/q-guns50-pistol-1.glb' },
    { id: 'rifle-1', label: 'Settlement Carbine', path: '/assets/models/weapons/q-guns50-assaultrifle-1.glb' },
  ],
  enemies: {
    slime: '/assets/models/enemies/q-monsters-slime.glb',
    rat: '/assets/models/enemies/q-easy-enemies-rat.glb',
    skeleton: '/assets/models/enemies/q-monsters-skeleton.glb',
    orc: '/assets/models/enemies/q-toonshooter-b-orc.glb',
    alien: '/assets/models/enemies/q-toonshooter-b-alien.glb',
  },
  env: {
    tree: '/assets/models/env/k-mini-forest-tree.glb',
    treeHigh: '/assets/models/env/k-mini-forest-tree-high.glb',
    rocksHigh: '/assets/models/env/k-mini-forest-rocks-high.glb',
    rocksLow: '/assets/models/env/k-mini-forest-rocks-low.glb',
    bridge: '/assets/models/env/k-mini-forest-bridge.glb',
    tent: '/assets/models/env/k-mini-forest-tent.glb',
    fence: '/assets/models/env/k-mini-forest-fence.glb',
    plant: '/assets/models/env/k-mini-forest-plant.glb',
    border: '/assets/models/env/k-building-border.glb',
    borderHigh: '/assets/models/env/k-building-border-high.glb',
    doorway: '/assets/models/env/k-building-barricade-doorway-a.glb',
    corridor: '/assets/models/env/k-modular-space-corridor.glb',
    junction: '/assets/models/env/k-modular-space-corridor-junction.glb',
    cables: '/assets/models/env/k-modular-space-cables.glb',
    coin: '/assets/models/env/k-prototype-coin.glb',
    column: '/assets/models/env/k-prototype-column.glb',
    crate: '/assets/models/env/k-prototype-crate.glb',
    button: '/assets/models/env/k-prototype-button-floor-round.glb',
  },
};

export const AJAYE_CANON_CONFIG: CharacterConfig = {
  id: 'ajaye-canon',
  name: 'Ajaye',
  isAjaye: true,
  bodyModel: 'procedural-ajaye',
  hairModel: 'procedural-curls',
  weaponModel: '/assets/models/weapons/k-blaster-blaster-a.glb',
  sleeveDomain: 'wind',
  outfitColor: '#27272a',
  skinTone: '#8d5524',
};

export const FIGHTER_ROSTER: FighterOption[] = [
  {
    id: 'ajaye',
    name: 'Ajaye',
    subtitle: 'Left-Forearm Green Sleeve • Wind / Multi-Domain',
    domain: 'wind',
    bodyModel: 'procedural-ajaye',
    weaponModel: 'none',
    isAjaye: true,
    accentColor: '#22c55e',
  },
  {
    id: 'cipher',
    name: 'Cipher',
    subtitle: 'Not Valerie. Not a copy. • Holographic Pulse',
    domain: 'cipher',
    bodyModel: 'procedural-cipher',
    weaponModel: 'none',
    isCipher: true,
    accentColor: '#38bdf8',
  },
  {
    id: 'orc',
    name: 'Ash-Zone Enforcer',
    subtitle: 'Corrupted Brute • Earth / Heavy Melee',
    domain: 'earth',
    bodyModel: '/assets/models/enemies/q-toonshooter-b-orc.glb',
    weaponModel: '/assets/models/weapons/k-blaster-blaster-d.glb',
    accentColor: '#f59e0b',
  },
  {
    id: 'soldier',
    name: 'Tower Sentinel',
    subtitle: 'Rebind Outpost Guard • Fire Carbine',
    domain: 'fire',
    bodyModel: '/assets/models/characters/q-toonshooter-character-soldier.glb',
    weaponModel: '/assets/models/weapons/q-guns50-assaultrifle-1.glb',
    accentColor: '#f97316',
  },
  {
    id: 'robot',
    name: 'MK-V Rebind Unit',
    subtitle: 'Automated Tower Frame • Hydro Surge',
    domain: 'water',
    bodyModel: '/assets/models/characters/q-robot-robot.glb',
    weaponModel: '/assets/models/weapons/k-blaster-blaster-a.glb',
    accentColor: '#38bdf8',
  },
  {
    id: 'sensei',
    name: 'Sensei',
    subtitle: 'Guild Sanctuary Master • Earth / Martial Arts',
    domain: 'earth',
    bodyModel: '/assets/models/characters/q-basechars-superhero-male-fullbody.glb',
    hairModel: '/assets/models/characters/q-basechars-hair-buzzed.glb',
    weaponModel: 'none',
    accentColor: '#eab308',
  },
];

export const ARCADE_LADDER_IDS = ['soldier', 'robot', 'cipher', 'sensei'] as const;

export const FIGHTING_STAGES: {
  id: FightingStageId;
  name: string;
  floorHex: number;
  frontHex: number;
  backHex: number;
}[] = [
  { id: 'rebind-rooftop', name: 'Rebind Rooftop', floorHex: 0x1e293b, frontHex: 0x22c55e, backHex: 0xa855f7 },
  { id: 'tower-spire', name: 'Tower 01 Spire', floorHex: 0x0f172a, frontHex: 0x38bdf8, backHex: 0x9333ea },
  { id: 'sanctuary-dojo', name: 'Guild Sanctuary Dojo', floorHex: 0x292524, frontHex: 0xeab308, backHex: 0x16a34a },
];

export const CUSTOM_CHARACTER_STORAGE_KEY = 'five_sleeves_custom_char_v1';

export function loadSavedCustomCharacter(): CharacterConfig {
  try {
    const raw = localStorage.getItem(CUSTOM_CHARACTER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CharacterConfig>;
      if (parsed && parsed.name && parsed.bodyModel) {
        return {
          ...AJAYE_CANON_CONFIG,
          ...parsed,
          id: 'custom-player',
          isAjaye: parsed.bodyModel === 'procedural-ajaye',
        };
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return {
    id: 'custom-player',
    name: 'Vanguard Nomad',
    isAjaye: false,
    bodyModel: '/assets/models/characters/q-basechars-superhero-male-fullbody.glb',
    hairModel: '/assets/models/characters/q-basechars-hair-simpleparted.glb',
    weaponModel: '/assets/models/weapons/k-blaster-blaster-a.glb',
    sleeveDomain: 'water',
    outfitColor: '#1e3a8a',
    skinTone: '#c68642',
  };
}

export function saveCustomCharacter(cfg: CharacterConfig): void {
  try {
    localStorage.setItem(CUSTOM_CHARACTER_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore quota errors
  }
}

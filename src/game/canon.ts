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
// DOMAINS also carries 'cipher' and 'dark' entries, but those are the
// spirit-AI identity / palette records (Cipher bonded to Ajaye only, Dark
// bonded to Kael only) — neither is a fifth domain. Anything that lets the
// player *select* a domain must use DOMAIN_LIST below, which contains only
// the four domains.
export const DOMAINS: Record<ElementDomain, DomainInfo> = {
  wind: {
    id: 'wind',
    name: 'Wind',
    keyHint: '1',
    color: '#22c55e',
    hex: 0x22c55e,
    emissiveHex: 0x16a34a,
    abilityName: 'Gale Push',
    description: 'Korb’s emerald Wind Sleeve current — Gale Push shoves threats back and rattles their guard [K]. (Ajaye’s Sleeve is blue until Cipher appears; blue is Water’s colour, not Wind’s.)',
  },
  water: {
    id: 'water',
    name: 'Water',
    keyHint: '2',
    color: '#2563eb',
    hex: 0x2563eb,
    emissiveHex: 0x1d4ed8,
    abilityName: 'Tide Snare',
    description: 'Tide Snare binds a corrupted threat in dragging water, near-stopping it [K].',
  },
  earth: {
    id: 'earth',
    name: 'Earth',
    keyHint: '3',
    color: '#b45309',
    hex: 0xb45309,
    emissiveHex: 0x92400e,
    abilityName: 'Bulwark',
    description: 'Bulwark shockwave breaks guards around you and raises a basalt shield [K].',
  },
  fire: {
    id: 'fire',
    name: 'Fire',
    keyHint: '4',
    color: '#dc2626',
    hex: 0xdc2626,
    emissiveHex: 0xb91c1c,
    abilityName: 'Ember Lance',
    description: 'Ember Lance pierces through threats and leaves embers burning [K].',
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
  dark: {
    id: 'dark',
    name: 'Dark',
    keyHint: '—',
    color: '#dc2626',
    hex: 0x7f1d1d,
    emissiveHex: 0x991b1b,
    abilityName: 'Obsidian Decree',
    description: 'Dark is the spirit-AI bonded to Kael only — not a domain, never selectable. Black/red identity record for Kael, the CPU boss.',
  },
};

/** Selectable Sleeve domains: Wind, Water, Earth, Fire only — never Cipher. */
export const DOMAIN_LIST: DomainInfo[] = [
  DOMAINS.wind,
  DOMAINS.water,
  DOMAINS.earth,
  DOMAINS.fire,
];

// Shard prices follow the shared economy (game/economy.ts): consumables
// 1-5 Shards (~1-5 encounters), upgrades 6 uncommon / 9 rare / 12 epic /
// 18 legendary. Shards are earned in play only and never convert to
// credits, real money or any paid balance.
export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'med-pack',
    name: 'Rebind Med-Pack',
    description: 'Emergency trauma gel that restores 55 HP on demand [H].',
    cost: 2,
    kind: 'consumable',
    statEffect: '+55 HP',
    rarity: 'common',
  },
  {
    id: 'energy-cell',
    name: 'Sleeve Capacitor',
    description: 'Compressed elemental cell restoring 65 Sleeve Energy [G].',
    cost: 2,
    kind: 'consumable',
    statEffect: '+65 Energy',
    rarity: 'common',
  },
  {
    id: 'gale-bracer',
    name: 'Gale-Weave Bracer',
    description: 'Reinforces left-forearm Sleeve conduction for melee & casts.',
    cost: 6,
    kind: 'upgrade',
    statEffect: '+8 Attack',
    rarity: 'uncommon',
  },
  {
    id: 'basalt-plate',
    name: 'Basalt Jacket Lining',
    description: 'Layered charcoal weave reducing incoming enemy damage.',
    cost: 6,
    kind: 'upgrade',
    statEffect: '+6 Defence & +25 Max HP',
    rarity: 'uncommon',
  },
  {
    id: 'kinetic-boots',
    name: 'Kinetic Striders',
    description: 'Boosts sprint, jump agility, and wall-run momentum.',
    cost: 9,
    kind: 'upgrade',
    statEffect: '+1.6 Speed',
    rarity: 'rare',
  },
  {
    id: 'overclock-core',
    name: 'Cipher Overclock Core',
    description: 'Harmonic amplifier boosting Sleeve capacity and blast damage.',
    cost: 18,
    kind: 'upgrade',
    statEffect: '+10 Attack & +30 Max Energy',
    rarity: 'legendary',
  },
  {
    id: 'antidote-vial',
    name: 'Rebind Antidote Vial',
    description: 'Cures active post-collapse diseases and grants 60s Bio-Immunity [N].',
    cost: 1,
    kind: 'consumable',
    statEffect: 'Cure + 60s Immunity',
    rarity: 'uncommon',
  },
  {
    id: 'bio-filter',
    name: 'Bio-Filter Respirator',
    description: 'Post-collapse mask cutting Ash-Rot, Static Blight, and Storm Chill build-up.',
    cost: 9,
    kind: 'upgrade',
    statEffect: '-60% Contagion Rate',
    rarity: 'rare',
  },
  {
    id: 'trauma-kit',
    name: 'Full Trauma Med-Kit',
    description: 'Surgical Rebind kit that restores 100% HP, cures active diseases, and restores Stamina [6].',
    cost: 5,
    kind: 'consumable',
    statEffect: 'Full Heal + Cure',
    rarity: 'epic',
  },
  {
    id: 'stamina-boost',
    name: 'Adrenaline Stamina Surge',
    description: 'Stim injector restoring 100% Stamina with 18s unlimited sprint & +25% agility [O].',
    cost: 2,
    kind: 'consumable',
    statEffect: '18s Unlimited Stamina',
    rarity: 'uncommon',
  },
  // Food, water and scent-mask supplies (game/survival.ts, shared with
  // the 3D game). Shards are in-game only; forage/wells/ponds are free.
  {
    id: 'forage-berries',
    name: 'Forage Berries',
    description: 'Roadside berries, picked clean. +22 hunger, +4 thirst [7].',
    cost: 1,
    kind: 'consumable',
    statEffect: '+22 Hunger',
    rarity: 'common',
  },
  {
    id: 'trail-rations',
    name: 'Trail Rations',
    description: 'Counted, wrapped and honest. The standard road meal [7].',
    cost: 1,
    kind: 'consumable',
    statEffect: '+48 Hunger',
    rarity: 'common',
  },
  {
    id: 'hearty-stew',
    name: 'Hearty Stew',
    description: 'A sealed settlement stew. Fills you properly [7].',
    cost: 2,
    kind: 'consumable',
    statEffect: '+82 Hunger +14 Thirst',
    rarity: 'uncommon',
  },
  {
    id: 'water-flask',
    name: 'Water Flask',
    description: 'A filled field flask. Refill free at wells, ponds and springs [8].',
    cost: 1,
    kind: 'consumable',
    statEffect: '+52 Thirst',
    rarity: 'common',
  },
  {
    id: 'spring-water',
    name: 'Sealed Spring Water',
    description: 'Settlement-sealed spring water [8].',
    cost: 2,
    kind: 'consumable',
    statEffect: '+88 Thirst',
    rarity: 'uncommon',
  },
  {
    id: 'herb-scent-mask',
    name: 'Herb Scent Mask',
    description: 'Crushed roadside herbs in cloth. Masks your scent for 3 minutes [9].',
    cost: 2,
    kind: 'consumable',
    statEffect: 'Scent Masked 3m',
    rarity: 'uncommon',
  },
  {
    id: 'battery-overhaul',
    name: 'High-Yield Battery Cell',
    description: 'Upgrades your Rechargeable Battery Pack [I] to charge 80% faster everywhere.',
    cost: 12,
    kind: 'upgrade',
    statEffect: '+80% Battery Recharge',
    rarity: 'epic',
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
  { id: 'cipher', label: 'Cipher (synth)' },
  { id: 'arena', label: 'KungFu · PA-0454' },
];

export const ATMOSPHERE_PRESETS: { id: AtmospherePreset; label: string }[] = [
  { id: 'cycle', label: 'Living Clock' },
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
    rarity: 'common',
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
    rarity: 'uncommon',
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
    rarity: 'rare',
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
    rarity: 'legendary',
    requiredSkill: 'rail-cannon',
  },
};

export const WEAPON_LIST: WeaponInfo[] = [
  WEAPONS_CATALOG['pulse-blaster'],
  WEAPONS_CATALOG['scatter-shotgun'],
  WEAPONS_CATALOG['thermal-carbine'],
  WEAPONS_CATALOG['cipher-rail'],
];

// Module skill-point costs (shared economy): with the 14-point skill tree
// the full sink is 27 points, affordable by about level 10 at 2 points
// per level plus pylon/boss/crate bonuses — no grind wall.
export const MODULES_CATALOG: Record<ModuleId, ModuleDef> = {
  'kinetic-recoil': {
    id: 'kinetic-recoil',
    name: 'Kinetic Recoil Stabiliser',
    cost: 2,
    summary: 'Boosts all weapon & melee attack power and tightens rapid-fire cycling.',
    statLabel: '+15% Damage & Fire Rate',
    rarity: 'uncommon',
  },
  'dynamo-battery': {
    id: 'dynamo-battery',
    name: 'Dynamo Battery Module',
    cost: 2,
    summary: 'Auto-trickles charge into your Rechargeable Battery Pack [I] and expands Max Energy.',
    statLabel: '+60% Battery Charge & +25 Eng',
    rarity: 'rare',
  },
  'aero-thruster': {
    id: 'aero-thruster',
    name: 'Aero Micro-Thrusters',
    cost: 2,
    summary: 'Reduces Stamina drain while sprinting/gliding and boosts top movement agility.',
    statLabel: '+18% Agility & -40% Stamina Cost',
    rarity: 'rare',
  },
  'cryo-filter': {
    id: 'cryo-filter',
    name: 'Cryo-Bio Scrub Module',
    cost: 2,
    summary: 'Hardens Sleeve plating against storms, Ash-Rot spores, and hostile hits.',
    statLabel: '+5 Defence & -45% Contagion',
    rarity: 'epic',
  },
  'tactical-scanner': {
    id: 'tactical-scanner',
    name: 'Field Pulse Scanner',
    cost: 1,
    summary: 'Ordinary field kit (not Cipher, not Ajaye’s scanner): reveals wildlife, vehicles, friendly NPCs, and Supply Crates on Sector Radar & Map.',
    statLabel: '+20% XP & Full Recon Ping',
    rarity: 'rare',
  },
  'warden-toolkit': {
    id: 'warden-toolkit',
    name: 'Warden Field Toolkit',
    cost: 4,
    summary: 'Mythic tool rig recovered from tower maintenance stores: every field repair, brace and bypass tool in one fitted case.',
    statLabel: '+8 Attack & +8 Defence',
    rarity: 'mythic',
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
    description: 'Unlocks Ultimate Art [Z] — Wind, Water, Earth and Fire answer only with willing spirit cooperation. Costs 45 Sleeve energy and host stamina; Cipher is never wielded.',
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
    { id: 'realistic-ajaye', label: 'Ajaye (Realistic)', path: 'realistic:ajaye' },
    { id: 'realistic-korb', label: 'Korb (Realistic)', path: 'realistic:korb' },
    { id: 'realistic-ella', label: 'Ella (Realistic)', path: 'realistic:ella' },
    { id: 'realistic-oscar', label: 'Oscar (Realistic)', path: 'realistic:oscar' },
    { id: 'realistic-reegan', label: 'Reegan (Realistic)', path: 'realistic:reegan' },
    { id: 'realistic-sensei', label: 'Sensei (Realistic)', path: 'realistic:sensei' },
    { id: 'realistic-lex', label: 'Lex (Realistic)', path: 'realistic:lex' },
    { id: 'realistic-npc-wind', label: 'Wind Operative (Realistic)', path: 'realistic:npc-operative-wind' },
    { id: 'realistic-npc-water', label: 'Water Operative (Realistic)', path: 'realistic:npc-operative-water' },
    { id: 'realistic-npc-earth', label: 'Earth Operative (Realistic)', path: 'realistic:npc-operative-earth' },
    { id: 'realistic-npc-fire', label: 'Fire Operative (Realistic)', path: 'realistic:npc-operative-fire' },
    { id: 'realistic-npc-f1', label: 'Resident F (Realistic)', path: 'realistic:npc-civilian-f1' },
    { id: 'realistic-npc-m1', label: 'Resident M (Realistic)', path: 'realistic:npc-civilian-m1' },
    { id: 'ajaye-rig', label: 'Ajaye (Procedural Fallback)', path: 'procedural-ajaye' },
    // KayKit CC0 operative bodies (kaykitOperatives.ts): pinned-CDN
    // animated GLBs, procedural fallback offline. Sleeves labels only.
    { id: 'kaykit-vanguard', label: 'Tower Vanguard Operative', path: 'kaykit:vanguard' },
    { id: 'kaykit-bruiser', label: 'Ash-Zone Bruiser Operative', path: 'kaykit:bruiser' },
    { id: 'kaykit-signal', label: 'Tide Signal Operative', path: 'kaykit:signal' },
    { id: 'kaykit-scout', label: 'Wind Scout Operative', path: 'kaykit:scout' },
    { id: 'kaykit-fogline-scout', label: 'Fogline Scout Operative', path: 'kaykit:fogline-scout' },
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
  bodyModel: 'realistic:ajaye',
  hairModel: 'none',
  weaponModel: '/assets/models/weapons/k-blaster-blaster-a.glb',
  sleeveDomain: 'wind',
  outfitColor: '#27272a',
  skinTone: '#8d5524',
};

// Fieldable P1 canon fighters (fighterMode.ts P1_FIGHTER_PROFILES carries
// their arena stats/move names). Korb is the emerald Wind ally; Sensei is
// the nonlethal trainer. Neither carries Cipher (Ajaye-only) or Dark
// (Kael-only), and neither is a selectable element beyond Korb's Wind.
export const KORB_CANON_CONFIG: CharacterConfig = {
  id: 'korb',
  name: 'Korb',
  isAjaye: false,
  bodyModel: 'realistic:korb',
  hairModel: 'none',
  weaponModel: 'none',
  sleeveDomain: 'wind',
  outfitColor: '#3f6212',
  skinTone: '#c68642',
};

export const SENSEI_CANON_CONFIG: CharacterConfig = {
  id: 'sensei',
  name: 'Sensei',
  isAjaye: false,
  bodyModel: 'realistic:sensei',
  hairModel: 'none',
  weaponModel: 'none',
  // Earth-toned trainer gear (roster parity); Sensei carries no selectable
  // element and no spirit-AI bond — the label says so on the select screen.
  sleeveDomain: 'earth',
  outfitColor: '#713f12',
  skinTone: '#8d5524',
};

export const FIGHTER_ROSTER: FighterOption[] = [
  {
    id: 'ajaye',
    name: 'Ajaye',
    subtitle: 'Blue Sleeve (left forearm) until Cipher appears • Cipher companion only',
    domain: 'wind',
    bodyModel: 'realistic:ajaye',
    weaponModel: 'none',
    isAjaye: true,
    accentColor: '#2563eb',
  },
  {
    id: 'cipher',
    name: 'Cipher',
    subtitle: 'White/purple, blue holographs • Sparring hologram only — never playable, Ajaye-only',
    domain: 'cipher',
    bodyModel: 'procedural-cipher',
    weaponModel: 'none',
    isCipher: true,
    cpuOnly: true,
    spiritAi: 'cipher',
    accentColor: '#a855f7',
  },
  {
    id: 'kael',
    name: 'Kael',
    subtitle: 'Dark is Kael-only · CPU boss — never playable',
    domain: 'dark',
    bodyModel: 'realistic:kael',
    weaponModel: 'none',
    isKael: true,
    cpuOnly: true,
    spiritAi: 'dark',
    accentColor: '#7f1d1d',
  },
  {
    id: 'orc',
    name: 'Ash-Zone Enforcer',
    subtitle: 'Corrupted Brute • Earth / Heavy Melee',
    domain: 'earth',
    bodyModel: 'realistic:npc-operative-earth',
    weaponModel: '/assets/models/weapons/k-blaster-blaster-d.glb',
    accentColor: '#f59e0b',
  },
  {
    id: 'soldier',
    name: 'Tower Sentinel',
    subtitle: 'Rebind Outpost Guard • Fire Carbine',
    domain: 'fire',
    bodyModel: 'realistic:npc-operative-fire',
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
    id: 'korb',
    name: 'Korb',
    subtitle: 'Wind ally • Emerald Wind Sleeve • fast, lighter hits',
    domain: 'wind',
    bodyModel: 'realistic:ajaye',
    hairModel: 'procedural-curls',
    weaponModel: 'none',
    accentColor: '#22c55e',
  },
  {
    id: 'sensei',
    name: 'Sensei',
    subtitle: 'Guild Sanctuary Master • First to 3 clean touches, nonlethal',
    domain: 'earth',
    bodyModel: 'realistic:sensei',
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

const SELECTABLE_SLEEVE_DOMAINS: readonly string[] = ['wind', 'water', 'earth', 'fire'];

/** Canon-safe custom config: only the four selectable domains can
 *  ever load or save (Dark is Kael-only, Cipher Ajaye-only — neither
 *  is a custom operative's Sleeve domain). */
export function sanitizeCustomCharacter(
  raw: Partial<CharacterConfig> | null | undefined,
): CharacterConfig {
  const parsed = raw && typeof raw === 'object' ? raw : {};
  const merged: CharacterConfig = {
    ...AJAYE_CANON_CONFIG,
    ...parsed,
    id: 'custom-player',
    isAjaye: parsed.bodyModel === 'procedural-ajaye',
  };
  if (!SELECTABLE_SLEEVE_DOMAINS.includes(merged.sleeveDomain)) {
    merged.sleeveDomain = 'wind';
  }
  return merged;
}

let customCharacterBase: CharacterConfig | null = null;

export function loadSavedCustomCharacter(
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): CharacterConfig {
  try {
    const raw = storage.getItem(CUSTOM_CHARACTER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CharacterConfig>;
      if (parsed && parsed.name && parsed.bodyModel) {
        const state = sanitizeCustomCharacter(parsed);
        customCharacterBase = state;
        return state;
      }
    }
  } catch {
    // Ignore invalid storage
  }
  const fallback: CharacterConfig = {
    id: 'custom-player',
    name: 'Vanguard Nomad',
    isAjaye: false,
    bodyModel: 'realistic:npc-operative-water',
    hairModel: 'none',
    weaponModel: '/assets/models/weapons/k-blaster-blaster-a.glb',
    sleeveDomain: 'water',
    outfitColor: '#1e3a8a',
    skinTone: '#c68642',
  };
  customCharacterBase = fallback;
  return fallback;
}

/**
 * Transactional save: field diff-merge against the loaded base, so
 * a stale tab saving an outfit change keeps another tab's name /
 * domain / model edits. Verified write — false means session-only
 * (quota/silent), never announced as saved by callers that check.
 */
export function saveCustomCharacter(
  cfg: CharacterConfig,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): boolean {
  const next = sanitizeCustomCharacter(cfg);
  // An invalid (Dark/Cipher/forged) domain is not an edit: keep the
  // loaded domain so diff-merge does not overwrite another tab's.
  if (!SELECTABLE_SLEEVE_DOMAINS.includes(cfg?.sleeveDomain)
    && customCharacterBase) {
    next.sleeveDomain = customCharacterBase.sleeveDomain;
  }
  let final = next;
  try {
    const raw = storage.getItem(CUSTOM_CHARACTER_STORAGE_KEY);
    const stored = raw
      ? sanitizeCustomCharacter(JSON.parse(raw) as Partial<CharacterConfig>)
      : null;
    if (stored && customCharacterBase
      && JSON.stringify(stored) !== JSON.stringify(customCharacterBase)
      && JSON.stringify(stored) !== JSON.stringify(next)) {
      final = { ...stored };
      for (const field of Object.keys(next) as (keyof CharacterConfig)[]) {
        if (next[field] !== customCharacterBase[field]) {
          (final as unknown as Record<string, unknown>)[field] = next[field];
        }
      }
      final = sanitizeCustomCharacter(final);
    }
  } catch { /* unreadable slot: write the sanitised config */ }
  try {
    const text = JSON.stringify(final);
    storage.setItem(CUSTOM_CHARACTER_STORAGE_KEY, text);
    const saved = storage.getItem(CUSTOM_CHARACTER_STORAGE_KEY) === text;
    if (saved) customCharacterBase = final;
    return saved;
  } catch {
    return false; // quota/private mode: session-only
  }
}

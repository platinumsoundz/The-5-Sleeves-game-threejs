import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AtmospherePreset,
  BossStatus,
  CharacterConfig,
  CipherLogEntry,
  DamageNumber,
  ElementDomain,
  FightVsMode,
  FightingStageId,
  FightingState,
  GameMode,
  MinimapSnapshot,
  MissionObjective,
  ModuleId,
  MusicTrackId,
  NearbyPrompt,
  PlayerStats,
  SkillId,
  TrainingDrillDef,
  WeaponId,
  WeatherKind,
} from './types/game';
import {
  AJAYE_CANON_CONFIG,
  ARCADE_LADDER_IDS,
  loadSavedCustomCharacter,
  saveCustomCharacter,
} from './game/canon';
import { soundFX } from './game/audio';
import { FiveSleevesEngine } from './game/FiveSleevesEngine';
import { MainMenu } from './components/MainMenu';
import { StoryHUD } from './components/StoryHUD';
import { FightingHUD } from './components/FightingHUD';
import { CharacterStudio } from './components/CharacterStudio';

const INITIAL_STATS: PlayerStats = {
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
  cameraMode: 'third-person',
};

const INITIAL_FIGHT_STATE: FightingState = {
  phase: 'select',
  vsMode: 'arcade',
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

const INITIAL_MINIMAP: MinimapSnapshot = {
  playerX: 0,
  playerZ: 16,
  playerYaw: Math.PI,
  enemies: [],
  coins: [],
  pylons: [],
  medPods: [],
  covers: [],
  vehicles: [],
  npcs: [],
  wildlife: [],
  crates: [],
};

const INITIAL_CIPHER_LOGS: CipherLogEntry[] = [
  {
    id: 'boot-1',
    speaker: 'CIPHER',
    text: 'Year 2036. Five years post-collapse. Rebind link synced to Ajaye’s left-forearm Sleeve.',
  },
  {
    id: 'boot-2',
    speaker: 'REBIND',
    text: 'Rule 01: Rebind stabilises the world; it does not fix it.',
  },
  {
    id: 'boot-3',
    speaker: 'CIPHER',
    text: 'Align the 4 Elemental Pylons, gather Shards for the Supply Shop [B], and confront the Tower Warden north.',
  },
];

export function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FiveSleevesEngine | null>(null);

  const [mode, setMode] = useState<GameMode>('menu');
  const [assetsReady, setAssetsReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraSensitivity, setCameraSensitivity] = useState(1.0);
  const [atmosphere, setAtmosphere] = useState<AtmospherePreset>('daylight');
  const [rainEnabled, setRainEnabled] = useState(false);
  const [weather, setWeather] = useState<WeatherKind>('clear');
  const [autoWeather, setAutoWeather] = useState(true);
  const [musicTrack, setMusicTrack] = useState<MusicTrackId>('off');

  const [stats, setStats] = useState<PlayerStats>(INITIAL_STATS);
  const [missions, setMissions] = useState<MissionObjective[]>([]);
  const [nearbyPrompt, setNearbyPrompt] = useState<NearbyPrompt>({ type: null, label: '' });
  const [bossStatus, setBossStatus] = useState<BossStatus>({ active: false, name: '', hp: 0, maxHp: 1 });
  const [damageNumbers, setDamageNumbers] = useState<DamageNumber[]>([]);
  const [minimap, setMinimap] = useState<MinimapSnapshot>(INITIAL_MINIMAP);
  const [fightState, setFightState] = useState<FightingState>(INITIAL_FIGHT_STATE);
  const [cipherOpen, setCipherOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [cipherLogs, setCipherLogs] = useState<CipherLogEntry[]>(INITIAL_CIPHER_LOGS);

  const [activeHeroName, setActiveHeroName] = useState('Ajaye');
  const [customConfig, setCustomConfig] = useState<CharacterConfig>(() => loadSavedCustomCharacter());
  const [savedNotice, setSavedNotice] = useState(false);

  const appendCipherLog = useCallback((speaker: 'CIPHER' | 'AJAYE' | 'REBIND' | 'SCOUT', text: string) => {
    setCipherLogs((prev) => [
      ...prev.slice(-14),
      { id: `${Date.now()}-${Math.random()}`, speaker, text },
    ]);
  }, []);

  const pushDamageNumber = useCallback((dmg: DamageNumber) => {
    setDamageNumbers((prev) => [...prev.slice(-14), dmg]);
    window.setTimeout(() => {
      setDamageNumbers((prev) => prev.filter((item) => item.id !== dmg.id));
    }, 750);
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new FiveSleevesEngine(mount, {
      onStatsChange: (next) => setStats(next),
      onMissionsChange: (next) => setMissions(next),
      onFightingChange: (next) => setFightState(next),
      onNearbyPrompt: (next) => setNearbyPrompt(next),
      onBossChange: (next) => setBossStatus(next),
      onDamageNumber: (dmg) => pushDamageNumber(dmg),
      onMinimapUpdate: (snap) => setMinimap(snap),
      onCipherComms: (speaker, text) => appendCipherLog(speaker, text),
      onInteractCipher: () => {
        setCipherOpen(true);
        appendCipherLog('CIPHER', 'Not Valerie. Not a copy. Cipher. Diagnostic link is open.');
      },
      onAssetReady: () => setAssetsReady(true),
    });

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [appendCipherLog, pushDamageNumber]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (mode === 'story') {
        if (e.code === 'KeyB') {
          setShopOpen((v) => !v);
          setMapOpen(false);
          setSkillsOpen(false);
        } else if (e.code === 'KeyM') {
          setMapOpen((v) => !v);
          setShopOpen(false);
          setSkillsOpen(false);
        } else if (e.code === 'KeyT') {
          setSkillsOpen((v) => !v);
          setShopOpen(false);
          setMapOpen(false);
        } else if (e.code === 'Escape') {
          setShopOpen(false);
          setMapOpen(false);
          setSkillsOpen(false);
        }
      } else if (e.code === 'Escape') {
        setShopOpen(false);
        setMapOpen(false);
        setSkillsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  const handleSelectMode = (nextMode: GameMode) => {
    soundFX.playCipherBlip();
    setMode(nextMode);
    setShopOpen(false);
    setMapOpen(false);
    setSkillsOpen(false);
    if (nextMode === 'customizer') {
      engineRef.current?.rebuildCustomPreview(customConfig);
    }
    engineRef.current?.setMode(nextMode);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFX.setMuted(next);
  };

  const handleMusicTrackChange = (track: MusicTrackId) => {
    setMusicTrack(track);
    soundFX.setMusicTrack(track);
  };

  const handleAtmosphereChange = (preset: AtmospherePreset) => {
    setAtmosphere(preset);
    engineRef.current?.setAtmosphere(preset);
  };

  const handleToggleRain = () => {
    const next = !rainEnabled;
    setRainEnabled(next);
    setWeather(next ? 'rain' : 'clear');
    engineRef.current?.setRainEnabled(next);
  };

  const handleWeatherChange = (nextWeather: WeatherKind) => {
    setWeather(nextWeather);
    setRainEnabled(nextWeather !== 'clear');
    engineRef.current?.setWeather(nextWeather);
  };

  const handleToggleAutoWeather = () => {
    const next = !autoWeather;
    setAutoWeather(next);
    engineRef.current?.setAutoWeatherCycle(next);
  };

  const handleCameraSensitivityChange = (val: number) => {
    setCameraSensitivity(val);
    engineRef.current?.setCameraSensitivity(val);
  };

  const handleCipherCommand = (cmd: 'scan' | 'identity' | 'collapse') => {
    soundFX.playCipherBlip();
    if (cmd === 'scan') {
      appendCipherLog(
        'REBIND',
        stats.towerStabilized
          ? 'Tower 01 status: STABILISED. Sector harmonics holding.'
          : 'Tower 01 status: UNSTABLE. Align pylons, defeat the Warden, and press [E] at Z=-13.',
      );
    } else if (cmd === 'identity') {
      appendCipherLog('CIPHER', 'Not Valerie. Not a copy. Cipher. Fifth distinct identity outside the four elemental domains.');
    } else if (cmd === 'collapse') {
      appendCipherLog('CIPHER', '2036: Five years after the collapse. Rebind stabilises the world; it does not fix it.');
    }
  };

  const handleSelectDomain = (d: ElementDomain) => {
    engineRef.current?.setDomain(d);
  };

  const handleToggleCamera = () => {
    engineRef.current?.toggleCameraPerspective();
  };

  const handleTriggerAction = (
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
  ) => {
    engineRef.current?.triggerAction(action);
  };

  const handleStartFightMatch = (
    p1: CharacterConfig,
    opponentId: string,
    vsMode: FightVsMode,
    stageId: FightingStageId,
  ) => {
    engineRef.current?.startFightMatch(p1, opponentId, vsMode, stageId);
  };

  const handleCustomConfigChange = (next: CharacterConfig) => {
    setCustomConfig(next);
    engineRef.current?.rebuildCustomPreview(next);
  };

  const handleSaveCustom = () => {
    saveCustomCharacter(customConfig);
    soundFX.playCoin();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleDeployCustomToStory = () => {
    saveCustomCharacter(customConfig);
    setActiveHeroName(customConfig.name || 'Custom Operative');
    setMode('story');
    engineRef.current?.deployCharacterToStory(customConfig);
  };

  const handleEnterArenaFromStudio = () => {
    saveCustomCharacter(customConfig);
    setMode('fighting');
    engineRef.current?.setMode('fighting');
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-zinc-950">
      <div ref={canvasMountRef} className="fixed inset-0 z-0 h-full w-full" />

      {mode === 'menu' && (
        <MainMenu
          onSelectMode={handleSelectMode}
          assetsReady={assetsReady}
          muted={muted}
          onToggleMute={handleToggleMute}
          musicTrack={musicTrack}
          onMusicTrackChange={handleMusicTrackChange}
        />
      )}

      {mode === 'story' && (
        <StoryHUD
          stats={stats}
          missions={missions}
          nearbyPrompt={nearbyPrompt}
          bossStatus={bossStatus}
          damageNumbers={damageNumbers}
          minimap={minimap}
          cipherLogs={cipherLogs}
          cipherOpen={cipherOpen}
          shopOpen={shopOpen}
          mapOpen={mapOpen}
          skillsOpen={skillsOpen}
          onToggleShop={() => {
            setShopOpen((v) => !v);
            setMapOpen(false);
            setSkillsOpen(false);
          }}
          onToggleMap={() => {
            setMapOpen((v) => !v);
            setShopOpen(false);
            setSkillsOpen(false);
          }}
          onToggleSkills={() => {
            setSkillsOpen((v) => !v);
            setShopOpen(false);
            setMapOpen(false);
          }}
          onBuyItem={(itemId) => engineRef.current?.buyShopItem(itemId)}
          onUseConsumable={(kind) => engineRef.current?.useConsumable(kind)}
          onUnlockSkill={(id: SkillId) => engineRef.current?.unlockSkill(id)}
          onToggleModule={(id: ModuleId) => engineRef.current?.unlockOrToggleModule(id)}
          onSelectWeapon={(id?: WeaponId) => engineRef.current?.selectWeapon(id)}
          onRunTraining={(id: TrainingDrillDef['id']) => engineRef.current?.runTrainingDrill(id)}
          onToggleCipher={() => setCipherOpen((v) => !v)}
          onCipherCommand={handleCipherCommand}
          onSelectDomain={handleSelectDomain}
          onToggleCamera={handleToggleCamera}
          onTriggerAction={handleTriggerAction}
          onSaveProgress={() => engineRef.current?.saveStoryProgress()}
          onLoadProgress={() => engineRef.current?.loadStoryProgress()}
          onResetProgress={() => engineRef.current?.resetStoryProgress()}
          cameraSensitivity={cameraSensitivity}
          onCameraSensitivityChange={handleCameraSensitivityChange}
          atmosphere={atmosphere}
          onAtmosphereChange={handleAtmosphereChange}
          weather={stats.weather ?? weather}
          onWeatherChange={handleWeatherChange}
          autoWeather={autoWeather}
          onToggleAutoWeather={handleToggleAutoWeather}
          musicTrack={musicTrack}
          onMusicTrackChange={handleMusicTrackChange}
          onBackToMenu={() => handleSelectMode('menu')}
          muted={muted}
          onToggleMute={handleToggleMute}
          heroName={activeHeroName}
        />
      )}

      {mode === 'fighting' && (
        <FightingHUD
          fightState={fightState}
          customConfig={customConfig}
          ajayeConfig={AJAYE_CANON_CONFIG}
          atmosphere={atmosphere}
          onAtmosphereChange={handleAtmosphereChange}
          rainEnabled={rainEnabled}
          onToggleRain={handleToggleRain}
          musicTrack={musicTrack}
          onMusicTrackChange={handleMusicTrackChange}
          muted={muted}
          onToggleMute={handleToggleMute}
          onStageChange={(id) => engineRef.current?.setFightingStage(id)}
          onStartMatch={handleStartFightMatch}
          onTriggerAction={handleTriggerAction}
          onBackToMenu={() => handleSelectMode('menu')}
        />
      )}

      {mode === 'customizer' && (
        <CharacterStudio
          config={customConfig}
          onChange={handleCustomConfigChange}
          onSave={handleSaveCustom}
          onDeployStory={handleDeployCustomToStory}
          onEnterArena={handleEnterArenaFromStudio}
          onBackToMenu={() => handleSelectMode('menu')}
          savedNotice={savedNotice}
        />
      )}
    </div>
  );
}

export default App;

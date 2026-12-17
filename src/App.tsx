import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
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
  KORB_CANON_CONFIG,
  SENSEI_CANON_CONFIG,
  loadSavedCustomCharacter,
  saveCustomCharacter,
} from './game/canon';
import { soundFX } from './game/audio';
import {
  resolveP1FighterChoice, type P1FighterChoice,
} from './game/fighterMode';

/** Canon/custom config for a fielded P1 (Korb/Sensei included). */
function p1ConfigFor(choice: P1FighterChoice, custom: CharacterConfig): CharacterConfig {
  switch (resolveP1FighterChoice(choice)) {
    case 'korb': return KORB_CANON_CONFIG;
    case 'sensei': return SENSEI_CANON_CONFIG;
    case 'custom': return custom;
    default: return AJAYE_CANON_CONFIG;
  }
}
type FiveSleevesEngine = import('./game/FiveSleevesEngine').FiveSleevesEngine;
import { MainMenu } from './components/MainMenu';
import { TitleScreen } from './components/TitleScreen';
import { GUILD_PARENT_ORIGIN, isGuildBridgeActive, reportGuildScreenState, requestGuildExit, requestGuildQuickSettings, setGuildControllersHandlers, setGuildHostCommandHandler } from './game/guildBridge';
import { LocalCoopPanel } from './components/LocalCoopPanel';
import {
  slotHudIdentities, splitGeometry, splitHudLayout, type SlotIndex,
} from './game/splitscreen';
type LocalCoopView = import('./game/FiveSleevesEngine').LocalCoopView;
import { homeGuideDestination } from './game/universalUi';
import { PauseMenu } from './components/PauseMenu';
import { TouchControls, type TouchAction } from './components/TouchControls';
import { type ActiveInputKind } from './game/inputManager';
import { LoadingScreen } from './components/LoadingScreen';
import type { PanelTab } from './components/PresentationPanel';
// saveTransfer is dynamically imported in the export/import handlers —
// it is only needed on those clicks, not for first paint.

// Heavy mode/panel UI is code-split: the menu shell loads first, and the
// Three.js engine chunk (dynamically imported below) plus these panels are
// fetched on demand instead of blocking first paint.
const StoryHUD = lazy(() => import('./components/StoryHUD').then((m) => ({ default: m.StoryHUD })));
const FightingHUD = lazy(() => import('./components/FightingHUD').then((m) => ({ default: m.FightingHUD })));
const CharacterStudio = lazy(() => import('./components/CharacterStudio').then((m) => ({ default: m.CharacterStudio })));
const PresentationPanel = lazy(() => import('./components/PresentationPanel').then((m) => ({ default: m.PresentationPanel })));
const ArenaLadder = lazy(() => import('./components/ArenaLadder').then((m) => ({ default: m.ArenaLadder })));
const BossRush = lazy(() => import('./components/BossRush').then((m) => ({ default: m.BossRush })));
const Raid = lazy(() => import('./components/Raid').then((m) => ({ default: m.Raid })));
const PrestigePanel = lazy(() => import('./components/PrestigePanel').then((m) => ({ default: m.PrestigePanel })));
const Leaderboards = lazy(() => import('./components/Leaderboards').then((m) => ({ default: m.Leaderboards })));
const GuildSocial = lazy(() => import('./components/GuildSocial').then((m) => ({ default: m.GuildSocial })));
const Marketplace = lazy(() => import('./components/Marketplace').then((m) => ({ default: m.Marketplace })));
const TokenShopPanel = lazy(() => import('./components/TokenShopPanel').then((m) => ({ default: m.TokenShopPanel })));
const HomeBasePanel = lazy(() => import('./components/HomeBase').then((m) => ({ default: m.HomeBasePanel })));
const ArmouryPanel = lazy(() => import('./components/ArmouryPanel').then((m) => ({ default: m.ArmouryPanel })));
const MountsPanel = lazy(() => import('./components/Mounts').then((m) => ({ default: m.MountsPanel })));
const MinigamesHub = lazy(() => import('./components/MinigamesHub').then((m) => ({ default: m.MinigamesHub })));
const BattlePassPanel = lazy(() => import('./components/BattlePass').then((m) => ({ default: m.BattlePassPanel })));
const ReplayControls = lazy(() => import('./components/Leaderboards').then((m) => ({ default: m.ReplayControls })));

const Tutorial = lazy(() => import('./components/Tutorial').then((m) => ({ default: m.Tutorial })));
const Book1Chapter1Panel = lazy(() => import('./components/Book1Chapter1Panel').then((m) => ({ default: m.Book1Chapter1Panel })));
const PartyBar = lazy(() => import('./components/PartyBar').then((m) => ({ default: m.PartyBar })));
const NpcStoryPanel = lazy(() => import('./components/NpcStoryPanel').then((m) => ({ default: m.NpcStoryPanel })));
const StoryScene = lazy(() => import('./components/StoryScene').then((m) => ({ default: m.StoryScene })));
const SleeveScreen = lazy(() => import('./components/SleeveScreen').then((m) => ({ default: m.SleeveScreen })));
const FieldSystemsPanel = lazy(() => import('./components/FieldSystemsPanel').then((m) => ({ default: m.FieldSystemsPanel })));
import { sceneForQuest, type StoryScene as StorySceneDef } from './game/storyScenes';
import { createCheatSession } from './game/ranksCheats';
import {
  BINDINGS_CHANGED_EVENT, loadBindings, translateKeyboardCode,
} from './game/bindings';
import {
  loadDevCodeState, redeemDevCode, saveDevCodeState,
} from './game/devcodes';
import type { BossRushResultsView } from './components/BossRush';
import type { RaidResultsView, RaidStartChoice } from './components/Raid';
import { StyleRankPlaque, PhotoModeOverlay } from './components/StyleBestsPhoto';
import {
  commitTutorialChange, loadTutorialState, type TutorialState,
} from './game/tutorial';
import { createParty, type PartyState } from './game/party';
import { DEFAULT_PHOTO, PHOTO_FILTER_CSS, bestsStatesEqual, commitBestsChange, loadBests, saveBests, updateBests, type PersonalBests, type PhotoState } from './game/style-bests-photo';
import {
  bgmCueForMode, effectiveReducedMotion, effectiveScreenShake, effectiveTouchUi,
  loadSettingsWithRevision, saveSettingsWithRevision,
  modeTransitionKind, launchSequenceModel, LAUNCH_SESSION_KEY, consumeLaunchTitleReturn,
  TRANSITION_FADE_MS, unlockedAchievements, type PresentationSettings,
} from './game/presentation';
import {
  loadPrestige, mergeAchievementIds, mergeBests, prestigeEligibility,
  prestigeSummary as prestigeSummaryText, prestigeTitle, recordPrestige,
  commitPrestigeChange, type PrestigeState,
} from './game/prestige';
import { LaunchSequence } from './components/StartupOverlay';
import { cipherAvailable, routeForModeChange, transitionPlan } from './game/handoverSystems';
import { unsavedExitRisk } from './game/exitGuard';
import { signatureFor } from './game/combatDepth';
import { hasStorySave } from './game/unifiedStore';
import { I18nProvider, useI18n } from './i18n/i18n';
import { formatNumber, translate, type LocaleCode, type MessageKey } from './i18n/locales';
import { AnnouncerProvider, useAnnounce } from './components/accessibility';
import { useMenuNavigation } from './components/menuNavigation';
import {
  ARENA_RUNGS, commitLadderChange, ladderStatesEqual, loadLadder, rankTitle,
  recordArenaResult, resetLadder, saveLadder,
  type ArenaLadderState, type ArenaResult, type ArenaRung,
} from './game/arenaLadder';
import {
  BOSS_RUSH_BOSSES, BOSS_RUSH_TOTAL, bossRushFighterConfig, formatRunTime,
  bossRushBestStatesEqual, commitBossRushBestChange, loadBossRushBest,
  recordBossRushRun, resetBossRushBest, saveBossRushBest,
  type BossRushBest,
} from './game/bossRush';
import {
  addReplay, bestGhostFor, loadGhostEnabled, loadReplays, parseReplay,
  commitReplaysChange, removeReplay, replayLabel, saveGhostEnabled, type MatchReplay,
} from './game/replay';
import {
  addArenaEntry, addBossRushEntry, addRaidEntry, clearLeaderboards,
  commitLeaderboardsChange, leaderboardsStatesEqual, loadLeaderboards,
  saveLeaderboards, type LeaderboardStore,
} from './game/leaderboards';
import {
  RAIDS, commitRaidRecordsChange, loadRaidRecords, raidBest, raidById,
  raidFighterConfig, raidPhaseModifiers, raidRecordsStatesEqual, raidStageIndex,
  raidUnlocked, recordRaidRun, resetRaidRecords, saveRaidRecords,
  totalRaidClears, type RaidDef, type RaidRecords,
} from './game/raid';
import { WardrobePanel, WardrobePlaque } from './components/Wardrobe';
import { loadSeasonal, seasonalProgress, seasonalWindow } from './game/seasonal';
import {
  claimDailyLogin, commitDailyLoginChange, dailyLoginStatesEqual,
  dailyLoginSummary, loadDailyLogin, saveDailyLogin,
  type DailyLoginState,
} from './game/dailyLogin';
import { createShareCardBlob } from './game/shareCard';
import {
  commitGuildSocialChange, guildContribution, guildSocialStatesEqual,
  guildSocialSummary, loadGuildSocial, saveGuildSocial,
  type GuildSocialState,
} from './game/guildSocial';
import type { RemotePartyUpdate } from './game/remoteOperatives';
import {
  commitSocialDailyChange, loadSocialDaily, recordDailyQuestEvent,
  saveSocialDaily, socialDailyStatesEqual,
  type SocialDailyCommitStatus, type SocialDailyState,
} from './game/socialDaily';
import {
  commitMarketplaceChange, loadMarketplace, marketplaceStatesEqual,
  marketplaceSummary, saveMarketplace,
  type MarketplaceState,
} from './game/marketplace';
import {
  EMPTY_EMOTE_STATE, activeEmote, commitWardrobeChange, emoteCooldownRemainingMs,
  equipCosmetic, loadWardrobe, mergeWardrobeUnlocks, saveWardrobe,
  tryTriggerEmote, wardrobeStatesEqual,
  wardrobeSummary as wardrobeSummaryText, wardrobeVisual,
  type CosmeticCategory, type EmoteState, type WardrobeMilestones, type WardrobeState,
} from './game/wardrobe';
import {
  commitHomeBaseChange, homeBaseStatesEqual,
  homeBaseSummary as homeBaseSummaryText, loadHomeBase, mergeHomeBaseUnlocks,
  saveHomeBase, type HomeBaseState,
} from './game/homeBase';
import {
  armourStatesEqual, armourSummary, commitArmouryChange, loadArmoury,
  saveArmoury, type ArmourState,
} from './game/armourAccessories';
import { baseHomeMarker } from './game/baseBuilding';
import {
  commitMountChange, effectiveSelectedMount, loadMounts, mergeMountUnlocks,
  mountStatesEqual, mountSummary as mountSummaryText,
  recordSummon, saveMounts, selectMount, type MountState,
} from './game/mounts';
import {
  commitMinigamesBest, loadMinigamesBest, minigamesBestEqual,
  minigamesSummary, saveMinigamesBest, type MinigamesBest,
} from './game/minigames';
import {
  commitNpcStoryChange, loadNpcStory, mergeNpcStoryStates,
  npcStoryStatesEqual, saveNpcStory, type NpcStoryState,
} from './game/npcStory';
import {
  battlePassSummary as battlePassSummaryText, claimAllBattlePassTiers,
  claimBattlePassTier, commitBattlePassChange, loadBattlePass,
  mergeBattlePassStates, totalBattlePassClaims,
  type BattlePassRecords, type BattlePassState,
} from './game/battlePass';

// Title-return marker: consumed exactly once per page load. Cached at
// module scope so StrictMode's double-invoked state initializer cannot
// consume it on the discarded pass and then replay on a title return;
// a plain reload re-evaluates the module and replays the sequence.
let bootTitleReturn: boolean | null = null;
function consumeBootTitleReturn(): boolean {
  if (bootTitleReturn === null) bootTitleReturn = consumeLaunchTitleReturn();
  return bootTitleReturn;
}

const INITIAL_STATS: PlayerStats = {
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
  fieldTools: { ownedTools: ['reed-fishing-rod'], bait: { 'crumb-bait': 3 }, fish: {}, cookedFish: 0, caughtSpecies: [], totalCaught: 0, totalCooked: 0, spotCooldowns: {} },
  gathering: { tools: { shovel: 40, hoe: 40, sickle: 40 }, materials: { timber: 3, stone: 2, 'grain-seed': 3, 'greens-seed': 2 }, foods: {}, plots: {}, holes: {}, cooldowns: {}, elapsed: 0, totals: { dug: 0, planted: 0, harvested: 0, gathered: 0, crafted: 0 } },
  scentLabel: 'Scent faint',
  survivalDebuff: '',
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
  materials: { salvage: 2, fibre: 2, 'cell-scrap': 1, herb: 1 },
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
  ownedUpgrades: [], devGrantedItems: [], devPermissions: [],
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
    speaker: 'REBIND',
    text: 'Year 2036. Five years post-collapse. Rebind link synced to Ajaye’s left-forearm Sleeve.',
  },
  {
    id: 'boot-2',
    speaker: 'REBIND',
    text: 'Rule 01: Rebind stabilises the world; it does not fix it.',
  },
  {
    id: 'boot-3',
    speaker: 'REBIND',
    text: 'Align the 4 Elemental Pylons, gather Shards for the Supply Shop [B], and confront the Tower Warden north.',
  },
];

/** Announces screen changes to screen readers (polite, not on first load). */
function ModeAnnouncer({ mode }: { mode: GameMode }) {
  const announce = useAnnounce();
  const { t } = useI18n();
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) { firstRef.current = false; return; }
    const key: MessageKey = mode === 'boss-rush' ? 'mode.bossRush' : mode === 'raid' ? 'mode.raid' : `mode.${mode}` as MessageKey;
    announce(t('app.modeChanged', { mode: t(key) }));
    // t identity changes with locale; announcing on locale change alone
    // would be noise (the language change itself is announced in Settings).
  }, [mode]);
  return null;
}

/** Announces summon/dismount (incl. combat auto-dismount) to screen readers. */
function MountAnnouncer({ mountedId, mountName }: { mountedId: string | null; mountName: string | null }) {
  const announce = useAnnounce();
  const prevRef = useRef<{ id: string | null; name: string | null }>({ id: null, name: null });
  useEffect(() => {
    const prev = prevRef.current;
    if (mountedId && mountedId !== prev.id) {
      announce(`${mountName ?? 'Mount'} summoned. Shift boosts on mount stamina. Comma dismounts.`);
    } else if (!mountedId && prev.id) {
      announce(`${prev.name ?? 'Mount'} dismissed. You are on foot.`);
    }
    prevRef.current = { id: mountedId, name: mountName ?? prev.name };
  }, [mountedId, mountName, announce]);
  return null;
}

export function App() {
  useMenuNavigation();
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FiveSleevesEngine | null>(null);

  const [mode, setMode] = useState<GameMode>('menu');
  // Title flow: startup ident -> title screen -> main menu (mode select),
  // like the 3D game. Pause freezes the engine (see effect below).
  const [titleOpen, setTitleOpen] = useState(true);
  const [pauseOpen, setPauseOpen] = useState(false);
  // Local co-op (Guild-owned slots embedded; standalone pairing panel).
  const [coopView, setCoopView] = useState<LocalCoopView | null>(null);
  const [coopPanelOpen, setCoopPanelOpen] = useState(false);
  const [disconnectPause, setDisconnectPause] = useState(false);
  const coopViewRef = useRef<LocalCoopView | null>(null);
  coopViewRef.current = coopView;
  // Arena command-list modal: pauses the bout exactly like the pause
  // menu, without opening it. Holders are tracked so overlapping
  // pause+moves never double-shift run clocks or unpause early.
  const [movesOpen, setMovesOpen] = useState(false);
  const pauseStartedRef = useRef<number | null>(null);
  const pauseHoldersRef = useRef<Set<string>>(new Set());
  const [canResumeStory, setCanResumeStory] = useState(false);
  const [initialSettings] = useState(() => loadSettingsWithRevision());
  const [settings, setSettings] = useState<PresentationSettings>(initialSettings.settings);
  const settingsRevisionRef = useRef(initialSettings.revision);
  // Latest settings for the async engine bootstrap (difficulty etc. may
  // change in the menu before the Three.js chunk finishes loading).
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // Auto-detect active input device: touch, keyboard+mouse, or gamepad.
  // Switching to a controller or keyboard+mouse automatically hides the
  // touch overlay when touchControls === 'auto' so HUD controls reclaim space.
  const [activeInput, setActiveInput] = useState<ActiveInputKind>(() =>
    typeof window !== 'undefined'
    && (window.matchMedia?.('(pointer: coarse)').matches === true || navigator.maxTouchPoints > 0)
      ? 'touch'
      : 'keyboard');
  const lastTouchMsRef = useRef(0);
  useEffect(() => {
    const onTouch = () => {
      lastTouchMsRef.current = performance.now();
      setActiveInput('touch');
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        lastTouchMsRef.current = performance.now();
        setActiveInput('touch');
      } else if (e.pointerType === 'mouse' && performance.now() - lastTouchMsRef.current > 750) {
        setActiveInput('mouse'); // touch/mouse hide glyph hint bar
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key && e.key !== 'Unidentified' && !e.repeat) setActiveInput('keyboard');
    };
    // Connection alone is not last-used input; engine onGamepadActivity
    // (real buttons/axes) switches to pad glyphs. No connect flicker.
    const onGamepadConnected = () => {};
    window.addEventListener('touchstart', onTouch, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('gamepadconnected', onGamepadConnected);
    return () => {
      window.removeEventListener('touchstart', onTouch);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('gamepadconnected', onGamepadConnected);
    };
  }, []);
  const touchUi = effectiveTouchUi(settings, activeInput === 'touch');
  const gamepadUiHandlerRef = useRef<(action: 'pause' | 'map') => void>(() => {});
  useEffect(() => {
    if (!titleOpen) return;
    try {
      setCanResumeStory(hasStorySave(
        typeof localStorage !== 'undefined' ? localStorage : null));
    }
    catch { setCanResumeStory(false); }
  }, [titleOpen, mode]);
  const [assetsReady, setAssetsReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState(12);
  const [loadStage, setLoadStage] = useState('Initializing 3D renderer...');
  const [loadingVisible, setLoadingVisible] = useState(true);
  const [loadingFadingOut, setLoadingFadingOut] = useState(false);
  const muted = settings.muted;
  const cameraSensitivity = settings.cameraSensitivity;
  // Launch sequence (platinum 2026-12-16): Studioz ident FIRST on cold
  // launch, then 30s Logo 1 showcase, then title. No menu/loading
  // before the ident; settings/saves already loaded above, engine chunk
  // preloads behind the videos, engine construction (heavy WebGL/world
  // build) waits until the ident ends. Plays every cold launch incl.
  // same-session reload; only a settings opt-out or the explicit
  // title-return marker (set before a reload-style exit-to-title,
  // consumed once) suppresses it. In-app exit-to-title never replays
  // and sets no marker. Replay intro forces it.
  const [launchModel, setLaunchModel] = useState(() => {
    const titleReturn = consumeBootTitleReturn();
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    return launchSequenceModel({
      titleReturn,
      launchIntro: settings.launchIntro, launchShowcase: settings.launchShowcase,
      reducedMotion: effectiveReducedMotion(settings),
      saveData: connection?.saveData === true
        || window.matchMedia?.('(prefers-reduced-data: reduce)').matches === true,
      effectiveType: connection?.effectiveType ?? '',
    });
  });
  const [launchDone, setLaunchDone] = useState(!launchModel.show);
  const [launchNonce, setLaunchNonce] = useState(0);
  const identDoneRef = useRef<{ promise: Promise<void>; resolve: () => void } | null>(null);
  if (!identDoneRef.current) {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => { resolve = r; });
    identDoneRef.current = { promise, resolve };
    if (!launchModel.show || launchModel.mode === 'static') resolve();
  }
  useEffect(() => {
    if (launchModel.show) {
      try { sessionStorage.setItem(LAUNCH_SESSION_KEY, '1'); } catch { /* completion marker only, never a suppressor */ }
    }
    document.getElementById('launch-cover')?.remove();
    const w = window as unknown as { __bootTiming?: Record<string, unknown> };
    w.__bootTiming = { ...(w.__bootTiming || {}), identMountedAt: performance.now(), sequenceShown: launchModel.show };
    // Preload title art behind the ident (settings/saves already local).
    const img = new Image(); img.decoding = 'async';
    img.src = `${import.meta.env.BASE_URL}backgrounds/title-menu-bg.jpg`;
  }, []);
  // Sakura Haze title BGM starts exactly once per launch/replay, only
  // after Darkness Awaits preview audio has faded/stopped (LaunchSequence
  // onDone) and only when sound was enabled + settings allow it.
  const [musicTrack, setMusicTrack] = useState<MusicTrackId>('off');
  const titleBgmStartedRef = useRef(false);
  const replayIntro = useCallback(() => {
    // Replay over the title: stop whatever BGM is playing first so it
    // never doubles with the ident / Darkness Awaits preview track;
    // Sakura Haze restarts once via onDone below.
    titleBgmStartedRef.current = false;
    soundFX.setMusicTrack('off');
    setMusicTrack('off');
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    setLaunchModel(launchSequenceModel({
      force: true,
      launchIntro: true, launchShowcase: true,
      reducedMotion: effectiveReducedMotion(settingsRef.current),
      saveData: connection?.saveData === true,
      effectiveType: connection?.effectiveType ?? '',
    }));
    setLaunchDone(false);
    setLaunchNonce((n) => n + 1);
  }, []);
  // Menu<->game fade veil (skipped under reduced motion).
  const [veilKind, setVeilKind] = useState<'menu-to-game' | 'game-to-menu' | null>(null);
  const [veilRoute, setVeilRoute] = useState<string | null>(null);
  const prevModeRef = useRef<GameMode>('menu');
  useEffect(() => {
    const kind = modeTransitionKind(prevModeRef.current, mode);
    const route = routeForModeChange(prevModeRef.current, mode);
    prevModeRef.current = mode;
    if (!kind || effectiveReducedMotion(settings)) return;
    setVeilKind(kind);
    setVeilRoute(route);
    const timer = window.setTimeout(() => { setVeilKind(null); setVeilRoute(null); },
      (route ? transitionPlan(route).durationMs : TRANSITION_FADE_MS) + 60);
    return () => window.clearTimeout(timer);
    // settings is read for the reduced-motion guard at transition time only
  }, [mode]);
  const [atmosphere, setAtmosphere] = useState<AtmospherePreset>('cycle');
  const [rainEnabled, setRainEnabled] = useState(false);
  const [weather, setWeather] = useState<WeatherKind>('clear');
  const [autoWeather, setAutoWeather] = useState(true);
  const [panelTab, setPanelTab] = useState<PanelTab | null>(null);
  const [fieldOpen, setFieldOpen] = useState(false);
  // Achievement-unlocked cheats (ranksCheats.ts, mirrored with the 3D
  // game). Session is cheat-assisted (sticky) once any cheat is used:
  // achievements freeze at activation and leaderboards/bests pause.
  const cheatSessionRef = useRef(createCheatSession({ mode: 'free-roam' }));
  const bindingsRef = useRef(loadBindings(
    typeof localStorage !== 'undefined' ? localStorage : null));
  useEffect(() => {
    const reload = () => {
      bindingsRef.current = loadBindings(
        typeof localStorage !== 'undefined' ? localStorage : null);
    };
    window.addEventListener(BINDINGS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(BINDINGS_CHANGED_EVENT, reload);
  }, []);
  const [cheatSnapshot, setCheatSnapshot] = useState(() => cheatSessionRef.current.snapshot());
  const [frozenAchievementIds, setFrozenAchievementIds] = useState<string[] | null>(null);
  const [bests, setBests] = useState<PersonalBests>(() => loadBests());
  const [photo, setPhoto] = useState<PhotoState>(DEFAULT_PHOTO);
  // Daily login streak + display-only plaques (UTC, on-device; see
  // dailyLogin.ts). Claiming grants nothing and sends nothing.
  const [dailyLogin, setDailyLogin] = useState<DailyLoginState>(() => loadDailyLogin());
  const [dailyLoginNotice, setDailyLoginNotice] = useState('');
  const [party, setParty] = useState<PartyState>(() => createParty([]));
  const [raidParty, setRaidParty] = useState<PartyState>(() => createParty([]));
  const [tutorial, setTutorial] = useState<TutorialState>(() => loadTutorialState());
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [book1Open, setBook1Open] = useState(false);
  const [ladder, setLadder] = useState<ArenaLadderState>(() => loadLadder());
  // Active ladder match: rung being fought, fighter choice, banked result.
  const [arenaRun, setArenaRun] = useState<{ rung: number; p1Choice: P1FighterChoice; result: ArenaResult | null } | null>(null);
  const arenaRecordedRef = useRef<string | null>(null);
  // Boss Rush: personal best plus the live run (boss index, run clock start,
  // splits, banked results). activeBossRunIdRef guards the delayed
  // next-boss / results transitions so abandoning or restarting a run can
  // never let a stale timer advance the wrong run.
  // New Game+ / Prestige record (tier, carried achievements/cosmetics/bests).
  const [prestige, setPrestige] = useState<PrestigeState>(() => loadPrestige());
  const [prestigeOpen, setPrestigeOpen] = useState(false);
  const [bossBest, setBossBest] = useState<BossRushBest>(() => loadBossRushBest());
  const [bossRun, setBossRun] = useState<{
    runId: number;
    bossIndex: number;
    p1Choice: P1FighterChoice;
    startedAtMs: number;
    bossesCleared: number;
    splitsMs: number[];
    finalElapsedMs: number | null;
    results: BossRushResultsView | null;
  } | null>(null);
  const [runClockMs, setRunClockMs] = useState(0);
  const bossRunIdRef = useRef(0);
  const activeBossRunIdRef = useRef<number | null>(null);
  const bossRecordedRef = useRef<string | null>(null);
  const bossTimeoutRef = useRef<number | null>(null);
  // Raid / World Boss: records plus the live attempt (raid, phase index,
  // run-clock start, splits, banked results), guarded like Boss Rush so a
  // stale timer can never advance an abandoned/restarted attempt.
  const [raidRecords, setRaidRecords] = useState<RaidRecords>(() => loadRaidRecords());
  const [raidRun, setRaidRun] = useState<{
    runId: number;
    raidId: string;
    phaseIndex: number;
    p1Choice: P1FighterChoice;
    difficulty: RaidStartChoice['difficulty'];
    ngTier: number;
    startedAtMs: number;
    phasesCleared: number;
    splitsMs: number[];
    finalElapsedMs: number | null;
    results: RaidResultsView | null;
  } | null>(null);
  const [raidClockMs, setRaidClockMs] = useState(0);
  const raidRunIdRef = useRef(0);
  const activeRaidRunIdRef = useRef<number | null>(null);
  const raidRecordedRef = useRef<string | null>(null);
  const raidTimeoutRef = useRef<number | null>(null);
  // Records & Replays: local leaderboard history, replay/ghost library,
  // ghost-racer toggle and replay playback chrome state.
  const [leaderboards, setLeaderboards] = useState<LeaderboardStore>(() => loadLeaderboards());
  const [replays, setReplays] = useState<MatchReplay[]>(() => loadReplays());
  const [ghostEnabled, setGhostEnabled] = useState<boolean>(() => loadGhostEnabled());
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [replayNotice, setReplayNotice] = useState('');
  const [playback, setPlayback] = useState<{
    replay: MatchReplay; progressMs: number; playing: boolean; speed: number;
  } | null>(null);
  const lastReplayRef = useRef<MatchReplay | null>(null);

  const closeTutorial = useCallback((furthestStep: number) => {
    setTutorial((prev) => {
      const next = { ...prev, seen: true, step: Math.max(prev.step, furthestStep) };
      return commitTutorialChange({ base: prev, next }).state;
    });
    setTutorialOpen(false);
  }, []);

  const completeTutorial = useCallback(() => {
    setTutorial((prev) => {
      const next = { seen: true, completed: true, step: prev.step };
      return commitTutorialChange({ base: prev, next }).state;
    });
    setTutorialOpen(false);
  }, []);
  const [, setSystemMotionTick] = useState(0);

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return;
    const onChange = () => setSystemMotionTick((v) => v + 1);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);

  const [stats, setStats] = useState<PlayerStats>(INITIAL_STATS);
  const activeDomainRef = useRef(stats.activeDomain);
  activeDomainRef.current = stats.activeDomain;
  // Invited peer-party presence -> engine remote-operative markers.
  // Latest update is kept so a party joined before the engine chunk
  // loads is applied on construction; presence only, never sim state.
  const peerPartyRef = useRef<RemotePartyUpdate | null>(null);
  const handlePeerPartyChange = useCallback((update: RemotePartyUpdate) => {
    peerPartyRef.current = update;
    engineRef.current?.setRemoteParty(update);
  }, []);
  const getLocalPresence = useCallback(
    () => engineRef.current?.getLocalPresence(activeDomainRef.current) ?? null,
    []);
  const [missions, setMissions] = useState<MissionObjective[]>([]);
  const [nearbyPrompt, setNearbyPrompt] = useState<NearbyPrompt>({ type: null, label: '' });
  const [bossStatus, setBossStatus] = useState<BossStatus>({ active: false, name: '', hp: 0, maxHp: 1 });
  const [damageNumbers, setDamageNumbers] = useState<DamageNumber[]>([]);
  const [minimap, setMinimap] = useState<MinimapSnapshot>(INITIAL_MINIMAP);
  const [fightState, setFightState] = useState<FightingState>(INITIAL_FIGHT_STATE);
  const [cipherOpen, setCipherOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [sleeveOpen, setSleeveOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [cipherLogs, setCipherLogs] = useState<CipherLogEntry[]>(INITIAL_CIPHER_LOGS);

  // Wardrobe cosmetics + emotes (display-only, zero gameplay stats).
  const [wardrobe, setWardrobe] = useState<WardrobeState>(() => loadWardrobe());
  // Guild/clan + friends local shell (display-only, this device only).
  const [guildSocial, setGuildSocial] = useState<GuildSocialState>(() => loadGuildSocial());
  const [guildOpen, setGuildOpen] = useState(false);
  // Party plan / drafts / notices / gift queue / daily quests: local shell,
  // account-gated sends disabled, endpoint null (see socialDaily.ts).
  const [socialDaily, setSocialDaily] = useState<SocialDailyState>(() => loadSocialDaily());
  const socialDailyRef = useRef(socialDaily);
  socialDailyRef.current = socialDaily;
  const applySocialDaily = useCallback((next: SocialDailyState): SocialDailyCommitStatus => {
    const result = commitSocialDailyChange({ base: socialDailyRef.current, next });
    socialDailyRef.current = result.state;
    setSocialDaily(result.state);
    return result.status;
  }, []);
  const feedDailyQuest = useCallback((event: string, payload: { id?: string; amount?: number } = {}) => {
    const base = socialDailyRef.current;
    const recorded = recordDailyQuestEvent(base, event, payload);
    if (socialDailyStatesEqual(recorded.state, base)) return;
    let result = commitSocialDailyChange({ base, next: recorded.state });
    if (result.status === 'stale') {
      // Another tab moved the slot: adopt it, then replay this one real
      // play event onto the stored progress once instead of losing it
      // or overwriting the other tab.
      const replay = recordDailyQuestEvent(result.state, event, payload);
      if (!socialDailyStatesEqual(replay.state, result.state)) {
        result = commitSocialDailyChange({ base: result.state, next: replay.state });
      }
    }
    socialDailyRef.current = result.state;
    setSocialDaily(result.state);
  }, []);
  // Trading/marketplace local shell (display-only drafts + watchlist;
  // inventory counts derive from stats, never from this slot).
  const [marketplace, setMarketplace] = useState<MarketplaceState>(() => loadMarketplace());
  const [marketplaceOpen, setMarketplaceOpen] = useState(false);
  const [tokenShopOpen, setTokenShopOpen] = useState(false);
  // Home Base housing shell (display-only plot; unlocks derive from the
  // same milestones as the wardrobe — see homeBase.ts).
  const [homeBase, setHomeBase] = useState<HomeBaseState>(() => loadHomeBase());
  const [homeBaseOpen, setHomeBaseOpen] = useState(false);
  // Armour & accessories (armourAccessories.ts): own persisted slot;
  // worn bonuses delta-apply in the engine, Shard buys/sells settle
  // through engine.adjustShards (fail-closed, never credits).
  const [armoury, setArmoury] = useState<ArmourState>(() => loadArmoury());
  const armouryRef = useRef(armoury);
  armouryRef.current = armoury;
  const [armouryOpen, setArmouryOpen] = useState(false);
  const [homeBaseNotice, setHomeBaseNotice] = useState('');
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [wardrobeNotice, setWardrobeNotice] = useState('');
  // Mounts & summonable vehicles (story traversal; unlocks derive from the
  // same milestones as the wardrobe — see mounts.ts).
  const [mounts, setMounts] = useState<MountState>(() => loadMounts());
  const [mountsOpen, setMountsOpen] = useState(false);
  // Guild Minigames hub shell (Sleeve Fishing playable, locked slots beside
  // it; display-only records on this device — see minigames.ts).
  const [minigamesBest, setMinigamesBest] = useState<MinigamesBest>(() => loadMinigamesBest());
  const [minigamesOpen, setMinigamesOpen] = useState(false);
  const [minigamesPhase, setMinigamesPhase] = useState<'hub' | 'traverse'>('hub');
  const traversePhaseRef = useRef(false);
  const guestInputRef = useRef<Record<number, import('./game/phonePad').PadInput>>({});
  const openTraverse = useCallback(() => {
    setTitleOpen(false); setPanelTab(null); setPauseOpen(false);
    setMinigamesPhase('traverse'); traversePhaseRef.current = true;
    setMinigamesOpen(true);
  }, []);
  // Battle pass / season pass display-only shell (free track plaques
  // tied to the seasonal festival; see battlePass.ts).
  const [battlePass, setBattlePass] = useState<BattlePassState>(() => loadBattlePass());
  const [battlePassOpen, setBattlePassOpen] = useState(false);
  // Branching NPC dialogue / region chapters / schedules (display-only).
  const [npcStory, setNpcStory] = useState<NpcStoryState>(() => loadNpcStory());
  const [npcStoryOpen, setNpcStoryOpen] = useState(false);
  const [npcDialogueId, setNpcDialogueId] = useState<string | null>(null);
  // Staged story/NPC dialogue scene (storyScenes.ts): presentation only,
  // skippable, camera staged in-engine; grants/completes nothing.
  const [activeStoryScene, setActiveStoryScene] = useState<StorySceneDef | null>(null);
  const [mountNotice, setMountNotice] = useState('');
  const [seasonalBadges, setSeasonalBadges] = useState<string[]>(() => loadSeasonal().badges);
  const [emoteState, setEmoteState] = useState<EmoteState>(EMPTY_EMOTE_STATE);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [emoteNowMs, setEmoteNowMs] = useState(() => Date.now());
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

  // Wardrobe unlock milestones: every source the game already records.
  const wardrobeMilestones: WardrobeMilestones = {
    achievementIds: mergeAchievementIds(
      prestige.carriedAchievementIds,
      unlockedAchievements(stats, fightState),
    ),
    arenaHighestCleared: ladder.highestCleared,
    bossRushBestBossesCleared: bossBest.bestBossesCleared,
    bossRushClears: bossBest.clears,
    prestigeHighestTier: prestige.highestTier,
    seasonalBadges,
  };
  // Season-pass progress derives from the same records, plus daily
  // plaques and the live festival's objectives. Points are never stored.
  const battlePassWindow = seasonalWindow();
  const battlePassObjectives = battlePassWindow.active
    ? seasonalProgress(battlePassWindow, loadSeasonal(), stats)
    : [];
  const battlePassObjectivesComplete = battlePassObjectives.filter((o) => o.complete).length;
  const battlePassRecords: BattlePassRecords = {
    ...wardrobeMilestones,
    dailyTotalClaims: dailyLogin.totalClaims,
    seasonalObjectivesComplete: battlePassObjectivesComplete,
    seasonalObjectivesTotal: battlePassObjectives.length,
  };
  const battlePassAchievementKey = wardrobeMilestones.achievementIds.join(',');
  const handleClaimBattlePassTier = useCallback(
  (tierId: string): 'claimed' | 'claimed-session-only' | 'refused' => {
    // Merge the stored slot first so a claim from another tab/window
    // (or an earlier session-only claim) is never overwritten by this
    // tab's stale copy — same rule the daily plaque already follows.
    const base = mergeBattlePassStates(battlePass, loadBattlePass());
    const result = claimBattlePassTier(base, battlePassWindow, battlePassRecords, tierId);
    if (!result.claimed) { setBattlePass(base); return 'refused'; }
    const commit = commitBattlePassChange({ base, next: result.state });
    const persisted = commit.status === 'saved';
    setBattlePass(commit.state);
    soundFX.playCipherBlip();
    appendCipherLog('REBIND', `Season Pass tier ${result.tier.tier} plaque claimed (${battlePassWindow.event.title}). Display-only — no stats, no cost.${persisted ? '' : ' Storage unavailable, so it may not persist on this device.'}`);
    return persisted ? 'claimed' : 'claimed-session-only';
    // battlePassWindow/battlePassRecords are rebuilt each render from the
    // primitive records below.
  }, [battlePass, battlePassWindow.instance, battlePassWindow.active,
    battlePassAchievementKey, ladder.highestCleared, bossBest.bestBossesCleared,
    bossBest.clears, prestige.highestTier, seasonalBadges, dailyLogin.totalClaims,
    battlePassObjectivesComplete, appendCipherLog]);
  const handleClaimAllBattlePass = useCallback(
  (): { claimedCount: number; persisted: boolean } => {
    const base = mergeBattlePassStates(battlePass, loadBattlePass());
    const { state: next, claimedCount } = claimAllBattlePassTiers(
      base, battlePassWindow, battlePassRecords,
    );
    if (claimedCount === 0) { setBattlePass(base); return { claimedCount: 0, persisted: true }; }
    const commit = commitBattlePassChange({ base, next });
    const persisted = commit.status === 'saved';
    setBattlePass(commit.state);
    soundFX.playCipherBlip();
    appendCipherLog('REBIND', `Season Pass: ${claimedCount} tier plaque${claimedCount === 1 ? '' : 's'} claimed (${battlePassWindow.event.title}). Display-only — no stats, no cost.${persisted ? '' : ' Storage unavailable, so they may not persist on this device.'}`);
    return { claimedCount, persisted };
    // See handleClaimBattlePassTier for the dependency note.
  }, [battlePass, battlePassWindow.instance, battlePassWindow.active,
    battlePassAchievementKey, ladder.highestCleared, bossBest.bestBossesCleared,
    bossBest.clears, prestige.highestTier, seasonalBadges, dailyLogin.totalClaims,
    battlePassObjectivesComplete, appendCipherLog]);
  const selectedMount = effectiveSelectedMount(mounts, wardrobeMilestones);
  const selectedMountId = selectedMount?.id ?? null;
  const selectedMountRef = useRef(selectedMountId);
  selectedMountRef.current = selectedMountId;
  const wardrobeVisualNow = wardrobeVisual(wardrobe, wardrobeMilestones);
  const wardrobeVisualRef = useRef(wardrobeVisualNow);
  wardrobeVisualRef.current = wardrobeVisualNow;
  const wardrobeAchievementKey = wardrobeMilestones.achievementIds.join(',');

  // Bank milestone-derived unlocks into the persisted wardrobe slot so a
  // later story reset can never re-lock them; announce each batch once.
  // Banking merges from the STORED slot and commits transactionally: a
  // stale tab must never overwrite another tab's banked unlocks/look,
  // and a failed write is announced as session-only, never as banked.
  useEffect(() => {
    const stored = loadWardrobe();
    const { state: next, newlyUnlocked } = mergeWardrobeUnlocks(stored, wardrobeMilestones);
    if (newlyUnlocked.length === 0) {
      if (!wardrobeStatesEqual(stored, wardrobe)) setWardrobe(stored);
      return;
    }
    const result = commitWardrobeChange({ base: stored, next });
    if (result.status === 'stale') { setWardrobe(result.state); return; }
    const names = newlyUnlocked.map((c) => c.name).join(', ');
    if (result.status === 'saved') {
      setWardrobe(result.state);
      setWardrobeNotice(`Wardrobe unlocked: ${names} (display-only).`);
      appendCipherLog('REBIND', `Wardrobe unlocked: ${names}. Display-only — no stats, no cost.`);
    } else {
      if (!wardrobeStatesEqual(result.state, wardrobe)) setWardrobe(result.state);
      setWardrobeNotice(`Wardrobe unlocked: ${names} (display-only). Storage unavailable, so the unlock could not be banked on this device yet — it stays usable while its milestone holds.`);
      appendCipherLog('REBIND', `Wardrobe unlocked: ${names}. Display-only — no stats, no cost. Storage unavailable, so it could not be banked yet.`);
    }
    // wardrobeMilestones is rebuilt each render; its primitive fields are
    // the real dependencies.
  }, [wardrobe, wardrobeAchievementKey, ladder.highestCleared, bossBest.bestBossesCleared,
    bossBest.clears, prestige.highestTier, seasonalBadges, appendCipherLog]);

  useEffect(() => {
    if (!wardrobeNotice) return;
    const timer = window.setTimeout(() => setWardrobeNotice(''), 7000);
    return () => window.clearTimeout(timer);
  }, [wardrobeNotice]);

  // Bank milestone-derived home-base unlocks into the persisted slot so a
  // later story reset can never re-lock them; announce each batch once.
  // Merges from the STORED slot and commits transactionally — this slot
  // also carries the Shard-paid base, so a stale tab overwriting it (or
  // a failed write announced as banked) would eat real progress.
  useEffect(() => {
    const stored = loadHomeBase();
    const { state: next, newlyUnlocked } = mergeHomeBaseUnlocks(stored, wardrobeMilestones);
    if (newlyUnlocked.length === 0) {
      if (!homeBaseStatesEqual(stored, homeBase)) setHomeBase(stored);
      return;
    }
    const result = commitHomeBaseChange({ base: stored, next });
    if (result.status === 'stale') { setHomeBase(result.state); return; }
    const names = newlyUnlocked.map((item) => item.name).join(', ');
    if (result.status === 'saved') {
      setHomeBase(result.state);
      setHomeBaseNotice(`Home Base unlocked: ${names} (display-only).`);
      appendCipherLog('REBIND', `Home Base unlocked: ${names}. Display-only — no stats, no cost.`);
    } else {
      if (!homeBaseStatesEqual(result.state, homeBase)) setHomeBase(result.state);
      setHomeBaseNotice(`Home Base unlocked: ${names} (display-only). Storage unavailable, so the unlock could not be banked on this device yet — it stays usable while its milestone holds.`);
      appendCipherLog('REBIND', `Home Base unlocked: ${names}. Display-only — no stats, no cost. Storage unavailable, so it could not be banked yet.`);
    }
    // wardrobeMilestones is rebuilt each render; its primitive fields are
    // the real dependencies.
  }, [homeBase, wardrobeAchievementKey, ladder.highestCleared, bossBest.bestBossesCleared,
    bossBest.clears, prestige.highestTier, seasonalBadges, appendCipherLog]);

  useEffect(() => {
    if (!homeBaseNotice) return;
    const timer = window.setTimeout(() => setHomeBaseNotice(''), 7000);
    return () => window.clearTimeout(timer);
  }, [homeBaseNotice]);

  // Bank milestone-derived mount unlocks into the persisted slot so a
  // later story reset can never re-lock them; announce each batch once.
  // Merges from the STORED slot and commits transactionally, so a stale
  // tab never overwrites another tab's unlocks/selection/summons and a
  // failed write is never announced as banked.
  useEffect(() => {
    const stored = loadMounts();
    const { state: next, newlyUnlocked } = mergeMountUnlocks(stored, wardrobeMilestones);
    if (mountStatesEqual(next, stored)) {
      if (!mountStatesEqual(stored, mounts)) setMounts(stored);
      return;
    }
    const result = commitMountChange({ base: stored, next });
    if (result.status === 'stale') { setMounts(result.state); return; }
    if (result.status === 'saved') {
      setMounts(result.state);
      if (newlyUnlocked.length > 0) {
        const names = newlyUnlocked.map((m) => m.name).join(', ');
        setMountNotice(`Mount unlocked: ${names} — summon with [,] in Story Mode.`);
        appendCipherLog('REBIND', `Mount unlocked: ${names}. Select it in Mounts, summon with [,] in Story Mode.`);
      }
    } else {
      if (!mountStatesEqual(result.state, mounts)) setMounts(result.state);
      if (newlyUnlocked.length > 0) {
        const names = newlyUnlocked.map((m) => m.name).join(', ');
        setMountNotice(`Mount unlocked: ${names} — summon with [,] in Story Mode. Storage unavailable, so the unlock could not be banked on this device yet — it stays usable while its milestone holds.`);
        appendCipherLog('REBIND', `Mount unlocked: ${names}. Storage unavailable, so it could not be banked yet.`);
      }
    }
    // wardrobeMilestones is rebuilt each render; its primitive fields are
    // the real dependencies.
  }, [mounts, wardrobeAchievementKey, ladder.highestCleared, bossBest.bestBossesCleared,
    bossBest.clears, prestige.highestTier, seasonalBadges, appendCipherLog]);

  useEffect(() => {
    if (!mountNotice) return;
    const timer = window.setTimeout(() => setMountNotice(''), 7000);
    return () => window.clearTimeout(timer);
  }, [mountNotice]);

  // Push the selected mount (+ reduced-motion) into the engine; it only
  // ever summons this mount, and only in story mode out of combat.
  const mountReducedMotion = effectiveReducedMotion(settings);
  useEffect(() => {
    engineRef.current?.setSelectedMount(selectedMountId, mountReducedMotion);
  }, [selectedMountId, mountReducedMotion]);

  const handleSelectMount = useCallback((mountId: string) => {
    // Transactional select: rebase once onto a newer stored slot (another
    // tab) instead of overwriting it; a failed write reverts the pick
    // and says so, instead of showing a selection a reload undoes.
    let base = mounts;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { state: next, selected } = selectMount(base, wardrobeMilestones, mountId);
      if (!selected) { setMounts(base); return; }
      const result = commitMountChange({ base, next });
      if (result.status === 'stale' && attempt === 0) { base = result.state; continue; }
      setMounts(result.state);
      if (result.status === 'saved') {
        soundFX.playCipherBlip();
        setMountNotice('');
      } else {
        setMountNotice(result.status === 'stale'
          ? 'Mounts changed in another tab or window, so that selection was not applied. The latest mounts are shown — try again.'
          : 'Storage unavailable, so that mount selection was not saved. Free up space or leave private mode, then try again.');
      }
      return;
    }
    // wardrobeMilestones is rebuilt each render; select reads the latest.
  }, [mounts, wardrobeAchievementKey, ladder.highestCleared, bossBest.bestBossesCleared,
    bossBest.clears, prestige.highestTier, seasonalBadges]);

  const handleToggleMount = useCallback(() => {
    const result = engineRef.current?.toggleMount();
    if (!result?.mounted) return;
    // Summon record commits like select; a failed/stale write keeps the
    // ride (gameplay already happened) but never fakes the record.
    let base = mounts;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const commit = commitMountChange({ base, next: recordSummon(base) });
      if (commit.status === 'stale' && attempt === 0) { base = commit.state; continue; }
      setMounts(commit.state);
      if (commit.status !== 'saved') {
        setMountNotice('Summoned — but storage unavailable, so this summon could not be recorded on this device.');
      }
      return;
    }
  }, [mounts]);

  // Push the equipped look onto the player-side rigs whenever it changes.
  useEffect(() => {
    engineRef.current?.setWardrobeVisual(wardrobeVisualNow);
    // wardrobeVisualNow is rebuilt each render; compare by value instead.
  }, [wardrobeVisualNow.outfitColor, wardrobeVisualNow.palettePrimary,
    wardrobeVisualNow.paletteSecondary, wardrobeVisualNow.auraColor]);

  const handleEquipCosmetic = useCallback((category: CosmeticCategory, cosmeticId: string) => {
    // Transactional equip, mirroring mount select: rebase once onto a
    // newer stored slot; a failed write reverts the look and says so.
    let base = wardrobe;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { state: next, equipped } = equipCosmetic(base, wardrobeMilestones, category, cosmeticId);
      if (!equipped) { setWardrobe(base); return; }
      const result = commitWardrobeChange({ base, next });
      if (result.status === 'stale' && attempt === 0) { base = result.state; continue; }
      setWardrobe(result.state);
      if (result.status === 'saved') {
        soundFX.playCipherBlip();
        setWardrobeNotice('');
      } else {
        setWardrobeNotice(result.status === 'stale'
          ? 'Wardrobe changed in another tab or window, so that equip was not applied. The latest look is shown — try again.'
          : 'Storage unavailable, so that equip was not saved. Free up space or leave private mode, then try again.');
      }
      return;
    }
    // wardrobeMilestones is rebuilt each render; equip reads the latest.
  }, [wardrobe, wardrobeAchievementKey, ladder.highestCleared, bossBest.bestBossesCleared,
    bossBest.clears, prestige.highestTier, seasonalBadges]);

  const handleEmote = useCallback((emoteId: string) => {
    const reducedMotion = effectiveReducedMotion(settings);
    const result = tryTriggerEmote(emoteState, emoteId, Date.now(), reducedMotion);
    if (!result.accepted) return; // cooldown/unknown: wheel shows the wait
    setEmoteState(result.state);
    setEmoteNowMs(Date.now());
    setEmoteOpen(false);
    engineRef.current?.playEmote(result.emote.pose, result.emote.durationMs, reducedMotion);
  }, [emoteState, settings]);

  // Tick while an emote bubble/cooldown is live so both expire on time.
  useEffect(() => {
    if (emoteState.cooldownUntilMs <= Date.now() && emoteState.endsAtMs <= Date.now()) return;
    const interval = window.setInterval(() => setEmoteNowMs(Date.now()), 100);
    return () => window.clearInterval(interval);
  }, [emoteState]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let engine: FiveSleevesEngine | null = null;
    let cancelled = false;
    // Preload the engine chunk behind the ident (idle-scheduled), but
    // defer construction (WebGL/world build) until the ident ends so
    // video decode is not main-thread blocked.
    const idle = () => new Promise<void>((r) => {
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: object) => void }).requestIdleCallback;
      if (ric) ric(() => r(), { timeout: 800 }); else window.setTimeout(r, 30);
    });
    void (async () => {
      await idle();
      const { FiveSleevesEngine: Engine } = await import('./game/FiveSleevesEngine');
      const w = window as unknown as { __bootTiming?: Record<string, unknown> };
      w.__bootTiming = { ...(w.__bootTiming || {}), engineChunkPreloadedAt: performance.now() };
      await identDoneRef.current!.promise;
      await idle();
      if (cancelled) return;
      w.__bootTiming = { ...(w.__bootTiming || {}), engineConstructStartedAt: performance.now() };
      engine = new Engine(mount, {
      onStatsChange: (next) => setStats(next),
      onMissionsChange: (next) => setMissions(next),
      onFightingChange: (next) => setFightState(next),
      onNearbyPrompt: (next) => setNearbyPrompt(next),
      onBossChange: (next) => setBossStatus(next),
      onDamageNumber: (dmg) => pushDamageNumber(dmg),
      onMinimapUpdate: (snap) => setMinimap(snap),
      onCipherComms: (speaker, text) => appendCipherLog(speaker, text),
      onNpcDialogue: (npc) => {
        setNpcDialogueId(npc.id);
        setNpcStoryOpen(true);
      },
      onInteractCipher: () => {
        setCipherOpen(true);
        appendCipherLog('CIPHER', 'Not Valerie. Not a copy. Cipher. Diagnostic link is open.');
      },
      onAssetReady: () => {
        setLoadProgress(100);
        setLoadStage('Sector 01 ready');
        setAssetsReady(true);
      },
      onLoadProgress: (progress: number, stage: string) => {
        setLoadProgress(progress);
        setLoadStage(stage);
      },
      onReplayRecorded: (replay) => {
        // Sealed before the match-over state emits, so the arena/boss-rush
        // banking effects below can link this replay to their entry.
        lastReplayRef.current = replay;
        setReplays((prev) => commitReplaysChange({ base: prev, next: addReplay(prev, replay) }).state);
      },
      onReplayProgress: (progressMs, _durationMs, finished) => {
        setPlayback((prev) => (prev
          ? { ...prev, progressMs, playing: finished ? false : prev.playing }
          : prev));
      },
        onPartyChange: (next) => setParty(next),
        onRaidPartyChange: (next) => setRaidParty(next),
        onLocalCoopChange: (view) => setCoopView(view),
        onLocalCoopDisconnect: () => setDisconnectPause(true),
        onGamepadActivity: () => setActiveInput('gamepad'),
        onGamepadUiAction: (action) => gamepadUiHandlerRef.current(action),
      });
      engineRef.current = engine;
      engine.setCameraSensitivity(settingsRef.current.cameraSensitivity);
      engine.setCameraPrefs({
        distance: settingsRef.current.cameraDistance, fov: settingsRef.current.cameraFov,
      });
      engine.setScreenShakeEnabled(effectiveScreenShake(settingsRef.current));
      engine.setAtmospherePrefs({ reducedMotion: effectiveReducedMotion(settingsRef.current) });
      engine.setDifficulty(settingsRef.current.difficulty);
      engine.setFpsSettings({
        fpsCap: settingsRef.current.fpsCap,
        showFpsCounter: settingsRef.current.showFpsCounter,
        quality: settingsRef.current.quality,
        renderScale: settingsRef.current.renderScale,
      });
      if (peerPartyRef.current) engine.setRemoteParty(peerPartyRef.current);
      engine.setWardrobeVisual(wardrobeVisualRef.current);
      engine.setSelectedMount(selectedMountRef.current, effectiveReducedMotion(settingsRef.current));
      engine.setArmourState(armouryRef.current);
    })();

    return () => {
      cancelled = true;
      engine?.dispose();
      engineRef.current = null;
    };
  }, [appendCipherLog, pushDamageNumber]);

  useEffect(() => {
    if (!loadingVisible || !launchDone) return; // finishing-loading gate starts after intro
    if (assetsReady) {
      setLoadingFadingOut(true);
      const t = window.setTimeout(() => setLoadingVisible(false), 380);
      return () => window.clearTimeout(t);
    }
    const safety = window.setTimeout(() => {
      setLoadingFadingOut(true);
      window.setTimeout(() => setLoadingVisible(false), 380);
    }, 12000);
    return () => window.clearTimeout(safety);
  }, [assetsReady, loadingVisible, launchDone]);

  const holdPause = useCallback((holder: string) => {
    if (pauseHoldersRef.current.size === 0) pauseStartedRef.current = Date.now();
    pauseHoldersRef.current.add(holder);
  }, []);
  const releasePause = useCallback((holder: string) => {
    pauseHoldersRef.current.delete(holder);
    if (pauseHoldersRef.current.size > 0) return;
    // Shift live Boss Rush / Raid run clocks by the paused span so pause
    // (menu or moves modal) never inflates a recorded time.
    if (pauseStartedRef.current !== null) {
      const pausedMs = Date.now() - pauseStartedRef.current;
      pauseStartedRef.current = null;
      if (pausedMs > 0) {
        setBossRun((run) => (run && !run.results && run.finalElapsedMs === null
          ? { ...run, startedAtMs: run.startedAtMs + pausedMs } : run));
        setRaidRun((run) => (run && !run.results && run.finalElapsedMs === null
          ? { ...run, startedAtMs: run.startedAtMs + pausedMs } : run));
      }
    }
  }, []);
  const openPause = useCallback(() => {
    holdPause('pause-menu');
    setPauseOpen(true);
  }, [holdPause]);
  const closePause = useCallback(() => {
    releasePause('pause-menu');
    setPauseOpen(false);
  }, [releasePause]);
  const handleMovesOpenChange = useCallback((open: boolean) => {
    if (open) holdPause('moves-modal');
    else releasePause('moves-modal');
    setMovesOpen(open);
  }, [holdPause, releasePause]);
  gamepadUiHandlerRef.current = (action) => {
    if (action === 'pause') {
      if (pauseOpen) closePause();
      else if (mode === 'story' || mode === 'fighting' || mode === 'customizer') openPause();
    } else if (action === 'map' && mode === 'story' && !pauseOpen) {
      setMapOpen((v) => !v);
      setShopOpen(false);
      setSkillsOpen(false);
    }
  };
  useEffect(() => {
    const paused = pauseOpen || movesOpen || disconnectPause;
    engineRef.current?.setPaused(paused);
    if (paused) engineRef.current?.clearTouchInput();
  }, [pauseOpen, movesOpen, disconnectPause, mode]);
  // Rejoin (or slot drop) ends the disconnect pause automatically.
  useEffect(() => {
    if (disconnectPause && coopView && coopView.awaiting.length === 0) {
      setDisconnectPause(false);
    }
  }, [disconnectPause, coopView]);
  // Guild lobby slots/input -> engine. Exact-origin bridge only;
  // standalone this never fires and the pairing panel drives instead.
  useEffect(() => {
    setGuildControllersHandlers({
      onSlotsState: (state) => engineRef.current?.setSlotsState(state),
      onSlotInput: (slot, _seq, input) => {
        guestInputRef.current[slot] = input;
        engineRef.current?.setSlotInput(slot, input);
      },
    });
    return () => setGuildControllersHandlers({});
  }, []);
  // Leaving gameplay (results lobby, quit, mode change) ends any pause.
  useEffect(() => {
    if (mode === 'menu' || mode === 'arena' || mode === 'boss-rush' || mode === 'raid') {
      pauseStartedRef.current = null;
      pauseHoldersRef.current.clear();
      setPauseOpen(false);
      setMovesOpen(false);
    }
  }, [mode]);


  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || (e.target instanceof HTMLElement && e.target.isContentEditable)) return;
      // Player remaps for menu/map/mount: translate to canonical codes
      // (Escape/KeyM/Comma); a canonical key rebound away goes inert here.
      // Non-rebindable shortcuts (P/B/T/Slash/Period) pass through.
      // Home / Guide opens Quick Settings (FPS/audio/controls + exit
      // actions); toggles shut when already open. Tablist Home keeps
      // its tab-navigation meaning.
      if (e.code === 'Home' && !(e.target instanceof HTMLElement
        && e.target.closest('[role="tablist"]'))) {
        e.preventDefault();
        // Home/guide embedded: Guild host overlay (music controls
        // there; host pauses a playing game behind it). Standalone:
        // local Quick Settings below.
        if (homeGuideDestination(isGuildBridgeActive()) === 'guild-overlay') {
          requestGuildQuickSettings();
          return;
        }
        if (panelTab === 'settings') { setPanelTab(null); return; }
        if (mode === 'story' || mode === 'fighting' || mode === 'customizer') openPause();
        setPanelTab('settings');
        return;
      }
      const translated = translateKeyboardCode(bindingsRef.current, e.code);
      const code = translated ?? '__rebound-away__';
      // While a modal dialog is open, game shortcuts must not fire behind
      // it (Escape still closes; the dialog's focus trap handles the rest).
      if (activeStoryScene) return; // scene owns keyboard/gamepad until closed
      if (movesOpen) return; // command-list modal owns keyboard (focus trap: Esc/Tab)
      if ((pauseOpen || sleeveOpen || panelTab || recordsOpen || prestigeOpen || wardrobeOpen || guildOpen || marketplaceOpen || tokenShopOpen || homeBaseOpen || armouryOpen || mountsOpen || minigamesOpen || battlePassOpen || tutorialOpen || npcStoryOpen || fieldOpen) && code !== 'Escape') return;
      if ((mode === 'story' || mode === 'fighting') && code === 'KeyP') {
        setPhoto((v) => ({ ...v, open: !v.open }));
      } else if (code === 'Period' && !panelTab && !wardrobeOpen && !recordsOpen && !prestigeOpen && !guildOpen && !marketplaceOpen && !tokenShopOpen && !homeBaseOpen && !armouryOpen && !mountsOpen && !minigamesOpen && !battlePassOpen) {
        setEmoteOpen((v) => !v);
      } else if (code === 'Escape') {
        // Panels stacked above pause close back to pause first.
        if (pauseOpen && (panelTab || tutorialOpen || sleeveOpen)) {
          setPanelTab(null); setTutorialOpen(false); setSleeveOpen(false);
          return;
        }
        if (pauseOpen) { closePause(); return; }
        if (minigamesOpen && traversePhaseRef.current && !panelTab) {
          window.dispatchEvent(new CustomEvent('sleeves:traverse-pause'));
          return;
        }
        const anyModal = sleeveOpen || panelTab || recordsOpen || prestigeOpen || wardrobeOpen
          || guildOpen || marketplaceOpen || tokenShopOpen || homeBaseOpen || armouryOpen || mountsOpen || minigamesOpen
          || battlePassOpen || tutorialOpen || npcStoryOpen || fieldOpen || shopOpen || mapOpen || skillsOpen
          || emoteOpen || photo.open;
        if (!anyModal && (mode === 'story' || mode === 'fighting' || mode === 'customizer')) {
          openPause();
          return;
        }
        if (!anyModal && mode === 'menu' && !titleOpen) { setTitleOpen(true); return; }
        setPanelTab(null);
        setRecordsOpen(false);
        setPrestigeOpen(false);
        setWardrobeOpen(false);
        setMarketplaceOpen(false);
        setTokenShopOpen(false);
        setHomeBaseOpen(false);
        setArmouryOpen(false);
        setMountsOpen(false);
        setMinigamesOpen(false);
        setBattlePassOpen(false);
        setGuildOpen(false);
        setFieldOpen(false);
        setNpcStoryOpen(false);
        setEmoteOpen(false);
        setPhoto((v) => (v.open ? { ...v, open: false } : v));
        setShopOpen(false); setMapOpen(false); setSkillsOpen(false); setSleeveOpen(false);
      } else if (mode === 'story' && code === 'Slash' && !e.repeat) {
        setSleeveOpen((v) => !v); setShopOpen(false); setMapOpen(false); setSkillsOpen(false);
      } else if (mode === 'story') {
        if (code === 'KeyB') {
          setShopOpen((v) => !v);
          setMapOpen(false);
          setSkillsOpen(false);
        } else if (code === 'KeyM') {
          setMapOpen((v) => !v);
          setShopOpen(false);
          setSkillsOpen(false);
        } else if (code === 'KeyT') {
          setSkillsOpen((v) => !v);
          setShopOpen(false);
          setMapOpen(false);
        } else if (code === 'Comma' && !e.repeat) {
          // Summon/dismount the selected mount (all letters are taken;
          // comma sits beside the emote period key).
          handleToggleMount();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, titleOpen, pauseOpen, movesOpen, openPause, closePause, sleeveOpen, panelTab, wardrobeOpen, recordsOpen, prestigeOpen, guildOpen, marketplaceOpen, tokenShopOpen, homeBaseOpen, armouryOpen, mountsOpen, minigamesOpen, battlePassOpen, tutorialOpen, npcStoryOpen, fieldOpen, shopOpen, mapOpen, skillsOpen, emoteOpen, photo.open, activeStoryScene, handleToggleMount]);

  useEffect(() => {
    if (cheatSessionRef.current.leaderboardsPaused) return;
    setBests((prev) => {
      const next = updateBests(prev, stats, fightState);
      if (next === prev) return prev;
      // Transactional: a stale tab merges its bests onto the stored
      // slot instead of lowering another tab's records; a failed write
      // keeps the old bests rather than announcing unbanked ones.
      let commit = commitBestsChange({ base: prev, next });
      if (commit.status === 'stale') {
        commit = commitBestsChange({
          base: commit.state, next: mergeBests(commit.state, next),
        });
      }
      return commit.state;
    });
  }, [stats, fightState]);

  // Daily quests (socialDaily.ts): fed only by real stat/mission/fight
  // deltas observed here — never retroactively, never self-reported.
  const dailyQuestPrevRef = useRef<null | {
    defeated: number; level: number; pylons: number; zone: string;
    missionsDone: string[]; mountedId: string | null; senseiKey: string;
  }>(null);
  useEffect(() => {
    const missionsDone = missions.filter((m) => m.completed || m.status === 'complete').map((m) => m.id);
    const senseiKey = fightState.phase === 'match-over' && fightState.winner === 'p1'
      && fightState.p2Id === 'sensei'
      ? `${fightState.round}-${fightState.p1Wins}-${fightState.p2Wins}` : '';
    const prev = dailyQuestPrevRef.current;
    dailyQuestPrevRef.current = {
      defeated: stats.defeatedCount, level: stats.level,
      pylons: new Set(stats.pylonsActivated).size, zone: stats.zoneId,
      missionsDone, mountedId: stats.mountedId, senseiKey,
    };
    if (!prev) return; // first observation is the baseline, not progress
    if (stats.defeatedCount > prev.defeated) {
      feedDailyQuest('enemy-down', { amount: stats.defeatedCount - prev.defeated });
    }
    if (stats.level > prev.level) feedDailyQuest('level-up', { amount: stats.level - prev.level });
    const pylons = new Set(stats.pylonsActivated).size;
    if (pylons > prev.pylons) feedDailyQuest('tower-channel', { amount: pylons - prev.pylons });
    if (stats.zoneId !== prev.zone) feedDailyQuest('place-visited', { id: stats.zoneId });
    for (const id of missionsDone) {
      if (!prev.missionsDone.includes(id)) feedDailyQuest('quest-complete', { id });
    }
    if (stats.mountedId && stats.mountedId !== prev.mountedId) feedDailyQuest('mount-summon');
    if (senseiKey && senseiKey !== prev.senseiKey) feedDailyQuest('sensei-spar-win');
  }, [stats, missions, fightState, feedDailyQuest]);

  useEffect(() => {
    const savedSettings = saveSettingsWithRevision(settings, {
      baseRevision: settingsRevisionRef.current,
    });
    settingsRevisionRef.current = savedSettings.revision;
    if (savedSettings.stale) setSettings(savedSettings.settings);
    soundFX.setMusicVolume(settings.musicVolume);
    soundFX.setSfxVolume(settings.sfxVolume);
    soundFX.setMuted(settings.muted);
    engineRef.current?.setCameraSensitivity(settings.cameraSensitivity);
    engineRef.current?.setCameraPrefs({
      distance: settings.cameraDistance, fov: settings.cameraFov,
    });
    engineRef.current?.setScreenShakeEnabled(effectiveScreenShake(settings));
    engineRef.current?.setAtmospherePrefs({ reducedMotion: effectiveReducedMotion(settings) });
    engineRef.current?.setDifficulty(settings.difficulty);
    engineRef.current?.setFpsSettings({
      fpsCap: settings.fpsCap, showFpsCounter: settings.showFpsCounter,
      quality: settings.quality, renderScale: settings.renderScale,
    });
    const root = document.documentElement;
    root.style.fontSize = settings.textSize === 'extra-large' ? '125%' : settings.textSize === 'large' ? '112.5%' : '';
    root.classList.toggle('sleeves-high-contrast-root', settings.highContrast);
    return () => { root.style.fontSize = ''; root.classList.remove('sleeves-high-contrast-root'); };
  }, [settings]);

  const handleTouchMove = useCallback((x: number, z: number) => {
    engineRef.current?.setTouchMove(x, z);
  }, []);
  const handleTouchHeld = useCallback((held: 'sprint' | 'block', down: boolean) => {
    engineRef.current?.setTouchHeld(held, down);
  }, []);

  const handleSelectMode = (nextMode: GameMode) => {
    if (settings.autoBgm) {
      const cue = bgmCueForMode(nextMode);
      setMusicTrack(cue.fallbackTrack);
      soundFX.setBgmCue(cue);
    }
    soundFX.playCipherBlip();
    if (nextMode !== 'fighting') {
      setPlayback(null);
      setArenaRun(null);
      // Leaving to any screen abandons a live Boss Rush run / Raid attempt
      // (unrecorded). Raid results reach the lobby via setMode directly,
      // so a banked result is never cleared by this path.
      setBossRun(null);
      activeBossRunIdRef.current = null;
      setRaidRun(null);
      activeRaidRunIdRef.current = null;
      if (raidTimeoutRef.current !== null) window.clearTimeout(raidTimeoutRef.current);
    }
    if (nextMode !== 'menu') setTitleOpen(false);
    setMode(nextMode);
    setMarketplaceOpen(false);
    setTokenShopOpen(false);
    setHomeBaseOpen(false);
    setMountsOpen(false);
    setMinigamesOpen(false);
    setShopOpen(false);
    setMapOpen(false);
    setSkillsOpen(false);
    setSleeveOpen(false);
    if (nextMode === 'customizer') {
      engineRef.current?.rebuildCustomPreview(customConfig);
    }
    // Arena Ladder / Boss Rush / Raid screens sit over the fighting backdrop.
    engineRef.current?.setMode(nextMode === 'arena' || nextMode === 'boss-rush' || nextMode === 'raid' ? 'fighting' : nextMode);
    if (nextMode === 'raid') engineRef.current?.prepareRaidParty();
    else if (nextMode !== 'fighting') engineRef.current?.clearRaidParty();
  };

  // Universal exit actions: save story progress before leaving, always.
  const saveBeforeExit = useCallback(() => {
    engineRef.current?.saveStoryProgress();
  }, []);
  const exitToTitle = useCallback(() => {
    saveBeforeExit();
    setPanelTab(null);
    closePause();
    setTitleOpen(true);
    handleSelectMode('menu');
  }, [saveBeforeExit, closePause, settings]);
  const exitToMenu = useCallback(() => {
    saveBeforeExit();
    setPanelTab(null);
    closePause();
    handleSelectMode('menu');
  }, [saveBeforeExit, closePause, settings]);
  const returnToGuild = useCallback(() => {
    saveBeforeExit();
    // Embedded: exact-origin bridge exit. Standalone: navigate to the
    // canonical Guild origin (guild-world.vercel.app, verified 2026-12-15).
    if (!requestGuildExit()) window.location.assign(GUILD_PARENT_ORIGIN);
  }, [saveBeforeExit]);
  // Confirm exits only where save-first cannot preserve progress:
  // live match or unbanked arena/boss/raid run (exitGuard.ts).
  const exitAtRisk = unsavedExitRisk({
    mode,
    matchLive: mode === 'fighting' && !fightState.winner,
    arenaRunActive: Boolean(arenaRun && !arenaRun.result),
    bossRunActive: Boolean(bossRun && !bossRun.results),
    raidRunActive: Boolean(raidRun && !raidRun.results),
  });

  // Guild host commands + screen.state (exact-origin bridge only).
  const hostPausedRef = useRef(false);
  useEffect(() => {
    setGuildHostCommandHandler((command) => {
      if (command === 'pause') {
        if ((mode === 'story' || mode === 'fighting' || mode === 'customizer') && !pauseOpen) {
          hostPausedRef.current = true;
          openPause();
        }
      } else if (command === 'resume') {
        if (hostPausedRef.current) { hostPausedRef.current = false; closePause(); }
      } else if (command === 'exit-to-title') {
        hostPausedRef.current = false;
        if (titleOpen) return;
        if (exitAtRisk) openPause(); // confirm in pause, save-first there
        else exitToTitle();
      }
    });
    return () => setGuildHostCommandHandler(null);
  }, [mode, pauseOpen, titleOpen, exitAtRisk, openPause, closePause, exitToTitle]);
  useEffect(() => {
    reportGuildScreenState(titleOpen ? 'title'
      : pauseOpen || panelTab ? 'paused'
      : mode === 'story' || mode === 'fighting' || mode === 'customizer'
        ? 'playing' : 'paused');
  }, [titleOpen, pauseOpen, panelTab, mode]);

  const handleToggleMute = () => {
    setSettings((prev) => ({ ...prev, muted: !prev.muted }));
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
    setSettings((prev) => ({ ...prev, cameraSensitivity: val }));
  };

  const handleCipherCommand = (cmd: 'scan' | 'identity' | 'collapse') => {
    if (!cipherAvailable(stats.towerStabilized)) {
      appendCipherLog('REBIND', 'Cipher appears only after the first tower is stabilised.');
      return;
    }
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
  ) => {
    engineRef.current?.triggerAction(action);
  };

  const handleStartFightMatch = (
    p1: CharacterConfig,
    opponentId: string,
    vsMode: FightVsMode,
    stageId: FightingStageId,
  ) => {
    // Rematch from a ladder result restarts the same rung with its modifiers.
    if (vsMode === 'arena-ladder' && arenaRun) {
      startArenaRung(arenaRun.rung, arenaRun.p1Choice);
      return;
    }
    // Restart from a Boss Rush match restarts the whole run from boss 1.
    if (vsMode === 'boss-rush' && bossRun) {
      startBossRush(bossRun.p1Choice);
      return;
    }
    // Restart from a Raid phase restarts the whole attempt from phase 1.
    if (vsMode === 'raid' && raidRun) {
      startRaid({
        raidId: raidRun.raidId, p1Choice: raidRun.p1Choice,
        difficulty: raidRun.difficulty, ngTier: raidRun.ngTier,
      });
      return;
    }
    engineRef.current?.startFightMatch(p1, opponentId, vsMode, stageId);
  };

  const startArenaRung = useCallback((rungNumber: number, p1ChoiceIn: P1FighterChoice) => {
    const p1Choice = resolveP1FighterChoice(p1ChoiceIn);
    const rung: ArenaRung | undefined = ARENA_RUNGS.find((r) => r.rung === rungNumber);
    if (!rung) return;
    arenaRecordedRef.current = null;
    setBossRun(null);
    activeBossRunIdRef.current = null;
    setRaidRun(null);
    activeRaidRunIdRef.current = null;
    setArenaRun({ rung: rungNumber, p1Choice, result: null });
    setMode('fighting');
    engineRef.current?.setMode('fighting');
    // Optimistic intro so the select screen never flashes behind the ladder.
    setFightState((prev) => ({
      ...prev, phase: 'intro', vsMode: 'arena-ladder', stageId: rung.stageId,
      arcadeStage: rung.rung, arcadeTotalStages: ARENA_RUNGS.length, winner: null,
      bannerText: `RUNG ${rung.rung} — ${rung.title.toUpperCase()}`,
    }));
    const config = p1ConfigFor(p1Choice, customConfig);
    engineRef.current?.setPendingGhost(
      ghostEnabled ? bestGhostFor(replays, 'arena-ladder', rung.rung) : null,
    );
    void engineRef.current?.startFightMatch(config, rung.opponentId, 'arena-ladder', rung.stageId, rung.rung, {
      p2HpMultiplier: rung.p2HpMultiplier,
      timerSeconds: rung.timerSeconds,
      p1StartEnergy: rung.p1StartEnergy,
      aiAggroBonus: rung.aiAggroBonus,
      bannerLabel: `RUNG ${rung.rung}/${ARENA_RUNGS.length} — ${rung.title.toUpperCase()}`,
      totalStages: ARENA_RUNGS.length,
    });
  }, [customConfig, ghostEnabled, replays]);

  // Bank a ladder result exactly once when the match ends.
  useEffect(() => {
    if (!arenaRun || arenaRun.result) return;
    if (fightState.phase !== 'match-over' || !fightState.winner || fightState.vsMode !== 'arena-ladder') return;
    const key = `${arenaRun.rung}-${fightState.p1Wins}-${fightState.p2Wins}-${fightState.winner}`;
    if (arenaRecordedRef.current === key) return;
    arenaRecordedRef.current = key;
    const outcome = {
      won: fightState.winner === 'p1',
      p1Hp: fightState.p1Hp,
      p1Combo: fightState.p1Combo,
      timer: fightState.timer,
      p1Wins: fightState.p1Wins,
    };
    let result = recordArenaResult(ladder, arenaRun.rung, outcome);
    let ladderCommit = commitLadderChange({ base: ladder, next: result.state });
    if (ladderCommit.status === 'stale') {
      // Another tab banked meanwhile: replay this one match onto the
      // stored ladder once so neither result is erased.
      result = recordArenaResult(ladderCommit.state, arenaRun.rung, outcome);
      ladderCommit = commitLadderChange({ base: ladderCommit.state, next: result.state });
    }
    if (ladderCommit.status !== 'saved') {
      appendCipherLog('REBIND', 'Arena result was not banked (storage unavailable); the stored ladder is unchanged.');
    }
    setLadder(ladderCommit.state);
    const replay = lastReplayRef.current;
    const linkedReplay = replay
      && replay.context.vsMode === 'arena-ladder'
      && replay.context.stageIndex === arenaRun.rung
      && Date.now() - Date.parse(replay.createdAt) < 30_000
      ? replay
      : null;
    if (!cheatSessionRef.current.leaderboardsPaused) {
      const storedBoards = loadLeaderboards();
      const boardCommit = commitLeaderboardsChange({
        base: storedBoards,
        next: addArenaEntry(storedBoards, {
      id: `arena-${Date.now().toString(36)}`,
      at: new Date().toISOString(),
      rung: arenaRun.rung,
      rungTitle: ARENA_RUNGS[arenaRun.rung - 1]?.title ?? `Rung ${arenaRun.rung}`,
      won: fightState.winner === 'p1',
      pointsEarned: result.pointsEarned,
      p1Hp: Math.max(0, Math.round(fightState.p1Hp)),
      bestCombo: linkedReplay?.result.bestCombo ?? fightState.p1Combo,
      timerLeft: Math.max(0, Math.round(fightState.timer)),
      newlyCleared: result.newlyCleared,
      replayId: linkedReplay?.id ?? null,
        }),
      });
      if (boardCommit.status !== 'saved') {
        appendCipherLog('REBIND', 'Arena history entry was not banked (storage unavailable).');
      }
      setLeaderboards(boardCommit.state);
    }
    setArenaRun((run) => (run ? { ...run, result } : run));
  }, [arenaRun, fightState, ladder, appendCipherLog]);

  const handleArenaNext = useCallback(() => {
    if (!arenaRun) return;
    startArenaRung(Math.min(ARENA_RUNGS.length, arenaRun.rung + 1), arenaRun.p1Choice);
  }, [arenaRun, startArenaRung]);

  const handleBackToLadder = useCallback(() => {
    setArenaRun(null);
    setMode('arena');
    engineRef.current?.setMode('fighting');
  }, []);

  const startBoss = useCallback((
    p1ChoiceIn: P1FighterChoice,
    bossIndex: number,
    runId: number,
    startedAtMs: number,
    splitsMs: number[],
    bossesCleared: number,
  ) => {
    const boss = BOSS_RUSH_BOSSES[bossIndex];
    if (!boss) return;
    const p1Choice = resolveP1FighterChoice(p1ChoiceIn);
    activeBossRunIdRef.current = runId;
    setArenaRun(null);
    setRaidRun(null);
    activeRaidRunIdRef.current = null;
    setBossRun({
      runId, bossIndex, p1Choice, startedAtMs, bossesCleared, splitsMs,
      finalElapsedMs: null, results: null,
    });
    setRunClockMs(Math.max(0, Date.now() - startedAtMs));
    setMode('fighting');
    engineRef.current?.setMode('fighting');
    // Optimistic intro so the select screen never flashes between bosses.
    setFightState((prev) => ({
      ...prev, phase: 'intro', vsMode: 'boss-rush', stageId: boss.stageId,
      arcadeStage: boss.boss, arcadeTotalStages: BOSS_RUSH_TOTAL, winner: null,
      bannerText: `BOSS ${boss.boss}/${BOSS_RUSH_TOTAL} — ${boss.title.toUpperCase()}`,
    }));
    // Canon isolation: a legacy 'cipher' sleeve never enters as a domain.
    const config = bossRushFighterConfig(p1ConfigFor(p1Choice, customConfig));
    engineRef.current?.setPendingGhost(
      ghostEnabled ? bestGhostFor(replays, 'boss-rush', boss.boss) : null,
    );
    void engineRef.current?.startFightMatch(config, boss.opponentId, 'boss-rush', boss.stageId, boss.boss, {
      p2HpMultiplier: boss.p2HpMultiplier,
      timerSeconds: boss.timerSeconds,
      p1StartEnergy: boss.p1StartEnergy,
      aiAggroBonus: boss.aiAggroBonus,
      bannerLabel: `BOSS ${boss.boss}/${BOSS_RUSH_TOTAL} — ${boss.title.toUpperCase()}`,
      totalStages: BOSS_RUSH_TOTAL,
    });
  }, [customConfig, ghostEnabled, replays]);

  const startBossRush = useCallback((p1Choice: P1FighterChoice) => {
    bossRecordedRef.current = null;
    if (bossTimeoutRef.current !== null) window.clearTimeout(bossTimeoutRef.current);
    const runId = ++bossRunIdRef.current;
    startBoss(p1Choice, 0, runId, Date.now(), [], 0);
  }, [startBoss]);

  // Run clock: plain-text updates only (reduced-motion consistent), frozen
  // the moment the run ends.
  useEffect(() => {
    if (!bossRun || bossRun.results || mode !== 'fighting') return;
    if (bossRun.finalElapsedMs !== null) {
      setRunClockMs(bossRun.finalElapsedMs);
      return;
    }
    const tick = () => setRunClockMs(Math.max(0, Date.now() - bossRun.startedAtMs));
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [bossRun, mode]);

  // Advance the run exactly once per boss match: a win chains straight into
  // the next boss; a loss (or the final win) banks the run and shows the
  // results screen after the match-over banner.
  useEffect(() => {
    if (!bossRun || bossRun.results || bossRun.finalElapsedMs !== null) return;
    if (mode !== 'fighting') return;
    if (fightState.phase !== 'match-over' || !fightState.winner || fightState.vsMode !== 'boss-rush') return;
    if (fightState.arcadeStage !== bossRun.bossIndex + 1) return;
    const key = `${bossRun.runId}-${bossRun.bossIndex}-${fightState.p1Wins}-${fightState.p2Wins}-${fightState.winner}`;
    if (bossRecordedRef.current === key) return;
    bossRecordedRef.current = key;
    const { runId, p1Choice, startedAtMs, bossIndex } = bossRun;
    const elapsedMs = Math.max(0, Date.now() - startedAtMs);
    const won = fightState.winner === 'p1';
    const bossesCleared = bossRun.bossesCleared + (won ? 1 : 0);
    const splitsMs = won ? [...bossRun.splitsMs, elapsedMs] : bossRun.splitsMs;
    if (bossTimeoutRef.current !== null) window.clearTimeout(bossTimeoutRef.current);
    if (won && bossIndex + 1 < BOSS_RUSH_TOTAL) {
      bossTimeoutRef.current = window.setTimeout(() => {
        if (activeBossRunIdRef.current !== runId) return;
        startBoss(p1Choice, bossIndex + 1, runId, startedAtMs, splitsMs, bossesCleared);
      }, 1800);
      return;
    }
    let result = recordBossRushRun(bossBest, { bossesCleared, elapsedMs });
    let bossCommit = commitBossRushBestChange({ base: bossBest, next: result.best });
    if (bossCommit.status === 'stale') {
      result = recordBossRushRun(bossCommit.state, { bossesCleared, elapsedMs });
      bossCommit = commitBossRushBestChange({ base: bossCommit.state, next: result.best });
    }
    if (bossCommit.status !== 'saved') {
      appendCipherLog('REBIND', 'Boss Rush result was not banked (storage unavailable); stored records are unchanged.');
    }
    setBossBest(bossCommit.state);
    const replay = lastReplayRef.current;
    const linkedReplay = replay
      && replay.context.vsMode === 'boss-rush'
      && replay.context.stageIndex === bossIndex + 1
      && Date.now() - Date.parse(replay.createdAt) < 30_000
      ? replay
      : null;
    if (!cheatSessionRef.current.leaderboardsPaused) {
      const storedBoards = loadLeaderboards();
      const boardCommit = commitLeaderboardsChange({
        base: storedBoards,
        next: addBossRushEntry(storedBoards, {
      id: `boss-${runId}-${Date.now().toString(36)}`,
      at: new Date().toISOString(),
      bossesCleared,
      totalBosses: BOSS_RUSH_TOTAL,
      elapsedMs,
      completed: result.completed,
      rank: result.rank,
      displayPoints: result.displayPoints,
      replayId: linkedReplay?.id ?? null,
        }),
      });
      if (boardCommit.status !== 'saved') {
        appendCipherLog('REBIND', 'Boss Rush history entry was not banked (storage unavailable).');
      }
      setLeaderboards(boardCommit.state);
    }
    setRunClockMs(elapsedMs);
    setBossRun((run) => (run && run.runId === runId
      ? { ...run, bossesCleared, splitsMs, finalElapsedMs: elapsedMs, results: { result, splitsMs, p1Choice } }
      : run));
    bossTimeoutRef.current = window.setTimeout(() => {
      if (activeBossRunIdRef.current !== runId) return;
      setMode('boss-rush');
      engineRef.current?.setMode('fighting');
    }, 2200);
  }, [bossRun, bossBest, fightState, mode, startBoss]);

  const startRaidPhase = useCallback((
    choice: RaidStartChoice,
    raid: RaidDef,
    phaseIndex: number,
    runId: number,
    startedAtMs: number,
    splitsMs: number[],
    phasesCleared: number,
  ) => {
    const phase = raid.phases[phaseIndex];
    if (!phase) return;
    activeRaidRunIdRef.current = runId;
    setArenaRun(null);
    setBossRun(null);
    activeBossRunIdRef.current = null;
    setRaidRun({
      runId, raidId: raid.id, phaseIndex, p1Choice: resolveP1FighterChoice(choice.p1Choice),
      difficulty: choice.difficulty, ngTier: choice.ngTier,
      startedAtMs, phasesCleared, splitsMs, finalElapsedMs: null, results: null,
    });
    setRaidClockMs(Math.max(0, Date.now() - startedAtMs));
    setMode('fighting');
    engineRef.current?.setMode('fighting');
    if (phaseIndex === 0) engineRef.current?.prepareRaidParty();
    // Optimistic intro so the select screen never flashes between phases.
    // arcadeStage packs raid*10+phase so replays/ghosts stay per-raid.
    setFightState((prev) => ({
      ...prev, phase: 'intro', vsMode: 'raid', stageId: phase.stageId,
      arcadeStage: raidStageIndex(raid, phase.phase),
      arcadeTotalStages: raid.phases.length, winner: null,
      bannerText: `RAID ${raid.raid} PHASE ${phase.phase}/${raid.phases.length} — ${phase.title.toUpperCase()}`,
    }));
    // Canon isolation: a legacy 'cipher' sleeve never enters as a domain.
    const config = raidFighterConfig(p1ConfigFor(choice.p1Choice, customConfig));
    const mods = raidPhaseModifiers(
      raid, phase, choice.difficulty, choice.ngTier, prestige.tier, config.sleeveDomain,
    );
    engineRef.current?.setPendingGhost(
      ghostEnabled ? bestGhostFor(replays, 'raid', raidStageIndex(raid, phase.phase)) : null,
    );
    void engineRef.current?.startFightMatch(
      config, phase.opponentId, 'raid', phase.stageId, raidStageIndex(raid, phase.phase), {
        p2HpMultiplier: mods.p2HpMultiplier,
        p2DamageMultiplier: mods.p2DamageMultiplier,
        timerSeconds: mods.timerSeconds,
        p1StartEnergy: mods.p1StartEnergy,
        aiAggroBonus: mods.aiAggroBonus,
        bannerLabel: `RAID ${raid.raid} PHASE ${phase.phase}/${raid.phases.length} — ${phase.title.toUpperCase()}`,
        totalStages: raid.phases.length,
      },
    );
  }, [customConfig, ghostEnabled, replays, prestige.tier]);

  const startRaid = useCallback((choice: RaidStartChoice) => {
    const raid = raidById(choice.raidId);
    if (!raid || !raidUnlocked(raidRecords, raid)) return;
    // Raid difficulty is the global difficulty setting (it also drives the
    // CPU and party help in the engine); NG+ selection is capped at the
    // tier actually earned and never changes the prestige record.
    const ngTier = Math.min(Math.max(0, Math.floor(choice.ngTier) || 0), prestige.tier);
    if (choice.difficulty !== settings.difficulty) {
      setSettings((prev) => ({ ...prev, difficulty: choice.difficulty }));
      engineRef.current?.setDifficulty(choice.difficulty);
    }
    raidRecordedRef.current = null;
    if (raidTimeoutRef.current !== null) window.clearTimeout(raidTimeoutRef.current);
    const runId = ++raidRunIdRef.current;
    startRaidPhase({ ...choice, ngTier }, raid, 0, runId, Date.now(), [], 0);
  }, [raidRecords, prestige.tier, settings.difficulty, startRaidPhase]);

  // Raid run clock: plain-text updates only, frozen when the attempt ends.
  useEffect(() => {
    if (!raidRun || raidRun.results || mode !== 'fighting') return;
    if (raidRun.finalElapsedMs !== null) {
      setRaidClockMs(raidRun.finalElapsedMs);
      return;
    }
    const tick = () => setRaidClockMs(Math.max(0, Date.now() - raidRun.startedAtMs));
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [raidRun, mode]);

  // Advance the attempt exactly once per phase match: a win chains into the
  // next phase; a wipe (or the final win) banks the attempt, links the
  // final-phase replay to the leaderboard entry, and shows results.
  useEffect(() => {
    if (!raidRun || raidRun.results || raidRun.finalElapsedMs !== null) return;
    if (mode !== 'fighting') return;
    if (fightState.phase !== 'match-over' || !fightState.winner || fightState.vsMode !== 'raid') return;
    const raid = raidById(raidRun.raidId);
    if (!raid) return;
    if (fightState.arcadeStage !== raidStageIndex(raid, raidRun.phaseIndex + 1)) return;
    const key = `${raidRun.runId}-${raidRun.phaseIndex}-${fightState.p1Wins}-${fightState.p2Wins}-${fightState.winner}`;
    if (raidRecordedRef.current === key) return;
    raidRecordedRef.current = key;
    const { runId, p1Choice, difficulty, ngTier, startedAtMs, phaseIndex } = raidRun;
    const elapsedMs = Math.max(0, Date.now() - startedAtMs);
    const won = fightState.winner === 'p1';
    const phasesCleared = raidRun.phasesCleared + (won ? 1 : 0);
    const splitsMs = won ? [...raidRun.splitsMs, elapsedMs] : raidRun.splitsMs;
    if (raidTimeoutRef.current !== null) window.clearTimeout(raidTimeoutRef.current);
    if (won && phaseIndex + 1 < raid.phases.length) {
      raidTimeoutRef.current = window.setTimeout(() => {
        if (activeRaidRunIdRef.current !== runId) return;
        startRaidPhase(
          { raidId: raid.id, p1Choice, difficulty, ngTier },
          raid, phaseIndex + 1, runId, startedAtMs, splitsMs, phasesCleared,
        );
      }, 1800);
      return;
    }
    let result = recordRaidRun(raidRecords, {
      raidId: raid.id, phasesCleared, elapsedMs, difficulty, ngTier,
    });
    if (!result) return;
    let raidCommit = commitRaidRecordsChange({ base: raidRecords, next: result.records });
    if (raidCommit.status === 'stale') {
      result = recordRaidRun(raidCommit.state, {
        raidId: raid.id, phasesCleared, elapsedMs, difficulty, ngTier,
      }) ?? result;
      raidCommit = commitRaidRecordsChange({ base: raidCommit.state, next: result.records });
    }
    if (raidCommit.status !== 'saved') {
      appendCipherLog('REBIND', 'Raid result was not banked (storage unavailable); stored records are unchanged.');
    }
    setRaidRecords(raidCommit.state);
    const replay = lastReplayRef.current;
    const linkedReplay = replay
      && replay.context.vsMode === 'raid'
      && replay.context.stageIndex === raidStageIndex(raid, phaseIndex + 1)
      && Date.now() - Date.parse(replay.createdAt) < 30_000
      ? replay
      : null;
    if (!cheatSessionRef.current.leaderboardsPaused) {
      const storedBoards = loadLeaderboards();
      const boardCommit = commitLeaderboardsChange({
        base: storedBoards,
        next: addRaidEntry(storedBoards, {
      id: `raid-${runId}-${Date.now().toString(36)}`,
      at: new Date().toISOString(),
      raidId: raid.id,
      raidTitle: raid.title,
      phasesCleared,
      totalPhases: raid.phases.length,
      elapsedMs,
      completed: result.completed,
      rank: result.rank,
      displayPoints: result.displayPoints,
      difficulty,
      ngTier,
      replayId: linkedReplay?.id ?? null,
        }),
      });
      if (boardCommit.status !== 'saved') {
        appendCipherLog('REBIND', 'Raid history entry was not banked (storage unavailable).');
      }
      setLeaderboards(boardCommit.state);
    }
    setRaidClockMs(elapsedMs);
    setRaidRun((run) => (run && run.runId === runId
      ? { ...run, phasesCleared, splitsMs, finalElapsedMs: elapsedMs, results: { result, splitsMs, p1Choice } }
      : run));
    raidTimeoutRef.current = window.setTimeout(() => {
      if (activeRaidRunIdRef.current !== runId) return;
      setMode('raid');
      engineRef.current?.setMode('fighting');
    }, 2200);
  }, [raidRun, raidRecords, fightState, mode, startRaidPhase]);

  const handleWatchReplay = useCallback((replay: MatchReplay) => {
    setRecordsOpen(false);
    setArenaRun(null);
    setBossRun(null);
    activeBossRunIdRef.current = null;
    setRaidRun(null);
    activeRaidRunIdRef.current = null;
    if (raidTimeoutRef.current !== null) window.clearTimeout(raidTimeoutRef.current);
    if (bossTimeoutRef.current !== null) window.clearTimeout(bossTimeoutRef.current);
    setPlayback({ replay, progressMs: 0, playing: true, speed: 1 });
    setMode('fighting');
    engineRef.current?.setMode('fighting');
    void engineRef.current?.startReplayPlayback(replay);
  }, []);

  const handleExitReplay = useCallback(() => {
    engineRef.current?.stopReplayPlayback();
    setPlayback(null);
    handleSelectMode('menu');
    setRecordsOpen(true);
    // handleSelectMode is re-created each render; it only reads settings.
  }, [settings]);

  const handleImportReplay = useCallback(async (file: File) => {
    const parsed = parseReplay(await file.text());
    if (!parsed.ok) {
      setReplayNotice(parsed.error);
      return;
    }
    setReplays((prev) => commitReplaysChange({ base: prev, next: addReplay(prev, parsed.replay) }).state);
    setReplayNotice(`Replay imported: ${replayLabel(parsed.replay)}. Watch it or race its ghost.`);
  }, []);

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

  /**
   * Bank a prestige: snapshot carried achievements/cosmetics/bests from
   * the finished run BEFORE the engine resets chapter progress, let the
   * engine verify eligibility and apply enemy scaling, then persist the
   * prestige record. Returns false (nothing banked) when refused.
   */
  const handleStartPrestige = useCallback((useCustom: boolean): boolean => {
    const engine = engineRef.current;
    if (!engine || !prestigeEligibility(stats, prestige.tier).eligible) return false;
    const next = recordPrestige(prestige, {
      achievementIds: mergeAchievementIds(
        prestige.carriedAchievementIds,
        unlockedAchievements(stats, fightState),
      ),
      cosmetics: customConfig,
      bests,
    });
    if (next.tier === prestige.tier) return false;
    if (!engine.startNewGamePlus(useCustom ? customConfig : AJAYE_CANON_CONFIG)) return false;
    // Cosmetics carry: re-assert the saved character, never wipe it.
    saveCustomCharacter(customConfig);
    const mergedBests = mergeBests(next.bestsSnapshot, bests);
    let bestsCommit = commitBestsChange({ base: bests, next: mergedBests });
    if (bestsCommit.status === 'stale') {
      bestsCommit = commitBestsChange({
        base: bestsCommit.state, next: mergeBests(bestsCommit.state, mergedBests),
      });
    }
    if (bestsCommit.status !== 'saved') {
      appendCipherLog('REBIND', 'Carried personal bests could not be written (storage unavailable); stored bests are unchanged.');
    }
    setBests(bestsCommit.state);
    const prestigeCommit = commitPrestigeChange({ base: prestige, next });
    if (prestigeCommit.status !== 'saved') {
      // The story checkpoint already mirrors the tier, so load-time
      // reconciliation recovers it even if this slot write failed.
      appendCipherLog('REBIND', 'Prestige slot could not be written (storage full/private mode); tier is mirrored in your story checkpoint.');
    }
    setPrestige(prestigeCommit.state);
    setActiveHeroName(useCustom ? (customConfig.name || 'Custom Operative') : 'Ajaye');
    setPrestigeOpen(false);
    handleSelectMode('story');
    return true;
    // handleSelectMode is re-created each render; stats/fightState/prestige
    // are the values this snapshot must use.
  }, [stats, fightState, prestige, customConfig, bests, appendCipherLog]);

  const [saveNotice, setSaveNotice] = useState('');

  const handleToggleCheat = useCallback((cheatId: string) => {
    const session = cheatSessionRef.current;
    const liveIds = [...new Set([
      ...prestige.carriedAchievementIds,
      ...unlockedAchievements(stats, fightState),
    ])];
    const result = session.toggle(cheatId, undefined, {
      // Fighting is PvP-like: cheats stay off there (ranked/PvP rule).
      mode: mode === 'fighting' ? 'pvp' : 'free-roam',
      unlockedAchievementIds: frozenAchievementIds ?? liveIds,
    });
    if (result.ok) {
      if (session.cheatAssisted && !frozenAchievementIds) {
        setFrozenAchievementIds(liveIds);
      }
      engineRef.current?.setCheatEffects(session.effects());
      setCheatSnapshot(session.snapshot());
    }
  }, [mode, stats, fightState, prestige, frozenAchievementIds]);

  /** Dev-code redemption (devcodes.ts): exactly-once, audit-logged,
   * latches cheat-assisted (achievements/leaderboards pause), grants via
   * the engine's real XP/credit/item paths. Credits are in-game scrap
   * only — never a paid/unified balance. */
  const handleRedeemDevCode = useCallback((raw: string): string => {
    const result = redeemDevCode(loadDevCodeState(), raw);
    saveDevCodeState(result.state);
    if (!result.ok || !result.effect) return result.message;
    const session = cheatSessionRef.current;
    if (!session.cheatAssisted && !frozenAchievementIds) {
      setFrozenAchievementIds([...new Set([
        ...prestige.carriedAchievementIds,
        ...unlockedAchievements(stats, fightState),
      ])]);
    }
    session.markCheatAssisted();
    setCheatSnapshot(session.snapshot());
    const granted = engineRef.current?.applyDevCodeEffect(result.effect)
      ?? 'Engine not ready — code recorded, grant pending next session.';
    appendCipherLog('REBIND', `Dev code redeemed (cheat-assisted): ${granted}`);
    return `${result.message} ${granted} Cheat-assisted: achievements/leaderboards paused.`;
  }, [appendCipherLog, fightState, frozenAchievementIds, prestige, stats]);

  /** Cipher scan (scanReadout.ts via engine): returns player-facing text. */
  const handleScanNearest = useCallback((): string => {
    const engine = engineRef.current;
    if (!engine) return 'Engine not ready yet.';
    const result = engine.scanNearestEnemy();
    if (!result.ok) return result.message;
    const r = result.readout;
    return `Scan: ${r.name} · threat Lv${r.level} · ${r.hp}/${r.maxHp} HP (${r.healthBand})`
      + ` · ${r.state} · ${r.distanceMetres ?? '?'}m · ${r.confidence}.`
      + ` Abilities: ${r.abilities.join(', ')}. ${r.weaknesses[0] ?? ''} ${r.note}`;
  }, []);

  const handleClaimDailyLogin = useCallback(() => {
    // Re-read the slot so a claim in another tab/window is honoured and
    // today can still only ever be claimed once.
    const storedDaily = loadDailyLogin();
    const result = claimDailyLogin(storedDaily);
    if (!result.claimed) {
      setDailyLogin(result.state);
      setDailyLoginNotice(result.reason === 'future-claim'
        ? 'Daily plaque is locked until the stored UTC claim date.'
        : 'Already claimed today (UTC) — come back after UTC midnight.');
      return;
    }
    const commit = commitDailyLoginChange({ base: storedDaily, next: result.state });
    setDailyLogin(commit.state);
    if (commit.status === 'stale') {
      setDailyLoginNotice('Already claimed today (UTC) in another tab — streak adopted, nothing double-claimed.');
      return;
    }
    if (commit.status !== 'saved') {
      setDailyLoginNotice('Daily plaque could not be kept on this device (storage unavailable) — try again.');
      return;
    }
    feedDailyQuest('daily-login-claim');
    soundFX.playCoin();
    setDailyLoginNotice(
      `Claimed ${result.reward.name} — ${result.state.streak}-day streak. Display-only plaque; nothing was granted.`,
    );
  }, [feedDailyQuest]);

  const handleCreateShareCard = useCallback(async (): Promise<Blob> => {
    const sourceCanvas = engineRef.current?.captureFrame()
      ?? canvasMountRef.current?.querySelector('canvas')
      ?? null;
    const domain = mode === 'fighting' ? fightState.p1Domain : stats.activeDomain;
    // Canon: Cipher is an ally/identity, never a selectable domain, so a
    // legacy 'cipher' value is labelled as such instead of as a Sleeve.
    const identityLabel = domain === 'cipher'
      ? 'Cipher — ally, not a domain'
      : `${domain.charAt(0).toUpperCase()}${domain.slice(1)} Sleeve`;
    const statLines = [
      bests.bestCombo > 0 ? `Best combo ×${bests.bestCombo}` : '',
      bests.bestStyleRank ? `Best style ${bests.bestStyleRank}` : '',
      dailyLogin.streak > 0 ? `${dailyLogin.streak}-day daily streak` : '',
    ].filter(Boolean);
    return createShareCardBlob({
      sourceCanvas,
      photo,
      heroName: mode === 'fighting' ? fightState.p1Name : activeHeroName,
      subtitle: mode === 'fighting'
        ? `Fighting · Round ${fightState.round} · ${fightState.p1Name} vs ${fightState.p2Name}`
        : `Story · Level ${stats.level} · ${stats.defeatedCount} hostiles defeated`,
      identityLabel,
      statLines,
    });
  }, [mode, fightState, stats, bests, dailyLogin.streak, photo, activeHeroName]);

  const handleExportSave = useCallback(async () => {
    // Checkpoint live story progress first so the bundle is current.
    engineRef.current?.saveStoryProgress();
    // Record slots: adopt a newer stored slot (another tab) instead of
    // overwriting it with this tab's stale copy before exporting.
    const storedRaid = loadRaidRecords();
    if (!raidRecordsStatesEqual(storedRaid, raidRecords)) setRaidRecords(storedRaid);
    else saveRaidRecords(raidRecords);
    const storedLadder = loadLadder();
    if (!ladderStatesEqual(storedLadder, ladder)) setLadder(storedLadder);
    else saveLadder(ladder);
    const storedBossBest = loadBossRushBest();
    if (!bossRushBestStatesEqual(storedBossBest, bossBest)) setBossBest(storedBossBest);
    else saveBossRushBest(bossBest);
    const storedBests = loadBests();
    if (!bestsStatesEqual(storedBests, bests)) setBests(storedBests);
    else saveBests(bests);
    const storedBoards = loadLeaderboards();
    if (!leaderboardsStatesEqual(storedBoards, leaderboards)) setLeaderboards(storedBoards);
    else saveLeaderboards(leaderboards);
    // Wardrobe/home-base/mounts: adopt a newer stored slot (another tab)
    // instead of overwriting it with this tab's stale copy before
    // exporting; refresh the slot only when this tab's copy is current.
    const storedWardrobe = loadWardrobe();
    if (!wardrobeStatesEqual(storedWardrobe, wardrobe)) setWardrobe(storedWardrobe);
    else saveWardrobe(wardrobe);
    // Guild/marketplace/minigames: same adopt-newer-stored rule, so an
    // export never overwrites another tab's friends, drafts or records
    // with this tab's stale copy.
    const storedGuildSocial = loadGuildSocial();
    if (!guildSocialStatesEqual(storedGuildSocial, guildSocial)) setGuildSocial(storedGuildSocial);
    else saveGuildSocial(guildSocial);
    const storedSocialDaily = loadSocialDaily();
    if (!socialDailyStatesEqual(storedSocialDaily, socialDaily)) {
      socialDailyRef.current = storedSocialDaily;
      setSocialDaily(storedSocialDaily);
    } else saveSocialDaily(socialDaily);
    const storedMarketplace = loadMarketplace();
    if (!marketplaceStatesEqual(storedMarketplace, marketplace)) setMarketplace(storedMarketplace);
    else saveMarketplace(marketplace);
    const storedMinigames = loadMinigamesBest();
    if (!minigamesBestEqual(storedMinigames, minigamesBest)) setMinigamesBest(storedMinigames);
    else saveMinigamesBest(minigamesBest);
    // Armoury: adopt a newer stored slot (another tab) instead of
    // overwriting it with this tab's stale copy before exporting.
    const storedArmoury = loadArmoury();
    if (!armourStatesEqual(storedArmoury, armoury)) {
      setArmoury(storedArmoury);
      engineRef.current?.setArmourState(storedArmoury);
    } else if (armoury.owned.length) {
      saveArmoury(armoury);
    }
    const storedHomeBase = loadHomeBase();
    if (!homeBaseStatesEqual(storedHomeBase, homeBase)) setHomeBase(storedHomeBase);
    else saveHomeBase(homeBase);
    const storedMounts = loadMounts();
    if (!mountStatesEqual(storedMounts, mounts)) setMounts(storedMounts);
    else saveMounts(mounts);
    // Dialogue/chapter progress travels once any exists; a fresh device
    // exports no npc-story slot, exactly like pre-dialogue bundles.
    const storedNpcStory = loadNpcStory();
    if (!npcStoryStatesEqual(storedNpcStory, npcStory)) {
      // Union so neither tab's beats are dropped from the bundle.
      const mergedNpcStory = mergeNpcStoryStates(storedNpcStory, npcStory);
      if (saveNpcStory(mergedNpcStory)) setNpcStory(mergedNpcStory);
      else setNpcStory(storedNpcStory);
    } else if (npcStory.seenNodeIds.length || npcStory.readChapterIds.length) {
      saveNpcStory(npcStory);
    }
    // Season-pass plaques travel once any exist; a never-claimed device
    // exports no battle-pass slot, exactly like pre-pass bundles.
    // Merge the stored slot so exporting never drops another tab's claim.
    const mergedBattlePass = mergeBattlePassStates(battlePass, loadBattlePass());
    if (totalBattlePassClaims(mergedBattlePass) > 0) {
      setBattlePass(commitBattlePassChange(
        { base: battlePass, next: mergedBattlePass }).state);
    }
    // Daily streak travels with the save once it exists; a never-claimed
    // device exports no daily slot, exactly like pre-daily-login bundles.
    // Never overwrite a newer streak claimed in another tab/window.
    const storedDailyLogin = loadDailyLogin();
    if (!dailyLoginStatesEqual(storedDailyLogin, dailyLogin)) {
      if (dailyLogin.totalClaims > storedDailyLogin.totalClaims) {
        if (saveDailyLogin(dailyLogin)) { /* this tab is newer; bundle carries it */ }
        else setDailyLogin(storedDailyLogin);
      } else setDailyLogin(storedDailyLogin);
    }
    const { downloadSaveExport } = await import('./game/saveTransfer');
    const { included, skippedInvalid } = downloadSaveExport();
    setSaveNotice(
      included.length
        ? `Save exported (${included.join(', ')}).${skippedInvalid.length ? ` Skipped unreadable: ${skippedInvalid.join(', ')}.` : ''}`
        : 'No save data found on this device yet — play a mode first, then export.',
    );
  }, [wardrobe, guildSocial, socialDaily, marketplace, minigamesBest, armoury, homeBase, mounts, dailyLogin, raidRecords, battlePass, npcStory, ladder, bossBest, bests, leaderboards]);

  const handleImportSave = useCallback(async (file: File) => {
    const { applySaveBundle, parseSaveBundle } = await import('./game/saveTransfer');
    const parsed = parseSaveBundle(await file.text());
    if (!parsed.ok) {
      setSaveNotice(parsed.error);
      return;
    }
    const when = parsed.bundle.exportedAt ? ` exported ${parsed.bundle.exportedAt.slice(0, 10)}` : '';
    if (!window.confirm(`Import save${when}? This replaces on this device: ${parsed.labels.join(', ')}.`)) {
      setSaveNotice('Import cancelled; your current save is unchanged.');
      return;
    }
    const applied = applySaveBundle(localStorage, parsed.bundle);
    if (!applied.ok) {
      setSaveNotice(applied.error);
      return;
    }
    setSaveNotice(`Save imported (${applied.labels.join(', ')}). Reloading…`);
    window.setTimeout(() => window.location.reload(), 600);
  }, []);

  const shellClasses = [
    'relative h-dvh w-full overflow-hidden sleeves-hud-deep',
    touchUi ? 'sleeves-touch-ui' : '',
    settings.textSize === 'large' ? 'sleeves-text-large' : '',
    settings.textSize === 'extra-large' ? 'sleeves-text-extra-large' : '',
    settings.highContrast ? 'sleeves-high-contrast' : '',
    effectiveReducedMotion(settings) ? 'sleeves-reduced-motion' : '',
  ].join(' ');

  const t = (key: MessageKey, params?: Record<string, string | number | Date>) =>
    translate(settings.locale, key, params);
  return (
    <I18nProvider locale={settings.locale}>
    <AnnouncerProvider>
    <div className={shellClasses}>
      <ModeAnnouncer mode={mode} />
      <MountAnnouncer mountedId={stats.mountedId} mountName={stats.mountName} />
      <a href="#game-main" className="sleeves-skip-link">{t('app.skip')}</a>
      {veilKind && <div className="sleeves-transition-veil" data-kind={veilKind} data-route={veilRoute ?? undefined} aria-hidden="true" />}
      {launchModel.show && !launchDone && (
        <LaunchSequence
          key={launchNonce}
          model={launchModel}
          baseUri={import.meta.env.BASE_URL}
          musicVolume={settings.musicVolume}
          muted={settings.muted}
          launchPreviewMusic={settings.launchPreviewMusic}
          onStage={(stageId) => { if (stageId === 'showcase') identDoneRef.current?.resolve(); }}
          onDone={(reason, info) => {
            identDoneRef.current?.resolve();
            const w = window as unknown as { __bootTiming?: Record<string, unknown> };
            w.__bootTiming = { ...(w.__bootTiming || {}), sequenceDoneAt: performance.now(), sequenceReason: reason };
            setLaunchDone(true);
            // Darkness Awaits has faded/stopped by now: Sakura Haze
            // title BGM, exactly once, no overlap / no double start.
            const current = settingsRef.current;
            if (info.soundEnabled && current.autoBgm && !current.muted
              && !titleBgmStartedRef.current) {
              titleBgmStartedRef.current = true;
              const cue = bgmCueForMode('menu'); // Sakura Haze PA-0397
              setMusicTrack(cue.fallbackTrack);
              soundFX.setBgmCue(cue);
            }
          }}
        />
      )}
      {launchDone && (
        <LoadingScreen
          progress={loadProgress}
          stage={loadStage}
          visible={loadingVisible}
          fadingOut={loadingFadingOut}
        />
      )}
      <div ref={canvasMountRef} role="img" aria-label={t('app.canvasLabel')} className="fixed inset-0 z-0 h-full w-full" style={{ filter: photo.open ? PHOTO_FILTER_CSS[photo.filter] : undefined }} />
      <main id="game-main" aria-label={t('app.mainLabel')} tabIndex={-1}>
      <Suspense fallback={<LoadingScreen progress={45} stage={t('app.loading')} visible fadingOut={false} />}>

      {mode === 'menu' && titleOpen && !tutorialOpen && !panelTab && launchDone && !loadingVisible && (
        <TitleScreen
          assetsReady={assetsReady}
          canResume={canResumeStory}
          dailySummary={dailyLoginSummary(dailyLogin)}
          seasonalSummary={battlePassWindow.active
            ? `${battlePassWindow.event.title} — seasonal event live, ${battlePassWindow.daysLeft} day${battlePassWindow.daysLeft === 1 ? '' : 's'} left.`
            : ''}
          onChooseMode={() => setTitleOpen(false)}
          onResume={() => handleSelectMode('story')}
          onHowToPlay={() => setTutorialOpen(true)}
          onSettings={() => setPanelTab('settings')}
          onReturnToGuild={returnToGuild}
          onOpenTraverse={openTraverse}
          reducedMotion={effectiveReducedMotion(settings)}
        />
      )}

      {mode === 'menu' && !titleOpen && (
        <MainMenu
          onSelectMode={handleSelectMode}
          assetsReady={assetsReady}
          muted={muted}
          onToggleMute={handleToggleMute}
          musicTrack={musicTrack}
          onMusicTrackChange={handleMusicTrackChange}
          onOpenPanel={(tab) => setPanelTab(tab)}
          onOpenTutorial={() => setTutorialOpen(true)}
          onOpenBook1={() => setBook1Open(true)}
          arenaSummary={ladder.highestCleared >= ARENA_RUNGS.length
            ? 'Ladder cleared — Sleevebound Champion.'
            : ladder.highestCleared > 0
              ? `Rank: ${rankTitle(ladder)} • ${formatNumber(settings.locale, ladder.points)} pts.`
              : 'Unranked — rung 1 awaits.'}
          bossRushSummary={bossBest.bestTimeMs !== null
            ? `Best clear ${formatRunTime(bossBest.bestTimeMs)} • Rank ${bossBest.bestRank ?? '—'}.`
            : bossBest.bestBossesCleared > 0
              ? `Best run ${bossBest.bestBossesCleared}/${BOSS_RUSH_TOTAL} bosses.`
              : 'No run yet — boss 1 awaits.'}
          raidSummary={totalRaidClears(raidRecords) > 0
            ? `${totalRaidClears(raidRecords)} raid clear${totalRaidClears(raidRecords) === 1 ? '' : 's'} banked.`
            : raidBest(raidRecords, RAIDS[0]).attempts > 0
              ? `Best attempt ${raidBest(raidRecords, RAIDS[0]).bestPhasesCleared}/${RAIDS[0].phases.length} phases.`
              : 'Raid I awaits — party tactics ready.'}
          prestigeSummary={prestigeSummaryText(prestige)}
          onOpenPrestige={() => setPrestigeOpen(true)}
          recordsSummary={replays.length > 0
            ? `${replays.length} replay${replays.length === 1 ? '' : 's'} saved${bossBest.bestTimeMs !== null ? ` · best clear ${formatRunTime(bossBest.bestTimeMs)}` : ''}.`
            : leaderboards.bossRush.length + leaderboards.arena.length + (leaderboards.raid?.length ?? 0) > 0
              ? `${leaderboards.bossRush.length + leaderboards.arena.length + (leaderboards.raid?.length ?? 0)} results ranked.`
              : 'No records yet — finish a fight.'}
          onOpenRecords={() => setRecordsOpen(true)}
          wardrobeSummary={wardrobeSummaryText(wardrobe, wardrobeMilestones)}
          onOpenWardrobe={() => setWardrobeOpen(true)}
          guildSummary={guildSocialSummary(guildSocial, guildContribution({
            arenaHighestCleared: ladder.highestCleared,
            arenaWins: ladder.wins,
            bossRushBestBossesCleared: bossBest.bestBossesCleared,
            bossRushClears: bossBest.clears,
            achievementCount: wardrobeMilestones.achievementIds.length,
            prestigeTier: prestige.highestTier,
            highestLevel: bests.highestLevel,
            dailyTotalClaims: dailyLogin.totalClaims,
          }))}
          onOpenGuild={() => setGuildOpen(true)}
          marketplaceSummary={marketplaceSummary(marketplace, stats)}
          onOpenMarketplace={() => setMarketplaceOpen(true)}
          tokenShopSummary="Own + shared cosmetics · checkout not open yet"
          onOpenTokenShop={() => setTokenShopOpen(true)}
          homeBaseSummary={homeBaseSummaryText(homeBase, wardrobeMilestones)}
          onOpenHomeBase={() => setHomeBaseOpen(true)}
          armourySummary={`${armourSummary(armoury).owned} owned · ${armourSummary(armoury).equipped}/12 worn`}
          onOpenArmoury={() => setArmouryOpen(true)}
          mountSummary={mountSummaryText(mounts, wardrobeMilestones)}
          onOpenMounts={() => setMountsOpen(true)}
          minigamesSummary={minigamesSummary(minigamesBest)}
          onOpenMinigames={() => { setMinigamesPhase('hub'); traversePhaseRef.current = false; setMinigamesOpen(true); }}
          onOpenTraverse={openTraverse}
          traverseSummary={`Settlement · BMX best ${minigamesBest.traverseBmxBest} · Voxel best ${minigamesBest.traverseVoxelBest} · ${minigamesBest.traverseSlices.length}/3 slices`}
          battlePassSummary={battlePassSummaryText(battlePass, battlePassWindow, battlePassRecords)}
          onOpenBattlePass={() => setBattlePassOpen(true)}
          onOpenFieldSystems={() => setFieldOpen(true)}
          dailySummary={dailyLoginSummary(dailyLogin)}
          heroSummary={`${activeHeroName} · Lv.${bests.highestLevel} · Best Combo ${bests.bestCombo}`}
          seasonalSummary={battlePassWindow.active
            ? `${battlePassWindow.event.title} · ${battlePassWindow.daysLeft}d left`
            : `${battlePassWindow.event.title} upcoming`}
          onExportSave={handleExportSave}
          onImportSave={handleImportSave}
          saveNotice={saveNotice}
          locale={settings.locale}
          onLocaleChange={(locale: LocaleCode) => setSettings((prev) => ({ ...prev, locale }))}
          onBackToTitle={() => setTitleOpen(true)}
          onReturnToGuild={returnToGuild}
          activeInput={activeInput}
        />
      )}

      {mode === 'menu' && prestigeOpen && (
        <PrestigePanel
          prestige={prestige}
          stats={stats}
          bests={bests}
          unlockedAchievementCount={mergeAchievementIds(
            prestige.carriedAchievementIds,
            unlockedAchievements(stats, fightState),
          ).length}
          customName={customConfig.name}
          customDomain={customConfig.sleeveDomain}
          assetsReady={assetsReady}
          onStart={handleStartPrestige}
          onClose={() => setPrestigeOpen(false)}
        />
      )}

{mode === 'arena' && (
        <ArenaLadder
          ladder={ladder}
          customName={customConfig.name}
          onChallenge={(rung, p1Choice) => startArenaRung(rung.rung, p1Choice)}
          onReset={() => {
            const commit = commitLadderChange({ base: ladder, next: resetLadder() });
            setLadder(commit.state);
            if (commit.status !== 'saved') appendCipherLog('REBIND', commit.status === 'stale'
              ? 'Ladder reset refused: another tab banked newer progress, adopted instead.'
              : 'Ladder reset was not saved (storage unavailable).');
          }}
          onBackToMenu={() => handleSelectMode('menu')}
          onOpenRecords={() => setRecordsOpen(true)}
        />
      )}

{mode === 'boss-rush' && (
        <BossRush
          best={bossBest}
          customName={customConfig.name}
          customDomain={customConfig.sleeveDomain}
          results={bossRun?.results ?? null}
          onStart={startBossRush}
          onReset={() => {
            const commit = commitBossRushBestChange({ base: bossBest, next: resetBossRushBest() });
            setBossBest(commit.state);
            if (commit.status !== 'saved') appendCipherLog('REBIND', commit.status === 'stale'
              ? 'Boss Rush reset refused: another tab banked newer records, adopted instead.'
              : 'Boss Rush reset was not saved (storage unavailable).');
          }}
          onBackToMenu={() => handleSelectMode('menu')}
          onOpenRecords={() => setRecordsOpen(true)}
        />
      )}

{mode === 'raid' && (
        <Raid
          records={raidRecords}
          customName={customConfig.name}
          customDomain={customConfig.sleeveDomain}
          difficulty={settings.difficulty}
          onDifficultyChange={(difficulty) => setSettings((prev) => ({ ...prev, difficulty }))}
          earnedNgTier={prestige.tier}
          party={raidParty}
          results={raidRun?.results ?? null}
          onStart={startRaid}
          onReset={() => {
            const commit = commitRaidRecordsChange({ base: raidRecords, next: resetRaidRecords() });
            setRaidRecords(commit.state);
            if (commit.status !== 'saved') appendCipherLog('REBIND', commit.status === 'stale'
              ? 'Raid reset refused: another tab banked newer records, adopted instead.'
              : 'Raid reset was not saved (storage unavailable).');
          }}
          onBackToLobby={() => {
            setRaidRun(null);
            activeRaidRunIdRef.current = null;
            engineRef.current?.getParty();
          }}
          onBackToMenu={() => handleSelectMode('menu')}
          onOpenRecords={() => setRecordsOpen(true)}
        />
      )}

      {recordsOpen && (mode === 'menu' || mode === 'arena' || mode === 'boss-rush' || mode === 'raid') && (
        <Leaderboards
          bests={bests}
          bossBest={bossBest}
          ladder={ladder}
          raidRecords={raidRecords}
          store={leaderboards}
          replays={replays}
          ghostEnabled={ghostEnabled}
          importNotice={replayNotice}
          onToggleGhost={(enabled) => { setGhostEnabled(enabled); saveGhostEnabled(enabled); }}
          onWatchReplay={handleWatchReplay}
          onDeleteReplay={(id) => setReplays((prev) => commitReplaysChange({ base: prev, next: removeReplay(prev, id) }).state)}
          onImportReplay={handleImportReplay}
          onClearHistory={() => {
            const commit = commitLeaderboardsChange({ base: leaderboards, next: clearLeaderboards() });
            setLeaderboards(commit.state);
            if (commit.status !== 'saved') appendCipherLog('REBIND', commit.status === 'stale'
              ? 'History clear refused: another tab banked newer entries, adopted instead.'
              : 'History clear was not saved (storage unavailable).');
          }}
          onClose={() => setRecordsOpen(false)}
        />
      )}

      {mode === 'fighting' && playback && (
        <ReplayControls
          replay={playback.replay}
          progressMs={playback.progressMs}
          playing={playback.playing}
          speed={playback.speed}
          onPlayPause={() => {
            const next = !playback.playing;
            // Restart from the top when pressing play at the end.
            if (next && playback.progressMs >= playback.replay.durationMs) {
              engineRef.current?.seekReplay(0);
              setPlayback({ ...playback, progressMs: 0, playing: true });
              engineRef.current?.setReplayPlaying(true);
              return;
            }
            setPlayback({ ...playback, playing: next });
            engineRef.current?.setReplayPlaying(next);
          }}
          onSpeed={(speed) => {
            setPlayback({ ...playback, speed });
            engineRef.current?.setReplaySpeed(speed);
          }}
          onSeek={(ms) => {
            setPlayback({ ...playback, progressMs: ms });
            engineRef.current?.seekReplay(ms);
          }}
          onRestart={() => {
            setPlayback({ ...playback, progressMs: 0, playing: true });
            engineRef.current?.seekReplay(0);
            engineRef.current?.setReplayPlaying(true);
          }}
          onExit={handleExitReplay}
        />
      )}

      {mode === 'menu' && book1Open && (
        <Book1Chapter1Panel onClose={() => setBook1Open(false)} />
      )}

      {(mode === 'menu' || pauseOpen) && tutorialOpen && (
        <Tutorial
          initialStep={tutorial.completed ? 0 : tutorial.step}
          onClose={closeTutorial}
          onComplete={completeTutorial}
        />
      )}

      {mode === 'menu' && guildOpen && (
        <GuildSocial
          state={guildSocial}
          playerName={activeHeroName}
          playerIdentityLabel={stats.activeDomain === 'cipher'
            ? 'Cipher — ally, not a domain'
            : `${stats.activeDomain.charAt(0).toUpperCase()}${stats.activeDomain.slice(1)} Sleeve`}
          contribution={guildContribution({
            arenaHighestCleared: ladder.highestCleared,
            arenaWins: ladder.wins,
            bossRushBestBossesCleared: bossBest.bestBossesCleared,
            bossRushClears: bossBest.clears,
            achievementCount: wardrobeMilestones.achievementIds.length,
            prestigeTier: prestige.highestTier,
            highestLevel: bests.highestLevel,
            dailyTotalClaims: dailyLogin.totalClaims,
          })}
          onChange={(next) => {
            const result = commitGuildSocialChange({ base: guildSocial, next });
            setGuildSocial(result.state);
            return result.status;
          }}
          socialDaily={socialDaily}
          onSocialDailyChange={applySocialDaily}
          dailyLogin={dailyLogin}
          onClaimDailyLogin={handleClaimDailyLogin}
          dailyLoginNotice={dailyLoginNotice}
          onClose={() => setGuildOpen(false)}
          onPeerPartyChange={handlePeerPartyChange}
          getLocalPresence={getLocalPresence}
        />
      )}

      {marketplaceOpen && (mode === 'menu' || mode === 'story') && (
        <Marketplace
          state={marketplace}
          stats={stats}
          onChange={(next) => {
            const result = commitMarketplaceChange({ base: marketplace, next });
            setMarketplace(result.state);
            return result.status;
          }}
          onClose={() => setMarketplaceOpen(false)}
        />
      )}

      {tokenShopOpen && (mode === 'menu' || mode === 'story') && (
        <TokenShopPanel
          earnedAchievementIds={wardrobeMilestones.achievementIds}
          onClose={() => setTokenShopOpen(false)}
        />
      )}

      {homeBaseOpen && (mode === 'menu' || mode === 'story') && (
        <HomeBasePanel
          state={homeBase}
          milestones={wardrobeMilestones}
          shards={stats.coins}
          priceFor={(base, side, region) => engineRef.current?.shopTill(base, side, 'settlement', region).price ?? base}
          onChange={(next, shardDelta = 0) => {
            // Transactional: stale-tab guard, Shard charge, verified
            // save, refund if the write fails — never Shards eaten for
            // a base piece that vanishes on reload.
            const result = commitHomeBaseChange({
              base: homeBase,
              next,
              charge: shardDelta === 0 ? undefined
                : () => engineRef.current?.adjustShards(shardDelta) ?? false,
              refund: shardDelta === 0 ? undefined
                : () => engineRef.current?.adjustShards(-shardDelta) ?? false,
            });
            setHomeBase(result.state);
            return result.status;
          }}
          onClose={() => setHomeBaseOpen(false)}
        />
      )}

      {armouryOpen && (mode === 'menu' || mode === 'story') && (
        <ArmouryPanel
          state={armoury}
          level={stats.level}
          balance={stats.coins}
          priceFor={(basePrice, side) => engineRef.current
            ? engineRef.current.shopTill(basePrice, side).price : basePrice}
          tillLabel={engineRef.current?.shopTill(100, 'buy').label}
          premiumGate={engineRef.current?.spiritConsentGate('shop-premium')}
          onChange={(next, balance) => {
            // Transactional: stale-tab guard, Shard charge, verified
            // save, refund if the write fails — never a phantom buy
            // whose price or piece vanishes on reload.
            const delta = balance - stats.coins;
            const result = commitArmouryChange({
              base: armoury,
              next,
              charge: delta === 0 ? undefined
                : () => engineRef.current?.adjustShards(delta) ?? false,
              refund: delta === 0 ? undefined
                : () => engineRef.current?.adjustShards(-delta) ?? false,
            });
            setArmoury(result.state);
            engineRef.current?.setArmourState(result.state);
            return result.status;
          }}
          onClose={() => setArmouryOpen(false)}
        />
      )}

      {mountsOpen && (mode === 'menu' || mode === 'story') && (
        <MountsPanel
          state={mounts}
          milestones={wardrobeMilestones}
          inStory={mode === 'story'}
          mountedId={stats.mountedId}
          mountStamina={stats.mountStamina}
          mountStaminaMax={stats.mountStaminaMax}
          onSelect={handleSelectMount}
          notice={mountNotice}
          onToggleMount={() => { handleToggleMount(); setMountsOpen(false); }}
          onClose={() => setMountsOpen(false)}
        />
      )}

      {minigamesOpen && mode === 'menu' && (
        <MinigamesHub
          best={minigamesBest}
          onChange={(next) => {
            const result = commitMinigamesBest({ base: minigamesBest, next });
            setMinigamesBest(result.state);
            return result.status;
          }}
          reducedMotion={effectiveReducedMotion(settings)}
          firstTowerLinked={stats.towerStabilized}
          onClose={() => { setMinigamesOpen(false); traversePhaseRef.current = false; }}
          onReturnToGuild={returnToGuild}
          initialPhase={minigamesPhase}
          onPhaseChange={(phase) => { traversePhaseRef.current = phase === 'traverse'; }}
          heroName={activeHeroName}
          slotsState={coopView?.state ?? null}
          guestInputRef={guestInputRef}
          muted={settings.muted}
          shellPaused={Boolean(panelTab)}
          onOpenSettings={() => setPanelTab('settings')}
          onExitToTitle={() => { setMinigamesOpen(false); traversePhaseRef.current = false; exitToTitle(); }}
        />
      )}

      {battlePassOpen && mode === 'menu' && (
        <BattlePassPanel
          state={battlePass}
          records={battlePassRecords}
          win={battlePassWindow}
          reducedMotion={effectiveReducedMotion(settings)}
          onClaim={handleClaimBattlePassTier}
          onClaimAll={handleClaimAllBattlePass}
          onClose={() => setBattlePassOpen(false)}
        />
      )}

      {wardrobeOpen && (
        <WardrobePanel
          state={wardrobe}
          milestones={wardrobeMilestones}
          heroName={activeHeroName}
          onEquip={handleEquipCosmetic}
          notice={wardrobeNotice}
          onClose={() => setWardrobeOpen(false)}
        />
      )}

      {mode === 'customizer' && !wardrobeOpen && (
        <WardrobePlaque heroName={activeHeroName} state={wardrobe} milestones={wardrobeMilestones} />
      )}
      {wardrobeNotice && (
        <div className="sleeves-prestige-badge sleeves-glass sleeves-circuit" style={{ top: 68 }} role="status" aria-live="polite">
          {wardrobeNotice}
        </div>
      )}
      {homeBaseNotice && !wardrobeNotice && (
        <div className="sleeves-prestige-badge sleeves-glass sleeves-circuit" style={{ top: 68 }} role="status" aria-live="polite">
          {homeBaseNotice}
        </div>
      )}
      {mountNotice && !wardrobeNotice && !homeBaseNotice && (
        <div className="sleeves-prestige-badge sleeves-glass sleeves-circuit" style={{ top: 68 }} role="status" aria-live="polite">
          {mountNotice}
        </div>
      )}

      {mode === 'customizer' && !pauseOpen && !photo.open && !activeStoryScene && (
        <button
          type="button"
          className="sleeves-chip sleeves-pause-btn"
          aria-label="Pause (Escape)"
          onClick={openPause}
        >
          ☰ PAUSE
        </button>
      )}

      {touchUi && (mode === 'story' || mode === 'fighting' || mode === 'customizer')
        && !pauseOpen && !panelTab && !sleeveOpen && !npcStoryOpen && !activeStoryScene
        && !shopOpen && !mapOpen && !skillsOpen && !photo.open && !(mode === 'fighting' && playback) && (
        <TouchControls
          mode={mode}
          scale={settings.touchScale}
          opacity={settings.touchOpacity}
          leftHanded={settings.touchLeftHanded}
          allowMouseTest={settings.touchControls === 'on'}
          signatureLabel={signatureFor(stats.activeDomain)?.shortLabel ?? 'Sleeve'}
          onMove={handleTouchMove}
          onHeld={handleTouchHeld}
          onAction={(action: TouchAction) => {
            // Touch FISH = keyboard [0]: cast at a pond/spring.
            if (action === 'fish') engineRef.current?.castFishingHere();
            else handleTriggerAction(action);
          }}
          onCameraSwipe={(dx, dy) => engineRef.current?.rotateCameraBy(dx, dy)}
          onCameraZoom={(delta) => engineRef.current?.zoomCameraBy(delta)}
        />
      )}

      {pauseOpen && !panelTab && !tutorialOpen && !sleeveOpen && !fieldOpen && (
        <PauseMenu
          mode={mode}
          onResume={closePause}
          onSettings={() => setPanelTab('settings')}
          onHowToPlay={() => setTutorialOpen(true)}
          onQuitToMenu={exitToMenu}
          onQuitToTitle={exitToTitle}
          onReturnToGuild={returnToGuild}
          onOpenTraverse={() => { saveBeforeExit(); handleSelectMode('menu'); openTraverse(); }}
          exitAtRisk={exitAtRisk}
          onSleeveScreen={mode === 'story' ? () => setSleeveOpen(true) : undefined}
          onArmoury={mode === 'story' ? () => { closePause(); setArmouryOpen(true); } : undefined}
          onFieldSystems={mode === 'story' ? () => setFieldOpen(true) : undefined}
          onStoryScene={mode === 'story' ? () => {
            closePause();
            setActiveStoryScene(sceneForQuest(missions.find((m) => m.status === 'active')?.id ?? null));
          } : undefined}
          onPhoto={(mode === 'story' || mode === 'fighting') ? () => { closePause(); setPhoto((v) => ({ ...v, open: true })); } : undefined}
          towerStabilized={mode === 'story' && stats.towerStabilized}
          onPlayScene={mode === 'story' ? (scene) => {
            closePause();
            setActiveStoryScene(scene);
            // Kael scenes are dark scenes: Darkness Awaits under AUTO
            // BGM (2026-12-16); generic story stays synth explore.
            if (settings.autoBgm && /kael/i.test(scene.id)) {
              const cue = bgmCueForMode('story', { kael: true });
              setMusicTrack(cue.fallbackTrack);
              soundFX.setBgmCue(cue);
            }
          } : undefined}
          touchControls={settings.touchControls}
          onTouchControlsChange={(tc) => setSettings((prev) => ({ ...prev, touchControls: tc }))}
          activeInput={activeInput}
        />
      )}

      {panelTab && (
        <PresentationPanel
          tab={panelTab}
          onTabChange={setPanelTab}
          onClose={() => setPanelTab(null)}
          settings={settings}
          onSettingsChange={setSettings}
          stats={stats}
          fightState={fightState}
          carriedAchievementIds={prestige.carriedAchievementIds}
          dailyLogin={dailyLogin}
          onClaimDailyLogin={handleClaimDailyLogin}
          dailyLoginNotice={dailyLoginNotice}
          activeCheatIds={cheatSnapshot.active}
          cheatAssisted={cheatSnapshot.cheatAssisted}
          frozenAchievementIds={frozenAchievementIds}
          onToggleCheat={handleToggleCheat}
          mode={mode}
          onExitGame={exitToTitle}
          onReturnToGuild={returnToGuild}
          exitAtRisk={exitAtRisk}
          onReplayIntro={() => { setPanelTab(null); replayIntro(); }}
          onOpenTraverse={() => {
            if (mode !== 'menu') { saveBeforeExit(); handleSelectMode('menu'); }
            openTraverse();
          }}
        />
      )}

      {fieldOpen && (
        <FieldSystemsPanel
          stats={stats}
          reducedMotion={effectiveReducedMotion(settings)}
          onClose={() => setFieldOpen(false)}
          onCheckpoint={mode === 'story' ? () => engineRef.current?.saveStoryProgress() : undefined}
          onRedeemDevCode={handleRedeemDevCode}
          onScanNearest={mode === 'story' ? handleScanNearest : undefined}
          onLoadSlotState={() => {
            setFieldOpen(false);
            if (mode === 'story') {
              closePause();
              engineRef.current?.loadStoryProgress();
            } else {
              handleSelectMode('story');
            }
          }}
          onOpenMinigames={mode === 'menu' ? () => { setFieldOpen(false); setMinigamesOpen(true); } : undefined}
          onOpenStudio={mode === 'menu' ? () => { setFieldOpen(false); handleSelectMode('customizer'); } : undefined}
        />
      )}

      <PhotoModeOverlay photo={photo} onChange={setPhoto} onCreateShareCard={handleCreateShareCard} />
      {mode === 'fighting' && !playback && !(photo.open && photo.hideUi) && <StyleRankPlaque fight={fightState} />}
      {mode === 'fighting' && raidRun && !playback && !(photo.open && photo.hideUi) && (
        <PartyBar
          party={raidParty}
          difficulty={settings.difficulty}
          variantLabel="RAID SQUAD (TEMP)"
          onCommand={(c, scope) => engineRef.current?.issueRaidPartyCommand(c, scope)}
          onCycle={() => engineRef.current?.cycleRaidPartySelection()}
          onSelectMember={(id) => engineRef.current?.selectRaidPartyMember(id)}
        />
      )}
      {mode === 'story' && !pauseOpen && !disconnectPause && (
        <button
          type="button"
          onClick={() => setCoopPanelOpen(true)}
          aria-label="Local co-op players and splitscreen"
          style={{
            position: 'fixed', top: 'max(12px, env(safe-area-inset-top))',
            right: 12, zIndex: 40, minHeight: 44, padding: '8px 14px',
            borderRadius: 999, border: '1px solid rgba(125,211,252,.6)',
            background: 'rgba(10,14,52,.85)', color: '#f6ecd4',
            fontWeight: 700, cursor: 'pointer',
          }}
        >
          {coopView?.split
            ? `👥 ${1 + coopView.guests.filter((g) => g.connected || g.awaitingRejoin).length}P split`
            : '👥 Local co-op'}
        </button>
      )}
      {mode === 'story' && coopView?.split && (() => {
        const active = coopView.state.slots.filter(
          (slot) => slot.slot === 1 || slot.connected || slot.awaitingRejoin);
        const geometry = splitGeometry(
          window.innerWidth, window.innerHeight,
          coopView.state.layout, 4, active.length);
        const identities = slotHudIdentities(coopView.state);
        const largeText = settings.textSize === 'large'
          || settings.textSize === 'extra-large';
        return active.map((slot, index) => {
          const vp = geometry.viewports[index];
          const identity = identities[slot.slot - 1];
          const hud = splitHudLayout(vp, active.length, null, { largeText });
          const guest = coopView.guests.find((g) => g.slot === slot.slot);
          const hp = slot.slot === 1 ? stats.hp : guest?.hp ?? 100;
          const maxHp = slot.slot === 1 ? stats.maxHp : guest?.maxHp ?? 100;
          const stamina = slot.slot === 1 ? stats.stamina : guest?.stamina ?? 100;
          const energy = slot.slot === 1 ? stats.energy : guest?.energy ?? 100;
          const bars: [string, string, number, number, string][] = [
            ['HP', 'Health', hp, maxHp, '#4ade80'],
            ['ST', 'Stamina', stamina, 100, '#facc15'],
            ['EN', 'Energy', energy, 100, '#38bdf8'],
          ];
          return (
            <div
              key={slot.slot}
              role="group"
              aria-label={identity.ariaLabel}
              data-slot={slot.slot}
              style={{
                position: 'fixed',
                left: vp.x === 0
                  ? `calc(${hud.chip.x}px + env(safe-area-inset-left))`
                  : hud.chip.x,
                top: vp.y === 0
                  ? `calc(${hud.chip.y}px + env(safe-area-inset-top))`
                  : hud.chip.y,
                width: hud.chip.width, boxSizing: 'border-box',
                zIndex: 35, pointerEvents: 'none',
                background: 'rgba(5,8,20,.78)', borderRadius: 12,
                border: `2px solid ${identity.colour}`, padding: '6px 10px',
                color: '#f6ecd4', fontFamily: 'system-ui, sans-serif',
                fontSize: Math.round(13 * hud.fontScale),
                transition: effectiveReducedMotion(settings)
                  ? 'none' : 'left .2s ease, top .2s ease',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  display: 'inline-grid', placeItems: 'center',
                  width: 20, height: 20, borderRadius: '50%',
                  background: identity.colour, color: identity.textColour,
                  marginRight: 6, fontSize: 11,
                }}
              >{identity.glyph}</span>
              <strong style={{ color: identity.colour }}>
                {identity.label}
              </strong>
              {' '}
              <span style={{ color: identity.elementColour, fontSize: 11 }}>
                {slot.element}
              </span>
              {slot.awaitingRejoin && <span role="status"> · reconnecting…</span>}
              {bars.map(([label, name, value, max, colour]) => {
                const pct = Math.max(0, Math.min(100,
                  Math.round((value / Math.max(1, max)) * 100)));
                return (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                    <span aria-hidden="true" style={{ width: 20 }}>{label}</span>
                    <div
                      role="meter"
                      aria-label={`P${slot.slot} ${name}`}
                      aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
                      style={{ flex: 1, height: 7, background: 'rgba(246,236,212,.18)', borderRadius: 99 }}
                    >
                      <div style={{
                        width: `${pct}%`,
                        height: '100%', background: colour, borderRadius: 99,
                      }} />
                    </div>
                    <span aria-hidden="true">{Math.round(value)}</span>
                  </div>
                );
              })}
            </div>
          );
        });
      })()}
      {/* Panel stays mounted (hidden) so standalone phone hosts keep
          playing after it closes. */}
      <div hidden={!coopPanelOpen}>
        <LocalCoopPanel
          view={coopView}
          guildManaged={isGuildBridgeActive()}
          onClose={() => setCoopPanelOpen(false)}
          onStandaloneGuest={(slot, connected, source, profile, awaiting) =>
            engineRef.current?.setStandaloneGuest(
              slot, connected, source, profile, awaiting)}
          onSlotInput={(slot: SlotIndex, input) => {
            guestInputRef.current[slot] = input;
            engineRef.current?.setSlotInput(slot, input);
          }}
          onLayout={(layout) => engineRef.current?.setSplitLayout(layout)}
        />
      </div>
      {disconnectPause && coopView && coopView.awaiting.length > 0 && (
        <div
          role="alertdialog" aria-modal="true"
          aria-label="Player disconnected"
          style={{
            position: 'fixed', inset: 0, zIndex: 95, display: 'grid',
            placeItems: 'center', background: 'rgba(5,8,20,.72)',
            color: '#f6ecd4', fontFamily: 'system-ui, sans-serif', padding: 16,
          }}
        >
          <div style={{
            maxWidth: 460, background: 'rgba(10,14,52,.95)', borderRadius: 16,
            border: '2px solid #e8b13c', padding: 20, textAlign: 'center',
          }}>
            <h2 style={{ marginTop: 0 }}>
              {coopView.awaiting.map((slot) => `P${slot}`).join(', ')} disconnected
            </h2>
            <p>
              Game paused. Their viewport and operative are held — reconnect
              the phone/pad to rejoin exactly where they left off, or drop
              the slot to keep playing.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setCoopPanelOpen(true)}
                style={{ minHeight: 44, padding: '9px 16px', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                Pairing / slots
              </button>
              {coopView.awaiting.map((slot) => (
                <button key={slot} type="button"
                  onClick={() => engineRef.current?.setStandaloneGuest(slot, false, 'none')}
                  style={{ minHeight: 44, padding: '9px 16px', borderRadius: 10, fontWeight: 700, cursor: 'pointer' }}>
                  Drop P{slot}
                </button>
              ))}
            </div>
            {isGuildBridgeActive() && (
              <p style={{ opacity: 0.85 }}>
                Guild-managed session: rejoin/drop also works from the Guild
                Quick Settings controller panel.
              </p>
            )}
          </div>
        </div>
      )}
      {mode === 'story' && !(photo.open && photo.hideUi) && (
        <StoryHUD
          stats={stats}
          missions={missions}
          nearbyPrompt={nearbyPrompt}
          bossStatus={bossStatus}
          damageNumbers={damageNumbers}
          minimap={minimap}
          minimapScale={coopView?.split ? splitHudLayout(
            splitGeometry(window.innerWidth, window.innerHeight,
              coopView.state.layout, 4,
              1 + coopView.guests.filter(
                (g) => g.connected || g.awaitingRejoin).length).viewports[0],
            1 + coopView.guests.filter(
              (g) => g.connected || g.awaitingRejoin).length).minimap.scale : 1}
          homeMarker={baseHomeMarker(homeBase.base)}
          cipherLogs={cipherLogs}
          cipherOpen={cipherOpen && cipherAvailable(stats.towerStabilized)}
          shopOpen={shopOpen}
          mapOpen={mapOpen}
          skillsOpen={skillsOpen}
          onToggleShop={() => {
            setShopOpen((v) => !v);
            setMapOpen(false);
            setSkillsOpen(false);
          }}
          onOpenMarketplace={() => setMarketplaceOpen(true)}
          fastTravel={engineRef.current?.fastTravelView()}
          onFastTravel={(destinationId) => {
            const result = engineRef.current?.executeFastTravel(destinationId)
              ?? { ok: false, message: 'Engine not ready.' };
            if (result.ok) setMapOpen(false);
            return result;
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
          priceFor={(basePrice, side) => engineRef.current
            ? engineRef.current.shopTill(basePrice, side).price : basePrice}
          tillLabel={engineRef.current?.shopTill(100, 'buy').label}
          seamFence={engineRef.current?.seamFencePanelView() ?? null}
          premiumGate={engineRef.current?.spiritConsentGate('shop-premium')}
          onFenceBuy={() => engineRef.current?.buyFromSeamFence()}
          onFenceSell={(id) => engineRef.current?.sellToSeamFence(id)}
          onCraftItem={(recipeId) => engineRef.current?.craftItem(recipeId)}
          onFieldToolAction={(action, id) => engineRef.current?.fieldToolAction(action, id)}
          onGatheringAction={(action, id) => engineRef.current?.gatheringAction(action, id)}
          onUseConsumable={(kind) => engineRef.current?.useConsumable(kind)}
          onUnlockSkill={(id: SkillId) => engineRef.current?.unlockSkill(id)}
          onToggleModule={(id: ModuleId) => engineRef.current?.unlockOrToggleModule(id)}
          onSelectWeapon={(id?: WeaponId) => engineRef.current?.selectWeapon(id)}
          onRunTraining={(id: TrainingDrillDef['id']) => engineRef.current?.runTrainingDrill(id)}
          onToggleCipher={() => { if (cipherAvailable(stats.towerStabilized)) setCipherOpen((v) => !v); }}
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
          mountLabel={selectedMount?.name ?? null}
          onToggleMount={handleToggleMount}
          onOpenMounts={() => setMountsOpen(true)}
          onOpenNpcStory={() => { setNpcDialogueId(null); setNpcStoryOpen(true); }}
          touchUi={touchUi}
          activeInput={activeInput}
          onOpenPause={openPause}
          onOpenSleeve={() => setSleeveOpen(true)}
          onOpenStoryScene={() => setActiveStoryScene(sceneForQuest(missions.find((m) => m.status === 'active')?.id ?? null))}
          onOpenPhoto={() => setPhoto((v) => ({ ...v, open: true }))}
          prestigeTier={prestige.tier}
          prestigeLabel={prestigeTitle(prestige.tier)}
          party={party}
          difficulty={settings.difficulty}
          onPartyCommand={(c, scope) => engineRef.current?.issuePartyCommand(c, scope)}
          onCycleParty={() => engineRef.current?.cyclePartySelection()}
          onSelectPartyMember={(id) => engineRef.current?.selectPartyMember(id)}
          onSeasonalBadgesChange={setSeasonalBadges}
          emoteOpen={emoteOpen}
          onToggleEmote={() => setEmoteOpen((v) => !v)}
          onEmote={handleEmote}
          activeEmote={activeEmote(emoteState, emoteNowMs)}
          emoteCooldownRemainingMs={emoteCooldownRemainingMs(emoteState, emoteNowMs)}
          reducedMotion={effectiveReducedMotion(settings)}
        />
      )}

      {mode === 'story' && npcStoryOpen && (
        <NpcStoryPanel
          state={npcStory}
          missions={missions}
          towerStabilized={stats.towerStabilized}
          minimap={minimap}
          context={{
            activeQuestId: missions.find((m) => m.status === 'active')?.id ?? null,
            towerStabilized: stats.towerStabilized,
            hpRatio: stats.hp / Math.max(1, stats.maxHp),
            disease: stats.disease,
            weather: stats.weather,
            wantedLevel: stats.wantedLevel,
          }}
          initialNpcId={npcDialogueId}
          onChange={(next) => {
            let commit = commitNpcStoryChange({ base: npcStory, next });
            if (commit.status === 'stale') {
              commit = commitNpcStoryChange({
                base: commit.state, next: mergeNpcStoryStates(commit.state, next),
              });
            }
            setNpcStory(commit.state);
            if (commit.status !== 'saved') appendCipherLog('REBIND', 'Dialogue progress could not be kept on this device (storage unavailable).');
          }}
          onCommendation={(label) => appendCipherLog('REBIND', label)}
          onClose={() => setNpcStoryOpen(false)}
        />
      )}

      {mode === 'story' && sleeveOpen && (
        <SleeveScreen
          stats={stats}
          reducedMotion={effectiveReducedMotion(settings)}
          onClose={() => setSleeveOpen(false)}
          onOpenMap={() => setMapOpen(true)}
          onOpenInventory={() => setShopOpen(true)}
          onOpenSkills={() => setSkillsOpen(true)}
          onOpenSettings={() => setPanelTab('settings')}
          onMusicTrackChange={handleMusicTrackChange}
        />
      )}
      {mode === 'story' && activeStoryScene && (
        <StoryScene
          key={activeStoryScene.id}
          scene={activeStoryScene}
          onChoice={(choiceId) => {
            // Finale: choosing in Kael's final-offer scene resolves the
            // ending (deed applied once) and plays its final scene.
            if (activeStoryScene.id !== 'scene-finale-kael-offer') return;
            if (choiceId !== 'accept-kael' && choiceId !== 'refuse-kael') return;
            const result = engineRef.current?.moralityEnding(choiceId);
            if (result?.ok && result.scene) {
              appendCipherLog('REBIND',
                `Ending recorded: ${result.ending?.label ?? result.scene.title}.`);
              setActiveStoryScene(result.scene);
            }
          }}
          reducedMotion={effectiveReducedMotion(settings)}
          onShotChange={(shot) => engineRef.current?.setStorySceneCamera(shot, effectiveReducedMotion(settings))}
          onClose={(result) => {
            engineRef.current?.setStorySceneCamera(null);
            appendCipherLog('REBIND', result === 'skipped'
              ? `Story scene skipped: ${activeStoryScene.title}. Objective unchanged.`
              : `Story scene complete: ${activeStoryScene.title}.`);
            setActiveStoryScene(null);
            if (settings.autoBgm) { // back to generic story synth bed
              const cue = bgmCueForMode('story');
              setMusicTrack(cue.fallbackTrack);
              soundFX.setBgmCue(cue);
            }
          }}
        />
      )}

      {mode === 'fighting' && !playback && !(photo.open && photo.hideUi) && (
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
          onHeldBlock={(down) => handleTouchHeld('block', down)}
          onBackToMenu={() => handleSelectMode('menu')}
          arenaResult={arenaRun?.result ? {
            pointsEarned: arenaRun.result.pointsEarned,
            newlyCleared: arenaRun.result.newlyCleared,
            champion: arenaRun.result.champion,
            rankTitle: arenaRun.result.rankTitle,
          } : null}
          onArenaNext={arenaRun?.result?.newlyCleared && arenaRun.rung < ARENA_RUNGS.length ? handleArenaNext : undefined}
          onArenaLadder={arenaRun?.result ? handleBackToLadder : undefined}
          bossRushHud={bossRun ? {
            boss: bossRun.bossIndex + 1,
            total: BOSS_RUSH_TOTAL,
            elapsedLabel: formatRunTime(bossRun.finalElapsedMs ?? runClockMs),
          } : null}
          raidHud={raidRun ? {
            phase: raidRun.phaseIndex + 1,
            total: raidById(raidRun.raidId)?.phases.length ?? 3,
            elapsedLabel: formatRunTime(raidRun.finalElapsedMs ?? raidClockMs),
            raidTitle: raidById(raidRun.raidId)?.title ?? 'Raid',
          } : null}
          touchUi={touchUi}
          activeInput={activeInput}
          onOpenPause={openPause}
          onMovesOpenChange={handleMovesOpenChange}
          onOpenPhoto={() => setPhoto((v) => ({ ...v, open: true }))}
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
      </Suspense>
      </main>
    </div>
    </AnnouncerProvider>
    </I18nProvider>
  );
}

export default App;

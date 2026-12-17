import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Backpack,
  BatteryCharging,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  CloudRain,
  Compass,
  Crosshair,
  Eye,
  Flame,
  FolderOpen,
  Gamepad2,
  Heart,
  Home,
  Keyboard,
  Mouse,
  MapPin,
  Menu,
  Music,
  PlusSquare,
  RotateCcw,
  Save,
  Settings,
  Shield,
  ShoppingBag,
  Skull,
  Smartphone,
  Sparkles,
  Star,
  Terminal,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import {
  AtmospherePreset,
  BossStatus,
  CipherLogEntry,
  DamageNumber,
  ElementDomain,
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
} from '../types/game';
import {
  ATMOSPHERE_PRESETS,
  DISEASE_INFO,
  DOMAIN_LIST,
  DOMAINS,
  MUSIC_TRACKS,
  WEAPONS_CATALOG,
  WEATHER_OPTIONS,
  WORLD_ZONES,
} from '../game/canon';
import { Minimap } from './Minimap';
import { summariseQuestChain } from '../game/questChain';
import { ShopInventoryModal } from './ShopInventoryModal';
import { WorldMapModal } from './WorldMapModal';
import { SkillTreeModal } from './SkillTreeModal';
import { useI18n } from '../i18n/i18n';
import { useAnnounce, useFocusTrap } from './accessibility';
import { UnityBackground } from './UnityBackground';
import { RarityTag } from './RarityTag';
import type { ActiveInputKind } from '../game/inputManager';
import { BINDINGS_CHANGED_EVENT, loadBindings } from '../game/bindings';
import { detectControllerFamily, interactPromptLabel } from '../game/controllerGlyphs';

import { PartyBar } from './PartyBar';
import { WorldEventBanner } from './WorldEvents';
import { SeasonalEventCard } from './SeasonalEvent';
import { EmoteWheel } from './Wardrobe';
import type { DifficultyId } from '../game/difficulty';
import type { EmoteDef } from '../game/wardrobe';
import type { PartyCommand, PartyState } from '../game/party';

interface StoryHUDProps {
  stats: PlayerStats;
  missions: MissionObjective[];
  nearbyPrompt: NearbyPrompt;
  bossStatus: BossStatus;
  damageNumbers: DamageNumber[];
  minimap: MinimapSnapshot;
  homeMarker?: { label: string; x: number; z: number } | null;
  cipherLogs: CipherLogEntry[];
  cipherOpen: boolean;
  shopOpen: boolean;
  mapOpen: boolean;
  skillsOpen: boolean;
  onToggleShop: () => void;
  onOpenMarketplace: () => void;
  onToggleMap: () => void;
  fastTravel?: import('../game/liveStations').FastTravelView;
  onFastTravel?: (destinationId: string) => { ok: boolean; message: string };
  onToggleSkills: () => void;
  onBuyItem: (itemId: string) => void;
  priceFor?: (basePrice: number, side: 'buy' | 'sell') => number;
  tillLabel?: string;
  seamFence?: import('../game/seamFence').SeamFenceView;
  premiumGate?: { allowed: boolean; reason: string };
  onFenceBuy?: () => void;
  onFenceSell?: (id: string) => void;
  onCraftItem: (recipeId: string) => void;
  onFieldToolAction: (action: 'buy-tool' | 'buy-bait' | 'cook' | 'eat' | 'sell', id: string) => void;
  onGatheringAction: (action: 'buy-tool' | 'buy-seed' | 'craft' | 'eat' | 'sell', id: string) => void;
  onUseConsumable: (kind: 'med' | 'cell' | 'antidote' | 'trauma' | 'stamina' | 'battery' | 'food' | 'drink' | 'mask') => void;
  onUnlockSkill: (id: SkillId) => void;
  onToggleModule: (id: ModuleId) => void;
  onSelectWeapon: (id?: WeaponId) => void;
  onRunTraining: (id: TrainingDrillDef['id']) => void;
  onToggleCipher: () => void;
  onCipherCommand: (cmd: 'scan' | 'identity' | 'collapse') => void;
  onSelectDomain: (d: ElementDomain) => void;
  onToggleCamera: () => void;
  onTriggerAction: (
    a:
      | 'melee'
      | 'cast'
      | 'blaster'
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
  ) => void;
  onSaveProgress: () => void;
  onLoadProgress: () => void;
  onResetProgress: () => void;
  cameraSensitivity: number;
  onCameraSensitivityChange: (v: number) => void;
  atmosphere: AtmospherePreset;
  onAtmosphereChange: (preset: AtmospherePreset) => void;
  weather: WeatherKind;
  onWeatherChange: (weather: WeatherKind) => void;
  autoWeather: boolean;
  onToggleAutoWeather: () => void;
  musicTrack: MusicTrackId;
  onMusicTrackChange: (track: MusicTrackId) => void;
  onBackToMenu: () => void;
  muted: boolean;
  onToggleMute: () => void;
  heroName: string;
  mountLabel: string | null;
  onToggleMount: () => void;
  onOpenMounts: () => void;
  onOpenNpcStory: () => void;
  touchUi?: boolean;
  activeInput?: ActiveInputKind;
  onOpenPause?: () => void;
  onOpenSleeve?: () => void;
  onOpenStoryScene?: () => void;
  onOpenPhoto?: () => void;
  prestigeTier?: number;
  prestigeLabel?: string;
  party?: PartyState;
  difficulty?: DifficultyId;
  onPartyCommand?: (c: PartyCommand, scope: 'selected' | 'all') => void;
  onCycleParty?: () => void;
  onSelectPartyMember?: (id: string) => void;
  onSeasonalBadgesChange?: (badges: string[]) => void;
  emoteOpen?: boolean;
  onToggleEmote?: () => void;
  onEmote?: (emoteId: string) => void;
  activeEmote?: EmoteDef | null;
  emoteCooldownRemainingMs?: number;
  reducedMotion?: boolean;
  /** Splitscreen: scale minimap to fit P1 viewport (splitHudLayout). */
  minimapScale?: number;
}

type EdgeWheelTab = 'arms' | 'belt' | 'tools' | null;
type QuickSettingsTab = 'world' | 'audio' | 'saves';

export const StoryHUD: React.FC<StoryHUDProps> = ({
  stats,
  missions,
  nearbyPrompt,
  bossStatus,
  damageNumbers,
  minimap,
  homeMarker,
  cipherLogs,
  cipherOpen,
  shopOpen,
  mapOpen,
  skillsOpen,
  onToggleShop,
  onOpenMarketplace,
  onToggleMap,
  fastTravel,
  onFastTravel,
  onToggleSkills,
  onBuyItem,
  priceFor,
  tillLabel,
  seamFence,
  premiumGate,
  onFenceBuy,
  onFenceSell,
  onCraftItem,
  onFieldToolAction,
  onGatheringAction,
  onUseConsumable,
  onUnlockSkill,
  onToggleModule,
  onSelectWeapon,
  onRunTraining,
  onToggleCipher,
  onCipherCommand,
  onSelectDomain,
  onToggleCamera,
  onTriggerAction,
  onSaveProgress,
  onLoadProgress,
  onResetProgress,
  cameraSensitivity,
  onCameraSensitivityChange,
  atmosphere,
  onAtmosphereChange,
  weather,
  onWeatherChange,
  autoWeather,
  onToggleAutoWeather,
  musicTrack,
  onMusicTrackChange,
  onBackToMenu,
  muted,
  onToggleMute,
  heroName,
  mountLabel,
  onToggleMount,
  onOpenMounts,
  onOpenNpcStory,
  touchUi = false,
  activeInput = 'keyboard',
  onOpenPause,
  onOpenSleeve,
  onOpenStoryScene,
  onOpenPhoto,
  prestigeTier = 0,
  prestigeLabel,
  party,
  difficulty = 'normal',
  onPartyCommand,
  onCycleParty,
  onSelectPartyMember,
  onSeasonalBadgesChange,
  emoteOpen = false,
  onToggleEmote,
  onEmote,
  activeEmote = null,
  emoteCooldownRemainingMs = 0,
  reducedMotion = false,
  minimapScale = 1,
}) => {
  const [edgeWheel, setEdgeWheel] = useState<EdgeWheelTab>(null);
  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [questsExpanded, setQuestsExpanded] = useState(false);
  const [hudDrawer, setHudDrawer] = useState<'party' | 'events' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<QuickSettingsTab>('world');
  const [bindings, setBindings] = useState(() => loadBindings(
    typeof localStorage !== 'undefined' ? localStorage : null));

  useEffect(() => {
    const reload = () => setBindings(loadBindings(
      typeof localStorage !== 'undefined' ? localStorage : null));
    window.addEventListener(BINDINGS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(BINDINGS_CHANGED_EVENT, reload);
  }, []);

  const padFamily = detectControllerFamily(
    typeof navigator !== 'undefined'
      ? navigator.getGamepads?.().find((pad) => pad?.connected)?.id : '');
  const promptLabel = interactPromptLabel(
    nearbyPrompt.label, touchUi ? 'touch' : activeInput === 'mouse' ? 'keyboard' : activeInput, bindings, padFamily);
  const { t, formatNumber, formatPercent } = useI18n();
  const announce = useAnnounce();
  const settingsRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(settingsRef, { active: settingsOpen, onEscape: () => setSettingsOpen(false) });

  const lowHealth = stats.maxHp > 0 && stats.hp / stats.maxHp <= 0.25 && stats.hp > 0;
  const wasLowHealthRef = useRef(false);
  useEffect(() => {
    if (lowHealth && !wasLowHealthRef.current) announce(t('hud.lowHealth'), 'assertive');
    wasLowHealthRef.current = lowHealth;
  }, [lowHealth, announce, t]);

  const activeDomain = DOMAINS[stats.activeDomain];
  const activeZone = WORLD_ZONES[stats.zoneId];
  const diseaseMeta = DISEASE_INFO[stats.disease];
  const activeWeapon = WEAPONS_CATALOG[stats.activeWeapon];
  const weatherMeta = WEATHER_OPTIONS.find((w) => w.id === stats.weather) ?? WEATHER_OPTIONS[0];
  const questSummary = summariseQuestChain(missions);

  const cameraLabel =
    stats.cameraMode === 'third-person'
      ? '3rd [V]'
      : stats.cameraMode === 'first-person'
        ? '1st [V]'
        : '2.5D [V]';

  const parkourStateLabel = stats.isLedgeHanging
    ? 'Ledge Hang'
    : stats.isClimbing
      ? 'Climbing'
      : stats.isGliding
        ? 'Gliding'
        : stats.isSliding
          ? 'Sliding'
          : stats.isWallRunning
            ? 'Wall-Run'
            : null;

  const hasDash = stats.unlockedSkills.includes('phantom-dash');
  const hasKick = stats.unlockedSkills.includes('hurricane-kick');
  const hasSlam = stats.unlockedSkills.includes('seismic-slam');
  const hasOverdrive = stats.unlockedSkills.includes('five-sleeves-overdrive');
  const hasCover = stats.unlockedSkills.includes('hardlight-cover');

  const survivalAlert = Boolean(stats.survivalDebuff) || stats.hunger <= 25 || stats.thirst <= 25;
  const bioAlert = stats.contamination > 0 || stats.disease !== 'none' || stats.immunityTimer > 0;

  const toggleWheel = (next: Exclude<EdgeWheelTab, null>) => {
    setEdgeWheel((prev) => (prev === next ? null : next));
    setVitalsOpen(false);
    setQuestsExpanded(false);
  };

  return (
    <>
      {/* Floating Damage Numbers */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {damageNumbers.map((d) => (
          <div
            key={d.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 text-sm font-black drop-shadow-[0_2px_4px_rgba(6,10,36,0.95)]"
            style={{ left: d.x, top: d.y, color: d.color }}
          >
            {d.text}
          </div>
        ))}
      </div>

      {/* GTA Perimeter HUD Container */}
      <div data-hud-modality={touchUi ? 'touch' : 'expanded'} className="sleeves-adaptive-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-1.5 sm:p-3">
        {/* TOP PERIMETER ROW */}
        <div className="flex items-start justify-between gap-1.5 sm:gap-3">
          {/* TOP-LEFT: Compact GTA Vitals Card + Left-Edge Wheel Triggers */}
          <div className="relative flex flex-col items-start gap-1">
            <div className="sleeves-gta-glass pointer-events-auto w-[min(176px,47vw)] rounded-xl p-1.5 sm:w-56 sm:p-2">
              <div className="flex items-center justify-between gap-1">
                <div className="flex min-w-0 items-center gap-1">
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: activeDomain.color }}
                  />
                  <span className="truncate text-[11px] font-bold sleeves-hud-text sm:text-xs">{heroName}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {stats.wantedLevel > 0 && (
                    <div
                      className="flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-950/60 px-1 py-0.5"
                      title="Sector Threat Heat (Cool down inside Sanctuary)"
                      role="img"
                      aria-label={`Threat level ${stats.wantedLevel} of 5`}
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`h-2 w-2 ${
                            star <= stats.wantedLevel ? 'fill-amber-400 text-amber-400' : 'sleeves-hud-faint'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                  <span className="sleeves-condensed rounded sleeves-hud-track px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-emerald-300">
                    {t('hud.level', { level: stats.level })}
                  </span>
                </div>
              </div>

              {/* Three slim GTA bars: HP / Sleeve / Stamina */}
              <div className="mt-1 space-y-1">
                <div>
                  <div className="flex justify-between text-[9px] font-semibold tabular-nums sleeves-hud-muted">
                    <span>{t('hud.health')}{lowHealth ? ' ⚠' : ''}</span>
                    <span>{Math.round(stats.hp)}/{stats.maxHp}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full sleeves-hud-track" role="progressbar" aria-label={t('hud.healthOf', { name: heroName })} aria-valuemin={0} aria-valuemax={stats.maxHp} aria-valuenow={Math.round(stats.hp)} aria-valuetext={`${Math.round(stats.hp)} / ${formatNumber(stats.maxHp)}${lowHealth ? ` — ${t('hud.lowHealth')}` : ''}`}>
                    <div
                      className={`h-full transition-all duration-150 ${lowHealth ? 'sleeves-bar-striped bg-rose-500' : 'bg-emerald-500'}`}
                      style={{ width: `${Math.max(0, (stats.hp / stats.maxHp) * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <div>
                    <div className="h-1 w-full overflow-hidden rounded-full sleeves-hud-track" role="progressbar" aria-label={t('hud.energyOf', { name: heroName })} aria-valuemin={0} aria-valuemax={stats.maxEnergy} aria-valuenow={Math.round(stats.energy)}>
                      <div
                        className="h-full transition-all duration-150"
                        style={{
                          width: `${Math.max(0, (stats.energy / stats.maxEnergy) * 100)}%`,
                          backgroundColor: activeDomain.color,
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="h-1 w-full overflow-hidden rounded-full sleeves-hud-track" role="progressbar" aria-label={t('hud.stamina')} aria-valuemin={0} aria-valuemax={stats.maxStamina} aria-valuenow={Math.round(stats.stamina)}>
                      <div
                        className="h-full bg-amber-400 transition-all duration-150"
                        style={{ width: `${Math.max(0, (stats.stamina / stats.maxStamina) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Zone + Shards + Expand Vitals button */}
              <div className="mt-1 flex items-center justify-between gap-1 text-[9px] sleeves-hud-muted">
                <span className="flex min-w-0 items-center gap-1 truncate font-semibold sleeves-hud-text">
                  <MapPin className="h-2.5 w-2.5 shrink-0" style={{ color: activeZone.badgeColor }} />
                  <span className="truncate">{activeZone.name}</span>
                </span>
                <span className="shrink-0 font-bold text-emerald-300">{stats.coins}◈</span>
              </div>

              <div className="mt-1 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => onSelectWeapon()}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-lg border sleeves-hud-border sleeves-hud-inset px-1.5 py-0.5 text-[9px] font-semibold text-sky-300 hover:border-sky-400"
                  title="Cycle Weapon [Tab]"
                >
                  <Crosshair className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{activeWeapon.name}</span>
                </button>
                <button
                  type="button"
                  aria-expanded={vitalsOpen}
                  onClick={() => setVitalsOpen((v) => !v)}
                  className="flex min-h-11 shrink-0 items-center rounded-lg border sleeves-hud-border sleeves-hud-inset px-1.5 py-0.5 text-[9px] font-bold sleeves-hud-soft hover:border-cyan-400"
                  aria-label="Toggle extended operative stats and survival status"
                >
                  {vitalsOpen ? 'Hide' : 'Stats'}
                </button>
              </div>

              {/* Urgent alerts only */}
              {stats.disasterPhase && stats.disasterPhase !== 'none' && (
                <div
                  role="alert"
                  className={`mt-1 rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                    stats.disasterPhase === 'watch'
                      ? 'border-amber-400/60 bg-amber-950/75 text-amber-200'
                      : 'border-red-400/80 bg-red-950/85 text-red-100'
                  }`}
                >
                  ⚠ {String(stats.disasterKind || 'disaster').replace(/-/g, ' ').toUpperCase()} · {stats.disasterSecondsLeft ?? 0}s
                  {stats.disasterSheltered ? ' · SAFE' : ' · SHELTER'}
                </div>
              )}
              {survivalAlert && (
                <div className="mt-1 rounded border border-orange-400/60 bg-orange-950/70 px-1.5 py-0.5 text-[9px] font-bold text-orange-200">
                  {stats.survivalDebuff || (stats.hunger <= 25 ? 'Low Food' : 'Low Water')} · H{Math.round(stats.hunger)} T{Math.round(stats.thirst)}
                </div>
              )}
              {bioAlert && (
                <div className="mt-1 flex items-center justify-between rounded border border-amber-500/40 sleeves-hud-inset px-1.5 py-0.5 text-[9px]">
                  <span className="truncate font-semibold" style={{ color: diseaseMeta.color }}>
                    {stats.immunityTimer > 0 ? `Immune ${Math.ceil(stats.immunityTimer)}s` : diseaseMeta.name}
                  </span>
                  <span className="tabular-nums sleeves-hud-muted">{formatPercent(stats.contamination / 100)}</span>
                </div>
              )}
              {stats.inVehicle && stats.vehicleName && (
                <div className="mt-1 flex items-center gap-1 rounded border border-cyan-400/50 bg-cyan-950/60 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                  <Car className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{stats.vehicleName} · Exit [E]</span>
                </div>
              )}
              {stats.mountedId && stats.mountName && (
                <div className="mt-1 rounded border border-emerald-400/50 bg-emerald-950/60 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate">{stats.mountName} [,]</span>
                    <span>{Math.round(stats.mountStamina)}</span>
                  </div>
                </div>
              )}
              {parkourStateLabel && (
                <div className="mt-1 rounded border border-emerald-400/40 bg-emerald-950/60 px-1.5 py-0.5 text-center text-[9px] font-bold text-emerald-200">
                  {parkourStateLabel}
                </div>
              )}
              {stats.terrainSurfaceLabel && (
                <div className="mt-1 rounded border border-sky-400/40 sleeves-hud-inset px-1.5 py-0.5 text-center text-[9px] font-bold text-sky-200">
                  {stats.terrainSurfaceLabel}
                </div>
              )}
            </div>

            {/* Expandable Extended Vitals & Survival Popover */}
            {vitalsOpen && (
              <div className="sleeves-gta-glass pointer-events-auto w-[min(220px,68vw)] space-y-1.5 rounded-xl p-2.5 text-[10px] shadow-2xl">
                <div className="flex items-center justify-between font-bold sleeves-hud-text">
                  <span>{weatherMeta.label}</span>
                  <span>ATK {stats.attack} · DEF {stats.defense}</span>
                </div>
                <div className="flex items-center justify-between sleeves-hud-muted">
                  <span>{t('hud.sleeve', { domain: activeDomain.name.toUpperCase() })}</span>
                  <span>{Math.round(stats.energy)}/{stats.maxEnergy}</span>
                </div>
                <div className="flex items-center justify-between sleeves-hud-muted">
                  <span>{t('hud.stamina')}{stats.staminaBoostTimer > 0 ? ` · SURGE ${Math.ceil(stats.staminaBoostTimer)}s` : ''}</span>
                  <span>{Math.round(stats.stamina)}/{stats.maxStamina}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <div className="flex justify-between text-[9px] sleeves-hud-muted">
                      <span>Hunger</span>
                      <span>{Math.round(stats.hunger)}</span>
                    </div>
                    <div className="mt-0.5 h-1 overflow-hidden rounded-full sleeves-hud-track">
                      <div className="h-full bg-orange-400" style={{ width: `${Math.max(0, Math.min(100, stats.hunger))}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] sleeves-hud-muted">
                      <span>Thirst</span>
                      <span>{Math.round(stats.thirst)}</span>
                    </div>
                    <div className="mt-0.5 h-1 overflow-hidden rounded-full sleeves-hud-track">
                      <div className="h-full bg-sky-400" style={{ width: `${Math.max(0, Math.min(100, stats.thirst))}%` }} />
                    </div>
                  </div>
                </div>
                <div className="truncate text-[9px] sleeves-hud-soft" role="status">
                  {stats.scentLabel} · XP {stats.xp}/{stats.nextLevelXp}
                </div>
                <div className="flex items-center justify-between gap-1">
                  <RarityTag rarity={activeWeapon.rarity} />
                  <span className="truncate text-[9px] text-emerald-300">{t('hud.shards', { count: stats.coins })}</span>
                </div>
              </div>
            )}

            {/* Left-Edge Quick Access Wheel Pills (Mobile & Touch) */}
            {touchUi && (
              <div className="pointer-events-auto flex flex-wrap gap-1">
                <button
                  type="button"
                  aria-expanded={edgeWheel === 'arms'}
                  onClick={() => toggleWheel('arms')}
                  className={`flex min-h-11 items-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-bold sleeves-gta-glass ${
                    edgeWheel === 'arms' ? 'border-cyan-400 text-cyan-200' : 'sleeves-hud-text'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Sleeve</span>
                </button>
                <button
                  type="button"
                  aria-expanded={edgeWheel === 'belt'}
                  onClick={() => toggleWheel('belt')}
                  className={`flex min-h-11 items-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-bold sleeves-gta-glass ${
                    edgeWheel === 'belt' ? 'border-emerald-400 text-emerald-200' : 'sleeves-hud-text'
                  }`}
                >
                  <Backpack className="h-3.5 w-3.5 text-emerald-300" />
                  <span>Belt</span>
                </button>
                <button
                  type="button"
                  aria-expanded={edgeWheel === 'tools'}
                  onClick={() => toggleWheel('tools')}
                  className={`flex min-h-11 items-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-bold sleeves-gta-glass ${
                    edgeWheel === 'tools' ? 'border-amber-400 text-amber-200' : 'sleeves-hud-text'
                  }`}
                >
                  <Menu className="h-3.5 w-3.5 text-amber-300" />
                  <span>Tools</span>
                </button>
              </div>
            )}
          </div>

          {/* TOP-CENTER: Only Boss Health & Active Popovers (Never covers center by default) */}
          <div className="pointer-events-none hidden flex-col items-center gap-1.5 md:flex md:max-w-md md:flex-1">
            {bossStatus.active && bossStatus.hp > 0 && (
              <div className="w-full max-w-sm rounded-xl border border-rose-500/50 sleeves-gta-glass px-3 py-2 shadow-xl">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-rose-400">
                    <Skull className="h-3.5 w-3.5" />
                    {bossStatus.name}
                  </span>
                  <span className="tabular-nums sleeves-hud-soft">
                    {Math.round(bossStatus.hp)} / {bossStatus.maxHp}
                  </span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full sleeves-hud-track" role="progressbar" aria-label={t('hud.bossHealth', { name: bossStatus.name, hp: Math.round(bossStatus.hp), maxHp: bossStatus.maxHp })} aria-valuemin={0} aria-valuemax={bossStatus.maxHp} aria-valuenow={Math.round(bossStatus.hp)}>
                  <div
                    className="h-full bg-gradient-to-r from-rose-600 to-purple-500 transition-all duration-150"
                    style={{ width: `${Math.max(0, (bossStatus.hp / bossStatus.maxHp) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {hudDrawer === 'party' && party && onPartyCommand && onCycleParty && onSelectPartyMember && (
              <div className="pointer-events-auto w-full max-w-sm">
                <PartyBar
                  inline
                  party={party}
                  difficulty={difficulty}
                  onCommand={onPartyCommand}
                  onCycle={onCycleParty}
                  onSelectMember={onSelectPartyMember}
                />
              </div>
            )}

            {hudDrawer === 'events' && (
              <div className="pointer-events-auto grid max-h-[50dvh] w-full max-w-md gap-2 overflow-y-auto">
                <WorldEventBanner inline stats={stats} boss={bossStatus} />
                <SeasonalEventCard inline stats={stats} onBadgesChange={onSeasonalBadgesChange} />
              </div>
            )}

            {(emoteOpen || Boolean(activeEmote)) && onToggleEmote && onEmote && (
              <div className="pointer-events-auto w-full max-w-xs">
                <EmoteWheel
                  inline
                  open={emoteOpen}
                  onToggle={onToggleEmote}
                  onEmote={onEmote}
                  active={activeEmote}
                  cooldownRemainingMs={emoteCooldownRemainingMs}
                  reducedMotion={reducedMotion}
                />
              </div>
            )}
          </div>

          {/* TOP-RIGHT: Pause + GTA Circular Radar + 1-line Quest Pill */}
          <div className="flex min-w-0 flex-col items-end gap-1">
            <div className="pointer-events-auto flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleMap}
                aria-label={`${t('hud.map')} [M]`}
                className="flex min-h-11 items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-bold text-emerald-300 sleeves-gta-glass hover:border-emerald-400"
              >
                <Compass className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('hud.map')}</span>
              </button>
              <button
                type="button"
                onClick={onToggleSkills}
                aria-label={`${t('hud.skills')} [T]`}
                className="flex min-h-11 items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-bold text-purple-200 sleeves-gta-glass hover:border-purple-400"
              >
                <Sparkles className="h-3.5 w-3.5 text-purple-300" />
                {stats.skillPoints > 0 && <span className="text-amber-300">{stats.skillPoints}</span>}
              </button>
              {onOpenPause && (
                <button
                  type="button"
                  onClick={onOpenPause}
                  aria-label="Pause (Escape)"
                  className="flex min-h-11 items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold sleeves-hud-text sleeves-gta-glass hover:border-cyan-400"
                >
                  ☰ <span className="hidden sm:inline">Pause</span>
                </button>
              )}
            </div>

            <div
              className="sleeves-hud-minimap"
              style={minimapScale !== 1 ? {
                transform: `scale(${minimapScale})`,
                transformOrigin: 'top right',
                transition: reducedMotion ? 'none' : undefined,
              } : undefined}
            ><Minimap snapshot={minimap} homeMarker={homeMarker} missions={missions} /></div>

            {/* Compact 1-line Mission Pill (expands dropdown on tap) */}
            <div
              className="sleeves-gta-glass pointer-events-auto relative w-[min(168px,45vw)] rounded-xl px-2 py-1 sm:w-56"
              aria-label={t('hud.questChain', { completed: questSummary.completed, total: questSummary.total })}
            >
              <button
                type="button"
                onClick={() => setQuestsExpanded((v) => !v)}
                aria-expanded={questsExpanded}
                className="flex min-h-11 w-full items-center justify-between gap-1 text-left"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[9px] font-bold text-purple-300">
                    <span className="truncate">{questSummary.active?.chapter ?? 'Chapters'}</span>
                    <span className="shrink-0 tabular-nums sleeves-hud-muted">{questSummary.completed}/{questSummary.total}</span>
                  </div>
                  <div className="truncate text-[10px] font-semibold sleeves-hud-text">
                    {questSummary.active ? `${questSummary.active.title} (${questSummary.active.current}/${questSummary.active.target})` : 'Tower 01 Holding'}
                  </div>
                </div>
                {questsExpanded ? <ChevronUp className="h-3.5 w-3.5 shrink-0 sleeves-hud-soft" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0 sleeves-hud-soft" />}
              </button>

              {questsExpanded && (
                <div className="sleeves-gta-glass absolute right-0 top-full z-30 mt-1 w-64 rounded-xl p-2.5 shadow-2xl sm:w-72">
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-purple-300">
                    <span>Sector Chapters</span>
                    <span className="tabular-nums sleeves-hud-muted">{questSummary.percent}%</span>
                  </div>
                  <div
                    className="h-1.5 overflow-hidden rounded-full sleeves-hud-track"
                    role="progressbar"
                    aria-valuenow={questSummary.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={t('hud.questProgress')}
                  >
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 via-purple-500 to-amber-300 transition-all duration-300"
                      style={{ width: `${questSummary.percent}%` }}
                    />
                  </div>
                  <div className="mt-2 max-h-[34dvh] space-y-1.5 overflow-y-auto pr-0.5">
                    {missions.map((m) => {
                      const isActive = m.status === 'active' || (!m.status && questSummary.active?.id === m.id);
                      return (
                        <div
                          key={m.id}
                          className={`flex items-start gap-1.5 rounded-lg px-1.5 py-1 text-[11px] ${
                            isActive ? 'border border-cyan-400/30 bg-cyan-400/10' : 'border border-transparent'
                          } ${m.status === 'upcoming' ? 'opacity-55' : ''}`}
                          aria-current={isActive ? 'step' : undefined}
                        >
                          {m.completed ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <Circle className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${isActive ? 'text-cyan-300' : 'sleeves-hud-muted'}`} />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-1.5">
                              <span className={m.completed ? 'sleeves-hud-muted line-through' : 'font-medium sleeves-hud-text'}>
                                {m.title}
                              </span>
                              <span className="shrink-0 text-[10px] tabular-nums sleeves-hud-muted">
                                {m.current}/{m.target}
                              </span>
                            </div>
                            {isActive && (
                              <div className="text-[10px] leading-snug sleeves-hud-soft">{m.hint ?? m.description}</div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => { setQuestsExpanded(false); onOpenNpcStory(); }}
                    className="sleeves-chip mt-2 min-h-11 w-full text-left text-[11px]"
                    aria-label="Open NPC dialogue, region chapters and daily schedules"
                  >
                    People of the Disc · schedules
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Events/Party/Emotes Popover & Boss Bar */}
        {hudDrawer === 'events' && (
          <div className="pointer-events-auto mx-auto mt-1 grid max-h-[42dvh] w-full max-w-sm gap-2 overflow-y-auto md:hidden">
            <WorldEventBanner inline stats={stats} boss={bossStatus} />
            <SeasonalEventCard inline stats={stats} onBadgesChange={onSeasonalBadgesChange} />
            <button type="button" onClick={() => setHudDrawer(null)} className="sleeves-chip mx-auto text-xs">
              Close Events
            </button>
          </div>
        )}
        {bossStatus.active && bossStatus.hp > 0 && (
          <div className="pointer-events-none mx-auto mt-1 w-full max-w-xs md:hidden">
            <div className="rounded-lg border border-rose-500/50 sleeves-gta-glass px-3 py-1 shadow-lg">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="flex items-center gap-1 text-rose-400">
                  <Skull className="h-3 w-3" />
                  {bossStatus.name}
                </span>
                <span className="tabular-nums sleeves-hud-soft">
                  {Math.round(bossStatus.hp)} / {bossStatus.maxHp}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full sleeves-hud-track">
                <div
                  className="h-full bg-gradient-to-r from-rose-600 to-purple-500 transition-all duration-150"
                  style={{ width: `${Math.max(0, (bossStatus.hp / bossStatus.maxHp) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* First-Person Subtle Reticle */}
        {stats.cameraMode === 'first-person' && (
          <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="h-3 w-3 rounded-full border border-emerald-400/80" />
          </div>
        )}

        {/* Modals */}
        {mapOpen && <WorldMapModal stats={stats} minimap={minimap} missions={missions} onClose={onToggleMap} fastTravel={fastTravel} onFastTravel={onFastTravel} worldHour={stats.worldHour ?? null} />}
        {skillsOpen && (
          <SkillTreeModal
            stats={stats}
            onUnlockSkill={onUnlockSkill}
            onToggleModule={onToggleModule}
            onSelectWeapon={(id) => onSelectWeapon(id)}
            onRunTraining={onRunTraining}
            onClose={onToggleSkills}
          />
        )}
        {shopOpen && (
          <ShopInventoryModal
            stats={stats}
            onBuyItem={onBuyItem}
            priceFor={priceFor}
            tillLabel={tillLabel}
            seamFence={seamFence}
            premiumGate={premiumGate}
            onFenceBuy={onFenceBuy}
            onFenceSell={onFenceSell}
            onCraftItem={onCraftItem}
            onFieldToolAction={onFieldToolAction}
            onGatheringAction={onGatheringAction}
            onUseConsumable={onUseConsumable}
            onOpenMarketplace={onOpenMarketplace}
            onClose={onToggleShop}
          />
        )}

        {/* Tabbed Quick Settings Modal */}
        {settingsOpen && (
          <div className="sleeves-panel-backdrop" style={{ zIndex: 42 }}>
            <UnityBackground context="pause" />
            <div ref={settingsRef} role="dialog" aria-modal="true" aria-labelledby="story-settings-title" tabIndex={-1} className="sleeves-panel relative z-10 flex max-h-[92dvh] flex-col overflow-hidden" style={{ width: 'min(540px, 100%)' }}>
              <div className="flex shrink-0 items-center justify-between gap-2 pb-2">
                <div className="flex items-center gap-2">
                  <Settings className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                  <h3 id="story-settings-title" className="sleeves-heading">
                    Quick Field Settings
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="sleeves-pause-tile !min-h-11 px-3 text-xs"
                >
                  {t('common.close')}
                </button>
              </div>
              <div className="sleeves-tabbar shrink-0" role="tablist" aria-label="Quick field settings tabs">
                {([
                  { id: 'world', label: 'World' },
                  { id: 'audio', label: 'Audio & Cam' },
                  { id: 'saves', label: 'Save Slots' },
                ] as const).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    role="tab"
                    aria-selected={settingsTab === st.id}
                    onClick={() => setSettingsTab(st.id)}
                    className={`sleeves-tab flex-1 ${settingsTab === st.id ? 'sleeves-tab-active' : ''}`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <div className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
                {settingsTab === 'world' && (
                  <>
                    <div>
                      <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300/90">World Atmosphere</div>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {ATMOSPHERE_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={atmosphere === preset.id}
                            onClick={() => onAtmosphereChange(preset.id)}
                            className={`min-h-11 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                              atmosphere === preset.id
                                ? 'border-emerald-400 bg-emerald-950/50 text-emerald-300'
                                : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium sleeves-hud-soft">
                        <span className="flex items-center gap-1.5">
                          <CloudRain className="h-3.5 w-3.5 text-sky-400" />
                          Weather Front
                        </span>
                        <button
                          type="button"
                          aria-pressed={autoWeather}
                          onClick={onToggleAutoWeather}
                          className={`sleeves-seg border px-2.5 text-[11px] ${
                            autoWeather
                              ? 'sleeves-seg-active'
                              : 'sleeves-hud-border sleeves-hud-inset'
                          }`}
                        >
                          Auto: {autoWeather ? 'On' : 'Off'}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {WEATHER_OPTIONS.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            aria-pressed={weather === w.id}
                            onClick={() => onWeatherChange(w.id)}
                            className={`min-h-11 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition ${
                              weather === w.id
                                ? 'border-sky-400 bg-sky-950/50 text-sky-200'
                                : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                            }`}
                          >
                            <div className="font-semibold">{w.label}</div>
                            <div className="text-[10px] opacity-75">{w.effect}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
                {settingsTab === 'audio' && (
                  <>
                    <div className="sleeves-setting-row">
                      <label htmlFor="story-camera-sensitivity" className="text-xs font-semibold sleeves-hud-text">
                        Camera Look Sensitivity{' '}
                        <span className="ml-1 font-bold tabular-nums text-cyan-300">{cameraSensitivity.toFixed(1)}x</span>
                      </label>
                      <input
                        id="story-camera-sensitivity"
                        aria-label="Camera look sensitivity"
                        type="range"
                        min={0.4}
                        max={2.2}
                        step={0.1}
                        value={cameraSensitivity}
                        onChange={(e) => onCameraSensitivityChange(parseFloat(e.target.value))}
                        className="sleeves-range w-44"
                      />
                    </div>
                    <div className="sleeves-setting-row">
                      <span className="flex items-center gap-1.5 text-xs font-semibold sleeves-hud-text">
                        <Music className="h-3.5 w-3.5 text-purple-300" />
                        Guild Music Player
                      </span>
                      <select
                        aria-label="Guild music track"
                        value={musicTrack}
                        onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
                        className="sleeves-select text-xs font-semibold"
                      >
                        {MUSIC_TRACKS.map((track) => (
                          <option key={track.id} value={track.id}>
                            {track.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      aria-pressed={muted}
                      onClick={onToggleMute}
                      className="sleeves-setting-row w-full text-xs font-semibold sleeves-hud-text"
                    >
                      <span>Master Audio</span>
                      <span className={muted ? 'text-rose-300' : 'text-emerald-300'}>{muted ? 'Muted' : 'On'}</span>
                    </button>
                    {/* Voice barks settings (no corner Voice button). */}
                    <div data-voice-barks-settings />
                  </>
                )}
                {settingsTab === 'saves' && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onSaveProgress}
                      className="sleeves-pause-tile justify-center border-emerald-500/40 text-emerald-300"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={onLoadProgress}
                      className="sleeves-pause-tile justify-center border-sky-500/40 text-sky-300"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetProgress();
                        setSettingsOpen(false);
                      }}
                      className="sleeves-pause-tile justify-center border-rose-500/40 text-rose-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM PERIMETER: Prompt, Cipher Drawer & Edge Wheel Popouts */}
        <div className="sleeves-hud-bottom flex flex-col items-center gap-1.5">
          {nearbyPrompt.type && (
            <button
              type="button"
              aria-live="polite"
              onClick={() => onTriggerAction('interact')}
              className="sleeves-gta-glass pointer-events-auto min-h-11 max-w-[92vw] rounded-xl border-purple-400/70 px-4 py-1.5 text-center text-xs font-bold tracking-wide text-purple-200 shadow-lg transition hover:border-cyan-300"
            >
              {promptLabel}
            </button>
          )}

          {cipherOpen && (
            <div role="region" aria-label="Cipher Rebind channel" className="sleeves-gta-glass pointer-events-auto w-full max-w-lg rounded-xl border-purple-500/60 p-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-purple-500/30 pb-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Terminal className="h-4 w-4 shrink-0 text-purple-400" />
                  <span className="matrix-text truncate text-xs font-bold text-emerald-400">
                    CIPHER://REBIND_CHANNEL — &quot;Not Valerie. Not a copy. Cipher.&quot;
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onToggleCipher}
                  className="min-h-11 shrink-0 rounded px-2.5 py-0.5 text-xs sleeves-hud-muted sleeves-hud-hover-track"
                >
                  {t('common.close')}
                </button>
              </div>
              <div className="mt-2 max-h-28 space-y-1 overflow-y-auto pr-1" role="log" aria-live="polite" aria-label="Cipher messages">
                {cipherLogs.map((log) => (
                  <div key={log.id} className="matrix-text text-xs leading-relaxed">
                    <span className={log.speaker === 'CIPHER' ? 'font-bold text-sky-400' : 'font-bold text-emerald-400'}>
                      [{log.speaker}]
                    </span>{' '}
                    <span className="text-emerald-300">{log.text}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 border-t border-purple-500/20 pt-2">
                <button type="button" onClick={() => onCipherCommand('scan')} className="matrix-text min-h-11 rounded border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-[11px] text-emerald-300">&gt; Scan Tower 01</button>
                <button type="button" onClick={() => onCipherCommand('identity')} className="matrix-text min-h-11 rounded border border-purple-500/40 bg-purple-950/40 px-2.5 py-1 text-[11px] text-purple-300">&gt; Who is Cipher?</button>
                <button type="button" onClick={() => onCipherCommand('collapse')} className="matrix-text min-h-11 rounded border border-sky-500/40 bg-sky-950/40 px-2.5 py-1 text-[11px] text-sky-300">&gt; Collapse Log</button>
              </div>
            </div>
          )}

          {/* GTA Popout Wheel Panels */}
          {edgeWheel === 'arms' && (
            <div className="sleeves-hud-panel sleeves-gta-glass pointer-events-auto w-full max-w-lg rounded-2xl p-2.5 shadow-2xl">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-cyan-200">
                <span>Sleeve Elements &amp; Combat Wheel</span>
                <button type="button" onClick={() => setEdgeWheel(null)} className="min-h-11 px-2 text-xs sleeves-hud-soft">Done</button>
              </div>
              <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Swap element module (Wind green, Water blue, Earth amber/brown or Fire red)">
                {DOMAIN_LIST.map((d) => {
                  const active = stats.activeDomain === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={active}
                      aria-label={`◆ Swap to ${d.name} module — carries a piece of Cipher's spirit`}
                      onClick={() => onSelectDomain(d.id)}
                      className={`flex min-h-11 items-center justify-center gap-1 rounded-xl border px-2 py-1 text-xs font-bold ${
                        active ? 'sleeves-hud-marker-soft sleeves-hud-track sleeves-hud-text' : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                      }`}
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} aria-hidden="true" />
                      <span>{d.name}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button type="button" onClick={() => onTriggerAction('melee')} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2.5 text-xs font-semibold sleeves-hud-text">Strike</button>
                <button type="button" onClick={() => onTriggerAction('cast')} disabled={stats.signatureCooldown > 0} className="flex min-h-11 items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-950/50 px-2.5 text-xs font-semibold text-emerald-300 disabled:opacity-45">
                  <Zap className="h-3 w-3" /> {stats.signatureCooldown > 0 ? `${stats.signatureCooldown.toFixed(1)}s` : activeDomain.abilityName}
                </button>
                <button type="button" onClick={() => onTriggerAction('blaster')} className="min-h-11 rounded-lg border border-sky-500/40 bg-sky-950/40 px-2.5 text-xs font-semibold text-sky-300">Fire</button>
                {hasDash && <button type="button" disabled={stats.dashCooldown > 0} onClick={() => onTriggerAction('dash')} className="min-h-11 rounded-lg border border-sky-500/40 sleeves-hud-inset px-2.5 text-xs font-semibold text-sky-300 disabled:opacity-45">Dash</button>}
                {hasKick && <button type="button" disabled={stats.kickCooldown > 0} onClick={() => onTriggerAction('kick')} className="min-h-11 rounded-lg border border-emerald-500/40 sleeves-hud-inset px-2.5 text-xs font-semibold text-emerald-300 disabled:opacity-45">Sweep</button>}
                {hasSlam && <button type="button" disabled={stats.slamCooldown > 0} onClick={() => onTriggerAction('slam')} className="min-h-11 rounded-lg border border-amber-500/40 sleeves-hud-inset px-2.5 text-xs font-semibold text-amber-300 disabled:opacity-45">Slam</button>}
                {hasOverdrive && <button type="button" disabled={stats.overdriveCooldown > 0} onClick={() => onTriggerAction('overdrive')} className="flex min-h-11 items-center gap-1 rounded-lg border border-purple-500/50 bg-purple-950/40 px-2.5 text-xs font-semibold text-purple-300 disabled:opacity-45"><Flame className="h-3 w-3" /> Overdrive</button>}
                {hasCover && <button type="button" disabled={stats.coverCooldown > 0} onClick={() => onTriggerAction('cover')} className="flex min-h-11 items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-950/40 px-2.5 text-xs font-semibold text-teal-300 disabled:opacity-45"><Shield className="h-3 w-3" /> Cover</button>}
                <button type="button" onClick={() => onTriggerAction('glide')} className="flex min-h-11 items-center gap-1 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2.5 text-xs sleeves-hud-text"><Wind className="h-3 w-3 text-emerald-400" /> Glide</button>
                <button type="button" onClick={onToggleMount} className="flex min-h-11 items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2.5 text-xs text-emerald-200"><Car className="h-3 w-3" /> {stats.mountedId ? 'Dismount' : mountLabel ? 'Mount' : 'Mount (Locked)'}</button>
              </div>
            </div>
          )}

          {edgeWheel === 'belt' && (
            <div className="sleeves-gta-glass pointer-events-auto w-full max-w-lg rounded-2xl p-2.5 shadow-2xl">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <span>Supplies &amp; Survival Belt</span>
                <button type="button" onClick={() => setEdgeWheel(null)} className="min-h-11 px-2 text-xs sleeves-hud-soft">Done</button>
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                <button type="button" onClick={() => onUseConsumable('med')} disabled={stats.medPacks <= 0 || (stats.hp >= stats.maxHp && stats.contamination <= 0)} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2 text-xs font-semibold text-emerald-300 disabled:opacity-40"><Heart className="h-3 w-3" /> Med {stats.medPacks}</button>
                <button type="button" onClick={() => onUseConsumable('cell')} disabled={stats.energyCells <= 0 || stats.energy >= stats.maxEnergy} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-950/40 px-2 text-xs font-semibold text-sky-300 disabled:opacity-40"><BatteryCharging className="h-3 w-3" /> Cap {stats.energyCells}</button>
                <button type="button" onClick={() => onUseConsumable('antidote')} disabled={stats.antidotes <= 0 || (stats.disease === 'none' && stats.contamination <= 0 && stats.immunityTimer > 30)} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-teal-500/40 bg-teal-950/40 px-2 text-xs font-semibold text-teal-300 disabled:opacity-40"><Activity className="h-3 w-3" /> Cure {stats.antidotes}</button>
                <button type="button" onClick={() => onUseConsumable('trauma')} disabled={stats.traumaKits <= 0 || (stats.hp >= stats.maxHp && stats.disease === 'none' && stats.stamina >= stats.maxStamina)} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-950/50 px-2 text-xs font-semibold text-emerald-200 disabled:opacity-40"><PlusSquare className="h-3 w-3" /> Kit {stats.traumaKits}</button>
                <button type="button" onClick={() => onUseConsumable('stamina')} disabled={stats.staminaBoosts <= 0} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/40 px-2 text-xs font-semibold text-amber-300 disabled:opacity-40"><Zap className="h-3 w-3" /> Surge {stats.staminaBoosts}</button>
                <button type="button" onClick={() => onUseConsumable('battery')} disabled={stats.batteryCharge < 15 || stats.energy >= stats.maxEnergy} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-950/40 px-2 text-xs font-semibold text-cyan-300 disabled:opacity-40">Bat {Math.round(stats.batteryCharge)}%</button>
                <button type="button" onClick={() => onUseConsumable('food')} disabled={!Object.entries(stats.survivalItems).some(([id, count]) => count > 0 && ['forage-berries', 'trail-rations', 'hearty-stew'].includes(id))} className="min-h-11 rounded-lg border border-orange-500/40 bg-orange-950/40 px-2 text-xs font-semibold text-orange-300 disabled:opacity-40">Eat {(['forage-berries', 'trail-rations', 'hearty-stew'].reduce((s, id) => s + (stats.survivalItems[id] || 0), 0))}</button>
                <button type="button" onClick={() => onUseConsumable('drink')} disabled={!Object.entries(stats.survivalItems).some(([id, count]) => count > 0 && ['water-flask', 'spring-water'].includes(id))} className="min-h-11 rounded-lg border border-sky-500/40 bg-sky-950/40 px-2 text-xs font-semibold text-sky-300 disabled:opacity-40">Drink {(['water-flask', 'spring-water'].reduce((s, id) => s + (stats.survivalItems[id] || 0), 0))}</button>
                <button type="button" onClick={() => onUseConsumable('mask')} disabled={!(stats.survivalItems['herb-scent-mask'] > 0)} className="min-h-11 rounded-lg border border-teal-500/40 bg-teal-950/40 px-2 text-xs font-semibold text-teal-300 disabled:opacity-40">Mask {stats.survivalItems['herb-scent-mask'] || 0}</button>
              </div>
            </div>
          )}

          {edgeWheel === 'tools' && (
            <div className="sleeves-gta-glass pointer-events-auto w-full max-w-lg rounded-2xl p-2.5 shadow-2xl">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <span>Shortcuts &amp; Menus{prestigeTier > 0 ? ` · NG+${prestigeTier}` : ''}</span>
                <button type="button" onClick={() => setEdgeWheel(null)} className="min-h-11 px-2 text-xs sleeves-hud-soft">Done</button>
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                <button type="button" onClick={() => { setEdgeWheel(null); onToggleShop(); }} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/40 px-2 text-xs font-semibold text-amber-200"><ShoppingBag className="h-3.5 w-3.5" /> {t('hud.shop')}</button>
                <button type="button" onClick={() => { setEdgeWheel(null); onToggleMap(); }} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2 text-xs font-semibold text-emerald-200"><Compass className="h-3.5 w-3.5" /> {t('hud.map')}</button>
                <button type="button" onClick={() => { setEdgeWheel(null); onToggleSkills(); }} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-purple-500/40 bg-purple-950/40 px-2 text-xs font-semibold text-purple-200"><Sparkles className="h-3.5 w-3.5" /> {t('hud.skills')}</button>
                {onOpenSleeve && <button type="button" onClick={() => { setEdgeWheel(null); onOpenSleeve(); }} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs font-semibold text-cyan-200">Sleeve</button>}
                <button type="button" onClick={() => { setEdgeWheel(null); onOpenMounts(); }} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs sleeves-hud-text">Mounts</button>
                <button type="button" onClick={onToggleCamera} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs sleeves-hud-text"><Eye className="h-3 w-3 text-sky-400" /> {cameraLabel}</button>
                <button type="button" onClick={() => { setEdgeWheel(null); onToggleCipher(); }} disabled={!stats.towerStabilized} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-purple-500/40 bg-purple-950/40 px-2 text-xs text-purple-200 disabled:opacity-45"><Terminal className="h-3 w-3" /> Cipher</button>
                {party && party.members.length > 0 && <button type="button" onClick={() => { setEdgeWheel(null); setHudDrawer((v) => (v === 'party' ? null : 'party')); }} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs text-cyan-200">Party ({party.members.length})</button>}
                <button type="button" onClick={() => { setEdgeWheel(null); setHudDrawer((v) => (v === 'events' ? null : 'events')); }} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs text-amber-200">Events</button>
                {onToggleEmote && <button type="button" onClick={() => { setEdgeWheel(null); onToggleEmote(); }} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs text-purple-200">Emotes</button>}
                {onOpenStoryScene && <button type="button" onClick={() => { setEdgeWheel(null); onOpenStoryScene(); }} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs text-amber-200">▶ Scene</button>}
                {onOpenPhoto && <button type="button" onClick={() => { setEdgeWheel(null); onOpenPhoto(); }} className="min-h-11 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs sleeves-hud-text">{t('app.photo')}</button>}
                <button type="button" onClick={() => { setEdgeWheel(null); setSettingsOpen(true); }} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs sleeves-hud-soft"><Settings className="h-3 w-3" /> World</button>
                <button type="button" onClick={onToggleMute} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs sleeves-hud-soft">{muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-400" />} {muted ? 'Muted' : 'Sound'}</button>
                <button type="button" onClick={onBackToMenu} className="flex min-h-11 items-center justify-center gap-1 rounded-lg border sleeves-hud-border sleeves-hud-inset px-2 text-xs sleeves-hud-soft"><Home className="h-3 w-3" /> {t('common.menu')}</button>
              </div>
            </div>
          )}

          {/* GTA weapon/ability/money cluster: expanded bottom-right
              when keyboard/controller frees the corner; on touch it
              compacts into the vitals card (weapon + shards there). */}
          <div className="sleeves-hud-weapon-cluster sleeves-gta-glass" aria-label="Weapon, Sleeve ability and Shards">
            <button
              type="button"
              onClick={() => onSelectWeapon()}
              className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-2 text-left"
              title="Cycle Weapon [Tab]"
            >
              <Crosshair className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate text-xs font-extrabold sleeves-hud-text">{activeWeapon.name}</span>
                <span className="block truncate text-[10px] sleeves-hud-muted">
                  {activeDomain.name} · {activeDomain.abilityName}
                  {stats.signatureCooldown > 0 ? ` · ${stats.signatureCooldown.toFixed(1)}s` : ' · Ready'}
                </span>
              </span>
            </button>
            <span className="shrink-0 px-2 text-sm font-black tabular-nums text-emerald-300" aria-label={t('hud.shards', { count: stats.coins })}>
              {formatNumber(stats.coins)}◈
            </span>
          </div>

          {/* Bottom-Edge Slim GTA Shortcut Strip (only when touch pads aren't occupying bottom edge) */}
          {!touchUi && (
            <div className="sleeves-gta-glass pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-2xl px-2 py-1 shadow-xl">
              <span className="hidden items-center gap-1 px-1.5 text-[10px] font-bold uppercase text-cyan-200 sm:inline-flex" title={prestigeLabel}>
                {activeInput === 'gamepad' ? <Gamepad2 className="h-3 w-3 text-emerald-300" /> : activeInput === 'touch' ? <Smartphone className="h-3 w-3 text-cyan-300" /> : activeInput === 'mouse' ? <Mouse className="h-3 w-3 text-cyan-300" /> : <Keyboard className="h-3 w-3 text-amber-300" />}
                {activeDomain.name}
              </span>
              <button
                type="button"
                aria-expanded={edgeWheel === 'arms'}
                onClick={() => toggleWheel('arms')}
                className={`flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-xs font-bold ${
                  edgeWheel === 'arms' ? 'bg-cyan-950/80 text-cyan-200' : 'sleeves-hud-text sleeves-hud-hover-track'
                }`}
              >
                <Zap className="h-3.5 w-3.5 text-cyan-300" />
                <span>Sleeve &amp; Arms</span>
              </button>
              <button
                type="button"
                aria-expanded={edgeWheel === 'belt'}
                onClick={() => toggleWheel('belt')}
                className={`flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-xs font-bold ${
                  edgeWheel === 'belt' ? 'bg-emerald-950/80 text-emerald-200' : 'sleeves-hud-text sleeves-hud-hover-track'
                }`}
              >
                <Backpack className="h-3.5 w-3.5 text-emerald-300" />
                <span>Belt</span>
              </button>
              <button
                type="button"
                onClick={onToggleShop}
                className="flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-amber-300 sleeves-hud-hover-track"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>{t('hud.shop')}</span>
              </button>
              <button
                type="button"
                aria-expanded={edgeWheel === 'tools'}
                onClick={() => toggleWheel('tools')}
                className={`flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-xs font-bold ${
                  edgeWheel === 'tools' ? 'bg-amber-950/80 text-amber-200' : 'sleeves-hud-soft sleeves-hud-hover-track'
                }`}
              >
                <Menu className="h-3.5 w-3.5" />
                <span>Tools</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

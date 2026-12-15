import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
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
  Heart,
  Home,
  MapPin,
  Music,
  PlusSquare,
  RotateCcw,
  Save,
  Settings,
  Shield,
  ShoppingBag,
  Skull,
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
  onToggleSkills: () => void;
  onBuyItem: (itemId: string) => void;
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
  /** Selected mount name, or null when none is unlocked yet. */
  mountLabel: string | null;
  onToggleMount: () => void;
  onOpenMounts: () => void;
  /** Branching NPC dialogue, region chapters and schedules panel. */
  onOpenNpcStory: () => void;
}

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
  onToggleSkills,
  onBuyItem,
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
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { t, formatNumber, formatPercent } = useI18n();
  const announce = useAnnounce();
  const settingsRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(settingsRef, { active: settingsOpen, onEscape: () => setSettingsOpen(false) });
  // Non-colour-only low-health feedback: text badge below + one assertive
  // announcement when crossing into low health (not repeated while low).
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
    ? 'Ledge Hang — Space Mantle · Ctrl Drop'
    : stats.isClimbing
      ? 'Climbing Wall — W/S Move · Ctrl Drop'
      : stats.isGliding
        ? 'Rebind Glider — Space/Ctrl Drop'
        : stats.isSliding
          ? 'Power Slide'
          : stats.isWallRunning
            ? 'Sideways Wall-Run'
            : null;

  const hasDash = stats.unlockedSkills.includes('phantom-dash');
  const hasKick = stats.unlockedSkills.includes('hurricane-kick');
  const hasSlam = stats.unlockedSkills.includes('seismic-slam');
  const hasOverdrive = stats.unlockedSkills.includes('five-sleeves-overdrive');
  const hasCover = stats.unlockedSkills.includes('hardlight-cover');

  return (
    <>
      {/* Floating Damage Numbers */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {damageNumbers.map((d) => (
          <div
            key={d.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 text-sm font-black drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
            style={{ left: d.x, top: d.y, color: d.color }}
          >
            {d.text}
          </div>
        ))}
      </div>

      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
        {/* Top Row: Hero Status + Boss Bar + Missions & Minimap */}
        <div className="flex items-start justify-between gap-4">
          {/* Top-Left Hero Status */}
          <div className="pointer-events-auto w-72 rounded-xl border border-zinc-800 bg-zinc-950/92 p-3 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: activeDomain.color }}
                />
                <span className="text-sm font-bold text-white">{heroName}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {stats.wantedLevel > 0 && (
                  <div
                    className="flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-950/50 px-1.5 py-0.5"
                    title="Sector Threat Heat (Cool down inside Sanctuary)"
                    role="img"
                    aria-label={`Threat level ${stats.wantedLevel} of 5`}
                  >
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-2.5 w-2.5 ${
                          star <= stats.wantedLevel
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-zinc-600'
                        }`}
                      />
                    ))}
                  </div>
                )}
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                  {t('hud.level', { level: stats.level })}
                </span>
              </div>
            </div>

            {/* Active Biome & Weather Strip */}
            <div className="mt-1.5 flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-900/70 px-2 py-1 text-[10px]">
              <span className="flex items-center gap-1 font-semibold text-zinc-200">
                <MapPin className="h-3 w-3 shrink-0" style={{ color: activeZone.badgeColor }} />
                {activeZone.name}
              </span>
              <span className="text-sky-300">{weatherMeta.label}</span>
              {stats.disasterPhase && stats.disasterPhase !== 'none' && (
                <span
                  role="alert"
                  className={`ml-2 rounded border px-1.5 py-0.5 font-bold ${
                    stats.disasterPhase === 'watch'
                      ? 'border-amber-400/60 bg-amber-950/70 text-amber-200'
                      : 'border-red-400/70 bg-red-950/80 text-red-200 animate-pulse'
                  }`}
                >
                  ⚠ {String(stats.disasterKind || 'disaster').replace(/-/g, ' ').toUpperCase()}{' '}
                  {stats.disasterPhase.toUpperCase()} · {stats.disasterSecondsLeft ?? 0}s
                  {stats.disasterSheltered ? ' · SHELTERED' : ' · SEEK SHELTER'}
                </span>
              )}
            </div>

            {/* HP */}
            <div className="mt-2">
              <div className="flex justify-between text-[10px] tabular-nums text-zinc-400">
                <span>{t('hud.health')}{lowHealth ? <> <span aria-hidden="true">⚠</span> {t('hud.lowHealth')}</> : null}</span>
                <span>
                  {Math.round(stats.hp)} / {stats.maxHp}
                </span>
              </div>
              <div className="mt-0.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={t('hud.healthOf', { name: heroName })} aria-valuemin={0} aria-valuemax={stats.maxHp} aria-valuenow={Math.round(stats.hp)} aria-valuetext={`${Math.round(stats.hp)} / ${formatNumber(stats.maxHp)}${lowHealth ? ` — ${t('hud.lowHealth')}` : ''}`}>
                <div
                  className={`h-full transition-all duration-150 ${lowHealth ? 'bg-rose-500 sleeves-bar-striped' : 'bg-emerald-500'}`}
                  style={{ width: `${Math.max(0, (stats.hp / stats.maxHp) * 100)}%` }}
                />
              </div>
            </div>

            {/* Sleeve Energy */}
            <div className="mt-1.5">
              <div className="flex justify-between text-[10px] tabular-nums text-zinc-400">
                <span>{t('hud.sleeve', { domain: activeDomain.name.toUpperCase() })}</span>
                <span>
                  {Math.round(stats.energy)} / {stats.maxEnergy}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={t('hud.energyOf', { name: heroName })} aria-valuemin={0} aria-valuemax={stats.maxEnergy} aria-valuenow={Math.round(stats.energy)}>
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.max(0, (stats.energy / stats.maxEnergy) * 100)}%`,
                    backgroundColor: activeDomain.color,
                  }}
                />
              </div>
            </div>

            {/* Stamina & Surge */}
            <div className="mt-1.5">
              <div className="flex justify-between text-[10px] tabular-nums text-zinc-400">
                <span className="flex items-center gap-1">
                  <span>{t('hud.stamina')}</span>
                  {stats.staminaBoostTimer > 0 && (
                    <span className="rounded bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300">
                      SURGE {Math.ceil(stats.staminaBoostTimer)}s
                    </span>
                  )}
                </span>
                <span>
                  {Math.round(stats.stamina)} / {stats.maxStamina}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={t('hud.stamina')} aria-valuemin={0} aria-valuemax={stats.maxStamina} aria-valuenow={Math.round(stats.stamina)}>
                <div
                  className="h-full bg-amber-400 transition-all duration-150"
                  style={{ width: `${Math.max(0, (stats.stamina / stats.maxStamina) * 100)}%` }}
                />
              </div>
            </div>

            {/* Hunger, thirst and scent (game/survival.ts) */}
            <div className="mt-1.5">
              <div className="flex justify-between text-[10px] tabular-nums text-zinc-400">
                <span>Hunger{stats.survivalDebuff ? ` · ${stats.survivalDebuff}` : ''}</span>
                <span>{Math.round(stats.hunger)} / 100</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label="Hunger" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(stats.hunger)}>
                <div className={`h-full transition-all duration-150 ${stats.hunger <= 15 ? 'bg-rose-500' : 'bg-orange-400'}`} style={{ width: `${Math.max(0, Math.min(100, stats.hunger))}%` }} />
              </div>
              <div className="mt-1 flex justify-between text-[10px] tabular-nums text-zinc-400">
                <span>Thirst</span>
                <span>{Math.round(stats.thirst)} / 100</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label="Thirst" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(stats.thirst)}>
                <div className={`h-full transition-all duration-150 ${stats.thirst <= 15 ? 'bg-rose-500' : 'bg-sky-400'}`} style={{ width: `${Math.max(0, Math.min(100, stats.thirst))}%` }} />
              </div>
              <div
                className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-300"
                role="status"
                aria-label={`${stats.scentLabel}. Hunger ${Math.round(stats.hunger)} percent, thirst ${Math.round(stats.thirst)} percent${stats.survivalDebuff ? `. ${stats.survivalDebuff}` : ''}`}
              >
                {stats.scentLabel}
              </div>
            </div>

            {/* Bio-Status & Contamination */}
            <div className="mt-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="flex items-center gap-1 text-zinc-400">
                  <Activity className="h-3 w-3" style={{ color: diseaseMeta.color }} />
                  {stats.immunityTimer > 0
                    ? `Bio-Immune (${Math.ceil(stats.immunityTimer)}s)`
                    : diseaseMeta.name}
                </span>
                <span className="tabular-nums text-zinc-400">{formatPercent(stats.contamination / 100)}</span>
              </div>
              {(stats.contamination > 0 || stats.disease !== 'none') && (
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${Math.min(100, stats.contamination)}%`,
                      backgroundColor: diseaseMeta.color,
                    }}
                  />
                </div>
              )}
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-300">
              <span>
                ATK {stats.attack} • DEF {stats.defense}
              </span>
              <span className="font-semibold text-emerald-400">{t('hud.shards', { count: stats.coins })}</span>
            </div>

            <div className="mt-1 flex items-center justify-between text-[10px] tabular-nums text-zinc-400">
              <span>
                XP {stats.xp}/{stats.nextLevelXp}
              </span>
              <button
                type="button"
                onClick={() => onSelectWeapon()}
                className="flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 hover:border-sky-500/50"
                title="Cycle Weapon [Tab]"
              >
                <Crosshair className="h-2.5 w-2.5" />
                {activeWeapon.name} <RarityTag rarity={activeWeapon.rarity} /> [Tab]
              </button>
            </div>

            {stats.inVehicle && stats.vehicleName && (
              <div className="mt-1.5 flex items-center justify-center gap-1.5 rounded border border-cyan-500/50 bg-cyan-950/55 px-2 py-1 text-[10px] font-bold tracking-wide text-cyan-200">
                <Car className="h-3 w-3" />
                <span>
                  Driving: {stats.vehicleName} · [E] Exit · Space Boost
                </span>
              </div>
            )}

            {stats.mountedId && stats.mountName && (
              <div className="mt-1.5 rounded border border-emerald-500/50 bg-emerald-950/55 px-2 py-1 text-[10px] font-bold tracking-wide text-emerald-200">
                <div className="flex items-center justify-center gap-1.5">
                  <Car className="h-3 w-3" />
                  <span>Riding: {stats.mountName} · [,] Dismount · Shift Boost</span>
                </div>
                <div
                  className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800"
                  role="progressbar"
                  aria-label={`${stats.mountName} stamina`}
                  aria-valuemin={0}
                  aria-valuemax={stats.mountStaminaMax}
                  aria-valuenow={Math.round(stats.mountStamina)}
                >
                  <div
                    className="h-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-150"
                    style={{ width: `${stats.mountStaminaMax > 0 ? Math.min(100, (stats.mountStamina / stats.mountStaminaMax) * 100) : 0}%` }}
                  />
                </div>
                <div className="mt-0.5 text-center tabular-nums">
                  Mount stamina {Math.round(stats.mountStamina)}/{stats.mountStaminaMax}
                </div>
              </div>
            )}

            {parkourStateLabel && (
              <div className="mt-1.5 rounded border border-emerald-500/40 bg-emerald-950/50 px-2 py-1 text-center text-[10px] font-bold tracking-wide text-emerald-300">
                {parkourStateLabel}
              </div>
            )}
          </div>

          {/* Top-Center Boss Health Bar */}
          {bossStatus.active && bossStatus.hp > 0 && (
            <div className="pointer-events-none hidden w-full max-w-md flex-col items-center md:flex">
              <div className="w-full rounded-xl border border-rose-500/50 bg-zinc-950/92 px-4 py-2.5 shadow-xl">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-rose-400">
                    <Skull className="h-3.5 w-3.5" />
                    {bossStatus.name}
                  </span>
                  <span className="tabular-nums text-zinc-300">
                    {Math.round(bossStatus.hp)} / {bossStatus.maxHp}
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={t('hud.bossHealth', { name: bossStatus.name, hp: Math.round(bossStatus.hp), maxHp: bossStatus.maxHp })} aria-valuemin={0} aria-valuemax={bossStatus.maxHp} aria-valuenow={Math.round(bossStatus.hp)}>
                  <div
                    className="h-full bg-gradient-to-r from-rose-600 to-purple-500 transition-all duration-150"
                    style={{ width: `${Math.max(0, (bossStatus.hp / bossStatus.maxHp) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Top-Right Missions + Compact Radar */}
          <div className="flex flex-col items-end gap-2">
            <div
              className="pointer-events-auto w-72 rounded-xl border border-purple-500/30 bg-zinc-950/90 p-3 shadow-lg"
              aria-label={t('hud.questChain', { completed: questSummary.completed, total: questSummary.total })}
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-400">
                  Book One • Tower 01
                </span>
                <span className="text-[10px] text-zinc-400">
                  {questSummary.completed}/{questSummary.total} · {formatPercent(questSummary.percent / 100)}
                </span>
              </div>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800"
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
              <div className="mt-2 space-y-1.5">
                {missions.map((m) => {
                  const isActive = m.status === 'active' || (!m.status && questSummary.active?.id === m.id);
                  return (
                    <div
                      key={m.id}
                      className={`flex items-start gap-2 rounded-lg px-1.5 py-1 text-xs ${
                        isActive ? 'border border-cyan-400/30 bg-cyan-400/10' : 'border border-transparent'
                      } ${m.status === 'upcoming' ? 'opacity-55' : ''}`}
                      aria-current={isActive ? 'step' : undefined}
                    >
                      {m.completed ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Circle className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${isActive ? 'text-cyan-300' : 'text-zinc-500'}`} />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className={m.completed ? 'text-zinc-400 line-through' : 'font-medium text-zinc-100'}>
                            {m.title}
                          </span>
                          <span className="shrink-0 text-[10px] tabular-nums text-zinc-400">
                            {m.current}/{m.target}
                          </span>
                        </div>
                        {isActive && (
                          <>
                            {m.chapter && (
                              <div className="text-[9px] font-bold uppercase tracking-wider text-cyan-300">{m.chapter}</div>
                            )}
                            <div className="text-[10px] leading-snug text-zinc-300">{m.hint ?? m.description}</div>
                            {m.rewardLabel && (
                              <div className="text-[9px] font-semibold uppercase tracking-wider text-amber-300">{m.rewardLabel}</div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={onOpenNpcStory}
                className="sleeves-chip mt-2 min-h-11 w-full text-left text-xs"
                aria-label="Open NPC dialogue, region chapters and daily schedules"
                title="Branching NPC dialogue, one story chapter per Blueprint A region, and deterministic NPC schedules"
              >
                People of the Disc — dialogue · chapters · schedules
              </button>
              {!questSummary.active && missions.length > 0 && (
                <div className="mt-2 text-[10px] leading-snug text-emerald-300">
                  Chain complete — Tower 01 is holding. Commendation earned: Holding the Line (display only). Stabilised, not fixed.
                </div>
              )}
            </div>

            <Minimap snapshot={minimap} homeMarker={homeMarker} />
          </div>
        </div>

        {/* First-Person Subtle Reticle */}
        {stats.cameraMode === 'first-person' && (
          <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="h-3 w-3 rounded-full border border-emerald-400/80" />
          </div>
        )}

        {/* World Map Modal */}
        {mapOpen && <WorldMapModal stats={stats} minimap={minimap} onClose={onToggleMap} />}

        {/* Skill Tree & Training Modal */}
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

        {/* Shop & Inventory Modal */}
        {shopOpen && (
          <ShopInventoryModal
            stats={stats}
            onBuyItem={onBuyItem}
            onCraftItem={onCraftItem}
            onFieldToolAction={onFieldToolAction}
            onGatheringAction={onGatheringAction}
            onUseConsumable={onUseConsumable}
            onOpenMarketplace={onOpenMarketplace}
            onClose={onToggleShop}
          />
        )}

        {/* Settings, Weather, Music, Atmosphere & Save Modal */}
        {settingsOpen && (
          <div className="sleeves-shell pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-4">
            <UnityBackground context="pause" />
            <div ref={settingsRef} role="dialog" aria-modal="true" aria-labelledby="story-settings-title" tabIndex={-1} className="sleeves-glass sleeves-circuit relative z-10 max-h-[88dvh] w-full max-w-md overflow-auto rounded-2xl p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <Settings className="h-4 w-4 text-emerald-400" />
                  <h3 id="story-settings-title" className="sleeves-heading">
                    World, Weather, Music &amp; Save
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-lg px-2.5 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  {t('common.close')}
                </button>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <div className="flex justify-between text-xs text-zinc-300">
                    <label htmlFor="story-camera-sensitivity">Camera Look Sensitivity</label>
                    <span>{cameraSensitivity.toFixed(1)}x</span>
                  </div>
                  <input
                    id="story-camera-sensitivity"
                    aria-label="Camera look sensitivity"
                    type="range"
                    min={0.4}
                    max={2.2}
                    step={0.1}
                    value={cameraSensitivity}
                    onChange={(e) => onCameraSensitivityChange(parseFloat(e.target.value))}
                    className="mt-1.5 w-full accent-emerald-500"
                  />
                </div>

                {/* Atmosphere Preset */}
                <div>
                  <div className="mb-1.5 text-xs font-medium text-zinc-300">World Atmosphere</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ATMOSPHERE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={atmosphere === preset.id}
                        onClick={() => onAtmosphereChange(preset.id)}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                          atmosphere === preset.id
                            ? 'border-emerald-400 bg-emerald-950/50 text-emerald-300'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4-Weather Selector */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-300">
                    <span className="flex items-center gap-1.5">
                      <CloudRain className="h-3.5 w-3.5 text-sky-400" />
                      Weather Front
                    </span>
                    <button
                      type="button"
                      aria-pressed={autoWeather}
                      onClick={onToggleAutoWeather}
                      className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                        autoWeather
                          ? 'border-emerald-400/60 bg-emerald-950/40 text-emerald-300'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      Auto-Cycle: {autoWeather ? 'On' : 'Off'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {WEATHER_OPTIONS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        aria-pressed={weather === w.id}
                          onClick={() => onWeatherChange(w.id)}
                        className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                          weather === w.id
                            ? 'border-sky-400 bg-sky-950/50 text-sky-200'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <div className="font-semibold">{w.label}</div>
                        <div className="text-[10px] opacity-75">{w.effect}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Guild Music Player */}
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <Music className="h-3.5 w-3.5 text-purple-400" />
                    Guild Music Player
                  </div>
                  <select
                    aria-label="Guild music track"
                    value={musicTrack}
                    onChange={(e) => onMusicTrackChange(e.target.value as MusicTrackId)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-emerald-500"
                  >
                    {MUSIC_TRACKS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    aria-pressed={muted}
                    onClick={onToggleMute}
                    className="flex min-h-11 items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs font-medium text-zinc-200"
                  >
                    <span>Master Audio</span>
                    <span>{muted ? 'Muted' : 'On'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onSaveProgress}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 py-2 text-xs font-semibold text-emerald-300 hover:border-emerald-400"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={onLoadProgress}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-950/40 py-2 text-xs font-semibold text-sky-300 hover:border-sky-400"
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
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/40 py-2 text-xs font-semibold text-rose-300 hover:border-rose-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Center-Bottom Floating Interaction Prompt & Cipher Terminal Drawer */}
        <div className="flex flex-col items-center gap-2">
          {nearbyPrompt.type && (
            <button
              type="button"
              aria-live="polite"
              onClick={() => onTriggerAction('interact')}
              className="pointer-events-auto rounded-lg border border-purple-400/70 bg-zinc-950/95 px-4 py-1.5 text-xs font-bold tracking-wide text-purple-200 shadow-lg transition hover:bg-purple-950"
            >
              {nearbyPrompt.label}
            </button>
          )}

          {/* Cipher Matrix-Green Terminal */}
          {cipherOpen && (
            <div role="region" aria-label="Cipher Rebind channel" className="pointer-events-auto w-full max-w-xl rounded-xl border border-purple-500/60 bg-zinc-950/95 p-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-purple-500/30 pb-2">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-purple-400" />
                  <span className="matrix-text text-xs font-bold text-emerald-400">
                    CIPHER://REBIND_CHANNEL — &quot;Not Valerie. Not a copy. Cipher.&quot;
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onToggleCipher}
                  className="rounded px-2 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  {t('common.close')}
                </button>
              </div>
              <div className="mt-2.5 max-h-32 space-y-1.5 overflow-y-auto pr-1" role="log" aria-live="polite" aria-label="Cipher messages">
                {cipherLogs.map((log) => (
                  <div key={log.id} className="matrix-text text-xs leading-relaxed">
                    <span
                      className={
                        log.speaker === 'CIPHER'
                          ? 'font-bold text-sky-400'
                          : log.speaker === 'REBIND'
                            ? 'font-bold text-purple-400'
                            : log.speaker === 'SCOUT'
                              ? 'font-bold text-amber-400'
                              : 'font-bold text-emerald-400'
                      }
                    >
                      [{log.speaker}]
                    </span>{' '}
                    <span className="text-emerald-400">{log.text}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-purple-500/20 pt-2">
                <button
                  type="button"
                  onClick={() => onCipherCommand('scan')}
                  className="matrix-text rounded border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-[11px] text-emerald-300 hover:border-emerald-400"
                >
                  &gt; Scan Tower 01
                </button>
                <button
                  type="button"
                  onClick={() => onCipherCommand('identity')}
                  className="matrix-text rounded border border-purple-500/40 bg-purple-950/40 px-2.5 py-1 text-[11px] text-purple-300 hover:border-purple-400"
                >
                  &gt; Who is Cipher?
                </button>
                <button
                  type="button"
                  onClick={() => onCipherCommand('collapse')}
                  className="matrix-text rounded border border-sky-500/40 bg-sky-950/40 px-2.5 py-1 text-[11px] text-sky-300 hover:border-sky-400"
                >
                  &gt; 2036 Collapse Log
                </button>
              </div>
            </div>
          )}

          {/* Collapsible Unified Bottom Control Dock */}
          <div className="pointer-events-auto flex flex-col items-center">
            <button
              type="button"
              aria-expanded={!dockCollapsed}
              onClick={() => setDockCollapsed((v) => !v)}
              className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-zinc-800 bg-zinc-950/90 px-3 py-1 text-[11px] font-medium text-zinc-300 hover:text-white"
            >
              {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
            </button>

            {!dockCollapsed && (
              <div className="flex max-w-6xl flex-wrap items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/92 px-3 py-2 shadow-2xl">
                {/* Domains */}
                <div className="flex items-center gap-1 border-r border-zinc-800 pr-2" role="group" aria-label="Sleeve domain (Wind, Water, Earth or Fire)">
                  {DOMAIN_LIST.map((d) => {
                    const active = stats.activeDomain === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        aria-pressed={active}
                        aria-label={`${d.name} domain (${d.keyHint}) — ${d.abilityName}${active ? ' (active)' : ''}`}
                        onClick={() => onSelectDomain(d.id)}
                        title={`${d.name} (${d.keyHint}) — ${d.abilityName}`}
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold transition ${
                          active
                            ? 'border-white/70 bg-zinc-800 text-white'
                            : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: d.color }}
                          aria-hidden="true"
                        />
                        <span className="hidden md:inline">{active ? '✓ ' : ''}{d.name}</span>
                        <span className="text-[10px] opacity-60">{d.keyHint}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Core Combat + Unlocked Skills */}
                <div className="flex flex-wrap items-center gap-1 border-r border-zinc-800 pr-2">
                  <button
                    type="button"
                    onClick={() => onTriggerAction('melee')}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs font-semibold text-zinc-200 hover:border-emerald-400"
                  >
                    Strike [J]
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerAction('cast')}
                    className="flex items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-950/50 px-2 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-400"
                  >
                    <Zap className="h-3 w-3" />
                    Sleeve [K]
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerAction('blaster')}
                    className="rounded-lg border border-sky-500/40 bg-sky-950/40 px-2 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400"
                  >
                    Fire [L]
                  </button>
                  {hasDash && (
                    <button
                      type="button"
                      disabled={stats.dashCooldown > 0}
                      onClick={() => onTriggerAction('dash')}
                      className="rounded-lg border border-sky-500/40 bg-zinc-900 px-2 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400 disabled:opacity-45"
                    >
                      {stats.dashCooldown > 0 ? `Dash ${stats.dashCooldown.toFixed(1)}s` : 'Dash [R]'}
                    </button>
                  )}
                  {hasKick && (
                    <button
                      type="button"
                      disabled={stats.kickCooldown > 0}
                      onClick={() => onTriggerAction('kick')}
                      className="rounded-lg border border-emerald-500/40 bg-zinc-900 px-2 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-400 disabled:opacity-45"
                    >
                      {stats.kickCooldown > 0 ? `Sweep ${stats.kickCooldown.toFixed(1)}s` : 'Sweep [U]'}
                    </button>
                  )}
                  {hasSlam && (
                    <button
                      type="button"
                      disabled={stats.slamCooldown > 0}
                      onClick={() => onTriggerAction('slam')}
                      className="rounded-lg border border-amber-500/40 bg-zinc-900 px-2 py-1 text-xs font-semibold text-amber-300 hover:border-amber-400 disabled:opacity-45"
                    >
                      {stats.slamCooldown > 0 ? `Slam ${stats.slamCooldown.toFixed(1)}s` : 'Slam [X]'}
                    </button>
                  )}
                  {hasOverdrive && (
                    <button
                      type="button"
                      disabled={stats.overdriveCooldown > 0}
                      onClick={() => onTriggerAction('overdrive')}
                      className="flex items-center gap-1 rounded-lg border border-purple-500/50 bg-purple-950/40 px-2 py-1 text-xs font-semibold text-purple-300 hover:border-purple-400 disabled:opacity-45"
                    >
                      <Flame className="h-3 w-3" />
                      {stats.overdriveCooldown > 0
                        ? `${stats.overdriveCooldown.toFixed(0)}s`
                        : 'Overdrive [Z]'}
                    </button>
                  )}
                  {hasCover && (
                    <button
                      type="button"
                      disabled={stats.coverCooldown > 0}
                      onClick={() => onTriggerAction('cover')}
                      className="flex items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-950/40 px-2 py-1 text-xs font-semibold text-teal-300 hover:border-teal-400 disabled:opacity-45"
                    >
                      <Shield className="h-3 w-3" />
                      {stats.coverCooldown > 0 ? `${stats.coverCooldown.toFixed(0)}s` : 'Cover [Y]'}
                    </button>
                  )}
                </div>

                {/* Belt Consumables + Menus */}
                <div className="flex items-center gap-1 border-r border-zinc-800 pr-2">
                  <button
                    type="button"
                    onClick={() => onUseConsumable('med')}
                    disabled={stats.medPacks <= 0 || (stats.hp >= stats.maxHp && stats.contamination <= 0)}
                    title="Use Med-Pack (+55 HP)"
                    className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-400 disabled:opacity-40"
                  >
                    <Heart className="h-3 w-3" />
                    <span>[H] {stats.medPacks}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseConsumable('cell')}
                    disabled={stats.energyCells <= 0 || stats.energy >= stats.maxEnergy}
                    title="Use Sleeve Capacitor (+65 Energy)"
                    className="flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-950/40 px-2 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400 disabled:opacity-40"
                  >
                    <BatteryCharging className="h-3 w-3" />
                    <span>[G] {stats.energyCells}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseConsumable('antidote')}
                    disabled={
                      stats.antidotes <= 0 ||
                      (stats.disease === 'none' && stats.contamination <= 0 && stats.immunityTimer > 30)
                    }
                    title="Use Antidote Vial (Cure + 60s Bio-Immunity)"
                    className="flex items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-950/40 px-2 py-1 text-xs font-semibold text-teal-300 hover:border-teal-400 disabled:opacity-40"
                  >
                    <Activity className="h-3 w-3" />
                    <span>[N] {stats.antidotes}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseConsumable('trauma')}
                    disabled={
                      stats.traumaKits <= 0 ||
                      (stats.hp >= stats.maxHp && stats.disease === 'none' && stats.stamina >= stats.maxStamina)
                    }
                    title="Full Trauma Med-Kit [6] (100% HP + Stamina + Cure)"
                    className="flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-950/50 px-2 py-1 text-xs font-semibold text-emerald-200 hover:border-emerald-300 disabled:opacity-40"
                  >
                    <PlusSquare className="h-3 w-3" />
                    <span>[6] {stats.traumaKits}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseConsumable('stamina')}
                    disabled={stats.staminaBoosts <= 0}
                    title="Adrenaline Stamina Surge [O] (18s Unlimited Stamina)"
                    className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/40 px-2 py-1 text-xs font-semibold text-amber-300 hover:border-amber-400 disabled:opacity-40"
                  >
                    <Zap className="h-3 w-3" />
                    <span>[O] {stats.staminaBoosts}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseConsumable('battery')}
                    disabled={stats.batteryCharge < 15 || stats.energy >= stats.maxEnergy}
                    title="Drain Rechargeable Battery Pack [I] into Sleeve Energy"
                    className="flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-950/40 px-2 py-1 text-xs font-semibold text-cyan-300 hover:border-cyan-400 disabled:opacity-40"
                  >
                    <BatteryCharging className="h-3 w-3" />
                    <span>[I] {Math.round(stats.batteryCharge)}%</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseConsumable('food')}
                    disabled={!Object.entries(stats.survivalItems).some(([id, count]) => count > 0 && ['forage-berries', 'trail-rations', 'hearty-stew'].includes(id))}
                    title="Eat best carried food [7] — forage or buy more in the shop"
                    className="flex items-center gap-1 rounded-lg border border-orange-500/40 bg-orange-950/40 px-2 py-1 text-xs font-semibold text-orange-300 hover:border-orange-400 disabled:opacity-40"
                  >
                    <span>[7] Eat {(['forage-berries', 'trail-rations', 'hearty-stew'].reduce((sum, id) => sum + (stats.survivalItems[id] || 0), 0))}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseConsumable('drink')}
                    disabled={!Object.entries(stats.survivalItems).some(([id, count]) => count > 0 && ['water-flask', 'spring-water'].includes(id))}
                    title="Drink best carried water [8] — refill free at wells, ponds and springs"
                    className="flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-950/40 px-2 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400 disabled:opacity-40"
                  >
                    <span>[8] Drink {(['water-flask', 'spring-water'].reduce((sum, id) => sum + (stats.survivalItems[id] || 0), 0))}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseConsumable('mask')}
                    disabled={!(stats.survivalItems['herb-scent-mask'] > 0)}
                    title="Herb scent mask [9] — masks your scent for 3 minutes"
                    className="flex items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-950/40 px-2 py-1 text-xs font-semibold text-teal-300 hover:border-teal-400 disabled:opacity-40"
                  >
                    <span>[9] Mask {stats.survivalItems['herb-scent-mask'] || 0}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleSkills}
                    className="flex items-center gap-1 rounded-lg border border-purple-500/50 bg-purple-950/50 px-2 py-1 text-xs font-semibold text-purple-200 hover:border-purple-400"
                  >
                    <Sparkles className="h-3 w-3 text-purple-300" />
                    <span>{t('hud.skills')}</span>
                    {stats.skillPoints > 0 && (
                      <span className="rounded bg-purple-400 px-1 text-[10px] font-black text-zinc-950">
                        {stats.skillPoints}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleShop}
                    className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/40 px-2 py-1 text-xs font-semibold text-amber-300 hover:border-amber-400"
                  >
                    <ShoppingBag className="h-3 w-3" />
                    <span>{t('hud.shop')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMap}
                    className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-400"
                  >
                    <Compass className="h-3 w-3" />
                    <span>{t('hud.map')}</span>
                  </button>
                </div>

                {/* System & Movement Utilities */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onTriggerAction('glide')}
                    title="Deploy / Toggle Rebind Glider in mid-air [P] or double-Space"
                    className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 hover:border-emerald-400"
                  >
                    <Wind className="h-3 w-3 text-emerald-400" />
                    <span>Glide [P]</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMount}
                    aria-pressed={Boolean(stats.mountedId)}
                    title={stats.mountedId
                      ? `Dismount ${stats.mountName ?? 'mount'} [,]`
                      : mountLabel
                        ? `Summon ${mountLabel} [,] — Shift boosts on mount stamina; combat auto-dismounts`
                        : 'No mount unlocked yet — reach level 2 for the Sanctuary Stag (see Mounts catalogue)'}
                    className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2 py-1 text-xs text-emerald-200 hover:border-emerald-400"
                  >
                    <Car className="h-3 w-3" />
                    <span>{stats.mountedId ? 'Dismount [,]' : mountLabel ? `Mount [,]` : 'Mount (locked)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenMounts}
                    title="Mounts & Vehicles catalogue — speed, handling, stamina and unlocks"
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 hover:border-emerald-400"
                  >
                    Mounts
                  </button>
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 hover:border-zinc-600"
                  >
                    <Eye className="h-3 w-3 text-sky-400" />
                    <span>{cameraLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleCipher}
                    disabled={!stats.towerStabilized}
                    aria-label={stats.towerStabilized ? 'Open Cipher channel' : 'Cipher appears after the first tower is stabilised'}
                    className="flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-950/40 px-2 py-1 text-xs text-purple-200 hover:border-purple-400 disabled:opacity-50"
                  >
                    <Terminal className="h-3 w-3" />
                    <span>{stats.towerStabilized ? 'Cipher' : 'Cipher (after first tower)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1 text-zinc-300 hover:border-zinc-600"
                    aria-label={t('hud.settingsSave')}
                    title="World, Weather, Music & Save"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-pressed={muted}
                    onClick={onToggleMute}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 p-1 text-zinc-300 hover:border-zinc-600"
                    aria-label={muted ? t('common.unmute') : t('common.mute')}
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={onBackToMenu}
                    className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-300 hover:border-zinc-600 hover:text-white"
                  >
                    <Home className="h-3 w-3" />
                    <span>{t('common.menu')}</span>
                  </button>
                </div>

                <div className="w-full text-center text-[10px] text-zinc-400">
                  WASD Move · Shift Sprint/Boost · Space Jump/Climb/Mantle · [P] Glide · Ctrl Slide/Drop · [,] Mount/Dismount · [E] Drive/Loot/Talk · [6] Trauma · [O] Surge · [I] Battery · Tab Weapon · T Skills · M Map · B Shop
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

import React, { useState } from 'react';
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
import { ShopInventoryModal } from './ShopInventoryModal';
import { WorldMapModal } from './WorldMapModal';
import { SkillTreeModal } from './SkillTreeModal';

interface StoryHUDProps {
  stats: PlayerStats;
  missions: MissionObjective[];
  nearbyPrompt: NearbyPrompt;
  bossStatus: BossStatus;
  damageNumbers: DamageNumber[];
  minimap: MinimapSnapshot;
  cipherLogs: CipherLogEntry[];
  cipherOpen: boolean;
  shopOpen: boolean;
  mapOpen: boolean;
  skillsOpen: boolean;
  onToggleShop: () => void;
  onToggleMap: () => void;
  onToggleSkills: () => void;
  onBuyItem: (itemId: string) => void;
  onUseConsumable: (kind: 'med' | 'cell' | 'antidote' | 'trauma' | 'stamina' | 'battery') => void;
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
}

export const StoryHUD: React.FC<StoryHUDProps> = ({
  stats,
  missions,
  nearbyPrompt,
  bossStatus,
  damageNumbers,
  minimap,
  cipherLogs,
  cipherOpen,
  shopOpen,
  mapOpen,
  skillsOpen,
  onToggleShop,
  onToggleMap,
  onToggleSkills,
  onBuyItem,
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
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const activeDomain = DOMAINS[stats.activeDomain];
  const activeZone = WORLD_ZONES[stats.zoneId];
  const diseaseMeta = DISEASE_INFO[stats.disease];
  const activeWeapon = WEAPONS_CATALOG[stats.activeWeapon];
  const weatherMeta = WEATHER_OPTIONS.find((w) => w.id === stats.weather) ?? WEATHER_OPTIONS[0];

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
                  LVL {stats.level}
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
            </div>

            {/* HP */}
            <div className="mt-2">
              <div className="flex justify-between text-[10px] tabular-nums text-zinc-400">
                <span>HEALTH</span>
                <span>
                  {Math.round(stats.hp)} / {stats.maxHp}
                </span>
              </div>
              <div className="mt-0.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${Math.max(0, (stats.hp / stats.maxHp) * 100)}%` }}
                />
              </div>
            </div>

            {/* Sleeve Energy */}
            <div className="mt-1.5">
              <div className="flex justify-between text-[10px] tabular-nums text-zinc-400">
                <span>SLEEVE ({activeDomain.name.toUpperCase()})</span>
                <span>
                  {Math.round(stats.energy)} / {stats.maxEnergy}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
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
                  <span>STAMINA</span>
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
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-amber-400 transition-all duration-150"
                  style={{ width: `${Math.max(0, (stats.stamina / stats.maxStamina) * 100)}%` }}
                />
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
                <span className="tabular-nums text-zinc-400">{Math.round(stats.contamination)}%</span>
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
              <span className="font-semibold text-emerald-400">{stats.coins} Shards</span>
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
                {activeWeapon.name} [Tab]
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
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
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
            <div className="pointer-events-auto w-72 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 shadow-lg">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-400">
                  Book One • Tower 01
                </span>
                <span className="text-[10px] text-zinc-400">
                  {missions.filter((m) => m.completed).length}/{missions.length} Done
                </span>
              </div>
              <div className="mt-2 space-y-1.5">
                {missions.map((m) => (
                  <div key={m.id} className="flex items-start gap-2 text-xs">
                    {m.completed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className={m.completed ? 'text-zinc-400 line-through' : 'font-medium text-zinc-100'}>
                        {m.title}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {m.current}/{m.target}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <Minimap snapshot={minimap} />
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
            onUseConsumable={onUseConsumable}
            onClose={onToggleShop}
          />
        )}

        {/* Settings, Weather, Music, Atmosphere & Save Modal */}
        {settingsOpen && (
          <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/75 p-4">
            <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <Settings className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                    World, Weather, Music &amp; Save
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-lg px-2.5 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  Close
                </button>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <div className="flex justify-between text-xs text-zinc-300">
                    <span>Camera Look Sensitivity</span>
                    <span>{cameraSensitivity.toFixed(1)}x</span>
                  </div>
                  <input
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
                    onClick={onToggleMute}
                    className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs font-medium text-zinc-200"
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
              onClick={() => onTriggerAction('interact')}
              className="pointer-events-auto rounded-lg border border-purple-400/70 bg-zinc-950/95 px-4 py-1.5 text-xs font-bold tracking-wide text-purple-200 shadow-lg transition hover:bg-purple-950"
            >
              {nearbyPrompt.label}
            </button>
          )}

          {/* Cipher Matrix-Green Terminal */}
          {cipherOpen && (
            <div className="pointer-events-auto w-full max-w-xl rounded-xl border border-purple-500/60 bg-zinc-950/95 p-4 shadow-2xl">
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
                  Close
                </button>
              </div>
              <div className="mt-2.5 max-h-32 space-y-1.5 overflow-y-auto pr-1">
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
              onClick={() => setDockCollapsed((v) => !v)}
              className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-zinc-800 bg-zinc-950/90 px-3 py-1 text-[11px] font-medium text-zinc-300 hover:text-white"
            >
              {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
            </button>

            {!dockCollapsed && (
              <div className="flex max-w-6xl flex-wrap items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/92 px-3 py-2 shadow-2xl">
                {/* Domains */}
                <div className="flex items-center gap-1 border-r border-zinc-800 pr-2">
                  {DOMAIN_LIST.map((d) => {
                    const active = stats.activeDomain === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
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
                        />
                        <span className="hidden md:inline">{d.name}</span>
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
                    onClick={onToggleSkills}
                    className="flex items-center gap-1 rounded-lg border border-purple-500/50 bg-purple-950/50 px-2 py-1 text-xs font-semibold text-purple-200 hover:border-purple-400"
                  >
                    <Sparkles className="h-3 w-3 text-purple-300" />
                    <span>Skills [T]</span>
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
                    <span>Shop [B]</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMap}
                    className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-400"
                  >
                    <Compass className="h-3 w-3" />
                    <span>Map [M]</span>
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
                    onClick={onToggleCamera}
                    className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 hover:border-zinc-600"
                  >
                    <Eye className="h-3 w-3 text-sky-400" />
                    <span>{cameraLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleCipher}
                    className="flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-950/40 px-2 py-1 text-xs text-purple-200 hover:border-purple-400"
                  >
                    <Terminal className="h-3 w-3" />
                    <span>Cipher</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1 text-zinc-300 hover:border-zinc-600"
                    aria-label="Settings and Save"
                    title="World, Weather, Music & Save"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-1 text-zinc-300 hover:border-zinc-600"
                    aria-label="Toggle Sound"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={onBackToMenu}
                    className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-300 hover:border-zinc-600 hover:text-white"
                  >
                    <Home className="h-3 w-3" />
                    <span>Menu</span>
                  </button>
                </div>

                <div className="w-full text-center text-[10px] text-zinc-400">
                  WASD Move · Shift Sprint · Space Jump/Climb/Mantle · [P] Glide · Ctrl Slide/Drop · [E] Drive/Loot/Talk · [6] Trauma · [O] Surge · [I] Battery · Tab Weapon · T Skills · M Map · B Shop
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

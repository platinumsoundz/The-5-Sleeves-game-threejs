import React, { useRef, useState } from 'react';
import { Award, Cpu, Crosshair, Dumbbell, Flame, Shield, Sparkles, Swords, X } from 'lucide-react';
import { ModuleId, PlayerStats, SkillBranch, SkillId, TrainingDrillDef, WeaponId } from '../types/game';
import { DOMAIN_LIST, MODULE_LIST, SKILL_TREE, TRAINING_DRILLS, WEAPON_LIST } from '../game/canon';
import { RarityTag, rarityFrameStyle } from './RarityTag';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

type SkillTab = 'skills' | 'weapons' | 'modules' | 'training';

interface SkillTreeModalProps {
  stats: PlayerStats;
  onUnlockSkill: (id: SkillId) => void;
  onToggleModule: (id: ModuleId) => void;
  onSelectWeapon: (id: WeaponId) => void;
  onRunTraining: (id: TrainingDrillDef['id']) => void;
  onClose: () => void;
}

const BRANCHES: { id: SkillBranch; title: string; subtitle: string; icon: React.ReactNode }[] = [
  {
    id: 'brawler',
    title: 'Brawler & Fighting Arts',
    subtitle: 'Melee finishers, seismic strikes & 5-Sleeves Overdrive',
    icon: <Swords className="h-4 w-4 text-rose-400" />,
  },
  {
    id: 'arsenal',
    title: 'Arsenal & Weapon Tech',
    subtitle: 'Unlock Scatter Shotgun, Thermal Carbine & Cipher Railgun',
    icon: <Crosshair className="h-4 w-4 text-sky-400" />,
  },
  {
    id: 'tactician',
    title: 'Mobility & Cover Ops',
    subtitle: 'Phantom Dash, Aero Double Jump & Deployable Shield Cover',
    icon: <Shield className="h-4 w-4 text-emerald-400" />,
  },
];

export const SkillTreeModal: React.FC<SkillTreeModalProps> = ({
  stats,
  onUnlockSkill,
  onToggleModule,
  onSelectWeapon,
  onRunTraining,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<SkillTab>('skills');
  const [branchTab, setBranchTab] = useState<SkillBranch>('brawler');
  useFocusTrap(panelRef, { onEscape: onClose });

  const tabs: { id: SkillTab; label: string }[] = [
    { id: 'skills', label: 'Skill Tree' },
    { id: 'weapons', label: `Weapons (${stats.unlockedWeapons.length}/${WEAPON_LIST.length})` },
    { id: 'modules', label: `Modules (${stats.equippedModules.length}/3)` },
    { id: 'training', label: 'Training Drills' },
  ];

  return (
    <div className="sleeves-shell pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4">
      <UnityBackground context="skill-tree" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="skills-title" tabIndex={-1} className="sleeves-glass sleeves-circuit relative z-10 flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl p-3 shadow-2xl sm:p-5">
        {/* Compact Modal Header */}
        <div className="flex items-center justify-between gap-2 border-b sleeves-hud-border pb-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-lg bg-purple-500/20 p-1.5 text-purple-400">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="sleeves-kicker">Sleeve Arts · Four Domains Only</p>
              <h3 id="skills-title" className="sleeves-heading truncate text-base sm:text-xl">Skill Tree &amp; Loadout</h3>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="rounded-lg border border-purple-500/40 bg-purple-950/40 px-2.5 py-1 text-xs font-bold tabular-nums text-purple-300">
              {stats.skillPoints} SP
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 sleeves-hud-muted sleeves-hud-hover-track sleeves-hud-hover-text"
              aria-label="Close Skill Tree"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="sleeves-domain-strip !mt-2 hidden sm:grid" role="list" aria-label="The four Sleeve domains">
          {DOMAIN_LIST.map((domain) => (
            <span key={domain.id} role="listitem" data-domain={domain.id} style={{ borderTopColor: domain.color }}>
              <b>{domain.name}</b>
              <i>{domain.abilityName}</i>
            </span>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div className="mt-2 flex flex-wrap gap-1.5" role="tablist" aria-label="Skill tree sections">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              onClick={() => setTab(entry.id)}
              className={`min-h-11 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                tab === entry.id
                  ? 'border-purple-400 bg-purple-950/60 text-purple-100'
                  : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="mt-2.5 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
          <p className="sleeves-currency-note !mt-0 !py-1.5 text-[11px]">
            In-game SP only (never Shards or credits). Four elements: Wind, Water, Earth, Fire (Dark/Cipher non-domain).
          </p>

          {tab === 'skills' && (
            <>
              <div className="flex gap-1.5 lg:hidden" role="group" aria-label="Skill branch">
                {BRANCHES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={branchTab === b.id}
                    onClick={() => setBranchTab(b.id)}
                    className={`sleeves-chip flex-1 !px-2 text-[11px] font-bold ${branchTab === b.id ? 'sleeves-chip-active' : ''}`}
                  >
                    {b.id === 'brawler' ? 'Brawler' : b.id === 'arsenal' ? 'Arsenal' : 'Mobility'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                {BRANCHES.map((branch) => {
                  const nodes = SKILL_TREE.filter((s) => s.branch === branch.id);
                  return (
                    <div
                      key={branch.id}
                      className={`sleeves-glass rounded-xl border border-cyan-300/30 p-3 ${branchTab === branch.id ? 'block' : 'hidden lg:block'}`}
                    >
                      <div className="flex items-center gap-2 border-b sleeves-hud-border pb-2">
                        {branch.icon}
                        <div>
                          <div className="text-xs font-bold sleeves-hud-text">{branch.title}</div>
                          <div className="text-[10px] sleeves-hud-muted">{branch.subtitle}</div>
                        </div>
                      </div>
                      <div className="mt-2.5 space-y-2">
                        {nodes.map((node) => {
                          const unlocked = stats.unlockedSkills.includes(node.id);
                          const prereqMet = !node.requires || stats.unlockedSkills.includes(node.requires);
                          const canUnlock = !unlocked && prereqMet && stats.skillPoints >= node.cost;
                          return (
                            <div
                              key={node.id}
                              className={`rounded-xl border p-2 transition ${
                                unlocked
                                  ? 'border-emerald-500/40 bg-emerald-950/25'
                                  : 'sleeves-hud-border sleeves-hud-inset'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                                    <span>{node.name}</span>
                                    {node.keyHint && (
                                      <span className="text-[10px] font-semibold text-amber-300">
                                        [{node.keyHint}]
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11px] leading-snug sleeves-hud-muted">
                                    {node.description}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={unlocked || !canUnlock}
                                  onClick={() => onUnlockSkill(node.id)}
                                  className={`min-h-11 shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                    unlocked
                                      ? 'border border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                                      : canUnlock
                                        ? 'bg-purple-500 sleeves-hud-text hover:bg-purple-400'
                                        : 'border sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                                  }`}
                                >
                                  {unlocked ? 'Learned' : `${node.cost} SP`}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'weapons' && (
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  Active Weapon Loadout (Cycle in-world with Tab or Controller Y)
                </h4>
                <span className="text-[11px] tabular-nums sleeves-hud-muted">
                  Unlocked {stats.unlockedWeapons.length} / {WEAPON_LIST.length}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {WEAPON_LIST.map((weapon) => {
                  const unlocked = stats.unlockedWeapons.includes(weapon.id);
                  const equipped = stats.activeWeapon === weapon.id;
                  return (
                    <button
                      key={weapon.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSelectWeapon(weapon.id)}
                      className={`min-h-24 rounded-xl border p-3 text-left transition ${
                        equipped
                          ? 'border-sky-400 bg-sky-950/45'
                          : unlocked
                            ? 'sleeves-hud-border sleeves-hud-inset sleeves-hud-hover-border'
                            : 'sleeves-hud-border sleeves-hud-inset opacity-50'
                      }`}
                      style={rarityFrameStyle(weapon.rarity)}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                          {weapon.name} <RarityTag rarity={weapon.rarity} />
                        </span>
                        <span className="text-[10px] font-semibold text-sky-300">
                          {equipped ? 'Equipped' : unlocked ? 'Select' : 'Locked'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug sleeves-hud-muted">{weapon.description}</p>
                      <div className="mt-2 text-[10px] tabular-nums sleeves-hud-soft">
                        {weapon.pellets}x Shot · {weapon.energyCost} Eng · {(weapon.damageMult * 100).toFixed(0)}% Atk
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'modules' && (
            <div className="rounded-xl border sleeves-hud-border sleeves-hud-inset p-3.5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                  <Cpu className="h-4 w-4 text-cyan-400" />
                  Equipable Sleeve Modules (Hardware Augments)
                </h4>
                <span className="text-[11px] font-semibold tabular-nums text-cyan-300">
                  Slots: {stats.equippedModules.length} / 3 Active
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {MODULE_LIST.map((mod) => {
                  const unlocked = stats.unlockedModules.includes(mod.id);
                  const equipped = stats.equippedModules.includes(mod.id);
                  const slotsFull = !equipped && stats.equippedModules.length >= 3;
                  const canAction = unlocked ? !slotsFull : stats.skillPoints >= mod.cost;
                  return (
                    <div
                      key={mod.id}
                      className={`flex flex-col justify-between rounded-xl border p-2.5 transition ${
                        equipped
                          ? 'border-cyan-400 bg-cyan-950/35'
                          : unlocked
                            ? 'sleeves-hud-border sleeves-hud-inset'
                            : 'sleeves-hud-border sleeves-hud-inset'
                      }`}
                      style={rarityFrameStyle(mod.rarity)}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                          {mod.name} <RarityTag rarity={mod.rarity} />
                        </div>
                        <div className="mt-0.5 text-[10px] font-semibold text-cyan-300">{mod.statLabel}</div>
                        <p className="mt-1 text-[11px] leading-snug sleeves-hud-muted">{mod.summary}</p>
                      </div>
                      <button
                        type="button"
                        disabled={!canAction}
                        onClick={() => onToggleModule(mod.id)}
                        className={`mt-2.5 min-h-10 w-full rounded-lg py-1 text-[11px] font-bold transition ${
                          equipped
                            ? 'border border-cyan-400/60 bg-cyan-900/60 text-cyan-200 hover:bg-cyan-900'
                            : unlocked
                              ? slotsFull
                                ? 'border sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                                : 'bg-cyan-500 sleeves-hud-on-accent hover:bg-cyan-400'
                              : canAction
                                ? 'bg-purple-500 sleeves-hud-text hover:bg-purple-400'
                                : 'border sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                        }`}
                      >
                        {equipped
                          ? 'Equipped (Click Remove)'
                          : unlocked
                            ? slotsFull
                              ? 'Slots Full (3/3)'
                              : 'Equip Module'
                            : `Unlock (${mod.cost} SP)`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'training' && (
            <div className="rounded-xl border sleeves-hud-border sleeves-hud-inset p-3.5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                  <Dumbbell className="h-4 w-4 text-amber-400" />
                  Sanctuary Training Drills (Permanent Stat Conditioning)
                </h4>
                <span className="flex items-center gap-1 text-[11px] sleeves-hud-muted">
                  <Award className="h-3.5 w-3.5 text-emerald-400" />
                  Level {stats.level} ({stats.xp}/{stats.nextLevelXp} XP)
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {TRAINING_DRILLS.map((drill) => {
                  const canTrain = stats.energy >= drill.energyCost;
                  return (
                    <div
                      key={drill.id}
                      className="flex flex-col justify-between rounded-xl border sleeves-hud-border sleeves-hud-inset p-3"
                    >
                      <div>
                        <div className="text-xs font-bold sleeves-hud-text">{drill.name}</div>
                        <p className="mt-1 text-[11px] sleeves-hud-muted">{drill.subtitle}</p>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2 border-t sleeves-hud-border pt-2">
                        <span className="text-[11px] font-semibold text-emerald-400">
                          {drill.rewardLabel}
                        </span>
                        <button
                          type="button"
                          disabled={!canTrain}
                          onClick={() => onRunTraining(drill.id)}
                          className="min-h-10 rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold sleeves-hud-on-accent hover:bg-amber-400 disabled:opacity-40"
                        >
                          Train ({drill.energyCost} Eng)
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

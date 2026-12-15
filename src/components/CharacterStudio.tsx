import React, { useState } from 'react';
import { Home, Play, Save, Swords, Shuffle, RotateCcw } from 'lucide-react';
import { CharacterConfig, ElementDomain } from '../types/game';
import { AJAYE_CANON_CONFIG, DOMAIN_LIST, MODEL_CATALOG } from '../game/canon';

interface CharacterStudioProps {
  config: CharacterConfig;
  onChange: (next: CharacterConfig) => void;
  onSave: () => void;
  onDeployStory: () => void;
  onEnterArena: () => void;
  onBackToMenu: () => void;
  savedNotice: boolean;
}

type StudioTab = 'identity' | 'body' | 'loadout' | 'colours';

const OUTFIT_SWATCHES = ['#27272a', '#1e3a8a', '#14532d', '#7c2d12', '#581c87', '#334155'];

export const CharacterStudio: React.FC<CharacterStudioProps> = ({
  config,
  onChange,
  onSave,
  onDeployStory,
  onEnterArena,
  onBackToMenu,
  savedNotice,
}) => {
  const [tab, setTab] = useState<StudioTab>('identity');

  const update = (patch: Partial<CharacterConfig>) => {
    onChange({
      ...config,
      ...patch,
      isAjaye: (patch.bodyModel ?? config.bodyModel) === 'procedural-ajaye',
    });
  };

  const handleRandomize = () => {
    const body = MODEL_CATALOG.bodies[Math.floor(Math.random() * MODEL_CATALOG.bodies.length)].path;
    const hair = MODEL_CATALOG.hairs[Math.floor(Math.random() * MODEL_CATALOG.hairs.length)].path;
    const weapon = MODEL_CATALOG.weapons[Math.floor(Math.random() * MODEL_CATALOG.weapons.length)].path;
    const domain = DOMAIN_LIST[Math.floor(Math.random() * DOMAIN_LIST.length)].id;
    const swatch = OUTFIT_SWATCHES[Math.floor(Math.random() * OUTFIT_SWATCHES.length)];
    update({
      bodyModel: body,
      hairModel: hair,
      weaponModel: weapon,
      sleeveDomain: domain,
      outfitColor: swatch,
    });
  };

  return (
    <div data-menu-root="character-studio" className="sleeves-scroll-screen pointer-events-none fixed inset-0 z-20 flex flex-col justify-between gap-2 overflow-y-auto p-3 sm:p-5">
      {/* Header keeps 3D preview centered and unobstructed */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2 shadow-xl">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
            Custom Character Studio
          </div>
          <div className="text-[11px] text-zinc-400">
            Drag to rotate · Mix 3D bodies, hairstyles, weapons &amp; Sleeves
          </div>
        </div>
        <button
          type="button"
          onClick={onBackToMenu}
          className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:text-white"
        >
          <Home className="h-4 w-4" />
          Menu
        </button>
      </div>

      {/* Bottom Docked Drawer so phones can see the 3D character above */}
      <div className="mx-auto w-full max-w-4xl">
        <div className="sleeves-glass sleeves-circuit pointer-events-auto max-h-[58dvh] overflow-y-auto rounded-2xl p-3.5 shadow-2xl sm:p-5">
          {/* Mobile Tab Strip (also cleanly organizes desktop) */}
          <div role="tablist" aria-label="Customisation sections" className="mb-3 flex flex-wrap gap-1.5 border-b border-cyan-400/20 pb-2.5">
            {([
              { id: 'identity', label: 'Identity' },
              { id: 'body', label: 'Body & Hair' },
              { id: 'loadout', label: 'Weapon & Sleeve' },
              { id: 'colours', label: 'Colours' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`sleeves-chip text-xs font-bold ${tab === item.id ? 'sleeves-chip-active' : ''}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'identity' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="studio-name" className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                  Operative Name
                </label>
                <input
                  id="studio-name"
                  type="text"
                  maxLength={24}
                  value={config.name}
                  onChange={(e) => update({ name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-400"
                />
              </div>
              <div className="flex flex-col justify-end rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs text-zinc-300">
                <div className="font-bold text-white">{config.name || 'Operative'}</div>
                <div className="text-[11px] text-zinc-400">
                  {config.sleeveDomain.toUpperCase()} Sleeve · Left-forearm mount
                </div>
              </div>
            </div>
          )}

          {tab === 'body' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="studio-body" className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                  3D Body Frame
                </label>
                <select
                  id="studio-body"
                  value={config.bodyModel}
                  onChange={(e) => update({ bodyModel: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white outline-none focus:border-sky-400"
                >
                  {MODEL_CATALOG.bodies.map((b) => (
                    <option key={b.id} value={b.path}>{b.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="studio-hair" className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                  Hairstyle
                </label>
                <select
                  id="studio-hair"
                  value={config.hairModel}
                  onChange={(e) => update({ hairModel: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white outline-none focus:border-sky-400"
                >
                  {MODEL_CATALOG.hairs.map((h) => (
                    <option key={h.id} value={h.path}>{h.label}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {tab === 'loadout' && (
            <div className="space-y-3">
              <div>
                <label htmlFor="studio-weapon" className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                  Weapon Loadout
                </label>
                <select
                  id="studio-weapon"
                  value={config.weaponModel}
                  onChange={(e) => update({ weaponModel: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-white outline-none focus:border-sky-400"
                >
                  {MODEL_CATALOG.weapons.map((w) => (
                    <option key={w.id} value={w.path}>{w.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sleeve domain (Wind, Water, Earth or Fire)">
                <span className="text-[11px] font-semibold uppercase text-zinc-300 mr-1" aria-hidden="true">Sleeve:</span>
                {DOMAIN_LIST.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={config.sleeveDomain === d.id}
                    onClick={() => update({ sleeveDomain: d.id as ElementDomain })}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      config.sleeveDomain === d.id
                        ? 'border-white/70 bg-zinc-800 text-white'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} aria-hidden="true" />
                    {config.sleeveDomain === d.id ? '✓ ' : ''}{d.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'colours' && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Outfit colour">
              <span className="text-[11px] font-semibold uppercase text-zinc-300 mr-1" aria-hidden="true">Outfit Colour:</span>
              {OUTFIT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => update({ outfitColor: hex })}
                  aria-label={`Outfit colour ${hex}${config.outfitColor === hex ? ' (selected)' : ''}`}
                  aria-pressed={config.outfitColor === hex}
                  className="flex h-11 w-11 items-center justify-center rounded-full"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-black text-white ${
                      config.outfitColor === hex ? 'border-white' : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  >
                    {config.outfitColor === hex ? '✓' : ''}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRandomize}
                className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-500"
              >
                <Shuffle className="h-3.5 w-3.5 text-purple-400" />
                Randomize
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...AJAYE_CANON_CONFIG, id: 'custom-player' })}
                className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-400"
              >
                <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                Ajaye Canon
              </button>
              <button
                type="button"
                onClick={onSave}
                className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-sky-400"
              >
                <Save className="h-3.5 w-3.5 text-sky-400" />
                <span role="status">{savedNotice ? '✓ Saved!' : 'Save Build'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onDeployStory}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
              >
                <Play className="h-3.5 w-3.5" />
                Play Story
              </button>
              <button
                type="button"
                onClick={onEnterArena}
                className="flex items-center gap-1.5 rounded-xl bg-purple-500 px-4 py-2 text-xs font-bold text-white hover:bg-purple-400"
              >
                <Swords className="h-3.5 w-3.5" />
                Enter Arena
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Home, Play, Save, Swords, Shuffle, RotateCcw } from 'lucide-react';
import { CharacterConfig, ElementDomain } from '../types/game';
import { AJAYE_CANON_CONFIG, DOMAIN_LIST, MODEL_CATALOG } from '../game/canon';
import {
  MAX_OPERATIVE_PROFILES, OPERATIVE_WEAPON_CHOICES, SLEEVE_IDENTITIES,
  createOperativeProfile, deleteOperativeProfile, loadActiveOperativeProfile,
  loadOperativeProfiles, operativeNeedsElementReselect, reselectOperativeElement,
  saveOperativeProfile, selectOperativeProfile,
  type OperativeProfile, type OperativeWeaponChoice, type SleeveIdentityId,
} from '../game/operativeProfiles';
import {
  CHARACTER_CUSTOMIZATION_PALETTES, CUSTOMIZATION_PALETTE_IDS,
  CUSTOMIZATION_SLOTS, OPERATIVE_APPEARANCE_PRESET_IDS,
  OPERATIVE_APPEARANCE_PRESETS, customizationOptionsForSlot,
  sanitizeCustomizationLoadout, type CustomizationLoadout,
  type CustomizationSlot, type OperativeAppearancePresetId,
} from '../game/customizationCatalog';
import { browserStorage } from '../game/portedWiring';

interface CharacterStudioProps {
  config: CharacterConfig;
  onChange: (next: CharacterConfig) => void;
  onSave: () => void;
  onDeployStory: () => void;
  onEnterArena: () => void;
  onBackToMenu: () => void;
  savedNotice: boolean;
}

type StudioTab = 'identity' | 'profiles' | 'body' | 'loadout' | 'outfit' | 'colours';

const SLOT_LABELS: Record<CustomizationSlot, string> = {
  skinTone: 'Skin tone', eyeColour: 'Eye colour', faceShape: 'Face shape',
  hair: 'Hair', headwear: 'Headwear', upper: 'Upper', outerwear: 'Outerwear',
  lower: 'Lower', footwear: 'Footwear', gloves: 'Gloves', armour: 'Armour look',
  facialHair: 'Facial hair', faceDetails: 'Face details', accessories: 'Accessories',
};
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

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
  // Next Era operative profiles + customization catalogue (ported): up to
  // 8 local operatives, each with its own campaign envelope. Selecting a
  // profile applies its name/Sleeve/palette to the studio preview; the
  // outfit slots persist on the active profile (cosmetics only, no stats).
  const storage = browserStorage();
  const [profiles, setProfiles] = useState<OperativeProfile[]>(
    () => loadOperativeProfiles(storage));
  const [activeProfile, setActiveProfile] = useState<OperativeProfile | null>(
    () => loadActiveOperativeProfile(storage));
  const [profileNotice, setProfileNotice] = useState('');
  const [weaponChoice, setWeaponChoice] = useState<OperativeWeaponChoice>('staff');
  const [identityChoice, setIdentityChoice] = useState<SleeveIdentityId>('wind');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [loadout, setLoadout] = useState<CustomizationLoadout>(() =>
    sanitizeCustomizationLoadout(
      loadActiveOperativeProfile(storage)?.appearance.customization));
  const [preset, setPreset] = useState<OperativeAppearancePresetId>(
    () => loadActiveOperativeProfile(storage)?.appearance.preset ?? 'field');

  const applyProfileToStudio = (profile: OperativeProfile) => {
    setActiveProfile(profile);
    setLoadout(sanitizeCustomizationLoadout(profile.appearance.customization));
    setPreset(profile.appearance.preset);
    update({
      name: profile.displayName,
      // Migrated legacy Dark profile has no element yet (Dark is Kael's
      // alone): preview keeps the current domain until reselect.
      sleeveDomain: (profile.sleeveDomain ?? config.sleeveDomain) as ElementDomain,
      outfitColor: hex(
        CHARACTER_CUSTOMIZATION_PALETTES[profile.appearance.customization.palette].primary),
    });
  };
  const persistLoadout = (nextLoadout: CustomizationLoadout, nextPreset = preset) => {
    setLoadout(nextLoadout);
    setPreset(nextPreset);
    update({ outfitColor: hex(CHARACTER_CUSTOMIZATION_PALETTES[nextLoadout.palette].primary) });
    if (!activeProfile) {
      setProfileNotice('Outfit drafted — create or select an operative profile to save it per character.');
      return;
    }
    try {
      const updated: OperativeProfile = {
        ...activeProfile,
        appearance: { preset: nextPreset, customization: nextLoadout },
        updatedAt: Math.max(Date.now(), activeProfile.createdAt),
      };
      saveOperativeProfile(storage, updated);
      setActiveProfile(updated);
      setProfiles(loadOperativeProfiles(storage));
      setProfileNotice(`Outfit saved to ${updated.displayName} (cosmetics only — no combat stats).`);
    } catch (error) {
      setProfileNotice(error instanceof Error ? error.message : 'Outfit could not be saved.');
    }
  };
  const createProfile = () => {
    try {
      const profile = createOperativeProfile({
        id: `operative-${Date.now().toString(36)}`,
        displayName: config.name,
        sleeveDomain: identityChoice,
        preferredWeapon: weaponChoice,
        appearancePreset: preset,
        customization: loadout,
        createdAt: Date.now(),
      });
      saveOperativeProfile(storage, profile);
      selectOperativeProfile(storage, profile.id);
      setProfiles(loadOperativeProfiles(storage));
      applyProfileToStudio(profile);
      setProfileNotice(`${profile.displayName} created and selected (${profiles.length + 1} / ${MAX_OPERATIVE_PROFILES} operatives). Their campaign starts in Field Systems.`);
    } catch (error) {
      setProfileNotice(error instanceof Error ? error.message : 'Profile could not be created.');
    }
  };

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
              { id: 'profiles', label: 'Operatives' },
              { id: 'body', label: 'Body & Hair' },
              { id: 'loadout', label: 'Weapon & Sleeve' },
              { id: 'outfit', label: 'Outfit Slots' },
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

          {tab === 'profiles' && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-300">
                Next Era operatives ({profiles.length} / {MAX_OPERATIVE_PROFILES}) — each keeps
                their own campaign, outfit and progression on this device. Four elements only:
                Wind, Water, Earth, Fire. Dark is Kael&apos;s alone and Cipher is Ajaye&apos;s alone
                (spirits turned AI, never selectable).
              </p>
              <ul className="space-y-2">
                {profiles.map((profile) => (
                  <li key={profile.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs text-zinc-200">
                    <span className="min-w-0 flex-1">
                      <strong className="text-white">{profile.displayName}</strong>
                      {' '}· {profile.sleeveDomain ?? 'legacy Dark — reselect an element'} · {profile.loadout.preferredWeapon}
                      {' '}· Level {profile.progression.level}
                      {' '}· Sleeve {profile.sleeveAwarded ? 'issued' : 'not issued'}
                      {activeProfile?.id === profile.id ? ' · ✓ active' : ''}
                    </span>
                    <button
                      type="button" className="sleeves-chip"
                      aria-pressed={activeProfile?.id === profile.id}
                      onClick={() => {
                        const selected = selectOperativeProfile(storage, profile.id);
                        if (selected) {
                          applyProfileToStudio(selected);
                          setProfileNotice(`${selected.displayName} selected — preview updated.`);
                        }
                      }}
                    >
                      Select {profile.displayName}
                    </button>
                    {operativeNeedsElementReselect(profile) && SLEEVE_IDENTITIES.map((identity) => (
                      <button
                        key={identity.id}
                        type="button" className="sleeves-chip sleeves-chip-active"
                        style={{ minHeight: 44 }}
                        onClick={() => {
                          try {
                            const reselected = reselectOperativeElement(profile, identity.id);
                            saveOperativeProfile(storage, reselected);
                            selectOperativeProfile(storage, reselected.id);
                            setProfiles(loadOperativeProfiles(storage));
                            applyProfileToStudio(reselected);
                            setProfileNotice(`${reselected.displayName} is now ${identity.label}. Save, progression and outfit preserved.`);
                          } catch (error) {
                            setProfileNotice(error instanceof Error ? error.message : 'Reselect failed.');
                          }
                        }}
                      >
                        Reselect {identity.label}
                      </button>
                    ))}
                    <button
                      type="button" className="sleeves-chip"
                      onClick={() => {
                        if (confirmDelete !== profile.id) { setConfirmDelete(profile.id); return; }
                        if (deleteOperativeProfile(storage, profile.id)) {
                          setProfiles(loadOperativeProfiles(storage));
                          setActiveProfile(loadActiveOperativeProfile(storage));
                          setConfirmDelete(null);
                          setProfileNotice(`${profile.displayName} deleted, campaign envelope included.`);
                        }
                      }}
                    >
                      {confirmDelete === profile.id ? `Confirm delete ${profile.displayName}` : `Delete ${profile.displayName}`}
                    </button>
                  </li>
                ))}
                {profiles.length === 0 && (
                  <li className="text-xs text-zinc-400">No operatives yet — create your first below.</li>
                )}
              </ul>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-xs text-zinc-300">
                  Element (Wind, Water, Earth or Fire)
                  <select
                    value={identityChoice}
                    onChange={(e) => setIdentityChoice(e.target.value as SleeveIdentityId)}
                    className="sleeves-select mt-1 block" aria-label="Element for new operative: Wind, Water, Earth or Fire"
                  >
                    {SLEEVE_IDENTITIES.map((identity) => (
                      <option key={identity.id} value={identity.id}>
                        {identity.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-zinc-300">
                  Preferred weapon
                  <select
                    value={weaponChoice}
                    onChange={(e) => setWeaponChoice(e.target.value as OperativeWeaponChoice)}
                    className="sleeves-select mt-1 block" aria-label="Preferred weapon for new operative"
                  >
                    {OPERATIVE_WEAPON_CHOICES.map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button" className="sleeves-chip sleeves-chip-active"
                  disabled={profiles.length >= MAX_OPERATIVE_PROFILES}
                  title={profiles.length >= MAX_OPERATIVE_PROFILES ? 'Operative limit reached — delete one first' : undefined}
                  onClick={createProfile}
                >
                  Create operative “{config.name || 'Operative'}”
                </button>
              </div>
              {profileNotice && <p className="text-xs text-cyan-200" role="status" aria-live="polite">{profileNotice}</p>}
            </div>
          )}

          {tab === 'outfit' && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-300">
                Fourteen cosmetic slots, six palettes, five presets — saved to
                {activeProfile ? ` ${activeProfile.displayName}` : ' your draft (select a profile to persist)'}.
                Wardrobe looks grant no combat stats.
              </p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Appearance preset">
                {OPERATIVE_APPEARANCE_PRESET_IDS.map((id) => (
                  <button
                    key={id} type="button" aria-pressed={preset === id}
                    className={`sleeves-chip ${preset === id ? 'sleeves-chip-active' : ''}`}
                    onClick={() => persistLoadout(loadout, id)}
                  >
                    {OPERATIVE_APPEARANCE_PRESETS[id].label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Outfit palette">
                {CUSTOMIZATION_PALETTE_IDS.map((id) => (
                  <button
                    key={id} type="button" aria-pressed={loadout.palette === id}
                    className={`sleeves-chip ${loadout.palette === id ? 'sleeves-chip-active' : ''}`}
                    onClick={() => persistLoadout({ ...loadout, palette: id })}
                  >
                    <span
                      aria-hidden="true" className="mr-1 inline-block h-3 w-3 rounded-full border border-white/50 align-middle"
                      style={{ backgroundColor: hex(CHARACTER_CUSTOMIZATION_PALETTES[id].primary) }}
                    />
                    {id}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CUSTOMIZATION_SLOTS.map((slot) => (
                  <label key={slot} className="text-xs text-zinc-300">
                    {SLOT_LABELS[slot]}
                    <select
                      value={loadout[slot] ?? ''}
                      onChange={(e) => persistLoadout({
                        ...loadout, [slot]: e.target.value || null,
                      })}
                      className="sleeves-select mt-1 block w-full"
                      aria-label={`${SLOT_LABELS[slot]} option`}
                    >
                      <option value="">None</option>
                      {customizationOptionsForSlot(slot).map((option) => (
                        <option key={option.id} value={option.id} title={option.description}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {profileNotice && <p className="text-xs text-cyan-200" role="status" aria-live="polite">{profileNotice}</p>}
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

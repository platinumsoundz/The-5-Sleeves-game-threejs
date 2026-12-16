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
  OPERATIVE_APPEARANCE_PRESET_IDS,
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
type OutfitGroup = 'head' | 'body' | 'gear';

const OUTFIT_GROUPS: { id: OutfitGroup; label: string; slots: CustomizationSlot[] }[] = [
  { id: 'head', label: 'Head & Face', slots: ['skinTone', 'eyeColour', 'faceShape', 'hair', 'headwear', 'facialHair', 'faceDetails'] },
  { id: 'body', label: 'Upper & Arms', slots: ['upper', 'outerwear', 'armour', 'gloves'] },
  { id: 'gear', label: 'Lower & Gear', slots: ['lower', 'footwear', 'accessories'] },
];

const SLOT_LABELS: Record<CustomizationSlot, string> = {
  skinTone: 'Skin tone', eyeColour: 'Eye colour', faceShape: 'Face shape',
  hair: 'Hair', headwear: 'Headwear', upper: 'Upper', outerwear: 'Outerwear',
  lower: 'Lower', footwear: 'Footwear', gloves: 'Gloves', armour: 'Armour look',
  facialHair: 'Facial hair', faceDetails: 'Face details', accessories: 'Accessories',
};
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

// Outfit swatches are user-selectable content colours (what the character
// wears), not UI surfaces — exempt from the universal-palette neutral gate.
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
  const [outfitGroup, setOutfitGroup] = useState<OutfitGroup>('head');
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
      setProfileNotice('Outfit drafted — select an operative profile to persist.');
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
      setProfileNotice(`Outfit saved to ${updated.displayName} (cosmetics only).`);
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
      setProfileNotice(`${profile.displayName} created (${profiles.length + 1} / ${MAX_OPERATIVE_PROFILES}).`);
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

  const currentOutfitGroup = OUTFIT_GROUPS.find((g) => g.id === outfitGroup) ?? OUTFIT_GROUPS[0];

  return (
    <div data-menu-root="character-studio" className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between gap-2 overflow-hidden p-2.5 sm:p-4">
      {/* Compact Header keeps 3D preview centered and unobstructed */}
      <div className="flex items-center justify-between gap-2">
        <div className="pointer-events-auto sleeves-gta-glass rounded-xl px-3 py-1.5 shadow-xl">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
            Character Studio
          </div>
          <div className="hidden text-[11px] sleeves-hud-muted sm:block">
            Drag to rotate · Mix 3D bodies, hairstyles, weapons &amp; Sleeves
          </div>
        </div>
        <button
          type="button"
          onClick={onBackToMenu}
          className="pointer-events-auto sleeves-gta-glass flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium sleeves-hud-text sleeves-hud-hover-text"
        >
          <Home className="h-4 w-4" />
          Menu
        </button>
      </div>

      {/* Bottom Docked Drawer leaving top viewport clear for 3D character */}
      <div className="mx-auto w-full max-w-4xl">
        <div className="sleeves-glass sleeves-circuit pointer-events-auto flex max-h-[54dvh] flex-col rounded-2xl p-3 shadow-2xl sm:p-4">
          <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-cyan-400/20 pb-2">
            <div role="tablist" aria-label="Customisation sections" className="flex flex-wrap gap-1">
              {([
                { id: 'identity', label: 'Identity' },
                { id: 'profiles', label: 'Operatives' },
                { id: 'body', label: 'Body & Hair' },
                { id: 'loadout', label: 'Loadout' },
                { id: 'outfit', label: 'Outfit' },
                { id: 'colours', label: 'Colours' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`sleeves-chip !px-2.5 text-[11px] font-bold ${tab === item.id ? 'sleeves-chip-active' : ''}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
            {tab === 'identity' && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="studio-name" className="block text-[11px] font-semibold uppercase tracking-wider sleeves-hud-soft">
                    Operative Name
                  </label>
                  <input
                    id="studio-name"
                    type="text"
                    maxLength={24}
                    value={config.name}
                    onChange={(e) => update({ name: e.target.value })}
                    className="mt-1 w-full rounded-lg border sleeves-hud-border sleeves-hud-inset px-3 py-2 text-sm sleeves-hud-text outline-none focus:border-sky-400"
                  />
                </div>
                <div className="flex flex-col justify-center rounded-xl border sleeves-hud-border sleeves-hud-inset px-3 py-2 text-xs sleeves-hud-soft">
                  <div className="font-bold sleeves-hud-text">{config.name || 'Operative'}</div>
                  <div className="text-[11px] sleeves-hud-muted">
                    {config.sleeveDomain.toUpperCase()} Sleeve · Left-forearm mount
                  </div>
                </div>
              </div>
            )}

            {tab === 'profiles' && (
              <div className="space-y-2.5">
                <p className="text-[11px] sleeves-hud-soft">
                  Next Era operatives ({profiles.length} / {MAX_OPERATIVE_PROFILES}). Wind, Water, Earth, Fire only (Dark is Kael&apos;s, Cipher is Ajaye&apos;s).
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-[11px] sleeves-hud-soft">
                    Element
                    <select
                      value={identityChoice}
                      onChange={(e) => setIdentityChoice(e.target.value as SleeveIdentityId)}
                      className="sleeves-select mt-0.5 block text-xs" aria-label="Element for new operative: Wind, Water, Earth or Fire"
                    >
                      {SLEEVE_IDENTITIES.map((identity) => (
                        <option key={identity.id} value={identity.id}>{identity.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] sleeves-hud-soft">
                    Weapon
                    <select
                      value={weaponChoice}
                      onChange={(e) => setWeaponChoice(e.target.value as OperativeWeaponChoice)}
                      className="sleeves-select mt-0.5 block text-xs" aria-label="Preferred weapon for new operative"
                    >
                      {OPERATIVE_WEAPON_CHOICES.map((w) => (
                        <option key={w} value={w}>{w}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button" className="sleeves-chip sleeves-chip-active text-xs"
                    disabled={profiles.length >= MAX_OPERATIVE_PROFILES}
                    onClick={createProfile}
                  >
                    Create “{config.name || 'Operative'}”
                  </button>
                </div>
                <ul className="space-y-1.5">
                  {profiles.map((profile) => (
                    <li key={profile.id} className="flex flex-wrap items-center gap-1.5 rounded-xl border sleeves-hud-border sleeves-hud-inset px-2.5 py-1.5 text-xs sleeves-hud-text">
                      <span className="min-w-0 flex-1 truncate">
                        <strong className="sleeves-hud-text">{profile.displayName}</strong>
                        {' '}· {profile.sleeveDomain ?? 'legacy Dark'} · Lv{profile.progression.level}
                        {activeProfile?.id === profile.id ? ' · ✓' : ''}
                      </span>
                      <button
                        type="button" className="sleeves-chip !px-2.5 text-[11px]"
                        aria-pressed={activeProfile?.id === profile.id}
                        onClick={() => {
                          const selected = selectOperativeProfile(storage, profile.id);
                          if (selected) {
                            applyProfileToStudio(selected);
                            setProfileNotice(`${selected.displayName} selected.`);
                          }
                        }}
                      >
                        Select
                      </button>
                      {operativeNeedsElementReselect(profile) && (
                        <select
                          aria-label={`Reselect element for ${profile.displayName}`}
                          defaultValue=""
                          onChange={(e) => {
                            if (!e.target.value) return;
                            try {
                              const reselected = reselectOperativeElement(profile, e.target.value as SleeveIdentityId);
                              saveOperativeProfile(storage, reselected);
                              selectOperativeProfile(storage, reselected.id);
                              setProfiles(loadOperativeProfiles(storage));
                              applyProfileToStudio(reselected);
                              setProfileNotice(`${reselected.displayName} element updated.`);
                            } catch (error) {
                              setProfileNotice(error instanceof Error ? error.message : 'Reselect failed.');
                            }
                          }}
                          className="sleeves-select text-[11px]"
                        >
                          <option value="">Reselect…</option>
                          {SLEEVE_IDENTITIES.map((identity) => (
                            <option key={identity.id} value={identity.id}>{identity.label}</option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button" className="sleeves-chip !px-2.5 text-[11px]"
                        onClick={() => {
                          if (confirmDelete !== profile.id) { setConfirmDelete(profile.id); return; }
                          if (deleteOperativeProfile(storage, profile.id)) {
                            setProfiles(loadOperativeProfiles(storage));
                            setActiveProfile(loadActiveOperativeProfile(storage));
                            setConfirmDelete(null);
                            setProfileNotice(`${profile.displayName} deleted.`);
                          }
                        }}
                      >
                        {confirmDelete === profile.id ? 'Confirm' : 'Delete'}
                      </button>
                    </li>
                  ))}
                  {profiles.length === 0 && (
                    <li className="text-xs sleeves-hud-muted">No operatives yet — create your first above.</li>
                  )}
                </ul>
                {profileNotice && <p className="text-xs text-cyan-200" role="status" aria-live="polite">{profileNotice}</p>}
              </div>
            )}

            {tab === 'outfit' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-[11px] sleeves-hud-soft">
                    Preset
                    <select
                      aria-label="Appearance preset"
                      value={preset}
                      onChange={(e) => persistLoadout(loadout, e.target.value as OperativeAppearancePresetId)}
                      className="sleeves-select ml-1.5 text-xs"
                    >
                      {OPERATIVE_APPEARANCE_PRESET_IDS.map((id) => (
                        <option key={id} value={id}>{OPERATIVE_APPEARANCE_PRESETS[id].label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] sleeves-hud-soft">
                    Palette
                    <select
                      aria-label="Outfit palette"
                      value={loadout.palette}
                      onChange={(e) => persistLoadout({ ...loadout, palette: e.target.value as typeof loadout.palette })}
                      className="sleeves-select ml-1.5 text-xs"
                    >
                      {CUSTOMIZATION_PALETTE_IDS.map((id) => (
                        <option key={id} value={id}>{id}</option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Outfit slot group">
                    {OUTFIT_GROUPS.map((grp) => (
                      <button
                        key={grp.id}
                        type="button"
                        aria-pressed={outfitGroup === grp.id}
                        onClick={() => setOutfitGroup(grp.id)}
                        className={`sleeves-chip !px-2 text-[11px] ${outfitGroup === grp.id ? 'sleeves-chip-active' : ''}`}
                      >
                        {grp.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {currentOutfitGroup.slots.map((slot) => (
                    <label key={slot} className="text-[11px] sleeves-hud-soft">
                      {SLOT_LABELS[slot]}
                      <select
                        value={loadout[slot] ?? ''}
                        onChange={(e) => persistLoadout({
                          ...loadout, [slot]: e.target.value || null,
                        })}
                        className="sleeves-select mt-0.5 block w-full text-xs"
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
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="studio-body" className="block text-[11px] font-semibold uppercase tracking-wider sleeves-hud-soft">
                    3D Body Frame
                  </label>
                  <select
                    id="studio-body"
                    value={config.bodyModel}
                    onChange={(e) => update({ bodyModel: e.target.value })}
                    className="mt-1 w-full rounded-lg border sleeves-hud-border sleeves-hud-inset px-2.5 py-2 text-xs sm:text-sm sleeves-hud-text outline-none focus:border-sky-400"
                  >
                    {MODEL_CATALOG.bodies.map((b) => (
                      <option key={b.id} value={b.path}>{b.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="studio-hair" className="block text-[11px] font-semibold uppercase tracking-wider sleeves-hud-soft">
                    Hairstyle
                  </label>
                  <select
                    id="studio-hair"
                    value={config.hairModel}
                    onChange={(e) => update({ hairModel: e.target.value })}
                    className="mt-1 w-full rounded-lg border sleeves-hud-border sleeves-hud-inset px-2.5 py-2 text-xs sm:text-sm sleeves-hud-text outline-none focus:border-sky-400"
                  >
                    {MODEL_CATALOG.hairs.map((h) => (
                      <option key={h.id} value={h.path}>{h.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {tab === 'loadout' && (
              <div className="space-y-2.5">
                <div>
                  <label htmlFor="studio-weapon" className="block text-[11px] font-semibold uppercase tracking-wider sleeves-hud-soft">
                    Weapon Loadout
                  </label>
                  <select
                    id="studio-weapon"
                    value={config.weaponModel}
                    onChange={(e) => update({ weaponModel: e.target.value })}
                    className="mt-1 w-full rounded-lg border sleeves-hud-border sleeves-hud-inset px-2.5 py-2 text-xs sm:text-sm sleeves-hud-text outline-none focus:border-sky-400"
                  >
                    {MODEL_CATALOG.weapons.map((w) => (
                      <option key={w.id} value={w.path}>{w.label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sleeve domain (Wind, Water, Earth or Fire)">
                  <span className="mr-1 text-[11px] font-semibold uppercase sleeves-hud-soft" aria-hidden="true">Sleeve:</span>
                  {DOMAIN_LIST.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={config.sleeveDomain === d.id}
                      onClick={() => update({ sleeveDomain: d.id as ElementDomain })}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        config.sleeveDomain === d.id
                          ? 'sleeves-hud-marker sleeves-hud-inset sleeves-hud-text'
                          : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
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
                <span className="mr-1 text-[11px] font-semibold uppercase sleeves-hud-soft" aria-hidden="true">Outfit Colour:</span>
                {OUTFIT_SWATCHES.map((swatchHex) => (
                  <button
                    key={swatchHex}
                    type="button"
                    onClick={() => update({ outfitColor: swatchHex })}
                    aria-label={`Outfit colour ${swatchHex}${config.outfitColor === swatchHex ? ' (selected)' : ''}`}
                    aria-pressed={config.outfitColor === swatchHex}
                    className="flex h-11 w-11 items-center justify-center rounded-full"
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-black sleeves-hud-text ${
                        config.outfitColor === swatchHex ? 'sleeves-hud-marker' : 'sleeves-hud-border'
                      }`}
                      style={{ backgroundColor: swatchHex }}
                    >
                      {config.outfitColor === swatchHex ? '✓' : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-2.5 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-t sleeves-hud-border pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleRandomize}
                className="flex items-center gap-1 rounded-xl border sleeves-hud-border sleeves-hud-inset px-2.5 py-2 text-[11px] font-semibold sleeves-hud-text sleeves-hud-hover-border"
              >
                <Shuffle className="h-3.5 w-3.5 text-purple-400" />
                Random
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...AJAYE_CANON_CONFIG, id: 'custom-player' })}
                className="flex items-center gap-1 rounded-xl border sleeves-hud-border sleeves-hud-inset px-2.5 py-2 text-[11px] font-semibold sleeves-hud-text hover:border-emerald-400"
              >
                <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                Ajaye
              </button>
              <button
                type="button"
                onClick={onSave}
                className="flex items-center gap-1 rounded-xl border sleeves-hud-border sleeves-hud-inset px-2.5 py-2 text-[11px] font-semibold sleeves-hud-text hover:border-sky-400"
              >
                <Save className="h-3.5 w-3.5 text-sky-400" />
                <span role="status">{savedNotice ? '✓ Saved' : 'Save'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onDeployStory}
                className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold sleeves-hud-on-accent hover:bg-emerald-400"
              >
                <Play className="h-3.5 w-3.5" />
                Story
              </button>
              <button
                type="button"
                onClick={onEnterArena}
                className="flex items-center gap-1 rounded-xl bg-purple-500 px-3 py-2 text-xs font-bold sleeves-hud-text hover:bg-purple-400"
              >
                <Swords className="h-3.5 w-3.5" />
                Arena
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

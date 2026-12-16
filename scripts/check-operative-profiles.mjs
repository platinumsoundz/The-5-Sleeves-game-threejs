#!/usr/bin/env node
// Operative profiles + customization checks (local, port slice 1 from
// The-5-Sleeves-3D): 8 profile slots, per-profile campaign envelopes,
// select/delete/award, corrupt-save sanitising, four selectable elements
// only (Dark Kael only, Cipher Ajaye only, legacy Dark migrates to reselect),
// 14-slot/63-option customization catalogue with 6 palettes + 5 appearance
// presets, and story character profiles/visual reference (Ajaye 16, blue
// Sleeve left forearm only; Cipher non-playable, post-first-tower).
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-operative-profiles-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/operativeProfiles.ts';`,
  `export * from '${root}/src/game/customizationCatalog.ts';`,
  `export * from '${root}/src/game/characterProfiles.ts';`,
  `export * from '${root}/src/game/economy.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const throws = (fn, msg) => { let threw = false; try { fn(); } catch { threw = true; } check(threw, msg); };

const fakeStorage = () => {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};

// --- Identities / canon ------------------------------------------------------
check(m.PLAYABLE_SLEEVE_DOMAINS.join() === 'wind,water,earth,fire',
  'four playable elements only');
check(m.sleeveIdentity('dark') === null && !m.isSleeveIdentityId('dark'),
  'Dark is Kael only, never a selectable identity');
check(m.SLEEVE_IDENTITIES.length === 4
  && m.SLEEVE_IDENTITIES.every((i) => i.domain === i.id),
  'exactly four elemental domains');
check(m.sleeveIdentity('cipher') === null && !m.isSleeveIdentityId('cipher'),
  'Cipher is Ajaye only, never a selectable identity');
check(m.isAjayeStoryIdentity(m.AJAYE_STORY_IDENTITY)
  && m.AJAYE_STORY_IDENTITY.campaignId === 'ajaye-saga',
  'Ajaye authored identity is locked to the Ajaye Saga');

// --- Profile creation / validation -------------------------------------------
throws(() => m.createOperativeProfile({
  id: 'op-dark', displayName: 'Night Walker', sleeveDomain: 'dark', createdAt: 1000,
}), 'creating a Dark profile throws (Kael only)');
const dark = m.createOperativeProfile({
  id: 'op-dark', displayName: '  Night   Walker ', sleeveDomain: 'wind', createdAt: 1000,
});
check(dark.displayName === 'Night Walker' && dark.campaignId === 'next-era'
  && dark.progression.level === 1 && dark.rareDarknessUnlocked === false,
  'createOperativeProfile cleans name, Next Era defaults');
check(m.validateOperativeProfile(dark), 'created profile validates');
throws(() => m.createOperativeProfile({ id: 'x', displayName: 'Ok Name', sleeveDomain: 'cipher' }),
  'creating a Cipher profile throws');
throws(() => m.createOperativeProfile({ id: 'bad id!', displayName: 'Ok Name', sleeveDomain: 'wind' }),
  'invalid id throws');
throws(() => m.createOperativeProfile({ id: 'x', displayName: 'A', sleeveDomain: 'wind' }),
  'one-character name throws');
check(!m.validateOperativeProfile({ ...dark, sleeveDomain: 'wind', rareDarknessUnlocked: true }),
  'forged Rare Darkness on a non-Dark identity invalidates');
check(!m.validateOperativeProfile({ ...dark, progression: { level: 1, xp: 99999, credits: 0 } }),
  'XP beyond the level curve invalidates');
check(!m.validateOperativeProfile(null) && !m.validateOperativeProfile('junk')
  && !m.validateOperativeProfile({ ...dark, schemaVersion: 2 }),
  'junk/wrong-schema profiles do not validate');

// --- Sanitising corrupt profiles ---------------------------------------------
const repaired = m.sanitizeOperativeProfile({
  ...dark, sleeveDomain: 'wind', rareDarknessUnlocked: true,
  loadout: { preferredWeapon: 'laser', modules: ['mod-a', 'mod-a', 'bad id!'] },
  appearance: { preset: 'nope', customization: { hair: 'boots-trail', palette: 'nope' } },
  progression: { level: 1, xp: m.xpForNextLevel(1) + 10, credits: -5 },
  sleeveAwarded: 'yes',
});
check(repaired !== null && m.validateOperativeProfile(repaired), 'corrupt profile repairs to valid');
check(repaired.rareDarknessUnlocked === false, 'sanitise strips forged Rare Darkness');
check(repaired.loadout.preferredWeapon === 'staff'
  && repaired.loadout.modules.join() === 'mod-a', 'sanitise defaults weapon, dedupes modules');
check(repaired.appearance.preset === 'field'
  && repaired.appearance.customization.hair === m.CHARACTER_CUSTOMIZATION_DEFAULTS.hair
  && repaired.appearance.customization.palette === 'field-slate',
  'sanitise defaults preset/customization/palette');
check(repaired.progression.level === 2 && repaired.progression.xp === 10
  && repaired.progression.credits === 0 && repaired.sleeveAwarded === false,
  'sanitise rolls XP forward, clamps credits/flags');
check(m.sanitizeOperativeProfile({ ...dark, id: 'bad id!' }) === null
  && m.sanitizeOperativeProfile({ ...dark, sleeveDomain: 'cipher' }) === null
  && m.sanitizeOperativeProfile(null) === null,
  'untrustworthy identity fields sanitise to null');
const legacy = { ...dark };
delete legacy.loadout; delete legacy.appearance;
check(m.validateOperativeProfile(legacy), 'legacy v1 profile without loadout/appearance validates');

// --- Award / sync / modules / Rare Darkness ----------------------------------
const awarded = m.awardOperativeProgress(dark, {
  xp: m.xpForNextLevel(1) + 5, credits: 40, updatedAt: 2000,
});
check(awarded.progression.level === 2 && awarded.progression.xp === 5
  && awarded.progression.credits === 40 && awarded.updatedAt === 2000,
  'award levels up on the shared XP curve');
const maxed = m.awardOperativeProgress(dark, { xp: 10_000_000, updatedAt: 2000 });
check(maxed.progression.level === m.ECONOMY.maxLevel && maxed.progression.xp === 0
  && m.validateOperativeProfile(maxed), 'award caps at max level with xp 0');
check(m.awardOperativeProgress(dark, { xp: -50, credits: 1.5, updatedAt: 2000 })
  .progression.credits === 0, 'negative/fractional rewards are ignored');
const synced = m.syncOperativeProgress(dark, { level: 3, xp: 0, cash: 12 }, 2000);
check(synced.progression.level === 3 && synced.progression.credits === 12, 'sync accepts cash alias');
throws(() => m.syncOperativeProgress(dark, { level: 99, xp: 0, credits: 0 }, 2000),
  'sync out of range throws');
const moduled = m.setOperativeSleeveModules(dark, ['card-a', 'card-b'], 2000);
check(moduled.loadout.modules.join() === 'card-a,card-b', 'sleeve modules set');
throws(() => m.setOperativeSleeveModules(dark, ['card-a', 'card-a'], 2000),
  'duplicate modules throw');
throws(() => m.unlockRareDarkness(dark, 2000),
  'Rare Darkness refuses every operative (Kael only)');
// Legacy Dark migration: save preserved, parked, reselect one of four.
const legacyDark = {
  ...dark, sleeveDomain: 'dark', rareDarknessUnlocked: true, cipherBond: true,
  progression: { level: 5, xp: 10, credits: 777 }, sleeveAwarded: true,
};
const migrated = m.migrateLegacyDarkProfile(legacyDark);
check(migrated.sleeveDomain === null && m.operativeNeedsElementReselect(migrated)
  && !m.isOperativePlayable(migrated) && m.validateOperativeProfile(migrated),
  'legacy Dark migrates parked and valid');
check(migrated.progression.credits === 777 && migrated.sleeveAwarded === true
  && migrated.rareDarknessUnlocked === false && !('cipherBond' in migrated),
  'migration preserves save, strips Kael-only/player-bond flags');
for (const element of m.PLAYABLE_SLEEVE_DOMAINS) {
  const reselected = m.reselectOperativeElement(migrated, element, 3000);
  check(reselected.sleeveDomain === element && m.isOperativePlayable(reselected)
    && reselected.progression.credits === 777, `reselect ${element} preserves save`);
}
throws(() => m.reselectOperativeElement(migrated, 'dark', 3000), 'reselect Dark throws');
throws(() => m.reselectOperativeElement(migrated, 'cipher', 3000), 'reselect Cipher throws');

// --- Store: 8 slots, select/delete, per-profile campaign state ---------------
const storage = fakeStorage();
check(m.MAX_OPERATIVE_PROFILES === 8, 'max 8 operative profiles');
for (let i = 1; i <= 8; i += 1) {
  m.saveOperativeProfile(storage, m.createOperativeProfile({
    id: `op-${i}`, displayName: `Operative ${i}`,
    sleeveDomain: i === 8 ? 'fire' : 'wind', createdAt: 1000 + i,
  }));
}
check(m.loadOperativeProfiles(storage).length === 8, 'eight profiles persist');
throws(() => m.saveOperativeProfile(storage, m.createOperativeProfile({
  id: 'op-9', displayName: 'Operative 9', sleeveDomain: 'earth', createdAt: 2000,
})), 'ninth profile throws RangeError');
check(m.loadActiveOperativeProfile(storage).id === 'op-1', 'first saved profile is active');
check(m.selectOperativeProfile(storage, 'op-3').id === 'op-3'
  && m.loadActiveOperativeProfile(storage).id === 'op-3', 'select switches active profile');
check(m.selectOperativeProfile(storage, 'missing') === null, 'selecting a missing profile is null');

m.writeOperativeCampaignState(storage,
  m.loadOperativeProfiles(storage).find((p) => p.id === 'op-3'),
  { zone: 'tower-sector', hp: 42 });
const envelope = m.loadOperativeCampaignState(storage, 'op-3');
check(envelope.state.game.zone === 'tower-sector'
  && envelope.campaignId === 'next-era' && envelope.profileId === 'op-3',
  'per-profile campaign state round-trips');
check(m.loadOperativeCampaignState(storage, 'op-4').state.game === null,
  'campaign state is isolated per profile');
const paid = m.awardOperativeProfileProgress(storage, 'op-3', { xp: 10, credits: 7, updatedAt: 3000 });
check(paid.progression.credits === 7
  && m.loadOperativeCampaignState(storage, 'op-3').state.game.zone === 'tower-sector',
  'award via store preserves campaign payload');
check(m.awardOperativeProfileProgress(storage, 'missing', { xp: 1 }) === null,
  'awarding a missing profile is null');
m.clearOperativeCampaignState(storage,
  m.loadOperativeProfiles(storage).find((p) => p.id === 'op-3'));
check(m.loadOperativeCampaignState(storage, 'op-3').state.game === null,
  'clear wipes only the game payload');
check(m.operativeSaveKey('op-3') === 'five-sleeves:next-era:op-3:save',
  'donor save key format kept');

check(m.deleteOperativeProfile(storage, 'op-3') === true
  && m.loadOperativeProfiles(storage).length === 7
  && m.loadOperativeCampaignState(storage, 'op-3') === null,
  'delete removes profile and its envelope');
check(m.loadActiveOperativeProfile(storage).id === 'op-1',
  'deleting the active profile reassigns active to first remaining');
check(m.deleteOperativeProfile(storage, 'op-3') === false
  && m.deleteOperativeProfile(storage, 'bad id!') === false,
  'deleting missing/invalid profile is false');

// Corrupt storage never throws and never invents profiles.
const corrupt = fakeStorage();
corrupt.setItem(m.OPERATIVE_PROFILE_INDEX_KEY, '{not json');
check(m.loadOperativeProfiles(corrupt).length === 0, 'corrupt index loads empty');
corrupt.setItem(m.OPERATIVE_PROFILE_INDEX_KEY, JSON.stringify([
  { junk: true },
  m.createOperativeProfile({ id: 'op-ok', displayName: 'Okay One', sleeveDomain: 'water', createdAt: 5 }),
  m.createOperativeProfile({ id: 'op-ok', displayName: 'Dupe One', sleeveDomain: 'fire', createdAt: 6 }),
]));
check(m.loadOperativeProfiles(corrupt).map((p) => p.id).join() === 'op-ok',
  'corrupt/duplicate index entries are skipped');
corrupt.setItem(m.operativeSaveKey('op-ok'), '{"schemaVersion":1,"campaignId":"next-era","profileId":"op-ok","savedAt":1,"state":{"operative":{"junk":1}}}');
check(m.loadOperativeCampaignState(corrupt, 'op-ok') === null
  && m.loadOperativeProfiles(corrupt)[0].displayName === 'Okay One',
  'corrupt envelope falls back to the index copy');
check(m.loadOperativeProfiles(null).length === 0
  && m.loadActiveOperativeProfile(undefined) === null,
  'missing storage is safe');

// --- Customization catalogue ---------------------------------------------------
check(m.CUSTOMIZATION_SLOTS.length === 14, '14 customization slots');
const allOptions = m.CUSTOMIZATION_SLOTS.flatMap((s) => m.customizationOptionsForSlot(s));
check(allOptions.length === 63, '63 customization options');
check(new Set(allOptions.map((o) => o.id)).size === 63, 'option ids are unique');
check(allOptions.every((o) => o.label && o.description && o.variant),
  'every option has label/description/variant');
check(m.CUSTOMIZATION_PALETTE_IDS.length === 6
  && m.CUSTOMIZATION_PALETTE_IDS.includes('field-slate'), '6 customization palettes');
check(m.OPERATIVE_APPEARANCE_PRESET_IDS.join() === 'field,ember,tide,stone,dusk',
  '5 appearance presets');
check(m.getOperativeAppearancePreset('bogus').id === 'field'
  && m.isOperativeAppearancePreset('ember') && !m.isOperativeAppearancePreset('bogus'),
  'preset lookup falls back to field');
check(m.sanitizeCustomizationLoadout({}).hair === 'hair-tousled'
  && m.sanitizeCustomizationLoadout({ headwear: null }).headwear === null
  && m.sanitizeCustomizationLoadout({ hair: 'boots-trail' }).hair === 'hair-tousled'
  && m.sanitizeCustomizationLoadout('junk').palette === 'field-slate',
  'loadout sanitise: defaults, explicit none, wrong-slot and junk repaired');
check(m.isValidCustomizationLoadout(m.CHARACTER_CUSTOMIZATION_DEFAULTS)
  && m.isValidCustomizationLoadout({})
  && !m.isValidCustomizationLoadout({ hair: 'boots-trail' })
  && !m.isValidCustomizationLoadout({ palette: 'bogus' })
  && !m.isValidCustomizationLoadout(null),
  'loadout validation is strict');
check(m.customizationSlotOf('hair-curls') === 'hair'
  && m.customizationOption('hair-curls').variant === 'curls'
  && m.customizationOption('nope') === null, 'option/slot lookup works');
check(Object.keys(m.CHARACTER_GEAR_PROPERTIES).length === 63
  && m.getCharacterGearProperties('hair-curls').gameplayEnabled === false
  && m.getCharacterGearProperties('hair-curls').rarity === 'unassigned'
  && m.CHARACTER_GEAR_RARITY_TIERS.length === 6,
  'gear contract: cosmetics grant no stats, rarity unassigned');

// --- Story character profiles / visual reference -------------------------------
check(m.STORY_CHARACTER_PROFILES.length === 11, '11 story character profiles');
check(m.STORY_CHARACTER_PROFILES.every((p) => p.playable === false),
  'story cast are authored, never playable profile identities');
const ajaye = m.getStoryCharacterProfile('ajaye');
check(ajaye.age === 16 && ajaye.heightCm === 168
  && /left forearm only/.test(ajaye.appearance), 'Ajaye 16, Sleeve left forearm only');
check(m.AJAYE_SLEEVE_RULE.side === 'left'
  && m.AJAYE_SLEEVE_RULE.placement === 'left forearm only'
  && m.AJAYE_SLEEVE_RULE.appearsAfter === 'Edge-Rock bond',
  'Ajaye Sleeve rule structured');
const cipher = m.getStoryCharacterProfile('cipher');
check(cipher.age === null && /first tower/i.test(cipher.debut)
  && m.CIPHER_PROFILE_RULE.playable === false
  && m.CIPHER_PROFILE_RULE.isDomain === false
  && /first tower/.test(m.CIPHER_PROFILE_RULE.genuineCommunicationAfter),
  'Cipher non-playable, genuine communication only after first tower');
check(m.getStoryCharacterProfile('sensei').heightCm === 180
  && m.getStoryCharacterProfile('reegan').heightCm === 186
  && m.getStoryCharacterProfile('nope') === null, 'cast heights from reference sheet');
check(m.CHARACTER_VISUAL_REFERENCE.palette.length === 9
  && m.CHARACTER_VISUAL_REFERENCE.modellingRules.length === 6
  && m.getCharacterVisualReference('ajaye').heightCm === 168
  && /left forearm only/.test(m.getCharacterVisualReference('ajaye').keyRule)
  && m.getCharacterVisualReference('cipher').heightCm === null
  && m.getCharacterVisualReference('nope') === null,
  'visual reference: palette, modelling rules, per-character entries');
check(m.STORY_CHARACTER_PROFILES.every((p) => {
  const visual = m.getCharacterVisualReference(p.id);
  return visual && visual.age === p.age && visual.heightCm === p.heightCm;
}), 'profiles and visual reference agree on age/height');

console.log(`\noperative profiles checks: ${n}/${n} passed`);

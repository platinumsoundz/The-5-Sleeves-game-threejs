#!/usr/bin/env node
// Host-links checks: armoury persistence + save slots, cross-game
// progression bundle merge, caravan aid gates, offline mod gates and
// settings mapping (hostLinks.ts wiring the previously orphaned
// cloudSaveBridge / spokeCaravans / offlineMods / ArmouryPanel).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'sleeves-host-links-'));
writeFileSync(join(dir, 'entry.ts'), [
  `export * from '${root}/src/game/hostLinks.ts';`,
  `export * from '${root}/src/game/armourAccessories.ts';`,
  `export * from '${root}/src/game/saveTransfer.ts';`,
  `export { DEFAULT_SETTINGS, persistableSettings } from '${root}/src/game/presentation.ts';`,
  `export { createOfflineMod } from '${root}/src/game/offlineMods.ts';`,
].join('\n'));
const outfile = join(dir, 'bundle.mjs');
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node',
  format: 'esm', outfile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outfile).href);
let n = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); console.log(`ok ${++n} - ${msg}`); };
const memStorage = () => {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};

// Armoury persistence round-trip + corrupt safety
{
  const storage = memStorage();
  let state = m.emptyArmourState();
  state = m.addArmour(state, 'patched-vest').state;
  state = m.equipArmour(state, 'patched-vest', 1).state;
  check(m.saveArmoury(state, storage) === true, 'armoury saves to its slot');
  const loaded = m.loadArmoury(storage);
  check(loaded.owned.includes('patched-vest') && loaded.equipped.chest === 'patched-vest',
    'armoury loads owned + equipped');
  check(m.isArmourySave(loaded) && !m.isArmourySave({ owned: 'x' }), 'armoury save shape guard');
  storage.setItem(m.ARMOURY_KEY, '{"owned":["cipher-domain-helm"],"equipped":{"chest":"patched-vest"}}');
  check(m.loadArmoury(storage).owned.length === 0, 'unknown/cipher armour ids sanitised out');
}

// Save bundle carries the newly wired slots (incl. raw ghost toggle)
{
  const storage = memStorage();
  storage.setItem(m.ARMOURY_KEY, JSON.stringify(m.emptyArmourState()));
  storage.setItem('sleeves-threejs.ghost-racer.v1', 'off');
  storage.setItem('five-sleeves.course-trials.v1', JSON.stringify({ best: {} }));
  storage.setItem(m.CROSS_GAME_KEY, JSON.stringify(
    m.progressionFromRecords({ level: 3, experience: 10, achievementIds: ['first-steps'] })));
  const { bundle, included, skippedInvalid } = m.collectSaveBundle(storage);
  check(included.includes('Armoury (armour & accessories)'), 'save export includes armoury');
  check(included.includes('Ghost racer toggle'), 'save export includes raw ghost toggle');
  check(included.includes('Parkour course trials records'), 'save export includes minigame sub-slot');
  check(included.includes('Cross-game progression (display-only)'), 'save export includes cross-game record');
  check(skippedInvalid.length === 0, 'no wired slot skipped as invalid');
  const parsed = m.parseSaveBundle(m.serializeSaveBundle(bundle));
  check(parsed.ok === true, 'save bundle with new slots re-imports');
  const target = memStorage();
  check(m.applySaveBundle(target, parsed.bundle).ok
    && target.getItem('sleeves-threejs.ghost-racer.v1') === 'off',
    'raw ghost toggle round-trips verbatim');
}

// Cross-game progression: monotonic merge, forged fields refused
{
  const local = m.progressionFromRecords({
    level: 5, experience: 40, achievementIds: ['a-one'],
    counters: { 'hostiles-defeated': 10 },
  });
  const incoming = m.exportProgressionBundle(m.progressionFromRecords({
    level: 3, experience: 90, achievementIds: ['b-two'],
    counters: { 'hostiles-defeated': 4 },
  }));
  const merged = m.importProgressionBundle(incoming, local);
  check(merged.ok && merged.progression.level === 5 && merged.progression.experience === 90,
    'cross-game merge takes max level/xp, never sums');
  check(Object.keys(merged.progression.achievements).length === 2
    && merged.progression.counters['hostiles-defeated'] === 10,
    'cross-game merge unions achievements, maxes counters');
  const forged = JSON.parse(incoming);
  forged.progression.credits = 999;
  check(m.importProgressionBundle(JSON.stringify(forged), local).ok === false,
    'bundle with currency field refused');
}

// Caravan aid gates: story-only, after arrival, once per spoke/day
{
  const storage = memStorage();
  const late = new Date(Date.UTC(2026, 11, 15, 23, 30));
  check(m.claimCaravanAid({ spoke: 'wind', mode: 'menu', now: late, storage }).ok === false,
    'caravan aid refused outside Story mode');
  const early = new Date(Date.UTC(2026, 11, 15, 0, 30));
  check(m.claimCaravanAid({ spoke: 'wind', mode: 'story', now: early, storage }).ok === false,
    'caravan aid refused before arrival');
  const claimed = m.claimCaravanAid({ spoke: 'dark', mode: 'story', now: late, storage });
  check(claimed.ok && /display only/.test(claimed.message),
    'Dark-spoke (region, no domain) aid records display-only title');
  check(m.claimCaravanAid({ spoke: 'dark', mode: 'story', now: late, storage }).ok === false,
    'same spoke/day caravan repeat refused');
  check(m.todaysCaravans(late).length === 5
    && m.todaysCaravans(late).find((c) => c.spoke === 'dark').domain === null,
    'five caravans today, Dark domain null');
}

// Offline mods: owner gate, online refusal, settings mapping, unapplied report
{
  const settings = { ...m.DEFAULT_SETTINGS };
  const modText = m.exportSettingsMod({
    ownerAccountId: 'platinum',
    settings: { ...settings, touchScale: 1.2, musicVolume: 0.5, highContrast: true },
  });
  const applied = m.applyModToSettings({
    modText, ownerAccountId: 'platinum', mode: 'menu', settings,
  });
  check(applied.ok && applied.settings.touchScale === 1.2
    && applied.settings.musicVolume === 0.5 && applied.settings.highContrast === true,
    'own settings mod applies HUD/BGM/accessibility tweaks');
  check(m.applyModToSettings({
    modText, ownerAccountId: 'someone-else', mode: 'menu', settings,
  }).ok === false, 'mod refused for a different owner id');
  check(m.applyModToSettings({
    modText, ownerAccountId: 'platinum', mode: 'fighting', settings,
  }).ok === false, 'mod refused outside offline/story modes');
  // Studio mod camera/difficulty/weather tweaks consume real settings.
  const studioMod = m.createOfflineMod({
    id: 'studio-test', game: 'the-5-sleeves-threejs', ownerAccountId: 'platinum',
    tweaks: [
      { kind: 'camera', key: 'distance', value: 8.5 },
      { kind: 'camera', key: 'fov', value: 72 },
      { kind: 'difficulty', key: 'enemyDamageScale', value: 1.4 },
      { kind: 'weather', key: 'disastersEnabled', value: false },
      { kind: 'palette', key: 'accent', value: '#ff0000' },
    ],
  });
  const studioApplied = m.applyModToSettings({
    modText: JSON.stringify(studioMod), ownerAccountId: 'platinum', mode: 'story', settings,
  });
  check(studioApplied.ok && studioApplied.settings.cameraDistance === 8.5
    && studioApplied.settings.cameraFov === 72
    && studioApplied.settings.difficulty === 'hard'
    && studioApplied.settings.weatherEffects === 'off'
    && studioApplied.unapplied.includes('palette.accent'),
    'Studio camera/difficulty/weather tweaks apply; palette honestly unapplied');
  // Studio-exported game id ('threejs') applies; other games refused.
  const studioIdMod = m.createOfflineMod({
    id: 'studio-id', game: 'threejs', ownerAccountId: 'platinum',
    tweaks: [{ kind: 'hud', key: 'scale', value: 1.1 }],
  });
  check(m.applyModToSettings({
    modText: JSON.stringify(studioIdMod), ownerAccountId: 'platinum', mode: 'story', settings,
  }).ok === true, "Studio game:'threejs' mod applies in this host");
  const wrongGame = m.createOfflineMod({
    id: 'wrong', game: '2d', ownerAccountId: 'platinum',
    tweaks: [{ kind: 'hud', key: 'scale', value: 1.1 }],
  });
  check(m.applyModToSettings({
    modText: JSON.stringify(wrongGame), ownerAccountId: 'platinum', mode: 'story', settings,
  }).ok === false, 'mod for another game refused');
  check(JSON.parse(modText).game === 'threejs',
    'settings export uses Studio game id for round-trip');
  // Gate: online/ranked/multiplayer/guest/other-account all refuse.
  for (const [label, extra] of [['online', { online: true }], ['ranked', { ranked: true }],
    ['multiplayer', { multiplayer: true }]]) {
    check(m.applyModToSettings({
      modText, ownerAccountId: 'platinum', mode: 'story', settings, ...extra,
    }).ok === false, `mod refused when ${label}`);
  }
  check(m.applyModToSettings({
    modText, ownerAccountId: '', mode: 'story', settings,
  }).ok === false, 'mod refused for guest (no owner id)');
  check(m.applyModToSettings({
    modText, ownerAccountId: 'guest', mode: 'story', settings,
  }).ok === false, 'mod refused for guest identity');
  // Value rules mirror Studio: out-of-range / wrong type / duplicate refuse.
  for (const [label, tweaks] of [
    ['out-of-range hud.scale', [{ kind: 'hud', key: 'scale', value: 99 }]],
    ['string hud.scale', [{ kind: 'hud', key: 'scale', value: 'big' }]],
    ['non-hex palette', [{ kind: 'palette', key: 'accent', value: 'red' }]],
    ['url bgm slug', [{ kind: 'bgm', key: 'menuTrack', value: 'https://evil.example/x' }]],
    ['duplicate tweak', [{ kind: 'hud', key: 'scale', value: 1 }, { kind: 'hud', key: 'scale', value: 1.2 }]],
  ]) {
    const bad = m.createOfflineMod({ id: 'bad', game: 'threejs', ownerAccountId: 'platinum', tweaks });
    check(m.applyModToSettings({
      modText: JSON.stringify(bad), ownerAccountId: 'platinum', mode: 'story', settings,
    }).ok === false, `mod refused: ${label}`);
  }
  // Transient overlay: snapshot restore + never persisted.
  const overlay = m.applyModToSettings({
    modText, ownerAccountId: 'platinum', mode: 'story', settings,
  });
  check(overlay.transient === true && m.modOverlayActive(overlay.settings),
    'applied mod is a transient overlay');
  const persisted = m.persistableSettings(overlay.settings);
  check(persisted.touchScale === settings.touchScale
    && persisted.musicVolume === settings.musicVolume
    && persisted.highContrast === settings.highContrast
    && !('modOverlay' in persisted),
    'persisted settings revert overlay keys to base (never saved)');
  const restored = m.clearModOverlay(overlay.settings);
  check(restored.touchScale === settings.touchScale && !m.modOverlayActive(restored),
    'clearModOverlay restores the exact pre-mod snapshot');
  const reapplied = m.applyModToSettings({
    modText: JSON.stringify(studioIdMod), ownerAccountId: 'platinum',
    mode: 'story', settings: overlay.settings,
  });
  check(m.clearModOverlay(reapplied.settings).touchScale === settings.touchScale,
    're-applying a mod keeps the original pre-mod snapshot');
  check(JSON.parse(m.exportSettingsMod({
    ownerAccountId: 'platinum', settings: overlay.settings,
  })).tweaks.find((t) => t.kind === 'hud' && t.key === 'scale').value === settings.touchScale,
    'settings export never exports overlay values as own settings');
  const tampered = JSON.parse(modText);
  tampered.tweaks.push({ kind: 'difficulty', key: 'playerDamageScale', value: 9 });
  check(m.applyModToSettings({
    modText: JSON.stringify(tampered), ownerAccountId: 'platinum', mode: 'menu', settings,
  }).ok === false, 'tampered mod fails checksum');
}

// Wiring surface: panels/engine/App actually reference the modules
{
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8');
  const engine = readFileSync(join(root, 'src/game/FiveSleevesEngine.ts'), 'utf8');
  const panel = readFileSync(join(root, 'src/components/PresentationPanel.tsx'), 'utf8');
  check(app.includes('ArmouryPanel') && app.includes('setArmourState'),
    'App renders Armoury and pushes armour state to engine');
  check(engine.includes('triggerArmour') && engine.includes('armourApplied'),
    'engine delta-applies armour and resolves enchantment triggers');
  check(panel.includes('HostLinksPanel'), 'presentation panel hosts Host Links tab');
  check(app.includes('setCameraPrefs') && engine.includes('setCameraPrefs'),
    'App pushes camera prefs (settings/mod) into the engine');
}

console.log(`host-links: ${n}/${n} checks passed`);

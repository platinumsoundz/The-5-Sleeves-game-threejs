import React, { useEffect, useMemo, useRef, useState } from 'react';
import { soundFX } from '../game/audio';
import { iconPath, regionBgm } from '../game/animIconsAudio';
import {
  applyModToSettings, claimCaravanAid, clearModOverlay,
  exportProgressionBundle, modOverlayActive,
  exportSettingsMod, importProgressionBundle, loadCrossGameProgression,
  ECOSYSTEM_LINKS, progressionFromRecords, saveCrossGameProgression, todaysCaravans,
} from '../game/hostLinks';
import { loadCaravanLedger } from '../game/spokeCaravans';
import { caravanDayIndex } from '../game/hostLinks';
import { caravanDeedScope, recordWorldDeedToStorage } from '../game/moralityWorldEvents';
import type { PresentationSettings } from '../game/presentation';
import type { GameMode, PlayerStats } from '../types/game';

interface Props {
  mode: GameMode;
  settings: PresentationSettings;
  onSettingsChange: (s: PresentationSettings) => void;
  stats: PlayerStats;
  achievementIds: readonly string[];
}

const download = (filename: string, text: string) => {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Host Links: relief caravans, cross-game progression bundle and offline
 * personal mods — the UI for spokeCaravans.ts / cloudSaveBridge.ts /
 * offlineMods.ts via hostLinks.ts. Everything here is local and honest
 * about its limits: no backend, no account, no currency conversion,
 * caravan rewards are display-only titles, mods are settings-only.
 */
export const HostLinksPanel: React.FC<Props> = ({
  mode, settings, onSettingsChange, stats, achievementIds,
}) => {
  const [notice, setNotice] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [ledgerTick, setLedgerTick] = useState(0);
  const [progression, setProgression] = useState(() => loadCrossGameProgression());
  const bundleInputRef = useRef<HTMLInputElement | null>(null);
  const modInputRef = useRef<HTMLInputElement | null>(null);
  const caravans = useMemo(() => todaysCaravans(), [ledgerTick]);
  const ledger = useMemo(() => loadCaravanLedger(localStorage), [ledgerTick]);
  const zoneRegion = stats.zoneId === 'hydro-basin' ? 'water'
    : stats.zoneId === 'ashlands' ? 'fire'
      : stats.zoneId === 'tower-sector' ? 'tower' : 'centre';
  const bgm = regionBgm(zoneRegion);

  // Gate closes (leaving menu/story for fighting/arena/raid/…): the
  // transient mod overlay restores the player's own settings exactly.
  // It is also stripped before persistence, so it never survives reload.
  useEffect(() => {
    if (modOverlayActive(settings) && mode !== 'menu' && mode !== 'story') {
      onSettingsChange(clearModOverlay(settings));
      setNotice('Offline mod overlay removed — your own settings are restored.');
    }
    // Deps are mode-only on purpose: settings/onSettingsChange are read
    // at gate-close time, not tracked (react-hooks plugin not installed).
  }, [mode]);

  const say = (message: string, ok: boolean) => {
    setNotice(message);
    soundFX.playCatalogueSfx(ok ? 'ui.confirm' : 'ui.error');
  };

  return (
    <div className="space-y-5 text-sm">
      <section aria-labelledby="host-ecosystem">
        <h2 id="host-ecosystem" className="sleeves-heading">Ecosystem</h2>
        <nav aria-label="Ecosystem links" className="mt-2 flex flex-wrap gap-2">
          {ECOSYSTEM_LINKS.map((link) => (
            <a key={link.id} className="sleeves-chip" data-ecosystem-link={link.id}
              href={link.href} target="_blank" rel="noopener noreferrer"
              style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
              {link.label}
            </a>
          ))}
        </nav>
      </section>
      <section aria-labelledby="host-caravans">
        <h2 id="host-caravans" className="sleeves-heading">Spoke Relief Caravans</h2>
        <p className="sleeves-note mt-2">
          Relief caravans run the five Blueprint A spoke roads daily (UTC).
          The Dark spoke is a region route, never a fifth domain. Record aid
          in Story mode after a caravan arrives — once per spoke per day,
          for a display-only title. Deliveries recorded: {ledger.deliveries}
          {ledger.bestScore ? ` · best score ${ledger.bestScore}` : ''}.
        </p>
        <ul className="mt-3 space-y-2">
          {caravans.map((caravan) => (
            <li key={caravan.id} className="sleeves-row">
              <span>
                <strong>{caravan.spoke[0].toUpperCase() + caravan.spoke.slice(1)} caravan</strong>
                <span className="block text-xs opacity-80">
                  {caravan.cargoLabel} · {caravan.crates} crates · departs{' '}
                  {String(caravan.departureHour).padStart(2, '0')}:00, arrives{' '}
                  {String(caravan.arrivalHour).padStart(2, '0')}:00 UTC · {caravan.state}
                  {caravan.domain ? ` · ${caravan.domain} spoke` : ' · region route (no domain)'}
                </span>
              </span>
              <button
                type="button"
                className="sleeves-chip"
                disabled={caravan.state !== 'arrived'}
                title={caravan.state === 'arrived'
                  ? 'Record today’s aid for this caravan (Story mode)'
                  : 'Aid can be recorded after arrival, in Story mode'}
                onClick={() => {
                  const result = claimCaravanAid({ spoke: caravan.spoke, mode });
                  if (result.ok) {
                    setLedgerTick((v) => v + 1);
                    // World deed auto-recording (once per spoke per week).
                    recordWorldDeedToStorage(
                      typeof localStorage !== 'undefined' ? localStorage : null,
                      'caravan-delivery',
                      caravanDeedScope(caravan.spoke, caravanDayIndex()));
                  }
                  say(result.message, result.ok);
                }}
              >
                Record aid
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="host-cross-game">
        <h2 id="host-cross-game" className="sleeves-heading">Cross-Game Progression</h2>
        <p className="sleeves-note mt-2">
          No cloud backend or account exists yet — this exports a portable
          bundle file you move yourself between the Sleeves games. Import
          merges monotonically (union/max, never sums) into a display-only
          record here: level {progression.level} ·{' '}
          {Object.keys(progression.achievements).length} achievements ·{' '}
          {progression.completedQuests.length} quests. It grants no
          currency, items or stats.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="sleeves-chip"
            onClick={() => {
              const snapshot = progressionFromRecords({
                level: stats.level,
                experience: stats.xp,
                achievementIds,
                unlockedAbilityIds: stats.unlockedSkills,
                counters: {
                  'hostiles-defeated': stats.defeatedCount,
                  'caravan-deliveries': ledger.deliveries,
                },
              });
              const merged = importProgressionBundle(
                exportProgressionBundle(snapshot), progression);
              const next = merged.ok ? merged.progression : snapshot;
              setProgression(next);
              saveCrossGameProgression(next);
              download('five-sleeves-cross-game-progression.json',
                exportProgressionBundle(next));
              say('Cross-game progression bundle exported.', true);
            }}
          >
            Export bundle
          </button>
          <button
            type="button"
            className="sleeves-chip"
            onClick={() => bundleInputRef.current?.click()}
          >
            Import bundle
          </button>
          <input
            ref={bundleInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Import cross-game progression bundle"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              void file.text().then((text) => {
                const result = importProgressionBundle(text, progression);
                if (!result.ok) {
                  say(`Bundle not imported: ${result.error}.`, false);
                  return;
                }
                setProgression(result.progression);
                saveCrossGameProgression(result.progression);
                say(`Bundle from ${result.sourceGame} merged (display-only).`, true);
              });
            }}
          />
        </div>
      </section>

      <section aria-labelledby="host-mods">
        <h2 id="host-mods" className="sleeves-heading">Offline Personal Mods</h2>
        <p className="sleeves-note mt-2">
          Declarative settings tweaks only (.platinum-mod.json), offline and
          owner-matched — never online, ranked or multiplayer, never for
          guests or another account, and never stats or currency. Applied
          tweaks are a temporary overlay: never saved, and removed when
          you leave menu/story play. No Sanctuary account is wired into
          this build yet, so type the same owner id the mod file carries.
        </p>
        <label className="mt-3 flex items-center gap-2 text-xs">
          Owner id
          <input
            type="text"
            value={ownerId}
            onChange={(event) => setOwnerId(event.target.value)}
            placeholder="e.g. platinum"
            autoComplete="off"
            className="sleeves-select"
          />
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="sleeves-chip"
            disabled={!ownerId.trim()}
            title={ownerId.trim() ? 'Download your current settings as a mod file' : 'Type an owner id first'}
            onClick={() => {
              download('my-settings.platinum-mod.json',
                exportSettingsMod({ ownerAccountId: ownerId, settings }));
              say('Settings mod exported.', true);
            }}
          >
            Export my settings as mod
          </button>
          <button
            type="button"
            className="sleeves-chip"
            disabled={!ownerId.trim()}
            title={ownerId.trim() ? 'Apply a mod file to your settings' : 'Type an owner id first'}
            onClick={() => modInputRef.current?.click()}
          >
            Import &amp; apply mod
          </button>
          <input
            ref={modInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Import offline personal mod"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              void file.text().then((text) => {
                const result = applyModToSettings({
                  modText: text, ownerAccountId: ownerId, mode, settings,
                });
                if (result.ok && result.transient) onSettingsChange(result.settings);
                say(result.message, result.ok);
              });
            }}
          />
          {modOverlayActive(settings) && (
            <button
              type="button"
              className="sleeves-chip"
              style={{ minHeight: 44 }}
              onClick={() => {
                onSettingsChange(clearModOverlay(settings));
                say('Mod overlay removed — your own settings are restored.', true);
              }}
            >
              Remove mod overlay ({settings.modOverlay?.appliedTweaks.length ?? 0} tweaks)
            </button>
          )}
        </div>
      </section>

      <section aria-labelledby="host-media">
        <h2 id="host-media" className="sleeves-heading">Region Media</h2>
        <p className="sleeves-note mt-2">
          Current region cue: {bgm.title} ({bgm.source === 'real-rendition'
            ? 'real Platinum rendition' : 'synth fallback until a rendition is pinned'}).
          {' '}Domain icons and animation frames ship with the build; masters never do.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {(['domain-wind', 'domain-water', 'domain-earth', 'domain-fire', 'identity-darkness-spirit'] as const).map((id) => {
            const path = iconPath(id);
            return path ? (
              <img
                key={id}
                src={`${import.meta.env.BASE_URL}${path}`}
                alt={id.replace(/-/g, ' ')}
                width={28}
                height={28}
                loading="lazy"
              />
            ) : null;
          })}
          <button
            type="button"
            className="sleeves-chip"
            onClick={() => soundFX.playCatalogueSfx('level.up')}
          >
            Test catalogue SFX
          </button>
        </div>
      </section>

      {notice && (
        <p role="status" aria-live="polite" className="text-xs text-cyan-200">{notice}</p>
      )}
    </div>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ElementDomain, MusicTrackId, PlayerStats } from '../types/game';
import { useFocusTrap } from './accessibility';
import {
  CANON, LOCAL_HANDOVER_HOST, MEDIA_CATALOGUE, SLEEVE_SCREEN, WAYPOINTS,
  annotateWaypoint, cipherAvailable, createNavigation, evaluateFastTravel,
  guidanceTo, mediaBlockReason, resolveMediaUri, sleeveTheme, suggestedRoute,
  transitionPlan, travelTimes, waypointById, type SleeveAppId,
} from '../game/handoverSystems';

interface Props {
  stats: PlayerStats;
  reducedMotion: boolean;
  onClose: () => void;
  onOpenMap: () => void;
  onOpenInventory: () => void;
  onOpenSkills: () => void;
  onOpenSettings: () => void;
  onMusicTrackChange: (track: MusicTrackId) => void;
}

/**
 * Sleeve Screen — forearm holographic tablet (16:10, not a phone).
 * Apps delegate to existing owners (WorldMap/Shop/Skills/Settings/audio);
 * Navigation/Media/Developer panels are internal. Developer app is absent
 * unless the host gates the user in (LOCAL_HANDOVER_HOST: no auth, hidden).
 * Ajaye's blue Sleeve is LEFT forearm only; Dark/Cipher are not domains.
 */
export const SleeveScreen: React.FC<Props> = ({
  stats, reducedMotion, onClose, onOpenMap, onOpenInventory, onOpenSkills,
  onOpenSettings, onMusicTrackChange,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [app, setApp] = useState<SleeveAppId | null>(null);
  const [waypointId, setWaypointId] = useState('tower-wind');
  const [notice, setNotice] = useState('');
  const host = LOCAL_HANDOVER_HOST;
  const apps = host.sleeveApps();
  const theme = sleeveTheme(stats.activeDomain as ElementDomain);
  const plan = transitionPlan('sleeve-open', reducedMotion);
  useFocusTrap(panelRef, { onEscape: () => (app ? setApp(null) : onClose()) });

  const nav = useMemo(() => createNavigation({
    isDiscovered: ['training-yard', 'settlement-centre'],
    isStabilised: stats.towerStabilized ? ['tower-wind'] : [],
  }), [stats.towerStabilized]);
  const target = waypointById(waypointId) ?? WAYPOINTS[0];
  const annotated = annotateWaypoint(target, {
    isDiscovered: ['training-yard', 'settlement-centre'],
    isStabilised: stats.towerStabilized ? ['tower-wind'] : [],
  });
  // Atlas guidance is planned from the Training Yard centre: the playable
  // Sector 01 coordinates (+/-68) are a different space and are never
  // plotted as Blueprint A coordinates.
  const guidance = guidanceTo({ x: 0, z: 0 }, target.position);
  const times = travelTimes(guidance.distance);
  const fastTravel = evaluateFastTravel(
    { destinationId: target.id, requestId: 'sleeve-screen-preview' },
    {
      firstTowerStabilised: stats.towerStabilized,
      discoveredIds: ['training-yard', 'settlement-centre'],
      stabilisedTowerIds: stats.towerStabilized ? ['tower-wind'] : [],
      originWaypointId: 'training-yard', cash: stats.coins,
    },
  );

  const openApp = (id: SleeveAppId) => {
    if (id === 'map') { onClose(); onOpenMap(); return; }
    if (id === 'inventory') { onClose(); onOpenInventory(); return; }
    if (id === 'skills') { onClose(); onOpenSkills(); return; }
    if (id === 'settings') { onClose(); onOpenSettings(); return; }
    setApp(id);
  };

  return (
    <div className="sleeves-shell pointer-events-auto fixed inset-0 z-40 flex items-center justify-center p-3">
      <div
        ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="sleeve-screen-title" tabIndex={-1}
        data-transition-route={plan.route} data-transition-ms={plan.durationMs}
        className="sleeves-glass sleeves-circuit relative z-10 max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl p-4 shadow-2xl sm:aspect-[16/10] sm:p-5"
        style={{ borderColor: theme, boxShadow: `0 0 32px ${theme}55` }}
      >
        <div className="flex items-start justify-between gap-3 border-b sleeves-hud-border pb-3">
          <div>
            <h3 id="sleeve-screen-title" className="sleeves-heading" style={{ color: theme }}>
              Sleeve Screen — {stats.activeDomain === 'cipher' ? 'Wind' : stats.activeDomain}
            </h3>
            <p className="text-xs sleeves-hud-muted">
              {SLEEVE_SCREEN.form} · {SLEEVE_SCREEN.aspect} · Ajaye: blue Sleeve, LEFT forearm only ·
              Lv {stats.level} · {stats.coins} shards · Tower {stats.towerStabilized ? 'stabilised (Rebind stabilises, does not fix)' : 'unstable'}
            </p>
            <p className="text-xs sleeves-hud-muted">
              Blueprint A disc r{CANON.discRadius} · four domains Wind/Water/Earth/Fire · Dark is not a domain ·
              Cipher {cipherAvailable(stats.towerStabilized) ? 'available (first tower stabilised)' : 'appears after the first tower'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Sleeve Screen"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 sleeves-hud-muted sleeves-hud-hover-track sleeves-hud-hover-text">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!app && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3" role="group" aria-label="Sleeve Screen apps">
            {apps.map((a) => (
              <button key={a.id} type="button" onClick={() => openApp(a.id)}
                className="sleeves-chip min-h-16 flex-col !rounded-xl px-3 py-3 text-left">
                <span className="font-bold">{a.label}</span>
                <span className="text-[11px] opacity-70">{a.owner}</span>
              </button>
            ))}
          </div>
        )}

        {app && (
          <div className="mt-4">
            <button type="button" className="sleeves-chip mb-3" onClick={() => setApp(null)}>← Apps</button>
            {app === 'navigation' && (
              <section aria-label="Blueprint A navigation and travel">
                <label className="text-xs sleeves-hud-soft" htmlFor="sleeve-waypoint">Waypoint (exact Blueprint A coords, vector map — concept art is not navigation)</label>
                <select id="sleeve-waypoint" className="sleeves-select mt-1 w-full" value={waypointId}
                  onChange={(e) => { setWaypointId(e.target.value); nav.setWaypoint(e.target.value); }}>
                  {nav.listWaypoints().map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.marker === 'stabilised' ? '✓ ' : w.marker === 'undiscovered' ? '? ' : ''}{w.label} ({w.position.x}, {w.position.z})
                    </option>
                  ))}
                </select>
                <p className="mt-3 text-sm sleeves-hud-text">
                  From Training Yard (0, 0): {Math.round(guidance.distance)} units {guidance.cardinal}
                  {' '}({guidance.bearingDeg.toFixed(0)}°) · route {suggestedRoute({ x: 0, z: 0 }, target).map((p) => `(${p.x}, ${p.z})`).join(' → ')}
                </p>
                <p className="text-xs sleeves-hud-muted">
                  Walk {(times.walkSec / 60).toFixed(1)} min · sprint-cycle road {(times.sprintCycleRoadSec / 60).toFixed(1)} min ·
                  mount gallop {(times.mountGallopSec / 60).toFixed(1)} min · car cruise {(times.carCruiseSec / 60).toFixed(1)} min
                  {' '}(proposals, scale kept, not playtested)
                </p>
                <p className="mt-2 text-xs text-amber-200" role="status">
                  Fast travel: {fastTravel.ok ? `eligible, ${fastTravel.cost} Shards — execute from the World Map [M] inside a settlement safe zone` : fastTravel.reason}
                  {annotated.marker === 'stabilised' ? ' · stabilised tower (gold ✓)' : ''}
                </p>
              </section>
            )}
            {app === 'media' && (
              <section aria-label="Media radio gallery video">
                <ul className="space-y-2">
                  {MEDIA_CATALOGUE.map((e) => {
                    const surface = e.section === 'radio' ? 'radio' : e.section === 'video' ? 'studio-intro' : 'gallery';
                    const uri = resolveMediaUri(e, surface);
                    const blocked = mediaBlockReason(e, surface);
                    return (
                      <li key={`${e.section}-${e.id}-${e.title}`} className="flex flex-wrap items-center gap-2 text-sm sleeves-hud-text">
                        <span className="font-semibold">{e.title}</span>
                        <span className="text-xs sleeves-hud-muted">{e.section} · {e.id}</span>
                        {e.section === 'radio' && e.fallbackTrack && (
                          <button type="button" className="sleeves-chip" onClick={() => {
                            onMusicTrackChange(e.fallbackTrack as MusicTrackId);
                            setNotice(uri ? `Radio: ${e.title} (hash-pinned rendition via audio owner)` : `Radio fallback: ${e.title} — ${blocked}`);
                          }}>Play</button>
                        )}
                        {e.section === 'gallery' && uri && (
                          <img src={`${import.meta.env.BASE_URL}${uri}`} alt={`${e.title} (Unity background rendition)`} className="h-12 w-20 rounded object-cover" loading="lazy" />
                        )}
                        {e.section === 'video' && uri && (
                          <video src={`${import.meta.env.BASE_URL}${uri}`} controls preload="metadata" className="max-h-40 w-full rounded" aria-label={e.title} />
                        )}
                        {blocked && <span className="text-xs text-amber-200">{blocked}</span>}
                      </li>
                    );
                  })}
                </ul>
                {notice && <p className="mt-2 text-xs sleeves-hud-soft" role="status">{notice}</p>}
              </section>
            )}
            {app === 'developer' && (
              <section aria-label="Developer Settings">
                {host.devTools.visible ? host.devTools.commands.map((c) => (
                  <button key={c.id} type="button" className="sleeves-chip m-1"
                    onClick={() => setNotice(host.devTools.run(c.id).message)}>{c.label}</button>
                )) : <p className="text-sm sleeves-hud-soft">Developer Settings hidden: host has not gated this user in.</p>}
                {notice && <p className="mt-2 text-xs sleeves-hud-soft" role="status">{notice}</p>}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

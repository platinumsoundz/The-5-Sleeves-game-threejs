import React, { useRef, useState } from 'react';
import { Compass, MapPin, ShieldCheck, Skull, X } from 'lucide-react';
import { MinimapSnapshot, MissionObjective, PlayerStats } from '../types/game';
import { DISEASE_INFO, WEATHER_OPTIONS, WORLD_ZONES } from '../game/canon';
import {
  ATLAS_DISC,
  ATLAS_ROADS,
  ATLAS_SETTLEMENTS,
  atlasMapMarkers,
  atlasPointPercent,
  atlasToDiorama,
  dioramaToAtlas,
  fastTravelDestinations,
} from '../game/atlasMirror';
import { REGION_DRESSING, REGION_DRESSING_TOTALS } from '../game/regionDressing';
import { useFocusTrap } from './accessibility';
import { UnityBackground } from './UnityBackground';
import { RegionLoadingArt } from './HandoverMedia';
import { NAV_MAP_REGIONS, handoverMediaUri, navMapSlot, type NavMapRegion } from '../game/presentation';
import {
  dioramaDiscPercent, headingDegFromYaw, tacticalDiameterPercent, tacticalPercent,
} from '../game/mapProjection';
import {
  ROUTE_DESTINATIONS, ROUTE_PIN_EVENT, formatEta, loadRoutePin,
  planSpokeRoute, saveRoutePin,
} from '../game/routePlanner';
import {
  MINIMAP_MARKER_LEGEND, companionMarkers, friendlyNpcRows, objectiveMarker,
} from '../game/minimapMarkers';
import {
  SERVICE_DIRECTORY_LEGEND, SERVICE_KIND_META, SERVICE_KIND_ORDER,
  filterServiceEntries, nearestService, serviceOpenState,
  settlementServiceDirectory, type ServiceKind,
} from '../game/serviceDirectory';
import { hourLabel } from '../game/worldAtmosphere';

type MapTab = 'tactical' | 'atlas' | 'routes' | 'services' | 'regions';

interface WorldMapModalProps {
  stats: PlayerStats;
  minimap: MinimapSnapshot;
  onClose: () => void;
  /** Live gated fast travel (liveStations + handoverSystems judge). */
  /** Active quest objective marker (minimapMarkers.ts); display only. */
  missions?: MissionObjective[];
  fastTravel?: import('../game/liveStations').FastTravelView;
  onFastTravel?: (destinationId: string) => { ok: boolean; message: string };
  /** Real engine in-game hour (stats.worldHour via StoryHUD).
   *  Null/absent = world clock unavailable: trading hours are shown
   *  with no open-now claim, never an invented clock. */
  worldHour?: number | null;
}

const ATLAS_SETTLEMENT_MARKERS = atlasMapMarkers(['settlement']);
const ATLAS_TOWER_MARKERS = atlasMapMarkers(['tower']);
const ATLAS_ROAD_LINES = ATLAS_ROADS.map((road) => ({
  id: road.id,
  label: road.label,
  end: atlasPointPercent(road.points[road.points.length - 1]),
}));
const FAST_TRAVEL_DESTINATIONS = fastTravelDestinations();
const DISC_RING_SETTLEMENTS = (ATLAS_DISC.settlementRingRadius / ATLAS_DISC.radius) * 50;
const DISC_RING_TOWERS = (ATLAS_DISC.towerRingRadius / ATLAS_DISC.radius) * 50;

const DRESSING_DOTS = REGION_DRESSING.flatMap((dressing) => [
  ...dressing.placements.map((placement) => ({
    id: placement.id,
    title: `${placement.label} (${placement.position.x}, ${placement.position.z})`,
    palette: dressing.palette,
    enemy: false,
    ...atlasPointPercent(placement.position),
  })),
  ...dressing.enemies.map((enemy) => ({
    id: enemy.id,
    title: `${enemy.label} marker (${enemy.position.x}, ${enemy.position.z}) — display only, does not spawn`,
    palette: dressing.palette,
    enemy: true,
    ...atlasPointPercent(enemy.position),
  })),
]);
const spriteSrc = (spriteUri: string): string => `${import.meta.env.BASE_URL}${spriteUri}`;

function mapPercent(x: number, z: number): { left: string; top: string } {
  const { left, top } = tacticalPercent(x, z);
  return { left, top };
}

const TACTICAL_SETTLEMENTS = ATLAS_SETTLEMENTS.filter((entry) => !entry.isCentre).map(
  (entry) => ({ id: entry.id, label: entry.label, ...atlasToDiorama(entry.position) }),
);
const TACTICAL_ROADS = ATLAS_ROADS.map((road) => {
  const end = atlasToDiorama(road.points[road.points.length - 1]);
  const start = tacticalPercent(0, 0);
  const finish = tacticalPercent(end.x, end.z);
  return { id: road.id, label: road.label, start, finish };
});

export const WorldMapModal: React.FC<WorldMapModalProps> = ({ stats, minimap, onClose, missions = [], fastTravel, onFastTravel, worldHour = null }) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<MapTab>('tactical');
  const [tacticalMobilePane, setTacticalMobilePane] = useState<'map' | 'intel'>('map');
  const [navRegion, setNavRegion] = useState<NavMapRegion>('whole');
  const [navFailed, setNavFailed] = useState(false);
  const [travelNotice, setTravelNotice] = useState('');
  const [routeDestId, setRouteDestId] = useState<string>(
    () => loadRoutePin(typeof localStorage !== 'undefined' ? localStorage : null)?.id ?? 'tower-wind');
  const [pinnedId, setPinnedId] = useState<string | null>(
    () => loadRoutePin(typeof localStorage !== 'undefined' ? localStorage : null)?.id ?? null);
  const [serviceKind, setServiceKind] = useState<'all' | ServiceKind>('all');
  const [serviceQuery, setServiceQuery] = useState('');
  const playerAtlas = dioramaToAtlas({ x: minimap.playerX, z: minimap.playerZ });
  const routePlan = planSpokeRoute(
    playerAtlas, routeDestId,
    { firstTowerStabilised: fastTravel?.towerStabilized });
  // Settlement service directory (serviceDirectory.ts): guidance only.
  const serviceDirectory = settlementServiceDirectory(playerAtlas);
  const visibleServiceIds = new Set(
    filterServiceEntries(serviceQuery, serviceKind).map((e) => e.placementId));
  const hasWorldHour = typeof worldHour === 'number'
    && Number.isFinite(worldHour);
  const nearest = serviceKind === 'all'
    ? null : nearestService(serviceKind, playerAtlas, { hour: worldHour });
  const pinSettlement = (settlementId: string) => {
    setRouteDestId(settlementId);
    saveRoutePin(settlementId, typeof localStorage !== 'undefined' ? localStorage : null);
    setPinnedId(settlementId);
    window.dispatchEvent(new Event(ROUTE_PIN_EVENT));
  };
  const toggleRoutePin = () => {
    const next = pinnedId === routeDestId ? null : routeDestId;
    saveRoutePin(next, typeof localStorage !== 'undefined' ? localStorage : null);
    setPinnedId(next);
    window.dispatchEvent(new Event(ROUTE_PIN_EVENT));
  };
  const navUri = handoverMediaUri(navMapSlot(navRegion));
  useFocusTrap(panelRef, { onEscape: onClose });
  const activeZone = WORLD_ZONES[stats.zoneId];
  const weatherMeta = WEATHER_OPTIONS.find((w) => w.id === stats.weather) ?? WEATHER_OPTIONS[0];
  const diseaseMeta = DISEASE_INFO[stats.disease];
  const playerPt = mapPercent(minimap.playerX, minimap.playerZ);
  const objective = objectiveMarker(missions);
  const companions = companionMarkers(minimap.npcs);
  const headingDeg = headingDegFromYaw(minimap.playerYaw);
  const playerDisc = dioramaDiscPercent(minimap.playerX, minimap.playerZ);
  const towerPt = mapPercent(0, -20);
  const cipherPt = mapPercent(-4.8, 12.5);
  const scoutPt = mapPercent(5.5, 14.5);
  const sanctuaryPt = mapPercent(0, 14);
  const trainingPt = mapPercent(7.4, 17.5);
  const westDeckPt = mapPercent(-30, 9.5);
  const eastDeckPt = mapPercent(31, -3);
  const northDeckPt = mapPercent(0, -34.5);

  return (
    <div className="sleeves-shell pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4">
      <UnityBackground context="pause" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="world-map-title" tabIndex={-1} className="sleeves-glass sleeves-circuit relative z-10 flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl p-3.5 shadow-2xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b sleeves-hud-border pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="shrink-0 rounded-lg bg-emerald-500/20 p-2 text-emerald-400">
              <Compass className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 id="world-map-title" className="sleeves-heading">Sector 01 Open-World Tactical Map</h3>
              <p className="text-xs sleeves-hud-muted">
                2036 Open World · Central ±84m &amp; Outer Frontier ±142m · Settlements, Glider Decks &amp; Tower 01 [M]
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 sleeves-hud-muted sleeves-hud-hover-track sleeves-hud-hover-text"
            aria-label="Close World Map"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-2.5 flex flex-wrap gap-1.5" role="tablist" aria-label="World map views">
          {[
            { id: 'tactical' as const, label: 'Tactical' },
            { id: 'atlas' as const, label: 'Disc Atlas' },
            { id: 'routes' as const, label: 'Travel & Routes' },
            { id: 'services' as const, label: 'Services' },
            { id: 'regions' as const, label: 'Regions' },
          ].map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              onClick={() => setTab(entry.id)}
              className={`min-h-11 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                tab === entry.id
                  ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                  : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted sleeves-hud-hover-text'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="mt-2.5 min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === 'tactical' && (
            <>
              <div className="mb-2 grid grid-cols-2 gap-1.5 lg:hidden" role="group" aria-label="Mobile tactical pane">
                <button
                  type="button"
                  aria-pressed={tacticalMobilePane === 'map'}
                  onClick={() => setTacticalMobilePane('map')}
                  className={`min-h-11 rounded-lg border px-2 py-1 text-xs font-bold ${
                    tacticalMobilePane === 'map'
                      ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200'
                      : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                  }`}
                >
                  Tactical Map
                </button>
                <button
                  type="button"
                  aria-pressed={tacticalMobilePane === 'intel'}
                  onClick={() => setTacticalMobilePane('intel')}
                  className={`min-h-11 rounded-lg border px-2 py-1 text-xs font-bold ${
                    tacticalMobilePane === 'intel'
                      ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200'
                      : 'sleeves-hud-border sleeves-hud-inset sleeves-hud-muted'
                  }`}
                >
                  Zone Intel &amp; Key
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {/* Interactive 2D World Map Canvas */}
              <div className={`${tacticalMobilePane === 'map' ? 'block' : 'hidden'} relative mx-auto aspect-square w-full max-w-[min(100%,56dvh)] overflow-hidden rounded-xl border sleeves-hud-border sleeves-hud-inset lg:col-span-2 lg:block lg:max-w-none`} role="img" aria-label={`Tactical map of Sector 01. You are in ${activeZone.name}. Tower 01 is north, Sanctuary south-west, Hydro Docks east.`}>
                <div
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(103,232,249,.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(103,232,249,.35) 1px, transparent 1px)',
                    backgroundSize: '12.5% 12.5%',
                  }}
                />
                <div
                  className="pointer-events-none absolute sleeves-hud-inset"
                  style={{
                    left: mapPercent(-3, 0).left, top: mapPercent(0, -54).top,
                    width: `${tacticalDiameterPercent(3)}%`,
                    height: `${((58 + 54) / 168) * 100}%`,
                  }}
                />
                <div
                  className="pointer-events-none absolute sleeves-hud-inset"
                  style={{
                    left: mapPercent(-57, 0).left, top: mapPercent(0, 2.7).top,
                    width: `${(114 / 168) * 100}%`,
                    height: `${(5.6 / 168) * 100}%`,
                  }}
                />
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                  {TACTICAL_ROADS.map((road) => (
                    <line
                      key={road.id}
                      x1={road.start.xPercent} y1={road.start.yPercent}
                      x2={road.finish.xPercent} y2={road.finish.yPercent}
                      className="stroke-cyan-300/35" strokeWidth={0.7}
                    >
                      <title>{road.label}</title>
                    </line>
                  ))}
                </svg>
                {TACTICAL_SETTLEMENTS.map((settlement) => (
                  <div
                    key={settlement.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
                    style={mapPercent(settlement.x, settlement.z)}
                    title={settlement.label}
                  >
                    <div className="mx-auto h-3 w-3 rounded-full border-2 sleeves-hud-marker bg-emerald-500 shadow" />
                    <span className="mt-0.5 block whitespace-nowrap text-[9px] font-bold text-emerald-200">
                      {settlement.label.replace(' Settlement', '').replace(' (Darkness-spirit identity — not a domain)', '')}
                    </span>
                  </div>
                ))}

                <div
                  className="pointer-events-none absolute border border-purple-500/40 bg-purple-950/35"
                  style={{ left: '16%', top: '3%', width: '68%', height: '34%' }}
                >
                  <span className="p-2 text-[10px] font-bold text-purple-300">North Tower Sector 01 &amp; Citadel</span>
                </div>
                <div
                  className="pointer-events-none absolute border border-amber-500/35 bg-amber-950/25"
                  style={{ left: '2%', top: '38%', width: '34%', height: '56%' }}
                >
                  <span className="p-2 text-[10px] font-bold text-amber-300">West Blighted Ashlands</span>
                </div>
                <div
                  className="pointer-events-none absolute border border-sky-500/35 bg-sky-950/25"
                  style={{ right: '2%', top: '38%', width: '34%', height: '56%' }}
                >
                  <span className="block p-2 text-right text-[10px] font-bold text-sky-300">
                    East Storm &amp; Forge Ridge
                  </span>
                </div>

                <div
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-emerald-400/70 bg-emerald-500/10"
                  style={{
                    left: sanctuaryPt.left,
                    top: sanctuaryPt.top,
                    width: `${tacticalDiameterPercent(12.1)}%`,
                    height: `${tacticalDiameterPercent(12.1)}%`,
                  }}
                >
                  <div className="mt-1.5 text-center text-[10px] font-bold text-emerald-300">
                    Sanctuary (Safe)
                  </div>
                </div>

                {[
                  { pt: westDeckPt, label: 'Ashlands Glider Tower' },
                  { pt: eastDeckPt, label: 'Forge Skyline Deck' },
                  { pt: northDeckPt, label: 'Citadel Lookout' },
                ].map((deck, idx) => (
                  <div
                    key={`deck-${idx}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={deck.pt}
                    title={deck.label}
                  >
                    <div className="h-3 w-3 rounded-sm border border-sky-200 bg-sky-500/80" />
                  </div>
                ))}

                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                  style={trainingPt}
                  title="Sanctuary Training Dojo Pad"
                >
                  <div className="h-3 w-3 rounded-full border border-amber-200 bg-amber-500/80" />
                </div>

                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
                  style={towerPt}
                  title="Rebind Tower 01"
                >
                  <div className="mx-auto h-4 w-4 rotate-45 border-2 sleeves-hud-marker bg-purple-500 shadow" />
                  <span className="mt-1 block whitespace-nowrap text-[10px] font-bold text-purple-200">
                    Tower 01
                  </span>
                </div>

                <div className="absolute -translate-x-1/2 -translate-y-1/2" style={cipherPt} title="Cipher Terminal">
                  <div className="h-2.5 w-2.5 rounded-sm border border-sky-200 bg-sky-400" />
                </div>
                <div className="absolute -translate-x-1/2 -translate-y-1/2" style={scoutPt} title="Settlement Scout">
                  <div className="h-2.5 w-2.5 rounded-sm border border-amber-200 bg-amber-400" />
                </div>

                {minimap.pylons.map((p, idx) => (
                  <div
                    key={`map-pylon-${idx}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={mapPercent(p.x, p.z)}
                    title={`Elemental Pylon (${p.activated ? 'Aligned' : 'Dormant'})`}
                  >
                    <div
                      className="flex h-4 w-4 items-center justify-center rounded border sleeves-hud-marker text-[9px] font-black sleeves-hud-on-accent"
                      style={{ backgroundColor: p.color, opacity: p.activated ? 1 : 0.65 }}
                    >
                      {p.label ?? 'P'}
                    </div>
                  </div>
                ))}

                {minimap.medPods.map((pod, idx) => (
                  <div
                    key={`map-pod-${idx}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={mapPercent(pod.x, pod.z)}
                    title="Rebind Med-Pod"
                  >
                    <div className={`h-2.5 w-2.5 rounded-full border sleeves-hud-marker ${pod.ready ? 'bg-teal-400' : 'sleeves-hud-track'}`} />
                  </div>
                ))}

                {(minimap.covers ?? []).map((cov, idx) => (
                  <div key={`map-cover-${idx}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={mapPercent(cov.x, cov.z)} title="Hardlight Shield Cover">
                    <div className="h-2 w-3.5 rounded-sm border border-emerald-200 bg-emerald-500" />
                  </div>
                ))}

                {minimap.coins.map((c, idx) => (
                  <div key={`map-coin-${idx}`} className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400" style={mapPercent(c.x, c.z)} />
                ))}

                {(minimap.crates ?? []).filter((cr) => !cr.opened).map((cr, idx) => (
                  <div key={`map-crate-${idx}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={mapPercent(cr.x, cr.z)} title="Rebind Supply Crate [E]">
                    <div className="h-2.5 w-2.5 rotate-45 border border-cyan-200 bg-cyan-400" />
                  </div>
                ))}

                {friendlyNpcRows(minimap.npcs).map((npc, idx) => (
                  <div key={`map-npc-${idx}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={mapPercent(npc.x, npc.z)} title={`Friendly NPC (${npc.role})`}>
                    <div className="h-2.5 w-2.5 rounded-full border sleeves-hud-marker bg-sky-400" />
                  </div>
                ))}

                {companions.map((companion) => (
                  <div key={`map-companion-${companion.id}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={mapPercent(companion.x, companion.z)} title={companion.label}>
                    <div className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-extrabold ${companion.downed ? 'border-dashed border-rose-200 bg-rose-950 text-rose-100' : 'sleeves-hud-marker bg-teal-500 sleeves-hud-text'}`}>
                      {companion.downed ? companion.glyph : companion.initial}
                    </div>
                  </div>
                ))}

                {objective && (
                  <div className="absolute -translate-x-1/2 -translate-y-1/2 text-center" style={mapPercent(objective.dioramaPosition.x, objective.dioramaPosition.z)} title={objective.label}>
                    <div className="text-lg font-extrabold leading-none text-amber-300 [text-shadow:0_0_4px_#060a24]">{objective.glyph}</div>
                    <span className="mt-0.5 block max-w-[110px] text-[10px] font-bold leading-tight text-amber-200">{objective.title}</span>
                  </div>
                )}

                {(minimap.vehicles ?? []).map((veh, idx) => (
                  <div key={`map-veh-${idx}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={mapPercent(veh.x, veh.z)} title={veh.occupied ? 'Active Vehicle' : 'Drivable Vehicle [E]'}>
                    <div className={`h-2.5 w-3.5 rounded-sm border ${veh.occupied ? 'sleeves-hud-marker bg-cyan-300' : 'border-amber-200 bg-amber-400'}`} />
                  </div>
                ))}

                {(minimap.wildlife ?? []).map((ani, idx) => (
                  <div key={`map-wild-${idx}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={mapPercent(ani.x, ani.z)} title={`Wildlife: ${ani.kind}`}>
                    <div className={`h-1.5 w-1.5 rounded-full ${stats.equippedModules.includes('tactical-scanner') ? 'bg-lime-300 ring-1 ring-lime-200/70' : 'bg-lime-400/70'}`} />
                  </div>
                ))}

                {minimap.enemies.map((e, idx) => (
                  <div
                    key={`map-enemy-${idx}`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      e.isBoss ? 'h-3.5 w-3.5 border-2 border-amber-300 bg-rose-600' : 'h-2 w-2 bg-rose-400'
                    }`}
                    style={mapPercent(e.x, e.z)}
                    title={e.isBoss ? 'Corrupted Tower Warden' : 'Corrupted Hostile'}
                  />
                ))}

                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                  style={{
                    left: playerPt.left,
                    top: playerPt.top,
                    transform: `translate(-50%, -50%) rotate(${headingDeg}deg)`,
                  }}
                  title="Your Operative"
                >
                  <div className="h-0 w-0 border-b-[14px] border-l-[7px] border-r-[7px] border-b-white border-l-transparent border-r-transparent drop-shadow" />
                </div>
              </div>

              {/* Sector Intel & Legend */}
              <div className={`${tacticalMobilePane === 'intel' ? 'flex' : 'hidden'} flex-col justify-between gap-2.5 lg:flex`}>
                <div className="space-y-3 rounded-xl border sleeves-hud-border sleeves-hud-inset p-3.5">
                  <div>
                    <div className="text-[11px] font-semibold sleeves-hud-muted">Current Biome Zone</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-sm font-bold sleeves-hud-text">
                      <MapPin className="h-4 w-4 shrink-0" style={{ color: activeZone.badgeColor }} />
                      <span>{activeZone.name}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed sleeves-hud-muted">{activeZone.subtitle}</p>
                  </div>

                  <div className="border-t sleeves-hud-border pt-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="sleeves-hud-muted">Weather Front</span>
                      <span className="font-semibold text-sky-300">{weatherMeta.label}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] sleeves-hud-muted">{weatherMeta.effect}</div>
                  </div>

                  <div className="border-t sleeves-hud-border pt-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="sleeves-hud-muted">Bio-Status</span>
                      <span className="font-semibold" style={{ color: diseaseMeta.color }}>
                        {stats.immunityTimer > 0
                          ? `Immune (${Math.ceil(stats.immunityTimer)}s)`
                          : diseaseMeta.name}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums sleeves-hud-muted">
                      <span>Contamination</span>
                      <span>{Math.round(stats.contamination)}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full sleeves-hud-inset">
                      <div
                        className="h-full bg-amber-400 transition-all"
                        style={{ width: `${Math.min(100, stats.contamination)}%` }}
                      />
                    </div>
                  </div>

                  <div className="border-t sleeves-hud-border pt-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="sleeves-hud-muted">Sector Threat Heat</span>
                      <span className="flex items-center gap-1 font-bold text-amber-300">
                        <Skull className="h-3.5 w-3.5 text-rose-400" />
                        {stats.wantedLevel} / 5 Stars
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] sleeves-hud-muted">
                      Return inside the green Sanctuary border to cool Threat Heat and purge ailments.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border sleeves-hud-border sleeves-hud-inset p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold sleeves-hud-text">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    Map Key
                  </div>
                  <div className="grid grid-cols-2 gap-y-1.5 text-[11px] sleeves-hud-soft">
                    <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rotate-45 bg-purple-500" />Tower 01</div>
                    <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-rose-400" />Hostiles</div>
                    <div className="col-span-2 flex items-center gap-2">{MINIMAP_MARKER_LEGEND}{objective ? ` — ${objective.title} at ${objective.placeLabel}` : ''}</div>
                    <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />Elemental Pylons</div>
                    <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-teal-400" />Med-Pods</div>
                    <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400" />Rebind Shards</div>
                    <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />Cipher Terminal</div>
                    <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm border border-sky-200 bg-sky-500/80" />Glider Decks</div>
                    <div className="flex items-center gap-2"><span className="h-2 w-3 rounded-sm border border-amber-200 bg-amber-400" />Vehicles</div>
                    <div className="flex items-center gap-2"><span className="h-2 w-2 rotate-45 border border-cyan-200 bg-cyan-400" />Supply Crates</div>
                    <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-lime-400" />Wildlife &amp; NPCs</div>
                  </div>
                </div>
              </div>
              </div>
            </>
          )}

          {tab === 'atlas' && (
            <section
              aria-label={`Blueprint A disc atlas, radius ${ATLAS_DISC.radius}. Training Yard at centre (0, 0), five settlements on ring ${ATLAS_DISC.settlementRingRadius}, five towers on ring ${ATLAS_DISC.towerRingRadius}, five spoke roads. Dark is a Darkness-spirit identity, not a domain.`}
              className="rounded-xl border sleeves-hud-border sleeves-hud-inset p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold sleeves-hud-text">Blueprint A Disc Atlas (locked)</h4>
                  <span className="text-[11px] sleeves-hud-muted">
                    Disc r{ATLAS_DISC.radius} · settlements r{ATLAS_DISC.settlementRingRadius} · towers r{ATLAS_DISC.towerRingRadius}
                  </span>
                </div>
                <label className="flex items-center gap-2 text-[11px] font-semibold sleeves-hud-soft">
                  <span>Region View</span>
                  <select
                    aria-label="Blueprint A navigation map region"
                    value={navRegion}
                    onChange={(e) => { setNavRegion(e.target.value as NavMapRegion); setNavFailed(false); }}
                    className="sleeves-select min-h-11 text-xs uppercase"
                  >
                    {NAV_MAP_REGIONS.map((region) => (
                      <option key={region} value={region}>
                        {region.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="mt-3 grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
                <div className="relative mx-auto aspect-square w-full max-w-[min(320px,50dvh)]">
                  {navUri && !navFailed && (
                    <img
                      src={`${import.meta.env.BASE_URL}${navUri}`}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      decoding="async"
                      data-media-slot={navMapSlot(navRegion)}
                      className="absolute inset-0 h-full w-full rounded-lg object-contain opacity-85"
                      onError={() => setNavFailed(true)}
                    />
                  )}
                  <svg
                    viewBox="0 0 100 100"
                    className="relative aspect-square w-full rounded-lg border sleeves-hud-border sleeves-hud-inset"
                    role="img"
                    aria-label={`Disc map. ${[...ATLAS_SETTLEMENT_MARKERS, ...ATLAS_TOWER_MARKERS].map((m) => `${m.label} (${m.position.x}, ${m.position.z})`).join('; ')}.`}
                  >
                    <circle cx={50} cy={50} r={50} className="sleeves-hud-fill-inset sleeves-hud-stroke-soft" strokeWidth={0.5} />
                    <circle cx={50} cy={50} r={DISC_RING_TOWERS} className="fill-none sleeves-hud-stroke-soft" strokeWidth={0.4} />
                    <circle cx={50} cy={50} r={DISC_RING_SETTLEMENTS} className="fill-none sleeves-hud-stroke-soft" strokeWidth={0.4} />
                    {ATLAS_ROAD_LINES.map((road) => (
                      <line key={road.id} x1={50} y1={50} x2={road.end.xPercent} y2={road.end.yPercent} className="sleeves-hud-stroke-soft" strokeWidth={0.7}>
                        <title>{road.label}</title>
                      </line>
                    ))}
                    {DRESSING_DOTS.map((dot) => (
                      <circle key={dot.id} cx={dot.xPercent} cy={dot.yPercent} r={dot.enemy ? 1.1 : 0.8} fill={dot.palette} fillOpacity={dot.enemy ? 0.95 : 0.55} stroke={dot.enemy ? 'var(--sleeves-text)' : 'none'} strokeWidth={0.3}>
                        <title>{dot.title}</title>
                      </circle>
                    ))}
                    {ATLAS_TOWER_MARKERS.map((marker) => (
                      <g key={marker.id}>
                        <rect x={marker.xPercent - 1.6} y={marker.yPercent - 1.6} width={3.2} height={3.2} transform={`rotate(45 ${marker.xPercent} ${marker.yPercent})`} className="fill-purple-500 sleeves-hud-stroke-marker" strokeWidth={0.4}>
                          <title>{`${marker.label} (${marker.position.x}, ${marker.position.z})`}</title>
                        </rect>
                        <text x={marker.xPercent} y={marker.yPercent - 2.6} textAnchor="middle" className="fill-purple-200 text-[3.2px] font-bold">
                          {marker.label.replace(' Tower', '').replace(' (Darkness-spirit identity — not a domain)', '')}
                        </text>
                      </g>
                    ))}
                    {ATLAS_SETTLEMENT_MARKERS.map((marker) => (
                      <g key={marker.id}>
                        <circle cx={marker.xPercent} cy={marker.yPercent} r={marker.id === 'training-yard' ? 2.2 : 1.8} className={marker.id === 'training-yard' ? 'fill-amber-400 sleeves-hud-stroke-marker' : 'fill-emerald-400 sleeves-hud-stroke-marker'} strokeWidth={0.4}>
                          <title>{`${marker.label} (${marker.position.x}, ${marker.position.z})`}</title>
                        </circle>
                        <text x={marker.xPercent} y={marker.yPercent + 4.6} textAnchor="middle" className="fill-emerald-200 text-[3.2px] font-bold">
                          {marker.id === 'training-yard'
                            ? 'Training Yard'
                            : marker.label.replace(' Settlement', '').replace(' (Darkness-spirit identity — not a domain)', '')}
                        </text>
                      </g>
                    ))}
                    <g transform={`translate(${playerDisc.xPercent} ${playerDisc.yPercent}) rotate(${headingDeg})`}>
                      <polygon points="0,-3.2 2.1,2.5 0,1.3 -2.1,2.5" className="sleeves-hud-fill-marker sleeves-hud-stroke-soft" strokeWidth={0.5}>
                        <title>Your position on the disc</title>
                      </polygon>
                    </g>
                  </svg>
                </div>
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] sleeves-hud-soft">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" /> Training Yard (0, 0)</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Settlement</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rotate-45 bg-purple-500" /> Tower</span>
                    <span className="sleeves-hud-muted">Dark ≠ domain</span>
                  </div>
                  <p className="text-[11px] leading-relaxed sleeves-hud-muted">
                    Coordinates are the locked Blueprint A values. Discovery is physical —
                    enter a settlement safe zone once and its node is recorded. Dark has a
                    settlement, road and tower as a Darkness-spirit identity — it is not a fifth
                    domain, and Cipher has no atlas entry.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setTab('routes')} className="sleeves-chip min-h-11 text-xs font-bold text-cyan-200">
                      Open Travel &amp; Routes →
                    </button>
                    <button type="button" onClick={() => setTab('services')} className="sleeves-chip min-h-11 text-xs font-bold text-emerald-200">
                      50 Settlement Services →
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {tab === 'routes' && (
            <section
              aria-label="Fast travel and spoke route planner"
              className="grid grid-cols-1 gap-3 rounded-xl border sleeves-hud-border sleeves-hud-inset p-3 sm:grid-cols-2"
            >
              <div>
                <h5 className="text-[11px] font-bold uppercase tracking-wider sleeves-hud-soft">
                  Fast travel — Rebind line (gated)
                </h5>
                  <p className="mt-1 text-[11px] sleeves-hud-muted">
                    {!fastTravel?.towerStabilized
                      ? 'Locked until Tower 01 is stabilised.'
                      : fastTravel.inCombat
                        ? 'Blocked in combat — break away first.'
                        : !fastTravel.originId
                          ? 'Stand inside a settlement safe zone to travel.'
                          : `From ${fastTravel.originId.replace('settlement-', '').replace('training-yard', 'Training Yard')} · ${fastTravel.shards} Shards carried (fare in Shards, never credits).`}
                  </p>
                  <ul className="mt-1.5 space-y-1 text-[11px] sleeves-hud-soft">
                    {FAST_TRAVEL_DESTINATIONS.map((destination) => {
                      const discovered = fastTravel?.discoveredIds.includes(destination.id) ?? false;
                      const isOrigin = fastTravel?.originId === destination.id;
                      const canTravel = Boolean(onFastTravel && fastTravel?.towerStabilized
                        && discovered && !isOrigin && fastTravel.originId && !fastTravel.inCombat);
                      return (
                        <li key={destination.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <span>
                            {destination.label}{' '}
                            <span className="tabular-nums sleeves-hud-muted">
                              ({destination.position.x}, {destination.position.z})
                            </span>
                          </span>
                          {isOrigin ? (
                            <span className="text-emerald-300">you are here</span>
                          ) : !discovered ? (
                            <span className="sleeves-hud-muted">undiscovered — walk the road first</span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canTravel}
                              onClick={() => {
                                const result = onFastTravel?.(destination.id);
                                if (result && !result.ok) setTravelNotice(result.message);
                              }}
                              className="sleeves-chip min-h-11 disabled:cursor-not-allowed disabled:opacity-50"
                              aria-label={`Fast travel to ${destination.label}`}
                            >
                              Travel
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {travelNotice && (
                    <p className="mt-2 text-[11px] text-amber-200" role="status">{travelNotice}</p>
                  )}
              </div>
              <div>
                  <h5 className="text-[11px] font-bold uppercase tracking-wider sleeves-hud-soft">
                    Spoke route planner — walk the road
                  </h5>
                  <label className="mt-1 block text-[11px] sleeves-hud-muted" htmlFor="route-destination">
                    Destination (settlements r2,300 · towers r3,700)
                  </label>
                  <select
                    id="route-destination"
                    className="sleeves-select mt-1 min-h-11 w-full"
                    value={routeDestId}
                    onChange={(e) => setRouteDestId(e.target.value)}
                  >
                    {ROUTE_DESTINATIONS.map((dest) => (
                      <option key={dest.id} value={dest.id}>
                        {dest.label}{dest.region === 'dark' ? ' — Darkness-spirit identity, not a domain' : ''}
                      </option>
                    ))}
                  </select>
                  {routePlan && (
                    <div className="mt-2 text-[11px] leading-relaxed sleeves-hud-soft" role="status">
                      {routePlan.arrived
                        ? <p>You are at {routePlan.destination.label}.</p>
                        : (
                          <>
                            <ol className="list-decimal space-y-0.5 pl-4">
                              {routePlan.legs.map((leg, i) => (
                                <li key={i}>
                                  {leg.fromLabel} → {leg.toLabel}: {leg.cardinal} {leg.bearingDeg}° · {leg.distance.toLocaleString()}m
                                </li>
                              ))}
                            </ol>
                            <p className="mt-1 tabular-nums">
                              Total {routePlan.totalDistance.toLocaleString()}m · walk {formatEta(routePlan.etaSec.walk)}
                              {' '}· sprint {formatEta(routePlan.etaSec.sprintCycle)}
                              {' '}· mount {formatEta(routePlan.etaSec.mountGallop)}
                            </p>
                          </>
                        )}
                      {routePlan.notes.map((note) => (
                        <p key={note} className="sleeves-hud-muted">{note}</p>
                      ))}
                      <button
                        type="button"
                        onClick={toggleRoutePin}
                        aria-pressed={pinnedId === routeDestId}
                        className="sleeves-chip mt-2 min-h-11"
                      >
                        {pinnedId === routeDestId
                          ? `◆ Waypoint pinned: ${routePlan.destination.label} — tap to clear`
                          : `◆ Pin waypoint: ${routePlan.destination.label} (minimap guidance only)`}
                      </button>
                    </div>
                  )}
              </div>
            </section>
          )}

          {tab === 'services' && (
            <section
              aria-label="Settlement services directory"
              className="rounded-xl border sleeves-hud-border sleeves-hud-inset p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="text-[11px] font-bold uppercase tracking-wider sleeves-hud-text">
                    Settlement services — nearest first
                  </h5>
                  <p className="text-[11px] sleeves-hud-muted">
                    {SERVICE_DIRECTORY_LEGEND} ·{' '}
                    {hasWorldHour && worldHour !== null
                      ? `◷ ${hourLabel(worldHour)}`
                      : '◷ World clock unavailable — trading hours shown without an open-now claim.'}
                  </p>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-[11px] sleeves-hud-muted">
                  <span>Filter by kind</span>
                  <select
                    aria-label="Filter services by kind"
                    value={serviceKind}
                    onChange={(e) => setServiceKind(e.target.value as 'all' | ServiceKind)}
                    className="sleeves-select min-h-11 w-full text-xs"
                  >
                    <option value="all">All services</option>
                    {SERVICE_KIND_ORDER.map((kind) => (
                      <option key={kind} value={kind}>
                        {`${SERVICE_KIND_META[kind].glyph} ${SERVICE_KIND_META[kind].label}`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] sleeves-hud-muted" htmlFor="service-search">
                  <span>Search (name, settlement, keeper)</span>
                  <input
                    id="service-search"
                    type="search"
                    value={serviceQuery}
                    onChange={(e) => setServiceQuery(e.target.value)}
                    placeholder="e.g. forge, infirmary, Wren…"
                    className="sleeves-select min-h-11 w-full text-xs"
                  />
                </label>
              </div>
                {nearest && (
                  <div className="mt-2 rounded-lg border border-cyan-300/30 bg-cyan-950/30 p-2.5 text-[11px] leading-relaxed sleeves-hud-text" role="status">
                    <p>
                      Nearest {SERVICE_KIND_META[nearest.entry.kind].label.toLowerCase()}:{' '}
                      <strong>{nearest.entry.glyph} {nearest.entry.label}</strong>{' '}
                      at {nearest.entry.settlementLabel} — {nearest.cardinal}{' '}
                      {nearest.distance.toLocaleString()}m
                      {nearest.entry.keeperName ? ` · keeper ${nearest.entry.keeperName}` : ''}
                      {nearest.entry.hours
                        ? ` · trades ${nearest.entry.hours.opens}:00–${nearest.entry.hours.closes}:00`
                          + (nearest.openState.status === 'unknown'
                            ? '' : ` · ${nearest.openState.label}`)
                        : ` · ${nearest.openState.label}`}
                      .
                    </p>
                    {nearest.route && !nearest.route.arrived && (
                      <p className="mt-1 tabular-nums">
                        Route: {nearest.route.legs.map((leg) =>
                          `${leg.fromLabel} → ${leg.toLabel} (${leg.cardinal} ${leg.distance.toLocaleString()}m)`).join(' · ')}
                        {' '}· walk {formatEta(nearest.route.etaSec.walk)}
                        {' '}· mount gallop {formatEta(nearest.route.etaSec.mountGallop)}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => pinSettlement(nearest.entry.settlementId)}
                      aria-pressed={pinnedId === nearest.entry.settlementId}
                      className="sleeves-chip mt-2 min-h-11"
                    >
                      {pinnedId === nearest.entry.settlementId
                        ? `◆ Waypoint pinned: ${nearest.entry.settlementLabel}`
                        : `◆ Pin waypoint: ${nearest.entry.settlementLabel} (minimap guidance only)`}
                    </button>
                  </div>
                )}
                {visibleServiceIds.size === 0 ? (
                  <p className="mt-2 text-[11px] sleeves-hud-muted" role="status">
                    No settlement service matches that search.
                  </p>
                ) : (
                  <div className="mt-2 grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                    {serviceDirectory.map((group) => {
                      const visible = group.services.filter(
                        (entry) => visibleServiceIds.has(entry.placementId));
                      if (!visible.length) return null;
                      return (
                        <div key={group.settlementId} className="rounded-lg border sleeves-hud-border sleeves-hud-inset p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h6 className="text-[11px] font-bold sleeves-hud-text">
                              ● {group.settlementLabel}
                              {group.distance !== null && (
                                <span className="font-semibold sleeves-hud-muted">
                                  {' '}· {group.cardinal} {group.distance.toLocaleString()}m
                                </span>
                              )}
                            </h6>
                            <button
                              type="button"
                              onClick={() => pinSettlement(group.settlementId)}
                              aria-pressed={pinnedId === group.settlementId}
                              className="sleeves-chip min-h-11"
                            >
                              {pinnedId === group.settlementId ? '◆ Pinned' : '◆ Pin route'}
                            </button>
                          </div>
                          <ul className="mt-1.5 space-y-1.5">
                            {visible.map((entry) => (
                              <li key={entry.placementId} className="text-[11px] leading-relaxed sleeves-hud-soft">
                                <span className="font-bold sleeves-hud-text">
                                  {entry.glyph} {entry.label}
                                </span>
                                {' '}· {entry.station}
                                {entry.keeperName ? ` · ${entry.keeperName}` : ''}
                                {entry.hours
                                  ? ` · ${entry.hours.opens}:00–${entry.hours.closes}:00`
                                    + (hasWorldHour
                                      ? ` · ${serviceOpenState(entry, worldHour).label}`
                                      : '')
                                  : ' · enterable shelter'}
                                <span className="block sleeves-hud-muted">{entry.detail}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                )}
            </section>
          )}

          {tab === 'regions' && (
            <section
              aria-label={`Region dressing previews in roadmap order: Wind, Water, Earth, Fire, Dark. ${REGION_DRESSING_TOTALS.placements} scenery placements, ${REGION_DRESSING_TOTALS.enemyMarkers} enemy markers and ${REGION_DRESSING_TOTALS.questPreviews} locked quest previews. Display only: nothing spawns, unlocks or rewards. Dark is a Darkness-spirit identity, not a domain.`}
              className="rounded-xl border sleeves-hud-border sleeves-hud-inset p-3.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="text-xs font-bold sleeves-hud-text">
                  Region Dressing — Wind → Water → Earth → Fire → Dark
                </h4>
                <span className="text-[11px] sleeves-hud-muted">
                  {REGION_DRESSING_TOTALS.placements} placements ·{' '}
                  {REGION_DRESSING_TOTALS.enemyMarkers} enemy markers ·{' '}
                  {REGION_DRESSING_TOTALS.questPreviews} quest previews · display only
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {REGION_DRESSING.map((dressing) => (
                  <article
                    key={dressing.region}
                    className="rounded-lg border sleeves-hud-border sleeves-hud-inset p-3"
                    aria-label={`${dressing.label} region dressing, bearing ${dressing.bearingDeg} degrees${dressing.domain ? '' : ', not a domain'}`}
                  >
                    <div className="flex items-start gap-3">
                      <img src={spriteSrc(dressing.towerSpriteUri)} alt="" width={48} height={48} loading="lazy" className="h-12 w-12 shrink-0 rounded-md object-contain" />
                      <div className="min-w-0">
                        <h5 className="text-xs font-bold" style={{ color: dressing.palette }}>
                          {dressing.label} · {dressing.bearingDeg}°
                          {dressing.domain ? '' : ' · not a domain'}
                        </h5>
                        <p className="mt-0.5 text-[11px] leading-relaxed sleeves-hud-muted">{dressing.tagline}</p>
                        <p className="mt-1 text-[11px] tabular-nums sleeves-hud-muted">
                          Settlement ({dressing.settlement.x}, {dressing.settlement.z}) · Tower ({dressing.tower.x}, {dressing.tower.z})
                        </p>
                        <RegionLoadingArt region={dressing.region} label={dressing.label} />
                      </div>
                      <img src={spriteSrc(dressing.villagerSpriteUri)} alt="" width={36} height={36} loading="lazy" className="ml-auto h-9 w-9 shrink-0 rounded-md object-contain" />
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed sleeves-hud-soft">
                      <span className="font-semibold sleeves-hud-text">Scenery:</span>{' '}
                      {dressing.sharedPlacementCount} shared placements ({dressing.sharedLandmarks.join(', ')}) + {dressing.placements.length} dressing placements ({dressing.placements.map((p) => p.label).join(', ')}).
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {dressing.enemies.map((enemy) => (
                        <li key={enemy.id} className="flex items-start gap-2 text-[11px] sleeves-hud-soft">
                          <img src={spriteSrc(enemy.spriteUri)} alt="" width={24} height={24} loading="lazy" className="h-6 w-6 shrink-0 rounded object-contain" />
                          <span>
                            <span className="font-semibold sleeves-hud-text">{enemy.label}</span> · {enemy.levelBand} · ({enemy.position.x}, {enemy.position.z}) — {enemy.telegraph}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <ol className="mt-2 space-y-1 border-t sleeves-hud-border pt-2">
                      {dressing.quests.map((quest) => (
                        <li key={quest.id} className="flex items-start gap-2 text-[11px] sleeves-hud-soft">
                          <img src={spriteSrc(quest.spriteUri)} alt="" width={24} height={24} loading="lazy" className="h-6 w-6 shrink-0 rounded object-contain" />
                          <span>
                            <span className="font-semibold sleeves-hud-text">{quest.title}</span>{' '}
                            <span className="sleeves-hud-muted">(preview, locked)</span> — {quest.description}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </article>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed sleeves-hud-muted">
                Enemy entries are map markers only and quest entries are locked previews outside the
                Book One chain: nothing spawns, unlocks, saves or rewards from this panel.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

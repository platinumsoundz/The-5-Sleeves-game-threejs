import React, { useEffect, useState } from 'react';
import { MinimapSnapshot, MissionObjective } from '../types/game';
import {
  ATLAS_DISC,
  ATLAS_ROADS,
  atlasMapMarkers,
  atlasPointPercent,
} from '../game/atlasMirror';
import { handoverMediaUri, navMapSlot } from '../game/presentation';
import {
  dioramaDiscPercent, headingDegFromYaw, radarOffset,
} from '../game/mapProjection';
import {
  atlasToDiorama, ATLAS_SETTLEMENTS, dioramaCampCentre,
  dioramaDungeonEntrance,
} from '../game/atlasMirror';
import { BLUEPRINT_MARKER_LEGEND } from '../game/blueprintWorld';
import { dioramaToAtlas } from '../game/atlasMirror';
import { guidanceTo } from '../game/handoverSystems';
import { ROUTE_PIN_EVENT, loadRoutePin } from '../game/routePlanner';
import {
  MINIMAP_MARKER_LEGEND, companionMarkers, friendlyNpcRows, objectiveMarker,
} from '../game/minimapMarkers';

interface MinimapProps {
  snapshot: MinimapSnapshot;
  /** Claimed-home marker (baseBuilding.ts) at Blueprint A coords, if any. */
  homeMarker?: { label: string; x: number; z: number } | null;
  /** Active quest objective marker (minimapMarkers.ts); display only. */
  missions?: MissionObjective[];
}

const WORLD_RANGE = 66;

// Locked Blueprint A disc (r4600), resolved from atlasMirror at exact
// coordinates for the inset below. The radar above is player-centred
// diorama space (range 66); the disc inset plots the player with the
// same diorama scale (disc r150) the settlements/towers use, so the
// dot sits on a settlement marker when the player stands there.
// Dark is a Darkness-spirit identity on the disc, not a domain.
const DISC_SETTLEMENTS = atlasMapMarkers(['settlement']);
const DISC_TOWERS = atlasMapMarkers(['tower']);
const DISC_ROAD_ENDS = ATLAS_ROADS.map((road) => ({
  id: road.id,
  label: road.label,
  end: atlasPointPercent(road.points[road.points.length - 1]),
}));
const DISC_RING_SETTLEMENTS = (ATLAS_DISC.settlementRingRadius / ATLAS_DISC.radius) * 50;
const DISC_RING_TOWERS = (ATLAS_DISC.towerRingRadius / ATLAS_DISC.radius) * 50;

// Settlement markers in diorama space, for the radar rim.
const RADAR_SETTLEMENTS = ATLAS_SETTLEMENTS.filter((entry) => !entry.isCentre).map(
  (entry) => ({ id: entry.id, label: entry.label, ...atlasToDiorama(entry.position) }),
);

// Disc-inset service/hostile markers (shared legend with the 3D game):
// NPC shops + safe zones sit at their settlements, enemy camps and
// cave/dungeon entrances at their diorama anchors.
const SPOKES = ['wind', 'water', 'earth', 'fire', 'dark'] as const;
const DISC_SERVICES = SPOKES.flatMap((spoke) => {
  const settlement = RADAR_SETTLEMENTS.find(
    (entry) => entry.id === `settlement-${spoke}`) ?? RADAR_SETTLEMENTS[0];
  const camp = dioramaCampCentre(spoke);
  const dungeon = dioramaDungeonEntrance(spoke);
  return [
    { id: `shop-${spoke}`, kind: 'shop' as const,
      label: `${spoke} shop (safe zone)`, ...dioramaDiscPercent(settlement.x, settlement.z) },
    { id: `camp-${spoke}`, kind: 'enemy-camp' as const,
      label: `${spoke} enemy camp`, ...dioramaDiscPercent(camp.x, camp.z) },
    { id: `dungeon-${spoke}`, kind: 'dungeon' as const,
      label: `${spoke} cave/dungeon`, ...dioramaDiscPercent(dungeon.x, dungeon.z) },
  ];
});

export const Minimap: React.FC<MinimapProps> = ({ snapshot, homeMarker = null, missions = [] }) => {
  const [viewMode, setViewMode] = useState<'radar' | 'disc'>('radar');
  const [keyOpen, setKeyOpen] = useState(false);
  const [navFailed, setNavFailed] = useState(false);
  const [routePin, setRoutePin] = useState(
    () => loadRoutePin(typeof localStorage !== 'undefined' ? localStorage : null));
  const [compactPhone, setCompactPhone] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false);
  useEffect(() => {
    const refresh = () => setRoutePin(
      loadRoutePin(typeof localStorage !== 'undefined' ? localStorage : null));
    const onResize = () => setCompactPhone(window.innerWidth < 640);
    window.addEventListener(ROUTE_PIN_EVENT, refresh);
    window.addEventListener('storage', refresh);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener(ROUTE_PIN_EVENT, refresh);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  const radarRadius = compactPhone ? 44 : 52;
  const diameter = radarRadius * 2;

  const pinDisc = routePin ? atlasPointPercent(routePin.position) : null;
  const pinGuidance = routePin
    ? guidanceTo(dioramaToAtlas({ x: snapshot.playerX, z: snapshot.playerZ }),
        routePin.position, headingDegFromYaw(snapshot.playerYaw))
    : null;
  const navUri = handoverMediaUri(navMapSlot('whole'));
  const headingDeg = headingDegFromYaw(snapshot.playerYaw);
  const playerDisc = dioramaDiscPercent(snapshot.playerX, snapshot.playerZ);
  const homeDisc = homeMarker
    ? atlasPointPercent({ x: homeMarker.x, z: homeMarker.z }) : null;
  // Sector-local Tower 01 beacon (0, -20) — gameplay space, not the
  // Blueprint A Wind Tower atlas coordinate (0, -3700).
  const towerPt = radarOffset(0 - snapshot.playerX, -20 - snapshot.playerZ, radarRadius, WORLD_RANGE);
  const objective = objectiveMarker(missions);
  const companions = companionMarkers(snapshot.npcs);
  const objectivePt = objective ? radarOffset(
    objective.dioramaPosition.x - snapshot.playerX,
    objective.dioramaPosition.z - snapshot.playerZ,
    radarRadius, WORLD_RANGE) : null;
  const objectiveGuidance = objective
    ? guidanceTo(dioramaToAtlas({ x: snapshot.playerX, z: snapshot.playerZ }),
        objective.atlasPosition, headingDegFromYaw(snapshot.playerYaw))
    : null;
  const downedCompanions = companions.filter((c) => c.downed);

  return (
    <div className="sleeves-gta-glass pointer-events-auto relative flex flex-col items-center rounded-2xl p-1.5 shadow-lg">
      <div className="flex items-center gap-1">
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'radar' ? 'disc' : 'radar'))}
            className="flex min-h-11 min-w-11 flex-col items-center justify-center rounded-xl border sleeves-hud-border sleeves-hud-inset px-1 text-[9px] font-bold uppercase tracking-wider text-cyan-200 hover:border-cyan-400"
            aria-label={`Switch minimap view (${viewMode === 'radar' ? 'Local Radar' : 'Blueprint A Disc'})`}
            title="Tap to flip between Local Radar and Blueprint A Disc"
          >
            <span>{viewMode === 'radar' ? 'Rad' : 'Disc'}</span>
            <span className="text-[8px] text-emerald-400">N</span>
          </button>
          <button
            type="button"
            aria-expanded={keyOpen}
            onClick={() => setKeyOpen((v) => !v)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border sleeves-hud-border sleeves-hud-inset px-1 text-[9px] font-semibold sleeves-hud-soft hover:border-amber-400"
            aria-label="Toggle radar marker key"
          >
            Key
          </button>
        </div>

        {viewMode === 'radar' ? (
          <div
            className="relative overflow-hidden rounded-full border border-cyan-300/40 bg-indigo-950/90"
            style={{ width: diameter, height: diameter }}
          role="img"
          aria-label={`Radar. ${snapshot.enemies.length} hostiles nearby${snapshot.enemies.some((e) => e.isBoss) ? ', including a boss' : ''}. ${snapshot.pylons.filter((py) => py.activated).length} of ${snapshot.pylons.length} elemental pylons activated. Tower 01 marked with a diamond.${objective ? ` Objective: ${objective.title} at ${objective.placeLabel}.` : ''}${companions.length ? ` Companions: ${companions.map((c) => c.downed ? `${c.name} down` : c.name).join(', ')}.` : ''}`}
        >
          <div aria-hidden="true" className="absolute inset-0">
            <div className="pointer-events-none absolute inset-3 rounded-full border border-cyan-300/15" />
            <div className="pointer-events-none absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-cyan-300/15" />
            <div className="pointer-events-none absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-cyan-300/15" />

            <div
              className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border sleeves-hud-marker bg-purple-500"
              style={{ left: towerPt.x, top: towerPt.y }}
              title="Rebind Tower 01"
            />

            {snapshot.pylons.map((p, idx) => {
              const pt = radarOffset(p.x - snapshot.playerX, p.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
              return (
                <div
                  key={`pylon-${idx}`}
                  className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm border sleeves-hud-marker"
                  style={{
                    left: pt.x,
                    top: pt.y,
                    backgroundColor: p.color,
                    opacity: p.activated ? 1 : 0.45,
                  }}
                />
              );
            })}

            {snapshot.coins.map((c, idx) => {
              const pt = radarOffset(c.x - snapshot.playerX, c.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
              if (pt.clamped) return null;
              return (
                <div
                  key={`coin-${idx}`}
                  className="absolute h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400"
                  style={{ left: pt.x, top: pt.y }}
                />
              );
            })}

            {(snapshot.crates ?? [])
              .filter((cr) => !cr.opened)
              .map((cr, idx) => {
                const pt = radarOffset(cr.x - snapshot.playerX, cr.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
                if (pt.clamped) return null;
                return (
                  <div
                    key={`crate-${idx}`}
                    className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-cyan-400"
                    style={{ left: pt.x, top: pt.y }}
                  />
                );
              })}

            {(snapshot.vehicles ?? []).map((veh, idx) => {
              const pt = radarOffset(veh.x - snapshot.playerX, veh.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
              return (
                <div
                  key={`veh-${idx}`}
                  className={`absolute h-1.5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm ${
                    veh.occupied ? 'bg-cyan-300' : 'bg-amber-400'
                  }`}
                  style={{ left: pt.x, top: pt.y }}
                />
              );
            })}

            {friendlyNpcRows(snapshot.npcs).map((npc, idx) => {
              const pt = radarOffset(npc.x - snapshot.playerX, npc.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
              if (pt.clamped) return null;
              return (
                <div
                  key={`npc-${idx}`}
                  className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400"
                  style={{ left: pt.x, top: pt.y }}
                />
              );
            })}
            {(snapshot.wildlife ?? []).map((ani, idx) => {
              const pt = radarOffset(ani.x - snapshot.playerX, ani.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
              if (pt.clamped) return null;
              return (
                <div
                  key={`wild-${idx}`}
                  className="absolute h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime-400"
                  style={{ left: pt.x, top: pt.y }}
                />
              );
            })}

            {RADAR_SETTLEMENTS.map((settlement) => {
              const pt = radarOffset(
                settlement.x - snapshot.playerX, settlement.z - snapshot.playerZ,
                radarRadius, WORLD_RANGE,
              );
              return (
                <div
                  key={settlement.id}
                  className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border sleeves-hud-marker bg-emerald-500"
                  style={{ left: pt.x, top: pt.y, opacity: pt.clamped ? 0.55 : 1 }}
                  title={settlement.label}
                />
              );
            })}

            {(snapshot.medPods ?? []).map((pod, idx) => {
              const pt = radarOffset(pod.x - snapshot.playerX, pod.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
              if (pt.clamped) return null;
              return (
                <div
                  key={`pod-${idx}`}
                  className={`absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${pod.ready ? 'bg-teal-300' : 'sleeves-hud-track'}`}
                  style={{ left: pt.x, top: pt.y }}
                />
              );
            })}
            {(snapshot.covers ?? []).map((cov, idx) => {
              const pt = radarOffset(cov.x - snapshot.playerX, cov.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
              if (pt.clamped) return null;
              return (
                <div
                  key={`cover-${idx}`}
                  className="absolute h-1 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-emerald-300"
                  style={{ left: pt.x, top: pt.y }}
                />
              );
            })}

            {snapshot.enemies.map((e, idx) => {
              const pt = radarOffset(e.x - snapshot.playerX, e.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
              return (
                <div
                  key={`enemy-${idx}`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                    e.isBoss ? 'h-2.5 w-2.5 border border-amber-300 bg-rose-500' : 'h-1.5 w-1.5 bg-rose-400'
                  }`}
                  style={{ left: pt.x, top: pt.y }}
                />
              );
            })}

            {companions.map((companion) => {
              const pt = radarOffset(companion.x - snapshot.playerX, companion.z - snapshot.playerZ, radarRadius, WORLD_RANGE);
              return (
                <div
                  key={`companion-${companion.id}`}
                  className={`absolute flex h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[8px] font-extrabold leading-none ${
                    companion.downed
                      ? 'border-dashed border-rose-200 bg-rose-950 text-rose-100'
                      : 'sleeves-hud-marker bg-teal-500 sleeves-hud-text'
                  }`}
                  style={{ left: pt.x, top: pt.y, opacity: pt.clamped ? 0.6 : 1 }}
                  title={companion.label}
                >
                  {companion.downed ? companion.glyph : companion.initial}
                </div>
              );
            })}

            {objective && objectivePt && (
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 text-[13px] font-extrabold leading-none text-amber-300 [text-shadow:0_0_3px_#060a24]"
                style={{ left: objectivePt.x, top: objectivePt.y, opacity: objectivePt.clamped ? 0.75 : 1 }}
                title={objective.label}
              >
                {objective.glyph}
              </div>
            )}

            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{ transform: `translate(-50%, -50%) rotate(${headingDeg}deg)` }}
            >
              <div className="h-0 w-0 border-b-[9px] border-l-[5px] border-r-[5px] border-b-emerald-400 border-l-transparent border-r-transparent" />
            </div>
          </div>
        </div>
      ) : (
        <div className="relative" style={{ width: diameter, height: diameter }}>
          {navUri && !navFailed && (
            <img
              src={`${import.meta.env.BASE_URL}${navUri}`}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              data-media-slot={navMapSlot('whole')}
              className="absolute inset-0 h-full w-full rounded-full object-cover opacity-70"
              onError={() => setNavFailed(true)}
            />
          )}
          <svg
            viewBox="0 0 100 100"
            className="relative rounded-full border border-cyan-300/40 bg-indigo-950/45"
            style={{ width: diameter, height: diameter }}
            role="img"
            aria-label={`Blueprint A disc, radius ${ATLAS_DISC.radius}. Training Yard at centre (0, 0). Five settlements on ring ${ATLAS_DISC.settlementRingRadius} and five towers on ring ${ATLAS_DISC.towerRingRadius}: ${[...DISC_SETTLEMENTS, ...DISC_TOWERS].map((m) => `${m.label} (${m.position.x}, ${m.position.z})`).join('; ')}. Five spoke roads from the centre. Dark is a Darkness-spirit identity, not a domain.`}
          >
            <circle cx={50} cy={50} r={50} className="fill-none stroke-cyan-300/30" strokeWidth={0.8} />
            <circle cx={50} cy={50} r={DISC_RING_TOWERS} className="fill-none stroke-cyan-300/15" strokeWidth={0.6} />
            <circle cx={50} cy={50} r={DISC_RING_SETTLEMENTS} className="fill-none stroke-cyan-300/15" strokeWidth={0.6} />
            {DISC_ROAD_ENDS.map((road) => (
              <line
                key={road.id}
                x1={50}
                y1={50}
                x2={road.end.xPercent}
                y2={road.end.yPercent}
                className="stroke-cyan-200/40"
                strokeWidth={0.9}
              >
                <title>{road.label}</title>
              </line>
            ))}
            {DISC_TOWERS.map((marker) => (
              <rect
                key={marker.id}
                x={marker.xPercent - 1.8}
                y={marker.yPercent - 1.8}
                width={3.6}
                height={3.6}
                transform={`rotate(45 ${marker.xPercent} ${marker.yPercent})`}
                className="fill-purple-500 sleeves-hud-stroke-marker"
                strokeWidth={0.5}
              >
                <title>{`${marker.label} (${marker.position.x}, ${marker.position.z})`}</title>
              </rect>
            ))}
            {DISC_SETTLEMENTS.map((marker) => (
              <circle
                key={marker.id}
                cx={marker.xPercent}
                cy={marker.yPercent}
                r={marker.id === 'training-yard' ? 2.6 : 2.1}
                className={marker.id === 'training-yard' ? 'fill-amber-400 sleeves-hud-stroke-marker' : 'fill-emerald-400 sleeves-hud-stroke-marker'}
                strokeWidth={0.5}
              >
                <title>{`${marker.label} (${marker.position.x}, ${marker.position.z})`}</title>
              </circle>
            ))}
            {DISC_SERVICES.map((marker) => (
              <text
                key={marker.id}
                x={marker.xPercent}
                y={marker.yPercent}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={marker.kind === 'shop' ? 4.6 : 4}
                className={marker.kind === 'shop'
                  ? 'fill-amber-300'
                  : marker.kind === 'enemy-camp' ? 'fill-rose-400' : 'fill-cyan-300'}
              >
                <title>{`${BLUEPRINT_MARKER_LEGEND[marker.kind].label}: ${marker.label}`}</title>
                {BLUEPRINT_MARKER_LEGEND[marker.kind].glyph}
              </text>
            ))}
            {homeMarker && homeDisc && (
              <text
                x={homeDisc.xPercent}
                y={homeDisc.yPercent}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={7}
                className="fill-amber-300 sleeves-hud-stroke"
                strokeWidth={0.4}
              >
                <title>{`${homeMarker.label} (${homeMarker.x}, ${homeMarker.z})`}</title>
                ⌂
              </text>
            )}
            {routePin && pinDisc && (
              <text x={pinDisc.xPercent} y={pinDisc.yPercent} textAnchor="middle"
                dominantBaseline="central" fontSize={8}
                className="fill-amber-300 sleeves-hud-stroke" strokeWidth={0.4}>
                <title>{`Waypoint: ${routePin.label}`}</title>
                ◆
              </text>
            )}
            {objective && (
              <text x={objective.xPercent} y={objective.yPercent} textAnchor="middle"
                dominantBaseline="central" fontSize={9}
                className="fill-amber-300 sleeves-hud-stroke" strokeWidth={0.4}>
                <title>{objective.label}</title>
                {objective.glyph}
              </text>
            )}
            <g transform={`translate(${playerDisc.xPercent} ${playerDisc.yPercent}) rotate(${headingDeg})`}>
              <polygon points="0,-3.4 2.2,2.6 0,1.4 -2.2,2.6" className="sleeves-hud-fill-marker sleeves-hud-stroke" strokeWidth={0.5}>
                <title>Your position on the disc</title>
              </polygon>
            </g>
          </svg>
        </div>
      )}
      </div>

      {(objective && objectiveGuidance) ? (
        <div className="mt-1 max-w-[118px] truncate text-center text-[9px] font-bold text-amber-200">
          {objective.glyph} {objectiveGuidance.arrived ? 'Here' : `${Math.round(objectiveGuidance.distance)}m ${objectiveGuidance.cardinal}`}
        </div>
      ) : routePin && pinGuidance ? (
        <div className="mt-1 max-w-[118px] truncate text-center text-[9px] font-bold text-cyan-200">
          ◆ {pinGuidance.arrived ? 'Here' : `${Math.round(pinGuidance.distance)}m ${pinGuidance.cardinal}`}
        </div>
      ) : (
        <div className="mt-1 text-center text-[9px] font-semibold text-cyan-100/70">
          {viewMode === 'radar' ? `${RADAR_SETTLEMENTS.length} spokes` : `Disc r${ATLAS_DISC.radius}`}
        </div>
      )}

      {downedCompanions.length > 0 && (
        <div className="mt-0.5 text-center text-[9px] font-bold text-rose-300">
          {downedCompanions.map((c) => `${c.glyph} ${c.name} down`).join(' · ')}
        </div>
      )}

      {keyOpen && (
        <div className="sleeves-gta-glass absolute right-0 top-full z-30 mt-1 w-52 rounded-xl p-2 text-[9px] leading-relaxed text-cyan-100/90 shadow-xl">
          <div>
            £ shop · ▲ camp · ⬢ cave · ⌂ home · {MINIMAP_MARKER_LEGEND} · Dark ≠ domain
          </div>
          {objective && objectiveGuidance && (
            <div className="mt-1 text-amber-200">
              {objective.glyph} {objective.title}: {objectiveGuidance.arrived ? 'here' : `${objectiveGuidance.cardinal} ${Math.round(objectiveGuidance.distance).toLocaleString()}m`}
            </div>
          )}
          {routePin && pinGuidance && (
            <div className="mt-0.5 text-cyan-200">
              ◆ {routePin.label}: {pinGuidance.arrived ? 'arrived' : `${pinGuidance.cardinal} ${Math.round(pinGuidance.distance).toLocaleString()}m`}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

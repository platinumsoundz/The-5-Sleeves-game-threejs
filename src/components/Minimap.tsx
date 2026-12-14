import React, { useState } from 'react';
import { MinimapSnapshot } from '../types/game';
import {
  ATLAS_DISC,
  ATLAS_ROADS,
  atlasMapMarkers,
  atlasPointPercent,
} from '../game/atlasMirror';
import { handoverMediaUri, navMapSlot } from '../game/presentation';

interface MinimapProps {
  snapshot: MinimapSnapshot;
}

const RADAR_RADIUS = 56;
const WORLD_RANGE = 66;

// Locked Blueprint A disc (r4600), resolved from atlasMirror at exact
// coordinates for the inset below. The radar above stays sector-local
// gameplay space (roughly +/-66); the player's local position is never
// plotted as an atlas coordinate. Dark is a Darkness-spirit identity on
// the disc, not a domain.
const DISC_SETTLEMENTS = atlasMapMarkers(['settlement']);
const DISC_TOWERS = atlasMapMarkers(['tower']);
const DISC_ROAD_ENDS = ATLAS_ROADS.map((road) => ({
  id: road.id,
  label: road.label,
  end: atlasPointPercent(road.points[road.points.length - 1]),
}));
const DISC_RING_SETTLEMENTS = (ATLAS_DISC.settlementRingRadius / ATLAS_DISC.radius) * 50;
const DISC_RING_TOWERS = (ATLAS_DISC.towerRingRadius / ATLAS_DISC.radius) * 50;

function toRadarOffset(dx: number, dz: number): { x: number; y: number; clamped: boolean } {
  const scale = RADAR_RADIUS / WORLD_RANGE;
  let rx = dx * scale;
  let ry = dz * scale;
  const dist = Math.hypot(rx, ry);
  let clamped = false;
  if (dist > RADAR_RADIUS - 6) {
    const ratio = (RADAR_RADIUS - 6) / dist;
    rx *= ratio;
    ry *= ratio;
    clamped = true;
  }
  return { x: RADAR_RADIUS + rx, y: RADAR_RADIUS + ry, clamped };
}

export const Minimap: React.FC<MinimapProps> = ({ snapshot }) => {
  // Exact Blueprint A whole-disc navigation image under the drawn disc;
  // on error the drawn SVG remains (never blank).
  const [navFailed, setNavFailed] = useState(false);
  const navUri = handoverMediaUri(navMapSlot('whole'));
  const headingDeg =
    (Math.atan2(Math.sin(snapshot.playerYaw), -Math.cos(snapshot.playerYaw)) * 180) / Math.PI;
  // Sector-local Tower 01 beacon (0, -20) — gameplay space, not the
  // Blueprint A Wind Tower atlas coordinate (0, -3700).
  const towerPt = toRadarOffset(0 - snapshot.playerX, -20 - snapshot.playerZ);

  return (
    <div className="pointer-events-auto flex flex-col items-center rounded-xl border border-zinc-800 bg-zinc-950/90 p-2 shadow-lg">
      <div className="mb-1 flex w-full items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
        <span>Radar</span>
        <span className="text-emerald-400">N ↑</span>
      </div>
      <div
        className="relative overflow-hidden rounded-full border border-zinc-700 bg-zinc-900"
        style={{ width: RADAR_RADIUS * 2, height: RADAR_RADIUS * 2 }}
        role="img"
        aria-label={`Radar. ${snapshot.enemies.length} hostiles nearby${snapshot.enemies.some((e) => e.isBoss) ? ', including a boss' : ''}. ${snapshot.pylons.filter((py) => py.activated).length} of ${snapshot.pylons.length} elemental pylons activated. Tower 01 marked with a diamond.`}
      >
        <div aria-hidden="true" className="absolute inset-0">
        {/* Crosshair rings */}
        <div className="pointer-events-none absolute inset-4 rounded-full border border-zinc-800/80" />
        <div className="pointer-events-none absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-zinc-800/70" />
        <div className="pointer-events-none absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-zinc-800/70" />

        {/* Rebind Tower 01 beacon */}
        <div
          className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-white/70 bg-purple-500"
          style={{ left: towerPt.x, top: towerPt.y }}
          title="Rebind Tower 01"
        />

        {/* Elemental Pylons */}
        {snapshot.pylons.map((p, idx) => {
          const pt = toRadarOffset(p.x - snapshot.playerX, p.z - snapshot.playerZ);
          return (
            <div
              key={`pylon-${idx}`}
              className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-white/60"
              style={{
                left: pt.x,
                top: pt.y,
                backgroundColor: p.color,
                opacity: p.activated ? 1 : 0.45,
              }}
            />
          );
        })}

        {/* Shards / Loot */}
        {snapshot.coins.map((c, idx) => {
          const pt = toRadarOffset(c.x - snapshot.playerX, c.z - snapshot.playerZ);
          if (pt.clamped) return null;
          return (
            <div
              key={`coin-${idx}`}
              className="absolute h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400"
              style={{ left: pt.x, top: pt.y }}
            />
          );
        })}

        {/* Unopened Supply Crates */}
        {(snapshot.crates ?? [])
          .filter((cr) => !cr.opened)
          .map((cr, idx) => {
            const pt = toRadarOffset(cr.x - snapshot.playerX, cr.z - snapshot.playerZ);
            if (pt.clamped) return null;
            return (
              <div
                key={`crate-${idx}`}
                className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-cyan-400"
                style={{ left: pt.x, top: pt.y }}
              />
            );
          })}

        {/* Vehicles */}
        {(snapshot.vehicles ?? []).map((veh, idx) => {
          const pt = toRadarOffset(veh.x - snapshot.playerX, veh.z - snapshot.playerZ);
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

        {/* Friendly NPCs & Wildlife */}
        {(snapshot.npcs ?? []).map((npc, idx) => {
          const pt = toRadarOffset(npc.x - snapshot.playerX, npc.z - snapshot.playerZ);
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
          const pt = toRadarOffset(ani.x - snapshot.playerX, ani.z - snapshot.playerZ);
          if (pt.clamped) return null;
          return (
            <div
              key={`wild-${idx}`}
              className="absolute h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime-400"
              style={{ left: pt.x, top: pt.y }}
            />
          );
        })}

        {/* Enemies & Boss */}
        {snapshot.enemies.map((e, idx) => {
          const pt = toRadarOffset(e.x - snapshot.playerX, e.z - snapshot.playerZ);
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

        {/* Player Arrow */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ transform: `translate(-50%, -50%) rotate(${headingDeg}deg)` }}
        >
          <div className="h-0 w-0 border-b-[9px] border-l-[5px] border-r-[5px] border-b-emerald-400 border-l-transparent border-r-transparent" />
        </div>
        </div>
      </div>

      {/* Locked Blueprint A disc inset: exact atlas coordinates, display only. */}
      <div className="mt-1.5 flex w-full flex-col items-center">
        <div className="mb-0.5 flex w-full items-center justify-between px-1 text-[9px] font-bold uppercase tracking-wider text-zinc-400">
          <span>Blueprint A disc</span>
          <span>r{ATLAS_DISC.radius}</span>
        </div>
        <div className="relative" style={{ width: RADAR_RADIUS * 2, height: RADAR_RADIUS * 2 }}>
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
          className="relative rounded-full border border-zinc-700 bg-zinc-900/40"
          style={{ width: RADAR_RADIUS * 2, height: RADAR_RADIUS * 2 }}
          role="img"
          aria-label={`Blueprint A disc, radius ${ATLAS_DISC.radius}. Training Yard at centre (0, 0). Five settlements on ring ${ATLAS_DISC.settlementRingRadius} and five towers on ring ${ATLAS_DISC.towerRingRadius}: ${[...DISC_SETTLEMENTS, ...DISC_TOWERS].map((m) => `${m.label} (${m.position.x}, ${m.position.z})`).join('; ')}. Five spoke roads from the centre. Dark is a Darkness-spirit identity, not a domain. Display only; no fast travel.`}
        >
          <circle cx={50} cy={50} r={50} className="fill-none stroke-zinc-700" strokeWidth={0.8} />
          <circle cx={50} cy={50} r={DISC_RING_TOWERS} className="fill-none stroke-zinc-800" strokeWidth={0.6} />
          <circle cx={50} cy={50} r={DISC_RING_SETTLEMENTS} className="fill-none stroke-zinc-800" strokeWidth={0.6} />
          {DISC_ROAD_ENDS.map((road) => (
            <line
              key={road.id}
              x1={50}
              y1={50}
              x2={road.end.xPercent}
              y2={road.end.yPercent}
              className="stroke-zinc-600"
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
              className="fill-purple-500 stroke-white/80"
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
              className={marker.id === 'training-yard' ? 'fill-amber-400 stroke-white/80' : 'fill-emerald-400 stroke-white/80'}
              strokeWidth={0.5}
            >
              <title>{`${marker.label} (${marker.position.x}, ${marker.position.z})`}</title>
            </circle>
          ))}
        </svg>
        </div>
        <span className="mt-0.5 px-1 text-center text-[9px] leading-tight text-zinc-500">
          Training Yard centre · Dark ≠ domain · display only
        </span>
      </div>
    </div>
  );
};

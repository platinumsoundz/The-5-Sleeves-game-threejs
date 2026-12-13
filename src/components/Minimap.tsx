import React from 'react';
import { MinimapSnapshot } from '../types/game';

interface MinimapProps {
  snapshot: MinimapSnapshot;
}

const RADAR_RADIUS = 56;
const WORLD_RANGE = 32;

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
  const headingDeg =
    (Math.atan2(Math.sin(snapshot.playerYaw), -Math.cos(snapshot.playerYaw)) * 180) / Math.PI;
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
      >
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
  );
};

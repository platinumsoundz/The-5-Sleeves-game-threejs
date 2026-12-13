import React from 'react';
import { Compass, MapPin, ShieldCheck, Skull, X } from 'lucide-react';
import { MinimapSnapshot, PlayerStats } from '../types/game';
import { DISEASE_INFO, WEATHER_OPTIONS, WORLD_ZONES } from '../game/canon';

interface WorldMapModalProps {
  stats: PlayerStats;
  minimap: MinimapSnapshot;
  onClose: () => void;
}

const WORLD_MIN_X = -32;
const WORLD_MAX_X = 32;
const WORLD_MIN_Z = -34;
const WORLD_MAX_Z = 30;

function mapPercent(x: number, z: number): { left: string; top: string } {
  const px = Math.min(98, Math.max(2, ((x - WORLD_MIN_X) / (WORLD_MAX_X - WORLD_MIN_X)) * 100));
  const py = Math.min(98, Math.max(2, ((z - WORLD_MIN_Z) / (WORLD_MAX_Z - WORLD_MIN_Z)) * 100));
  return { left: `${px.toFixed(2)}%`, top: `${py.toFixed(2)}%` };
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({ stats, minimap, onClose }) => {
  const activeZone = WORLD_ZONES[stats.zoneId];
  const weatherMeta = WEATHER_OPTIONS.find((w) => w.id === stats.weather) ?? WEATHER_OPTIONS[0];
  const diseaseMeta = DISEASE_INFO[stats.disease];
  const playerPt = mapPercent(minimap.playerX, minimap.playerZ);
  const headingDeg =
    (Math.atan2(Math.sin(minimap.playerYaw), -Math.cos(minimap.playerYaw)) * 180) / Math.PI;
  const towerPt = mapPercent(0, -20);
  const cipherPt = mapPercent(-4.8, 12.5);
  const scoutPt = mapPercent(5.5, 14.5);
  const sanctuaryPt = mapPercent(0, 14);

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/85 p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-emerald-500/20 p-2 text-emerald-400">
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-white">Sector 01 Tactical World Map</h3>
              <p className="text-xs text-zinc-400">
                2036 Post-Collapse Layout · Safe Sanctuary, Elemental Pylons &amp; Tower 01 [M]
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Close World Map"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Interactive 2D World Map Canvas */}
          <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 lg:col-span-2">
            {/* Grid Lines */}
            <div
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #52525b 1px, transparent 1px), linear-gradient(to bottom, #52525b 1px, transparent 1px)',
                backgroundSize: '12.5% 12.5%',
              }}
            />

            {/* North Tower Sector 01 Zone */}
            <div
              className="pointer-events-none absolute border border-purple-500/40 bg-purple-950/35"
              style={{ left: '15%', top: '3%', width: '70%', height: '33%' }}
            >
              <span className="p-2 text-[10px] font-bold text-purple-300">North Tower Sector 01</span>
            </div>

            {/* West Blighted Ashlands */}
            <div
              className="pointer-events-none absolute border border-amber-500/35 bg-amber-950/25"
              style={{ left: '2%', top: '37%', width: '31%', height: '58%' }}
            >
              <span className="p-2 text-[10px] font-bold text-amber-300">West Blighted Ashlands</span>
            </div>

            {/* East Storm & Forge Ridge */}
            <div
              className="pointer-events-none absolute border border-sky-500/35 bg-sky-950/25"
              style={{ right: '2%', top: '37%', width: '31%', height: '58%' }}
            >
              <span className="block p-2 text-right text-[10px] font-bold text-sky-300">
                East Storm &amp; Forge Ridge
              </span>
            </div>

            {/* Settlement Sanctuary Safe Ring */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-emerald-400/70 bg-emerald-500/10"
              style={{
                left: sanctuaryPt.left,
                top: sanctuaryPt.top,
                width: '38%',
                height: '38%',
              }}
            >
              <div className="mt-2 text-center text-[10px] font-bold text-emerald-300">
                Settlement Sanctuary (Safe)
              </div>
            </div>

            {/* Rebind Tower 01 */}
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
              style={towerPt}
              title="Rebind Tower 01"
            >
              <div className="mx-auto h-4 w-4 rotate-45 border-2 border-white bg-purple-500 shadow" />
              <span className="mt-1 block whitespace-nowrap text-[10px] font-bold text-purple-200">
                Tower 01
              </span>
            </div>

            {/* Cipher Terminal */}
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={cipherPt}
              title="Cipher Terminal"
            >
              <div className="h-2.5 w-2.5 rounded-sm border border-sky-200 bg-sky-400" />
            </div>

            {/* Settlement Scout */}
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={scoutPt}
              title="Settlement Scout"
            >
              <div className="h-2.5 w-2.5 rounded-sm border border-amber-200 bg-amber-400" />
            </div>

            {/* Elemental Pylons */}
            {minimap.pylons.map((p, idx) => (
              <div
                key={`map-pylon-${idx}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={mapPercent(p.x, p.z)}
                title={`Elemental Pylon (${p.activated ? 'Aligned' : 'Dormant'})`}
              >
                <div
                  className="flex h-4 w-4 items-center justify-center rounded border border-white text-[9px] font-black text-zinc-950"
                  style={{ backgroundColor: p.color, opacity: p.activated ? 1 : 0.65 }}
                >
                  {p.label ?? 'P'}
                </div>
              </div>
            ))}

            {/* Med-Pods */}
            {minimap.medPods.map((pod, idx) => (
              <div
                key={`map-pod-${idx}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={mapPercent(pod.x, pod.z)}
                title="Rebind Med-Pod"
              >
                <div
                  className={`h-2.5 w-2.5 rounded-full border border-white ${
                    pod.ready ? 'bg-teal-400' : 'bg-zinc-600'
                  }`}
                />
              </div>
            ))}

            {/* Deployable Cover */}
            {(minimap.covers ?? []).map((cov, idx) => (
              <div
                key={`map-cover-${idx}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={mapPercent(cov.x, cov.z)}
                title="Hardlight Shield Cover"
              >
                <div className="h-2 w-3.5 rounded-sm border border-emerald-200 bg-emerald-500" />
              </div>
            ))}

            {/* Shards */}
            {minimap.coins.map((c, idx) => (
              <div
                key={`map-coin-${idx}`}
                className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400"
                style={mapPercent(c.x, c.z)}
              />
            ))}

            {/* Enemies & Boss */}
            {minimap.enemies.map((e, idx) => (
              <div
                key={`map-enemy-${idx}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                  e.isBoss
                    ? 'h-3.5 w-3.5 border-2 border-amber-300 bg-rose-600'
                    : 'h-2 w-2 bg-rose-400'
                }`}
                style={mapPercent(e.x, e.z)}
                title={e.isBoss ? 'Corrupted Tower Warden' : 'Corrupted Hostile'}
              />
            ))}

            {/* Player Arrow */}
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
          <div className="flex flex-col justify-between gap-3">
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5">
              <div>
                <div className="text-[11px] font-semibold text-zinc-400">Current Biome Zone</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-white">
                  <MapPin className="h-4 w-4 shrink-0" style={{ color: activeZone.badgeColor }} />
                  <span>{activeZone.name}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{activeZone.subtitle}</p>
              </div>

              <div className="border-t border-zinc-800 pt-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Weather Front</span>
                  <span className="font-semibold text-sky-300">{weatherMeta.label}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-400">{weatherMeta.effect}</div>
              </div>

              <div className="border-t border-zinc-800 pt-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Bio-Status</span>
                  <span className="font-semibold" style={{ color: diseaseMeta.color }}>
                    {stats.immunityTimer > 0
                      ? `Immune (${Math.ceil(stats.immunityTimer)}s)`
                      : diseaseMeta.name}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums text-zinc-400">
                  <span>Contamination</span>
                  <span>{Math.round(stats.contamination)}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{ width: `${Math.min(100, stats.contamination)}%` }}
                  />
                </div>
              </div>

              <div className="border-t border-zinc-800 pt-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Sector Threat Heat</span>
                  <span className="flex items-center gap-1 font-bold text-amber-300">
                    <Skull className="h-3.5 w-3.5 text-rose-400" />
                    {stats.wantedLevel} / 5 Stars
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Return inside the green Sanctuary border to cool Threat Heat and purge ailments.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-zinc-200">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Map Key
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 text-[11px] text-zinc-300">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rotate-45 bg-purple-500" />
                  Tower 01
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  Hostiles
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
                  Elemental Pylons
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-teal-400" />
                  Med-Pods
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Rebind Shards
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
                  Cipher Terminal
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

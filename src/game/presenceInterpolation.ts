// Presence smoothing for peer co-op (Slice G reference patterns).
//
// Patterns reimplemented in original code, no source copied:
// - Blockyard (MIT): authoritative host + client-side prediction idea,
//   applied here only to *rendering* remote presence; the peer host in
//   peerCoop.ts stays authoritative and this never moves the local player.
// - Colyseus (MIT): schema-style delta encoding — send only fields that
//   changed beyond an epsilon. No Colyseus dependency and no persistent
//   server is introduced (P2P directive stands).
// - Metacube (MIT): chunk-interest idea, reduced to Blueprint A cells so
//   presence/interest work is bounded. No voxel/blockchain code.
// See THIRD_PARTY_NOTICES.md for pinned commits and licence text.

export interface PresenceSnapshot {
  at: number; x: number; y: number; z: number; heading: number;
}
export interface PresenceDelta {
  at: number; x?: number; y?: number; z?: number; heading?: number;
}

const finite = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
export function isPresenceSnapshot(v: unknown): v is PresenceSnapshot {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return finite(s.at) && finite(s.x) && finite(s.y) && finite(s.z)
    && finite(s.heading)
    && Math.abs(s.x) <= 20000 && Math.abs(s.z) <= 20000
    && Math.abs(s.y) <= 2000;
}
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Bounded, order-checked snapshot buffer for one remote peer. */
export class PresenceBuffer {
  private snaps: PresenceSnapshot[] = [];
  constructor(private limit = 32) {
    if (!Number.isInteger(limit) || limit < 2 || limit > 256) {
      throw new RangeError('limit must be an integer between 2 and 256');
    }
  }
  get size(): number { return this.snaps.length; }
  /** Returns false for invalid, duplicate or out-of-order snapshots. */
  push(raw: unknown): boolean {
    if (!isPresenceSnapshot(raw)) return false;
    const last = this.snaps[this.snaps.length - 1];
    if (last && raw.at <= last.at) return false;
    this.snaps.push({ ...raw, heading: wrapAngle(raw.heading) });
    while (this.snaps.length > this.limit) this.snaps.shift();
    return true;
  }
  clear(): void { this.snaps = []; }
  /**
   * Sample at render time. `delayMs` renders slightly in the past so two
   * real snapshots bracket the sample (interpolation); past the newest
   * snapshot, extrapolation is capped at `maxExtrapolateMs` so a stalled
   * peer freezes instead of drifting through walls.
   */
  sample(now: number, delayMs = 120, maxExtrapolateMs = 150):
    PresenceSnapshot | null {
    if (!finite(now) || this.snaps.length === 0) return null;
    const t = now - Math.max(0, delayMs);
    const first = this.snaps[0];
    const last = this.snaps[this.snaps.length - 1];
    if (t <= first.at) return { ...first };
    if (t >= last.at) {
      const prev = this.snaps[this.snaps.length - 2];
      if (!prev || last.at === prev.at) return { ...last };
      const capped = Math.min(t, last.at + Math.max(0, maxExtrapolateMs));
      const k = (capped - last.at) / (last.at - prev.at);
      return {
        at: capped,
        x: lerp(last.x, last.x + (last.x - prev.x), k),
        y: lerp(last.y, last.y + (last.y - prev.y), k),
        z: lerp(last.z, last.z + (last.z - prev.z), k),
        heading: wrapAngle(last.heading
          + wrapAngle(last.heading - prev.heading) * k),
      };
    }
    for (let i = 1; i < this.snaps.length; i++) {
      const b = this.snaps[i];
      if (t > b.at) continue;
      const a = this.snaps[i - 1];
      const k = (t - a.at) / (b.at - a.at);
      return {
        at: t, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k),
        z: lerp(a.z, b.z, k),
        heading: wrapAngle(a.heading + wrapAngle(b.heading - a.heading) * k),
      };
    }
    return { ...last };
  }
}

/** Colyseus-style delta: only fields that moved beyond epsilon. */
export function presenceDelta(
  prev: PresenceSnapshot | null, next: PresenceSnapshot, epsilon = 0.01,
): PresenceDelta | null {
  if (!isPresenceSnapshot(next)) return null;
  if (!prev) return { ...next };
  const d: PresenceDelta = { at: next.at };
  for (const f of ['x', 'y', 'z'] as const) {
    if (Math.abs(next[f] - prev[f]) > epsilon) d[f] = next[f];
  }
  if (Math.abs(wrapAngle(next.heading - prev.heading)) > epsilon) {
    d.heading = next.heading;
  }
  return Object.keys(d).length > 1 ? d : null;
}
export function applyPresenceDelta(
  prev: PresenceSnapshot, delta: PresenceDelta,
): PresenceSnapshot {
  return {
    at: delta.at, x: delta.x ?? prev.x, y: delta.y ?? prev.y,
    z: delta.z ?? prev.z, heading: delta.heading ?? prev.heading,
  };
}

/**
 * Metacube-style chunk interest, as Blueprint A cells: the bounded set of
 * cell keys around a position that presence/world streaming must consider.
 * Radius is capped so a forged radius cannot make the host do unbounded work.
 */
export function interestCells(
  x: number, z: number, cellSize = 128, radiusCells = 1,
): string[] {
  if (!finite(x) || !finite(z) || !finite(cellSize) || cellSize <= 0) return [];
  const r = Math.max(0, Math.min(3, Math.floor(radiusCells) || 0));
  const cx = Math.floor(x / cellSize);
  const cz = Math.floor(z / cellSize);
  const keys: string[] = [];
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) keys.push(`${cx + dx},${cz + dz}`);
  }
  return keys.sort();
}
export function sameInterestCell(
  ax: number, az: number, bx: number, bz: number, cellSize = 128,
): boolean {
  return interestCells(ax, az, cellSize, 0)[0]
    === interestCells(bx, bz, cellSize, 0)[0];
}

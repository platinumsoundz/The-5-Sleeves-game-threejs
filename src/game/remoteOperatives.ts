// Remote-operative rendering for the peer-hosted party (presence only).
//
// Wires presenceInterpolation.ts (Slice G) into the engine render path:
// invited-party members from peerCoop.ts are drawn as simple element-
// coloured capsule markers with nameplates, positioned from the
// interpolator's render-delay sample — never from the raw latest
// snapshot. Extrapolation is capped by PresenceBuffer, then the marker
// holds and fades out if no fresh presence arrives. Interest-cell
// culling (interestCells) bounds what is drawn around the local player.
//
// Honesty / safety, unchanged from Slice D:
// - P2P transport is untouched; this is presence rendering only, NOT
//   authoritative world simulation, combat, loot or saves. A modified
//   client can still lie about its own position.
// - Invited party only: without an explicit invited-party party view
//   nothing renders (no stranger presence, minor-safe or otherwise).
// - Blocked players are never rendered; blocking mid-session removes
//   the marker on the next ingest. Nameplates strip contact details.
// - Wind/Water/Earth/Fire only. Dark is Kael-only and Cipher is
//   Ajaye-only; a forged dark/spirit/cipher element is refused, never
//   recoloured into a selectable element. A null element (host has not
//   declared one) renders as a neutral grey marker, not a domain.
import * as THREE from 'three';
import { PresenceBuffer, interestCells } from './presenceInterpolation';
import type { PeerElement, PeerPartyView } from './peerCoop';
import {
  isBlocked, sanitizeSocialSafety, stripContactDetails,
  type SocialSafetyState,
} from './socialSafety';

export const REMOTE_RENDER_DELAY_MS = 120;
export const REMOTE_MAX_EXTRAPOLATE_MS = 150;
/** Fresh presence stays fully opaque this long after last receipt. */
export const REMOTE_STALE_FADE_START_MS = 1500;
/** …then fades to nothing by this age and is not drawn at all. */
export const REMOTE_STALE_HIDE_MS = 4000;
export const REMOTE_INTEREST_CELL_SIZE = 128;
export const REMOTE_INTEREST_RADIUS_CELLS = 1;
/** Party cap is host + 3, so at most 3 remote operatives ever render. */
export const REMOTE_MAX_OPERATIVES = 3;

/** Canon element colours (2026-12-16): Wind green, Water blue,
 *  Earth amber-brown, Fire red. Null element = neutral grey. */
export const REMOTE_ELEMENT_COLOURS: Record<PeerElement | 'none', number> = {
  wind: 0x22c55e, water: 0x2563eb, earth: 0xb45309, fire: 0xdc2626,
  none: 0x94a3b8,
};

export interface RemotePartyUpdate {
  view: PeerPartyView | null;
  selfId: string | null;
  safety: SocialSafetyState;
  /** True only for a party joined/hosted via an invite code. */
  invitedParty: boolean;
}

export interface RemoteOperativeFrame {
  id: string;
  /** Safety-stripped nameplate text (never raw peer input). */
  name: string;
  element: PeerElement | null;
  x: number; y: number; z: number; heading: number;
  /** 1 fresh, fading toward 0 while stale; frames at 0 are omitted. */
  opacity: number;
  /** True when rendering past the newest snapshot (capped, then hold). */
  extrapolating: boolean;
  /** Milliseconds since the newest presence snapshot was received. */
  ageMs: number;
}

export type RemoteRefusalReason =
  | 'no-party' | 'not-invited-party' | 'self' | 'disconnected'
  | 'blocked' | 'invalid-name' | 'element-not-selectable'
  | 'invalid-presence' | 'party-cap';
export interface RemoteIngestResult {
  tracked: number;
  refused: { id: string; reason: RemoteRefusalReason }[];
}

/** Four selectable elements pass; null/undefined = undeclared; anything
 *  else (dark, spirit, cipher, forged strings) is refused outright. */
export function sanitizeRemoteElement(
  raw: unknown,
): PeerElement | null | 'refused' {
  if (raw === null || raw === undefined) return null;
  return raw === 'wind' || raw === 'water' || raw === 'earth' || raw === 'fire'
    ? raw : 'refused';
}

/** Nameplate text: markup/control stripped, contact details stripped
 *  for every age band (a nameplate is persistent and public-facing),
 *  Cipher refused as a peer identity. Null = do not render. */
export function sanitizeNameplate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = stripContactDetails(
    [...raw].filter((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code > 0x1f && !(code >= 0x7f && code <= 0x9f)
        && ch !== '<' && ch !== '>';
    }).join('').replace(/\s+/g, ' ').trim());
  if (cleaned.length < 2 || cleaned.length > 28) return null;
  if (cleaned.toLowerCase() === 'cipher') return null;
  return cleaned;
}

interface TrackedOperative {
  id: string;
  name: string;
  element: PeerElement | null;
  buffer: PresenceBuffer;
  /** Host-stamped presence time last accepted (dedupe/out-of-order). */
  lastPresenceAt: number | null;
  /** Local receipt stamp of the newest accepted snapshot. Snapshot
   *  buffer times are local receipt times, so clock skew between
   *  devices cannot make a peer look stale or from the future. */
  lastReceiptMs: number | null;
}

const bounded = (v: unknown, limit: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit;

/**
 * Pure tracking/interpolation layer: party view in, render frames out.
 * The engine calls frame() every tick with the local player position;
 * ingest() is called whenever the party view or safety state changes.
 */
export class RemoteOperativeTracker {
  private tracked = new Map<string, TrackedOperative>();

  get size(): number { return this.tracked.size; }
  clear(): void { this.tracked.clear(); }

  ingest(
    view: PeerPartyView | null,
    opts: {
      selfId?: string | null;
      safety: SocialSafetyState;
      invitedParty: boolean;
      nowMs: number;
    },
  ): RemoteIngestResult {
    const refused: RemoteIngestResult['refused'] = [];
    if (!view || !Array.isArray(view.members)) {
      this.clear();
      return { tracked: 0, refused: [{ id: '', reason: 'no-party' }] };
    }
    if (!opts.invitedParty) {
      // Minor-safe rule, applied to every age band: presence renders
      // for invited-party members only, never strangers.
      this.clear();
      return { tracked: 0, refused: [{ id: '', reason: 'not-invited-party' }] };
    }
    const safety = sanitizeSocialSafety(opts.safety);
    const seen = new Set<string>();
    for (const member of view.members) {
      const id = typeof member?.id === 'string' ? member.id : '';
      if (!id) continue;
      if (opts.selfId && id === opts.selfId) {
        refused.push({ id, reason: 'self' });
        continue;
      }
      if (!member.connected) {
        this.tracked.delete(id);
        refused.push({ id, reason: 'disconnected' });
        continue;
      }
      if (typeof member.name === 'string' && isBlocked(safety, member.name)) {
        this.tracked.delete(id);
        refused.push({ id, reason: 'blocked' });
        continue;
      }
      const name = sanitizeNameplate(member.name);
      if (!name) {
        this.tracked.delete(id);
        refused.push({ id, reason: 'invalid-name' });
        continue;
      }
      const element = sanitizeRemoteElement(member.presence?.element);
      if (element === 'refused') {
        this.tracked.delete(id);
        refused.push({ id, reason: 'element-not-selectable' });
        continue;
      }
      let entry = this.tracked.get(id);
      if (!entry) {
        if (this.tracked.size >= REMOTE_MAX_OPERATIVES) {
          refused.push({ id, reason: 'party-cap' });
          continue;
        }
        entry = {
          id, name, element, buffer: new PresenceBuffer(32),
          lastPresenceAt: null, lastReceiptMs: null,
        };
        this.tracked.set(id, entry);
      }
      entry.name = name;
      entry.element = element;
      seen.add(id);

      const p = member.presence;
      if (!p) continue; // roster-only so far; frame() omits until presence
      if (!bounded(p.x, 9200) || !bounded(p.y, 500) || !bounded(p.z, 9200)
        || !bounded(p.heading, Math.PI * 2) || !Number.isFinite(p.at)) {
        refused.push({ id, reason: 'invalid-presence' });
        continue;
      }
      // Party-state broadcasts repeat the same presence (chat, ready…):
      // only a strictly newer host stamp is a new snapshot.
      if (entry.lastPresenceAt !== null && p.at <= entry.lastPresenceAt) continue;
      const stamp = Math.max(opts.nowMs, (entry.lastReceiptMs ?? 0) + 1);
      if (entry.buffer.push({
        at: stamp, x: p.x, y: p.y, z: p.z, heading: p.heading,
      })) {
        entry.lastPresenceAt = p.at;
        entry.lastReceiptMs = stamp;
      }
    }
    for (const id of [...this.tracked.keys()]) {
      if (!seen.has(id)) this.tracked.delete(id);
    }
    return { tracked: this.tracked.size, refused };
  }

  /**
   * Render frames for one tick. Positions come from the interpolator's
   * render-delay sample (capped extrapolation, then hold); stale peers
   * fade and then vanish; peers outside the local interest cells are
   * culled. No snapshots / no local position = no frames (fallback is
   * simply not drawing anyone, never inventing a position).
   */
  frame(
    nowMs: number,
    local: { x: number; z: number } | null,
    opts: { interestRadiusCells?: number } = {},
  ): RemoteOperativeFrame[] {
    if (!Number.isFinite(nowMs) || !local
      || !Number.isFinite(local.x) || !Number.isFinite(local.z)) return [];
    const cells = new Set(interestCells(
      local.x, local.z, REMOTE_INTEREST_CELL_SIZE,
      opts.interestRadiusCells ?? REMOTE_INTEREST_RADIUS_CELLS));
    if (cells.size === 0) return [];
    const frames: RemoteOperativeFrame[] = [];
    for (const entry of this.tracked.values()) {
      if (entry.buffer.size === 0 || entry.lastReceiptMs === null) continue;
      const ageMs = nowMs - entry.lastReceiptMs;
      if (ageMs > REMOTE_STALE_HIDE_MS) continue;
      const opacity = ageMs <= REMOTE_STALE_FADE_START_MS ? 1
        : Math.max(0, 1 - (ageMs - REMOTE_STALE_FADE_START_MS)
          / (REMOTE_STALE_HIDE_MS - REMOTE_STALE_FADE_START_MS));
      if (opacity <= 0) continue;
      const sample = entry.buffer.sample(
        nowMs, REMOTE_RENDER_DELAY_MS, REMOTE_MAX_EXTRAPOLATE_MS);
      if (!sample) continue;
      const cell = interestCells(
        sample.x, sample.z, REMOTE_INTEREST_CELL_SIZE, 0)[0];
      if (!cell || !cells.has(cell)) continue; // interest-cell culling
      frames.push({
        id: entry.id, name: entry.name, element: entry.element,
        x: sample.x, y: sample.y, z: sample.z, heading: sample.heading,
        opacity,
        extrapolating: nowMs - REMOTE_RENDER_DELAY_MS > entry.lastReceiptMs,
        ageMs,
      });
    }
    return frames.sort((a, b) => a.id.localeCompare(b.id));
  }
}

// --- THREE marker renderer -------------------------------------------------
// Minimal labelled presence marker: element-coloured capsule + ground
// ring + heading tick + nameplate sprite. Deliberately not a character
// rig — remote appearance/customisation is not synced, and pretending
// otherwise would overclaim. Swap in rigs only when appearance sync
// exists and is playtested.

interface Marker {
  group: THREE.Group;
  capsuleMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  sprite: THREE.Sprite | null;
  spriteMat: THREE.SpriteMaterial | null;
  nameKey: string;
}

function nameplateTexture(name: string, element: PeerElement | null):
  THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = 'rgba(10,14,52,0.78)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 48, 12);
  ctx.fill();
  ctx.fillStyle = '#f6ecd4';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = element
    ? `${name} · ${element[0].toUpperCase()}${element.slice(1)}` : name;
  ctx.fillText(label, 128, 33, 228);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class RemoteOperativeRenderer {
  readonly group = new THREE.Group();
  private markers = new Map<string, Marker>();
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.name = 'remote-operatives-presence-only';
    scene.add(this.group);
  }

  get count(): number { return this.markers.size; }

  private createMarker(frame: RemoteOperativeFrame): Marker {
    const colour = REMOTE_ELEMENT_COLOURS[frame.element ?? 'none'];
    const group = new THREE.Group();
    group.name = `remote-operative:${frame.id}`;
    group.userData = {
      presenceOnly: true, authoritative: false, element: frame.element,
    };
    const capsuleMat = new THREE.MeshStandardMaterial({
      color: colour, roughness: 0.55, metalness: 0.05, transparent: true,
    });
    const capsule = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.32, 0.85, 4, 12), capsuleMat);
    capsule.position.y = 0.92;
    capsule.name = 'presence-capsule';
    group.add(capsule);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colour, transparent: true, depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    ring.name = 'presence-ring';
    group.add(ring);
    const tick = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 8), ringMat);
    tick.rotation.x = Math.PI / 2;
    tick.position.set(0, 0.06, 0.72);
    tick.name = 'presence-heading-tick';
    group.add(tick);
    const marker: Marker = {
      group, capsuleMat, ringMat, sprite: null, spriteMat: null, nameKey: '',
    };
    this.group.add(group);
    return marker;
  }

  private refreshNameplate(marker: Marker, frame: RemoteOperativeFrame): void {
    const key = `${frame.name}|${frame.element ?? 'none'}`;
    if (marker.nameKey === key) return;
    marker.nameKey = key;
    const texture = nameplateTexture(frame.name, frame.element);
    if (!texture) return; // headless/test environment: capsule still renders
    if (!marker.sprite || !marker.spriteMat) {
      marker.spriteMat = new THREE.SpriteMaterial({
        map: texture, transparent: true, depthWrite: false,
      });
      marker.sprite = new THREE.Sprite(marker.spriteMat);
      marker.sprite.scale.set(2.3, 0.575, 1);
      marker.sprite.position.y = 2.1;
      marker.sprite.name = 'presence-nameplate';
      marker.group.add(marker.sprite);
    } else {
      marker.spriteMat.map?.dispose();
      marker.spriteMat.map = texture;
      marker.spriteMat.needsUpdate = true;
    }
  }

  private destroyMarker(id: string): void {
    const marker = this.markers.get(id);
    if (!marker) return;
    this.markers.delete(id);
    this.group.remove(marker.group);
    marker.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry?.dispose();
    });
    marker.capsuleMat.dispose();
    marker.ringMat.dispose();
    marker.spriteMat?.map?.dispose();
    marker.spriteMat?.dispose();
  }

  /** Sync markers to this tick's frames; absent ids are removed. */
  update(frames: readonly RemoteOperativeFrame[]): void {
    const seen = new Set<string>();
    for (const frame of frames) {
      seen.add(frame.id);
      let marker = this.markers.get(frame.id);
      if (!marker) {
        marker = this.createMarker(frame);
        this.markers.set(frame.id, marker);
      }
      const colour = REMOTE_ELEMENT_COLOURS[frame.element ?? 'none'];
      marker.capsuleMat.color.setHex(colour);
      marker.ringMat.color.setHex(colour);
      marker.capsuleMat.opacity = frame.opacity;
      marker.ringMat.opacity = frame.opacity * 0.9;
      if (marker.spriteMat) marker.spriteMat.opacity = frame.opacity;
      marker.group.position.set(frame.x, frame.y, frame.z);
      marker.group.rotation.y = frame.heading;
      marker.group.visible = frame.opacity > 0;
      marker.group.userData.element = frame.element;
      this.refreshNameplate(marker, frame);
    }
    for (const id of [...this.markers.keys()]) {
      if (!seen.has(id)) this.destroyMarker(id);
    }
  }

  clear(): void {
    for (const id of [...this.markers.keys()]) this.destroyMarker(id);
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.group);
  }
}

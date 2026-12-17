import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Bike, Bird, Blocks, Home, RotateCcw, Undo2 } from 'lucide-react';
import {
  assignPerches, birdPhaseAt, generateSettlement, residentPoseAt,
  settlementSummary, type DensityTier,
} from '../game/settlementDensity';
import {
  SPORT_MAX_SCORE, SPORT_RAMPS, SPORT_RINGS, createBikeState,
  createPelicanState, evaluateSportEntry, stepBike, stepPelican,
  type BikeState, type PelicanState,
} from '../game/bmxPelicanSport';
import {
  VOXEL_BLUEPRINTS, VOXEL_D, VOXEL_H, VOXEL_MATERIALS, VOXEL_W,
  applyVoxelEdit, blueprintGrid, countMaterial, createVoxelSession,
  placeVoxel, removeVoxel, scoreVoxelBuild, undoVoxelEdit, voxelIndex,
  type VoxelSession,
} from '../game/voxelYard';
import { reportGuildScreenState } from '../game/guildBridge';
import { TRAVERSE_YARD_SHELL, traverseProfile, type TraverseSlice } from '../game/traverseYardShell';
import { splitGeometry, type ControllerSlotsState } from '../game/splitscreen';
import type { PadInput } from '../game/phonePad';
import type { ElementDomain } from '../types/game';
import { recordPortedEvent, browserStorage } from '../game/portedWiring';
import { soundFX } from '../game/audio';
import { bgmCueForMode } from '../game/presentation';
import { animateCharacterRig, createAjayeRig, type ArticulatedCharacter } from '../game/characterBuilder';
import { ELEMENT_COLOURS, POPULATION_ROSTER } from '../game/populationAppearance';
import {
  buildKaykitEnvironment, envTierForHints, planEnvRing, planEnvScatter,
} from '../game/kaykitEnvironment';

type YardMode = 'settlement' | 'bmx' | 'voxel';

interface TraverseYardProps {
  reducedMotion: boolean;
  onClose: () => void;
  /** Universal shell wiring (traverseYardShell.ts): profile/domain,
   *  Guild-owned slots, settings/QS, title exit, shared save. */
  heroName?: string;
  attunement?: ElementDomain;
  slotsState?: ControllerSlotsState | null;
  guestInputRef?: React.MutableRefObject<Record<number, PadInput>>;
  muted?: boolean;
  shellPaused?: boolean;
  sharedBest?: { bmx: number; voxel: number; slices: string[] };
  onResult?: (slice: TraverseSlice, score: number, completed: boolean) => void;
  onOpenSettings?: () => void;
  onExitToTitle?: () => void;
  /** Existing App return path: exact-origin Guild bridge exit, or the
   * canonical Guild origin when standalone. Music is the host bridge's:
   * this yard starts no BGM of its own, so Guild music keeps priority. */
  onReturnToGuild?: () => void;
}

const BEST_KEY = 'sleeves-threejs.traverse-yard.v1';
const WALL_COLORS = [0xd6c7a8, 0xb8c4ce, 0xc9a689, 0xa8bfa5, 0xc4a4b8, 0x9fb4c7];
const ROOF_COLORS = [0x7c3f2c, 0x475569, 0x8a5a2b, 0x365f4d, 0x6d3b5e, 0x334155];

function loadBest(): { bmx: number; voxel: number } {
  try {
    const raw = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, unknown>;
    const clamp = (v: unknown, max: number) =>
      (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
    return { bmx: clamp(raw.bmx, SPORT_MAX_SCORE), voxel: clamp(raw.voxel, 1000) };
  } catch {
    return { bmx: 0, voxel: 0 };
  }
}


// --- Visual kit (audit fix): shared low-poly geometry/material caches so
// the building kit + street props stay cheap on phone GPUs. -------------
const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: number, rough = 0.85, emissive = 0, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${emissive}|${emissiveIntensity}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, emissive, emissiveIntensity });
    matCache.set(key, m);
  }
  return m;
}
const geoCache = new Map<string, THREE.BufferGeometry>();
function boxGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const key = `b${w.toFixed(2)},${h.toFixed(2)},${d.toFixed(2)}`;
  let g = geoCache.get(key);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(key, g); }
  return g;
}
function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, rough = 0.85): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeo(w, h, d), mat(color, rough));
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function cyl(rt: number, rb: number, h: number, color: number, x = 0, y = 0, z = 0, seg = 8): THREE.Mesh {
  const key = `c${rt},${rb},${h.toFixed(2)},${seg}`;
  let g = geoCache.get(key);
  if (!g) { g = new THREE.CylinderGeometry(rt, rb, h, seg); geoCache.set(key, g); }
  const mesh = new THREE.Mesh(g, mat(color, 0.9));
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function sph(r: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const key = `s${r}`;
  let g = geoCache.get(key);
  if (!g) { g = new THREE.SphereGeometry(r, 10, 8); geoCache.set(key, g); }
  const mesh = new THREE.Mesh(g, mat(color, 0.9));
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
/** Tube (frame/fork/rail) stretched between two local points. */
function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number): THREE.Mesh {
  const dir = b.clone().sub(a); const len = dir.length();
  const mesh = cyl(r, r, len, color, 0, 0, 0, 6);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}
const shadowTexCache: { tex: THREE.Texture | null } = { tex: null };
function contactShadow(radius: number, opacity = 0.32): THREE.Mesh {
  if (!shadowTexCache.tex && typeof document !== 'undefined') {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      grad.addColorStop(0, 'rgba(10,18,10,0.85)'); grad.addColorStop(1, 'rgba(10,18,10,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    }
    shadowTexCache.tex = new THREE.CanvasTexture(c);
  }
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 20),
    new THREE.MeshBasicMaterial({ map: shadowTexCache.tex ?? undefined, transparent: true, opacity, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.035; mesh.renderOrder = 1;
  mesh.name = 'contact-shadow';
  return mesh;
}

interface RigPerson { rig: ArticulatedCharacter; root: THREE.Group }
/**
 * Real articulated rig for every yard person (audit: no capsule people).
 * Canon: Ajaye's Sleeve is BLUE on the LEFT FOREARM ONLY until Cipher
 * appears, so Ajaye rigs are built on the water domain; residents and
 * P2-P4 guests are not Sleeve holders — their sleeve mesh + glow are
 * hidden. Pending/unapproved appearances stay abstract (hood + slot
 * scarf, no invented face/hair/costume). Resident variety comes from
 * populationAppearance tokens (element accent, hair, build) only.
 */
function rigPerson(opts: {
  ajaye?: boolean; abstract?: boolean; outfit?: number; skin?: number;
  accent?: number; tokens?: string; build?: string;
}): RigPerson {
  const rig = createAjayeRig('water', opts.outfit ?? 0x27272a, opts.skin ?? 0x8d5524);
  const root = rig.root;
  root.add(contactShadow(0.55));
  if (!opts.ajaye) {
    if (rig.sleeveMesh) rig.sleeveMesh.visible = false;
    if (rig.sleeveGlowLight) { rig.sleeveGlowLight.visible = false; rig.sleeveGlowLight.intensity = 0; }
    // Plain cloth left forearm where the Sleeve would sit.
    const forearm = cyl(0.052, 0.046, 0.24, opts.outfit ?? 0x3f4756, 0, -0.37, 0, 8);
    forearm.name = 'plain-left-forearm';
    rig.leftArm.add(forearm);
  }
  const accent = opts.accent ?? 0x94a3b8;
  const tokens = (opts.tokens ?? '').toLowerCase();
  // Scarf / sash / belt accent from the appearance tokens.
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 6, 14), mat(accent, 0.8));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.34; scarf.castShadow = true;
  scarf.name = 'accent-scarf';
  rig.bodyGroup.add(scarf);
  if (/sash|belt|coat/.test(tokens)) {
    const sash = box(0.4, 0.09, 0.27, accent, 0, 0.95, 0);
    sash.rotation.z = /sash/.test(tokens) ? 0.5 : 0; sash.name = 'accent-sash-belt';
    rig.bodyGroup.add(sash);
  }
  const hair = 0x241a14;
  if (opts.abstract) {
    // Pending appearance: abstract hood silhouette, nothing invented.
    const hood = sph(0.19, 0x475569, 0, 0.05, -0.04);
    hood.scale.set(1, 1.12, 1); hood.name = 'pending-abstract-hood';
    const veil = box(0.2, 0.24, 0.03, 0x334155, 0, -0.02, 0.13);
    veil.name = 'pending-abstract-veil';
    rig.headGroup.add(hood, veil);
  } else if (/ponytail/.test(tokens)) {
    const tail = cyl(0.045, 0.025, 0.42, hair, 0, -0.14, -0.16, 6);
    tail.rotation.x = 0.35; tail.name = 'hair-ponytail'; rig.headGroup.add(tail);
  } else if (/braid|locs/.test(tokens)) {
    for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) {
      const strand = cyl(0.02, 0.014, 0.4, hair, side * (0.09 + i * 0.035), -0.16, -0.05 - i * 0.02, 5);
      strand.name = 'hair-braids-locs'; rig.headGroup.add(strand);
    }
  } else if (/bun|topknot/.test(tokens)) {
    const bun = sph(0.075, hair, 0, 0.2, -0.03); bun.name = 'hair-bun'; rig.headGroup.add(bun);
  } else if (/long|layered hair/.test(tokens)) {
    const fall = box(0.24, 0.44, 0.07, hair, 0, -0.12, -0.13);
    fall.name = 'hair-long-fall'; rig.headGroup.add(fall);
  }
  const build = (opts.build ?? tokens).toLowerCase();
  const width = /broad|strong|sturdy/.test(build) ? 1.14 : /soft/.test(build) ? 1.07 : /lean/.test(build) ? 0.92 : 1;
  root.scale.set(width, 1, width);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
  return { rig, root };
}
function poseRig(person: RigPerson, speed: number, t: number, reducedMotion: boolean): void {
  animateCharacterRig(person.rig, {
    speed, isGrounded: true, isWallRunning: false, wallSide: 0,
    attackTimer: 0, castTimer: 0, isBlocking: false, hitFlashTimer: 0,
    elapsed: t, reducedMotion,
  }, 1 / 60);
}

/** Building kit: plinth, corner posts, gable roof, door, framed glowing
 *  windows, shutters, awning + hanging abstract-glyph sign for trade
 *  buildings. Front (+Z local) faces the plaza. Window materials are
 *  collected so the hour can light them at dusk/night. */
function buildingKit(
  b: { kind: string; w: number; d: number; h: number; palette: number },
  windowMats: THREE.MeshStandardMaterial[],
): THREE.Group {
  const g = new THREE.Group();
  const wall = WALL_COLORS[b.palette % WALL_COLORS.length];
  const roofC = ROOF_COLORS[b.palette % ROOF_COLORS.length];
  const trim = 0x5b4632;
  const walls = box(b.w, b.h, b.d, wall, 0, b.h / 2, 0);
  walls.name = 'kit-walls'; g.add(walls);
  g.add(box(b.w + 0.35, 0.35, b.d + 0.35, 0x8a7a63, 0, 0.17, 0)); // plinth
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(box(0.18, b.h, 0.18, trim, sx * (b.w / 2 - 0.05), b.h / 2, sz * (b.d / 2 - 0.05)));
  }
  g.add(box(b.w + 0.16, 0.16, b.d + 0.16, trim, 0, b.h - 0.05, 0)); // eaves beam
  // Gable roof: two sloped slabs + triangular gable ends + ridge.
  const rise = 1.25; const slopeLen = Math.hypot(b.d / 2 + 0.45, rise);
  const slopeAng = Math.atan2(rise, b.d / 2 + 0.45);
  for (const side of [-1, 1]) {
    const slab = box(b.w + 0.7, 0.14, slopeLen, roofC, 0, b.h + rise / 2, side * (b.d / 4 + 0.1));
    slab.rotation.x = side * slopeAng; slab.name = 'kit-gable-roof';
    g.add(slab);
    const shape = new THREE.Shape();
    shape.moveTo(-b.d / 2, 0); shape.lineTo(b.d / 2, 0); shape.lineTo(0, rise); shape.closePath();
    const gable = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(wall, 0.9));
    gable.material = (gable.material as THREE.MeshStandardMaterial).clone();
    (gable.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    gable.rotation.y = Math.PI / 2;
    gable.position.set(side * (b.w / 2 - 0.02), b.h, 0);
    gable.castShadow = true; gable.name = 'kit-gable-end';
    g.add(gable);
  }
  g.add(box(b.w + 0.75, 0.16, 0.22, trim, 0, b.h + rise + 0.02, 0)); // ridge beam
  if (b.kind !== 'stall') {
    const chimney = box(0.42, 1.0, 0.42, 0x9a6a55, b.w / 4, b.h + rise - 0.1, 0);
    chimney.name = 'kit-chimney'; g.add(chimney, box(0.56, 0.14, 0.56, 0x6e4a3a, b.w / 4, b.h + rise + 0.42, 0));
  }
  // Door with frame, step, knob and lintel on the plaza face.
  const front = b.d / 2;
  const door = box(0.86, 1.85, 0.1, b.kind === 'house' ? 0x6b4a2f : 0x4a5d6b, 0, 0.95, front + 0.03);
  door.name = 'kit-door'; g.add(door);
  g.add(box(1.06, 0.14, 0.14, trim, 0, 1.95, front + 0.05));
  for (const sx of [-1, 1]) g.add(box(0.13, 1.95, 0.13, trim, sx * 0.5, 0.98, front + 0.05));
  g.add(box(1.3, 0.16, 0.55, 0xa08b6d, 0, 0.08, front + 0.32)); // step
  g.add(sph(0.055, 0xd9a441, 0.3, 0.98, front + 0.11)); // knob
  // Windows: framed, mullioned, hour-lit; shutters on houses.
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xbfe3f2, roughness: 0.25, emissive: 0xffb84d, emissiveIntensity: 0,
  });
  windowMats.push(winMat);
  const addWindow = (x: number, y: number, z: number, rotY: number) => {
    const win = new THREE.Group();
    const pane = new THREE.Mesh(boxGeo(0.62, 0.78, 0.06), winMat);
    pane.name = 'kit-window'; win.add(pane);
    win.add(box(0.74, 0.09, 0.09, trim, 0, 0.43, 0.01), box(0.74, 0.09, 0.09, trim, 0, -0.43, 0.01));
    win.add(box(0.07, 0.8, 0.08, trim, 0, 0, 0.02), box(0.64, 0.07, 0.08, trim, 0, 0, 0.02));
    if (b.kind === 'house') {
      for (const sx of [-1, 1]) {
        const shutter = box(0.3, 0.82, 0.05, roofC, sx * 0.52, 0, 0);
        shutter.name = 'kit-shutter'; win.add(shutter);
      }
      win.add(box(0.8, 0.16, 0.2, 0x7a5a3d, 0, -0.55, 0.08)); // flower box
      for (let i = 0; i < 3; i += 1) win.add(sph(0.09, [0xd96a8a, 0xe8c66f, 0x9a7fd4][i], -0.24 + i * 0.24, -0.42, 0.1));
    }
    win.position.set(x, y, z); win.rotation.y = rotY;
    g.add(win);
  };
  const wy = Math.min(b.h - 0.9, 2.1);
  addWindow(-b.w / 4 - 0.35, wy, front + 0.04, 0);
  addWindow(b.w / 4 + 0.35, wy, front + 0.04, 0);
  if (b.h > 4.4) addWindow(0, b.h - 1.0, front + 0.04, 0);
  addWindow(b.w / 2 + 0.04, wy, 0, Math.PI / 2);
  addWindow(-b.w / 2 - 0.04, wy, 0, -Math.PI / 2);
  // Trade dressing: striped awning on posts + hanging sign (abstract
  // glyph bars only — no invented text/logo).
  if (b.kind === 'stall' || b.kind === 'workshop' || b.kind === 'storehouse') {
    const awningY = Math.max(2.0, b.h * 0.72);
    for (let i = 0; i < 5; i += 1) {
      const stripe = box(b.w / 5 + 0.02, 0.07, 1.5, i % 2 ? 0xf2e6cf : roofC,
        -b.w / 2 + (b.w / 5) * (i + 0.5), awningY, front + 0.72);
      stripe.rotation.x = 0.32; stripe.name = 'kit-awning'; g.add(stripe);
    }
    for (const sx of [-1, 1]) g.add(cyl(0.05, 0.05, awningY - 0.2, trim, sx * (b.w / 2 - 0.15), (awningY - 0.2) / 2, front + 1.32, 6));
    const bracket = box(0.08, 0.08, 1.0, trim, b.w / 2 - 0.3, 2.75, front + 0.45);
    const sign = box(0.72, 0.52, 0.07, 0xf2e6cf, b.w / 2 - 0.3, 2.32, front + 0.88);
    sign.name = 'kit-sign';
    g.add(bracket, sign);
    for (let i = 0; i < 3; i += 1) {
      g.add(box(0.44 - i * 0.1, 0.07, 0.03, roofC, b.w / 2 - 0.3, 2.44 - i * 0.15, front + 0.93));
    }
    // Crates + barrel by the door.
    g.add(box(0.55, 0.55, 0.55, 0xa97c50, -b.w / 2 + 0.45, 0.28, front + 0.75));
    g.add(box(0.45, 0.45, 0.45, 0x8a6a45, -b.w / 2 + 0.5, 0.78, front + 0.72));
    g.add(cyl(0.3, 0.34, 0.75, 0x7a5a3d, b.w / 2 - 0.45, 0.38, front + 0.7, 10));
  }
  const shadow = contactShadow(Math.max(b.w, b.d) * 0.72, 0.2);
  shadow.scale.set(1.25, 1, 1); g.add(shadow);
  return g;
}

function birdMesh(): THREE.Group {
  const group = new THREE.Group();
  const body = sph(0.16, 0x8a6d4f); body.scale.set(1, 0.85, 1.5); body.name = 'sparrow-body';
  const belly = sph(0.12, 0xe8dcc4, 0, -0.05, 0.05); belly.scale.set(0.85, 0.7, 1.3);
  const head = sph(0.11, 0x6b5138, 0, 0.1, 0.2); head.name = 'sparrow-head';
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), mat(0xd9a441, 0.7));
  beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.09, 0.34); beak.name = 'sparrow-beak';
  const tail = box(0.13, 0.03, 0.3, 0x75593d, 0, 0.03, -0.3);
  tail.rotation.x = -0.35; tail.name = 'sparrow-tail';
  const wingGeo = boxGeo(0.42, 0.03, 0.2);
  const left = new THREE.Mesh(wingGeo, mat(0x75593d, 0.9));
  left.position.x = -0.26; left.castShadow = true;
  const right = new THREE.Mesh(wingGeo, mat(0x75593d, 0.9));
  right.position.x = 0.26; right.castShadow = true;
  left.name = 'wing-l'; right.name = 'wing-r';
  group.add(body, belly, head, beak, tail, left, right);
  for (const sx of [-1, 1]) group.add(sph(0.022, 0x14100c, sx * 0.07, 0.14, 0.27));
  group.add(contactShadow(0.3, 0.25));
  return group;
}

/**
 * Traverse Yard: three original, licence-safe playable slices in one
 * Three.js yard, launched from the Guild Minigames hub.
 *  1. Settlement — procedural density, perch points, resident routines,
 *     roof birds; walk it with WASD/touch/controller.
 *  2. BMX & Pelican — non-canon sport traversal (never story/ranked/PvP;
 *     see evaluateSportEntry) with a pelican companion scouting rings.
 *  3. Voxel Yard — place/remove blocks to match a blueprint.
 * Display-only scores on this device; nothing maps to credits or tokens.
 */
export const TraverseYard: React.FC<TraverseYardProps> = ({
  reducedMotion, onClose, onReturnToGuild, heroName, attunement, slotsState,
  guestInputRef, muted = false, shellPaused = false, sharedBest, onResult,
  onOpenSettings, onExitToTitle,
}) => {
  const profile = traverseProfile({ heroName, attunement, slots: slotsState ?? undefined });
  const profileRef = useRef(profile); profileRef.current = profile;
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false); pausedRef.current = paused || shellPaused;
  const [mode, setMode] = useState<YardMode>('settlement');
  const [seed, setSeed] = useState(5);
  const [tier, setTier] = useState<DensityTier>('medium');
  const [hour, setHour] = useState(9);
  const [feedback, setFeedback] = useState('Walk the lanes — residents follow their day, birds claim the perches.');
  const [hud, setHud] = useState('');
  const [best, setBest] = useState(() => {
    const local = loadBest(); // legacy slice-only store, migrated by max
    return { bmx: Math.max(local.bmx, sharedBest?.bmx ?? 0),
      voxel: Math.max(local.voxel, sharedBest?.voxel ?? 0) };
  });
  const [material, setMaterial] = useState(VOXEL_MATERIALS[0].id);
  const [removeMode, setRemoveMode] = useState(false);
  const [cursor, setCursor] = useState({ x: 3, y: 0, z: 4 });
  const [voxel, setVoxel] = useState<VoxelSession>(() => createVoxelSession('plaza-arch'));

  const settlement = useMemo(() => generateSettlement(seed, tier), [seed, tier]);
  const summary = useMemo(() => settlementSummary(settlement), [settlement]);
  const blueprint = VOXEL_BLUEPRINTS.find((b) => b.id === voxel.blueprintId) ?? VOXEL_BLUEPRINTS[0];
  const voxelScore = useMemo(() => scoreVoxelBuild(voxel.grid, blueprint), [voxel.grid, blueprint]);
  const sportGate = evaluateSportEntry({ mode: 'minigames' });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const hourRef = useRef(hour);
  const keysRef = useRef<Set<string>>(new Set());
  const touchRef = useRef({ pedal: 0, steer: 0, forward: 0, strafe: 0 });
  const hopQueuedRef = useRef(false);
  const callRef = useRef(false);
  const bikeRef = useRef<BikeState>(createBikeState());
  const pelicanRef = useRef<PelicanState>(createPelicanState());
  const walkerRef = useRef({ x: 0, z: 10, yaw: Math.PI });
  const voxelRef = useRef(voxel);
  voxelRef.current = voxel;
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  const materialRef = useRef(material);
  materialRef.current = material;
  const removeModeRef = useRef(removeMode);
  removeModeRef.current = removeMode;
  const rebuildVoxelRef = useRef<(() => void) | null>(null);
  const finishedBankedRef = useRef(false);

  // Guild host bridge: report playing while the yard is open; App's own
  // effect re-reports on mode/pause changes, and unmount reports paused.
  useEffect(() => {
    // Menu BGM (Sakura Haze) through the shared audio manager; Guild
    // host music still wins via its guild factor, settings mute honoured.
    if (!muted) soundFX.setBgmCue(bgmCueForMode('menu'));
    reportGuildScreenState('playing');
    return () => { reportGuildScreenState('paused'); };
  }, []);

  const reportedRef = useRef<Set<string>>(new Set());
  const reportSlice = useCallback((slice: TraverseSlice, score: number, completed: boolean) => {
    onResult?.(slice, score, completed);
    const key = `${slice}:${completed ? 'complete' : 'visit'}`;
    if (reportedRef.current.has(key)) return;
    reportedRef.current.add(key);
    const { unlocked } = recordPortedEvent(browserStorage(),
      completed ? 'traverse-yard-complete' : 'traverse-yard', { slice, score });
    if (completed && !muted) soundFX.playLevelUp();
    if (unlocked.length) {
      setFeedback(`Achievement unlocked: ${unlocked.map((u) => u.title).join(' · ')}`);
    }
  }, [onResult]);
  useEffect(() => { reportSlice(mode, 0, false); }, [mode, reportSlice]);
  // App Escape / gamepad Start while the yard is open toggles this pause
  // (App must not close the whole hub from under a run).
  useEffect(() => {
    const toggle = () => setPaused((v) => !v);
    window.addEventListener('sleeves:traverse-pause', toggle);
    return () => window.removeEventListener('sleeves:traverse-pause', toggle);
  }, []);
  useEffect(() => {
    reportGuildScreenState(paused || shellPaused ? 'paused' : 'playing');
  }, [paused, shellPaused]);
  const bankBest = useCallback((kind: 'bmx' | 'voxel', score: number) => {
    reportSlice(kind, score, true);
    setBest((prev) => {
      const next = { ...prev, [kind]: Math.max(prev[kind], score) };
      try { window.localStorage.setItem(BEST_KEY, JSON.stringify(next)); } catch { /* display only */ }
      return next;
    });
  }, [reportSlice]);

  useEffect(() => {
    if (voxelScore.complete) bankBest('voxel', voxelScore.score);
  }, [voxelScore.complete, voxelScore.score, bankBest]);

  const editVoxel = useCallback((x: number, y: number, z: number, remove: boolean) => {
    setVoxel((session) => {
      const result = remove
        ? removeVoxel(session.grid, x, y, z)
        : placeVoxel(session.grid, x, y, z, materialRef.current);
      if (!result.ok) {
        setFeedback(result.reason === 'needs-support'
          ? 'That block would float — build from the ground, a block below, or a neighbour.'
          : result.reason === 'out-of-stock'
            ? 'Out of that material — remove blocks or pick another.'
            : result.reason === 'cell-occupied'
              ? 'Cell occupied — remove it first (right-click / Remove mode).'
              : 'Nothing to edit there.');
        return session;
      }
      const next = applyVoxelEdit(session, result);
      const score = scoreVoxelBuild(next.grid, VOXEL_BLUEPRINTS.find((b) => b.id === next.blueprintId) ?? VOXEL_BLUEPRINTS[0]);
      setFeedback(score.complete
        ? `Blueprint complete — ${score.score} display pts${score.extra ? ` (${score.extra} extra blocks cost points)` : ''}.`
        : `${score.matched}/${score.targetCells} blueprint cells matched.`);
      return next;
    });
  }, []);

  // Keyboard: movement + voxel cursor. Touch and controller feed the same refs.
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
      const code = event.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
      if (code === 'KeyP' && !event.repeat) { setPaused((v) => !v); return; }
      if (pausedRef.current) return;
      if (code === 'Digit1') setMode('settlement');
      if (code === 'Digit2') setMode('bmx');
      if (code === 'Digit3') setMode('voxel');
      if (code === 'Space' && !event.repeat && modeRef.current !== 'voxel') hopQueuedRef.current = true;
      if (code === 'KeyC') callRef.current = true;
      if (modeRef.current === 'voxel' && !event.repeat) {
        const c = { ...cursorRef.current };
        if (code === 'ArrowLeft' || code === 'KeyA') c.x = Math.max(0, c.x - 1);
        if (code === 'ArrowRight' || code === 'KeyD') c.x = Math.min(VOXEL_W - 1, c.x + 1);
        if (code === 'ArrowUp' || code === 'KeyW') c.z = Math.max(0, c.z - 1);
        if (code === 'ArrowDown' || code === 'KeyS') c.z = Math.min(VOXEL_D - 1, c.z + 1);
        if (code === 'KeyR' || code === 'PageUp') c.y = Math.min(VOXEL_H - 1, c.y + 1);
        if (code === 'KeyF' || code === 'PageDown') c.y = Math.max(0, c.y - 1);
        if (code === 'Enter' || code === 'Space') editVoxel(c.x, c.y, c.z, removeModeRef.current);
        if (code === 'Backspace' || code === 'Delete') editVoxel(c.x, c.y, c.z, true);
        if (code === 'KeyQ') {
          const idx = VOXEL_MATERIALS.findIndex((m) => m.id === materialRef.current);
          setMaterial(VOXEL_MATERIALS[(idx + 1) % VOXEL_MATERIALS.length].id);
        }
        if (code === 'KeyZ' && (event.ctrlKey || event.metaKey)) setVoxel((s) => undoVoxelEdit(s));
        setCursor(c);
      }
      keysRef.current.add(code);
    };
    const up = (event: KeyboardEvent) => {
      keysRef.current.delete(event.code);
      if (event.code === 'KeyC') callRef.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [editVoxel]);

  // Three.js scene. Rebuilt when the settlement changes; voxel meshes are
  // rebuilt through rebuildVoxelRef when the grid/cursor/blueprint changes.
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    // Match the main engine's colour pipeline (ACES + sRGB) so the yard
    // does not read washed-out beside the story world; pixel ratio is
    // capped like the engine governor's balanced tier.
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87b5d6);
    scene.fog = new THREE.Fog(0x87b5d6, 70, 160);
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 300);
    const hemi = new THREE.HemisphereLight(0xeaf6ff, 0x4a6741, 1.05);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
    sun.position.set(30, 45, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -48; sun.shadow.camera.right = 48;
    sun.shadow.camera.top = 48; sun.shadow.camera.bottom = -48;
    sun.shadow.camera.near = 5; sun.shadow.camera.far = 130;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    const windowMats: THREE.MeshStandardMaterial[] = [];
    const lampMats: THREE.MeshStandardMaterial[] = [];

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(46, 40),
      new THREE.MeshStandardMaterial({ color: 0x6f9e57, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    // Settlement group -----------------------------------------------------
    const settlementGroup = new THREE.Group();
    const plazaDisc = new THREE.Mesh(
      new THREE.CircleGeometry(7, 28),
      new THREE.MeshStandardMaterial({ color: 0xcbb98f, roughness: 1 }),
    );
    plazaDisc.rotation.x = -Math.PI / 2;
    plazaDisc.position.y = 0.02;
    plazaDisc.receiveShadow = true;
    settlementGroup.add(plazaDisc);
    // Plaza well: stone ring, posts, little gable cap, bucket.
    const well = new THREE.Group(); well.name = 'street-well';
    const ring = cyl(1.15, 1.3, 0.85, 0x9a8a72, 0, 0.42, 0, 14); well.add(ring);
    const waterDisc = cyl(0.95, 0.95, 0.06, 0x2f7fd0, 0, 0.78, 0, 14); well.add(waterDisc);
    for (const sx of [-1, 1]) well.add(cyl(0.07, 0.07, 2.3, 0x6b4a2f, sx * 1.05, 1.15, 0, 6));
    for (const side of [-1, 1]) {
      const cap = box(2.7, 0.1, 1.15, 0x7c3f2c, 0, 2.55, side * 0.42);
      cap.rotation.x = side * 0.5; well.add(cap);
    }
    const axle = cyl(0.06, 0.06, 2.1, 0x5b4632, 0, 2.05, 0, 6);
    axle.rotation.z = Math.PI / 2; well.add(axle);
    well.add(cyl(0.2, 0.16, 0.34, 0x7a5a3d, 0, 1.25, 0, 8));
    well.add(contactShadow(1.7, 0.28));
    settlementGroup.add(well);
    for (const lane of [0, Math.PI / 2]) {
      const strip = box(3.4, 0.04, 84, 0xbfae86, 0, 0.02, 0);
      strip.rotation.y = lane; strip.castShadow = false;
      settlementGroup.add(strip);
    }
    // Street props: lamps (hour-lit), benches, planters, trees, fences,
    // barrels and lane edge stones — deterministic dressing, real +
    // contact shadows so nothing floats.
    const lampAt = (x: number, z: number) => {
      const lamp = new THREE.Group(); lamp.name = 'street-lamp';
      lamp.add(cyl(0.07, 0.1, 3.1, 0x374151, 0, 1.55, 0, 7));
      lamp.add(box(0.42, 0.1, 0.42, 0x1f2937, 0, 3.32, 0));
      const globeMat = new THREE.MeshStandardMaterial({
        color: 0xfff3cf, roughness: 0.3, emissive: 0xffc46b, emissiveIntensity: 0,
      });
      lampMats.push(globeMat);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), globeMat);
      globe.position.y = 3.08; globe.name = 'lamp-globe'; lamp.add(globe);
      lamp.add(contactShadow(0.65, 0.3));
      lamp.position.set(x, 0, z);
      settlementGroup.add(lamp);
    };
    for (const d of [-26, -14, 14, 26]) { lampAt(2.6, d); lampAt(d, 2.6); lampAt(-2.6, -d); lampAt(-d, -2.6); }
    const benchAt = (x: number, z: number, yaw: number) => {
      const bench = new THREE.Group(); bench.name = 'street-bench';
      bench.add(box(1.9, 0.1, 0.5, 0x8a6a45, 0, 0.48, 0));
      bench.add(box(1.9, 0.42, 0.08, 0x8a6a45, 0, 0.82, -0.24));
      for (const sx of [-1, 1]) bench.add(box(0.1, 0.48, 0.46, 0x4a3826, sx * 0.8, 0.24, 0));
      bench.add(contactShadow(1.15, 0.26));
      bench.position.set(x, 0, z); bench.rotation.y = yaw;
      settlementGroup.add(bench);
    };
    benchAt(4.6, 4.6, -Math.PI / 4); benchAt(-4.6, 4.6, Math.PI / 4);
    benchAt(4.6, -4.6, -3 * Math.PI / 4); benchAt(-4.6, -4.6, 3 * Math.PI / 4);
    benchAt(2.7, -10, Math.PI / 2); benchAt(-10, 2.7, 0);
    const treeAt = (x: number, z: number, scale: number, hue: number) => {
      const tree = new THREE.Group(); tree.name = 'street-tree';
      tree.add(cyl(0.14, 0.22, 1.9, 0x6b4a2f, 0, 0.95, 0, 7));
      tree.add(sph(1.05, hue, 0, 2.55, 0));
      tree.add(sph(0.78, hue, 0.65, 2.05, 0.25));
      tree.add(sph(0.7, hue, -0.6, 2.15, -0.3));
      tree.add(contactShadow(1.5, 0.3));
      tree.position.set(x, 0, z); tree.scale.setScalar(scale);
      settlementGroup.add(tree);
    };
    const treeSpots: [number, number][] = [[7, 7], [-8, 6], [9, -7], [-7, -9], [16, 5], [-16, -5], [5, 18], [-5, -18], [22, -12], [-22, 12], [13, 15], [-14, -15]];
    treeSpots.forEach(([x, z], i) => treeAt(x, z, 0.9 + (i % 4) * 0.16, [0x4e7d3a, 0x5d8f45, 0x3f7040, 0x6b9a4a][i % 4]));
    // Planters + barrels + fence runs flanking the lanes.
    for (const d of [-20, -8, 8, 20]) {
      for (const [x, z] of [[2.7, d], [-2.7, d], [d, -2.7], [d, 2.7]] as [number, number][]) {
        const planter = new THREE.Group(); planter.name = 'street-planter';
        planter.add(box(0.85, 0.42, 0.85, 0x7a5a3d, 0, 0.21, 0));
        planter.add(sph(0.42, 0x55803f, 0, 0.62, 0));
        for (let i = 0; i < 3; i += 1) planter.add(sph(0.09, [0xd96a8a, 0xe8c66f, 0xf2e6cf][i], -0.22 + i * 0.22, 0.88, 0.14));
        planter.add(contactShadow(0.7, 0.26));
        planter.position.set(x, 0, z);
        settlementGroup.add(planter);
      }
    }
    for (let i = 0; i < 14; i += 1) {
      const d = -32.5 + i * 5;
      if (Math.abs(d) < 6) continue;
      for (const [x, z] of [[2.05, d], [-2.05, d], [d, 2.05], [d, -2.05]] as [number, number][]) {
        const stone = box(0.42, 0.18, 0.42, 0xa79a80, x, 0.09, z);
        stone.name = 'lane-edge-stone'; stone.rotation.y = i * 0.35;
        settlementGroup.add(stone);
      }
    }
    for (const b of settlement.buildings) {
      const kit = buildingKit(b, windowMats);
      kit.position.set(b.x, 0, b.z);
      kit.rotation.y = b.yaw;
      kit.name = `building-kit-${b.kind}`;
      settlementGroup.add(kit);
    }
    for (const perch of settlement.perches.filter((p) => p.kind === 'pole')) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, perch.y, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }),
      );
      pole.position.set(perch.x, perch.y / 2, perch.z);
      const bar = box(1.5, 0.09, 0.09, 0x6b4a2f, perch.x, perch.y, perch.z);
      const poleShadow = contactShadow(0.55, 0.28);
      poleShadow.position.x = perch.x; poleShadow.position.z = perch.z;
      settlementGroup.add(pole, bar, poleShadow);
    }
    // Residents: populationAppearance roster tokens (presentation, hair,
    // build, element accent) on the articulated rig — no Sleeve, they
    // are not holders. Skin/outfit variety is deterministic dressing.
    const SKIN_TONES = [0x8d5524, 0xc68642, 0xe0ac69, 0x6b4423, 0xf1c27d, 0xa0663a];
    const residentPeople = settlement.residents.map((resident, i) => {
      const look = POPULATION_ROSTER[i % POPULATION_ROSTER.length];
      const accentHex = look.element
        ? parseInt((ELEMENT_COLOURS[look.element as keyof typeof ELEMENT_COLOURS]?.hex ?? '#94a3b8').slice(1), 16)
        : 0x94a3b8;
      const person = rigPerson({
        outfit: [0x3d4a3a, 0x4a3a52, 0x54432e, 0x33424f, 0x5d3a3a, 0x3a4a5d][resident.palette % 6],
        skin: SKIN_TONES[i % SKIN_TONES.length],
        accent: accentHex,
        tokens: look.tokens.join(' '),
      });
      person.root.name = `resident-rig-${look.id}`;
      settlementGroup.add(person.root);
      return person;
    });
    // P1 is Ajaye: blue Sleeve, left forearm only (canon, pre-Cipher),
    // whatever attunement the profile carries.
    const walkerPerson = rigPerson({ ajaye: true, outfit: 0x27272a, accent: 0x2563eb });
    const walker = walkerPerson.root;
    walker.name = 'ajaye-walker-rig';
    const SLOT_ACCENTS = [0x2563eb, 0x22c55e, 0xdc2626, 0xd97706];
    const extraWalkers = [2, 3, 4].map((slot) => {
      // Guest appearance is pending/unapproved: abstract hood + slot
      // scarf only, no invented face/hair/costume, no Sleeve.
      const person = rigPerson({ abstract: true, outfit: 0x3f4756, accent: SLOT_ACCENTS[slot - 1] });
      person.root.visible = false;
      person.root.name = `guest-pending-abstract-p${slot}`;
      settlementGroup.add(person.root);
      return { slot, mesh: person.root, person, state: { x: slot * 2 - 2, z: 10, yaw: Math.PI }, active: false };
    });
    settlementGroup.add(walker);
    const assignments = assignPerches(18, settlement.perches, settlement.seed);
    const perchById = new Map(settlement.perches.map((p) => [p.id, p]));
    const birds = assignments.map((assignment) => {
      const mesh = birdMesh();
      settlementGroup.add(mesh);
      return { mesh, assignment };
    });
    scene.add(settlementGroup);

    // KayKit CC0 environment density over the procedural settlement:
    // instanced trees/houses/props seeded from the settlement, scaled
    // by the yard density tier. Software GL / save-data / 2G skip the
    // downloads entirely (procedural yard stands); any model that
    // fails to load drops out on its own. Scenery only — no domain,
    // Dark or Cipher content is placed here.
    const envHandle = (() => {
      const gl = renderer.getContext();
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = debugInfo
        ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
        : '';
      const connection = (navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }).connection;
      const envTier = envTierForHints({
        softwareGl: /swiftshader|llvmpipe|software/i.test(rendererName),
        saveData: connection?.saveData,
        effectiveType: connection?.effectiveType,
        qualityTier: settlement.tier,
      });
      if (envTier === 'off') return null;
      const buildingAvoid = settlement.buildings.map((b) => ({
        x: b.x, z: b.z, r: Math.max(b.w, b.d) / 2 + 1.6,
      }));
      const laneRects = [
        { minX: -3.6, maxX: 3.6, minZ: -46, maxZ: 46 },
        { minX: -46, maxX: 46, minZ: -3.6, maxZ: 3.6 },
      ];
      const colours = ['green', 'blue', 'red', 'yellow'];
      const placements = [
        ...planEnvScatter(settlement.seed * 7919 + 17, [
          {
            cx: 0, cz: 0, rMin: 11, rMax: 40, count: 110,
            modelIds: ['tree-a', 'tree-b', 'trees-a-small', 'trees-b-medium', 'ph-fern', 'ph-grass', 'ph-rock'],
            avoid: buildingAvoid, avoidRects: laneRects, minSpacing: 2.6,
          },
          {
            cx: 0, cz: 0, rMin: 7.8, rMax: 11.5, count: 40,
            modelIds: ['ph-bench', 'ph-fern', 'ph-barrel', 'ph-crate', 'table-medium', 'chair-wood', 'ph-wine-barrel', 'ph-fire-pit'],
            avoidRects: laneRects, minSpacing: 1.7, faceCentre: true,
          },
          {
            cx: 0, cz: 0, rMin: 29, rMax: 41, count: 12,
            modelIds: colours.flatMap((c) => [`home-a-${c}`, `home-b-${c}`]),
            avoid: buildingAvoid, avoidRects: laneRects,
            minSpacing: 8, faceCentre: true, scaleMin: 0.9, scaleMax: 1.1,
          },
          {
            cx: 0, cz: 0, rMin: 13, rMax: 20, count: 8,
            modelIds: colours.map((c) => `market-${c}`),
            avoid: buildingAvoid, avoidRects: laneRects,
            minSpacing: 8, faceCentre: true, scaleMin: 0.85, scaleMax: 1,
          },
        ]),
        ...planEnvRing({
          modelId: 'ph-street-lamp', cx: 0, cz: 0, radius: 8.8, count: 8,
          startAngle: Math.PI / 8,
          gaps: [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2],
          gapHalfWidth: 0.42,
        }),
        ...planEnvRing({
          modelId: 'fence-wood', cx: 0, cz: 0, radius: 43.5, count: 64,
          gaps: [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2],
          gapHalfWidth: 0.11,
        }),
      ];
      return buildKaykitEnvironment(settlementGroup, placements, {
        tier: envTier, name: 'kaykit-yard-environment',
      });
    })();

    // BMX group ------------------------------------------------------------
    const bmxGroup = new THREE.Group();
    const track = new THREE.Mesh(
      new THREE.RingGeometry(15, 27, 40),
      new THREE.MeshStandardMaterial({ color: 0x9a7b55, roughness: 1 }),
    );
    track.rotation.x = -Math.PI / 2;
    track.position.y = 0.03;
    bmxGroup.add(track);
    const ringMeshes = SPORT_RINGS.map((ring) => {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(1.7, 0.14, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, emissive: 0x000000 }),
      );
      mesh.position.set(ring.x, ring.y + 0.4, ring.z);
      bmxGroup.add(mesh);
      return mesh;
    });
    for (const ramp of SPORT_RAMPS) {
      const wedge = box(3.4, 0.35, 3.4, 0xb45309, ramp.x, 0.55, ramp.z);
      wedge.rotation.x = -0.42;
      bmxGroup.add(wedge);
    }
    for (const perch of settlement.perches.filter((p) => p.kind === 'pole')) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, perch.y, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }),
      );
      pole.position.set(perch.x, perch.y / 2, perch.z);
      bmxGroup.add(pole);
    }
    // Full BMX + seated Ajaye rig on named sockets (grips / saddle /
    // pedals), so hands and feet track the bike instead of floating.
    const bikeGroup = new THREE.Group();
    const bikeShadow = contactShadow(1.15, 0.34);
    bikeShadow.scale.set(0.75, 1, 1);
    const bikeParts = new THREE.Group(); // pitches with the bike, shadow stays grounded
    bikeGroup.add(bikeShadow, bikeParts);
    const wheelAt = (z: number) => {
      const wheel = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 22), mat(0x1f2937, 0.6));
      tyre.castShadow = true; tyre.name = 'bmx-tyre';
      wheel.add(tyre);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 6, 22), mat(0xb8c4ce, 0.35));
      wheel.add(rim);
      for (let i = 0; i < 6; i += 1) {
        const spoke = cyl(0.012, 0.012, 0.66, 0xd7dee6, 0, 0, 0, 4);
        spoke.rotation.z = (i / 6) * Math.PI; spoke.castShadow = false;
        wheel.add(spoke);
      }
      wheel.add(sph(0.07, 0x374151));
      wheel.position.set(0, 0.42, z);
      wheel.rotation.y = Math.PI / 2;
      return wheel;
    };
    const wheelF = wheelAt(0.68); wheelF.name = 'bmx-wheel-front';
    const wheelB = wheelAt(-0.68); wheelB.name = 'bmx-wheel-rear';
    const rearAxle = new THREE.Vector3(0, 0.42, -0.68);
    const frontAxle = new THREE.Vector3(0, 0.42, 0.68);
    const crankPos = new THREE.Vector3(0, 0.48, -0.05);
    const seatTop = new THREE.Vector3(0, 1.02, -0.38);
    const headTube = new THREE.Vector3(0, 1.02, 0.52);
    const frameC = 0x2563eb;
    bikeParts.add(
      tube(crankPos, seatTop, 0.035, frameC),          // seat tube
      tube(seatTop, headTube, 0.035, frameC),          // top tube
      tube(crankPos, headTube, 0.04, frameC),          // down tube
      tube(rearAxle, crankPos, 0.025, frameC),         // chain stay
      tube(rearAxle, seatTop, 0.025, frameC),          // seat stay
      tube(headTube, frontAxle, 0.03, 0x374151),       // fork
      tube(new THREE.Vector3(0, 0.44, -0.62), new THREE.Vector3(0, 0.52, -0.12), 0.012, 0x111827), // chain
    );
    const saddle = box(0.2, 0.07, 0.34, 0x1c1917, seatTop.x, seatTop.y + 0.06, seatTop.z);
    saddle.name = 'socket-saddle';
    const stem = tube(headTube, new THREE.Vector3(0, 1.16, 0.48), 0.03, 0x374151);
    const bars = cyl(0.025, 0.025, 0.66, 0x374151, 0, 1.18, 0.47, 6);
    bars.rotation.z = Math.PI / 2; bars.name = 'bmx-handlebar';
    bikeParts.add(saddle, stem, bars);
    const gripL = new THREE.Object3D(); gripL.name = 'socket-grip-left';
    gripL.position.set(0.3, 1.18, 0.47);
    const gripR = new THREE.Object3D(); gripR.name = 'socket-grip-right';
    gripR.position.set(-0.3, 1.18, 0.47);
    for (const gx of [-0.3, 0.3]) {
      const grip = cyl(0.04, 0.04, 0.16, 0x111827, gx, 1.18, 0.47, 6);
      grip.rotation.z = Math.PI / 2; bikeParts.add(grip);
    }
    const crank = new THREE.Group(); crank.name = 'bmx-crank';
    crank.position.copy(crankPos);
    const pedalL = new THREE.Object3D(); pedalL.name = 'socket-pedal-left';
    const pedalR = new THREE.Object3D(); pedalR.name = 'socket-pedal-right';
    for (const [side, socket] of [[1, pedalL], [-1, pedalR]] as [number, THREE.Object3D][]) {
      const arm = box(0.04, 0.34, 0.04, 0x374151, side * 0.13, side * 0.1, 0);
      const pedal = box(0.2, 0.04, 0.14, 0x111827, side * 0.2, side * 0.24, 0);
      pedal.name = side > 0 ? 'bmx-pedal-left' : 'bmx-pedal-right';
      socket.position.set(side * 0.2, side * 0.24, 0);
      crank.add(arm, pedal, socket);
    }
    const chainring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 18), mat(0xb8c4ce, 0.35));
    chainring.rotation.y = Math.PI / 2; crank.add(chainring);
    bikeParts.add(wheelF, wheelB, crank, gripL, gripR);
    // Ajaye seated: hips on the saddle socket, arms reaching the grips,
    // legs driving the pedals (blue Sleeve on the left forearm).
    const riderPerson = rigPerson({ ajaye: true, outfit: 0x27272a, accent: 0x2563eb });
    const rider = riderPerson.root;
    rider.name = 'ajaye-bmx-rider-rig';
    rider.children.filter((c) => c.name === 'contact-shadow').forEach((c) => { c.visible = false; });
    rider.position.set(0, 0.32, -0.42);
    rider.scale.setScalar(0.94);
    bikeParts.add(rider);
    const poseRider = (crankAngle: number, airborne: boolean) => {
      const rig = riderPerson.rig;
      rig.bodyGroup.rotation.x = airborne ? 0.12 : 0.3; // lean to the bars
      rig.leftArm.rotation.set(-0.92, 0, 0.22);
      rig.rightArm.rotation.set(-0.92, 0, -0.22);
      const drive = Math.sin(crankAngle) * 0.34;
      rig.leftLeg.rotation.x = -1.02 + drive;
      rig.rightLeg.rotation.x = -1.02 - drive;
      rig.headGroup.rotation.x = -0.22;
    };
    poseRider(0, false);
    let crankAngle = 0;
    bmxGroup.add(bikeGroup);

    const pelicanGroup = new THREE.Group();
    const pBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 }),
    );
    pBody.scale.set(1, 0.85, 1.6);
    const pHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 }),
    );
    pHead.position.set(0, 0.32, 0.62);
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 1.05, 8),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 }),
    );
    beak.rotation.x = Math.PI / 2 + 0.25;
    beak.position.set(0, 0.2, 1.25);
    const pouch = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.8 }),
    );
    pouch.scale.set(0.8, 0.7, 1.8);
    pouch.position.set(0, 0.02, 1.05);
    const wingGeo = new THREE.BoxGeometry(1.5, 0.06, 0.55);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.position.x = -0.85;
    const wingR = new THREE.Mesh(wingGeo, wingMat);
    wingR.position.x = 0.85;
    pelicanGroup.add(pBody, pHead, beak, pouch, wingL, wingR);
    bmxGroup.add(pelicanGroup);
    scene.add(bmxGroup);

    // Voxel group ----------------------------------------------------------
    const voxelGroup = new THREE.Group();
    const plinth = box(VOXEL_W * 1.6 + 1, 0.5, VOXEL_D * 1.6 + 1, 0x78716c, 0, -0.25, 0);
    plinth.name = 'voxel-plinth';
    voxelGroup.add(plinth);
    const voxelMeshes = new THREE.Group();
    voxelGroup.add(voxelMeshes);
    const cellPos = (x: number, y: number, z: number) => new THREE.Vector3(
      (x - (VOXEL_W - 1) / 2) * 1.6,
      0.8 + y * 1.6,
      (z - (VOXEL_D - 1) / 2) * 1.6,
    );
    const rebuildVoxel = () => {
      voxelMeshes.clear();
      const session = voxelRef.current;
      const bp = VOXEL_BLUEPRINTS.find((b) => b.id === session.blueprintId) ?? VOXEL_BLUEPRINTS[0];
      const target = blueprintGrid(bp);
      for (let y = 0; y < VOXEL_H; y += 1) {
        for (let z = 0; z < VOXEL_D; z += 1) {
          for (let x = 0; x < VOXEL_W; x += 1) {
            const cell = session.grid[voxelIndex(x, y, z)];
            const want = target[voxelIndex(x, y, z)];
            const pos = cellPos(x, y, z);
            if (cell) {
              const def = VOXEL_MATERIALS.find((m) => m.id === cell);
              const mesh = box(1.5, 1.5, 1.5, new THREE.Color(def?.color ?? '#888888').getHex(), pos.x, pos.y, pos.z);
              mesh.userData.cell = { x, y, z };
              voxelMeshes.add(mesh);
            } else if (want) {
              const ghost = new THREE.Mesh(
                new THREE.BoxGeometry(1.44, 1.44, 1.44),
                new THREE.MeshStandardMaterial({
                  color: new THREE.Color(VOXEL_MATERIALS.find((m) => m.id === want)?.color ?? '#888888'),
                  transparent: true, opacity: 0.28, roughness: 0.6,
                }),
              );
              ghost.position.copy(pos);
              ghost.userData.cell = { x, y, z };
              ghost.userData.ghost = true;
              voxelMeshes.add(ghost);
            }
          }
        }
      }
      const c = cursorRef.current;
      const cursorPos = cellPos(c.x, c.y, c.z);
      const cursorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 1.62, 1.62),
        new THREE.MeshBasicMaterial({ color: 0xf7dc92, wireframe: true }),
      );
      cursorMesh.position.copy(cursorPos);
      voxelMeshes.add(cursorMesh);
    };
    rebuildVoxelRef.current = rebuildVoxel;
    rebuildVoxel();
    scene.add(voxelGroup);

    // Pointer editing for voxel mode (touch + mouse).
    const raycaster = new THREE.Raycaster();
    const onPointerDown = (event: PointerEvent) => {
      if (modeRef.current !== 'voxel') return;
      const rect = renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([voxelMeshes, plinth], true);
      const hit = hits[0];
      if (!hit) return;
      const remove = removeModeRef.current || event.button === 2 || event.shiftKey;
      if (hit.object === plinth) {
        const local = voxelGroup.worldToLocal(hit.point.clone());
        const x = Math.round(local.x / 1.6 + (VOXEL_W - 1) / 2);
        const z = Math.round(local.z / 1.6 + (VOXEL_D - 1) / 2);
        if (x >= 0 && x < VOXEL_W && z >= 0 && z < VOXEL_D) {
          setCursor({ x, y: 0, z });
          if (!remove) editVoxel(x, 0, z, false);
        }
        return;
      }
      const cell = hit.object.userData.cell as { x: number; y: number; z: number } | undefined;
      if (!cell) return;
      if (remove) {
        setCursor(cell);
        editVoxel(cell.x, cell.y, cell.z, true);
      } else if (hit.object.userData.ghost) {
        setCursor(cell);
        editVoxel(cell.x, cell.y, cell.z, false);
      } else {
        const normal = hit.face?.normal ?? new THREE.Vector3(0, 1, 0);
        const next = {
          x: Math.min(VOXEL_W - 1, Math.max(0, cell.x + Math.round(normal.x))),
          y: Math.min(VOXEL_H - 1, Math.max(0, cell.y + Math.round(normal.y))),
          z: Math.min(VOXEL_D - 1, Math.max(0, cell.z + Math.round(normal.z))),
        };
        setCursor(next);
        editVoxel(next.x, next.y, next.z, false);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    const onContextMenu = (event: Event) => event.preventDefault();
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    const resize = () => {
      const width = mount.clientWidth || 640;
      const height = mount.clientHeight || 380;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    // Hour glow: sun arc, sky/fog, window + lamp emissive at dusk/night.
    const skyDay = new THREE.Color(0x87b5d6); const skyNight = new THREE.Color(0x141c33);
    const skyDusk = new THREE.Color(0xe8a06a); const skyTmp = new THREE.Color();
    const applyHour = (hour: number) => {
      const sunAng = ((hour - 6) / 12) * Math.PI; // sunrise 6h, sunset 18h
      const elevation = Math.sin(sunAng);
      const daylight = Math.max(0, Math.min(1, elevation * 1.6 + 0.12));
      const dusk = Math.max(0, 1 - Math.abs(elevation) * 3.2) * (hour > 4 && hour < 21 ? 1 : 0);
      sun.position.set(Math.cos(sunAng) * 55, Math.max(6, elevation * 52), 26);
      sun.intensity = 0.22 + daylight * 1.45;
      sun.color.setHex(dusk > 0.45 ? 0xffb37a : 0xfff2d8);
      hemi.intensity = 0.32 + daylight * 0.78;
      skyTmp.copy(skyNight).lerp(skyDay, daylight).lerp(skyDusk, dusk * 0.45);
      (scene.background as THREE.Color).copy(skyTmp);
      if (scene.fog) scene.fog.color.copy(skyTmp);
      const glow = Math.max(0, 1 - daylight * 1.5);
      for (const m of windowMats) m.emissiveIntensity = glow * 1.5;
      for (const m of lampMats) m.emissiveIntensity = glow * 2.2;
    };
    applyHour(hourRef.current);
    let raf = 0;
    let last = performance.now();
    let hudAt = 0;
    const padPrev = new Set<number>();
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = pausedRef.current ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const currentMode = modeRef.current;
      settlementGroup.visible = currentMode === 'settlement';
      bmxGroup.visible = currentMode === 'bmx';
      voxelGroup.visible = currentMode === 'voxel';
      const keys = keysRef.current;
      const touch = touchRef.current;

      // Controller (standard mapping): left stick, RT/LT, A/B/X/Y, d-pad.
      let padSteer = 0;
      let padPedal = 0;
      let padForward = 0;
      let padStrafe = 0;
      const pad = navigator.getGamepads?.().find((p) => p && p.connected);
      if (pad) {
        const dead = (v: number) => (Math.abs(v) > 0.18 ? v : 0);
        padSteer = dead(pad.axes[0] ?? 0);
        padStrafe = dead(pad.axes[0] ?? 0);
        padForward = -dead(pad.axes[1] ?? 0);
        padPedal = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
        const pressed = (i: number) => Boolean(pad.buttons[i]?.pressed);
        const edge = (i: number) => {
          const isDown = pressed(i);
          const was = padPrev.has(i);
          if (isDown) padPrev.add(i); else padPrev.delete(i);
          return isDown && !was;
        };
        if (edge(0)) {
          if (currentMode === 'voxel') {
            const c = cursorRef.current;
            editVoxel(c.x, c.y, c.z, removeModeRef.current);
          } else hopQueuedRef.current = true;
        }
        if (edge(1) && currentMode === 'voxel') {
          const c = cursorRef.current;
          editVoxel(c.x, c.y, c.z, true);
        }
        callRef.current = pressed(3) || keys.has('KeyC');
        if (currentMode === 'voxel') {
          const c = { ...cursorRef.current };
          if (edge(14)) c.x = Math.max(0, c.x - 1);
          if (edge(15)) c.x = Math.min(VOXEL_W - 1, c.x + 1);
          if (edge(12)) c.z = Math.max(0, c.z - 1);
          if (edge(13)) c.z = Math.min(VOXEL_D - 1, c.z + 1);
          if (edge(4)) c.y = Math.max(0, c.y - 1);
          if (edge(5)) c.y = Math.min(VOXEL_H - 1, c.y + 1);
          if (JSON.stringify(c) !== JSON.stringify(cursorRef.current)) setCursor(c);
        }
      }

      if (currentMode === 'settlement') {
        // Day advances: a game hour every 20s (40s reduced motion).
        hourRef.current = (hourRef.current + dt / (reducedMotion ? 40 : 20)) % 24;
        const walkerState = walkerRef.current;
        const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0)
          - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + touch.forward + padForward;
        const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
          - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + touch.strafe + padStrafe;
        const len = Math.hypot(forward, strafe);
        if (len > 0.1) {
          const speed = 6.5 * dt / Math.max(1, len);
          walkerState.x += strafe * speed;
          walkerState.z -= forward * speed;
          walkerState.yaw = Math.atan2(strafe, -forward);
          const dist = Math.hypot(walkerState.x, walkerState.z);
          if (dist > 40) {
            walkerState.x *= 40 / dist;
            walkerState.z *= 40 / dist;
          }
        }
        walker.position.set(walkerState.x, 0, walkerState.z);
        walker.rotation.y = walkerState.yaw;
        poseRig(walkerPerson, len > 0.1 ? 3.4 : 0, t, reducedMotion);
        applyHour(hourRef.current);
        // P2-P4 (Guild phone slots / pads 2-4 / IJKL for P2): own
        // walkers, consumed every frame, split viewports below.
        const pads = navigator.getGamepads?.() ?? [];
        const connectedPads = pads.filter((p) => p && p.connected);
        for (const extra of extraWalkers) {
          const guest = guestInputRef?.current?.[extra.slot];
          const pad = connectedPads[extra.slot - 1];
          const fwd = (extra.slot === 2 && keys.has('KeyI') ? 1 : 0)
            - (extra.slot === 2 && keys.has('KeyK') ? 1 : 0)
            - (guest?.axes.moveY ?? 0)
            - (pad && Math.abs(pad.axes[1] ?? 0) > 0.18 ? pad.axes[1] : 0);
          const str = (extra.slot === 2 && keys.has('KeyL') ? 1 : 0)
            - (extra.slot === 2 && keys.has('KeyJ') ? 1 : 0)
            + (guest?.axes.moveX ?? 0)
            + (pad && Math.abs(pad.axes[0] ?? 0) > 0.18 ? pad.axes[0] : 0);
          const len2 = Math.hypot(fwd, str);
          extra.active = profileRef.current.activePlayers.some((p) => p.slot === extra.slot) || len2 > 0.1;
          extra.mesh.visible = extra.active;
          if (len2 > 0.1 && dt > 0) {
            const sp = 6.5 * dt / Math.max(1, len2);
            extra.state.x = Math.max(-40, Math.min(40, extra.state.x + str * sp));
            extra.state.z = Math.max(-40, Math.min(40, extra.state.z - fwd * sp));
            extra.state.yaw = Math.atan2(str, -fwd);
          }
          extra.mesh.position.set(extra.state.x, 0, extra.state.z);
          extra.mesh.rotation.y = extra.state.yaw;
          if (extra.active) poseRig(extra.person, len2 > 0.1 ? 3.2 : 0, t + extra.slot, reducedMotion);
        }
        (settlementGroup as unknown as { userData: Record<string, unknown> }).userData.extra =
          extraWalkers.map((e) => ({ slot: e.slot, ...e.state, active: e.active }));
        settlement.residents.forEach((resident, i) => {
          const pose = residentPoseAt(resident, hourRef.current);
          const person = residentPeople[i];
          person.root.position.set(pose.x, 0, pose.z);
          if (pose.travelling) {
            const ahead = residentPoseAt(resident, hourRef.current + 0.03);
            person.root.rotation.y = Math.atan2(ahead.x - pose.x, ahead.z - pose.z);
          }
          poseRig(person, pose.travelling ? 2.6 : 0, t + i * 1.7, reducedMotion);
        });
        const phase = birdPhaseAt(hourRef.current);
        birds.forEach(({ mesh, assignment }, i) => {
          const perch = perchById.get(assignment.perchId);
          if (!perch) return;
          const wingL = mesh.getObjectByName('wing-l');
          const wingR = mesh.getObjectByName('wing-r');
          if (phase === 'perched' || phase === 'roosting') {
            mesh.position.set(perch.x + (assignment.slot - 1) * 0.45, perch.y + (perch.kind === 'roof' ? 0.62 : 0.22), perch.z);
            if (wingL) wingL.rotation.z = 0.25;
            if (wingR) wingR.rotation.z = -0.25;
          } else {
            const radius = phase === 'foraging' ? 10 + (i % 5) * 3 : 16 + (i % 4) * 4;
            const angle = t * (reducedMotion ? 0.12 : 0.25) + i * 0.7;
            mesh.position.set(
              Math.cos(angle) * radius,
              6 + Math.sin(t * 1.4 + i) * 1.2,
              Math.sin(angle) * radius,
            );
            mesh.rotation.y = -angle;
            const flap = Math.sin(t * 14 + i * 2) * 0.7;
            if (wingL) wingL.rotation.z = flap;
            if (wingR) wingR.rotation.z = -flap;
          }
        });
        camera.position.set(walkerState.x, 17, walkerState.z + 19);
        camera.lookAt(walkerState.x, 1, walkerState.z - 4);
        if (now - hudAt > 250) {
          hudAt = now;
          const hh = Math.floor(hourRef.current);
          const mm = Math.floor((hourRef.current - hh) * 60);
          const nearby = settlement.residents
            .map((r) => ({ r, pose: residentPoseAt(r, hourRef.current) }))
            .sort((a, b) => Math.hypot(a.pose.x - walkerState.x, a.pose.z - walkerState.z)
              - Math.hypot(b.pose.x - walkerState.x, b.pose.z - walkerState.z))[0];
          setHud(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · birds ${phase.replace('-', ' ')}`
            + (nearby ? ` · nearest: ${nearby.r.name} the ${nearby.r.role} — ${nearby.pose.label}` : ''));
          setHour(hourRef.current);
        }
      } else if (currentMode === 'bmx') {
        const pedal = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0)
          - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + touch.pedal + padPedal;
        const steer = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
          - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + touch.steer + padSteer;
        const trick = keys.has('ShiftLeft') || keys.has('ShiftRight') || Boolean(pad?.buttons[2]?.pressed);
        bikeRef.current = stepBike(bikeRef.current, {
          pedal: Math.max(-1, Math.min(1, pedal)),
          steer: Math.max(-1, Math.min(1, steer)),
          hop: hopQueuedRef.current,
          trick,
        }, dt);
        hopQueuedRef.current = false;
        const bike = bikeRef.current;
        pelicanRef.current = stepPelican(
          pelicanRef.current, bike,
          settlement.perches.filter((p) => p.kind === 'pole'),
          dt, callRef.current, t,
        );
        const pelican = pelicanRef.current;
        bikeGroup.position.set(bike.x, 0, bike.z);
        bikeGroup.rotation.y = bike.yaw;
        bikeParts.position.y = bike.y;
        bikeParts.rotation.z = bike.airborne ? Math.sin(bike.airSpin) * 0.35 : 0;
        (bikeShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.1, 0.34 - bike.y * 0.05);
        wheelF.rotation.z -= bike.speed * dt * 2.2; // spin about the axle (Euler XYZ: Ry then Rz)
        wheelB.rotation.z -= bike.speed * dt * 2.2;
        crankAngle += bike.speed * dt * 1.9;
        crank.rotation.x = crankAngle;
        poseRider(crankAngle, bike.airborne);
        pelicanGroup.position.set(pelican.x, pelican.y, pelican.z);
        pelicanGroup.rotation.y = pelican.yaw;
        const flap = pelican.mode === 'perched' ? 0.15 : Math.sin(pelican.flapPhase) * 0.55;
        wingL.rotation.z = flap;
        wingR.rotation.z = -flap;
        ringMeshes.forEach((mesh, i) => {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (i < bike.ringsCleared) {
            mat.color.setHex(0x22c55e);
            mat.emissive.setHex(0x14532d);
          } else if (i === bike.ringsCleared) {
            mat.color.setHex(0xf7dc92);
            mat.emissive.setHex(0x92600a);
            mesh.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
          } else {
            mat.color.setHex(0x94a3b8);
            mat.emissive.setHex(0x000000);
            mesh.scale.setScalar(1);
          }
          mesh.rotation.y = t * 0.4 + i;
        });
        const camBack = 11;
        camera.position.set(
          bike.x - Math.sin(bike.yaw) * camBack,
          bike.y + 6.5,
          bike.z - Math.cos(bike.yaw) * camBack,
        );
        camera.lookAt(bike.x, bike.y + 1.2, bike.z);
        if (bike.finished && !finishedBankedRef.current) {
          finishedBankedRef.current = true;
          bankBest('bmx', bike.score);
          setFeedback(`Course complete in ${(bike.elapsedMs / 1000).toFixed(1)}s — ${bike.score} display pts. The pelican takes a bow.`);
        }
        if (now - hudAt > 150) {
          hudAt = now;
          setHud(`Ring ${Math.min(bike.ringsCleared + 1, SPORT_RINGS.length)}/${SPORT_RINGS.length}`
            + ` · ${bike.score} pts · ${(bike.elapsedMs / 1000).toFixed(1)}s`
            + ` · ${Math.abs(bike.speed).toFixed(1)} m/s`
            + ` · pelican ${pelican.mode} (stamina ${Math.round(pelican.stamina * 100)}%)`);
        }
      } else {
        camera.position.set(13, 12, 15);
        camera.lookAt(0, 2.2, 0);
        if (now - hudAt > 250) {
          hudAt = now;
          const score = scoreVoxelBuild(voxelRef.current.grid,
            VOXEL_BLUEPRINTS.find((b) => b.id === voxelRef.current.blueprintId) ?? VOXEL_BLUEPRINTS[0]);
          setHud(`${score.matched}/${score.targetCells} matched · ${score.missing} missing`
            + ` · ${score.extra} extra · ${score.score} display pts`);
        }
      }
      // Splitscreen: when Guild/standalone slots say split (or P2 is
      // actively driving), render P1/P2 viewports with shared geometry.
      const prof = profileRef.current;
      const extras = ((settlementGroup as unknown as {
        userData: { extra?: { slot: number; x: number; z: number; active: boolean }[] };
      }).userData.extra ?? []).filter((e) => e.active);
      if ((prof.splitscreen || extras.length > 0) && currentMode === 'settlement') {
        const w = mount.clientWidth || 640; const h = mount.clientHeight || 380;
        const geo = splitGeometry(w, h, prof.slots.layout, 4, Math.min(4, Math.max(2, 1 + extras.length)));
        renderer.setScissorTest(true);
        geo.viewports.forEach((vp, i) => {
          const target = i === 0 ? walkerRef.current : (extras[i - 1] ?? walkerRef.current);
          camera.aspect = vp.aspect; camera.updateProjectionMatrix();
          camera.position.set(target.x, 17, target.z + 19);
          camera.lookAt(target.x, 1, target.z - 4);
          renderer.setViewport(vp.x, h - vp.y - vp.height, vp.width, vp.height);
          renderer.setScissor(vp.x, h - vp.y - vp.height, vp.width, vp.height);
          renderer.render(scene, camera);
        });
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
      } else {
        renderer.render(scene, camera);
      }
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      envHandle?.dispose();
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      rebuildVoxelRef.current = null;
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose?.();
      });
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
    // Settlement identity drives a rebuild; other inputs flow through refs.
  }, [settlement]);

  useEffect(() => {
    rebuildVoxelRef.current?.();
  }, [voxel, cursor]);

  const resetBike = () => {
    bikeRef.current = createBikeState();
    pelicanRef.current = createPelicanState();
    finishedBankedRef.current = false;
    setFeedback('Back at the start. Pedal with W / RT / hold Pedal, hop with Space / A, hold Shift / X in the air to spin.');
  };

  const holdProps = (apply: (down: boolean) => void) => ({
    onPointerDown: (event: React.PointerEvent) => { event.preventDefault(); apply(true); },
    onPointerUp: () => apply(false),
    onPointerLeave: () => apply(false),
    onPointerCancel: () => apply(false),
  });

  return (
    <div data-traverse-yard-shell={TRAVERSE_YARD_SHELL.id}>
      <div className="mb-2 flex flex-wrap items-center gap-2" role="status" aria-label="Traverse Yard profile and players">
        <img src={`${import.meta.env.BASE_URL}${TRAVERSE_YARD_SHELL.art.logo}`} alt="" aria-hidden="true"
          className="h-7 w-auto object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <span className="sleeves-chip" style={{ borderColor: profile.domainColour }}>
          {profile.heroName} · {profile.domainLabel} Sleeve
        </span>
        {profile.activePlayers.map((slot) => (
          <span key={slot.slot} className="sleeves-chip" style={{ borderColor: slot.colour }}>
            P{slot.slot} {slot.name} · {slot.element} · {slot.source}
            {slot.awaitingRejoin ? ' · reconnecting…' : ''}
          </span>
        ))}
        <span className="text-[11px] sleeves-hud-muted">
          {profile.splitscreen ? 'Splitscreen on' : 'P2: Guild phone / pad 2 / IJKL'} ·
          {' '}♪ {muted ? 'muted in settings' : `${TRAVERSE_YARD_SHELL.music.title} (menu BGM; Guild host wins)`} ·
          {' '}Slices {sharedBest?.slices.length ?? 0}/3
        </span>
        <span className="flex-1" />
        <button type="button" className="sleeves-chip" onClick={() => setPaused((v) => !v)} aria-pressed={paused}>
          {paused ? 'Resume' : 'Pause (P)'}
        </button>
        {onOpenSettings && (
          <button type="button" className="sleeves-chip" onClick={onOpenSettings}>
            Quick Settings
          </button>
        )}
      </div>
      <p className="mb-2 text-[11px] sleeves-hud-muted">{TRAVERSE_YARD_SHELL.canonNote}</p>
      {(paused || shellPaused) && (
        <div role="dialog" aria-modal="true" aria-label="Traverse Yard paused"
          className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/40 p-3">
          <strong className="text-sm sleeves-hud-text">Paused</strong>
          <button type="button" className="sleeves-chip sleeves-chip-active" onClick={() => setPaused(false)}>Resume</button>
          {onOpenSettings && <button type="button" className="sleeves-chip" onClick={onOpenSettings}>Quick Settings / Settings</button>}
          <button type="button" className="sleeves-chip" onClick={onClose}>Exit to hub</button>
          {onExitToTitle && <button type="button" className="sleeves-chip" onClick={onExitToTitle}>Exit to Title</button>}
          {onReturnToGuild && <button type="button" className="sleeves-chip" onClick={onReturnToGuild}>Return to Guild</button>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Traverse Yard slices">
        <button type="button" role="tab" aria-selected={mode === 'settlement'} onClick={() => setMode('settlement')}
          className={`sleeves-chip inline-flex items-center gap-1.5 ${mode === 'settlement' ? 'sleeves-chip-active' : ''}`}>
          <Bird className="h-3.5 w-3.5" aria-hidden="true" /> 1 · Settlement
        </button>
        <button type="button" role="tab" aria-selected={mode === 'bmx'} onClick={() => { setMode('bmx'); resetBike(); }}
          className={`sleeves-chip inline-flex items-center gap-1.5 ${mode === 'bmx' ? 'sleeves-chip-active' : ''}`}>
          <Bike className="h-3.5 w-3.5" aria-hidden="true" /> 2 · BMX &amp; Pelican
        </button>
        <button type="button" role="tab" aria-selected={mode === 'voxel'} onClick={() => setMode('voxel')}
          className={`sleeves-chip inline-flex items-center gap-1.5 ${mode === 'voxel' ? 'sleeves-chip-active' : ''}`}>
          <Blocks className="h-3.5 w-3.5" aria-hidden="true" /> 3 · Voxel Yard
        </button>
        <span className="flex-1" />
        {onReturnToGuild && (
          <button type="button" onClick={onReturnToGuild} className="sleeves-chip inline-flex items-center gap-1.5">
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> Return to Guild
          </button>
        )}
        <button type="button" onClick={onClose} className="sleeves-chip">Back to hub</button>
      </div>

      <p className="mt-2 text-xs leading-relaxed sleeves-hud-soft" role="status" aria-live="polite">{feedback}</p>
      <p className="text-[11px] sleeves-hud-muted" role="status">{hud}</p>

      <div
        ref={mountRef}
        className="mt-2 w-full overflow-hidden rounded-xl border border-cyan-300/30"
        style={{ height: 'min(52dvh, 430px)', touchAction: 'none' }}
        role="img"
        aria-label={mode === 'settlement'
          ? `Procedural settlement: ${summary.buildings} buildings, ${summary.perches} perch points, ${summary.residents} residents following daily routines.`
          : mode === 'bmx'
            ? 'BMX sport yard with eight rings, three ramps and a pelican companion scouting the next ring.'
            : `Voxel build yard: match the ${blueprint.title} blueprint. Ghost blocks show the target.`}
      />

      {mode === 'settlement' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs sleeves-hud-muted">
            {summary.buildings} buildings · {summary.perches} perches (room for {summary.perchCapacity} birds) · {summary.residents} residents
          </span>
          <label className="text-xs sleeves-hud-muted">
            Density{' '}
            <select value={tier} onChange={(e) => setTier(e.target.value as DensityTier)} className="sleeves-chip">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <button type="button" className="sleeves-chip inline-flex items-center gap-1.5"
            onClick={() => { setSeed((s) => s + 1); setFeedback('A new settlement layout — same seed always rebuilds the same yard.'); }}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> New layout
          </button>
          <label className="text-xs sleeves-hud-muted">
            Time{' '}
            <input type="range" min={0} max={23.9} step={0.1} value={hour}
              onChange={(e) => { const v = Number(e.target.value); hourRef.current = v; setHour(v); }} />
          </label>
          <span className="text-[11px] sleeves-hud-muted">WASD / arrows / stick / hold buttons to walk. P2: IJKL / phone / pad 2.</span>
          <button type="button" className="sleeves-chip" onClick={() => {
            reportSlice('settlement', summary.perchCapacity, true);
            setFeedback('Settlement slice complete — residents, perches and routines witnessed.');
          }}>Complete settlement slice</button>
        </div>
      )}

      {mode === 'bmx' && (
        <div className="mt-3">
          <p className="text-[11px] leading-relaxed sleeves-hud-muted">
            Non-canon sport yard ({sportGate.allowed ? 'open in minigames' : sportGate.reason}): the bike never
            enters story, ranked or PvP play and earns display points only. Best {best.bmx} pts.
            The pelican scouts your next ring, perches when you stop, and answers C / Y / Call.
          </p>
          <button type="button" className="sleeves-chip mt-2 inline-flex items-center gap-1.5" onClick={resetBike}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart course
          </button>
        </div>
      )}

      {mode === 'voxel' && (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            {VOXEL_BLUEPRINTS.map((bp) => (
              <button key={bp.id} type="button"
                className={`sleeves-chip ${voxel.blueprintId === bp.id ? 'sleeves-chip-active' : ''}`}
                onClick={() => { setVoxel(createVoxelSession(bp.id)); setFeedback(`${bp.title}: ${bp.blurb} Ghost blocks show the target.`); }}>
                {bp.title}
              </button>
            ))}
            <button type="button" className="sleeves-chip inline-flex items-center gap-1.5"
              onClick={() => setVoxel((s) => undoVoxelEdit(s))}>
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Undo
            </button>
            <span className="text-[11px] sleeves-hud-muted">Best {best.voxel} pts · {voxelScore.matched}/{voxelScore.targetCells} matched</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Block material">
            {VOXEL_MATERIALS.map((def) => (
              <button key={def.id} type="button" aria-pressed={material === def.id && !removeMode}
                className={`sleeves-chip inline-flex items-center gap-1.5 ${material === def.id && !removeMode ? 'sleeves-chip-active' : ''}`}
                onClick={() => { setMaterial(def.id); setRemoveMode(false); }}>
                <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{ background: def.color }} />
                {def.label} ({def.stock - countMaterial(voxel.grid, def.id)} left)
              </button>
            ))}
            <button type="button" aria-pressed={removeMode}
              className={`sleeves-chip ${removeMode ? 'sleeves-chip-active' : ''}`}
              onClick={() => setRemoveMode((v) => !v)}>
              Remove mode
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-[11px] sleeves-hud-muted">
              Cursor {cursor.x + 1},{cursor.z + 1} layer {cursor.y + 1}. Tap a ghost/plinth/block, or arrows + Enter place,
              Backspace remove, R/F layer, Q material. Controller: d-pad + A/B, LB/RB layer.
            </span>
            <button type="button" className="sleeves-chip" onClick={() => setCursor((c) => ({ ...c, y: Math.min(VOXEL_H - 1, c.y + 1) }))}>Layer +</button>
            <button type="button" className="sleeves-chip" onClick={() => setCursor((c) => ({ ...c, y: Math.max(0, c.y - 1) }))}>Layer −</button>
            <button type="button" className="sleeves-chip sleeves-chip-active"
              onClick={() => editVoxel(cursor.x, cursor.y, cursor.z, removeMode)}>
              {removeMode ? 'Remove here' : 'Place here'}
            </button>
          </div>
        </div>
      )}

      {(mode === 'settlement' || mode === 'bmx') && (
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Touch controls">
          <button type="button" className="sleeves-chip" {...holdProps((d) => { touchRef.current.steer = d ? -1 : 0; touchRef.current.strafe = d ? -1 : 0; })}>◀</button>
          <button type="button" className="sleeves-chip" {...holdProps((d) => { touchRef.current.steer = d ? 1 : 0; touchRef.current.strafe = d ? 1 : 0; })}>▶</button>
          {mode === 'settlement' ? (
            <>
              <button type="button" className="sleeves-chip" {...holdProps((d) => { touchRef.current.forward = d ? 1 : 0; })}>Walk ▲</button>
              <button type="button" className="sleeves-chip" {...holdProps((d) => { touchRef.current.forward = d ? -1 : 0; })}>Walk ▼</button>
            </>
          ) : (
            <>
              <button type="button" className="sleeves-chip sleeves-chip-active" {...holdProps((d) => { touchRef.current.pedal = d ? 1 : 0; })}>Pedal</button>
              <button type="button" className="sleeves-chip" {...holdProps((d) => { touchRef.current.pedal = d ? -1 : 0; })}>Brake</button>
              <button type="button" className="sleeves-chip" onClick={() => { hopQueuedRef.current = true; }}>Hop</button>
              <button type="button" className="sleeves-chip" {...holdProps((d) => { if (d) keysRef.current.add('ShiftLeft'); else keysRef.current.delete('ShiftLeft'); })}>Spin (air)</button>
              <button type="button" className="sleeves-chip" {...holdProps((d) => { callRef.current = d; })}>Call pelican</button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

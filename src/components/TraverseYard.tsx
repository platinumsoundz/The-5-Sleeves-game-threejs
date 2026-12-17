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

type YardMode = 'settlement' | 'bmx' | 'voxel';

interface TraverseYardProps {
  reducedMotion: boolean;
  onClose: () => void;
  /** Existing App return path: exact-origin Guild bridge exit, or the
   * canonical Guild origin when standalone. Music is the host bridge's:
   * this yard starts no BGM of its own, so Guild music keeps priority. */
  onReturnToGuild?: () => void;
}

const BEST_KEY = 'sleeves-threejs.traverse-yard.v1';
const WALL_COLORS = [0xd6c7a8, 0xb8c4ce, 0xc9a689, 0xa8bfa5, 0xc4a4b8, 0x9fb4c7];
const ROOF_COLORS = [0x7c3f2c, 0x475569, 0x8a5a2b, 0x365f4d, 0x6d3b5e, 0x334155];
const PERSON_COLORS = [0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0x7c3aed, 0xdb2777];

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

function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
  );
  mesh.position.set(x, y, z);
  return mesh;
}

function personMesh(palette: number): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.75, 3, 8),
    new THREE.MeshStandardMaterial({ color: PERSON_COLORS[palette % PERSON_COLORS.length], roughness: 0.8 }),
  );
  body.position.y = 0.85;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.7 }),
  );
  head.position.y = 1.72;
  group.add(body, head);
  return group;
}

function birdMesh(): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a6d4f, roughness: 0.9 }),
  );
  body.scale.set(1, 0.85, 1.5);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x6b5138, roughness: 0.9 }),
  );
  head.position.set(0, 0.1, 0.2);
  const wingGeo = new THREE.BoxGeometry(0.42, 0.03, 0.2);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x75593d, roughness: 0.9 });
  const left = new THREE.Mesh(wingGeo, wingMat);
  left.position.x = -0.26;
  const right = new THREE.Mesh(wingGeo, wingMat);
  right.position.x = 0.26;
  left.name = 'wing-l';
  right.name = 'wing-r';
  group.add(body, head, left, right);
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
export const TraverseYard: React.FC<TraverseYardProps> = ({ reducedMotion, onClose, onReturnToGuild }) => {
  const [mode, setMode] = useState<YardMode>('settlement');
  const [seed, setSeed] = useState(5);
  const [tier, setTier] = useState<DensityTier>('medium');
  const [hour, setHour] = useState(9);
  const [feedback, setFeedback] = useState('Walk the lanes — residents follow their day, birds claim the perches.');
  const [hud, setHud] = useState('');
  const [best, setBest] = useState(loadBest);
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
    reportGuildScreenState('playing');
    return () => { reportGuildScreenState('paused'); };
  }, []);

  const bankBest = useCallback((kind: 'bmx' | 'voxel', score: number) => {
    setBest((prev) => {
      if (score <= prev[kind]) return prev;
      const next = { ...prev, [kind]: score };
      try { window.localStorage.setItem(BEST_KEY, JSON.stringify(next)); } catch { /* display only */ }
      return next;
    });
  }, []);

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
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    mount.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87b5d6);
    scene.fog = new THREE.Fog(0x87b5d6, 70, 160);
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 300);
    scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x4a6741, 1.05));
    const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
    sun.position.set(30, 45, 18);
    scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(46, 40),
      new THREE.MeshStandardMaterial({ color: 0x6f9e57, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    // Settlement group -----------------------------------------------------
    const settlementGroup = new THREE.Group();
    const plazaDisc = new THREE.Mesh(
      new THREE.CircleGeometry(7, 28),
      new THREE.MeshStandardMaterial({ color: 0xcbb98f, roughness: 1 }),
    );
    plazaDisc.rotation.x = -Math.PI / 2;
    plazaDisc.position.y = 0.02;
    settlementGroup.add(plazaDisc);
    for (const lane of [0, Math.PI / 2]) {
      const strip = box(3.4, 0.04, 84, 0xbfae86, 0, 0.02, 0);
      strip.rotation.y = lane;
      settlementGroup.add(strip);
    }
    for (const b of settlement.buildings) {
      const walls = box(b.w, b.h, b.d, WALL_COLORS[b.palette], b.x, b.h / 2, b.z);
      walls.rotation.y = b.yaw;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.78, 1.5, 4),
        new THREE.MeshStandardMaterial({ color: ROOF_COLORS[b.palette], roughness: 0.9, flatShading: true }),
      );
      roof.position.set(b.x, b.h + 0.75, b.z);
      roof.rotation.y = b.yaw + Math.PI / 4;
      settlementGroup.add(walls, roof);
    }
    for (const perch of settlement.perches.filter((p) => p.kind === 'pole')) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, perch.y, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }),
      );
      pole.position.set(perch.x, perch.y / 2, perch.z);
      const bar = box(1.5, 0.09, 0.09, 0x6b4a2f, perch.x, perch.y, perch.z);
      settlementGroup.add(pole, bar);
    }
    const residentMeshes = settlement.residents.map((resident) => {
      const mesh = personMesh(resident.palette);
      settlementGroup.add(mesh);
      return mesh;
    });
    const walker = personMesh(0);
    settlementGroup.add(walker);
    const assignments = assignPerches(18, settlement.perches, settlement.seed);
    const perchById = new Map(settlement.perches.map((p) => [p.id, p]));
    const birds = assignments.map((assignment) => {
      const mesh = birdMesh();
      settlementGroup.add(mesh);
      return { mesh, assignment };
    });
    scene.add(settlementGroup);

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
    const bikeGroup = new THREE.Group();
    const wheelGeo = new THREE.TorusGeometry(0.42, 0.07, 8, 18);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });
    const wheelF = new THREE.Mesh(wheelGeo, wheelMat);
    wheelF.position.set(0, 0.42, 0.62);
    const wheelB = new THREE.Mesh(wheelGeo, wheelMat);
    wheelB.position.set(0, 0.42, -0.62);
    const frame = box(0.09, 0.09, 1.15, 0xdc2626, 0, 0.72, 0);
    frame.rotation.x = 0.18;
    const bars = box(0.62, 0.07, 0.07, 0x374151, 0, 1.05, 0.58);
    const rider = personMesh(1);
    rider.position.y = 0.55;
    rider.scale.setScalar(0.92);
    bikeGroup.add(wheelF, wheelB, frame, bars, rider);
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

    let raf = 0;
    let last = performance.now();
    let hudAt = 0;
    const padPrev = new Set<number>();
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) / 1000);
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
        walker.position.set(walkerState.x, Math.abs(Math.sin(t * 7)) * (len > 0.1 ? 0.07 : 0), walkerState.z);
        walker.rotation.y = walkerState.yaw;
        settlement.residents.forEach((resident, i) => {
          const pose = residentPoseAt(resident, hourRef.current);
          residentMeshes[i].position.set(pose.x, pose.travelling ? Math.abs(Math.sin(t * 8 + i)) * 0.06 : 0, pose.z);
        });
        const phase = birdPhaseAt(hourRef.current);
        birds.forEach(({ mesh, assignment }, i) => {
          const perch = perchById.get(assignment.perchId);
          if (!perch) return;
          const wingL = mesh.getObjectByName('wing-l');
          const wingR = mesh.getObjectByName('wing-r');
          if (phase === 'perched' || phase === 'roosting') {
            mesh.position.set(perch.x + (assignment.slot - 1) * 0.45, perch.y + 0.22, perch.z);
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
        bikeGroup.position.set(bike.x, bike.y, bike.z);
        bikeGroup.rotation.y = bike.yaw;
        bikeGroup.rotation.z = bike.airborne ? Math.sin(bike.airSpin) * 0.35 : 0;
        wheelF.rotation.x += bike.speed * dt * 2.2;
        wheelB.rotation.x += bike.speed * dt * 2.2;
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
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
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
    <div>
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
          <span className="text-[11px] sleeves-hud-muted">WASD / arrows / stick / hold buttons to walk.</span>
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

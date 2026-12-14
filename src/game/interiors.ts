import * as THREE from 'three';
import type { PlatformBox } from './controller';

/**
 * Dressed interior scenes — Sanctum Dojo and Guild Lodge — built from
 * layout data (rooms, furniture rows, colliders, spawn/exit) in the
 * shared Unity style (deep purple/blue walls, cyan circuit trim,
 * golden accents, four domain-colour banners as presentation).
 *
 * Host wiring: worldBuilder builds both interiors into the story
 * group at fixed diorama origins and merges their colliders into the
 * world collider list, so they are real, walkable dressed rooms.
 * Doorway entry/exit triggers, NPC placement and any reward are NOT
 * wired — interiors grant nothing (display-only dressing; no
 * currency, no unlock). Merge/publish stays Ashley + Valerie gated.
 *
 * Canon: the dojo dresses the centre Training Yard and the lodge is
 * the shared-world Guild Lodge; neither claims a domain. Dark is a
 * region/identity, not a domain (no Dark interior), and Cipher is a
 * holographic presence — never selectable/enemy/domain — with no
 * interior here.
 */

export interface InteriorFurniture {
  id: string;
  label: string;
  /** Local offset from the room origin (metres). */
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: number;
  emissive?: number;
  /** Sprite that dresses this row in the 2.5D games (shared design). */
  sprite: string;
  collides: boolean;
}

export interface InteriorLayout {
  id: 'dojo' | 'lodge';
  label: string;
  identity: string;
  domain: null;
  /** Diorama-space origin the host builds at. */
  origin: { x: number; z: number };
  room: { width: number; depth: number; wallHeight: number };
  palette: { wall: number; floor: number; trim: number; accent: number };
  features: readonly string[];
  furniture: readonly InteriorFurniture[];
  spawn: { x: number; z: number };
  exit: { x: number; z: number };
}

const DOJO_FURNITURE: readonly InteriorFurniture[] = [
  { id: 'dojo-weapon-rack', label: 'Weapon Rack', x: -5.4, z: -3.4, width: 2.6, depth: 0.6, height: 1.9, color: 0x4a3225, sprite: 'furniture-weapon-rack.png', collides: true },
  { id: 'dojo-scroll-shelf', label: 'Scroll Shelf', x: 5.4, z: -3.4, width: 2.6, depth: 0.6, height: 2.1, color: 0x5c3f2e, sprite: 'furniture-bookshelf.png', collides: true },
  { id: 'dojo-training-mat', label: 'Training Mat', x: 0, z: 0.4, width: 7.5, depth: 4.6, height: 0.08, color: 0xc9b083, sprite: 'furniture-rug.png', collides: false },
  { id: 'dojo-bench', label: 'Bench', x: 0, z: -3.6, width: 3.2, depth: 0.7, height: 0.55, color: 0x6b4a30, sprite: 'bench.png', collides: true },
  { id: 'dojo-lamp-west', label: 'Paper Lamp', x: -3.4, z: -3.5, width: 0.5, depth: 0.5, height: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, sprite: 'furniture-lamp.png', collides: true },
  { id: 'dojo-lamp-east', label: 'Paper Lamp', x: 3.4, z: -3.5, width: 0.5, depth: 0.5, height: 1.5, color: 0xf7ebd2, emissive: 0xd9a441, sprite: 'furniture-lamp.png', collides: true },
];

const LODGE_FURNITURE: readonly InteriorFurniture[] = [
  { id: 'lodge-fireplace', label: 'Stone Fireplace', x: 0, z: -4.1, width: 3.4, depth: 1.0, height: 2.6, color: 0x4b4542, emissive: 0x8e3b12, sprite: 'furniture-fireplace.png', collides: true },
  { id: 'lodge-long-table', label: 'Long Table', x: -3.8, z: 0.6, width: 4.4, depth: 1.4, height: 0.9, color: 0x5c3f2e, sprite: 'furniture-long-table.png', collides: true },
  { id: 'lodge-armchair', label: 'Armchair', x: 3.6, z: -1.8, width: 1.1, depth: 1.1, height: 1.1, color: 0x8e3b2e, sprite: 'furniture-armchair.png', collides: true },
  { id: 'lodge-sofa', label: 'Sofa', x: 5.2, z: 0.8, width: 1.2, depth: 3.0, height: 1.0, color: 0x6e3b4a, sprite: 'furniture-sofa.png', collides: true },
  { id: 'lodge-hearth-rug', label: 'Hearth Rug', x: 0, z: -1.2, width: 5.6, depth: 3.4, height: 0.08, color: 0x8e3b2e, sprite: 'furniture-rug.png', collides: false },
  { id: 'lodge-lamp', label: 'Lamp', x: -6.0, z: -3.6, width: 0.5, depth: 0.5, height: 1.6, color: 0xf7ebd2, emissive: 0xd9a441, sprite: 'furniture-lamp.png', collides: true },
  { id: 'lodge-banner-poles', label: 'Banner Poles', x: 6.1, z: -3.8, width: 0.5, depth: 0.5, height: 3.0, color: 0xc99c5b, sprite: 'banner-poles.png', collides: true },
];

export const INTERIOR_LAYOUTS: readonly InteriorLayout[] = Object.freeze([
  Object.freeze({
    id: 'dojo' as const,
    label: 'Sanctum Dojo',
    identity: 'Training Yard dojo interior (centre dressing, not a domain)',
    domain: null,
    origin: { x: 0, z: -152 },
    room: { width: 15, depth: 10, wallHeight: 4.2 },
    palette: { wall: 0x2a2340, floor: 0x7a5b3e, trim: 0x4dc9ff, accent: 0xe0d0a2 },
    features: ['shoji-screens', 'tatami-mats', 'weapon-rack', 'domain-banners', 'circuit-trim'],
    furniture: DOJO_FURNITURE,
    spawn: { x: 0, z: 3.6 },
    exit: { x: 0, z: 5.6 },
  }),
  Object.freeze({
    id: 'lodge' as const,
    label: 'Guild Lodge',
    identity: 'Guild Lodge interior (shared-world dressing, not a domain)',
    domain: null,
    origin: { x: 148, z: 112 },
    room: { width: 16, depth: 11, wallHeight: 4.6 },
    palette: { wall: 0x33241f, floor: 0x6b4a30, trim: 0xc99c5b, accent: 0xf0d9a0 },
    features: ['stone-fireplace', 'long-table', 'notice-board', 'banner-poles', 'circuit-trim'],
    furniture: LODGE_FURNITURE,
    spawn: { x: 0, z: 4.0 },
    exit: { x: 0, z: 6.2 },
  }),
]);

export function interiorLayoutById(id: string): InteriorLayout | null {
  return INTERIOR_LAYOUTS.find((layout) => layout.id === id) ?? null;
}

export interface BuiltInterior {
  layout: InteriorLayout;
  group: THREE.Group;
  colliders: PlatformBox[];
  /** World-space spawn/exit (host trigger wiring point, not wired). */
  spawn: THREE.Vector3;
  exit: THREE.Vector3;
}

const box = (
  group: THREE.Group, colliders: PlatformBox[], origin: THREE.Vector3,
  x: number, y: number, z: number, w: number, h: number, d: number,
  material: THREE.Material, name: string, collides: boolean,
) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(origin.x + x, origin.y + y, origin.z + z);
  mesh.name = name;
  mesh.castShadow = collides;
  mesh.receiveShadow = true;
  group.add(mesh);
  if (collides) {
    colliders.push({
      minX: origin.x + x - w / 2, maxX: origin.x + x + w / 2,
      minY: origin.y + y - h / 2, maxY: origin.y + y + h / 2,
      minZ: origin.z + z - d / 2, maxZ: origin.z + z + d / 2,
    });
  }
  return mesh;
};

/**
 * Build one dressed interior at `originY` ground height. Front wall
 * has a centred doorway gap; spawn sits inside, exit just outside.
 */
export function buildInterior(layout: InteriorLayout, originY: number): BuiltInterior {
  const group = new THREE.Group();
  group.name = `interior-${layout.id}`;
  const colliders: PlatformBox[] = [];
  const origin = new THREE.Vector3(layout.origin.x, originY, layout.origin.z);
  const { width, depth, wallHeight } = layout.room;
  const wallMat = new THREE.MeshStandardMaterial({ color: layout.palette.wall, roughness: 0.9 });
  const floorMat = new THREE.MeshStandardMaterial({ color: layout.palette.floor, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: layout.palette.trim, emissive: layout.palette.trim, emissiveIntensity: 0.55, roughness: 0.5,
  });

  // Floor slab + raised threshold.
  box(group, colliders, origin, 0, -0.06, 0, width + 1.2, 0.12, depth + 1.2, floorMat, `${layout.id}-floor`, false);
  // Back + side walls.
  box(group, colliders, origin, 0, wallHeight / 2, -depth / 2, width, wallHeight, 0.4, wallMat, `${layout.id}-wall-back`, true);
  box(group, colliders, origin, -width / 2, wallHeight / 2, 0, 0.4, wallHeight, depth, wallMat, `${layout.id}-wall-west`, true);
  box(group, colliders, origin, width / 2, wallHeight / 2, 0, 0.4, wallHeight, depth, wallMat, `${layout.id}-wall-east`, true);
  // Front wall in two segments with a 2.4m doorway gap + lintel.
  const segment = (width - 2.4) / 2;
  box(group, colliders, origin, -(2.4 / 2 + segment / 2), wallHeight / 2, depth / 2, segment, wallHeight, 0.4, wallMat, `${layout.id}-wall-front-west`, true);
  box(group, colliders, origin, 2.4 / 2 + segment / 2, wallHeight / 2, depth / 2, segment, wallHeight, 0.4, wallMat, `${layout.id}-wall-front-east`, true);
  box(group, colliders, origin, 0, wallHeight - 0.4, depth / 2, 2.4, 0.8, 0.4, wallMat, `${layout.id}-door-lintel`, false);
  // Unity-style circuit trim along the back wall + roof beams (open roof
  // keeps the diorama camera readable; beams dress the silhouette).
  box(group, colliders, origin, 0, wallHeight - 0.35, -depth / 2 + 0.26, width - 0.8, 0.12, 0.08, trimMat, `${layout.id}-circuit-trim`, false);
  for (const fx of [-0.36, -0.12, 0.12, 0.36]) {
    box(group, colliders, origin, fx * width, wallHeight + 0.15, 0, 0.35, 0.3, depth + 0.8,
      new THREE.MeshStandardMaterial({ color: 0x4a3225, roughness: 0.9 }), `${layout.id}-roof-beam`, false);
  }
  // Four domain-colour banners on the back wall (presentation only).
  [0xbfe8ff, 0x4dc9ff, 0xd9b36c, 0xff9a3d].forEach((colour, i) => {
    box(group, colliders, origin, -2.7 + i * 1.8, wallHeight - 1.35, -depth / 2 + 0.3, 1.1, 1.9, 0.06,
      new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8 }), `${layout.id}-banner-${i}`, false);
  });
  // Dressed furniture rows.
  for (const row of layout.furniture) {
    box(group, colliders, origin, row.x, row.height / 2, row.z, row.width, row.height, row.depth,
      new THREE.MeshStandardMaterial({
        color: row.color, roughness: 0.85,
        emissive: row.emissive ?? 0x000000, emissiveIntensity: row.emissive ? 0.7 : 0,
      }),
      row.id, row.collides);
  }

  return {
    layout,
    group,
    colliders,
    spawn: new THREE.Vector3(origin.x + layout.spawn.x, origin.y, origin.z + layout.spawn.z),
    exit: new THREE.Vector3(origin.x + layout.exit.x, origin.y, origin.z + layout.exit.z),
  };
}

export function buildInteriors(groundHeightAt: (x: number, z: number) => number): BuiltInterior[] {
  return INTERIOR_LAYOUTS.map((layout) => buildInterior(layout, groundHeightAt(layout.origin.x, layout.origin.z)));
}

/** Structural self-check; empty list means the layouts hold. */
export function validateInteriors(): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const layout of INTERIOR_LAYOUTS) {
    if (ids.has(layout.id)) problems.push(`duplicate interior ${layout.id}`);
    ids.add(layout.id);
    if (layout.domain !== null) problems.push(`${layout.id}: interior must not claim a domain`);
    if (Math.hypot(layout.origin.x, layout.origin.z) <= 62) {
      problems.push(`${layout.id}: origin must sit outside the flat centre`);
    }
    for (const row of layout.furniture) {
      if (Math.abs(row.x) + row.width / 2 > layout.room.width / 2 ||
          Math.abs(row.z) + row.depth / 2 > layout.room.depth / 2) {
        problems.push(`${row.id}: furniture escapes the room`);
      }
      if (!row.sprite.endsWith('.png')) problems.push(`${row.id}: sprite must name the shared dressing`);
    }
    if (Math.abs(layout.spawn.x) > 1.2) problems.push(`${layout.id}: spawn must align with the doorway`);
  }
  if (!interiorLayoutById('dojo') || !interiorLayoutById('lodge')) {
    problems.push('dojo and lodge interiors are both required');
  }
  return problems;
}

import * as THREE from 'three';
import type { PlatformBox } from './controller';
import { resolvePbrPreset } from './graphicsReferencePatterns';
import {
  ATLAS_SETTLEMENTS, ATLAS_TOWERS,
  dioramaHallOrigin, dioramaSpokeAxes, dioramaTowerChamberOrigin,
  type AtlasAffiliation, type AtlasDomainId, type DioramaSpoke,
} from './atlasMirror';

/**
 * Dressed interior scenes — Sanctum Dojo, Guild Lodge, one hall per
 * spoke settlement and one chamber per spoke tower — built from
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
  id: string;
  label: string;
  identity: string;
  /** Elemental domain, or null for centre/Dark (Dark is not a domain). */
  domain: AtlasDomainId | null;
  affiliation: AtlasAffiliation;
  /** Atlas entry this interior dresses, when it has one. */
  atlasId: string | null;
  /** Diorama-space origin the host builds at. */
  origin: { x: number; z: number };
  /**
   * Yaw of the room in diorama space. The doorway is the local +z
   * wall, so halls/chambers rotate to face their settlement/tower
   * instead of every doorway facing south. Omitted = 0 (dojo/lodge).
   */
  rotationY?: number;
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

const INTERIOR_PALETTES: Record<string, InteriorLayout['palette']> = {
  wind: { wall: 0x24382c, floor: 0x6b5138, trim: 0x4ade80, accent: 0xd9f99d },
  water: { wall: 0x1e3040, floor: 0x5c4a36, trim: 0x38bdf8, accent: 0xbae6fd },
  earth: { wall: 0x3a2f22, floor: 0x6e5638, trim: 0xf59e0b, accent: 0xfde68a },
  fire: { wall: 0x3d2620, floor: 0x5f4030, trim: 0xfb923c, accent: 0xfed7aa },
  dark: { wall: 0x2a2340, floor: 0x4a3f55, trim: 0xa78bfa, accent: 0xddd6fe },
};

const HALL_FURNITURE: readonly InteriorFurniture[] = [
  { id: 'hall-counter', label: 'Counter', x: -3.4, z: -3.2, width: 4.2, depth: 0.9, height: 1.05, color: 0x5c3f2e, sprite: 'furniture-desk.png', collides: true },
  { id: 'hall-shelf', label: 'Goods Shelf', x: 3.8, z: -3.4, width: 3.0, depth: 0.6, height: 2.1, color: 0x4a3225, sprite: 'furniture-bookshelf.png', collides: true },
  { id: 'hall-table', label: 'Long Table', x: -2.8, z: 0.8, width: 3.6, depth: 1.3, height: 0.9, color: 0x6b4a30, sprite: 'furniture-long-table.png', collides: true },
  { id: 'hall-bed', label: 'Rest Bed', x: 4.2, z: 1.6, width: 1.2, depth: 2.6, height: 0.7, color: 0x7a5b6e, sprite: 'furniture-bed.png', collides: true },
  { id: 'hall-rug', label: 'Woven Rug', x: 0, z: 0.6, width: 5.2, depth: 3.2, height: 0.08, color: 0x6e3b4a, sprite: 'furniture-rug.png', collides: false },
  { id: 'hall-lamp', label: 'Paper Lamp', x: 5.2, z: -3.4, width: 0.5, depth: 0.5, height: 1.6, color: 0xf7ebd2, emissive: 0xd9a441, sprite: 'furniture-lamp.png', collides: true },
];

const TOWER_FURNITURE: readonly InteriorFurniture[] = [
  { id: 'tower-plinth', label: 'Crystal Plinth', x: 0, z: -2.6, width: 1.6, depth: 1.6, height: 1.3, color: 0x334155, emissive: 0x4dc9ff, sprite: 'resource-crystal.png', collides: true },
  { id: 'tower-archive', label: 'Archive Shelf', x: -3.8, z: -3.2, width: 2.8, depth: 0.6, height: 2.2, color: 0x4a3225, sprite: 'furniture-archive-shelf.png', collides: true },
  { id: 'tower-desk', label: 'Warden Desk', x: 3.8, z: -3.0, width: 2.6, depth: 1.0, height: 0.95, color: 0x5c3f2e, sprite: 'furniture-desk.png', collides: true },
  { id: 'tower-rug', label: 'Circuit Rug', x: 0, z: 0.8, width: 5.6, depth: 3.4, height: 0.08, color: 0x2a2340, emissive: 0x1d4ed8, sprite: 'furniture-rug.png', collides: false },
  { id: 'tower-lamp-west', label: 'Paper Lamp', x: -4.8, z: 1.8, width: 0.5, depth: 0.5, height: 1.6, color: 0xf7ebd2, emissive: 0xd9a441, sprite: 'furniture-lamp.png', collides: true },
  { id: 'tower-lamp-east', label: 'Paper Lamp', x: 4.8, z: 1.8, width: 0.5, depth: 0.5, height: 1.6, color: 0xf7ebd2, emissive: 0xd9a441, sprite: 'furniture-lamp.png', collides: true },
];

export const INTERIOR_LAYOUTS: readonly InteriorLayout[] = Object.freeze([
  Object.freeze({
    id: 'dojo' as const,
    label: 'Sanctum Dojo',
    identity: 'Training Yard dojo interior (centre dressing, not a domain)',
    domain: null,
    affiliation: 'centre',
    atlasId: 'training-yard',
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
    affiliation: 'centre',
    atlasId: null,
    origin: { x: 148, z: 112 },
    room: { width: 16, depth: 11, wallHeight: 4.6 },
    palette: { wall: 0x33241f, floor: 0x6b4a30, trim: 0xc99c5b, accent: 0xf0d9a0 },
    features: ['stone-fireplace', 'long-table', 'notice-board', 'banner-poles', 'circuit-trim'],
    furniture: LODGE_FURNITURE,
    spawn: { x: 0, z: 4.0 },
    exit: { x: 0, z: 6.2 },
  }),
  ...settlementAndTowerInteriors(),
]);

/**
 * One enterable hall per spoke settlement and one chamber per spoke
 * tower, annexed beside their atlas anchors in diorama space
 * (perpendicular offset so they never overlap the plaza/tower shaft).
 * Dark halls carry domain: null — Dark is not a domain.
 */
function settlementAndTowerInteriors(): InteriorLayout[] {
  const layouts: InteriorLayout[] = [];
  const hallKinds = ['inn', 'shop', 'forge', 'archive', 'lodge'] as const;
  ATLAS_SETTLEMENTS.filter((entry) => !entry.isCentre).forEach((settlement, i) => {
    const spoke = settlement.affiliation as DioramaSpoke;
    const origin = dioramaHallOrigin(spoke);
    // Doorway (+z local) faces back across to the settlement plaza.
    const across = dioramaSpokeAxes(spoke).across;
    const rotationY = Math.atan2(-across.x, -across.z);
    const kind = hallKinds[i % hallKinds.length];
    layouts.push(Object.freeze({
      id: `${settlement.affiliation}-hall`,
      label: `${settlement.label} ${kind[0].toUpperCase()}${kind.slice(1)} Hall`,
      identity: `Enterable ${kind} hall dressing ${settlement.label} (diorama annex)`,
      domain: settlement.domain,
      affiliation: settlement.affiliation,
      atlasId: settlement.id,
      origin,
      rotationY,
      room: { width: 13, depth: 9, wallHeight: 4.2 },
      palette: INTERIOR_PALETTES[settlement.affiliation],
      features: [`${kind}-counter`, 'goods-shelf', 'rest-bed', 'circuit-trim'],
      furniture: HALL_FURNITURE.map((row) => ({ ...row, id: `${settlement.affiliation}-${row.id}` })),
      spawn: { x: 0, z: 3.2 },
      exit: { x: 0, z: 5.4 },
    }));
  });
  for (const tower of ATLAS_TOWERS) {
    const spoke = tower.affiliation as DioramaSpoke;
    const across = dioramaSpokeAxes(spoke).across;
    // Chamber sits at -across from the tower; doorway faces the shaft.
    const rotationY = Math.atan2(across.x, across.z);
    layouts.push(Object.freeze({
      id: `${tower.affiliation}-tower-chamber`,
      label: `${tower.label} Chamber`,
      identity: `Enterable ground chamber dressing ${tower.label} (diorama annex)`,
      domain: tower.domain,
      affiliation: tower.affiliation,
      atlasId: tower.id,
      origin: dioramaTowerChamberOrigin(spoke),
      rotationY,
      room: { width: 12, depth: 9, wallHeight: 4.6 },
      palette: INTERIOR_PALETTES[tower.affiliation],
      features: ['crystal-plinth', 'archive-shelf', 'warden-desk', 'circuit-trim'],
      furniture: TOWER_FURNITURE.map((row) => ({ ...row, id: `${tower.affiliation}-${row.id}` })),
      spawn: { x: 0, z: 3.2 },
      exit: { x: 0, z: 5.4 },
    }));
  }
  return layouts;
}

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

/**
 * One interior box in room-local space, placed rotated by the
 * layout yaw. Colliders for long rotated walls are split into
 * segments so their AABBs hug the wall instead of ballooning into
 * a square that seals the doorway.
 */
const box = (
  group: THREE.Group, colliders: PlatformBox[], origin: THREE.Vector3,
  rotationY: number,
  x: number, y: number, z: number, w: number, h: number, d: number,
  material: THREE.Material, name: string, collides: boolean,
) => {
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  const worldX = origin.x + x * cos + z * sin;
  const worldZ = origin.z - x * sin + z * cos;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(worldX, origin.y + y, worldZ);
  mesh.rotation.y = rotationY;
  mesh.name = name;
  mesh.castShadow = collides;
  mesh.receiveShadow = true;
  group.add(mesh);
  if (collides) {
    const long = Math.max(w, d);
    const segments = long > 3 && Math.abs(sin) > 0.05 && Math.abs(cos) > 0.05
      ? Math.ceil(long / 2)
      : 1;
    for (let i = 0; i < segments; i++) {
      const t = segments === 1 ? 0 : (i / (segments - 1) - 0.5) * (long - long / segments);
      const localX = w >= d ? x + t : x;
      const localZ = w >= d ? z : z + t;
      const segW = w >= d ? w / segments : w;
      const segD = w >= d ? d : d / segments;
      const hx = (segW * Math.abs(cos) + segD * Math.abs(sin)) / 2;
      const hz = (segW * Math.abs(sin) + segD * Math.abs(cos)) / 2;
      const cx = origin.x + localX * cos + localZ * sin;
      const cz = origin.z - localX * sin + localZ * cos;
      colliders.push({
        minX: cx - hx, maxX: cx + hx,
        minY: origin.y + y - h / 2, maxY: origin.y + y + h / 2,
        minZ: cz - hz, maxZ: cz + hz,
      });
    }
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
  const rotationY = layout.rotationY ?? 0;
  const { width, depth, wallHeight } = layout.room;
  const wallMat = new THREE.MeshStandardMaterial({
    ...resolvePbrPreset('interior-wall').materialParams, color: layout.palette.wall });
  const floorMat = new THREE.MeshStandardMaterial({
    ...resolvePbrPreset('interior-floor').materialParams, color: layout.palette.floor });
  const trimMat = new THREE.MeshStandardMaterial({
    ...resolvePbrPreset('interior-trim').materialParams,
    color: layout.palette.trim, emissive: layout.palette.trim,
  });

  // Floor slab + raised threshold.
  box(group, colliders, origin, rotationY, 0, -0.06, 0, width + 1.2, 0.12, depth + 1.2, floorMat, `${layout.id}-floor`, false);
  // Back + side walls.
  box(group, colliders, origin, rotationY, 0, wallHeight / 2, -depth / 2, width, wallHeight, 0.4, wallMat, `${layout.id}-wall-back`, true);
  box(group, colliders, origin, rotationY, -width / 2, wallHeight / 2, 0, 0.4, wallHeight, depth, wallMat, `${layout.id}-wall-west`, true);
  box(group, colliders, origin, rotationY, width / 2, wallHeight / 2, 0, 0.4, wallHeight, depth, wallMat, `${layout.id}-wall-east`, true);
  // Front wall in two segments with a 2.4m doorway gap + lintel.
  const segment = (width - 2.4) / 2;
  box(group, colliders, origin, rotationY, -(2.4 / 2 + segment / 2), wallHeight / 2, depth / 2, segment, wallHeight, 0.4, wallMat, `${layout.id}-wall-front-west`, true);
  box(group, colliders, origin, rotationY, 2.4 / 2 + segment / 2, wallHeight / 2, depth / 2, segment, wallHeight, 0.4, wallMat, `${layout.id}-wall-front-east`, true);
  box(group, colliders, origin, rotationY, 0, wallHeight - 0.4, depth / 2, 2.4, 0.8, 0.4, wallMat, `${layout.id}-door-lintel`, false);
  // Unity-style circuit trim along the back wall + roof beams (open roof
  // keeps the diorama camera readable; beams dress the silhouette).
  box(group, colliders, origin, rotationY, 0, wallHeight - 0.35, -depth / 2 + 0.26, width - 0.8, 0.12, 0.08, trimMat, `${layout.id}-circuit-trim`, false);
  for (const fx of [-0.36, -0.12, 0.12, 0.36]) {
    box(group, colliders, origin, rotationY, fx * width, wallHeight + 0.15, 0, 0.35, 0.3, depth + 0.8,
      new THREE.MeshStandardMaterial(resolvePbrPreset('roof-beam').materialParams), `${layout.id}-roof-beam`, false);
  }
  // Four domain-colour banners on the back wall (presentation only).
  [0xbfe8ff, 0x4dc9ff, 0xd9b36c, 0xff9a3d].forEach((colour, i) => {
    box(group, colliders, origin, rotationY, -2.7 + i * 1.8, wallHeight - 1.35, -depth / 2 + 0.3, 1.1, 1.9, 0.06,
      new THREE.MeshStandardMaterial({
        ...resolvePbrPreset('banner-cloth').materialParams, color: colour }),
      `${layout.id}-banner-${i}`, false);
  });
  // Dressed furniture rows.
  for (const row of layout.furniture) {
    box(group, colliders, origin, rotationY, row.x, row.height / 2, row.z, row.width, row.height, row.depth,
      new THREE.MeshStandardMaterial({
        color: row.color, roughness: 0.85,
        emissive: row.emissive ?? 0x000000, emissiveIntensity: row.emissive ? 0.7 : 0,
      }),
      row.id, row.collides);
  }

  const toWorld = (local: { x: number; z: number }) => new THREE.Vector3(
    origin.x + local.x * Math.cos(rotationY) + local.z * Math.sin(rotationY),
    origin.y,
    origin.z - local.x * Math.sin(rotationY) + local.z * Math.cos(rotationY),
  );
  return {
    layout,
    group,
    colliders,
    spawn: toWorld(layout.spawn),
    exit: toWorld(layout.exit),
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
    if ((layout.affiliation === 'centre' || layout.affiliation === 'dark') && layout.domain !== null) {
      problems.push(`${layout.id}: centre/Dark interior must not claim a domain`);
    }
    if (layout.affiliation !== 'centre' && layout.affiliation !== 'dark' && layout.domain !== layout.affiliation) {
      problems.push(`${layout.id}: domain must match its spoke`);
    }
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
    if (Math.abs(layout.spawn.x) > 1.2 || layout.spawn.z <= 0) {
      problems.push(`${layout.id}: spawn must align with the doorway`);
    }
    if (layout.exit.z <= layout.spawn.z) {
      problems.push(`${layout.id}: exit must sit outside the doorway`);
    }
  }
  if (!interiorLayoutById('dojo') || !interiorLayoutById('lodge')) {
    problems.push('dojo and lodge interiors are both required');
  }
  for (const spoke of ['wind', 'water', 'earth', 'fire', 'dark']) {
    if (!interiorLayoutById(`${spoke}-hall`)) problems.push(`${spoke} settlement hall missing`);
    if (!interiorLayoutById(`${spoke}-tower-chamber`)) problems.push(`${spoke} tower chamber missing`);
  }
  return problems;
}

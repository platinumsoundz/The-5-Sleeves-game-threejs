// Voxel build yard — original block-building minigame slice.
//
// Pattern note: "place/remove cubes on a 3D grid to match a target
// shape" is a generic voxel-game concept. The upstream MIT-licensed
// Blockyard project (already credited in THIRD_PARTY_NOTICES.md for a
// different pattern) is the concept reference platinum named; this
// module is original code — no Blockyard code, assets, names, world
// format or numbers are used, and there is no server, wallet or
// multiplayer here. Display-only scoring, local device only.

export const VOXEL_W = 8;
export const VOXEL_D = 8;
export const VOXEL_H = 5;

export interface VoxelMaterial {
  id: string;
  label: string;
  color: string;
  /** Limited palette stock per session; building is a small puzzle. */
  stock: number;
}

export const VOXEL_MATERIALS: readonly VoxelMaterial[] = Object.freeze([
  { id: 'basalt', label: 'Basalt', color: '#475569', stock: 28 },
  { id: 'timber', label: 'Timber', color: '#b45309', stock: 28 },
  { id: 'sakura', label: 'Sakura Plaster', color: '#f9a8d4', stock: 20 },
  { id: 'sleeve-glass', label: 'Sleeve Glass', color: '#22d3ee', stock: 16 },
  { id: 'ember-brick', label: 'Ember Brick', color: '#dc2626', stock: 20 },
  { id: 'moss-stone', label: 'Moss Stone', color: '#65a30d', stock: 20 },
]);

const MATERIAL_IDS = new Set(VOXEL_MATERIALS.map((m) => m.id));
export function isVoxelMaterial(id: unknown): id is string {
  return typeof id === 'string' && MATERIAL_IDS.has(id);
}

export type VoxelCell = string | null;
/** Flat grid, index = x + z*W + y*W*D. */
export type VoxelGrid = VoxelCell[];

export const voxelIndex = (x: number, y: number, z: number) => x + z * VOXEL_W + y * VOXEL_W * VOXEL_D;
export const inVoxelBounds = (x: number, y: number, z: number) =>
  Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z)
  && x >= 0 && x < VOXEL_W && z >= 0 && z < VOXEL_D && y >= 0 && y < VOXEL_H;

export function emptyVoxelGrid(): VoxelGrid {
  return new Array<VoxelCell>(VOXEL_W * VOXEL_D * VOXEL_H).fill(null);
}

export function countMaterial(grid: VoxelGrid, materialId: string): number {
  return grid.reduce((sum, cell) => sum + (cell === materialId ? 1 : 0), 0);
}

export interface VoxelEditResult {
  ok: boolean;
  reason: string;
  grid: VoxelGrid;
}

/**
 * Place a block. Rules that make it a game rather than a paint tool:
 * the cell must be empty, stock is limited per material, and a block
 * needs support — ground level, a block below, or a side neighbour
 * (so arches and bridges are possible, floating cubes are not).
 */
export function placeVoxel(
  grid: VoxelGrid, x: number, y: number, z: number, materialId: string,
): VoxelEditResult {
  if (!inVoxelBounds(x, y, z)) return { ok: false, reason: 'out-of-bounds', grid };
  if (!isVoxelMaterial(materialId)) return { ok: false, reason: 'unknown-material', grid };
  if (grid[voxelIndex(x, y, z)]) return { ok: false, reason: 'cell-occupied', grid };
  const material = VOXEL_MATERIALS.find((m) => m.id === materialId)!;
  if (countMaterial(grid, materialId) >= material.stock) {
    return { ok: false, reason: 'out-of-stock', grid };
  }
  const supported = y === 0
    || grid[voxelIndex(x, y - 1, z)] !== null
    || (x > 0 && grid[voxelIndex(x - 1, y, z)] !== null)
    || (x < VOXEL_W - 1 && grid[voxelIndex(x + 1, y, z)] !== null)
    || (z > 0 && grid[voxelIndex(x, y, z - 1)] !== null)
    || (z < VOXEL_D - 1 && grid[voxelIndex(x, y, z + 1)] !== null);
  if (!supported) return { ok: false, reason: 'needs-support', grid };
  const next = [...grid];
  next[voxelIndex(x, y, z)] = materialId;
  return { ok: true, reason: 'placed', grid: next };
}

export function removeVoxel(grid: VoxelGrid, x: number, y: number, z: number): VoxelEditResult {
  if (!inVoxelBounds(x, y, z)) return { ok: false, reason: 'out-of-bounds', grid };
  if (!grid[voxelIndex(x, y, z)]) return { ok: false, reason: 'cell-empty', grid };
  const next = [...grid];
  next[voxelIndex(x, y, z)] = null;
  return { ok: true, reason: 'removed', grid: next };
}

// --- Target blueprints ---------------------------------------------------------

export interface VoxelBlueprint {
  id: string;
  title: string;
  blurb: string;
  /** Target cells: [x, y, z, materialId]. */
  cells: readonly (readonly [number, number, number, string])[];
}

function archCells(): VoxelBlueprint['cells'] {
  const cells: [number, number, number, string][] = [];
  for (const x of [2, 5]) for (let y = 0; y < 3; y += 1) cells.push([x, y, 4, 'basalt']);
  for (let x = 2; x <= 5; x += 1) cells.push([x, 3, 4, 'timber']);
  cells.push([3, 4, 4, 'sakura'], [4, 4, 4, 'sakura']);
  return cells;
}

function watchtowerCells(): VoxelBlueprint['cells'] {
  const cells: [number, number, number, string][] = [];
  for (let y = 0; y < 4; y += 1) {
    cells.push([3, y, 3, 'ember-brick'], [4, y, 3, 'ember-brick'], [3, y, 4, 'ember-brick'], [4, y, 4, 'ember-brick']);
  }
  for (let x = 2; x <= 5; x += 1) for (let z = 2; z <= 5; z += 1) {
    if (x === 2 || x === 5 || z === 2 || z === 5) cells.push([x, 4, z, 'timber']);
  }
  return cells;
}

function shrineCells(): VoxelBlueprint['cells'] {
  const cells: [number, number, number, string][] = [];
  for (let x = 2; x <= 5; x += 1) for (let z = 2; z <= 5; z += 1) cells.push([x, 0, z, 'moss-stone']);
  for (const [x, z] of [[2, 2], [5, 2], [2, 5], [5, 5]] as const) {
    cells.push([x, 1, z, 'timber'], [x, 2, z, 'timber']);
  }
  for (let x = 2; x <= 5; x += 1) for (let z = 2; z <= 5; z += 1) cells.push([x, 3, z, 'sakura']);
  cells.push([3, 1, 3, 'sleeve-glass'], [4, 1, 4, 'sleeve-glass']);
  return cells;
}

export const VOXEL_BLUEPRINTS: readonly VoxelBlueprint[] = Object.freeze([
  { id: 'plaza-arch', title: 'Plaza Arch', blurb: 'Two basalt legs, a timber span, sakura crest.', cells: archCells() },
  { id: 'watchtower', title: 'Watchtower', blurb: 'Ember-brick shaft with a timber parapet.', cells: watchtowerCells() },
  { id: 'garden-shrine', title: 'Garden Shrine', blurb: 'Moss-stone floor, timber posts, sakura roof.', cells: shrineCells() },
]);

export function blueprintGrid(blueprint: VoxelBlueprint): VoxelGrid {
  const grid = emptyVoxelGrid();
  for (const [x, y, z, material] of blueprint.cells) {
    if (inVoxelBounds(x, y, z) && isVoxelMaterial(material)) grid[voxelIndex(x, y, z)] = material;
  }
  return grid;
}

export interface VoxelScore {
  matched: number;
  missing: number;
  extra: number;
  wrongMaterial: number;
  targetCells: number;
  /** 0..1000 display score. */
  score: number;
  complete: boolean;
}

/**
 * Score a build against a blueprint. Exact cell+material matches earn,
 * extra blocks cost a little, wrong material in the right cell earns
 * half. Complete means every target cell matches exactly (extras are
 * allowed but still cost points, so a clean build scores highest).
 */
export function scoreVoxelBuild(grid: VoxelGrid, blueprint: VoxelBlueprint): VoxelScore {
  const target = blueprintGrid(blueprint);
  let matched = 0;
  let missing = 0;
  let extra = 0;
  let wrongMaterial = 0;
  for (let i = 0; i < target.length; i += 1) {
    const want = target[i];
    const got = grid[i] ?? null;
    if (want && got === want) matched += 1;
    else if (want && got) wrongMaterial += 1;
    else if (want) missing += 1;
    else if (got) extra += 1;
  }
  const targetCells = matched + missing + wrongMaterial;
  const raw = targetCells === 0 ? 0
    : ((matched + wrongMaterial * 0.5) / targetCells) * 1000 - extra * 15;
  return {
    matched, missing, extra, wrongMaterial, targetCells,
    score: Math.max(0, Math.min(1000, Math.round(raw))),
    complete: missing === 0 && wrongMaterial === 0 && targetCells > 0,
  };
}

// --- Session with undo + forged-safe serialisation ------------------------------

export interface VoxelSession {
  blueprintId: string;
  grid: VoxelGrid;
  history: VoxelGrid[];
  edits: number;
}

export function createVoxelSession(blueprintId: string): VoxelSession {
  const blueprint = VOXEL_BLUEPRINTS.find((b) => b.id === blueprintId) ?? VOXEL_BLUEPRINTS[0];
  return { blueprintId: blueprint.id, grid: emptyVoxelGrid(), history: [], edits: 0 };
}

export function applyVoxelEdit(session: VoxelSession, result: VoxelEditResult): VoxelSession {
  if (!result.ok) return session;
  return {
    ...session,
    grid: result.grid,
    history: [...session.history.slice(-49), session.grid],
    edits: session.edits + 1,
  };
}

export function undoVoxelEdit(session: VoxelSession): VoxelSession {
  const previous = session.history[session.history.length - 1];
  if (!previous) return session;
  return { ...session, grid: previous, history: session.history.slice(0, -1), edits: session.edits + 1 };
}

export function serializeVoxelGrid(grid: VoxelGrid): string {
  return grid.map((cell) => (cell ? VOXEL_MATERIALS.findIndex((m) => m.id === cell) + 1 : 0)).join('');
}

/** Forged-safe: wrong length / unknown digits sanitise to empty cells. */
export function deserializeVoxelGrid(text: unknown): VoxelGrid {
  const grid = emptyVoxelGrid();
  if (typeof text !== 'string' || text.length !== grid.length) return grid;
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 48;
    if (digit >= 1 && digit <= VOXEL_MATERIALS.length) grid[i] = VOXEL_MATERIALS[digit - 1].id;
  }
  // Enforce stock caps even for hand-edited saves.
  for (const material of VOXEL_MATERIALS) {
    let seen = 0;
    for (let i = 0; i < grid.length; i += 1) {
      if (grid[i] === material.id) {
        seen += 1;
        if (seen > material.stock) grid[i] = null;
      }
    }
  }
  return grid;
}

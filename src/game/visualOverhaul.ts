// Visual overhaul shared patterns — original, licence-safe, pure (no
// THREE, no DOM, no downloads). One design mirrored in the legacy 3D
// game (src/visual-overhaul.js, generated from this file's logic):
// character proportions/face/clothing/weapon sockets, building-kit
// placement at metre scale, PBR-ish material presets, lighting/shadow
// tiers, instancing/LOD density budgets, weather-front region spread,
// and post tiers with a mobile performance governor plan.
//
// Canon guardrails: domains are Wind/Water/Earth/Fire only. Dark is a
// Darkness-spirit REGION (Kael-only), never a selectable domain, and
// Cipher has no place in world dressing. The Sleeve sits on the LEFT
// forearm only; weapon sockets never move it.

export const VISUAL_OVERHAUL_VERSION = 1;

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const unit = (v: number | undefined): number => clamp(v ?? 0, 0, 1);
const round3 = (v: number): number => Math.round(v * 1000) / 1000;

// ---------------------------------------------------------------------
// Character proportions, face, clothing, weapon sockets
// ---------------------------------------------------------------------

/** Metre landmarks for a 1.70 m operative (legacy config scale; the
 *  Three.js rig is built at 1.68 m and reads the same ratios). Builders
 *  derive detail placement from these instead of scattered literals so
 *  face/clothing/socket placement cannot drift between games. */
export const CHARACTER_PROPORTIONS = Object.freeze({
  heightM: 1.7,
  headUnits: 6.5,
  headRadiusM: 0.132,
  landmarksM: Object.freeze({
    sole: 0, ankle: 0.09, knee: 0.46, hip: 0.86, waist: 0.98,
    chest: 1.22, shoulder: 1.4, chin: 1.47, eye: 1.58, crown: 1.7,
  }),
  widthsM: Object.freeze({
    shoulderSpan: 0.48, chest: 0.37, waist: 0.31, hip: 0.33,
    upperArm: 0.112, forearm: 0.1, thigh: 0.164, shin: 0.136,
  }),
  /** Sleeve canon: left forearm only, centred between elbow and wrist. */
  sleeve: Object.freeze({ side: 'left', centreFromShoulderM: 0.37, lengthM: 0.24 }),
});

/** Face layout in head-local metres (origin at head centre, +z facing,
 *  character's left is +x). Ported from the legacy fighter's richer
 *  face (eye white/iris/pupil, brows, nose, mouth, ears) so both games
 *  read as the same person at conversation distance. */
export const FACE_LAYOUT = Object.freeze({
  eye: Object.freeze({ x: 0.046, y: 0.016, z: 0.117, whiteR: 0.021, irisR: 0.011, pupilR: 0.0055 }),
  brow: Object.freeze({ x: 0.048, y: 0.056, z: 0.118, w: 0.052, h: 0.011, tilt: 0.1 }),
  nose: Object.freeze({ y: -0.012, z: 0.128, w: 0.026, h: 0.048, bridgeY: 0.026 }),
  mouth: Object.freeze({ y: -0.066, z: 0.121, w: 0.05, h: 0.009, lowerLipY: -0.082 }),
  ear: Object.freeze({ x: 0.124, y: -0.004, z: 0, r: 0.034 }),
  jaw: Object.freeze({ x: 0.052, y: -0.078, z: 0.07, r: 0.046 }),
  cheek: Object.freeze({ x: 0.068, y: -0.03, z: 0.096, r: 0.04 }),
});

/** Clothing layers outer-to-inner with the trim pieces each layer owns.
 *  Wardrobe recolour touches `jacket` only — never skin, never Sleeve. */
export const CLOTHING_LAYERS = Object.freeze([
  Object.freeze({ id: 'jacket', recolourable: true, trim: Object.freeze(['collar', 'zip', 'hem', 'cuffs', 'shoulder-pads', 'chest-pocket']) }),
  Object.freeze({ id: 'undershirt', recolourable: false, trim: Object.freeze(['neckline']) }),
  Object.freeze({ id: 'belt', recolourable: false, trim: Object.freeze(['buckle', 'pouches']) }),
  Object.freeze({ id: 'trousers', recolourable: false, trim: Object.freeze(['knee-pads', 'cargo-pockets', 'ankle-wraps']) }),
  Object.freeze({ id: 'boots', recolourable: false, trim: Object.freeze(['sole', 'toe-cap', 'laces']) }),
]);

export type WeaponSocketId =
  | 'right-hand' | 'left-hand' | 'back' | 'hip-left' | 'hip-right' | 'shoulder-left';

export interface WeaponSocket {
  id: WeaponSocketId;
  /** Parent landmark the builder attaches the socket group to. */
  parent: 'rightArm' | 'leftArm' | 'bodyGroup';
  position: readonly [number, number, number];
  rotation: readonly [number, number, number];
  /** Grip axis the weapon model is authored along. */
  gripAxis: '+y' | '+z';
}

/** Named weapon sockets, identical in both games. Hand sockets sit at
 *  the palm (0.52 m below the shoulder pivot); back/hip sockets carry
 *  sheathed weapons so swapping never pops a blade through the torso.
 *  The left forearm Sleeve is never a weapon socket. */
export const WEAPON_SOCKETS: Readonly<Record<WeaponSocketId, WeaponSocket>> = Object.freeze({
  'right-hand': Object.freeze({ id: 'right-hand', parent: 'rightArm', position: [0, -0.52, 0.02] as const, rotation: [0, 0, 0] as const, gripAxis: '+y' as const }),
  'left-hand': Object.freeze({ id: 'left-hand', parent: 'leftArm', position: [0, -0.52, 0.02] as const, rotation: [0, 0, 0] as const, gripAxis: '+y' as const }),
  back: Object.freeze({ id: 'back', parent: 'bodyGroup', position: [0.09, 1.24, -0.17] as const, rotation: [0.18, 0, -0.42] as const, gripAxis: '+y' as const }),
  'hip-left': Object.freeze({ id: 'hip-left', parent: 'bodyGroup', position: [0.21, 0.9, 0.02] as const, rotation: [0.12, 0, 0.24] as const, gripAxis: '+y' as const }),
  'hip-right': Object.freeze({ id: 'hip-right', parent: 'bodyGroup', position: [-0.21, 0.9, 0.02] as const, rotation: [0.12, 0, -0.24] as const, gripAxis: '+y' as const }),
  'shoulder-left': Object.freeze({ id: 'shoulder-left', parent: 'bodyGroup', position: [0.2, 1.38, -0.1] as const, rotation: [0, 0, -0.3] as const, gripAxis: '+y' as const }),
});

const WEAPON_HOME_SOCKET: Readonly<Record<string, WeaponSocketId>> = Object.freeze({
  katana: 'hip-left', bokken: 'hip-left', staff: 'back', 'bo-staff': 'back',
  'blunt-maul': 'back', gun: 'hip-right', pistol: 'hip-right',
  nunchucks: 'hip-right', dagger: 'hip-right', unarmed: 'right-hand',
});

/** Where a weapon rests when sheathed; unknown weapons rest in hand. */
export function socketForWeapon(weaponId: unknown): WeaponSocket {
  const key = typeof weaponId === 'string' ? weaponId.trim().toLowerCase() : '';
  return WEAPON_SOCKETS[WEAPON_HOME_SOCKET[key] ?? 'right-hand'];
}

// ---------------------------------------------------------------------
// PBR-ish material presets (procedural maps only; no downloaded assets)
// ---------------------------------------------------------------------

export interface MaterialPreset {
  roughness: number; metalness: number; envMapIntensity: number;
  normalStrength: number; flatShading: boolean;
}

/** One surface language for both games. Values are MeshStandardMaterial
 *  parameters; normal/roughness detail comes from the seeded procedural
 *  canvas maps, never from a downloaded texture. */
export const MATERIAL_PRESETS: Readonly<Record<string, MaterialPreset>> = Object.freeze({
  skin: Object.freeze({ roughness: 0.62, metalness: 0, envMapIntensity: 0.55, normalStrength: 0.15, flatShading: false }),
  hair: Object.freeze({ roughness: 0.92, metalness: 0, envMapIntensity: 0.35, normalStrength: 0.3, flatShading: false }),
  cloth: Object.freeze({ roughness: 0.86, metalness: 0.02, envMapIntensity: 0.5, normalStrength: 0.35, flatShading: false }),
  'cloth-worn': Object.freeze({ roughness: 0.95, metalness: 0, envMapIntensity: 0.4, normalStrength: 0.45, flatShading: true }),
  leather: Object.freeze({ roughness: 0.58, metalness: 0.05, envMapIntensity: 0.7, normalStrength: 0.3, flatShading: false }),
  boot: Object.freeze({ roughness: 0.46, metalness: 0.12, envMapIntensity: 0.8, normalStrength: 0.25, flatShading: false }),
  metal: Object.freeze({ roughness: 0.38, metalness: 0.82, envMapIntensity: 1.15, normalStrength: 0.2, flatShading: false }),
  'metal-worn': Object.freeze({ roughness: 0.55, metalness: 0.65, envMapIntensity: 0.9, normalStrength: 0.4, flatShading: true }),
  wood: Object.freeze({ roughness: 0.82, metalness: 0, envMapIntensity: 0.45, normalStrength: 0.5, flatShading: false }),
  'wood-dark': Object.freeze({ roughness: 0.88, metalness: 0, envMapIntensity: 0.4, normalStrength: 0.55, flatShading: false }),
  plaster: Object.freeze({ roughness: 0.94, metalness: 0, envMapIntensity: 0.35, normalStrength: 0.65, flatShading: false }),
  stone: Object.freeze({ roughness: 0.9, metalness: 0.02, envMapIntensity: 0.4, normalStrength: 0.8, flatShading: true }),
  roof: Object.freeze({ roughness: 0.78, metalness: 0.08, envMapIntensity: 0.55, normalStrength: 0.7, flatShading: false }),
  'glass-lit': Object.freeze({ roughness: 0.22, metalness: 0.1, envMapIntensity: 1.2, normalStrength: 0.05, flatShading: false }),
  foliage: Object.freeze({ roughness: 0.96, metalness: 0, envMapIntensity: 0.3, normalStrength: 0.4, flatShading: true }),
  ground: Object.freeze({ roughness: 0.97, metalness: 0, envMapIntensity: 0.3, normalStrength: 0.85, flatShading: false }),
});

export function materialPreset(id: unknown): MaterialPreset {
  return MATERIAL_PRESETS[typeof id === 'string' ? id : ''] ?? MATERIAL_PRESETS.cloth;
}

/** Spreadable MeshStandardMaterial parameters for a preset (the normal
 *  strength stays separate: three.js wants a Vector2 there, and only
 *  surfaces with a normal map should set it). */
export function materialParams(id: unknown): {
  roughness: number; metalness: number; envMapIntensity: number; flatShading: boolean;
} {
  const preset = materialPreset(id);
  return {
    roughness: preset.roughness, metalness: preset.metalness,
    envMapIntensity: preset.envMapIntensity, flatShading: preset.flatShading,
  };
}

// ---------------------------------------------------------------------
// Building kit: metre-scale trim placement plan
// ---------------------------------------------------------------------

export type KitRole = 'trim' | 'timber' | 'stone' | 'metal' | 'glass' | 'accent' | 'prop';
export type KitLod = 'far' | 'mid' | 'near';

export interface KitPiece {
  id: string; role: KitRole; lod: KitLod;
  /** Local metres: lx across, y up from floor, lz toward the door. */
  lx: number; y: number; lz: number;
  sx: number; sy: number; sz: number;
  /** Extra yaw for side walls (radians, added to building rotation). */
  rotY: number;
}

export interface BuildingKitSpec {
  width: number; depth: number; wallHeight: number;
  doorWidth: number; doorHeight: number;
  /** Front window centres (local lx) the kit frames; panes already exist. */
  windowXs?: readonly number[];
  windowY?: number; windowW?: number; windowH?: number;
  /** Add lit panes + frames on side/back walls (new windows). */
  sideWindows?: boolean;
  shutters?: boolean;
}

/** Standard human scale the kit is built against (door 0.9–1.6 m wide,
 *  sill at hip height, header above head height). */
export const BUILDING_KIT_SCALE = Object.freeze({
  doorMinW: 0.9, doorMaxW: 1.6, doorH: 2.05, sillY: 1.05, headerY: 2.25,
  trimDepth: 0.07, cornerBoardW: 0.16, fasciaH: 0.18, gutterR: 0.06,
});

/**
 * Trim/dressing plan for one building shell. Pure placement data: the
 * Three.js world instances these pieces in spatial chunks, the legacy
 * game renders them as batched boxes. No piece carries a collider and
 * nothing intrudes into the doorway corridor (|lx| < doorWidth/2 at
 * the front wall), so entry paths and swept checks are untouched.
 * Pieces are LOD-tagged: `far` reads at settlement distance (fascia,
 * corner boards, side panes), `near` is conversation detail (mullions,
 * handle plate, planter) the governor may shed first.
 */
export function buildingKitPlan(spec: BuildingKitSpec): KitPiece[] {
  const w = clamp(spec.width, 2.4, 14);
  const d = clamp(spec.depth, 2.2, 12);
  const h = clamp(spec.wallHeight, 2.2, 6);
  const doorW = clamp(spec.doorWidth, BUILDING_KIT_SCALE.doorMinW, BUILDING_KIT_SCALE.doorMaxW);
  const doorH = clamp(spec.doorHeight, 1.9, 2.6);
  const winY = spec.windowY ?? 1.62;
  const winW = spec.windowW ?? 0.7;
  const winH = spec.windowH ?? 0.8;
  const frontZ = d / 2;
  const pieces: KitPiece[] = [];
  const add = (id: string, role: KitRole, lod: KitLod,
    lx: number, y: number, lz: number, sx: number, sy: number, sz: number,
    rotY = 0): void => {
    pieces.push({
      id, role, lod, lx: round3(lx), y: round3(y), lz: round3(lz),
      sx: round3(sx), sy: round3(sy), sz: round3(sz), rotY: round3(rotY),
    });
  };

  // Foundation skirt + step nosing: grounds the shell on slopes.
  add('skirt-front', 'stone', 'far', 0, 0.16, frontZ + 0.05, w + 0.24, 0.32, 0.1);
  add('skirt-back', 'stone', 'far', 0, 0.16, -frontZ - 0.05, w + 0.24, 0.32, 0.1);
  for (const side of [-1, 1]) {
    add(`skirt-side-${side}`, 'stone', 'far', side * (w / 2 + 0.05), 0.16, 0, 0.1, 0.32, d + 0.24);
    // Corner boards: the silhouette edge that stops a box reading flat.
    for (const end of [-1, 1]) {
      add(`corner-${side}-${end}`, 'timber', 'far',
        side * (w / 2 + 0.02), h / 2, end * (frontZ + 0.02), 0.16, h, 0.16);
    }
    // Wall battens between corner and door/window rhythm.
    add(`batten-front-${side}`, 'timber', 'mid',
      side * (w / 2 - 0.55), h / 2, frontZ + 0.035, 0.09, h - 0.3, 0.07);
    add(`batten-back-${side}`, 'timber', 'mid',
      side * (w / 4), h / 2, -frontZ - 0.035, 0.09, h - 0.3, 0.07);
  }
  // Fascia + gutter line under the eaves, downpipes at the back corners.
  add('fascia-front', 'timber', 'far', 0, h - 0.02, frontZ + 0.14, w + 0.44, 0.18, 0.08);
  add('fascia-back', 'timber', 'far', 0, h - 0.02, -frontZ - 0.14, w + 0.44, 0.18, 0.08);
  for (const side of [-1, 1]) {
    add(`fascia-side-${side}`, 'timber', 'far', side * (w / 2 + 0.14), h - 0.02, 0, 0.08, 0.18, d + 0.44);
    add(`gutter-${side}`, 'metal', 'mid', side * (w / 2 + 0.2), h - 0.16, 0, 0.09, 0.09, d + 0.4);
    add(`downpipe-${side}`, 'metal', 'mid',
      side * (w / 2 + 0.2), (h - 0.16) / 2, -frontZ + 0.3, 0.07, h - 0.16, 0.07);
  }
  // Door frame: jambs clear of the corridor, header, threshold, plate.
  for (const side of [-1, 1]) {
    add(`door-jamb-${side}`, 'timber', 'mid',
      side * (doorW / 2 + 0.07), doorH / 2, frontZ + 0.04, 0.14, doorH + 0.1, 0.1);
  }
  add('door-header', 'timber', 'mid', 0, doorH + 0.09, frontZ + 0.04, doorW + 0.42, 0.18, 0.1);
  add('door-threshold', 'stone', 'near', 0, 0.035, frontZ + 0.18, doorW + 0.3, 0.07, 0.42);
  add('door-handle-plate', 'metal', 'near',
    doorW / 2 + 0.22, 1.02, frontZ + 0.1, 0.09, 0.26, 0.04);
  // Lantern bracket beside the door (prop anchor, emissive handled by host).
  add('lantern-bracket', 'metal', 'near', -(doorW / 2 + 0.34), 2.18, frontZ + 0.16, 0.05, 0.05, 0.34);
  add('lantern', 'accent', 'near', -(doorW / 2 + 0.34), 1.98, frontZ + 0.3, 0.16, 0.22, 0.16);

  const windowAssembly = (
    tag: string, cx: number, cz: number, rotY: number, withPane: boolean,
  ): void => {
    // Frame/mullion/sill in wall-local axes; rotY turns the assembly.
    const local = (ox: number, oz: number): [number, number] => [
      cx + ox * Math.cos(rotY) + oz * Math.sin(rotY),
      cz - ox * Math.sin(rotY) + oz * Math.cos(rotY),
    ];
    const piece = (id: string, role: KitRole, lod: KitLod,
      ox: number, y: number, oz: number, sx: number, sy: number, sz: number): void => {
      const [lx, lz] = local(ox, oz);
      add(`${tag}-${id}`, role, lod, lx, y, lz, sx, sy, sz, rotY);
    };
    if (withPane) piece('pane', 'glass', 'far', 0, winY, 0.03, winW, winH, 0.06);
    piece('frame-top', 'timber', 'mid', 0, winY + winH / 2 + 0.05, 0.05, winW + 0.2, 0.1, 0.09);
    piece('frame-bottom', 'timber', 'mid', 0, winY - winH / 2 - 0.05, 0.05, winW + 0.2, 0.1, 0.09);
    for (const side of [-1, 1]) {
      piece(`frame-side-${side}`, 'timber', 'mid',
        side * (winW / 2 + 0.05), winY, 0.05, 0.1, winH + 0.1, 0.09);
      if (spec.shutters !== false) {
        piece(`shutter-${side}`, 'accent', 'mid',
          side * (winW / 2 + 0.24), winY, 0.03, 0.26, winH + 0.04, 0.045);
      }
    }
    piece('mullion-v', 'timber', 'near', 0, winY, 0.07, 0.045, winH, 0.05);
    piece('mullion-h', 'timber', 'near', 0, winY, 0.07, winW, 0.045, 0.05);
    piece('sill', 'stone', 'mid', 0, winY - winH / 2 - 0.13, 0.1, winW + 0.34, 0.07, 0.2);
    piece('planter', 'prop', 'near', 0, winY - winH / 2 - 0.24, 0.14, winW * 0.8, 0.14, 0.18);
  };

  for (const [i, wx] of (spec.windowXs ?? [-w / 3, w / 3]).entries()) {
    windowAssembly(`window-front-${i}`, wx, frontZ, 0, false);
  }
  if (spec.sideWindows !== false) {
    // Yaw signs chosen so assembly +oz points OUT of each wall.
    windowAssembly('window-side-west', -w / 2, 0, -Math.PI / 2, true);
    windowAssembly('window-side-east', w / 2, 0, Math.PI / 2, true);
    windowAssembly('window-back', w / 4, -frontZ, Math.PI, true);
  }
  // Yard props anchored to the shell (host may instance or batch them).
  add('prop-crate', 'prop', 'near', w / 2 - 0.45, 0.26, frontZ + 0.55, 0.52, 0.52, 0.52);
  add('prop-barrel', 'prop', 'near', -(w / 2 - 0.4), 0.34, frontZ + 0.5, 0.46, 0.68, 0.46);
  add('sign-board', 'timber', 'mid', doorW / 2 + 0.62, 2.42, frontZ + 0.08, 0.72, 0.3, 0.05);
  return pieces;
}

// ---------------------------------------------------------------------
// Lighting / shadow tiers
// ---------------------------------------------------------------------

export type QualityName = 'performance' | 'balanced' | 'sharp' | 'cinematic';

export function normalizeQuality(name: unknown): QualityName {
  return name === 'performance' || name === 'sharp' || name === 'cinematic'
    ? name : 'balanced';
}

export interface ShadowTier {
  mapSize: number; extentM: number; bias: number; normalBias: number;
  radius: number; casters: 'hero' | 'near' | 'all'; contactOpacity: number;
}

/** Shadow budget per tier. Mobile and splitscreen step one tier down:
 *  a phone never pays cinematic shadow cost, and each splitscreen
 *  viewport keeps the same total shadow texels as single-player. */
export function shadowTierFor(
  quality: unknown,
  options: { mobile?: boolean; splitscreenPlayers?: number; softwareGl?: boolean } = {},
): ShadowTier {
  if (options.softwareGl) {
    return { mapSize: 0, extentM: 0, bias: 0, normalBias: 0, radius: 0, casters: 'hero', contactOpacity: 0.32 };
  }
  const order: QualityName[] = ['performance', 'balanced', 'sharp', 'cinematic'];
  let idx = order.indexOf(normalizeQuality(quality));
  if (options.mobile) idx = Math.max(0, idx - 1);
  if ((options.splitscreenPlayers ?? 1) > 1) idx = Math.max(0, idx - 1);
  const tiers: ShadowTier[] = [
    { mapSize: 512, extentM: 26, bias: -0.0006, normalBias: 0.03, radius: 1, casters: 'hero', contactOpacity: 0.3 },
    { mapSize: 1024, extentM: 34, bias: -0.0005, normalBias: 0.02, radius: 2, casters: 'near', contactOpacity: 0.26 },
    { mapSize: 2048, extentM: 42, bias: -0.0004, normalBias: 0.015, radius: 3, casters: 'all', contactOpacity: 0.22 },
    { mapSize: 2048, extentM: 52, bias: -0.00035, normalBias: 0.012, radius: 4, casters: 'all', contactOpacity: 0.2 },
  ];
  return { ...tiers[idx] };
}

// ---------------------------------------------------------------------
// Instancing / LOD density budgets
// ---------------------------------------------------------------------

export interface DensityBudget {
  scatterPerChunk: number; chunkSizeM: number; cullRadiusM: number;
  detailRadiusM: number; instanceCapPerDraw: number; npcDetailRadiusM: number;
}

export function densityBudgetFor(
  quality: unknown, options: { mobile?: boolean } = {},
): DensityBudget {
  const base: Record<QualityName, DensityBudget> = {
    performance: { scatterPerChunk: 260, chunkSizeM: 75, cullRadiusM: 55, detailRadiusM: 72, instanceCapPerDraw: 512, npcDetailRadiusM: 18 },
    balanced: { scatterPerChunk: 520, chunkSizeM: 75, cullRadiusM: 72, detailRadiusM: 96, instanceCapPerDraw: 1024, npcDetailRadiusM: 26 },
    sharp: { scatterPerChunk: 840, chunkSizeM: 60, cullRadiusM: 92, detailRadiusM: 124, instanceCapPerDraw: 2048, npcDetailRadiusM: 34 },
    cinematic: { scatterPerChunk: 1200, chunkSizeM: 60, cullRadiusM: 112, detailRadiusM: 156, instanceCapPerDraw: 4096, npcDetailRadiusM: 42 },
  };
  const budget = { ...base[normalizeQuality(quality)] };
  if (options.mobile) {
    budget.scatterPerChunk = Math.round(budget.scatterPerChunk * 0.55);
    budget.instanceCapPerDraw = Math.min(budget.instanceCapPerDraw, 1024);
    budget.npcDetailRadiusM = Math.round(budget.npcDetailRadiusM * 0.75);
  }
  return budget;
}

/** LOD band for a piece at a distance: far pieces (fascia, panes,
 *  scatter silhouettes) survive longest; near detail sheds first. */
export function lodVisibleAt(lod: KitLod, distanceM: number, quality: unknown): boolean {
  const budget = densityBudgetFor(quality);
  const limit = lod === 'far' ? budget.cullRadiusM * 1.6
    : lod === 'mid' ? budget.detailRadiusM : budget.detailRadiusM * 0.55;
  return Number.isFinite(distanceM) && distanceM <= limit;
}

/** Split an instance count into draw-sized chunks (never one giant
 *  buffer that defeats frustum/distance culling). */
export function instanceChunkPlan(count: number, quality: unknown): number[] {
  const cap = densityBudgetFor(quality).instanceCapPerDraw;
  const total = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  const chunks: number[] = [];
  for (let left = total; left > 0; left -= cap) chunks.push(Math.min(cap, left));
  return chunks;
}

// ---------------------------------------------------------------------
// Weather-front region spread
// ---------------------------------------------------------------------

export const WEATHER_REGIONS = Object.freeze(
  ['centre', 'wind', 'water', 'earth', 'fire', 'dark'] as const);
export type WeatherRegion = (typeof WEATHER_REGIONS)[number];

/** How each region flavours a passing front. Dark is a region only —
 *  it thickens fog, it is never a domain or a selectable weather. */
export const REGION_WEATHER_BIAS: Readonly<Record<WeatherRegion,
  { rain: number; fog: number; ash: number; leaves: number; snow: number }>> = Object.freeze({
  centre: Object.freeze({ rain: 1, fog: 1, ash: 0.6, leaves: 1, snow: 1 }),
  wind: Object.freeze({ rain: 0.85, fog: 0.7, ash: 0.5, leaves: 1.6, snow: 0.9 }),
  water: Object.freeze({ rain: 1.35, fog: 1.25, ash: 0.35, leaves: 0.8, snow: 0.8 }),
  earth: Object.freeze({ rain: 0.9, fog: 1.1, ash: 0.8, leaves: 1.1, snow: 1 }),
  fire: Object.freeze({ rain: 0.45, fog: 0.8, ash: 1.7, leaves: 0.3, snow: 0.25 }),
  dark: Object.freeze({ rain: 0.8, fog: 1.6, ash: 1.2, leaves: 0.5, snow: 0.7 }),
});

export function normalizeWeatherRegion(region: unknown): WeatherRegion {
  const key = typeof region === 'string'
    ? region.trim().toLowerCase().replace(/^region-/, '').replace(/-region$/, '')
    : '';
  return (WEATHER_REGIONS as readonly string[]).includes(key)
    ? key as WeatherRegion : 'centre';
}

/** Ring distance on Blueprint A: centre touches every spoke, spokes
 *  touch centre and their two neighbours, opposite spokes are far. */
export function regionRingDistance(a: unknown, b: unknown): number {
  const from = normalizeWeatherRegion(a);
  const to = normalizeWeatherRegion(b);
  if (from === to) return 0;
  if (from === 'centre' || to === 'centre') return 1;
  const spokes = ['wind', 'water', 'earth', 'fire', 'dark'];
  const gap = Math.abs(spokes.indexOf(from) - spokes.indexOf(to));
  return Math.min(gap, spokes.length - gap) + 1;
}

export interface WeatherSpreadEntry {
  region: WeatherRegion; arrival: number; intensity: number; arrived: boolean;
}

/**
 * A front starts in `origin` and spreads ring by ring: progress 0..1
 * over the front's travel time, each ring arriving later and slightly
 * weaker. The player therefore walks INTO weather (rain already over
 * Water while Fire is still clear) instead of the whole disc flipping
 * at once. Deterministic and presentation-only.
 */
export function weatherSpreadPlan(
  origin: unknown, progress: number,
): WeatherSpreadEntry[] {
  const from = normalizeWeatherRegion(origin);
  const p = unit(progress);
  return WEATHER_REGIONS.map((region) => {
    const ring = regionRingDistance(from, region);
    const arrival = ring * 0.22;
    const local = clamp((p - arrival) / 0.3, 0, 1);
    const eased = local * local * (3 - 2 * local);
    return {
      region, arrival: round3(arrival),
      intensity: round3(eased * (1 - ring * 0.09)),
      arrived: p >= arrival,
    };
  });
}

export interface RegionWeather {
  kind: string; intensity: number; arrived: boolean;
  channels: { rain: number; fog: number; ash: number; leaves: number; snow: number };
}

const KIND_CHANNELS: Readonly<Record<string,
  { rain: number; fog: number; ash: number; leaves: number; snow: number }>> = Object.freeze({
  clear: Object.freeze({ rain: 0, fog: 0, ash: 0, leaves: 0.1, snow: 0 }),
  overcast: Object.freeze({ rain: 0, fog: 0.12, ash: 0, leaves: 0.14, snow: 0 }),
  rain: Object.freeze({ rain: 0.72, fog: 0.22, ash: 0, leaves: 0.05, snow: 0 }),
  storm: Object.freeze({ rain: 1, fog: 0.38, ash: 0, leaves: 0.3, snow: 0 }),
  fog: Object.freeze({ rain: 0, fog: 0.82, ash: 0, leaves: 0.04, snow: 0 }),
  snow: Object.freeze({ rain: 0, fog: 0.3, ash: 0, leaves: 0, snow: 0.85 }),
  ashfall: Object.freeze({ rain: 0, fog: 0.34, ash: 0.85, leaves: 0.02, snow: 0 }),
  'ash-storm': Object.freeze({ rain: 0, fog: 0.4, ash: 1, leaves: 0.05, snow: 0 }),
  petal: Object.freeze({ rain: 0, fog: 0.05, ash: 0, leaves: 0.85, snow: 0 }),
});

/**
 * Effective weather in one region during a front: before arrival the
 * region keeps the previous kind; after arrival it takes the new kind
 * scaled by spread intensity and the region bias (rain thins over
 * Fire, fog thickens in the Dark region, petals ride the Wind spoke).
 */
export function regionWeatherAt(options: {
  previousKind: string; nextKind: string; origin: unknown;
  region: unknown; progress: number;
}): RegionWeather {
  const region = normalizeWeatherRegion(options.region);
  const entry = weatherSpreadPlan(options.origin, options.progress)
    .find((row) => row.region === region) as WeatherSpreadEntry;
  const kind = entry.arrived && entry.intensity > 0.04
    ? options.nextKind : options.previousKind;
  const base = KIND_CHANNELS[kind] ?? KIND_CHANNELS.clear;
  const bias = REGION_WEATHER_BIAS[region];
  const scale = kind === options.nextKind ? Math.max(entry.intensity, 0.04) : 1;
  const channel = (value: number, biasValue: number): number =>
    round3(clamp(value * biasValue * scale, 0, 1));
  return {
    kind, intensity: entry.intensity, arrived: entry.arrived,
    channels: {
      rain: channel(base.rain, bias.rain), fog: channel(base.fog, bias.fog),
      ash: channel(base.ash, bias.ash), leaves: channel(base.leaves, bias.leaves),
      snow: channel(base.snow, bias.snow),
    },
  };
}

// ---------------------------------------------------------------------
// Post tiers + mobile performance governor
// ---------------------------------------------------------------------

export interface PostTier {
  post: boolean; bloom: boolean; bloomStrength: number; bloomRadius: number;
  bloomThreshold: number; saturation: number; contrast: number;
  vignette: number; grain: number; samples: number;
  cameraFar: number; detailDistance: number;
}

/** Canonical post tiers (the Three.js GRAPHICS_PROFILES source). The
 *  legacy game has no composer, so it consumes the same tiers as a
 *  budget (detail distance, grain/vignette overlay strength, samples
 *  forced to 0) instead of inventing a second scale. */
export const POST_TIERS: Readonly<Record<QualityName, PostTier>> = Object.freeze({
  performance: Object.freeze({ post: false, bloom: false, bloomStrength: 0, bloomRadius: 0, bloomThreshold: 1, saturation: 1, contrast: 1, vignette: 0, grain: 0, samples: 0, cameraFar: 240, detailDistance: 72 }),
  balanced: Object.freeze({ post: true, bloom: true, bloomStrength: 0.22, bloomRadius: 0.5, bloomThreshold: 0.86, saturation: 1.08, contrast: 1.04, vignette: 0.16, grain: 0.012, samples: 0, cameraFar: 290, detailDistance: 96 }),
  sharp: Object.freeze({ post: true, bloom: true, bloomStrength: 0.32, bloomRadius: 0.58, bloomThreshold: 0.82, saturation: 1.12, contrast: 1.06, vignette: 0.2, grain: 0.016, samples: 4, cameraFar: 340, detailDistance: 124 }),
  cinematic: Object.freeze({ post: true, bloom: true, bloomStrength: 0.42, bloomRadius: 0.68, bloomThreshold: 0.78, saturation: 1.16, contrast: 1.08, vignette: 0.24, grain: 0.02, samples: 4, cameraFar: 400, detailDistance: 156 }),
});

export function postTierFor(quality: unknown): PostTier {
  return { ...POST_TIERS[normalizeQuality(quality)] };
}

/** Fixed shed order: cheapest visual loss first, resolution last-but-one,
 *  detail distance only when everything else is already shed. */
export const GOVERNOR_SHED_ORDER = Object.freeze(
  ['grain', 'bloom', 'render-scale', 'shadow-map', 'detail-distance'] as const);

export interface MobileGovernorPlan {
  quality: QualityName; post: boolean; bloom: boolean; grain: number;
  samples: number; pixelRatioCap: number; shadowMapSize: number;
  detailDistance: number; scatterScale: number; shed: string[];
}

/**
 * One governor decision from device + frame evidence. Mobile forces
 * MSAA samples off (tile GPUs pay full-screen for them), battery-saver
 * and thermal pressure shed bloom/grain before resolution, and the
 * frame governor's scale sheds in GOVERNOR_SHED_ORDER. Reduced motion
 * always kills grain. Nothing here raises quality above the tier.
 */
export function mobileGovernorPlan(options: {
  quality?: unknown; governorScale?: number; mobile?: boolean;
  batterySaver?: boolean; thermal?: 'nominal' | 'warm' | 'hot';
  reducedMotion?: boolean; softwareGl?: boolean; splitscreenPlayers?: number;
} = {}): MobileGovernorPlan {
  const quality = normalizeQuality(options.quality);
  const tier = postTierFor(quality);
  const scale = clamp(options.governorScale ?? 1, 0.4, 1);
  const shed: string[] = [];
  let { post, bloom, grain, samples } = tier;
  let detailDistance = tier.detailDistance;
  let scatterScale = 1;
  if (options.softwareGl || quality === 'performance') {
    post = false; bloom = false; grain = 0; samples = 0;
  }
  if (options.mobile && samples > 0) { samples = 0; shed.push('msaa-samples'); }
  if (options.reducedMotion && grain > 0) { grain = 0; shed.push('grain'); }
  const pressure = (options.batterySaver ? 1 : 0)
    + (options.thermal === 'hot' ? 2 : options.thermal === 'warm' ? 1 : 0);
  if (pressure >= 1 && grain > 0) { grain = 0; if (!shed.includes('grain')) shed.push('grain'); }
  if (pressure >= 2 && bloom) { bloom = false; shed.push('bloom'); }
  if (scale < 0.92 && grain > 0) { grain = 0; if (!shed.includes('grain')) shed.push('grain'); }
  const bloomFloor = quality === 'cinematic' ? 0.62 : quality === 'sharp' ? 0.72 : 0.82;
  if (bloom && scale < bloomFloor) { bloom = false; shed.push('bloom'); }
  if (scale < 0.7) shed.push('render-scale');
  const shadow = shadowTierFor(quality, {
    mobile: options.mobile, splitscreenPlayers: options.splitscreenPlayers,
    softwareGl: options.softwareGl,
  });
  let shadowMapSize = shadow.mapSize;
  if (scale < 0.6 && shadowMapSize > 512) { shadowMapSize = 512; shed.push('shadow-map'); }
  if (scale < 0.55) {
    detailDistance = Math.round(detailDistance * 0.7);
    scatterScale = 0.55;
    shed.push('detail-distance');
  }
  const pixelRatioCap = quality === 'performance' ? 1
    : quality === 'balanced' ? 1.5 : 2;
  return {
    quality, post, bloom, grain, samples,
    pixelRatioCap: options.mobile ? Math.min(pixelRatioCap, 1.5) : pixelRatioCap,
    shadowMapSize, detailDistance, scatterScale,
    shed: [...new Set(shed)],
  };
}

// ---------------------------------------------------------------------
// Self-check
// ---------------------------------------------------------------------

/** Structural invariants; empty array means the shared design holds. */
export function validateVisualOverhaul(): string[] {
  const problems: string[] = [];
  const lm = CHARACTER_PROPORTIONS.landmarksM;
  if (!(lm.sole < lm.knee && lm.knee < lm.hip && lm.hip < lm.shoulder
    && lm.shoulder < lm.eye && lm.eye < lm.crown)) {
    problems.push('character landmarks out of order');
  }
  if (CHARACTER_PROPORTIONS.sleeve.side !== 'left') {
    problems.push('Sleeve must stay on the left forearm');
  }
  for (const socket of Object.values(WEAPON_SOCKETS)) {
    if (socket.parent === 'leftArm' && socket.id !== 'left-hand') {
      problems.push(`${socket.id}: left arm carries the Sleeve, not a sheath`);
    }
  }
  if (socketForWeapon('katana').id !== 'hip-left') problems.push('katana home socket drifted');
  const plan = buildingKitPlan({
    width: 4.2, depth: 3.8, wallHeight: 2.9, doorWidth: 1.4, doorHeight: 2.2,
  });
  if (plan.length < 40) problems.push(`building kit too thin: ${plan.length} pieces`);
  for (const piece of plan) {
    const inCorridor = Math.abs(piece.lx) < 0.7 && piece.lz > 1.9 - 0.3
      && piece.y < 2.2 && !piece.id.startsWith('door-')
      && piece.id !== 'skirt-front' && piece.id !== 'fascia-front';
    if (inCorridor) problems.push(`${piece.id} intrudes into the doorway corridor`);
    if (piece.sx <= 0 || piece.sy <= 0 || piece.sz <= 0) {
      problems.push(`${piece.id} has non-positive size`);
    }
  }
  for (const role of ['trim', 'timber', 'stone', 'metal', 'glass', 'accent', 'prop'] as KitRole[]) {
    if (role !== 'trim' && !plan.some((piece) => piece.role === role)) {
      problems.push(`building kit missing role ${role}`);
    }
  }
  const spread = weatherSpreadPlan('water', 0.3);
  const water = spread.find((row) => row.region === 'water');
  const fire = spread.find((row) => row.region === 'fire');
  if (!water?.arrived || fire?.arrived) problems.push('weather front must spread ring by ring');
  const full = weatherSpreadPlan('centre', 1);
  if (!full.every((row) => row.arrived && row.intensity > 0.6)) {
    problems.push('front must cover the whole disc at progress 1');
  }
  if (regionWeatherAt({
    previousKind: 'clear', nextKind: 'rain', origin: 'water', region: 'fire', progress: 0.2,
  }).kind !== 'clear') problems.push('unreached region must keep previous weather');
  const mobile = mobileGovernorPlan({ quality: 'cinematic', mobile: true, governorScale: 1 });
  if (mobile.samples !== 0) problems.push('mobile must force MSAA samples off');
  if (mobileGovernorPlan({ quality: 'balanced', governorScale: 0.5 }).bloom) {
    problems.push('governor must shed bloom before crushing resolution');
  }
  if (shadowTierFor('cinematic', { mobile: true }).extentM
    >= shadowTierFor('cinematic').extentM) {
    problems.push('mobile shadow tier must step down');
  }
  if (instanceChunkPlan(3000, 'balanced').some((n) => n > 1024)) {
    problems.push('instance chunks exceed the per-draw cap');
  }
  return problems;
}

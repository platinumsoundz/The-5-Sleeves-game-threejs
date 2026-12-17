// Original graphics reference patterns for The 5 Sleeves (Three.js).
//
// Platinum asked for the named engines/games/asset libraries to be used as
// *references*. This module reimplements only generic, well-known patterns
// in original code: a PBR preset registry with empty CC0 texture slots,
// domain/time lighting rigs, a post-chain cost budget, and an animation
// blend-state helper. No code, names, scenes or assets are copied from any
// reference, and no binary is downloaded or bundled here. See
// THIRD_PARTY_NOTICES.md for the licence record.
//
// Canon: Blueprint A regions are centre + Wind/Water/Earth/Fire spokes and
// the Dark *region*. Dark is Kael-only and is never a selectable domain;
// the dark-region preset/rig below are environment dressing only.

import type { QualityProfileName } from './performanceProfiles';

export type ReferenceLicence = 'Apache-2.0' | 'MIT' | 'Apache-2.0/MIT' | 'CC0-1.0';

export interface GraphicsReference {
  id: string;
  name: string;
  licence: ReferenceLicence;
  /** Generic pattern learned from it, reimplemented originally here. */
  pattern: string;
  /** Hard boundary that keeps this reference-only. */
  boundary: string;
}

export const GRAPHICS_REFERENCES: readonly GraphicsReference[] = Object.freeze([
  Object.freeze({ id: 'babylonjs', name: 'Babylon.js', licence: 'Apache-2.0',
    pattern: 'PBR material parameters and image-based-lighting intensity as data',
    boundary: 'pattern only; no engine code or shaders copied' }),
  Object.freeze({ id: 'godot', name: 'Godot', licence: 'MIT',
    pattern: 'environment/lighting presets and animation blend trees as data',
    boundary: 'pattern only; no engine code, scenes or nodes copied' }),
  Object.freeze({ id: 'o3de', name: 'O3DE', licence: 'Apache-2.0/MIT',
    pattern: 'quality-tiered post chain with an explicit per-pass budget',
    boundary: 'pattern only; no engine code, gems or assets copied' }),
  Object.freeze({ id: 'unsung-vale', name: 'Unsung Vale', licence: 'MIT',
    pattern: 'small readable lighting rigs per place and time of day',
    boundary: 'pattern only; no code, art, names or world copied' }),
  Object.freeze({ id: 'meridian', name: 'Meridian', licence: 'MIT',
    pattern: 'locomotion blend weights driven by speed thresholds',
    boundary: 'pattern only; no code, art, names or world copied' }),
  Object.freeze({ id: 'bunker', name: 'Bunker', licence: 'MIT',
    pattern: 'shed post effects in a fixed order under a mobile budget',
    boundary: 'pattern only; no code, art, names or world copied' }),
  Object.freeze({ id: 'siege', name: 'Siege', licence: 'MIT',
    pattern: 'interrupt states (hurt/attack) overriding locomotion blends',
    boundary: 'pattern only; no code, art, names or world copied' }),
  Object.freeze({ id: 'kenney', name: 'Kenney', licence: 'CC0-1.0',
    pattern: 'flat-shaded low-poly surfaces with restrained roughness',
    boundary: 'no assets bundled; any future file needs its own intake record' }),
  Object.freeze({ id: 'kaykit', name: 'KayKit', licence: 'CC0-1.0',
    pattern: 'stylised character cloth/metal PBR separation',
    boundary: 'no assets bundled; any future file needs its own intake record' }),
  Object.freeze({ id: 'poly-haven', name: 'Poly Haven', licence: 'CC0-1.0',
    pattern: 'albedo/normal/roughness/AO texture-slot layout at 1K maximum',
    boundary: 'slots stay empty here; no texture binary downloaded' }),
  Object.freeze({ id: 'ambientcg', name: 'ambientCG', licence: 'CC0-1.0',
    pattern: 'tileable PBR slot layout with repeat and colour-space rules',
    boundary: 'slots stay empty here; no texture binary downloaded' }),
  Object.freeze({ id: 'quaternius', name: 'Quaternius', licence: 'CC0-1.0',
    pattern: 'baked character animation clips blended by state weight',
    boundary: 'baked clips only; raw Universal Animation Library files never ship' }),
]);

const clamp = (value: number, lo: number, hi: number): number =>
  Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : lo;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

// --- Asset intake gate -------------------------------------------------------

export interface ReferenceAssetCandidate {
  sourceId: string;
  licence: string;
  kind: 'code-pattern' | 'texture' | 'model' | 'animation' | 'audio';
  /** True when an actual binary file would be added to the repo. */
  addsBinary?: boolean;
  /** Quaternius/UAL: true only for a clip baked into an approved model. */
  bakedIntoModel?: boolean;
  /** True for a raw Universal Animation Library source file. */
  rawAnimationLibrary?: boolean;
  /** Owner-recorded provenance (URL + licence snapshot) for a binary. */
  provenanceRecorded?: boolean;
}

export interface IntakeVerdict {
  allowed: boolean;
  reasons: readonly string[];
}

/**
 * Gate for anything inspired by a reference. Patterns are always fine;
 * binaries need a known CC0 source plus recorded provenance, and raw
 * animation-library files are refused unconditionally.
 */
export function evaluateReferenceAsset(
  candidate: ReferenceAssetCandidate,
): IntakeVerdict {
  const reasons: string[] = [];
  const reference = GRAPHICS_REFERENCES.find((r) => r.id === candidate.sourceId);
  if (!reference) reasons.push(`unknown reference source: ${candidate.sourceId}`);
  if (reference && candidate.licence !== reference.licence) {
    reasons.push(`licence mismatch for ${reference.name}: declared `
      + `${candidate.licence}, recorded ${reference.licence}`);
  }
  if (/GPL|AGPL|proprietary|unknown/i.test(candidate.licence)) {
    reasons.push('copyleft/proprietary/unknown licences are not accepted here');
  }
  if (candidate.rawAnimationLibrary) {
    reasons.push('raw Universal Animation Library files never ship; baked clips only');
  }
  if (candidate.sourceId === 'quaternius' && candidate.kind === 'animation'
    && candidate.addsBinary && !candidate.bakedIntoModel) {
    reasons.push('Quaternius animation must be baked into an approved model');
  }
  if (candidate.addsBinary && reference && reference.licence !== 'CC0-1.0') {
    reasons.push('only CC0 references may contribute binaries, and only with provenance');
  }
  if (candidate.addsBinary && !candidate.provenanceRecorded) {
    reasons.push('binary needs recorded provenance before it can be added');
  }
  return Object.freeze({ allowed: reasons.length === 0, reasons: Object.freeze(reasons) });
}

// --- PBR material preset registry -------------------------------------------

export type PbrTextureSlotId = 'albedo' | 'normal' | 'roughness' | 'ao';

export interface PbrTextureSlot {
  /** Empty CC0 slot: a future owner-approved file may fill it; today the
   *  procedural fallback (or flat colour) is what actually renders. */
  state: 'cc0-slot-empty' | 'procedural';
  maxSize: number;
  colorSpace: 'srgb' | 'linear';
  repeat: number;
}

/** Original procedural surface descriptor, generated in code as data:
 *  the pattern/scale/contrast a future in-repo procedural texture (or a
 *  normal/bump derivation) must follow. Descriptor only -- no texture
 *  binary, no external asset, no invented provenance. */
export type PbrProceduralPattern = 'none' | 'grain' | 'planks' | 'brick'
  | 'stone' | 'weave' | 'brushed' | 'crystal' | 'canopy';
export interface PbrProceduralDescriptor {
  pattern: PbrProceduralPattern;
  /** Pattern repeats across the surface, 0.25..64. */
  scale: number;
  /** Pattern strength 0..1 (0 = flat colour only). */
  contrast: number;
}
export const PBR_PROCEDURAL_PATTERNS: readonly PbrProceduralPattern[] =
  Object.freeze(['none', 'grain', 'planks', 'brick', 'stone', 'weave',
    'brushed', 'crystal', 'canopy']);

export interface PbrPreset {
  id: string;
  label: string;
  color: number;
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  emissive: number;
  emissiveIntensity: number;
  flatShading: boolean;
  /** Normal-map strength for a future loader (no normalMap ships today,
   *  so this is descriptor data, never spread into a material). */
  normalScale: number;
  /** Bump strength; 0 matches the THREE default and ships as-is. */
  bumpScale: number;
  procedural: Readonly<PbrProceduralDescriptor>;
  slots: Readonly<Record<PbrTextureSlotId, Readonly<PbrTextureSlot>>>;
}

const slot = (
  state: PbrTextureSlot['state'], colorSpace: PbrTextureSlot['colorSpace'], repeat = 1,
): Readonly<PbrTextureSlot> => Object.freeze({ state, maxSize: 1024, colorSpace, repeat });

const preset = (p: Omit<PbrPreset, 'slots' | 'normalScale' | 'bumpScale' | 'procedural'>
  & { repeat?: number; normalScale?: number; bumpScale?: number;
      procedural?: PbrProceduralDescriptor }): Readonly<PbrPreset> => {
  const { repeat = 1, normalScale = 0.6, bumpScale = 0,
    procedural = { pattern: 'grain' as const, scale: 4, contrast: 0.15 },
    ...rest } = p;
  return Object.freeze({
    ...rest, normalScale, bumpScale,
    procedural: Object.freeze({ ...procedural }),
    slots: Object.freeze({
      albedo: slot('cc0-slot-empty', 'srgb', repeat),
      normal: slot('cc0-slot-empty', 'linear', repeat),
      roughness: slot('cc0-slot-empty', 'linear', repeat),
      ao: slot('cc0-slot-empty', 'linear', repeat),
    }),
  });
};

export const PBR_PRESETS: Readonly<Record<string, Readonly<PbrPreset>>> = Object.freeze({
  'terrain-grass': preset({ id: 'terrain-grass', label: 'Terrain grass/soil',
    color: 0xffffff, roughness: 0.94, metalness: 0, envMapIntensity: 0.35,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 52 }),
  'road-asphalt': preset({ id: 'road-asphalt', label: 'Spoke road asphalt',
    color: 0xb8bcc4, roughness: 0.93, metalness: 0, envMapIntensity: 0.3,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 8 }),
  'centre-stone': preset({ id: 'centre-stone', label: 'Centre plaza stone',
    color: 0x475569, roughness: 0.78, metalness: 0.12, envMapIntensity: 0.55,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 4 }),
  'wind-timber': preset({ id: 'wind-timber', label: 'Wind spoke timber',
    color: 0x8a6844, roughness: 0.82, metalness: 0, envMapIntensity: 0.4,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: true, repeat: 2 }),
  'water-rock': preset({ id: 'water-rock', label: 'Water spoke wet rock',
    color: 0x4b6472, roughness: 0.48, metalness: 0.05, envMapIntensity: 0.8,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: true, repeat: 3 }),
  'earth-clay': preset({ id: 'earth-clay', label: 'Earth spoke clay/brick',
    color: 0x9a6a48, roughness: 0.9, metalness: 0, envMapIntensity: 0.35,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: true, repeat: 3 }),
  'fire-basalt': preset({ id: 'fire-basalt', label: 'Fire spoke basalt',
    color: 0x2b2320, roughness: 0.62, metalness: 0.08, envMapIntensity: 0.6,
    emissive: 0x7c2d12, emissiveIntensity: 0.18, flatShading: true, repeat: 3 }),
  // Environment dressing for the Dark region only. Dark itself is the
  // spirit-AI bonded to Kael; this preset grants no domain or ability.
  'dark-region-obsidian': preset({ id: 'dark-region-obsidian',
    label: 'Dark region obsidian (environment only, Dark is Kael-only)',
    color: 0x171114, roughness: 0.38, metalness: 0.25, envMapIntensity: 0.7,
    emissive: 0x450a0a, emissiveIntensity: 0.22, flatShading: true, repeat: 3 }),
  'sleeve-metal': preset({ id: 'sleeve-metal', label: 'Sleeve device metal',
    color: 0x9fb4c7, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.1,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false }),
  'operative-cloth': preset({ id: 'operative-cloth', label: 'Operative cloth',
    color: 0x5b6b7d, roughness: 0.88, metalness: 0, envMapIntensity: 0.45,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 2,
    procedural: { pattern: 'weave', scale: 12, contrast: 0.2 } }),
  // --- Round 28 expansion: surfaces the world actually builds. Colour/
  // roughness/metalness/emissive match the literals they replace at each
  // creation site; envMapIntensity (and crystal flatShading) are the
  // registry's deliberate PBR enrichment, so a slight visual shift is
  // expected and tuning by eye on device is still owed.
  'world-generic': preset({ id: 'world-generic',
    label: 'Blueprint world generic (mat() defaults)',
    color: 0xffffff, roughness: 0.85, metalness: 0.05, envMapIntensity: 1,
    emissive: 0x000000, emissiveIntensity: 1, flatShading: false }),
  'tower-stone': preset({ id: 'tower-stone', label: 'Tower shaft stone/metal',
    color: 0x374151, roughness: 0.55, metalness: 0.3, envMapIntensity: 0.7,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 3,
    normalScale: 0.8, procedural: { pattern: 'stone', scale: 6, contrast: 0.35 } }),
  'tower-crystal': preset({ id: 'tower-crystal', label: 'Tower crown crystal',
    color: 0xffffff, roughness: 0.2, metalness: 0.05, envMapIntensity: 1.2,
    emissive: 0x000000, emissiveIntensity: 1.35, flatShading: true,
    normalScale: 0.3, procedural: { pattern: 'crystal', scale: 2, contrast: 0.4 } }),
  'foliage-canopy': preset({ id: 'foliage-canopy', label: 'Instanced tree canopy',
    color: 0xffffff, roughness: 0.92, metalness: 0, envMapIntensity: 0.35,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: true, repeat: 2,
    procedural: { pattern: 'canopy', scale: 8, contrast: 0.45 } }),
  'lit-window': preset({ id: 'lit-window', label: 'Lit window slit',
    color: 0xfde68a, roughness: 0.6, metalness: 0, envMapIntensity: 0.5,
    emissive: 0xd9a441, emissiveIntensity: 0.9, flatShading: false,
    procedural: { pattern: 'none', scale: 1, contrast: 0 } }),
  'safe-ring': preset({ id: 'safe-ring', label: 'Safe-zone ground ring',
    color: 0x22c55e, roughness: 0.85, metalness: 0.05, envMapIntensity: 0.6,
    emissive: 0x16a34a, emissiveIntensity: 0.85, flatShading: false,
    procedural: { pattern: 'none', scale: 1, contrast: 0 } }),
  'shore-foam': preset({ id: 'shore-foam', label: 'Shore foam band',
    color: 0xe8f6ff, roughness: 0.85, metalness: 0.05, envMapIntensity: 0.7,
    emissive: 0x9fd8e8, emissiveIntensity: 0.4, flatShading: false,
    procedural: { pattern: 'grain', scale: 16, contrast: 0.3 } }),
  'interior-wall': preset({ id: 'interior-wall', label: 'Interior wall (palette colour)',
    color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: 0.4,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 3,
    procedural: { pattern: 'brick', scale: 5, contrast: 0.22 } }),
  'interior-floor': preset({ id: 'interior-floor', label: 'Interior floor slab (palette colour)',
    color: 0xffffff, roughness: 0.85, metalness: 0, envMapIntensity: 0.45,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 4,
    procedural: { pattern: 'planks', scale: 6, contrast: 0.28 } }),
  'interior-trim': preset({ id: 'interior-trim', label: 'Interior circuit trim (palette colour)',
    color: 0xffffff, roughness: 0.5, metalness: 0.2, envMapIntensity: 0.8,
    emissive: 0xffffff, emissiveIntensity: 0.55, flatShading: false,
    procedural: { pattern: 'brushed', scale: 8, contrast: 0.18 } }),
  'roof-beam': preset({ id: 'roof-beam', label: 'Interior roof beam timber',
    color: 0x4a3225, roughness: 0.9, metalness: 0, envMapIntensity: 0.35,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 2,
    procedural: { pattern: 'planks', scale: 3, contrast: 0.3 } }),
  'banner-cloth': preset({ id: 'banner-cloth', label: 'Domain banner cloth (colour per banner)',
    color: 0xffffff, roughness: 0.8, metalness: 0, envMapIntensity: 0.45,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 2,
    procedural: { pattern: 'weave', scale: 10, contrast: 0.18 } }),
  'training-pad-wood': preset({ id: 'training-pad-wood', label: 'Training pad wood',
    color: 0x78350f, roughness: 0.7, metalness: 0, envMapIntensity: 0.45,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 2,
    procedural: { pattern: 'planks', scale: 4, contrast: 0.32 } }),
  'spire-metal': preset({ id: 'spire-metal', label: 'Sector spire metal',
    color: 0x1e293b, roughness: 0.4, metalness: 0.65, envMapIntensity: 0.9,
    emissive: 0x000000, emissiveIntensity: 0, flatShading: false, repeat: 2,
    normalScale: 0.4, procedural: { pattern: 'brushed', scale: 10, contrast: 0.2 } }),
  // Spirit convergence dressing descriptor (pale violet-white, matching
  // the Spirit rim/motes; environment only, Spirit is never selectable).
  'spirit-convergence-stone': preset({ id: 'spirit-convergence-stone',
    label: 'Spirit convergence stone (environment only, never selectable)',
    color: 0xe9d5ff, roughness: 0.42, metalness: 0.18, envMapIntensity: 0.9,
    emissive: 0x7e22ce, emissiveIntensity: 0.18, flatShading: true, repeat: 3,
    normalScale: 0.5, procedural: { pattern: 'crystal', scale: 4, contrast: 0.3 } }),
});

export interface PbrPresetVerdict {
  valid: boolean;
  reasons: readonly string[];
}

const isHexColor = (v: unknown): boolean =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 0xffffff;
const inRange = (v: unknown, lo: number, hi: number): boolean =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Fail-closed descriptor validation: anything out of range, non-finite,
 *  mis-slotted or carrying a filled texture slot without the intake gate
 *  is invalid, and resolvePbrPreset falls back instead of rendering it. */
export function validatePbrPreset(candidate: unknown): PbrPresetVerdict {
  const reasons: string[] = [];
  if (!candidate || typeof candidate !== 'object') {
    return Object.freeze({ valid: false, reasons: Object.freeze(['preset is not an object']) });
  }
  const p = candidate as Partial<PbrPreset>;
  if (typeof p.id !== 'string' || !p.id) reasons.push('id missing');
  if (!isHexColor(p.color)) reasons.push('color must be a 24-bit hex integer');
  if (!isHexColor(p.emissive)) reasons.push('emissive must be a 24-bit hex integer');
  if (!inRange(p.roughness, 0, 1)) reasons.push('roughness outside 0..1');
  if (!inRange(p.metalness, 0, 1)) reasons.push('metalness outside 0..1');
  if (!inRange(p.envMapIntensity, 0, 2)) reasons.push('envMapIntensity outside 0..2');
  if (!inRange(p.emissiveIntensity, 0, 2)) reasons.push('emissiveIntensity outside 0..2');
  if (!inRange(p.normalScale, 0, 2)) reasons.push('normalScale outside 0..2');
  if (!inRange(p.bumpScale, 0, 2)) reasons.push('bumpScale outside 0..2');
  if (typeof p.flatShading !== 'boolean') reasons.push('flatShading must be boolean');
  const proc = p.procedural;
  if (!proc || !(PBR_PROCEDURAL_PATTERNS as readonly string[]).includes(proc.pattern)) {
    reasons.push('procedural pattern not in allowlist');
  } else {
    if (!inRange(proc.scale, 0.25, 64)) reasons.push('procedural scale outside 0.25..64');
    if (!inRange(proc.contrast, 0, 1)) reasons.push('procedural contrast outside 0..1');
  }
  for (const slotId of ['albedo', 'normal', 'roughness', 'ao'] as const) {
    const slot = p.slots?.[slotId];
    if (!slot) { reasons.push(`${slotId} slot missing`); continue; }
    // Slots ship empty/procedural only; a filled slot needs the CC0
    // intake gate + owner file, never a descriptor edit.
    if (slot.state !== 'cc0-slot-empty' && slot.state !== 'procedural') {
      reasons.push(`${slotId} slot state not empty/procedural`);
    }
    if (!inRange(slot.maxSize, 1, 1024)) reasons.push(`${slotId} slot maxSize outside 1..1024`);
    if (!inRange(slot.repeat, 1, 64)) reasons.push(`${slotId} slot repeat outside 1..64`);
    const wantSpace = slotId === 'albedo' ? 'srgb' : 'linear';
    if (slot.colorSpace !== wantSpace) reasons.push(`${slotId} slot colour space must be ${wantSpace}`);
  }
  return Object.freeze({ valid: reasons.length === 0, reasons: Object.freeze(reasons) });
}

export interface ResolvedPbrPreset {
  preset: Readonly<PbrPreset>;
  /** False when the requested id was unknown or its descriptor invalid:
   *  the centre-stone fallback is what renders (fail-closed). */
  valid: boolean;
  requestedId: string | null;
  reasons: readonly string[];
  /** Plain parameters a caller can spread into MeshStandardMaterial. */
  materialParams: {
    color: number; roughness: number; metalness: number;
    envMapIntensity: number; emissive: number; emissiveIntensity: number;
    flatShading: boolean; bumpScale: number;
  };
  /** Descriptor-only surface data for a future procedural/normal pass. */
  normalScale: number;
  procedural: Readonly<PbrProceduralDescriptor>;
  /** Per-slot render budget for the tier; empty slots cost nothing today. */
  slotBudget: Readonly<Record<PbrTextureSlotId, {
    enabled: boolean; maxSize: number; anisotropy: number; colorSpace: 'srgb' | 'linear';
  }>>;
}

const SLOT_BUDGET: Readonly<Record<QualityProfileName,
  { maxSize: number; anisotropy: number; ao: boolean }>> = Object.freeze({
  performance: Object.freeze({ maxSize: 512, anisotropy: 2, ao: false }),
  balanced: Object.freeze({ maxSize: 1024, anisotropy: 4, ao: true }),
  sharp: Object.freeze({ maxSize: 1024, anisotropy: 8, ao: true }),
  cinematic: Object.freeze({ maxSize: 1024, anisotropy: 16, ao: true }),
});

export function resolvePbrPreset(
  id: unknown, quality: QualityProfileName = 'balanced',
): ResolvedPbrPreset {
  const requestedId = typeof id === 'string' ? id : null;
  const candidate = requestedId ? PBR_PRESETS[requestedId] : undefined;
  const verdict = candidate
    ? validatePbrPreset(candidate)
    : Object.freeze({ valid: false,
        reasons: Object.freeze([`unknown preset: ${String(id)}`]) });
  const found = verdict.valid && candidate ? candidate : PBR_PRESETS['centre-stone'];
  const budget = SLOT_BUDGET[quality] ?? SLOT_BUDGET.balanced;
  const slotBudget = {} as Record<PbrTextureSlotId, ResolvedPbrPreset['slotBudget'][PbrTextureSlotId]>;
  for (const slotId of ['albedo', 'normal', 'roughness', 'ao'] as const) {
    const s = found.slots[slotId];
    slotBudget[slotId] = Object.freeze({
      // AO is the first slot shed on the phone tier; the rest stay
      // available so a future CC0 fill degrades gracefully.
      enabled: slotId !== 'ao' || budget.ao,
      maxSize: Math.min(s.maxSize, budget.maxSize),
      anisotropy: budget.anisotropy,
      colorSpace: s.colorSpace,
    });
  }
  return Object.freeze({
    preset: found,
    valid: verdict.valid,
    requestedId,
    reasons: verdict.reasons,
    normalScale: clamp(found.normalScale, 0, 2),
    procedural: found.procedural,
    materialParams: Object.freeze({
      color: found.color, roughness: clamp(found.roughness, 0, 1),
      metalness: clamp(found.metalness, 0, 1),
      envMapIntensity: clamp(found.envMapIntensity, 0, 2),
      emissive: found.emissive,
      emissiveIntensity: clamp(found.emissiveIntensity, 0, 2),
      flatShading: found.flatShading,
      bumpScale: clamp(found.bumpScale, 0, 2),
    }),
    slotBudget: Object.freeze(slotBudget),
  });
}

export interface PbrSlotFillProposal {
  sourceId: string;
  licence: string;
  provenanceRecorded?: boolean;
  /** Longest edge of the proposed file, px. */
  size?: number;
}

export interface PbrSlotDecision {
  slot: PbrTextureSlotId;
  /** 'empty' = keep procedural/flat fallback; nothing is loaded. */
  state: 'empty' | 'accepted';
  maxSize: number;
  anisotropy: number;
  colorSpace: 'srgb' | 'linear';
  reasons: readonly string[];
}

/**
 * Fail-closed CC0 slot plan: every slot stays empty (procedural/flat
 * fallback renders, zero requests) unless a proposal passes the intake
 * gate (known CC0 source + recorded provenance) AND fits the tier size
 * budget. This only decides; it never loads, downloads or invents a file.
 * An accepted slot still needs the owner-approved file placed in the repo
 * with its provenance record before any loader may use it.
 */
export function pbrTextureSlotPlan(
  presetId: unknown,
  quality: QualityProfileName = 'balanced',
  proposals: Partial<Record<PbrTextureSlotId, PbrSlotFillProposal>> = {},
): readonly PbrSlotDecision[] {
  const resolved = resolvePbrPreset(presetId, quality);
  return Object.freeze((['albedo', 'normal', 'roughness', 'ao'] as const).map((slotId) => {
    const budget = resolved.slotBudget[slotId];
    const proposal = proposals?.[slotId];
    if (!proposal) {
      return Object.freeze({ slot: slotId, state: 'empty' as const,
        maxSize: budget.maxSize, anisotropy: budget.anisotropy,
        colorSpace: budget.colorSpace,
        reasons: Object.freeze(['cc0-slot-empty: procedural/flat fallback renders']) });
    }
    const verdict = evaluateReferenceAsset({
      sourceId: proposal.sourceId, licence: proposal.licence,
      kind: 'texture', addsBinary: true,
      provenanceRecorded: proposal.provenanceRecorded === true,
    });
    const reasons = [...verdict.reasons];
    if (!budget.enabled) reasons.push(`${slotId} slot shed on ${quality} tier`);
    if (typeof proposal.size !== 'number' || !Number.isFinite(proposal.size)
      || proposal.size <= 0 || proposal.size > budget.maxSize) {
      reasons.push(`texture size must be 1..${budget.maxSize}px on ${quality} tier`);
    }
    return Object.freeze({ slot: slotId,
      state: reasons.length === 0 ? 'accepted' as const : 'empty' as const,
      maxSize: budget.maxSize, anisotropy: budget.anisotropy,
      colorSpace: budget.colorSpace, reasons: Object.freeze(reasons) });
  }));
}

// --- Lighting rig presets per Blueprint A region / time ----------------------

export type LightingRegion = 'centre' | 'wind' | 'water' | 'earth' | 'fire'
  | 'spirit' | 'dark-region';
export type LightingTime = 'dawn' | 'day' | 'dusk' | 'night';

export interface LightingRig {
  region: LightingRegion;
  time: LightingTime;
  key: { color: number; intensity: number };
  fill: { color: number; intensity: number };
  rim: { color: number; intensity: number };
  hemisphere: { sky: number; ground: number; intensity: number };
  exposure: number;
  envIntensity: number;
  fogDensityScale: number;
  shadow: { enabled: boolean; mapSize: number; extent: number; bias: number; normalBias: number };
}

const REGION_TINT: Readonly<Record<LightingRegion,
  { rim: number; rimBoost: number; fog: number; exposure: number }>> = Object.freeze({
  centre: Object.freeze({ rim: 0xa855f7, rimBoost: 1, fog: 1, exposure: 1 }),
  wind: Object.freeze({ rim: 0x4ade80, rimBoost: 1.1, fog: 0.85, exposure: 1.02 }),
  water: Object.freeze({ rim: 0x38bdf8, rimBoost: 1.15, fog: 1.15, exposure: 0.98 }),
  earth: Object.freeze({ rim: 0xd97706, rimBoost: 1.05, fog: 0.95, exposure: 1 }),
  fire: Object.freeze({ rim: 0xf97316, rimBoost: 1.3, fog: 1.05, exposure: 0.96 }),
  // Fifth Spirit tower (spirit/AI/life/chakra + technology, linking the
  // four spokes): pale violet-white rim, distinct from centre purple.
  // Environment dressing at the tower; new operatives still choose only
  // Wind/Water/Earth/Fire.
  spirit: Object.freeze({ rim: 0xe9d5ff, rimBoost: 1.2, fog: 0.9, exposure: 1.03 }),
  // Dark region dressing only; Dark the spirit-AI remains Kael-only.
  'dark-region': Object.freeze({ rim: 0xef4444, rimBoost: 1.35, fog: 1.35, exposure: 0.88 }),
});

const TIME_BASE: Readonly<Record<LightingTime, {
  key: number; keyIntensity: number; fillIntensity: number; rimIntensity: number;
  sky: number; ground: number; hemiIntensity: number; exposure: number; env: number;
}>> = Object.freeze({
  dawn: Object.freeze({ key: 0xffd9a0, keyIntensity: 1.35, fillIntensity: 0.32,
    rimIntensity: 0.45, sky: 0xfde68a, ground: 0x475569, hemiIntensity: 0.65,
    exposure: 1.02, env: 0.45 }),
  day: Object.freeze({ key: 0xfff4dc, keyIntensity: 1.85, fillIntensity: 0.4,
    rimIntensity: 0.5, sky: 0xbae6fd, ground: 0x334155, hemiIntensity: 0.9,
    exposure: 1.05, env: 0.5 }),
  dusk: Object.freeze({ key: 0xffb37a, keyIntensity: 1.1, fillIntensity: 0.26,
    rimIntensity: 0.6, sky: 0xfda4af, ground: 0x3f3f46, hemiIntensity: 0.55,
    exposure: 1, env: 0.4 }),
  night: Object.freeze({ key: 0x93c5fd, keyIntensity: 0.42, fillIntensity: 0.14,
    rimIntensity: 0.7, sky: 0x1e3a5f, ground: 0x111827, hemiIntensity: 0.34,
    exposure: 0.94, env: 0.28 }),
});

const SHADOW_BY_TIER: Readonly<Record<QualityProfileName,
  { mapSize: number; extent: number; enabled: boolean }>> = Object.freeze({
  performance: Object.freeze({ mapSize: 512, extent: 26, enabled: false }),
  balanced: Object.freeze({ mapSize: 1024, extent: 38, enabled: true }),
  sharp: Object.freeze({ mapSize: 2048, extent: 52, enabled: true }),
  cinematic: Object.freeze({ mapSize: 2048, extent: 64, enabled: true }),
});

export function lightingRigFor(
  region: unknown, time: unknown, quality: QualityProfileName = 'balanced',
): LightingRig {
  const safeRegion = (typeof region === 'string' && region in REGION_TINT
    ? region : 'centre') as LightingRegion;
  const safeTime = (typeof time === 'string' && time in TIME_BASE
    ? time : 'day') as LightingTime;
  const tint = REGION_TINT[safeRegion];
  const base = TIME_BASE[safeTime];
  const shadow = SHADOW_BY_TIER[quality] ?? SHADOW_BY_TIER.balanced;
  return Object.freeze({
    region: safeRegion, time: safeTime,
    key: Object.freeze({ color: base.key, intensity: base.keyIntensity }),
    fill: Object.freeze({ color: base.sky, intensity: base.fillIntensity }),
    rim: Object.freeze({ color: tint.rim, intensity: base.rimIntensity * tint.rimBoost }),
    hemisphere: Object.freeze({
      sky: base.sky, ground: base.ground, intensity: base.hemiIntensity,
    }),
    exposure: base.exposure * tint.exposure,
    envIntensity: base.env,
    fogDensityScale: tint.fog,
    shadow: Object.freeze({
      enabled: shadow.enabled && safeTime !== 'night',
      mapSize: shadow.mapSize, extent: shadow.extent,
      bias: -0.0005, normalBias: 0.02,
    }),
  });
}

const mixColor = (a: number, b: number, t: number): number => {
  const channel = (shift: number): number =>
    Math.round(lerp((a >> shift) & 0xff, (b >> shift) & 0xff, t)) << shift;
  return channel(16) | channel(8) | channel(0);
};

/** Crossfade two rigs (region/time change) without a lighting pop. */
export function blendLightingRigs(a: LightingRig, b: LightingRig, t: number): LightingRig {
  const k = clamp(t, 0, 1);
  if (k === 0) return a;
  if (k === 1) return b;
  return Object.freeze({
    region: k < 0.5 ? a.region : b.region,
    time: k < 0.5 ? a.time : b.time,
    key: Object.freeze({
      color: mixColor(a.key.color, b.key.color, k),
      intensity: lerp(a.key.intensity, b.key.intensity, k),
    }),
    fill: Object.freeze({
      color: mixColor(a.fill.color, b.fill.color, k),
      intensity: lerp(a.fill.intensity, b.fill.intensity, k),
    }),
    rim: Object.freeze({
      color: mixColor(a.rim.color, b.rim.color, k),
      intensity: lerp(a.rim.intensity, b.rim.intensity, k),
    }),
    hemisphere: Object.freeze({
      sky: mixColor(a.hemisphere.sky, b.hemisphere.sky, k),
      ground: mixColor(a.hemisphere.ground, b.hemisphere.ground, k),
      intensity: lerp(a.hemisphere.intensity, b.hemisphere.intensity, k),
    }),
    exposure: lerp(a.exposure, b.exposure, k),
    envIntensity: lerp(a.envIntensity, b.envIntensity, k),
    fogDensityScale: lerp(a.fogDensityScale, b.fogDensityScale, k),
    // Shadow target size never blends: take the cheaper rig mid-fade so a
    // transition cannot spike GPU memory.
    shadow: a.shadow.mapSize <= b.shadow.mapSize ? a.shadow : b.shadow,
  });
}

// --- Lighting-rig engine accent (what the render loop actually applies) -----
//
// Division of authority, so the two systems never fight: worldAtmosphere
// stays authoritative for sky, sun/moon direction+colour, hemisphere,
// shadow budget and base exposure (continuous time/weather). The discrete
// region/time rig drives the accent layer the atmosphere plan does not
// own: rim light (canon region colour), fill light, environment (IBL)
// intensity, and bounded fog/exposure scale factors. No selector UI: the
// rig follows the player's Blueprint A region and the world clock.

/** Map an atmosphere/place region onto a rig region. 'dark' here is the
 *  Dark *place* (atmosphere spoke), so it resolves to dark-region
 *  dressing; lightingRigFor('dark') still refuses bare 'dark' as a
 *  selectable domain — Dark the spirit-AI remains Kael-only. */
export function lightingRegionForPlace(region: unknown): LightingRegion {
  const key = typeof region === 'string'
    ? region.trim().toLowerCase().replace(/^region-/, '') : '';
  if (key === 'dark' || key === 'dark-region') return 'dark-region';
  return (key in REGION_TINT ? key : 'centre') as LightingRegion;
}

/** Atmosphere phase (or hour, matching worldAtmosphere phaseAt bounds). */
export function lightingTimeForPhase(phase: unknown, hour?: number): LightingTime {
  if (phase === 'dawn' || phase === 'day' || phase === 'dusk' || phase === 'night') {
    return phase;
  }
  const h = typeof hour === 'number' && Number.isFinite(hour)
    ? ((hour % 24) + 24) % 24 : 12;
  if (h >= 5 && h < 7.5) return 'dawn';
  if (h >= 7.5 && h < 17.5) return 'day';
  if (h >= 17.5 && h < 20.5) return 'dusk';
  return 'night';
}

export interface LightingAccent {
  region: LightingRegion;
  time: LightingTime;
  rimColor: number;
  rimIntensity: number;
  fillColor: number;
  fillIntensity: number;
  envIntensity: number;
  /** Multiply atmosphere fog density; bounded so weather stays readable. */
  fogDensityScale: number;
  /** Multiply atmosphere exposure; gentle (half the rig's deviation). */
  exposureScale: number;
}

export interface LightingWeatherInput {
  cloud?: number; rain?: number; fog?: number; snow?: number; ash?: number;
  /** Lightning flash 0..1 from the atmosphere plan. */
  flash?: number;
  reducedMotion?: boolean;
  /** Performance tier / software GL: fill light shed, rim halved. */
  shedAccentLights?: boolean;
}

const unit = (v: number | undefined): number => clamp(v ?? 0, 0, 1);

/**
 * Weather-modulated accent target for one rig. Bounded and photosafety-
 * capped: lightning contributes at most +0.12 rim/fill intensity (never
 * an exposure strobe) and nothing at all under reduced motion.
 */
export function lightingAccentFor(
  rig: LightingRig, weather: LightingWeatherInput = {},
): LightingAccent {
  const cloud = unit(weather.cloud);
  const rain = unit(weather.rain);
  const fog = unit(weather.fog);
  const ash = unit(weather.ash);
  const flash = weather.reducedMotion ? 0 : unit(weather.flash) * 0.12;
  const shed = weather.shedAccentLights === true;
  const emberBoost = (rig.region === 'fire' || rig.region === 'dark-region')
    ? 1 + ash * 0.15 : 1;
  return Object.freeze({
    region: rig.region,
    time: rig.time,
    rimColor: rig.rim.color,
    rimIntensity: clamp(
      rig.rim.intensity * clamp(1 - cloud * 0.35 - rain * 0.15, 0.45, 1)
        * emberBoost * (shed ? 0.5 : 1) + flash, 0, 1.2),
    fillColor: rig.fill.color,
    // Overcast sky is a softbox: fill rises with cloud. Shed entirely on
    // the mobile/software budget (one less directional light).
    fillIntensity: shed ? 0
      : clamp(rig.fill.intensity * (0.7 + cloud * 0.6) + flash * 0.5, 0, 0.8),
    envIntensity: clamp(rig.envIntensity * (1 - cloud * 0.3), 0.1, 0.8),
    fogDensityScale: clamp(rig.fogDensityScale * (1 + fog * 0.1), 0.7, 1.5),
    exposureScale: clamp(1 + (rig.exposure - 1) * 0.5, 0.92, 1.06),
  });
}

export interface LightingRigDriver {
  /** Reused snapshot object (mutated in place; copy if retaining). */
  readonly current: LightingAccent;
  advance(target: LightingAccent, dtSeconds: number,
    options?: { reducedMotion?: boolean }): LightingAccent;
  snapTo(target: LightingAccent): LightingAccent;
}

// Per-second caps: even if the target oscillates every frame (lightning,
// region boundary jitter), applied light can never strobe.
const ACCENT_RATE_CAPS = Object.freeze({
  rimIntensity: 0.9, fillIntensity: 0.6, envIntensity: 0.5,
  fogDensityScale: 0.35, exposureScale: 0.08,
});

/**
 * Crossfading driver between accent targets: exponential approach with a
 * hard per-second delta cap on every numeric channel (photosensitivity
 * safe), colours mixed at the same capped rate. dt is clamped and NaN
 * safe; no per-frame allocation (one reused snapshot).
 */
export function createLightingRigDriver(initial: LightingAccent): LightingRigDriver {
  const current: { -readonly [K in keyof LightingAccent]: LightingAccent[K] } = { ...initial };
  const stepChannel = (from: number, to: number, alpha: number,
    capPerSecond: number, dt: number): number => {
    if (Math.abs(to - from) < 0.0005) return to; // settle exactly, no drift
    const wanted = (to - from) * alpha;
    const cap = capPerSecond * dt;
    return from + clamp(wanted, -cap, cap);
  };
  // Colours crossfade in float channel state: mixing rounded packed
  // ints stalls well short of the target (sub-0.5 steps round to zero).
  const floatRgb = (hex: number): [number, number, number] =>
    [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
  const rimRgb = floatRgb(initial.rimColor);
  const fillRgb = floatRgb(initial.fillColor);
  const stepColor = (state: [number, number, number], to: number,
    alpha: number): number => {
    const target = floatRgb(to);
    for (let i = 0; i < 3; i += 1) {
      state[i] = Math.abs(target[i] - state[i]) < 0.5
        ? target[i] : state[i] + (target[i] - state[i]) * alpha;
    }
    return (Math.round(state[0]) << 16) | (Math.round(state[1]) << 8)
      | Math.round(state[2]);
  };
  return Object.freeze({
    current,
    snapTo(target: LightingAccent): LightingAccent {
      Object.assign(current, target);
      rimRgb.splice(0, 3, ...floatRgb(target.rimColor));
      fillRgb.splice(0, 3, ...floatRgb(target.fillColor));
      return current;
    },
    advance(target: LightingAccent, dtSeconds: number,
      options: { reducedMotion?: boolean } = {}): LightingAccent {
      const dt = clamp(dtSeconds, 0, 0.1);
      if (dt === 0) return current;
      // Reduced motion settles faster (less lingering drift) but the
      // per-second caps still apply, so it can never pop or strobe.
      const alpha = 1 - Math.exp(-dt * (options.reducedMotion ? 5 : 2.2));
      current.region = target.region;
      current.time = target.time;
      current.rimColor = stepColor(rimRgb, target.rimColor, alpha);
      current.fillColor = stepColor(fillRgb, target.fillColor, alpha);
      current.rimIntensity = stepChannel(current.rimIntensity,
        target.rimIntensity, alpha, ACCENT_RATE_CAPS.rimIntensity, dt);
      current.fillIntensity = stepChannel(current.fillIntensity,
        target.fillIntensity, alpha, ACCENT_RATE_CAPS.fillIntensity, dt);
      current.envIntensity = stepChannel(current.envIntensity,
        target.envIntensity, alpha, ACCENT_RATE_CAPS.envIntensity, dt);
      current.fogDensityScale = stepChannel(current.fogDensityScale,
        target.fogDensityScale, alpha, ACCENT_RATE_CAPS.fogDensityScale, dt);
      current.exposureScale = stepChannel(current.exposureScale,
        target.exposureScale, alpha, ACCENT_RATE_CAPS.exposureScale, dt);
      return current;
    },
  });
}

// --- Post-chain quality tiers with a mobile budget ---------------------------

export type PostPassId = 'render' | 'bloom' | 'grade' | 'output';

export interface PostChainPlan {
  quality: QualityProfileName;
  passes: readonly { id: PostPassId; enabled: boolean; resolutionScale: number }[];
  samples: number;
  bloomEnabled: boolean;
  grainEnabled: boolean;
  /** Estimated colour-target pixels the chain holds at once. */
  estimatedTargetPixels: number;
  budgetPixels: number;
  withinBudget: boolean;
  /** Fixed shed order when the governor asks for headroom. */
  shedOrder: readonly string[];
}

const POST_TIER: Readonly<Record<QualityProfileName, {
  post: boolean; samples: number; bloomScale: number; budgetPixels: number;
  bloomFloor: number;
}>> = Object.freeze({
  performance: Object.freeze({ post: false, samples: 0, bloomScale: 0,
    budgetPixels: 1_150_000, bloomFloor: 1 }),
  balanced: Object.freeze({ post: true, samples: 0, bloomScale: 0.5,
    budgetPixels: 2_600_000, bloomFloor: 0.82 }),
  sharp: Object.freeze({ post: true, samples: 4, bloomScale: 0.5,
    budgetPixels: 4_200_000, bloomFloor: 0.72 }),
  cinematic: Object.freeze({ post: true, samples: 4, bloomScale: 0.75,
    budgetPixels: 5_200_000, bloomFloor: 0.62 }),
});

export function postChainPlan(
  quality: QualityProfileName,
  options: {
    width?: number; height?: number; pixelRatio?: number;
    governorScale?: number; mobile?: boolean; reducedMotion?: boolean;
    softwareGl?: boolean;
  } = {},
): PostChainPlan {
  const tier = POST_TIER[quality] ?? POST_TIER.balanced;
  const governor = clamp(options.governorScale ?? 1, 0.4, 1);
  const post = tier.post && !options.softwareGl;
  // Mobile never pays MSAA render targets, whatever tier was picked.
  const samples = options.mobile ? 0 : tier.samples;
  const bloomEnabled = post && governor >= tier.bloomFloor;
  const grainEnabled = post && !options.reducedMotion && governor >= 0.9;
  const width = Math.max(1, options.width ?? 1280);
  const height = Math.max(1, options.height ?? 720);
  const ratio = clamp(options.pixelRatio ?? 1, 0.5, 2);
  const framePixels = width * height * ratio * ratio;
  // Composer holds two half-float targets; bloom adds its mip chain at
  // reduced resolution. Direct render holds none of these.
  const estimated = post
    ? Math.round(framePixels * (2 + (bloomEnabled ? tier.bloomScale ** 2 * 1.33 : 0)))
    : 0;
  return Object.freeze({
    quality,
    passes: Object.freeze([
      Object.freeze({ id: 'render' as const, enabled: true, resolutionScale: 1 }),
      Object.freeze({ id: 'bloom' as const, enabled: bloomEnabled,
        resolutionScale: bloomEnabled ? tier.bloomScale : 0 }),
      Object.freeze({ id: 'grade' as const, enabled: post, resolutionScale: 1 }),
      Object.freeze({ id: 'output' as const, enabled: post, resolutionScale: 1 }),
    ]),
    samples,
    bloomEnabled,
    grainEnabled,
    estimatedTargetPixels: estimated,
    budgetPixels: tier.budgetPixels,
    withinBudget: estimated <= tier.budgetPixels * 3,
    shedOrder: Object.freeze(['grain', 'bloom', 'render-scale', 'shadow-map', 'detail-distance']),
  });
}

// --- Animation blend state helper --------------------------------------------

export type BlendStateId = 'idle' | 'walk' | 'run' | 'climb' | 'glide'
  | 'slide' | 'block' | 'cast' | 'attack' | 'hurt';

export const BLEND_STATES: readonly BlendStateId[] = Object.freeze([
  'idle', 'walk', 'run', 'climb', 'glide', 'slide', 'block', 'cast', 'attack', 'hurt',
]);

/** Higher wins when several states are requested in the same frame. */
const BLEND_PRIORITY: Readonly<Record<BlendStateId, number>> = Object.freeze({
  idle: 0, walk: 1, run: 2, climb: 3, glide: 3, slide: 4, block: 5,
  cast: 6, attack: 7, hurt: 8,
});

export type BlendWeights = Readonly<Record<BlendStateId, number>>;
/** Caller-owned weights record for the allocation-free hot path. */
export type MutableBlendWeights = Record<BlendStateId, number>;

const emptyWeights = (): Record<BlendStateId, number> => ({
  idle: 0, walk: 0, run: 0, climb: 0, glide: 0,
  slide: 0, block: 0, cast: 0, attack: 0, hurt: 0,
});

const normalize = (w: Record<BlendStateId, number>): BlendWeights => {
  const total = BLEND_STATES.reduce((sum, s) => sum + Math.max(0, w[s]), 0);
  const out = emptyWeights();
  if (total <= 0) { out.idle = 1; return Object.freeze(out); }
  for (const s of BLEND_STATES) out[s] = Math.max(0, w[s]) / total;
  return Object.freeze(out);
};

export function createBlendWeights(initial: BlendStateId = 'idle'): MutableBlendWeights {
  const w = emptyWeights();
  w[initial] = 1;
  return w;
}

/** Allocation-free locomotionWeights: writes into a caller-owned record. */
export function locomotionWeightsInto(speed: number, out: MutableBlendWeights): MutableBlendWeights {
  const v = Math.max(0, Number.isFinite(speed) ? speed : 0);
  const walkIn = smoothstep(0.25, 1.6, v);
  const runIn = smoothstep(4.2, 6.2, v);
  for (const s of BLEND_STATES) out[s] = 0;
  out.run = walkIn * runIn;
  out.walk = walkIn * (1 - runIn);
  out.idle = 1 - walkIn;
  return out;
}

/** Speed -> idle/walk/run weights with smooth thresholds (no popping). */
export function locomotionWeights(speed: number): BlendWeights {
  return Object.freeze(locomotionWeightsInto(speed, emptyWeights()));
}

export interface AnimationBlend {
  readonly weights: BlendWeights;
  readonly dominant: BlendStateId;
  /** Request a state; lower-priority requests yield to an active interrupt. */
  request(state: BlendStateId, fadeSeconds?: number): BlendStateId;
  /** Advance fades; weights always sum to 1. */
  advance(dtSeconds: number): BlendWeights;
  /** Allocation-free advance: writes normalized weights into `out`. */
  advanceInto(dtSeconds: number, out: MutableBlendWeights): MutableBlendWeights;
}

export function createAnimationBlend(
  initial: BlendStateId = 'idle', options: { reducedMotion?: boolean } = {},
): AnimationBlend {
  const current = emptyWeights();
  current[initial] = 1;
  let target = { ...current };
  let active: BlendStateId = initial;
  let fadeTotal = 0.18;
  let fadeElapsed = fadeTotal;
  let from = { ...current };

  const advanceInto = (dtSeconds: number, out: MutableBlendWeights): MutableBlendWeights => {
    const dt = clamp(Number.isFinite(dtSeconds) ? dtSeconds : 0, 0, 0.25);
    if (fadeElapsed < fadeTotal) {
      fadeElapsed = Math.min(fadeTotal, fadeElapsed + dt);
      const t = smoothstep(0, 1, fadeElapsed / fadeTotal);
      for (const s of BLEND_STATES) current[s] = lerp(from[s], target[s], t);
    } else {
      for (const s of BLEND_STATES) current[s] = target[s];
    }
    let total = 0;
    for (const s of BLEND_STATES) total += Math.max(0, current[s]);
    if (total <= 0) {
      for (const s of BLEND_STATES) out[s] = s === 'idle' ? 1 : 0;
      return out;
    }
    for (const s of BLEND_STATES) out[s] = Math.max(0, current[s]) / total;
    return out;
  };

  return {
    get weights() { return normalize({ ...current }); },
    get dominant() {
      return BLEND_STATES.reduce((best, s) => (current[s] > current[best] ? s : best), 'idle' as BlendStateId);
    },
    request(state, fadeSeconds = 0.18) {
      const fading = fadeElapsed < fadeTotal;
      // An interrupt in flight (hurt/attack) is not cancelled by a
      // locomotion request; the caller re-requests once it finishes.
      if (fading && BLEND_PRIORITY[state] < BLEND_PRIORITY[active]
        && BLEND_PRIORITY[active] >= BLEND_PRIORITY.attack) {
        return active;
      }
      // Re-requesting the active state (per-frame callers) never restarts
      // an in-flight fade.
      if (state === active) return active;
      from = { ...current };
      target = emptyWeights();
      target[state] = 1;
      active = state;
      fadeTotal = options.reducedMotion ? 0.05 : clamp(fadeSeconds, 0.03, 1.5);
      fadeElapsed = 0;
      return active;
    },
    advance(dtSeconds) {
      return Object.freeze(advanceInto(dtSeconds, emptyWeights()));
    },
    advanceInto,
  };
}

/** Weighted pose value, e.g. blend limb swing amplitudes by state weight. */
export function blendPoseValue(
  weights: BlendWeights, values: Partial<Record<BlendStateId, number>>,
): number {
  let sum = 0;
  for (const s of BLEND_STATES) sum += weights[s] * (values[s] ?? 0);
  return sum;
}

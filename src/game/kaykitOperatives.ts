import * as THREE from 'three';
import type { ElementDomain } from '../types/game';

/**
 * KayKit Character Pack: Adventures 1.0 (CC0-1.0, Kay Lousberg) loaded
 * at runtime from a pinned CDN commit — the snapshot push is text-only,
 * so no GLB binary ships in this repo. Every load failure (offline,
 * CDN down, timeout) falls back to the procedural rig in
 * characterBuilder.ts, so the game never depends on the network.
 *
 * Canon retheme: the five source bodies are presented only as Sleeves
 * operatives (Wind/Water/Earth/Fire field roles). Source pack names
 * appear solely in the pinned file paths below — never in UI copy.
 * Dark stays Kael-only and Cipher stays Ajaye-only; no operative here
 * carries either. The Sleeve band is added on the LEFT forearm bone
 * (lowerarm.l, sanitized to "lowerarml" by GLTFLoader) by
 * characterBuilder, in the wearer's domain colour.
 */

export const KAYKIT_PINNED_COMMIT =
  '672074b73ba276876a19e8816ecdc5241817ab47';
export const KAYKIT_CDN_BASE =
  'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/'
  + `KayKit-Character-Pack-Adventures-1.0@${KAYKIT_PINNED_COMMIT}`
  + '/addons/kaykit_character_pack_adventures/Characters/gltf';

export interface KaykitOperative {
  /** bodyModel value stored in CharacterConfig, e.g. "kaykit:vanguard". */
  id: string;
  /** Sleeves-operative display label (UI-safe, no source-pack names). */
  label: string;
  /** Pinned source file name (internal only, never shown in UI). */
  file: string;
  /** Suggested Sleeve domain for the retheme; config domain wins. */
  domain: ElementDomain;
  /** Posed idle height in model units, measured from the pinned GLB. */
  nativeHeight: number;
}

export const KAYKIT_OPERATIVES: readonly KaykitOperative[] = Object.freeze([
  Object.freeze({
    id: 'kaykit:vanguard', label: 'Tower Vanguard Operative',
    file: 'Knight.glb', domain: 'earth', nativeHeight: 2.43,
  }),
  Object.freeze({
    id: 'kaykit:bruiser', label: 'Ash-Zone Bruiser Operative',
    file: 'Barbarian.glb', domain: 'fire', nativeHeight: 2.15,
  }),
  Object.freeze({
    id: 'kaykit:signal', label: 'Tide Signal Operative',
    file: 'Mage.glb', domain: 'water', nativeHeight: 2.17,
  }),
  Object.freeze({
    id: 'kaykit:scout', label: 'Wind Scout Operative',
    file: 'Rogue.glb', domain: 'wind', nativeHeight: 2.15,
  }),
  Object.freeze({
    id: 'kaykit:fogline-scout', label: 'Fogline Scout Operative',
    file: 'Rogue_Hooded.glb', domain: 'wind', nativeHeight: 2.22,
  }),
]);

const BY_ID = new Map(KAYKIT_OPERATIVES.map((op) => [op.id, op]));

export function kaykitOperative(bodyModel: string): KaykitOperative | null {
  return BY_ID.get(bodyModel) ?? null;
}

export function isKaykitBodyModel(bodyModel: string): boolean {
  return BY_ID.has(bodyModel);
}

export function kaykitModelUrl(bodyModel: string): string | null {
  const op = BY_ID.get(bodyModel);
  return op ? `${KAYKIT_CDN_BASE}/${op.file}` : null;
}

/** Held props baked into each GLB (every weapon variant at once) plus
 *  the signal operative's pointed hat: hidden so the Sleeves weapon
 *  socket / bare operative read clean. Body, cape, helmet and hood
 *  stay. Matched against node names, never shown in UI. */
export const KAYKIT_HIDDEN_NODE_RE =
  /(sword|axe|shield|crossbow|knife|wand|staff|spellbook|mug|throwable)/i;

export function isKaykitHiddenNode(name: string): boolean {
  return KAYKIT_HIDDEN_NODE_RE.test(name) || name === 'Mage_Hat';
}

// --- Animation clip mapping -------------------------------------------------
// The pinned GLBs embed 76 clips on one shared rig. States map by
// preferred clip name first, then a fuzzy token match, so a renamed
// clip in a future pack still resolves instead of freezing the rig.

export type KaykitAnimState =
  | 'idle' | 'walk' | 'run' | 'jump' | 'attack' | 'block' | 'hit'
  | 'cast' | 'dodge';

const CLIP_PREFERENCES: Readonly<Record<KaykitAnimState, readonly string[]>> =
  Object.freeze({
    idle: Object.freeze(['Idle', 'Unarmed_Idle']),
    walk: Object.freeze(['Walking_A', 'Walking_B', 'Walking_C']),
    run: Object.freeze(['Running_A', 'Running_B']),
    jump: Object.freeze(['Jump_Idle', 'Jump_Full_Short', 'Jump_Start']),
    attack: Object.freeze([
      '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal',
      'Unarmed_Melee_Attack_Punch_A',
    ]),
    block: Object.freeze(['Blocking', 'Block']),
    hit: Object.freeze(['Hit_A', 'Hit_B']),
    // Sleeve channel pose (left forearm raised); internal clip name only.
    cast: Object.freeze(['Spellcast_Raise', 'Interact', 'Use_Item']),
    dodge: Object.freeze(['Dodge_Forward', 'Dodge_Left']),
  });

const CLIP_TOKENS: Readonly<Record<KaykitAnimState, readonly string[]>> =
  Object.freeze({
    idle: Object.freeze(['idle']),
    walk: Object.freeze(['walking', 'walk']),
    run: Object.freeze(['running', 'run']),
    jump: Object.freeze(['jump']),
    attack: Object.freeze(['melee_attack', 'attack']),
    block: Object.freeze(['blocking', 'block']),
    hit: Object.freeze(['hit']),
    cast: Object.freeze(['interact', 'use_item']),
    dodge: Object.freeze(['dodge']),
  });

const ONE_SHOT: ReadonlySet<KaykitAnimState> = new Set(['attack', 'hit', 'dodge']);

/** Pick the clip name for a state from the clips a GLB actually has. */
export function pickKaykitClip(
  clipNames: readonly string[], state: KaykitAnimState,
): string | null {
  const byLower = new Map(clipNames.map((n) => [n.toLowerCase(), n]));
  for (const preferred of CLIP_PREFERENCES[state]) {
    const hit = byLower.get(preferred.toLowerCase());
    if (hit) return hit;
  }
  for (const token of CLIP_TOKENS[state]) {
    const hit = clipNames.find(
      (n) => n.toLowerCase().includes(token) && !/t-pose/i.test(n),
    );
    if (hit) return hit;
  }
  return null;
}

/** AnimationMixer driver for one KayKit rig: crossfaded state changes,
 *  speed-scaled locomotion, one-shot attack/hit/dodge that can retrigger. */
export class KaykitAnimator {
  private mixer: THREE.AnimationMixer;
  private actions = new Map<KaykitAnimState, THREE.AnimationAction>();
  private current: KaykitAnimState | null = null;
  readonly clipNames: string[];

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    this.clipNames = clips.map((c) => c.name);
    const byName = new Map(clips.map((c) => [c.name, c]));
    (Object.keys(CLIP_PREFERENCES) as KaykitAnimState[]).forEach((state) => {
      const name = pickKaykitClip(this.clipNames, state);
      const clip = name ? byName.get(name) : undefined;
      if (!clip) return;
      const action = this.mixer.clipAction(clip);
      if (ONE_SHOT.has(state)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions.set(state, action);
    });
  }

  get hasClips(): boolean {
    return this.actions.size > 0;
  }

  get state(): KaykitAnimState | null {
    return this.current;
  }

  /** Crossfade to a state. Missing clips degrade to idle, then no-op. */
  setState(state: KaykitAnimState, fadeSeconds = 0.18): void {
    const next = this.actions.get(state) ?? this.actions.get('idle');
    if (!next) return;
    const resolved = this.actions.has(state) ? state : 'idle';
    if (resolved === this.current) {
      // Retrigger a finished one-shot (repeated attacks while held).
      if (ONE_SHOT.has(resolved) && !next.isRunning()) {
        next.reset().fadeIn(Math.min(fadeSeconds, 0.08)).play();
      }
      return;
    }
    const prev = this.current ? this.actions.get(this.current) : undefined;
    next.reset().setEffectiveWeight(1).fadeIn(fadeSeconds).play();
    if (prev && prev !== next) prev.fadeOut(fadeSeconds);
    this.current = resolved;
  }

  /** Advance the mixer; locomotion clips scale with ground speed so
   *  feet roughly match travel instead of skating at one fixed rate. */
  update(dt: number, speed = 0): void {
    if (!(dt > 0)) return;
    const action = this.current ? this.actions.get(this.current) : undefined;
    if (action) {
      if (this.current === 'walk') {
        action.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 2.1, 0.55, 1.6));
      } else if (this.current === 'run') {
        action.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 5.2, 0.7, 1.7));
      } else {
        action.setEffectiveTimeScale(1);
      }
    }
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.actions.clear();
    this.current = null;
  }
}

// --- Reusable operative character config ------------------------------------
// Portable, serializable character definition shared across the Sleeves
// games: copy this module (plus assetLoader's loader) into another game
// and the same JSON config builds the same operative there. Colours are
// hex strings; unknown/invalid values are clamped by parseOperativeConfig
// rather than trusted. Canon defaults: Sleeve on the LEFT forearm in the
// domain colour; Dark is Kael-only and Cipher is Ajaye-only, so neither
// is a selectable operative domain here.

export type OperativeDomain = 'wind' | 'water' | 'earth' | 'fire';
export type OperativeBodyVariant =
  | 'vanguard' | 'bruiser' | 'signal' | 'scout' | 'fogline-scout'
  | 'procedural';

export interface OperativeCharacterConfig {
  version: 1;
  name: string;
  bodyVariant: OperativeBodyVariant;
  domain: OperativeDomain;
  colours: {
    /** Procedural-fallback skin tone (KayKit atlas keeps its paint). */
    skin: string;
    /** Procedural-fallback hair colour. */
    hair: string;
    /** Clothing recolour: blends over the KayKit atlas / procedural jacket. */
    clothing: string;
    /** Sleeve band colour; null = follow the domain colour. */
    sleeve: string | null;
  };
  sleeve: {
    /** Canon: 'left'. 'right' exists for non-Sleeves reuse of the kit. */
    side: 'left' | 'right';
    glow: boolean;
  };
  proportions: {
    /** Standing height in metres (canon operative ≈ 1.68). */
    heightM: number;
    /** Horizontal bulk multiplier, 1 = source proportions. */
    bulk: number;
  };
  accessories: {
    cape: boolean;
    headgear: boolean;
    /** Show the GLB's baked held props (off: Sleeves weapon socket). */
    heldProps: boolean;
  };
  animation: {
    initialState: KaykitAnimState;
    /** 0..1 strength of the clothing/domain recolour over the atlas. */
    tintStrength: number;
  };
}

export const OPERATIVE_DOMAIN_HEX: Readonly<Record<OperativeDomain, string>> =
  Object.freeze({
    wind: '#22c55e', water: '#2563eb', earth: '#b45309', fire: '#dc2626',
  });

export function defaultOperativeConfig(
  variant: OperativeBodyVariant = 'fogline-scout',
): OperativeCharacterConfig {
  const op = KAYKIT_OPERATIVES.find((o) => o.id === `kaykit:${variant}`);
  const domain = (op?.domain ?? 'wind') as OperativeDomain;
  return {
    version: 1,
    name: op?.label ?? 'Sleeves Operative',
    bodyVariant: variant,
    domain,
    colours: {
      skin: '#c68642', hair: '#14110f',
      clothing: OPERATIVE_DOMAIN_HEX[domain], sleeve: null,
    },
    sleeve: { side: 'left', glow: true },
    proportions: { heightM: 1.68, bulk: 1 },
    accessories: { cape: true, headgear: true, heldProps: false },
    animation: { initialState: 'idle', tintStrength: 0.34 },
  };
}

/** One ready-made preset per body variant, domain-matched. */
export const OPERATIVE_PRESETS: readonly OperativeCharacterConfig[] =
  Object.freeze(KAYKIT_OPERATIVES.map((op) => Object.freeze(
    defaultOperativeConfig(op.id.replace('kaykit:', '') as OperativeBodyVariant),
  )));

const HEX_RE = /^#[0-9a-f]{6}$/i;
const VARIANTS: readonly string[] =
  ['vanguard', 'bruiser', 'signal', 'scout', 'fogline-scout', 'procedural'];
const DOMAINS_LIST: readonly string[] = ['wind', 'water', 'earth', 'fire'];
const ANIM_STATES: readonly string[] =
  ['idle', 'walk', 'run', 'jump', 'attack', 'block', 'hit', 'cast', 'dodge'];

function clampNum(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(hi, Math.max(lo, n));
}
function hexOr(v: unknown, fallback: string): string {
  return typeof v === 'string' && HEX_RE.test(v) ? v.toLowerCase() : fallback;
}
function boolOr(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

/** Validate/clamp an untrusted config (save file, another game's JSON,
 *  a share code) into a safe OperativeCharacterConfig. Never throws. */
export function parseOperativeConfig(raw: unknown): OperativeCharacterConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variant = VARIANTS.includes(r.bodyVariant as string)
    ? (r.bodyVariant as OperativeBodyVariant) : 'fogline-scout';
  const base = defaultOperativeConfig(variant);
  const colours = (r.colours ?? {}) as Record<string, unknown>;
  const sleeve = (r.sleeve ?? {}) as Record<string, unknown>;
  const proportions = (r.proportions ?? {}) as Record<string, unknown>;
  const accessories = (r.accessories ?? {}) as Record<string, unknown>;
  const animation = (r.animation ?? {}) as Record<string, unknown>;
  return {
    version: 1,
    name: typeof r.name === 'string' && r.name.trim()
      ? r.name.slice(0, 48) : base.name,
    bodyVariant: variant,
    domain: DOMAINS_LIST.includes(r.domain as string)
      ? (r.domain as OperativeDomain) : base.domain,
    colours: {
      skin: hexOr(colours.skin, base.colours.skin),
      hair: hexOr(colours.hair, base.colours.hair),
      clothing: hexOr(colours.clothing, base.colours.clothing),
      sleeve: colours.sleeve === null || colours.sleeve === undefined
        ? null : hexOr(colours.sleeve, OPERATIVE_DOMAIN_HEX[base.domain]),
    },
    sleeve: {
      side: sleeve.side === 'right' ? 'right' : 'left',
      glow: boolOr(sleeve.glow, true),
    },
    proportions: {
      heightM: clampNum(proportions.heightM, 1.1, 2.3, 1.68),
      bulk: clampNum(proportions.bulk, 0.7, 1.6, 1),
    },
    accessories: {
      cape: boolOr(accessories.cape, true),
      headgear: boolOr(accessories.headgear, true),
      heldProps: boolOr(accessories.heldProps, false),
    },
    animation: {
      initialState: ANIM_STATES.includes(animation.initialState as string)
        ? (animation.initialState as KaykitAnimState) : 'idle',
      tintStrength: clampNum(animation.tintStrength, 0, 0.85, 0.34),
    },
  };
}

export function serializeOperativeConfig(
  config: OperativeCharacterConfig,
): string {
  return JSON.stringify(parseOperativeConfig(config));
}

/** bodyModel string for this config ('kaykit:<variant>' or procedural). */
export function operativeBodyModel(config: OperativeCharacterConfig): string {
  return config.bodyVariant === 'procedural'
    ? 'procedural-ajaye' : `kaykit:${config.bodyVariant}`;
}

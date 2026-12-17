import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

/**
 * Realistic cast + NPCs — MakeHuman CC0 system assets via MPFB2
 * (build-time only; MPFB code is GPL and never ships), decimated to
 * ~8-12k tris, 256px textures, phenotype morphs baked into the
 * geometry and the shared game_engine rig fitted to each body
 * (heads sit at each character's real height; bone pivots are inside
 * the mesh), glowing Sleeve bands on the LEFT forearm (lowerarm_l,
 * never mirrored) for cast/operatives.
 * Platinum locked this design 2026-12-17; KayKit is props/fallback.
 *
 * GLBs ship as base64 text (`public/characters/realistic/<id>.glb.b64`)
 * because the snapshot push route is UTF-8-only; each file is fetched
 * lazily only when that character is built, decoded in memory, and
 * parsed by GLTFLoader. Any failure returns null so callers keep
 * their procedural/KayKit fallback (offline-safe).
 */
export interface RealisticCharacterDef {
  id: string; name: string; kind: 'cast' | 'operative' | 'civilian';
  domain: string; heightM: number; sleeve: boolean;
}
export const REALISTIC_CHARACTERS: readonly RealisticCharacterDef[] = Object.freeze([
  { id: 'ajaye', name: 'Ajaye', kind: 'cast', domain: 'spirit', heightM: 1.62, sleeve: true },
  { id: 'korb', name: 'Korb', kind: 'cast', domain: 'wind', heightM: 1.79, sleeve: true },
  { id: 'ella', name: 'Ella', kind: 'cast', domain: 'water', heightM: 1.59, sleeve: true },
  { id: 'oscar', name: 'Oscar', kind: 'cast', domain: 'fire', heightM: 1.82, sleeve: true },
  { id: 'reegan', name: 'Reegan', kind: 'cast', domain: 'water', heightM: 1.76, sleeve: true },
  { id: 'sensei', name: 'Sensei', kind: 'cast', domain: 'spirit', heightM: 1.66, sleeve: true },
  { id: 'lex', name: 'Lex', kind: 'cast', domain: 'wind', heightM: 1.68, sleeve: true },
  { id: 'kael', name: 'Kael', kind: 'cast', domain: 'dark', heightM: 1.88, sleeve: true },
  { id: 'npc-operative-wind', name: 'Wind Operative', kind: 'operative', domain: 'wind', heightM: 1.66, sleeve: true },
  { id: 'npc-operative-water', name: 'Water Operative', kind: 'operative', domain: 'water', heightM: 1.73, sleeve: true },
  { id: 'npc-operative-earth', name: 'Earth Operative', kind: 'operative', domain: 'earth', heightM: 1.77, sleeve: true },
  { id: 'npc-operative-fire', name: 'Fire Operative', kind: 'operative', domain: 'fire', heightM: 1.70, sleeve: true },
  { id: 'npc-civilian-f1', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.64, sleeve: false },
  { id: 'npc-civilian-m1', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.77, sleeve: false },
  { id: 'npc-civilian-f2', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.55, sleeve: false },
  { id: 'npc-civilian-m2', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.81, sleeve: false },
  { id: 'npc-civilian-f3', name: 'Elder Resident', kind: 'civilian', domain: 'none', heightM: 1.58, sleeve: false },
  { id: 'npc-civilian-m3', name: 'Elder Resident', kind: 'civilian', domain: 'none', heightM: 1.72, sleeve: false },
  { id: 'npc-civilian-f4', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.60, sleeve: false },
  { id: 'npc-civilian-m4', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.82, sleeve: false },
]);
const BY_ID = new Map(REALISTIC_CHARACTERS.map((c) => [c.id, c]));
export function realisticCharacter(id: string): RealisticCharacterDef | null {
  return BY_ID.get(id.replace(/^realistic:/, '')) ?? null;
}
export function isRealisticBodyModel(bodyModel: string): boolean {
  return bodyModel.startsWith('realistic:') && BY_ID.has(bodyModel.slice(10));
}
/** Deterministic NPC pick for settlement crowds (seeded, stable). */
export function realisticNpcForSeed(seed: number, operative = false): RealisticCharacterDef {
  const pool = REALISTIC_CHARACTERS.filter((c) => c.kind === (operative ? 'operative' : 'civilian'));
  return pool[Math.abs(Math.floor(seed)) % pool.length];
}

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group | null>>();

async function loadSource(id: string): Promise<THREE.Group | null> {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const url = `${base}characters/realistic/${id}.glb.b64`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const b64 = (await res.text()).trim();
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const gltf = await loader.parseAsync(bytes.buffer as ArrayBuffer, '');
  return gltf.scene as THREE.Group;
}

/** Fresh skinned clone of a realistic character, or null on failure. */
export async function loadRealisticCharacter(
  id: string,
): Promise<{ group: THREE.Group; def: RealisticCharacterDef } | null> {
  const def = realisticCharacter(id);
  if (!def) return null;
  let pending = cache.get(def.id);
  if (!pending) {
    pending = loadSource(def.id).catch(() => null);
    cache.set(def.id, pending);
    pending.then((g) => { if (!g) cache.delete(def.id); });
  }
  const source = await pending;
  if (!source) return null;
  const group = cloneSkinned(source) as THREE.Group;
  group.traverse((obj) => {
    // Baked Sleeve bands export at the origin (armature-apply issue);
    // hide them and re-attach runtime bands to the forearm bone below.
    if (/Sleeve band/.test(obj.name)) obj.visible = false;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mesh.material = (Array.isArray(mesh.material)
        ? mats.map((m) => m.clone()) : mats[0].clone()) as THREE.Material;
      // sharpenRealisticMaterial — Sharpen: full anisotropy + correct colour space + HDRI response
      // so skin/cloth detail survives at glancing angles on phone GPUs.
      const cloned = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of cloned) {
        const mat = m as THREE.MeshStandardMaterial;
        if (mat.map) { mat.map.colorSpace = THREE.SRGBColorSpace; mat.map.anisotropy = 16; }
        if (mat.normalMap) { mat.normalMap.anisotropy = 16; mat.normalScale.set(1.15, 1.15); }
        if (mat.roughnessMap) mat.roughnessMap.anisotropy = 16;
        mat.envMapIntensity = 0.6;
      }
    }
  });
  if (def.sleeve) {
    const bone = group.getObjectByName('lowerarm_l');
    if (bone) {
      const colours: Record<string, number> = {
        wind: 0x3fae5a, water: 0x2f7fd0, earth: 0xc08a3e, fire: 0xd04a2f,
        dark: 0x7a1e2e, spirit: 0xb9a7ff,
      };
      const hex = colours[def.domain] ?? 0x2f7fd0;
      for (const y of [0.07, 0.16]) {
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(0.058, 0.054, 0.045, 16),
          new THREE.MeshStandardMaterial({
            color: hex, emissive: hex, emissiveIntensity: 1.2,
            roughness: 0.25, metalness: 0.4,
          }));
        band.name = 'Sleeve band runtime';
        band.position.set(0, y, 0);
        bone.add(band);
      }
    }
  }
  return { group, def };
}

export type RealisticAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'attack' | 'hit' | 'block' | 'cast' | 'dodge';

/**
 * Shared rig + shared animation (platinum 2026-12-17: "same animation
 * applied all models once fixed on one. Shared rig.").
 *
 * Every realistic model ships the SAME MakeHuman game_engine bone
 * names/hierarchy, fitted to its own body in Blender (joint helper
 * groups on, phenotype morphs baked into geometry, feet at y=0), so
 * this one procedural animation set drives all 20 cast/NPC bodies in
 * both games identically — fix a pose here and every model gets it.
 * No baked clips ship.
 *
 * Pose convention (verified numerically against the GLBs in Three.js):
 * pitch > 0 swings a limb FORWARD (+Z, the facing direction), bends
 * the elbow forward, and leans spine/head forward; knee bend and
 * toe-off are pitch < 0. Roll adducts arms toward the body
 * (left roll < 0, right roll > 0). Rotations are applied about axes
 * captured from world space at build, because raw bone-local Euler X
 * swings legs sideways and arms backward on this rig.
 *
 * Fluidity: poses are targets — every bone slerps toward its target
 * each frame (state changes blend instead of snapping), stride phase
 * is driven by actual speed, pelvis bobs/sways, feet pitch through
 * toe-off, and jump/attack have timed wind-up -> strike -> recover.
 */
const LIMB_BONES = new Set([
  'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
  'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r',
]);
interface BoneEntry {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
  pitchAxis: THREE.Vector3;
  rollAxis: THREE.Vector3;
  target: THREE.Quaternion;
}
export class RealisticAnimator {
  private bones = new Map<string, BoneEntry>();
  private phase = Math.random() * Math.PI * 2;
  private stateTime = 0;
  private pelvisRest: THREE.Vector3 | null = null;
  private pelvisUp: THREE.Vector3 | null = null;
  private pelvisSide: THREE.Vector3 | null = null;
  state: RealisticAnimState = 'idle';
  constructor(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    for (const name of ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
      'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r',
      'spine_02', 'head', 'pelvis']) {
      const bone = root.getObjectByName(name);
      if (!bone) continue;
      const invWorld = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
      this.bones.set(name, {
        bone,
        rest: bone.quaternion.clone(),
        pitchAxis: new THREE.Vector3(LIMB_BONES.has(name) ? -1 : 1, 0, 0)
          .applyQuaternion(invWorld).normalize(),
        rollAxis: new THREE.Vector3(0, 0, 1).applyQuaternion(invWorld).normalize(),
        target: bone.quaternion.clone(),
      });
      if (name === 'pelvis' && bone.parent) {
        this.pelvisRest = bone.position.clone();
        const invParent = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        this.pelvisUp = new THREE.Vector3(0, 1, 0).applyQuaternion(invParent);
        this.pelvisSide = new THREE.Vector3(1, 0, 0).applyQuaternion(invParent);
      }
    }
  }
  get hasBones(): boolean { return this.bones.size >= 8; }
  setState(state: RealisticAnimState): void {
    if (state !== this.state) { this.state = state; this.stateTime = 0; }
  }
  private pose(name: string, pitch: number, roll = 0): void {
    const e = this.bones.get(name);
    if (!e) return;
    const q = new THREE.Quaternion().setFromAxisAngle(e.pitchAxis, pitch)
      .multiply(new THREE.Quaternion().setFromAxisAngle(e.rollAxis, roll));
    e.target.copy(e.rest).multiply(q);
  }
  update(dt: number, speed = 0): void {
    const moving = this.state === 'walk' || this.state === 'run';
    const run = this.state === 'run';
    this.stateTime += dt;
    // Stride phase from real speed so feet roughly match ground travel.
    const freq = moving
      ? (speed > 0.1 ? THREE.MathUtils.clamp(3.2 + speed * 1.55, 5, 13) : (run ? 11 : 7.5))
      : 2.2;
    this.phase += dt * freq;
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const t = this.stateTime;
    let bob = 0; let sway = 0;
    if (moving) {
      const amp = run ? 0.72 : 0.48;
      this.pose('thigh_l', s * amp); this.pose('thigh_r', -s * amp);
      this.pose('calf_l', -0.08 - Math.max(0, -c) * amp * 0.95);
      this.pose('calf_r', -0.08 - Math.max(0, c) * amp * 0.95);
      this.pose('foot_l', -0.25 * Math.max(0, c) + 0.18 * Math.max(0, -s));
      this.pose('foot_r', -0.25 * Math.max(0, -c) + 0.18 * Math.max(0, s));
      this.pose('upperarm_l', -s * amp * 0.95, -0.30);
      this.pose('upperarm_r', s * amp * 0.95, 0.30);
      this.pose('lowerarm_l', (run ? 0.85 : 0.45) + Math.max(0, -s) * 0.3);
      this.pose('lowerarm_r', (run ? 0.85 : 0.45) + Math.max(0, s) * 0.3);
      this.pose('spine_02', run ? 0.16 : 0.06, s * 0.045);
      this.pose('head', run ? -0.10 : -0.03, -s * 0.03);
      this.pose('pelvis', 0.04, s * 0.06);
      bob = Math.abs(c) * (run ? 0.055 : 0.03);
      sway = s * 0.022;
    } else if (this.state === 'jump') {
      // Timed: crouch/anticipate -> extend up -> tuck -> reach to land.
      const k = Math.min(1, t / 0.55);
      const tuck = Math.sin(k * Math.PI);
      this.pose('thigh_l', 0.15 + tuck * 0.5); this.pose('thigh_r', -0.1 - tuck * 0.2);
      this.pose('calf_l', -0.25 - tuck * 0.65); this.pose('calf_r', -0.2 - tuck * 0.4);
      this.pose('foot_l', -0.35 * tuck); this.pose('foot_r', -0.35 * tuck);
      this.pose('upperarm_l', 0.4 + tuck * 1.9, -0.30);
      this.pose('upperarm_r', 0.4 + tuck * 1.9, 0.30);
      this.pose('lowerarm_l', 0.35); this.pose('lowerarm_r', 0.35);
      this.pose('spine_02', 0.12 * tuck); this.pose('head', -0.06 * tuck);
      this.pose('pelvis', 0.05, 0);
      bob = tuck * 0.03;
    } else if (this.state === 'attack' || this.state === 'cast') {
      // Wind-up -> strike -> recover over ~0.45s, then hold guard.
      const k = Math.min(1, t / 0.45);
      const strike = Math.sin(k * Math.PI * 0.85);
      const wind = Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.5) * (1 - strike);
      this.pose('upperarm_r', -0.55 * wind + 1.85 * strike, 0.18);
      this.pose('lowerarm_r', 0.9 * wind + 0.2 * strike);
      this.pose('upperarm_l', -0.35 * strike, -0.32);
      this.pose('lowerarm_l', 0.75);
      this.pose('thigh_l', 0.28 * strike); this.pose('thigh_r', -0.22 * strike);
      this.pose('calf_l', -0.3 * strike); this.pose('calf_r', -0.18 * strike);
      this.pose('foot_l', 0); this.pose('foot_r', -0.3 * strike);
      this.pose('spine_02', 0.22 * strike - 0.08 * wind, -0.14 * strike);
      this.pose('head', -0.04, 0.05 * strike);
      this.pose('pelvis', 0.05, -0.08 * strike);
      bob = -0.02 * strike;
    } else if (this.state === 'block') {
      this.pose('upperarm_l', 0.85, -0.18); this.pose('upperarm_r', 0.85, 0.18);
      this.pose('lowerarm_l', 1.25); this.pose('lowerarm_r', 1.25);
      this.pose('thigh_l', 0.32); this.pose('thigh_r', -0.24);
      this.pose('calf_l', -0.42); this.pose('calf_r', -0.32);
      this.pose('foot_l', 0.1); this.pose('foot_r', -0.25);
      this.pose('spine_02', 0.18); this.pose('head', 0.08);
      this.pose('pelvis', 0.06, 0);
      bob = -0.045;
    } else if (this.state === 'hit') {
      const flinch = Math.exp(-t * 5);
      this.pose('spine_02', -0.30 * flinch); this.pose('head', -0.24 * flinch);
      this.pose('upperarm_l', -0.55 * flinch, -0.45);
      this.pose('upperarm_r', -0.55 * flinch, 0.45);
      this.pose('lowerarm_l', 0.35); this.pose('lowerarm_r', 0.35);
      this.pose('thigh_l', -0.12 * flinch); this.pose('thigh_r', 0.10 * flinch);
      this.pose('calf_l', -0.18); this.pose('calf_r', -0.18);
      this.pose('foot_l', 0); this.pose('foot_r', 0);
      this.pose('pelvis', -0.06 * flinch, 0);
      bob = -0.02 * flinch;
    } else { // idle / dodge settle: breathing, weight shift, arm sway
      const breathe = Math.sin(this.phase) * 0.035;
      const shift = Math.sin(this.phase * 0.5) * 0.5 + 0.5;
      this.pose('upperarm_l', breathe, -0.30);
      this.pose('upperarm_r', -breathe, 0.30);
      this.pose('lowerarm_l', 0.16 + breathe); this.pose('lowerarm_r', 0.16 - breathe);
      this.pose('thigh_l', 0.02); this.pose('thigh_r', -0.02);
      this.pose('calf_l', -0.03); this.pose('calf_r', -0.03);
      this.pose('foot_l', 0); this.pose('foot_r', 0);
      this.pose('spine_02', breathe * 0.7, (shift - 0.5) * 0.05);
      this.pose('head', Math.sin(this.phase * 0.5) * 0.05, (shift - 0.5) * 0.04);
      this.pose('pelvis', 0.02, (shift - 0.5) * 0.07);
      bob = breathe * 0.35;
      sway = (shift - 0.5) * 0.03;
    }
    // Blend every bone toward its pose target (no state-change snaps).
    const rate = moving ? 16 : this.state === 'idle' ? 7 : 13;
    const blend = 1 - Math.exp(-dt * rate);
    for (const e of this.bones.values()) e.bone.quaternion.slerp(e.target, blend);
    const pelvis = this.bones.get('pelvis');
    if (pelvis && this.pelvisRest && this.pelvisUp && this.pelvisSide) {
      pelvis.bone.position.copy(this.pelvisRest)
        .addScaledVector(this.pelvisUp, bob)
        .addScaledVector(this.pelvisSide, sway);
    }
  }
}

export interface RealisticRigTarget {
  root: THREE.Group; bodyGroup: THREE.Group;
}
export interface RealisticHandle {
  readonly active: boolean;
  readonly ready: Promise<boolean>;
  setState: (state: { speed: number; grounded: boolean; attackAnim?: number;
    blockActive?: boolean; time?: number; crouching?: boolean }) => void;
  setElement: (el: string) => void;
  pulseSleeve: (intensity: number) => void;
  dispose: () => void;
}
/** Cast name in profile wins; demon hunter = Kael; else domain operative. */
export function realisticIdForProfile(
  profile: { name: string; sleeveElement?: string }, isDemonHunter = false,
): string {
  if (isDemonHunter) return 'kael';
  const n = profile.name.toLowerCase();
  for (const c of REALISTIC_CHARACTERS) {
    if (c.kind === 'cast' && n.includes(c.id)) return c.id;
  }
  if (/resident|civilian|elder|villager/.test(n)) {
    let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return realisticNpcForSeed(h).id;
  }
  const el = profile.sleeveElement ?? 'wind';
  return BY_ID.has(`npc-operative-${el}`) ? `npc-operative-${el}` : 'npc-operative-wind';
}
/**
 * Stream a realistic body over a procedural rig: procedural stays
 * visible until load, remains fallback on failure. Returns handle
 * with the same shape callers used for the KayKit body.
 */
export function attachRealisticCharacter(
  target: RealisticRigTarget,
  profile: { name: string; sleeveElement?: string; heightScale?: number },
  opts?: { isDemonHunter?: boolean },
): RealisticHandle {
  let active = false; let disposed = false;
  let group: THREE.Group | null = null;
  let animator: RealisticAnimator | null = null;
  let lastTime = 0;
  const ready = loadRealisticCharacter(realisticIdForProfile(profile, opts?.isDemonHunter))
    .then((loaded) => {
      if (!loaded || disposed) return false;
      group = loaded.group;
      const hs = THREE.MathUtils.clamp(profile.heightScale ?? 1, 0.88, 1.15);
      group.scale.setScalar(hs);
      target.root.add(group);
      animator = new RealisticAnimator(group);
      target.bodyGroup.visible = false;
      active = true;
      return true;
    }).catch(() => false);
  return {
    get active() { return active; },
    ready,
    setState(state) {
      if (!animator) return;
      const now = state.time ?? lastTime + 0.016;
      const dt = Math.min(0.05, Math.max(0, now - lastTime || 0.016));
      lastTime = now;
      animator.setState(
        (state.attackAnim ?? 0) > 0.05 ? 'attack'
        : state.blockActive ? 'block'
        : !state.grounded ? 'jump'
        : state.speed > 4.5 ? 'run'
        : state.speed > 0.25 ? 'walk' : 'idle');
      animator.update(dt, state.speed);
    },
    setElement() { /* baked Sleeve colour is authored per character */ },
    pulseSleeve(intensity) {
      group?.traverse((o) => {
        if (/Sleeve band/.test(o.name)) {
          const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (m?.emissiveIntensity !== undefined) m.emissiveIntensity = 1.2 + intensity * 2;
        }
      });
    },
    dispose() {
      disposed = true;
      if (group) target.root.remove(group);
      if (active) target.bodyGroup.visible = true;
      active = false;
    },
  };
}

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

/**
 * Realistic cast + NPCs — MakeHuman CC0 system assets via MPFB2
 * (build-time only; MPFB code is GPL and never ships), decimated to
 * ~8-12k tris, 256px textures, glowing Sleeve bands skinned to the
 * LEFT forearm (lowerarm_l, never mirrored) for cast/operatives.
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
  { id: 'ajaye', name: 'Ajaye', kind: 'cast', domain: 'spirit', heightM: 1.61, sleeve: true },
  { id: 'korb', name: 'Korb', kind: 'cast', domain: 'wind', heightM: 1.79, sleeve: true },
  { id: 'ella', name: 'Ella', kind: 'cast', domain: 'water', heightM: 1.59, sleeve: true },
  { id: 'oscar', name: 'Oscar', kind: 'cast', domain: 'fire', heightM: 1.78, sleeve: true },
  { id: 'reegan', name: 'Reegan', kind: 'cast', domain: 'water', heightM: 1.74, sleeve: true },
  { id: 'sensei', name: 'Sensei', kind: 'cast', domain: 'spirit', heightM: 1.70, sleeve: true },
  { id: 'lex', name: 'Lex', kind: 'cast', domain: 'wind', heightM: 1.76, sleeve: true },
  { id: 'kael', name: 'Kael', kind: 'cast', domain: 'dark', heightM: 1.86, sleeve: true },
  { id: 'npc-operative-wind', name: 'Wind Operative', kind: 'operative', domain: 'wind', heightM: 1.72, sleeve: true },
  { id: 'npc-operative-water', name: 'Water Operative', kind: 'operative', domain: 'water', heightM: 1.73, sleeve: true },
  { id: 'npc-operative-earth', name: 'Earth Operative', kind: 'operative', domain: 'earth', heightM: 1.68, sleeve: true },
  { id: 'npc-operative-fire', name: 'Fire Operative', kind: 'operative', domain: 'fire', heightM: 1.75, sleeve: true },
  { id: 'npc-civilian-f1', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.65, sleeve: false },
  { id: 'npc-civilian-m1', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.72, sleeve: false },
  { id: 'npc-civilian-f2', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.62, sleeve: false },
  { id: 'npc-civilian-m2', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.80, sleeve: false },
  { id: 'npc-civilian-f3', name: 'Elder Resident', kind: 'civilian', domain: 'none', heightM: 1.58, sleeve: false },
  { id: 'npc-civilian-m3', name: 'Elder Resident', kind: 'civilian', domain: 'none', heightM: 1.66, sleeve: false },
  { id: 'npc-civilian-f4', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.74, sleeve: false },
  { id: 'npc-civilian-m4', name: 'Settlement Resident', kind: 'civilian', domain: 'none', heightM: 1.76, sleeve: false },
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
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mesh.material = (Array.isArray(mesh.material)
        ? mats.map((m) => m.clone()) : mats[0].clone()) as THREE.Material;
    }
  });
  return { group, def };
}

export type RealisticAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'attack' | 'hit' | 'block' | 'cast' | 'dodge';

/**
 * Procedural bone animation for the MakeHuman game_engine rig
 * (no baked clips ship): idle breathing/sway, walk/run arm+leg
 * swing with calf bend, jump tuck, attack/cast right-arm strike,
 * block guard, hit flinch. Rest quaternions are captured at build.
 */
export class RealisticAnimator {
  private bones = new Map<string, THREE.Object3D>();
  private rest = new Map<string, THREE.Quaternion>();
  private phase = Math.random() * Math.PI * 2;
  state: RealisticAnimState = 'idle';
  constructor(root: THREE.Object3D) {
    for (const name of ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
      'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'spine_02', 'head', 'pelvis']) {
      const bone = root.getObjectByName(name);
      if (bone) { this.bones.set(name, bone); this.rest.set(name, bone.quaternion.clone()); }
    }
  }
  get hasBones(): boolean { return this.bones.size >= 8; }
  setState(state: RealisticAnimState): void { this.state = state; }
  private pose(name: string, x: number, z = 0): void {
    const bone = this.bones.get(name); const rest = this.rest.get(name);
    if (!bone || !rest) return;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, z));
    bone.quaternion.copy(rest).multiply(q);
  }
  update(dt: number, speed = 0): void {
    const moving = this.state === 'walk' || this.state === 'run';
    const freq = this.state === 'run' ? 11 : 7.5;
    const amp = this.state === 'run' ? 0.75 : 0.5;
    this.phase += dt * (moving ? freq : 2.2);
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    if (moving) {
      this.pose('thigh_l', s * amp); this.pose('thigh_r', -s * amp);
      this.pose('calf_l', Math.max(0, -c) * amp * 0.9);
      this.pose('calf_r', Math.max(0, c) * amp * 0.9);
      this.pose('upperarm_l', -s * amp * 0.8); this.pose('upperarm_r', s * amp * 0.8);
      this.pose('lowerarm_l', -0.35 - Math.max(0, s) * 0.3);
      this.pose('lowerarm_r', -0.35 - Math.max(0, -s) * 0.3);
      this.pose('spine_02', this.state === 'run' ? 0.14 : 0.05);
      this.pose('head', this.state === 'run' ? -0.08 : 0);
    } else if (this.state === 'jump') {
      this.pose('thigh_l', -0.55); this.pose('thigh_r', 0.25);
      this.pose('calf_l', 0.8); this.pose('calf_r', 0.45);
      this.pose('upperarm_l', -0.7, 0.35); this.pose('upperarm_r', -0.7, -0.35);
      this.pose('lowerarm_l', -0.4); this.pose('lowerarm_r', -0.4);
      this.pose('spine_02', 0.1); this.pose('head', 0);
    } else if (this.state === 'attack' || this.state === 'cast') {
      const strike = Math.sin(Math.min(1, Math.abs(s)) * Math.PI);
      this.pose('upperarm_r', -1.9 * strike - 0.2);
      this.pose('lowerarm_r', -0.25);
      this.pose('upperarm_l', 0.45); this.pose('lowerarm_l', -0.7);
      this.pose('thigh_l', -0.22); this.pose('thigh_r', 0.18);
      this.pose('calf_l', 0.25); this.pose('calf_r', 0.15);
      this.pose('spine_02', 0.18 * strike); this.pose('head', 0);
    } else if (this.state === 'block') {
      this.pose('upperarm_l', -0.85, 0.25); this.pose('upperarm_r', -0.85, -0.25);
      this.pose('lowerarm_l', -1.15); this.pose('lowerarm_r', -1.15);
      this.pose('thigh_l', -0.3); this.pose('thigh_r', 0.22);
      this.pose('calf_l', 0.4); this.pose('calf_r', 0.3);
      this.pose('spine_02', 0.16); this.pose('head', 0.08);
    } else if (this.state === 'hit') {
      this.pose('spine_02', -0.28); this.pose('head', -0.22);
      this.pose('upperarm_l', 0.5, 0.3); this.pose('upperarm_r', 0.5, -0.3);
      this.pose('lowerarm_l', -0.3); this.pose('lowerarm_r', -0.3);
      this.pose('thigh_l', 0.12); this.pose('thigh_r', -0.1);
      this.pose('calf_l', 0.15); this.pose('calf_r', 0.15);
    } else { // idle / dodge settle
      const breathe = Math.sin(this.phase) * 0.03;
      this.pose('upperarm_l', breathe, 0.05); this.pose('upperarm_r', -breathe, -0.05);
      this.pose('lowerarm_l', -0.14); this.pose('lowerarm_r', -0.14);
      this.pose('thigh_l', 0); this.pose('thigh_r', 0);
      this.pose('calf_l', 0.02); this.pose('calf_r', 0.02);
      this.pose('spine_02', breathe * 0.6);
      this.pose('head', Math.sin(this.phase * 0.5) * 0.04);
    }
    void speed;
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

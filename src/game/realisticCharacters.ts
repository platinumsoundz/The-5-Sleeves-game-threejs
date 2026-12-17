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

export const REALISTIC_ANIM_STATES = [
  'idle', 'walk', 'run', 'sprint', 'crouch', 'crouchWalk',
  'jump', 'fall', 'land', 'climb', 'ledge', 'glide', 'slide',
  'vault', 'wallrun', 'swim', 'ride', 'sit', 'dodge',
  'attack', 'kick', 'throw', 'cast', 'aim', 'block', 'hit', 'emote',
] as const;
export type RealisticAnimState = typeof REALISTIC_ANIM_STATES[number];

/** Per-frame context a pose can react to (all optional). */
export interface RealisticAnimOptions {
  /** 1..4 story combo step — varies the attack pose. */
  comboStep?: number;
  /** Fighter move id ('lp'|'mp'|'hp'|'lk'|'mk'|'hk'|'throw'|...). */
  fightMove?: string | null;
  /** Wall-run side: -1 wall on left, +1 wall on right. */
  wallSide?: number;
  /** Vertical velocity m/s (rise > 0) — shapes jump/fall/glide. */
  verticalSpeed?: number;
  /** Dampen bob/sway/breathing and blend faster. */
  reducedMotion?: boolean;
}

/**
 * Rich movement/combat input both games already compute. The handle
 * and Three.js characterBuilder resolve this to ONE animator state
 * via resolveRealisticAnimState, so every model in both games gets
 * the same fluid movement set (platinum 2026-12-17: walk run sprint
 * crouch jump climb glide ride sit and attacks, same animation
 * applied to all models once fixed on one).
 */
export interface RealisticAnimInput extends RealisticAnimOptions {
  speed?: number;
  grounded?: boolean;
  sprinting?: boolean;
  crouching?: boolean;
  climbing?: boolean;
  ledgeHanging?: boolean;
  gliding?: boolean;
  sliding?: boolean;
  vaulting?: boolean;
  wallRunning?: boolean;
  swimming?: boolean;
  mounted?: boolean;
  seated?: boolean;
  dashing?: boolean;
  aiming?: boolean;
  attackAnim?: number;
  castAnim?: number;
  blockActive?: boolean;
  hitAnim?: number;
  emoteAnim?: number;
  time?: number;
}

/** Priority: hurt/ride/sit hold the body, then combat, then parkour/
 *  air/water, then locomotion. Airborne with no vertical speed uses
 *  the caller's airborne time (jump pose, then fall). */
export function resolveRealisticAnimState(
  input: RealisticAnimInput, airborneTime = 0,
): RealisticAnimState {
  const speed = Math.abs(input.speed ?? 0);
  if ((input.hitAnim ?? 0) > 0.02) return 'hit';
  if (input.mounted) return 'ride';
  if (input.seated) return 'sit';
  if ((input.attackAnim ?? 0) > 0.05) {
    const fm = input.fightMove;
    if (fm === 'lk' || fm === 'mk' || fm === 'hk') return 'kick';
    if (fm === 'throw') return 'throw';
    if (fm === 'special' || fm === 'super') return 'cast';
    if (!fm && (input.comboStep ?? 1) === 3) return 'kick';
    return 'attack';
  }
  if ((input.castAnim ?? 0) > 0.02) return 'cast';
  if (input.aiming) return 'aim';
  if (input.blockActive) return 'block';
  if (input.swimming) return 'swim';
  if (input.ledgeHanging) return 'ledge';
  if (input.climbing) return 'climb';
  if (input.gliding) return 'glide';
  if (input.sliding) return 'slide';
  if (input.vaulting) return 'vault';
  if (input.wallRunning || (input.wallSide ?? 0) !== 0) return 'wallrun';
  if (input.dashing) return 'dodge';
  if (input.grounded === false) {
    const vy = input.verticalSpeed;
    if (vy !== undefined) return vy < -2.2 ? 'fall' : 'jump';
    return airborneTime > 0.5 ? 'fall' : 'jump';
  }
  if (input.crouching) return speed > 0.3 ? 'crouchWalk' : 'crouch';
  if ((input.emoteAnim ?? 0) > 0.02 && speed <= 0.3) return 'emote';
  if (speed > 0.25 && (input.sprinting || speed >= 7.4)) return 'sprint';
  if (speed > 4.4) return 'run';
  if (speed > 0.25) return 'walk';
  return 'idle';
}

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
 * Full movement set: idle/walk/run/sprint, crouch + crouch-walk,
 * jump/fall/land, climb, ledge hang, glide, slide, vault, wall-run,
 * swim, ride (mount), sit (vehicle/chair), dodge/dash, and combat
 * attack (combo-step variants)/kick/throw/cast/aim/block/hit/emote.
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
 * each frame at a per-state rate (state changes blend instead of
 * snapping), stride/climb/swim phase is driven by actual speed,
 * pelvis bobs/sways/drops per state, feet pitch through toe-off,
 * and jump/land/vault/dodge/attack have timed wind-up -> strike ->
 * recover. Landing is detected from the grounded transition so a
 * fall always absorbs into the next locomotion state.
 */
const LIMB_BONES = new Set([
  'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
  'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r',
  'ball_l', 'ball_r',
]);
const ANIMATOR_BONES = [
  'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
  'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r',
  'ball_l', 'ball_r', 'spine_01', 'spine_02', 'spine_03',
  'neck_01', 'head', 'pelvis',
] as const;
/** Slerp rate per state: combat/land snap fast, rest states settle. */
const BLEND_RATES: Readonly<Record<RealisticAnimState, number>> = Object.freeze({
  idle: 7, walk: 15, run: 16, sprint: 17, crouch: 11, crouchWalk: 13,
  jump: 13, fall: 10, land: 20, climb: 11, ledge: 9, glide: 9,
  slide: 15, vault: 17, wallrun: 16, swim: 11, ride: 9, sit: 8,
  dodge: 19, attack: 20, kick: 20, throw: 17, cast: 15, aim: 14,
  block: 16, hit: 20, emote: 9,
});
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
  private landTime = -1;
  private pelvisRest: THREE.Vector3 | null = null;
  private pelvisUp: THREE.Vector3 | null = null;
  private pelvisSide: THREE.Vector3 | null = null;
  private opts: RealisticAnimOptions = {};
  state: RealisticAnimState = 'idle';
  constructor(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    for (const name of ANIMATOR_BONES) {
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
  setState(state: RealisticAnimState, opts?: RealisticAnimOptions): void {
    if (opts) this.opts = { ...this.opts, ...opts };
    if (state !== this.state) {
      // Air -> ground absorbs: brief land pose, then the new state.
      if ((this.state === 'fall' || this.state === 'jump')
        && (state === 'idle' || state === 'walk' || state === 'run'
          || state === 'sprint' || state === 'crouch')) {
        this.landTime = 0;
      }
      this.state = state;
      this.stateTime = 0;
    }
  }
  private pose(name: string, pitch: number, roll = 0): void {
    const e = this.bones.get(name);
    if (!e) return;
    const q = new THREE.Quaternion().setFromAxisAngle(e.pitchAxis, pitch)
      .multiply(new THREE.Quaternion().setFromAxisAngle(e.rollAxis, roll));
    e.target.copy(e.rest).multiply(q);
  }
  /** Torso pitch/roll spread over the spine chain, neck countering. */
  private torso(pitch: number, roll = 0, headPitch = 0, headRoll = 0): void {
    this.pose('spine_01', pitch * 0.35, roll * 0.35);
    this.pose('spine_02', pitch * 0.4, roll * 0.4);
    this.pose('spine_03', pitch * 0.25, roll * 0.25);
    this.pose('neck_01', -pitch * 0.3 + headPitch * 0.4, headRoll * 0.4);
    this.pose('head', -pitch * 0.35 + headPitch, headRoll);
  }
  private arms(lPitch: number, lElbow: number, rPitch: number, rElbow: number,
    spread = 0.30): void {
    this.pose('upperarm_l', lPitch, -spread);
    this.pose('upperarm_r', rPitch, spread);
    this.pose('lowerarm_l', lElbow);
    this.pose('lowerarm_r', rElbow);
  }
  private legs(lThigh: number, lCalf: number, rThigh: number, rCalf: number,
    lFoot = 0, rFoot = 0): void {
    this.pose('thigh_l', lThigh); this.pose('thigh_r', rThigh);
    this.pose('calf_l', lCalf); this.pose('calf_r', rCalf);
    this.pose('foot_l', lFoot); this.pose('foot_r', rFoot);
    this.pose('ball_l', Math.min(0, lFoot) * 0.7);
    this.pose('ball_r', Math.min(0, rFoot) * 0.7);
  }
  update(dt: number, speed = 0, opts?: RealisticAnimOptions): void {
    if (opts) this.opts = { ...this.opts, ...opts };
    const o = this.opts;
    const calm = o.reducedMotion ? 0.4 : 1;
    const state = this.landTime >= 0 ? 'land' : this.state;
    this.stateTime += dt;
    if (this.landTime >= 0) {
      this.landTime += dt;
      if (this.landTime > 0.34) this.landTime = -1;
    }
    const loco = state === 'walk' || state === 'run' || state === 'sprint'
      || state === 'crouchWalk' || state === 'wallrun';
    // Phase from real speed so feet/hands roughly match ground travel.
    const freq = loco
      ? (speed > 0.1
        ? THREE.MathUtils.clamp(3.0 + speed * 1.45, 4.6, 14.5)
        : state === 'sprint' ? 13 : state === 'run' ? 11 : 7.5)
      : state === 'climb' ? THREE.MathUtils.clamp(2.6 + speed * 1.6, 3.2, 7)
      : state === 'swim' ? THREE.MathUtils.clamp(2.4 + speed * 1.1, 2.8, 6)
      : state === 'ride' ? THREE.MathUtils.clamp(2.2 + speed * 0.85, 2.4, 9)
      : 2.2;
    this.phase += dt * freq;
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const t = this.stateTime;
    let bob = 0; let sway = 0;
    // Neutral base every frame; branches override what they move.
    this.arms(0, 0.16, 0, 0.16);
    this.legs(0.01, -0.04, -0.01, -0.04);
    this.torso(0.02);
    this.pose('pelvis', 0.02, 0);

    if (loco || state === 'crouch') {
      const crouch = state === 'crouch' || state === 'crouchWalk';
      const amp = (state === 'sprint' ? 0.98 : state === 'run' || state === 'wallrun'
        ? 0.74 : state === 'crouchWalk' ? 0.42 : 0.5) * (crouch ? 0.9 : 1);
      const lean = state === 'sprint' ? 0.30 : state === 'run' ? 0.17
        : crouch ? 0.44 : 0.07;
      const drop = crouch ? -0.22 : 0;
      const stride = state === 'crouch' ? 0 : s * amp;
      this.legs(
        stride + (crouch ? 0.62 : 0),
        -0.08 - Math.max(0, -c) * amp * 0.95 - (crouch ? 0.72 : 0),
        -stride + (crouch ? 0.5 : 0),
        -0.08 - Math.max(0, c) * amp * 0.95 - (crouch ? 0.6 : 0),
        -0.25 * Math.max(0, c) + 0.18 * Math.max(0, -s) + (crouch ? 0.3 : 0),
        -0.25 * Math.max(0, -c) + 0.18 * Math.max(0, s) + (crouch ? 0.27 : 0));
      const elbow = state === 'sprint' ? 1.18 : state === 'run' ? 0.88
        : crouch ? 0.55 : 0.46;
      this.arms(
        -stride * 0.92 + (crouch ? -0.18 : 0), elbow + Math.max(0, -s) * 0.3,
        stride * 0.92 + (crouch ? 0.22 : 0), elbow + Math.max(0, s) * 0.3,
        state === 'wallrun' ? 0.62 : 0.30);
      const wallRoll = state === 'wallrun' ? (o.wallSide ?? 0) * 0.2 : 0;
      this.torso(lean, s * 0.045 + wallRoll, -lean * 0.55, -s * 0.03);
      this.pose('pelvis', 0.05 + (crouch ? 0.22 : 0), s * 0.06 + wallRoll * 0.5);
      bob = drop + Math.abs(c) * (state === 'sprint' ? 0.07
        : state === 'run' ? 0.055 : 0.03) * calm;
      sway = s * 0.022 * calm;
    } else if (state === 'jump' || state === 'fall') {
      const vy = o.verticalSpeed ?? (state === 'fall' ? -5 : 3);
      const rise = THREE.MathUtils.clamp(vy / 6, -1, 1);
      const tuck = state === 'jump' ? Math.sin(Math.min(1, t / 0.55) * Math.PI) : 0.25;
      const flail = state === 'fall' ? Math.sin(this.phase * 1.7) * 0.22 * calm : 0;
      this.legs(0.18 + tuck * 0.55 + flail, -0.3 - tuck * 0.7,
        -0.14 - tuck * 0.25 - flail, -0.24 - tuck * 0.45,
        -0.35 * tuck, -0.35 * tuck);
      this.arms((state === 'fall' ? 1.55 : 0.5 + tuck * 1.8 + rise * 0.5) + flail, 0.4,
        (state === 'fall' ? 1.55 : 0.5 + tuck * 1.8 + rise * 0.5) - flail, 0.4,
        state === 'fall' ? 0.72 : 0.34);
      this.torso(0.1 * tuck - rise * 0.08, flail * 0.3, -0.05);
      this.pose('pelvis', 0.05, flail * 0.4);
      bob = tuck * 0.03;
    } else if (state === 'land') {
      // Absorb: deep knee/hip bend + arms swing down, then recover.
      const k = Math.min(1, Math.max(0, this.landTime) / 0.34);
      const absorb = Math.sin(k * Math.PI);
      this.legs(0.6 * absorb, -0.85 * absorb, 0.48 * absorb, -0.75 * absorb,
        0.4 * absorb, 0.36 * absorb);
      this.arms(-0.5 * absorb, 0.5, -0.5 * absorb, 0.5, 0.42);
      this.torso(0.38 * absorb, 0, -0.12 * absorb);
      this.pose('pelvis', 0.28 * absorb, 0);
      bob = -0.17 * absorb;
    } else if (state === 'climb') {
      // Hand-over-hand: opposite arm/leg reach, body close to wall.
      this.arms(2.45 + s * 0.5, 0.55 + Math.max(0, -s) * 0.75,
        2.45 - s * 0.5, 0.55 + Math.max(0, s) * 0.75, 0.78);
      this.legs(0.72 - s * 0.42, -0.95 - Math.max(0, s) * 0.4,
        0.72 + s * 0.42, -0.95 - Math.max(0, -s) * 0.4, 0.3, 0.3);
      this.torso(0.2, s * 0.07, -0.18, -s * 0.04);
      this.pose('pelvis', 0.14, s * 0.09);
      bob = (-0.06 + Math.abs(c) * 0.045) * calm;
      sway = s * 0.03 * calm;
    } else if (state === 'ledge') {
      const dangle = Math.sin(this.phase * 1.3) * 0.09 * calm;
      this.arms(2.65, 0.18, 2.65, 0.18, 0.82);
      this.legs(0.14 + dangle, -0.28, -0.06 - dangle, -0.2, -0.15, -0.15);
      this.torso(-0.04, dangle * 0.5, -0.14);
      this.pose('pelvis', -0.02, dangle);
      bob = -0.04;
      sway = dangle * 0.35;
    } else if (state === 'glide') {
      const bank = Math.sin(this.phase * 0.8) * 0.06 * calm;
      this.arms(2.45, 0.3, 2.45, 0.3, 0.5);
      this.legs(-0.22 + bank, -0.38, -0.3 - bank, -0.45, -0.4, -0.4);
      this.torso(0.34, bank, -0.3);
      this.pose('pelvis', 0.16, bank * 1.4);
      bob = Math.sin(this.phase) * 0.02 * calm;
    } else if (state === 'slide') {
      this.legs(1.28, -0.1, 0.2, -1.05, 0.25, 0.35);
      this.arms(-0.65, 0.45, 0.35, 0.7, 0.55);
      this.torso(-0.3, 0.1, 0.16);
      this.pose('pelvis', -0.18, 0.08);
      bob = -0.36;
    } else if (state === 'vault') {
      const k = Math.min(1, t / 0.45);
      const over = Math.sin(k * Math.PI);
      this.arms(0.95 * over, 0.35, 0.95 * over, 0.35, 0.24);
      this.legs(0.95 * over, -1.25 * over, -0.35 * over, -0.7 * over,
        0.3 * over, -0.3 * over);
      this.torso(0.52 * over, 0, -0.2 * over);
      this.pose('pelvis', 0.3 * over, 0);
      bob = 0.08 * over;
    } else if (state === 'swim') {
      // Freestyle: alternating overhead reach, flutter kick, prone lean.
      this.arms(2.35 + s * 0.85, 0.45 + Math.max(0, -c) * 0.8,
        2.35 - s * 0.85, 0.45 + Math.max(0, c) * 0.8, 0.55);
      const flutter = Math.sin(this.phase * 2.2) * 0.3;
      this.legs(-0.12 + flutter, -0.3 - Math.max(0, flutter) * 0.5,
        -0.12 - flutter, -0.3 - Math.max(0, -flutter) * 0.5, -0.55, -0.55);
      this.torso(0.72, s * 0.14, -0.5, s * 0.1);
      this.pose('pelvis', 0.3, s * 0.12);
      bob = -0.2 + Math.sin(this.phase * 2) * 0.025 * calm;
      sway = s * 0.02 * calm;
    } else if (state === 'ride') {
      // Seated astride: knees bent, hands forward to reins, gallop bob.
      const gallop = Math.sin(this.phase) * Math.min(1, speed / 6) * calm;
      this.legs(1.02, -1.18, 1.02, -1.18, 0.28, 0.28);
      this.arms(0.58 + gallop * 0.08, 0.52, 0.58 + gallop * 0.08, 0.52, 0.26);
      this.torso(0.08 + Math.min(0.12, speed * 0.011) + gallop * 0.05,
        gallop * 0.03, -0.08);
      this.pose('pelvis', 0.1, gallop * 0.05);
      bob = -0.16 + Math.abs(Math.cos(this.phase)) * 0.035
        * Math.min(1, speed / 5) * calm;
      sway = gallop * 0.018;
    } else if (state === 'sit') {
      const breathe = Math.sin(this.phase) * 0.03 * calm;
      this.legs(1.42, -1.42, 1.42, -1.42, 0.06, 0.06);
      this.arms(0.42 + breathe, 0.38, 0.42 - breathe, 0.38, 0.28);
      this.torso(0.08 + breathe * 0.6, 0, -0.02);
      this.pose('pelvis', 0.34, 0);
      bob = -0.34 + breathe * 0.3;
    } else if (state === 'dodge') {
      const k = Math.min(1, t / 0.4);
      const burst = Math.sin(k * Math.PI);
      this.legs(0.85 * burst, -0.5 * burst, -0.65 * burst, -0.35 * burst,
        0.2 * burst, -0.45 * burst);
      this.arms(-0.8 * burst, 0.7, 0.9 * burst, 0.9, 0.4);
      this.torso(0.42 * burst, -0.12 * burst, -0.14 * burst);
      this.pose('pelvis', 0.24 * burst, -0.1 * burst);
      bob = -0.14 * burst;
    } else if (state === 'attack' || state === 'kick' || state === 'throw') {
      // Wind-up -> strike -> recover over ~0.45s, then hold guard.
      const k = Math.min(1, t / 0.45);
      const strike = Math.sin(k * Math.PI * 0.85);
      const wind = Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.5) * (1 - strike);
      const fm = o.fightMove;
      const step = o.comboStep ?? 1;
      if (state === 'kick') {
        const high = fm === 'hk' ? 1.75 : fm === 'mk' ? 1.45 : 1.2;
        this.legs(-0.12, -0.22, -0.45 * wind + high * strike,
          -1.15 * wind - 0.12 * strike, 0.1, -0.5 * strike);
        this.arms(0.75, 1.05, -0.35 * strike, 0.8, 0.48);
        this.torso(-0.2 * strike, -0.16 * strike, 0.06);
        this.pose('pelvis', -0.06, -0.2 * strike);
        bob = -0.03 + 0.05 * strike;
      } else if (state === 'throw') {
        const grab = Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5);
        this.arms(1.45 * grab - 0.5 * strike, 0.25 + 0.85 * strike,
          1.45 * grab - 0.5 * strike, 0.25 + 0.85 * strike, 0.2);
        this.legs(0.3 * strike, -0.35 * strike, -0.25 * strike, -0.25 * strike,
          0.1, -0.3 * strike);
        this.torso(0.3 * grab - 0.18 * strike, 0.12 * strike, -0.04);
        this.pose('pelvis', 0.12, 0.08 * strike);
        bob = -0.04 * grab;
      } else {
        // Combo variants: 1 left jab, 2 right cross, 4 heavy overhead;
        // fighter lp/mp/hp mirror the same shapes.
        const leftLead = fm === 'lp' || (!fm && step === 1);
        const heavy = fm === 'hp' || (!fm && step >= 4);
        const lead = -0.55 * wind + (heavy ? 2.15 : 1.78) * strike;
        const rear = 0.55 + 0.3 * strike;
        this.arms(leftLead ? lead : rear, leftLead ? 0.15 + 0.8 * wind : 1.05,
          leftLead ? rear : lead, leftLead ? 1.05 : 0.15 + 0.8 * wind, 0.2);
        this.legs(0.3 * strike, -0.32 * strike, -0.24 * strike, -0.2 * strike,
          0.08, -0.32 * strike);
        this.torso((heavy ? 0.34 : 0.22) * strike - 0.08 * wind,
          (leftLead ? 0.16 : -0.16) * strike, -0.04);
        this.pose('pelvis', 0.06, (leftLead ? 0.1 : -0.1) * strike);
        bob = -0.025 * strike;
      }
    } else if (state === 'cast' || state === 'aim') {
      // Sleeve arm (LEFT, never mirrored) extended to channel/aim.
      const pulse = state === 'cast' ? Math.sin(this.phase * 5) * 0.07 * calm : 0;
      const crouchAim = state === 'aim' ? 0.16 : 0;
      this.arms(1.52 + pulse, 0.12, state === 'aim' ? 1.05 : -0.3, 0.85, 0.18);
      this.legs(0.24 + crouchAim, -0.34 - crouchAim, -0.2, -0.26, 0.08, -0.28);
      this.torso(0.16 + crouchAim, 0.07, -0.06);
      this.pose('pelvis', 0.08, 0.08);
      bob = -0.03 - crouchAim * 0.4;
    } else if (state === 'block') {
      this.arms(0.85, 1.3, 0.85, 1.3, 0.16);
      this.legs(0.28, -0.38, -0.18, -0.28, 0.1, -0.2);
      this.torso(0.2, -0.1, 0.1);
      this.pose('pelvis', 0.14, -0.06);
      bob = -0.07;
    } else if (state === 'hit') {
      const flinch = Math.exp(-t * 5);
      this.arms(-0.6 * flinch, 0.4, -0.6 * flinch, 0.4, 0.46);
      this.legs(-0.14 * flinch, -0.2, 0.12 * flinch, -0.2);
      this.torso(-0.32 * flinch, 0.08 * flinch, -0.2 * flinch);
      this.pose('pelvis', -0.08 * flinch, 0.05 * flinch);
      bob = -0.025 * flinch;
    } else if (state === 'emote') {
      const wave = Math.sin(this.phase * 4.5) * 0.45 * calm;
      this.arms(0.06, 0.25, 2.55, 0.55 + wave, 0.65);
      this.legs(0.03, -0.05, -0.03, -0.05);
      this.torso(0.02, -0.05, -0.04, -0.06);
      this.pose('pelvis', 0.02, Math.sin(this.phase) * 0.04 * calm);
      bob = Math.abs(Math.sin(this.phase * 2.25)) * 0.02 * calm;
    } else { // idle: breathing, weight shift, arm sway
      const breathe = Math.sin(this.phase) * 0.035 * calm;
      const shift = Math.sin(this.phase * 0.5) * 0.5 + 0.5;
      this.arms(breathe, 0.16 + breathe, -breathe, 0.16 - breathe);
      this.legs(0.02, -0.04, -0.02, -0.04);
      this.torso(0.02 + breathe * 0.7, (shift - 0.5) * 0.05,
        Math.sin(this.phase * 0.5) * 0.05, (shift - 0.5) * 0.04);
      this.pose('pelvis', 0.02, (shift - 0.5) * 0.07);
      bob = breathe * 0.35;
      sway = (shift - 0.5) * 0.03 * calm;
    }
    // Blend every bone toward its pose target (no state-change snaps).
    const rate = BLEND_RATES[state] * (o.reducedMotion ? 1.7 : 1);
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
  setState: (state: RealisticAnimInput & { speed: number; grounded: boolean }) => void;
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
  let airborneTime = 0;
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
      airborneTime = state.grounded ? 0 : airborneTime + dt;
      animator.setState(resolveRealisticAnimState(state, airborneTime), state);
      animator.update(dt, state.speed, state);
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

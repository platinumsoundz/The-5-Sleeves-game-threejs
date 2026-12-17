import * as THREE from 'three';
import { CharacterConfig, ElementDomain } from '../types/game';
import { DOMAINS } from './canon';
import { modelManager } from './assetLoader';
import {
  KaykitAnimator, isKaykitHiddenNode, kaykitModelUrl, kaykitOperative,
  type KaykitAnimState,
} from './kaykitOperatives';
import {
  RealisticAnimator, isRealisticBodyModel, loadRealisticCharacter,
  resolveRealisticAnimState,
} from './realisticCharacters';
import type { EmotePose, WardrobeVisual } from './wardrobe';
import {
  blendPoseValue, createAnimationBlend, createBlendWeights, locomotionWeightsInto,
  type AnimationBlend, type BlendStateId, type BlendWeights, type MutableBlendWeights,
} from './graphicsReferencePatterns';
import {
  FACE_LAYOUT, WEAPON_SOCKETS, materialParams, type WeaponSocketId,
} from './visualOverhaul';

export interface ArticulatedCharacter {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  headGroup: THREE.Group;
  sleeveMesh: THREE.Mesh | null;
  sleeveGlowLight: THREE.PointLight | null;
  weaponAnchor: THREE.Group;
  /** Named weapon sockets (visualOverhaul WEAPON_SOCKETS): hand anchor
   *  plus back/hip/shoulder sheaths, identical placement in legacy 3D. */
  sockets?: Partial<Record<WeaponSocketId, THREE.Group>>;
  cipherOrb: THREE.Group | null;
  gliderMesh: THREE.Group | null;
  isProcedural: boolean;
  hitMaterials: THREE.MeshStandardMaterial[];
  /** Materials the wardrobe outfit colour recolours (jacket / tinted GLB
   *  parts). Never skin, never the Sleeve — its colour is the domain's. */
  outfitMaterials: THREE.MeshStandardMaterial[];
  /** Canon/Character Studio outfit colour, restored by the default outfit. */
  baseOutfitColor: string;
  /** Set only for KayKit CC0 operative bodies (kaykitOperatives.ts):
   *  drives the embedded idle/walk/run/jump/combat clips. Null/absent
   *  for procedural and local-GLB rigs, which pose procedurally. */
  kaykitAnimator?: KaykitAnimator | null;
  /** Realistic MakeHuman cast/NPC body (realisticCharacters.ts). */
  realisticAnimator?: RealisticAnimator | null;
}

export interface RigAnimInput {
  speed: number;
  isGrounded: boolean;
  isWallRunning: boolean;
  isClimbing?: boolean;
  isLedgeHanging?: boolean;
  isGliding?: boolean;
  isSliding?: boolean;
  isVaulting?: boolean;
  wallSide: -1 | 0 | 1;
  attackTimer: number;
  castTimer: number;
  comboStep?: number;
  comboStyle?: 'unarmed' | 'katana' | 'bo-staff' | 'blunt-maul' | 'gun';
  fightMove?: 'lp' | 'mp' | 'hp' | 'lk' | 'mk' | 'hk' | 'throw' | 'special' | 'super' | null;
  isCrouching?: boolean;
  isSprinting?: boolean;
  isRiding?: boolean;
  isSeated?: boolean;
  isSwimming?: boolean;
  isAiming?: boolean;
  verticalSpeed?: number;
  isBlocking: boolean;
  hitFlashTimer: number;
  elapsed: number;
  /** Shortens state crossfades to near-instant (accessibility). */
  reducedMotion?: boolean;
}

export function createAjayeRig(domain: ElementDomain, outfitHex = 0x27272a, skinHex = 0x8d5524): ArticulatedCharacter {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hitMaterials: THREE.MeshStandardMaterial[] = [];

  const jacketMat = new THREE.MeshStandardMaterial({
    color: outfitHex, ...materialParams('cloth'),
  });
  const undershirtMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.85,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917, ...materialParams('cloth-worn'),
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x09090b, ...materialParams('boot'),
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex, ...materialParams('skin'),
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x14110f, ...materialParams('hair'),
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x4a392c, ...materialParams('leather'),
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x8a9296, ...materialParams('metal'),
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf2ead8, roughness: 0.35, metalness: 0,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0x6e4d43, roughness: 0.7, metalness: 0,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  const domainInfo = DOMAINS[domain];
  // CANON: Blue Sleeve (or active domain) on LEFT FOREARM ONLY!
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: domainInfo.hex,
    emissive: domainInfo.emissiveHex,
    emissiveIntensity: 0.9,
    roughness: 0.28,
    metalness: 0.45,
  });

  hitMaterials.push(jacketMat, pantsMat, skinMat);

  // Legs (0 -> 0.78m, total height 1.68m canon)
  const makeLeg = (xOffset: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.26, 6, 10), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.26, 6, 10), pantsMat);
    shin.position.y = -0.52;
    shin.castShadow = true;
    legPivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.24), bootMat);
    boot.position.set(0, -0.72, 0.04);
    boot.castShadow = true;
    legPivot.add(boot);
    // Clothing trim (CLOTHING_LAYERS): knee pad, cargo pocket, ankle
    // wrap, boot sole + toe cap — silhouette detail at conversation range.
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), leatherMat);
    kneePad.scale.set(1, 1.15, 0.55);
    kneePad.position.set(0, -0.34, 0.062);
    legPivot.add(kneePad);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.11), pantsMat);
    cargo.position.set(xOffset > 0 ? 0.085 : -0.085, -0.22, 0.01);
    legPivot.add(cargo);
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.07, 10), leatherMat);
    wrap.position.y = -0.63;
    legPivot.add(wrap);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.035, 0.27), leatherMat);
    sole.position.set(0, -0.775, 0.045);
    legPivot.add(sole);
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), bootMat);
    toeCap.scale.set(1, 0.72, 1.1);
    toeCap.position.set(0, -0.73, 0.15);
    legPivot.add(toeCap);

    return legPivot;
  };

  const leftLeg = makeLeg(0.11);
  const rightLeg = makeLeg(-0.11);
  bodyGroup.add(leftLeg, rightLeg);

  // Torso (slim & athletic, layered dark charcoal outfit)
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.2), pantsMat);
  pelvis.position.y = 0.82;
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  const innerTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.32, 8, 12), undershirtMat);
  innerTorso.position.y = 1.08;
  innerTorso.scale.set(1.12, 1, 0.74);
  innerTorso.castShadow = true;
  bodyGroup.add(innerTorso);

  const jacketShell = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.44, 0.24), jacketMat);
  jacketShell.position.set(0, 1.1, -0.01);
  jacketShell.castShadow = true;
  bodyGroup.add(jacketShell);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 16), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.33, 0);
  bodyGroup.add(collar);

  // Jacket/belt trim: zip, chest pocket, hem band, shoulder pads, belt
  // with buckle + pouches. Jacket pieces share jacketMat so wardrobe
  // recolour carries them; belt leather never recolours.
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.4, 0.016), metalMat);
  zip.position.set(0, 1.1, 0.122);
  bodyGroup.add(zip);
  const chestPocket = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.02), jacketMat);
  chestPocket.position.set(0.1, 1.2, 0.118);
  bodyGroup.add(chestPocket);
  const hem = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.07, 0.26), jacketMat);
  hem.position.set(0, 0.9, -0.01);
  bodyGroup.add(hem);
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), jacketMat);
    pad.scale.set(1.15, 0.72, 1.05);
    pad.position.set(side * 0.225, 1.315, 0);
    pad.castShadow = true;
    bodyGroup.add(pad);
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.05), leatherMat);
    pouch.position.set(side * 0.15, 0.845, 0.1);
    bodyGroup.add(pouch);
  }
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.345, 0.055, 0.225), leatherMat);
  belt.position.y = 0.865;
  bodyGroup.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.018), metalMat);
  buckle.position.set(0, 0.865, 0.118);
  bodyGroup.add(buckle);

  // Left Arm (with glowing Sleeve on LEFT FOREARM ONLY)
  // Note: Character faces +Z, so character's LEFT arm is at +X!
  const leftArm = new THREE.Group();
  leftArm.position.set(0.24, 1.28, 0);
  const leftUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.18, 6, 10), jacketMat);
  leftUpper.position.y = -0.14;
  leftUpper.castShadow = true;
  leftArm.add(leftUpper);

  // THE SLEEVE (Left forearm only)
  const sleeveMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.24, 12), sleeveMat);
  sleeveMesh.position.y = -0.37;
  sleeveMesh.castShadow = true;
  leftArm.add(sleeveMesh);

  const sleeveBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.065, 0.011, 6, 16),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: domainInfo.hex,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  sleeveBand.rotation.x = Math.PI / 2;
  sleeveBand.position.y = -0.33;
  leftArm.add(sleeveBand);

  const leftCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.06, 10), jacketMat);
  leftCuff.position.y = -0.235;
  leftArm.add(leftCuff);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), skinMat);
  leftHand.scale.set(0.92, 1.12, 0.62);
  leftHand.position.y = -0.52;
  leftArm.add(leftHand);
  const leftThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.035, 4, 6), skinMat);
  leftThumb.position.set(-0.042, -0.5, 0.028);
  leftThumb.rotation.z = 0.6;
  leftArm.add(leftThumb);

  const sleeveGlowLight = new THREE.PointLight(domainInfo.hex, 0.85, 2.4);
  sleeveGlowLight.position.set(0.06, -0.38, 0.05);
  leftArm.add(sleeveGlowLight);

  // Right Arm (bare jacket sleeve, NO Sleeve power band — canon!)
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.24, 1.28, 0);
  const rightUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.18, 6, 10), jacketMat);
  rightUpper.position.y = -0.14;
  rightUpper.castShadow = true;
  rightArm.add(rightUpper);

  const rightForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.19, 6, 10), jacketMat);
  rightForearm.position.y = -0.36;
  rightForearm.castShadow = true;
  rightArm.add(rightForearm);

  const rightCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.06, 10), jacketMat);
  rightCuff.position.y = -0.455;
  rightArm.add(rightCuff);
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), skinMat);
  rightHand.scale.set(0.92, 1.12, 0.62);
  rightHand.position.y = -0.52;
  rightArm.add(rightHand);
  const rightThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.035, 4, 6), skinMat);
  rightThumb.position.set(0.042, -0.5, 0.028);
  rightThumb.rotation.z = -0.6;
  rightArm.add(rightThumb);

  const weaponAnchor = new THREE.Group();
  weaponAnchor.name = 'socket-right-hand';
  weaponAnchor.position.set(...WEAPON_SOCKETS['right-hand'].position);
  rightArm.add(weaponAnchor);
  // Sheath sockets (back/hip/shoulder) + left hand, from the shared
  // socket table so sheathed weapons sit identically in both games.
  const sockets: Partial<Record<WeaponSocketId, THREE.Group>> = {
    'right-hand': weaponAnchor,
  };
  const socketParents = { leftArm, rightArm, bodyGroup };
  for (const socket of Object.values(WEAPON_SOCKETS)) {
    if (socket.id === 'right-hand') continue;
    const group = new THREE.Group();
    group.name = `socket-${socket.id}`;
    group.position.set(...socket.position);
    group.rotation.set(...socket.rotation);
    socketParents[socket.parent].add(group);
    sockets[socket.id] = group;
  }

  bodyGroup.add(leftArm, rightArm);

  // Head + Blue Eyes + Tight Curls that drop down
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.47, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.1, 8), skinMat);
  neck.position.y = -0.09;
  headGroup.add(neck);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.132, 14, 14), skinMat);
  cranium.scale.set(0.95, 1.06, 1.0);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Face from the shared FACE_LAYOUT (legacy fighter parity): eye
  // white/iris/pupil, brows, nose + bridge, mouth + lower lip, ears,
  // jaw/cheek planes. Identity reads at conversation distance; the
  // Sleeve/domain colour never touches the face.
  const face = FACE_LAYOUT;
  for (const side of [-1, 1]) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(face.eye.whiteR, 10, 8), eyeWhiteMat);
    white.scale.set(1, 0.78, 0.55);
    white.position.set(side * face.eye.x, face.eye.y, face.eye.z);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(face.eye.irisR, 8, 8), eyeMat);
    iris.position.set(side * face.eye.x, face.eye.y, face.eye.z + 0.011);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(face.eye.pupilR, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.3 }),
    );
    pupil.position.set(side * face.eye.x, face.eye.y, face.eye.z + 0.019);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(face.brow.w, face.brow.h, 0.014), hairMat);
    brow.position.set(side * face.brow.x, face.brow.y, face.brow.z);
    brow.rotation.z = side * -face.brow.tilt;
    const ear = new THREE.Mesh(new THREE.SphereGeometry(face.ear.r, 8, 6), skinMat);
    ear.scale.set(0.45, 1, 0.72);
    ear.position.set(side * face.ear.x, face.ear.y, face.ear.z);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(face.jaw.r, 8, 6), skinMat);
    jaw.scale.set(0.85, 0.72, 0.8);
    jaw.position.set(side * face.jaw.x, face.jaw.y, face.jaw.z);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(face.cheek.r, 8, 6), skinMat);
    cheek.scale.set(0.9, 0.7, 0.6);
    cheek.position.set(side * face.cheek.x, face.cheek.y, face.cheek.z);
    headGroup.add(white, iris, pupil, brow, ear, jaw, cheek);
  }
  const nose = new THREE.Mesh(new THREE.BoxGeometry(face.nose.w, face.nose.h, 0.03), skinMat);
  nose.position.set(0, face.nose.y, face.nose.z);
  const noseBridge = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), skinMat);
  noseBridge.scale.set(0.75, 1.8, 0.8);
  noseBridge.position.set(0, face.nose.bridgeY, face.nose.z + 0.004);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(face.mouth.w, face.mouth.h, 0.012), mouthMat);
  mouth.position.set(0, face.mouth.y, face.mouth.z);
  const lowerLip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.007, 0.01), mouthMat);
  lowerLip.position.set(0, face.mouth.lowerLipY, face.mouth.z - 0.004);
  headGroup.add(nose, noseBridge, mouth, lowerLip);

  // Tight curls crown & drop-down locks
  const hairCrown = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const theta = (i / 16) * Math.PI * 2;
    const radius = 0.095 + (i % 2) * 0.018;
    const curl = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 7), hairMat);
    curl.position.set(
      Math.cos(theta) * radius,
      0.09 + (i % 3) * 0.018,
      Math.sin(theta) * radius - 0.015,
    );
    curl.castShadow = true;
    hairCrown.add(curl);
  }
  for (let i = 0; i < 7; i++) {
    const angle = -0.7 + (i / 6) * 1.4;
    const dropCurl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 7), hairMat);
    dropCurl.position.set(Math.sin(angle) * 0.115, 0.03 - (i % 2) * 0.015, Math.cos(angle) * 0.11);
    hairCrown.add(dropCurl);
  }
  const topCluster = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), hairMat);
  topCluster.position.set(0, 0.09, -0.01);
  topCluster.scale.set(1.05, 0.72, 1.08);
  hairCrown.add(topCluster);
  headGroup.add(hairCrown);

  bodyGroup.add(headGroup);

  const gliderMesh = createGliderWingMesh(domainInfo.hex, domainInfo.emissiveHex);
  gliderMesh.visible = false;
  bodyGroup.add(gliderMesh);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    headGroup,
    sleeveMesh,
    sleeveGlowLight,
    weaponAnchor,
    sockets,
    cipherOrb: null,
    gliderMesh,
    isProcedural: true,
    hitMaterials,
    outfitMaterials: [jacketMat],
    baseOutfitColor: `#${outfitHex.toString(16).padStart(6, '0')}`,
  };
}

function createGliderWingMesh(hex: number, emissiveHex: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(0, 1.98, -0.05);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.75, roughness: 0.28 });
  const wingMat = new THREE.MeshStandardMaterial({
    color: hex,
    emissive: emissiveHex,
    emissiveIntensity: 1.15,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    roughness: 0.18,
  });

  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.35, 8), frameMat);
  crossbar.rotation.z = Math.PI / 2;
  g.add(crossbar);

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.035, 0.68), wingMat);
  leftWing.position.set(0.62, 0.03, -0.06);
  leftWing.rotation.y = -0.22;
  leftWing.rotation.z = 0.09;
  g.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.035, 0.68), wingMat);
  rightWing.position.set(-0.62, 0.03, -0.06);
  rightWing.rotation.y = 0.22;
  rightWing.rotation.z = -0.09;
  g.add(rightWing);

  return g;
}

export function createCipherRig(): ArticulatedCharacter {
  const rig = createAjayeRig('cipher', 0x0ea5e9, 0x38bdf8);
  // Make Cipher holographic translucent blue with purple orb and long braids
  rig.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m !== rig.sleeveMesh) {
        const holo = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.84,
          roughness: 0.25,
          metalness: 0.6,
        });
        m.material = holo;
        rig.hitMaterials.push(holo);
      }
    }
  });

  // Gold hoops + purple floating orb (canon!)
  const hoopMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.3,
    metalness: 0.9,
    roughness: 0.18,
  });
  const hoopL = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.005, 6, 16), hoopMat);
  hoopL.position.set(0.135, -0.02, 0);
  hoopL.rotation.y = Math.PI / 2;
  const hoopR = hoopL.clone();
  hoopR.position.x = -0.135;
  rig.headGroup.add(hoopL, hoopR);

  // Braids extending down
  const braidMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  for (const side of [-1, 1]) {
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.42, 8), braidMat);
    braid.position.set(side * 0.12, -0.14, -0.04);
    rig.headGroup.add(braid);
  }

  const orbGroup = createCipherOrbMesh();
  orbGroup.position.set(0.36, 1.32, 0.18);
  rig.root.add(orbGroup);
  rig.cipherOrb = orbGroup;

  return rig;
}

export function createCipherOrbMesh(): THREE.Group {
  const orbGroup = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x9333ea,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.4,
    }),
  );
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.01, 6, 24),
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.1,
    }),
  );
  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.008, 6, 24),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.0,
    }),
  );
  ring2.rotation.x = Math.PI / 2;
  orbGroup.add(core, ring1, ring2);
  return orbGroup;
}

/** Reusable operative build options (kaykitOperatives.ts
 *  OperativeCharacterConfig maps onto these; see operativeCharacter.ts).
 *  All optional — defaults are the canon Sleeves presentation. */
export interface OperativeBuildOptions {
  sleeveSide?: 'left' | 'right';
  sleeveColorHex?: number;
  sleeveGlow?: boolean;
  /** Standing height in metres (default 1.68). */
  heightM?: number;
  /** Horizontal bulk multiplier (default 1). */
  bulk?: number;
  accessories?: { cape?: boolean; headgear?: boolean; heldProps?: boolean };
  /** Clothing recolour hex; defaults to the domain colour. */
  clothingColorHex?: number;
  /** 0..1 recolour strength over the KayKit atlas (default 0.34). */
  tintStrength?: number;
  initialAnimState?: KaykitAnimState;
}

export async function buildCharacterFromConfig(
  config: CharacterConfig, options: OperativeBuildOptions = {},
): Promise<ArticulatedCharacter> {
  if (config.bodyModel === 'procedural-ajaye') {
    const rig = createAjayeRig(
      config.sleeveDomain,
      parseInt(config.outfitColor.replace('#', ''), 16) || 0x27272a,
      parseInt(config.skinTone.replace('#', ''), 16) || 0x8d5524,
    );
    if (config.weaponModel && config.weaponModel !== 'none') {
      await swapRigWeapon(rig, config.weaponModel);
    }
    return rig;
  }

  if (config.bodyModel === 'procedural-cipher') {
    return createCipherRig();
  }

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const headGroup = new THREE.Group();
  const weaponAnchor = new THREE.Group();
  const hitMaterials: THREE.MeshStandardMaterial[] = [];
  const outfitMaterials: THREE.MeshStandardMaterial[] = [];
  const outfitTintHex = parseInt(config.outfitColor.replace('#', ''), 16) || 0x3b82f6;

  // KayKit CC0 operative bodies resolve to the pinned CDN GLB; every
  // other bodyModel keeps its local path. Either way a failed/timed-out
  // load falls back to the procedural rig below (offline-safe).
  const kaykit = kaykitOperative(config.bodyModel);
  const realistic = isRealisticBodyModel(config.bodyModel)
    ? await loadRealisticCharacter(config.bodyModel) : null;
  const modelUrl = kaykit ? kaykitModelUrl(config.bodyModel) : config.bodyModel;
  const loadedModel = realistic ? null : modelUrl
    ? await modelManager.loadWithAnimations(modelUrl, {
      tintHex: outfitTintHex,
      smoothTexture: Boolean(kaykit),
    })
    : null;
  const loaded = realistic?.group ?? loadedModel?.group ?? null;
  let kaykitAnimator: KaykitAnimator | null = null;
  let realisticAnimator: RealisticAnimator | null = null;
  let leftForearmBone: THREE.Object3D | null = null;

  if (loaded && (loadedModel || realistic)) {
    if (realistic) {
      // Realistic MakeHuman body: authored height, baked Sleeve bands
      // already skinned to lowerarm_l; procedural bone animator.
      const targetH = options.heightM ?? realistic.def.heightM;
      const sc = targetH / realistic.def.heightM;
      loaded.scale.setScalar(sc * (options.bulk ?? 1));
      leftForearmBone = loaded.getObjectByName('lowerarm_l') ?? null;
      realisticAnimator = new RealisticAnimator(loaded);
      if (!realisticAnimator.hasBones) realisticAnimator = null;
    }
    if (kaykit) {
      // Hide the baked held-prop variants (and the signal operative's
      // pointed hat) so the Sleeves weapon socket reads clean, then
      // scale by the measured posed height — bind-pose bounds include
      // the hidden props and would shrink the operative.
      const acc = options.accessories ?? {};
      loaded.traverse((obj) => {
        if (isKaykitHiddenNode(obj.name) && !acc.heldProps) obj.visible = false;
        // The signal operative's pointed hat stays off for the Sleeves
        // retheme unless headgear is explicitly requested with props.
        if (obj.name === 'Mage_Hat' && !(acc.heldProps && acc.headgear)) {
          obj.visible = false;
        }
        if (acc.cape === false && /_Cape$/.test(obj.name)) obj.visible = false;
        if (acc.headgear === false && /_(Helmet|Hat)$/.test(obj.name)) {
          obj.visible = false;
        }
      });
      const heightScale = (options.heightM ?? 1.68) / kaykit.nativeHeight;
      const bulk = options.bulk ?? 1;
      loaded.scale.set(heightScale * bulk, heightScale, heightScale * bulk);
      loaded.position.y = 0;
      const sideSuffix = options.sleeveSide === 'right' ? 'r' : 'l';
      leftForearmBone = loaded.getObjectByName(`lowerarm${sideSuffix}`)
        ?? loaded.getObjectByName(`lowerarm.${sideSuffix}`) ?? null;
      if (loadedModel && loadedModel.animations.length > 0) {
        kaykitAnimator = new KaykitAnimator(loaded, loadedModel.animations);
        if (!kaykitAnimator.hasClips) kaykitAnimator = null;
        else kaykitAnimator.setState(options.initialAnimState ?? 'idle', 0.01);
      }
    } else {
      // Normalize height to ~1.68m
      const box = new THREE.Box3().setFromObject(loaded);
      const size = box.getSize(new THREE.Vector3());
      const scaleFactor = size.y > 0.05 ? 1.68 / size.y : 1;
      loaded.scale.multiplyScalar(scaleFactor);
      const box2 = new THREE.Box3().setFromObject(loaded);
      loaded.position.y -= box2.min.y;
    }

    const domainTint = new THREE.Color(
      options.clothingColorHex ?? DOMAINS[config.sleeveDomain].hex);
    loaded.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.material && !Array.isArray(mesh.material)) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (kaykit && mat.color) {
            // Domain recolour over the atlas: a partial multiply keeps
            // the painted detail while the operative reads Wind/Water/
            // Earth/Fire (or Kael's Dark) at a glance. A whisper of
            // domain emissive is the spirit glow; the hit-flash loop
            // restores it via userData instead of zeroing it.
            mat.color.copy(new THREE.Color(0xffffff)
              .lerp(domainTint, options.tintStrength ?? 0.34));
            if (mat.emissive) {
              mat.emissive.copy(domainTint);
              mat.emissiveIntensity = 0.07;
              mat.userData.baseEmissiveHex = domainTint.getHex();
              mat.userData.baseEmissiveIntensity = 0.07;
            }
          }
          hitMaterials.push(mat);
          // Parts the loader tinted with the outfit colour are the parts
          // a wardrobe outfit may recolour; textured/skin parts keep theirs.
          if (mat.color && mat.color.getHex() === outfitTintHex) outfitMaterials.push(mat);
        }
      }
    });
    bodyGroup.add(loaded);
  } else {
    // Fallback procedural rig if GLB fails (incl. KayKit CDN offline),
    // keeping the configured domain/outfit/skin so identity survives.
    return createAjayeRig(
      config.sleeveDomain,
      parseInt(config.outfitColor.replace('#', ''), 16) || 0x27272a,
      parseInt(config.skinTone.replace('#', ''), 16) || 0x8d5524,
    );
  }

  // Attach hair GLB if selected (KayKit operatives wear their modelled
  // helmet/hood/cap — a floating hair GLB would clip through it)
  if (!kaykit && !realistic && config.hairModel && config.hairModel !== 'none' && config.hairModel !== 'procedural-curls') {
    const hair = await modelManager.load(config.hairModel, { tintHex: 0x18181b });
    if (hair) {
      hair.position.set(0, 1.38, 0);
      hair.scale.setScalar(0.85);
      bodyGroup.add(hair);
    }
  }

  // Add glowing Left-Forearm Sleeve Band overlay so every fighter/custom char carries a Sleeve!
  const domainInfo = DOMAINS[config.sleeveDomain];
  const sleeveHex = options.sleeveColorHex ?? domainInfo.hex;
  const sleeveMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.075, 0.24, 12),
    new THREE.MeshStandardMaterial({
      color: sleeveHex,
      emissive: options.sleeveColorHex ?? domainInfo.emissiveHex,
      emissiveIntensity: 1.0,
      roughness: 0.25,
      metalness: 0.45,
    }),
  );
  const sleeveGlowLight = new THREE.PointLight(
    sleeveHex, options.sleeveGlow === false ? 0 : 0.8, 2.2);
  if (realistic && leftForearmBone) {
    sleeveMesh.visible = false;
    sleeveGlowLight.position.set(0, 0.1, 0.1);
    leftForearmBone.add(sleeveGlowLight);
  } else if (kaykit && leftForearmBone) {
    // Canon: Sleeve on the LEFT forearm only — parented to the
    // lowerarm.l bone so it tracks every clip. The forearm runs along
    // the bone's local +Y toward wrist.l (0.26 model units), so the
    // band cylinder needs no extra rotation in bone space; sizes are
    // in model units and inherit the operative's 1.68m scale.
    sleeveMesh.geometry.dispose();
    sleeveMesh.geometry = new THREE.CylinderGeometry(0.105, 0.095, 0.24, 14);
    sleeveMesh.position.set(0, 0.13, 0);
    sleeveMesh.castShadow = true;
    leftForearmBone.add(sleeveMesh);
    sleeveGlowLight.position.set(0, 0.13, 0.12);
    leftForearmBone.add(sleeveGlowLight);
  } else {
    sleeveMesh.position.set(0.32, 0.92, 0.05);
    sleeveMesh.rotation.z = -0.2;
    bodyGroup.add(sleeveMesh);
    sleeveGlowLight.position.set(0.36, 0.94, 0.08);
    bodyGroup.add(sleeveGlowLight);
  }

  weaponAnchor.name = 'socket-right-hand';
  weaponAnchor.position.set(-0.34, 0.96, 0.24);
  bodyGroup.add(weaponAnchor);
  const sockets: Partial<Record<WeaponSocketId, THREE.Group>> = {
    'right-hand': weaponAnchor,
  };
  for (const socket of Object.values(WEAPON_SOCKETS)) {
    if (socket.id === 'right-hand' || socket.parent !== 'bodyGroup') continue;
    const group = new THREE.Group();
    group.name = `socket-${socket.id}`;
    group.position.set(...socket.position);
    group.rotation.set(...socket.rotation);
    bodyGroup.add(group);
    sockets[socket.id] = group;
  }

  if (config.weaponModel && config.weaponModel !== 'none') {
    await swapRigWeapon(
      {
        root,
        bodyGroup,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        headGroup,
        sleeveMesh,
        sleeveGlowLight,
        weaponAnchor,
        sockets,
        cipherOrb: null,
        gliderMesh: null,
        isProcedural: false,
        hitMaterials,
        outfitMaterials,
        baseOutfitColor: config.outfitColor,
        kaykitAnimator,
        realisticAnimator,
      },
      config.weaponModel,
    );
  }

  const gliderMesh = createGliderWingMesh(domainInfo.hex, domainInfo.emissiveHex);
  gliderMesh.visible = false;
  bodyGroup.add(gliderMesh);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    headGroup,
    sleeveMesh,
    sleeveGlowLight,
    weaponAnchor,
    sockets,
    cipherOrb: null,
    gliderMesh,
    isProcedural: false,
    hitMaterials,
    outfitMaterials,
    baseOutfitColor: config.outfitColor,
    kaykitAnimator,
    realisticAnimator,
  };
}

export function setRigDomainColor(rig: ArticulatedCharacter, domain: ElementDomain): void {
  const info = DOMAINS[domain];
  if (rig.sleeveMesh) {
    const mat = rig.sleeveMesh.material as THREE.MeshStandardMaterial;
    mat.color.setHex(info.hex);
    mat.emissive.setHex(info.emissiveHex);
  }
  if (rig.sleeveGlowLight) {
    rig.sleeveGlowLight.color.setHex(info.hex);
  }
  if (rig.gliderMesh) {
    rig.gliderMesh.children.forEach((child, idx) => {
      if (idx > 0 && (child as THREE.Mesh).isMesh) {
        const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
        mat.color.setHex(info.hex);
        mat.emissive.setHex(info.emissiveHex);
      }
    });
  }
}

function createKatanaMesh(): THREE.Group {
  const g = new THREE.Group();
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.75 });
  const guardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.25 });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    metalness: 0.9,
    roughness: 0.15,
  });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.28, 8), handleMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = -0.06;

  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.018, 12), guardMat);
  tsuba.rotation.x = Math.PI / 2;
  tsuba.position.z = 0.08;

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.055, 0.92), bladeMat);
  blade.position.set(0, 0.015, 0.55);
  blade.castShadow = true;

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 4), bladeMat);
  tip.rotation.x = Math.PI / 2;
  tip.position.set(0, 0.015, 1.07);

  g.add(handle, tsuba, blade, tip);
  return g;
}

function createBoStaffMesh(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.55, metalness: 0.18 });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    metalness: 0.75,
    roughness: 0.25,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.85, 10), woodMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.25;
  shaft.castShadow = true;
  g.add(shaft);

  for (const bz of [-0.66, -0.1, 0.6, 1.16]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 10), bandMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = bz;
    g.add(cap);
  }
  return g;
}

function createBluntMaulMesh(): THREE.Group {
  const g = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.5, metalness: 0.65 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.85 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });

  const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 1.05, 8), shaftMat);
  haft.rotation.x = Math.PI / 2;
  haft.position.z = 0.38;
  haft.castShadow = true;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.26), headMat);
  head.position.z = 0.88;
  head.castShadow = true;

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.1, 0.12), coreMat);
  core.position.z = 0.88;

  g.add(haft, head, core);
  return g;
}

export async function swapRigWeapon(rig: ArticulatedCharacter, weaponModelPath: string): Promise<void> {
  while (rig.weaponAnchor.children.length > 0) {
    const old = rig.weaponAnchor.children[0];
    rig.weaponAnchor.remove(old);
    old.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });
  }
  rig.weaponAnchor.rotation.set(0, 0, 0);
  rig.weaponAnchor.userData.weaponKind = 'none';
  if (!weaponModelPath || weaponModelPath === 'none') return;
  if (weaponModelPath === 'procedural:katana') {
    rig.weaponAnchor.userData.weaponKind = 'melee';
    rig.weaponAnchor.add(createKatanaMesh());
    return;
  }
  if (weaponModelPath === 'procedural:bo-staff') {
    rig.weaponAnchor.userData.weaponKind = 'melee';
    rig.weaponAnchor.add(createBoStaffMesh());
    return;
  }
  if (weaponModelPath === 'procedural:blunt-maul') {
    rig.weaponAnchor.userData.weaponKind = 'melee';
    rig.weaponAnchor.add(createBluntMaulMesh());
    return;
  }

  // Calibrate per weapon pack so every gun in weaponAnchor rest space points
  // its barrel forward (+Z), top/sights up (+Y), and grip centered at (0,0,0):
  // - Kenney k-blaster-* models face -Z natively with grip toward +Z / -Y
  // - Quaternius q-guns50-* models face +X natively with grip near origin / -Y
  const isQuaternius = weaponModelPath.includes('q-guns50');
  const isPistol = weaponModelPath.includes('pistol');
  const isRifle = weaponModelPath.includes('rifle');
  const isHeavyBlaster = weaponModelPath.includes('blaster-d');

  const targetScale = isPistol ? 0.20 : isRifle ? 0.26 : isHeavyBlaster ? 0.56 : 0.44;
  const weapon = await modelManager.load(weaponModelPath, { scale: targetScale });
  if (weapon) {
    rig.weaponAnchor.userData.weaponKind = 'gun';
    if (isQuaternius) {
      // +X forward -> rotate -PI/2 around Y so barrel points +Z and top stays +Y
      weapon.rotation.set(0, -Math.PI / 2, 0);
      weapon.position.set(0, 0.03, isRifle ? -0.02 : 0.005);
    } else if (weaponModelPath.includes('k-blaster')) {
      // -Z forward -> rotate PI around Y so barrel points +Z and top stays +Y
      weapon.rotation.set(0, Math.PI, 0);
      weapon.position.set(0, isHeavyBlaster ? 0.04 : 0.05, isHeavyBlaster ? 0.09 : 0.08);
    } else {
      const box = new THREE.Box3().setFromObject(weapon);
      const size = box.getSize(new THREE.Vector3());
      weapon.rotation.set(0, size.x > size.z ? -Math.PI / 2 : Math.PI, 0);
      weapon.position.set(0, 0.03, 0.04);
    }
    rig.weaponAnchor.add(weapon);
  }
}


// --- Animation blend wiring -------------------------------------------------
// The blend helper in graphicsReferencePatterns.ts drives real rigs here:
// every animateCharacterRig caller (local player, NPCs, companions,
// fighters, ghost) gets bounded crossfades between locomotion/combat
// states instead of pose snaps, plus speed-blended stride frequency (no
// walk/run threshold pop at 6.2). Per-rig state lives in a WeakMap with
// preallocated weights/pose buffers, so the hot path allocates nothing
// and a disposed rig's state is collected with it. Missing rig parts are
// skipped, never invented; a rig with no bodyGroup is a no-op.

const BLEND_FADE_SECONDS: Readonly<Record<BlendStateId, number>> = Object.freeze({
  idle: 0.22, walk: 0.22, run: 0.2, climb: 0.18, glide: 0.18, slide: 0.16,
  block: 0.12, cast: 0.12, attack: 0.07, hurt: 0.08,
});
const STRIDE_FREQ_PROCEDURAL: Readonly<Partial<Record<BlendStateId, number>>> =
  Object.freeze({ idle: 8.8, walk: 8.8, run: 12.5 });
const STRIDE_FREQ_MODEL: Readonly<Partial<Record<BlendStateId, number>>> =
  Object.freeze({ idle: 9.2, walk: 9.2, run: 12.5 });

/** Dominant animation state for one frame of rig input. Vault/air poses
 *  ride the slide/glide fades (parkour/airborne) — there is no separate
 *  clip for them in the procedural rig. */
export function deriveRigBlendState(anim: RigAnimInput, loco: BlendWeights): BlendStateId {
  if (anim.hitFlashTimer > 0) return 'hurt';
  if (anim.attackTimer > 0) return 'attack';
  if (anim.castTimer > 0) return 'cast';
  if (anim.isBlocking) return 'block';
  if (anim.isSliding || anim.isVaulting) return 'slide';
  if (anim.isClimbing || anim.isLedgeHanging) return 'climb';
  if (anim.isGliding || !anim.isGrounded) return 'glide';
  if (loco.run >= loco.walk && loco.run >= loco.idle) return 'run';
  if (loco.walk >= loco.idle) return 'walk';
  return 'idle';
}

interface RigBlendState {
  blend: AnimationBlend;
  weights: MutableBlendWeights;
  loco: MutableBlendWeights;
  /** Pose captured when the current fade was accepted (12 channels). */
  fromPose: Float64Array;
  active: BlendStateId | null;
}

const rigBlendStates = new WeakMap<ArticulatedCharacter, RigBlendState>();

function rigBlendState(rig: ArticulatedCharacter): RigBlendState {
  let state = rigBlendStates.get(rig);
  if (!state) {
    state = {
      blend: createAnimationBlend('idle'),
      weights: createBlendWeights('idle'),
      loco: createBlendWeights('idle'),
      fromPose: new Float64Array(12),
      active: null,
    };
    rigBlendStates.set(rig, state);
  }
  return state;
}

function capturePose(rig: ArticulatedCharacter, out: Float64Array): void {
  out[0] = rig.bodyGroup.rotation.x;
  out[1] = rig.bodyGroup.rotation.y;
  out[2] = rig.bodyGroup.position.y;
  out[3] = rig.bodyGroup.position.z;
  out[4] = rig.leftArm?.rotation.x ?? 0;
  out[5] = rig.leftArm?.rotation.z ?? 0;
  out[6] = rig.rightArm?.rotation.x ?? 0;
  out[7] = rig.rightArm?.rotation.z ?? 0;
  out[8] = rig.leftLeg?.rotation.x ?? 0;
  out[9] = rig.rightLeg?.rotation.x ?? 0;
  out[10] = rig.weaponAnchor?.rotation.x ?? 0;
  out[11] = rig.weaponAnchor?.rotation.z ?? 0;
}

/** Crossfade the just-computed pose from the captured pre-transition pose.
 *  t=1 (steady state) is a no-op; spin poses (large body-yaw delta) keep
 *  their accumulated yaw instead of being lerped backwards. */
function applyPoseBlend(rig: ArticulatedCharacter, from: Float64Array, t: number): void {
  if (!(t < 0.999)) return;
  const k = Math.max(0, t);
  const lerp = (a: number, b: number): number => a + (b - a) * k;
  rig.bodyGroup.rotation.x = lerp(from[0], rig.bodyGroup.rotation.x);
  if (Math.abs(rig.bodyGroup.rotation.y - from[1]) <= 1) {
    rig.bodyGroup.rotation.y = lerp(from[1], rig.bodyGroup.rotation.y);
  }
  rig.bodyGroup.position.y = lerp(from[2], rig.bodyGroup.position.y);
  rig.bodyGroup.position.z = lerp(from[3], rig.bodyGroup.position.z);
  if (rig.leftArm) {
    rig.leftArm.rotation.x = lerp(from[4], rig.leftArm.rotation.x);
    rig.leftArm.rotation.z = lerp(from[5], rig.leftArm.rotation.z);
  }
  if (rig.rightArm) {
    rig.rightArm.rotation.x = lerp(from[6], rig.rightArm.rotation.x);
    rig.rightArm.rotation.z = lerp(from[7], rig.rightArm.rotation.z);
  }
  if (rig.leftLeg) rig.leftLeg.rotation.x = lerp(from[8], rig.leftLeg.rotation.x);
  if (rig.rightLeg) rig.rightLeg.rotation.x = lerp(from[9], rig.rightLeg.rotation.x);
  if (rig.weaponAnchor) {
    rig.weaponAnchor.rotation.x = lerp(from[10], rig.weaponAnchor.rotation.x);
    rig.weaponAnchor.rotation.z = lerp(from[11], rig.weaponAnchor.rotation.z);
  }
}

/** Diagnostics/test snapshot (allocates; not for the per-frame path). */
export function rigBlendSnapshot(rig: ArticulatedCharacter): {
  active: BlendStateId | null; weights: BlendWeights; loco: BlendWeights;
} | null {
  const state = rigBlendStates.get(rig);
  if (!state) return null;
  return { active: state.active, weights: { ...state.weights }, loco: { ...state.loco } };
}

export function animateCharacterRig(rig: ArticulatedCharacter, anim: RigAnimInput, dt: number): void {
  // Safe fallback: a missing/partial rig never crashes the frame loop.
  if (!rig || !rig.bodyGroup) return;
  // Partial rigs (missing limb anchors) get inert stand-ins so pose code
  // below can never crash on a half-built/clip-less character.
  rig.leftArm ??= new THREE.Group();
  rig.rightArm ??= new THREE.Group();
  rig.leftLeg ??= new THREE.Group();
  rig.rightLeg ??= new THREE.Group();
  rig.weaponAnchor ??= new THREE.Group();
  dt = Number.isFinite(dt) ? Math.min(0.25, Math.max(0, dt)) : 0;

  // Blend state for this frame (preallocated per rig; see adapter above).
  const blendState = rigBlendState(rig);
  locomotionWeightsInto(anim.speed, blendState.loco);
  const desired = deriveRigBlendState(anim, blendState.loco);
  const fade = anim.reducedMotion ? 0.05 : BLEND_FADE_SECONDS[desired];
  const accepted = blendState.blend.request(desired, fade);
  if (accepted !== blendState.active) {
    capturePose(rig, blendState.fromPose);
    blendState.active = accepted;
  }
  blendState.blend.advanceInto(dt, blendState.weights);
  const blendT = blendState.active ? blendState.weights[blendState.active] : 1;

  // Hit flash tint
  const flash = anim.hitFlashTimer > 0;
  for (const mat of rig.hitMaterials ?? []) {
    if (mat.emissive) {
      if (flash) {
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = 0.55;
      } else if (typeof mat.userData.baseEmissiveHex === 'number') {
        // KayKit domain spirit-glow survives the flash.
        mat.emissive.setHex(mat.userData.baseEmissiveHex as number);
        mat.emissiveIntensity =
          (mat.userData.baseEmissiveIntensity as number | undefined) ?? 0;
      } else if (mat.color && mat.color.getHex() !== 0x38bdf8) {
        mat.emissiveIntensity = 0;
      }
    }
  }

  // Cipher floating orb orbit
  if (rig.cipherOrb) {
    rig.cipherOrb.position.y = 1.32 + Math.sin(anim.elapsed * 3.2) * 0.09;
    if (rig.cipherOrb.children[1]) rig.cipherOrb.children[1].rotation.z += dt * 2.2;
    if (rig.cipherOrb.children[2]) rig.cipherOrb.children[2].rotation.y += dt * 1.8;
  }

  // Show/hide 3D Glider Wing Mesh
  if (rig.gliderMesh) {
    rig.gliderMesh.visible = Boolean(anim.isGliding);
  }

  // Lean during wall running or gliding turns
  const targetLeanZ = anim.isWallRunning ? anim.wallSide * 0.28 : 0;
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, targetLeanZ, 12, dt);

  if (!rig.isProcedural) {
    const moving = anim.speed > 0.25;
    const strideFreq = blendPoseValue(blendState.loco, STRIDE_FREQ_MODEL);
    // KayKit operative: the embedded clips carry the pose, so drive the
    // mixer from the same state inputs and mute the procedural bob/yaw
    // below that would double up with clip motion.
    const kaykit = rig.kaykitAnimator ?? null;
    if (kaykit) {
      const clipState: KaykitAnimState = anim.hitFlashTimer > 0 ? 'hit'
        : anim.attackTimer > 0 ? 'attack'
        : anim.castTimer > 0 ? 'cast'
        : anim.isBlocking ? 'block'
        : anim.isSliding || anim.isVaulting ? 'dodge'
        : anim.isClimbing || anim.isLedgeHanging || anim.isGliding
          || !anim.isGrounded ? 'jump'
        : blendState.loco.run >= blendState.loco.walk
          && blendState.loco.run >= blendState.loco.idle && moving ? 'run'
        : moving ? 'walk' : 'idle';
      kaykit.setState(clipState, anim.reducedMotion ? 0.05 : 0.18);
      kaykit.update(dt, anim.speed);
    }
    const realisticAnim = rig.realisticAnimator ?? null;
    if (realisticAnim) {
      // Full shared movement set (realisticCharacters.ts): sprint,
      // crouch, climb/ledge/glide/slide/vault/wall-run, swim, ride,
      // sit, fall/land and combo/kick/throw/cast/block/hit poses.
      const input = {
        speed: anim.speed,
        grounded: anim.isGrounded,
        sprinting: anim.isSprinting,
        crouching: anim.isCrouching,
        climbing: anim.isClimbing,
        ledgeHanging: anim.isLedgeHanging,
        gliding: anim.isGliding,
        sliding: anim.isSliding,
        vaulting: anim.isVaulting,
        wallRunning: anim.isWallRunning,
        wallSide: anim.wallSide,
        swimming: anim.isSwimming,
        mounted: anim.isRiding,
        seated: anim.isSeated,
        aiming: anim.isAiming,
        verticalSpeed: anim.verticalSpeed,
        attackAnim: anim.attackTimer,
        castAnim: anim.castTimer,
        blockActive: anim.isBlocking,
        hitAnim: anim.hitFlashTimer,
        comboStep: anim.comboStep,
        fightMove: anim.fightMove,
        reducedMotion: anim.reducedMotion,
      };
      realisticAnim.setState(resolveRealisticAnimState(input), input);
      realisticAnim.update(dt, anim.speed, input);
    }
    const bobScale = kaykit || realisticAnim ? 0.25 : 1;
    const bob = (anim.isClimbing
      ? Math.sin(anim.elapsed * 11) * 0.08
      : moving && anim.isGrounded && !anim.isSliding
        ? Math.abs(Math.sin(anim.elapsed * strideFreq)) * 0.075
        : !anim.isGrounded && !anim.isGliding
          ? 0.06
          : Math.sin(anim.elapsed * 2.4) * 0.018) * bobScale;
    const crouchDrop = realisticAnim ? 0
      : anim.isCrouching || anim.isBlocking ? -0.22 : 0;
    const slideDrop = realisticAnim ? 0 : anim.isSliding ? -0.42 : crouchDrop;
    rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, bob + slideDrop, 14, dt);

    const style = anim.comboStyle ?? 'unarmed';
    const step = anim.comboStep ?? 1;
    const swing = Math.sin(anim.attackTimer * 22);
    const isAttacking = anim.attackTimer > 0;
    const isGunShot = isAttacking && style === 'gun';
    const isKickMove = anim.fightMove === 'lk' || anim.fightMove === 'mk' || anim.fightMove === 'hk' || (style === 'unarmed' && step >= 3);
    const isHeavySpin = isAttacking && (anim.fightMove === 'hk' || anim.fightMove === 'super' || (style === 'unarmed' && step === 4));

    if (isHeavySpin) {
      rig.bodyGroup.rotation.y += dt * (anim.fightMove === 'super' ? 14 : 18);
    } else if (isAttacking && !isGunShot && !kaykit) {
      const slashDir = anim.fightMove === 'mp' || step % 2 === 0 ? -0.48 : 0.44;
      rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, slashDir * (0.6 + 0.4 * Math.abs(swing)), 18, dt);
    } else if (anim.castTimer > 0 && !kaykit) {
      rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, -0.32, 14, dt);
    } else if (anim.isBlocking && !kaykit) {
      rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, -0.36, 12, dt);
    } else if (moving && anim.isGrounded && !kaykit) {
      rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, Math.sin(anim.elapsed * strideFreq) * 0.07, 10, dt);
    } else {
      rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 12, dt);
    }

    const targetLungeZ = kaykit && !isGunShot
      ? 0
      : isAttacking && !isGunShot
      ? 0.22
      : isGunShot
        ? -0.09 * Math.abs(swing)
        : anim.castTimer > 0
          ? 0.14
          : 0;
    rig.bodyGroup.position.z = THREE.MathUtils.damp(rig.bodyGroup.position.z, targetLungeZ, 18, dt);

    const targetTiltX = anim.isSliding
      ? (realisticAnim ? -0.35 : -0.68)
      : anim.isGliding
        ? (realisticAnim ? 0.18 : 0.3)
        : anim.isVaulting
          ? (realisticAnim ? 0.35 : 0.65)
          : !anim.isGrounded
            ? 0.16
            : isGunShot
              ? -0.14
              : isAttacking
                ? isKickMove
                  ? -0.24
                  : anim.fightMove === 'hp' || anim.fightMove === 'throw'
                    ? 0.36
                    : 0.25
                : anim.castTimer > 0
                  ? 0.2
                  : moving
                    ? 0.09
                    : anim.isCrouching
                      ? 0.14
                      : 0;
    rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, targetTiltX, 14, dt);

    // Animate attached weapon prop for GLTF studio fighters
    if (isGunShot) {
      rig.weaponAnchor.rotation.x = THREE.MathUtils.damp(rig.weaponAnchor.rotation.x, -0.38 - Math.abs(swing) * 0.2, 24, dt);
      rig.weaponAnchor.position.z = THREE.MathUtils.damp(rig.weaponAnchor.position.z, 0.12, 24, dt);
    } else if (isAttacking) {
      rig.weaponAnchor.rotation.x = THREE.MathUtils.damp(rig.weaponAnchor.rotation.x, 1.05 * swing, 20, dt);
      rig.weaponAnchor.rotation.z = THREE.MathUtils.damp(rig.weaponAnchor.rotation.z, step % 2 === 0 ? 0.65 : -0.65, 20, dt);
      rig.weaponAnchor.position.z = THREE.MathUtils.damp(rig.weaponAnchor.position.z, 0.38, 20, dt);
    } else {
      rig.weaponAnchor.rotation.x = THREE.MathUtils.damp(rig.weaponAnchor.rotation.x, 0, 12, dt);
      rig.weaponAnchor.rotation.z = THREE.MathUtils.damp(rig.weaponAnchor.rotation.z, 0, 12, dt);
      rig.weaponAnchor.position.z = THREE.MathUtils.damp(rig.weaponAnchor.position.z, 0.24, 12, dt);
    }

    if (rig.sleeveMesh) {
      const pulse = anim.castTimer > 0 ? 1.24 + Math.sin(anim.elapsed * 24) * 0.12 : 1.0;
      rig.sleeveMesh.scale.setScalar(THREE.MathUtils.damp(rig.sleeveMesh.scale.x, pulse, 16, dt));
    }
    applyPoseBlend(rig, blendState.fromPose, blendT);
    return;
  }

  const moving = anim.speed > 0.2;
  const strideFreq = blendPoseValue(blendState.loco, STRIDE_FREQ_PROCEDURAL);
  const strideAmp = moving ? Math.min(0.75, anim.speed * 0.1) : 0;

  // Reset torso posture defaults cleanly
  let targetBodyX = 0;
  let targetBodyY = 0;

  if (anim.isLedgeHanging) {
    // Gripping high ledge above head, legs dangling gently
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -2.75, 14, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.75, 14, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.22 + Math.sin(anim.elapsed * 2.6) * 0.08, 10, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.14 + Math.cos(anim.elapsed * 2.6) * 0.08, 10, dt);
    targetBodyY = -0.08;
  } else if (anim.isClimbing) {
    // Hand-over-hand upward wall climbing cycle
    const c = Math.sin(anim.elapsed * 11);
    rig.leftArm.rotation.x = -2.1 + c * 0.55;
    rig.rightArm.rotation.x = -2.1 - c * 0.55;
    rig.leftLeg.rotation.x = -0.45 - c * 0.42;
    rig.rightLeg.rotation.x = -0.45 + c * 0.42;
    targetBodyX = -0.06;
  } else if (anim.isGliding) {
    // Overhead grip holding Rebind Energy Glider wings
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -2.55, 12, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.55, 12, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.42, 12, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.42, 12, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.35 + Math.sin(anim.elapsed * 4) * 0.06, 10, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.48 + Math.cos(anim.elapsed * 4) * 0.06, 10, dt);
    targetBodyX = 0.28;
  } else if (anim.isSliding) {
    // Low Parkour Power Slide
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -1.05, 14, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.55, 14, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0.55, 14, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.65, 14, dt);
    targetBodyX = -0.65;
    targetBodyY = -0.42;
  } else if (anim.isVaulting) {
    // Parkour Hurdle / Mantle Flip
    rig.leftLeg.rotation.x = -0.85;
    rig.rightLeg.rotation.x = -0.55;
    rig.leftArm.rotation.x = -1.2;
    rig.rightArm.rotation.x = -1.2;
    targetBodyX = 0.55;
  } else if (!anim.isGrounded && !anim.isWallRunning) {
    // Jump / air pose
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.45, 10, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.35, 10, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.7, 10, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.4, 10, dt);
  } else if (moving) {
    const s = Math.sin(anim.elapsed * strideFreq);
    rig.leftLeg.rotation.x = s * strideAmp;
    rig.rightLeg.rotation.x = -s * strideAmp;
    rig.leftArm.rotation.x = -s * strideAmp * 0.8;
    rig.rightArm.rotation.x = s * strideAmp * 0.8;
    targetBodyY = Math.abs(Math.cos(anim.elapsed * strideFreq)) * 0.045;
  } else {
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, Math.sin(anim.elapsed * 2) * 0.04, 8, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -Math.sin(anim.elapsed * 2) * 0.04, 8, dt);
    targetBodyY = Math.sin(anim.elapsed * 2.2) * 0.012;
  }

  if (anim.isCrouching && anim.isGrounded && !anim.isSliding) {
    targetBodyY -= 0.24;
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.72, 14, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.55, 14, dt);
  }

  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, targetBodyX, 12, dt);
  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, targetBodyY, 14, dt);

  // Combat overrides
  if (anim.isBlocking) {
    rig.leftArm.rotation.x = -1.25;
    rig.leftArm.rotation.z = -0.52;
    rig.rightArm.rotation.x = -1.15;
    rig.rightArm.rotation.z = 0.45;
  } else if (!anim.isGliding) {
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.08, 12, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.08, 12, dt);
  }

  if (anim.castTimer > 0) {
    // Extend LEFT FOREARM (the Sleeve arm!) forward when channeling elemental power
    rig.leftArm.rotation.x = -1.52;
    rig.leftArm.rotation.z = 0.18;
    if (rig.sleeveMesh) {
      rig.sleeveMesh.scale.setScalar(1.18 + Math.sin(anim.elapsed * 24) * 0.08);
    }
  } else if (rig.sleeveMesh) {
    rig.sleeveMesh.scale.setScalar(THREE.MathUtils.damp(rig.sleeveMesh.scale.x, 1.0, 14, dt));
  }

  let targetLungeZ = anim.castTimer > 0 ? 0.14 : 0;

  if (anim.attackTimer > 0) {
    const step = anim.comboStep ?? 1;
    const style = anim.comboStyle ?? 'unarmed';
    const fm = anim.fightMove ?? null;
    const swing = Math.sin(anim.attackTimer * 22);
    if (style !== 'gun') targetLungeZ = 0.2;

    if (fm === 'lp') {
      // Crisp Left Jab
      rig.leftArm.rotation.x = -1.78;
      rig.rightArm.rotation.x = -0.75;
      rig.bodyGroup.rotation.y = 0.24;
    } else if (fm === 'mp') {
      // Strong Right Cross
      rig.rightArm.rotation.x = -1.84;
      rig.leftArm.rotation.x = -0.72;
      rig.bodyGroup.rotation.y = -0.45;
    } else if (fm === 'hp') {
      // Heavy Sleeve Haymaker / Overhead Smash
      rig.leftArm.rotation.x = -1.95;
      rig.rightArm.rotation.x = -1.6;
      rig.bodyGroup.rotation.x = 0.24;
      rig.bodyGroup.rotation.y = 0.56 * swing;
    } else if (fm === 'lk') {
      // Quick Left Snap Kick
      rig.leftLeg.rotation.x = -1.45;
      rig.rightLeg.rotation.x = 0.18;
      rig.leftArm.rotation.x = -0.95;
      rig.rightArm.rotation.x = -0.95;
      rig.bodyGroup.rotation.x = -0.14;
    } else if (fm === 'mk') {
      // Driving Right Thrust Kick
      rig.rightLeg.rotation.x = -1.65;
      rig.leftLeg.rotation.x = 0.24;
      rig.leftArm.rotation.x = -1.1;
      rig.rightArm.rotation.x = -0.6;
      rig.bodyGroup.rotation.x = -0.22;
      rig.bodyGroup.rotation.y = -0.28;
    } else if (fm === 'hk') {
      // Spinning Heel / Launcher Kick
      rig.leftLeg.rotation.x = -1.78;
      rig.rightLeg.rotation.x = 0.26;
      rig.leftArm.rotation.z = 0.65;
      rig.rightArm.rotation.z = -0.65;
      rig.bodyGroup.rotation.y += dt * 18.0;
    } else if (fm === 'throw') {
      // Two-Handed Grapple Clinch
      rig.leftArm.rotation.x = -1.58;
      rig.rightArm.rotation.x = -1.58;
      rig.leftArm.rotation.z = -0.22;
      rig.rightArm.rotation.z = 0.22;
      rig.bodyGroup.rotation.x = 0.25;
    } else if (fm === 'special') {
      // EX Sleeve Blast Lunge
      rig.leftArm.rotation.x = -1.68;
      rig.rightArm.rotation.x = -0.45;
      rig.bodyGroup.rotation.y = 0.34;
    } else if (fm === 'super') {
      // 5-Sleeves Super Art Dual Surge Pose
      rig.leftArm.rotation.x = -2.15;
      rig.rightArm.rotation.x = -2.15;
      rig.leftArm.rotation.z = 0.42;
      rig.rightArm.rotation.z = -0.42;
      rig.bodyGroup.rotation.y += dt * 14.0;
    } else if (style === 'unarmed') {
      if (step === 1) {
        // Left Jab
        rig.leftArm.rotation.x = -1.68;
        rig.rightArm.rotation.x = -0.65;
        rig.bodyGroup.rotation.y = 0.28 * swing;
      } else if (step === 2) {
        // Right Cross Hook
        rig.rightArm.rotation.x = -1.72;
        rig.leftArm.rotation.x = -0.7;
        rig.bodyGroup.rotation.y = -0.42;
      } else if (step === 3) {
        // High Snap Kick
        rig.rightLeg.rotation.x = -1.52;
        rig.leftLeg.rotation.x = 0.22;
        rig.leftArm.rotation.x = -1.05;
        rig.rightArm.rotation.x = -1.05;
        rig.bodyGroup.rotation.x = -0.22;
      } else {
        // Spinning Heel Kick Finisher
        rig.leftLeg.rotation.x = -1.62;
        rig.rightLeg.rotation.x = 0.25;
        rig.leftArm.rotation.z = 0.55;
        rig.rightArm.rotation.z = -0.55;
        rig.bodyGroup.rotation.y += dt * 16.5;
      }
    } else if (style === 'gun') {
      // Aim firearm firmly forward with wrist pitch counter-rotation and crisp recoil kick
      const recoil = Math.abs(Math.sin(anim.attackTimer * 26));
      rig.rightArm.rotation.x = -1.54 - recoil * 0.28;
      rig.leftArm.rotation.x = -1.16 - recoil * 0.14;
      rig.bodyGroup.rotation.x = -0.09 * recoil;
      rig.bodyGroup.rotation.y = -0.14;
      rig.weaponAnchor.rotation.x = THREE.MathUtils.damp(
        rig.weaponAnchor.rotation.x,
        -rig.rightArm.rotation.x + recoil * 0.08,
        24,
        dt,
      );
      rig.weaponAnchor.rotation.z = THREE.MathUtils.damp(rig.weaponAnchor.rotation.z, 0.06, 16, dt);
      targetLungeZ = -0.06 * recoil;
    } else if (style === 'bo-staff') {
      // Two-handed wide staff sweep
      rig.rightArm.rotation.x = -1.35 + swing * 0.65;
      rig.leftArm.rotation.x = -1.25 - swing * 0.45;
      rig.bodyGroup.rotation.y = swing * 0.55;
      rig.weaponAnchor.rotation.x = THREE.MathUtils.damp(rig.weaponAnchor.rotation.x, 0, 14, dt);
      rig.weaponAnchor.rotation.z = THREE.MathUtils.damp(rig.weaponAnchor.rotation.z, 0, 14, dt);
    } else {
      // Katana / Blunt Maul alternating slash & heavy overhead smash
      if (step % 2 === 0) {
        rig.rightArm.rotation.x = -1.85 + swing * 0.75;
        rig.rightArm.rotation.z = -0.35;
        rig.bodyGroup.rotation.y = 0.48 * swing;
      } else {
        rig.rightArm.rotation.x = -1.65;
        rig.rightArm.rotation.z = 0.32 * swing;
        rig.bodyGroup.rotation.y = -0.38;
      }
      rig.weaponAnchor.rotation.x = THREE.MathUtils.damp(rig.weaponAnchor.rotation.x, 0, 14, dt);
      rig.weaponAnchor.rotation.z = THREE.MathUtils.damp(rig.weaponAnchor.rotation.z, 0, 14, dt);
    }
  } else if (
    anim.comboStyle === 'gun'
    && rig.weaponAnchor.children.length > 0
    && rig.weaponAnchor.userData.weaponKind !== 'melee'
    && !anim.isBlocking
    && !anim.isGliding
    && !anim.isClimbing
    && !anim.isLedgeHanging
    && !anim.isSliding
    && !anim.isVaulting
    && anim.castTimer <= 0
  ) {
    // Ready pistol/rifle posture: raise arm and level wrist so gun barrel points forward
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -1.28, 10, dt);
    rig.weaponAnchor.rotation.x = THREE.MathUtils.damp(
      rig.weaponAnchor.rotation.x,
      -rig.rightArm.rotation.x - 0.04,
      14,
      dt,
    );
    rig.weaponAnchor.rotation.z = THREE.MathUtils.damp(rig.weaponAnchor.rotation.z, 0.06, 12, dt);
    rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 12, dt);
  } else {
    rig.weaponAnchor.rotation.x = THREE.MathUtils.damp(rig.weaponAnchor.rotation.x, 0, 14, dt);
    rig.weaponAnchor.rotation.z = THREE.MathUtils.damp(rig.weaponAnchor.rotation.z, 0, 14, dt);
    rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 12, dt);
  }
  rig.bodyGroup.position.z = THREE.MathUtils.damp(rig.bodyGroup.position.z, targetLungeZ, 18, dt);
  applyPoseBlend(rig, blendState.fromPose, blendT);
}

// --- Wardrobe cosmetics on the rig (display-only) ---
// Outfit recolours the jacket/tinted parts, the palette becomes a neck
// trim + waist sash, and the aura is a decorative ring at the feet. The
// Sleeve mesh is never touched: its colour stays the active domain's
// (Wind/Water/Earth/Fire — Cipher is not a domain).
const WARDROBE_TRIM_NAME = 'wardrobe-trim';
const WARDROBE_AURA_NAME = 'wardrobe-aura';

function removeWardrobeGroup(parent: THREE.Group, name: string): void {
  const existing = parent.getObjectByName(name);
  if (!existing) return;
  parent.remove(existing);
  existing.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
      else mesh.material?.dispose();
    }
  });
}

export function applyWardrobeToRig(rig: ArticulatedCharacter, visual: WardrobeVisual): void {
  for (const mat of rig.outfitMaterials) {
    mat.color.set(visual.outfitColor ?? rig.baseOutfitColor);
  }

  removeWardrobeGroup(rig.bodyGroup, WARDROBE_TRIM_NAME);
  if (visual.palettePrimary && visual.paletteSecondary) {
    const trim = new THREE.Group();
    trim.name = WARDROBE_TRIM_NAME;
    const trimMat = new THREE.MeshStandardMaterial({
      color: visual.palettePrimary,
      emissive: visual.paletteSecondary,
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.3,
    });
    const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 8, 24), trimMat);
    collarTrim.rotation.x = Math.PI / 2;
    collarTrim.position.y = 1.34;
    const sashMat = new THREE.MeshStandardMaterial({
      color: visual.paletteSecondary,
      emissive: visual.palettePrimary,
      emissiveIntensity: 0.25,
      roughness: 0.45,
      metalness: 0.25,
    });
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 8, 24), sashMat);
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.86;
    trim.add(collarTrim, sash);
    rig.bodyGroup.add(trim);
  }

  removeWardrobeGroup(rig.root, WARDROBE_AURA_NAME);
  if (visual.auraColor) {
    const aura = new THREE.Group();
    aura.name = WARDROBE_AURA_NAME;
    const ring = (radius: number, tube: number, y: number, opacity: number) => {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(radius, tube, 8, 40),
        new THREE.MeshStandardMaterial({
          color: visual.auraColor as string,
          emissive: visual.auraColor as string,
          emissiveIntensity: 1.2,
          transparent: true,
          opacity,
          depthWrite: false,
          roughness: 0.3,
        }),
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.position.y = y;
      return mesh;
    };
    aura.add(ring(0.55, 0.018, 0.03, 0.85), ring(0.42, 0.012, 0.055, 0.6));
    rig.root.add(aura);
  }
}

// --- Emote pose (display-only) ---
// Applied after animateCharacterRig so it layers over locomotion/combat
// animation without changing position, velocity or any stat. Procedural
// rigs pose their arms/head; GLB rigs (no articulated arms here) tilt and
// bob the whole body instead. Reduced motion holds one static pose: no
// oscillation, bobbing or spinning.
export function applyEmotePoseToRig(
  rig: ArticulatedCharacter,
  pose: EmotePose,
  progress: number,
  reducedMotion: boolean,
): void {
  const p = THREE.MathUtils.clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  const env = reducedMotion ? 1 : Math.sin(Math.PI * p);
  const wave = reducedMotion ? 0 : Math.sin(p * Math.PI * 8);
  const bob = reducedMotion ? 0 : Math.abs(Math.sin(p * Math.PI * 6)) * 0.08 * env;

  switch (pose) {
    case 'wave':
      rig.rightArm.rotation.z = -2.2 * env + wave * 0.3 * env;
      rig.bodyGroup.rotation.z += 0.06 * env;
      break;
    case 'bow':
      rig.bodyGroup.rotation.x += 0.55 * env;
      rig.headGroup.rotation.x = 0.3 * env;
      rig.leftArm.rotation.x += 0.4 * env;
      rig.rightArm.rotation.x += 0.4 * env;
      break;
    case 'salute':
      rig.rightArm.rotation.z = -2.6 * env;
      rig.rightArm.rotation.x = -0.5 * env;
      rig.headGroup.rotation.x = -0.08 * env;
      break;
    case 'cheer':
      rig.leftArm.rotation.z = 2.4 * env;
      rig.rightArm.rotation.z = -2.4 * env;
      rig.bodyGroup.position.y += bob;
      break;
    case 'meditate':
      rig.leftArm.rotation.x = -0.9 * env;
      rig.rightArm.rotation.x = -0.9 * env;
      rig.leftArm.rotation.z = -0.5 * env;
      rig.rightArm.rotation.z = 0.5 * env;
      rig.bodyGroup.position.y -= 0.12 * env;
      rig.headGroup.rotation.x = 0.15 * env;
      break;
    case 'point':
      rig.rightArm.rotation.x = -1.5 * env;
      rig.leftArm.rotation.x += 0.3 * env;
      rig.bodyGroup.rotation.y += 0.2 * env;
      break;
    case 'laugh':
      rig.bodyGroup.rotation.x += (0.15 + (reducedMotion ? 0 : Math.sin(p * Math.PI * 12) * 0.04)) * env;
      rig.headGroup.rotation.x = -0.2 * env;
      rig.leftArm.rotation.x += 0.3 * env;
      rig.rightArm.rotation.x += 0.3 * env;
      break;
    case 'dance':
      rig.bodyGroup.rotation.y += (reducedMotion ? 0.3 : Math.sin(p * Math.PI * 6) * 0.45) * env;
      rig.bodyGroup.position.y += bob;
      rig.leftArm.rotation.z = (reducedMotion ? 1.6 : 1.6 + wave * 0.5) * env;
      rig.rightArm.rotation.z = (reducedMotion ? -1.6 : -1.6 - wave * 0.5) * env;
      break;
  }
}

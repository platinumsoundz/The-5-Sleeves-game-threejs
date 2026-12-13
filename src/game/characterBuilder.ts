import * as THREE from 'three';
import { CharacterConfig, ElementDomain } from '../types/game';
import { DOMAINS } from './canon';
import { modelManager } from './assetLoader';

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
  cipherOrb: THREE.Group | null;
  gliderMesh: THREE.Group | null;
  isProcedural: boolean;
  hitMaterials: THREE.MeshStandardMaterial[];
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
  isBlocking: boolean;
  hitFlashTimer: number;
  elapsed: number;
}

export function createAjayeRig(domain: ElementDomain, outfitHex = 0x27272a, skinHex = 0x8d5524): ArticulatedCharacter {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hitMaterials: THREE.MeshStandardMaterial[] = [];

  const jacketMat = new THREE.MeshStandardMaterial({
    color: outfitHex,
    roughness: 0.72,
    metalness: 0.12,
  });
  const undershirtMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.85,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.8,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.45,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.65,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x14110f,
    roughness: 0.9,
    metalness: 0.02,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  const domainInfo = DOMAINS[domain];
  // CANON: Green Sleeve (or active domain) on LEFT FOREARM ONLY!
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

  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), skinMat);
  leftHand.position.y = -0.52;
  leftArm.add(leftHand);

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

  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), skinMat);
  rightHand.position.y = -0.52;
  rightArm.add(rightHand);

  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0, -0.52, 0.06);
  rightArm.add(weaponAnchor);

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

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeMat);
  eyeL.position.set(0.044, 0.015, 0.118);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeMat);
  eyeR.position.set(-0.044, 0.015, 0.118);
  headGroup.add(eyeL, eyeR);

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
    cipherOrb: null,
    gliderMesh,
    isProcedural: true,
    hitMaterials,
  };
}

function createGliderWingMesh(hex: number, emissiveHex: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(0, 1.98, -0.05);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.7, roughness: 0.3 });
  const wingMat = new THREE.MeshStandardMaterial({
    color: hex,
    emissive: emissiveHex,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    roughness: 0.2,
  });

  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.8, 8), frameMat);
  crossbar.rotation.z = Math.PI / 2;
  g.add(crossbar);

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.56), wingMat);
  leftWing.position.set(0.48, 0.02, -0.06);
  leftWing.rotation.y = -0.18;
  leftWing.rotation.z = 0.08;
  g.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.56), wingMat);
  rightWing.position.set(-0.48, 0.02, -0.06);
  rightWing.rotation.y = 0.18;
  rightWing.rotation.z = -0.08;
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

export async function buildCharacterFromConfig(config: CharacterConfig): Promise<ArticulatedCharacter> {
  if (config.bodyModel === 'procedural-ajaye') {
    const rig = createAjayeRig(
      config.sleeveDomain,
      parseInt(config.outfitColor.replace('#', ''), 16) || 0x27272a,
      parseInt(config.skinTone.replace('#', ''), 16) || 0x8d5524,
    );
    if (config.weaponModel && config.weaponModel !== 'none') {
      const weapon = await modelManager.load(config.weaponModel, { scale: 0.75 });
      if (weapon) {
        weapon.rotation.y = Math.PI;
        rig.weaponAnchor.add(weapon);
      }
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

  const loaded = await modelManager.load(config.bodyModel, {
    tintHex: parseInt(config.outfitColor.replace('#', ''), 16) || 0x3b82f6,
  });

  if (loaded) {
    // Normalize height to ~1.68m
    const box = new THREE.Box3().setFromObject(loaded);
    const size = box.getSize(new THREE.Vector3());
    const scaleFactor = size.y > 0.05 ? 1.68 / size.y : 1;
    loaded.scale.multiplyScalar(scaleFactor);
    const box2 = new THREE.Box3().setFromObject(loaded);
    loaded.position.y -= box2.min.y;

    loaded.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.material && !Array.isArray(mesh.material)) {
          hitMaterials.push(mesh.material as THREE.MeshStandardMaterial);
        }
      }
    });
    bodyGroup.add(loaded);
  } else {
    // Fallback procedural rig if GLB fails
    return createAjayeRig(config.sleeveDomain);
  }

  // Attach hair GLB if selected
  if (config.hairModel && config.hairModel !== 'none' && config.hairModel !== 'procedural-curls') {
    const hair = await modelManager.load(config.hairModel, { tintHex: 0x18181b });
    if (hair) {
      hair.position.set(0, 1.38, 0);
      hair.scale.setScalar(0.85);
      bodyGroup.add(hair);
    }
  }

  // Add glowing Left-Forearm Sleeve Band overlay so every fighter/custom char carries a Sleeve!
  const domainInfo = DOMAINS[config.sleeveDomain];
  const sleeveMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.075, 0.24, 12),
    new THREE.MeshStandardMaterial({
      color: domainInfo.hex,
      emissive: domainInfo.emissiveHex,
      emissiveIntensity: 1.0,
      roughness: 0.25,
      metalness: 0.45,
    }),
  );
  sleeveMesh.position.set(0.32, 0.92, 0.05);
  sleeveMesh.rotation.z = -0.2;
  bodyGroup.add(sleeveMesh);

  const sleeveGlowLight = new THREE.PointLight(domainInfo.hex, 0.8, 2.2);
  sleeveGlowLight.position.set(0.36, 0.94, 0.08);
  bodyGroup.add(sleeveGlowLight);

  weaponAnchor.position.set(-0.34, 0.96, 0.24);
  bodyGroup.add(weaponAnchor);

  if (config.weaponModel && config.weaponModel !== 'none') {
    const weapon = await modelManager.load(config.weaponModel, { scale: 0.72 });
    if (weapon) {
      weapon.rotation.y = Math.PI;
      weaponAnchor.add(weapon);
    }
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
    cipherOrb: null,
    gliderMesh,
    isProcedural: false,
    hitMaterials,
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

export async function swapRigWeapon(rig: ArticulatedCharacter, weaponModelPath: string): Promise<void> {
  while (rig.weaponAnchor.children.length > 0) {
    rig.weaponAnchor.remove(rig.weaponAnchor.children[0]);
  }
  if (!weaponModelPath || weaponModelPath === 'none') return;
  const weapon = await modelManager.load(weaponModelPath, { scale: rig.isProcedural ? 0.75 : 0.72 });
  if (weapon) {
    weapon.rotation.y = Math.PI;
    rig.weaponAnchor.add(weapon);
  }
}

export function animateCharacterRig(rig: ArticulatedCharacter, anim: RigAnimInput, dt: number): void {
  // Hit flash tint
  const flash = anim.hitFlashTimer > 0;
  for (const mat of rig.hitMaterials) {
    if (mat.emissive) {
      if (flash) {
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = 0.55;
      } else if (mat.color && mat.color.getHex() !== 0x38bdf8) {
        mat.emissiveIntensity = 0;
      }
    }
  }

  // Cipher floating orb orbit
  if (rig.cipherOrb) {
    rig.cipherOrb.position.y = 1.32 + Math.sin(anim.elapsed * 3.2) * 0.09;
    rig.cipherOrb.children[1].rotation.z += dt * 2.2;
    rig.cipherOrb.children[2].rotation.y += dt * 1.8;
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
    const bob = anim.isClimbing
      ? Math.sin(anim.elapsed * 11) * 0.08
      : moving && anim.isGrounded && !anim.isSliding
        ? Math.abs(Math.sin(anim.elapsed * 10)) * 0.06
        : Math.sin(anim.elapsed * 2.4) * 0.015;
    const slideDrop = anim.isSliding ? -0.42 : 0;
    rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, bob + slideDrop, 14, dt);
    const targetTiltX = anim.isSliding
      ? -0.68
      : anim.isGliding
        ? 0.28
        : anim.isVaulting
          ? 0.65
          : anim.attackTimer > 0
            ? 0.25
            : moving
              ? 0.08
              : 0;
    rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, targetTiltX, 12, dt);
    return;
  }

  const moving = anim.speed > 0.2;
  const strideFreq = anim.speed > 6.2 ? 12.5 : 8.8;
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

  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, targetBodyX, 12, dt);
  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, targetBodyY, 14, dt);

  // Combat overrides
  if (anim.isBlocking) {
    rig.leftArm.rotation.x = -1.15;
    rig.leftArm.rotation.z = -0.45;
    rig.rightArm.rotation.x = -1.05;
  } else if (!anim.isGliding) {
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.08, 12, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.08, 12, dt);
  }

  if (anim.castTimer > 0) {
    // Extend LEFT FOREARM (the Sleeve arm!) forward when channeling elemental power
    rig.leftArm.rotation.x = -1.45;
    rig.leftArm.rotation.z = 0.15;
  }

  if (anim.attackTimer > 0) {
    rig.rightArm.rotation.x = -1.55;
    rig.bodyGroup.rotation.y = Math.sin(anim.attackTimer * 24) * 0.25;
  } else {
    rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 12, dt);
  }
}

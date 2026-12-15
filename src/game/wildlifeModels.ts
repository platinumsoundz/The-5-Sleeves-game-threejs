// Wildlife mesh builder + scene system for the Three.js game. Builds every
// creature from the shared primitive spec in wildlife.ts (mirrored by
// 3d/src/wildlife-models.js) — no model files, no external assets.
// Presentation/ecology only: no colliders, no damage.
import * as THREE from 'three';
import {
  createWildlifePopulation,
  stepWildlifePopulation,
  wildlifeModelSpec,
  wildlifePose,
  type WildlifeAgent,
  type WildlifeModelSpec,
  type WildlifePart,
  type WildlifePose,
  type WildlifeStepContext,
} from './wildlife';

export interface BuiltWildlife {
  root: THREE.Group;
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
  ears: THREE.Object3D[];
  head: THREE.Object3D | null;
  tail: THREE.Object3D | null;
  spec: WildlifeModelSpec;
  applyPose: (pose: WildlifePose) => void;
  dispose: () => void;
}

function geometryFor(part: WildlifePart): THREE.BufferGeometry {
  const s = part.size;
  switch (part.shape) {
    case 'sphere': return new THREE.SphereGeometry(s[0], s[1] || 8, s[2] || 6);
    case 'cone': return new THREE.ConeGeometry(s[0], s[1], s[2] || 6);
    case 'cylinder': return new THREE.CylinderGeometry(s[0], s[1], s[2], s[3] || 6);
    case 'torus': return new THREE.TorusGeometry(s[0], s[1], s[2] || 6, s[3] || 12);
    default: return new THREE.BoxGeometry(s[0], s[1], s[2]);
  }
}

/**
 * Build one creature. Pivots are Groups at the spec pivot points so the
 * shared pose layer can swing legs/wings/head/tail/ears.
 */
export function buildWildlifeModel(kind: string, region?: string): BuiltWildlife {
  const spec = wildlifeModelSpec(kind, region);
  const root = new THREE.Group();
  root.name = `wildlife-${spec.variantId}`;
  root.userData.category = 'wildlife';
  root.userData.variantId = spec.variantId;
  root.scale.setScalar(spec.scale);
  const pivots: Record<string, THREE.Group> = {};
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const materialFor = (part: WildlifePart) => {
    const key = `${part.color}|${part.emissive}|${part.emissiveIntensity}`;
    if (!materials.has(key)) {
      materials.set(key, new THREE.MeshStandardMaterial({
        color: part.color, roughness: .82, metalness: 0, flatShading: true,
        emissive: part.emissive || 0, emissiveIntensity: part.emissiveIntensity || 0,
      }));
    }
    return materials.get(key)!;
  };
  for (const part of spec.parts) {
    const mesh = new THREE.Mesh(geometryFor(part), materialFor(part));
    mesh.name = part.name;
    mesh.castShadow = true;
    mesh.rotation.set(part.rot[0], part.rot[1], part.rot[2]);
    if (part.anim && part.pivot) {
      if (!pivots[part.anim]) {
        const pivot = new THREE.Group();
        pivot.name = `pivot-${part.anim}`;
        pivot.position.set(part.pivot[0], part.pivot[1], part.pivot[2]);
        pivots[part.anim] = pivot;
        root.add(pivot);
      }
      mesh.position.set(
        part.pos[0] - part.pivot[0], part.pos[1] - part.pivot[1], part.pos[2] - part.pivot[2]);
      pivots[part.anim].add(mesh);
    } else {
      mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
      root.add(mesh);
    }
  }
  const legs = [0, 1, 2, 3].map((i) => pivots[`leg-${i}`]).filter(Boolean);
  const wings = [pivots['wing-l'], pivots['wing-r']].filter(Boolean);
  const ears = [pivots['ear-l'], pivots['ear-r']].filter(Boolean);
  return {
    root, legs, wings, ears,
    head: pivots.head || null, tail: pivots.tail || null, spec,
    applyPose(pose) {
      legs.forEach((leg, i) => {
        // Diagonal pairs: legPhase 0/pi flips the shared stride swing.
        leg.rotation.x = pose.legSwing * Math.cos(pose.legPhase[i] || 0);
      });
      if (wings[0]) wings[0].rotation.z = pose.wingFlap + pose.wingFold;
      if (wings[1]) wings[1].rotation.z = -pose.wingFlap - pose.wingFold;
      if (pivots.head) {
        pivots.head.rotation.x = pose.headPitch;
        pivots.head.rotation.y = pose.headYaw;
      }
      if (pivots.tail) pivots.tail.rotation.y = pose.tailSway;
      ears.forEach((ear, i) => { ear.rotation.x = i === 0 ? pose.earFlick : 0; });
      root.position.y += Math.max(-0.14, pose.bodyBob - pose.crouch);
      root.rotation.x = pose.bodyPitch;
    },
    dispose() {
      root.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });
      for (const material of materials.values()) material.dispose();
    },
  };
}

export interface WildlifeSystemContext extends WildlifeStepContext {
  groundY?: (x: number, z: number) => number;
}

/** Scene system: spawn a region population, step behaviour + poses. */
export function createWildlifeSystem(
  scene: THREE.Scene | null,
  { region = 'centre', anchor = { x: 0, z: 0 }, radius = 26, seed = 7, quality = 'balanced' }:
    { region?: string; anchor?: { x: number; z: number }; radius?: number; seed?: number; quality?: string } = {},
) {
  const agents: WildlifeAgent[] = createWildlifePopulation(region, { anchor, radius, seed, quality });
  const models = agents.map((agent) => {
    const model = buildWildlifeModel(agent.kind, agent.region);
    model.root.position.set(agent.x, agent.y, agent.z);
    model.root.rotation.y = agent.yaw;
    model.root.userData.contentId = agent.id;
    scene?.add(model.root);
    return model;
  });
  let elapsed = 0;
  return {
    agents,
    models,
    get snapshot() {
      return agents.map((a) => ({
        id: a.id, kind: a.kind, region: a.region, variantId: a.variantId,
        state: a.state, x: a.x, z: a.z, speed: a.speed,
      }));
    },
    update(dt: number, ctx: WildlifeSystemContext = {}) {
      elapsed += Math.max(0, Math.min(dt || 0, .25));
      const events = stepWildlifePopulation(agents, { ...ctx, dt, elapsed });
      agents.forEach((agent, i) => {
        const model = models[i];
        const groundY = ctx.groundY ? ctx.groundY(agent.x, agent.z) : 0;
        model.root.position.set(agent.x, groundY + agent.y, agent.z);
        model.root.rotation.y = agent.yaw;
        model.applyPose(wildlifePose(agent, { elapsed, reducedMotion: ctx.reducedMotion }));
      });
      return events;
    },
    dispose() {
      for (const model of models) {
        scene?.remove(model.root);
        model.dispose();
      }
    },
  };
}

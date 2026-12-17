import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

export interface ModelLoadOptions {
  tintHex?: number;
  emissiveHex?: number;
  emissiveIntensity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  scale?: number;
  /** Smooth (linear-mipmap + anisotropic) texture filtering for atlas
   *  models like the KayKit operatives; default keeps the crisp
   *  nearest-neighbour look the local pixel-style models use. */
  smoothTexture?: boolean;
  /** Give up and resolve null after this long (offline/CDN stall), so
   *  callers fall back to procedural rigs instead of hanging a build. */
  timeoutMs?: number;
}

export interface LoadedModel {
  group: THREE.Group;
  animations: THREE.AnimationClip[];
}

interface CacheEntry {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const DEFAULT_TIMEOUT_MS = 15000;

class GLTFModelManager {
  private loader: GLTFLoader;
  private cache = new Map<string, CacheEntry>();
  private inFlight = new Map<string, Promise<CacheEntry | null>>();

  constructor() {
    const manager = new THREE.LoadingManager();
    this.loader = new GLTFLoader(manager);
  }

  private fetchBase(url: string): Promise<CacheEntry | null> {
    const cached = this.cache.get(url);
    if (cached) return Promise.resolve(cached);
    let pending = this.inFlight.get(url);
    if (!pending) {
      pending = new Promise<CacheEntry | null>((resolve) => {
        this.loader.load(
          url,
          (gltf) => {
            const entry: CacheEntry = {
              scene: gltf.scene,
              animations: gltf.animations ?? [],
            };
            this.cache.set(url, entry);
            resolve(entry);
          },
          undefined,
          () => resolve(null),
        );
      });
      this.inFlight.set(url, pending);
      void pending.then(() => this.inFlight.delete(url));
    }
    return pending;
  }

  /** Load a model plus its embedded animation clips. Skinned meshes are
   *  cloned with SkeletonUtils so each instance keeps its own bones
   *  (a plain Object3D.clone shares the source skeleton and every
   *  copy would pose as one). Resolves null on any failure/timeout. */
  public async loadWithAnimations(
    url: string, options: ModelLoadOptions = {},
  ): Promise<LoadedModel | null> {
    if (!url || url === 'none' || url.startsWith('procedural-')) {
      return null;
    }
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const base = await Promise.race([
      this.fetchBase(url),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
    if (timer !== undefined) clearTimeout(timer);
    if (!base) return null;

    const cloned = skeletonClone(base.scene) as THREE.Group;
    const castShadow = options.castShadow ?? true;
    const receiveShadow = options.receiveShadow ?? true;

    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        // Skinned bounds move with the pose; a stale bind-pose sphere
        // culls animated characters at screen edges.
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          mesh.frustumCulled = false;
        }

        if (mesh.material) {
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const clonedMats = materials.map((mat) => {
            const m = mat.clone() as THREE.MeshStandardMaterial;
            if (typeof m.roughness === 'number') {
              m.roughness = Math.max(0.35, Math.min(0.85, m.roughness));
            }
            if (m.map) {
              m.map.colorSpace = THREE.SRGBColorSpace;
              if (options.smoothTexture) {
                m.map.magFilter = THREE.LinearFilter;
                m.map.minFilter = THREE.LinearMipmapLinearFilter;
                m.map.anisotropy = 8;
              } else {
                m.map.magFilter = THREE.NearestFilter;
              }
              m.map.needsUpdate = true;
            }
            // Only apply monochrome tintHex when the model has no colormap texture
            if (options.tintHex !== undefined && m.color && !m.map) {
              const isNearWhite = m.color.r > 0.92 && m.color.g > 0.92 && m.color.b > 0.92;
              if (isNearWhite) {
                m.color.setHex(options.tintHex);
              }
            }
            if (options.emissiveHex !== undefined && m.emissive) {
              m.emissive.setHex(options.emissiveHex);
              m.emissiveIntensity = options.emissiveIntensity ?? 0.35;
            }
            return m;
          });
          mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
        }
      }
    });

    if (options.scale !== undefined) {
      cloned.scale.setScalar(options.scale);
    }

    return { group: cloned, animations: base.animations };
  }

  public async load(url: string, options: ModelLoadOptions = {}): Promise<THREE.Group | null> {
    const loaded = await this.loadWithAnimations(url, options);
    return loaded ? loaded.group : null;
  }

  public clearCache(): void {
    this.cache.clear();
    this.inFlight.clear();
  }
}

export const modelManager = new GLTFModelManager();

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface ModelLoadOptions {
  tintHex?: number;
  emissiveHex?: number;
  emissiveIntensity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  scale?: number;
}

class GLTFModelManager {
  private loader: GLTFLoader;
  private cache = new Map<string, THREE.Group>();
  private inFlight = new Map<string, Promise<THREE.Group | null>>();

  constructor() {
    const manager = new THREE.LoadingManager();
    this.loader = new GLTFLoader(manager);
  }

  public async load(url: string, options: ModelLoadOptions = {}): Promise<THREE.Group | null> {
    if (!url || url === 'none' || url.startsWith('procedural-')) {
      return null;
    }

    let baseGroup = this.cache.get(url);
    if (!baseGroup) {
      let pending = this.inFlight.get(url);
      if (!pending) {
        pending = new Promise<THREE.Group | null>((resolve) => {
          this.loader.load(
            url,
            (gltf) => {
              this.cache.set(url, gltf.scene);
              resolve(gltf.scene);
            },
            undefined,
            () => {
              resolve(null);
            },
          );
        });
        this.inFlight.set(url, pending);
      }
      const loaded = await pending;
      this.inFlight.delete(url);
      if (!loaded) return null;
      baseGroup = loaded;
    }

    const cloned = baseGroup.clone(true);
    const castShadow = options.castShadow ?? true;
    const receiveShadow = options.receiveShadow ?? true;

    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;

        if (mesh.material) {
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const clonedMats = materials.map((mat) => {
            const m = mat.clone() as THREE.MeshStandardMaterial;
            if (typeof m.roughness === 'number') {
              m.roughness = Math.max(0.35, Math.min(0.85, m.roughness));
            }
            if (m.map) {
              m.map.colorSpace = THREE.SRGBColorSpace;
              m.map.magFilter = THREE.NearestFilter;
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

    return cloned;
  }

  public clearCache(): void {
    this.cache.clear();
    this.inFlight.clear();
  }
}

export const modelManager = new GLTFModelManager();

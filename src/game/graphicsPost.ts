import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { QualityProfileName } from './performanceProfiles';

export interface GraphicsProfile {
  post: boolean;
  bloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  saturation: number;
  contrast: number;
  vignette: number;
  grain: number;
  samples: number;
  cameraFar: number;
  detailDistance: number;
}

/**
 * Visual-richness budgets. Performance stays a direct render (phone /
 * software-GL safe); Balanced adds a restrained grade + bloom; Sharp and
 * Cinematic trade GPU headroom for MSAA render targets, stronger bloom,
 * longer view distance and denser detail culling radii. The frame
 * governor still owns dynamic resolution and can shed bloom first.
 */
export const GRAPHICS_PROFILES: Readonly<Record<QualityProfileName, Readonly<GraphicsProfile>>> =
  Object.freeze({
    performance: Object.freeze({
      post: false, bloom: false, bloomStrength: 0, bloomRadius: 0,
      bloomThreshold: 1, saturation: 1, contrast: 1, vignette: 0,
      grain: 0, samples: 0, cameraFar: 240, detailDistance: 72,
    }),
    balanced: Object.freeze({
      post: true, bloom: true, bloomStrength: 0.22, bloomRadius: 0.5,
      bloomThreshold: 0.86, saturation: 1.08, contrast: 1.04,
      vignette: 0.16, grain: 0.012, samples: 0, cameraFar: 290,
      detailDistance: 96,
    }),
    sharp: Object.freeze({
      post: true, bloom: true, bloomStrength: 0.32, bloomRadius: 0.58,
      bloomThreshold: 0.82, saturation: 1.12, contrast: 1.06,
      vignette: 0.2, grain: 0.016, samples: 4, cameraFar: 340,
      detailDistance: 124,
    }),
    cinematic: Object.freeze({
      post: true, bloom: true, bloomStrength: 0.42, bloomRadius: 0.68,
      bloomThreshold: 0.78, saturation: 1.16, contrast: 1.08,
      vignette: 0.24, grain: 0.02, samples: 4, cameraFar: 400,
      detailDistance: 156,
    }),
  });

export function graphicsProfile(name: unknown): Readonly<GraphicsProfile> {
  return GRAPHICS_PROFILES[name as QualityProfileName] ?? GRAPHICS_PROFILES.balanced;
}

/** Governor scale at which bloom is shed before resolution is crushed. */
export function bloomEnabledFor(name: unknown, governorScale: number): boolean {
  const profile = graphicsProfile(name);
  if (!profile.bloom) return false;
  const floor = name === 'cinematic' ? 0.62 : name === 'sharp' ? 0.72 : 0.82;
  return governorScale >= floor;
}

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.04 },
    uVignette: { value: 0.16 },
    uGrain: { value: 0.012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      // Warm highlights / cool shadows: the golden-hour richness cue,
      // kept subtle so canon element colours stay readable.
      col += vec3(0.035, 0.012, -0.025) * smoothstep(0.45, 1.0, luma);
      col += vec3(-0.012, 0.008, 0.03) * (1.0 - smoothstep(0.0, 0.45, luma));
      vec2 centred = vUv - 0.5;
      float vignette = 1.0 - dot(centred, centred) * uVignette * 2.2;
      col *= clamp(vignette, 0.72, 1.0);
      col += (hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 17.0) - 0.5) * uGrain;
      gl_FragColor = vec4(col, texel.a);
    }`,
};

export class GraphicsPostPipeline {
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private gradePass: ShaderPass;
  private quality: QualityProfileName;
  private governorScale = 1;
  private reducedMotion = false;

  constructor(
    private renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    quality: QualityProfileName,
    width: number,
    height: number,
  ) {
    this.quality = quality;
    const profile = graphicsProfile(quality);
    const target = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: profile.samples,
    });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      profile.bloomStrength,
      profile.bloomRadius,
      profile.bloomThreshold,
    );
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());
    this.applyProfile();
    this.setSize(width, height, renderer.getPixelRatio());
  }

  private applyProfile(): void {
    const profile = graphicsProfile(this.quality);
    this.bloomPass.enabled = bloomEnabledFor(this.quality, this.governorScale);
    this.bloomPass.strength = profile.bloomStrength;
    this.bloomPass.radius = profile.bloomRadius;
    this.bloomPass.threshold = profile.bloomThreshold;
    const u = this.gradePass.uniforms;
    u.uSaturation.value = profile.saturation;
    u.uContrast.value = profile.contrast;
    u.uVignette.value = profile.vignette;
    u.uGrain.value = this.reducedMotion ? 0 : profile.grain;
  }

  setQuality(quality: QualityProfileName): void {
    this.quality = quality;
    this.applyProfile();
  }

  setGovernorScale(scale: number): void {
    if (Math.abs(scale - this.governorScale) < 0.001) return;
    this.governorScale = scale;
    this.applyProfile();
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.applyProfile();
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(Math.max(1, width), Math.max(1, height));
  }

  get enabled(): boolean {
    return graphicsProfile(this.quality).post;
  }

  render(scene: THREE.Scene, camera: THREE.Camera, elapsedSeconds: number): void {
    if (!this.enabled) {
      this.renderer.render(scene, camera);
      return;
    }
    this.gradePass.uniforms.uTime.value = this.reducedMotion ? 0 : elapsedSeconds;
    this.composer.render();
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.gradePass.dispose();
    this.composer.dispose();
  }
}

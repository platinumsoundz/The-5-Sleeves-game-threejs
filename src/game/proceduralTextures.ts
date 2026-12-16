import * as THREE from 'three';

/**
 * Original, deterministic procedural surface textures. No external or
 * franchise assets: every map is painted from seeded noise/shapes at
 * boot, so the download stays small and the look is ours. Colour maps
 * are near-neutral so existing material colours still carry identity;
 * bump maps reuse the same painting language for raking-light detail.
 */

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function canvasTexture(
  size: number,
  paint: (ctx: CanvasRenderingContext2D, rand: () => number) => void,
  seed: number,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  paint(ctx, seeded(seed));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Multi-scale ground detail: soil blotches, grass flecks, pebbles. */
export function createGroundDetailTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture;
} {
  const map = canvasTexture(512, (ctx, rand) => {
    ctx.fillStyle = '#49614d';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      const x = rand() * 512; const y = rand() * 512;
      const r = 8 + rand() * 42;
      const tones = ['rgba(58,92,58,0.20)', 'rgba(92,116,72,0.16)',
        'rgba(74,64,44,0.14)', 'rgba(38,62,46,0.22)'];
      ctx.fillStyle = tones[i % tones.length];
      ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.45 + rand() * 0.5), rand() * 3.14, 0, 6.29); ctx.fill();
    }
    for (let i = 0; i < 9000; i++) {
      const x = rand() * 512; const y = rand() * 512;
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(150,190,110,0.35)' : 'rgba(34,66,40,0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 3, y - 2 - rand() * 5); ctx.stroke();
    }
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = `rgba(${120 + rand() * 60},${115 + rand() * 45},${95 + rand() * 35},0.5)`;
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 512, 1 + rand() * 2.6, 0.8 + rand() * 1.6, rand() * 3, 0, 6.29);
      ctx.fill();
    }
  }, 20261216);
  const bumpMap = canvasTexture(256, (ctx, rand) => {
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const v = 86 + Math.floor(rand() * 96);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 3, 1 + rand() * 5);
    }
  }, 9182, THREE.NoColorSpace);
  for (const texture of [map, bumpMap]) {
    texture.repeat.set(52, 52);
    texture.anisotropy = Math.min(16, maxAnisotropy);
  }
  return { map, bumpMap };
}

/** Asphalt with aggregate, cracks, worn edges and a dashed centre line. */
export function createAsphaltTexture(): THREE.CanvasTexture {
  return canvasTexture(512, (ctx, rand) => {
    ctx.fillStyle = '#343943'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 15000; i++) {
      const v = 38 + Math.floor(rand() * 58);
      ctx.fillStyle = `rgba(${v},${v + 3},${v + 9},${0.25 + rand() * 0.5})`;
      ctx.fillRect(rand() * 512, rand() * 512, 1.4, 1.4);
    }
    for (let i = 0; i < 26; i++) { // patched tar seams / cracks
      ctx.strokeStyle = 'rgba(18,20,24,0.55)';
      ctx.lineWidth = 1 + rand() * 2;
      let x = rand() * 512; let y = rand() * 512;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) { x += (rand() - 0.5) * 70; y += rand() * 46; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // Worn edge lines (u = across the ribbon) + dashed centre line.
    ctx.fillStyle = 'rgba(226,222,198,0.72)';
    ctx.fillRect(18, 0, 7, 512); ctx.fillRect(487, 0, 7, 512);
    ctx.fillStyle = 'rgba(240,214,130,0.88)';
    ctx.fillRect(248, 26, 16, 150); ctx.fillRect(248, 336, 16, 150);
    for (let i = 0; i < 900; i++) { // wear the paint back
      ctx.fillStyle = 'rgba(52,57,67,0.5)';
      const onLine = rand();
      const x = onLine < 0.5 ? 246 + rand() * 20 : (rand() < 0.5 ? 16 + rand() * 11 : 485 + rand() * 11);
      ctx.fillRect(x, rand() * 512, 2, 2);
    }
  }, 77123);
}

/** Near-neutral plaster/stone courses; material colour tints it. */
export function createWallTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(256, (ctx, rand) => {
    ctx.fillStyle = '#e8e2d4'; ctx.fillRect(0, 0, 256, 256);
    const rowH = 32;
    for (let row = 0; row < 256 / rowH; row++) {
      const offset = row % 2 === 0 ? 0 : 32;
      for (let col = -1; col < 5; col++) {
        const v = 216 + Math.floor(rand() * 30);
        ctx.fillStyle = `rgb(${v},${v - 8},${v - 28})`;
        ctx.fillRect(col * 64 + offset + 2, row * rowH + 2, 60, rowH - 4);
      }
    }
    ctx.strokeStyle = 'rgba(96,84,66,0.55)'; ctx.lineWidth = 2;
    for (let y = 0; y <= 256; y += rowH) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = `rgba(90,78,58,${rand() * 0.16})`;
      ctx.fillRect(rand() * 256, rand() * 256, 1.6, 1.6);
    }
    // Weather streaks under the eaves line.
    for (let i = 0; i < 22; i++) {
      const x = rand() * 256;
      const grad = ctx.createLinearGradient(0, 0, 0, 90);
      grad.addColorStop(0, 'rgba(80,70,52,0.20)');
      grad.addColorStop(1, 'rgba(80,70,52,0)');
      ctx.fillStyle = grad; ctx.fillRect(x, 0, 3 + rand() * 5, 90);
    }
  }, 4451);
  texture.repeat.set(1.6, 1.2);
  return texture;
}

/** Shingle rows for roofs; material colour tints it. */
export function createRoofTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(256, (ctx, rand) => {
    ctx.fillStyle = '#cfc8bd'; ctx.fillRect(0, 0, 256, 256);
    const rowH = 28;
    for (let row = 0; row < 256 / rowH + 1; row++) {
      const offset = row % 2 === 0 ? 0 : 21;
      for (let col = -1; col < 8; col++) {
        const v = 168 + Math.floor(rand() * 58);
        ctx.fillStyle = `rgb(${v},${v - 6},${v - 16})`;
        ctx.fillRect(col * 42 + offset + 1, row * rowH, 40, rowH + 6);
        ctx.fillStyle = 'rgba(40,32,24,0.45)';
        ctx.fillRect(col * 42 + offset + 1, row * rowH + rowH + 2, 40, 4);
      }
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = `rgba(60,50,38,${rand() * 0.2})`;
      ctx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
    }
  }, 9917);
  texture.repeat.set(3, 2);
  return texture;
}

let wallTexture: THREE.CanvasTexture | null = null;
let roofTexture: THREE.CanvasTexture | null = null;
let asphaltTexture: THREE.CanvasTexture | null = null;

/** Shared singletons (browser only; null under node checks). */
export function sharedWallTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  wallTexture ??= createWallTexture();
  return wallTexture;
}
export function sharedRoofTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  roofTexture ??= createRoofTexture();
  return roofTexture;
}
export function sharedAsphaltTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  asphaltTexture ??= createAsphaltTexture();
  return asphaltTexture;
}

// Photo-mode share cards: composite the live 3D canvas into a Unity-style
// PNG (deep purple/blue glass, cyan circuit frame, golden mist, Noto Serif
// display type) for download or the Web Share API. Everything happens on
// this device — nothing is uploaded; sharing only ever happens when the
// player picks a target in their own OS share sheet.
import { PHOTO_FILTER_CSS, sanitizeCaption, type PhotoState } from './style-bests-photo';

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 675;

export interface ShareCardOptions {
  /** Freshly captured 3D frame (see engine.captureFrame), or null for the
   *  gradient-only fallback card when the renderer is not ready yet. */
  sourceCanvas: HTMLCanvasElement | null;
  photo: PhotoState;
  heroName: string;
  /** e.g. "Story · Level 5" or "Fighting · Round 2". */
  subtitle: string;
  /** Canon-safe label: a real domain ("Wind Sleeve") or, for Cipher,
   *  "Cipher — ally, not a domain". Never a selectable domain. */
  identityLabel: string;
  /** Short stat lines shown as chips, e.g. "Best combo ×8". */
  statLines?: string[];
  date?: Date;
}

function truncate(text: string, max: number): string {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, Math.max(0, max - 1))}…` : clean;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/** Draw `source` cover-cropped into the rect, honouring the photo filter. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  x: number, y: number, w: number, h: number,
  filterCss: string,
): void {
  const sw = source.width;
  const sh = source.height;
  if (!sw || !sh) return;
  const scale = Math.max(w / sw, h / sh);
  const cropW = w / scale;
  const cropH = h / scale;
  const sx = (sw - cropW) / 2;
  const sy = (sh - cropH) / 2;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 18);
  ctx.clip();
  try {
    ctx.filter = filterCss;
  } catch {
    /* older canvas: unfiltered capture is still a valid card */
  }
  ctx.drawImage(source, sx, sy, cropW, cropH, x, y, w, h);
  ctx.restore();
}

function drawCircuitFrame(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(103,232,249,.85)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, x, y, w, h, 18);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,198,111,.55)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, x + 9, y + 9, w - 18, h - 18, 13);
  ctx.stroke();
  // Circuit corner ticks + nodes, echoing the Unity menu frame.
  ctx.strokeStyle = 'rgba(103,232,249,.9)';
  ctx.fillStyle = '#e8c66f';
  ctx.lineWidth = 3;
  const tick = 34;
  const corners: [number, number, number, number][] = [
    [x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * tick, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * tick);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + dx * tick, cy, 4, 0, Math.PI * 2);
    ctx.arc(cx, cy + dy * tick, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function renderShareCard(options: ShareCardOptions): HTMLCanvasElement {
  const { photo, date = new Date() } = options;
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');

  // Unity-style backdrop: deep purple/blue with golden mist.
  const bg = ctx.createLinearGradient(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  bg.addColorStop(0, '#24124f');
  bg.addColorStop(0.55, '#101740');
  bg.addColorStop(1, '#07051a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  const mist = ctx.createRadialGradient(
    SHARE_CARD_WIDTH / 2, SHARE_CARD_HEIGHT * 1.05, 40,
    SHARE_CARD_WIDTH / 2, SHARE_CARD_HEIGHT * 1.05, SHARE_CARD_WIDTH * 0.62,
  );
  mist.addColorStop(0, 'rgba(232,198,111,.38)');
  mist.addColorStop(1, 'rgba(232,198,111,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  const glow = ctx.createRadialGradient(
    SHARE_CARD_WIDTH * 0.82, -60, 20, SHARE_CARD_WIDTH * 0.82, -60, 520,
  );
  glow.addColorStop(0, 'rgba(88,60,180,.5)');
  glow.addColorStop(1, 'rgba(88,60,180,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  // Captured frame.
  const imgX = 48;
  const imgY = 44;
  const imgW = SHARE_CARD_WIDTH - imgX * 2;
  const imgH = 452;
  if (options.sourceCanvas) {
    drawCover(ctx, options.sourceCanvas, imgX, imgY, imgW, imgH, PHOTO_FILTER_CSS[photo.filter]);
  } else {
    ctx.save();
    roundRectPath(ctx, imgX, imgY, imgW, imgH, 18);
    ctx.fillStyle = 'rgba(16,12,56,.72)';
    ctx.fill();
    ctx.fillStyle = '#a5f3fc';
    ctx.font = '600 26px "Noto Serif", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('The tower through the golden mist', SHARE_CARD_WIDTH / 2, imgY + imgH / 2);
    ctx.restore();
  }

  if (photo.frame === 'letterbox') {
    ctx.fillStyle = '#000';
    const bar = Math.round(imgH * 0.11);
    ctx.fillRect(imgX, imgY, imgW, bar);
    ctx.fillRect(imgX, imgY + imgH - bar, imgW, bar);
  }
  if (photo.frame === 'circuit') {
    drawCircuitFrame(ctx, imgX, imgY, imgW, imgH);
  } else {
    ctx.save();
    ctx.strokeStyle = 'rgba(103,232,249,.4)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, imgX, imgY, imgW, imgH, 18);
    ctx.stroke();
    ctx.restore();
  }

  // Identity chip over the frame (canon label supplied by the caller).
  const identity = truncate(options.identityLabel, 42);
  if (identity) {
    ctx.save();
    ctx.font = '700 19px ui-sans-serif, system-ui, sans-serif';
    const chipW = ctx.measureText(identity).width + 36;
    const chipX = imgX + 22;
    const chipY = imgY + imgH - 58;
    roundRectPath(ctx, chipX, chipY, chipW, 38, 19);
    ctx.fillStyle = 'rgba(10,10,40,.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,198,111,.75)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#f6ecd4';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(identity, chipX + 18, chipY + 20);
    ctx.restore();
  }

  // Title block.
  const textX = 56;
  const baseY = imgY + imgH + 58;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#e8c66f';
  ctx.font = '700 17px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('T H E   5   S L E E V E S   ·   P H O T O   M O D E', textX, baseY - 34);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(103,232,249,.65)';
  ctx.shadowBlur = 18;
  ctx.font = '900 46px "Noto Serif", Georgia, serif';
  ctx.fillText(truncate(options.heroName || 'Ajaye', 34), textX, baseY + 12);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#a5f3fc';
  ctx.font = '600 21px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(truncate(options.subtitle, 58), textX, baseY + 46);
  ctx.restore();

  // Caption (player text, sanitised exactly as in the overlay) + date.
  const caption = truncate(sanitizeCaption(photo.caption), 64);
  ctx.save();
  ctx.textAlign = 'right';
  if (caption) {
    ctx.fillStyle = '#f6ecd4';
    ctx.font = 'italic 600 24px "Noto Serif", Georgia, serif';
    ctx.fillText(`“${caption}”`, SHARE_CARD_WIDTH - 56, baseY + 10);
  }
  ctx.fillStyle = 'rgba(219,234,254,.85)';
  ctx.font = '600 18px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(date.toISOString().slice(0, 10), SHARE_CARD_WIDTH - 56, baseY + 46);
  const stats = (options.statLines ?? []).map((line) => truncate(line, 30)).filter(Boolean).slice(0, 3);
  if (stats.length) {
    ctx.fillStyle = '#e8c66f';
    ctx.font = '700 18px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(stats.join('   ·   '), SHARE_CARD_WIDTH - 56, baseY + 78);
  }
  ctx.restore();

  // Outer circuit edge for the whole card.
  drawCircuitFrame(ctx, 14, 14, SHARE_CARD_WIDTH - 28, SHARE_CARD_HEIGHT - 28);
  return canvas;
}

export function shareCardFilename(date: Date = new Date()): string {
  return `five-sleeves-photo-${date.toISOString().slice(0, 10)}.png`;
}

export async function createShareCardBlob(options: ShareCardOptions): Promise<Blob> {
  const canvas = renderShareCard(options);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not create the PNG share card in this browser.');
  return blob;
}

/** Browser download of the PNG. Returns the filename used. */
export function downloadShareCard(blob: Blob, filename: string = shareCardFilename()): string {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function canShareShareCard(blob: Blob, filename: string = shareCardFilename()): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
    if (typeof navigator.canShare !== 'function') return false;
    return navigator.canShare({ files: [new File([blob], filename, { type: 'image/png' })] });
  } catch {
    return false;
  }
}

export type ShareCardShareResult = 'shared' | 'cancelled' | 'unsupported';

/** Web Share with the PNG attached; the player picks the target. */
export async function shareShareCard(
  blob: Blob,
  { title, text, filename = shareCardFilename() }: { title: string; text: string; filename?: string },
): Promise<ShareCardShareResult> {
  if (!canShareShareCard(blob, filename)) return 'unsupported';
  try {
    await navigator.share({
      title,
      text,
      files: [new File([blob], filename, { type: 'image/png' })],
    });
    return 'shared';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    throw error;
  }
}

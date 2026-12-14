/**
 * Item photos → "studio" presentation.
 *
 * 1. Background removal runs on the device (ONNX model, downloaded once and cached).
 * 2. The garment is trimmed, colour-corrected for the light in the original photo,
 *    centred at a fixed scale on a transparent canvas and given the same soft shadow,
 *    so every item in the wardrobe looks shot in the same studio.
 *
 * Straightening and flattening a crumpled garment needs a generative image model
 * and is planned for v2; see README.
 */
import { decode, canvas, toBlob, drawScaled } from './image';
import { itemColour, type Pixels } from './colour';

export const STUDIO_W = 1000;
export const STUDIO_H = 1200;

export type Progress = (label: string, fraction: number) => void;

/** Manual adjustments from the Edit cutout sheet, each from -100 to 100; 0 keeps the detected look. */
export type Tweaks = { brightness: number; warmth: number; contrast: number };
export const NO_TWEAKS: Tweaks = { brightness: 0, warmth: 0, contrast: 0 };

/** Remove the background. Returns a PNG with transparency, same size as the input. */
export async function cutout(blob: Blob, onProgress?: Progress): Promise<Blob> {
  if (import.meta.env.MODE === 'preview') {
    // The hosted preview does not ship the model; see simpleCutout.ts.
    onProgress?.('Removing background', 0.5);
    return (await import('./simpleCutout')).simpleCutout(blob);
  }
  const { removeBackground } = await import('@imgly/background-removal');
  return removeBackground(blob, {
    // The model is served by this app itself (see cutout-model.plugin.ts).
    publicPath: new URL('./cutout-model/', document.baseURI).href,
    model: 'medium',
    output: { format: 'image/png' },
    progress: (key: string, current: number, total: number) => {
      const fetching = key.startsWith('fetch');
      onProgress?.(fetching ? 'Downloading cutout model (first time only)' : 'Removing background', total ? current / total : 0);
    },
  });
}

/** Bounding box of pixels with alpha above `threshold`. */
export function alphaBounds(px: Pixels, threshold = 24): { x: number; y: number; w: number; h: number } | null {
  const { width: w, height: h, data } = px;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * Estimate how to neutralise the light of the original photo from its background
 * (the pixels the cutout removed). Returns per-channel gains, kept gentle so that
 * the garment's own colour is never pushed far.
 */
export function lightCorrection(original: Pixels, mask: Pixels): [number, number, number] {
  const { width: w, height: h, data } = original;
  const md = mask.data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < w * h; i++) {
    if (md[i * 4 + 3] > 16) continue;
    r += data[i * 4]; g += data[i * 4 + 1]; b += data[i * 4 + 2]; n++;
  }
  if (n < w * h * 0.05) return [1, 1, 1];
  r /= n; g /= n; b /= n;
  const grey = (r + g + b) / 3;
  if (grey < 8) return [1, 1, 1];
  // Strongly coloured backgrounds (a red sofa) say little about the light: skip white balance.
  const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / grey;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  // A warm wall and a warm-light cast look the same, so white balance stays very gentle:
  // it softens a cast without turning an oat knit grey or a camel coat beige.
  const wb = chroma > 0.15 ? [1, 1, 1] : [grey / r, grey / g, grey / b].map((v) => clamp(v ** 0.3, 0.96, 1.05));
  // Exposure: bring a light backdrop toward ~ 205/255, half-way, within limits.
  const exposure = clamp((205 / grey) ** 0.5, 0.88, 1.22);
  return [wb[0] * exposure, wb[1] * exposure, wb[2] * exposure];
}

/** Where the trimmed garment goes on the studio canvas. */
export function studioPlacement(w: number, h: number) {
  const boxW = STUDIO_W * 0.8;
  const boxH = STUDIO_H * 0.8;
  const s = Math.min(boxW / w, boxH / h);
  const dw = w * s;
  const dh = h * s;
  return { s, x: (STUDIO_W - dw) / 2, y: (STUDIO_H - dh) / 2 - STUDIO_H * 0.015, w: dw, h: dh };
}

function readPixels(c: HTMLCanvasElement): ImageData {
  return c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height);
}

/**
 * Light + manual tweaks, pixel by pixel: `src` → `dst` (may be the same ImageData).
 * Shared by the saved studio image and the live preview in the Edit cutout sheet.
 */
export function tweakPixels(src: ImageData, dst: ImageData, tweaks: Tweaks, gain: [number, number, number] = [1, 1, 1]) {
  const bright = 2 ** (tweaks.brightness / 100);
  const warm = (tweaks.warmth / 100) * 0.12;
  const contrast = 1 + (tweaks.contrast / 100) * 0.6;
  const clamp255 = (v: number) => Math.max(0, Math.min(255, v));
  const a = src.data, d = dst.data;
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] * gain[0] * bright * (1 + warm);
    const g = a[i + 1] * gain[1] * bright;
    const b = a[i + 2] * gain[2] * bright * (1 - warm);
    d[i] = clamp255((r - 128) * contrast + 128);
    d[i + 1] = clamp255((g - 128) * contrast + 128);
    d[i + 2] = clamp255((b - 128) * contrast + 128);
    d[i + 3] = a[i + 3];
  }
}

/**
 * Small, trimmed, light-corrected garment pixels for the live preview (no manual tweaks yet).
 * Without a cutout, the whole photo is used.
 */
export async function previewSource(originalBlob: Blob, cutoutBlob: Blob | null, max = 520): Promise<ImageData> {
  const orig = await decode(originalBlob);
  if (!cutoutBlob) return readPixels(drawScaled(orig, max));
  const cut = drawScaled(await decode(cutoutBlob), max);
  const cutPx = readPixels(cut);
  const o = canvas(cut.width, cut.height);
  o.getContext('2d')!.drawImage(orig, 0, 0, cut.width, cut.height);
  const gain = lightCorrection(readPixels(o), cutPx);
  const box = alphaBounds(cutPx) ?? { x: 0, y: 0, w: cut.width, h: cut.height };
  const t = canvas(box.w, box.h);
  const ctx = t.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(cut, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  const px = ctx.getImageData(0, 0, box.w, box.h);
  tweakPixels(px, px, NO_TWEAKS, gain);
  return px;
}

/**
 * Build the studio image from the original photo and its cutout.
 * Returns a transparent PNG at 1000×1200 and the garment's dominant colour.
 */
export async function studio(
  originalBlob: Blob,
  cutoutBlob: Blob,
  tweaks: Tweaks = NO_TWEAKS,
): Promise<{ image: Blob; colour: { hex: string; name: string } }> {
  const cutImg = await decode(cutoutBlob);
  const cut = drawScaled(cutImg, 1600);
  const cutPx = readPixels(cut);

  // Original at the same size as the cutout, for the light estimate.
  const orig = canvas(cut.width, cut.height);
  orig.getContext('2d')!.drawImage(await decode(originalBlob), 0, 0, cut.width, cut.height);
  const gain = lightCorrection(readPixels(orig), cutPx);

  const box = alphaBounds(cutPx) ?? { x: 0, y: 0, w: cut.width, h: cut.height };

  // Trim + light-correct the garment.
  const trimmed = canvas(box.w, box.h);
  const tctx = trimmed.getContext('2d', { willReadFrequently: true })!;
  tctx.drawImage(cut, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  const tp = tctx.getImageData(0, 0, box.w, box.h);
  // Manual tweaks from the Edit cutout sheet, applied on top of the automatic light correction.
  tweakPixels(tp, tp, tweaks, gain);
  tctx.putImageData(tp, 0, 0);

  const out = canvas(STUDIO_W, STUDIO_H);
  const ctx = out.getContext('2d')!;
  const p = studioPlacement(box.w, box.h);

  // Soft floor shadow, identical for every item.
  const cy = p.y + p.h + STUDIO_H * 0.012;
  const rx = Math.max(p.w * 0.42, 120);
  const ry = STUDIO_H * 0.022;
  ctx.save();
  ctx.translate(STUDIO_W / 2, cy);
  ctx.scale(1, ry / rx);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  grad.addColorStop(0, 'rgba(30, 24, 18, 0.16)');
  grad.addColorStop(0.6, 'rgba(30, 24, 18, 0.06)');
  grad.addColorStop(1, 'rgba(30, 24, 18, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(trimmed, p.x, p.y, p.w, p.h);

  return { image: await toBlob(out, 'image/png'), colour: itemColour(tp) };
}

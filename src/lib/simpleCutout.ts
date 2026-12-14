/**
 * A light background remover for the hosted preview, where the on-device model is not shipped.
 * Works for an item photographed against a plain wall or floor: everything connected to the
 * photo's edge that looks like the backdrop becomes transparent. Shadows are tolerated because
 * lightness counts less than hue.
 */
import { kmeans, rgbToLab, type Lab } from './colour';
import { canvas, decode, drawScaled, toBlob } from './image';

const MAX = 1200;
const LIGHTNESS_WEIGHT = 0.35;
const THRESHOLD = 16;

export async function simpleCutout(blob: Blob): Promise<Blob> {
  const src = drawScaled(await decode(blob), MAX);
  const { width: w, height: h } = src;
  const ctx = src.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const lab: Lab[] = new Array(w * h);
  for (let i = 0; i < w * h; i++) lab[i] = rgbToLab([px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]);

  // Backdrop colours: clusters of the outer band of the photo.
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  const border: Lab[] = [];
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2)
      if (x < band || y < band || x >= w - band || y >= h - band) border.push(lab[y * w + x]);
  const backdrop = kmeans(border, border.map(() => 1), 4).map((c) => c.lab);

  const far = (i: number) => {
    const [L, a, b] = lab[i];
    let best = Infinity;
    for (const [L2, a2, b2] of backdrop) {
      const d = Math.hypot((L - L2) * LIGHTNESS_WEIGHT, a - a2, b - b2);
      if (d < best) best = d;
    }
    return best;
  };

  // Flood from the edges through backdrop-like pixels.
  const bg = new Uint8Array(w * h);
  const stack: number[] = [];
  const visit = (i: number) => {
    if (!bg[i] && far(i) < THRESHOLD) { bg[i] = 1; stack.push(i); }
  };
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (y > 0) visit(i - w);
    if (y < h - 1) visit(i + w);
  }

  // Soft edge: average the mask over a 3×3 neighbourhood.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let fg = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          fg += bg[yy * w + xx] ? 0 : 1; n++;
        }
      px[(y * w + x) * 4 + 3] = Math.round((fg / n) * 255);
    }

  const out = canvas(w, h);
  out.getContext('2d')!.putImageData(img, 0, 0);
  return toBlob(out, 'image/png');
}

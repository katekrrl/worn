/**
 * Colour science for palettes: sRGB ↔ CIELAB, ΔE, weighted k-means,
 * outfit palette extraction and fashion colour names.
 * Pure functions over pixel arrays, so they run in tests without a browser.
 */
import type { Swatch } from './db';

export type RGB = [number, number, number];
export type Lab = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function rgbToHex([r, g, b]: RGB | number[]): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return ('#' + c(r) + c(g) + c(b)).toUpperCase();
}

const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const unlin = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
const finv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));

export function rgbToLab([r, g, b]: RGB | number[]): Lab {
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labToRgb([L, a, b]: Lab | number[]): RGB {
  const fy = (L + 16) / 116;
  const X = finv(fy + a / 500) * 0.95047;
  const Y = finv(fy);
  const Z = finv(fy - b / 200) * 1.08883;
  const R = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
  const G = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
  const B = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  return [unlin(R), unlin(G), unlin(B)].map((v) => Math.max(0, Math.min(255, v))) as RGB;
}

/** CIE76 colour difference: good enough for clustering and naming. */
export function deltaE(a: Lab | number[], b: Lab | number[]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Relative luminance 0–1, used to pick readable text over a colour. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

// ---------------------------------------------------------------- names

/** Fashion-oriented colour vocabulary. Order does not matter. */
const NAMES: [string, string][] = [
  ['Ink', '#1C1C1C'], ['Black', '#0E0E0E'], ['Charcoal', '#2B2A28'], ['Graphite', '#45443F'],
  ['Slate', '#5D6B7A'], ['Steel', '#7D8790'], ['Grey', '#9A9488'], ['Pebble', '#B9B2A6'],
  ['Silver', '#C9C9C6'], ['Mist', '#D9D7D1'], ['White', '#F5F4F0'], ['Ivory', '#F1EEE8'],
  ['Cream', '#E9E2D3'], ['Ecru', '#DCD5C8'], ['Oat', '#CFC6B8'], ['Stone', '#C2B8A6'],
  ['Sand', '#D3C1A1'], ['Taupe', '#8B7D6E'], ['Mushroom', '#A79A8B'], ['Camel', '#9C8B76'],
  ['Tan', '#B48A60'], ['Cognac', '#9C6B3F'], ['Caramel', '#B97A45'], ['Rust', '#9E4A2A'],
  ['Terracotta', '#B5653F'], ['Clay', '#A86B55'], ['Chocolate', '#4E3428'], ['Espresso', '#3A2A22'],
  ['Brown', '#5B4A3A'], ['Oxblood', '#6E2E2A'], ['Burgundy', '#6A1F2B'], ['Wine', '#5A1E32'],
  ['Red', '#B3242C'], ['Cherry', '#8E1C24'], ['Coral', '#E07A62'], ['Blush', '#E4C3B8'],
  ['Rose', '#C98B8E'], ['Pink', '#E8A5B5'], ['Fuchsia', '#C2357A'], ['Plum', '#5C3350'],
  ['Lilac', '#B9A5C9'], ['Lavender', '#CFC3E0'], ['Purple', '#5E3D7A'], ['Navy', '#1F2A44'],
  ['Deep navy', '#2E3440'], ['Midnight', '#161B2C'], ['Denim', '#4A6385'], ['Cobalt', '#2F4FA0'],
  ['Blue', '#3C6EB4'], ['Sky', '#9DBAD5'], ['Powder', '#C5D4E0'], ['Petrol', '#25505B'],
  ['Teal', '#2F7A78'], ['Mint', '#B5D6C3'], ['Sage', '#9AA58C'], ['Olive', '#6B6B3D'],
  ['Khaki', '#8A8F7A'], ['Moss', '#596142'], ['Forest', '#2E3A2F'], ['Bottle', '#1F4A35'],
  ['Emerald', '#1D7A55'], ['Green', '#3E8A4A'], ['Mustard', '#C69A2E'], ['Ochre', '#B07E2A'],
  ['Butter', '#EFE0A6'], ['Yellow', '#E6C33C'], ['Orange', '#D9772B'], ['Apricot', '#EDB98E'],
  ['Peach', '#F0C7AE'],
];
const NAME_LABS = NAMES.map(([n, h]) => [n, rgbToLab(hexToRgb(h))] as const);

export function colourName(hex: string): string {
  const lab = rgbToLab(hexToRgb(hex));
  let best = NAMES[0][0];
  let bestD = Infinity;
  for (const [n, l] of NAME_LABS) {
    const d = deltaE(lab, l);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/** Short uppercase label for tight spaces: "OXBLOOD" → "OXBL." */
export function shortName(name: string, max = 5): string {
  const up = name.toUpperCase();
  return up.length <= max + 1 ? up : up.slice(0, max - 1) + '.';
}

// ---------------------------------------------------------------- clustering

/** Deterministic pseudo-random numbers, so a photo always gives the same palette. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export type Cluster = { lab: Lab; weight: number };

/** Weighted k-means in Lab with k-means++ seeding. */
export function kmeans(points: Lab[], weights: number[], k: number, iterations = 14): Cluster[] {
  const n = points.length;
  if (n === 0) return [];
  k = Math.min(k, n);
  const rand = rng(n * 31 + k);
  const centers: Lab[] = [];
  // seed: weighted pick, then D² sampling
  let total = weights.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  let first = 0;
  for (; first < n - 1 && (r -= weights[first]) > 0; first++);
  centers.push([...points[first]] as Lab);
  const d2 = new Float64Array(n).fill(Infinity);
  while (centers.length < k) {
    const c = centers[centers.length - 1];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = deltaE(points[i], c) ** 2;
      if (d < d2[i]) d2[i] = d;
      sum += d2[i] * weights[i];
    }
    if (sum === 0) break;
    r = rand() * sum;
    let idx = 0;
    for (; idx < n - 1 && (r -= d2[idx] * weights[idx]) > 0; idx++);
    centers.push([...points[idx]] as Lab);
  }
  const assign = new Int32Array(n);
  const acc = centers.map(() => [0, 0, 0, 0]);
  for (let it = 0; it < iterations; it++) {
    acc.forEach((a) => a.fill(0));
    for (let i = 0; i < n; i++) {
      let best = 0, bestD = Infinity;
      for (let j = 0; j < centers.length; j++) {
        const d = deltaE(points[i], centers[j]);
        if (d < bestD) { bestD = d; best = j; }
      }
      assign[i] = best;
      const a = acc[best], p = points[i], w = weights[i];
      a[0] += p[0] * w; a[1] += p[1] * w; a[2] += p[2] * w; a[3] += w;
    }
    for (let j = 0; j < centers.length; j++) {
      const a = acc[j];
      if (a[3] > 0) centers[j] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
    }
  }
  total = acc.reduce((s, a) => s + a[3], 0) || 1;
  return centers
    .map((lab, j) => ({ lab, weight: acc[j][3] / total }))
    .filter((c) => c.weight > 0)
    .sort((a, b) => b.weight - a.weight);
}

/** Merge clusters closer than `threshold` ΔE, weight-averaged. */
export function mergeClose(clusters: Cluster[], threshold: number): Cluster[] {
  const out: Cluster[] = [];
  for (const c of clusters) {
    const m = out.find((o) => deltaE(o.lab, c.lab) < threshold);
    if (m) {
      const w = m.weight + c.weight;
      m.lab = m.lab.map((v, i) => (v * m.weight + c.lab[i] * c.weight) / w) as Lab;
      m.weight = w;
    } else out.push({ lab: [...c.lab] as Lab, weight: c.weight });
  }
  return out.sort((a, b) => b.weight - a.weight);
}

/** Minimal pixel source, compatible with the browser's ImageData. */
export type Pixels = { width: number; height: number; data: Uint8ClampedArray | number[] };

/** Turn clusters into swatches whose shares add up to 100. */
export function toSwatches(clusters: Cluster[], n: number): Swatch[] {
  const top = clusters.slice(0, n);
  const sum = top.reduce((s, c) => s + c.weight, 0) || 1;
  const shares = top.map((c) => Math.round((c.weight / sum) * 100));
  if (shares.length) shares[0] += 100 - shares.reduce((a, b) => a + b, 0);
  return top.map((c, i) => {
    const hex = rgbToHex(labToRgb(c.lab));
    return { hex, name: colourName(hex), share: shares[i] };
  });
}

/**
 * Main colours of an outfit photo.
 * The person is usually in the middle and the background touches the edges,
 * so colours that dominate the border are strongly down-weighted and the
 * centre column counts more than the sides.
 */
export function outfitPalette(px: Pixels, n = 3): Swatch[] {
  const { width: w, height: h, data } = px;
  const step = Math.max(1, Math.round(Math.sqrt((w * h) / 9000)));
  const border: Lab[] = [];
  const pts: Lab[] = [];
  const wts: number[] = [];
  const pos: [number, number][] = [];
  const bx = Math.max(1, Math.round(w * 0.06));
  const by = Math.max(1, Math.round(h * 0.04));
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 128) continue;
      const lab = rgbToLab([data[i], data[i + 1], data[i + 2]]);
      if (x < bx || x >= w - bx || y < by) border.push(lab);
      pts.push(lab);
      pos.push([x / w, y / h]);
    }
  }
  const bg = kmeans(border, border.map(() => 1), 3).filter((c) => c.weight > 0.12);
  for (let i = 0; i < pts.length; i++) {
    const dx = pos[i][0] - 0.5;
    let wt = Math.exp(-(dx * dx) / (2 * 0.2 * 0.2));
    if (bg.some((c) => deltaE(c.lab, pts[i]) < 11)) wt *= 0.08;
    wts.push(wt);
  }
  const clusters = mergeClose(kmeans(pts, wts, 7), 9).filter((c) => c.weight > 0.03);
  return toSwatches(clusters, n);
}

/** Skin tones in Lab: warm hue, moderate chroma, mid-to-light lightness. */
export function isSkinLike([L, a, b]: Lab | number[]): boolean {
  const chroma = Math.hypot(a, b);
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  return L > 30 && L < 88 && chroma > 8 && chroma < 42 && hue > 22 && hue < 78;
}

/**
 * Main colours of the outfit in a look photo whose background has been removed
 * (only the person's opaque pixels count).
 * - The head is left out: rows above the shoulders, found where the figure first gets wide.
 *   A photo cropped below the face starts wide, so nothing is cut.
 * - Small skin-toned areas (face, hands, legs) are dropped; a large one is kept,
 *   as it is more likely a camel or beige garment than skin.
 */
export function personPalette(px: Pixels, n = 4): Swatch[] {
  const { width: w, height: h, data } = px;
  const opaque = (x: number, y: number) => data[(y * w + x) * 4 + 3] >= 200;

  // Width of the figure on each row, to find the shoulders.
  const rowW: number[] = [];
  let top = -1, bottom = -1;
  for (let y = 0; y < h; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < w; x++) if (opaque(x, y)) { if (l < 0) l = x; r = x; }
    rowW.push(l < 0 ? 0 : r - l + 1);
    if (l >= 0) { if (top < 0) top = y; bottom = y; }
  }
  if (top < 0) return [];
  const maxW = Math.max(...rowW);
  const figureH = bottom - top + 1;
  let start = top;
  for (let y = top; y <= bottom; y++) if (rowW[y] >= maxW * 0.5) { start = y; break; }
  if (start - top > figureH * 0.25) start = top; // no clear head above wide shoulders: keep everything

  const step = Math.max(1, Math.round(Math.sqrt((w * h) / 9000)));
  const pts: Lab[] = [];
  for (let y = start; y <= bottom; y += step) {
    for (let x = 0; x < w; x += step) {
      if (!opaque(x, y)) continue;
      const i = (y * w + x) * 4;
      pts.push(rgbToLab([data[i], data[i + 1], data[i + 2]]));
    }
  }
  if (pts.length < 30) return [];
  const clusters = mergeClose(kmeans(pts, pts.map(() => 1), 8), 9)
    .filter((c) => c.weight > 0.03)
    .filter((c) => !(isSkinLike(c.lab) && c.weight < 0.2));
  return toSwatches(clusters, n);
}

/** Palette of a reference image: everything counts equally. */
export function imagePalette(px: Pixels, n = 4): Swatch[] {
  const { width: w, height: h, data } = px;
  const step = Math.max(1, Math.round(Math.sqrt((w * h) / 9000)));
  const pts: Lab[] = [];
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 128) continue;
      pts.push(rgbToLab([data[i], data[i + 1], data[i + 2]]));
    }
  }
  return toSwatches(mergeClose(kmeans(pts, pts.map(() => 1), 8), 10).filter((c) => c.weight > 0.02), n);
}

/**
 * Main colours of a cut-out item, most common first (only fully opaque pixels count).
 * Colours that are nearly the same are merged, so one colour is not listed twice.
 */
export function itemColours(px: Pixels, n = 4): { hex: string; name: string }[] {
  const { width: w, height: h, data } = px;
  const step = Math.max(1, Math.round(Math.sqrt((w * h) / 6000)));
  const pts: Lab[] = [];
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 220) continue;
      pts.push(rgbToLab([data[i], data[i + 1], data[i + 2]]));
    }
  }
  const clusters = mergeClose(kmeans(pts, pts.map(() => 1), 6), 10).filter((c) => c.weight > 0.04);
  return clusters.slice(0, n).map((c) => {
    const hex = rgbToHex(labToRgb(c.lab));
    return { hex, name: colourName(hex) };
  });
}

/** Dominant colour of a cut-out item (only fully opaque pixels count). */
export function itemColour(px: Pixels): { hex: string; name: string } {
  const { width: w, height: h, data } = px;
  const step = Math.max(1, Math.round(Math.sqrt((w * h) / 6000)));
  const pts: Lab[] = [];
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 220) continue;
      pts.push(rgbToLab([data[i], data[i + 1], data[i + 2]]));
    }
  }
  const [top] = mergeClose(kmeans(pts, pts.map(() => 1), 4), 10);
  const hex = top ? rgbToHex(labToRgb(top.lab)) : '#9A9488';
  return { hex, name: colourName(hex) };
}

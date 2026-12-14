/** Browser image helpers: decode, resize, read pixels, store photo + thumbnail. */
import { putBlob, thumbId } from './db';

export async function decode(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

const dims = (img: ImageBitmap | HTMLImageElement) =>
  'naturalWidth' in img ? [img.naturalWidth, img.naturalHeight] : [img.width, img.height];

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function toBlob(c: HTMLCanvasElement, type = 'image/jpeg', quality = 0.86): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image'))), type, quality));
}

/** Draw the image scaled so its longer side is at most `max` px. */
export function drawScaled(img: ImageBitmap | HTMLImageElement, max: number): HTMLCanvasElement {
  const [w, h] = dims(img);
  const s = Math.min(1, max / Math.max(w, h));
  const c = canvas(w * s, h * s);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export async function resize(blob: Blob, max: number, type = 'image/jpeg', quality = 0.86): Promise<Blob> {
  return toBlob(drawScaled(await decode(blob), max), type, quality);
}

/** Small pixel sample of an image, for palette extraction. */
export async function pixelsOf(blob: Blob, max = 240): Promise<ImageData> {
  const c = drawScaled(await decode(blob), max);
  return c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height);
}

/**
 * Store a photo: a full-size copy (max 1600 px) and a thumbnail (max 480 px).
 * PNGs keep their transparency; everything else is stored as JPEG.
 */
export async function storePhoto(blob: Blob, opts: { png?: boolean } = {}): Promise<string> {
  const type = opts.png ? 'image/png' : 'image/jpeg';
  const img = await decode(blob);
  const full = await toBlob(drawScaled(img, 1600), type, 0.86);
  const thumb = await toBlob(drawScaled(img, 480), type, 0.8);
  const id = await putBlob(full);
  await putBlob(thumb, thumbId(id));
  return id;
}

/** Open the system photo picker / camera. Resolves with the chosen files. */
export function pickImages(opts: { multiple?: boolean; camera?: boolean } = {}): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = !!opts.multiple;
    if (opts.camera) input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    input.onchange = () => {
      resolve(Array.from(input.files || []));
      input.remove();
    };
    // Picker dismissed without a choice: some browsers never fire change.
    input.addEventListener('cancel', () => { resolve([]); input.remove(); });
    document.body.appendChild(input);
    input.click();
  });
}

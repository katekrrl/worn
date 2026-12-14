import { useEffect, useRef, useState } from 'react';
import { canvas, toBlob } from '../lib/image';

/** Every look and reference photo is 3:4 (width : height). */
export const PHOTO_RATIO = 3 / 4;
const OUT_W = 1200;
const OUT_H = OUT_W / PHOTO_RATIO;

type View = { z: number; x: number; y: number };

/**
 * Full-screen crop to 3:4. Drag to move the photo, pinch (or use the slider) to zoom.
 * The photo always covers the whole frame, so the result never has empty edges.
 */
export function Crop({ blob, onDone, onCancel }: { blob: Blob; onDone: (cropped: Blob) => void; onCancel: () => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [frame, setFrame] = useState({ w: 300, h: 400 });
  const [view, setView] = useState<View>({ z: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; z: number } | null>(null);

  useEffect(() => {
    const u = URL.createObjectURL(blob);
    const el = new Image();
    el.onload = () => setImg(el);
    el.src = u;
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  // Frame: as large as fits between the top bar and the controls.
  useEffect(() => {
    const fit = () => {
      const maxW = Math.min(window.innerWidth, 480) - 48;
      const maxH = window.innerHeight - 280;
      const w = Math.max(160, Math.min(maxW, maxH * PHOTO_RATIO));
      setFrame({ w, h: w / PHOTO_RATIO });
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const iw = img?.naturalWidth ?? 1;
  const ih = img?.naturalHeight ?? 1;
  const base = Math.max(frame.w / iw, frame.h / ih);
  const scale = base * view.z;

  // Keep the photo covering the frame: offsets are the photo's top-left inside the frame.
  const clamp = (v: View): View => {
    const s = base * v.z;
    const minX = frame.w - iw * s;
    const minY = frame.h - ih * s;
    return { z: v.z, x: Math.min(0, Math.max(minX, v.x)), y: Math.min(0, Math.max(minY, v.y)) };
  };

  // Centre the photo whenever it (or the frame) changes.
  useEffect(() => {
    if (!img) return;
    const s = Math.max(frame.w / img.naturalWidth, frame.h / img.naturalHeight);
    setView({ z: 1, x: (frame.w - img.naturalWidth * s) / 2, y: (frame.h - img.naturalHeight * s) / 2 });
  }, [img, frame.w, frame.h]);

  /** Zoom to `z`, keeping the point (px, py) of the frame still. */
  const zoomTo = (z: number, px = frame.w / 2, py = frame.h / 2) =>
    setView((v) => {
      const nz = Math.min(4, Math.max(1, z));
      const k = nz / v.z;
      return clamp({ z: nz, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
    });

  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), z: view.z };
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size >= 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()];
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomTo(gesture.current.z * (dist / gesture.current.dist), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
    } else {
      setView((v) => clamp({ ...v, x: v.x + cur.x - prev.x, y: v.y + cur.y - prev.y }));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current = null;
  };

  async function done() {
    if (!img) return;
    const c = canvas(OUT_W, OUT_H);
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, -view.x / scale, -view.y / scale, frame.w / scale, frame.h / scale, 0, 0, OUT_W, OUT_H);
    onDone(await toBlob(c, 'image/jpeg', 0.88));
  }

  const p = Math.round(((view.z - 1) / 3) * 100);
  return (
    <div role="dialog" aria-label="Crop photo" aria-modal="true" className="fill-below" style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'var(--ground)', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 'var(--safe-top)' }}>
      <header className="page-header" style={{ width: '100%', maxWidth: 480 }}>
        <button onClick={onCancel}>Cancel</button>
        <span className="muted">Crop · 3:4</span>
      </header>
      <div
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        style={{ position: 'relative', flex: 'none', marginTop: 12, width: frame.w, height: frame.h, overflow: 'hidden', background: 'var(--slot)', touchAction: 'none', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none' }}
      >
        {url && img && (
          <img src={url} alt="" draggable={false} style={{ position: 'absolute', left: 0, top: 0, width: iw * scale, height: ih * scale, maxWidth: 'none', transform: `translate(${view.x}px, ${view.y}px)`, pointerEvents: 'none' }} />
        )}
        {/* Thirds guide */}
        <span aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', backgroundImage: 'linear-gradient(to right, transparent calc(33.33% - 0.25px), rgba(238,235,229,0.55) calc(33.33% - 0.25px), rgba(238,235,229,0.55) calc(33.33% + 0.25px), transparent calc(33.33% + 0.25px), transparent calc(66.66% - 0.25px), rgba(238,235,229,0.55) calc(66.66% - 0.25px), rgba(238,235,229,0.55) calc(66.66% + 0.25px), transparent calc(66.66% + 0.25px)), linear-gradient(to bottom, transparent calc(33.33% - 0.25px), rgba(238,235,229,0.55) calc(33.33% - 0.25px), rgba(238,235,229,0.55) calc(33.33% + 0.25px), transparent calc(33.33% + 0.25px), transparent calc(66.66% - 0.25px), rgba(238,235,229,0.55) calc(66.66% - 0.25px), rgba(238,235,229,0.55) calc(66.66% + 0.25px), transparent calc(66.66% + 0.25px))' }} />
      </div>
      <div style={{ width: frame.w, marginTop: 16, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 12, alignItems: 'center' }}>
        <span className="meta">ZOOM</span>
        <input
          type="range"
          className="tweak-range"
          aria-label="Zoom"
          min={1}
          max={4}
          step={0.01}
          value={view.z}
          onChange={(e) => zoomTo(Number(e.target.value))}
          style={{ ['--p' as string]: `${p}%` } as React.CSSProperties}
        />
      </div>
      <span className="meta" style={{ marginTop: 8 }}>DRAG TO MOVE · PINCH TO ZOOM</span>
      <div style={{ width: '100%', maxWidth: 480, marginTop: 'auto', padding: '12px 24px calc(20px + var(--safe-bottom))', borderTop: '0.5px solid var(--hair)' }}>
        <button className="btn btn-primary" style={{ width: '100%' }} onClick={done} disabled={!img}>Use photo</button>
      </div>
    </div>
  );
}

/**
 * For flows that await a crop: `crop(blob)` shows the crop screen and resolves with the
 * cropped photo, or null if cancelled. Render `cropper` somewhere in the screen.
 */
export function useCrop(): [(photo: Blob) => Promise<Blob | null>, React.ReactNode] {
  const [job, setJob] = useState<{ blob: Blob; resolve: (b: Blob | null) => void } | null>(null);
  const crop = (blob: Blob) => new Promise<Blob | null>((resolve) => setJob({ blob, resolve }));
  const cropper = job ? (
    <Crop
      blob={job.blob}
      onDone={(b) => { job.resolve(b); setJob(null); }}
      onCancel={() => { job.resolve(null); setJob(null); }}
    />
  ) : null;
  return [crop, cropper];
}

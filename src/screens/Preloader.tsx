import { useEffect, useState } from 'react';
import { all, getBlob, thumbId } from '../lib/db';

// Blurred stand-ins (the app's own photos replace them once there are looks).
const PLACEHOLDERS = Array.from({ length: 15 }, (_, i) => `./placeholder-${i + 1}.jpg`);

/** Your latest look photos (or placeholders) drifting behind matte tissue paper. */
export function Preloader({ onDone }: { onDone: () => void }) {
  const [photos, setPhotos] = useState<string[]>(PLACEHOLDERS);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let urls: string[] = [];
    all('looks').then(async (looks) => {
      const recent = looks.sort((a, b) => b.createdAt - a.createdAt).slice(0, 9);
      if (recent.length < 3) return;
      const blobs = await Promise.all(recent.map((l) => getBlob(thumbId(l.photoId)).then((b) => b ?? getBlob(l.photoId))));
      urls = blobs.filter(Boolean).map((b) => URL.createObjectURL(b as Blob));
      if (urls.length >= 3) setPhotos(urls);
    });
    const t1 = setTimeout(() => setLeaving(true), 2600);
    const t2 = setTimeout(onDone, 3200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      // object URLs are released once the preloader has gone
      setTimeout(() => urls.forEach(URL.revokeObjectURL), 1000);
    };
  }, [onDone]);

  const col = (offset: number) => {
    const list = [0, 1, 2, 3, 4, 5].map((i) => photos[(i * 3 + offset) % photos.length]);
    return [...list, ...list];
  };

  return (
    <div className={'preloader' + (leaving ? ' leaving' : '')} onClick={onDone} role="presentation">
      <div className="pre-cols" aria-hidden="true">
        <div className="pre-col up">{col(0).map((src, i) => <img key={i} src={src} alt="" />)}</div>
        <div className="pre-col down" style={{ marginTop: 90 }}>{col(1).map((src, i) => <img key={i} src={src} alt="" />)}</div>
        <div className="pre-col up" style={{ marginTop: 30 }}>{col(2).map((src, i) => <img key={i} src={src} alt="" />)}</div>
      </div>
      <div className="tissue" aria-hidden="true" />
      <div className="pre-grain" aria-hidden="true" />
      <div className="label" style={{ position: 'absolute', top: 'calc(var(--safe-top) + 66px)', left: 0, right: 0, textAlign: 'center', letterSpacing: '0.42em' }}>
        WORN
      </div>
      <h1 className="serif" style={{ position: 'absolute', left: 24, right: 24, top: '41%', margin: 0, textAlign: 'center', fontSize: 44, lineHeight: 1.05, letterSpacing: '-0.01em', color: '#2A2723' }}>
        <span style={{ display: 'block', whiteSpace: 'nowrap' }}>Your wardrobe,</span>
        <span style={{ display: 'block', fontStyle: 'italic' }}>refined.</span>
      </h1>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(48px + var(--safe-bottom))', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <span className="loadbar pre-bar" style={{ width: 120 }}>
          <span />
        </span>
        <span style={{ fontWeight: 400, fontSize: 9.5, letterSpacing: '0.3em', color: '#4F4B45' }}>LOADING</span>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { all, type Reference } from '../lib/db';
import { useLive } from '../lib/hooks';
import { Busy, Mosaic, TabBar } from '../components/ui';
import { EditReference, uploadReferences } from './References';
import { useCrop } from '../components/Crop';

/** Every saved palette, ready to be used as a reference when planning or logging. Same tab row as Wardrobe. */
export function Palettes() {
  const refs = (useLive(() => all('refs'), []) ?? []).sort((a, b) => b.createdAt - a.createdAt);
  const looks = useLive(() => all('looks'), []) ?? [];
  const plans = useLive(() => all('plans'), []) ?? [];
  const [editing, setEditing] = useState<Reference | null>(null);
  const [busy, setBusy] = useState(false);
  const [crop, cropper] = useCrop();

  const uses = (x: { referenceId?: string; lookRefId?: string }, id: string) => x.referenceId === id || x.lookRefId === id;
  const used = (id: string) => looks.filter((l) => uses(l, id)).length + plans.filter((p) => uses(p, id)).length;
  const [first, ...rest] = refs;

  async function add() {
    const last = await uploadReferences(refs, setBusy, crop);
    if (last) setEditing(last);
  }

  const caption = (r: Reference) => (
    <span className="meta" style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span>PALETTE</span>
      <span>USED {used(r.id)}×</span>
    </span>
  );

  return (
    <div className="screen">
      <header className="page-header">
        <a href="#/wardrobe">‹ Wardrobe</a>
      </header>
      <h1 className="serif pad title-xl" style={{ marginTop: 4 }}>Palettes</h1>

      <nav className="section-tabs" style={{ marginTop: 16 }} aria-label="Wardrobe sections">
        <a href="#/wardrobe">ALL</a>
        <a href="#/wardrobe?s=owned">OWNED</a>
        <a href="#/wardrobe?s=wish">WISHLIST</a>
        <a href="#/looks">CREATED OUTFITS</a>
        <a href="#/palettes" aria-current="page">PALETTES</a>
      </nav>

      {!first ? (
        <div className="empty-center">No palettes yet. Add a photo you love and its colours become a palette.</div>
      ) : (
        <>
          <button onClick={() => setEditing(first)} aria-label={`Edit ${first.name}`} className="pad" style={{ marginTop: 14, width: '100%', display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
            <Mosaic colors={first.colors} style={{ height: 200 }} />
            {caption(first)}
            <span className="serif" style={{ fontSize: 24, lineHeight: 1.1 }}>{first.name}</span>
          </button>

          {rest.length > 0 && (
            <div className="pad" style={{ marginTop: 18, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '18px 10px' }}>
              {rest.map((r) => (
                <button key={r.id} onClick={() => setEditing(r)} aria-label={`Edit ${r.name}`} style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left', minWidth: 0 }}>
                  <Mosaic colors={r.colors} style={{ aspectRatio: '4 / 5', width: '100%' }} />
                  {caption(r)}
                  <span style={{ fontSize: 14, lineHeight: 1.2, marginTop: -4 }}>{r.name}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {editing && <EditReference reference={editing} onClose={() => setEditing(null)} />}
      {cropper}
      {busy && <Busy label="Extracting palette" />}
      <TabBar current="wardrobe" onPlus={add} plusLabel="Add new palette" />
    </div>
  );
}

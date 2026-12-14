import { useState } from 'react';
import { all, TYPE_GROUPS as GROUPS } from '../lib/db';
import { useLive } from '../lib/hooks';
import { ItemTile, TabBar } from '../components/ui';

type Status = 'all' | 'owned' | 'wish';

export function Wardrobe({ initial }: { initial?: string | null }) {
  const [status, setStatus] = useState<Status>(initial === 'owned' || initial === 'wish' ? initial : 'all');
  const [group, setGroup] = useState(0);
  const items = useLive(() => all('items'), []) ?? [];
  const looks = useLive(() => all('looks'), []) ?? [];

  const worn = new Map<string, number>();
  for (const l of looks) for (const id of l.itemIds) worn.set(id, (worn.get(id) ?? 0) + 1);

  const sorted = [...items].sort((a, b) => a.createdAt - b.createdAt);
  const number = new Map(sorted.map((it, i) => [it.id, String(i + 1).padStart(2, '0')]));
  const types = GROUPS[group].types;
  const list = sorted
    .filter((i) => status === 'all' || i.status === status)
    .filter((i) => !types || types.includes(i.type))
    .reverse();

  return (
    <div className="screen">
      <header className="page-header">
        <a href="#/planner?new=1">Plan a look</a>
        <a href="#/add-item">+ Add item</a>
      </header>
      <h1 className="serif pad title-xl" style={{ marginTop: 4 }}>Wardrobe</h1>

      <nav className="section-tabs" style={{ marginTop: 16 }} aria-label="Wardrobe sections">
        <button aria-pressed={status === 'all'} onClick={() => setStatus('all')}>ALL</button>
        <button aria-pressed={status === 'owned'} onClick={() => setStatus('owned')}>OWNED</button>
        <button aria-pressed={status === 'wish'} onClick={() => setStatus('wish')}>WISHLIST</button>
        <a href="#/looks">CREATED OUTFITS</a>
        <a href="#/palettes">PALETTES</a>
      </nav>
      <div style={{ margin: '12px 0 0 24px', display: 'flex', gap: 6, overflowX: 'auto', whiteSpace: 'nowrap', scrollbarWidth: 'none', paddingRight: 24 }}>
        {GROUPS.map((g, i) => (
          <button key={g.label} onClick={() => setGroup(i)} aria-pressed={group === i} className="chip" style={{ flex: 'none' }}>
            {g.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="empty-bottom">Photograph a piece on any background. It is cut out and presented on the studio tile automatically.</div>
      ) : (
        <div className="pad" style={{ marginTop: 6, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '18px 10px' }}>
          {list.map((it) => (
            <a key={it.id} href={`#/item/${it.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <ItemTile photoId={it.photoId} wish={it.status === 'wish'} style={{ height: 150 }} alt={it.name}>
                {it.status === 'wish' && <span className="badge">WISH</span>}
              </ItemTile>
              <span className="meta" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{number.get(it.id)} — {it.type.toUpperCase()}</span>
                <span>{it.status === 'wish' ? 'WISHLIST' : `WORN ${worn.get(it.id) ?? 0}×`}</span>
              </span>
              <span style={{ fontSize: 14, lineHeight: 1.2, marginTop: -4 }}>{it.name}</span>
            </a>
          ))}
          {list.length === 0 && <div className="empty" style={{ gridColumn: '1 / -1' }}>Nothing here yet.</div>}
        </div>
      )}
      <TabBar current="wardrobe" plusHref="#/add-item" />
    </div>
  );
}

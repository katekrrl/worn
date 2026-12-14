import { useState } from 'react';
import { all, type ItemType } from '../lib/db';
import { useLive } from '../lib/hooks';
import { ItemTile, TabBar } from '../components/ui';

const GROUPS: { label: string; types: ItemType[] | null }[] = [
  { label: 'All', types: null },
  { label: 'Outerwear', types: ['Coat', 'Jacket'] },
  { label: 'Knit', types: ['Knit'] },
  { label: 'Tops', types: ['Top'] },
  { label: 'Bottoms', types: ['Bottoms', 'Skirt'] },
  { label: 'Dresses', types: ['Dress'] },
  { label: 'Shoes', types: ['Shoes'] },
  { label: 'Bags', types: ['Bag'] },
  { label: 'Accessories', types: ['Accessory'] },
];

export function Wardrobe() {
  const [status, setStatus] = useState<'all' | 'owned' | 'wish'>('all');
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

  const owned = items.filter((i) => i.status === 'owned').length;

  return (
    <div className="screen">
      <header className="pad nav-text" style={{ paddingTop: 30, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <a href="#/planner?new=1" style={{ padding: '14px 0' }}>Plan a look</a>
        <a href="#/add-item" style={{ padding: '14px 0' }}>+ Add item</a>
      </header>
      <h1 className="serif pad title-xl" style={{ marginTop: 4 }}>Wardrobe</h1>

      <div className="pad tabs" style={{ marginTop: 16 }}>
        <button aria-pressed={status === 'all'} onClick={() => setStatus('all')}>ALL {items.length}</button>
        <button aria-pressed={status === 'owned'} onClick={() => setStatus('owned')}>OWNED {owned}</button>
        <button aria-pressed={status === 'wish'} onClick={() => setStatus('wish')}>WISHLIST {items.length - owned}</button>
      </div>
      <div style={{ marginLeft: 24, display: 'flex', gap: 18, overflowX: 'auto', whiteSpace: 'nowrap', fontSize: 13, scrollbarWidth: 'none', paddingRight: 24 }}>
        {GROUPS.map((g, i) => (
          <button key={g.label} onClick={() => setGroup(i)} aria-pressed={group === i} style={{ height: 40, color: group === i ? 'var(--ink)' : 'var(--muted)', flex: 'none' }}>
            {g.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="pad empty">
          Photograph a piece on any background. It is cut out and presented on the studio tile automatically.
          <br />
          <a href="#/add-item" className="label underline" style={{ display: 'inline-block', marginTop: 14 }}>Add your first item +</a>
        </div>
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
      <TabBar current="wardrobe" />
    </div>
  );
}

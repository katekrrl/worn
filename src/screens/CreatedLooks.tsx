import { all } from '../lib/db';
import { useLive } from '../lib/hooks';
import { dayMonth } from '../lib/dates';
import { ItemTile, TabBar } from '../components/ui';

/** Every look you have logged, newest first, in the same tab row as Wardrobe. */
export function CreatedLooks() {
  const looks = useLive(() => all('looks'), []) ?? [];
  const sorted = [...looks].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  return (
    <div className="screen">
      <header className="page-header">
        <a href="#/wardrobe">‹ Wardrobe</a>
        <a href="#/log?new=1">+ New look</a>
      </header>
      <h1 className="serif pad title-xl" style={{ marginTop: 4 }}>Created <i>looks</i></h1>

      <nav className="pad section-tabs" style={{ marginTop: 16 }} aria-label="Wardrobe sections">
        <a href="#/wardrobe">ALL</a>
        <a href="#/wardrobe">OWNED</a>
        <a href="#/wardrobe">WISHLIST</a>
        <a href="#/looks" aria-current="page">CREATED LOOKS</a>
        <a href="#/references">PALETTES</a>
      </nav>

      {sorted.length === 0 ? (
        <div className="pad empty" style={{ marginTop: 24 }}>Nothing logged yet. Log an outfit and it will appear here.</div>
      ) : (
        <div className="pad" style={{ marginTop: 18, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '18px 10px' }}>
          {sorted.map((l) => (
            <a key={l.id} href={`#/look/${l.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <ItemTile photoId={l.photoId} thumb={false} style={{ aspectRatio: '4 / 5' }} alt={l.title} />
              <span className="meta" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{dayMonth(l.date)}</span>
                <span>{l.time}</span>
              </span>
              <span style={{ fontSize: 14, lineHeight: 1.2, marginTop: -4 }}>{l.title}</span>
            </a>
          ))}
        </div>
      )}
      <TabBar current="wardrobe" />
    </div>
  );
}

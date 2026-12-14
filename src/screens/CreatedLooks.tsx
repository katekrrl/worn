import { all, type Item, type Plan } from '../lib/db';
import { useImage, useLive } from '../lib/hooks';
import { dayMonth } from '../lib/dates';
import { TabBar } from '../components/ui';
import { BOARD_RATIO, outfitName } from './Planner';

/**
 * Outfits made on the planner board, newest first, in the same tab row as Wardrobe.
 * One with a day is PLANNED; one saved without a day is FOR FUN.
 */
export function CreatedLooks() {
  const plans = useLive(() => all('plans'), []) ?? [];
  const items = useLive(() => all('items'), []) ?? [];
  const sorted = [...plans].sort((a, b) => b.createdAt - a.createdAt);
  const piecesOf = (p: Plan) => p.itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[];
  const [first, ...rest] = sorted;

  const caption = (p: Plan) => (
    <span className="meta" style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span>{p.date ? 'PLANNED' : 'FOR FUN'}</span>
      <span>{p.date ? dayMonth(p.date) : ''}</span>
    </span>
  );

  return (
    <div className="screen">
      <header className="page-header">
        <a href="#/wardrobe">‹ Wardrobe</a>
      </header>
      <h1 className="serif pad title-xl" style={{ marginTop: 4 }}>Created <i>outfits</i></h1>

      <nav className="section-tabs" style={{ marginTop: 16 }} aria-label="Wardrobe sections">
        <a href="#/wardrobe">ALL</a>
        <a href="#/wardrobe?s=owned">OWNED</a>
        <a href="#/wardrobe?s=wish">WISHLIST</a>
        <a href="#/looks" aria-current="page">CREATED OUTFITS</a>
        <a href="#/palettes">PALETTES</a>
      </nav>

      {!first ? (
        <div className="empty-center">No outfits yet. Tap + to put one together from your wardrobe.</div>
      ) : (
        <>
          <a href={`#/planner?id=${first.id}`} className="pad" style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <BoardPreview plan={first} items={piecesOf(first)} />
            {caption(first)}
            <span className="serif" style={{ fontSize: 24, lineHeight: 1.1 }}>{outfitName(piecesOf(first))}</span>
          </a>
          {rest.length > 0 && (
            <div className="pad" style={{ marginTop: 18, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '18px 10px' }}>
              {rest.map((p) => (
                <a key={p.id} href={`#/planner?id=${p.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                  <BoardPreview plan={p} items={piecesOf(p)} tall />
                  {caption(p)}
                  <span style={{ fontSize: 14, lineHeight: 1.2, marginTop: -4 }}>{outfitName(piecesOf(p))}</span>
                </a>
              ))}
            </div>
          )}
        </>
      )}
      <TabBar current="wardrobe" plusHref="#/planner?new=1" />
    </div>
  );
}

/** The outfit as arranged on the planner board. `tall`: a 4:5 card with the board centred in it. */
function BoardPreview({ plan, items, tall }: { plan: Plan; items: Item[]; tall?: boolean }) {
  return (
    <span className="tile" style={{ display: 'flex', width: '100%', aspectRatio: tall ? '4 / 5' : `${BOARD_RATIO}` }}>
      <span style={{ position: 'relative', display: 'block', width: '100%', aspectRatio: `${BOARD_RATIO}` }}>
        {items.map((it, i) => (
          <Piece key={it.id} item={it} spot={plan.layout[it.id]} z={i} />
        ))}
      </span>
    </span>
  );
}

function Piece({ item, spot, z }: { item: Item; spot?: { x: number; y: number; w: number }; z: number }) {
  const url = useImage(item.photoId, true);
  if (!url || !spot) return null;
  return (
    <img src={url} alt="" style={{ position: 'absolute', left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: 'auto', aspectRatio: '1000 / 1200', objectFit: 'contain', zIndex: z }} />
  );
}

import { useState } from 'react';
import { all, get, put, deleteItem, plansOn, coloursOf } from '../lib/db';
import { useLive } from '../lib/hooks';
import { fullDate, todayKey } from '../lib/dates';
import { deltaE, hexToRgb, rgbToLab } from '../lib/colour';
import { pairsWith } from '../lib/suggest';
import { setPlanDraft } from '../lib/drafts';
import { back, go } from '../lib/router';
import { Icon, ItemTile, Sheet, Strip, toast } from '../components/ui';

export function ItemScreen({ id }: { id: string }) {
  // Missing records resolve to null (not undefined), so "no longer exists" can be told apart from loading.
  const item = useLive(() => get('items', id).then((i) => i ?? null), [id]);
  const items = useLive(() => all('items'), []) ?? [];
  const looks = useLive(() => all('looks'), []) ?? [];
  const refs = useLive(() => all('refs'), []) ?? [];
  const [renaming, setRenaming] = useState(false);

  if (item === undefined) return <div className="screen" />;
  if (!item) return <div className="screen pad empty">This item no longer exists. <a className="underline" href="#/wardrobe">Back to wardrobe</a></div>;

  const sorted = [...items].sort((a, b) => a.createdAt - b.createdAt);
  const n = sorted.findIndex((i) => i.id === item.id) + 1;
  const wornCount = looks.filter((l) => l.itemIds.includes(item.id)).length;
  const pairs = pairsWith(item.id, looks).map((pid) => items.find((i) => i.id === pid)).filter(Boolean) as typeof items;
  const lab = rgbToLab(hexToRgb(item.colour.hex));
  const fits = refs.filter((r) => r.colors.some((c) => deltaE(rgbToLab(hexToRgb(c)), lab) < 14)).map((r) => r.name);
  const owned = item.status === 'owned';
  const isLink = /^https?:\/\//i.test(item.notes.trim());
  const [first, ...rest] = item.name.split(',');

  async function toggle() {
    if (owned) {
      await put('items', { ...item!, status: 'wish', wishedSince: item!.wishedSince ?? todayKey() });
    } else {
      await put('items', { ...item!, status: 'owned', ownedSince: todayKey() });
      toast('Marked as owned. You can replace the picture with your own photo.');
    }
  }

  // Adds the piece to today's plan (keeps what is already planned for today).
  async function plan() {
    const day = todayKey();
    const [existing] = await plansOn(day);
    setPlanDraft({
      editingId: existing?.id,
      date: day,
      itemIds: existing ? [...new Set([...existing.itemIds, item!.id])] : [item!.id],
      layout: existing?.layout ?? {},
      referenceId: existing?.referenceId,
    });
    go('/planner');
  }

  async function remove() {
    if (!confirm(`Delete “${item!.name}”? It will also be removed from looks and plans.`)) return;
    await deleteItem(item!);
    go('/wardrobe', { replace: true });
  }

  async function rename(name: string, notes: string) {
    await put('items', { ...item!, name: name.trim() || item!.name, notes });
    setRenaming(false);
  }

  return (
    <div className="screen no-tabs">
      <header className="pad nav-text" style={{ paddingTop: 30, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={() => back('/wardrobe')} style={{ padding: '14px 0' }}>‹ WARDROBE</button>
        <span className="muted">{String(n).padStart(2, '0')} / {items.length}</span>
      </header>
      <ItemTile photoId={item.photoId} thumb={false} wish={!owned} style={{ margin: '6px 24px 0', height: 330, display: 'flex' }} alt={item.name}>
        <span className="badge" style={{ top: 10, left: 10 }}>{owned ? 'OWNED' : 'WISHLIST'}</span>
        <a href={`#/add-item?replace=${item.id}`} aria-label="Edit photo" style={{ position: 'absolute', right: 10, top: 10, width: 34, height: 34, borderRadius: '50%', background: 'var(--ground)', border: '0.5px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="edit" />
        </a>
      </ItemTile>

      <div className="pad label muted" style={{ marginTop: 16 }}>{String(n).padStart(2, '0')} — {item.type}</div>
      <button onClick={() => setRenaming(true)} style={{ textAlign: 'left', display: 'block' }} className="pad" aria-label="Edit name and notes">
        <h1 className="serif" style={{ margin: '4px 0 0', fontSize: 34, lineHeight: 1.05 }}>
          {rest.length ? <>{first}, <i>{rest.join(',').trim()}</i></> : first}
        </h1>
      </button>

      <dl style={{ margin: '14px 24px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 16px', borderTop: '0.5px solid var(--line)', paddingTop: 10 }}>
        <Def label="COLOUR">
          <span style={{ width: 40, display: 'inline-block' }}><Strip colors={coloursOf(item).map((c) => c.hex)} height={14} radius={2} /></span>
          {coloursOf(item).map((c) => c.hex.slice(1)).join(' · ')}
        </Def>
        <Def label={owned ? 'OWNED SINCE' : 'WISHED SINCE'}>{fullDate((owned ? item.ownedSince : item.wishedSince) ?? todayKey())}</Def>
        <Def label="FITS PALETTES">{fits.length ? fits.slice(0, 2).join(', ') : '—'}</Def>
        <Def label="WORN">{owned ? (wornCount ? `${wornCount}×` : 'Not yet') : '—'}</Def>
        {item.notes && (
          <div style={{ gridColumn: '1 / -1' }}>
            <dt className="meta">{isLink ? 'LINK' : 'NOTES'}</dt>
            <dd style={{ margin: '3px 0 0', fontSize: 14, overflowWrap: 'anywhere' }}>
              {isLink ? <a href={item.notes.trim()} target="_blank" rel="noreferrer" className="underline">{hostOf(item.notes.trim())} ↗</a> : item.notes}
            </dd>
          </div>
        )}
      </dl>

      {pairs.length > 0 && (
        <>
          <div className="pad label" style={{ marginTop: 16 }}>PAIRS WITH</div>
          <div className="pad" style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
            {pairs.map((p) => (
              <a key={p.id} href={`#/item/${p.id}`} aria-label={p.name}><ItemTile photoId={p.photoId} style={{ height: 64, display: 'flex' }} /></a>
            ))}
          </div>
        </>
      )}
      <div className="pad" style={{ marginTop: 18 }}>
        <button className="btn-text muted" onClick={remove}>Delete item</button>
      </div>

      <div className="actions two">
        <button className="btn btn-primary" onClick={toggle}>{owned ? 'Move to wishlist' : 'Mark as owned'}</button>
        <button className="btn btn-outline" onClick={plan}>Plan with it</button>
      </div>

      {renaming && <RenameSheet name={item.name} notes={item.notes} onSave={rename} onClose={() => setRenaming(false)} />}
    </div>
  );
}

function Def({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="meta">{label}</dt>
      <dd style={{ margin: '3px 0 0', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>{children}</dd>
    </div>
  );
}

function RenameSheet({ name, notes, onSave, onClose }: { name: string; notes: string; onSave: (n: string, notes: string) => void; onClose: () => void }) {
  const [n, setN] = useState(name);
  const [t, setT] = useState(notes);
  return (
    <Sheet label="Edit item" onClose={onClose}>
      <label className="field label">Name<input value={n} onChange={(e) => setN(e.target.value)} style={{ textTransform: 'none', letterSpacing: 0 }} /></label>
      <label className="field label" style={{ marginTop: 14 }}>Link or notes<input value={t} placeholder="Paste a shop link or add a note" onChange={(e) => setT(e.target.value)} style={{ textTransform: 'none', letterSpacing: 0 }} /></label>
      <button className="btn btn-primary" style={{ width: '100%', marginTop: 22 }} onClick={() => onSave(n, t)}>Save</button>
    </Sheet>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

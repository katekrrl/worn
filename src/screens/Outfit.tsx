import { useState } from 'react';
import { all, get, put, deleteLook, looksOn, type Look } from '../lib/db';
import { useImage, useLive } from '../lib/hooks';
import { fullDate } from '../lib/dates';
import { shortName } from '../lib/colour';
import { signed, MOOD_WORDS } from '../lib/suggest';
import { setLogDraft } from '../lib/drafts';
import { back, go } from '../lib/router';
import { Icon, ItemTile, Sheet, Strip, toast, ask } from '../components/ui';
import { RefPreview, refLabel, useChosenRefs } from '../components/RefPreview';

export function Outfit({ id }: { id: string }) {
  // Missing records resolve to null (not undefined), so "no longer exists" can be told apart from loading.
  const look = useLive(() => get('looks', id).then((l) => l ?? null), [id]);
  const dayLooks = useLive(() => (look ? looksOn(look.date) : Promise.resolve([])), [look?.date]) ?? [];
  const items = useLive(() => all('items'), []) ?? [];
  const { palette: refPalette, look: refLook } = useChosenRefs(look?.referenceId, look?.lookRefId);
  const photo = useImage(look?.photoId);
  const [tagging, setTagging] = useState(false);
  const [zoom, setZoom] = useState(false);

  if (look === undefined) return <div className="screen" />;
  if (!look) return <div className="screen pad empty">This look no longer exists. <a href="#/today" className="underline">Back to today</a></div>;

  const n = String(dayLooks.findIndex((l) => l.id === look.id) + 1 || 1).padStart(2, '0');
  const worn = look.itemIds.map((iid) => items.find((i) => i.id === iid)).filter(Boolean) as typeof items;

  async function remove() {
    if (!(await ask('Delete this look? The photo and its notes will be removed.', 'Delete look'))) return;
    await deleteLook(look!);
    toast('Look deleted');
    go('/today', { replace: true });
  }

  function edit() {
    setLogDraft(null);
    go(`/log?edit=${look!.id}`);
  }

  return (
    <div className="screen no-tabs" style={{ paddingTop: 0, paddingBottom: 'calc(40px + var(--safe-bottom))' }}>
      <button onClick={() => setZoom(true)} aria-label="View photo" className="slot" style={{ display: 'block', width: 'calc(100% - 8px)', aspectRatio: '3 / 4', margin: 4 }}>
        {photo && <img src={photo} alt={look.title} />}
      </button>
      <button onClick={() => back()} aria-label="Back" style={{ position: 'absolute', left: 16, top: 'calc(var(--safe-top) + 32px)', width: 44, height: 44, borderRadius: '50%', background: 'var(--ground)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="back" />
      </button>

      <div className="pad" style={{ paddingTop: 30, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <h1 className="serif" style={{ margin: 0, fontSize: 38, lineHeight: 1 }}>Look <i>{n}</i></h1>
        <span className="label">{fullDate(look.date)} · {look.time}</span>
      </div>
      <div className="pad" style={{ marginTop: 6, fontSize: 15 }}>{look.title}</div>

      <div className="pad" style={{ marginTop: 14, display: 'grid', gridTemplateColumns: look.palette.map((s) => `minmax(70px, ${s.share}fr)`).join(' '), gap: 2 }}>
        {look.palette.map((s) => (
          <div key={s.hex} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <Strip colors={[s.hex]} height={60} />
            <span style={{ display: 'flex', gap: 5, fontWeight: 400, fontSize: 9.5, lineHeight: 1.4, letterSpacing: '0.08em', whiteSpace: 'nowrap' }}>
              <span>{shortName(s.name)}</span>
              <span className="muted">{s.share}%</span>
            </span>
          </div>
        ))}
      </div>

      <div style={{ margin: '14px 24px 0', borderTop: '0.5px solid var(--line)', paddingTop: 10, display: 'grid', gridTemplateColumns: '70px 70px 1fr', gap: 12 }}>
        <Stat label="LOOK" value={`${look.rating}/5`} />
        <Stat label="MOOD" value={signed(look.mood)} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="meta">STATE</span>
          <span style={{ fontSize: 14, lineHeight: 1.3, paddingTop: 4 }}>
            {look.tags.length ? look.tags.join(', ') : MOOD_WORDS[String(look.mood)].toLowerCase().replace(/^./, (c) => c.toUpperCase())}
          </span>
        </div>
      </div>

      <div className="pad label" style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between' }}>
        <span>WORN · {worn.length} {worn.length === 1 ? 'ITEM' : 'ITEMS'}</span>
        <button className="label muted" onClick={() => setTagging(true)}>TAG ITEMS +</button>
      </div>
      {worn.length > 0 ? (
        <div className="pad" style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
          {worn.map((it) => (
            <a key={it.id} href={`#/item/${it.id}`} aria-label={it.name}>
              <ItemTile photoId={it.photoId} style={{ aspectRatio: '1', display: 'flex' }} />
            </a>
          ))}
        </div>
      ) : (
        <div className="pad muted" style={{ marginTop: 8, fontSize: 13 }}>Tag the pieces you wore to see how often you wear them.</div>
      )}

      <a href={`#/references?pick=look:${look.id}`} style={{ margin: '14px 24px 0', paddingTop: 10, borderTop: '0.5px solid var(--hair)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', minHeight: 44 }}>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="meta">REFERENCE</span>
          {(refPalette || refLook) && <span className="serif" style={{ fontSize: 20, lineHeight: 1, fontStyle: 'italic' }}>{refLabel(refPalette, refLook)}</span>}
          {!refPalette && !refLook && <span className="muted" style={{ fontSize: 13 }}>None yet</span>}
        </span>
        {refPalette || refLook ? <RefPreview palette={refPalette} look={refLook} height={refLook ? 40 : 20} /> : <Icon name="next" />}
      </a>

      <div className="pad" style={{ marginTop: 26, display: 'flex', justifyContent: 'space-between' }}>
        <button className="btn-text" onClick={edit}>Edit look</button>
        <button className="btn-text muted" onClick={remove}>Delete</button>
      </div>

      {tagging && <TagItems look={look} onClose={() => setTagging(false)} />}
      {zoom && photo && (
        <div className="sheet-backdrop" style={{ alignItems: 'center', background: 'var(--ground)' }} onClick={() => setZoom(false)} role="dialog" aria-label="Photo">
          <img src={photo} alt={look.title} style={{ maxWidth: '100%', maxHeight: '100dvh', objectFit: 'contain' }} />
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span className="meta">{label}</span>
      <span className="serif" style={{ fontSize: 20, lineHeight: 1, paddingTop: 2 }}>{value}</span>
    </div>
  );
}

function TagItems({ look, onClose }: { look: Look; onClose: () => void }) {
  const items = (useLive(() => all('items'), []) ?? []).filter((i) => i.status === 'owned').sort((a, b) => a.type.localeCompare(b.type));
  const [sel, setSel] = useState<string[]>(look.itemIds);
  async function done() {
    await put('looks', { ...look, itemIds: sel });
    onClose();
  }
  return (
    <Sheet label="Tag items" onClose={onClose}>
      <div className="label" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
        <span>Tag what you wore</span>
        <span className="muted">{sel.length} SELECTED</span>
      </div>
      {items.length === 0 && (
        <div className="empty" style={{ paddingTop: 4 }}>
          Your wardrobe is empty. <a className="underline" href="#/add-item">Add an item</a> first.
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {items.map((it) => {
          const on = sel.includes(it.id);
          return (
            <button key={it.id} aria-pressed={on} onClick={() => setSel(on ? sel.filter((x) => x !== it.id) : [...sel, it.id])} style={{ display: 'flex', flexDirection: 'column', gap: 4, textAlign: 'left', opacity: on ? 1 : 0.55 }}>
              <ItemTile photoId={it.photoId} style={{ aspectRatio: '1', display: 'flex', outline: on ? '1px solid var(--navy)' : 'none', borderRadius: 6 }} />
              <span style={{ fontSize: 11.5, lineHeight: 1.2 }}>{it.name}</span>
            </button>
          );
        })}
      </div>
      <button className="btn btn-primary" style={{ width: '100%', marginTop: 18 }} onClick={done}>Done</button>
    </Sheet>
  );
}

import { useEffect, useState } from 'react';
import { all, get, put, uid, deleteReference, type Reference } from '../lib/db';
import { useLive } from '../lib/hooks';
import { getLogDraft, setLogDraft, getPlanDraft, setPlanDraft } from '../lib/drafts';
import { pickImages, pixelsOf, resize, storePhoto } from '../lib/image';
import { imagePalette } from '../lib/colour';
import { back } from '../lib/router';
import { Busy, Photo, Sheet, Strip, toast, ask } from '../components/ui';
import { useCrop } from '../components/Crop';

/**
 * Pick images and save each as a reference with its extracted palette.
 * Returns the new reference when exactly one was added (so it can be named at once).
 */
export async function uploadReferences(
  refs: Reference[],
  setBusy: (on: boolean) => void,
  crop?: (photo: Blob) => Promise<Blob | null>,
): Promise<Reference | null> {
  const files = await pickImages({ multiple: true });
  if (!files.length) return null;
  let last: Reference | null = null;
  setBusy(true);
  try {
    // Next free number, so several uploads in one go get distinct names.
    let no = Math.max(0, ...refs.map((r) => Number(r.name.match(/^Reference (\d+)$/)?.[1] ?? 0))) + 1;
    for (const file of files) {
      let img = await resize(file, files.length === 1 && crop ? 2400 : 1600);
      // One photo: crop it to 3:4 first (several at once are kept whole and shown cropped).
      if (files.length === 1 && crop) {
        setBusy(false);
        const cropped = await crop(img);
        if (!cropped) return null;
        setBusy(true);
        img = cropped;
      }
      const colors = imagePalette(await pixelsOf(img), 4).map((s) => s.hex);
      const photoId = await storePhoto(img);
      last = { id: uid(), name: `Reference ${no++}`, colors, photoId, createdAt: Date.now() };
      await put('refs', last);
    }
  } catch {
    toast('That image could not be opened.');
    return null;
  } finally {
    setBusy(false);
  }
  return files.length === 1 ? last : null;
}

/**
 * Saved palettes and look images.
 * `pick` = where the chosen references go: "log" (look being logged), "plan", or "look:<id>".
 * When picking, a palette and a look image are chosen independently: either, both, or none.
 */
export function References({ pick }: { pick?: string | null }) {
  const refs = (useLive(() => all('refs'), []) ?? []).sort((a, b) => b.createdAt - a.createdAt);
  const looks = useLive(() => all('looks'), []) ?? [];
  const plans = useLive(() => all('plans'), []) ?? [];
  const draft = pick === 'log' ? getLogDraft() : pick === 'plan' ? getPlanDraft() : undefined;
  const [sel, setSel] = useState<string | undefined>(draft?.referenceId);
  const [selLook, setSelLook] = useState<string | undefined>(draft?.lookRefId);
  // A saved look: start from what it already has.
  useEffect(() => {
    if (!pick?.startsWith('look:')) return;
    get('looks', pick.slice(5)).then((l) => { setSel(l?.referenceId); setSelLook(l?.lookRefId); });
  }, [pick]);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Reference | null>(null);
  const [crop, cropper] = useCrop();

  const uses = (x: { referenceId?: string; lookRefId?: string }, id: string) => x.referenceId === id || x.lookRefId === id;
  const used = (id: string) => looks.filter((l) => uses(l, id)).length + plans.filter((p) => uses(p, id)).length;
  const palettes = refs;
  const withImages = refs.filter((r) => r.photoId);

  async function upload() {
    const last = await uploadReferences(refs, setBusy, crop);
    if (last) setEditing(last);
  }

  async function attach() {
    if (pick === 'log') {
      const d = getLogDraft();
      if (d) setLogDraft({ ...d, referenceId: sel, lookRefId: selLook });
      back('/log');
    } else if (pick === 'plan') {
      const d = getPlanDraft();
      if (d) setPlanDraft({ ...d, referenceId: sel, lookRefId: selLook });
      back('/planner');
    } else if (pick?.startsWith('look:')) {
      const look = await get('looks', pick.slice(5));
      if (look) await put('looks', { ...look, referenceId: sel, lookRefId: selLook });
      back('/today');
    }
  }

  const selName = [refs.find((r) => r.id === sel)?.name, selLook && `look ${refs.find((r) => r.id === selLook)?.name}`].filter(Boolean).join(' and ');
  const any = !!(sel || selLook);
  const target = pick === 'plan' ? 'PLAN' : 'LOOK';

  return (
    <div className={'screen ' + (pick ? 'no-tabs' : '')} style={pick ? undefined : { paddingBottom: 'calc(40px + var(--safe-bottom))' }}>
      <header className="page-header">
        <button onClick={() => back('/today')}>‹ {pick ? 'Back' : 'Today'}</button>
        <button onClick={upload}>+ Upload</button>
      </header>
      <h1 className="serif pad" style={{ margin: '4px 0 0', fontSize: 56, lineHeight: 0.9, letterSpacing: '-0.02em' }}>References</h1>
      {pick && palettes.length > 0 && <p className="pad muted" style={{ margin: '10px 0 0', fontSize: 13 }}>Choose a palette, a look, or both.</p>}

      <div className="pad label" style={{ marginTop: 18, display: 'flex', justifyContent: 'space-between', paddingBottom: 8 }}>
        <span>PALETTES · {palettes.length}</span>
        <span className="muted">USED</span>
      </div>
      {palettes.length === 0 && (
        <div className="empty-center">
          Upload a look you love or a colour study. Its palette is extracted automatically, and you can attach it to any outfit or plan.
        </div>
      )}
      <div className="pad" style={{ display: 'flex', flexDirection: 'column' }}>
        {pick && palettes.length > 0 && (
          <button onClick={() => setSel(undefined)} aria-pressed={!sel} style={{ padding: '10px 0', borderBottom: '0.5px solid var(--hair)', display: 'grid', gridTemplateColumns: '18px 1fr', gap: 10, alignItems: 'center', textAlign: 'left' }}>
            <Dot on={!sel} />
            <span className="muted" style={{ fontSize: 14 }}>No palette</span>
          </button>
        )}
        {palettes.map((r) => (
          <button
            key={r.id}
            onClick={() => (pick ? setSel(r.id) : setEditing(r))}
            aria-pressed={pick ? sel === r.id : undefined}
            style={{ padding: '10px 0', borderBottom: '0.5px solid var(--hair)', display: 'grid', gridTemplateColumns: pick ? '18px 1fr 40px' : '1fr 40px', gap: 10, alignItems: 'center', textAlign: 'left' }}
          >
            {pick && <Dot on={sel === r.id} />}
            <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <span className="serif" style={{ fontSize: 21, fontStyle: 'italic', lineHeight: 1 }}>{r.name}</span>
              <Strip colors={r.colors} shares={[4, 3, 2, 1]} height={26} gap={3} radius={4} />
            </span>
            <span style={{ fontWeight: 400, fontSize: 10.5, textAlign: 'right' }}>{used(r.id) ? `${used(r.id)}×` : '—'}</span>
          </button>
        ))}
      </div>

      {withImages.length > 0 && (
        <>
          <div className="pad label" style={{ marginTop: 18 }}>LOOKS · {withImages.length}</div>
          <div className="pad" style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {withImages.map((r) => {
              const on = !!pick && selLook === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => (pick ? setSelLook(on ? undefined : r.id) : setEditing(r))}
                  aria-label={pick ? `Look: ${r.name}` : r.name}
                  aria-pressed={pick ? on : undefined}
                  style={{ display: 'block', position: 'relative', outline: on ? '1.5px solid var(--navy)' : 'none', outlineOffset: 2 }}
                >
                  <Photo id={r.photoId} thumb style={{ aspectRatio: '3 / 4' }} />
                  {pick && (
                    <span aria-hidden="true" style={{ position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: '50%', border: '0.5px solid var(--line)', background: on ? 'var(--navy)' : 'var(--ground)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {on && <svg width="10" height="8" viewBox="0 0 10 8"><path d="M1 4l3 3 5-6" fill="none" stroke="#FFFFFF" strokeWidth="1.2" /></svg>}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}

      {pick && palettes.length > 0 && (
        <div className="actions">
          <button className="btn btn-primary" onClick={attach} aria-label={any ? `Apply ${selName}` : undefined}>
            {any ? 'Apply' : `No reference for this ${target.toLowerCase()}`}
          </button>
        </div>
      )}

      {editing && <EditReference reference={editing} onClose={() => setEditing(null)} />}
      {cropper}
      {busy && <Busy label="Extracting palette" />}
    </div>
  );
}

function Dot({ on }: { on: boolean }) {
  return <span style={{ width: 12, height: 12, borderRadius: '50%', border: '0.5px solid var(--line)', background: on ? 'var(--navy)' : 'transparent' }} />;
}

export function EditReference({ reference, onClose }: { reference: Reference; onClose: () => void }) {
  const [name, setName] = useState(reference.name);
  const [colors, setColors] = useState(reference.colors);
  async function save() {
    await put('refs', { ...reference, name: name.trim() || reference.name, colors });
    onClose();
  }
  async function del() {
    if (!(await ask(`Delete “${reference.name}”?`, 'Delete'))) return;
    await deleteReference(reference);
    onClose();
  }
  return (
    <Sheet label="Edit reference" onClose={onClose}>
      {reference.photoId && <Photo id={reference.photoId} thumb style={{ aspectRatio: '3 / 4', marginBottom: 14 }} />}
      <label className="field label">Name<input value={name} onChange={(e) => setName(e.target.value)} style={{ textTransform: 'none', letterSpacing: 0 }} /></label>
      <div className="label" style={{ marginTop: 16 }}>Palette · tap to adjust</div>
      <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
        {colors.map((c, i) => (
          <label key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4, position: 'relative' }}>
            <Strip colors={[c]} height={44} />
            <span className="meta">{c.slice(1)}</span>
            <input type="color" value={c.toLowerCase()} onChange={(e) => setColors(colors.map((x, j) => (j === i ? e.target.value.toUpperCase() : x)))} style={{ position: 'absolute', inset: 0, opacity: 0 }} aria-label={`Colour ${i + 1}`} />
          </label>
        ))}
      </div>
      <button className="btn btn-primary" style={{ width: '100%', marginTop: 22 }} onClick={save}>Save</button>
      <button className="btn-text muted" style={{ marginTop: 8 }} onClick={del}>Delete reference</button>
    </Sheet>
  );
}

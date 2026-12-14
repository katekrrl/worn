import { useEffect, useState } from 'react';
import { get, put, uid, deleteBlobs, thumbId, looksOn, type Look, type Swatch } from '../lib/db';
import { getLogDraft, setLogDraft, type LogDraft } from '../lib/drafts';
import { todayKey, nowTime, dayMonth } from '../lib/dates';
import { pickImages, pixelsOf, resize, storePhoto } from '../lib/image';
import { outfitPalette, personPalette, colourName } from '../lib/colour';
import { cutout } from '../lib/studio';
import { suggestTitle, STATE_TAGS, signed } from '../lib/suggest';
import { customTags, addCustomTag } from '../lib/tags';
import { go, back } from '../lib/router';
import { useBlobUrl, useImage, useLive } from '../lib/hooks';
import { Busy, Icon, Mosaic, Sheet, toast } from '../components/ui';
import { Crop } from '../components/Crop';
import { RefPreview, refLabel, useChosenRefs } from '../components/RefPreview';

/** A look's palette holds up to five colours. */
const MAX_COLOURS = 5;

/** Shares are kept summing to 100 when colours are added or removed. */
function reshare(p: Swatch[]): Swatch[] {
  const total = p.reduce((a, s) => a + s.share, 0) || 1;
  const out = p.map((s) => ({ ...s, share: Math.max(1, Math.round((s.share / total) * 100)) }));
  if (out.length) out[0].share += 100 - out.reduce((a, s) => a + s.share, 0);
  return out;
}

function newDraft(): LogDraft {
  return { date: todayKey(), time: nowTime(), palette: [], title: '', titleEdited: false, rating: 0, mood: 0, tags: [], itemIds: [] };
}

function fromLook(l: Look): LogDraft {
  return {
    editingId: l.id, date: l.date, time: l.time, photoId: l.photoId, palette: l.palette, title: l.title, titleEdited: true,
    rating: l.rating, mood: l.mood, tags: l.tags, itemIds: l.itemIds, referenceId: l.referenceId, lookRefId: l.lookRefId,
  };
}

export function Log({ editId, fresh }: { editId?: string | null; fresh?: boolean }) {
  const [d, setD] = useState<LogDraft | null>(() => {
    const existing = getLogDraft();
    if (fresh || !existing || (editId && existing.editingId !== editId)) return editId ? null : newDraft();
    return existing;
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [when, setWhen] = useState(false);
  const [tagList, setTagList] = useState<string[]>(customTags);
  const [addingTag, setAddingTag] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [editing, setEditing] = useState(false);
  const [cropping, setCropping] = useState<Blob | null>(null);

  useEffect(() => {
    if (!d && editId) get('looks', editId).then((l) => l && setD(fromLook(l)));
  }, [d, editId]);
  useEffect(() => {
    if (d) setLogDraft(d);
  }, [d]);
  // A fresh log was asked for; drop the flag so coming back from References resumes this draft.
  useEffect(() => {
    if (fresh) go('/log', { replace: true });
  }, [fresh]);

  const { palette: refPalette, look: refLook } = useChosenRefs(d?.referenceId, d?.lookRefId);
  const sameDay = useLive(() => looksOn(d?.date ?? todayKey()), [d?.date]);
  const newUrl = useBlobUrl(d?.photo);
  const savedUrl = useImage(d?.photo ? undefined : d?.photoId);
  const photoUrl = newUrl ?? savedUrl;

  if (!d) return <div className="screen" />;
  const update = (patch: Partial<LogDraft>) => setD((cur) => {
    const next = { ...cur!, ...patch };
    if (!next.titleEdited) next.title = suggestTitle(next.time, next.palette);
    return next;
  });

  // Pick a photo, then crop it to 3:4 before its colours are read.
  async function choosePhoto() {
    const [file] = await pickImages();
    if (!file) return;
    setBusy('Opening photo');
    try {
      setCropping(await resize(file, 2400));
    } catch {
      toast('That photo could not be opened. Try another one.');
    } finally {
      setBusy(null);
    }
  }

  async function useCropped(photo: Blob) {
    setCropping(null);
    setBusy('Finding the outfit');
    try {
      // Colours come from the person only: the background is removed first (on the device).
      // If that fails, fall back to reading the whole photo with the centre weighted.
      let palette: Swatch[] = [];
      try {
        const person = await cutout(await resize(photo, 800), (label) => setBusy(label.startsWith('Downloading') ? label : 'Finding the outfit'));
        palette = personPalette(await pixelsOf(person));
      } catch { /* fall back below */ }
      if (!palette.length) palette = outfitPalette(await pixelsOf(photo));
      update({ photo, palette });
    } catch {
      toast('That photo could not be opened. Try another one.');
    } finally {
      setBusy(null);
    }
  }

  // Each colour block holds its own colour input, so tapping the block opens the picker directly (works on iPhone).
  function setSwatch(i: number, hex: string) {
    const palette: Swatch[] = d!.palette.map((s, j) => (j === i ? { ...s, hex: hex.toUpperCase(), name: colourName(hex) } : s));
    update({ palette });
  }

  function addSwatch() {
    if (d!.palette.length >= MAX_COLOURS) return toast(`A palette holds up to ${MAX_COLOURS} colours.`);
    // A neutral new block; tap it to set the colour.
    const hex = '#9A958D';
    update({ palette: reshare([...d!.palette, { hex, name: colourName(hex), share: 10 }]) });
  }

  function removeSwatch(i: number) {
    update({ palette: reshare(d!.palette.filter((_, j) => j !== i)) });
  }

  async function save() {
    if (!d!.photo && !d!.photoId) return toast('Add a photo of the look first.');
    setBusy('Saving');
    try {
      let photoId = d!.photoId;
      if (d!.photo) {
        photoId = await storePhoto(d!.photo);
        if (d!.photoId) await deleteBlobs([d!.photoId, thumbId(d!.photoId)]);
      }
      const prev = d!.editingId ? await get('looks', d!.editingId) : undefined;
      const look: Look = {
        id: d!.editingId ?? uid(),
        createdAt: prev?.createdAt ?? Date.now(),
        date: d!.date, time: d!.time, photoId: photoId!,
        title: d!.title.trim() || suggestTitle(d!.time, d!.palette),
        rating: d!.rating || 3, mood: d!.mood, tags: d!.tags, palette: d!.palette,
        itemIds: d!.itemIds, referenceId: d!.referenceId, lookRefId: d!.lookRefId,
      };
      await put('looks', look);
      setLogDraft(null);
      go(`/look/${look.id}`, { replace: true });
    } catch {
      toast('Could not save. Is the phone storage full?');
      setBusy(null);
    }
  }

  function cancel() {
    setLogDraft(null);
    back();
  }

  const dayLooks = sameDay ?? [];
  const idx = d.editingId ? dayLooks.findIndex((l) => l.id === d.editingId) : -1;
  const number = String(idx >= 0 ? idx + 1 : dayLooks.length + 1).padStart(2, '0');
  return (
    <div className="screen no-tabs">
      <header className="page-header">
        <button onClick={cancel}>Cancel</button>
        <button onClick={() => setWhen(true)} className="muted" aria-label="Change date and time">
          {dayMonth(d.date)} — {d.time}
        </button>
      </header>
      <h1 className="serif pad title-l" style={{ marginTop: 6 }}>
        Look <i>{number}</i>
      </h1>

      <label className="pad" style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
        <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, borderBottom: '0.5px solid var(--line)', caretColor: 'var(--ink)' }}>
          <input
            type="text"
            aria-label="Outfit title"
            value={d.title}
            placeholder="Title"
            onChange={(e) => setD({ ...d, title: e.target.value, titleEdited: true })}
            style={{ flex: 1, minWidth: 0, height: 36, border: 0, background: 'transparent', padding: 0, fontSize: 17, outline: 'none' }}
          />
          {!d.titleEdited && d.title && <span className="meta faint" style={{ fontSize: 10, whiteSpace: 'nowrap' }}>SUGGESTED</span>}
          {d.titleEdited && (
            <button type="button" className="meta faint" onClick={() => update({ titleEdited: false })} style={{ whiteSpace: 'nowrap', padding: '10px 0' }}>
              SUGGEST
            </button>
          )}
        </span>
      </label>

      <div className="pad" style={{ marginTop: 14, display: 'grid', gridTemplateColumns: '150px 1fr', gap: 14 }}>
        <button onClick={choosePhoto} aria-label={photoUrl ? 'Change photo' : 'Add photo'} className="slot" style={{ width: 150, aspectRatio: '3 / 4' }}>
          {photoUrl ? <img src={photoUrl} alt="" /> : <span className="slot-label">ADD PHOTO</span>}
        </button>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, height: 200 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <span className="label muted" style={{ fontSize: 10 }}>MAIN PALETTE</span>
            {d.palette.length > 0 && (
              <button className="label faint" onClick={() => setEditing(!editing)} aria-pressed={editing} style={{ fontSize: 10, whiteSpace: 'nowrap', margin: '-12px 0', padding: '12px 0' }}>
                {editing ? 'DONE' : 'EDIT'}
              </button>
            )}
          </div>
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {d.palette.length ? (
              <Mosaic
                colors={d.palette.map((s) => s.hex)}
                shares={d.palette.map((s) => s.share)}
                style={{ flex: 1, minHeight: 0 }}
                block={(i, flex) => {
                  const s = d.palette[i];
                  return (
                    <label key={i} style={{ position: 'relative', flex, minWidth: 0, borderRadius: 4, background: s.hex, cursor: 'pointer' }}>
                      <input
                        type="color"
                        aria-label={`Change colour ${i + 1}`}
                        value={s.hex.toLowerCase()}
                        onChange={(e) => setSwatch(i, e.target.value)}
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', border: 0, padding: 0 }}
                      />
                      {editing && d.palette.length > 1 && (
                        <button
                          aria-label={`Remove colour ${i + 1}`}
                          onClick={(e) => { e.preventDefault(); removeSwatch(i); }}
                          style={{ position: 'absolute', top: 2, right: 2, width: 26, height: 26, borderRadius: '50%', background: 'rgba(238, 235, 229, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Icon name="close" size={9} />
                        </button>
                      )}
                    </label>
                  );
                }}
              />
            ) : (
              <span className="muted" style={{ flex: 1, display: 'flex', alignItems: 'center', background: 'var(--slot)', borderRadius: 4, padding: 12, fontSize: 12, lineHeight: 1.35 }}>
                Colours appear once you add a photo.
              </span>
            )}
            <button
              className="label faint"
              aria-label="Add more colours"
              aria-disabled={d.palette.length >= MAX_COLOURS}
              onClick={addSwatch}
              style={{ alignSelf: 'flex-start', fontSize: 9.5, lineHeight: 1, margin: '-14px 0', padding: '14px 0' }}
            >
              + ADD MORE COLOURS
            </button>
          </div>
        </div>
      </div>

      <section className="pad" style={{ marginTop: 24 }}>
        <div className="label">/01 Look rating</div>
        <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} className="scale-btn" aria-pressed={d.rating === n} aria-label={`Look ${n} of 5`} onClick={() => setD({ ...d, rating: n })}>
              {n}
            </button>
          ))}
        </div>
      </section>

      <section className="pad" style={{ marginTop: 24 }}>
        <div className="label">/02 Feeling</div>
        <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
          {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
            <button key={n} className="scale-btn" aria-pressed={d.mood === n} aria-label={`Mood ${n}`} onClick={() => setD({ ...d, mood: n })}>
              {signed(n)}
            </button>
          ))}
        </div>
        <div className="meta" style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
          <span>NEGATIVE</span><span>NEUTRAL</span><span>POSITIVE</span>
        </div>
      </section>

      <section className="pad" style={{ marginTop: 24 }}>
        <div className="label">/03 State of mind</div>
        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {[...STATE_TAGS, ...tagList].map((t) => (
            <button key={t} className="chip" aria-pressed={d.tags.includes(t)} onClick={() => setD({ ...d, tags: d.tags.includes(t) ? d.tags.filter((x) => x !== t) : [...d.tags, t] })}>
              {t}
            </button>
          ))}
          {addingTag ? (
            <input
              autoFocus
              type="text"
              aria-label="New state of mind"
              value={newTag}
              placeholder="Add your own"
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const next = addCustomTag(newTag);
                  setTagList(next);
                  const t = newTag.trim();
                  if (t) setD((cur) => cur && { ...cur, tags: cur.tags.includes(t) ? cur.tags : [...cur.tags, t] });
                  setNewTag('');
                  setAddingTag(false);
                }
                if (e.key === 'Escape') { setNewTag(''); setAddingTag(false); }
              }}
              onBlur={() => { setNewTag(''); setAddingTag(false); }}
              style={{ height: 36, width: 130, padding: '0 12px', borderRadius: 18, border: '0.5px solid var(--line)', background: 'transparent', fontSize: 13, textTransform: 'none', letterSpacing: 0 }}
            />
          ) : (
            <button className="chip" aria-label="Add a state of mind" style={{ borderStyle: 'dashed' }} onClick={() => setAddingTag(true)}>
              + Add
            </button>
          )}
        </div>
      </section>

      <section className="pad" style={{ marginTop: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span className="label">/04 Reference</span>
          <span className="muted" style={{ fontSize: 13 }}>{refPalette || refLook ? refLabel(refPalette, refLook) : 'Optional. Palette or look you drew from.'}</span>
        </div>
        {refPalette || refLook ? (
          <a href="#/references?pick=log" aria-label={`Reference: ${refLabel(refPalette, refLook)}`} style={{ height: 44, display: 'flex', alignItems: 'center', flex: 'none' }}>
            <RefPreview palette={refPalette} look={refLook} />
          </a>
        ) : (
          <a href="#/references?pick=log" aria-label="Choose a reference" style={{ width: 44, height: 44, marginRight: -14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="next" />
          </a>
        )}
      </section>

      <div className="actions">
        <button onClick={save} className="btn btn-primary">Save</button>
      </div>

      {when && (
        <Sheet label="Date and time" onClose={() => setWhen(false)}>
          <div className="label" style={{ marginBottom: 14 }}>When was this look?</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <label className="field label">Date<input type="date" value={d.date} max={todayKey()} onChange={(e) => e.target.value && update({ date: e.target.value })} /></label>
            <label className="field label">Time<input type="time" value={d.time} onChange={(e) => e.target.value && update({ time: e.target.value })} /></label>
          </div>
          <button className="btn btn-primary" style={{ width: '100%', marginTop: 22 }} onClick={() => setWhen(false)}>Done</button>
        </Sheet>
      )}
      {cropping && <Crop blob={cropping} onDone={useCropped} onCancel={() => setCropping(null)} />}
      {busy && <Busy label={busy} />}
    </div>
  );
}

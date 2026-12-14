import { useEffect, useState } from 'react';
import { get, getBlob, put, uid, putBlob, deleteBlobs, thumbId, ITEM_TYPES, type Item, type ItemType } from '../lib/db';
import { pickImages, resize, storePhoto } from '../lib/image';
import { cutout, studio, NO_TWEAKS, type Tweaks } from '../lib/studio';
import { colourName } from '../lib/colour';
import { suggestItemName } from '../lib/suggest';
import { todayKey } from '../lib/dates';
import { back, go } from '../lib/router';
import { useBlobUrl } from '../lib/hooks';
import { Busy, Icon, Sheet, Strip, toast } from '../components/ui';

const TWEAK_CONTROLS: { key: keyof Tweaks; label: string }[] = [
  { key: 'brightness', label: 'Brightness' },
  { key: 'warmth', label: 'Warmth' },
  { key: 'contrast', label: 'Contrast' },
];

/**
 * Add an item, or replace the photo of an existing one (`replaceId`):
 * photo → background removed → studio presentation.
 */
export function AddItem({ replaceId }: { replaceId?: string | null }) {
  const [existing, setExisting] = useState<Item | null>(null);
  const [original, setOriginal] = useState<Blob | null>(null);
  const [cut, setCut] = useState<Blob | null>(null);
  const [shot, setShot] = useState<Blob | null>(null);
  const [colour, setColour] = useState<{ hex: string; name: string } | null>(null);
  const [colourEdited, setColourEdited] = useState(false);
  const [tweaks, setTweaks] = useState<Tweaks>(NO_TWEAKS);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<Tweaks>(NO_TWEAKS);
  const [type, setType] = useState<ItemType>('Coat');
  const [name, setName] = useState('');
  const [nameEdited, setNameEdited] = useState(false);
  const [status, setStatus] = useState<'owned' | 'wish'>('owned');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState<{ label: string; progress?: number } | null>(null);

  useEffect(() => {
    if (!replaceId) return;
    get('items', replaceId).then(async (it) => {
      if (!it) return;
      setExisting(it);
      setType(it.type);
      setName(it.name);
      setNameEdited(true);
      setStatus('owned');
      setNotes(it.notes);
      // Load the saved pictures so the photo can be edited (cutout light, colour) and replaced.
      const [o, c, s] = await Promise.all([
        it.originalId ? getBlob(it.originalId) : undefined,
        it.cutoutId ? getBlob(it.cutoutId) : undefined,
        getBlob(it.photoId),
      ]);
      if (o) setOriginal(o);
      if (c) setCut(c);
      if (s) setShot(s);
      setColour(it.colour);
    });
  }, [replaceId]);

  useEffect(() => {
    if (!nameEdited && colour) setName(suggestItemName(type, colour.name));
  }, [type, colour, nameEdited]);

  const originalUrl = useBlobUrl(original);
  const cutUrl = useBlobUrl(cut);
  const shotUrl = useBlobUrl(shot);

  async function choose() {
    const [file] = await pickImages();
    if (!file) return;
    // A new photo starts from scratch, so nothing from an earlier attempt can be saved with it.
    setCut(null);
    setShot(null);
    setColour(null);
    setColourEdited(false);
    setTweaks(NO_TWEAKS);
    setBusy({ label: 'Opening photo' });
    try {
      const photo = await resize(file, 1600);
      setOriginal(photo);
      setBusy({ label: 'Removing background', progress: 0 });
      const c = await cutout(photo, (label, progress) => setBusy({ label, progress }));
      setCut(c);
      setBusy({ label: 'Matching light and presentation' });
      const s = await studio(photo, c);
      setShot(s.image);
      setColour(s.colour);
    } catch (e) {
      console.error(e);
      toast('The cutout did not work for this photo. Check the connection (first use downloads the model) and try again.');
    } finally {
      setBusy(null);
    }
  }

  /** Rebuild the studio picture from the original photo and cutout with the given manual tweaks. */
  async function restyle(t: Tweaks) {
    if (!original || !cut) return;
    setBusy({ label: 'Matching light and presentation' });
    try {
      const s = await studio(original, cut, t);
      setShot(s.image);
      setTweaks(t);
      // A colour picked by hand stays; otherwise the detected colour follows the new light.
      if (!colourEdited) setColour(s.colour);
    } catch (e) {
      console.error(e);
      toast('Could not update the picture. Try again.');
    } finally {
      setBusy(null);
    }
  }

  function openEdit() {
    setPending(tweaks);
    setEditing(true);
  }

  function applyEdit() {
    setEditing(false);
    restyle(pending);
  }

  function pickColour(hex: string) {
    setColourEdited(true);
    setColour({ hex: hex.toUpperCase(), name: colourName(hex) });
  }

  async function save() {
    if (!shot || !original || !colour) return toast('Add a photo of the item first.');
    setBusy({ label: 'Saving' });
    try {
      const photoId = await storePhoto(shot, { png: true });
      const originalId = await putBlob(original);
      const cutoutId = cut ? await putBlob(cut) : undefined;
      const today = todayKey();
      const item: Item = existing
        ? {
            ...existing, type, name: name.trim() || existing.name, notes, colour, photoId, originalId, cutoutId,
            status: 'owned', ownedSince: existing.ownedSince ?? today,
          }
        : {
            id: uid(), type, name: name.trim() || suggestItemName(type, colour.name), status, photoId, originalId, cutoutId,
            colour, notes, createdAt: Date.now(),
            ...(status === 'owned' ? { ownedSince: today } : { wishedSince: today }),
          };
      await put('items', item);
      if (existing) await deleteBlobs([existing.photoId, thumbId(existing.photoId), existing.cutoutId, existing.originalId]);
      go(`/item/${item.id}`, { replace: true });
    } catch {
      toast('Could not save. Is the phone storage full?');
      setBusy(null);
    }
  }

  // Show the finished studio picture, else the cutout, else the original photo.
  const stepUrl = shotUrl ?? cutUrl ?? originalUrl;
  const count = 'NEW ITEM';

  return (
    <div className="screen no-tabs">
      <header className="pad topbar nav-text" style={{ paddingTop: 30 }}>
        <button onClick={() => back('/wardrobe')} style={{ justifySelf: 'start' }}>Cancel</button>
        <span />
        {existing ? (
          <button onClick={choose} className="muted" style={{ justifySelf: 'end' }} aria-label="Replace photo">REPLACE PHOTO</button>
        ) : (
          <span className="muted" style={{ justifySelf: 'end' }}>{count}</span>
        )}
      </header>
      <h1 className="serif pad title-l" style={{ marginTop: 4 }}>{existing ? <>Your <i>own</i></> : <>New <i>item</i></>}</h1>


      <div style={{ position: 'relative', margin: '10px 24px 0' }}>
        <button onClick={choose} aria-label={original ? 'Choose another photo' : 'Add a photo'} className={cut && !shot ? 'checker' : undefined} style={{ display: 'flex', width: '100%', height: 250, alignItems: 'center', justifyContent: 'center', background: shot ? 'var(--tile)' : cut ? undefined : 'var(--slot)', position: 'relative', overflow: 'hidden' }}>
          {stepUrl ? (
            <img src={stepUrl} alt="" style={{ width: '100%', height: '100%', objectFit: shot || cut ? 'contain' : 'cover' }} />
          ) : (
            <span style={{ fontFamily: 'var(--sans)', fontWeight: 400, fontSize: 10, letterSpacing: '0.14em', color: 'var(--muted)' }}>TAP TO PHOTOGRAPH OR CHOOSE</span>
          )}
        </button>
        {!original && (
          <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.4, margin: '12px 0 0' }}>
            We recommend taking the photo with the flash or in daylight, to keep the original colours of the item.
          </p>
        )}
        {cut && shot && (
          <button
            onClick={openEdit}
            aria-label="Edit cutout"
            style={{ position: 'absolute', right: 10, top: 10, width: 34, height: 34, borderRadius: '50%', background: 'var(--ground)', border: '0.5px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="edit" />
          </button>
        )}
      </div>

      <section className="pad" style={{ marginTop: 16 }}>
        <div className="label">Type</div>
        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {ITEM_TYPES.map((t) => (
            <button key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>
          ))}
        </div>
      </section>

      <section className="pad" style={{ marginTop: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <label className="field label">
          Name
          <input type="text" value={name} placeholder="Name" onChange={(e) => { setName(e.target.value); setNameEdited(true); }} style={{ textTransform: 'none', letterSpacing: 0 }} />
        </label>
        <div className="field">
          <span className="label">Status</span>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', border: '0.5px solid var(--line)', borderRadius: 6, overflow: 'hidden' }}>
            {(['owned', 'wish'] as const).map((s) => (
              <button key={s} onClick={() => setStatus(s)} disabled={!!existing} aria-pressed={status === s} style={{ height: 38, background: status === s ? 'var(--navy)' : 'transparent', color: status === s ? 'var(--ground)' : 'var(--ink)', fontWeight: 400, fontSize: 10, letterSpacing: '0.14em' }}>
                {s === 'owned' ? 'OWNED' : 'WISHLIST'}
              </button>
            ))}
          </div>
        </div>
      </section>

      <label className="pad field label" style={{ marginTop: 14 }}>
        Link or notes
        <input type="text" value={notes} placeholder="Paste a shop link or add a note" onChange={(e) => setNotes(e.target.value)} style={{ textTransform: 'none', letterSpacing: 0 }} />
      </label>

      {colour && (
        <div className="pad" style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10, fontWeight: 400, fontSize: 10, letterSpacing: '0.14em', color: 'var(--muted)' }}>
          <label style={{ position: 'relative', width: 22, height: 22, display: 'block', cursor: 'pointer' }}>
            <Strip colors={[colour.hex]} height={22} />
            <input
              type="color"
              aria-label="Change detected colour"
              value={colour.hex.toLowerCase()}
              onChange={(e) => pickColour(e.target.value)}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
            />
          </label>
          DETECTED COLOUR · {colour.hex.slice(1)} {colour.name.toUpperCase()}
        </div>
      )}

      <div className="actions">
        <button onClick={save} className="btn btn-primary" disabled={!shot}>Save</button>
      </div>

      {editing && (
        <Sheet label="Edit cutout" onClose={() => setEditing(false)}>
          <div className="label" style={{ marginBottom: 6 }}>Edit cutout</div>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>
            Adjust the light of this photo. The original is kept, so you can always reset.
          </p>
          {TWEAK_CONTROLS.map(({ key, label }) => (
            <label key={key} className="field" style={{ display: 'grid', gap: 6, marginTop: 16 }}>
              <span className="label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                {label}
                <span>{pending[key] > 0 ? `+${pending[key]}` : pending[key]}</span>
              </span>
              <input
                type="range"
                min={-100}
                max={100}
                step={1}
                value={pending[key]}
                onChange={(e) => setPending({ ...pending, [key]: Number(e.target.value) })}
              />
            </label>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 22 }}>
            <button className="btn btn-outline" onClick={() => setPending(NO_TWEAKS)}>Reset</button>
            <button className="btn btn-primary" onClick={applyEdit}>Apply</button>
          </div>
        </Sheet>
      )}
      {busy && <Busy label={busy.label} progress={busy.progress} />}
    </div>
  );
}

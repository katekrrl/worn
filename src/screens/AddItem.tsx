import { useEffect, useState } from 'react';
import { get, put, uid, putBlob, deleteBlobs, thumbId, ITEM_TYPES, type Item, type ItemType } from '../lib/db';
import { pickImages, resize, storePhoto } from '../lib/image';
import { cutout, studio } from '../lib/studio';
import { suggestItemName } from '../lib/suggest';
import { todayKey } from '../lib/dates';
import { back, go } from '../lib/router';
import { useBlobUrl } from '../lib/hooks';
import { Busy, Strip, toast } from '../components/ui';

type Step = 1 | 2 | 3;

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
  const [step, setStep] = useState<Step>(1);
  const [type, setType] = useState<ItemType>('Coat');
  const [name, setName] = useState('');
  const [nameEdited, setNameEdited] = useState(false);
  const [status, setStatus] = useState<'owned' | 'wish'>('owned');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState<{ label: string; progress?: number } | null>(null);

  useEffect(() => {
    if (!replaceId) return;
    get('items', replaceId).then((it) => {
      if (!it) return;
      setExisting(it);
      setType(it.type);
      setName(it.name);
      setNameEdited(true);
      setStatus('owned');
      setNotes(it.notes);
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
    setBusy({ label: 'Opening photo' });
    try {
      const photo = await resize(file, 1600);
      setOriginal(photo);
      setStep(1);
      setBusy({ label: 'Removing background', progress: 0 });
      const c = await cutout(photo, (label, progress) => setBusy({ label, progress }));
      setCut(c);
      setBusy({ label: 'Matching light and presentation' });
      const s = await studio(photo, c);
      setShot(s.image);
      setColour(s.colour);
      setStep(3);
    } catch (e) {
      console.error(e);
      toast('The cutout did not work for this photo. Check the connection (first use downloads the model) and try again.');
    } finally {
      setBusy(null);
    }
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

  const stepUrl = step === 1 ? originalUrl : step === 2 ? cutUrl : shotUrl;
  const count = existing ? 'REPLACE PHOTO' : 'NEW ITEM';

  return (
    <div className="screen no-tabs">
      <header className="pad topbar nav-text" style={{ paddingTop: 42 }}>
        <button onClick={() => back('/wardrobe')} style={{ justifySelf: 'start' }}>Cancel</button>
        <span className="muted">{count}</span>
        <button onClick={save} className="underline" style={{ textUnderlineOffset: 4, opacity: shot ? 1 : 0.4 }} disabled={!shot}>Save</button>
      </header>
      <h1 className="serif pad title-l" style={{ marginTop: 4 }}>{existing ? <>Your <i>own</i></> : <>New <i>item</i></>}</h1>

      <div className="pad" style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', fontWeight: 400, fontSize: 10, letterSpacing: '0.14em' }}>
        {([[1, '01 ORIGINAL'], [2, '02 CUTOUT'], [3, '03 STUDIO']] as [Step, string][]).map(([n, label]) => (
          <button key={n} onClick={() => setStep(n)} disabled={!original} aria-pressed={step === n} style={{ height: 36, textAlign: 'left', color: step === n ? 'var(--ink)' : 'var(--muted)' }} className={step === n ? 'underline' : undefined}>
            {label}
          </button>
        ))}
      </div>

      <button onClick={choose} aria-label={original ? 'Choose another photo' : 'Add a photo'} className={step === 2 && cut ? 'checker' : undefined} style={{ display: 'flex', margin: '10px 24px 0', width: 'calc(100% - 48px)', height: 250, alignItems: 'center', justifyContent: 'center', background: step === 3 && shot ? 'var(--tile)' : step === 2 && cut ? undefined : 'var(--slot)', position: 'relative', overflow: 'hidden' }}>
        {stepUrl ? (
          <img src={stepUrl} alt="" style={{ width: '100%', height: '100%', objectFit: step === 1 ? 'cover' : 'contain' }} />
        ) : (
          <span className="slot-label">TAP TO PHOTOGRAPH OR CHOOSE</span>
        )}
      </button>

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
          <span style={{ width: 22 }}><Strip colors={[colour.hex]} height={22} /></span>
          DETECTED COLOUR · {colour.hex.slice(1)} {colour.name.toUpperCase()}
        </div>
      )}
      {busy && <Busy label={busy.label} progress={busy.progress} />}
    </div>
  );
}

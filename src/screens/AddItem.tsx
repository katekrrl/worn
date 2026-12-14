import { useEffect, useRef, useState } from 'react';
import { get, getBlob, put, uid, putBlob, deleteBlobs, thumbId, ITEM_TYPES, coloursOf, type Item, type ItemType } from '../lib/db';
import { pickImages, pixelsOf, resize, storePhoto } from '../lib/image';
import { cutout, studio, previewSource, tweakPixels, NO_TWEAKS, type Tweaks } from '../lib/studio';
import { colourName, deltaE, hexToRgb, itemColours, rgbToLab } from '../lib/colour';
import { suggestItemName } from '../lib/suggest';
import { todayKey } from '../lib/dates';
import { back, go } from '../lib/router';
import { useBlobUrl } from '../lib/hooks';
import { Busy, Icon, Sheet, toast } from '../components/ui';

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
  const [colours, setColours] = useState<{ hex: string; name: string }[]>([]);
  const colour = colours[0] ?? null;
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
      setStatus(it.status);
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
      setColours(coloursOf(it));
    });
  }, [replaceId]);

  useEffect(() => {
    if (!nameEdited && colour) setName(suggestItemName(type, colour.name));
  }, [type, colour, nameEdited]);

  const originalUrl = useBlobUrl(original);
  const cutUrl = useBlobUrl(cut);
  const shotUrl = useBlobUrl(shot);

  /** The studio's main colour first, then other clearly different colours found in the cutout (up to 4). */
  async function detect(main: { hex: string; name: string }, picture: Blob): Promise<{ hex: string; name: string }[]> {
    try {
      const mainLab = rgbToLab(hexToRgb(main.hex));
      const others = itemColours(await pixelsOf(picture), 6).filter((c) => deltaE(rgbToLab(hexToRgb(c.hex)), mainLab) > 12);
      return [main, ...others].slice(0, 4);
    } catch {
      return [main];
    }
  }

  async function choose() {
    const [file] = await pickImages();
    if (!file) return;
    // A new photo starts from scratch, so nothing from an earlier attempt can be saved with it.
    setCut(null);
    setShot(null);
    setColours([]);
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
      setColours(await detect(s.colour, s.image));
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
      if (!colourEdited) setColours(await detect(s.colour, s.image));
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

  function pickColour(i: number, hex: string) {
    setColourEdited(true);
    setColours((cs) => cs.map((c, j) => (j === i ? { hex: hex.toUpperCase(), name: colourName(hex) } : c)));
  }

  function addColour() {
    setColourEdited(true);
    setColours((cs) => (cs.length < 4 ? [...cs, { hex: '#9A9488', name: colourName('#9A9488') }] : cs));
  }

  function removeColour(i: number) {
    setColourEdited(true);
    setColours((cs) => cs.filter((_, j) => j !== i));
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
            ...existing, type, name: name.trim() || existing.name, notes, colour, colours, photoId, originalId, cutoutId,
            status,
            ...(status === 'owned' ? { ownedSince: existing.ownedSince ?? today } : { wishedSince: existing.wishedSince ?? today }),
          }
        : {
            id: uid(), type, name: name.trim() || suggestItemName(type, colour.name), status, photoId, originalId, cutoutId,
            colour, colours, notes, createdAt: Date.now(),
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
      <header className="page-header">
        <button onClick={() => back('/wardrobe')}>Cancel</button>
        {existing ? (
          <button onClick={choose} className="muted" aria-label="Replace photo">REPLACE PHOTO</button>
        ) : (
          <span className="muted">{count}</span>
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
              <button key={s} onClick={() => setStatus(s)} aria-pressed={status === s} style={{ height: 38, background: status === s ? 'var(--navy)' : 'transparent', color: status === s ? 'var(--ground)' : 'var(--ink)', fontWeight: 400, fontSize: 10, letterSpacing: '0.14em' }}>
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

      {colours.length > 0 && (
        <div className="pad" style={{ marginTop: 14 }}>
          <div className="label">DETECTED COLOURS</div>
          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {colours.map((c, i) => (
              <span key={i} style={{ position: 'relative', width: 34, height: 34, borderRadius: 4, background: c.hex, overflow: 'hidden', flex: 'none' }}>
                <input
                  type="color"
                  aria-label={`Change colour ${i + 1}`}
                  value={c.hex.toLowerCase()}
                  onChange={(e) => pickColour(i, e.target.value)}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
                />
              </span>
            ))}
            {colours.length < 4 && (
              <button onClick={addColour} aria-label="Add more colours" style={{ height: 34, padding: '0 4px', color: 'var(--faint)', fontWeight: 400, fontSize: 9.5, letterSpacing: '0.14em' }}>
                + ADD MORE COLOURS
              </button>
            )}
          </div>
          {colours.length > 1 && (
            <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 12, fontWeight: 400, fontSize: 10, letterSpacing: '0.14em', color: 'var(--muted)' }}>
              {colours.map((c, i) => (
                <button key={i} onClick={() => removeColour(i)} disabled={i === 0} aria-label={`Remove colour ${i + 1}`} style={{ fontSize: 10, letterSpacing: '0.14em', color: i === 0 ? 'var(--faint)' : 'var(--muted)', textDecoration: i === 0 ? 'none' : 'underline' }}>
                  {c.hex.slice(1)} {c.name.toUpperCase()}{i === 0 ? '' : ' ×'}
                </button>
              ))}
            </div>
          )}
          {colours.length === 1 && (
            <div style={{ marginTop: 8, fontWeight: 400, fontSize: 10, letterSpacing: '0.14em', color: 'var(--muted)' }}>
              {colour!.hex.slice(1)} {colour!.name.toUpperCase()}
            </div>
          )}
        </div>
      )}

      <div className="actions">
        <button onClick={save} className="btn btn-primary" disabled={!shot}>Save</button>
      </div>

      {editing && (
        <Sheet label="Edit cutout" onClose={() => setEditing(false)}>
          {original && <TweakPreview original={original} cut={cut ?? null} tweaks={pending} />}
          <div className="label" style={{ marginBottom: 6 }}>Edit cutout</div>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>
            Adjust the light of this photo. The original is kept, so you can always reset.
          </p>
          {TWEAK_CONTROLS.map(({ key, label }) => (
            <label key={key} style={{ display: 'grid', gap: 6, marginTop: 16 }}>
              <span className="label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                {label}
                <span>{pending[key] > 0 ? `+${pending[key]}` : pending[key]}</span>
              </span>
              <input
                type="range"
                className="tweak-range"
                style={{ ['--p' as string]: `${((pending[key] + 100) / 200) * 100}%` }}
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

/** The garment with the slider values applied, redrawn live as a slider moves. */
function TweakPreview({ original, cut, tweaks }: { original: Blob; cut: Blob | null; tweaks: Tweaks }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [src, setSrc] = useState<ImageData | null>(null);
  useEffect(() => {
    let live = true;
    previewSource(original, cut).then((px) => live && setSrc(px)).catch(() => {});
    return () => {
      live = false;
    };
  }, [original, cut]);
  useEffect(() => {
    const c = ref.current;
    if (!c || !src) return;
    // Coalesce fast slider moves into one redraw per frame.
    const id = requestAnimationFrame(() => {
      c.width = src.width;
      c.height = src.height;
      const out = new ImageData(src.width, src.height);
      tweakPixels(src, out, tweaks);
      c.getContext('2d')!.putImageData(out, 0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, [src, tweaks]);
  return (
    <div className="tile" style={{ height: 240, marginBottom: 14, padding: 16 }}>
      <canvas ref={ref} role="img" aria-label="Preview of the adjusted picture" style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', display: src ? 'block' : 'none' }} />
    </div>
  );
}

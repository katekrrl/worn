import { get, type Reference } from '../lib/db';
import { useLive } from '../lib/hooks';
import { Photo, Strip } from './ui';

/** The palette and the look image chosen as references (either or both may be missing). */
export function useChosenRefs(paletteId?: string, lookId?: string) {
  const palette = useLive(() => (paletteId ? get('refs', paletteId) : Promise.resolve(undefined)), [paletteId]);
  const look = useLive(() => (lookId ? get('refs', lookId) : Promise.resolve(undefined)), [lookId]);
  return { palette, look };
}

/** "Navy study" · "Look: Reference 2" · or both. */
export function refLabel(palette?: Reference, look?: Reference): string {
  return [palette?.name, look && `Look: ${look.name}`].filter(Boolean).join(' · ');
}

/** Small preview: the look image, then the palette strip. */
export function RefPreview({ palette, look, height = 34 }: { palette?: Reference; look?: Reference; height?: number }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {look?.photoId && <Photo id={look.photoId} thumb style={{ height, width: (height * 3) / 4, borderRadius: 3, flex: 'none' }} />}
      {palette && <span style={{ width: 60, display: 'block' }}><Strip colors={palette.colors.slice(0, 3)} height={height} /></span>}
    </span>
  );
}

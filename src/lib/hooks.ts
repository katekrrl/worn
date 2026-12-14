import { useEffect, useState } from 'react';
import { getBlob, onDbChange, thumbId } from './db';

/** Run an async query now and again whenever the database changes. */
export function useLive<T>(query: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    let alive = true;
    const run = () => query().then((v) => alive && setValue(v));
    run();
    const off = onDbChange(run);
    return () => {
      alive = false;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

// Thumbnails are small and shown everywhere, so their object URLs are kept for the session.
const thumbCache = new Map<string, Promise<string | null>>();

function loadUrl(id: string): Promise<string | null> {
  return getBlob(id).then((b) => (b ? URL.createObjectURL(b) : null));
}

/** Object URL for a stored image. `thumb` uses the small copy (falls back to full size). */
export function useImage(id: string | undefined, thumb = false): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) {
      setUrl(null);
      return;
    }
    let alive = true;
    if (thumb) {
      const key = thumbId(id);
      let p = thumbCache.get(key);
      if (!p) {
        p = loadUrl(key).then((u) => u ?? loadUrl(id));
        thumbCache.set(key, p);
      }
      p.then((u) => alive && setUrl(u));
      return () => {
        alive = false;
      };
    }
    let made: string | null = null;
    loadUrl(id).then((u) => {
      made = u;
      if (alive) setUrl(u);
      else if (u) URL.revokeObjectURL(u);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, thumb]);
  return url;
}

/** URL for an in-memory blob (e.g. a photo being edited, not yet saved). */
export function useBlobUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

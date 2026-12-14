/** Backup: everything (records + photos) in one .zip, and restore from it. */
import { zip, unzip, strToU8, strFromU8 } from 'fflate';
import { db, notifyChange } from './db';

const STORES = ['looks', 'items', 'refs', 'plans'] as const;

export async function exportBackup(): Promise<Blob> {
  const d = await db();
  const data: Record<string, unknown> = { app: 'worn', version: 1, exportedAt: new Date().toISOString() };
  for (const s of STORES) data[s] = await d.getAll(s);
  const files: Record<string, Uint8Array> = { 'data.json': strToU8(JSON.stringify(data)) };
  for (const b of await d.getAll('blobs')) {
    files[`blobs/${b.id}`] = new Uint8Array(await b.blob.arrayBuffer());
    data[`type:${b.id}`] = b.blob.type;
  }
  files['data.json'] = strToU8(JSON.stringify(data));
  const out = await new Promise<Uint8Array>((res, rej) => zip(files, { level: 0 }, (e, z) => (e ? rej(e) : res(z))));
  return new Blob([out as BlobPart], { type: 'application/zip' });
}

/** Replace all data with the backup's contents. */
export async function importBackup(file: Blob): Promise<{ looks: number; items: number }> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const files = await new Promise<Record<string, Uint8Array>>((res, rej) => unzip(buf, (e, f) => (e ? rej(e) : res(f))));
  if (!files['data.json']) throw new Error('This file is not a Worn backup.');
  const data = JSON.parse(strFromU8(files['data.json']));
  // 'wardrobe' was the app's working name.
  if (data.app !== 'worn' && data.app !== 'wardrobe') throw new Error('This file is not a Worn backup.');
  const d = await db();
  const tx = d.transaction(['looks', 'items', 'refs', 'plans', 'blobs'], 'readwrite');
  for (const s of [...STORES, 'blobs'] as const) await tx.objectStore(s).clear();
  for (const s of STORES) for (const rec of data[s] ?? []) await tx.objectStore(s).put(rec);
  for (const [name, bytes] of Object.entries(files)) {
    if (!name.startsWith('blobs/')) continue;
    const id = name.slice(6);
    await tx.objectStore('blobs').put({ id, blob: new Blob([bytes as BlobPart], { type: data[`type:${id}`] || '' }) });
  }
  await tx.done;
  notifyChange();
  return { looks: (data.looks ?? []).length, items: (data.items ?? []).length };
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Share sheet on phones (save to Files, AirDrop…), download elsewhere. */
export async function saveBackup(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: 'application/zip' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Worn backup' });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  download(blob, filename);
}

/**
 * Preview build only (vite --mode preview): runs the app inside a hosted page
 * where browser storage may be unavailable, and fills it with sample data.
 */
import { addDays, todayKey } from './lib/dates';
import { all, notifyChange, put, putBlob, thumbId, uid, type Item, type Look, type Plan, type Reference } from './lib/db';
import { outfitPalette } from './lib/colour';
import { pixelsOf, storePhoto } from './lib/image';
import { suggestTitle } from './lib/suggest';

/** Use the browser's IndexedDB where it works; otherwise an in-memory one. */
export async function ensureStorage(): Promise<void> {
  // Shown in a phone frame: no desktop scrollbars.
  document.documentElement.style.setProperty('scrollbar-width', 'none');
  const works = await new Promise<boolean>((resolve) => {
    try {
      const req = indexedDB.open('wardrobe-probe');
      req.onsuccess = () => { req.result.close(); resolve(true); };
      req.onerror = () => resolve(false);
      setTimeout(() => resolve(false), 1500);
    } catch {
      resolve(false);
    }
  });
  if (works) return;
  const fake = await import('fake-indexeddb');
  const globals: Record<string, unknown> = {
    indexedDB: fake.indexedDB, IDBKeyRange: fake.IDBKeyRange, IDBRequest: fake.IDBRequest,
    IDBOpenDBRequest: fake.IDBOpenDBRequest, IDBDatabase: fake.IDBDatabase, IDBTransaction: fake.IDBTransaction,
    IDBObjectStore: fake.IDBObjectStore, IDBIndex: fake.IDBIndex, IDBCursor: fake.IDBCursor,
    IDBCursorWithValue: fake.IDBCursorWithValue, IDBVersionChangeEvent: fake.IDBVersionChangeEvent,
  };
  for (const [k, v] of Object.entries(globals)) Object.defineProperty(window, k, { value: v, configurable: true, writable: true });
}

const fetchBlob = async (name: string) => (await fetch(new URL(`./sample/${name}`, document.baseURI))).blob();

// [days ago, time, image, rating, mood, tags]
const LOOKS: [number, string, number, number, number, string[]][] = [
  [0, '08:40', 9, 4, 1, ['Calm', 'Focused']],
  [0, '19:15', 6, 5, 2, ['Confident']],
  [1, '09:05', 1, 4, 1, ['Grounded']],
  [2, '08:50', 4, 3, 0, ['Tired']],
  [3, '10:20', 5, 5, 3, ['Inspired', 'Playful']],
  [5, '09:00', 3, 3, -1, ['Anxious']],
  [6, '18:30', 2, 4, 2, ['Relaxed']],
  [8, '08:45', 7, 4, 1, ['Focused']],
  [10, '09:30', 8, 2, -2, ['Low', 'Tired']],
  [12, '09:10', 1, 5, 2, ['Confident', 'Calm']],
  [15, '08:55', 3, 4, 1, ['Grounded']],
  [19, '20:00', 6, 5, 3, ['Playful']],
  [23, '09:20', 4, 3, 0, ['Calm']],
  [27, '08:40', 9, 4, 1, ['Relaxed']],
];

// [file number, type, status, name, notes]
const ITEMS: [number, Item['type'], Item['status'], string, string][] = [
  [1, 'Coat', 'owned', 'Camel coat', ''],
  [2, 'Knit', 'owned', 'Navy rib knit', 'Merino, hand wash'],
  [3, 'Top', 'owned', 'Ecru shirt', ''],
  [4, 'Bottoms', 'owned', 'Charcoal trousers', ''],
  [5, 'Shoes', 'owned', 'Oxblood loafers', ''],
  [6, 'Bag', 'wish', 'Cognac tote', 'https://shop.example.com/cognac-tote'],
  [7, 'Skirt', 'wish', 'Grey pleated skirt', ''],
];

/** Fill an empty preview with sample looks, items, references and a plan. */
export async function seedSample(): Promise<void> {
  if ((await all('looks')).length || (await all('items')).length) return;
  const today = todayKey();

  const refs: Reference[] = [
    { id: uid(), name: 'Winter neutrals', colors: ['#2B2A28', '#C9B79A', '#E8E1D4', '#6E2E2A'], createdAt: Date.now() },
    { id: uid(), name: 'Evening, Rothko', colors: ['#5A1F1D', '#A3412F', '#D9A35B', '#1E1B1A'], createdAt: Date.now() - 1 },
  ];
  for (const r of refs) await put('refs', r);

  // Looks first, so Today and Calendar fill straight away; clothes are tagged afterwards.
  const looks: Look[] = [];
  const photos = new Map<number, { id: string; palette: Look['palette'] }>();
  for (const [i, [ago, time, img, rating, mood, tags]] of LOOKS.entries()) {
    if (!photos.has(img)) {
      const blob = await fetchBlob(`look-${img}.jpg`);
      photos.set(img, { id: await storePhoto(blob), palette: outfitPalette(await pixelsOf(blob)) });
    }
    const { id: photoId, palette } = photos.get(img)!;
    const look: Look = {
      id: uid(), date: addDays(today, -ago), time, createdAt: Date.now() - ago * 864e5, photoId, palette, rating, mood, tags, itemIds: [],
      title: suggestTitle(time, palette), ...(i === 4 ? { referenceId: refs[0].id } : {}),
    };
    await put('looks', look);
    looks.push(look);
  }

  // Studio images were made from item-N.jpg and item-N-cut.png by the app's own studio()
  // ahead of time, so the preview opens quickly.
  const colours = (await (await fetchBlob('items.json')).text().then(JSON.parse)) as Record<string, Item['colour']>;
  const items: Item[] = [];
  for (const [n, type, status, name, notes] of ITEMS) {
    const [orig, cut, studioImage, thumb] = await Promise.all(
      [`item-${n}.jpg`, `item-${n}-cut.png`, `item-${n}-studio.png`, `item-${n}-studio-t.png`].map(fetchBlob),
    );
    const photoId = await putBlob(studioImage);
    await putBlob(thumb, thumbId(photoId));
    const item: Item = {
      id: uid(), type, name, status, notes, colour: colours[n], createdAt: Date.now() - n * 1000,
      photoId, cutoutId: await putBlob(cut), originalId: await putBlob(orig),
      ...(status === 'owned' ? { ownedSince: addDays(today, -40 - n * 9) } : { wishedSince: addDays(today, -n * 3) }),
    };
    await put('items', item);
    items.push(item);
  }

  const byName = (n: string) => items.find((i) => i.name === n)!.id;
  const worn: [number, string[]][] = [
    [2, [byName('Camel coat'), byName('Ecru shirt'), byName('Charcoal trousers'), byName('Oxblood loafers')]],
    [0, [byName('Ecru shirt'), byName('Charcoal trousers')]],
  ];
  for (const [i, itemIds] of worn) {
    const look = looks[i];
    await put('looks', { ...look, itemIds, title: suggestTitle(look.time, look.palette, items.filter((it) => itemIds.includes(it.id))) });
  }

  const plan: Plan = {
    id: uid(), date: addDays(today, 1), createdAt: Date.now(), referenceId: refs[0].id,
    itemIds: [byName('Navy rib knit'), byName('Charcoal trousers'), byName('Oxblood loafers')],
    layout: {},
  };
  [{ x: 0.06, y: 0.04, w: 0.46 }, { x: 0.52, y: 0.06, w: 0.38 }, { x: 0.3, y: 0.6, w: 0.34 }].forEach((s, k) => (plan.layout[plan.itemIds[k]] = s));
  await put('plans', plan);
  notifyChange();
}

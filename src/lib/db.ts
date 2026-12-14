import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

/** One colour of a palette. `share` is 0–100. */
export type Swatch = { hex: string; name: string; share: number };

export type Look = {
  id: string;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** Local time, HH:MM. */
  time: string;
  createdAt: number;
  photoId: string;
  title: string;
  /** 1–5: how I felt about the look. */
  rating: number;
  /** -3…+3: how I felt in general. */
  mood: number;
  tags: string[];
  palette: Swatch[];
  itemIds: string[];
  /** Palette this look draws from (a reference). */
  referenceId?: string;
  /** Look image this look draws from (a reference with a photo); independent of the palette. */
  lookRefId?: string;
};

export const ITEM_TYPES = [
  'Coat', 'Jacket', 'Knit', 'Top', 'Bottoms', 'Dress', 'Skirt', 'Shoes', 'Bag', 'Accessory',
] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/** Category chips: Wardrobe filters by them, and the Planner tray uses the same list. */
export const TYPE_GROUPS: { label: string; types: ItemType[] | null }[] = [
  { label: 'All', types: null },
  { label: 'Outerwear', types: ['Coat', 'Jacket'] },
  { label: 'Knit', types: ['Knit'] },
  { label: 'Tops', types: ['Top'] },
  { label: 'Bottoms', types: ['Bottoms', 'Skirt'] },
  { label: 'Dresses', types: ['Dress'] },
  { label: 'Shoes', types: ['Shoes'] },
  { label: 'Bags', types: ['Bag'] },
  { label: 'Accessories', types: ['Accessory'] },
];

export type Item = {
  id: string;
  type: ItemType;
  name: string;
  status: 'owned' | 'wish';
  /** Studio image: flat-presented cutout on a transparent background. */
  photoId: string;
  /** Plain background-removed cutout, kept for re-processing. */
  cutoutId?: string;
  /** The photo as uploaded. */
  originalId: string;
  /** Main colour: the first of `colours`. */
  colour: { hex: string; name: string };
  /** All colours of the item, most important first (up to 4). Missing on older items: use `itemColours`. */
  colours?: { hex: string; name: string }[];
  notes: string;
  createdAt: number;
  /** YYYY-MM-DD */
  ownedSince?: string;
  /** YYYY-MM-DD */
  wishedSince?: string;
};

/** All colours of an item; older items only have the single `colour`. */
export function coloursOf(item: Item): { hex: string; name: string }[] {
  return item.colours?.length ? item.colours : [item.colour];
}

export type Reference = {
  id: string;
  name: string;
  /** Up to 4 hex colours, most important first. */
  colors: string[];
  /** Optional saved look image. */
  photoId?: string;
  createdAt: number;
};

export type PlanSpot = { x: number; y: number; w: number };

export type Plan = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  itemIds: string[];
  /** Position on the board, as fractions of the board size. */
  layout: Record<string, PlanSpot>;
  /** Palette, and look image, this outfit draws from (both references; either may be missing). */
  referenceId?: string;
  lookRefId?: string;
  createdAt: number;
};

type StoredBlob = { id: string; blob: Blob };

interface WardrobeDB extends DBSchema {
  looks: { key: string; value: Look; indexes: { date: string } };
  items: { key: string; value: Item };
  refs: { key: string; value: Reference };
  plans: { key: string; value: Plan; indexes: { date: string } };
  blobs: { key: string; value: StoredBlob };
}

export type StoreName = 'looks' | 'items' | 'refs' | 'plans';

let dbPromise: Promise<IDBPDatabase<WardrobeDB>> | null = null;

export function db(): Promise<IDBPDatabase<WardrobeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<WardrobeDB>('wardrobe', 1, {
      upgrade(d) {
        d.createObjectStore('looks', { keyPath: 'id' }).createIndex('date', 'date');
        d.createObjectStore('items', { keyPath: 'id' });
        d.createObjectStore('refs', { keyPath: 'id' });
        d.createObjectStore('plans', { keyPath: 'id' }).createIndex('date', 'date');
        d.createObjectStore('blobs', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

/** For tests: forget the open connection. */
export function resetDbForTests() {
  dbPromise = null;
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ---- change notification: screens re-query when data changes ----

const listeners = new Set<() => void>();
export function onDbChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function notifyChange() {
  listeners.forEach((fn) => fn());
}

// ---- generic access ----

export async function all<S extends StoreName>(store: S): Promise<WardrobeDB[S]['value'][]> {
  return (await db()).getAll(store);
}

export async function get<S extends StoreName>(store: S, id: string): Promise<WardrobeDB[S]['value'] | undefined> {
  return (await db()).get(store, id);
}

export async function put<S extends StoreName>(store: S, value: WardrobeDB[S]['value']): Promise<void> {
  await (await db()).put(store, value);
  notifyChange();
}

export async function remove(store: StoreName, id: string): Promise<void> {
  await (await db()).delete(store, id);
  notifyChange();
}

export async function looksOn(date: string): Promise<Look[]> {
  const list = await (await db()).getAllFromIndex('looks', 'date', date);
  return list.sort((a, b) => a.time.localeCompare(b.time) || a.createdAt - b.createdAt);
}

export async function plansOn(date: string): Promise<Plan[]> {
  return (await db()).getAllFromIndex('plans', 'date', date);
}

// ---- blobs ----

export async function putBlob(blob: Blob, id = uid()): Promise<string> {
  await (await db()).put('blobs', { id, blob });
  return id;
}

export async function getBlob(id: string): Promise<Blob | undefined> {
  return (await (await db()).get('blobs', id))?.blob;
}

export async function deleteBlobs(ids: (string | undefined)[]): Promise<void> {
  const d = await db();
  const tx = d.transaction('blobs', 'readwrite');
  await Promise.all(ids.filter(Boolean).map((id) => tx.store.delete(id as string)));
  await tx.done;
}

/** Thumbnails are stored next to the full image under `<id>_t`. */
export const thumbId = (id: string) => id + '_t';

// ---- deletes that also clean up references to the record ----

export async function deleteLook(look: Look) {
  await remove('looks', look.id);
  await deleteBlobs([look.photoId, thumbId(look.photoId)]);
}

export async function deleteItem(item: Item) {
  const d = await db();
  await d.delete('items', item.id);
  for (const look of await d.getAll('looks')) {
    if (look.itemIds.includes(item.id)) {
      await d.put('looks', { ...look, itemIds: look.itemIds.filter((x) => x !== item.id) });
    }
  }
  for (const plan of await d.getAll('plans')) {
    if (plan.itemIds.includes(item.id)) {
      const layout = { ...plan.layout };
      delete layout[item.id];
      await d.put('plans', { ...plan, itemIds: plan.itemIds.filter((x) => x !== item.id), layout });
    }
  }
  await deleteBlobs([
    item.photoId, thumbId(item.photoId), item.cutoutId, item.originalId,
  ]);
  notifyChange();
}

export async function deleteReference(ref: Reference) {
  const d = await db();
  await d.delete('refs', ref.id);
  const clear = <T extends { referenceId?: string; lookRefId?: string }>(x: T): T => ({
    ...x,
    referenceId: x.referenceId === ref.id ? undefined : x.referenceId,
    lookRefId: x.lookRefId === ref.id ? undefined : x.lookRefId,
  });
  for (const look of await d.getAll('looks')) {
    if (look.referenceId === ref.id || look.lookRefId === ref.id) await d.put('looks', clear(look));
  }
  for (const plan of await d.getAll('plans')) {
    if (plan.referenceId === ref.id || plan.lookRefId === ref.id) await d.put('plans', clear(plan));
  }
  if (ref.photoId) await deleteBlobs([ref.photoId, thumbId(ref.photoId)]);
  notifyChange();
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

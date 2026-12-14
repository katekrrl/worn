import { STATE_TAGS } from './suggest';

/**
 * The state-of-mind suggestions can change over time, so people can add their own.
 * Custom tags are kept on this phone only.
 */
const KEY = 'worn.customTags';
const MAX = 20;

export function customTags(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Adds a tag unless it is empty, already listed or the list is full. Returns the custom list. */
export function addCustomTag(name: string): string[] {
  const t = name.trim().replace(/\s+/g, ' ').slice(0, 24);
  const cur = customTags();
  if (!t || cur.includes(t) || STATE_TAGS.includes(t) || cur.length >= MAX) return cur;
  const next = [...cur, t];
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

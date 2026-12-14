/** Suggestions: outfit titles, item names, insights aggregation. */
import type { Item, Look, Swatch } from './db';
import { partOfDay } from './dates';

/** "Evening, navy and cognac" — or the main tagged item: "Morning, long wool coat". */
export function suggestTitle(time: string, palette: Swatch[], items: Item[] = []): string {
  const when = partOfDay(time);
  const main = items.find((i) => ['Coat', 'Jacket', 'Dress'].includes(i.type)) ?? items[0];
  if (main) return `${when}, ${main.name.split(',')[0].toLowerCase()}`;
  const names = [...new Set(palette.map((s) => s.name.toLowerCase()))].slice(0, 2);
  if (!names.length) return when;
  return `${when}, ${names.join(' and ')}`;
}

/** "Camel coat" from the detected colour and the chosen type. */
export function suggestItemName(type: string, colourName: string): string {
  const noun: Record<string, string> = {
    Coat: 'coat', Jacket: 'jacket', Knit: 'knit', Top: 'top', Bottoms: 'trousers',
    Dress: 'dress', Skirt: 'skirt', Shoes: 'shoes', Bag: 'bag', Accessory: 'accessory',
  };
  return `${colourName} ${noun[type] ?? type.toLowerCase()}`;
}

export type ColourStat = { name: string; hex: string; looks: number; weight: number };

/**
 * Colour statistics across looks, grouped by colour name.
 * `looks` = how many looks contain the colour; `weight` = summed share.
 * The swatch shown is the colour's most prominent appearance.
 */
export function colourStats(looks: Look[]): ColourStat[] {
  const map = new Map<string, ColourStat & { best: number }>();
  for (const look of looks) {
    const seen = new Set<string>();
    for (const s of look.palette) {
      const cur = map.get(s.name) ?? { name: s.name, hex: s.hex, looks: 0, weight: 0, best: 0 };
      if (!seen.has(s.name)) cur.looks++;
      seen.add(s.name);
      cur.weight += s.share;
      if (s.share > cur.best) { cur.best = s.share; cur.hex = s.hex; }
      map.set(s.name, cur);
    }
  }
  return [...map.values()].map(({ best: _b, ...rest }) => rest);
}

export const mostFrequent = (stats: ColourStat[], n = 6) =>
  [...stats].sort((a, b) => b.looks - a.looks || b.weight - a.weight).slice(0, n);

export const rarest = (stats: ColourStat[], n = 6) =>
  [...stats].sort((a, b) => a.looks - b.looks || a.weight - b.weight).slice(0, n);

/** Top colours in a subset of looks, e.g. the ones that felt best. */
export function topColours(looks: Look[], n = 3): string[] {
  return mostFrequent(colourStats(looks), n).map((s) => s.hex);
}

/** Items most often worn together with `itemId`. */
export function pairsWith(itemId: string, looks: Look[], n = 4): string[] {
  const count = new Map<string, number>();
  for (const l of looks) {
    if (!l.itemIds.includes(itemId)) continue;
    for (const other of l.itemIds) if (other !== itemId) count.set(other, (count.get(other) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => id);
}

export const MOOD_WORDS: Record<string, string> = {
  '-3': 'VERY LOW', '-2': 'LOW', '-1': 'SLIGHTLY LOW', '0': 'NEUTRAL', '1': 'SLIGHTLY GOOD', '2': 'GOOD', '3': 'GREAT',
};

export const STATE_TAGS = ['Calm', 'Confident', 'Playful', 'Tired', 'Anxious', 'Inspired', 'Low', 'Grounded', 'Focused', 'Relaxed'];

export const signed = (n: number) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');

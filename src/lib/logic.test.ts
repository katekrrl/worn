import { describe, expect, it } from 'vitest';
import { colourName, deltaE, hexToRgb, outfitPalette, personPalette, rgbToHex, rgbToLab, labToRgb, shortName, toSwatches, type Pixels } from './colour';
import { alphaBounds, lightCorrection, studioPlacement, STUDIO_W, STUDIO_H } from './studio';
import { isoWeek, periodRange, partOfDay, fromKey, addDays, weekdayIndex } from './dates';
import { colourStats, mostFrequent, rarest, suggestTitle, suggestItemName, pairsWith } from './suggest';
import type { Item, Look } from './db';

/** A w×h image filled with `bg`, with a centred rectangle of each colour stacked vertically. */
function figure(w: number, h: number, bg: string, bands: [string, number][]): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  const [br, bgc, bb] = hexToRgb(bg);
  const total = bands.reduce((s, b) => s + b[1], 0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c = [br, bgc, bb];
      const inFigure = x > w * 0.3 && x < w * 0.7 && y > h * 0.1 && y < h * 0.9;
      if (inFigure) {
        let t = ((y - h * 0.1) / (h * 0.8)) * total;
        for (const [hex, share] of bands) {
          if (t < share) { c = hexToRgb(hex); break; }
          t -= share;
        }
      }
      const i = (y * w + x) * 4;
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

describe('colour', () => {
  it('round-trips sRGB through Lab', () => {
    for (const hex of ['#1C1C1C', '#CFC6B8', '#6E2E2A', '#2E3440', '#F1EEE8']) {
      expect(rgbToHex(labToRgb(rgbToLab(hexToRgb(hex))))).toBe(hex);
    }
  });

  it('names fashion colours', () => {
    expect(colourName('#1C1C1C')).toBe('Ink');
    expect(colourName('#CFC6B8')).toBe('Oat');
    expect(colourName('#6E2E2A')).toBe('Oxblood');
    expect(colourName('#9C6B3F')).toBe('Cognac');
    expect(colourName('#2E3440')).toBe('Deep navy');
  });

  it('shortens long names', () => {
    expect(shortName('Ink')).toBe('INK');
    expect(shortName('Oxblood')).toBe('OXBL.');
    expect(shortName('Camel')).toBe('CAMEL');
  });

  it('makes shares that add up to 100', () => {
    const s = toSwatches([{ lab: [20, 0, 0], weight: 0.333 }, { lab: [80, 0, 0], weight: 0.333 }, { lab: [50, 30, 20], weight: 0.334 }], 3);
    expect(s.reduce((a, b) => a + b.share, 0)).toBe(100);
  });

  it('finds the outfit colours and ignores the backdrop', () => {
    const px = figure(120, 160, '#D8D2C6', [['#1C1C1C', 5], ['#CFC6B8', 3], ['#6E2E2A', 2]]);
    const p = outfitPalette(px);
    expect(p).toHaveLength(3);
    const names = p.map((s) => s.name);
    expect(names).toContain('Ink');
    expect(names).toContain('Oxblood');
    expect(p[0].name).toBe('Ink');
    // the beige wall must not take the top spot
    expect(deltaE(rgbToLab(hexToRgb(p[0].hex)), rgbToLab(hexToRgb('#D8D2C6')))).toBeGreaterThan(30);
  });
});

describe('person palette', () => {
  /** A cut-out figure on transparency: a narrow skin-toned head, then wide bands of clothes, then skin-toned hands. */
  function person(bands: [string, number][]): Pixels {
    const w = 100, h = 200;
    const data = new Uint8ClampedArray(w * h * 4);
    const paint = (x0: number, x1: number, y0: number, y1: number, hex: string) => {
      const [r, g, b] = hexToRgb(hex);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
    };
    paint(42, 58, 0, 26, '#C99A7E'); // head
    let y = 26;
    const total = bands.reduce((s, b) => s + b[1], 0);
    for (const [hex, share] of bands) { const hh = Math.round((share / total) * 170); paint(20, 80, y, y + hh, hex); y += hh; }
    paint(10, 20, 120, 130, '#C99A7E'); // a hand
    return { width: w, height: h, data };
  }

  it('reads only the clothes: no head, no small skin areas', () => {
    const p = personPalette(person([['#4A4A4C', 5], ['#141414', 4], ['#C9A227', 1]]));
    const skin = rgbToLab(hexToRgb('#C99A7E'));
    expect(p.every((s) => deltaE(rgbToLab(hexToRgb(s.hex)), skin) > 10)).toBe(true);
    expect(p[0].name).not.toBe('');
    expect(p.reduce((a, s) => a + s.share, 0)).toBe(100);
    expect(deltaE(rgbToLab(hexToRgb(p[0].hex)), rgbToLab(hexToRgb('#4A4A4C')))).toBeLessThan(6);
  });

  it('keeps a large camel garment even though it is skin-toned', () => {
    const p = personPalette(person([['#B08A62', 6], ['#141414', 4]]));
    expect(p.some((s) => deltaE(rgbToLab(hexToRgb(s.hex)), rgbToLab(hexToRgb('#B08A62'))) < 6)).toBe(true);
  });

  it('is empty when nothing is opaque', () => {
    expect(personPalette({ width: 4, height: 4, data: new Uint8ClampedArray(64) })).toEqual([]);
  });
});

describe('studio', () => {
  it('finds the bounding box of opaque pixels', () => {
    const w = 10, h = 8;
    const data = new Uint8ClampedArray(w * h * 4);
    for (const [x, y] of [[2, 1], [6, 5], [4, 3]]) data[(y * w + x) * 4 + 3] = 255;
    expect(alphaBounds({ width: w, height: h, data })).toEqual({ x: 2, y: 1, w: 5, h: 5 });
    expect(alphaBounds({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })).toBeNull();
  });

  it('places every item at the same scale inside the studio frame', () => {
    const tall = studioPlacement(300, 900);
    const wide = studioPlacement(900, 300);
    expect(tall.h).toBeCloseTo(STUDIO_H * 0.8);
    expect(wide.w).toBeCloseTo(STUDIO_W * 0.8);
    expect(tall.x + tall.w / 2).toBeCloseTo(STUDIO_W / 2);
  });

  it('keeps light correction gentle and skips white balance on coloured backdrops', () => {
    const w = 20, h = 20;
    const make = (hex: string) => {
      const [r, g, b] = hexToRgb(hex);
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) { data[i * 4] = r; data[i * 4 + 1] = g; data[i * 4 + 2] = b; data[i * 4 + 3] = 255; }
      return { width: w, height: h, data };
    };
    const emptyMask = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    const grey = lightCorrection(make('#9A9A9A'), emptyMask);
    expect(grey[0]).toBeCloseTo(grey[2]);
    expect(grey[0]).toBeGreaterThan(1);
    expect(grey[0]).toBeLessThanOrEqual(1.22);
    const red = lightCorrection(make('#B03020'), emptyMask);
    expect(red[0]).toBeCloseTo(red[1]);
  });
});

describe('dates', () => {
  it('computes ISO weeks', () => {
    expect(isoWeek(fromKey('2026-12-12'))).toBe(50);
    expect(isoWeek(fromKey('2026-12-31'))).toBe(53);
    expect(isoWeek(fromKey('2027-01-04'))).toBe(1);
  });
  it('knows weekdays and adds days across months', () => {
    expect(weekdayIndex(fromKey('2026-12-12'))).toBe(5);
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });
  it('builds period ranges, including winter across the new year', () => {
    expect(periodRange('MONTH', fromKey('2026-02-10'))).toMatchObject({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('SEASON', fromKey('2027-01-15'))).toMatchObject({ from: '2026-12-01', to: '2027-02-28', label: 'WINTER 27' });
    expect(periodRange('SEASON', fromKey('2026-12-12'))).toMatchObject({ from: '2026-12-01', to: '2027-02-28' });
    expect(periodRange('YEAR', fromKey('2026-06-01'))).toMatchObject({ from: '2026-01-01', to: '2026-12-31' });
  });
  it('names the part of day', () => {
    expect(partOfDay('09:40')).toBe('Morning');
    expect(partOfDay('19:15')).toBe('Evening');
  });
});

const look = (id: string, palette: [string, string, number][], itemIds: string[] = [], extra: Partial<Look> = {}): Look => ({
  id, date: '2026-12-12', time: '10:00', createdAt: 0, photoId: 'p', title: '', rating: 3, mood: 0, tags: [],
  palette: palette.map(([hex, name, share]) => ({ hex, name, share })), itemIds, ...extra,
});

describe('suggestions', () => {
  it('suggests titles from colours, or from the main tagged item', () => {
    expect(suggestTitle('21:04', [{ hex: '#2E3440', name: 'Deep navy', share: 48 }, { hex: '#9C6B3F', name: 'Cognac', share: 15 }]))
      .toBe('Evening, deep navy and cognac');
    const coat = { type: 'Coat', name: 'Long wool coat, ink' } as Item;
    expect(suggestTitle('09:40', [], [coat])).toBe('Morning, long wool coat');
  });

  it('suggests item names', () => {
    expect(suggestItemName('Coat', 'Camel')).toBe('Camel coat');
    expect(suggestItemName('Bottoms', 'Charcoal')).toBe('Charcoal trousers');
  });

  it('counts colours per look and ranks them', () => {
    const looks = [
      look('a', [['#1C1C1C', 'Ink', 60], ['#CFC6B8', 'Oat', 40]]),
      look('b', [['#1C1C1C', 'Ink', 50], ['#6E2E2A', 'Oxblood', 50]]),
      look('c', [['#202020', 'Ink', 100]]),
    ];
    const stats = colourStats(looks);
    expect(stats.find((s) => s.name === 'Ink')).toMatchObject({ looks: 3, weight: 210, hex: '#202020' });
    expect(mostFrequent(stats)[0].name).toBe('Ink');
    expect(rarest(stats)[0].name).toBe('Oat');
  });

  it('finds what an item is worn with', () => {
    const looks = [look('a', [], ['coat', 'knit', 'shoes']), look('b', [], ['coat', 'knit']), look('c', [], ['knit', 'skirt'])];
    expect(pairsWith('coat', looks)).toEqual(['knit', 'shoes']);
  });
});

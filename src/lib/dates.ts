/** Local-time date helpers. Dates are stored as YYYY-MM-DD strings. */

export const pad = (n: number) => String(n).padStart(2, '0');

export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const todayKey = () => toKey(new Date());

export function nowTime(): string {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function addDays(key: string, n: number): string {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
export const WD_SHORT = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
export const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** 0 = Monday … 6 = Sunday */
export function weekdayIndex(d: Date): number {
  return (d.getDay() + 6) % 7;
}

export function dayOfYear(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 1);
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - start.getTime()) / 86400000) + 1;
}

/** ISO-8601 week number. */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** "12.12" */
export function dayMonth(key: string): string {
  const [, m, d] = key.split('-');
  return `${d}.${m}`;
}

/** "12.12.2026" */
export function fullDate(key: string): string {
  const [y, m, d] = key.split('-');
  return `${d}.${m}.${y}`;
}

export type Period = 'MONTH' | 'SEASON' | 'YEAR';

/** Inclusive date-key range for the period containing `ref`. Seasons: DJF, MAM, JJA, SON. */
export function periodRange(period: Period, ref: Date): { from: string; to: string; label: string } {
  const y = ref.getFullYear();
  const m = ref.getMonth();
  if (period === 'MONTH') {
    const last = new Date(y, m + 1, 0).getDate();
    return { from: toKey(new Date(y, m, 1)), to: toKey(new Date(y, m, last)), label: `${MONTHS[m]} ${y}` };
  }
  if (period === 'YEAR') {
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y) };
  }
  const seasons = [
    { name: 'WINTER', start: 11 }, { name: 'SPRING', start: 2 }, { name: 'SUMMER', start: 5 }, { name: 'AUTUMN', start: 8 },
  ];
  const s = m === 11 || m < 2 ? seasons[0] : m < 5 ? seasons[1] : m < 8 ? seasons[2] : seasons[3];
  const startYear = s.start === 11 && m < 2 ? y - 1 : y;
  const start = new Date(startYear, s.start, 1);
  const end = new Date(startYear, s.start + 3, 0);
  return { from: toKey(start), to: toKey(end), label: `${s.name} ${String(end.getFullYear()).slice(2)}` };
}

export function partOfDay(time: string): string {
  const h = Number(time.slice(0, 2));
  if (h < 11) return 'Morning';
  if (h < 14) return 'Midday';
  if (h < 18) return 'Afternoon';
  if (h < 22) return 'Evening';
  return 'Night';
}

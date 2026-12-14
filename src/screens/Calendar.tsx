import { useState } from 'react';
import { all, type Look, type Plan } from '../lib/db';
import { useLive } from '../lib/hooks';
import { MONTHS, WEEKDAYS, isoWeek, pad, toKey, todayKey, weekdayIndex, fromKey } from '../lib/dates';
import { Icon, Strip, TabBar } from '../components/ui';
import { signed } from '../lib/suggest';

export function Calendar() {
  const today = todayKey();
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [sel, setSel] = useState(today);
  const looks = useLive(() => all('looks'), []) ?? [];
  const plans = useLive(() => all('plans'), []) ?? [];

  const byDay = new Map<string, Look[]>();
  for (const l of looks) byDay.set(l.date, [...(byDay.get(l.date) ?? []), l]);
  byDay.forEach((list) => list.sort((a, b) => a.time.localeCompare(b.time)));
  const planByDay = new Map<string, Plan>(plans.map((p) => [p.date, p]));

  const first = new Date(month.y, month.m, 1);
  const days = new Date(month.y, month.m + 1, 0).getDate();
  const lead = weekdayIndex(first);
  const cells: (string | null)[] = [...Array(lead).fill(null)];
  for (let d = 1; d <= days; d++) cells.push(toKey(new Date(month.y, month.m, d)));
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const prefix = `${month.y}-${pad(month.m + 1)}`;
  const loggedCount = [...byDay.keys()].filter((k) => k.startsWith(prefix)).length;
  const plannedCount = [...planByDay.keys()].filter((k) => k.startsWith(prefix)).length;

  const shift = (n: number) => setMonth(({ y, m }) => {
    const d = new Date(y, m + n, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  const selLooks = byDay.get(sel) ?? [];
  const selPlan = planByDay.get(sel);
  const selDate = fromKey(sel);
  const main = selLooks[0];
  const status = sel === today ? 'TODAY' : selLooks.length ? 'LOGGED' : selPlan ? 'PLANNED' : sel > today ? 'AHEAD' : 'EMPTY';
  // Today with nothing logged opens Log (as the text says); a day ahead opens the planner.
  const summaryHref = main ? `#/look/${main.id}` : selPlan ? `#/planner?date=${sel}` : sel === today ? '#/log?new=1' : sel > today ? `#/planner?date=${sel}` : undefined;
  const SelBlock = summaryHref ? 'a' : 'section';

  return (
    <div className="screen">
      <header className="page-header">
        <span>{month.y}</span>
        <span className="muted">{loggedCount} LOGGED · {plannedCount} PLANNED</span>
      </header>
      <div className="pad" style={{ paddingTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <h1 className="serif" style={{ margin: 0, fontSize: 96, lineHeight: 0.85, letterSpacing: '-0.02em' }}>{MONTHS[month.m]}</h1>
        <div style={{ display: 'flex', gap: 4, paddingBottom: 6 }}>
          <button aria-label="Previous month" onClick={() => shift(-1)} style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="back" /></button>
          <button aria-label="Next month" onClick={() => shift(1)} style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="next" /></button>
        </div>
      </div>

      <div className="pad" style={{ paddingTop: 22, display: 'grid', gridTemplateColumns: '22px repeat(7, minmax(0, 1fr))', gap: '0 4px', fontWeight: 400, fontSize: 10.5, letterSpacing: '0.1em', color: 'var(--muted)' }}>
        <span />
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((c, i) => <span key={i} style={{ textAlign: 'center' }}>{c}</span>)}
      </div>
      <div className="rule" style={{ margin: '8px 24px 0' }} />
      <div className="pad" style={{ display: 'flex', flexDirection: 'column' }}>
        {weeks.map((week, wi) => {
          const firstDay = week.find(Boolean)!;
          return (
            <div key={wi} style={{ display: 'grid', gridTemplateColumns: '22px repeat(7, minmax(0, 1fr))', gap: 4, padding: '6px 0', borderBottom: '0.5px solid var(--hair)' }}>
              <span style={{ fontWeight: 400, fontSize: 9.5, color: 'var(--muted)', paddingTop: 4 }}>{isoWeek(fromKey(firstDay))}</span>
              {week.map((key, i) => {
                if (!key) return <span key={i} />;
                const dl = byDay.get(key);
                const plan = planByDay.get(key);
                const palette = dl?.[0]?.palette ?? [];
                return (
                  <button
                    key={key}
                    onClick={() => setSel(key)}
                    aria-label={`${key}${dl ? ', logged' : plan ? ', planned' : ''}`}
                    aria-pressed={sel === key}
                    style={{ height: 50, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'stretch', padding: 3, border: `0.5px solid ${sel === key ? 'var(--line)' : 'transparent'}`, borderRadius: 5 }}
                  >
                    <span style={{ fontWeight: 400, fontSize: 10.5, textAlign: 'left' }} className={key === today ? 'underline' : undefined}>
                      {key.slice(8)}
                    </span>
                    {dl && <Strip colors={palette.map((s) => s.hex)} shares={palette.map((s) => s.share)} height={16} />}
                    {!dl && plan && (
                      <span style={{ height: 16, border: '0.5px dashed #9A958D', borderRadius: 3, fontWeight: 400, fontSize: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}>PLAN</span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* The whole selected-day block opens the look (or the planner). */}
      <SelBlock href={summaryHref} aria-label={summaryHref ? 'Open selected day' : undefined} className="pad" style={{ paddingTop: 18, display: 'grid', gridTemplateColumns: '1fr 120px', gap: 16, alignItems: 'end', color: 'inherit', textDecoration: 'none' }}>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
          <span className="label muted">{WEEKDAYS[weekdayIndex(selDate)]} · {status}</span>
          <span className="serif" style={{ fontSize: 46, lineHeight: 0.9 }}>{sel.slice(8)}.{sel.slice(5, 7)}</span>
          <span style={{ fontSize: 14, lineHeight: 1.35 }}>
            {main ? main.title + (selLooks.length > 1 ? ` · ${selLooks.length} looks` : '') : selPlan ? 'Planned look from your wardrobe' : sel === today ? 'Nothing logged yet' : sel > today ? 'Plan a look for this day' : 'Nothing logged'}
          </span>
          <span className="label">
            {main ? `LOOK ${main.rating}/5 · MOOD ${signed(main.mood)}` : selPlan ? `${selPlan.itemIds.length} ITEMS${refCount(selPlan) ? ` · ${refCount(selPlan)} REFERENCE${refCount(selPlan) > 1 ? 'S' : ''}` : ''}` : sel === today ? 'TAP TO LOG A LOOK' : ''}
          </span>
        </span>
        <span style={{ display: 'block' }}>
          {main ? <Strip colors={main.palette.map((s) => s.hex)} shares={main.palette.map((s) => s.share)} height={76} /> : <Strip colors={[]} height={76} />}
        </span>
      </SelBlock>
      <TabBar current="calendar" />
    </div>
  );
}

const refCount = (p: { referenceId?: string; lookRefId?: string }) => (p.referenceId ? 1 : 0) + (p.lookRefId ? 1 : 0);

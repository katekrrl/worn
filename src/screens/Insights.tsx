import { useState } from 'react';
import { all } from '../lib/db';
import { useLive } from '../lib/hooks';
import { periodRange, type Period } from '../lib/dates';
import { colourStats, mostFrequent, rarest, topColours } from '../lib/suggest';
import { Strip, TabBar } from '../components/ui';

export function Insights() {
  const [period, setPeriod] = useState<Period>('MONTH');
  const [view, setView] = useState<'freq' | 'rare'>('freq');
  const looks = useLive(() => all('looks'), []) ?? [];
  const range = periodRange(period, new Date());
  const inRange = looks.filter((l) => l.date >= range.from && l.date <= range.to);
  const stats = colourStats(inRange);
  const rows = view === 'freq' ? mostFrequent(stats) : rarest(stats);
  const max = Math.max(1, ...rows.map((r) => r.looks));

  const best = topColours(inRange.filter((l) => l.mood >= 2 || l.rating >= 5));
  const worst = topColours(inRange.filter((l) => l.rating <= 2 || l.mood <= -2));

  return (
    <div className="screen">
      <header className="pad" style={{ paddingTop: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <h1 className="serif" style={{ margin: 0, fontSize: 64, lineHeight: 0.9, letterSpacing: '-0.02em' }}>Palette</h1>
        <span className="label" style={{ paddingBottom: 6 }}>{range.label} · {inRange.length} {inRange.length === 1 ? 'LOOK' : 'LOOKS'}</span>
      </header>

      <div className="pad seg-row" style={{ marginTop: 12, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        {(['MONTH', 'SEASON', 'YEAR'] as Period[]).map((p) => (
          <button key={p} className="seg" aria-pressed={period === p} onClick={() => setPeriod(p)}>{p}</button>
        ))}
      </div>

      <div className="pad tabs" style={{ marginTop: 28 }}>
        <button aria-pressed={view === 'freq'} onClick={() => setView('freq')}>MOST FREQUENT</button>
        <button aria-pressed={view === 'rare'} onClick={() => setView('rare')}>RAREST</button>
      </div>

      <div className="pad" style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {rows.map((r) => (
          <div key={r.name} style={{ display: 'grid', gridTemplateColumns: '1fr 64px', gap: 10, alignItems: 'center', height: 28 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <span style={{ width: `${Math.round(24 + (r.looks / max) * 176)}px`, flex: 'none' }}><Strip colors={[r.hex]} height={28} /></span>
              <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{r.name}</span>
            </span>
            <span style={{ fontWeight: 400, fontSize: 10, textAlign: 'right', letterSpacing: '0.1em' }}>{r.looks}</span>
          </div>
        ))}
        {rows.length === 0 && <div className="empty">No looks logged in this period yet. Colours will gather here as you log.</div>}
      </div>

      <section className="pad" style={{ marginTop: 40 }}>
        <div className="label">LOOK × MOOD</div>
        <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="meta">YOU FEEL BEST IN</span>
            <Strip colors={best} height={36} gap={3} radius={4} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="meta">LOWEST RATED</span>
            <Strip colors={worst} height={36} gap={3} radius={4} />
          </div>
        </div>
      </section>

      <a href="#/backup" className="pad label muted" style={{ display: 'block', marginTop: 40, paddingTop: 12, paddingBottom: 12 }}>
        Backup &amp; restore ›
      </a>
      <TabBar current="insights" />
    </div>
  );
}

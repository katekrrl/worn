import { looksOn, all, type Look } from '../lib/db';
import { useLive } from '../lib/hooks';
import { todayKey, fromKey, WEEKDAYS, weekdayIndex, dayOfYear, dayMonth, addDays } from '../lib/dates';
import { HexLine, MoodScale, Photo, RatingBar, TabBar, swatchStrip } from '../components/ui';
import { MOOD_WORDS, signed } from '../lib/suggest';

export function Today() {
  const key = todayKey();
  const date = fromKey(key);
  const looks = useLive(() => looksOn(key), [key]) ?? [];
  const plans = useLive(() => all('plans'), []) ?? [];
  const tomorrowPlan = plans.find((p) => p.date === addDays(key, 1));
  const todayPlan = plans.find((p) => p.date === key);

  return (
    <div className="screen">
      <header className="pad" style={{ paddingTop: 50, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="nav-text" style={{ padding: '14px 0' }}>WORN</span>
        <a href="#/references" className="nav-text" style={{ padding: '14px 0' }}>References</a>
      </header>
      <section className="pad" style={{ paddingTop: 6, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <h1 className="serif" style={{ margin: 0, fontSize: 104, lineHeight: 0.85, letterSpacing: '-0.03em' }}>{dayMonth(key)}</h1>
        <div className="label" style={{ textAlign: 'right', fontSize: 11, lineHeight: 1.7 }}>
          {WEEKDAYS[weekdayIndex(date)]}
          <br />
          DAY {dayOfYear(date)}
          <br />
          {looks.length} {looks.length === 1 ? 'LOOK' : 'LOOKS'}
        </div>
      </section>
      <div className="rule" style={{ margin: '12px 24px 0' }} />

      {looks.map((look, i) => (
        <LookRow key={look.id} look={look} index={i} first={i === 0} />
      ))}

      {looks.length === 0 && (
        <div className="pad empty">
          Nothing logged today yet.
          <br />
          <a href="#/log?new=1" className="label underline" style={{ display: 'inline-block', marginTop: 14 }}>
            Log today’s look +
          </a>
        </div>
      )}

      {(todayPlan || tomorrowPlan) && (
        <a href={`#/planner?date=${(todayPlan ?? tomorrowPlan)!.date}`} className="pad" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 22 }}>
          <span className="label">{todayPlan ? 'PLANNED FOR TODAY' : 'PLANNED FOR TOMORROW'}</span>
          <span className="label muted">{(todayPlan ?? tomorrowPlan)!.itemIds.length} ITEMS ›</span>
        </a>
      )}
      <TabBar current="today" />
    </div>
  );
}

function LookRow({ look, index, first }: { look: Look; index: number; first: boolean }) {
  const href = `#/look/${look.id}`;
  return (
    <article className="pad" style={{ paddingTop: first ? 12 : 18, display: 'grid', gridTemplateColumns: '196px 1fr', gap: 16 }}>
      <a href={href} aria-label={`Open ${look.title}`}>
        <Photo id={look.photoId} thumb style={{ width: 196, aspectRatio: '3 / 4' }} label={'/' + String(index + 1).padStart(2, '0')} />
      </a>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        <div className="label" style={{ fontSize: 11 }}>{look.time}</div>
        <a href={href} style={{ fontSize: 17, lineHeight: 1.2 }}>{look.title}</a>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {swatchStrip(look.palette, 40)}
          <HexLine palette={look.palette} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="label muted" style={{ fontSize: 10 }}>LOOK {look.rating}/5</span>
          <RatingBar value={look.rating} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="label muted" style={{ fontSize: 10 }}>
            MOOD {signed(look.mood)} · {look.tags.length ? look.tags[0].toUpperCase() : MOOD_WORDS[String(look.mood)]}
          </span>
          <MoodScale value={look.mood} />
        </div>
      </div>
    </article>
  );
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Swatch } from '../lib/db';
import { useImage } from '../lib/hooks';
import { luminance } from '../lib/colour';

export function Icon({ name, size = 14, stroke = '#22201D' }: { name: 'back' | 'next' | 'plus' | 'close' | 'up' | 'down' | 'edit'; size?: number; stroke?: string }) {
  const d = {
    back: 'M9 2L4 7l5 5',
    next: 'M5 2l5 5-5 5',
    plus: 'M7 1v12M1 7h12',
    close: 'M2 2l10 10M12 2L2 12',
    up: 'M2 9l5-5 5 5',
    down: 'M2 5l5 5 5-5',
    edit: 'M9.5 2.5l2 2L5.2 10.8 2.5 11.5l.7-2.7z',
  }[name];
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
      <path d={d} fill="none" stroke={stroke} strokeWidth={0.8} />
    </svg>
  );
}

/**
 * Palette strip; widths follow the shares. A very light colour gets a faint edge.
 * With `gap`, each colour is its own rounded block with a small space between.
 */
export function Strip({ colors, height, shares, radius = 3, gap = 0 }: { colors: string[]; height: number; shares?: number[]; radius?: number; gap?: number }) {
  if (!colors.length) return <span className="strip" style={{ height, background: 'var(--slot)', borderRadius: radius }} />;
  if (gap) {
    return (
      <span style={{ display: 'flex', gap, height }}>
        {colors.map((c, i) => (
          <span key={i} style={{ flex: shares?.[i] ?? 1, background: c, borderRadius: radius }} />
        ))}
      </span>
    );
  }
  return (
    <span className="strip" style={{ height, borderRadius: radius }}>
      {colors.map((c, i) => (
        <span key={i} className={luminance(c) > 0.78 ? 'light-edge' : undefined} style={{ flex: shares?.[i] ?? 1, background: c }} />
      ))}
    </span>
  );
}

/**
 * Slider: a navy ball floating above a thin line. The line dips softly under the ball;
 * the dip deepens while dragging and eases back on release.
 * A transparent native range input on top does the work (touch, keyboard, screen readers).
 */
export function Slider({ value, min, max, step = 1, onChange, label }: {
  value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(300);
  const [active, setActive] = useState(false);
  const [dip, setDip] = useState(2);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Ease the dip towards its target every frame (a CSS transition cannot animate an SVG path on Safari).
  useEffect(() => {
    const target = active ? 6 : 2;
    let id = 0;
    const tick = () => {
      setDip((d) => {
        const next = d + (target - d) * 0.22;
        if (Math.abs(target - next) > 0.05) id = requestAnimationFrame(tick);
        return Math.abs(target - next) > 0.05 ? next : target;
      });
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active]);

  const R = 11; // ball radius
  const LINE = 44; // line position from the top
  const x = R + ((value - min) / (max - min)) * (w - 2 * R);
  const spread = 34;
  const a = Math.max(0, x - spread);
  const b = Math.min(w, x + spread);
  const path = `M0 ${LINE} L${a} ${LINE} C${x - spread / 2} ${LINE} ${x - spread / 3} ${LINE + dip} ${x} ${LINE + dip} C${x + spread / 3} ${LINE + dip} ${x + spread / 2} ${LINE} ${b} ${LINE} L${w} ${LINE}`;
  const end = () => setActive(false);
  return (
    <div ref={box} style={{ position: 'relative', height: 52 }}>
      <svg width={w} height={52} aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <path d={path} fill="none" stroke="var(--line)" strokeWidth={0.75} />
      </svg>
      <span aria-hidden="true" style={{ position: 'absolute', left: x - R, top: 22 - R, width: 2 * R, height: 2 * R, borderRadius: '50%', background: 'var(--navy)', transform: `translateY(${active ? -2 : 0}px)`, transition: 'transform 0.25s ease' }} />
      <input
        type="range"
        className="ghost-range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={() => setActive(true)}
        onPointerUp={end}
        onPointerCancel={end}
        onBlur={end}
      />
    </div>
  );
}

/** Default block weights for a palette without shares (references): the first colours are the main ones. */
const MOSAIC_WEIGHTS = [40, 25, 15, 20, 12];

/**
 * Palette mosaic: the two main colours on a 65% top row, the rest on a 35% bottom row,
 * widths by share, 3px gaps, 4px corners. `block` renders each colour (for tap-to-edit blocks).
 */
export function Mosaic({ colors, shares, style, block }: {
  colors: string[];
  shares?: number[];
  style?: React.CSSProperties;
  block?: (i: number, flex: number) => ReactNode;
}) {
  const weight = (i: number) => Math.max(1, shares?.[i] ?? MOSAIC_WEIGHTS[i] ?? 10);
  const cell = (i: number) =>
    block ? block(i, weight(i)) : <span key={i} style={{ flex: weight(i), minWidth: 0, background: colors[i], borderRadius: 4 }} />;
  const idx = colors.map((_, i) => i);
  const top = colors.length > 2 ? idx.slice(0, 2) : idx;
  const bottom = colors.length > 2 ? idx.slice(2) : [];
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 3, ...style }}>
      <span style={{ flex: 65, minHeight: 0, display: 'flex', gap: 3 }}>{top.map(cell)}</span>
      {bottom.length > 0 && <span style={{ flex: 35, minHeight: 0, display: 'flex', gap: 3 }}>{bottom.map(cell)}</span>}
    </span>
  );
}

export const swatchStrip = (p: Swatch[], height: number) => (
  <Strip colors={p.map((s) => s.hex)} shares={p.map((s) => s.share)} height={height} />
);

export function HexLine({ palette }: { palette: Swatch[] }) {
  return (
    <div className="hex-line">
      {palette.map((s) => (
        <span key={s.hex}>
          {s.hex.slice(1)} {s.share}
        </span>
      ))}
    </div>
  );
}

/** Stored photo, cropped to fill its box. */
export function Photo({ id, thumb, alt = '', label, style, className = '' }: { id?: string; thumb?: boolean; alt?: string; label?: string; style?: React.CSSProperties; className?: string }) {
  const url = useImage(id, thumb);
  return (
    <div className={'slot ' + className} style={style}>
      {url && <img src={url} alt={alt} />}
      {!url && label && <span className="slot-label">{label}</span>}
    </div>
  );
}

/** Item on its studio tile. */
export function ItemTile({ photoId, wish, style, children, thumb = true, alt = '' }: { photoId?: string; wish?: boolean; style?: React.CSSProperties; children?: ReactNode; thumb?: boolean; alt?: string }) {
  const url = useImage(photoId, thumb);
  return (
    <span className={'tile' + (wish ? ' wish' : '')} style={style}>
      {url && <img src={url} alt={alt} />}
      {children}
    </span>
  );
}

export function RatingBar({ value }: { value: number }) {
  return (
    <div style={{ display: 'flex', gap: 3 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} style={{ width: 20, height: 3, background: n <= value ? 'var(--ink)' : 'var(--hair)' }} />
      ))}
    </div>
  );
}

export function MoodScale({ value }: { value: number }) {
  const left = 50 + value * 15;
  return (
    <div style={{ position: 'relative', height: 9 }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 4, height: 0.5, background: 'var(--ink)' }} />
      <div style={{ position: 'absolute', left: '50%', top: 1, width: 0.5, height: 7, background: 'var(--ink)' }} />
      <div style={{ position: 'absolute', left: `calc(${left}% - 4.5px)`, top: 0, width: 9, height: 9, borderRadius: '50%', background: 'var(--ink)' }} />
    </div>
  );
}

export function TabBar({ current, plusHref = '#/log?new=1', onPlus, plusLabel }: { current: 'today' | 'calendar' | 'wardrobe' | 'insights' | null; plusHref?: string; onPlus?: () => void; plusLabel?: string }) {
  const tab = (key: typeof current, href: string, text: string) => (
    <a href={href} aria-current={current === key ? 'page' : undefined}>
      {text}
    </a>
  );
  const plusIcon = (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1v14M1 8h14" stroke="#FFFFFF" strokeWidth="1" />
    </svg>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {tab('today', '#/today', 'TODAY')}
      {tab('calendar', '#/calendar', 'CALENDAR')}
      {onPlus ? (
        <button type="button" onClick={onPlus} className="plus" aria-label={plusLabel ?? 'Add'}>
          {plusIcon}
        </button>
      ) : (
        <a href={plusHref} className="plus" aria-label={plusLabel ?? (plusHref.startsWith('#/log') ? 'Log an outfit' : plusHref.startsWith('#/planner') ? 'Create an outfit' : 'Add an item')}>
          {plusIcon}
        </a>
      )}
      {tab('wardrobe', '#/wardrobe', 'WARDROBE')}
      {tab('insights', '#/insights', 'INSIGHTS')}
    </nav>
  );
}

let locks = 0;
let lockedAt = 0;
/**
 * While an overlay (sheet, crop) is open, pin the page where it is. Safari on iPhone shows the
 * page below fixed layers, under its floating toolbar; a pinned page ends at the screen's bottom,
 * so only the plain paper background can show there.
 */
export function useLockPage() {
  useEffect(() => {
    if (locks++ === 0) {
      lockedAt = window.scrollY;
      document.body.style.top = `-${lockedAt}px`;
      document.documentElement.classList.add('locked');
    }
    return () => {
      if (--locks === 0) {
        document.documentElement.classList.remove('locked');
        document.body.style.top = '';
        window.scrollTo(0, lockedAt);
      }
    };
  }, []);
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  useLockPage();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={label} aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function Busy({ label, progress }: { label: string; progress?: number }) {
  return (
    <div className="busy" role="status" aria-live="polite">
      <span className={'loadbar' + (progress == null ? ' indeterminate' : '')}>
        <span style={progress == null ? undefined : { transform: `scaleX(${progress})` }} />
      </span>
      <span className="meta">{label}</span>
    </div>
  );
}

/**
 * In-app confirmation, used instead of the browser's confirm(): on iPhone, Safari can silently
 * block those pop-ups (they then answer "no"), which made buttons such as Delete look dead.
 */
type Ask = { message: string; action: string; resolve: (ok: boolean) => void };
let showAsk: ((a: Ask) => void) | null = null;
export function ask(message: string, action = 'Delete'): Promise<boolean> {
  return new Promise((resolve) => (showAsk ? showAsk({ message, action, resolve }) : resolve(window.confirm(message))));
}
export function AskHost() {
  const [cur, setCur] = useState<Ask | null>(null);
  useEffect(() => {
    showAsk = setCur;
    return () => {
      showAsk = null;
    };
  }, []);
  if (!cur) return null;
  const answer = (ok: boolean) => {
    cur.resolve(ok);
    setCur(null);
  };
  return (
    <Sheet label={cur.action} onClose={() => answer(false)}>
      <p style={{ margin: '4px 0 0', fontSize: 15, lineHeight: 1.45 }}>{cur.message}</p>
      <div style={{ marginTop: 22, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button className="btn btn-outline" onClick={() => answer(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={() => answer(true)} autoFocus>{cur.action}</button>
      </div>
    </Sheet>
  );
}

let showToast: ((msg: string) => void) | null = null;
export function toast(msg: string) {
  showToast?.(msg);
}
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    showToast = (m) => {
      setMsg(m);
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), 3200);
    };
    return () => {
      showToast = null;
    };
  }, []);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}

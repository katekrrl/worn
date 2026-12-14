import { useEffect, useState, type ReactNode } from 'react';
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

export function TabBar({ current, plusHref = '#/log?new=1' }: { current: 'today' | 'calendar' | 'wardrobe' | 'insights' | null; plusHref?: string }) {
  const tab = (key: typeof current, href: string, text: string) => (
    <a href={href} aria-current={current === key ? 'page' : undefined}>
      {text}
    </a>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {tab('today', '#/today', 'TODAY')}
      {tab('calendar', '#/calendar', 'CALENDAR')}
      <a href={plusHref} className="plus" aria-label={plusHref.startsWith('#/log') ? 'Log an outfit' : plusHref.startsWith('#/planner') ? 'Create an outfit' : 'Add an item'}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1v14M1 8h14" stroke="#FFFFFF" strokeWidth="1" />
        </svg>
      </a>
      {tab('wardrobe', '#/wardrobe', 'WARDROBE')}
      {tab('insights', '#/insights', 'INSIGHTS')}
    </nav>
  );
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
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

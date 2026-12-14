import { useEffect, useRef, useState } from 'react';
import { all, get, put, remove, uid, plansOn, TYPE_GROUPS, type Item, type Plan, type PlanSpot } from '../lib/db';
import { getPlanDraft, setPlanDraft, type PlanDraft } from '../lib/drafts';
import { useImage, useLive } from '../lib/hooks';
import { addDays, dayMonth, fromKey, todayKey, weekdayIndex, WD_SHORT } from '../lib/dates';
import { back, go } from '../lib/router';
import { Icon, Strip, toast, ask } from '../components/ui';
import { RefPreview, refLabel, useChosenRefs } from '../components/RefPreview';

const SPOTS: PlanSpot[] = [
  { x: 0.03, y: 0.04, w: 0.42 }, { x: 0.5, y: 0.02, w: 0.38 }, { x: 0.55, y: 0.38, w: 0.34 },
  { x: 0.12, y: 0.56, w: 0.32 }, { x: 0.33, y: 0.3, w: 0.3 }, { x: 0.68, y: 0.66, w: 0.26 },
  { x: 0.02, y: 0.36, w: 0.26 }, { x: 0.42, y: 0.66, w: 0.26 },
];

/** Board shape: width / height. Previews on Created outfits use the same shape, so the arrangement matches. */
export const BOARD_RATIO = 342 / 240;

/** A name for an outfit made on the board: its main pieces. */
export function outfitName(items: Item[]): string {
  if (!items.length) return 'Empty outfit';
  const main = items.find((i) => ['Coat', 'Jacket', 'Dress'].includes(i.type)) ?? items[0];
  const other = items.find((i) => i !== main);
  const lower = (it: Item) => it.name.split(',')[0].toLowerCase();
  const name = other ? `${lower(main)} and ${lower(other)}` : lower(main);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function Planner({ date, planId, fresh }: { date?: string | null; planId?: string | null; fresh?: boolean }) {
  const start = todayKey();
  const [d, setD] = useState<PlanDraft | null>(() => (!fresh && getPlanDraft()) || null);
  const allItems = useLive(() => all('items'), []) ?? [];
  const [source, setSource] = useState<'owned' | 'wish'>('owned');
  const [cat, setCat] = useState(0);
  const { palette: refPalette, look: refLook } = useChosenRefs(d?.referenceId, d?.lookRefId);
  const [existing, setExisting] = useState<Plan | null>(null);

  // Load the plan for a day, or start an empty one.
  async function loadDay(day: string, carry?: PlanDraft) {
    const [plan] = await plansOn(day);
    setExisting(plan ?? null);
    if (plan) setD({ editingId: plan.id, date: day, itemIds: plan.itemIds, layout: plan.layout, referenceId: plan.referenceId, lookRefId: plan.lookRefId });
    else setD(carry ? { ...carry, editingId: undefined, date: day } : { date: day, itemIds: [], layout: {} });
  }

  useEffect(() => {
    if (d) {
      if (d.date) plansOn(d.date).then(([p]) => setExisting(p ?? null));
      return;
    }
    if (planId) {
      // An outfit opened from Created outfits. One saved "for fun" has no day yet: aim it at today.
      get('plans', planId).then((p) => {
        if (!p) return loadDay(date || start);
        setD({ editingId: p.id, date: p.date || start, itemIds: p.itemIds, layout: p.layout, referenceId: p.referenceId, lookRefId: p.lookRefId, forFun: !p.date });
        if (p.date) setExisting(p);
        else plansOn(start).then(([other]) => setExisting(other ?? null));
      });
      return;
    }
    loadDay(date || start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (d) setPlanDraft(d);
  }, [d]);
  // Drop one-off URL flags so returning from References resumes this draft.
  useEffect(() => {
    if (fresh) go('/planner', { replace: true });
  }, [fresh]);

  if (!d) return <div className="screen" />;

  const week = Array.from({ length: 7 }, (_, i) => addDays(d.date < start ? d.date : start, i));
  if (!week.includes(d.date)) week.splice(0, 7, ...Array.from({ length: 7 }, (_, i) => addDays(d.date, i - 3)));

  const onBoard = d.itemIds.map((id) => allItems.find((i) => i.id === id)).filter(Boolean) as Item[];
  const types = TYPE_GROUPS[cat].types;
  const tray = allItems.filter((i) => i.status === source && (!types || types.includes(i.type)));

  function toggle(it: Item) {
    if (d!.itemIds.includes(it.id)) {
      const layout = { ...d!.layout };
      delete layout[it.id];
      setD({ ...d!, itemIds: d!.itemIds.filter((x) => x !== it.id), layout });
    } else {
      const used = Object.values(d!.layout);
      const spot = SPOTS.find((s) => !used.some((u) => Math.abs(u.x - s.x) < 0.05 && Math.abs(u.y - s.y) < 0.05)) ?? SPOTS[d!.itemIds.length % SPOTS.length];
      setD({ ...d!, itemIds: [...d!.itemIds, it.id], layout: { ...d!.layout, [it.id]: spot } });
    }
  }

  // Pick a day. A "for fun" outfit keeps its pieces and only takes the day as its target;
  // otherwise the day's own plan (if any) is opened.
  function pickDay(day: string) {
    if (d!.forFun) {
      setD({ ...d!, date: day });
      plansOn(day).then(([p]) => setExisting(p ?? null));
    } else loadDay(day, d!);
  }

  async function save() {
    if (!d!.itemIds.length) return toast('Add a few pieces from your wardrobe first.');
    // Another outfit already planned for this day: one plan per day, so it is replaced.
    if (existing && d!.editingId && existing.id !== d!.editingId) {
      if (!(await ask(`Replace the outfit already planned for ${dayMonth(d!.date)}?`, 'Replace'))) return;
      await remove('plans', existing.id);
    }
    const id = d!.editingId ?? existing?.id ?? uid();
    const prev = await get('plans', id);
    const plan: Plan = {
      id, date: d!.date, itemIds: d!.itemIds, layout: d!.layout,
      referenceId: d!.referenceId, lookRefId: d!.lookRefId, createdAt: prev?.createdAt ?? Date.now(),
    };
    await put('plans', plan);
    setPlanDraft(null);
    toast(`Planned for ${dayMonth(d!.date)}`);
    go('/calendar');
  }

  /** Keep the outfit without a day: it shows on Created outfits as FOR FUN. */
  async function saveForFun() {
    if (!d!.itemIds.length) return toast('Add a few pieces from your wardrobe first.');
    const id = d!.editingId ?? uid();
    const prev = await get('plans', id);
    await put('plans', { id, date: '', itemIds: d!.itemIds, layout: d!.layout, referenceId: d!.referenceId, lookRefId: d!.lookRefId, createdAt: prev?.createdAt ?? Date.now() });
    setPlanDraft(null);
    toast('Saved to created outfits');
    go('/looks');
  }

  async function clearPlan() {
    const id = d!.editingId ?? existing?.id;
    if (!id || !(await ask(d!.forFun ? 'Delete this outfit?' : 'Remove the plan for this day?', d!.forFun ? 'Delete' : 'Remove'))) return;
    await remove('plans', id);
    setPlanDraft(null);
    setExisting(null);
    setD({ date: d!.date, itemIds: [], layout: {} });
  }

  const colours = [...new Set(onBoard.map((i) => i.colour.hex))];

  return (
    <div className="screen no-tabs">
      <header className="page-header">
        <button onClick={() => { setPlanDraft(null); back('/wardrobe'); }}>‹ Wardrobe</button>
        <span className="muted">{d.itemIds.length} {d.itemIds.length === 1 ? 'ITEM' : 'ITEMS'}</span>
      </header>
      <h1 className="serif pad title-l" style={{ marginTop: 16 }}>Design <i>a look</i></h1>

      <div className="pad seg-row" style={{ marginTop: 12, gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
        {week.map((day) => (
          <button key={day} className="seg" aria-pressed={d.date === day} onClick={() => pickDay(day)} style={{ height: 44, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, color: d.date === day ? undefined : 'var(--ink)' }}>
            <span>{WD_SHORT[weekdayIndex(fromKey(day))]}</span>
            <span style={{ fontSize: 12 }}>{day.slice(8)}</span>
          </button>
        ))}
      </div>

      <Board items={onBoard} layout={d.layout} onMove={(id, spot) => setD((cur) => ({ ...cur!, layout: { ...cur!.layout, [id]: spot } }))} />

      <div className="pad" style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 12, alignItems: 'center' }}>
        <span className="label" style={{ fontSize: 10 }}>PALETTE</span>
        <Strip colors={colours.slice(0, 6)} shares={[5, 3, 2, 2, 1, 1]} height={24} />
      </div>

      <div className="pad" style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <select aria-label="Choose where items come from" value={source} onChange={(e) => setSource(e.target.value as 'owned' | 'wish')}
          className="label" style={{ appearance: 'none', WebkitAppearance: 'none', background: 'transparent', border: 0, padding: 0, color: 'var(--ink)', cursor: 'pointer' }}>
          <option value="owned">FROM WARDROBE ▾</option>
          <option value="wish">FROM WISHLIST ▾</option>
        </select>
      </div>
      <div className="pad chip-row" style={{ marginTop: 8 }}>
        {TYPE_GROUPS.map((g, i) => (
          <button key={g.label} className="chip" aria-pressed={cat === i} onClick={() => setCat(i)} style={{ flex: 'none' }}>{g.label}</button>
        ))}
      </div>
      {tray.length === 0 ? (
        <div className="pad empty" style={{ paddingTop: 10 }}>
          {source === 'owned' ? 'No owned items here yet.' : 'Nothing on the wishlist here.'} <a className="underline" href="#/add-item">Add one</a>.
        </div>
      ) : (
        <div style={{ margin: '8px 0 0', padding: '0 24px', display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none' }}>
          {tray.map((it) => (
            <TrayTile key={it.id} item={it} on={d.itemIds.includes(it.id)} onClick={() => toggle(it)} />
          ))}
        </div>
      )}
      {/* Reference: a palette or look this outfit draws from (same section as on Log). */}
      <section className="pad" style={{ marginTop: 22, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span className="label">Reference</span>
          <span className="muted" style={{ fontSize: 13 }}>{refPalette || refLook ? refLabel(refPalette, refLook) : 'Optional. Palette or look you drew from.'}</span>
        </div>
        {refPalette || refLook ? (
          <a href="#/references?pick=plan" aria-label={`Reference: ${refLabel(refPalette, refLook)}`} style={{ height: 44, display: 'flex', alignItems: 'center', flex: 'none' }}>
            <RefPreview palette={refPalette} look={refLook} />
          </a>
        ) : (
          <a href="#/references?pick=plan" aria-label="Choose a reference" style={{ width: 44, height: 44, marginRight: -14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="next" />
          </a>
        )}
      </section>

      {(d.editingId || existing) && (
        <div className="pad" style={{ marginTop: 10 }}>
          <button className="btn-text muted" onClick={clearPlan}>{d.forFun ? 'Delete outfit' : 'Remove plan'}</button>
        </div>
      )}

      <div className="actions two">
        <button className="btn btn-outline" onClick={saveForFun}>Save for fun</button>
        <button className="btn btn-primary" onClick={save}>Plan for {dayMonth(d.date)}</button>
      </div>
    </div>
  );
}

function TrayTile({ item, on, onClick }: { item: Item; on: boolean; onClick: () => void }) {
  const url = useImage(item.photoId, true);
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={item.name} style={{ width: 52, height: 64, flex: 'none', background: 'var(--tile)', borderRadius: 6, opacity: on ? 1 : 0.4, overflow: 'hidden' }}>
      {url && <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
    </button>
  );
}

/** Mood-board of the planned pieces. Drag a piece to arrange it. */
function Board({ items, layout, onMove }: { items: Item[]; layout: Record<string, PlanSpot>; onMove: (id: string, spot: PlanSpot) => void }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className="tile" style={{ margin: '12px 24px 0', aspectRatio: `${BOARD_RATIO}`, display: 'block', touchAction: 'none' }}>
      {items.map((it, i) => (
        <BoardPiece key={it.id} item={it} z={i} spot={layout[it.id] ?? SPOTS[i % SPOTS.length]} box={box} onMove={(s) => onMove(it.id, s)} />
      ))}
      <span className="meta" style={{ position: 'absolute', left: 10, bottom: 8 }}>{items.length ? 'DRAG TO ARRANGE' : 'ADD PIECES BELOW'}</span>
    </div>
  );
}

function BoardPiece({ item, spot, box, onMove, z }: { item: Item; spot: PlanSpot; box: React.RefObject<HTMLDivElement | null>; onMove: (s: PlanSpot) => void; z: number }) {
  const url = useImage(item.photoId, true);
  const start = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const size = useRef<{ px: number; w: number } | null>(null);
  const [lift, setLift] = useState(false);
  return (
    <div style={{ position: 'absolute', left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, aspectRatio: '1000 / 1200', zIndex: lift ? 50 : z, visibility: url ? 'visible' : 'hidden' }}>
      <img
        src={url ?? undefined}
        alt={item.name}
        draggable={false}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          start.current = { px: e.clientX, py: e.clientY, x: spot.x, y: spot.y };
          setLift(true);
        }}
        onPointerMove={(e) => {
          const s = start.current;
          const r = box.current?.getBoundingClientRect();
          if (!s || !r) return;
          const x = Math.min(1 - spot.w * 0.6, Math.max(-spot.w * 0.4, s.x + (e.clientX - s.px) / r.width));
          const y = Math.min(0.85, Math.max(-0.1, s.y + (e.clientY - s.py) / r.height));
          onMove({ ...spot, x, y });
        }}
        onPointerUp={() => {
          start.current = null;
          setLift(false);
        }}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none' }}
      />
      {/* Corner handle: drag to make the piece bigger or smaller. */}
      <span
        role="presentation"
        aria-label={`Resize ${item.name}`}
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          size.current = { px: e.clientX, w: spot.w };
          setLift(true);
        }}
        onPointerMove={(e) => {
          const s = size.current;
          const r = box.current?.getBoundingClientRect();
          if (!s || !r) return;
          const w = Math.min(0.9, Math.max(0.12, s.w + (e.clientX - s.px) / r.width));
          onMove({ ...spot, w });
        }}
        onPointerUp={() => {
          size.current = null;
          setLift(false);
        }}
        style={{ position: 'absolute', right: -11, bottom: -11, width: 22, height: 22, borderRadius: '50%', background: 'var(--navy)', border: '2px solid var(--ground)', cursor: 'nwse-resize', touchAction: 'none' }}
      />
    </div>
  );
}

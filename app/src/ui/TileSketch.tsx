// "Draw your own tile": one square tile to draw on, and beside it the wall that comes of it, at once. The strokes and their copies are worked out in core/tileSketch.ts.
import { useDeferredValue, useEffect, useMemo, useReducer, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { FIELDS_OF_OURS, secondChoice } from '../core/patternLay.ts';
import { svgUrl } from '../core/prints.ts';
import { patternSvg } from '../core/tilePatterns.ts';
import type { Spot } from '../core/tileBrush.ts';
import { cutAtJoint, itemSvg, layOf, LAYS, newSketch, sketchBody, sketchSvg, sketchWall, turnsOf, type Lay, type Sketch, type SketchItem, type SketchTool, type Symmetry } from '../core/tileSketch.ts';
import './tile-sketch.css';

type Tool = SketchTool | 'erase';
/** What was, what is and what was undone. Steps with the same `tag` one after the other, as while a color is dragged, count as one. */
type History = { past: Sketch[]; now: Sketch; next: Sketch[]; tag: string };
type Step = { to: Sketch; tag?: string } | 'undo' | 'redo';
const step = (h: History, a: Step): History => a === 'undo' ? h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, next: [h.now, ...h.next], tag: '' } : h
  : a === 'redo' ? h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1), tag: '' } : h
  : { past: a.tag && a.tag === h.tag ? h.past : [...h.past, h.now].slice(-200), now: a.to, next: [], tag: a.tag ?? '' };
const Pic = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;
const TOOLS: { id: Tool; name: string; hint: string; pic: ReactNode }[] = [
  { id: 'brush', name: 'Brush', hint: 'Swells and tapers like a loaded brush.', pic: <path className="full" d="M3 19C7 9 11 21 21 4 15 26 9 14 3 19Z" /> },
  { id: 'line', name: 'Line', hint: 'Straight, from where you press to where you let go.', pic: <path d="M4 20 20 4" /> },
  { id: 'shape', name: 'Shape', hint: 'Draw round it; it closes and fills by itself.', pic: <path className="full" d="M5 13C2 5 11 2 14 6S23 9 20 16 8 22 5 13Z" /> },
  { id: 'dot', name: 'Dot', hint: 'Tap for a dot, or pull out from the middle for a circle.', pic: <circle className="full" cx="12" cy="12" r="7" /> },
  { id: 'erase', name: 'Rub out', hint: 'Touch a stroke to take it away, with its copies.', pic: <><path d="M9 20 3.6 14.6a1.6 1.6 0 0 1 0-2.2L12 4a1.6 1.6 0 0 1 2.2 0L20 9.8a1.6 1.6 0 0 1 0 2.2L12 20ZM7.6 8.4 15.7 16.5M7 20H21" /></> },
];
const WAYS: { id: Symmetry; name: string; pic: ReactNode }[] = [
  { id: 'none', name: 'None', pic: <path className="full" d="M8 19C4 11 12 6 18 5 19 12 14 19 8 19Z" /> },
  { id: 'mirror', name: 'Left and right', pic: <><path className="full" d="M10 19C3 16 3 9 4 5 9 7 11 12 10 19ZM14 19C21 16 21 9 20 5 15 7 13 12 14 19Z" /><path d="M12 2V22" strokeDasharray="2 2" /></> },
  { id: 'four', name: 'Four-way', pic: <path className="full" d="M12 12C7 9 9 4 13 2 14 6 13 9 12 12ZM12 12C15 7 20 9 22 13 18 14 15 13 12 12ZM12 12C17 15 15 20 11 22 10 18 11 15 12 12ZM12 12C9 17 4 15 2 11 6 10 9 11 12 12Z" /> },
  { id: 'eight', name: 'Eight-fold', pic: <g className="full">{Array.from({ length: 8 }, (_, i) => <path key={i} d="M12 11C9.8 8 10.5 4 12 1.5 13.5 4 14.2 8 12 11Z" transform={`rotate(${i * 45} 12 12)`} />)}</g> },
];
const LAY_PICS: Record<Lay, number[]> = { alike: [0, 0, 0, 0], quarter: [1, 2, 0, 3], mixed: [2, 0, 3, 3] };
const ROOM = 9, FULL = 100 + 2 * ROOM;

export function TileSketch({ start: was, onDone, onClose }: { /** A tile drawn before, to be changed. */ start?: { sketch: Sketch; name: string } | null; onDone: (svg: string, turns: number[][], name: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), board = useRef<SVGSVGElement>(null), [h, go] = useReducer(step, null, (): History => ({ past: [], now: was?.sketch ?? newSketch(), next: [], tag: '' })), now = h.now;
  const [tool, setTool] = useState<Tool>('brush'), [color, setColor] = useState(0), [width, setWidth] = useState(8), [symmetry, setSymmetry] = useState<Symmetry>('none'), [over, setOver] = useState(true), [name, setName] = useState(was?.name ?? 'My tile'), [draft, setDraft] = useState<SketchItem | null>(null), [base, setBase] = useState(FIELDS_OF_OURS.find(t => t.name === was?.sketch.base?.name)?.id ?? '');
  useEffect(() => { dialog.current?.showModal(); board.current?.focus(); }, []);
  const shown = useMemo<Sketch>(() => draft ? { ...now, items: [...now.items, draft] } : now, [now, draft]), later = useDeferredValue(shown), wall = useMemo(() => svgUrl(sketchWall(later, 6)), [later]), change = (patch: Partial<Sketch>, tag?: string) => go({ to: { ...now, ...patch }, tag });
  // The tile as it is drawn on, turned upright, and what the tiles round it show at its sides.
  const round = useMemo(() => { const t = turnsOf(shown), at = (r: number, c: number) => { const row = t[(r + t.length) % t.length]; return row[(c + row.length) % row.length]; }, home = t.flatMap((row, r) => row.flatMap((q, c) => q === 0 ? [[r, c]] : []))[0] ?? [0, 0]; return [-1, 0, 1].flatMap(r => [-1, 0, 1].flatMap(c => r || c ? [{ r, c, q: at(home[0] + r, home[1] + c) }] : [])); }, [shown.lay, shown.base]);
  const body = useMemo(() => sketchBody(shown), [shown]), whole = useMemo(() => sketchBody({ ...now, items: [] }), [now.base, now.ground]);
  const spot = (e: { clientX: number; clientY: number }): Spot => { const b = board.current!.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * FULL - ROOM, (e.clientY - b.top) / b.height * FULL - ROOM]; };
  const rub = (e: PointerEvent) => { const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<SVGElement>('[data-item]'); if (hit) change({ items: now.items.filter((_, i) => i !== +hit.dataset.item!) }); };
  const down = (e: PointerEvent) => { if (e.button || !e.isPrimary) return; e.preventDefault(); board.current!.setPointerCapture(e.pointerId); if (tool === 'erase') rub(e); else setDraft({ tool, color, width, points: [spot(e)], symmetry, over }); };
  const move = (e: PointerEvent) => {
    if (!e.isPrimary || !e.buttons) return; if (tool === 'erase') return rub(e); const fresh = (e.nativeEvent.getCoalescedEvents?.() ?? []).map(spot), more = fresh.length ? fresh : [spot(e)];
    setDraft(d => d && { ...d, points: d.tool === 'line' || d.tool === 'dot' ? [d.points[0], more.at(-1)!] : [...d.points, ...more] });
  };
  const up = () => { if (draft && itemSvg(now, draft)) change({ items: [...now.items, draft] }); setDraft(null); };
  const leave = () => { if (!h.past.length || confirm(was ? 'Leave this tile? It stays as it was.' : 'Leave this tile? What you drew is not kept.')) onClose(); };
  const start = (id: string) => { setBase(id); const t = FIELDS_OF_OURS.find(t => t.id === id); if (!t) return change({ base: undefined }); change({ base: { name: t.name, body: patternSvg(id).replace(/^<svg[^>]*>|<\/svg>$/g, ''), turns: t.turns }, lay: layOf(t.turns) }); if (name === 'My tile') setName(`${t.name}, mine`); };
  const cut = useMemo(() => cutAtJoint(now), [now]), empty = !now.items.length && !draft, mixed = now.lay === 'mixed';
  return <dialog ref={dialog} className="tile-sketch" aria-label={was ? 'Change the drawing' : 'Draw your own tile'} onCancel={e => { e.preventDefault(); leave(); }} onKeyDown={e => {
    const typing = e.target instanceof HTMLInputElement && e.target.type === 'text', key = e.key.toLowerCase(); if (!typing && (e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) { e.preventDefault(); go(key === 'y' || e.shiftKey ? 'redo' : 'undo'); } e.stopPropagation();
  }}><div>
    <header><h1>{was ? 'Change the drawing' : 'Draw your own tile'}</h1><input type="text" aria-label="Name of the tile" value={name} maxLength={60} onChange={e => setName(e.target.value)} /><span />
      <button onClick={() => go('undo')} disabled={!h.past.length} title="Ctrl+Z"><Pic><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12H9" /></Pic>Undo</button><button onClick={() => go('redo')} disabled={!h.next.length} title="Ctrl+Y"><Pic><path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h5" /></Pic>Redo</button>
      <button onClick={leave}>Cancel</button><button className="main" disabled={!now.items.length && !now.base} onClick={() => onDone(sketchSvg(now), turnsOf(now), name.trim() || 'My tile')}>Put it on the tile</button></header>
    <div className="sketch-body">
      <div className="sketch-tools">
        <div role="group" aria-label="Draw with" className="sketch-pick five">{TOOLS.map(t => <button key={t.id} aria-pressed={tool === t.id} title={t.hint} onClick={() => setTool(t.id)}><Pic>{t.pic}</Pic>{t.name}</button>)}</div>
        <p className="hint">{TOOLS.find(t => t.id === tool)!.hint}</p>
        <label className="sketch-width" data-off={tool === 'erase' || tool === 'shape' || undefined}><span>Width</span><input type="range" min="1" max="30" value={width} disabled={tool === 'erase' || tool === 'shape'} onChange={e => setWidth(+e.target.value)} /><i aria-hidden="true"><b style={{ width: width * 1.2, height: width * 1.2, background: now.colors[color] }} /></i></label>
        <h2>Colors</h2>
        <div role="group" aria-label="Color" className="sketch-colors">{now.colors.map((c, i) => <button key={i} aria-label={`Color ${i + 1}`} aria-pressed={color === i} style={{ background: c }} onClick={() => { setColor(i); if (tool === 'erase') setTool('brush'); }} />)}</div>
        <div className="sketch-change"><label><input type="color" aria-label="Change this color" value={now.colors[color]} onChange={e => change({ colors: now.colors.map((c, i) => i === color ? e.target.value : c) }, `color ${color}`)} />Change this color</label>{!now.base && <label><input type="color" aria-label="Ground" value={now.ground} onChange={e => change({ ground: e.target.value }, 'ground')} />Ground</label>}</div>
        <h2>Repeat each stroke</h2>
        <div role="group" aria-label="Repeat each stroke" className="sketch-pick four">{WAYS.map(w => <button key={w.id} aria-pressed={symmetry === w.id} onClick={() => setSymmetry(w.id)}><Pic>{w.pic}</Pic>{w.name}</button>)}</div>
        <label className="sketch-over"><input type="checkbox" checked={over && !mixed} disabled={mixed} onChange={e => setOver(e.target.checked)} /><span>Carry on over the edge<small>{mixed ? 'Not with mixed turns: any side can lie against any other.' : 'What leaves one side comes in on the next tile.'}</small></span></label>
        <label className="sketch-start">Start from<select value={base} onChange={e => start(e.target.value)}><option value="">A blank tile</option>{FIELDS_OF_OURS.filter(t => !secondChoice(t.id)).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}<optgroup label="More patterns">{FIELDS_OF_OURS.filter(t => secondChoice(t.id)).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup></select></label>
      </div>
      <div className="sketch-tile">
        <svg ref={board} viewBox={`${-ROOM} ${-ROOM} ${FULL} ${FULL}`} data-tool={tool} tabIndex={0} role="img" aria-label="The tile to draw on" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDraft(null)}>
          <defs><clipPath id="sketch-clip"><rect width="100" height="100" /></clipPath><g id="sketch-one" clipPath="url(#sketch-clip)" dangerouslySetInnerHTML={{ __html: body }} /></defs>
          <g className="round">{round.map(({ r, c, q }) => <use key={`${r} ${c}`} href="#sketch-one" transform={`translate(${c * 101} ${-r * 101}) rotate(${-90 * q} 50 50)`} />)}</g>
          <g clipPath="url(#sketch-clip)"><g dangerouslySetInnerHTML={{ __html: whole }} />{shown.items.map((it, i) => <g key={i} data-item={i} dangerouslySetInnerHTML={{ __html: itemSvg(shown, it) }} />)}
            {symmetry !== 'none' && tool !== 'erase' && <path className="axes" d={symmetry === 'mirror' ? 'M50 0V100' : symmetry === 'four' ? 'M50 0V100M0 50H100' : 'M50 0V100M0 50H100M0 0L100 100M100 0L0 100'} />}</g>
          <rect className="edge" width="100" height="100" />
          {empty && !now.base && <text x="50" y="51" textAnchor="middle">Draw here</text>}
        </svg>
        <div className="sketch-under"><button disabled={!now.items.length} onClick={() => change({ items: [] })}>Rub out everything</button><small>{now.items.length ? `${now.items.length} ${now.items.length === 1 ? 'stroke' : 'strokes'}` : 'You may start and end outside the tile.'}</small></div>
      </div>
      <div className="sketch-wall">
        <img src={wall} alt="The wall made of this tile" draggable={false} />
        <div role="group" aria-label="How the tiles are turned" className="sketch-pick three">{(Object.keys(LAYS) as Lay[]).map(k => <button key={k} aria-pressed={now.lay === k} onClick={() => change({ lay: k })}><Pic><g className="full">{LAY_PICS[k].map((q, i) => <path key={i} d="M1.5 10.5V1.5A9 9 0 0 1 10.5 10.5Z" transform={`translate(${i % 2 * 12} ${i > 1 ? 12 : 0}) rotate(${q * 90} 6 6)`} />)}</g></Pic>{LAYS[k].name}</button>)}</div>
        <p className="hint">{LAYS[now.lay].hint}</p>
        {now.base && now.lay !== layOf(now.base.turns) && <p className="hint caution" role="status">{now.base.name} joins only with “{LAYS[layOf(now.base.turns)].name}”.</p>}
        {cut && <p className="hint caution" role="status">{mixed ? 'Some lines run over the edge, and with mixed turns they stop at the joint. Keep them inside the tile, or choose other turns.' : 'Some lines stop at the joint, because they were drawn without “Carry on over the edge”.'}</p>}
      </div>
    </div></div></dialog>;
}

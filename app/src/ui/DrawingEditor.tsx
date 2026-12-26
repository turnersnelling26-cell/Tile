import { useEffect, useMemo, useRef, useState, type PointerEvent as Press } from 'react';
import { flushSync } from 'react-dom';
import { bounds, type Point, type Ring } from '../core/geometry.ts';
import { MAT } from '../core/inlay-engine.js';
import { designSize, inlayDesign, stoneCodes, type InlayDesign, type Part } from '../core/inlayDesign.ts';
import type { Panel } from '../core/borderDesign.ts';
import { boxOf, change, DRAGS, freeCode, handlesOf, newPart, PATHS, shapesOf, stonesOf, takeApart, TOOLS, withFewerPoints, withoutPoint, withPoint, type Tool } from '../core/redraw.ts';
import { snapMove, snapPoint, type Caught, type Guides } from '../core/snap.ts';
import { piecesOf, type Laid, type TrialPiece } from '../core/trial.ts';
import { inches, type Units } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';
import { Icon, type IconName } from './icons.tsx';
import { download } from './files.ts';

type View = { x: number; y: number; w: number };
type Drag = { kind: 'move'; from: Point; to: Point } | { kind: 'handle'; index: number; to: Point } | { kind: 'box'; from: Point; to: Point; add: boolean } | { kind: 'draw'; from: Point; to: Point };
const outline = (r: Ring) => 'M' + r.map(p => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join('L') + 'Z';
const TOOL_ICONS: Record<Tool, IconName> = { rib: 'stem', leaf: 'leaf', flower: 'flower', blob: 'oval', shape: 'trace', disc: 'dot', ring: 'ring' };
const NAMES: Record<Part['t'], string> = { ...TOOLS, group: 'Group', radial: 'Repeat round the middle', mirror: 'Mirrored pair' };
const FIELD = { s: 'Stone', s2: 'Other half', inner: 'Inner petals', center: 'Center' } as const;
const STONES = Object.entries(MAT).map(([id, m]) => [id, m.n] as const).sort((a, b) => a[1].localeCompare(b[1]));

/** Steps to draw in, at the size laid. */
const STEPS: Record<Units, [string, number][]> = { in: [['1/16 in', inches(1 / 16)], ['1/8 in', inches(1 / 8)], ['1/4 in', inches(1 / 4)], ['1/2 in', inches(1 / 2)], ['1 in', inches(1)]], mm: [['1 mm', 1], ['2 mm', 2], ['5 mm', 5], ['10 mm', 10], ['25 mm', 25]] };

/** One part in its colors. */
const Drawn = ({ part, color, edge }: { part: Part; color: (code: string) => string; edge: number }) => <>{shapesOf(part).map((s, i) => <path key={i} d={s.rings.map(outline).join('')} fill={color(s.stone)} stroke="#0006" strokeWidth={edge} />)}</>;

/** Draws and changes a design. Nothing in the job changes until `onDone`. Lengths are shown at the size it is laid (`scale`). */
export function DrawingEditor({ design, of, panel, units, scale, material, onDone, onCancel }: {
  design: InlayDesign; /** What it is cut as. */ of: Laid; /** For one drawing of a border: which one, and the repeat that runs into it. */ panel?: { which: Panel; repeat: InlayDesign }; units: Units; scale: number; /** The color of the material behind a stone of the drawing as it was; null when there is none. */ material: (code: string) => string | null; onDone: (d: InlayDesign) => void; onCancel: () => void;
}) {
  const [past, setPast] = useState<InlayDesign[]>([]), [d, setD] = useState(design), [future, setFuture] = useState<InlayDesign[]>([]);
  const [chosen, setChosen] = useState<ReadonlySet<Part>>(new Set()), [tool, setTool] = useState<Tool | null>(null), [draft, setDraft] = useState<Ring>([]), [cursor, setCursor] = useState<Point>([0, 0]);
  const [drag, setDrag] = useState<Drag | null>(null), [paint, setPaint] = useState(() => stoneCodes(design).find(c => c !== design.ground) ?? Object.keys(design.stones).find(c => c !== design.ground) ?? design.ground), [problem, setProblem] = useState('');
  const svg = useRef<SVGSVGElement>(null), [w, h] = designSize(d), room = panel ? 1.7 : 1.1, whole: View = { x: -w * room / 2, y: -h * room / 2, w: w * room }, [view, setView] = useState<View>(whole), [seen, setSeen] = useState<[number, number]>([700, 700]);
  const high = view.w * h / w, unit = Math.max(view.w / 700, view.w / seen[0], high / seen[1]); // about one pixel, in inches of the drawing; on a phone it is as large as a pixel is there
  const [snap, setSnap] = useState(0), [picked, setPicked] = useState<number | null>(null), [cutting, setCutting] = useState(false), [cut, setCut] = useState<{ of: InlayDesign; pieces: TrialPiece[] } | { of: InlayDesign; error: string } | null>(null);
  const mm = inches(1) * scale, step = snap / mm, sel = d.parts.filter(p => chosen.has(p)), one = sel.length === 1 ? sel[0] : null, size = Math.min(w, h) / 12;
  const color = (code: string) => (d.stones[code] === design.stones[code] ? material(code) : null) ?? MAT[d.stones[code]]?.c ?? '#b9b4aa';

  useEffect(() => setView(whole), [w, h]);
  useEffect(() => { const look = new ResizeObserver(([e]) => { const { width, height } = e.contentRect; if (width && height) setSeen([width, height]); }); look.observe(svg.current!); return () => look.disconnect(); }, []);
  useEffect(() => setPicked(null), [one?.t, chosen.size]);
  // The engine can take a second, so the screen first shows that it is at work.
  useEffect(() => {
    if (!cutting || cut?.of === d) return;
    const wait = setTimeout(() => { try { setCut({ of: d, pieces: piecesOf(of, inlayDesign(d, 'Drawing')) }); } catch (e) { setCut({ of: d, error: (e as Error).message }); } }, 60);
    return () => clearTimeout(wait);
  }, [cutting, d, cut]);
  /** What a point or a part being moved can catch: the middle and the edges of the drawing, and the points of the other parts. */
  const guides = useMemo((): Guides => ({ x: [0, -w / 2, w / 2], y: [0, -h / 2, h / 2], points: snap ? d.parts.filter(p => !chosen.has(p)).flatMap(p => handlesOf(p).map(k => k.at)) : [] }), [d.parts, chosen, w, h, snap]);
  const edit = (patch: Partial<InlayDesign>, now?: Part[]) => {
    const id = design.parts.length && d.id === design.id && !d.id.endsWith('-edited') ? `${d.id}-edited` : d.id; // a changed design is no longer the one that was rated
    setPast([...past.slice(-99), d]); setFuture([]); setD({ ...d, id, ...patch }); setProblem('');
    if (now) setChosen(new Set(now));
  };
  /** Puts other parts in the place of the chosen ones, and keeps those chosen. */
  const swap = (make: (p: Part) => Part[]) => { const made: Part[] = []; const parts = d.parts.flatMap(p => { if (!chosen.has(p)) return [p]; const m = make(p); made.push(...m); return m; }); edit({ parts }, made); };
  const together = (item: (items: Part[]) => Part) => { const last = d.parts.findLastIndex(p => chosen.has(p)), made = item(sel); edit({ parts: d.parts.flatMap((p, i) => i === last ? [made] : chosen.has(p) ? [] : [p]) }, [made]); };
  const middle = (): Point => { const b = boxOf(sel); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
  const undo = () => { if (past.length) { setFuture([d, ...future]); setD(past.at(-1)!); setPast(past.slice(0, -1)); setChosen(new Set()); } };
  const redo = () => { if (future.length) { setPast([...past, d]); setD(future[0]); setFuture(future.slice(1)); setChosen(new Set()); } };
  const remove = () => edit({ parts: d.parts.filter(p => !chosen.has(p)) }, []);
  const by = (move: Point) => swap(p => [change(p, { move })]);
  const add = (points: Ring) => { const p = newPart(tool!, points, size, paint); edit({ parts: [...d.parts, p] }, [p]); setDraft([]); };
  const finish = () => {
    const points = draft.filter((p, i) => i === 0 || Math.hypot(p[0] - draft[i - 1][0], p[1] - draft[i - 1][1]) > unit * 3); // a double click is two clicks in one place
    if (points.length >= (tool === 'shape' ? 3 : 2)) { add(points); setTool(null); } else setDraft([]);
  };
  const pickTool = (t: Tool | null) => { setTool(t); setDraft([]); setChosen(new Set()); };
  const done = () => { try { onDone(inlayDesign(d, 'Drawing')); } catch (e) { setProblem((e as Error).message); } };

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
      const key = e.key.toLowerCase(), held = e.ctrlKey || e.metaKey;
      if (held && key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (held && key === 'y') { e.preventDefault(); redo(); }
      else if (held && key === 'a') { e.preventDefault(); setChosen(new Set(d.parts)); }
      else if ((key === 'delete' || key === 'backspace') && sel.length) { e.preventDefault(); remove(); }
      else if (key.startsWith('arrow') && sel.length && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); const n = step || STEPS[units][0][1] / mm; by(key === 'arrowleft' ? [-n, 0] : key === 'arrowright' ? [n, 0] : key === 'arrowup' ? [0, -n] : [0, n]); }
      else if (key === 'enter' && draft.length && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); finish(); }
      else if (key === 'escape') draft.length ? setDraft([]) : pickTool(null);
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  });
  useEffect(() => { // React's own wheel listener cannot stop the page from scrolling
    const el = svg.current!, wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0015), at(e)); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  const zoom = (k: number, [x, y]: Point = [view.x + view.w / 2, view.y + high / 2]) => setView(v => { const next = Math.min(whole.w * 2, Math.max(whole.w / 40, v.w * k)), f = next / v.w; return { w: next, x: x - (x - v.x) * f, y: y - (y - v.y) * f }; });

  const at = (e: { clientX: number; clientY: number }): Point => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [p.x, p.y]; };
  /** Where the mouse draws: held to steps and lines if the user wants that, unless Alt is held. */
  const caught = (e: Press): Caught => snapPoint(at(e), e.altKey ? 0 : step, unit * 9, guides);
  const begin = (e: Press, next: Drag) => { e.stopPropagation(); if (!e.button) { svg.current!.setPointerCapture(e.pointerId); setDrag(next); } };
  /** What is still being typed is for the part chosen now, so it is taken in before the click chooses another. */
  const settle = () => { const box = document.activeElement; if (box instanceof HTMLInputElement) flushSync(() => box.blur()); };
  const press = (e: Press) => {
    if (e.button) return;
    const p = at(e);
    if (!tool) return begin(e, { kind: 'box', from: p, to: p, add: e.shiftKey });
    const q = caught(e).to;
    if (PATHS.includes(tool)) setDraft([...draft, q]); else if (DRAGS.includes(tool)) begin(e, { kind: 'draw', from: q, to: q }); else { add([q]); setTool(null); }
  };
  const pressPart = (e: Press, part: Part) => {
    if (tool || e.button) return;
    const p = at(e);
    if (e.shiftKey) { e.stopPropagation(); const next = new Set(chosen); if (!next.delete(part)) next.add(part); setChosen(next); return; }
    if (!chosen.has(part)) { setChosen(new Set([part])); setPicked(null); }
    begin(e, { kind: 'move', from: p, to: p });
  };
  /** Where a drag has got to, and the lines it caught. */
  const reached = (e: Press, g: Drag): Caught => {
    if (g.kind === 'box') return { to: at(e), x: null, y: null };
    if (g.kind !== 'move') return caught(e);
    const p = at(e), moved: Point = [p[0] - g.from[0], p[1] - g.from[1]], c = snapMove(boxOf(sel), moved, e.altKey || Math.hypot(...moved) <= unit * 3 ? 0 : step, unit * 9, guides);
    return { ...c, to: [g.from[0] + c.to[0], g.from[1] + c.to[1]] };
  };
  const [lines2, setLines] = useState<Caught | null>(null);
  const moving = (e: Press) => { if (draft.length) { const c = caught(e); setCursor(c.to); setLines(c); } if (drag) { const c = reached(e, drag); setDrag({ ...drag, to: c.to }); setLines(c); } };
  const end = (e: Press) => {
    if (!drag) return;
    const { to } = reached(e, drag);
    setDrag(null); setLines(null);
    if (drag.kind === 'handle') { const h = handlesOf(one!)[drag.index], made = h.set(to); if (Math.hypot(to[0] - h.at[0], to[1] - h.at[1]) > unit) swap(() => [made]); return; }
    const far = Math.hypot(to[0] - drag.from[0], to[1] - drag.from[1]) > (step && drag.kind === 'move' ? 1e-6 : unit * 3), move: Point = [to[0] - drag.from[0], to[1] - drag.from[1]];
    if (drag.kind === 'move') { if (far) by(move); }
    else if (drag.kind === 'draw') { if (far) { add([drag.from, to]); setTool(null); } }
    else if (!far) { if (!drag.add) setChosen(new Set()); }
    else { // everything that lies in the box as a whole
      const [x0, x1] = [drag.from[0], to[0]].sort((a, b) => a - b), [y0, y1] = [drag.from[1], to[1]].sort((a, b) => a - b);
      setChosen(new Set([...drag.add ? chosen : [], ...d.parts.filter(p => { const b = bounds(shapesOf(p).flatMap(s => s.rings)); return b.x0 >= x0 && b.x1 <= x1 && b.y0 >= y0 && b.y1 <= y1; })]));
    }
  };

  /** A double click ends a line being drawn, takes away the point it is on, or puts a new one there. */
  const twice = (e: { clientX: number; clientY: number }) => {
    if (draft.length) return finish();
    if (tool || !one || !handles.length) return;
    const p = at(e), i = handles.findIndex(k => Math.hypot(k.at[0] - p[0], k.at[1] - p[1]) < unit * 8), made = i >= 0 ? withoutPoint(one, i) : document.elementsFromPoint(e.clientX, e.clientY).some(x => x.closest('[data-part]')?.getAttribute('data-part') === String(d.parts.indexOf(one))) ? withPoint(one, p) : null;
    if (made) swap(() => [made]);
  };

  const shown = drag?.kind === 'handle' && one ? handlesOf(one)[drag.index].set(drag.to) : one, handles = shown ? handlesOf(shown) : [];
  const shift = drag?.kind === 'move' ? `translate(${drag.to[0] - drag.from[0]} ${drag.to[1] - drag.from[1]})` : undefined;
  // Drawn again only when a part changes, not at every movement of the mouse.
  const palette = JSON.stringify(d.stones), rows = useMemo(() => new Map(d.parts.map(p => [p, <Drawn key="shape" part={p} color={color} edge={unit * 0.6} />])), [d.parts, palette, view.w]);
  const lines = Object.keys(d.stones), used = stoneCodes(d), codes = lines.map(c => [c, `${MAT[d.stones[c]]?.n ?? d.stones[c]} (${c})`] as const);
  const set = (patch: object) => swap(p => [{ ...p, ...patch } as Part]);
  const length = (label: string, value: number, put: (inch: number) => void, min = 0.02) => <Row label={label}><LengthInput label={label} units={units} min={min * mm} max={1000 * mm} value={value * mm} onChange={v => put(Math.round(v / mm * 1000) / 1000)} /></Row>;
  const long = one && (one.t === 'rib' || one.t === 'shape') ? withFewerPoints(one, 0.03) : null, points = (p: Part | null) => p && 'p' in p ? p.p.length : 0;

  const box = sel.length ? boxOf(sel) : null, spot = picked !== null ? handles[picked] : undefined;
  /** A place in the drawing, typed from its left and its bottom edge at the size laid. */
  const place = (what: string, [x, y]: Point, to: (p: Point) => void) => <>{([['from left', (x + w / 2) * mm, v => to([v / mm - w / 2, y])], ['from bottom', (h / 2 - y) * mm, v => to([x, h / 2 - v / mm])]] as [string, number, (v: number) => void][]).map(([side, value, put]) =>
    <Row key={side} label={`${what}, ${side}`}><LengthInput label={`${what}, ${side}`} units={units} min={-1e4} value={Math.round(value * 1000) / 1000} onChange={put} /></Row>)}</>;
  const pieces = cutting && cut && 'pieces' in cut ? cut.pieces : null, weak = pieces?.filter(p => p.weak).length ?? 0;
  const [rw, rh] = panel ? designSize(panel.which === 'repeat' ? d : panel.repeat) : [0, 0], beside = !panel ? [] : panel.which === 'repeat' ? [`translate(${-w} 0)`, `translate(${w} 0)`] : [`translate(${-(rw + w) / 2} 0)`, panel.which === 'corner' ? `translate(0 ${-(rw + h) / 2}) rotate(-90)` : `translate(0 ${(rw + h) / 2}) rotate(90)`];
  const run = useMemo(() => panel && panel.which !== 'repeat' ? panel.repeat.parts.map((p, i) => <Drawn key={i} part={p} color={color} edge={unit * 0.6} />) : null, [panel?.repeat, palette, view.w]);
  const words = panel ? { repeat: 'One repeat of the border. The same drawing is shown on both sides of it: lines have to leave on the right at the height they come in on the left. The edge of the room is below.', corner: 'The corner of the border. It comes in at the left and leaves at the top; the edge of the room is below and on the right.', turn: 'The corner that points into the room. The border comes in at the left and leaves at the bottom.' }[panel.which] : null;

  return <>
    <aside aria-label="Drawing tools">
      <h2>Draw</h2>
      <div className="tools palette"><button aria-pressed={!tool} onClick={() => pickTool(null)}><Icon name="arrow" />Select</button>{(Object.keys(TOOLS) as Tool[]).map(t => <button key={t} aria-pressed={tool === t} onClick={() => pickTool(t)}><Icon name={TOOL_ICONS[t]} />{TOOLS[t]}</button>)}</div>
      <p className="hint">{!tool ? 'Click a part, or drag a box around several. Hold Shift to add more. Drag to move them.' : PATHS.includes(tool) ? 'Click along the line, point by point. Press Enter or double-click to finish.' : DRAGS.includes(tool) ? 'Drag from its base to its tip.' : 'Click where its middle goes.'}</p>
      <Row label="New parts in"><Choice label="New parts in" value={paint} options={codes} onChange={setPaint} /></Row>
      <Row label="Snap to"><Choice label="Snap to" value={String(snap)} options={[['0', 'Nothing'], ...STEPS[units].map(([t, v]) => [String(v), t] as [string, string])]} onChange={v => setSnap(Number(v))} /></Row>
      {snap > 0 && <p className="hint">Points and parts go in these steps from the middle, and catch the middle, the edges and the points of other parts. Hold Alt to draw freely.</p>}
      <div className="actions"><button onClick={undo} disabled={!past.length}><Icon name="undo" />Undo change</button><button onClick={redo} disabled={!future.length}><Icon name="redo" />Redo change</button></div>
      {sel.length > 0 && <><h2>Chosen parts</h2>
        <p className="hint">{one ? NAMES[one.t] : plural(sel.length, 'part')}</p>
        <div className="tools">
          <button onClick={() => { const made = sel.map(p => change(p, { move: [size / 2, size / 2] })); edit({ parts: [...d.parts, ...made] }, made); }}>Duplicate</button>
          <button onClick={() => { const about = middle(); swap(p => [change(p, { flip: true, about })]); }}>Flip</button>
          <button onClick={() => { const about = middle(); swap(p => [change(p, { turnDeg: -15, about })]); }}>Turn left</button>
          <button onClick={() => { const about = middle(); swap(p => [change(p, { turnDeg: 15, about })]); }}>Turn right</button>
          <button onClick={() => { const about = middle(); swap(p => [change(p, { size: 1.1, about })]); }}>Larger</button>
          <button onClick={() => { const about = middle(); swap(p => [change(p, { size: 1 / 1.1, about })]); }}>Smaller</button>
          <button onClick={() => edit({ parts: [...d.parts.filter(p => !chosen.has(p)), ...sel] }, sel)}>To the front</button>
          <button onClick={() => edit({ parts: [...sel, ...d.parts.filter(p => !chosen.has(p))] }, sel)}>To the back</button>
          <button onClick={() => together(items => ({ t: 'mirror', axis: 'x', items }))}>Mirror about the middle</button>
          <button onClick={() => together(items => ({ t: 'radial', n: 6, items }))}>Repeat round the middle</button>
          {sel.some(p => takeApart(p).length > 1 || p.t === 'group') && <button onClick={() => swap(takeApart)}>Take apart</button>}
          <button className="remove" onClick={remove}>Delete</button>
        </div></>}
    </aside>
    <section className="stage redraw">
      <nav><button aria-label="Zoom in" title="Zoom in" onClick={() => zoom(1 / 1.4)}><Icon name="plus" /></button><button aria-label="Zoom out" title="Zoom out" onClick={() => zoom(1.4)}><Icon name="minus" /></button><button aria-label="Show all" title="Show all" onClick={() => setView(whole)}><Icon name="fit" /></button><button aria-pressed={cutting} onClick={() => setCutting(!cutting)}><Icon name="cutting" />Show the {of === 'mosaic' || typeof of !== 'string' && of.type === 'mosaic' ? 'chips' : 'cut pieces'}</button>
        {draft.length > 1 && <button className="main" onClick={finish}>Finish the {tool === 'rib' ? 'stem' : 'outline'}</button>}
        <span className="end"><button onClick={() => { if (!past.length || confirm('Drop the changes to this drawing?')) onCancel(); }}>Cancel</button><button className="main" onClick={done}>Use this drawing</button></span></nav>
      <svg ref={svg} className={tool ? 'pen' : undefined} role="img" aria-label="Drawing being changed" viewBox={`${view.x} ${view.y} ${view.w} ${high}`} onPointerDownCapture={settle} onPointerDown={press} onPointerMove={moving} onPointerUp={end} onPointerCancel={() => setDrag(null)} onDoubleClick={twice}>
        <defs><clipPath id="canvas">{'circle' in d.canvas ? <circle r={d.canvas.circle} /> : <rect x={-w / 2} y={-h / 2} width={w} height={h} />}</clipPath>{panel && <clipPath id="beside"><rect x={-rw / 2} y={-rh / 2} width={rw} height={rh} /></clipPath>}
          {step > unit * 7 && <pattern id="steps" width={step} height={step} patternUnits="userSpaceOnUse" x={-step / 2} y={-step / 2}><circle cx={step / 2} cy={step / 2} r={unit * 0.9} fill="#0007" /></pattern>}</defs>
        {'circle' in d.canvas ? <circle data-ground="" r={d.canvas.circle} fill={color(d.ground)} /> : <rect data-ground="" x={-w / 2} y={-h / 2} width={w} height={h} fill={color(d.ground)} />}
        {/* What runs over the edge is cut off there when it is laid. */}
        {d.parts.map((p, i) => { const live = p === one && shown !== one && shown ? shown : null; return <g key={i} data-part={i} transform={chosen.has(p) ? shift : undefined} className={tool ? undefined : 'part'} opacity={pieces ? 0 : undefined} onPointerDown={e => pressPart(e, p)}>{live ? <Drawn part={live} color={color} edge={unit * 0.6} /> : rows.get(p)}</g>; })}
        {pieces && <g className="cut" data-pieces={pieces.length}>{'circle' in d.canvas ? <circle r={d.canvas.circle} fill="#55595a" /> : <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="#55595a" />}
          {[...Map.groupBy(pieces, p => p.weak ? '' : p.stone)].map(([c, own]) => <path key={c} fill={c ? color(c) : '#d9482f'} fillRule="evenodd" d={own.flatMap(p => p.rings.map(outline)).join('')} />)}</g>}
        {beside.map(t => <g key={t} transform={t} className="cut" data-beside=""><g clipPath="url(#beside)"><rect x={-rw / 2} y={-rh / 2} width={rw} height={rh} fill={color((panel!.which === 'repeat' ? d : panel!.repeat).ground)} />{run ?? d.parts.map((p, i) => <g key={i}>{rows.get(p)}</g>)}</g></g>)}
        {step > unit * 7 && <rect className="cut" x={-w / 2} y={-h / 2} width={w} height={h} fill="url(#steps)" />}
        <path className="shade" fillRule="evenodd" d={`M${-w * 3} ${-h * 3}H${w * 3}V${h * 3}H${-w * 3}Z${'circle' in d.canvas ? `M${-w / 2} 0a${w / 2} ${w / 2} 0 1 0 ${w} 0a${w / 2} ${w / 2} 0 1 0 ${-w} 0Z` : `M${-w / 2} ${-h / 2}V${h / 2}H${w / 2}V${-h / 2}Z`}`} />
        <g transform={shift} className="chosen" strokeWidth={unit * 1.6}>{(shown ? [shown] : sel).flatMap(shapesOf).map((s, i) => <path key={i} d={s.rings.map(outline).join('')} />)}</g>
        {/* A finger needs more room than the dot shows. The dots lie on top, so where two are close the one that is touched is taken. */}
        {!shift && handles.map((k, i) => <circle key={`reach-${i}`} className="reach" cx={k.at[0]} cy={k.at[1]} r={unit * 20} onPointerDown={e => { if (!e.button) setPicked(i); begin(e, { kind: 'handle', index: i, to: k.at }); }} />)}
        {!shift && handles.map((k, i) => <circle key={i} className="corner" cx={k.at[0]} cy={k.at[1]} r={unit * 5.5} strokeWidth={unit * 2} data-picked={picked === i || undefined} onPointerDown={e => { if (!e.button) setPicked(i); begin(e, { kind: 'handle', index: i, to: k.at }); }}><title>{k.name}</title></circle>)}
        {lines2 && lines2.x !== null && <path className="caught" strokeWidth={unit * 1.2} strokeDasharray={`${unit * 5}`} d={`M${lines2.x} ${-h}V${h}`} />}{lines2 && lines2.y !== null && <path className="caught" strokeWidth={unit * 1.2} strokeDasharray={`${unit * 5}`} d={`M${-w} ${lines2.y}H${w}`} />}
        {drag?.kind === 'box' && <rect className="moving" strokeWidth={unit} x={Math.min(drag.from[0], drag.to[0])} y={Math.min(drag.from[1], drag.to[1])} width={Math.abs(drag.to[0] - drag.from[0])} height={Math.abs(drag.to[1] - drag.from[1])} />}
        {drag?.kind === 'draw' && Math.hypot(drag.to[0] - drag.from[0], drag.to[1] - drag.from[1]) > unit * 3 && <Drawn part={newPart(tool!, [drag.from, drag.to], size, paint)} color={color} edge={unit} />}
        {draft.length > 0 && <>{<Drawn part={newPart('rib', [...draft, cursor], tool === 'rib' ? size : unit * 8, paint)} color={color} edge={unit * 0.6} />}{draft.map((p, i) => <circle key={i} className="corner" cx={p[0]} cy={p[1]} r={unit * 4} strokeWidth={unit * 1.5} />)}</>}
      </svg>
      <footer><span>{plural(d.parts.length, 'part')}</span>{problem && <span className="problem" role="alert">{problem}</span>}{cutting && (cut?.of !== d ? <span role="status">Working out the pieces</span> : 'error' in cut ? <span className="problem" role="alert">{cut.error}</span> : <span role="status">{plural(cut.pieces.length, 'piece')} at the size laid{weak ? <b className="problem">, {weak} with a part narrower than the limit (red)</b> : ''}</span>)}{words && <span>{words}</span>}<span className="more">Parts can overlap: the one in front is cut into those behind. The shop limits or the size of the chips are applied when you use the drawing.</span></footer>
    </section>
    <aside aria-label="Drawing details">
      <h2>{one ? NAMES[one.t] : 'Chosen parts'}</h2>
      {!sel.length && <p className="hint">Choose a part to change its stone and size.</p>}
      {box && place('Middle', [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2], ([x, y]) => by([x - (box.x0 + box.x1) / 2, y - (box.y0 + box.y1) / 2]))}
      {spot && one && place(spot.name, spot.at, p => { const made = handlesOf(one)[picked!].set(p); swap(() => [made]); })}
      {one && stonesOf(one).map(([f, code]) => <Row key={f} label={FIELD[f]}><Choice label={`Part ${FIELD[f].toLowerCase()}`} value={code} options={codes} onChange={c => set({ [f]: c })} /></Row>)}
      {sel.length > 1 && <Row label="Stone for all"><select aria-label="Stone for all" value="" onChange={e => swap(p => [stonesOf(p).length ? { ...p, s: e.target.value } as Part : p])}><option value="" disabled>Choose</option>{codes.map(([c, t]) => <option key={c} value={c}>{t}</option>)}</select></Row>}
      {one?.t === 'rib' && <>{length('Width at the start', Array.isArray(one.w) ? one.w[0] : one.w, v => set({ w: [v, Array.isArray(one.w) ? one.w[1] : one.w] }))}{length('Width at the end', Array.isArray(one.w) ? one.w[1] : one.w, v => set({ w: [Array.isArray(one.w) ? one.w[0] : one.w, v] }))}</>}
      {one?.t === 'leaf' && <>{length('Leaf width', one.w, w => set({ w }))}<Row label="Bend"><NumberInput label="Bend" unit="%" min={-100} max={100} value={(one.bend ?? 0) * 100} onChange={n => set({ bend: n / 100 })} /></Row>
        <label className="tick"><input type="checkbox" checked={one.s2 !== undefined} onChange={e => { const { s2: _, ...rest } = one; swap(() => [e.target.checked ? { ...rest, s2: paint } : rest]); }} /> Two halves in different stones</label></>}
      {one?.t === 'flower' && <><Row label="Petals"><NumberInput label="Petals" min={1} max={60} value={one.n} onChange={n => set({ n: Math.round(n) })} /></Row>{length('Petal length', one.r, r => set({ r }))}{length('Petal width', one.w, w => set({ w }))}
        <label className="tick"><input type="checkbox" checked={one.inner !== undefined} onChange={e => { const { inner: _, ...rest } = one; swap(() => [e.target.checked ? { ...rest, inner: paint } : rest]); }} /> A second ring of petals inside</label>
        <label className="tick"><input type="checkbox" checked={one.center !== undefined} onChange={e => { const { center: _, ...rest } = one; swap(() => [e.target.checked ? { ...rest, center: paint } : rest]); }} /> A center</label></>}
      {one?.t === 'disc' && length('Radius', one.r, r => set({ r }))}
      {one?.t === 'blob' && <>{length('Half the length', one.rx, rx => set({ rx }))}{length('Half the width', one.ry, ry => set({ ry }))}</>}
      {one?.t === 'ring' && <>{length('Outside radius', one.r1, r1 => set({ r1: Math.max(r1, one.r0 + 0.02) }))}{length('Inside radius', one.r0, r0 => set({ r0: Math.min(r0, one.r1 - 0.02) }))}</>}
      {one?.t === 'radial' && <Row label="Times"><NumberInput label="Times" min={1} max={720} value={one.n} onChange={n => set({ n: Math.round(n) })} /></Row>}
      {one?.t === 'shape' && <label className="tick"><input type="checkbox" checked={!!one.smooth} onChange={e => set({ smooth: e.target.checked ? 1 : 0 })} /> Smooth curves through the points</label>}
      {handles.length > 0 && points(one) > 0 && <p className="hint">Drag a point to bend it. Double-click the part to add a point, or a point to take it away.</p>}
      {one && points(long) > 0 && points(long) < points(one) && <><p className="hint">{points(one)} points{handles.length ? '' : ', too many to drag one by one'}.</p><button onClick={() => swap(() => [long!])}>Make it {points(long)} points</button></>}
      <h2>Stones</h2>
      {lines.map(c => <div key={c} className="stone"><i style={{ background: color(c) }} /><Choice label={`Stone ${c}`} value={d.stones[c]} options={STONES.some(([id]) => id === d.stones[c]) ? STONES : [[d.stones[c], d.stones[c]], ...STONES]} onChange={name => edit({ stones: { ...d.stones, [c]: name } })} />
        <button aria-label={`Remove stone ${c}`} disabled={used.includes(c)} onClick={() => { const { [c]: _, ...stones } = d.stones; if (paint === c) setPaint(d.ground); edit({ stones }); }}>×</button></div>)}
      <button onClick={() => { const c = freeCode(d); edit({ stones: { ...d.stones, [c]: 'carrara' } }); setPaint(c); }}>Add a stone</button>
      <Row label="Background"><Choice label="Background stone" value={d.ground} options={codes} onChange={ground => edit({ ground })} /></Row>
      <p className="hint">Changing a stone here changes it everywhere in the drawing. Under Tile you choose the real material it is cut from.</p>
      <h2>Drawing</h2>
      {panel ? panel.which === 'repeat' ? length('Length of a repeat', w, v => edit({ canvas: { rect: [v, h] } }), 1) : <p className="hint">A square as high as the repeat.</p> : <>
      <Row label="Name"><TextInput label="Drawing name" value={d.id} onChange={id => edit({ id })} /></Row>
      <Row label="Form"><Choice label="Form" value={'circle' in d.canvas ? 'circle' : 'rect'} options={[['rect', 'Rectangle'], ['circle', 'Round']]} onChange={f => edit({ canvas: f === 'circle' ? { circle: Math.min(w, h) / 2 } : { rect: [w, h] } })} /></Row>
      {'circle' in d.canvas ? length('Diameter', w, v => edit({ canvas: { circle: v / 2 } }), 1) : <>{length('Drawing width', w, v => edit({ canvas: { rect: [v, h] } }), 1)}{length('Drawing height', h, v => edit({ canvas: { rect: [w, v] } }), 1)}</>}
      <button onClick={() => { try { download(JSON.stringify(inlayDesign(d, 'Drawing'), null, 1) + '\n', `${d.id.replace(/[^A-Za-z0-9-]+/g, '-') || 'drawing'}.json`); } catch (e) { setProblem((e as Error).message); } }}>Save as a design file</button></>}
      <p className="hint">Draw your own work, or follow historic work. Do not trace or copy modern commercial designs.</p>
    </aside>
  </>;
}

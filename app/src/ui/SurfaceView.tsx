import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as Press } from 'react';
import { isDrawing, type FieldLayer, type InlayLayer, type Job, type MosaicLayer, type Surface } from '../core/job.ts';
import { bounds, intersect, poly, rect, signedArea, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { inlayOutline } from '../core/inlay.ts';
import { contains, cutToArea, type Piece, type SurfaceLayout } from '../core/layout.ts';
import { cutWords, edgeCuts, pulled, type Axis } from '../core/place.ts';
import { sheetLines } from '../core/sheets.ts';
import { movementArea } from '../core/surface.ts';
import { formatCut, formatLength, inches, tidy } from '../core/units.ts';
import { distances, FITS, usualSize, whyNot, type Fit } from '../core/fitted.ts';
import { isWall } from '../core/courses.ts';
import { roundOf } from '../core/round.ts';
import { FacedPieces } from './Face.tsx';
import { Icon } from './icons.tsx';
import { PlaceBar } from './PlaceBar.tsx';

type View = { x: number; y: number; scale: number }; // the surface point at the middle of the drawing, and pixels per mm
type Drag = { kind: 'pan'; from: Point; view: View } | { kind: 'tile'; layer: FieldLayer; from: Point; origin: Point } | { kind: 'corner'; index: number } | { kind: 'place'; fit: Fit } | { kind: 'size'; id: string; /** The corner of the box that stays. */ from: Point } | { kind: 'opening'; id: string; from: Point } | { kind: 'inlay'; layer: InlayLayer | MosaicLayer; from: Point; to: Point };

const path = (rings: Ring[]) => rings.map(r => 'M' + r.map(p => `${+p[0].toFixed(3)} ${+(-p[1]).toFixed(3)}`).join('L') + 'Z').join('');
export const shapes = (polys: Poly[]) => path(polys.flatMap(p => [p.outer, ...p.holes]));

const FIT_WORDS: Record<Fit, [string, string]> = { niche: ['Niche', 'Put in a niche, with its back, sill, top and sides'], valve: ['Valve', 'Cut a round hole for a valve or pipe'], outlet: ['Outlet', 'Cut out an outlet or switch'], window: ['Window', 'Put in a window'], door: ['Door', 'Put in a door'] };

/** The drawing of one surface. Surface y runs up; the drawing flips it. With no surface, or while tracing, it lets the user draw an outline. */
export function SurfaceView({ surface, layout, narrow, job, tracing, painting, moving, adding, onAdding, onPlace, picked, onPick, onSize, onMoving, onStart, onRunOn, onMeet, onLargest, onOutline, onOpening, onInlay, onDrawn, onTile }: {
  surface: Surface | null; layout: SurfaceLayout | null; narrow: Piece[]; job: Job; /** Draw an area on top of the surface instead of moving things. */ tracing: boolean;
  /** The layer whose tiles are changed by clicking them. */ painting: string | null; onTile: (p: Piece) => void;
  /** Dragging moves the tile, not the view. */ moving: boolean; onMoving: (on: boolean) => void; onStart: (id: string, origin: Point) => void; onRunOn: (l: FieldLayer) => void; onMeet: (l: FieldLayer, opening: string, axis: Axis) => void; onLargest: (l: FieldLayer, everywhere: boolean) => void;
  /** What a click puts into the wall. */ adding: Fit | null; onAdding: (kind: Fit | null) => void; onPlace: (kind: Fit, middle: Point) => void;
  /** The opening that is chosen: it shows how far it is from the edges, and corners to pull. */ picked: string | null; onPick: (id: string | null) => void; onSize: (id: string, to: Box) => void;
  onOutline: (r: Ring) => void; onOpening: (id: string, r: Ring) => void; onInlay: (id: string, center: Point) => void; onDrawn: (r: Ring) => void;
}) {
  const svg = useRef<SVGSVGElement>(null), moved = useRef(false);
  const [size, setSize] = useState<[number, number]>([0, 0]), [view, setView] = useState<View | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null), [ghost, setGhost] = useState<Ring | null>(null);
  const [drawn, setDrawn] = useState<Ring>([]), [cursor, setCursor] = useState<Point>([0, 0]);
  const snap = job.units === 'in' ? inches(1 / 4) : 5, drawSnap = surface ? snap : job.units === 'in' ? inches(1) : 10;
  const pen = !surface || tracing, wall = surface !== null && isWall(surface);
  const [hover, setHover] = useState<Point | null>(null); // the middle of what would be put in
  // Field tile that can be moved, the one in front first. The chosen one is what the bar above and the arrow keys are about.
  const fields = useMemo(() => layout?.layers.flatMap(l => l.layer.type === 'field' && l.pieces.length ? [l.layer] : []).reverse() ?? [], [layout]), [chosen, setChosen] = useState('');
  const placing = moving && !pen && !painting && !adding && fields.length > 0, own = fields.find(l => l.id === chosen) ?? fields[0];
  const dragged = drag?.kind === 'tile' && layout ? { ...drag.layer, origin: drag.origin } : null;
  // While it is dragged only the tile itself is laid again: its area does not depend on where it starts.
  const shown = useMemo(() => !layout || !dragged ? layout?.layers ?? [] : layout.layers.map(l => l.layer.id !== dragged.id ? l
    : { ...l, layer: dragged, sheets: undefined, pieces: cutToArea(dragged, job.materials.find(m => m.id === dragged.material)!, l.room, false, job).pieces }), [layout, dragged?.id, dragged?.origin[0], dragged?.origin[1]]);
  // Those beside openings first: they have less room for a label than the edges of the surface.
  const cuts = useMemo(() => shown.flatMap(l => l.layer.type === 'field' ? edgeCuts(job, l.layer, l.room, l.pieces) : []).sort((a, b) => +b.opening - +a.opening), [shown, job.rules, job.materials]);
  useLayoutEffect(() => setDrawn([]), [tracing]);

  const fit = (w: number, h: number) => {
    const b = surface ? bounds([surface.outline]) : { x0: 0, y0: 0, x1: 3000, y1: 2400 };
    const scale = Math.min(Math.max(w - 130, 50) / (b.x1 - b.x0 || 1), Math.max(h - 124, 50) / (b.y1 - b.y0 || 1));
    setView({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 + 13 / scale, scale }); // a little low, to keep clear of the tools at the top
  };
  useLayoutEffect(() => {
    const seen = new ResizeObserver(([e]) => { const { width: w, height: h } = e.contentRect; setSize([w, h]); if (w && h) fit(w, h); });
    seen.observe(svg.current!);
    return () => seen.disconnect();
  }, []);
  useLayoutEffect(() => { // React's own wheel listener cannot stop the page from scrolling
    const el = svg.current!, wheel = (e: WheelEvent) => {
      e.preventDefault();
      setView(v => {
        if (!v) return v;
        const r = el.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = r.height / 2 - (e.clientY - r.top);
        const scale = Math.min(50, Math.max(0.005, v.scale * Math.exp(-e.deltaY * 0.0015)));
        return { scale, x: v.x + dx / v.scale - dx / scale, y: v.y + dy / v.scale - dy / scale };
      });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  const zoom = (by: number) => setView(v => v && { ...v, scale: Math.min(50, Math.max(0.005, v.scale * by)) });
  const v = view ?? { x: 0, y: 0, scale: 1 }, px = 1 / v.scale;
  const at = (e: { clientX: number; clientY: number }): Point => {
    const r = svg.current!.getBoundingClientRect();
    return [v.x + (e.clientX - r.left - r.width / 2) / v.scale, v.y - (e.clientY - r.top - r.height / 2) / v.scale];
  };
  /** Where dragged tile starts: at whole steps, or at a balanced start that is close by on the screen. */
  const originTo = (d: Extract<Drag, { kind: 'tile' }>, e: Press): Point => {
    const p = at(e), step = job.units === 'in' ? inches(1 / 16) : 1, l = { ...d.layer, origin: snapped([d.layer.origin[0] + p[0] - d.from[0], d.layer.origin[1] + p[1] - d.from[1]], step) };
    return e.altKey ? l.origin : pulled(job, l, layout?.layers.find(x => x.layer.id === l.id)?.room ?? [], 7 * px);
  };
  useEffect(() => {
    if (!placing) return;
    const keys = (e: KeyboardEvent) => {
      const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, Point>)[e.key];
      if (!way || drag || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      const step = job.units === 'in' ? inches(e.shiftKey ? 1 : 1 / 8) : e.shiftKey ? 25 : 2;
      onStart(own.id, [tidy(own.origin[0] + way[0] * step), tidy(own.origin[1] + way[1] * step)]);
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  });
  const snapped = (p: Point, step: number): Point => [tidy(Math.round(p[0] / step) * step), tidy(Math.round(p[1] / step) * step)];

  /** The middle of a new opening whose lower left corner lies at a whole step. A door stands on the foot of the wall. */
  const middleAt = (kind: Fit, p: Point): Point => {
    const { width: w, height: h } = usualSize(kind, job.units), o = bounds([surface!.outline]);
    const [x, y] = kind === 'valve' ? snapped(p, snap) : snapped([p[0] - w / 2, p[1] - h / 2], snap).map((n, i) => n + [w, h][i] / 2);
    return [tidy(x), tidy(kind === 'door' ? o.y0 + h / 2 : y)];
  };
  const boxTo = ([x, y]: Point, e: Press): Box => { const [u, v] = snapped(at(e), snap); return { x0: Math.min(x, u), x1: Math.max(x, u), y0: Math.min(y, v), y1: Math.max(y, v) }; };
  const start = (e: Press, d: Drag) => { e.stopPropagation(); if (e.button) return; svg.current!.setPointerCapture(e.pointerId); moved.current = false; setDrag(d); };
  const move = (e: Press) => {
    if (pen) setCursor(snapped(at(e), drawSnap));
    if (adding && surface && !pen) setHover(middleAt(adding, at(e)));
    if (!drag || drag.kind === 'place') return;
    moved.current = true;
    if (drag.kind === 'pan') setView({ ...drag.view, x: drag.view.x - (e.clientX - drag.from[0]) / drag.view.scale, y: drag.view.y + (e.clientY - drag.from[1]) / drag.view.scale });
    else if (drag.kind === 'tile') setDrag({ ...drag, origin: originTo(drag, e) });
    else if (drag.kind === 'inlay') setDrag({ ...drag, to: inlayTo(drag, e) });
    else if (drag.kind === 'size') { const b = boxTo(drag.from, e); setGhost(rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)); }
    else setGhost(ringTo(drag, e));
  };
  const inlayTo = (d: Extract<Drag, { kind: 'inlay' }>, e: Press): Point => { const p = at(e), [x, y] = d.layer.center; return snapped([x + p[0] - d.from[0], y + p[1] - d.from[1]], snap); };
  const ringTo = (d: Extract<Drag, { kind: 'corner' | 'opening' }>, e: Press): Ring => {
    if (d.kind === 'corner') return surface!.outline.map((p, i) => i === d.index ? snapped(at(e), snap) : p);
    const o = surface!.openings.find(x => x.id === d.id)!, b = bounds([o.outline]), p = at(e), [x, y] = snapped([b.x0 + p[0] - d.from[0], b.y0 + p[1] - d.from[1]], snap);
    return o.outline.map(q => [tidy(q[0] - b.x0 + x), tidy(q[1] - b.y0 + y)]);
  };
  const end = (e: Press) => {
    // One change per drag, so one undo step. The place comes from this event: on a busy PC the last movement may not be drawn yet.
    if (drag && moved.current) {
      if (drag.kind === 'tile') { const to = originTo(drag, e); if (to.some((n, i) => n !== drag.layer.origin[i])) onStart(drag.layer.id, to); }
      if (drag.kind === 'corner') onOutline(ringTo(drag, e));
      if (drag.kind === 'opening') onOpening(drag.id, ringTo(drag, e));
      if (drag.kind === 'inlay') { const to = inlayTo(drag, e); if (to.some((n, i) => n !== drag.layer.center[i])) onInlay(drag.layer.id, to); }
    }
    if (drag?.kind === 'place') { onPlace(drag.fit, middleAt(drag.fit, at(e))); setHover(null); }
    if (drag?.kind === 'size' && moved.current) { const b = boxTo(drag.from, e); if (b.x1 - b.x0 > 5 && b.y1 - b.y0 > 5) onSize(drag.id, b); }
    if (drag?.kind === 'opening') onPick(drag.id);
    if (drag?.kind === 'pan' && !painting && Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 4) onPick(null);
    // A click, or a hand that shook a little while clicking.
    if (drag?.kind === 'pan' && painting && Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 4) {
      const p = at(e), hit = layout?.layers.find(l => l.layer.id === painting)?.pieces.find(x => contains([x.shape.outer, ...x.shape.holes], p));
      if (hit) onTile(hit);
    }
    setDrag(null); setGhost(null);
  };
  const press = (e: Press) => {
    if (adding && surface && !pen) { if (!e.button) { setHover(middleAt(adding, at(e))); start(e, { kind: 'place', fit: adding }); } return; }
    if (placing && !e.button) {
      const p = at(e), hit = layout!.layers.findLast(l => contains(l.grouted.flatMap(x => [x.outer, ...x.holes]), p))?.layer;
      if (hit?.type === 'field') { setChosen(hit.id); return start(e, { kind: 'tile', layer: hit, from: p, origin: hit.origin }); }
    }
    if (!pen) return start(e, { kind: 'pan', from: [e.clientX, e.clientY], view: v });
    if (e.button) return;
    const p = snapped(at(e), drawSnap), first = drawn[0];
    if (drawn.length >= 3 && Math.hypot(p[0] - first[0], p[1] - first[1]) * v.scale < 14) {
      onDrawn(signedArea(drawn) < 0 ? [...drawn].reverse() : drawn);
    } else if (!drawn.some(q => q[0] === p[0] && q[1] === p[1])) setDrawn([...drawn, p]);
  };
  const addCorner = (e: { clientX: number; clientY: number }, i: number) => {
    const o = surface!.outline, p = o[i], q = o[(i + 1) % o.length], c = at(e), len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    // The new corner lands exactly on the edge, a whole snap step from its start.
    const along = Math.round(((c[0] - p[0]) * (q[0] - p[0]) + (c[1] - p[1]) * (q[1] - p[1])) / len / snap) * snap;
    if (along > 0 && along < len) onOutline([...o.slice(0, i + 1), [tidy(p[0] + (q[0] - p[0]) * along / len), tidy(p[1] + (q[1] - p[1]) * along / len)], ...o.slice(i + 1)]);
  };

  const outline = surface ? drag?.kind === 'corner' && ghost ? ghost : surface.outline : [];
  const labels = (r: Ring, closed: boolean) => r.slice(0, closed ? undefined : -1).map((p, i) => {
    const q = r[(i + 1) % r.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len * v.scale < 34) return null;
    const side = closed && signedArea(r) < 0 ? -1 : 1, gap = 15 * px * side, nx = (q[1] - p[1]) / len, ny = -(q[0] - p[0]) / len;
    const x = (p[0] + q[0]) / 2 + nx * gap, y = -((p[1] + q[1]) / 2 + ny * gap);
    let turn = Math.atan2(-(q[1] - p[1]), q[0] - p[0]) * 180 / Math.PI;
    if (turn > 90 || turn <= -90) turn += 180;
    return <text key={i} className="dimension" x={x} y={y} fontSize={12 * px} transform={`rotate(${turn} ${x} ${y})`}>{formatLength(len, job.units)}</text>;
  });

  // What a setter measures: from each side of what is being placed or is chosen to the edges of the wall.
  const usual = adding && usualSize(adding, job.units), coming = usual && hover ? { x0: hover[0] - usual.width / 2, x1: hover[0] + usual.width / 2, y0: hover[1] - usual.height / 2, y1: hover[1] + usual.height / 2 } : null, chosenOne = !adding && !placing && surface?.openings.find(o => o.id === (drag?.kind === 'opening' ? drag.id : picked)) || null;
  const about: Box | null = coming ?? (chosenOne ? bounds([(drag?.kind === 'opening' || drag?.kind === 'size') && ghost ? ghost : chosenOne.outline]) : null), wrong = coming && surface ? whyNot(surface, rect(coming.x0, coming.y0, coming.x1 - coming.x0, coming.y1 - coming.y0)) : null;
  const round = adding === 'valve' || chosenOne !== null && roundOf(chosenOne) !== null; // measured to its middle
  const measures = about && surface ? distances(surface, round ? { x0: (about.x0 + about.x1) / 2, x1: (about.x0 + about.x1) / 2, y0: (about.y0 + about.y1) / 2, y1: (about.y0 + about.y1) / 2 } : about).flatMap(d => {
    const words = formatCut(d.length, job.units), wide = (words.length * 6.6 + 12) * px, high = 19 * px, level = d.end === 'left' || d.end === 'right', mid: Point = [(d.from[0] + d.to[0]) / 2, (d.from[1] + d.to[1]) / 2];
    // Beside its line where the line is too short for it.
    const at: Point = level && d.length < wide * 1.2 ? [mid[0], mid[1] + 15 * px] : !level && d.length < high * 1.4 ? [mid[0] + wide / 2 + 5 * px, mid[1]] : mid;
    return [{ ...d, words, at, wide, high }];
  }) : [];
  const taken: Box[] = [...surface?.openings.map(o => bounds([o.outline])) ?? [], ...measures.map(m => ({ x0: m.at[0] - m.wide / 2, x1: m.at[0] + m.wide / 2, y0: m.at[1] - m.high / 2, y1: m.at[1] + m.high / 2 }))]; // what the labels of the cuts keep clear of
  return <>{placing && <PlaceBar job={job} layers={fields} now={dragged ?? own} room={layout!.layers.find(l => l.layer.id === (dragged ?? own).id)?.room ?? []} onChoose={setChosen} onMove={o => onStart(own.id, o)} onRunOn={() => onRunOn(own)} onMeet={(id, axis) => onMeet(own, id, axis)} onLargest={all => onLargest(own, all)} />}
  <div className="board">
    {surface && !tracing && (fields.length > 0 || wall) && <div className="pick-tool" role="group" aria-label="Tools"><button className="bare" aria-pressed={!placing && !adding} title="Drag to look round, and drag corners and openings (V)" onClick={() => onMoving(false)}><Icon name="hand" />Look round</button>
      {fields.length > 0 && <button className="bare" aria-pressed={placing} title="Drag the tile and watch the cuts at every edge (M)" onClick={() => onMoving(true)}><Icon name="move" />Move tile</button>}
      {wall && <span className="put-in" role="group" aria-label="Put into the wall">{FITS.map(k => <button key={k} className="bare" aria-pressed={adding === k} aria-label={`Put in a ${FIT_WORDS[k][0].toLowerCase()}`} title={FIT_WORDS[k][1]} onClick={() => { setHover(null); onAdding(adding === k ? null : k); }}><Icon name={k} /><span>{FIT_WORDS[k][0]}</span></button>)}</span>}</div>}
    {adding && <p className="tip-line" role="note">{wrong ?? `Click where the ${FIT_WORDS[adding][0].toLowerCase()} goes. Its size can be changed afterwards. Esc to stop.`}</p>}
    <div className="zoom" role="group" aria-label="Zoom"><button className="bare" aria-label="Zoom in" title="Zoom in (or turn the wheel)" onClick={() => zoom(1.3)}><Icon name="plus" /></button>
      <button className="bare" aria-label="Zoom out" title="Zoom out" onClick={() => zoom(1 / 1.3)}><Icon name="minus" /></button>
      <button className="bare" aria-label="Show all of it" title="Show all of it" onClick={() => fit(...size)}><Icon name="fit" /></button></div>
    <svg ref={svg} className={adding ? 'drawing putting' : painting ? 'drawing painting' : placing ? 'drawing placing' : 'drawing'} role="img" aria-label={surface && !tracing ? `Drawing of ${surface.name}` : 'Draw an outline'}
    viewBox={`${v.x - size[0] * px / 2} ${-v.y - size[1] * px / 2} ${size[0] * px || 1} ${size[1] * px || 1}`}
    onPointerDown={press} onPointerMove={move} onPointerUp={end} onPointerLeave={() => { if (!drag) setHover(null); }} onPointerCancel={() => { setDrag(null); setGhost(null); setHover(null); }}>
    {surface && <g className={tracing ? 'behind' : undefined}>
      <path className="substrate" d={path([outline])} />
      {shown.map(l => {
        const grout = job.materials.find(m => m.id === l.layer.grout)!;
        const inlay = isDrawing(l.layer) ? l.layer : null;
        return <g key={l.layer.id} data-layer={l.layer.id} className={inlay ? 'inlay' : undefined}
          onPointerDown={inlay && !pen && !placing ? e => start(e, { kind: 'inlay', layer: inlay, from: at(e), to: inlay.center }) : undefined}>
          {/* Grout first, then all tiles of a material as one path: thousands of separate shapes would be slow. */}
          <path fill={grout.color} d={shapes(l.grouted)} />
          {[...Map.groupBy(l.pieces, p => p.material)].map(([m, own]) => <path key={m.id} className="tiles" data-material={m.id} fill={m.color} fillRule="evenodd" d={shapes(own.map(p => p.shape))} />)}
          {l.layer.type === 'field' && !dragged && [...Map.groupBy(l.pieces, p => p.material)].map(([m, own]) => <FacedPieces key={m.id} m={m} pieces={own} px={px} draw={all => shapes(all.map(p => p.shape))} />)}
          {l.sheets && <path className="sheets" strokeWidth={1.2 * px} d={shapes(sheetLines(l.sheets, l.room))} />}
        </g>;
      })}
      <path className="movement" d={shapes(intersect(movementArea(surface), [poly(outline)]))} />
      <path className="narrow" strokeWidth={1.5 * px} d={shapes((dragged ? [] : narrow).map(p => p.shape))} />
      {surface.openings.map(o => <path key={o.id} className="opening" strokeWidth={1.5 * px}
        d={path([(drag?.kind === 'opening' || drag?.kind === 'size') && drag.id === o.id && ghost ? ghost : o.outline])} data-chosen={o.id === picked || undefined} onPointerDown={e => adding ? press(e) : start(e, { kind: 'opening', id: o.id, from: at(e) })}><title>{o.name}</title></path>)}
      <path className="outline" strokeWidth={2 * px} d={path([outline])} />
      {drag?.kind !== 'corner' && !tracing && cuts.map((c, i) => {
        if (c.opening && !placing) return null; // beside a niche or window they matter while the tile is being moved
        // A small label just inside the edge, where a setter would write the size on the wall.
        // At an upright edge several sizes stand under each other, which leaves the drawing in sight.
        const level = c.end === 'bottom' || c.end === 'top', words = cutWords(c, job.units), along = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]);
        const place = (lines: string[]) => {
          const wide = (Math.max(...lines.map(l => l.trim().length)) * 6.4 + 14) * px, high = (lines.length * 14 + 5) * px;
          // In the middle of the edge, or beside it where an opening or another label is in the way.
          const spot = (t: number): Point => [c.from[0] + (c.to[0] - c.from[0]) * t + c.inward[0] * (wide / 2 + 7 * px), c.from[1] + (c.to[1] - c.from[1]) * t + c.inward[1] * (high / 2 + 7 * px)];
          const free = ([x, y]: Point) => !(c.opening && (x - wide / 2 < Math.min(...outline.map(p => p[0])) || x + wide / 2 > Math.max(...outline.map(p => p[0])))) && !taken.some(b => x + wide / 2 > b.x0 && x - wide / 2 < b.x1 && y + high / 2 > b.y0 && y - high / 2 < b.y1);
          const fits = along >= (level ? wide * 1.15 : high * 1.3) * (c.opening ? 0.75 : 1); // beside a niche there is room past its corners
          return { lines, wide, high, fits, at: [0.5, 0.35, 0.65, 0.2, 0.8].map(spot).find(free), middle: spot(0.5) };
        };
        // Where all sizes do not fit, the smallest alone: it is the one that matters.
        const all = place(level ? [words] : words.split(/(?<=, )/)), least = c.sizes.length > 1 ? place([`from ${cutWords({ ...c, full: false, sizes: [Math.min(...c.sizes)] }, job.units)}`]) : all;
        const label = [all, least].find(l => l.fits && l.at) ?? (c.opening ? undefined : [least, all].find(l => l.fits));
        if (!label) return null;
        const { lines, wide, high } = label, at = label.at ?? label.middle, [x] = at, y = -at[1];
        taken.push({ x0: x - wide / 2, x1: x + wide / 2, y0: at[1] - high / 2, y1: at[1] + high / 2 });
        return <g key={i} className={c.small ? 'cut small' : 'cut'} data-end={c.end} data-opening={c.opening || undefined}><rect x={x - wide / 2} y={y - high / 2} width={wide} height={high} rx={5 * px} strokeWidth={px} /><text fontSize={11.5 * px}>{lines.map((l, k) => <tspan key={k} x={x} y={y + (k - (lines.length - 1) / 2) * 14 * px}>{l}</tspan>)}</text></g>;
      })}
      {drag?.kind === 'inlay' && <path className="moving" strokeWidth={2 * px} d={path([inlayOutline({ ...drag.layer, center: drag.to })])} />}
      {outline.map((p, i) => { const q = outline[(i + 1) % outline.length]; return <line key={i} className="edge" x1={p[0]} y1={-p[1]} x2={q[0]} y2={-q[1]} strokeWidth={10 * px} onDoubleClick={e => addCorner(e, i)} />; })}
      {labels(outline, true)}
      {coming && <g className={wrong ? 'coming no' : 'coming'}>{adding === 'valve' ? <circle cx={hover![0]} cy={-hover![1]} r={usual!.width / 2} strokeWidth={2 * px} /> : <path strokeWidth={2 * px} d={path([rect(coming.x0, coming.y0, coming.x1 - coming.x0, coming.y1 - coming.y0)])} />}</g>}
      {measures.map(m => <g key={m.end} className="to-edge" data-end={m.end}><line x1={m.from[0]} y1={-m.from[1]} x2={m.to[0]} y2={-m.to[1]} strokeWidth={1.5 * px} />
        <rect x={m.at[0] - m.wide / 2} y={-m.at[1] - m.high / 2} width={m.wide} height={m.high} rx={5 * px} /><text x={m.at[0]} y={-m.at[1]} fontSize={12 * px}>{m.words}</text></g>)}
      {chosenOne && about && !roundOf(chosenOne) && chosenOne.outline.length === 4 && ([['x0', 'y0', 'x1', 'y1'], ['x1', 'y0', 'x0', 'y1'], ['x1', 'y1', 'x0', 'y0'], ['x0', 'y1', 'x1', 'y0']] as const).map(([x, y, ox, oy]) =>
        <rect key={x + y} className="grip" data-grip={x + y} x={about[x] - 6 * px} y={-about[y] - 6 * px} width={12 * px} height={12 * px} rx={2 * px} strokeWidth={2 * px} onPointerDown={e => start(e, { kind: 'size', id: chosenOne.id, from: [about[ox], about[oy]] })} />)}
      {!adding && outline.map((p, i) => <circle key={i} className="corner" cx={p[0]} cy={-p[1]} r={5.5 * px} strokeWidth={2 * px} onPointerDown={e => start(e, { kind: 'corner', index: i })} />)}
    </g>}
    {pen && <>
      {drawn.length > 0 && <polyline className="outline" strokeWidth={2 * px} points={[...drawn, cursor].map(p => `${p[0]},${-p[1]}`).join(' ')} />}
      {labels([...drawn, cursor], false)}
      {[...drawn, cursor].map((p, i) => <circle key={i} className="corner" cx={p[0]} cy={-p[1]} r={5.5 * px} strokeWidth={2 * px} />)}
      <text className="dimension" x={v.x} y={-v.y - size[1] * px / 2 + 28 * px} fontSize={14 * px}>Click each corner. Click the first one again to finish.</text>
    </>}
  </svg></div></>;
}

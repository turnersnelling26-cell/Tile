// Work done with the hand in the 3D view: tile, designs, borders of openings and new openings are moved on the wall itself, with the cuts written where they fall.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { bounds, offset, poly, rect, subtract, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { isWall } from '../core/courses.ts';
import { distances, FITS, usualSize, whyNot, type Fit } from '../core/fitted.ts';
import { inlayOutline } from '../core/inlay.ts';
import { isDrawing, type FieldLayer, type InlayLayer, type Job, type MosaicLayer, type Opening, type Surface } from '../core/job.ts';
import { roundOf } from '../core/round.ts';
import { contains, type SurfaceLayout } from '../core/layout.ts';
import type { Axis } from '../core/place.ts';
import { formatCut } from '../core/units.ts';
import type { LiveView } from '../view/live.ts';
import { covers, placeCuts } from './cutLabels.ts';
import { Icon } from './icons.tsx';
import { cutsOf, laidAgain, middleAt, openingAt, snapped, startAt, stepOf, useArrows } from './moving.ts';
import { PlaceBar } from './PlaceBar.tsx';
import { FIT_WORDS } from './SurfaceView.tsx';

/** What the editor does with it, the same as on the drawing. */
export type HandWork = {
  layout: SurfaceLayout | null; /** Dragging moves the tile, not the view. */ moving: boolean; onMoving: (on: boolean) => void; /** What a click puts into the wall. */ adding: Fit | null; onAdding: (kind: Fit | null) => void;
  onPlace: (kind: Fit, middle: Point) => void; onStart: (id: string, origin: Point) => void; onInlay: (id: string, center: Point) => void; onOpening: (id: string, outline: Ring) => void;
  onRunOn: (l: FieldLayer) => void; onMeet: (l: FieldLayer, opening: string, axis: Axis) => void; onLargest: (l: FieldLayer, everywhere: boolean) => void;
};
type Drag = { kind: 'tile'; layer: FieldLayer; from: Point; origin: Point } | { kind: 'inlay'; layer: InlayLayer | MosaicLayer; from: Point; to: Point } | { kind: 'opening'; opening: Opening; from: Point; to: Ring };
type Note = { key: string; words: string[]; /** Pixels on the picture. */ at: Point; wide: number; high: number; small?: boolean; lead?: [Point, Point]; end?: string; opening?: string };

const BLUE = '#3c63ff', RED = '#d2362a', PEN = 7; // mm
const line = (r: Ring): Poly[] => subtract(offset([poly(r)], PEN / 2), offset([poly(r)], -PEN / 2));
const boxRing = (b: Box): Ring => rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);

export function useRoomHand(live: RefObject<LiveView | null>, job: Job, surface: Surface | undefined, work: HandWork | undefined, walking: boolean) {
  const { layout = null, moving = false, adding = null } = work ?? {}, units = job.units, wall = !!surface && isWall(surface);
  const fields = useMemo(() => layout?.layers.flatMap(l => l.layer.type === 'field' && l.pieces.length ? [l.layer] : []).reverse() ?? [], [layout]), [chosen, setChosen] = useState('');
  const placing = moving && !adding && !walking && !!surface && fields.length > 0, putting = adding !== null && wall && !walking, own = fields.find(l => l.id === chosen) ?? fields[0];
  const [drag, setDrag] = useState<Drag | null>(null), held = useRef<Drag | null>(null), [hover, setHover] = useState<Point | null>(null);
  const hold = (d: Drag | null) => { held.current = d; setDrag(d); };
  const dragged = drag?.kind === 'tile' ? { ...drag.layer, origin: drag.origin } : null;
  const shown = useMemo(() => placing ? laidAgain(job, layout, dragged) : [], [placing, layout, dragged?.id, dragged?.origin[0], dragged?.origin[1]]);
  const cuts = useMemo(() => cutsOf(job, shown), [shown, job.rules, job.materials]);
  useArrows(placing && !drag, own, units, work?.onStart ?? (() => {}));
  const near = () => { const v = live.current, b = surface && bounds([surface.outline]); if (!v || !b) return 1; const m: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], o = v.onScreen(surface.id, m), all = ([[m[0] + 10, m[1]], [m[0], m[1] + 10]] as Point[]).map(p => { const q = v.onScreen(surface.id, p); return o && q ? 10 / Math.max(0.001, Math.hypot(q[0] - o[0], q[1] - o[1])) : 1; }); return Math.max(...all); };

  // One change for each drag, so one step to undo.
  useEffect(() => {
    const v = live.current; if (!v) return;
    v.hand = !surface || !work || !(placing || putting) ? null : putting ? {
      surface: surface.id, hover: p => setHover(p && middleAt(surface, units, adding!, p)),
      down: (p, opening) => { if (opening) return false; setHover(middleAt(surface, units, adding!, p)); return true; }, move: p => setHover(middleAt(surface, units, adding!, p)),
      up: p => { setHover(null); if (p) work.onPlace(adding!, middleAt(surface, units, adding!, p)); },
    } : {
      surface: surface.id, layer: own.id,
      down: (p, opening) => {
        const o = surface.openings.find(x => x.id === opening), hit = layout!.layers.findLast(l => contains(l.grouted.flatMap(x => [x.outer, ...x.holes]), p))?.layer;
        if (o) hold({ kind: 'opening', opening: o, from: p, to: o.outline });
        else if (hit?.type === 'field') { setChosen(hit.id); hold({ kind: 'tile', layer: hit, from: p, origin: hit.origin }); }
        else if (hit && isDrawing(hit)) hold({ kind: 'inlay', layer: hit, from: p, to: hit.center });
        else return false; // a border, or bare wall: the view turns
        return true;
      },
      move: (p, free) => { const d = held.current; if (d) hold(taken(d, p, free)); },
      up: (p, free) => {
        const last = held.current, d = last && p ? taken(last, p, free) : null; hold(null);
        const same = !d || JSON.stringify(d.kind === 'tile' ? d.origin : d.to) === JSON.stringify(d.kind === 'tile' ? d.layer.origin : d.kind === 'inlay' ? d.layer.center : d.opening.outline);
        if (same) { live.current?.ghost(surface.id, null); return; }
        if (d.kind === 'tile') work.onStart(d.layer.id, d.origin); else if (d.kind === 'inlay') work.onInlay(d.layer.id, d.to); else work.onOpening(d.opening.id, d.to);
      },
    };
    return () => { v.hand = null; };
  });
  const taken = (d: Drag, p: Point, free: boolean): Drag => d.kind === 'tile' ? { ...d, origin: startAt(job, layout, d.layer, d.from, p, 7 * near(), free) }
    : d.kind === 'inlay' ? { ...d, to: snapped([d.layer.center[0] + p[0] - d.from[0], d.layer.center[1] + p[1] - d.from[1]], stepOf(units)) } : { ...d, to: openingAt(d.opening, units, d.from, p) };
  useEffect(() => { hold(null); setHover(null); live.current?.ghost(surface?.id ?? '', null); }, [surface?.id, moving, adding, walking]);

  // What is held stands before the wall until the room is built again.
  const usual = putting && hover ? usualSize(adding!, units) : null, coming: Box | null = usual && hover ? { x0: hover[0] - usual.width / 2, x1: hover[0] + usual.width / 2, y0: hover[1] - usual.height / 2, y1: hover[1] + usual.height / 2 } : null;
  const wrong = coming && surface ? whyNot(surface, boxRing(coming)) : null, middle = (b: Box): Box => ({ x0: (b.x0 + b.x1) / 2, x1: (b.x0 + b.x1) / 2, y0: (b.y0 + b.y1) / 2, y1: (b.y0 + b.y1) / 2 }) /* pipes are measured to it */, about: Box | null = coming ? adding === 'valve' ? middle(coming) : coming : drag?.kind === 'opening' ? roundOf(drag.opening) ? middle(bounds([drag.to])) : bounds([drag.to]) : null, where = coming ? `${coming.x0} ${coming.y0}` : '';
  useEffect(() => {
    const v = live.current; if (!v || !surface) return;
    if (dragged) {
      const l = shown.find(l => l.layer.id === dragged.id)!, grout = job.materials.find(m => m.id === dragged.grout)!;
      v.ghost(surface.id, [{ shapes: l.grouted, color: grout.color }, ...[...Map.groupBy(l.pieces, p => p.material)].map(([m, own]) => ({ shapes: own.map(p => p.shape), color: m.color }))], dragged.id);
    } else if (drag?.kind === 'inlay') v.ghost(surface.id, [{ shapes: line(inlayOutline({ ...drag.layer, center: drag.to })), color: BLUE, line: true }]);
    else if (drag?.kind === 'opening') v.ghost(surface.id, [{ shapes: line(drag.to), color: BLUE, line: true }]);
    else if (putting) v.ghost(surface.id, coming ? [{ shapes: line(boxRing(coming)), color: wrong ? RED : BLUE, line: true }] : null);
  }, [drag, where]);

  // The sizes are written on the picture once the view rests; while it turns they would only flicker.
  const [notes, setNotes] = useState<Note[]>([]), rest = useRef(0), seenFrom = useRef('');
  const write = () => {
    const v = live.current; if (!v || !surface || !(placing || about)) { setNotes(n => n.length ? [] : n); return; }
    const px = near(), at = (p: Point) => v.onScreen(surface.id, p), out: Note[] = [], w = v.canvas.clientWidth, h = v.canvas.clientHeight, on = v.canvas.getBoundingClientRect();
    const bars = [...v.canvas.parentElement!.querySelectorAll('.wearing, .hand-tools')].map(b => b.getBoundingClientRect()).map(b => ({ x0: b.left - on.left, x1: b.right - on.left, y0: b.top - on.top, y1: b.bottom - on.top })); // nothing is written under them
    const add = (n: Omit<Note, 'at' | 'wide' | 'high'>, p: Point, points?: [Point, Point] | null, /** The line ends under the middle of the label: seen at an angle, its edge is not where it is on the drawing. */ under = false) => {
      const s = at(p), wide = Math.max(...n.words.map(x => x.trim().length)) * 6.6 + 14, high = n.words.length * 14 + 5, lead = points && (under ? [at(points[0]), s] : points.map(at));
      if (!s || s[0] < wide / 2 || s[0] > w - wide / 2 || s[1] < high / 2 || s[1] > h - high / 2 || bars.some(b => covers(b, { x0: s[0] - wide / 2, x1: s[0] + wide / 2, y0: s[1] - high / 2, y1: s[1] + high / 2 })) || out.some(o => Math.abs(o.at[0] - s[0]) < (o.wide + wide) / 2 + 2 && Math.abs(o.at[1] - s[1]) < (o.high + high) / 2 + 2)) return;
      out.push({ ...n, at: s, wide, high, ...lead?.every(q => q !== null) ? { lead: lead as [Point, Point] } : {} });
    };
    if (about) for (const d of distances(surface, about)) add({ key: d.end, words: [formatCut(d.length, units)], end: d.end }, [(d.from[0] + d.to[0]) / 2, (d.from[1] + d.to[1]) / 2], [d.from, d.to]);
    else {
      const labels = placeCuts(cuts, { outline: surface.outline, px, units, besideOpenings: true, drawn: shown.filter(l => l.layer.type !== 'field').flatMap(l => l.room), keepOff: surface.openings.map(o => bounds([o.outline])) }), free = v.inSight(surface.id, labels.map(l => l.at)), edge = v.inSight(surface.id, labels.map(l => l.lead?.[0] ?? l.at));
      labels.forEach((l, i) => { if (free[i]) add({ key: `${l.cut.end}${l.cut.opening ?? ''}${i}`, words: l.lines, small: l.cut.small, end: l.cut.end, opening: l.cut.opening ? '1' : undefined }, l.at, edge[i] ? l.lead : null, true); });
    }
    setNotes(out);
  };
  const latest = useRef(write); latest.current = write;
  useLayoutEffect(() => { latest.current(); }, [cuts, placing, drag, where, surface]);
  useEffect(() => {
    const v = live.current; if (!v) return;
    v.onDrawn = () => { const now = JSON.stringify([v.current(), v.canvas.clientWidth, v.canvas.clientHeight]); if (now === seenFrom.current) return; seenFrom.current = now; setNotes(n => n.length ? [] : n); clearTimeout(rest.current); rest.current = window.setTimeout(() => latest.current(), 140); };
    return () => { v.onDrawn = null; clearTimeout(rest.current); };
  }, []);

  if (!surface || !work) return { bar: null, tools: null, over: null, busy: false };
  const canvas = live.current?.canvas, now = dragged ?? own;
  return {
    busy: placing || putting,
    bar: placing && <PlaceBar job={job} layers={fields} now={now} room={layout!.layers.find(l => l.layer.id === now.id)?.room ?? []} onChoose={setChosen} onMove={o => work.onStart(own.id, o)} onRunOn={() => work.onRunOn(own)} onMeet={(id, axis) => work.onMeet(own, id, axis)} onLargest={all => work.onLargest(own, all)} />,
    tools: (fields.length > 0 || wall) && !walking && <div className="hand-tools" role="group" aria-label={`Work on ${surface.name}`}>
      {fields.length > 0 && <button className="bare" aria-pressed={placing} aria-label="Move tile" title="Drag the tile, a design or an opening on the wall and watch the cuts (M). Beside the wall a drag still turns the view" onClick={() => { work.onAdding(null); work.onMoving(!placing); }}><Icon name="move" /></button>}
      {wall && FITS.map(k => <button key={k} className="bare" aria-pressed={adding === k} aria-label={`Put in a ${FIT_WORDS[k][0].toLowerCase()}`} title={`${FIT_WORDS[k][1]}: click where it goes`} onClick={() => { setHover(null); work.onAdding(adding === k ? null : k); }}><Icon name={k} /></button>)}
    </div>,
    over: <>{putting && <p className="tip-line" role="note">{wrong ?? <>Click on {surface.name} where the {FIT_WORDS[adding!][0].toLowerCase()} goes.<span className="more"> Esc to stop.</span></>}</p>}
      {notes.length > 0 && canvas && <svg className="over-room" aria-hidden="true" style={{ left: canvas.offsetLeft, top: canvas.offsetTop, width: canvas.clientWidth, height: canvas.clientHeight }}>
        {notes.map(n => n.lead && <path key={n.key} className={about ? 'far' : 'cut-lead'} d={`M${n.lead[0]}L${n.lead[1]}`} />)}
        {notes.map(n => <g key={n.key} className={n.small ? 'cut small' : 'cut'} data-end={n.end} data-opening={n.opening}><rect x={n.at[0] - n.wide / 2} y={n.at[1] - n.high / 2} width={n.wide} height={n.high} rx={5} /><text fontSize={11.5}>{n.words.map((w, k) => <tspan key={k} x={n.at[0]} y={n.at[1] + (k - (n.words.length - 1) / 2) * 14}>{w}</tspan>)}</text></g>)}</svg>}</>,
  };
}

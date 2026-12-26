// Work done with the hand in the 3D view: tile, designs, borders of openings and new openings are moved on the wall itself, with the cuts written where they fall.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as Key, type PointerEvent as Press, type RefObject, type WheelEvent as Wheel } from 'react';
import { bounds, offset, poly, rect, rotate, subtract, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { isWall } from '../core/courses.ts';
import { distances, FITS, usualSize, whyNot, type Fit } from '../core/fitted.ts';
import { inlayOutline } from '../core/inlay.ts';
import { isDrawing, type BorderLayer, type FieldLayer, type InlayLayer, type Job, type Layer, type MosaicLayer, type Opening, type Surface } from '../core/job.ts';
import { roundOf } from '../core/round.ts';
import { contains, type SurfaceLayout } from '../core/layout.ts';
import type { Axis } from '../core/place.ts';
import { formatCut } from '../core/units.ts';
import type { LiveView } from '../view/live.ts';
import { covers, placeCuts } from './cutLabels.ts';
import { Icon } from './icons.tsx';
import { acrossOf, arrowOf, bandBox, bandOf, boxTo, cursorOf, cutsOf, drawnSize, FINGER, handlesOf, keepOut, laidAgain, middleAt, nudged, openingAt, PAST, planned, pullTo, snapped, startAt, stepOf, useArrows, type Band, type BandDrag, type Drawn, type Pull, type ShapeDrag } from './moving.ts';
import { PlaceBar } from './PlaceBar.tsx';
import { FIT_WORDS } from './SurfaceView.tsx';

/** What the editor does with it, the same as on the drawing. */
export type HandWork = {
  layout: SurfaceLayout | null; /** Dragging moves the tile, not the view. */ moving: boolean; onMoving: (on: boolean) => void; /** What a click puts into the wall. */ adding: Fit | null; onAdding: (kind: Fit | null) => void;
  onPlace: (kind: Fit, middle: Point) => void; onStart: (id: string, origin: Point) => void; onInlay: (id: string, center: Point) => void; onOpening: (id: string, outline: Ring) => void;
  /** Straight from the job: while stone is being cut, the rest still shows how it was before. */ layers: Layer[]; onBand: (l: BorderLayer, to: Band) => void; onShape: (id: string, to: Partial<ShapeDrag['to']>) => void;
  /** The layer that is open beside the drawing; one chosen on the wall is opened there, too. */ chosen: string | null; onLayer: (id: string) => void;
  onRunOn: (l: FieldLayer) => void; onMeet: (l: FieldLayer, opening: string, axis: Axis) => void; onLargest: (l: FieldLayer, everywhere: boolean) => void;
};
type Drag = { kind: 'tile'; layer: FieldLayer; from: Point; origin: Point } | { kind: 'inlay'; layer: InlayLayer | MosaicLayer; from: Point; to: Point } | { kind: 'opening'; opening: Opening; from: Point; to: Ring }
  | { kind: 'size'; opening: Opening; pull: Pull; from: Point; to: Ring } | BandDrag | ShapeDrag;
/** What can be pulled: chosen by a press on it, or just put in. */
type Picked = { kind: 'opening' | 'border' | 'drawing'; id: string };
/** A handle over the picture. `at` is where the finger takes it, `dot` how far from there the dot lies that shows it (pixels). */
type Grip = { key: string; name: string; at: Point; dot: Point; cursor: string; turns?: boolean; /** Where it is on the surface. */ spot: Point; begin: (from: Point) => Drag; /** One press of an arrow key: the point it is taken to. */ step: (dx: number, dy: number) => Point };
type Note = { key: string; words: string[]; /** Pixels on the picture. */ at: Point; wide: number; high: number; small?: boolean; /** Of what is chosen. */ size?: boolean; lead?: [Point, Point]; end?: string; opening?: string };

const BLUE = '#3c63ff', RED = '#d2362a', PEN = 7; // mm
const lineRound = (p: Poly): Poly[] => subtract(offset([p], PEN / 2), offset([p], -PEN / 2)), line = (r: Ring): Poly[] => lineRound(poly(r));
/** A line from the middle of a drawing to its top, which shows how far it is turned: a round one looks the same all the way. */
const hand = (l: Drawn, to: Pick<Drawn, 'scale' | 'rotationDeg'>): Poly => poly(rect(-PEN / 2, 0, PEN, drawnSize({ ...l, ...to })[1] / 2).map(p => { const [x, y] = rotate(p, to.rotationDeg); return [x + l.center[0], y + l.center[1]]; }));
const middleOf = (b: Box): Point => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
const boxRing = (b: Box): Ring => rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);

export function useRoomHand(live: RefObject<LiveView | null>, job: Job, surface: Surface | undefined, work: HandWork | undefined, walking: boolean) {
  const { layout = null, moving = false, adding = null } = work ?? {}, units = job.units, wall = !!surface && isWall(surface);
  const fields = useMemo(() => layout?.layers.flatMap(l => l.layer.type === 'field' && l.pieces.length ? [l.layer] : []).reverse() ?? [], [layout]), [chosen, setChosen] = useState('');
  const placing = moving && !adding && !walking && !!surface && fields.length > 0, putting = adding !== null && wall && !walking, own = fields.find(l => l.id === chosen) ?? fields[0];
  const [drag, setDrag] = useState<Drag | null>(null), held = useRef<Drag | null>(null), [hover, setHover] = useState<Point | null>(null);
  const hold = (d: Drag | null) => { held.current = d; setDrag(d); };
  const [picked, setPicked] = useState<Picked | null>(null), before = useRef<Set<string> | null>(null), pulls = !!surface && !!work && !adding && !walking;
  const chosenOpening = pulls && picked?.kind === 'opening' ? surface.openings.find(o => o.id === picked.id) : undefined, chosenLayer = pulls && picked && picked.kind !== 'opening' ? work!.layers.find(l => l.id === picked.id && l.surface === surface.id) : undefined;
  const dragged = drag?.kind === 'tile' ? { ...drag.layer, origin: drag.origin } : null;
  const shown = useMemo(() => placing ? laidAgain(job, layout, dragged) : [], [placing, layout, dragged?.id, dragged?.origin[0], dragged?.origin[1]]);
  const cuts = useMemo(() => cutsOf(job, shown), [shown, job.rules, job.materials]);
  useArrows(placing && !drag, own, units, work?.onStart ?? (() => {}));
  const near = () => { const v = live.current, b = surface && bounds([surface.outline]); if (!v || !b) return 1; const m: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], o = v.onScreen(surface.id, m), all = ([[m[0] + 10, m[1]], [m[0], m[1] + 10]] as Point[]).map(p => { const q = v.onScreen(surface.id, p); return o && q ? 10 / Math.max(0.001, Math.hypot(q[0] - o[0], q[1] - o[1])) : 1; }); return Math.max(...all); };

  // One change for each drag, so one step to undo.
  useEffect(() => {
    const v = live.current; if (!v) return;
    v.hand = !surface || !work || !(placing || putting || chosenOpening) ? null : putting ? {
      surface: surface.id, hover: p => setHover(p && middleAt(surface, units, adding!, p)),
      down: (p, opening) => { if (opening) return false; setHover(middleAt(surface, units, adding!, p)); return true; }, move: p => setHover(middleAt(surface, units, adding!, p)),
      up: p => { setHover(null); before.current = new Set(surface.openings.map(o => o.id)); if (p) work.onPlace(adding!, middleAt(surface, units, adding!, p)); },
    } : {
      surface: surface.id, layer: own?.id,
      down: (p, opening) => {
        const o = surface.openings.find(x => x.id === opening), hit = layout!.layers.findLast(l => contains(l.grouted.flatMap(x => [x.outer, ...x.holes]), p))?.layer;
        if (!placing) { if (!o || o !== chosenOpening) return false; hold({ kind: 'opening', opening: o, from: p, to: o.outline }); return true; } // one that was just put in
        setPicked(o ? { kind: 'opening', id: o.id } : hit?.type === 'border' ? { kind: 'border', id: hit.id } : hit && isDrawing(hit) ? { kind: 'drawing', id: hit.id } : null);
        if (hit && !o && (hit.type === 'border' || isDrawing(hit))) work.onLayer(hit.id);
        if (o) hold({ kind: 'opening', opening: o, from: p, to: o.outline });
        else if (hit?.type === 'field') { setChosen(hit.id); hold({ kind: 'tile', layer: hit, from: p, origin: hit.origin }); }
        else if (hit && isDrawing(hit)) hold({ kind: 'inlay', layer: hit, from: p, to: hit.center });
        else if (hit?.type === 'border' && hit.strip) hold({ kind: 'band', layer: hit, part: 'all', way: hit.strip.upright ? [1, 0] : [0, 1], from: p, to: bandOf(hit) });
        else return false; // a border that runs round, or bare wall: the view turns
        return true;
      },
      move: (p, free) => { const d = held.current; if (d) hold(taken(d, p, free)); },
      up: (p, free) => letGo(p, free),
    };
    return () => { v.hand = null; };
  });
  const surfaceNow = useRef(surface); surfaceNow.current = surface; const laidNow = useRef(layout); laidNow.current = layout;
  const letGo = (p: Point | null, free: boolean) => { const last = held.current; hold(null); finish(last && p ? taken(last, p, free) : null); };
  /** Hands on what was done. What the job does not take, such as a size there is no room for, does not stay before the wall either. */
  const finish = (d: Drag | null) => {
    if (!d || !work || !surface) { live.current?.ghost(surface?.id ?? '', null); return; }
    const [is, was]: unknown[] = d.kind === 'tile' ? [d.origin, d.layer.origin] : d.kind === 'inlay' ? [d.to, d.layer.center] : d.kind === 'opening' || d.kind === 'size' ? [d.to, d.opening.outline] : d.kind === 'band' ? [[d.to.strip, d.to.inset, d.to.width], [d.layer.strip, d.layer.inset, d.layer.width]] : [[d.to.scale, d.to.rotationDeg], [d.layer.scale, d.layer.rotationDeg]];
    if (JSON.stringify(is) === JSON.stringify(was)) { live.current?.ghost(surface.id, null); return; }
    if (d.kind === 'tile') work.onStart(d.layer.id, d.origin); else if (d.kind === 'inlay') work.onInlay(d.layer.id, d.to); else if (d.kind === 'opening' || d.kind === 'size') work.onOpening(d.opening.id, d.to);
    else if (d.kind === 'band') work.onBand(d.layer, d.to); else work.onShape(d.layer.id, d.turns ? { rotationDeg: d.to.rotationDeg } : { scale: d.to.scale });
    const of = surface, laid = layout; setTimeout(() => { if (surfaceNow.current === of && laidNow.current === laid && !held.current) live.current?.ghost(of.id, null); }, 50);
  };
  // A finger that only chooses shakes a little: up to three pixels move nothing, or a click would push what lies between two steps onto the next one.
  const taken = (d: Drag, p: Point, free: boolean, exact = false): Drag => !exact && Math.hypot(p[0] - d.from[0], p[1] - d.from[1]) < 3 * near() ? asItWas(d) : d.kind === 'size' ? { ...d, to: sized(d, p) }
    : d.kind === 'band' || d.kind === 'shape' ? pullTo(job, surface!, d, p, near(), free) : d.kind === 'tile' ? { ...d, origin: startAt(job, layout, d.layer, d.from, p, 7 * near(), free) }
    : d.kind === 'inlay' ? { ...d, to: snapped([d.layer.center[0] + p[0] - d.from[0], d.layer.center[1] + p[1] - d.from[1]], stepOf(units)) } : { ...d, to: openingAt(d.opening, units, d.from, p) };
  const asItWas = (d: Drag): Drag => d.kind === 'tile' ? { ...d, origin: d.layer.origin } : d.kind === 'inlay' ? { ...d, to: d.layer.center } : d.kind === 'opening' || d.kind === 'size' ? { ...d, to: d.opening.outline } : d.kind === 'band' ? { ...d, to: bandOf(d.layer) } : { ...d, to: { scale: d.layer.scale, rotationDeg: d.layer.rotationDeg } };
  // The finger need not take the side itself: it moves by as much as the finger does.
  const sized = (d: Extract<Drag, { kind: 'size' }>, p: Point): Ring => { const b = bounds([d.opening.outline]), [u, v] = d.pull, by: Point = [p[0] - d.from[0], p[1] - d.from[1]]; const to = boxTo(b, d.pull, [(u < 0 ? b.x0 : b.x1) + by[0], (v < 0 ? b.y0 : b.y1) + by[1]], units); return to.x1 - to.x0 > 5 && to.y1 - to.y0 > 5 ? boxRing(to) : d.to; };
  useEffect(() => { const open = placing && layout?.layers.find(l => l.layer.id === work?.chosen)?.layer; hold(null); setHover(null); setPicked(open && open.type === 'border' ? { kind: 'border', id: open.id } : open && isDrawing(open) ? { kind: 'drawing', id: open.id } : null); live.current?.ghost(surface?.id ?? '', null); }, [surface?.id, moving, adding, walking]);
  // One that was just put in can be pulled to its size at once.
  useEffect(() => { const had = before.current, now = had && surface?.openings.find(o => !had.has(o.id)); if (now) { before.current = null; setPicked({ kind: 'opening', id: now.id }); } }, [surface, adding]);
  // Esc lets go of what is held and leaves it as it was; with nothing held it puts the handles away first.
  useEffect(() => {
    if (!drag && !(picked && !placing)) return;
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); if (held.current) { pulling.current = null; hold(null); live.current?.letGo(); live.current?.ghost(surface?.id ?? '', null); } else setPicked(null); };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, [!drag, picked, placing]);

  // What is held stands before the wall until the room is built again.
  const usual = putting && hover ? usualSize(adding!, units) : null, coming: Box | null = usual && hover ? { x0: hover[0] - usual.width / 2, x1: hover[0] + usual.width / 2, y0: hover[1] - usual.height / 2, y1: hover[1] + usual.height / 2 } : null;
  const wrong = coming && surface ? whyNot(surface, boxRing(coming)) : null, middle = (b: Box): Box => ({ x0: (b.x0 + b.x1) / 2, x1: (b.x0 + b.x1) / 2, y0: (b.y0 + b.y1) / 2, y1: (b.y0 + b.y1) / 2 }) /* pipes are measured to it */, band = drag?.kind === 'band' ? { ...drag.layer, ...drag.to } : null, framed = drag?.kind === 'opening' || drag?.kind === 'size' ? drag : !drag && !placing && chosenOpening ? { opening: chosenOpening, to: chosenOpening.outline } : null,
    about: Box | null = coming ? adding === 'valve' ? middle(coming) : coming : framed ? roundOf(framed.opening) ? middle(bounds([framed.to])) : bounds([framed.to]) : band?.strip ? bandBox(band, surface!) : null, tooFar = drag?.kind === 'size' && surface ? whyNot(surface, drag.to, drag.opening.id) : null, where = coming ? `${coming.x0} ${coming.y0}` : '';
  useEffect(() => {
    const v = live.current; if (!v || !surface) return;
    if (dragged) {
      const l = shown.find(l => l.layer.id === dragged.id)!, grout = job.materials.find(m => m.id === dragged.grout)!;
      v.ghost(surface.id, [{ shapes: l.grouted, color: grout.color }, ...[...Map.groupBy(l.pieces, p => p.material)].map(([m, own]) => ({ shapes: own.map(p => p.shape), color: m.color }))], dragged.id);
    } else if (drag?.kind === 'inlay') v.ghost(surface.id, [{ shapes: line(inlayOutline({ ...drag.layer, center: drag.to })), color: BLUE, line: true }]);
    else if (drag?.kind === 'opening' || drag?.kind === 'size') v.ghost(surface.id, [{ shapes: line(drag.to), color: tooFar ? RED : BLUE, line: true }]);
    else if (drag?.kind === 'shape') v.ghost(surface.id, [{ shapes: [...line(inlayOutline({ ...drag.layer, ...drag.to })), ...drag.turns ? [hand(drag.layer, drag.to)] : []], color: BLUE, line: true }]);
    else if (band) { const p = planned(band, surface); if (p) v.ghost(surface.id, [{ shapes: lineRound(p), color: BLUE, line: true }]); }
    else if (putting) v.ghost(surface.id, coming ? [{ shapes: line(boxRing(coming)), color: wrong ? RED : BLUE, line: true }] : null);
  }, [drag, where]);

  // The sizes are written on the picture once the view rests; while it turns they would only flicker.
  const [notes, setNotes] = useState<Note[]>([]), [grips, setGrips] = useState<Grip[]>([]), pulling = useRef<string | null>(null), rest = useRef(0), seenFrom = useRef('');
  /** The size of what is chosen or being pulled, in its middle. */
  const sizeNote = (): { words: string[]; /** The first of these places that is free. */ at: Point[] } | null => {
    const f = (n: number) => formatCut(n, units);
    if (framed && !roundOf(framed.opening)) { const b = bounds([framed.to]); return { words: [`${f(b.x1 - b.x0)} × ${f(b.y1 - b.y0)}`, ...tooFar ? [tooFar] : [], ...framed.opening.ready ? ['Ready-made: this size only'] : []], at: [middleOf(b), [middleOf(b)[0], b.y0 - 26 * near()], [middleOf(b)[0], b.y1 + 26 * near()], [b.x1 + 84 * near(), middleOf(b)[1]], [b.x0 - 84 * near(), middleOf(b)[1]]] }; }
    if (!drag && chosenOpening && !roundOf(chosenOpening)) { const b = bounds([chosenOpening.outline]); return { words: [`${f(b.x1 - b.x0)} × ${f(b.y1 - b.y0)}`, ...chosenOpening.ready ? ['Ready-made: this size only'] : []], at: [middleOf(b), [middleOf(b)[0], b.y0 - 26 * near()], [middleOf(b)[0], b.y1 + 26 * near()], [b.x1 + 84 * near(), middleOf(b)[1]], [b.x0 - 84 * near(), middleOf(b)[1]]] }; }
    const l = band ?? (!drag && chosenLayer?.type === 'border' ? chosenLayer : null); if (l) { const [p, n, half] = acrossOf(l, surface!); return { words: [`${f(l.width)} wide`, ...l.strip?.span ? [`${f(l.strip.span[1] - l.strip.span[0])} long`] : []], at: [[p[0] + n[0] * l.width / 2 + half[0] * 0.5, p[1] + n[1] * l.width / 2 + half[1] * 0.5]] }; }
    const d = drag?.kind === 'shape' ? { ...drag.layer, ...drag.to } : !drag && chosenLayer && isDrawing(chosenLayer) ? chosenLayer : null; if (!d) return null;
    const [a, b] = drawnSize(d); return { words: [`${f(a)} × ${f(b)}`, ...d.rotationDeg ? [`turned ${Math.round(d.rotationDeg * 10) / 10}°`] : []], at: [[d.center[0], Math.min(...inlayOutline(d).map(p => p[1])) - 24 * near()], d.center] }; // below it, so that the drawing is seen
  };
  /** The handles of what is chosen. A corner is taken a little past it, and further where the thing is small on the picture, so that no two lie under one finger. */
  const gripsOf = (at: (p: Point) => Point | null, w: number, h: number): Grip[] => {
    const step = stepOf(units), out: Grip[] = [], put = (g: Omit<Grip, 'at' | 'dot' | 'cursor' | 'step'>, c: Point, /** Of a corner: how far it is kept from the middle each way. */ corner = false) => {
      const p = at(g.spot); if (!p) return; let [dx, dy] = [p[0] - c[0], p[1] - c[1]]; const far = Math.hypot(dx, dy) || 1;
      const q: Point = corner ? [c[0] + keepOut(dx), c[1] + keepOut(dy)] : [p[0] + dx / far * PAST, p[1] + dy / far * PAST];
      const x = Math.min(w - FINGER / 2, Math.max(FINGER / 2, q[0])), y = Math.min(h - FINGER / 2, Math.max(FINGER / 2, q[1])); if (pulling.current !== g.key && (p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h)) return; // out of the picture; the one that is held stays, or the finger would lose it
      out.push({ ...g, at: [x, y], dot: [Math.min(w - 9, Math.max(9, p[0])) - x, Math.min(h - 9, Math.max(9, p[1])) - y], cursor: g.turns ? 'grab' : cursorOf([dx, dy]), step: (dx, dy) => [g.spot[0] + dx * step, g.spot[1] + dy * step] });
    };
    const o = drag?.kind === 'size' ? { ...drag.opening, outline: drag.to } : !drag ? chosenOpening : undefined, border = drag?.kind === 'band' ? { ...drag.layer, ...drag.to } : !drag && chosenLayer?.type === 'border' ? chosenLayer : null, art = drag?.kind === 'shape' ? { ...drag.layer, ...drag.to } : !drag && chosenLayer && isDrawing(chosenLayer) ? chosenLayer : null;
    if (o && !o.ready && !roundOf(o) && o.outline.length === 4) {
      const b = bounds([o.outline]), m = middleOf(b), c = at(m), words = { x: { [-1]: 'left', 1: 'right' }, y: { [-1]: 'lower', 1: 'upper' } } as { x: Record<number, string>; y: Record<number, string> }; if (!c) return out;
      const ends = [at([b.x0, b.y0]), at([b.x1, b.y0]), at([b.x0, b.y1])], [e, u, v] = ends, long = (p: Point | null, q: Point | null) => p && q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0, room = [long(e, u), long(e, v)];
      for (const y of [-1, 0, 1] as const) for (const x of [-1, 0, 1] as const) {
        if (!x && !y || !x && room[0] < 2.2 * FINGER || !y && room[1] < 2.2 * FINGER) if (pulling.current !== `${x}/${y}`) continue;
        put({ key: `${x}/${y}`, name: `${o.name}: ${x && y ? `${words.y[y]} ${words.x[x]} corner` : `${x ? words.x[x] : words.y[y]} edge`}`, spot: [x < 0 ? b.x0 : x ? b.x1 : m[0], y < 0 ? b.y0 : y ? b.y1 : m[1]], begin: from => ({ kind: 'size', opening: chosenOpening!, pull: [x, y], from, to: chosenOpening!.outline }) }, c, !!(x && y));
      }
    }
    const own = border ?? art; if (own) { const { middle, all } = handlesOf(own, chosenLayer as BorderLayer | Drawn, surface!, near()), c = at(middle); if (c) for (const g of all) put(g, c, !g.turns); }
    return out;
  };
  const write = () => {
    const v = live.current; if (!v || !surface || !(placing || about || chosenOpening || chosenLayer)) { setNotes(n => n.length ? [] : n); setGrips(g => g.length ? [] : g); return; }
    const px = near(), at = (p: Point) => v.onScreen(surface.id, p), out: Note[] = [], w = v.canvas.clientWidth, h = v.canvas.clientHeight, on = v.canvas.getBoundingClientRect();
    const bars = [...v.canvas.parentElement!.querySelectorAll('.wearing, .hand-tools, .panels')].map(b => b.getBoundingClientRect()).map(b => ({ x0: b.left - on.left, x1: b.right - on.left, y0: b.top - on.top, y1: b.bottom - on.top })); // nothing is written under them
    const add = (n: Omit<Note, 'at' | 'wide' | 'high'>, p: Point, points?: [Point, Point] | null, /** The line ends under the middle of the label: seen at an angle, its edge is not where it is on the drawing. */ under = false, /** Written in any case, inside the picture. */ forced = false): boolean => {
      const s = at(p), wide = Math.max(...n.words.map(x => x.trim().length)) * 6.6 + 14, high = n.words.length * 14 + 5, lead = points && (under ? [at(points[0]), s] : points.map(at));
      if (s && forced) { s[0] = Math.max(wide / 2 + 4, Math.min(w - wide / 2 - 4, s[0])); s[1] = Math.max(high / 2 + 4, Math.min(h - high / 2 - 4, s[1])); }
      if (!s || !forced && (s[0] < wide / 2 || s[0] > w - wide / 2 || s[1] < high / 2 || s[1] > h - high / 2 || bars.some(b => covers(b, { x0: s[0] - wide / 2, x1: s[0] + wide / 2, y0: s[1] - high / 2, y1: s[1] + high / 2 })) || out.some(o => Math.abs(o.at[0] - s[0]) < (o.wide + wide) / 2 + 2 && Math.abs(o.at[1] - s[1]) < (o.high + high) / 2 + 2))) return false;
      out.push({ ...n, at: s, wide, high, ...lead?.every(q => q !== null) ? { lead: lead as [Point, Point] } : {} }); return true;
    };
    const all = drag && !pulling.current ? [] : gripsOf(at, w, h).filter(g => pulling.current ? g.key === pulling.current : v.inSight(surface.id, [g.spot])[0]); setGrips(now => pulling.current && !all.length ? now : all);
    bars.push(...all.map(g => ({ x0: g.at[0] - 12 + g.dot[0], x1: g.at[0] + 12 + g.dot[0], y0: g.at[1] - 12 + g.dot[1], y1: g.at[1] + 12 + g.dot[1] })));
    const size = sizeNote(), put = (p: Point, forced = false) => add({ key: 'size', words: size!.words, size: true, small: !!tooFar }, p, null, false, forced), sizes = () => size && (size.at.some(p => put(p)) || put(size.at[0], true));
    if (about) { for (const d of distances(surface, about).filter(d => !band || (d.end === 'left' || d.end === 'right') === band.strip?.upright)) add({ key: d.end, words: [formatCut(d.length, units)], end: d.end }, [(d.from[0] + d.to[0]) / 2, (d.from[1] + d.to[1]) / 2], [d.from, d.to]); sizes(); }
    else {
      sizes();
      const labels = placeCuts(cuts, { outline: surface.outline, px, units, besideOpenings: true, drawn: shown.filter(l => l.layer.type !== 'field').flatMap(l => l.room), keepOff: surface.openings.map(o => bounds([o.outline])) }), free = v.inSight(surface.id, labels.map(l => l.at)), edge = v.inSight(surface.id, labels.map(l => l.lead?.[0] ?? l.at));
      labels.forEach((l, i) => { if (free[i]) add({ key: `${l.cut.end}${l.cut.opening ?? ''}${i}`, words: l.lines, small: l.cut.small, end: l.cut.end, opening: l.cut.opening ? '1' : undefined }, l.at, edge[i] ? l.lead : null, true); });
    }
    setNotes(out);
  };
  const latest = useRef(write); latest.current = write;
  useLayoutEffect(() => { latest.current(); }, [cuts, placing, drag, where, surface, picked, layout]);
  useEffect(() => {
    const v = live.current; if (!v) return;
    v.onDrawn = () => { const now = JSON.stringify([v.current(), v.canvas.clientWidth, v.canvas.clientHeight]); if (now === seenFrom.current) return; seenFrom.current = now; setNotes(n => n.length ? [] : n); setGrips(g => g.length ? [] : g); clearTimeout(rest.current); rest.current = window.setTimeout(() => latest.current(), 140); };
    return () => { v.onDrawn = null; clearTimeout(rest.current); };
  }, []);

  const point = (e: { clientX: number; clientY: number }) => live.current?.pointAt(surface!.id, undefined, e) ?? null, ending = () => { pulling.current = null; };
  const lost = (g: Grip) => { if (pulling.current !== g.key) return; ending(); hold(null); finish(null); };
  const grip = (g: Grip) => ({
    onPointerDown: (e: Press<HTMLButtonElement>) => { if (e.button || !e.isPrimary) return; const p = point(e); if (!p) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); pulling.current = g.key; hold(g.begin(p)); },
    onPointerMove: (e: Press) => { const d = held.current, p = d && pulling.current === g.key && point(e); if (d && p) hold(taken(d, p, e.altKey)); },
    onPointerUp: (e: Press) => { if (pulling.current !== g.key) return; ending(); if (held.current) letGo(point(e), e.altKey); }, onPointerCancel: () => lost(g), onLostPointerCapture: () => lost(g),
    onKeyDown: (e: Key) => {
      const way = arrowOf(e); if (!way || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopPropagation(); if (held.current) return;
      const n = e.shiftKey ? 4 : 1, d = g.begin(g.spot);
      if (d.kind === 'size') { const b = bounds([d.opening.outline]), to = boxTo(b, d.pull, g.step(way[0] * n, way[1] * n), units); if (to.x1 - to.x0 > 5 && to.y1 - to.y0 > 5) finish({ ...d, to: boxRing(to) }); }
      else if (d.kind === 'band' || d.kind === 'shape') finish(nudged(job, surface!, d, way, n, near()));
    },
    onWheel: (e: Wheel) => { live.current?.canvas.dispatchEvent(new WheelEvent('wheel', e.nativeEvent)); },
  });
  const leave = () => { if (!placing) setPicked(null); };
  if (!surface || !work) return { bar: null, tools: null, over: null, busy: false, leave };
  const canvas = live.current?.canvas, now = dragged ?? own;
  return {
    busy: placing || putting, leave,
    bar: placing && <PlaceBar job={job} layers={fields} now={now} room={layout!.layers.find(l => l.layer.id === now.id)?.room ?? []} onChoose={setChosen} onMove={o => work.onStart(own.id, o)} onRunOn={() => work.onRunOn(own)} onMeet={(id, axis) => work.onMeet(own, id, axis)} onLargest={all => work.onLargest(own, all)} />,
    tools: (fields.length > 0 || wall) && !walking && <div className="hand-tools" role="group" aria-label={`Work on ${surface.name}`}>
      {fields.length > 0 && <button className="bare" aria-pressed={placing} aria-label="Move tile" title="Drag the tile, a design or an opening on the wall and watch the cuts (M). Beside the wall a drag still turns the view" onClick={() => { work.onAdding(null); work.onMoving(!placing); }}><Icon name="move" /></button>}
      {wall && FITS.map(k => <button key={k} className="bare" aria-pressed={adding === k} aria-label={`Put in a ${FIT_WORDS[k][0].toLowerCase()}`} title={`${FIT_WORDS[k][1]}: click where it goes`} onClick={() => { setHover(null); work.onAdding(adding === k ? null : k); }}><Icon name={k} /></button>)}
    </div>,
    over: <>{putting && <p className="tip-line" role="note">{wrong ?? <>Click on {surface.name} where the {FIT_WORDS[adding!][0].toLowerCase()} goes.<span className="more"> Esc to stop.</span></>}</p>}
      {notes.length > 0 && canvas && <svg className="over-room" aria-hidden="true" style={{ left: canvas.offsetLeft, top: canvas.offsetTop, width: canvas.clientWidth, height: canvas.clientHeight }}>
        {notes.map(n => n.lead && <path key={n.key} className={about ? 'far' : 'cut-lead'} d={`M${n.lead[0]}L${n.lead[1]}`} />)}
        {notes.map(n => <g key={n.key} className={n.size ? n.small ? 'cut size no' : 'cut size' : n.small ? 'cut small' : 'cut'} data-end={n.end} data-opening={n.opening}><rect x={n.at[0] - n.wide / 2} y={n.at[1] - n.high / 2} width={n.wide} height={n.high} rx={5} /><text fontSize={11.5}>{n.words.map((w, k) => <tspan key={k} x={n.at[0]} y={n.at[1] + (k - (n.words.length - 1) / 2) * 14}>{w}</tspan>)}</text></g>)}</svg>}
      {grips.length > 0 && canvas && <div className="grips" role="group" aria-label="Pull to another size" style={{ left: canvas.offsetLeft, top: canvas.offsetTop }}>{grips.map(g => <button key={g.key} className={`bare grip${g.turns ? ' turns' : ''}`} data-grip={g.key} aria-label={g.name} title={`${g.name}. Drag, or use the arrow keys`} {...grip(g)}
        style={{ left: g.at[0] - FINGER / 2, top: g.at[1] - FINGER / 2, cursor: g.cursor, '--x': `${g.dot[0]}px`, '--y': `${g.dot[1]}px` } as CSSProperties}><i /></button>)}</div>}</>,
  };
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as Key, type PointerEvent as Press } from 'react';
import { inlayOf, isDrawing, type BorderLayer, type FieldLayer, type InlayLayer, type Job, type Layer, type MosaicLayer, type Surface } from '../core/job.ts';
import { capsOn } from '../core/caps.ts';
import { bounds, intersect, poly, rect, signedArea, type Box, type Point, type Ring } from '../core/geometry.ts';
import { doorsOf, doorWords } from '../core/doorways.ts';
import { DoorMark } from './DoorwaysPart.tsx';
import { inlayOutline } from '../core/inlay.ts';
import { contains, type Piece, type SurfaceLayout } from '../core/layout.ts';
import type { Axis } from '../core/place.ts';
import { sheetLines } from '../core/sheets.ts';
import { movementArea } from '../core/surface.ts';
import { formatCut, formatLength, inches, tidy } from '../core/units.ts';
import { distances, FITS, usualSize, whyNot, type Fit } from '../core/fitted.ts';
import { isWall } from '../core/courses.ts';
import { roundOf } from '../core/round.ts';
import { boxOf, placeCuts } from './cutLabels.ts';
import { FacedPieces } from './Face.tsx';
import { Icon } from './icons.tsx';
import { acrossOf, arrowOf, bandBox, bandOf, cursorOf, cutsOf, drawnSize, FINGER, handlesOf, keepOut, laidAgain, middleAt, nudged, openingAt, planned, pullTo, snapped, startAt, stepOf, useArrows, type Band, type BandDrag, type Drawn, type Handle, type ShapeDrag } from './moving.ts';
import { path, shapes } from './paths.ts';
import { outlineOn, printsOn } from '../core/prints.ts';
import { PrintedTile } from './PrintedTile.tsx';
import { PlaceBar } from './PlaceBar.tsx';
import { StoneFaces } from './Stones.tsx';

type View = { x: number; y: number; scale: number }; // the surface point at the middle of the drawing, and pixels per mm
type Drag = BandDrag | ShapeDrag | { kind: 'print'; id: string; from: Point; by: Point } | { kind: 'pan'; from: Point; view: View } | { kind: 'tile'; layer: FieldLayer; from: Point; origin: Point } | { kind: 'corner'; index: number } | { kind: 'place'; fit: Fit } | { kind: 'size'; id: string; /** The corner of the box that stays. */ from: Point } | { kind: 'opening'; id: string; from: Point } | { kind: 'inlay'; layer: InlayLayer | MosaicLayer; from: Point; to: Point };

export { shapes };

export const FIT_WORDS: Record<Fit, [string, string]> = { niche: ['Niche', 'Put in a niche, with its back, sill, top and sides'], valve: ['Valve', 'Cut a round hole for a valve or pipe'], outlet: ['Outlet', 'Cut out an outlet or switch'], window: ['Window', 'Put in a window'], door: ['Door', 'Put in a door'] };

/** The drawing of one surface. Surface y runs up; the drawing flips it. With no surface, or while tracing, it lets the user draw an outline. */
export function SurfaceView({ surface, layout, narrow, job, tracing, painting, moving, adding, onAdding, onPlace, picked, onPick, onLayer, chosen: held = null, onBand, onShape, onSize, onMoving, onStart, onRunOn, onMeet, onLargest, onOutline, onOpening, onInlay, onPrint, onDrawn, onTile }: {
  surface: Surface | null; layout: SurfaceLayout | null; narrow: Piece[]; job: Job; /** Draw an area on top of the surface instead of moving things. */ tracing: boolean;
  /** The layer whose tiles are changed by clicking them. */ painting: string | null; onTile: (p: Piece) => void;
  /** Dragging moves the tile, not the view. */ moving: boolean; onMoving: (on: boolean) => void; onStart: (id: string, origin: Point) => void; onRunOn: (l: FieldLayer) => void; onMeet: (l: FieldLayer, opening: string, axis: Axis) => void; onLargest: (l: FieldLayer, everywhere: boolean) => void;
  /** What a click puts into the wall. */ adding: Fit | null; onAdding: (kind: Fit | null) => void; onPlace: (kind: Fit, middle: Point) => void;
  /** The opening that is chosen: it shows how far it is from the edges, and corners to pull. */ picked: string | null; onPick: (id: string | null) => void; /** Tile, a border or a drawing that was clicked, the uppermost there. */ onLayer: (id: string) => void; /** The layer that is open beside the drawing: a border or a drawing shows handles to pull. */ chosen?: Layer | null; onBand?: (l: BorderLayer, to: Band) => void; onShape?: (id: string, to: Partial<ShapeDrag['to']>) => void; onSize: (id: string, to: Box) => void;
  onOutline: (r: Ring) => void; onOpening: (id: string, r: Ring) => void; onInlay: (id: string, center: Point) => void; /** A picture on the tile was dragged this far. */ onPrint?: (id: string, by: Point) => void; onDrawn: (r: Ring) => void;
}) {
  const svg = useRef<SVGSVGElement>(null), moved = useRef(false);
  const [size, setSize] = useState<[number, number]>([0, 0]), [view, setView] = useState<View | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null), [ghost, setGhost] = useState<Ring | null>(null);
  const [drawn, setDrawn] = useState<Ring>([]), [cursor, setCursor] = useState<Point>([0, 0]);
  const snap = stepOf(job.units), drawSnap = surface ? snap : job.units === 'in' ? inches(1) : 10;
  const pen = !surface || tracing, wall = surface !== null && isWall(surface);
  const [hover, setHover] = useState<Point | null>(null); // the middle of what would be put in
  // Field tile that can be moved, the one in front first. The chosen one is what the bar above and the arrow keys are about.
  const fields = useMemo(() => layout?.layers.flatMap(l => l.layer.type === 'field' && l.pieces.length ? [l.layer] : []).reverse() ?? [], [layout]), [chosen, setChosen] = useState('');
  const placing = moving && !pen && !painting && !adding && fields.length > 0, own = fields.find(l => l.id === chosen) ?? fields[0];
  const dragged = drag?.kind === 'tile' && layout ? { ...drag.layer, origin: drag.origin } : null;
  // While it is dragged only the tile itself is laid again: its area does not depend on where it starts.
  const shown = useMemo(() => laidAgain(job, layout, dragged), [layout, dragged?.id, dragged?.origin[0], dragged?.origin[1]]);
  const cuts = useMemo(() => cutsOf(job, shown), [shown, job.rules, job.materials]);
  useLayoutEffect(() => setDrawn([]), [tracing]);

  const fit = (w: number, h: number) => {
    const b = surface ? bounds([surface.outline]) : { x0: 0, y0: 0, x1: 3000, y1: 2400 };
    const [beside, over, low] = w < 460 ? [72, 64, 0] : w < 760 ? [130, 144, 22] : [130, 124, 13]; // a little low, to keep clear of the tools at the top; on a phone they have a row of their own
    const scale = Math.min(Math.max(w - beside, 50) / (b.x1 - b.x0 || 1), Math.max(h - over, 50) / (b.y1 - b.y0 || 1));
    setView({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 + low / scale, scale });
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
  // The border or drawing that is open, with what is being done to it. It comes straight from the job: while stone is being cut, the rest still shows how it was before.
  const saved = !pen && !placing && !painting && !adding && onBand && surface && !surface.openings.some(o => o.id === picked) ? held && held.surface === surface.id && (held.type === 'border' || isDrawing(held)) ? held : null : null;
  const pulled = saved && (drag?.kind === 'band' || drag?.kind === 'shape' ? { ...saved, ...drag.to } as BorderLayer | Drawn : drag?.kind === 'inlay' ? { ...saved, center: drag.to } as Drawn : saved), handles = pulled && (!drag || drag.kind === 'band' || drag.kind === 'shape') ? handlesOf(pulled, saved, surface!, px) : null;
  const done = (d: BandDrag | ShapeDrag) => { if (JSON.stringify(d.to) !== JSON.stringify(d.kind === 'band' ? bandOf(d.layer) : { scale: d.layer.scale, rotationDeg: d.layer.rotationDeg })) d.kind === 'band' ? onBand!(d.layer, d.to) : onShape!(d.layer.id, d.turns ? { rotationDeg: d.to.rotationDeg } : { scale: d.to.scale }); };
  // Esc leaves it as it was.
  const pulling = drag?.kind === 'band' || drag?.kind === 'shape';
  useEffect(() => { if (!pulling) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setDrag(null); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [pulling]);
  const waits = saved !== null && layout?.layers.find(l => l.layer.id === saved.id)?.layer !== saved; // its stone is still being cut: the outline shows what it will be
  const grip = (h: Handle) => ({
    onPointerDown: (e: Press<HTMLButtonElement>) => { if (e.button || !e.isPrimary) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); moved.current = false; setDrag(h.begin(at(e))); }, onPointerMove: move, onPointerUp: end, onPointerCancel: () => setDrag(null),
    onKeyDown: (e: Key) => { const way = arrowOf(e); if (!way || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopPropagation(); if (!drag) done(nudged(job, surface!, h.begin(h.spot), way, e.shiftKey ? 4 : 1, px)); },
  });

  const originTo = (d: Extract<Drag, { kind: 'tile' }>, e: Press): Point => startAt(job, layout, d.layer, d.from, at(e), 7 * px, e.altKey);
  useArrows(placing && !drag, own, job.units, onStart);

  const middleOf = (kind: Fit, p: Point): Point => middleAt(surface!, job.units, kind, p);
  const boxTo = ([x, y]: Point, e: Press): Box => { const [u, v] = snapped(at(e), snap); return { x0: Math.min(x, u), x1: Math.max(x, u), y0: Math.min(y, v), y1: Math.max(y, v) }; };
  const start = (e: Press, d: Drag) => { e.stopPropagation(); if (e.button) return; svg.current!.setPointerCapture(e.pointerId); moved.current = false; setDrag(d); };
  const move = (e: Press) => {
    if (pen) setCursor(snapped(at(e), drawSnap));
    if (adding && surface && !pen) setHover(middleOf(adding, at(e)));
    if (!drag || drag.kind === 'place') return;
    moved.current = true;
    if (drag.kind === 'pan') setView({ ...drag.view, x: drag.view.x - (e.clientX - drag.from[0]) / drag.view.scale, y: drag.view.y + (e.clientY - drag.from[1]) / drag.view.scale });
    else if (drag.kind === 'tile') setDrag({ ...drag, origin: originTo(drag, e) });
    else if (drag.kind === 'print') setDrag({ ...drag, by: printBy(drag, e) });
    else if (drag.kind === 'inlay') setDrag({ ...drag, to: inlayTo(drag, e) });
    else if (drag.kind === 'band' || drag.kind === 'shape') setDrag(pullTo(job, surface!, drag, at(e), px, e.altKey));
    else if (drag.kind === 'size') { const b = boxTo(drag.from, e); setGhost(rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)); }
    else setGhost(ringTo(drag, e));
  };
  const printBy = (d: Extract<Drag, { kind: 'print' }>, e: Press): Point => { const p = at(e); return snapped([p[0] - d.from[0], p[1] - d.from[1]], snap); };
  const inlayTo = (d: Extract<Drag, { kind: 'inlay' }>, e: Press): Point => { const p = at(e), [x, y] = d.layer.center; return snapped([x + p[0] - d.from[0], y + p[1] - d.from[1]], snap); };
  const ringTo = (d: Extract<Drag, { kind: 'corner' | 'opening' }>, e: Press): Ring => {
    if (d.kind === 'corner') return surface!.outline.map((p, i) => i === d.index ? snapped(at(e), snap) : p);
    return openingAt(surface!.openings.find(x => x.id === d.id)!, job.units, d.from, at(e));
  };
  const end = (e: Press) => {
    // One change per drag, so one undo step. The place comes from this event: on a busy PC the last movement may not be drawn yet.
    if (drag && moved.current) {
      if (drag.kind === 'band' || drag.kind === 'shape') done(pullTo(job, surface!, drag, at(e), px, e.altKey));
      if (drag.kind === 'tile') { const to = originTo(drag, e); if (to.some((n, i) => n !== drag.layer.origin[i])) onStart(drag.layer.id, to); }
      if (drag.kind === 'corner') onOutline(ringTo(drag, e));
      if (drag.kind === 'opening') onOpening(drag.id, ringTo(drag, e));
      if (drag.kind === 'print') { const by = printBy(drag, e); if (by[0] || by[1]) onPrint?.(drag.id, by); }
      if (drag.kind === 'inlay') { const to = inlayTo(drag, e); if (to.some((n, i) => n !== drag.layer.center[i])) onInlay(drag.layer.id, to); }
    }
    if (drag?.kind === 'place') { onPlace(drag.fit, middleOf(drag.fit, at(e))); setHover(null); }
    if (drag?.kind === 'size' && moved.current) { const b = boxTo(drag.from, e); if (b.x1 - b.x0 > 5 && b.y1 - b.y0 > 5) onSize(drag.id, b); }
    if (drag?.kind === 'opening') onPick(drag.id);
    if (drag?.kind === 'pan' && !painting && Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 4) {
      onPick(null);
      const p = at(e), hit = moving ? undefined : layout?.layers.findLast(l => l.pieces.some(x => contains([x.shape.outer, ...x.shape.holes], p))); if (hit) onLayer(hit.layer.id);
    }
    if (drag?.kind === 'inlay') { onPick(null); onLayer(drag.layer.id); }
    if (drag?.kind === 'print') { const on = job.prints?.find(p => p.id === drag.id)?.layers.find(id => layout?.layers.some(l => l.layer.id === id)); if (on) onLayer(on); }
    // A click, or a hand that shook a little while clicking.
    if (drag?.kind === 'pan' && painting && Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 4) {
      const p = at(e), hit = layout?.layers.find(l => l.layer.id === painting)?.pieces.find(x => contains([x.shape.outer, ...x.shape.holes], p));
      if (hit) onTile(hit);
    }
    setDrag(null); setGhost(null);
  };
  const press = (e: Press) => {
    if (adding && surface && !pen) { if (!e.button) { setHover(middleOf(adding, at(e))); start(e, { kind: 'place', fit: adding }); } return; }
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
  const strip = !about && pulled?.type === 'border' && pulled.strip ? pulled : null, to = about ?? (strip && bandBox(strip, surface!)); // a strip only across: how high it lies
  const measures = to && surface ? distances(surface, round && about ? { x0: (about.x0 + about.x1) / 2, x1: (about.x0 + about.x1) / 2, y0: (about.y0 + about.y1) / 2, y1: (about.y0 + about.y1) / 2 } : to).filter(d => !strip || (d.end === 'left' || d.end === 'right') === strip.strip!.upright).flatMap(d => {
    const words = formatCut(d.length, job.units), wide = (words.length * 6.6 + 12) * px, high = 19 * px, level = d.end === 'left' || d.end === 'right', mid: Point = [(d.from[0] + d.to[0]) / 2, (d.from[1] + d.to[1]) / 2];
    // Beside its line where the line is too short for it.
    const at: Point = level && d.length < wide * 1.2 ? [mid[0], mid[1] + 15 * px] : !level && d.length < high * 1.4 ? [mid[0] + wide / 2 + 5 * px, mid[1]] : mid;
    return [{ ...d, words, at, wide, high }];
  }) : [];
  // The size of the border or drawing that is open: a border in its middle, a drawing below itself.
  const sized = pulled && ((): { words: string[]; at: Point; wide: number; high: number } => {
    const box = (words: string[], [x, y]: Point) => ({ words, at: [x, y] as Point, wide: (Math.max(...words.map(w => w.length)) * 6.6 + 14) * px, high: (words.length * 14 + 6) * px });
    if (pulled.type === 'border') { const [p, n, half] = acrossOf(pulled, surface!); return box([`${formatCut(pulled.width, job.units)} wide`, ...pulled.strip?.span ? [`${formatCut(pulled.strip.span[1] - pulled.strip.span[0], job.units)} long`] : []], [p[0] + n[0] * pulled.width / 2 + half[0] * 0.5, p[1] + n[1] * pulled.width / 2 + half[1] * 0.5]); }
    const [a, b] = drawnSize(pulled).map(n => formatCut(n, job.units)); return box([`${a} × ${b}`, ...pulled.rotationDeg ? [`turned ${Math.round(pulled.rotationDeg * 10) / 10}°`] : []], [pulled.center[0], Math.min(...inlayOutline(pulled).map(p => p[1])) - 24 * px]);
  })();
  // The lengths of the sides, written outside the outline.
  const sideBoxes = outline.flatMap((p, i) => { const q = outline[(i + 1) % outline.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len * v.scale < 34) return [];
    const way = signedArea(outline) < 0 ? -1 : 1, off = 15 * px * way, long = formatLength(len, job.units).length * 6.8 * px, high = 15 * px, c = Math.abs(q[0] - p[0]) / len, n = Math.abs(q[1] - p[1]) / len;
    return [boxOf({ at: [(p[0] + q[0]) / 2 + (q[1] - p[1]) / len * off, (p[1] + q[1]) / 2 - (q[0] - p[0]) / len * off], wide: long * c + high * n, high: long * n + high * c })]; });
  const cutLabels = drag?.kind === 'corner' || tracing || !surface ? [] : placeCuts(cuts, { outline, px, units: job.units, besideOpenings: placing, drawn: shown.filter(l => l.layer.type !== 'field').flatMap(l => l.room), keepOff: [...surface.openings.map(o => bounds([o.outline])), ...sideBoxes, ...measures.map(boxOf), ...sized ? [boxOf(sized)] : [], ...handles?.all.map(h => boxOf({ at: h.spot, wide: 22 * px, high: 22 * px })) ?? []] });
  return <>{placing && <PlaceBar job={job} layers={fields} now={dragged ?? own} room={layout!.layers.find(l => l.layer.id === (dragged ?? own).id)?.room ?? []} onChoose={setChosen} onMove={o => onStart(own.id, o)} onRunOn={() => onRunOn(own)} onMeet={(id, axis) => onMeet(own, id, axis)} onLargest={all => onLargest(own, all)} />}
  <div className="board">
    {surface && !tracing && (fields.length > 0 || wall) && <div className="pick-tool" role="group" aria-label="Tools"><button className="bare" aria-pressed={!placing && !adding} title="Drag to look round, and drag corners and openings (V)" onClick={() => onMoving(false)}><Icon name="hand" />Look round</button>
      {fields.length > 0 && <button className="bare" aria-pressed={placing} title="Drag the tile and watch the cuts at every edge (M)" onClick={() => onMoving(true)}><Icon name="move" />Move tile</button>}
      {wall && <span className="put-in" role="group" aria-label="Put into the wall">{FITS.map(k => <button key={k} className="bare" aria-pressed={adding === k} aria-label={`Put in a ${FIT_WORDS[k][0].toLowerCase()}`} title={FIT_WORDS[k][1]} onClick={() => { setHover(null); onAdding(adding === k ? null : k); }}><Icon name={k} /><span>{FIT_WORDS[k][0]}</span></button>)}</span>}</div>}
    {adding && <p className="tip-line" role="note">{wrong ?? <>Click where the {FIT_WORDS[adding][0].toLowerCase()} goes.<span className="more"> Its size can be changed afterwards. Esc to stop.</span></>}</p>}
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
        return <g key={l.layer.id} data-layer={l.layer.id} className={inlay || l.layer.id === saved?.id ? 'inlay' : undefined}
          onPointerDown={inlay && !pen && !placing ? e => start(e, { kind: 'inlay', layer: inlay, from: at(e), to: inlay.center }) : l.layer.id === saved?.id && saved.type === 'border' && saved.strip ? e => start(e, { kind: 'band', layer: saved, part: 'all', way: saved.strip!.upright ? [1, 0] : [0, 1], from: at(e), to: bandOf(saved) }) : undefined}>
          {/* Grout first, then all tiles of a material as one path: thousands of separate shapes would be slow. */}
          <path fill={grout.color} d={shapes(l.grouted)} />
          {[...Map.groupBy(l.pieces, p => p.material)].map(([m, own]) => <path key={m.id} className="tiles" data-material={m.id} fill={m.color} fillRule="evenodd" d={shapes(own.map(p => p.shape))} />)}
          {inlayOf(l.layer) && <StoneFaces layer={l.layer.id} pieces={l.pieces} />}
          {l.layer.type === 'field' && !dragged && [...Map.groupBy(l.pieces, p => p.material)].map(([m, own]) => <FacedPieces key={m.id} m={m} pieces={own} px={px} layer={l.layer as FieldLayer} draw={all => shapes(all.map(p => p.shape))} />)}
          {l.layer.type === 'field' && job.prints && <PrintedTile job={dragged?.id === l.layer.id ? { ...job, layers: job.layers.map(x => x.id === dragged.id ? dragged : x) } : job} layer={l.layer.id} />}
          {l.sheets && <path className="sheets" strokeWidth={1.2 * px} d={shapes(sheetLines(l.sheets, l.room))} />}
        </g>;
      })}
      {capsOn(job, surface).map(c => <path key={`${c.side.opening?.id ?? ''}/${c.side.side}`} data-cap={c.material.id} d={shapes(c.shapes)} fill={c.color} fillRule="evenodd" stroke="#8a8f91" strokeWidth={px} />)}
      <path className="movement" d={shapes(intersect(movementArea(surface), [poly(outline)]))} />
      <path className="narrow" strokeWidth={1.5 * px} d={shapes((dragged ? [] : narrow).map(p => p.shape))} />
      {onPrint && !pen && !placing && !painting && !adding && layout?.layers.flatMap(l => printsOn(job, l.layer.id).filter(p => p.lies === 'across' && p.repeat === 'none').flatMap(p => { const ring = outlineOn(job, p, l.layer.id); if (!ring) return []; const by: Point = drag?.kind === 'print' && drag.id === p.id ? drag.by : [0, 0];
        return [<path key={`${l.layer.id}/${p.id}`} className="print-grip" data-print={p.id} data-moving={by[0] !== 0 || by[1] !== 0 || undefined} strokeWidth={1.5 * px} d={path([ring.map(([x, y]): Point => [x + by[0], y + by[1]])])} onPointerDown={e => start(e, { kind: 'print', id: p.id, from: at(e), by: [0, 0] })}><title>{`${p.name}: drag to move the picture`}</title></path>]; }))}
      {surface.openings.map(o => <path key={o.id} className="opening" strokeWidth={1.5 * px}
        d={path([(drag?.kind === 'opening' || drag?.kind === 'size') && drag.id === o.id && ghost ? ghost : o.outline])} data-chosen={o.id === picked || undefined} onPointerDown={e => adding ? press(e) : start(e, { kind: 'opening', id: o.id, from: at(e) })}><title>{o.ready ? `${o.name}. Ready-made: this size only` : o.name}</title></path>)}
      <path className="outline" strokeWidth={2 * px} d={path([outline])} />
      {!dragged && doorsOf(surface).map(x => <DoorMark key={x.door.id} x={x} px={px} title={`${x.door.name}: ${doorWords(job, x).text}`} />)}
      {measures.length > 0 && <g className="far-lines">{measures.map(m => <line key={m.end} x1={m.from[0]} y1={-m.from[1]} x2={m.to[0]} y2={-m.to[1]} strokeWidth={1.5 * px} />)}</g>}
      {cutLabels.map(({ cut: c, lines, at: [x, up], wide, high, lead }, i) => { const y = -up; // a small label just inside the edge, where a setter would write the size on the wall
        return <g key={i} className={c.small ? 'cut small' : 'cut'} data-end={c.end} data-opening={c.opening || undefined}>{lead && <path className="cut-lead" strokeWidth={1.5 * px} d={`M${lead[0][0]} ${-lead[0][1]}L${lead[1][0]} ${-lead[1][1]}`} />}<rect x={x - wide / 2} y={y - high / 2} width={wide} height={high} rx={5 * px} strokeWidth={px} /><text fontSize={11.5 * px}>{lines.map((l, k) => <tspan key={k} x={x} y={y + (k - (lines.length - 1) / 2) * 14 * px}>{l}</tspan>)}</text></g>;
      })}
      {pulled && (pulling || waits) && (d => d && <path className="moving" strokeWidth={2 * px} fillRule="evenodd" d={d} />)(pulled.type === 'border' ? (b => b && shapes([b]))(planned(pulled, surface)) : path([inlayOutline(pulled)]))}
      {drag?.kind === 'inlay' && <path className="moving" strokeWidth={2 * px} d={path([inlayOutline({ ...drag.layer, center: drag.to })])} />}
      {outline.map((p, i) => { const q = outline[(i + 1) % outline.length]; return <line key={i} className="edge" x1={p[0]} y1={-p[1]} x2={q[0]} y2={-q[1]} strokeWidth={10 * px} onDoubleClick={e => addCorner(e, i)} />; })}
      {labels(outline, true)}
      {coming && <g className={wrong ? 'coming no' : 'coming'}>{adding === 'valve' ? <circle cx={hover![0]} cy={-hover![1]} r={usual!.width / 2} strokeWidth={2 * px} /> : <path strokeWidth={2 * px} d={path([rect(coming.x0, coming.y0, coming.x1 - coming.x0, coming.y1 - coming.y0)])} />}</g>}
      {measures.map(m => <g key={m.end} className="to-edge" data-end={m.end}>
        <rect x={m.at[0] - m.wide / 2} y={-m.at[1] - m.high / 2} width={m.wide} height={m.high} rx={5 * px} /><text x={m.at[0]} y={-m.at[1]} fontSize={12 * px}>{m.words}</text></g>)}
      {sized && <g className="to-edge" data-size=""><rect x={sized.at[0] - sized.wide / 2} y={-sized.at[1] - sized.high / 2} width={sized.wide} height={sized.high} rx={5 * px} /><text fontSize={12 * px}>{sized.words.map((w, k) => <tspan key={k} x={sized.at[0]} y={-sized.at[1] + (k - (sized.words.length - 1) / 2) * 14 * px}>{w}</tspan>)}</text></g>}
      {chosenOne && about && !chosenOne.ready /* comes in this size only, as in 3D */ && !roundOf(chosenOne) && chosenOne.outline.length === 4 && ([['x0', 'y0', 'x1', 'y1'], ['x1', 'y0', 'x0', 'y1'], ['x1', 'y1', 'x0', 'y0'], ['x0', 'y1', 'x1', 'y0']] as const).map(([x, y, ox, oy]) =>
        <rect key={x + y} className="grip" data-grip={x + y} x={about[x] - 6 * px} y={-about[y] - 6 * px} width={12 * px} height={12 * px} rx={2 * px} strokeWidth={2 * px} onPointerDown={e => start(e, { kind: 'size', id: chosenOne.id, from: [about[ox], about[oy]] })} />)}
      {!adding && outline.map((p, i) => <circle key={i} className="corner" cx={p[0]} cy={-p[1]} r={5.5 * px} strokeWidth={2 * px} onPointerDown={e => start(e, { kind: 'corner', index: i })} />)}
    </g>}
    {pen && <>
      {drawn.length > 0 && <polyline className="outline" strokeWidth={2 * px} points={[...drawn, cursor].map(p => `${p[0]},${-p[1]}`).join(' ')} />}
      {labels([...drawn, cursor], false)}
      {[...drawn, cursor].map((p, i) => <circle key={i} className="corner" cx={p[0]} cy={-p[1]} r={5.5 * px} strokeWidth={2 * px} />)}
      <text className="dimension" x={v.x} y={-v.y - size[1] * px / 2 + 28 * px} fontSize={14 * px}>Click each corner. Click the first one again to finish.</text>
    </>}
  </svg>
    {handles && <div className="grips on-drawing" role="group" aria-label="Pull to another size">{handles.all.map(h => { const [mx, my] = handles.middle, seen = ([x, y]: Point): Point => [(x - v.x) * v.scale + size[0] / 2, (v.y - y) * v.scale + size[1] / 2], p = seen(h.spot), c = seen([mx, my]), dx = p[0] - c[0], dy = p[1] - c[1], [x, y]: Point = h.turns ? p : [c[0] + keepOut(dx), c[1] + keepOut(dy)];
      return p[0] < 0 || p[1] < 0 || p[0] > size[0] || p[1] > size[1] ? null : <button key={h.key} className={`bare grip${h.turns ? ' turns' : ''}`} data-grip={h.key} aria-label={h.name} title={`${h.name}. Drag, or use the arrow keys`} {...grip(h)} style={{ left: x - FINGER / 2, top: y - FINGER / 2, cursor: h.turns ? 'grab' : cursorOf([dx, dy]), '--x': `${p[0] - x}px`, '--y': `${p[1] - y}px` } as CSSProperties}><i /></button>; })}</div>}
  </div></>;
}

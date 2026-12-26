// What moving something on a surface means, the same on the drawing and in 3D: where it lands, what the tile looks like on the way, and the keys.
import { useEffect } from 'react';
import { inches, tidy, type Units } from '../core/units.ts';
import { isTile, type BorderLayer, type FieldLayer, type InlayLayer, type Job, type MosaicLayer, type Opening, type Surface } from '../core/job.ts';
import { bounds, rotate, signedArea, simplify, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { onRow, planBorder } from '../core/border.ts';
import { designSize } from '../core/inlayDesign.ts';
import { cutToArea, type SurfaceLayout } from '../core/layout.ts';
import { edgeCuts, pulled, type EdgeCut } from '../core/place.ts';
import { usualSize, type Fit } from '../core/fitted.ts';

export const snapped = (p: Point, step: number): Point => [tidy(Math.round(p[0] / step) * step), tidy(Math.round(p[1] / step) * step)];
/** What openings and designs snap to. */
export const stepOf = (units: Units): number => units === 'in' ? inches(1 / 4) : 5;

/** Where dragged tile starts: at whole steps, or at a balanced start no further away than `near` mm. */
export function startAt(job: Job, layout: SurfaceLayout | null, layer: FieldLayer, from: Point, to: Point, near: number, free: boolean): Point {
  const l = { ...layer, origin: snapped([layer.origin[0] + to[0] - from[0], layer.origin[1] + to[1] - from[1]], job.units === 'in' ? inches(1 / 16) : 1) };
  return free ? l.origin : pulled(job, l, layout?.layers.find(x => x.layer.id === l.id)?.room ?? [], near);
}
/** mm: how far the area may be from the true one while tile is dragged. A drawn border or medallion has a thousand corners, and each tile was cut against all of them: 65 ms instead of 9. Straight edges stay exact. */
const ROUGH = 0.2, rough = new WeakMap<Poly[], Poly[]>();
const roughly = (room: Poly[]): Poly[] => { const had = rough.get(room); if (had) return had; const made = room.map(p => ({ outer: simplify(p.outer, ROUGH), holes: p.holes.map(h => simplify(h, ROUGH)) })); rough.set(room, made); return made; };
/** The layers with the dragged one laid again. Only the tile itself: its area does not depend on where it starts. */
export const laidAgain = (job: Job, layout: SurfaceLayout | null, dragged: FieldLayer | null): SurfaceLayout['layers'] => !layout || !dragged ? layout?.layers ?? [] : layout.layers.map(l => l.layer.id !== dragged.id ? l
  : { ...l, layer: dragged, sheets: undefined, pieces: cutToArea(dragged, job.materials.find(m => m.id === dragged.material)!, roughly(l.room), false, job).pieces });
export const cutsOf = (job: Job, layers: SurfaceLayout['layers']): EdgeCut[] => layers.flatMap(l => l.layer.type === 'field' ? edgeCuts(job, l.layer, l.room, l.pieces) : []);

/** The middle of a new opening whose lower left corner lies at a whole step. A door stands on the foot of the wall. */
export function middleAt(surface: Surface, units: Units, kind: Fit, p: Point): Point {
  const { width: w, height: h } = usualSize(kind, units), o = bounds([surface.outline]), step = stepOf(units);
  const [x, y] = kind === 'valve' ? snapped(p, step) : snapped([p[0] - w / 2, p[1] - h / 2], step).map((n, i) => n + [w, h][i] / 2);
  return [tidy(x), tidy(kind === 'door' ? o.y0 + h / 2 : y)];
}
/** An opening taken from one point to another, its lower left corner at a whole step. */
export function openingAt(o: Opening, units: Units, from: Point, to: Point): Ring {
  const b = bounds([o.outline]), [x, y] = snapped([b.x0 + to[0] - from[0], b.y0 + to[1] - from[1]], stepOf(units));
  return o.outline.map(q => [tidy(q[0] - b.x0 + x), tidy(q[1] - b.y0 + y)]);
}

/** Which side is pulled: -1 the left or lower one, 1 the right or upper one, 0 neither. */
export type Pull = [-1 | 0 | 1, -1 | 0 | 1];
/** A box pulled by a side or a corner to a point: that side goes to a whole step, the opposite one stays. */
export function boxTo(b: Box, [u, v]: Pull, to: Point, units: Units): Box {
  const [x, y] = snapped(to, stepOf(units)), side = (way: number, low: number, high: number, n: number): [number, number] => { if (!way) return [low, high]; const stays = way < 0 ? high : low; return [Math.min(stays, n), Math.max(stays, n)]; };
  const [x0, x1] = side(u, b.x0, b.x1, x), [y0, y1] = side(v, b.y0, b.y1, y);
  return { x0, x1, y0, y1 };
}

/** Which part of a border is held: all of it, or the edge that is lower, left or outer (`near`), or the one opposite (`far`); of a strip also its two ends, the left or lower one (`start`) and the other (`end`). */
export type BandPart = 'all' | 'near' | 'far' | 'start' | 'end';
export type Band = Pick<BorderLayer, 'strip' | 'inset' | 'width'>;
/** A border pulled by `by` mm across its band. A strip that is moved goes to a whole step or, within `reach` mm, to a joint of the tile under it; an edge makes the band a whole number of steps wide, or of rows. */
export function bandBy(job: Job, l: BorderLayer, part: BandPart, by: number, reach: number, free: boolean): Band {
  const step = stepOf(job.units), whole = (n: number) => tidy(Math.round(n / step) * step), { strip, inset } = l;
  if (part === 'start' || part === 'end') {
    // Ends go to whole steps; pulled out to both edges of the surface it runs from edge to edge again.
    const surface = job.surfaces.find(s => s.id === l.surface); if (!strip || !surface) return bandOf(l);
    const b = bounds([l.region ?? surface.outline]), [low, high] = strip.upright ? [b.y0, b.y1] : [b.x0, b.x1], [from, to] = strip.span ?? [low, high], put = (n: number, edge: number) => Math.abs(n - edge) <= Math.max(reach, step / 2) ? edge : whole(n - low) + low, least = 4 * step;
    const span: [number, number] = part === 'start' ? [tidy(Math.min(to - least, Math.max(low, put(from + by, low)))), to] : [from, tidy(Math.max(from + least, Math.min(high, put(to + by, high))))];
    return { strip: { ...strip, span: span[0] <= low && span[1] >= high ? null : span }, inset, width: l.width };
  }
  if (part === 'all') {
    if (!strip) return { strip, inset, width: l.width };
    const put = { ...l, strip: { ...strip, at: strip.at + by } }, field = job.layers.slice(0, job.layers.findIndex(x => x.id === l.id)).findLast((x): x is FieldLayer => x.type === 'field' && x.surface === l.surface);
    const row = free || !field ? null : onRow(put, field, job.materials.find(m => m.id === field.material)!);
    return { strip: { ...strip, at: row !== null && Math.abs(row - put.strip.at) <= reach ? tidy(row) : whole(put.strip.at) }, inset, width: l.width };
  }
  const wide = l.width + (part === 'far' ? by : -by), most = strip || part === 'far' ? 1e4 : l.width + inset, fill = l.fill, tile = fill.type === 'tile' ? job.materials.find(m => m.id === fill.material && isTile(m)) : undefined;
  const row = tile && fill.type === 'tile' ? tile.size[fill.across ? 0 : 1] : 0, rows = Math.max(1, Math.round((wide + l.joint) / (row + l.joint))) * (row + l.joint) - l.joint;
  const width = tidy(Math.min(most, Math.max(5, !free && row && Math.abs(rows - wide) <= reach ? rows : Math.max(step, whole(wide))))), grown = width - l.width;
  return part === 'far' ? { strip, inset, width } : strip ? { strip: { ...strip, at: tidy(strip.at - grown) }, inset, width } : { strip, inset: tidy(inset - grown), width };
}

export type Drawn = InlayLayer | MosaicLayer;
export const drawnSize = (l: Drawn): [number, number] => designSize(l.design).map(n => inches(n) * l.scale) as [number, number];
/** A drawing pulled by a corner from one point to another: its middle stays, and it becomes a whole number of steps wide. */
export function scaleTo(l: Drawn, units: Units, from: Point, to: Point): number {
  const off = (p: Point) => Math.hypot(p[0] - l.center[0], p[1] - l.center[1]), was = inches(designSize(l.design)[0]), step = stepOf(units), wide = Math.max(step, Math.round(was * l.scale * off(to) / Math.max(1, off(from)) / step) * step);
  return Math.min(50, Math.max(0.02, wide / was));
}
/** A drawing turned round its middle, to whole degrees, or to the nearest 15 when that is close. */
export function turnTo(l: Drawn, from: Point, to: Point, free: boolean): number {
  const way = (p: Point) => Math.atan2(p[1] - l.center[1], p[0] - l.center[0]) * 180 / Math.PI, deg = l.rotationDeg + way(to) - way(from), near = Math.round(deg / 15) * 15;
  const n = ((!free && Math.abs(near - deg) < 3 ? near : Math.round(deg)) % 360 + 540) % 360 - 180; return n === -180 ? 180 : n + 0;
}

// ---- Handles of borders and drawings ----
/** Pixels: room for a finger, and how far past the corner it is taken, so that it does not cover the corner. */
export const FINGER = 44, PAST = 12;
/** Of a corner, in pixels from the middle of the thing: how far out the finger takes it, so that no two lie under one finger where the thing is small. */
export const keepOut = (n: number): number => Math.abs(n) < 0.5 ? 0 : Math.sign(n || 1) * Math.max(Math.abs(n) + PAST * 0.75, FINGER / 2 + 1);
export const cursorOf = ([x, y]: Point): string => ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 4) + 4) % 4];
export const bandOf = ({ strip, inset, width }: BorderLayer): Band => ({ strip, inset, width });
/** The box of a straight strip on its surface. */
export const bandBox = (l: BorderLayer, s: Surface): Box => { const b = bounds([l.region ?? s.outline]), { upright, at, span } = l.strip!; return upright ? { x0: at, x1: at + l.width, y0: span?.[0] ?? b.y0, y1: span?.[1] ?? b.y1 } : { x0: span?.[0] ?? b.x0, x1: span?.[1] ?? b.x1, y0: at, y1: at + l.width }; };
/** The band of a border as it would be, or null where it does not fit. */
export const planned = (l: BorderLayer, s: Surface): Poly | null => { try { return planBorder(l, l.region ?? s.outline).band; } catch { return null; } };
/** The side in which most of a border runs: the longest one of what it follows. */
const longest = (r: Ring): [Point, Point] => r.map((p, i): [Point, Point] => [p, r[(i + 1) % r.length]]).reduce((a, b) => Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1]) > Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]) + 0.01 ? b : a);
/** The middle of the near edge of a border where it is longest, straight across it, and half of its way along. */
export const acrossOf = (l: BorderLayer, s: Surface): [Point, Point, Point] => {
  if (l.strip) { const b = bandBox(l, s), up = l.strip.upright; return up ? [[b.x0, (b.y0 + b.y1) / 2], [1, 0], [0, (b.y1 - b.y0) / 2]] : [[(b.x0 + b.x1) / 2, b.y0], [0, 1], [(b.x1 - b.x0) / 2, 0]]; }
  const r = l.region ?? s.outline, [p, q] = longest(r), len = Math.hypot(q[0] - p[0], q[1] - p[1]), along: Point = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n: Point = signedArea(r) > 0 ? [-along[1], along[0]] : [along[1], -along[0]];
  return [[(p[0] + q[0]) / 2 + n[0] * l.inset, (p[1] + q[1]) / 2 + n[1] * l.inset], n, [along[0] * len / 2, along[1] * len / 2]];
};

export type BandDrag = { kind: 'band'; layer: BorderLayer; part: BandPart; /** Straight across the band, towards its far edge; for an end, along it. */ way: Point; from: Point; to: Band };
export type ShapeDrag = { kind: 'shape'; layer: Drawn; turns: boolean; from: Point; to: Pick<Drawn, 'scale' | 'rotationDeg'> };
export type Handle = { key: string; name: string; turns?: boolean; /** Where it is on the surface. */ spot: Point; begin: (from: Point) => BandDrag | ShapeDrag };
/** What a border or drawing can be pulled by. `now`: as it looks, `is`: as the job has it; `px`: millimetres to a pixel. */
export function handlesOf(now: BorderLayer | Drawn, is: BorderLayer | Drawn, surface: Surface, px: number): { middle: Point; all: Handle[] } {
  if (now.type === 'border') {
    const [p, n, half] = acrossOf(now, surface), { strip, width: w } = now, own = is as BorderLayer, mid: Point = [p[0] + n[0] * w / 2, p[1] + n[1] * w / 2];
    const ends = strip ? (['start', 'end'] as const).map((part): Handle => { const k = part === 'end' ? 1 : -1; return { key: part, name: `${now.name}: ${strip.upright ? k < 0 ? 'lower' : 'upper' : k < 0 ? 'left' : 'right'} end`, spot: [mid[0] + half[0] * k, mid[1] + half[1] * k], begin: from => ({ kind: 'band', layer: own, part, way: strip.upright ? [0, 1] : [1, 0], from, to: bandOf(own) }) }; }) : [];
    return { middle: mid, all: [...(['near', 'far'] as const).map((part): Handle => ({ key: part, name: `${now.name}: ${strip ? strip.upright ? part === 'near' ? 'left edge' : 'right edge' : part === 'near' ? 'lower edge' : 'upper edge' : part === 'near' ? 'outer edge' : 'inner edge'}`,
      spot: part === 'near' ? p : [p[0] + n[0] * w, p[1] + n[1] * w], begin: from => ({ kind: 'band', layer: own, part, way: n, from, to: bandOf(own) }) })), ...ends] };
  }
  const [a, b] = drawnSize(now), k = 'circle' in now.design.canvas ? Math.SQRT1_2 : 1, own = is as Drawn, turned = (p: Point): Point => { const q = rotate(p, now.rotationDeg); return [q[0] + now.center[0], q[1] + now.center[1]]; };
  const begin = (turns: boolean) => (from: Point): ShapeDrag => ({ kind: 'shape', layer: own, turns, from, to: { scale: own.scale, rotationDeg: own.rotationDeg } });
  return { middle: now.center, all: [...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]): Handle => ({ key: `size ${x} ${y}`, name: `${now.name}: size`, spot: turned([x * a / 2 * k, y * b / 2 * k]), begin: begin(false) })),
    { key: 'turn', name: `${now.name}: turn`, turns: true, spot: turned([0, b / 2 + 34 * px]), begin: begin(true) }] };
}
/** A border or drawing pulled to a point. Where a border does not fit, it stays as it was before. */
export function pullTo<D extends BandDrag | ShapeDrag>(job: Job, surface: Surface, d: D, p: Point, px: number, free: boolean): D {
  if (d.kind === 'shape') return { ...d, to: d.turns ? { scale: d.layer.scale, rotationDeg: turnTo(d.layer, d.from, p, free) } : { scale: scaleTo(d.layer, job.units, d.from, p), rotationDeg: d.layer.rotationDeg } };
  const to = bandBy(job, d.layer, d.part, (p[0] - d.from[0]) * d.way[0] + (p[1] - d.from[1]) * d.way[1], 7 * px, free); return planned({ ...d.layer, ...to }, surface) ? { ...d, to } : d;
}
/** One press of an arrow key on a handle, `n` steps at once. */
export function nudged<D extends BandDrag | ShapeDrag>(job: Job, surface: Surface, d: D, way: Point, n: number, px: number): D {
  const step = stepOf(job.units); if (d.kind === 'band') return pullTo(job, surface, d, [d.from[0] + way[0] * n * step, d.from[1] + way[1] * n * step], px, true);
  const more = (way[0] + way[1]) * n; return { ...d, to: d.turns ? { scale: d.layer.scale, rotationDeg: (d.layer.rotationDeg - more + 540) % 360 - 180 } : { scale: d.layer.scale * Math.max(0.1, 1 + more * step / drawnSize(d.layer)[0]), rotationDeg: d.layer.rotationDeg } };
}
export const arrowOf = (e: { key: string }): Point | undefined => ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, Point>)[e.key];

/** The arrow keys move the tile a little, with Shift further. */
export function useArrows(on: boolean, layer: FieldLayer | undefined, units: Units, onStart: (id: string, origin: Point) => void) {
  useEffect(() => {
    if (!on || !layer) return;
    const keys = (e: KeyboardEvent) => {
      const way = arrowOf(e);
      if (!way || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      const step = units === 'in' ? inches(e.shiftKey ? 1 : 1 / 8) : e.shiftKey ? 25 : 2;
      onStart(layer.id, [tidy(layer.origin[0] + way[0] * step), tidy(layer.origin[1] + way[1] * step)]);
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  });
}

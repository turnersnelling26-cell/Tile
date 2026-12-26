// What moving something on a surface means, the same on the drawing and in 3D: where it lands, what the tile looks like on the way, and the keys.
import { useEffect } from 'react';
import { inches, tidy, type Units } from '../core/units.ts';
import { isTile, type BorderLayer, type FieldLayer, type InlayLayer, type Job, type MosaicLayer, type Opening, type Surface } from '../core/job.ts';
import { bounds, simplify, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { onRow } from '../core/border.ts';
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

/** Which part of a border is held: all of it, or the edge that is lower, left or outer (`near`), or the one opposite (`far`). */
export type BandPart = 'all' | 'near' | 'far';
export type Band = Pick<BorderLayer, 'strip' | 'inset' | 'width'>;
/** A border pulled by `by` mm across its band. A strip that is moved goes to a whole step or, within `reach` mm, to a joint of the tile under it; an edge makes the band a whole number of steps wide, or of rows. */
export function bandBy(job: Job, l: BorderLayer, part: BandPart, by: number, reach: number, free: boolean): Band {
  const step = stepOf(job.units), whole = (n: number) => tidy(Math.round(n / step) * step), { strip, inset } = l;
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

type Drawn = InlayLayer | MosaicLayer;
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

/** The arrow keys move the tile a little, with Shift further. */
export function useArrows(on: boolean, layer: FieldLayer | undefined, units: Units, onStart: (id: string, origin: Point) => void) {
  useEffect(() => {
    if (!on || !layer) return;
    const keys = (e: KeyboardEvent) => {
      const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, Point>)[e.key];
      if (!way || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      const step = units === 'in' ? inches(e.shiftKey ? 1 : 1 / 8) : e.shiftKey ? 25 : 2;
      onStart(layer.id, [tidy(layer.origin[0] + way[0] * step), tidy(layer.origin[1] + way[1] * step)]);
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  });
}

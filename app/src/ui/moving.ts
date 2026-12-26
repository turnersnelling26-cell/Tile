// What moving something on a surface means, the same on the drawing and in 3D: where it lands, what the tile looks like on the way, and the keys.
import { useEffect } from 'react';
import { inches, tidy, type Units } from '../core/units.ts';
import type { FieldLayer, Job, Opening, Surface } from '../core/job.ts';
import { bounds, type Point, type Ring } from '../core/geometry.ts';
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
/** The layers with the dragged one laid again. Only the tile itself: its area does not depend on where it starts. */
export const laidAgain = (job: Job, layout: SurfaceLayout | null, dragged: FieldLayer | null): SurfaceLayout['layers'] => !layout || !dragged ? layout?.layers ?? [] : layout.layers.map(l => l.layer.id !== dragged.id ? l
  : { ...l, layer: dragged, sheets: undefined, pieces: cutToArea(dragged, job.materials.find(m => m.id === dragged.material)!, l.room, false, job).pieces });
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

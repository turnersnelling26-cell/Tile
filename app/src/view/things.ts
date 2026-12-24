// The shapes of the things that stand in the room. They only make a picture readable: doors, handles and panels are drawn to our own taste.
import type { BufferGeometry } from 'three';
import type { Thing } from '../core/job.ts';
import { poly, rect, type Poly, type Point } from '../core/geometry.ts';
import { solids } from './solid.ts';

/** `metal` is drawn like brushed steel, whatever the color of the thing, and `clear` lets most light through and mirrors the rest. */
export type Part = { name: string; geometry: BufferGeometry; metal?: boolean; clear?: boolean };
/** mm */
const GAP = 3, RAIL = 57, FRONT = 20, TOE = 100, DOOR = 460;

/** A front with a sunken panel, or a flat one when it is too small for that. */
const front = (x: number, y: number, w: number, h: number, rail = RAIL): { frame: Poly; panel: Poly[] } => {
  const outer = rect(x, y, w, h), inner = rect(x + rail, y + rail, w - 2 * rail, h - 2 * rail);
  return w > 3 * rail && h > 3 * rail ? { frame: { outer, holes: [inner.reverse()] }, panel: [poly(rect(x + rail, y + rail, w - 2 * rail, h - 2 * rail))] } : { frame: poly(outer), panel: [] };
};

/** In the thing's own directions: across, up, and out from the wall behind it. */
export function partsOf({ kind, size: [w, d, h] }: Pick<Thing, 'kind' | 'size'>): Part[] {
  const block = (name: string, shapes: Poly[], low: number, high: number, ease = 1, metal = false): Part => ({ name, geometry: solids(shapes.map(shape => ({ shape })), low, high, ease), metal });
  const bar = (x: number, y: number, long: number, upright: boolean) => poly(upright ? rect(x - 5, y, 10, long) : rect(x - long / 2, y - 5, long, 10));
  if (kind === 'wall-cabinets' || kind === 'base-cabinets') {
    const base = kind === 'base-cabinets', foot = base && h > 3 * TOE ? TOE : 0, deep = Math.max(d - FRONT, d / 2), count = Math.max(1, Math.round(w / DOOR)), wide = w / count, drawer = base && h > 600 ? 160 : 0;
    const fronts = [], bars: Poly[] = [];
    for (let i = 0; i < count; i++) {
      const x = i * wide + GAP / 2, y = foot + GAP / 2, high = h - foot - drawer - GAP, one = wide - GAP;
      fronts.push(front(x, y, one, high));
      if (drawer) { fronts.push(front(x, h - drawer + GAP / 2, one, drawer - GAP)); bars.push(bar(x + one / 2, h - drawer / 2, Math.min(140, one / 2), false)); }
      // Doors open in pairs from the middle; a last one alone has its handle at the right.
      const long = Math.min(140, high / 3), side = i % 2 === 1 ? x + RAIL / 2 : x + one - RAIL / 2;
      bars.push(bar(side, base ? y + high - RAIL - long : y + RAIL, long, true));
    }
    return [block('body', [poly(rect(0, foot, w, h - foot))], 0, deep), ...foot ? [block('foot', [poly(rect(0, 0, w, foot))], 0, Math.max(deep - 60, deep / 2), 0)] : [],
      block('fronts', fronts.map(f => f.frame), deep, d, 1.5), block('panels', fronts.flatMap(f => f.panel), deep, deep + (d - deep) * 0.5, 0), block('handles', bars, d + 18, d + 28, 2, true)];
  }
  if (kind === 'hood') {
    // A straight lip, a front that slopes back, and the duct cover above it.
    const lip = Math.min(60, h / 4), slope = Math.min(h - lip, Math.max(h * 0.3, 120)), duct = Math.min(w, 300), back = Math.min(d, 280);
    const canopy = solids([{ shape: poly(rect(0, lip, w, slope)) }], 0, d, 0, ([x, y]: Point, out) => [x, y > lip + slope / 2 && out > d / 2 ? lip + 0.5 : y]);
    canopy.computeVertexNormals();
    return [block('lip', [poly(rect(0, 0, w, lip))], 0, d), { name: 'canopy', geometry: canopy, metal: false }, ...h - lip - slope > 1 ? [block('duct', [poly(rect((w - duct) / 2, lip, duct, h - lip))], 0, back)] : []];
  }
  if (kind === 'door') {
    const casing = Math.min(70, w / 6, h / 4), leaf = w - 2 * casing, tall = h - casing, split = tall * 0.45, stile = Math.min(110, leaf / 5, tall / 12);
    const low = rect(casing + stile, stile * 1.6, leaf - 2 * stile, split - stile * 1.6), high = rect(casing + stile, split + stile, leaf - 2 * stile, tall - split - 2 * stile);
    return [block('casing', [poly([[0, 0], [casing, 0], [casing, tall], [w - casing, tall], [w - casing, 0], [w, 0], [w, h], [0, h]])], 0, d, 2),
      block('leaf', [{ outer: rect(casing, 0, leaf, tall), holes: [low, high].map(r => [...r].reverse()) }], 0, d * 0.6, 1), block('panels', [poly(low), poly(high)], 0, d * 0.25, 0),
      block('handles', [bar(w - casing - stile / 2 - 30, split + stile / 2, 110, false)], d * 0.6 + 40, d * 0.6 + 52, 3, true), block('rose', [bar(w - casing - stile / 2, split + stile / 2 - 25, 50, true)], d * 0.6, d * 0.6 + 40, 0, true)];
  }
  if (kind === 'glass') {
    // Its edges are what one sees of clear glass, so they are drawn solid.
    const rim = Math.min(5, w / 4, h / 4), pane = rect(rim, rim, w - 2 * rim, h - 2 * rim);
    return [{ ...block('pane', [poly(pane)], d * 0.4, d * 0.6, 0), clear: true }, block('rim', [{ outer: rect(0, 0, w, h), holes: [[...pane].reverse()] }], 0, d, 0)];
  }
  return [block('box', [poly(rect(0, 0, w, h))], 0, d, Math.min(1.5, d / 4))];
}

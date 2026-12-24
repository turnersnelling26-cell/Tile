// Several shades of stone within one part of a mosaic: scattered, or passing from one to the next as in a petal or a sky.
import { bounds, type Point, type Poly, type Ring } from './geometry.ts';
import type { MosaicLayer } from './job.ts';
import type { Chip } from './mosaic.ts';
import { chance } from './patterns.ts';

export type Shading = MosaicLayer['shades'][number];
/** Where the drawn stone starts and the last shade ends. Directions are those of the drawing, before it is turned. */
export const RUNS = { scatter: 'Scattered', up: 'From the bottom up', down: 'From the top down', right: 'From left to right', left: 'From right to left', in: 'From the rim to the middle', out: 'From the middle to the rim' } as const satisfies Record<Shading['run'], string>;

/** How far one shade reaches into the next, as a share of the whole way: the more, the softer. A choice of our own. */
const SOFT = 0.3;
const middle = (r: Ring): Point => { const b = bounds([r]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
/** How far a point is from the outline of a part. */
function depth([x, y]: Point, { outer, holes }: Poly): number {
  let least = Infinity;
  for (const r of [outer, ...holes]) for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1)));
    least = Math.min(least, (x - p[0] - t * dx) ** 2 + (y - p[1] - t * dy) ** 2);
  }
  return Math.sqrt(least);
}

/** The material of every chip. Shares come out to the chip: scattered over all chips of a stone, otherwise in each part of the drawing by itself. */
export function shadesOf(l: Pick<MosaicLayer, 'stones' | 'shades'>, chips: Chip[], parts: Poly[]): string[] {
  const own = new Map(l.stones.map(s => [s.code, s.material])), out = chips.map(c => own.get(c.code)!);
  for (const { code, run, seed, steps } of l.shades) {
    const mine = chips.flatMap((c, i) => c.code === code ? [{ i, part: c.part, at: middle(c.ring) }] : []);
    for (const group of run === 'scatter' ? [mine] : Map.groupBy(mine, c => c.part).values()) {
      const far = group.map(({ at: [x, y], part }) => run === 'up' ? y : run === 'down' ? -y : run === 'right' ? x : run === 'left' ? -x : run === 'scatter' ? 0 : (run === 'in' ? 1 : -1) * depth([x, y], parts[part]));
      let low = Infinity, high = -Infinity; for (const v of far) { low = Math.min(low, v); high = Math.max(high, v); }
      const score = group.map(({ i, at }, k) => ({ i, v: (high - low > 1e-6 ? (far[k] - low) / (high - low) : 0) + (run === 'scatter' ? 1 : SOFT) * (chance(`${Math.round(at[0])},${Math.round(at[1])}`, seed) - 0.5) })).sort((a, b) => a.v - b.v || a.i - b.i);
      // The drawn stone takes what the shades leave, and comes first.
      const ends = steps.reduceRight<number[]>((list, s) => [(list[0] ?? 100) - s.percent, ...list], []);
      score.forEach(({ i }, k) => { const place = (k + 0.5) / score.length * 100, step = ends.findLastIndex(e => place > e); if (step >= 0) out[i] = steps[step].material; });
    }
  }
  return out;
}

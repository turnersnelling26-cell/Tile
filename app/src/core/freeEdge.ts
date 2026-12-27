// The sides of tile that stay in view where a field stops in the middle of a surface, told apart by tile: on a composed wall the row at the edge is seldom all of one color, and each needs finished sides ordered for it.
// Where the field ends along its own tiles (`kept`, drift.ts) it is the length of their outlines, not of a straight line. Needs no browser.
import { bounds, signedArea, type Box, type Point, type Ring } from './geometry.ts';
import type { Job, Material, Surface } from './job.ts';
import { contains, type SurfaceLayout } from './layout.ts';
import { endRuns, freeEnds } from './sides.ts';
import { tileable } from './surface.ts';

/** mm: how far past the joint one looks for the next tile, and how close together. */
const PAST = 2, EVERY = 8;

/** mm of side in view for each tile of a surface. Nothing for a field with a trim along its end. */
export function edgesInView(job: Job, surface: Surface, layout: SurfaceLayout): Map<Material, number> {
  const out = new Map<Material, number>(), add = (m: Material, n: number) => out.set(m, (out.get(m) ?? 0) + n);
  for (const { layer: l, pieces } of layout.layers) {
    if (l.type !== 'field' || l.trim || !l.region) continue;
    const ends = freeEnds(job, l), run = endRuns(ends).reduce((n, r) => n + r, 0); if (!l.kept && !run) continue;
    const own = seen(surface, layout, pieces, l.joint + PAST), all = [...own.values()].reduce((n, v) => n + v, 0);
    if (l.kept) for (const [m, n] of own) add(m, n);
    else if (all) for (const [m, n] of own) add(m, run * n / all); else add(job.materials.find(m => m.id === l.material)!, run);
  }
  return out;
}
/** What one sees of the sides of these pieces: where a little past the joint there is wall, and no other tile. */
function seen(surface: Surface, layout: SurfaceLayout, pieces: SurfaceLayout['layers'][number]['pieces'], past: number): Map<Material, number> {
  const all = layout.layers.flatMap(l => l.pieces.map(p => ({ rings: [p.shape.outer, ...p.shape.holes], box: bounds([p.shape.outer]) }))), size = Math.max(60, Math.min(600, ...pieces.slice(0, 40).map(p => { const b = bounds([p.shape.outer]); return Math.max(b.x1 - b.x0, b.y1 - b.y0); })));
  const index = new Map<string, typeof all>(), into = (b: Box, x: (typeof all)[number]) => { for (let i = Math.floor(b.x0 / size); i <= Math.floor(b.x1 / size); i++) for (let k = Math.floor(b.y0 / size); k <= Math.floor(b.y1 / size); k++) { const at = `${i},${k}`, had = index.get(at); if (had) had.push(x); else index.set(at, [x]); } };
  for (const x of all) into(x.box, x);
  const bare = tileable(surface), open = (p: Point) => bare.some(b => contains([b.outer, ...b.holes], p)) && !(index.get(`${Math.floor(p[0] / size)},${Math.floor(p[1] / size)}`) ?? []).some(x => contains(x.rings, p)), out = new Map<Material, number>();
  for (const p of pieces) { const r: Ring = p.shape.outer, way = Math.sign(signedArea(r)) || 1; let n = 0;
    r.forEach((a, i) => { const b = r[(i + 1) % r.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]); if (long < 0.5) return; const u = (b[0] - a[0]) / long, v = (b[1] - a[1]) / long, parts = Math.max(1, Math.round(long / EVERY));
      for (let k = 0; k < parts; k++) { const t = (k + 0.5) / parts * long; if (open([a[0] + u * t + v * past * way, a[1] + v * t - u * past * way])) n += long / parts; } });
    if (n) out.set(p.material, (out.get(p.material) ?? 0) + n); }
  return out;
}

// A wall with a mosaic on it, and what must hold for every mosaic.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { area, bounds, intersect, poly, rotate, signedArea, type Point, type Ring } from '../src/core/geometry.ts';
import { inlayDesign, readDesigns, type InlayDesign } from '../src/core/inlayDesign.ts';
import type { Job, MosaicLayer } from '../src/core/job.ts';
import { layoutSurface, type Piece } from '../src/core/layout.ts';
import { newJob, newMosaic, newSurface } from '../src/core/starter.ts';

export const near = (a: number, b: number, tolerance = 0.01, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
export const IN = 25.4, batch = (n: number) => readDesigns(readFileSync(new URL(`../../inlay/designs/batch-00${n}/candidates.json`, import.meta.url), 'utf8'));
export const design = (id: string) => batch(Number(id[1])).find(d => d.id === id)!;
/** A plain drawing of this size (mm), with a bar across its middle when asked. */
export const plain = (w: number, h: number, bar = false): InlayDesign => inlayDesign({ id: 'plain', canvas: { rect: [w / IN, h / IN] }, ground: 'A', stones: { A: 'Carrara', B: 'Nero' },
  parts: bar ? [{ t: 'shape', s: 'B', p: [[-w, -18], [w, -18], [w, 18], [-w, 18]].map(p => p.map(v => v / IN)) }] : [] }, 'plain');
/** A mosaic of 10 mm chips, 2 apart, in the middle of a wall 2 m square. */
export function wall(d: InlayDesign, more: Partial<MosaicLayer> = {}): Job {
  const job = newJob('t', 'T', 'mm');
  job.surfaces = [newSurface('s', 'Wall', 'wall', 2000, 2000)];
  const { layer, materials } = newMosaic('m', 'Mosaic', 's', d, [1000, 1000], [2000, 2000], job.materials, 'grout-grey');
  job.materials.push(...materials);
  job.layers = [{ ...layer, scale: 1, chip: 10, joint: 2, minChip: 3, ...more }];
  return job;
}
export const chips = (job: Job) => layoutSurface(job, 's').layers.find(l => l.layer.id === 'm')!.pieces;

/** The distance between two outlines that do not overlap. */
export function between(a: Ring, b: Ring): number {
  const to = ([x, y]: Point, r: Ring) => Math.min(...r.map((p, i) => {
    const q = r[(i + 1) % r.length], dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - p[0] - t * dx, y - p[1] - t * dy);
  }));
  return Math.min(...a.map(p => to(p, b)), ...b.map(p => to(p, a)));
}
/** What must hold for every mosaic: chips keep a joint apart, come from one whole chip, and are nowhere too narrow. */
export function sound(pieces: Piece[], { chip, joint, minChip }: MosaicLayer) {
  const cells = new Map<string, number[]>(), boxes = pieces.map(p => bounds([p.shape.outer])), at = (v: number) => Math.floor(v / (2 * chip));
  boxes.forEach((b, i) => { const k = `${at(b.x0)},${at(b.y0)}`; cells.set(k, [...cells.get(k) ?? [], i]); });
  let closest = Infinity;
  pieces.forEach((p, i) => {
    const r = p.shape.outer, b = boxes[i];
    assert.equal(p.shape.holes.length, 0); assert.ok(signedArea(r) > 0);
    near(area(intersect([p.shape], [poly(p.whole)])), p.area, 0.1, 'it comes from its chip:'); near(area([poly(p.whole)]), chip * chip, 0.01);
    // Its width in every direction, by turning it. Edges of the wall may take a little more off.
    for (let deg = 0; deg < 180; deg += 5) { const t = bounds([r.map(q => rotate(q, deg))]); assert.ok(t.x1 - t.x0 > minChip * 0.8 - 0.01, `chip ${i} is ${t.x1 - t.x0} wide`); }
    for (let x = at(b.x0) - 1; x <= at(b.x0) + 1; x++) for (let y = at(b.y0) - 1; y <= at(b.y0) + 1; y++) for (const j of cells.get(`${x},${y}`) ?? []) if (j > i) {
      const c = boxes[j];
      if (c.x0 > b.x1 + joint || c.x1 < b.x0 - joint || c.y0 > b.y1 + joint || c.y1 < b.y0 - joint) continue;
      closest = Math.min(closest, between(r, pieces[j].shape.outer));
    }
  });
  assert.ok(closest > joint - 0.005, `two chips are ${closest} apart, not ${joint}`);
}

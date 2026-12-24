// What every shower floor must hold in a pan of a given size. Used by floorfit-*.test.ts, which run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { InlayLayer, Job } from '../src/core/job.ts';
import { drainFloor, floorArt, FLOOR_SHOP } from '../src/core/floorArt.ts';
import { area, bounds, intersect } from '../src/core/geometry.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newInlay, newJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';

const pan = (w: number, d: number): Job => {
  const job = newJob('t', 'T', 'in');
  job.surfaces = buildShower({ ...newShower('in', 2), width: inches(w), depth: inches(d), drain: { type: 'linear', along: 'back', length: inches(w), width: inches(2.5) } }).surfaces;
  return job;
};

export const fits = (list: [number, number][]) => { for (const [w, d] of list) test(`every floor fits a pan of ${w} x ${d} in: whole pieces, none thin, none long, nothing left bare`, () => {
  const job = pan(w, d), s = job.surfaces.find(x => x.type === 'floor')!, free = drainFloor(job, s)!;
  // By hand: 1/8 in off every edge, and the drain of 2.5 in off the depth.
  assert.ok(Math.abs(free.size[0] - inches(w - 0.25)) < 0.1 && Math.abs(free.size[1] - inches(d - 2.75)) < 0.5, free.size.map(n => n / 25.4).join());
  const designs = floorArt(free.size);
  assert.equal(designs.length, 3);
  assert.deepEqual(floorArt(free.size), designs, 'the same each time');
  for (const design of designs) {
    const { layer, materials } = newInlay('f', 'F', s.id, design, free.center, free.size, job.materials, 'grout-grey');
    assert.equal(layer.scale, 1, design.id);
    const laid = layoutSurface({ ...job, materials: [...job.materials, ...materials], layers: [{ ...layer, ...FLOOR_SHOP } as InlayLayer] }, s.id).layers[0];
    const least = Math.min(...laid.pieces.map(p => area([p.shape]))), long = Math.max(...laid.pieces.map(p => { const b = bounds([p.shape.outer]); return Math.max(b.x1 - b.x0, b.y1 - b.y0); })), sum = laid.pieces.reduce((n, p) => n + area([p.shape]), 0);
    assert.equal(laid.pieces.filter(p => p.weak || p.cut).length, 0, `${design.id}: weak or cut`);
    assert.ok(least > 0.8 * 25.4 ** 2, `${design.id}: a piece of ${(least / 25.4 ** 2).toFixed(2)} sq in`);
    assert.ok(long < inches(5.8), `${design.id}: a piece of ${(long / 25.4).toFixed(1)} in`);
    // Joints of 1/16 in round pieces of about 2 x 3 1/2 in take 4 to 6% of the floor.
    const share = sum / (free.size[0] * free.size[1]);
    assert.ok(share > 0.925 && share < 0.97, `${design.id}: ${(share * 100).toFixed(1)}% stone`);
    // Two by two: joining hundreds of shapes at once rounds more than is looked for here.
    const box = new Map(laid.pieces.map(p => [p, bounds([p.shape.outer])])), apart = (p: typeof laid.pieces[number], q: typeof p) => { const a = box.get(p)!, b = box.get(q)!; return a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1; };
    laid.pieces.forEach((p, i) => laid.pieces.slice(i + 1).forEach(q => assert.ok(apart(p, q) || area(intersect([p.shape], [q.shape])) < 0.01, `${design.id}: ${p.tile} and ${q.tile} overlap`)));
  }
}); };

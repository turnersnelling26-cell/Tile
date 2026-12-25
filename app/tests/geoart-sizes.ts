// What every geometric design must hold at a given size. Used by geoart-*.test.ts, which run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { geoArt } from '../src/core/geoArt.ts';
import { area, bounds, intersect } from '../src/core/geometry.ts';
import { inlayDesign } from '../src/core/inlayDesign.ts';
import { placeInlay } from '../src/core/inlay.ts';
import { newInlay } from '../src/core/starter.ts';

const IN = 25.4;
export const holds = (ids: string[], sizes: [number, number][]) => { for (const id of ids) for (const [w, h] of sizes) test(`${id} at ${w} x ${h} in: whole pieces, none thin, a crumb or on top of another, and full to all four edges`, () => {
  const design = geoArt(id, w, h);
  assert.deepEqual(inlayDesign(design, 'd'), design, 'the part format takes it as it is');
  assert.deepEqual(geoArt(id, w, h), design, 'the same each time');
  assert.deepEqual('rect' in design.canvas && design.canvas.rect, [w, h]);
  const { layer } = newInlay('a', 'A', 's', design, [0, 0], [w * IN + 1, h * IN + 1], [], 'grout-grey');
  assert.equal(layer.scale, 1);
  const { pieces, fixes } = placeInlay(layer), box = new Map(pieces.map(p => [p, bounds([p.shape.outer])])), sizeOf = new Map(pieces.map(p => [p, area([p.shape]) / IN ** 2]));
  assert.equal(pieces.filter(p => p.thin || p.weak).length, 0, 'weak or thin');
  assert.equal(pieces.filter(p => p.code === design.ground).length, 0, 'the ground shows nowhere: the pieces fill the whole rectangle');
  assert.equal(fixes.dropped, 0, 'pieces left out'); assert.equal(fixes.spots, 0, 'holes left to the grout');
  const least = Math.min(...sizeOf.values()); assert.ok(least > 0.3, `a piece of ${least.toFixed(2)} sq in`);
  // Joints of 1/32 in and points rounded at the shop's least width: 2 to 5% of the area.
  const share = [...sizeOf.values()].reduce((a, b) => a + b, 0) / (w * h); assert.ok(share > 0.94 && share < 0.992, `${(share * 100).toFixed(1)}% stone`);
  // At the four edges: every piece is at least 5/8 in deep, and only the joints between pieces show bare rim.
  for (const [side, long] of [[0, h], [1, w], [2, h], [3, w]]) {
    const rim = pieces.filter(p => { const b = box.get(p)!; return [b.x0 + w * IN / 2, b.y0 + h * IN / 2, w * IN / 2 - b.x1, h * IN / 2 - b.y1][side] < 1; });
    const deep = Math.min(...rim.map(p => { const b = box.get(p)!; return side % 2 ? b.y1 - b.y0 : b.x1 - b.x0; })) / IN, along = rim.reduce((n, p) => { const b = box.get(p)!; return n + (side % 2 ? b.x1 - b.x0 : b.y1 - b.y0); }, 0) / IN;
    assert.ok(deep > 0.6, `side ${side}: a piece only ${deep.toFixed(2)} in deep`); assert.ok(along > long * 0.985, `side ${side}: ${along.toFixed(1)} of ${long} in covered`);
  }
  const apart = (p: typeof pieces[number], q: typeof p) => { const a = box.get(p)!, b = box.get(q)!; return a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1; };
  pieces.forEach((p, i) => pieces.slice(i + 1).forEach(q => assert.ok(apart(p, q) || area(intersect([p.shape], [q.shape])) < 1, `${p.id} and ${q.id} overlap`)));
}); };

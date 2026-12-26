// What every picture in stone must hold at a given size, through the inlay engine and with the limits it is laid with. Used by pictureart-*.test.ts, which run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { madeArt, shopOf } from '../src/core/artShelf.ts';
import { area, bounds, intersect } from '../src/core/geometry.ts';
import { inlayDesign } from '../src/core/inlayDesign.ts';
import { placeInlay } from '../src/core/inlay.ts';
import { newInlay } from '../src/core/starter.ts';

const IN = 25.4;
export const holds = (ids: string[], sizes: [number, number][]) => { for (const id of ids) for (const [w, h] of sizes) test(`${id} at ${w} x ${h} in: whole pieces, none thin, a crumb or on top of another, and full to all four edges`, () => {
  const design = madeArt(id, w, h);
  assert.deepEqual(inlayDesign(design, 'd'), design, 'the part format takes it as it is');
  assert.deepEqual('rect' in design.canvas && design.canvas.rect, [w, h]);
  const { layer } = newInlay('a', 'A', 's', design, [0, 0], [w * IN + 1, h * IN + 1], [], 'grout-grey'), { pieces, fixes } = placeInlay({ ...layer, ...shopOf(id) });
  const box = pieces.map(p => bounds([p.shape.outer])), sizeOf = pieces.map(p => area([p.shape]) / IN ** 2);
  assert.equal(pieces.filter(p => p.thin || p.weak).length, 0, 'weak or thin');
  assert.equal(pieces.filter(p => p.code === design.ground).length, 0, 'the ground shows nowhere: the pieces fill the whole rectangle');
  assert.equal(fixes.dropped, 0, 'pieces left out'); assert.equal(fixes.spots, 0, 'holes left to the grout'); assert.equal(fixes.thick, 0, 'parts widened');
  assert.ok(Math.min(...sizeOf) > 0.3, `a piece of ${Math.min(...sizeOf).toFixed(2)} sq in`);
  // Joints of 1/16 to 1/8 in and points rounded at the shop's least width.
  const joint = shopOf(id).joint, share = sizeOf.reduce((a, b) => a + b, 0) / (w * h); assert.ok(share > 0.92 && share < 0.985, `${(share * 100).toFixed(1)}% stone`);
  // At the four edges: no strip less than 1/2 in deep, and only the joints between pieces show bare rim.
  for (const [side, long] of [[0, h], [1, w], [2, h], [3, w]]) {
    const rim = box.filter(b => [b.x0 + w * IN / 2, b.y0 + h * IN / 2, w * IN / 2 - b.x1, h * IN / 2 - b.y1][side] < joint / 2 + 0.3);
    const deep = Math.min(...rim.map(b => side % 2 ? b.y1 - b.y0 : b.x1 - b.x0)) / IN, along = rim.reduce((n, b) => n + (side % 2 ? b.x1 - b.x0 : b.y1 - b.y0), 0) / IN;
    assert.ok(deep > 0.5, `side ${side}: a piece only ${deep.toFixed(2)} in deep`); assert.ok(along > long * 0.96, `side ${side}: ${along.toFixed(1)} of ${long} in covered`);
  }
  pieces.forEach((p, i) => pieces.slice(i + 1).forEach((q, k) => { const a = box[i], b = box[i + 1 + k]; assert.ok(a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1 || area(intersect([p.shape], [q.shape])) < 1, `${p.id} and ${q.id} overlap`); }));
}); };

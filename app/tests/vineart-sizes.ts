// What every scrolling vine must hold at a given size, through the inlay engine and with the limits it is laid with. Used by vineart-*.test.ts, which run side by side.
// As for the pictures in stone (pictureart-sizes.ts), but the twisted middle of a flower may have pieces as small as 0.1 sq in: they are over the shop's least width of 1/4 in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { madeArt, shopOf } from '../src/core/artShelf.ts';
import { area, bounds, intersect } from '../src/core/geometry.ts';
import { inlayDesign } from '../src/core/inlayDesign.ts';
import { placeInlay } from '../src/core/inlay.ts';
import { newInlay } from '../src/core/starter.ts';

const IN = 25.4;
export const holds = (ids: string[], [w, h]: [number, number], ways = [1]) => { for (const id of ids) for (const way of ways) test(`${id} at ${w} x ${h} in, drawing ${way}: whole pieces, none thin, a crumb, a ring or on top of another, and full to all four edges`, () => {
  const design = madeArt(id, w, h, way);
  assert.deepEqual(inlayDesign(design, 'd'), design, 'the part format takes it as it is');
  const { layer } = newInlay('a', 'A', 's', design, [0, 0], [w * IN + 1, h * IN + 1], [], 'grout-grey'), { pieces, fixes } = placeInlay({ ...layer, ...shopOf(id) });
  const box = pieces.map(p => bounds([p.shape.outer])), sizeOf = pieces.map(p => area([p.shape]) / IN ** 2);
  assert.equal(pieces.filter(p => p.thin || p.weak).length, 0, 'weak or thin');
  // Where two petals and a seam meet the engine can leave a speck of grout inside a piece, under 1/100 sq in. A real ring is far larger.
  assert.equal(pieces.filter(p => p.shape.holes.some(r => area([{ outer: r, holes: [] }]) > 0.01 * IN ** 2)).length, 0, 'a piece that rings round another cannot be sawn');
  assert.equal(pieces.filter(p => p.code === design.ground).length, 0, 'the pieces fill the whole rectangle');
  assert.equal(fixes.dropped, 0, 'pieces left out'); assert.equal(fixes.thick, 0, 'parts widened'); assert.equal(fixes.seams, 0, 'straight seams the engine had to add');
  assert.ok(Math.min(...sizeOf) > 0.1, `a piece of ${Math.min(...sizeOf).toFixed(3)} sq in`);
  const share = sizeOf.reduce((a, b) => a + b, 0) / (w * h); assert.ok(share > 0.89 && share < 0.985, `${(share * 100).toFixed(1)}% stone`);
  // No strip along an edge.
  for (const side of [0, 1, 2, 3]) {
    const rim = box.filter(b => [b.x0 + w * IN / 2, b.y0 + h * IN / 2, w * IN / 2 - b.x1, h * IN / 2 - b.y1][side] < 1.5);
    const deep = Math.min(...rim.map(b => side % 2 ? b.y1 - b.y0 : b.x1 - b.x0)) / IN;
    assert.ok(deep > 0.4, `side ${side}: a piece only ${deep.toFixed(2)} in deep`);
  }
  pieces.forEach((p, i) => pieces.slice(i + 1).forEach((q, k) => { const a = box[i], b = box[i + 1 + k]; assert.ok(a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1 || area(intersect([p.shape], [q.shape])) < 1, `${p.id} and ${q.id} overlap`); }));
}); };

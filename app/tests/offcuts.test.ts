// Large tile: what a second piece out of an offcut saves, worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { withOffcuts } from '../src/core/offcuts.ts';
import { readJob, type Material } from '../src/core/job.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import type { Piece } from '../src/core/layout.ts';

const m = { size: [600, 300], sheet: null } as unknown as Material;
let n = 0;
/** A piece of a 600 x 300 tile, by what is used of it. */
const cut = (x0: number, y0: number, x1: number, y1: number, tile = `t${n++}`): Piece => ({ tile, material: m, whole: [[0, 0], [600, 0], [600, 300], [0, 300]], shape: { outer: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], holes: [] }, area: (x1 - x0) * (y1 - y0), cut: true });

test('two pieces share a tile when both fit beside the saw cut and keep the edges the tile came with', () => {
  assert.equal(withOffcuts(m, [cut(0, 0, 600, 300), cut(0, 0, 600, 300)]), 2);
  // The right end of one row and the left end of another: 290 + 300 and the saw fit in 600, 300 + 300 do not.
  assert.equal(withOffcuts(m, [cut(0, 0, 290, 300), cut(300, 0, 600, 300)]), 1); assert.equal(withOffcuts(m, [cut(0, 0, 300, 300), cut(300, 0, 600, 300)]), 2);
  // Two right ends: one is turned half round. Two corner pieces of the same corner, 200 x 200, cannot lie side by side below, but at opposite corners they would overlap in height only.
  assert.equal(withOffcuts(m, [cut(0, 0, 290, 300), cut(0, 0, 290, 300)]), 1); assert.equal(withOffcuts(m, [cut(0, 0, 200, 200), cut(0, 0, 200, 200)]), 1);
  // Three narrow ends: the third would have no edge of its own left.
  assert.equal(withOffcuts(m, [cut(0, 0, 100, 300), cut(0, 0, 100, 300), cut(0, 0, 100, 300)]), 2);
  // Two parts of one tile, split by a pipe or a window, stay one block.
  assert.equal(withOffcuts(m, [cut(0, 0, 100, 300, 'one'), cut(500, 0, 600, 300, 'one'), cut(0, 0, 200, 300)]), 2);
});

test('the ends of 3 x 12 in rows start the next row', () => {
  const s = { ...m, size: [300, 75] } as Material, row = (a: number, b: number): Piece => ({ ...cut(a, 0, b, 75), whole: [[0, 0], [300, 0], [300, 75], [0, 75]] }) as Piece; assert.equal(withOffcuts(s, [row(0, 140), row(0, 140), row(0, 140), row(0, 140)]), 2);
});

test('small tile and tile on sheets are left alone', () => {
  assert.equal(withOffcuts({ ...m, size: [50, 100] } as Material, [cut(0, 0, 100, 300)]), null); assert.equal(withOffcuts({ ...m, sheet: {} } as Material, [cut(0, 0, 100, 300)]), null);
});

test('the samples: not said for small tile, never more than whole tiles, and the number to buy stays', () => {
  let said = 0;
  for (const f of readdirSync(new URL('../samples/', import.meta.url)).filter(f => f.endsWith('.json'))) {
    const list = jobTakeoff(readJob(readFileSync(new URL(`../samples/${f}`, import.meta.url), 'utf8')));
    for (const p of list.items) for (const note of p.notes) { const x = /^With offcuts used: about (\d+) tiles in place of (\d+),/.exec(note); if (!x) continue; said++; assert.ok(p.material.size![0] * p.material.size![1] >= 5800, p.material.name); assert.ok(+x[1] < +x[2]); assert.equal(+x[2], p.used); }
  }
  assert.ok(said > 0);
});

// The quick way to cut a drawing whose pieces fit together (core/tight.ts), against the inlay engine itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import ClipperLib from 'clipper-lib';
import { madeArt } from '../src/core/artShelf.ts';
import { makeEngine } from '../src/core/inlay-engine.js';
import type { InlayDesign } from '../src/core/inlayDesign.ts';
import { cutEach, tight } from '../src/core/tight.ts';

const GI = 3 / 32;
for (const [id, w, h] of [['garden-rose', 40, 40], ['vine-blue-court', 32, 32], ['pebble-river', 36, 36], ['lock-ivory', 24, 24]] as const) test(`${id}: the same pieces as the engine, within a hair`, () => {
  const d = madeArt(id, w, h), quick = cutEach(d, 1000, GI, 0.25, 24)!, slow = makeEngine(ClipperLib, 1000, GI).compose(d, 0.25, 24); assert.ok(tight(d)); assert.ok(quick);
  const sum = (ps: { area: number }[]) => ps.reduce((n, p) => n + p.area, 0); assert.ok(Math.abs(sum(quick.pieces) / sum(slow.pieces) - 1) < 0.006, `${sum(quick.pieces)} and ${sum(slow.pieces)} sq in`);
  assert.equal(quick.pieces.filter(p => p.fragile).length, 0); assert.ok(Math.abs(quick.pieces.length - slow.pieces.length) <= 4, `${quick.pieces.length} and ${slow.pieces.length} pieces`);
  assert.deepEqual(quick.pieces.map(p => p.id).slice(0, 2), ['P001', 'P002']);
});
test('A drawing with a gap, an overlap, a ribbon or a round outline is left to the engine', () => {
  const box = (x0: number, y0: number, x1: number, y1: number, s = 'A') => ({ t: 'shape', s, p: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }), d = (parts: unknown[], canvas: unknown = { rect: [10, 10] }) => ({ id: 'x', canvas, ground: 'A', stones: { A: 'crema' }, parts }) as unknown as InlayDesign;
  assert.ok(tight(d([box(-5, -5, 0, 5), box(0, -5, 5, 5)])));
  assert.equal(tight(d([box(-5, -5, 0, 5), box(0.2, -5, 5, 5)])), false);
  assert.equal(tight(d([box(-5, -5, 1, 5), box(0, -5, 5, 5)])), false);
  // As large together as the canvas, but one lies on the other and a gap is left.
  assert.equal(tight(d([box(-5, -5, 0, 5), box(-1, -5, 4, 5)])), false);
  assert.equal(tight(d([box(-5, -5, 0, 5), box(0, -5, 5, 5), { t: 'rib', s: 'A', p: [[0, 0], [2, 2]], w: 1 }])), false);
  assert.equal(tight(d([box(-5, -5, 0, 5), box(0, -5, 5, 5)], { circle: 5 })), false);
  assert.equal(cutEach(d([box(-5, -5, 0, 5), box(0, -5, 5, 5)]), 1000, GI, 0.25, 8), null, 'longer than the shop can take');
});

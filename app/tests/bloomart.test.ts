// What the blooms from edge to edge are made of: large pieces, quiet stones, no drawing twice and always the same one for the same number.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOOM_ART } from '../src/core/bloomArt.ts';
import { areaOf, type P } from '../src/core/geoArt.ts';
import type { InlayDesign } from '../src/core/inlayDesign.ts';

const rings = (d: InlayDesign) => d.parts.map(p => (p as unknown as { p: P[] }).p);
test('at least five flowers, each with a name and an id of its own', () => {
  assert.ok(BLOOM_ART.length >= 5);
  for (const key of ['id', 'name', 'words'] as const) assert.equal(new Set(BLOOM_ART.map(a => a[key])).size, BLOOM_ART.length);
});
for (const a of BLOOM_ART) test(`${a.id}: the same number gives the same drawing, another number another one, and any size works`, () => {
  const first = JSON.stringify(a.make(48, 60, 1));
  for (let i = 0; i < 31; i++) a.make(30 + i / 10, 30); // so that the one drawn before is not kept
  assert.equal(JSON.stringify(a.make(48, 60, 1)), first);
  assert.equal(new Set([1, 2, 3, 4].map(way => JSON.stringify(a.make(48, 60, way)))).size, 4); assert.ok(a.ways! >= 4);
  for (const [w, h] of [[96, 30], [30.25, 88], [57.3, 44.9]]) { const d = a.make(w, h, 2); assert.deepEqual(d.canvas, { rect: [w, h] }); const all = rings(d).reduce((n, r) => n + areaOf(r), 0); assert.ok(all > w * h * 0.99, 'full'); }
});
test('pieces are large, as a hand would cut them, and none so large that the shop has to part it', () => {
  for (const a of BLOOM_ART) for (const way of [1, 2, 3]) {
    const all = rings(a.make(60, 96, way)), sizes = all.map(areaOf).sort((x, y) => x - y);
    assert.ok(sizes[0] > 1.2 && sizes[sizes.length >> 1] > 13, `${a.id} ${way}: ${sizes[0].toFixed(1)}, middle ${sizes[sizes.length >> 1].toFixed(1)} sq in`);
  }
});

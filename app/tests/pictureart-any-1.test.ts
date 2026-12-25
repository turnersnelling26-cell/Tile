// Pictures at odd sizes as they are drawn, part 1 of 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { areaOf, type P } from '../src/core/geoArt.ts';
import type { InlayDesign } from '../src/core/inlayDesign.ts';
import { PICTURE_ART } from '../src/core/pictureArt.ts';

const shapes = (d: InlayDesign) => d.parts.flatMap(p => p.t === 'shape' ? [{ p: p.p as P[] }] : []), sum = (d: InlayDesign) => shapes(d).reduce((n, s) => n + areaOf(s.p), 0);

test('any size from the least to 57 in is filled exactly, with no scrap', () => {
  for (const a of PICTURE_ART) for (const [w, h] of [a.least, [41, 57], [57.3, 44.9]]) {
    if (w < a.least[0] || h < a.least[1]) continue;
    const d = a.make(w, h), all = shapes(d), at = `${a.id} ${w} x ${h}`;
    assert.ok(Math.abs(sum(d) / (w * h) - 1) < 0.004, `${at}: ${sum(d)} of ${w * h} sq in`); // an eye or a star lies in the piece round it
    for (const { p } of all) for (const [x, y] of p) assert.ok(Math.abs(x) <= w / 2 + 0.001 && Math.abs(y) <= h / 2 + 0.001, at);
    assert.ok(Math.min(...all.map(s => areaOf(s.p))) > 0.33, `${at}: a scrap`); assert.ok(all.length > 100 && all.length < 900, `${at}: ${all.length} pieces`);
  }
});

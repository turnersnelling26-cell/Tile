// Geometric designs made by rule from a size. Whether they can be cut is in geoart-*.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { areaOf, fit, GEO_ART, geoArt, type P } from '../src/core/geoArt.ts';
import type { InlayDesign } from '../src/core/inlayDesign.ts';
import { MAT } from '../src/core/inlay-engine.js';

const shapes = (d: InlayDesign) => d.parts.flatMap(p => p.t === 'shape' ? [{ stone: d.stones[p.s], p: p.p as P[] }] : []);
/** How big a shape is across and down. */
const span = (p: P[]) => [0, 1].map(k => Math.max(...p.map(q => q[k])) - Math.min(...p.map(q => q[k])));

test('the list has five families, names and words of their own, and only real stones', () => {
  assert.ok(GEO_ART.length >= 12); assert.equal(new Set(GEO_ART.map(a => a.family)).size, 5);
  for (const key of ['id', 'name', 'words'] as const) assert.equal(new Set(GEO_ART.map(a => a[key])).size, GEO_ART.length);
  for (const a of GEO_ART) {
    assert.match(a.id, /^[a-z]+(-[a-z]+)*$/); assert.ok(a.suits.length);
    const d = geoArt(a.id, 60, 48), used = new Set(d.parts.map(p => 's' in p ? p.s : ''));
    for (const c of used) assert.ok(d.stones[c] in MAT, `${a.id}: ${c}`);
    assert.ok(!used.has(d.ground));
  }
});
test('an unknown name and a size that is too small are refused in words', () => {
  assert.throws(() => geoArt('nothing', 60, 60), /no geometric design "nothing"/);
  assert.throws(() => geoArt('meander-rug', 35, 60), /Meander rug needs at least 36 x 36 in, and this is 35 x 60 in/);
  assert.throws(() => geoArt('eclipse', NaN, 60), /needs at least/);
});
test('any size from the least up to 144 x 96 in is filled, stays in its rectangle and has no scrap', () => {
  for (const a of GEO_ART) for (let w = 30; w <= 144; w += 11.4) for (let h = 30; h <= 96; h += 8.25) {
    if (w < a.least[0] || h < a.least[1]) continue;
    const d = geoArt(a.id, w, h), all = shapes(d), xs = all.flatMap(s => s.p.map(p => p[0])), ys = all.flatMap(s => s.p.map(p => p[1])), at = `${a.id} ${w} x ${h}`;
    for (const [got, want] of [[Math.min(...xs), -w / 2], [Math.max(...xs), w / 2], [Math.min(...ys), -h / 2], [Math.max(...ys), h / 2]]) assert.ok(Math.abs(got - want) < 0.002, `${at}: ${got} and not ${want}`);
    assert.ok(Math.min(...all.map(s => areaOf(s.p))) > 0.3, at); assert.ok(all.length <= 1700, `${at}: ${all.length} pieces`);
  }
});
test('a pattern is never squashed: rounds stay round, and a module is at most 7% off', () => {
  for (const [id, stone] of [['guilloche-rounds', 'rosso'], ['forum-squares', 'rosso'], ['quincunx', 'rosso']]) for (const [w, h] of [[60, 60], [36, 80], [84, 63], [144, 60]]) for (const s of shapes(geoArt(id, w, h)).filter(s => s.stone === stone && s.p.length > 60)) { const [x, y] = span(s.p); assert.ok(Math.abs(x - y) < 0.01, `${id} ${w} x ${h}`); }
  for (let w = 30; w <= 144; w += 7) for (let h = 30; h <= 96; h += 5) { const f = fit(w, h, { m: 14.5, b: [3, 6] }); assert.ok(Math.max(f.sx / f.sy, f.sy / f.sx) <= 1.07); assert.ok(Math.abs(f.nx * f.sx + 2 * f.b - f.w) < 1e-9 && Math.abs(f.ny * f.sy + 2 * f.b - f.h) < 1e-9 && f.w <= w && f.h <= h); }
});
test('counts worked out by hand', () => {
  // 12 in squares in 64 x 40 in with a border of 2 in: 60 / 12 = 5 across and 36 / 12 = 3 down.
  const f = fit(64, 40, { m: 12, b: [2, 2] }); assert.deepEqual([f.nx, f.ny, f.sx, f.sy, f.b], [5, 3, 12, 12, 2]);
  // Rounds at 60 x 60 in: about 15 in apart inside a border of about 5 in, so 3 by 3. A red one stands where the row and the column add up to an even number: 5 of 9.
  const big = shapes(geoArt('guilloche-rounds', 60, 60)).filter(s => ['rosso', 'verde'].includes(s.stone) && span(s.p)[0] > 6);
  assert.equal(big.length, 9); assert.equal(big.filter(s => s.stone === 'rosso').length, 5);
  // One quincunx has one great round and four small ones.
  const rounds = shapes(geoArt('quincunx', 60, 60)).filter(s => ['rosso', 'verde'].includes(s.stone) && s.p.length > 60).map(s => Math.round(span(s.p)[0])).sort((a, b) => a - b);
  assert.equal(rounds.length, 5); assert.ok(rounds[4] > 1.5 * rounds[3]);
  // Every piece of the flame stitch away from the edge is a whole parallelogram, all of one size.
  const whole = shapes(geoArt('flame-stitch', 60, 60)).filter(s => s.p.length === 4 && Math.abs(s.p[0][0] - s.p[3][0]) < 0.01 && Math.abs(s.p[0][1] - s.p[1][1]) > 1).map(s => areaOf(s.p));
  assert.ok(whole.length > 100 && Math.max(...whole) - Math.min(...whole) < 0.03);
});

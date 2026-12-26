// The peony drawn by itself (peonyOne.ts) and the wall of them (bloomPeony.ts): a flower of purposeful pieces, no crumb among them, and nothing the shop has to saw apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOOM_ART } from '../src/core/bloomArt.ts';
import { areaOf, type P } from '../src/core/geoArt.ts';
import { MADE_ART } from '../src/core/artShelf.ts';
import { PETALS, peonyOne } from '../src/core/peonyOne.ts';
import { holds } from './pictureart-sizes.ts';

const art = (id: string) => BLOOM_ART.find(a => a.id === id)!, parts = (id: string, w: number, h: number, way: number) => { const d = art(id).make(w, h, way); return d.parts.map(q => q as unknown as { s: string; p: P[] }).map(({ s, p }) => ({ s: d.stones[s], p })); };
const bloom = (w: number, h: number, way = 1) => parts('peony-one', w, h, way).filter(p => PETALS.includes(p.s));
test('one peony at 30 x 30 in: 18 to 45 pieces in the flower, none a crumb', () => {
  for (const way of [1, 2, 3, 4, 5, 6]) {
    const sizes = bloom(30, 30, way).map(p => areaOf(p.p));
    assert.ok(sizes.length >= 18 && sizes.length <= 45, `way ${way}: ${sizes.length} pieces`); assert.ok(Math.min(...sizes) > 0.9, `way ${way}: ${Math.min(...sizes).toFixed(2)} sq in`);
  }
});
test('its petals are of very different sizes: broad guards, small ones in the heart', () => {
  const sizes = peonyOne().map(q => areaOf(q.p)).sort((a, b) => a - b); assert.ok(sizes.at(-1)! > 10 * sizes[0], `${sizes[0].toFixed(2)} to ${sizes.at(-1)!.toFixed(2)}`);
});
test('it stands whole in its panel, and a long wall gets several', () => {
  for (const [w, h] of [[30, 30], [36, 48], [48, 36]]) for (const { p } of bloom(w, h)) for (const [x, y] of p) assert.ok(Math.abs(x) < w / 2 - 0.5 && Math.abs(y) < h / 2 - 0.5, `${w} x ${h}: a petal at ${x.toFixed(1)}, ${y.toFixed(1)}`);
  assert.ok(bloom(96, 30).length > 2 * bloom(30, 30).length);
});
test('both are in the library, and on the wall every piece is large enough to handle', () => {
  for (const id of ['peony-one', 'peony-wall']) assert.ok(MADE_ART.some(a => a.id === id));
  for (const way of [1, 2, 3, 4, 5, 6]) assert.ok(Math.min(...parts('peony-wall', 60, 60, way).map(p => areaOf(p.p))) > 1.2, `way ${way}`);
});
holds(['peony-one'], [[30, 48], [60, 96], [96, 36]]);
holds(['peony-wall'], [[48, 36]]);

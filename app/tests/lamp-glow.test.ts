// The soft light round a lamp in a picture, and fired brick that does not look like wood. Measured without a browser.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readCatalog } from '../src/core/catalog.ts';
import { asMaterial, joinCatalog } from '../src/core/products.ts';
import { addGlare, glareOf } from '../src/view/develop.ts';
import { byHand, dress, isBrick } from '../src/view/finish.ts';
import { slabOf } from '../src/view/slab.ts';
import { DataTexture } from 'three';

const folder = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(folder).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, folder), 'utf8')))));
const made = (product: string, item: string) => { const p = catalog.products.find(x => x.id === product)!; return asMaterial(catalog, p, p.items.find(x => x.name.startsWith(item))!, 'x'); };
const W = 960, H = 640, picture = (v: number) => { const d = new Uint8ClampedArray(W * H * 4).fill(v); for (let i = 3; i < d.length; i += 4) d[i] = 255; return d; };
const spot = (d: Uint8ClampedArray, v: number) => { for (let y = 316; y < 324; y++) for (let x = 476; x < 484; x++) d.fill(v, 4 * (y * W + x), 4 * (y * W + x) + 3); return d; };

test('a lamp in a glaze glows round itself, softer with every step away, and the same to all sides', () => {
  const glare = glareOf(spot(picture(4), 200), W, H)!, out = spot(picture(60), 255), at = (x: number, y: number) => out[4 * (y * W + x)]; addGlare(out, W, glare);
  const run = [486, 492, 500, 515, 540, 580].map(x => at(x, 320)); for (let i = 1; i < run.length; i++) assert.ok(run[i] <= run[i - 1], `${run}`);
  assert.ok(run[0] > 80 && run[0] < 255 && run.at(-1)! < run[0] - 15, `${run}`); assert.equal(at(480, 320), 255); assert.equal(at(10, 10), 60, 'far away nothing changes');
  for (const d of [12, 30]) { assert.ok(Math.abs(at(480 + d, 320) - at(479 - d, 319)) <= 1); assert.ok(Math.abs(at(480 + d, 320) - at(480, 320 + d)) <= 2); }
});
test('a picture where nothing is brighter than white stays as it is', () => assert.equal(glareOf(picture(8), W, H), null));
test('hand-made glaze has a soft shine under its mirror, and factory glaze keeps only the mirror', () => {
  const look = (product: string, item: string) => { const m = made(product, item); return dress(m, 64, [], () => new DataTexture(), undefined, byHand(m)).look; }, hand = look('marazzi-zellige-neo-undulated-glossy', 'Petrolio'), plain = look('daltile-color-wheel-classic-glossy', 'White, 4');
  assert.ok(hand.roughness < 0.5 && hand.specularIntensity === 1 && hand.clearcoatRoughness < 0.1); assert.ok(plain.roughness > 0.5 && plain.specularIntensity === 0.25);
});
test('fired brick is mottled the same in every direction, unlike wood', () => {
  const m = made('daltile-brickwork-matte-2-25-x-8', 'Terrace'), { data, px } = slabOf(m, 256).color!; assert.ok(isBrick(m) && !byHand(m)); for (const [p, i] of [['marazzi-cotto-revival-matte-1-8-in-joint', 'Ash, 2 x 9'], ['daltile-color-wheel-classic-matte', 'Matte Almond']]) assert.ok(!isBrick(made(p, i)), p);
  let across = 0, up = 0; for (let y = 0; y < px - 4; y++) for (let x = 0; x < px - 4; x++) { const v = data[4 * (y * px + x)]; across += (data[4 * (y * px + x + 4)] - v) ** 2; up += (data[4 * ((y + 4) * px + x)] - v) ** 2; }
  assert.ok(across > 0 && Math.abs(Math.log(across / up)) < 0.3, `${across} along, ${up} across`);
});

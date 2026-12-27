// The average color of a tile from its maker's picture (server/readers/colors.ts, core/tileColors.ts). Made-up pictures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { averageOf, isScene, listed, picturesOf } from '../server/readers/colors.ts';
import { ownTone } from '../server/readers/ownTone.ts';
import { photographed } from '../src/core/looks.ts';
import { TILE_COLORS } from '../src/core/tileColors.ts';
import { colorGap, lab } from '../src/core/wear.ts';

/** A picture of 100 x 80 by a color for each place. */
const picture = (at: (x: number, y: number) => number[]) => { const width = 100, height = 80, data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...at(x, y), 255].slice(0, 4), (y * width + x) * 4); return { width, height, data }; };
test('the paper round a tile, its gleam and its joints do not count', () => {
  const tile = (x: number, y: number) => x > 20 && x < 80 && y > 30 && y < 50, plain = averageOf(picture((x, y) => !tile(x, y) ? [255, 255, 255] : x % 12 === 0 ? [250, 250, 245] : x % 12 === 6 ? [20, 20, 20] : [31, 79, 90]))!;
  assert.ok(colorGap(plain.color, '#1f4f5a') < 1, plain.color); assert.ok(plain.spread <= 1);
  // White glaze is not quite the white of the paper, and a hole of paper inside a tile stays one of its pixels.
  assert.ok(colorGap(averageOf(picture((x, y) => tile(x, y) ? [243, 242, 236] : [255, 255, 255]))!.color, '#f3f2ec') < 1);
  assert.equal(averageOf(picture(() => [255, 255, 255])), null); assert.ok(averageOf(picture(x => x < 50 ? [20, 20, 20] : [230, 230, 230]))!.spread > 60);
});
test('only a picture of the tile itself is taken, the plainest first', () => {
  const names = ['DAL_MY95_4x12_MOD_Aura_RES_01_web', 'DAL_MY95_Arabesque_Aura', 'DAL_MY95_4x12_Wave_Aura', 'DAL_MY95_4x12_Aura', 'DAL_MY91_4x12_Olympus', 'https://x.y/images/mosaics/urbano-dusk-4x12.jpg', 'https://x.y/images/mosaics/urbano-dusk-3d-mix.jpg', 'MZ_ZL05_COM_02'];
  assert.ok(isScene(names[0]) && isScene('MZ_ZL05_COM_02') && !isScene(names[3])); const all = listed(names);
  assert.deepEqual(picturesOf(all, ['MY95'], 'Mythology', 'Aura'), ['DAL_MY95_4x12_Aura', 'DAL_MY95_4x12_Wave_Aura', 'DAL_MY95_Arabesque_Aura']);
  assert.equal(picturesOf(all, [], 'Urbano', 'Dusk')[0], names[5]); assert.deepEqual(picturesOf(all, [], 'Urbano', 'Dawn'), []); assert.deepEqual(picturesOf(all, ['ZL05'], 'Zellige', 'Petrolio'), []);
});
test('what was read is one color and one figure for each, and goes before the name', () => {
  const all = Object.entries(TILE_COLORS).flatMap(([s, l]) => Object.entries(l).map(([c, v]) => [`${s}/${c}`, v])); assert.ok(all.length > 1300, `${all.length}`);
  for (const [k, v] of all) { assert.match(v, /^#[0-9a-f]{6},\d{1,2}$/, k); const l = lab(v.slice(0, 7))[0], c = photographed(k)!.color; if (l < 9) assert.ok(Math.abs(lab(c)[0] - 9) < 1, `${k} ${c}`); else assert.equal(c, v.slice(0, 7)); }
  assert.equal(photographed('daltile/no such series/blue'), null); assert.equal(photographed('nothing'), null);
});
test('the own tone of a glossy glaze is its color, without gleam, joints and shadow', () => {
  // A quarter white-gray gleam, a sixth dark joints and shadow, the rest deep green a little lighter and darker from place to place. The plain average is far off, the own tone is not.
  const green = [28, 66, 44], at = (x: number, y: number) => x % 12 < 2 ? [38, 36, 34] : (x * 7 + y * 3) % 4 === 0 ? [205, 209, 208] : green.map(v => v + (x * y) % 9 - 4), p = picture(at), mean = averageOf(p)!, own = ownTone(p)!;
  assert.ok(mean.spread > 30, `${mean.spread}`); assert.ok(colorGap(mean.color, '#1c422c') > 10, mean.color); assert.ok(colorGap(own.color, '#1c422c') < 2, own.color); assert.ok(own.spread <= 16 && own.share > 0.5, JSON.stringify(own));
  // Black and white have no hue to go by: the most common lightness counts. Pure white gleam and clear ground are no tile.
  const black = ownTone(picture((x, y) => (x + y) % 3 === 0 ? [180, 181, 184] : [22, 21, 20]))!, white = ownTone(picture(x => x % 10 === 0 ? [90, 88, 85] : [226, 224, 219]))!;
  assert.ok(colorGap(black.color, '#161514') < 2, black.color); assert.ok(colorGap(white.color, '#e2e0db') < 2, white.color);
  assert.equal(ownTone(picture(() => [255, 255, 255])), null);
  // Many tones and none of them common: a small share says so.
  assert.ok(ownTone(picture((x, y) => { const v = (x * 37 + y * 91) % 240; return [v, v, v]; }))!.share < 0.25);
});

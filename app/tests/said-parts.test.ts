// Niches, seats and kitchens in the words of customers: what they ask for is drawn, what they refuse is not, and what we chose ourselves is said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import type { Units } from '../src/core/units.ts';
import type { Spot } from '../src/core/saidSizes.ts';
import { withoutKitchen } from '../src/core/saidParts.ts';
import { drawnSpace } from '../src/core/saidSpace.ts';

const draw = (spot: Spot, sizes: string, words = '', units?: Units) => drawnSpace(spot, sizes, words, units, 2);
/** Every niche as wall, from the left, over the foot of the wall, width and height, in whole inches. */
const niches = (d: ReturnType<typeof draw>) => d.surfaces.flatMap(s => s.openings.filter(o => o.type === 'niche').map(o => { const b = bounds([o.outline]); return [/(back|left|right)-wall/.exec(s.id)![1], ...[b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0].map(v => Math.floor(v / 25.4 + 0.01))].join(' '); }));
const has = (d: ReturnType<typeof draw>, part: RegExp) => d.surfaces.some(s => part.test(s.name)), told = (d: ReturnType<typeof draw>) => `${d.sizes.read.join(' ')} | ${d.sizes.assumed.join('; ')}`;

test('a niche that is spoken of is drawn, in the size and wall that were said, and usual ones for the rest', () => {
  for (const [sizes, words, is] of [
    ['5 by 3', 'Warm, with a niche', ['back 24 42 12 24']], ['5 by 3', 'niche in the back wall 12 x 28', ['back 24 40 12 28']], ['5 by 3 with a 12 x 24 niche', 'Green.', ['back 24 42 12 24']], ['5 by 3', 'a niche above it, 24 inches wide and 12 inches tall', ['back 18 48 24 12']],
    ['5 by 3', 'We want two niches', ['back 14 42 12 24', 'back 34 42 12 24']], ['5 by 3', 'two niches, one above the other', ['back 24 39 12 12', 'back 24 57 12 12']], ['5 by 3', 'a niche in the back wall and one on the left', ['back 24 42 12 24', 'left 17 42 12 24']], ['5 by 3', 'a long niche', ['back 12 48 36 12']],
    ['5 by 3 with a niche', 'The niche should be on the right wall. Blue in the niche.', ['right 12 42 12 24']],
  ] as const) assert.deepEqual(niches(draw('shower', sizes, words)), is, `${sizes} | ${words}`);
  assert.match(told(draw('shower', '5 by 3', 'with a niche')), /niche 12 x 24 in the back wall, 42 in over the floor/); assert.match(told(draw('shower', '5 by 3', 'niche in the back wall 12 x 28')), /Niche 12 x 28 in the back wall\. \|.*the niche 40 in over the floor/);
  const tub = draw('tub', 'a normal tub with a 14 by 20 inch niche, eight foot ceiling'); assert.deepEqual(niches(tub), ['back 23 18 14 20']); assert.deepEqual([tub.sizes.unused, tub.spoken], [[], []]); assert.match(told(tub), /top of the tile from the floor 96 in/);
  const said = draw('shower', '5 by 3', 'niche: 16 wide 24 tall, 50 inches off the floor'); assert.deepEqual(niches(said), ['back 22 50 16 24']); assert.match(told(said), /Niche 16 x 24 in, 50 in over the floor\. \|.*the niche in the back wall$/);
  assert.match(told(draw('shower', '1.5 m by 90 cm', 'a niche 30 x 60 cm on the left side')), /Niche 300 x 600 mm in the left wall/);
});

test('a refusal, somebody else’s and a maybe draw nothing', () => {
  for (const words of ['No niche please, and we can do without a bench.', 'no niche or bench', 'We don’t want a niche', 'not a fan of niches', 'Our old shower had a niche and a bench', 'A niche is not needed', 'we have no room for a bench and don\'t want a niche']) { const d = draw('shower', '5 by 3', words); assert.deepEqual([niches(d), has(d, /bench|seat/), d.spoken], [[], false, []], words); }
  const maybe = draw('shower', '5 by 3', 'No curb. A niche, and maybe a bench'); assert.deepEqual([niches(maybe).length, has(maybe, /bench|curb/), maybe.spoken], [1, false, ['a bench or seat (seat_or_shelf)']]);
  assert.equal(niches(draw('shower', '5 by 3', 'nothing gray, not too shiny, no curb and a niche')).length, 1);
});

test('a bench or a corner seat where there is floor for it', () => {
  const left = draw('shower', '5 by 3', 'a bench on the left'); assert.ok(has(left, /bench seat/)); assert.match(told(left), /Bench along the left wall\. \|.*the bench 15 in deep and 18 in high/);
  assert.match(told(draw('shower', '8 by 5', 'a bench along the back wall 16 inches deep')), /Bench along the back wall, 16 in deep\. \|.*the bench 18 in high/);
  const corner = draw('shower', '4 by 3', 'a corner seat and a niche'); assert.ok(has(corner, /corner seat, top/)); assert.equal(niches(corner).length, 1); assert.match(told(corner), /corner seat hung at the left end/);
  const small = draw('shower', '3 by 3', 'with a bench'); assert.ok(has(small, /corner seat/) && !has(small, /bench/)); assert.match(told(small), /would leave less than 30 in of floor, so a corner seat is drawn/);
  const teak = draw('shower', '5 by 3', 'a fold-down teak seat'); assert.ok(!has(teak, /seat/)); assert.equal(teak.spoken.length, 1);
});

test('what does not fit is left out and named, and the shower is drawn all the same', () => {
  const d = draw('shower', '3 by 3', 'a niche 40 x 12'); assert.deepEqual(niches(d), []); assert.match(d.spoken.join(), /a niche of 40 x 12 in, too large for the back wall/); assert.ok(has(d, /back wall/));
});

test('a kitchen: cabinets, counter, range and hood as they were said, and the tile up to the hood', () => {
  const d = draw('backsplash', '10 feet of counter, 18 inches high', 'white oak cabinets, a cream counter and a 36 inch range in the middle with a plaster hood'), b = bounds([d.surfaces[0].outline]), of = (kind: string) => d.things.filter(t => t.kind === kind);
  assert.deepEqual([b.x1 - b.x0, b.y1 - b.y0].map(v => Math.round(v / 25.4)), [120, 30]); assert.equal(d.surfaces[0].outline.length, 8); assert.deepEqual([of('range')[0].at.x, of('range')[0].size[0]].map(v => Math.round(v / 25.4)), [42, 36]); assert.equal(of('hood')[0].name, 'Plaster range hood');
  assert.deepEqual(new Set([...of('base-cabinets'), ...of('wall-cabinets')].map(t => t.color)), new Set(['#c9b08b'])); assert.deepEqual(of('box').map(t => t.name), ['Cream countertop', 'Cream countertop']); assert.deepEqual([d.spoken, d.sizes.unused], [[], []]);
  const sage = draw('backsplash', '8 feet', 'Our cabinets are sage green, stove on the left, no upper cabinets. A range of blues.'); assert.ok(sage.things.some(t => t.kind === 'range' && t.at.x < 800)); assert.ok(!sage.things.some(t => t.kind === 'wall-cabinets')); assert.equal(sage.things.find(t => t.kind === 'base-cabinets')!.color, '#a3ad94');
  const plain = draw('backsplash', 'ten feet of counter, 18 to the cabinets', 'A range of greens'); assert.deepEqual([plain.things, plain.surfaces[0].outline.length], [[], 4]);
});

test('the color of cabinets and counters is none of the tile', () => {
  const left = (s: string) => withoutKitchen(s).replace(/ +/g, ' ').trim(); assert.equal(left('Warm white tile. Sage green cabinets, a cream counter'), 'Warm white tile. cabinets, a counter'); assert.equal(left('Our cabinets are navy blue. Green tile, please'), 'Our cabinets are . Green tile, please'); assert.equal(left('Green and brass, nothing gray'), 'Green and brass, nothing gray');
});

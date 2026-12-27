// Whole briefs as homeowners, contractors and designers write or dictate them. A size read wrongly is the worst that can happen here, so numbers that measure something else are in most of them;
// each is read twice: given as the sizes, and given as the customer's words with no sizes at all.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import type { Spot } from '../src/core/saidSizes.ts';
import { drawnSpace } from '../src/core/saidSpace.ts';

const inch = (v: number) => Math.round(v / 25.4 * 10) / 10;
/** What was drawn: width, depth and height as read, openings of the walls (wall, what, size), and what else stands there. */
const seen = (spot: Spot, sizes: string, words: string) => {
  const d = drawnSpace(spot, sizes, words, undefined, 2), at = (id: string) => /(back|left|right)-wall$/.exec(id)?.[1];
  return { d, size: ['width', 'depth', 'height'].flatMap(k => typeof d.sizes.space[k] === 'string' ? [inch(parseFloat(d.sizes.space[k] as string))] : []).join(' '),
    parts: [...d.surfaces.flatMap(s => s.openings.filter(() => at(s.id)).map(o => { const b = bounds([o.outline]); return `${at(s.id)} ${o.type} ${inch(b.x1 - b.x0)}x${inch(b.y1 - b.y0)}`; })), ...d.surfaces.some(s => /bench seat/.test(s.name)) ? ['bench'] : [], ...spot === 'shower' && !/neo/i.test(sizes + words) ? ['left', 'right'].filter(w => !d.surfaces.some(s => at(s.id) === w)).map(w => `open ${w}`) : [], ...d.surfaces.filter(s => /bench.* seat|bench.*top/.test(s.name)).length > 1 ? ['second bench'] : [], ...d.things.some(t => t.kind === 'corner-shelf') ? ['corner shelf'] : [], ...spot === 'backsplash' ? d.surfaces.filter(s => at(s.id) !== 'back').map(s => { const b = bounds([s.outline]); return `${at(s.id)} run ${inch(b.x1 - b.x0)}`; }) : [], ...d.surfaces.some(s => /corner seat, top/.test(s.name)) ? ['seat'] : [], ...d.things.filter(t => t.kind === 'range' || t.kind === 'sink').map(t => `${t.kind} at ${inch(t.at.x)}`), ...d.things.filter(t => t.kind === 'shower-valve').map(t => t.at.x < 300 ? 'valve left' : 'valve right')].sort() };
};
const BRIEFS: [Spot, string, size: string, parts: string[], /** Named and not drawn. */ named?: RegExp][] = [
  ['shower', 'Old blue and white pottery, 5 x 3 ft, no pale blue seat that matches nothing. A bench along the right wall, 15 in deep, a niche.', '60 36 84', ['back niche 12x24', 'bench']],
  ['shower', "Our shower is 5x3 with 8 ft ceilings. House was built in 1962 and we have 3 kids. I'd like green tile, a niche on the long wall and a bench. We'd like it done in 2 weeks.", '60 36 96', ['back niche 12x24', 'bench']],
  ['shower', 'sixty by thirty two shower, tile to the ceiling at nine foot, plumbing is on the left, niche opposite the shower head', '60 32 108', ['right niche 12x24', 'valve left']],
  ['shower', 'Master shower measures 5\' 3 1/2" x 36 1/4", walls 96" high. 12x24 porcelain on the walls, 2x2 mosaic on the floor. Niche on the plumbing wall.', '63.5 36.3 96', ['left niche 12x24', 'valve left']],
  ['shower', '60 wide 32 deep 8 foot ceiling, curbless, linear drain', '60 32 96', []],
  ['shower', "it's a 3 ft square shower stall with a corner seat, tile up to 7 feet", '36 36 84', ['seat']],
  ['shower', 'Neo-angle shower in the corner, 38 inches on each wall, glass door is 24 inches. White subway 3x6.', '38 38 84', [], /the glass or door/],
  ['shower', 'Walk in shower 4 1/2 by 6 ft, bench across the back 16 inches deep, two shower heads, window on the back wall 36 wide 18 tall, bottom at 60 inches off the floor', '72 54 84', ['back window 36x18', 'bench'], /second, rain or hand shower/],
  ['shower', 'Shower about 60" long and 34" deep. Theres a window in it 24x36, the sill is about 4 ft up. Nich 14x14 on the left.', '60 34 84', ['back window 24x36', 'left niche 14x14']],
  ['shower', "36 x 60 shower with a window 2' x 3' on the right wall and a floating teak bench; no niche", '60 36 84', ['right window 24x36'], /a bench or seat/],
  ['shower', `We have a budget of 8000 dollars and a 5 foot by 30 inch space where the old tub was. My husband is 6'4" so the shower head needs to be high. Blue tile 4x12.`, '60 30 84', []],
  ['shower', 'Bathroom is 8x10, the shower is 4x5 in the corner. Bench on the short wall. Ceiling is 9 ft.', '60 48 108', ['bench']],
  ['shower', 'need shower tiled 60x36x96, pan already in, 90 sq ft of 12x24, niche 12x20 centered on back wall 48 off floor', '60 36 96', ['back niche 12x20']],
  ['shower', 'Five by three. I am 62 and my knees are bad so a bench 17 inches high on the back wall and a grab bar. Tile around 3 by 12.', '60 36 84', ['seat'], /grab bars/],
  ['shower', 'ok so the shower is about 4 feet by 5 and a half, ceilings are nine foot but only tile to seven, shower head stays on the right wall, niche by the shower head for shampoo, bench at the foot end', '66 48 84', ['bench', 'right niche 12x24', 'valve right']],
  ['shower', "Remodel, demo existing fiberglass 32x60 unit, new tile shower same footprint, 2 niches 12x12 stacked, 2 inch drain, 4 inch curb, glass panel 30 inches. Kerdi board walls to 8'.", '60 32 96', ['back niche 12x12', 'back niche 12x12'], /the glass or door/],
  ['shower', 'We want the shower 72 inches long by 42 inches deep, floor to ceiling tile, 10ft ceiling, 24x48 slabs. No window. Bench on the left 14 inches deep, niche above the bench', '72 42 120', ['bench', 'left niche 12x24']],
  ['shower', 'Customer wants 5 ft wide x 32 in deep, 7 ft tile height, niche 14" x 30" vertical on the back wall, 40" off the floor. 1/8 grout joints, 3/8 thick tile.', '60 32 84', ['back niche 14x30']],
  ['shower', "Shower for a couple, both 6 feet tall. Seven by four with two shower heads one on each end, long niche on the back wall, bench optional", '84 48 84', ['back niche 36x12', 'valve left', 'valve right'], /a bench or seat/],
  ['shower', `The space is 34 1/2 inches deep, 59 3/4 wide. Ceiling height 7 foot 10. $15k budget, call 512-555-0199. Shampoo niche on the left hand wall, she's 5'2" so not too high`, '59.8 34.5 94', ['left niche 12x24']],
  ['shower', "I want to redo my shower. It's roughly five foot wide and about thirty inches front to back. Ceiling is standard eight foot. The window's on the right hand wall about two foot square. Shower head's on the left.", '60 30 96', ['right window 24x24', 'valve left']],
  ['shower', 'Second floor bath, shower 42x60, tile to 90", (2) niches 14x20 on back wall, bench 16"d x 18"h right wall, 6x36 wood look on bath floor', '60 42 90', ['back niche 14x20', 'back niche 14x20', 'bench']],
  ['shower', '5 x 7 bathroom with a 32 x 32 corner shower. Navy tile', '32 32 84', ['open right']],
  ['shower', 'Shower is 5ft by 2ft 10in with an 8ft ceiling, window in the left wall 2ft by 3ft starting 4ft from the floor', '60 34 96', ['left window 24x36']],
  ['tub', `5' tub, 3 walls to ceiling (96"), window 24"w x 36"h on back wall, 18" above tub deck, plumbing right`, '60 30 96', ['back window 24x36', 'valve right']],
  ['tub', 'Clawfoot is gone, putting in a 66 inch soaking tub, 32 wide, tile up seven feet, two niches one over the other at the foot end', '66 32 84', ['right niche 12x12', 'right niche 12x12', 'valve left']],
  ['backsplash', 'Kitchen has 10 cabinets, 8 foot ceilings, 13 feet of counter total, subway tile', '156 18', []],
  ['shower', 'The master bath is 12 by 14 and the shower takes up one corner, 4 by 6. Glass on two sides. Tile goes to the ceiling at 9 feet.', '72 48 108', ['open right']],
  ['shower', "Curb to back wall is 34 inches and it's 58 inches left to right. We're thinking 3 x 9 tile in a stack bond", '58 34 84', []],
  ['shower', 'long wall is 5 feet, short walls 3 feet, ceiling 8, window on short wall opposite the shower head', '60 36 96', ['right window 18x36', 'valve left']],
  ['shower', 'Our shower is five by three feet, with the ceiling at eight feet and a niche about a foot wide and two feet tall in the back wall, four feet up', '60 36 96', ['back niche 12x24']],
  ['shower', `two person shower 7' long 3' 6" deep, benches at both ends, valve on the back wall`, '84 42 84', ['bench', 'second bench', 'valve right']],
  ['tub', 'tile tub surround 60x32x80 with corner shelf, small window 2x2 on the back wall', '60 32 80', ['back window 24x24', 'corner shelf']],
  ['tub', 'back wall 5 ft, sides 32 in and go up 6 ft from the tub, 12x24 stacked', '60 32 92', []],
  ['backsplash', '10x1.5 ft backsplash, gas range 30 inches wide in the center', '120 18', ['range at 45']],
  ['tub', 'tub/shower combo, standard 60x30 alcove, 8 foot ceiling, window over the tub 24x36, sill about 5 ft up, plumbing is on the left, one niche on the foot end', '60 30 96', ['back window 24x36', 'right niche 12x24', 'valve left']],
  ['tub', `Hall bath tub surround for the 2 kids, 5 ft tub, tile to the ceiling which is 7'10", niche on the back wall 24 wide by 12 tall`, '60 30 94', ['back niche 24x12']],
  ['tub', 'a normal tub with a small window above it. Subway tile 3 x 6 in white. The faucet end is on the right', '60 30 84', ['back window 24x24', 'valve right']],
  ['tub', 'Tub is 60 by 32 and tile goes 6 feet above the tub. window 30 wide by 24 high centered on the long wall', '60 32 92', ['back window 30x24']],
  ['tub', '32 inch tub, 60 long, tile to 8 feet, window 32x48 with the sill 42 inches off the floor, right wall has the faucet', '60 32 96', ['back window 32x48', 'valve right']],
  ['tub', `guest bath: 60" tub, 8' ceilings, but tile only 6 feet up from the floor`, '60 30 72', []],
  ['backsplash', '18 in from counter to cabinets, 12 feet of counter, range in the middle, sink under the window', '144 18', ['back window 36x14', 'range at 57', 'sink at 13.5']],
  ['backsplash', `Kitchen backsplash 10' 6" long 18" high. 30" gas range on the left, farmhouse sink on the right under a window 36 wide 40 tall. 4x12 zellige. Navy lowers, no uppers.`, '126 18', ['back window 36x14', 'range at 24', 'sink at 79.5']],
  ['backsplash', 'about 30 square feet of backsplash, counter is 11 feet, 20 inches up to the uppers, sink in the middle, 4 outlets', '132 20', ['sink at 51'], /outlets/],
  ['backsplash', 'Counter run is 96 inches, backsplash to the ceiling behind the 36 inch range, open shelves either side, marble look. We cook for 6 people.', '96 18', ['range at 30']],
  ['backsplash', `L shaped kitchen, counter is 9 ft on one wall and 6 ft on the other, 18 inches high, stove on the long wall, island 8 feet with quartz top`, '108 18', ['left run 72', 'range at 39'], /the island/],
  ['floor', 'Hall bath floor five by eight, 12x24 porcelain, 2 kids and a dog', '60 96', []],
  ['patio', 'Back patio about 12 by 20 with 3 steps down to the yard. House from 1998.', '144 240', [], /the steps/],
  ['fireplace', 'Fireplace wall 6 ft wide, floor to ceiling, 9 foot ceilings, firebox 36 by 30', '72 108', []],
];

test('a whole brief gives the right sizes, and draws the right things on the right walls', () => {
  for (const [spot, said, size, parts, named] of BRIEFS) for (const [sizes, words] of [[said, ''], ['', said]]) {
    const got = seen(spot, sizes, words), where = `${sizes ? 'sizes' : 'words'}: ${said}`; assert.equal(got.size, size, where); assert.deepEqual(got.parts, [...parts].sort(), where); if (named) assert.match(got.d.spoken.join('; '), named, where);
  }
});

test('sizes said for themselves win over numbers in the words, and what the words add is taken', () => {
  assert.equal(seen('shower', '5 by 3', 'Our bathroom is 8 by 10. Eight foot ceiling. Niche 12 x 28.').size, '60 36 96'); assert.equal(seen('shower', '5 by 3', 'We saw a 4 by 6 shower in a hotel').size, '60 36 84');
  assert.equal(seen('shower', '5 by 3', 'a niche 30 x 60 cm').d.sizes.units, 'in'); assert.equal(seen('tub', 'a normal tub', 'We are 4 people and call 555-0188').size, '60 30 84');
});

test('refused, somebody else’s or unsure: no window and no sink; and what does not fit is named', () => {
  for (const words of ['no window', 'There are no windows in it', 'My sister’s shower has a window']) assert.deepEqual(seen('shower', '5 by 3', words).parts, [], words);
  const maybe = seen('shower', '5 by 3', 'maybe a window'); assert.deepEqual(maybe.parts, []); assert.match(maybe.d.spoken.join(), /a window/); assert.deepEqual(seen('backsplash', '8 feet', 'no sink here').parts, []);
  const wide = seen('shower', '3 by 3', 'window 40 x 20'); assert.deepEqual(wide.parts, []); assert.match(wide.d.spoken.join(), /a window of 40 x 20 in, too wide for the back wall/);
  const over = seen('shower', '5 by 3, tiled to 6 feet', 'window 24 x 36, sill 60 inches off the floor'); assert.deepEqual(over.parts, []); assert.match(over.d.spoken.join(), /sill at 60 in, which does not lie within the tile/);
  const away = seen('backsplash', '10 feet', 'the sink is in the island'); assert.deepEqual(away.parts, []); assert.match(away.d.spoken.join(), /the sink in the other counter/);
});

test('glass in place of a wall, a drain in the middle and a neo-angle are built so', () => {
  const glass = seen('shower', '5 by 3, glass on the left side', 'A niche').d; assert.ok(!glass.surfaces.some(s => /left-wall/.test(s.id))); assert.match(glass.sizes.assumed.join(), /tile on two walls/); assert.match(glass.sizes.read.join(' '), /No tile on the left side/);
  const middle = seen('shower', '4 by 4', 'drain in the middle').d; assert.doesNotMatch(middle.sizes.assumed.join(), /linear drain/); assert.match(middle.sizes.read.join(' '), /Drain in the middle/);
  const neo = seen('shower', 'neo angle shower, 38 on each side', '').d; assert.ok(!neo.surfaces.some(s => /right-wall/.test(s.id))); assert.deepEqual(neo.spoken, []);
});

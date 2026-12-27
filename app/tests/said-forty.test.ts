// What a homeowner says beside the size: parts that only some speak of, and colors, grout and metal they want or refuse. From 40 briefs by somebody who knew none of the rules, and 30 more of our own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../server/catalog.ts';
import { sessionText } from '../server/sessionTool.ts';
import { bounds } from '../src/core/geometry.ts';
import type { Spot } from '../src/core/saidSizes.ts';
import { drawnSpace } from '../src/core/saidSpace.ts';
import { hearWishes, heardText } from '../src/core/saidWishes.ts';
import { beginSession } from '../src/core/session.ts';
import { surfaceProblems } from '../src/core/surface.ts';

const inch = (v: number) => Math.round(v / 25.4 * 10) / 10, draw = (spot: Spot, words: string) => { const d = drawnSpace(spot, '', words, undefined, 2); for (const s of d.surfaces) assert.deepEqual(surfaceProblems(s), [], `${words}: ${s.name}`); return d; };
const size = (d: ReturnType<typeof draw>) => ['width', 'depth', 'height'].flatMap(k => typeof d.sizes.space[k] === 'string' ? [inch(parseFloat(d.sizes.space[k] as string))] : []).join(' ');
const wall = (d: ReturnType<typeof draw>, side: string) => d.surfaces.find(s => s.id.endsWith(`-${side}-wall`)), high = (d: ReturnType<typeof draw>, side: string) => { return inch(bounds([wall(d, side)!.outline]).y1 + wall(d, side)!.place.z); };
const openings = (d: ReturnType<typeof draw>, side: string) => wall(d, side)!.openings.map(o => { const b = bounds([o.outline]); return `${o.type} ${inch(b.x1 - b.x0)}x${inch(b.y1 - b.y0)} at ${inch(b.y0)}`; });

test('sizes that were taken for something else, or something else for them', () => {
  const all: [Spot, string, string][] = [
    ['tub', 'tub surround 60 x 32 with a window over the tub, 24 wide 36 high', '60 32 84'], ['tub', "alcove tub, 5ft, tile up to the ceiling which is 9'", '60 30 108'], ['tub', 'Drop-in tub along the window wall, five and a half feet, tile around it to 48 inches', '66 30 48'], ['tub', 'a normal tub, 8 foot ceiling', '60 30 96'],
    ['shower', 'The niche should be tall and skinny, 12 by 36, in the wall opposite the shower head. Shower 60x36x96.', '60 36 96'], ['shower', 'rough opening is 61 1/4 by 37 1/2, ceiling 95', '61.3 37.5 95'], ['shower', "Shower 5'x3' subway tile but not boring", '60 36 84'],
    ['shower', "Two windows, high up, 30 by 12 each, on the back wall. Shower's 7 foot by 40 inches and the ceiling is nine two.", '84 40 110'], ['shower', '5 wide 7 long, ceiling 10, tile only up to 8', '60 84 96'], ['shower', '42 inch high half wall, 6 ft x 3.5 ft. Two benches.', '72 42 84'],
    ['backsplash', 'backsplash behind stove only, 36 wide, from the counter to the hood 30 inches', '36 30'], ['backsplash', 'Galley kitchen, two walls, each nine feet. Cupboards start 19 inches above the granite', '108 19'], ['backsplash', 'Wall is eleven feet long, 18 inches between counter and uppers. Hood goes up to the ceiling', '132 18'], ['backsplash', 'Powder room, just the wall behind the sink, 5 feet wide and 8 high', '60 96'],
    ['patio', 'Pool deck, 30 feet along the house and 12 out', '360 144'], ['fireplace', '5 foot 6 wide, tile from floor to mantel at 50 inches, firebox 32w x 28h', '66 50'], ['shower', 'Shower is 1.6 m by 0.9 m and 2.4 m high', '63 35.4 94.5']];
  for (const [spot, said, want] of all) assert.equal(size(draw(spot, said)), want, said);
  const steps = draw('steps', 'front stoop, three steps, 5 feet wide, each 7 inches high and 12 deep'); assert.match(steps.sizes.read.join(' '), /Each rise 7 in\. Each tread 12 in\. 3 steps\./); assert.deepEqual(steps.sizes.unused, []);
});

test('a corner shower has two tiled walls, a half wall is half, one wall is one', () => {
  const corner = draw('shower', 'Corner shower, 42x42, glass on two sides'); assert.ok(wall(corner, 'left') && !wall(corner, 'right')); assert.ok(corner.surfaces.some(s => /curb-right/.test(s.id))); assert.match(corner.sizes.assumed.join('; '), /tile on two walls.*left corner/); assert.deepEqual(corner.spoken, []);
  assert.ok(!wall(draw('shower', 'corner shower 36 x 36, plumbing on the right wall'), 'left'), 'the wall with the shower head stays');
  const half = draw('shower', 'shower 36 x 36 with a half wall on the left and glass above it'); assert.equal(high(half, 'left'), 42); assert.equal(high(half, 'right'), 84); assert.ok(half.things.some(t => t.kind === 'glass')); assert.match(half.spoken.join(), /top and the outside of the half wall/);
  const pony = draw('shower', '66 x 34 with a pony wall 40 inches tall on the right side, bench against it'); assert.equal(high(pony, 'right'), 40); assert.equal(size(pony), '66 34 84'); assert.match(pony.sizes.read.join(' '), /Bench along the right wall/);
  const out = draw('shower', 'Outside shower on the deck wall 4 ft wide, 7 ft high'); assert.ok(!wall(out, 'left') && !wall(out, 'right')); assert.ok(out.surfaces.every(s => s.outdoors));
  const free = draw('tub', 'Freestanding tub in front of a tiled wall, wall is 9 feet wide and 8 high'); assert.equal(free.surfaces.length, 1); assert.equal(high(free, 'back'), 96); assert.ok(free.things.some(t => t.kind === 'tub'));
});

test('ceiling, second bench, footrest, corner shelves, folding seat, apron and niches are drawn', () => {
  const steam = draw('shower', 'steam shower 5x4 with tile on the ceiling, bench all the way across the back'); assert.ok(steam.surfaces.some(s => /ceiling/.test(s.id))); assert.ok(steam.surfaces.some(s => s.steam)); assert.deepEqual(steam.spoken, []);
  assert.ok(!draw('shower', '5 x 3, tiled up to the ceiling, 8 feet').surfaces.some(s => /ceiling/.test(s.id)), 'up to it, not on it'); assert.ok(!draw('shower', '5 x 3, no steam').surfaces.some(s => s.steam || /ceiling/.test(s.id)));
  const two = draw('shower', "7' long 3' 6\" deep, benches at both ends"); assert.equal(two.surfaces.filter(s => /bench.* seat/.test(s.name)).length, 2); assert.deepEqual(two.spoken, []);
  assert.ok(draw('shower', "5 x 3. She'd love a ledge to prop her foot on when she shaves").surfaces.some(s => /footrest/.test(s.id)));
  const shelf = draw('shower', '3 x 5. One shampoo shelf in the corner.'); assert.equal(shelf.things.filter(t => t.kind === 'corner-shelf').length, 1); assert.equal(draw('shower', '3 x 5, no shelf').things.length, 0);
  const pair = draw('tub', '54 inch tub. Two little shelves for soap in the corners').things.filter(t => t.kind === 'corner-shelf'); assert.equal(new Set(pair.map(t => t.at.x)).size, 2);
  const fold = draw('shower', '60 by 36 with a fold down seat on the right wall'); assert.ok(fold.things.some(t => t.name === 'Fold-down seat' && t.at.x > 1500)); assert.match(fold.spoken.join(), /solid wood in the wall behind/);
  assert.ok(draw('shower', '60 by 36 with a fold down seat, a foot ledge for shaving').surfaces.some(s => /footrest/.test(s.id) && s.place.x > 1000), 'not under the seat');
  assert.ok(draw('tub', 'five foot tub with a tiled apron').surfaces.some(s => /front-of-the-tub/.test(s.id)));
  const niches = draw('shower', '34 by 60, two niches, one by the head and one low for shaving'); assert.match(openings(niches, 'left').join(), /niche 12x24/); assert.match(openings(niches, 'back').join(), /^niche 12x12 at 14/); assert.doesNotMatch(niches.sizes.read.join(), /12 x 12/, 'its size is ours');
  const heads = draw('shower', 'Two shower heads, one each end, 7 feet by 3 and a half'); assert.equal(heads.things.filter(t => t.kind === 'shower-head').length, 2);
});

test('what only sounds like a part is none', () => {
  const none = draw('shower', '5 x 3 shower, one step up, 4 feet from the door. We have steam radiators in the house. No corner shower please'); assert.equal(none.surfaces.length, 7); assert.deepEqual(none.spoken, []); assert.deepEqual(none.things, []);
  assert.deepEqual(draw('tub', '60 x 30 tub, 8 ft ceiling. The old one had a shelf.').things, []); assert.deepEqual(draw('shower', '5 x 3 with a niche with a glass shelf in it').things, []);
});

test('a counter round a corner, a powder room, only the range, and what stays named', () => {
  const l = draw('backsplash', 'A backsplash, L shaped, 8 feet on the sink side and 5 feet on the stove side. Sink under the window. Oak cabinets.'), b = bounds([wall(l, 'left')!.outline]); assert.equal(size(l), '60 18'); assert.equal(inch(b.x1), 96); assert.equal(wall(l, 'left')!.openings.length, 1); assert.deepEqual(l.spoken, []); assert.ok(['range', 'sink'].every(k => l.things.some(t => t.kind === k)));
  const wrap = draw('backsplash', 'tile needs to wrap: 7 ft one way, 4 ft the other. 20 inch tall'); assert.equal(size(wrap), '84 20'); assert.ok(wall(wrap, 'left')); assert.equal(draw('backsplash', '10 feet by 18 inches').surfaces.length, 1);
  const powder = draw('backsplash', 'Powder room, the wall behind the sink, 5 feet wide and 8 high'); assert.deepEqual([...new Set(powder.things.map(t => t.kind))], ['vanity', 'mirror']);
  const only = draw('backsplash', 'backsplash behind stove only, 36 wide, from the counter to the hood 30 inches'); assert.ok(!only.things.some(t => /cabinets/.test(t.kind)));
  for (const [spot, words, named] of [['shower', '6 x 4, a floating bench on the left', /floating along the left wall/], ['backsplash', '12 feet of wall, fridge on the right end', /fridge at the right end/], ['floor', 'bathroom 8x10, and the same in the shower', /the shower, a space of its own/], ['shower', '3 by 4, the roof slopes', /sloping ceiling/], ['shower', '60x32 acrylic pan we keep', /kept shower base/], ['entry', 'Foyer, L shaped, 8 x 10', /other part of the floor/]] as [Spot, string, RegExp][]) assert.match(draw(spot, words).spoken.join('; '), named, words);
});

test('colors, grout and metal are heard, and a refusal is never a wish', () => {
  const heard = (words: string) => heardText(hearWishes(words)), all: [string, string][] = [
    ["I don't care about color as long as it isn't gray or beige", 'Tile colors: not gray or beige.'], ['Green but not mint.', 'Tile colors: green, not mint.'], ['White. I mean really white, not cream. Black grout maybe?', 'Tile colors: white, not cream. Grout: black.'],
    ['a black shower. No white grout please', 'Tile colors: black. Grout: not white.'], ['No red. Navy island in the room so it has to go with navy.', 'Tile colors: not red. To go with: navy.'], ['We had white subway in the last house. Teal or plum.', 'Tile colors: teal and plum. Had before, so not the same again: white.'],
    ['Brick red has to go, thinking slate gray', 'Tile colors: slate gray, not brick red.'], ["I'm over white. Copper range hood", 'Tile colors: not white. Metal: copper.'], ['Dusty green, bone colored joints', 'Tile colors: dusty green. Grout: bone.'], ['My husband wants black, I said no way, we settled on dark green', 'Tile colors: dark green.'],
    ['Dark blue. Matte black everything.', 'Tile colors: dark blue. Metal: matte black.'], ['Spa like. No brass.', 'Metal: not brass.'], ['Lavender? Or is that a mistake', 'Tile colors: perhaps lavender.'], ['white oak cabinets and a navy vanity', ''], ['Oak cabinets we are keeping, honey colored', 'To go with: honey.'], ['Somewhere calm to wake up', '']];
  for (const [words, want] of all) assert.equal(heard(words), want, words);
});

test('start_session says what it heard, and keeps a hidden refusal as a plain one', () => {
  const words = "As long as it isn't gray or beige. Shower, five feet by thirty inches. No green.", b = beginSession(catalog(), { spot: 'shower', sizes: '', words }), text = sessionText(b.job, catalog(), b, b.sizes, b.spoken, b.heard);
  assert.match(text, /WISHES AS READ .*: Tile colors: not gray, beige or green\./); assert.deepEqual(b.job.wishes!.likes, ['no gray', 'no beige']); assert.equal(b.job.wishes!.words, words);
});

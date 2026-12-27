// What somebody who understood the customer says is there wins over the rules that read the words (core/saidGiven.ts): the same function for start_session and for the form.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { begunText, sessionShape } from '../server/sessionTool.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { joinCatalog } from '../src/core/products.ts';
import type { Understood } from '../src/core/saidGiven.ts';
import type { Spot } from '../src/core/saidSizes.ts';
import { beginSession } from '../src/core/session.ts';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const inch = (v: number) => Math.round(v / 25.4 * 10) / 10;
const begin = (spot: Spot, words: string, understood?: Understood, sizes = '') => { const b = beginSession(catalog, { spot, sizes, words, understood }); return { ...b, text: begunText(b.job, catalog, spot, b), parts: parts(b.job) }; };
/** Openings with their wall, and what else stands there. */
const parts = (job: Job) => [...job.surfaces.filter(s => s.type === 'wall').flatMap(s => s.openings.map(o => { const b = bounds([o.outline]); return `${/(back|left|right)-wall$/.exec(s.id)?.[1]} ${o.type} ${inch(b.x1 - b.x0)}x${inch(b.y1 - b.y0)}`; })), ...job.surfaces.some(s => /bench seat/.test(s.name)) ? ['bench'] : [], ...job.surfaces.some(s => /corner seat, top/.test(s.name)) ? ['seat'] : [], ...job.things.map(t => t.kind).filter(k => ['range', 'hood', 'sink', 'wall-cabinets'].includes(k))].filter((x, i, all) => all.indexOf(x) === i || !/^wall-/.test(x)).sort();
const measure = (job: Job, end: string) => { const b = bounds([job.surfaces.find(s => s.id.endsWith(end))!.outline]); return [inch(b.x1 - b.x0), inch(b.y1 - b.y0)]; };

test('a part the rules misread is taken out, one they missed is put in, and the rest still comes from the words', () => {
  const words = 'Five by three, eight foot ceiling. No, not like the one in the hotel, where a bench ran along the left. We do love a spot for shampoo by the window side, a foot square.';
  const b = begin('shower', words, { bench: false, niches: [{ wall: 'right', width: '12 in', height: '1 ft', up: 48 }], windows: [] });
  assert.deepEqual(b.parts, ['right niche 12x12']); assert.deepEqual(measure(b.job, 'back-wall').map(Math.floor), [60, 96]);
  assert.match(b.text, /FROM “understood”, as you gave it: a niche 12 in x 12 in in the right wall, 48 in up; no window; no bench\./); assert.match(b.text, /THE REST AS READ FROM THEIR WORDS by our rules, which may be wrong: Width along the back wall 60 in/i); assert.match(b.text, /ASSUMED, ours and not the customer’s: tile goes up to the ceiling, 96 in/);
  const niche = b.job.surfaces.find(s => s.id.endsWith('right-wall'))!; assert.ok(Math.abs(bounds([niche.openings[0].outline]).y0 + niche.place.z - 48 * 25.4) < 30, 'as high as it was given');
});

test('false takes out what the rules would draw, and it is no longer named as spoken of', () => {
  const words = 'a niche 12x24 in the back wall, a bench on the left, a window on the right wall, tile on the ceiling, half wall on the right with glass, shower head on the left', was = begin('shower', words, undefined, '6 by 4'), now = begin('shower', words, { niches: [], bench: false, corner_seat: false, windows: [], half_wall: false, glass_side: false, wet_wall: false, ceiling: false }, '6 by 4');
  assert.ok(was.parts.length > 1, was.parts.join()); assert.deepEqual(now.parts, []); assert.deepEqual(now.job.things, []); assert.doesNotMatch(now.text, /SPOKEN OF, NOT DRAWN/); assert.match(now.text, /no niche; no window; no bench; no corner seat; no half wall; tiled walls on both sides/); assert.ok(['left', 'right', 'back'].every(w => now.job.surfaces.some(s => s.id.endsWith(`${w}-wall`))));
  // A bench only spoken of, “maybe a bench”, is settled too.
  assert.match(begin('shower', 'maybe a bench').text, /NOT DRAWN YET: a bench/); assert.doesNotMatch(begin('shower', 'maybe a bench', { bench: false }).text, /NOT DRAWN YET/); assert.deepEqual(begin('shower', 'maybe a bench', { bench: { along: 'right', depth: '14 in' } }).parts, ['bench']);
});

test('given sizes win, and what the words said of them is not told as if it held', () => {
  const b = begin('shower', 'the bathroom is 8 by 10 and the shower takes 5 by 3 of it', { width: '66 in', depth: '3 ft', height: '96 in', curb: false }), [w, h] = measure(b.job, 'back-wall'); assert.equal(w, 66); assert.ok(h >= 96); assert.ok(!b.job.surfaces.some(s => /curb/.test(s.id)));
  assert.doesNotMatch(b.text, /READ FROM THEIR WORDS|No unit was said|ask only|longer side/); assert.match(b.text, /width 66 in; depth 36 in; height 96 in; no curb/); assert.match(b.text, /ASSUMED, ours and not the customer’s: a linear drain at the back, and tile on three walls/);
  // One of them alone: the others still come from the words.
  const one = begin('shower', '', { height: '9 ft' }, '5 by 3'); assert.equal(measure(one.job, 'back-wall')[0], 60); assert.match(one.text, /REST AS READ[^\n]*Width along the back wall 60 in, depth to the entrance 36 in/i);
  assert.equal(begin('steps', '', { count: 5, width: '5 ft' }).job.surfaces.filter(s => /riser|rise/i.test(s.name)).length, 5);
});

test('metric lengths make a metric job, and the drain, seat and half wall go where they are given', () => {
  const b = begin('shower', '', { width: '1500 mm', depth: '90 cm', corner_seat: { corner: 'right' }, drain: 'middle', wet_wall: 'left' }); assert.equal(b.job.units, 'mm'); assert.deepEqual(b.parts, ['seat']); assert.match(b.text, /a curb, and tile on three walls/); assert.doesNotMatch(b.text, /linear drain at the back/); assert.equal(b.now.drawn.drain, 'middle'); assert.ok(b.job.things.some(t => t.kind === 'shower-head'));
  const half = begin('shower', '', { half_wall: { side: 'left', height: '40 in', glass: true }, drain: 'left' }, '5 by 4'); assert.ok(measure(half.job, 'left-wall')[1] < 45); assert.equal(half.now.drawn.drain, 'left'); assert.deepEqual(half.now.drawn.half_wall, { side: 'left', height: 1016, glass: true });
  const open = begin('shower', '', { glass_side: 'right' }, '5 by 4'); assert.ok(!open.job.surfaces.some(s => s.id.endsWith('right-wall'))); assert.match(open.text, /tile on two walls/);
});

test('two niches over each other, a tub, and a kitchen', () => {
  assert.deepEqual(begin('tub', 'a normal tub, one niche', { niches: [{ wall: 'left', width: '12 in', height: '12 in', up: '30 in' }, { wall: 'left', width: '12 in', height: '12 in', up: '50 in' }] }).now.drawn.niches.map(n => [n!.wall, inch(n!.up!)]), [['left', 30], ['left', 50]]);
  const words = '10 feet of counter, white oak cabinets, a 36 inch range in the middle and a hood'; assert.deepEqual(begin('backsplash', words).parts, ['hood', 'range', 'wall-cabinets']);
  const b = begin('backsplash', words, { range: false, uppers: false, sink: { at: 'left', under_window: true }, windows: [{ width: '3 ft', height: '3 ft' }] }); assert.deepEqual(b.parts, ['back window 36x14', 'sink']); assert.ok(b.job.things.some(t => /oak/i.test(t.name)), 'the color of the cabinets still comes from the words'); assert.match(b.text, /no range; a sink under the window, at the left; no wall cabinets/);
  assert.deepEqual(begin('backsplash', '', { range: { at: 'left', width: '30 in' }, hood: false }, '12 feet').now.drawn.range, { at: 'left', width: 762 });
});

test('what cannot be is refused in words that say what to do', () => {
  assert.throws(() => begin('floor', '', { bench: {} }), /“bench” does not go with the place “floor”\. For it there is: width, depth/); assert.doesNotThrow(() => begin('floor', '', { bench: false, niches: [] }));
  assert.throws(() => begin('shower', '', { width: 5 }), /Shower, width: 5 in is too small\. It has to be at least 24 in\. Say the unit with it, like "5 ft"/); assert.throws(() => begin('shower', '', { niches: [{ width: 'wide' }] }), /niche, width: “wide” is not a length\. Write it like "60 in"/); assert.throws(() => begin('shower', '', { bench: {}, corner_seat: {} }), /only one of the two/);
  // Too large for its wall: said, and the space is drawn all the same.
  const b = begin('shower', '', { niches: [{ wall: 'left', width: '50 in', height: '12 in' }] }, '5 by 3'); assert.match(b.text, /NOT DRAWN YET: a niche of 50 x 12 in, too large for the left wall/); assert.deepEqual(b.now.drawn.niches, [null]);
  const shape = z.strictObject(sessionShape); assert.ok(shape.safeParse({ place: 'shower', understood: { bench: false, niches: [{ wall: 'left', up: 40 }], glass_side: 'left' } }).success); assert.ok(!shape.safeParse({ place: 'shower', understood: { seat: true } }).success); assert.match(shape.safeParse({ place: 'shower', understood: { bench: 'left' } }).error!.issues[0].message, /Give false for none, true .* It takes: along, depth, up/); assert.deepEqual(begin('shower', '', { bench: true } as never, '6 by 4').parts, ['bench']);
});

test('what was read, given back as it is, draws the same space: so putting one thing right moves nothing else', () => {
  for (const [spot, words] of [['shower', 'five by three, eight foot ceiling, a 12 x 28 niche in the back wall and a corner seat, shower head on the left'], ['shower', '6 by 4, bench on the right 14 inches deep, two niches stacked in the left wall, half wall on the left'], ['shower', '7 by 4 with benches on both ends and a window 24 x 36 in the back wall'], ['shower', '6 by 5 corner shower, glass on the left, small niche'], ['tub', 'a normal tub, two niches in the back wall, window 2x2 on the right'], ['backsplash', '12 feet, sink under the window, 30 inch range on the left, no uppers']] as [Spot, string][]) {
    const was = begin(spot, words), mm = (u: unknown): Understood => JSON.parse(JSON.stringify(u), (k, v) => typeof v === 'number' && k !== 'count' ? `${v / 25.4} in` : v), same = begin(spot, words, mm(was.now.said));
    assert.deepEqual(same.parts, was.parts, words); assert.deepEqual(readJob(writeJob(same.job)).surfaces, readJob(writeJob(was.job)).surfaces, words);
  }
});

// Correcting surfaces to the sizes measured on site, and what is recorded about flatness, steps and photos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approve, backTo } from '../src/core/approve.ts';
import { flatLimit, judge, stepLimit } from '../src/core/flat.ts';
import type { Point, Ring } from '../src/core/geometry.ts';
import { readJob, withoutSurface, writeJob, type FieldLayer, type Job, type Surface } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { FormatError } from '../src/core/schema.ts';
import { meetings } from '../src/core/sides.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { correct, refit } from '../src/install/refit.ts';
import { packageHtml, siteHtml } from '../src/install/package.ts';
import { placed, siteChecks, siteSizes } from '../src/install/setout.ts';
import { addSite } from './upgrade.ts';

const near = (a: number, b: number, by = 0.001) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const nearRing = (a: Ring, b: Ring, by = 0.001) => { assert.equal(a.length, b.length); a.forEach((p, i) => { near(p[0], b[i][0], by); near(p[1], b[i][1], by); }); };
const sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const wall = (outline: Ring): Job => { const job = newJob('k', 'K', 'mm'); job.surfaces = [{ ...newSurface('w', 'Wall', 'wall', 300, 400), outline }]; job.layers = [newField('f', 'Field', 'w')]; return job; };
/** Enters sizes by what they are filed under. */
const measure = (job: Job, sizes: Record<string, number>, surface = job.surfaces[0].id): Job => ({ ...job, site: { ...job.site, sizes: [...job.site.sizes, ...Object.entries(sizes).map(([check, measured]) => ({ surface, check, drawn: 1, measured }))] } });
/** Enters every side and diagonal as they are on a surface with these corners. */
const measureAs = (job: Job, real: Ring, id = job.surfaces[0].id): Job => measure(job, Object.fromEntries(siteChecks(job.surfaces.find(s => s.id === id)!).map(c => { const [p, q] = c.ends!.map(i => real[i]); return [c.check, Math.hypot(p[0] - q[0], p[1] - q[1])]; })), id);
const fixed = (job: Job, id = job.surfaces[0].id): Surface => { const r = refit(job, job.surfaces.find(s => s.id === id)!); assert.equal(r.problem, null); assert.deepEqual(r.missing, []); return r.surface; };

test('a leaning wall is worked out by hand from five sizes', () => {
  // Drawn 300 x 400. Really the top is pushed 112 to the right, 384 up: 112, 384, 400 is 7, 24, 25 times 16. The diagonal from corner 1 to 3 is
  // then from (0, 0) to (412, 384), and from 2 to 4 it is (188, 384).
  const real: Ring = [[0, 0], [300, 0], [412, 384], [112, 384]], job = wall([[0, 0], [300, 0], [300, 400], [0, 400]]), five = { 'side 1': 300, 'side 2': 400, 'side 3': 300, 'side 4': 400 };
  nearRing(fixed(measure(job, { ...five, 'diagonal 1': Math.sqrt(412 ** 2 + 384 ** 2) })).outline, real);
  nearRing(fixed(measure(job, { ...five, 'diagonal 2': Math.sqrt(188 ** 2 + 384 ** 2) })).outline, real);
  nearRing(fixed(measureAs(job, real)).outline, real);
  // Nothing is off, so nothing changes, to the last digit.
  const s = job.surfaces[0]; assert.equal(refit(measureAs(job, s.outline), s).surface, s); assert.equal(refit(job, s).surface, s);
});

test('outlines with more corners get the diagonals that settle them, in any position', () => {
  const ell: Ring = [[0, 0], [2000, 0], [2000, 900], [1100, 900], [1100, 1600], [0, 1600]], real: Ring = [[0, 0], [2010, 0], [2004, 905], [1098, 893], [1107, 1609], [-6, 1590]];
  const checks = siteChecks(wall(ell).surfaces[0]);
  assert.equal(checks.length, 9, 'six sides and three diagonals');
  // Every diagonal can be measured: its middle lies inside the L.
  for (const { ends } of checks.slice(6)) { const [x, y] = [0, 1].map(k => (ell[ends![0]][k] + ell[ends![1]][k]) / 2); assert.ok(x > 0 && y > 0 && x < 2000 && y < 1600 && (x <= 1100 || y <= 900), `${ends}`); }
  nearRing(fixed(measureAs(wall(ell), real)).outline, real);
  // The same turned by 30 degrees and drawn the other way round.
  const turn = ([x, y]: Point): Point => [x * Math.cos(Math.PI / 6) - y * Math.sin(Math.PI / 6) + 50, x * Math.sin(Math.PI / 6) + y * Math.cos(Math.PI / 6) - 80], back = (r: Ring): Ring => [r[0], ...r.slice(1).reverse()];
  nearRing(fixed(measureAs(wall(ell.map(turn)), real.map(turn))).outline, real.map(turn));
  const other: Ring = [[0, 0], [0, 1590], [1107, 1609], [1098, 893], [2004, 905], [2010, -6]]; // its side 1 to 2 runs up, and keeps its direction
  nearRing(fixed(measureAs(wall(back(ell)), other)).outline, other);
  // An arch has too many corners to settle this way: it is told, and nothing is made up.
  const arch = wall(Array.from({ length: 30 }, (_, i): Point => [Math.cos(i / 15 * Math.PI) * 500, Math.sin(i / 15 * Math.PI) * 500]));
  assert.equal(siteChecks(arch.surfaces[0]).length, 30);
  assert.match(refit(measure(arch, { 'side 1': 100 }), arch.surfaces[0]).problem!, /by hand/);
});

test('sizes that are missing or cannot be right are named, and change nothing', () => {
  const job = wall([[0, 0], [300, 0], [300, 400], [0, 400]]), s = job.surfaces[0], ask = (sizes: Record<string, number>) => { const r = refit(measure(job, sizes), s); assert.equal(r.surface, s); return r; };
  assert.deepEqual(ask({ 'side 1': 301 }).missing, ['Corner 2 to 3', 'Corner 3 to 4', 'Corner 4 to 1', 'one of the diagonals']);
  assert.deepEqual(ask({ 'side 1': 301, 'side 2': 400, 'side 3': 300, 'diagonal 2': 500 }).missing, ['Corner 4 to 1']);
  const sides = { 'side 1': 300, 'side 2': 400, 'side 3': 300, 'side 4': 400 };
  assert.match(ask({ ...sides, 'diagonal 1': 720 }).problem!, /No outline has these sizes/, 'longer than two sides together');
  assert.match(ask({ ...sides, 'diagonal 1': 500, 'diagonal 2': 520 }).problem!, /diagonal 2 to 4 should be 500 mm, and 520 mm was entered/);
  // A small difference, as a tape gives, is shared out: no size ends up further off than the difference itself.
  const r = refit(measure(job, { ...sides, 'diagonal 1': 500, 'diagonal 2': 503 }), s); assert.equal(r.problem, null);
  siteChecks(r.surface).forEach((c, i) => near(c.size, [300, 400, 300, 400, 500, 503][i], 3)); near(siteChecks(r.surface)[5].size, 501.5, 1);
});

test('openings go where they were found, also beside a leaning edge, without the outline', () => {
  const job = wall([[0, 0], [1000, 0], [1000, 800], [40, 800]]); // the left edge leans in by 40 over 800
  job.surfaces[0].openings = [newOpening('o', 'Outlet', 'outlet', 300, 200, 70, 100), newOpening('p', 'Other', 'outlet', 600, 200, 70, 100)];
  const r = fixed(measure(job, { 'o left': 250, 'o bottom': 404, 'o width': 80, 'o height': 120 })), [o, p] = r.openings;
  // Its middle is 464 up, where the edge stands 464 / 20 = 23.2 in.
  nearRing(o.outline, [[273.2, 404], [353.2, 404], [353.2, 524], [273.2, 524]]);
  const at = placed(r, o.outline); near(at.left!, 250); near(at.bottom!, 404); near(at.width, 80); near(at.height, 120);
  assert.equal(p, job.surfaces[0].openings[1]); assert.equal(r.outline, job.surfaces[0].outline);
  assert.match(refit(measure(job, { 'o width': 0 }), job.surfaces[0]).problem!, /size of 0/);
});

test('what touches a corrected surface follows it, and what cannot is named', () => {
  // Two walls that meet in a corner: the first gets 10 wider, so the second stands 10 further along.
  const job = newJob('k', 'K', 'mm'), a = newSurface('a', 'A', 'wall', 1000, 800), b = newSurface('b', 'B', 'wall', 600, 800);
  job.surfaces = [{ ...a, place: { x: 0, y: 0, z: 0, turnDeg: 0, tiltDeg: 90 } }, { ...b, place: { x: 1000, y: 0, z: 0, turnDeg: -90, tiltDeg: 90 } }]; job.layers = [newField('f', 'F', 'a'), newField('g', 'G', 'b')];
  (job.layers[0] as FieldLayer).region = [[0, 0], [1000, 0], [1000, 400], [0, 400]];
  assert.equal(meetings(job).length, 1);
  const wide = measureAs(job, [[0, 0], [1010, 0], [1010, 800], [0, 800]]), done = correct(wide, fixed(wide)), next = readJob(writeJob({ ...wide, ...done.patch }));
  assert.deepEqual([done.moved, done.apart, next.surfaces[1].place], [['B'], [], { ...job.surfaces[1].place, x: 1010 }]);
  assert.equal(meetings(next).length, 1); nearRing((next.layers[0] as FieldLayer).region!, [[0, 0], [1010, 0], [1010, 400], [0, 400]]);
  // The cuts are those of a wall that was drawn 1010 wide.
  const drawn = { ...next, surfaces: [{ ...next.surfaces[0], outline: [[0, 0], [1010, 0], [1010, 800], [0, 800]] as Ring }, next.surfaces[1]] };
  assert.deepEqual(layoutSurface(next, 'a').layers.map(l => l.pieces.length), layoutSurface(drawn, 'a').layers.map(l => l.pieces.length));

  // A closed box: floor, back, left and right, 1000 wide and really 1006. The back wall alone tears the corner on the right open, since the floor still
  // holds the right wall. With the floor corrected too, the right wall follows, and everything meets again.
  const box = newJob('b', 'B', 'mm'), put = (id: string, w: number, h: number, x: number, y: number, turnDeg: number, tiltDeg: number): Surface => ({ ...newSurface(id, id, tiltDeg ? 'wall' : 'floor', w, h), place: { x, y, z: 0, turnDeg, tiltDeg } });
  box.surfaces = [put('floor', 1000, 900, 0, -900, 0, 0), put('back', 1000, 2000, 0, 0, 0, 90), put('left', 900, 2000, 0, -900, 90, 90), put('right', 900, 2000, 1000, 0, -90, 90)]; box.layers = box.surfaces.map(s => newField(`f-${s.id}`, 'F', s.id));
  assert.equal(meetings(box).length, 5);
  const one = measureAs(box, [[0, 0], [1006, 0], [1006, 2000], [0, 2000]], 'back'), first = correct(one, fixed(one, 'back')); assert.deepEqual([first.moved, first.apart], [[], ['back and right']]);
  const half = { ...one, ...first.patch } as Job, two = measureAs(half, [[0, 0], [1006, 0], [1006, 900], [0, 900]], 'floor'), second = correct(two, fixed(two, 'floor'));
  assert.deepEqual([second.moved, second.apart], [['right'], []]); assert.equal(meetings({ ...two, ...second.patch }).length, 5);

  // In the sample shower the bench stands against the back wall: it moves over with the wall behind it, and only the floor is left to correct.
  const shower = sample('walk-in-shower'), back = shower.surfaces.find(s => s.name === 'Shower back wall')!, wide6 = measureAs(shower, back.outline.map(([x, y]): Point => [x > 1200 ? x + 6 : x, y]), back.id), bench = correct(wide6, fixed(wide6, back.id));
  assert.deepEqual(bench.moved, ['Shower right wall', 'Shower bench seat', 'Shower bench front', 'Shower bench end']); assert.deepEqual(bench.apart, ['Shower floor and Shower bench front']);
  // The niche moves as one when its opening is found somewhere else.
  const o = back.openings.find(x => /niche/i.test(x.name))!, size = siteSizes(back).find(c => c.check === `${o.id} left`)!.size, moved = measure(shower, { [`${o.id} left`]: size + 20 }, back.id), third = correct(moved, fixed(moved, back.id));
  assert.equal(third.moved.length, 5); assert.ok(third.moved.every(n => /niche/.test(n))); assert.deepEqual(third.apart, []);
});

test('flatness and steps are held against the limits for the tile, and photos are kept and printed', () => {
  const job = wall([[0, 0], [3000, 0], [3000, 2400], [0, 2400]]), tile = job.materials.find(m => m.id === (job.layers[0] as FieldLayer).material)!;
  // 1/16 in up to 1 ft, 1/4 in from 10 ft, and in proportion between: 5 1/2 ft is half way, so 5/32 in.
  for (const [length, limit] of [[200, 1.5875], [304.8, 1.5875], [1676.4, 3.96875], [3048, 6.35], [4000, 6.35]]) near(flatLimit(job, 'w', length), limit);
  tile.size = [600, 300]; for (const [length, limit] of [[609.6, 1.5875], [1828.8, 2.38125], [3048, 3.175]]) near(flatLimit(job, 'w', length), limit);
  near(stepLimit(job, 'w'), 0.79375); tile.spread.bow = 0.5; near(stepLimit(job, 'w'), 1.29375);
  job.site.level = [{ type: 'flat', id: 'flat', surface: 'w', on: '2026-12-01', length: 3048, gap: 3.1 }, { type: 'flat', id: 'flat-2', surface: 'w', on: '2026-12-01', length: 3048, gap: 3.3 }, { type: 'step', id: 'step', surface: 'w', on: '2026-12-02', step: 1.4 }];
  assert.deepEqual(job.site.level.map(r => judge(job, r).over), [false, true, true]);
  job.site.photos = [{ id: 'photo', surface: 'w', on: '2026-12-01', note: 'Pipe <left>', width: 4, height: 3, jpeg: 'data:image/jpeg;base64,AAAA' }];
  const read = readJob(writeJob(job)), html = siteHtml(read, 'today');
  assert.deepEqual(read.site, job.site);
  assert.match(html, /Gap of 3\.3 mm under a straightedge 3048 mm long.*over the limit.*Step of 1\.4 mm/s); assert.match(html, /<img src="data:image\/jpeg;base64,AAAA" alt=""><figcaption>2026-12-01\. Wall\. Pipe &lt;left&gt;/);
  assert.match(packageHtml(read, 'today'), /no gap wider than 3\.2 mm in 3 m, or 1\.6 mm in 600 mm/);
  assert.throws(() => writeJob({ ...job, site: { ...job.site, photos: [{ ...job.site.photos[0], jpeg: 'http://example.com/a.jpg' }] } }), FormatError);
  const less = readJob(writeJob({ ...read, ...withoutSurface(read, 'w') })).site;
  assert.deepEqual([less.level, less.photos[0].surface, less.photos[0].note], [[], null, 'Pipe <left> (was: Wall)']);
});

test('the design can go back to what was approved, with the records of today', () => {
  const job = wall([[0, 0], [900, 0], [900, 600], [0, 600]]), field = job.layers[0] as FieldLayer;
  job.approvals = [approve(job, { by: 'Ann', role: 'client', on: '2026-12-01', note: '', total: null, surfaces: ['w'] })];
  const later = structuredClone(job), spare = { ...later.materials[0], id: 'later', name: 'Later' };
  (later.layers[0] as FieldLayer).joint = 9; later.name = 'New name'; later.materials.push(spare); later.surfaces.push(newSurface('x', 'Extra', 'wall', 500, 500));
  later.site.lots = [{ id: 'l', material: 'later', lot: 'B', note: '' }]; later.site.work = [{ id: 'w', surface: 'x', on: '2026-12-02', what: 'Tile set', by: '', note: '' }]; later.site.sizes = [{ surface: 'x', check: 'side 1', drawn: 500, measured: 501 }, { surface: 'w', check: 'side 1', drawn: 900, measured: 901 }];
  const back = readJob(writeJob({ ...later, ...backTo(later, later.approvals[0]) }));
  assert.deepEqual([back.surfaces, back.layers, back.name], [job.surfaces, [field], 'New name']);
  assert.deepEqual([back.site.sizes.map(s => s.surface), back.site.work[0].surface, back.site.work[0].note, back.site.lots[0].material], [['w'], null, '(was: Extra)', 'later']);
  assert.equal(back.approvals.length, 1); assert.deepEqual(back.materials, [...job.materials, spare]);
});

test('a job of the thirteenth version opens with nothing lost', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v13.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 13); assert.equal(old.clay.bit, 3); assert.equal(old.site.sizes.length, 1); assert.deepEqual(readJob(JSON.stringify(old)), addSite(old));
});

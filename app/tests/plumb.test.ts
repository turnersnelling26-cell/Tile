// Walls that are out of plumb: how the drawing leans, what is cut to it, and what is recorded.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { judge } from '../src/core/flat.ts';
import { bounds, type Ring } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { meetings } from '../src/core/sides.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { newThing, onSurface } from '../src/core/things.ts';
import { leanOf, leanTo, type Leaned } from '../src/install/plumb.ts';
import { packageHtml } from '../src/install/package.ts';
import { shower } from '../samples/walk-in-shower.ts';
import { addOnHand } from './upgrade.ts';

const near = (a: number, b: number, by = 0.001) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const nearRing = (a: Ring, b: Ring, by = 0.001) => { assert.equal(a.length, b.length); a.forEach((p, i) => { near(p[0], b[i][0], by); near(p[1], b[i][1], by); }); };
/** A back wall of 2000 x 2400 along y = 0 facing -y, a wall 1000 deep on each side of it, and the floor. */
function room(): Job {
  const job = newJob('r', 'R', 'mm'), back = newSurface('back', 'Back', 'wall', 2000, 2400), left = newSurface('left', 'Left', 'wall', 1000, 2400), right = newSurface('right', 'Right', 'wall', 1000, 2400), floor = newSurface('floor', 'Floor', 'floor', 2000, 1000);
  left.place = { x: 0, y: -1000, z: 0, turnDeg: 90, tiltDeg: 90 }; right.place = { x: 2000, y: 0, z: 0, turnDeg: -90, tiltDeg: 90 }; floor.place.y = -1000;
  Object.assign(job.materials[0], { size: [300, 100], thickness: 8 });
  job.surfaces = [back, left, right, floor]; job.layers = [back, left, right].map(s => ({ ...newField(`${s.id}-tile`, 'Tile', s.id), pattern: { type: 'grid' }, joint: 0, edgeJoint: 0, origin: [0, 0] }) as FieldLayer);
  return job;
}
const done = (job: Job, l: Leaned | null): Job => { assert.ok(l); const next = { ...job, ...l.patch }; assert.deepEqual(readJob(writeJob(next)), next); return next; };
const outline = (job: Job, id: string) => job.surfaces.find(s => s.id === id)!.outline;

test('the walls beside a leaning wall are cut to it, worked out by hand', () => {
  // The top leans 12 into the room over a level of 1200, so 24 at 2400: the left wall is 1000 at the floor and 976 at the top, and so is the right one.
  const job = room(), l = leanTo(job, 'back', 12, 1200)!, next = done(job, l);
  assert.deepEqual([l.cut, l.moved, l.apart], [['Left', 'Right'], [], []]);
  nearRing(outline(next, 'left'), [[0, 0], [1000, 0], [976, 2400], [0, 2400]]); nearRing(outline(next, 'right'), [[0, 0], [1000, 0], [1000, 2400], [24, 2400]]);
  nearRing(outline(next, 'back'), outline(job, 'back')); assert.deepEqual(outline(next, 'floor'), outline(job, 'floor'));
  near(leanOf(next.surfaces[0], 1200), 12); near(leanOf(next.surfaces[0], 600), 6);
  const [, y, z] = toRoom(next.surfaces[0], [500, 2400]); near(y, -24, 0.01); near(z, 2399.88, 0.001); // its foot stays, its top comes forward
  // Away from the room they get longer.
  nearRing(outline(done(job, leanTo(job, 'back', -12, 1200)), 'left'), [[0, 0], [1000, 0], [1024, 2400], [0, 2400]]);
});

test('the last column of tile beside it tapers from row to row', () => {
  // Three tiles of 300 fill 900, so the last ones are 100 wide at the floor, less 1 for every 100 up, less the tile and mortar on the back wall.
  const job = room(), last = (j: Job) => layoutSurface(j, 'left').layers[0].pieces.map(p => bounds([p.shape.outer])).filter(b => b.x1 > 901).sort((a, b) => a.y0 - b.y0);
  const next = done(job, leanTo(job, 'back', 24, 2400)), was = last(job), now = last(next);
  assert.equal(now.length, 24); was.forEach((b, i) => { near(b.x1, was[0].x1); near(b.x1 - now[i].x1, i, 0.01); }); // the widest part of each row is its foot
});

test('leaned back again, or measured first and leaned after, everything fits as before', () => {
  const job = room(), there = done(job, leanTo(job, 'back', 24, 2400)), again = done(there, leanTo(there, 'back', 0, 2400));
  for (const s of job.surfaces) { nearRing(outline(again, s.id), s.outline, 1e-4); for (const k of ['x', 'y', 'z', 'tiltDeg'] as const) near(again.surfaces.find(x => x.id === s.id)!.place[k], s.place[k], 1e-4); }
  // Entered twice, it does not lean twice.
  assert.deepEqual(leanTo(there, 'back', 24, 2400)!.cut, []);
  // The side walls were already corrected from their own sizes: nothing about them changes.
  const taped = { ...job, surfaces: job.surfaces.map(s => s.id === 'left' ? { ...s, outline: outline(there, 'left') } : s.id === 'right' ? { ...s, outline: outline(there, 'right') } : s) };
  assert.deepEqual(leanTo(taped, 'back', 24, 2400)!.cut, []);
});

test('in a corner that is not square both walls are cut, and still meet from floor to top', () => {
  // A wall that turns 60 degrees away at the right end of the back wall.
  const job = room(), side = newSurface('side', 'Side', 'wall', 900, 2400);
  side.place = { x: 2000, y: 0, z: 0, turnDeg: -60, tiltDeg: 90 }; job.surfaces = [job.surfaces[0], side]; job.layers = job.layers.slice(0, 1);
  assert.equal(meetings(job).length, 1);
  const l = leanTo(job, 'back', 24, 2400)!, next = done(job, l), [back, other] = next.surfaces;
  assert.deepEqual([l.cut, l.apart], [['Side'], []]);
  // Going 24 out from the back wall along the side wall takes 24 / sin 60 = 27.713, and brings the corner 24 / tan 60 = 13.856 further right.
  near(other.outline[3][0], 24 / Math.sin(Math.PI / 3), 0.01); near(back.outline[2][0], 2000 + 24 / Math.tan(Math.PI / 3), 0.01);
  const a = toRoom(back, back.outline[2]), b = toRoom(other, other.outline[3]); a.forEach((v, i) => near(v, b[i], 0.13)); // the back wall is 0.12 less high once it leans
});

test('two walls that both lean still meet', () => {
  let job = room(); job = done(job, leanTo(job, 'back', 15, 2000)); const l = leanTo(job, 'left', -20, 2000); job = done(job, l);
  assert.deepEqual(l!.apart, []);
  const [back, left] = job.surfaces, a = toRoom(back, back.outline[3]), b = toRoom(left, left.outline[2]);
  a.forEach((v, i) => near(v, b[i], 0.3)); near(back.outline[3][0], -24, 0.05); // the back wall now reaches 24 further at the top left
});

test('a niche, an area drawn to the edge and a mirror go along; what is torn apart is named', () => {
  const job = room(); (job.layers[1] as FieldLayer).region = [[0, 1200], [1000, 1200], [1000, 2400], [0, 2400]];
  job.surfaces[0].openings = [newOpening('n', 'Niche', 'niche', 700, 1100, 600, 300)];
  const inside = { ...newSurface('niche-back', 'Niche back', 'wall', 600, 300), place: { x: 700, y: 90, z: 1100, turnDeg: 0, tiltDeg: 90 } }, foot = { ...newSurface('niche-foot', 'Niche foot', 'niche' as never, 600, 90), type: 'other' as never, place: { x: 700, y: 0, z: 1100, turnDeg: 0, tiltDeg: 0 } };
  job.surfaces.push(inside, { ...foot, type: 'wall' });
  job.things = [{ ...newThing(job, 'mirror', job.surfaces[0]), at: { x: 100, y: 0, z: 1200 } }, newThing(job, 'box', job.surfaces[3])];
  const l = leanTo(job, 'back', 24, 2400)!, next = done(job, l);
  assert.deepEqual([l.moved.toSorted(), l.apart], [['Niche back', 'Niche foot'], []]);
  near(next.surfaces[4].place.y, 90 - 12.5, 0.01); // the middle of the opening is 1250 up, and leans 12.5 there
  nearRing((next.layers[1] as FieldLayer).region!, [[0, 1200], [1000, 1200], [976, 2400], [0, 2400]].map((p, i) => i === 1 ? [988, 1200] : p) as Ring, 0.13);
  near(onSurface(next.surfaces[0], [next.things[0].at.x, next.things[0].at.y, next.things[0].at.z])[2], 0, 0.01); assert.deepEqual(next.things[1], job.things[1]);
  // A wall that runs on in the same plane does not follow by itself.
  const more = room(), on = { ...newSurface('on', 'Beyond', 'wall', 500, 2400), place: { x: 2000, y: 0, z: 0, turnDeg: 0, tiltDeg: 90 } }; more.surfaces = [more.surfaces[0], on]; more.layers = more.layers.slice(0, 1);
  assert.deepEqual(leanTo(more, 'back', 24, 2400)!.apart, ['Back and Beyond']);
});

test('the back wall of the shower sample leans with its niche, and every surface can still be laid out', () => {
  const job = shower(), id = 'shower-back-wall', l = leanTo(job, id, 6.35, 1828.8)!, next = done(job, l);
  assert.deepEqual(l.apart, []); assert.ok(l.moved.length >= 5 && l.moved.every(n => /niche/i.test(n)), l.moved.join()); assert.ok(l.cut.length >= 2, l.cut.join());
  for (const s of next.surfaces) for (const x of layoutSurface(next, s.id).layers) assert.ok(x.pieces.length);
  const words = packageHtml(next, 'today'); assert.match(words, /out of plumb: its top leans 5\/16 in into the room over 90 27\/32 in/); assert.doesNotMatch(packageHtml(job, 'today'), /as it was found, out of plumb|drawn out of plumb/); // the glass sheet asks of every wall how far out of plumb it is
});

test('it is recorded without a limit of our own, and refused for what is no wall', () => {
  const job = room();
  job.site.level = [{ type: 'plumb', id: 'plumb', surface: 'back', on: '2026-12-24', length: 1200, lean: -6 }];
  assert.deepEqual(readJob(writeJob(job)), job);
  assert.deepEqual(judge(job, job.site.level[0]), { what: 'Top leans 6 mm away from the room over 1200 mm', limit: null, over: false });
  assert.match(packageHtml(job, 'today'), /Top leans 6 mm away from the room over 1200 mm/);
  assert.equal(leanTo(job, 'floor', 5, 1000), null); assert.equal(leanTo(job, 'back', 200, 1000), null);
});

test('a job of the eighteenth version opens with nothing lost', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v18.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 18); assert.deepEqual(readJob(JSON.stringify(old)), addOnHand(old));
});
